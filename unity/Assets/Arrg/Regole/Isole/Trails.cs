using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    /// <summary>Un punto del terreno: quota, e quanto è faticoso passarci (1 sul prato).</summary>
    public struct Footing { public double y, toil; public Footing(double y, double toil) { this.y = y; this.toil = toil; } }

    /// <summary>Trova la strada a piedi su un'isola: gira attorno a case, alberi e campi, e preferisce i sentieri e il piano.</summary>
    public sealed class Trails
    {
        /// <summary>Oltre questo costo una casella è occupata: ci si passa solo se non c'è altra via.</summary>
        const double Blocked = 40;
        /// <summary>Oltre questo c'è proprio un ostacolo solido, e lì non si comincia né si finisce.</summary>
        const double Wall = 100;
        const int Patience = 14000, Nudge = 3;
        static readonly (int i, int j)[] turns = { (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1) };

        readonly Func<double, double, Footing> survey;
        readonly double cell;
        readonly Func<Pt, Pt, bool> clear;
        readonly Dictionary<long, Footing> cells = new Dictionary<long, Footing>();
        readonly Dictionary<(int, int, int, int), List<Pt>> known = new Dictionary<(int, int, int, int), List<Pt>>();

        /// <summary>`cell` è il lato di una casella; `clear` dice se si va dritti da un punto all'altro senza urtare niente.</summary>
        public Trails(Func<double, double, Footing> survey, double cell = 1.6, Func<Pt, Pt, bool> clear = null) { this.survey = survey; this.cell = cell; this.clear = clear; }

        static long Key(int i, int j) => (long)(i + 32768) * 65536 + (j + 32768);
        Footing At(int i, int j)
        {
            var k = Key(i, j);
            if (!cells.TryGetValue(k, out var c)) cells[k] = c = survey(i * cell, j * cell);
            return c;
        }
        Pt Place(int i, int j) => new Pt(i * cell, j * cell);
        Pt Place(long k) => Place((int)(k / 65536) - 32768, (int)(k % 65536) - 32768);

        /// <summary>Dimentica ciò che sapeva, quando sull'isola cambia qualcosa.</summary>
        public void Forget() { cells.Clear(); known.Clear(); }

        /// <summary>I punti da `a` a `b`, estremi compresi, con le curve arrotondate.</summary>
        public List<Pt> Path(Pt a, Pt b)
        {
            var (ai, aj) = Gate(a);
            var (bi, bj) = Gate(b);
            var name = (ai, aj, bi, bj);
            if (!known.TryGetValue(name, out var kept))
            {
                // Se l'arrivo è un angolino chiuso si cerca da lì: partendo dall'altra parte si guarderebbe tutta l'isola prima di scavalcare.
                if (clear != null && Shut(bi, bj)) { kept = Search(bi, bj, ai, aj); kept.Reverse(); }
                else kept = Search(ai, aj, bi, bj);
                kept = Straighten(kept);
                if (known.Count > 400) known.Clear();
                known[name] = kept;
            }
            // Tagliando le curve o i capi si potrebbe urtare qualcosa: allora si resta più fedeli alle caselle.
            var soft = Soften(kept);
            var direct = Between(a, soft, 1, soft.Count - 1, b);
            if (Free(direct)) return direct;
            var tried = Soften(Between(a, kept, 1, kept.Count - 1, b));
            if (Free(tried)) return tried;
            var whole = Between(a, kept, 0, kept.Count, b);
            tried = Soften(whole);
            return Free(tried) ? tried : whole;
        }

        static List<Pt> Between(Pt a, List<Pt> middle, int from, int to, Pt b)
        {
            var list = new List<Pt> { a };
            for (var i = from; i < to; i++) list.Add(middle[i]);
            list.Add(b);
            return list;
        }

        /// <summary>La casella da cui si comincia: con le vie fini, una libera che si raggiunga dritti.</summary>
        (int, int) Gate(Pt p)
        {
            int i = M.RoundInt(p.x / cell), j = M.RoundInt(p.z / cell);
            if (clear == null) return (i, j);
            var best = (i, j);
            var least = double.PositiveInfinity;
            // Più lontano si guarda solo se vicino non c'è niente.
            for (var reach = Nudge; reach <= Nudge * 3 && double.IsInfinity(least); reach += Nudge)
            for (var a = -reach; a <= reach; a++)
                for (var b = -reach; b <= reach; b++)
                {
                    var at = Place(i + a, j + b);
                    var toil = At(i + a, j + b).toil;
                    var far = M.Distance(at, p) + (toil < Blocked ? 0 : 3);
                    if (far < least && toil < Wall && clear(p, at)) { best = (i + a, j + b); least = far; }
                }
            return best;
        }

        bool Free(List<Pt> points)
        {
            if (clear == null) return true;
            for (var i = 1; i < points.Count; i++)
                if (!clear(points[i - 1], points[i]) || (i < points.Count - 1 && !clear(points[i], points[i]))) return false;
            return true;
        }

        /// <summary>Da qui, senza passare dall'acqua o dentro le cose, si raggiungono solo poche caselle?</summary>
        bool Shut(int i, int j)
        {
            var room = new List<(int i, int j)> { (i, j) };
            var had = new HashSet<long> { Key(i, j) };
            for (var k = 0; k < room.Count; k++)
            {
                if (room.Count > 500) return false;
                for (var t = 0; t < 4; t++)
                {
                    int a = room[k].i + turns[t].i, b = room[k].j + turns[t].j;
                    if (had.Add(Key(a, b)) && At(a, b).toil < Blocked) room.Add((a, b));
                }
            }
            return true;
        }

        static bool Far(int i, int j, int a, int b) => Math.Abs(i - a) > 16 || Math.Abs(j - b) > 16;

        List<Pt> Search(int si, int sj, int ti, int tj, bool all = false)
        {
            long start = Key(si, sj), goal = Key(ti, tj);
            var cost = new Dictionary<long, double> { [start] = 0 };
            var came = new Dictionary<long, long>();
            var done = new HashSet<long>();
            var heap = new Heap();
            double Left(int i, int j)
            {
                double x = Math.Abs(i - ti), z = Math.Abs(j - tj);
                return (clear != null ? 0.75 : 0.5) * (Math.Max(x, z) + 0.41 * Math.Min(x, z));
            }
            heap.Push(start, Left(si, sj));
            var patience = Patience * (all ? 8 : clear != null ? 2 : 1);
            for (var looked = 0; heap.Count > 0 && looked < patience; looked++)
            {
                var here = heap.Pop();
                if (here == goal) break;
                if (!done.Add(here)) continue;
                int i = (int)(here / 65536) - 32768, j = (int)(here % 65536) - 32768;
                var spent = cost[here];
                var y = At(i, j).y;
                foreach (var (di, dj) in turns)
                {
                    var next = Key(i + di, j + dj);
                    if (done.Contains(next)) continue;
                    var c = At(i + di, j + dj);
                    // Lontano dai due capi non si cerca nell'acqua e dentro le cose: si perderebbe tutta la pazienza lì.
                    if (clear != null && !all && c.toil >= Blocked && Far(i + di, j + dj, si, sj) && Far(i + di, j + dj, ti, tj)) continue;
                    var length = di != 0 && dj != 0 ? 1.41 : 1;
                    var rise = Math.Abs(c.y - y) / cell;
                    var total = spent + length * c.toil + rise * rise * 6 * length;
                    // Tra due caselle libere può spuntare uno spigolo.
                    if (clear != null && c.toil < Blocked && (!cost.TryGetValue(next, out var had) || total < had) && !clear(Place(i, j), Place(i + di, j + dj))) total += Wall * 4;
                    if (cost.TryGetValue(next, out var old) && total >= old) continue;
                    cost[next] = total;
                    came[next] = here;
                    heap.Push(next, total + Left(i + di, j + dj));
                }
            }
            var points = new List<Pt>();
            if (!came.ContainsKey(goal) && clear != null && !all) return Search(si, sj, ti, tj, true);
            if (!came.ContainsKey(goal)) return new List<Pt> { Place(si, sj), Place(ti, tj) };
            for (var k = goal; ; k = came[k]) { points.Add(Place(k)); if (!came.ContainsKey(k)) break; }
            points.Reverse();
            return points;
        }

        /// <summary>Toglie gli zigzag: tiene un punto solo dove andare dritti costerebbe di più.</summary>
        List<Pt> Straighten(List<Pt> points)
        {
            var kept = new List<Pt> { points[0] };
            for (var i = 0; i < points.Count - 1;)
            {
                var j = Math.Min(points.Count - 1, i + 9);
                while (j > i + 1 && !Open(points, i, j)) j--;
                kept.Add(points[i = j]);
            }
            return kept;
        }

        double Toil(double x, double z) => At(M.RoundInt(x / cell), M.RoundInt(z / cell)).toil;
        bool Open(List<Pt> points, int i, int j)
        {
            Pt a = points[i], b = points[j];
            if (clear != null && !clear(a, b)) return false;
            var worst = 0.0;
            for (var k = i; k <= j; k++) worst = Math.Max(worst, Toil(points[k].x, points[k].z));
            var n = (int)Math.Ceiling(M.Distance(a, b) / (cell / 2));
            for (var k = 0; k <= n; k++)
            {
                var toil = Toil(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n);
                if (toil > Math.Max(worst, 1.3) || toil >= Blocked) return false;
            }
            return true;
        }

        /// <summary>Smussa gli angoli di una spezzata, due volte. Gli estremi restano dove sono.</summary>
        public static List<Pt> Soften(List<Pt> points)
        {
            for (var round = 0; round < 2; round++)
            {
                var next = new List<Pt> { points[0] };
                for (var i = 0; i < points.Count - 1; i++)
                {
                    Pt a = points[i], b = points[i + 1];
                    if (i > 0) next.Add(new Pt(a.x + (b.x - a.x) * 0.25, a.z + (b.z - a.z) * 0.25));
                    if (i < points.Count - 2) next.Add(new Pt(a.x + (b.x - a.x) * 0.75, a.z + (b.z - a.z) * 0.75));
                }
                next.Add(points[points.Count - 1]);
                points = next;
            }
            return points;
        }

        public static double Measure(List<Pt> path)
        {
            var sum = 0.0;
            for (var i = 1; i < path.Count; i++) sum += M.Distance(path[i], path[i - 1]);
            return sum;
        }

        /// <summary>Coda con il più piccolo davanti.</summary>
        sealed class Heap
        {
            readonly List<(long k, double w)> items = new List<(long, double)>();
            public int Count => items.Count;
            public void Push(long k, double w)
            {
                items.Add((k, w));
                for (var i = items.Count - 1; i > 0;)
                {
                    var up = (i - 1) >> 1;
                    if (items[up].w <= items[i].w) break;
                    (items[i], items[up]) = (items[up], items[i]);
                    i = up;
                }
            }
            public long Pop()
            {
                var top = items[0].k;
                var last = items[items.Count - 1];
                items.RemoveAt(items.Count - 1);
                if (items.Count > 0)
                {
                    items[0] = last;
                    for (var i = 0; ;)
                    {
                        int l = i * 2 + 1, r = i * 2 + 2, least = i;
                        if (l < items.Count && items[l].w < items[least].w) least = l;
                        if (r < items.Count && items[r].w < items[least].w) least = r;
                        if (least == i) break;
                        (items[i], items[least]) = (items[least], items[i]);
                        i = least;
                    }
                }
                return top;
            }
        }
    }

    /// <summary>Una spezzata percorsa a distanza: dove si è dopo `s` metri, e verso dove si guarda.</summary>
    public sealed class Course
    {
        public readonly List<Pt> points;
        public readonly double length;
        readonly double[] marks;
        public Course(List<Pt> points)
        {
            this.points = points;
            marks = new double[points.Count];
            for (var i = 1; i < points.Count; i++) marks[i] = marks[i - 1] + M.Distance(points[i], points[i - 1]);
            length = marks[marks.Length - 1];
        }
        /// <summary>Da qui in avanti, per `far` metri al massimo.</summary>
        public IEnumerable<Pt> From(double s, double far)
        {
            yield return At(s).at;
            for (var i = 0; i < points.Count; i++) if (marks[i] > s && marks[i] < s + far) yield return points[i];
            yield return At(Math.Min(length, s + far)).at;
        }
        public (Pt at, double heading) At(double s)
        {
            int low = 0, high = points.Count - 1;
            while (high - low > 1)
            {
                var middle = (low + high) >> 1;
                if (marks[middle] <= s) low = middle; else high = middle;
            }
            Pt a = points[low], b = points[high];
            var span = marks[high] - marks[low];
            var t = Noise.Clamp((s - marks[low]) / (span == 0 ? 1 : span));
            return (new Pt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t), Math.Atan2(b.x - a.x, b.z - a.z));
        }
    }
}
