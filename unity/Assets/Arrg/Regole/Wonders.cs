using System;
using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Le ricerche che cambiano una battaglia per pochi secondi, e quelle che fanno tornare o moltiplicano le merci.</summary>
    public sealed partial class Game
    {
        // --- Invisibilità ---

        /// <summary>La nave del giocatore è sparita: nessuno può sceglierla come bersaglio.</summary>
        public bool Hidden => study.hidden > 0;
        /// <summary>Quanto dura l'"Invisibilità".</summary>
        public double HiddenLasts => study.Level("invisibile") >= Research.Of("invisibile").most ? 8 : 6;

        /// <summary>Il pulsante dell'"Invisibilità": chi la inseguiva la perde, e la nave smette di sparare. Ricompare se si torna ad attaccare.</summary>
        public bool Vanish()
        {
            var player = Player;
            if (!Data.Gentle || player == null || player.docked || ambush != null || study.Level("invisibile") == 0 || study.vanish > 0) return false;
            if (player.chasing || player.targetId != null) Disengage();
            study.hidden = HiddenLasts;
            study.vanish = study.Share("invisibile") * 100;
            foreach (var ship in world.ships) if (ship.targetId == player.id) { ship.targetId = null; ship.chasing = false; ship.aggro = 0; if (ship.raids == null) ship.path = new List<Pt>(); }
            world.events.Add(new GameEvent(EventType.Hid) { shipId = player.id, at = player });
            return true;
        }

        // --- Ultima resistenza ---

        /// <summary>Secondi senza colpi sparati né subiti che chiudono una battaglia.</summary>
        const double Quiet = 30;
        /// <summary>Secondi in cui la nave del giocatore non subisce danni.</summary>
        public double Spared => study.spared;

        /// <summary>Il colpo che affonderebbe il giocatore lo lascia con l'1% della vita, una volta per battaglia.</summary>
        bool Stand(Ship ship)
        {
            if (!Data.Gentle || ship.id != world.playerId || ambush != null || study.Level("ultima") == 0 || study.stand > 0) return false;
            ship.hp = Math.Max(1, Data.StatsFor(ship).maxHp * .01);
            study.spared = study.Share("ultima") * 100;
            study.stand = Quiet;
            world.events.Add(new GameEvent(EventType.Stood) { shipId = ship.id, at = ship, amount = study.spared });
            return true;
        }
        /// <summary>Un colpo sparato o subìto: la battaglia continua.</summary>
        void StillFighting() { if (study.stand > 0) study.stand = Quiet; }

        // --- Nemici risorti ---

        /// <summary>Quanto resta a galla una nave risorta.</summary>
        public const double RisenLasts = 30;

        /// <summary>Una nave nemica appena affondata può risalire e combattere per il giocatore. Una alla volta, mai ammiraglie, mercantili o mostri.</summary>
        void Raise(Ship sunk, bool sure = false)
        {
            if (!Data.Gentle || sunk.owner != Owner.Enemy || sunk.category != Category.Ward && sunk.category != Category.Bomb || ambush != null || Player == null) return;
            if (!sure && !Chance(study.Share("vinti")) || world.ships.Exists(s => s.risen > 0)) return;
            var ship = AddShip(Owner.Player, new EnemySpawn(sunk.category, sunk.level, sunk.x, sunk.z, 20));
            ship.risen = RisenLasts;
            ship.boon = null;
            Empower(ship);
            (ship.x, ship.z, ship.heading) = (sunk.x, sunk.z, sunk.heading);
            ship.hp = Data.StatsFor(ship).maxHp / 2;
            ship.cargo[Good.Ball] = Ammo.BallsFor(ship, Ammo.Outfit);
            world.events.Add(new GameEvent(EventType.Risen) { shipId = ship.id, at = ship, category = ship.category });
        }

        /// <summary>Per prova: un fluyt nemico lì vicino affonda e risorge di sicuro.</summary>
        public bool TrialRise()
        {
            if (Player == null) return false;
            var foe = AddShip(Owner.Enemy, new EnemySpawn(Category.Ward, 12, Player.x + 26, Player.z + 8, 20));
            Sink(foe, false);
            Raise(foe, true);
            return true;
        }

        /// <summary>La nave risorta cerca il nemico più vicino tra quelli già in battaglia, e quando il tempo finisce torna sul fondo.</summary>
        void Haunt(Ship ship, double dt)
        {
            if ((ship.risen -= dt) <= 0)
            {
                ship.risen = 1e-9;
                world.Remove(s => s == ship);
                world.events.Add(new GameEvent(EventType.Sunk) { ship = ship });
                return;
            }
            var target = world.ShipBy(ship.targetId);
            if (target != null && !InSafeWater(target) && M.Distance(ship, target) < 120) return;
            Ship best = null;
            foreach (var o in world.ships)
            {
                if (o.owner != Owner.Enemy || InSafeWater(o)) continue;
                var fights = o.id == Player?.targetId && Player.chasing || o.targetId != null && world.ShipBy(o.targetId)?.owner == Owner.Player;
                if (fights && M.Distance(o, ship) < (best == null ? 90 : M.Distance(best, ship))) best = o;
            }
            ship.targetId = best?.id;
            ship.chasing = best != null;
            ship.repathLeft = 0;
            if (best != null || Player == null) return;
            ship.path = M.Distance(ship, Player) > 25 ? new List<Pt> { navigator.NearestSea(Player) } : new List<Pt>();
        }

        /// <summary>I secondi che passano per queste ricerche.</summary>
        void Wonders(double dt)
        {
            if (!Data.Gentle) return;
            study.hidden = Math.Max(0, study.hidden - dt);
            study.vanish = Math.Max(0, study.vanish - dt);
            study.spared = Math.Max(0, study.spared - dt);
            study.stand = Math.Max(0, study.stand - dt);
            foreach (var ship in world.ships) if (ship.risen > 0) { Haunt(ship, dt); break; }
        }

        // --- Merci che tornano o si moltiplicano ---

        /// <summary>"Carico riportato dalle onde": una parte di ciò che portava un mercantile perduto arriva nel proprio porto più vicino.</summary>
        internal void WashBack(Ship ship)
        {
            if (!Data.Gentle || ship.category != Category.Cargo || ship.owner != Owner.Player || study.Level("restituisce") == 0) return;
            Port near = null;
            foreach (var port in OwnPorts) if (near == null || M.Distance(port.dock, ship) < M.Distance(near.dock, ship)) near = port;
            if (near == null) return;
            var back = 0.0;
            var some = Good.Food;
            foreach (var id in Data.AllGoods)
            {
                var amount = Math.Min(Math.Floor(ship.cargo[id] * study.Share("restituisce") + 1e-9), Math.Max(0, Math.Floor(Production.RoomFor(near, id))));
                if (amount < 1) continue;
                near.stock[id] += amount;
                if (amount > back) (back, some) = (amount, id);
            }
            if (back > 0) world.events.Add(new GameEvent(EventType.Washed) { portId = near.id, good = some, amount = back });
        }

        /// <summary>"Carico raddoppiato": decide una volta per arrivo.</summary>
        internal bool Doubles => Data.Gentle && Chance(study.Share("gemello"));
    }
}
