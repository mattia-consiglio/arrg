using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>Le isole di prova: il codice le rifà identiche, e quante hanno difetti. Con 0 si guardano le isole vere.</summary>
    static class RicetteProva
    {
        static readonly int Regole = int.TryParse(Environment.GetEnvironmentVariable("REGOLE"), out var r) ? r : Island.NewestRules;

        /// <summary>MARE=n: le isole vere di quel mare, dove alcuni porti lavorano cotone e oro.</summary>
        internal static readonly int Mare = int.TryParse(Environment.GetEnvironmentVariable("MARE"), out var m) ? m : 1;
        public static void Run(string impronte, int quante, double secondi)
        {
            GenteProva.Impronte(impronte);
            // Con SALTO si provano isole mai viste: le regole non devono imparare a memoria sempre le stesse.
            var salto = int.TryParse(Environment.GetEnvironmentVariable("SALTO"), out var su) ? su : 0;
            var random = new Random(7 + salto);
            var bene = true;
            void Vero(bool ok, string cosa) { if (!ok) { bene = false; Console.WriteLine("FALLITO " + cosa); } }
            for (var i = 0; i < 200; i++)
            {
                var r = Recipe.Any(random.NextDouble);
                var letta = Recipe.Read(" " + r.Code.ToLower() + "\n", out var g);
                Vero(letta != null && letta.Code == r.Code && g == Recipe.Generator, r.Code);
            }
            foreach (var no in new[] { null, "", "ciao", "ISOLA-1-0-0", "ISOLA-1-00000-99999999999999", "ISOLA-X-00000-00000100000000" }) Vero(Recipe.Read(no, out _) == null, "codice sbagliato accettato: " + no);
            string Impronta(Land l) => string.Join(";", l.props.Select(p => $"{p.model} {p.x:F3} {p.y:F3} {p.z:F3} {p.yaw:F3}"));
            var giochi = new List<(string nome, Func<Land> terra)>();
            var come = new int[4];
            Land Conta(Shore s, int quale) { var l = new Land(s.islands[quale], s.ports); System.Threading.Interlocked.Increment(ref come[s.mends.TryGetValue(l.island.id, out var m) ? (int)m : 0]); return l; }
            var veloce = Environment.GetEnvironmentVariable("VELOCE") != null; // solo i difetti, senza le altre misure
            if (quante > 0 && !veloce)
            {
                // Quanti porti si perdono perché non ci stanno, e quanto ci vuole a disegnare un'isola con un filo solo.
                int chiesti = 0, persi = 0; double peggio = 0;
                var uno = System.Diagnostics.Stopwatch.StartNew();
                for (var i = 0; i < 100; i++) { var r = Recipe.Any(random.NextDouble); r.rules = Regole; var da = uno.Elapsed.TotalMilliseconds; r.Draw(); peggio = Math.Max(peggio, uno.Elapsed.TotalMilliseconds - da); chiesti += r.ports; persi += r.Left; }
                Console.WriteLine($"100 isole: {chiesti} porti chiesti, {persi} non ci stavano; {uno.Elapsed.TotalMilliseconds / 100:0} ms l'una, la peggiore {peggio:0} ms");
            }
            if (quante > 0)
                for (var i = 0; i < quante; i++)
                {
                    var r = Recipe.Any(random.NextDouble);
                    r.rules = Regole;
                    giochi.Add((r.Code, () => { var s = Shore.Found(1, 1, true, null, r); return Conta(s, 0); }));
                    if (i < 3) Vero(Impronta(giochi[i].terra()) == Impronta(giochi[i].terra()), "non si rifà uguale " + r.Code);
                }
            else for (var i = 0; i < -quante; i++) { var seme = i + 1 + salto * 1000; for (var k = 0; k < 4; k++) { var quale = k; giochi.Add(($"vera {seme}/{k + 1}", () => { var s = Shore.Found(Mare, seme, true, null, null, Regole); return Conta(s, quale); })); } }
            for (var i = 0; i < 12 && !veloce; i++) { var g = new Game(1, null, () => 0, Recipe.Any(random.NextDouble)); for (var k = 0; k < 300; k++) g.Step(0.1); }
            var conti = new Dictionary<Flaw.Kind, int>();
            var esempi = new Dictionary<Flaw.Kind, List<string>>();
            Array.Clear(come, 0, 3);
            // Quanto è lontana ogni fermata dei carretti dal magazzino, e quanto ci mettono i facchini.
            var lontane = new List<double>(); var soste = new List<double>(); var piene = 0;
            Wagon.Left = (t, tutto) => { lock (soste) { soste.Add(t); if (tutto) piene++; } };
            // CAMBIA=mio|loro|bottega: la partita riaperta dopo che un porto ha cambiato padrone o mestiere. L'isola dev'essere la stessa di prima, e senza difetti.
            var cambia = Environment.GetEnvironmentVariable("CAMBIA");
            int mossi = 0, giri = int.TryParse(Environment.GetEnvironmentVariable("GIRI"), out var gg) ? gg : 1;
            Land Cambia(Land l, string nome)
            {
                string Dove(Land t) => string.Join(";", t.props.Where(p => p.kind != PropKind.Plant && p.kind != PropKind.Annex && p.kind != PropKind.Barrels && p.kind != PropKind.Rock).Select(p => $"{p.kind} {p.x:F2} {p.z:F2} {p.yaw:F2}"));
                var prima = Dove(l);
                var porti = l.quarters.Select(q => q.port).ToList();
                foreach (var p in porti)
                    if (cambia == "bottega") { if (p.crafts?.Length > 0) p.step = p.crafts[(Array.IndexOf(p.crafts, p.step) + giri) % p.crafts.Length]; }
                    else p.owner = cambia == "mio" ? Owner.Player : Owner.Enemy;
                var dopo = new Land(l.island, porti);
                if (Dove(dopo) != prima) { if (System.Threading.Interlocked.Increment(ref mossi) <= 4) { string[] x = prima.Split(';'), y = Dove(dopo).Split(';'); Console.WriteLine($"  {nome}: non è più uguale, {x.Length} e {y.Length} cose; " + string.Join(" | ", x.Except(y).Take(3)) + " ora " + string.Join(" | ", y.Except(x).Take(3))); } }
                return dopo;
            }
            var orologio = System.Diagnostics.Stopwatch.StartNew();
            int sane = 0;
            Parallel.ForEach(giochi, new ParallelOptions { MaxDegreeOfParallelism = int.TryParse(Environment.GetEnvironmentVariable("INSIEME"), out var insieme) ? insieme : Math.Max(1, Environment.ProcessorCount - 4) }, v =>
            {
                List<Flaw> f;
                try { var l = v.terra(); if (cambia != null) l = Cambia(l, v.nome); foreach (var w in Wagon.Of(l, new Crowd())) lock (lontane) lontane.AddRange(w.Walks.Select(x => x.far)); f = Inspector.Look(l); if (secondi > 0) f.AddRange(Inspector.Live(l, secondi)); }
                catch (Exception e) { lock (conti) { bene = false; Console.WriteLine("ERRORE " + v.nome + " " + e); } return; }
                lock (conti)
                {
                    if (f.Count == 0) sane++;
                    foreach (var g in f.GroupBy(x => x.kind)) { conti[g.Key] = (conti.TryGetValue(g.Key, out var n) ? n : 0) + 1; if (!esempi.TryGetValue(g.Key, out var l)) esempi[g.Key] = l = new List<string>(); if (l.Count < (Environment.GetEnvironmentVariable("DOVE") == null ? 9 : 400)) l.Add($"{v.nome}: {g.First().text} ({g.First().at.x:F1} {g.First().at.z:F1}), {g.Count()} volte"); }
                }
            });
            if (Environment.GetEnvironmentVariable("MOSTRA") is string quella && Recipe.Read(quella, out _) is Recipe una) giochi.Add((quella, () => { var s = Shore.Found(1, 1, true, null, una); return new Land(s.islands[0], s.ports); }));
            if (Environment.GetEnvironmentVariable("MOSTRA") is string chi) foreach (var v in giochi.Where(v => v.nome == chi)) { var l = v.terra(); foreach (var f in Inspector.Look(l)) Console.WriteLine("  " + f.text); foreach (var q in l.quarters) { Console.WriteLine($"{q.port.name} lavoro {q.work} sito {q.site.x:F0} {q.site.z:F0} molo {q.port.dock.x:F0} {q.port.dock.z:F0} seconda {(q.annex == null ? "-" : $"{q.annex.inland} {q.annex.side}")} case {l.Homes(q).Count()} magazzino {(q.depot == null ? "no" : "sì")} cantiere {q.port.shipyard}"); foreach (var (d, lato) in new[] { (3.0, 0.3), (6.0, 0.0), (10.0, 0.5), (13.0, 1.0), (18.6, 1.0), (24.0, 1.0) }) { var p = q.At(d, lato); var a = l.At(p.x, p.z); Console.Write($"   {d}: y {a.y:F2} dentro {a.inland:F1} ostacolo {l.obstacles.Hit(p.x, p.z, .4)} libero {l.Free(p)};"); } Console.WriteLine(); } for (var z = 40; z >= -40; z -= 2) { var riga = ""; for (var x = -60; x <= 60; x++) { var p = new Pt(l.island.center.x + x * l.island.radius / 60, l.island.center.z + z * l.island.radius / 40); riga += l.obstacles.Hit(p.x, p.z, .3) ? "#" : l.Ground(p) < 0 ? " " : l.OnPath(p, .2) ? "+" : "."; } Console.WriteLine(riga); } }
            Console.WriteLine($"{giochi.Count} isole, {sane} senza difetti, {orologio.ElapsedMilliseconds} ms; nate giuste {come[0]}, con i moli girati {come[1]}, ridisegnate {come[2]}, piu grandi {come[3]}");
            lontane.Sort(); soste.Sort();
            if (lontane.Count > 0) Console.WriteLine($"fermate {lontane.Count}, senza magazzino {lontane.Count(x => x < 0)}, a più di {Wagon.Carry} metri {lontane.Count(x => x > Wagon.Carry)}; a metà {lontane[lontane.Count / 2]:0.0} m, la peggiore su dieci {lontane[lontane.Count * 9 / 10]:0.0} m");
            if (soste.Count > 0) Console.WriteLine($"stalle: fermate piccole {Barn.Tally[0]}, grandi {Barn.Tally[1]}, non si entra {Barn.Tally[2]}, non si esce {Barn.Tally[3]}, buone {Barn.Tally[4]}; notti {Barn.Tally[5]}, mattine {Barn.Tally[6]}");
            if (soste.Count > 0) Console.WriteLine($"soste {soste.Count}, complete {piene}; a metà {soste[soste.Count / 2]:0} s, la peggiore su dieci {soste[soste.Count * 9 / 10]:0} s");
            foreach (var c in conti.OrderByDescending(c => c.Value)) { Console.WriteLine($"  {Inspector.NameOf(c.Key)}: {c.Value} isole"); foreach (var e in esempi[c.Key]) Console.WriteLine("      " + e); }
            if (cambia != null) Console.WriteLine($"isole che cambiano forma: {mossi}");
            Console.WriteLine(bene ? "TUTTO BENE" : "FALLITO");
        }
    }
}
