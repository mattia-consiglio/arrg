using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole.Isole
{
    /// <summary>
    /// I tratti in cui due carretti non ci stanno accanto: strade strette, incroci, piazzole in comune. Funziona come i binari unici:
    /// ci entra uno alla volta, chi arriva dopo aspetta prima dell'imbocco, in ordine d'arrivo. Così nessuno si trova di fronte a un altro e nessuno deve tornare indietro.
    /// </summary>
    public sealed class Turns
    {
        public sealed class Zone
        {
            public readonly List<(Course course, double from, double far)> parts = new List<(Course, double, double)>();
            internal Wagon holder;
            /// <summary>Chi ce l'ha ci è già entrato?</summary>
            internal bool used;
            internal readonly List<Wagon> line = new List<Wagon>();
        }

        public readonly List<Zone> zones = new List<Zone>();
        /// <summary>Metri tra due punti guardati, distanza a cui due carretti si toccherebbero, e tratto libero più corto in cui un carretto può aspettare tutto intero.</summary>
        const double Step = 0.5, Touch = 1.8, Hold = 9;

        /// <summary>I tratti in comune tra questi giri. `whole` sono i giri che stanno tutti dentro un tratto comune con altri: non avrebbero dove aspettare.</summary>
        public Turns(IReadOnlyList<Course> courses, List<int> whole)
        {
            var points = courses.Select(c => { var n = Math.Max(1, (int)(c.length / Step)); var p = new Pt[n]; for (var i = 0; i < n; i++) p[i] = c.At(i * c.length / n).at; return p; }).ToArray();
            var hot = points.Select(p => new bool[p.Length]).ToArray();
            var met = new List<(int a, int i, int b, int j)>();
            for (var a = 0; a < courses.Count; a++)
            {
                var cells = new Dictionary<(int, int), List<int>>();
                for (var i = 0; i < points[a].Length; i++)
                {
                    var key = ((int)Math.Floor(points[a][i].x / Touch), (int)Math.Floor(points[a][i].z / Touch));
                    if (!cells.TryGetValue(key, out var l)) cells[key] = l = new List<int>();
                    l.Add(i);
                }
                for (var b = a; b < courses.Count; b++)
                    for (var j = 0; j < points[b].Length; j++)
                    {
                        var p = points[b][j];
                        int cx = (int)Math.Floor(p.x / Touch), cz = (int)Math.Floor(p.z / Touch);
                        for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++)
                        {
                            if (!cells.TryGetValue((cx + dx, cz + dz), out var l)) continue;
                            foreach (var i in l)
                            {
                                if (M.Distance(points[a][i], p) >= Touch) continue;
                                if (a == b)
                                {
                                    // Sullo stesso giro contano solo l'andata e il ritorno, non i punti uno dopo l'altro.
                                    var along = Math.Abs(i - j);
                                    if (j <= i || Math.Min(along, points[a].Length - along) * Step < Hold) continue;
                                }
                                hot[a][i] = hot[b][j] = true;
                                met.Add((a, i, b, j));
                            }
                        }
                    }
            }
            // I punti vicini fanno un tratto solo: tra due tratti ci deve stare un carretto intero.
            var name = new int[courses.Count][];
            var spans = new List<(int course, double from, double far)>();
            for (var a = 0; a < courses.Count; a++)
            {
                var n = points[a].Length;
                name[a] = Enumerable.Repeat(-1, n).ToArray();
                var least = (int)Math.Ceiling(Hold / Step);
                var first = -1;
                for (int i = 0, cold = 0; i < n * 2; i++) { cold = hot[a][i % n] ? 0 : cold + 1; if (cold >= least) { first = (i + 1) % n; break; } }
                if (first < 0)
                {
                    if (!hot[a].Contains(true)) continue;
                    for (var i = 0; i < n; i++) name[a][i] = spans.Count;
                    spans.Add((a, 0, courses[a].length));
                    continue;
                }
                int from = -1, last = -1;
                void Close()
                {
                    if (from < 0) return;
                    for (var i = from; i <= last; i++) name[a][(first + i) % n] = spans.Count;
                    var size = courses[a].length / n;
                    spans.Add((a, (first + from) % n * size, (last - from + 1) * size));
                    from = -1;
                }
                for (var i = 0; i < n; i++)
                {
                    if (!hot[a][(first + i) % n]) continue;
                    if (from >= 0 && i - last > least) Close();
                    if (from < 0) from = i;
                    last = i;
                }
                Close();
            }
            var root = Enumerable.Range(0, spans.Count).ToArray();
            int Root(int i) { while (root[i] != i) i = root[i] = root[root[i]]; return i; }
            foreach (var (a, i, b, j) in met) root[Root(name[a][i])] = Root(name[b][j]);
            foreach (var g in Enumerable.Range(0, spans.Count).GroupBy(Root))
            {
                var z = new Zone();
                foreach (var k in g) z.parts.Add((courses[spans[k].course], spans[k].from, spans[k].far));
                zones.Add(z);
                if (g.Select(k => spans[k].course).Distinct().Count() < 2) continue;
                foreach (var k in g) if (spans[k].far >= courses[spans[k].course].length) whole.Add(spans[k].course);
            }
        }

        public bool Shared(Course c) => zones.Exists(z => z.parts.Exists(p => p.course == c));

        /// <summary>Da `tail` a `nose` metri di un giro: quanto manca al tratto. 0 se ci si sta già dentro.</summary>
        static double Until(Zone z, Course c, double tail, double nose)
        {
            var least = double.MaxValue;
            foreach (var (course, from, far) in z.parts)
            {
                if (course != c) continue;
                double M_(double v) => (v % c.length + c.length) % c.length;
                // La coda è ancora dentro, o il tratto comincia sotto il carretto.
                if (M_(tail - from) < far || M_(from - tail) <= nose - tail) return 0;
                least = Math.Min(least, M_(from - nose));
            }
            return least;
        }

        /// <summary>Quanti metri può andare avanti prima di un tratto occupato da altri. Prende i tratti in cui entra e lascia quelli da cui è uscito.</summary>
        public double Clear(Wagon me, Course c, double tail, double nose, double look)
        {
            var clear = double.MaxValue;
            foreach (var z in zones)
            {
                var far = Until(z, c, tail, nose);
                if (far > look)
                {
                    if (z.holder == me) z.holder = null;
                    z.line.Remove(me);
                    continue;
                }
                if (z.holder == me)
                {
                    if (far <= 0) z.used = true;
                    // Su un giro corto il tratto ricomincia pochi metri dopo la fine: chi ne è appena uscito lo lascia a chi aspetta, invece di tenerselo per sempre.
                    if (far <= 0.5 || !z.used || z.line.Count == 0) continue;
                    z.holder = null;
                }
                if (!z.line.Contains(me)) z.line.Add(me);
                if (z.holder == null && z.line[0] == me) { z.holder = me; z.used = false; z.line.RemoveAt(0); }
                else clear = Math.Min(clear, far);
            }
            return clear;
        }

        /// <summary>Qui si può cominciare? Nessuno dei tratti sotto il carretto è già preso.</summary>
        public bool Vacant(Wagon me, Course c, double tail, double nose) => zones.TrueForAll(z => z.holder == null || z.holder == me || Until(z, c, tail, nose) > 0.5);

        /// <summary>Entro `look` metri comincia un tratto che adesso è di un altro? Solo per guardare: non ci si mette in fila.</summary>
        internal bool Taken(Wagon me, Course c, double tail, double nose, double look) => zones.Exists(z => z.holder != null && z.holder != me && Until(z, c, tail, nose) < look);

        /// <summary>Per chi cerca la causa: chi aspetta chi.</summary>
        internal string Who(Wagon me) => string.Join(" ", zones.Where(z => z.holder == me || z.line.Contains(me)).Select(z => $"tratto{zones.IndexOf(z)}[{(z.holder == me ? "mio" : z.holder == null ? "libero" : "di " + z.holder.Tag)}; fila {string.Join(",", z.line.Select(w => w.Tag))}; pezzi {string.Join(",", z.parts.Where(p => p.course == me.Course).Select(p => $"{p.from:0}+{p.far:0}"))}]"));

        public void Drop(Wagon me) { foreach (var z in zones) { if (z.holder == me) z.holder = null; z.line.Remove(me); } }
    }
}
