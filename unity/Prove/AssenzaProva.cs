using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using Arrg.Regole;

/// <summary>La stessa partita lasciata aperta e chiusa per lo stesso tempo deve finire allo stesso modo.</summary>
static class AssenzaProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static Game Copia(Game g) => new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0);
    static void Passa(Game g, double s, double dt = 1 / 15.0) { for (; s > 1e-9; s -= dt) { g.Step(dt); g.world.events.Clear(); } }

    static Game Avviata(long seme, int porti, int rotte)
    {
        var g = new Game(seme, null, () => 0);
        g.missions.log.met.AddRange(new[] { "salpa", "affonda", "bottino", "porto", "sconfitta" });
        g.SetLevel(12);
        g.FillSupplies();
        foreach (var q in g.world.ports.Take(porti)) { q.owner = Owner.Player; q.truceUntil = double.MaxValue; for (var w = 0; w < 3; w++) q.levels[w] = 3; }
        var suoi = g.world.ports.Take(porti).ToList();
        for (var i = 0; i < rotte; i++)
        {
            var (a, b) = (suoi[i % porti], suoi[(i + 1 + i / porti) % porti]);
            if (a == b) continue;
            var nave = g.AddHelper(Category.Cargo, 8, a.dock);
            g.world.routes.Add(new Route { id = g.world.nextId++, shipId = nave.id, stops = g.fleet.Between(a.id, b.id), level = 8 });
        }
        Passa(g, 5);
        return g;
    }
    static (double casse, double merci, double oro) Conti(Game g) => (g.OwnPorts.Sum(p => p.chest), g.OwnPorts.Sum(p => Data.AllGoods.Sum(x => p.stock[x])), g.world.routes.Sum(r => r.earned));

    /// <summary>Con il gioco aperto: quanto dura davvero un tratto rispetto a strada diviso velocità, e come finiscono gli agguati.</summary>
    static void Misura()
    {
        var tutti = Enumerable.Range(1, int.Parse(Environment.GetEnvironmentVariable("MISURA"))).AsParallel().WithDegreeOfParallelism(14).Select(seme =>
        {
            var g = Avviata(seme, 5, 6); double vero = 0, conto = 0, attesi = 0; int tratti = 0, agguati = 0, persi = 0;
            var via = new Dictionary<int, (double da, double conto)>();
            for (var t = 0.0; t < 1800; t += .1)
            {
                var prima = g.world.routes.ToDictionary(r => r.id, r => r.waiting != null);
                g.Step(.1);
                foreach (var e in g.world.events) { if (e.type == EventType.Raided) agguati++; if (e.type == EventType.Sunk && e.ship.category == Category.Cargo && e.ship.owner == Owner.Player) persi++; }
                g.world.events.Clear();
                foreach (var r in g.world.routes)
                {
                    var nave = g.fleet.ShipOf(r); if (nave == null) { via.Remove(r.id); continue; }
                    if (prima[r.id] && r.waiting == null && !r.fleeing) { var plan = g.fleet.Plan(r); var i = (r.next + r.stops.Count - 1) % r.stops.Count; attesi += plan.risks[i]; via[r.id] = (t, new Passage(nave, nave.path, Data.StatsFor(nave).speed).total); }
                    else if (!prima[r.id] && r.waiting != null && via.TryGetValue(r.id, out var v)) { vero += t - v.da; conto += v.conto; tratti++; via.Remove(r.id); }
                }
            }
            return (vero, conto, tratti, agguati, persi, attesi);
        }).ToList();
        var n = tutti.Sum(x => x.tratti);
        Console.WriteLine($"tratti {n}: veri {tutti.Sum(x => x.vero) / n:0.0} s, contati {tutti.Sum(x => x.conto) / n:0.0} s; agguati {tutti.Sum(x => x.agguati)} (attesi {tutti.Sum(x => x.attesi):0.0}), persi {tutti.Sum(x => x.persi)}");
        foreach (var x in tutti.Where(x => x.tratti > 0).Take(10)) Console.WriteLine($"   {x.tratti} tratti, {x.vero / x.tratti:0.0} / {x.conto / x.tratti:0.0}");
    }

    static void Rotte()
    {
        for (var seme = 1; seme <= 4; seme++)
        {
            var g = Avviata(seme, 5, 6); var a = Copia(g); var b = Copia(g);
            var giri = new int[9];
            for (var t = 0.0; t < 1800; t += .1) { var p = a.world.routes.Select(r => r.waiting != null).ToList(); a.Step(.1); a.world.events.Clear(); for (var i = 0; i < p.Count; i++) if (!p[i] && a.world.routes[i].waiting != null) giri[i]++; }
            for (var i = 0; i < 6; i++) if (giri[i] < 8)
            {
                var x = a.world.routes[i]; var n = a.fleet.ShipOf(x);
                for (var k = 0; k < 4; k++) { Console.WriteLine($"   {seme}.{i} a {n?.x:0.0},{n?.z:0.0} vel {n?.speed:0.0} verso {n?.heading:0.00} via {n?.path.Count} {(n?.path.Count > 0 ? $"{n.path[0].x:0.0},{n.path[0].z:0.0}" : "")} aspetta {x.waiting} fugge {x.fleeing} vicini {string.Join(" ", a.world.ships.Where(o => o != n && M.Distance(o, n) < 15).Select(o => $"{o.owner}/{o.category}/{M.Distance(o, n):0.0}/v{o.speed:0.0}/{a.world.RouteOf(o.id)?.waiting:0}"))} riva {Geo.ShoreDistance(a.world.islands, n):0.0}"); Passa(a, 2); }
            }
            var r = b.Absent(1800);
            for (var i = 0; i < a.world.routes.Count; i++) { var x = a.world.routes[i]; var y = b.world.routes[i]; Console.WriteLine($"{seme}.{i} oro {x.earned:0}/{y.earned:0} arrivi {giri[i]}/- previsti {1800 * x.stops.Count / a.fleet.Plan(x).seconds:0} {string.Join(" ", x.stops.Select(s => s.load + ">" + s.deliver))}"); }
        }
    }

    public static void Run()
    {
        if (Environment.GetEnvironmentVariable("ROTTE") != null) { Rotte(); return; }
        if (Environment.GetEnvironmentVariable("MISURA") != null) { Misura(); return; }
        // La nave in viaggio, da sola.
        foreach (var tempo in new[] { 5.0, 20, 60, 300 })
        {
            var g = Avviata(3, 1, 0); var io = g.Player; g.SailTo(new Pt(io.x + 260, io.z + 40)); Passa(g, 2);
            var a = Copia(g); var b = Copia(g);
            a.world.ships.RemoveAll(s => s.owner == Owner.Enemy && s.category != Category.Tower); a.world.respawns.Clear(); a.world.lairs.Clear();
            Passa(a, tempo); var r = b.Absent(tempo);
            Dice($"viaggio di {tempo} s", M.Distance(a.Player, b.Player) < 2 && Math.Abs(a.Player.cargo[Good.Water] - b.Player.cargo[Good.Water]) < .15 && Math.Abs(a.Player.mood - b.Player.mood) < .5 && Math.Abs(a.world.time - b.world.time) < .1,
                $"distanza {M.Distance(a.Player, b.Player):0.00}, acqua {a.Player.cargo[Good.Water]:0.000}/{b.Player.cargo[Good.Water]:0.000}, umore {a.Player.mood:0.0}/{b.Player.mood:0.0}, ora {a.world.time:0.0}/{b.world.time:0.0}");
        }
        {
            var g = Avviata(3, 1, 0); g.SailTo(new Pt(g.Player.x + 90, g.Player.z)); Passa(g, 15); g.DockAt(g.NearestPort().id); g.Player.hp *= .5;
            var b = Copia(g); var r = b.Absent(600);
            Dice("arriva in porto, attracca e si ripara", b.Player.docked && r.reached != null && b.Player.hp > g.Player.hp * 1.9, $"vita {g.Player.hp:0} -> {b.Player.hp:0}");
        }
        // Porti e mercantili: media su più mondi, perché i rischi sono a caso.
        double ca = 0, ma = 0, oa = 0, cb = 0, mb = 0, ob = 0; int pa = 0, pb = 0;
        var tutti = Enumerable.Range(1, 12).AsParallel().Select(seme =>
        {
            var g = Avviata(seme, 5, 6); var a = Copia(g); var b = Copia(g);
            Passa(a, 1800, 1 / 10.0); b.Absent(1800);
            int Navi(Game x) => x.world.routes.Count(r => x.fleet.ShipOf(r) == null);
            return (Conti(a), Conti(b), Navi(a), Navi(b));
        }).ToList();
        foreach (var (a, b, na, nb) in tutti) { ca += a.casse; ma += a.merci; oa += a.oro; cb += b.casse; mb += b.merci; ob += b.oro; pa += na; pb += nb; }
        bool Vicini(double x, double y, double parte) => Math.Abs(x - y) <= parte * Math.Max(1, Math.Max(x, y));
        Dice("casse dei porti dopo mezz'ora", Vicini(ca, cb, .05), $"{ca:0} / {cb:0}");
        Dice("merci nei magazzini", Vicini(ma, mb, .1), $"{ma:0} / {mb:0}");
        Dice("oro delle rotte", Vicini(oa, ob, .15), $"{oa:0} / {ob:0}");
        Console.WriteLine($"      mercantili persi su 72: {pa} con il gioco aperto, {pb} chiuso");
        // La battaglia sospesa.
        {
            var g = Avviata(3, 1, 0); g.Teleport(new Pt(g.Player.x + 260, g.Player.z)); var io = g.Player;
            var foe = g.Summon(Category.Flagship, 10, 20); g.Attack(foe.id); g.Provoke(foe, io.id);
            Passa(g, 3); foe.hp *= .7;
            Dice("si combatte", g.InBattle);
            var b = Copia(g); var ora = b.world.time; var r = b.Absent(5000);
            var suo = b.world.ships.Find(s => s.id == b.Player.targetId);
            Dice("la battaglia riprende uguale", r.battle && suo != null && suo.targetId == b.Player.id && Math.Abs(suo.hp - foe.hp) < 1 && M.Distance(suo, foe) < 1 && M.Distance(b.Player, io) < 1 && b.InBattle, $"{r.battle} {suo?.hp:0}/{foe.hp:0}");
            Dice("alla stessa ora", Math.Abs((b.world.time - ora) % Monsters.Day) < .01 && b.world.time - ora >= 5000, $"{b.world.time - ora:0}");
            Passa(b, 1); Dice("e continua", b.InBattle || b.Player == null);
        }
        {
            var g = Avviata(3, 1, 0); var covo = g.world.lairs[0]; g.lairs.Call(covo, Category.Octopus, 9); var m = g.world.ShipBy(covo.shipId);
            g.Teleport(new Pt(m.x + 16, m.z)); g.Attack(m.id); g.Provoke(m, g.Player.id); Passa(g, 1);
            var b = Copia(g); b.Absent(100); Passa(b, .5);
            Dice("anche con un mostro", b.Player != null && b.world.ships.Exists(s => s.IsBeast && s.targetId == b.Player.id && s.category == Category.Octopus), $"in battaglia prima {g.InBattle}");
        }
        foreach (var giorni in new[] { 1.0, 7, 60 })
        {
            var g = Avviata(5, 10, 40); var c = Stopwatch.StartNew(); var r = g.Absent(giorni * 86400);
            Console.WriteLine($"      {giorni} giorni: {c.ElapsedMilliseconds} ms, oro {r.sold:0}, persi {r.lost}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : $"{male} FALLITI");
    }
}
