using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    /// <summary>Come un carretto lascia il suo giro per passare la notte in magazzino, e come ci torna al mattino. Sempre in avanti: un cavallo con il carro non va all'indietro.</summary>
    sealed class Barn
    {
        public Depot depot;
        /// <summary>Dalla fermata fin dentro, e da dentro fino al giro.</summary>
        public Course into, outof;
        /// <summary>A che metro si comincia a entrare; dove si sta al mattino, pronti a uscire; quando la coda è fuori dalla porta; e dove si riprende il giro.</summary>
        public double start, ready, clear, join;
        /// <summary>Quanto può essere lunga la strada per entrare e per uscire, e quanto del giro resta dietro o davanti.</summary>
        const double Longest = 130, Trail = 9;
        /// <summary>Fin dove arriva la bestia entrando, e da dove parte uscendo, in metri dal centro verso la facciata.</summary>
        const double Deep = -2.1, Front = 0.55;

        /// <summary>Per le prove: fermate con il magazzino piccolo, con quello grande, senza strada per entrare, senza strada per uscire, con il posto per la notte; notti passate dentro, mattine fuori.</summary>
        public static readonly int[] Tally = new int[7];
        internal static void Note(int k) => System.Threading.Interlocked.Increment(ref Tally[k]);

        /// <summary>Null se il magazzino non ha la porta carraia, o se da qui non ci si arriva.</summary>
        public static Barn Of(Land land, Course loop, double stop, Depot depot)
        {
            if (depot == null) return null;
            Note(depot.wide ? 1 : 0);
            if (!depot.wide) return null;
            double L = loop.length;
            (Pt at, double heading) On(double s) => loop.At((s % L + L) % L);
            // Lontano dalla porta non si comincia nemmeno.
            var door = depot.At(Depot.Gate, 8);
            List<Pt> best = null, back = null;
            double least = Longest, join = 0;
            for (var more = 0.0; more < Math.Min(L - 4, 110); more += 1.5)
            {
                if (more >= least) break;
                var (p, h) = On(stop + more);
                if (M.Distance(p, door) > 48) continue;
                foreach (var far in new[] { 7.0, 8.5, 10.5, 13, 16, 20 })
                    foreach (var turn in new[] { 3.4, 2.7, 5, 7.5 })
                        foreach (var line in Bends(p, h, depot.At(Depot.Gate, far), depot.yaw + Math.PI, turn))
                        {
                            var size = more + new Course(line).length + far;
                            if (size >= least || !Clear(land, line)) continue;
                            least = size;
                            best = new List<Pt>();
                            for (var s = stop - Trail; s < stop + more - 0.3; s += 0.6) best.Add(On(s).at);
                            best.AddRange(line);
                        }
            }
            if (best == null) { Note(2); return null; }
            least = Longest;
            for (var s = 0.0; s < L; s += 1.5)
            {
                var (p, h) = On(s);
                if (M.Distance(p, door) > 48) continue;
                foreach (var far in new[] { 7.0, 8.5, 10.5, 13, 16, 20 })
                    foreach (var turn in new[] { 3.4, 2.7, 5, 7.5 })
                        foreach (var line in Bends(depot.At(Depot.Gate, far), depot.yaw, p, h, turn))
                        {
                            var size = new Course(line).length + far;
                            if (size >= least || !Clear(land, line)) continue;
                            (least, join) = (size, s + Trail);
                            back = new List<Pt> { depot.At(Depot.Gate, -7) };
                            back.AddRange(line);
                            for (var t = s + 0.6; t < s + Trail; t += 0.6) back.Add(On(t).at);
                            back.Add(On(s + Trail).at);
                        }
            }
            if (back == null) { Note(3); return null; }
            Note(4);
            best.Add(depot.At(Depot.Gate, Deep));
            var barn = new Barn { depot = depot, into = new Course(best), outof = new Course(back), ready = 7 + Front, clear = 7 + 5.2 + 6, join = join % L };
            // La fermata, misurata lungo i punti presi.
            var gone = 0.0;
            var near = double.MaxValue;
            var here = On(stop).at;
            for (var s = Trail - 1.5; s < Trail + 0.5; s += 0.05) if (M.Distance(barn.into.At(s).at, here) is var d && d < near) (near, gone) = (d, s);
            barn.start = gone;
            return barn;
        }

        /// <summary>Lungo questa curva passa un carro?</summary>
        static bool Clear(Land land, List<Pt> line)
        {
            var c = new Course(line);
            var before = double.NaN;
            for (var s = 0.0; s <= c.length; s += 0.5)
            {
                var p = c.At(s).at;
                var y = land.Ground(p);
                if (y < 0.6 || land.InCrop(p, 0.7) || land.InPond(p, 1) || land.obstacles.Hit(p.x, p.z, Wagon.Hull + 0.12) || !double.IsNaN(before) && Math.Abs(y - before) > 0.5 * Wagon.Climb) return false;
                before = y;
            }
            return true;
        }

        /// <summary>Le strade fatte di una curva, un pezzo dritto e un'altra curva, tutte con lo stesso raggio, da un punto e una direzione a un altro.</summary>
        static IEnumerable<List<Pt>> Bends(Pt a, double ha, Pt b, double hb, double r)
        {
            foreach (var first in new[] { 1, -1 })
                foreach (var second in new[] { 1, -1 })
                {
                    // I centri delle due curve: a destra (1) o a sinistra (-1). La direzione cresce girando a destra.
                    var ca = new Pt(a.x + Math.Cos(ha) * r * first, a.z - Math.Sin(ha) * r * first);
                    var cb = new Pt(b.x + Math.Cos(hb) * r * second, b.z - Math.Sin(hb) * r * second);
                    double dx = cb.x - ca.x, dz = cb.z - ca.z, d = M.Hypot(dx, dz), run = Math.Atan2(dx, dz);
                    double heading;
                    if (first == second) { if (d < 1e-6) continue; heading = run; }
                    else
                    {
                        if (d < 2 * r) continue;
                        heading = run + first * Math.Asin(2 * r / d);
                    }
                    double Turn(double from, double to, int side) { var t = (to - from) * side % M.TAU; if (t < 0) t += M.TAU; return t > M.TAU - 1e-4 ? 0 : t; }
                    double t1 = Turn(ha, heading, first), t2 = Turn(heading, hb, second);
                    if (t1 > 4.4 || t2 > 4.4) continue;
                    var line = new List<Pt>();
                    void Arc(Pt c, double from, double turn, int side)
                    {
                        var n = Math.Max(1, (int)Math.Ceiling(turn * r / 0.5));
                        for (var i = 0; i <= n; i++) { var h = from + side * turn * i / n; line.Add(new Pt(c.x - Math.Cos(h) * r * side, c.z + Math.Sin(h) * r * side)); }
                    }
                    Arc(ca, ha, t1, first);
                    Arc(cb, heading, t2, second);
                    yield return line;
                }
        }
    }
}
