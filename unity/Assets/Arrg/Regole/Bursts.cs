using System;

namespace Arrg.Regole
{
    /// <summary>Com'è venuta una bordata: si decide una volta sola, e vale per tutte le sue palle.</summary>
    public struct Burst
    {
        /// <summary>Quante volte il danno normale.</summary>
        public double power;
        /// <summary>Bordate di fila: una, due o tre.</summary>
        public int rounds;
        public bool critical, super;
        /// <summary>Le palle restano in stiva.</summary>
        public bool free;
    }

    public sealed partial class Game
    {
        /// <summary>Quanto danno in più fa una bordata critica prima di studiare "Colpo critico: danno".</summary>
        public const double CritBase = .15;
        /// <summary>Un super critico toglie al massimo questa parte di vita ad ammiraglie, ammiragli e Kraken.</summary>
        public const double SuperCap = .25;
        /// <summary>Secondi tra una bordata e l'altra di un doppio o triplo colpo.</summary>
        const double Again = .5;
        /// <summary>Sotto questa parte di vita la nave è in pericolo.</summary>
        const double Danger = .3;

        bool Chance(double chance) => chance > 0 && Random() < chance;

        /// <summary>I critici sono del giocatore e della sua squadra. Colpi in più, palle gratis e super critici solo della sua nave.</summary>
        Burst Roll(Ship ship)
        {
            var burst = new Burst { power = 1, rounds = 1 };
            if (!Data.Gentle || ship.owner != Owner.Player) return burst;
            var mine = ship.id == world.playerId;
            if (!mine && !ship.IsWarship) return burst;
            if (mine)
            {
                if (Chance(study.Share("doppio"))) burst.rounds = Chance(study.Share("triplo")) ? 3 : 2;
                burst.free = Chance(study.Share("gratis")) || burst.rounds > 1 && Chance(study.Share("raffica"));
                burst.super = study.Level("super") > 0 && Chance(study.Level("fortunato") > 0 ? study.Share("fortunato") : .01);
            }
            burst.critical = burst.super || Chance(study.Share("critP"));
            if (!burst.critical) return burst;
            burst.power += (study.Level("critD") > 0 ? study.Share("critD") : CritBase) + study.Share("cieca");
            if (mine && ship.hp < Data.StatsFor(ship).maxHp * Danger) burst.power += study.Share("freddo");
            if (burst.super) burst.power *= study.Level("destino") > 0 ? study.Share("destino") * 100 : 2;
            return burst;
        }

        static bool Grand(Ship ship) => ship.category == Category.Boss || ship.category == Category.Flagship || ship.category == Category.Kraken;

        /// <summary>"Colpo vampiro": una parte della vita tolta davvero da una bordata critica ripara la nave del giocatore.</summary>
        void Drain(Shot shot, double taken)
        {
            var player = Player;
            if (!shot.critical || player == null || shot.fromId != player.id || study.Level("vampiro") == 0 || taken <= 0) return;
            player.hp = Math.Min(Data.StatsFor(player).maxHp, player.hp + taken * study.Share("vampiro"));
        }

        // --- Ricerche che lavorano da sole o con un pulsante ---

        /// <summary>Parte degli incontri che la nebbia dei mercantili evita.</summary>
        internal double Mist => Data.Gentle ? study.Share("nebbia") : 0;

        double forged;
        /// <summary>"Forgia di bordo": i lingotti in stiva diventano palle, fino alla scorta scelta. Si fermano lì, così gli altri si possono vendere.</summary>
        void Forge(double dt)
        {
            study.restock = Math.Max(0, study.restock - dt);
            var player = Player;
            if (!Data.Gentle || player == null || !study.forging || study.Level("forgia") == 0 || ambush != null) return;
            if (!Forging) { forged = 0; return; }
            forged += study.Share("forgia") * 100 * dt / 60;
            // Un lingotto intero alla volta.
            if (forged < Ammo.BallsPerIngot) return;
            forged -= Ammo.BallsPerIngot;
            player.cargo[Good.Ingot] -= 1;
            player.cargo[Good.Ball] += Ammo.BallsPerIngot;
        }
        /// <summary>La forgia ha lingotti da lavorare, la scorta di palle non è piena, e in stiva c'è posto: le palle occupano più del lingotto.</summary>
        public bool Forging => Player is Ship p && p.cargo[Good.Ingot] >= 1 && Ammo.In(p.cargo) < Ammo.BallsFor(p, p.quota ?? Ammo.Quota)
            && Progress.CargoUsed(p.cargo) + Ammo.BallsPerIngot * Data.Of(Good.Ball).size - Data.Of(Good.Ingot).size <= Data.StatsFor(p).hold;

        /// <summary>Minuti di viveri che porta il "Rifornimento dal nulla".</summary>
        const int RestockMinutes = 20;
        /// <summary>Ciò che arriverebbe adesso con il "Rifornimento dal nulla": dal magazzino del proprio porto più vicino, per quanto ce n'è e quanto ci sta.</summary>
        public (Port port, Goods goods) Restocking()
        {
            var got = new Goods();
            var player = Player;
            Port near = null;
            if (player != null) foreach (var port in OwnPorts) if (near == null || M.Distance(port.dock, player) < M.Distance(near.dock, player)) near = port;
            if (near == null) return (null, got);
            var space = Data.StatsFor(player).hold - Progress.CargoUsed(player.cargo);
            void Take(Good id, double wanted, double most)
            {
                var size = Data.Of(id).size;
                wanted = Math.Min(wanted, most / size);
                var n = Math.Floor(Math.Min(Math.Min(wanted, near.stock[id]), space / size) + 1e-9);
                if (n <= 0) return;
                got[id] += n;
                space -= n * size;
            }
            // Prima le palle, ma al massimo in metà del posto libero; il resto si divide in parti uguali tra cibo, acqua e rum: nessuna merce riempie la stiva da sola.
            var half = space / 2;
            var balls = Ammo.BallsFor(player, player.quota ?? Ammo.Quota) - Ammo.In(player.cargo);
            foreach (var kind in Ammo.Kinds) Take(kind, balls - Ammo.In(got), half - Progress.CargoUsed(got));
            var each = Math.Max(0, space) / Data.Supplies.Length;
            foreach (var id in Data.Supplies) Take(id, Math.Ceiling(Progress.SupplyUse(player.level, id) * (player.boon?.meals ?? 1) * RestockMinutes - player.cargo[id]), each);
            return (near, got);
        }

        /// <summary>Il pulsante del "Rifornimento dal nulla". Falso se non è pronto o se non c'è niente da portare.</summary>
        public bool Restock()
        {
            if (!Data.Gentle || Player == null || ambush != null || study.Level("rifornimento") == 0 || study.restock > 0) return false;
            var (port, goods) = Restocking();
            var some = false;
            foreach (var id in Data.AllGoods)
            {
                if (goods[id] <= 0) continue;
                some = true;
                port.stock[id] -= goods[id];
                Player.cargo[id] += goods[id];
            }
            if (some) study.restock = study.Share("rifornimento") * 100 * 60;
            return some;
        }
    }
}
