using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>Misure di tante isole, per scegliere dove finisce il normale e comincia il difetto: fondali, strade, cose sospese, tempi.</summary>
    static class RilieviProva
    {
        public static void Run(string impronte, int quante)
        {
            GenteProva.Impronte(impronte);
            var salto = int.TryParse(Environment.GetEnvironmentVariable("SALTO"), out var su) ? su : 0;
            var random = new Random(9000 + salto);
            var ricette = Enumerable.Range(0, quante).Select(_ => { var r = Recipe.Any(random.NextDouble); r.rules = Island.NewestRules; return r; }).ToList();
            var tutti = new Dictionary<string, List<(double v, string dove)>>();
            void Nota(string che, double v, string dove) { lock (tutti) { if (!tutti.TryGetValue(che, out var l)) tutti[che] = l = new List<(double, string)>(); l.Add((v, dove)); } }
            Parallel.For(0, quante, new ParallelOptions { MaxDegreeOfParallelism = 8 }, i =>
            {
                var codice = ricette[i].Code;
                var orologio = Stopwatch.StartNew();
                var mondo = ricette[i].Draw();
                Nota("+ secondi per disegnare", orologio.Elapsed.TotalSeconds, codice);
                orologio.Restart();
                var land = new Land(mondo.islands[0], mondo.ports);
                Nota("+ secondi per costruire", orologio.Elapsed.TotalSeconds, codice);
                string Qui(Pt p) => $"{codice} {p.x:0},{p.z:0}";
                foreach (var q in land.quarters)
                {
                    // Il fondo sotto la nave attraccata e davanti al molo.
                    double basso = 99, davanti = 99;
                    for (var fuori = 0.0; fuori <= 60; fuori += 2)
                        for (var lato = -6.0; lato <= 6; lato += 3)
                        {
                            var y = -land.Ground(q.At(-9 - fuori, lato));
                            if (fuori <= 6) basso = Math.Min(basso, y); else davanti = Math.Min(davanti, y);
                        }
                    Nota("- acqua sotto la nave al molo", basso, Qui(q.port.dock));
                    Nota("- acqua sulla rotta dal molo, 60 m", davanti, Qui(q.port.dock));
                    var gate = q.At(18.6, 1);
                    void Strada(string che, Pt a, Pt b)
                    {
                        var dritta = M.Distance(a, b);
                        if (dritta < 6) return;
                        var via = land.walks.Path(land.obstacles.Free(a, Land.Elbows), land.obstacles.Free(b, Land.Elbows));
                        Nota("+ strada / linea d'aria, " + che, Trails.Measure(via) / dritta, Qui(a));
                    }
                    foreach (var h in land.Homes(q))
                    {
                        var porta = Land.DoorOf(h, q.port.owner, 1.3);
                        Strada("casa-piazza", porta, gate);
                        if (q.depot != null) Strada("casa-magazzino", porta, q.depot.yard);
                    }
                    if (q.depot != null) Strada("molo-magazzino", q.At(6, 0), q.depot.yard);
                }
                foreach (var p in land.props)
                {
                    if (p.kind is PropKind.Pier or PropKind.Slip or PropKind.Crag) continue;
                    var y = land.Ground(p.At);
                    Nota("+ sollevato da terra, " + p.kind, p.y - y, Qui(p.At) + " " + p.model);
                    Nota("- affondato in terra, " + p.kind, p.y - y, Qui(p.At) + " " + p.model);
                }
                foreach (var (path, wide) in land.Ways)
                {
                    double stretta = 9, ripida = 0, fine = 0; Prop chi = null; Pt ds = path[0], dr = path[0];
                    var corso = new Course(path);
                    if (corso.length < 2) continue;
                    var prima = land.Ground(corso.At(0).at);
                    for (var s = 0.5; s < corso.length; s += 0.5)
                    {
                        var at = corso.At(s).at;
                        var y = land.Ground(at);
                        if (Math.Abs(y - prima) > ripida) (ripida, dr) = (Math.Abs(y - prima), at);
                        prima = y;
                        // Dentro e davanti agli edifici la via finisce contro una porta: lì non è stretta, è arrivata.
                        if (s < 3 || s > corso.length - 3) continue;
                        var gap = land.obstacles.Gap(at.x, at.z, 3, out var cosa);
                        if (gap < stretta) (stretta, ds, chi, fine) = (gap, at, cosa, corso.length - s);
                    }
                    var tipo = wide > 2 ? "strada" : "sentiero";
                    Nota($"+ gradino su mezzo metro, {tipo}", ripida, Qui(dr));
                    if (stretta < 9) Nota($"- spazio ai lati, {tipo}", stretta, Qui(ds) + $" {chi?.model} a {fine:0.0} dalla fine di {corso.length:0}, passo {(chi == null ? 0 : M.Distance(chi.At, ds)):0.0}");
                }
                var c = mondo.islands[0].center; var raggio = mondo.islands[0].radius + 10;
                for (var x = -raggio; x < raggio; x += 2) for (var z = -raggio; z < raggio; z += 2)
                    { var s = land.At(c.x + x, c.z + z); if (double.IsNaN(s.y) || double.IsInfinity(s.y) || s.y > 60) Nota("+ terreno rotto", s.y, Qui(new Pt(c.x + x, c.z + z))); }
            });
            foreach (var (che, l) in tutti.OrderBy(t => t.Key.Substring(2)))
            {
                // "+" si guarda dalla parte alta, "-" da quella bassa.
                var o = (che[0] == '+' ? l.OrderByDescending(v => v.v) : l.OrderBy(v => v.v)).ToList();
                Console.WriteLine($"{che.Substring(2)}: {l.Count}, metà {o[o.Count / 2].v:0.00}, 1% {o[o.Count / 100].v:0.00}, 0,1% {o[o.Count / 1000].v:0.00}, peggiori " + string.Join("; ", o.Take(che.Contains("stretta") || che.Contains("spazio") || che.Contains("gradino") ? 9 : 3).Select(v => $"{v.v:0.00} {v.dove}")));
            }
        }
    }
}
