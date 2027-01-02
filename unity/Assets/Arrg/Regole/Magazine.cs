using System;
using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Le munizioni: da dove ogni nave prende le palle, e come si riempiono le stive.</summary>
    public sealed partial class Game
    {
        /// <summary>Fin dove una nave della flotta prende le palle dalla stiva di chi segue.</summary>
        const double Handing = 60;
        /// <summary>Secondi per passare da una lavorazione a un'altra.</summary>
        public const double CraftRefit = 120;

        /// <summary>Il porto che una torre o una nave difende, se è lì.</summary>
        Port Garrisoned(Ship ship)
        {
            var id = ship.category == Category.Tower ? ship.guards : ship.post?.kind == PostKind.Guard ? ship.post.id : (int?)null;
            var port = world.PortBy(id);
            return port?.owner == Owner.Player ? port : null;
        }

        struct Supply
        {
            public Good kind;
            /// <summary>Da dove si tolgono, null quando non si toglie niente da nessuna parte.</summary>
            public Goods store;
            public bool hull;
        }

        /// <summary>Le palle della prossima bordata, null se non ce ne sono più.</summary>
        Supply? SupplyOf(Ship ship)
        {
            if (ship.id == world.playerId && trials.supplies) return new Supply { kind = ship.prefers ?? Good.Ball };
            Supply? From(Goods store)
            {
                var kind = Ammo.Pick(store, ship.prefers);
                return kind == null ? (Supply?)null : new Supply { kind = kind.Value, store = store };
            }
            var found = ship.category == Category.Tower ? null : From(ship.cargo);
            var home = Garrisoned(ship);
            if (found == null && home != null) found = From(home.stock);
            // Chi segue o scorta prende dalla stiva di chi accompagna.
            var lead = found == null && ship.post != null ? squadron.Leader(ship.post) : null;
            if (lead != null && M.Distance(lead, ship) < Handing) found = From(lead.cargo);
            if (found != null) return found;
            // Un porto non resta mai indifeso: a terra qualcosa da sparare, anche se debole, si trova sempre.
            if (home != null) return new Supply { kind = Good.Scrap };
            return ship.stripping && Holds(ship) ? new Supply { kind = Good.Scrap, hull = true } : (Supply?)null;
        }

        /// <summary>Vero se lo scafo regge ancora una bordata dei suoi pezzi.</summary>
        static bool Holds(Ship ship)
        {
            var maxHp = Data.StatsFor(ship).maxHp;
            return ship.hp - maxHp * Ammo.HullPrice >= maxHp * Ammo.HullLeast;
        }

        /// <summary>Vero se la nave del giocatore non ha più niente da sparare.</summary>
        public bool Dry => Player != null && SupplyOf(Player) == null;

        /// <summary>Vero se si possono strappare pezzi di scafo: solo in mare, a palle finite, e finché la nave regge.</summary>
        public bool CanStrip => Player != null && Ammo.In(Player.cargo) == 0 && !InSafeWater(Player) && Holds(Player);

        public bool Strip(bool on)
        {
            if (Player == null || on && !CanStrip) return false;
            Player.stripping = on;
            return true;
        }

        /// <summary>Trasforma una merce della stiva in palle di fortuna: quella merce è persa.</summary>
        public double Scrap(Good good, double units)
        {
            var player = Player;
            var made = Ammo.Scrapped(good);
            if (player == null || made == null) return 0;
            var used = Math.Max(0, Math.Min(units, Math.Floor(player.cargo[good])));
            player.cargo[good] -= used;
            player.cargo[made.Value.to] += used * made.Value.many;
            return used * made.Value.many;
        }

        public void Prefer(Good? kind) { if (Player != null) Player.prefers = kind; }

        /// <summary>Bordate da caricare entrando in un proprio porto. Se si è già in porto si carica subito.</summary>
        public void SetQuota(double volleys)
        {
            if (Player == null) return;
            Player.quota = Math.Max(0, M.Round(volleys));
            Refill(Player, Port);
        }

        /// <summary>Riempie una nave dal magazzino del porto, fino alla sua dotazione.</summary>
        static double Refill(Ship ship, Port port)
        {
            if (port == null) return 0;
            var space = Math.Floor((Data.StatsFor(ship).hold - Progress.CargoUsed(ship.cargo)) / Data.Of(Good.Ball).size);
            return Ammo.Restock(port.stock, ship.cargo, Ammo.BallsFor(ship, ship.quota ?? Ammo.Quota), Math.Max(0, space));
        }

        double refillLeft;
        /// <summary>Il giocatore sa già di aver finito le palle.</summary>
        bool warned;

        /// <summary>Tiene pronte le navi: ognuna sa con cosa sparerebbe, e quelle della flotta si riforniscono nelle acque dei propri porti.</summary>
        void Arm(double dt)
        {
            var player = Player;
            if (player != null && player.stripping && (Ammo.In(player.cargo) > 0 || InSafeWater(player))) player.stripping = false;
            foreach (var ship in awake) if (ship.owner == Owner.Player && ship.category != Category.Cargo) ship.ammo = SupplyOf(ship)?.kind;
            refillLeft -= dt;
            if (refillLeft > 0) return;
            refillLeft = 1;
            foreach (var ship in squadron.Ships) if (ship.post?.kind != PostKind.Guard) Refill(ship, MooredAt(ship));
        }

        /// <summary>La scorta per chi ha cominciato quando le palle non finivano mai: a bordo, in porto e nella flotta.</summary>
        void Issue()
        {
            foreach (var ship in world.ships)
                if (ship.id == world.playerId || ship.owner == Owner.Player && ship.IsWarship) ship.cargo[Good.Ball] = Math.Max(ship.cargo[Good.Ball], Ammo.BallsFor(ship, Ammo.Quota));
            foreach (var port in world.ports) if (port.owner == Owner.Player) port.stock[Good.Ball] = Math.Max(port.stock[Good.Ball], port.goal * 2);
        }

        /// <summary>Le navi di guardia di un porto si lanciano su un mercantile scoperto. Falso se non ce ne sono.</summary>
        internal bool Chase(Port port, Ship ship)
        {
            if (away) return false;
            var guards = GuardsOf(port.id).FindAll(g => g.category != Category.Tower);
            foreach (var guard in guards) Provoke(guard, ship.id);
            return guards.Count > 0;
        }
    }
}
