using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Aiuti in più per provare il gioco. Si usano solo su una copia della partita.</summary>
    public sealed partial class Game
    {
        public Trials Trials => trials;
        double stillHp, stillGold;
        Goods stillCargo;

        void Freeze()
        {
            var player = Player;
            if (player == null) return;
            if (!trials.still) stillHp = player.hp;
            player.hp = Math.Min(Data.StatsFor(player).maxHp, Math.Max(1, stillHp));
            if (!trials.goods || stillCargo == null) { stillGold = player.gold; stillCargo = player.cargo.Copy(); }
            // Ciò che si guadagna resta, ciò che si spende torna.
            stillGold = player.gold = Math.Max(player.gold, stillGold);
            foreach (var id in Data.AllGoods) stillCargo[id] = player.cargo[id] = Math.Max(player.cargo[id], stillCargo[id]);
        }

        /// <summary>Porta la vita della nave a una parte di quella intera, da 0 a 1.</summary>
        public void SetHealth(double part)
        {
            var player = Player;
            if (player == null) return;
            stillHp = player.hp = Math.Max(1, Data.StatsFor(player).maxHp * M.Clamp(part, 0, 1));
        }

        public void Grant(double gold) { if (Player != null) Player.gold += gold; }

        /// <summary>Riempie la stiva di provviste e palle, fin dove entrano.</summary>
        public void FillSupplies()
        {
            var player = Player;
            if (player == null) return;
            foreach (var id in Data.Supplies.Append(Good.Ball))
            {
                var space = Math.Floor(Math.Max(0, Data.StatsFor(player).hold - Progress.CargoUsed(player.cargo)) / Data.Of(id).size);
                player.cargo[id] += Math.Min(space, Math.Max(0, (id == Good.Ball ? 120 : 20) - player.cargo[id]));
            }
        }

        /// <summary>Una bordata a vuoto, senza usare palle: -1 a sinistra, 1 a destra, 0 da tutte e due le parti. Se il nemico scelto è da quel lato si mira a lui.</summary>
        public bool Broadside(int side)
        {
            var player = Player;
            if (player == null) return false;
            var stats = Data.StatsFor(player);
            foreach (var s in side == 0 ? new[] { -1, 1 } : new[] { side })
            {
                // La rotta cresce verso sinistra: il lato destro sta a rotta meno un quarto di giro.
                var angle = player.heading - s * Math.PI / 2;
                var foe = world.ShipBy(player.targetId);
                if (foe != null && (M.Distance(player, foe) > stats.range || !Bears(player, foe) || Math.Abs(M.AngleDelta(angle, M.HeadingTo(player, foe))) > Math.PI / 2)) foe = null;
                var far = stats.range * 0.75;
                for (var i = 0; i < stats.cannons; i++)
                {
                    double along = (i + 0.5) / stats.cannons * 2 - 1, delay = (i + 0.2) * Volley / Math.Max(5, stats.cannons);
                    if (foe != null) { Launch(player, foe, HitLook.Ball, delay, along); continue; }
                    // A vuoto le palle cadono in fila, non tutte nello stesso punto.
                    double lead = along * Data.ShipLength(player.level) * 0.5, d = far * (0.85 + Random() * 0.3);
                    var end = new Pt(player.x + M.Sin(angle) * d + M.Sin(player.heading) * lead, player.z + M.Cos(angle) * d + M.Cos(player.heading) * lead);
                    world.shots.Add(new Shot { id = world.nextId++, look = HitLook.Ball, fromId = player.id, targetId = -1, along = along, start = player, end = end, delay = delay, flight = Math.Max(0.35, d / ShotSpeed), damage = 0 });
                }
            }
            return true;
        }

        /// <summary>Fa comparire una nave nemica in mare aperto, poco lontano dal giocatore.</summary>
        public Ship Summon(Category category, int level, double far = 45)
        {
            var player = Player;
            if (player == null) return null;
            for (var i = 0; i < 48; i++)
            {
                var angle = player.heading + (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * (M.TAU / 16);
                var d = far + i / 16 * 25;
                var at = new Pt(player.x + M.Sin(angle) * d, player.z + M.Cos(angle) * d);
                if (IsSafe(at) || M.Distance(navigator.NearestSea(at), at) > 1 || world.ships.Any(s => M.Distance(s, at) < 14)) continue;
                var ship = AddShip(Owner.Enemy, new EnemySpawn(category, level, at.x, at.z, 20));
                ship.heading = M.HeadingTo(ship, player);
                return ship;
            }
            return null;
        }

        /// <summary>Fa comparire un nemico in un punto preciso.</summary>
        public Ship Summon(EnemySpawn spawn) => AddShip(Owner.Enemy, spawn);
        /// <summary>Toglie dal mare delle navi, senza che affondino e senza che tornino.</summary>
        public void Banish(ICollection<int> ids) => world.ships.RemoveAll(s => ids.Contains(s.id));

        /// <summary>Fa emergere un mostro a scelta: nel covo in cui si è, o portandosi in quello più vicino.</summary>
        public bool SummonBeast(Category category, int level)
        {
            if (Player == null || world.lairs.Count == 0) return false;
            var lair = lairs.Around(Player);
            if (lair == null)
            {
                lair = world.lairs.OrderBy(l => M.Distance(l.At, Player)).First();
                Teleport(new Pt(lair.x + lair.r * 0.7, lair.z));
            }
            lairs.Call(lair, category, level);
            return true;
        }

        /// <summary>Toglie la nebbia da tutto il mondo aperto finora.</summary>
        public void Discover()
        {
            var all = new byte[vision.nx * vision.nz];
            // Solo i mari che ci sono: negli altri riquadri non c'è ancora neanche l'acqua.
            for (var i = 0; i < all.Length; i++) all[i] = (byte)(Chart.SeaAt(new Pt(Vision.MiddleOf(i % vision.nx, vision.bounds.x), Vision.MiddleOf(i / vision.nx, vision.bounds.z))) <= world.seas.Count ? 1 : 0);
            vision.Fill(all, vision.nx, vision.bounds.From);
        }

        /// <summary>Dà per compiuta una missione, con il suo premio da riscuotere.</summary>
        public void Accomplish(string id)
        {
            if (missions.log.met.Contains(id)) return;
            missions.log.met.Add(id);
            world.events.Add(new GameEvent(EventType.Mission) { text = id });
        }

        /// <summary>Riporta una missione a prima di compierla, con tutte quelle venute dopo. Null le ricomincia tutte.</summary>
        public void Rewind(string id)
        {
            var log = missions.log;
            var from = id == null ? 0 : log.met.IndexOf(id);
            if (from < 0) return;
            foreach (var gone in log.met.Skip(from).ToList()) { log.met.Remove(gone); log.claimed.Remove(gone); }
            if (id != null) return;
            log.counts.Clear();
            log.taken?.Clear();
        }
    }
}
