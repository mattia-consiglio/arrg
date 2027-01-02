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
        /// <summary>Quante volte è successa ogni cosa: ciò che manca dall'elenco non è stato messo alla prova.</summary>
        static readonly SortedDictionary<EventType, int> seen = new SortedDictionary<EventType, int>();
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
                o.AddRange(new[] { s.id, (int)s.category, N(s.owner == Owner.Enemy), s.level, s.x, s.z, s.heading, s.speed, s.hp, s.gold, s.xp, s.mood, Sum(s.cargo), N(s.targetId), N(s.chasing), s.path.Count, s.aggro, s.reloadLeft, N(s.dockPort), N(s.docked), N(s.guards), N(s.raids), s.dash, s.ammo == null ? -1 : (int)s.ammo, N(s.stripping) });
            o.Add(w.shots.Count);
            foreach (var s in w.shots) o.AddRange(new[] { s.id, s.time, s.delay, s.end.x, s.end.z, s.damage });
            o.Add(w.barrels.Count);
            foreach (var b in w.barrels) o.AddRange(new[] { b.id, b.x, b.z, b.life, b.gold, b.amount });
            o.Add(w.ports.Count);
            foreach (var p in w.ports) o.AddRange(new[] { p.id, N(p.owner == Owner.Enemy), p.chest, Sum(p.stock), p.levels[0] * 1000 + p.levels[1] * 100 + p.levels[2] * 10 + p.levels[3], p.dock.x, p.dock.z, p.dockHeading, p.refit, p.shelf, p.goal, p.contact.trust, p.contact.bought, p.contact.sold, p.welcome, p.step == null ? -1 : (int)p.step.to });
            foreach (var l in w.lairs) o.AddRange(new[] { l.id, l.x, l.z, l.level, l.left, N(l.shipId) });
            o.Add(w.routes.Count);
            foreach (var t in w.routes) o.AddRange(new[] { t.id, t.shipId, t.next, N(t.waiting), t.earned, t.losses, t.stops.Count, t.stops.Count > 1 ? game.fleet.Plan(t).seconds : 0, game.fleet.Lingers(t) });
            // I consigli per una rotta, con una merce diversa ogni volta.
            var asked = w.routes.Count == 0 ? null : w.routes[(int)w.time % w.routes.Count];
            var good = (Good)((int)(w.time / 5) % Data.GoodCount);
            if (asked != null && game.fleet.ShipOf(asked) != null)
            {
                var sources = w.ports.FindAll(p => p.owner == Owner.Player && Itinerary.LoadsAt(p).Contains(good)).Concat(w.ports.FindAll(p => game.Smuggles(p.id) && Smuggling.OffersOf(p).Contains(good))).ToList();
                foreach (var x in Advice.Suggest(game, asked, good, sources))
                {
                    o.AddRange(new[] { x.from, x.to, x.served, x.seconds, x.chance, x.gold, x.caught, N(x.later), x.back == null ? -1 : (int)x.back });
                    foreach (var y in x.reasons) o.AddRange(new[] { (int)y.kind, y.port.id, y.amount });
                }
                if (asked.stops.Count > 1) { var f = Advice.Tell(game, game.fleet.ShipOf(asked), asked.stops, 200); o.AddRange(new[] { f.paid, f.earned, f.later, f.stake, f.caught, f.deals.Count }); }
            }
            var log = game.missions.log;
            var current = game.missions.Current;
            var aim = current?.aim?.Invoke(game);
            var how = current?.progress?.Invoke(game);
            o.AddRange(new[] { log.met.Count, log.claimed.Count, log.taken.Count, log.counts.Values.Sum(), N(aim?.at.x), N(aim?.at.z), N(how?.now), N(how?.goal), game.missions.Fresh });
            o.Add(w.events.Count);
            foreach (var e in w.events) seen[e.type] = (seen.TryGetValue(e.type, out var times) ? times : 0) + 1;
            w.events.Clear();
            output.Write((double)o.Count);
            foreach (var v in o) output.Write(v);
        }

        internal static void Seed(int seed) => dice = seed * 101 + 5;

        internal static void Command(Game game)
        {
            var w = game.world;
            var p = game.Player;
            var own = game.OwnPorts;
            var mine = w.ships.FindAll(s => s.owner == Owner.Player && s.id != w.playerId && s.category != Category.Tower);
            var c = (int)Math.Floor(R() * 54);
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
                // Una rotta già scelta di solito si lascia lavorare.
                if (t.stops.Count > 1 && R() < 0.8) return;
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
            else if (c == 31) { if (R() < 0.5) { if (own.Count > 1) game.sieges.Launch(Pick(own.GetRange(1, own.Count - 1))); } else game.factions.Launch(p); }
            else if (c == 32) { foreach (var q in own) foreach (var g in Data.AllGoods) q.stock[g] += 10; game.Absent(900); }
            else if (c == 33) { var boss = w.ships.Find(s => s.category == Category.Boss); if (boss != null) { boss.hp = 1; game.Teleport(boss); game.Attack(boss.id); } }
            else if (c == 34) { if (!game.Strip(true)) foreach (var g in Ammo.Kinds) p.cargo[g] = 0; }
            else if (c == 35) { var g = Pick(Data.AllGoods); game.Scrap(g, 1 + Math.Floor(R() * 9)); }
            else if (c == 36) game.Prefer(new Good?[] { null, Good.Ball, Good.Bound, Good.Scrap }[(int)Math.Floor(R() * 4)]);
            else if (c == 37) game.SetQuota(Math.Floor(R() * 20));
            else if (c == 38) { if (game.Port != null) game.ChooseCraft(Pick(game.Port.crafts).to); }
            else if (c == 39) { var q = Pick(own); game.SetGoal(q.id, Math.Floor(R() * 300)); game.SetWorkshop(q.id, new WorkshopId?[] { null, WorkshopId.Wood, WorkshopId.Iron, WorkshopId.Both }[(int)Math.Floor(R() * 4)]); }
            else if (c >= 40 && c <= 42)
            {
                var foes = w.ports.FindAll(q => q.owner == Owner.Enemy && game.Smuggles(q.id));
                if (w.routes.Count == 0 || foes.Count == 0) return;
                var t = Pick(w.routes);
                if (t.stops.Count > 1 && R() < 0.8) return;
                Port a = Pick(foes), b = Pick(own);
                var load = Pick(Data.AllGoods);
                foreach (var g in Data.AllGoods) b.stock[g] += 20;
                var there = new Stop(a.id, R() < 0.7 ? a.makes?.good ?? a.turns?.to ?? a.step?.to : null) { dose = Smuggling.Doses[(int)Math.Floor(R() * 3)], dark = R() < 0.5 };
                var here = new Stop(b.id, load) { least = R() < 0.5 ? 10 : 0 };
                game.SetStops(t.id, R() < 0.5 ? new List<Stop> { there, here } : new List<Stop> { here, there });
            }
            else if (c == 43) { foreach (var m in game.missions.Owed) game.missions.Claim(m.id); }
            else if (c == 44)
            {
                var all = new[] { "cinque-1", "dieci-barili", "dieci-2", "tre-porti", "migliora", "guerra", "mostro", "cinque-mostri" };
                foreach (var id in all) if (R() < 0.6) game.missions.Accept(id);
                if (R() < 0.2) game.missions.Leave(Pick(all));
                game.missions.MarkSeen();
            }
            else if (c == 45) { var t = new Goods(); t[Good.Ball] = Math.Floor(R() * 60) - 20; game.Trade(t); game.MoveGoods(Good.Ball, Math.Floor(R() * 80) - 40); }
            else if (c >= 49)
            {
                // Un contrabbandiere già arrivato: a piedi ci vorrebbero troppi minuti.
                foreach (var t in w.routes)
                {
                    var i = t.stops.FindIndex(x => w.PortBy(x.portId).owner == Owner.Enemy);
                    var ship = w.ShipBy(t.shipId);
                    if (i < 0 || ship == null) continue;
                    var at = game.fleet.Berth(w.PortBy(t.stops[i].portId), t);
                    ship.x = at.x;
                    ship.z = at.z;
                    ship.path = new List<Pt>();
                    t.next = i;
                    t.waiting = null;
                    var load = t.stops[(i + 1) % t.stops.Count].load;
                    if (load != null) ship.cargo[load.Value] += 5;
                }
            }
            else if (c >= 46)
            {
                // Navi nuove, da un cantiere che ha tutto ciò che serve.
                var yard = own.Find(q => q.shipyard);
                if (yard == null) return;
                game.Teleport(yard.dock);
                p.dockPort = yard.id;
                p.docked = true;
                p.gold += 5000;
                foreach (var g in Data.AllGoods) yard.stock[g] += 40;
                for (var i = 0; i < 4; i++) game.BuyTrader();
                game.BuyWarship(R() < 0.5 ? Category.Ward : Category.Bomb);
            }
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
                Console.WriteLine($"C#      {watch.ElapsedMilliseconds} ms, livello {game.Player?.level} porti {game.OwnPorts.Count} mari {game.world.seas.Count}, missioni {game.missions.log.met.Count}");
                Console.WriteLine(string.Join(", ", seen.Select(p => $"{p.Key} {p.Value}")));
            }
        }
    }
}
