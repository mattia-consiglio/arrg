using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Arrg.Regole;

namespace Prove
{
    /// <summary>La stessa partita a caso di confronto/traccia.mjs, comando per comando.</summary>
    static class Traccia
    {
        static BinaryWriter output;
        static long dice;
        static double R() => M.NextRandom(ref dice);
        static T Pick<T>(IList<T> list) => list[(int)Math.Floor(R() * list.Count)];
        static double N(int? v) => v ?? -1;
        static double N(double? v) => v ?? -1;
        static double N(bool v) => v ? 1 : 0;

        static void Dump(Game game, int tick)
        {
            var w = game.world;
            var o = new List<double> { tick, w.time, (int)w.seed, w.nextId, N(w.siege?.portId), N(w.playerRespawn), w.seas.Count, w.lairs.Count, game.vision.known, w.respawns.Count, w.ships.Count };
            double Sum(Goods goods) { var sum = 0.0; for (var i = 0; i < goods.v.Length; i++) sum += goods.v[i] * (i + 1); return sum; }
            foreach (var s in w.ships)
                o.AddRange(new[] { s.id, (int)s.category, N(s.owner == Owner.Enemy), s.level, s.x, s.z, s.heading, s.speed, s.hp, s.gold, s.xp, s.mood, Sum(s.cargo), N(s.targetId), N(s.chasing), s.path.Count, s.aggro, s.reloadLeft, N(s.dockPort), N(s.docked), N(s.guards), N(s.raids), s.dash });
            o.Add(w.shots.Count);
            foreach (var s in w.shots) o.AddRange(new[] { s.id, s.time, s.delay, s.end.x, s.end.z, s.damage });
            o.Add(w.barrels.Count);
            foreach (var b in w.barrels) o.AddRange(new[] { b.id, b.x, b.z, b.life, b.gold, b.amount });
            o.Add(w.ports.Count);
            foreach (var p in w.ports) o.AddRange(new[] { p.id, N(p.owner == Owner.Enemy), p.chest, Sum(p.stock), p.levels[0] * 1000 + p.levels[1] * 100 + p.levels[2] * 10 + p.levels[3], p.dock.x, p.dock.z, p.dockHeading });
            foreach (var l in w.lairs) o.AddRange(new[] { l.id, l.x, l.z, l.level, l.left, N(l.shipId) });
            o.Add(w.routes.Count);
            foreach (var t in w.routes) o.AddRange(new[] { t.id, t.shipId, t.next, N(t.waiting), t.earned, t.losses, t.stops.Count });
            o.Add(w.events.Count);
            w.events.Clear();
            output.Write((double)o.Count);
            foreach (var v in o) output.Write(v);
        }

        static void Command(Game game)
        {
            var w = game.world;
            var p = game.Player;
            var own = game.OwnPorts;
            var mine = w.ships.FindAll(s => s.owner == Owner.Player && s.id != w.playerId && s.category != Category.Tower);
            var c = (int)Math.Floor(R() * 34);
            if (p == null) return;
            if (c == 0) { var x = p.x + (R() - 0.5) * 300; game.SailTo(new Pt(x, p.z + (R() - 0.5) * 300)); }
            else if (c == 1) game.DockAt(Pick(own).id);
            else if (c == 2) { var near = w.ships.FindAll(s => s.owner == Owner.Enemy && M.Distance(s, p) < 200); if (near.Count > 0) game.Attack(Pick(near).id); }
            else if (c == 3) game.Disengage();
            else if (c == 4) game.Conquer();
            else if (c == 5) { var t = new Goods(); t[Good.Food] = 5; t[Good.Water] = 5; t[Good.Rum] = 2; game.Trade(t); }
            else if (c == 6) game.BuyGear((GearId)(int)Math.Floor(R() * 4));
            else if (c == 7) game.Upgrade((WorksId)(int)Math.Floor(R() * 4));
            else if (c == 8) { game.Teleport(own[0].dock); game.DockAt(own[0].id); }
            else if (c == 9) { game.BuyTrader(); game.BuyWarship(R() < 0.5 ? Category.Ward : Category.Bomb); }
            else if (c == 10)
            {
                if (mine.Count == 0) return;
                var s = Pick(mine);
                var k = (PostKind)(int)Math.Floor(R() * 3);
                game.Order(s.id, new Post(k, k == PostKind.Follow ? 0 : k == PostKind.Guard ? Pick(own).id : w.routes.Count > 0 ? w.routes[0].id : 0));
            }
            else if (c == 11 || c == 12)
            {
                if (w.routes.Count == 0) return;
                var t = Pick(w.routes);
                int a = Pick(own).id, b = Pick(own).id;
                var k = (int)Math.Floor(R() * 3);
                t.renew = true;
                game.SetStops(t.id, k == 0 ? game.fleet.Between(a, b) : k == 1 ? game.fleet.Collection(a) : game.fleet.Distribution(Pick(Data.AllGoods), a));
            }
            else if (c == 13) { if (w.routes.Count > 0) game.UpgradeTrader(Pick(w.routes).id); }
            else if (c == 14) { if (mine.Count > 0) game.UpgradeWarship(Pick(mine).id); }
            else if (c == 15) { if (mine.Count > 0) { var s = Pick(mine); game.Refit(s.id, new[] { Category.Cargo, Category.Ward, Category.Bomb }[(int)Math.Floor(R() * 3)]); } }
            else if (c == 16) { if (mine.Count > 0 && R() < 0.3) game.SellShip(Pick(mine).id); }
            else if (c == 17) { if (w.routes.Count > 0 && R() < 0.3) game.PutOnSale(Pick(w.routes).id); }
            else if (c == 18) { game.RepairNow(); game.Dash(); }
            else if (c == 19) game.Teleport(Pick(w.ports).dock);
            else if (c >= 20 && c <= 22)
            {
                var foes = w.ports.FindAll(q => q.owner == Owner.Enemy);
                if (foes.Count == 0) return;
                var q = Pick(foes);
                w.ships = w.ships.FindAll(s => s.guards != q.id);
                game.Teleport(q.dock);
                game.Conquer();
                game.DockAt(q.id);
            }
            else if (c == 23) { game.SetLevel(1 + (int)Math.Floor(R() * 20)); p.gold += 5000; }
            else if (c == 24)
            {
                if (R() < 0.5) game.Hunt(null, Pick(w.lairs).id);
                else { var foes = w.ships.FindAll(s => s.owner == Owner.Enemy); var id = Pick(foes).id; game.Hunt(id, null, R() < 0.5); }
            }
            else if (c == 25) { if (mine.Count > 0) game.Escort(Pick(mine).id); }
            else if (c == 26) { game.Teleport(Pick(w.lairs).At); game.Call((Category)(6 + (int)Math.Floor(R() * 7))); }
            else if (c == 27) game.SetHour(Math.Floor(R() * 24));
            else if (c == 28) { var g = Pick(Data.AllGoods); game.MoveGoods(g, Math.Floor(R() * 20) - 10); }
            else if (c == 29) { int a = (int)Math.Floor(R() * p.level), b = (int)Math.Floor(R() * p.level); game.AssignPoints(new StatPoints(a, b, p.points.Spent - a - b)); }
            else if (c == 30) { if (R() < 0.3) game.Surrender(Pick(own).id); game.SetShare(R()); }
            else if (c == 31) { if (R() < 0.5) game.sieges.Launch(Pick(own)); else game.factions.Launch(p); }
            else if (c == 32) { foreach (var q in own) foreach (var g in Data.AllGoods) q.stock[g] += 10; game.Away(900); }
            else if (c == 33) { var boss = w.ships.Find(s => s.category == Category.Boss); if (boss != null) { boss.hp = 1; game.Teleport(boss); game.Attack(boss.id); } }
        }

        /// <summary>Riprende la partita salvata dal browser, scrive come va avanti e la salva di nuovo per il browser.</summary>
        public static void Resume(string seed, string dir)
        {
            var found = SaveText.Read(File.ReadAllText($"{dir}/{seed}.browser.json"), out var problem) ?? throw new Exception(problem);
            var game = new Game(1, found.game, () => 1.8e12);
            // Appena ripresa e salvata di nuovo, la partita deve restare la stessa.
            File.WriteAllText($"{dir}/{seed}.cs.json", SaveText.Write(found.game, 1.8e12));
            using (output = new BinaryWriter(File.Create($"{dir}/{seed}.scrivi.cs.bin")))
            {
                Dump(game, 0);
                for (var i = 1; i <= 900; i++) { game.Step(1 / 30.0); if (i % 15 == 0) Dump(game, i); }
            }
            // La partita andata avanti in C# passa al browser.
            while (game.Player == null) game.Step(1 / 30.0);
            var saved = game.Save();
            File.WriteAllText($"{dir}/{seed}.cs.json", SaveText.Write(saved, 1.8e12));
            var again = new Game(1, SaveText.Read(File.ReadAllText($"{dir}/{seed}.cs.json"), out _).game, () => 1.8e12);
            using (output = new BinaryWriter(File.Create($"{dir}/{seed}.leggi.cs.bin")))
            {
                Dump(again, 0);
                for (var i = 1; i <= 900; i++) { again.Step(1 / 30.0); if (i % 15 == 0) Dump(again, i); }
            }
        }

        public static void Run(int seed, double seconds, string file)
        {
            dice = seed * 101 + 5;
            using (output = new BinaryWriter(new BufferedStream(File.Create(file), 1 << 20)))
            {
                var game = new Game(seed, null, () => 1.8e12);
                Dump(game, 0);
                var ticks = (int)Math.Floor(seconds * 30);
                var watch = System.Diagnostics.Stopwatch.StartNew();
                for (var i = 1; i <= ticks; i++)
                {
                    game.Step(1 / 30.0);
                    if (i % 45 == 0) Command(game);
                    if (i % 15 == 0) Dump(game, i);
                }
                Console.WriteLine($"C#      {watch.ElapsedMilliseconds} ms, livello {game.Player?.level} porti {game.OwnPorts.Count} mari {game.world.seas.Count}");
            }
        }
    }
}
