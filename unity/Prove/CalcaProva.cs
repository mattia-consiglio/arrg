using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>Tutto un paese ammucchiato apposta in un punto, ognuno con un posto diverso dove andare: quanto ci mette la calca a sciogliersi, e se qualcuno resta dentro.</summary>
    static class CalcaProva
    {
        public static void Run(string impronte)
        {
            GenteProva.Impronte(impronte);
            var bene = true;
            foreach (var modo in new[] { "stretti, uno accanto all'altro", "tutti nello stesso punto", "addosso a una casa" })
            {
                var tempi = new List<double>(); var ultimi = new List<double>(); int fermi = 0, fusi = 0, gente = 0, dentro = 0; var peggiore = "";
                var lavori = new List<(int seme, int isola)>();
                for (var seme = 1; seme <= 12; seme++) for (var i = 0; i < 4; i++) lavori.Add((seme, i));
                Parallel.ForEach(lavori, new ParallelOptions { MaxDegreeOfParallelism = Math.Max(1, Environment.ProcessorCount - 4) }, l =>
                {
                    var s = Shore.Found(1, l.seme, true, null);
                    var land = new Land(s.islands[l.isola], s.ports);
                    foreach (var q in land.quarters)
                    {
                        var random = new Random(l.seme * 100 + q.port.id);
                        var folk = new Townsfolk(q, land, new Crowd());
                        var hour = new Hour { work = true, step = true };
                        var t = 0.0;
                        for (var i = 0; i < 50; i++) folk.Update(t += 0.1, 0.1, hour);
                        var presi = folk.people.Where(p => !p.hidden && !p.Busy && p.Doing?.file != true).Take(16).ToList();
                        if (presi.Count < 8) continue;
                        var home = land.Homes(q).FirstOrDefault();
                        var centro = land.obstacles.Free(modo.StartsWith("addosso") ? Land.Facing(home.at, home.yaw, 0, 4) : q.At(18.6, 1), 0.5);
                        // A chiocciola, sulle caselle libere più vicine.
                        var posti = new List<Pt>();
                        for (var r = 0.0; posti.Count < presi.Count && r < 9; r += 0.72)
                            for (var k = 0; k < Math.Max(1, (int)(r * M.TAU / 0.76)) && posti.Count < presi.Count; k++)
                            {
                                var a = k * 0.76 / Math.Max(0.76, r);
                                var p = new Pt(centro.x + Math.Sin(a) * r, centro.z + Math.Cos(a) * r);
                                if (!land.obstacles.Hit(p.x, p.z, 0.3)) posti.Add(p);
                            }
                        // Chi non è stato preso esce di scena, così si misura solo la calca.
                        var da = new Dictionary<Person, Pt>();
                        for (var i = 0; i < posti.Count; i++)
                        {
                            Pt meta = centro;
                            for (var prove = 0; prove < 40; prove++)
                            {
                                var a = random.NextDouble() * M.TAU;
                                meta = new Pt(centro.x + Math.Sin(a) * 14, centro.z + Math.Cos(a) * 14);
                                if (land.Free(meta) && land.Ground(meta) > 0.6) break;
                            }
                            var at = modo.StartsWith("tutti") ? new Pt(centro.x + i * 0.001, centro.z) : posti[i];
                            presi[i].Cast(at, Act.To(meta));
                            da[presi[i]] = at;
                        }
                        double sciolta = -1, ultimo = 60; var uniti = 0; var passa = 0;
                        for (var i = 0; i < 600; i++)
                        {
                            folk.Update(t += 0.1, 0.1, hour);
                            var qui = da.Keys.Where(p => !p.hidden && M.Distance(p.At, centro) < 14).ToList();
                            if (sciolta < 0 && (qui.Count == 0 || qui.Max(p => qui.Count(o => M.Distance(o.At, p.At) < 2)) <= 4)) sciolta = i * 0.1;
                            if (i > 100) foreach (var p in qui) foreach (var o in qui) if (p != o && M.Distance(p.At, o.At) < 0.5) uniti++;
                            foreach (var p in qui) if (p.Going && land.obstacles.Inside(p.x, p.z)) { passa++; if (Environment.GetEnvironmentVariable("DOVE") != null) { var c = land.props.OrderBy(o => M.Distance(o.At, p.At)).First(); var li = p.Line; lock (tempi) Console.WriteLine($"    {(land.obstacles.Inside(li.x, li.z) ? "LINEA" : "FUORI")} {p.Doing?.kind} {l.seme}/{l.isola + 1} {q.port.name} t={i * .1:0.0} {p.x:0.00} {p.z:0.00} {c.model} a {M.Distance(c.At, p.At):0.0} strada {string.Join(" ", p.Way.Take(4).Select(w => $"{w.x:0.0},{w.z:0.0}"))}"); } }
                            if (ultimo == 60 && da.All(x => x.Key.hidden || M.Distance(x.Key.At, x.Value) > 4 || M.Distance(x.Key.At, centro) > 6)) { ultimo = i * 0.1; }
                        }
                        lock (tempi)
                        {
                            gente += da.Count; tempi.Add(sciolta < 0 ? 60 : sciolta); ultimi.Add(ultimo); if (ultimo >= 60) { fermi++; peggiore = $"seme {l.seme} isola {l.isola + 1} {q.port.name}"; }
                            fusi += uniti; dentro += passa;
                        }
                    }
                });
                tempi.Sort(); ultimi.Sort();
                Console.WriteLine($"{modo}: {tempi.Count} calche da {gente / (double)tempi.Count:0} persone; sciolta in {tempi[tempi.Count / 2]:0.0} s (la peggiore {tempi[tempi.Count - 1]:0}); fuori anche l'ultimo in {ultimi[ultimi.Count / 2]:0.0} s (90%: {ultimi[ultimi.Count * 9 / 10]:0}); mai finite {fermi} {peggiore}; compenetrazioni dopo 10 s {fusi}; passi dentro le cose {dentro}");
                if (fermi > 0) bene = false;
            }
            Console.WriteLine(bene ? "TUTTO BENE" : "FALLITO");
        }
    }
}
