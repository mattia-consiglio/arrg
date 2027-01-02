using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>Le persone delle isole: nessuno dentro nessuno, nessuno dentro le cose, nessuno che salta o si blocca.</summary>
    static class GenteProva
    {
        /// <summary>Le piante dei modelli, scritte da Unity con Costruisci.Impronte.</summary>
        public static void Impronte(string file)
        {
            var piante = File.ReadLines(file).Select(r => r.Split(' ')).ToDictionary(r => r[0], r =>
            {
                var n = r.Skip(1).Where(s => s != "").Select(s => double.Parse(s, CultureInfo.InvariantCulture)).ToArray();
                return Enumerable.Range(0, n.Length / 2).Select(i => new Pt(n[i * 2], n[i * 2 + 1])).ToArray();
            });
            var sagome = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(file)), "sagome.txt");
            if (File.Exists(sagome))
            {
                var forme = File.ReadLines(sagome).Select(r => r.Split(' ')).ToDictionary(r => r[0], r => new Shape(0.1, int.Parse(r[1]), int.Parse(r[2]), int.Parse(r[3]), int.Parse(r[4]), Convert.FromBase64String(r[5])));
                Obstacles.Outline = nome => forme.TryGetValue(nome, out var f) ? f : null;
            }
            Obstacles.Footprint = nome => piante.TryGetValue(nome, out var p) ? p : new Pt[0];
        }

        static double Width(Person p) => (p.trade == Trade.Child ? 0.26 : p.woman ? 0.35 : 0.31) * p.size;
        static int falliti;
        static void Vero(bool ok, string cosa) { if (ok) return; lock (typeof(GenteProva)) { falliti++; Console.WriteLine("  FALLITO " + cosa); } }

        public static void Run(string impronte, int giorni = 4)
        {
            Impronte(impronte);
            var ports = Data.Ports.Select(p => p).ToList();
            foreach (var p in ports) if (p.turns?.to == Good.Ingot || p.step?.to == Good.Ingot) p.levels[(int)WorksId.Step] = 1;
            var lavori = new List<Action>();
            foreach (var island in Data.Islands) { var i = island; for (var g = 0; g < giorni; g++) { var giorno = g; lavori.Add(() => Insieme(new Land(i, Data.Ports), giorno)); } lavori.Add(() => Salti(new Land(i, Data.Ports))); lavori.Add(() => Carretti(new Land(i, Data.Ports))); }
            Parallel.ForEach(lavori, l => l());
            Console.WriteLine(falliti == 0 ? "TUTTO BENE" : falliti + " FALLITI");
        }

        static void Insieme(Land land, int giorno)
        {
            var crowd = new Crowd();
            var folks = land.quarters.Select(q => new Townsfolk(q, land, crowd, giorno)).ToList();
            var wagons = Wagon.Of(land, crowd);
            var everyone = folks.SelectMany(f => f.people).ToList();
            int walked = 0, through = 0, merged = 0, run = 0, stuck = 0, hit = 0, hot = 0, reap = 0, away = 0, wet = 0;
            var storia = new Dictionary<Person, (string prima, string ora)>();
            var dove = new Dictionary<string, int>();
            void Segna(string cosa) => dove[cosa] = dove.TryGetValue(cosa, out var n) ? n + 1 : 1;
            var clock = System.Diagnostics.Stopwatch.StartNew();
            for (var i = 0; i < 4000; i++)
            {
                var rest = i > 2200 && i < 3000;
                var hour = new Hour { rest = rest, work = true, step = true, ship = i % 900 > 300 };
                foreach (var f in folks) f.Update(i * 0.1, 0.1, hour);
                foreach (var w in wagons) w.Update(i * 0.1, 0.1, rest, wagons);
                if (i < 20) continue;
                var seen = everyone.Where(p => !p.hidden).ToList();
                foreach (var p in everyone) storia[p] = (storia.TryGetValue(p, out var h) ? h.ora : "", $"[{p.x:F2} {p.z:F2} {(p.hidden ? "dentro" : "")} {p.Doing?.kind} {p.gesture} spinge {p.push:F1} fermo {p.stuck:F1}]");
                for (var k = 0; k < seen.Count; k++)
                {
                    var p = seen[k];
                    if (p.stuck > 8) { stuck++; if (dove.Count < 40) { var o = seen.Where(q => q != p).OrderBy(q => M.Distance(q.At, p.At)).First(); Segna($"dove {i} bloccato {everyone.IndexOf(p)} {p.trade} spinge {p.push:F1} {p.Doing?.kind} {p.Doing?.along?.Count} {p.gesture} {Vicino(folks, p.At)}; vicino {everyone.IndexOf(o)} {o.trade} {o.Doing?.kind} {o.gesture} a {M.Distance(o.At, p.At):F2} spinge {o.push:F1} {o.At.x:F2} {o.At.z:F2} verso {o.Doing?.to.x:F2} {o.Doing?.to.z:F2} fermo {o.stuck:F0} {Vicino(folks, o.At)}"); } }
                    if (p.Going) { walked++; if (land.obstacles.Hit(p.x, p.z, 0.15)) { through++; var c = land.props.OrderBy(q => M.Distance(q.At, p.At)).First(); Segna($"attraversa a {M.Distance(c.At, p.At):F0} da {c.model} {Vicino(folks, p.At)} {p.trade}"); } }
                    for (var j = k + 1; j < seen.Count; j++) { var o = seen[j]; if (M.Hypot(o.x - p.x, o.z - p.z) < Width(p) + Width(o)) { merged++; Segna($"dove {i} {p.trade}{everyone.IndexOf(p)} {o.trade}{everyone.IndexOf(o)} {p.x:F2} {p.z:F2} {o.x:F2} {o.z:F2} {storia[p]} {storia[o]} {Vicino(folks, p.At)}"); Segna("fusi " + p.gesture + "/" + p.Doing?.kind + " " + o.gesture + "/" + o.Doing?.kind); } }
                    if (p.sweep.r <= 0) foreach (var o in seen) if (o != p && o.sweep.r > 0 && M.Hypot(o.sweep.x - p.x, o.sweep.z - p.z) < o.sweep.r + Width(p) - 0.12) { hit++; Segna("colpito da " + o.gesture + " mentre " + p.gesture + "/" + p.Doing?.kind); }
                    foreach (var w in wagons) if (w.discs.Any(d => M.Hypot(d.x - p.x, d.z - p.z) < d.r + Width(p) - 0.15)) run++;
                    if (land.Ground(p.At) < 0 && folks.All(f => f.Floor(p.At) < 0.35)) { wet++; Segna($"acqua {p.trade} {p.gesture}/{p.Doing?.kind} {land.Ground(p.At):F2} {p.x:F1} {p.z:F1} {Vicino(folks, p.At)}"); }
                }
                foreach (var f in folks)
                {
                    if (f.forge != null) foreach (var p in f.people)
                    {
                        if (p.hidden) continue;
                        double dx = p.x - f.forge.spot.x, dz = p.z - f.forge.spot.z, sin = Math.Sin(f.forge.yaw), cos = Math.Cos(f.forge.yaw), x = dx * cos - dz * sin, z = dx * sin + dz * cos;
                        if (x > -3.6 && x < -0.4 && z > 2.2 && z < 6.1) { hot++; Segna($"dove {i} metallo {f.people.IndexOf(p)} {p.trade} {p.Doing?.kind} {p.gesture} {x:F2} {z:F2} linea {(p.Doing?.along == null ? "" : string.Join(" ", p.Doing.along.Select(q => { double ax = q.x - f.forge.spot.x, az = q.z - f.forge.spot.z; return $"{ax * cos - az * sin:F1},{ax * sin + az * cos:F1}"; })))}"); }
                    }
                    foreach (var p in f.people) if (p.gesture == Gesture.Scythe || p.gesture == Gesture.Cut)
                    {
                        reap++;
                        if (!f.crops.Any(c => { var q = Dentro(c, p.At); return q.x > c.area.x0 - 0.5 && q.x < c.area.x1 + 0.5 && q.z > c.area.z0 && q.z < c.area.z1 + 0.01; })) away++;
                    }
                }
            }
            var nome = "isola " + land.island.id;
            var testo = $"{nome}: {everyone.Count} persone, {wagons.Count} carretti, camminano {walked}, dentro le cose {through}, fusi {merged}, sotto attrezzi {hit}, contro carretti {run}, bloccati {stuck}, sul metallo {hot}, mietono {reap} fuori {away}, in acqua {wet}, {clock.ElapsedMilliseconds} ms";
            lock (typeof(GenteProva)) { Console.WriteLine(testo); foreach (var d in dove.OrderByDescending(d => d.Value).Where(d => d.Value > 5 || d.Key.StartsWith("dove") || d.Key.StartsWith("acqua")).Take(9)) Console.WriteLine($"    {d.Value} {d.Key}"); }
            double w1 = Math.Max(1, walked);
            Vero(walked > 2000, nome + " camminano in pochi");
            Vero(through / w1 < 0.01, nome + " attraversano le cose"); Vero(merged == 0, nome + " si compenetrano"); Vero(run / w1 < 0.004, nome + " contro i carretti");
            Vero(hit / w1 < 0.01, nome + " sotto gli attrezzi"); Vero(stuck / w1 < 0.02, nome + " bloccati"); Vero(hot == 0, nome + " sul metallo"); Vero(away == 0, nome + " falciano fuori"); Vero(wet == 0, nome + " in acqua");
        }

        static string Vicino(List<Townsfolk> folks, Pt p)
        {
            var f = folks.OrderBy(q => M.Distance(q.quarter.site, p)).First();
            var h = f.houses.OrderBy(q => M.Distance(q.door, p)).First();
            double dx = p.x - f.quarter.site.x, dz = p.z - f.quarter.site.z, s = Math.Sin(f.quarter.yaw), c = Math.Cos(f.quarter.yaw);
            return $"{f.quarter.port.name} {f.quarter.work} lavoro {dx * c - dz * s:F1} {dx * s + dz * c:F1} porta a {M.Distance(h.door, p):F1} deposito a {(f.quarter.depot == null ? -1 : M.Distance(f.quarter.depot.spot, p)):F1} molo a {M.Distance(f.quarter.port.dock, p):F1}";
        }

        static Pt Dentro(Crop c, Pt p)
        {
            var o = c.World(0, 0); var u = c.World(1, 0); var v = c.World(0, 1);
            double dx = p.x - o.x, dz = p.z - o.z;
            return new Pt(dx * (u.x - o.x) + dz * (u.z - o.z), dx * (v.x - o.x) + dz * (v.z - o.z));
        }

        static void Salti(Land land)
        {
            foreach (var q in land.quarters)
            {
                var folk = new Townsfolk(q, land, new Crowd());
                double time = 0, worst = 0, before = folk.cart?.z ?? 0;
                int trips = 0, soli = 0; var out_ = false;
                var last = folk.people.Select(p => p.At).ToList();
                for (var i = 0; i < 6200; i++)
                {
                    var mina = i < 3000 || i % 70 < 35;
                    var hour = new Hour { work = mina, step = mina, ship = i % 900 > 400, rest = i > 3000 && i < 4800 };
                    folk.Update(time += 0.1, 0.1, hour);
                    for (var k = 0; k < last.Count; k++) { if (i > 200) worst = Math.Max(worst, M.Distance(folk.people[k].At, last[k])); last[k] = folk.people[k].At; }
                    if (folk.cart != null)
                    {
                        if (i > 200 && Math.Abs(folk.cart.z - before) > 0.01 && !folk.people.Any(p => p.gesture == Gesture.Push)) soli++;
                        before = folk.cart.z;
                        if (folk.cart.z > 4 && !out_) trips++;
                        out_ = folk.cart.z > 4;
                    }
                    // Il guardiano gira nella prima parte della notte: prima dell'alba rientra anche lui.
                    if (i == 3700) Vero(folk.people.Any(p => p.trade == Trade.Watch && !p.hidden), q.port.name + ": manca il guardiano");
                    if (i == 4790)
                    {
                        var fuori = folk.people.Where(p => !p.hidden && p.trade != Trade.Watch).ToList();
                        Vero(fuori.Count == 0, $"{q.port.name}: di notte fuori {string.Join(", ", fuori.Select(p => $"{folk.people.IndexOf(p)} {p.trade} {p.gesture} {p.Doing?.kind} {p.x:F1} {p.z:F1} bloccato {p.stuck:F0}"))}");
                        if (folk.cart != null) Vero(folk.cart.z < -5, q.port.name + ": carrello fuori di notte");
                    }
                }
                Vero(worst < 0.6, $"{q.port.name}: salto di {worst:F2} m");
                if (folk.cart != null) { Vero(trips > 1, $"{q.port.name}: solo {trips} viaggi del carrello"); Vero(soli == 0, $"{q.port.name}: il carrello si muove da solo {soli}"); }
            }
        }

        static void Carretti(Land land)
        {
            var wagons = Wagon.Of(land, new Crowd());
            var gone = new double[wagons.Count];
            double worst = 0, tardi = 0;
            foreach (var q in land.quarters) q.port.owner = q.port.owner;
            for (var i = 0; i < 6000; i++)
                for (var k = 0; k < wagons.Count; k++)
                {
                    var w = wagons[k];
                    double x = w.x, z = w.z;
                    w.Update(i * 0.1, 0.1, i > 3000, wagons);
                    var step = M.Hypot(w.x - x, w.z - z);
                    worst = Math.Max(worst, step); gone[k] += step;
                    if (i > 5900) tardi = Math.Max(tardi, step);
                }
            Vero(worst < 0.3, $"isola {land.island.id}: carretto salta {worst:F2}");
            Vero(tardi < 0.001, $"isola {land.island.id}: carretto in giro di notte");
        }
    }
}
