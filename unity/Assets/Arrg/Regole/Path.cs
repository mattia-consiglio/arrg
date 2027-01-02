using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public static class Geo
    {
        /// <summary>Distanza dalla costa: negativa sulla terra, positiva in mare.</summary>
        public static double ShoreDistance(IReadOnlyList<Island> islands, Pt p)
        {
            var best = double.PositiveInfinity;
            for (var i = 0; i < islands.Count; i++)
            {
                var island = islands[i];
                // Da un'isola lontana non serve guardare ogni cerchio.
                if (M.Distance(island.center, p) - island.radius >= best) continue;
                foreach (var c in island.land) best = Math.Min(best, M.Hypot(c.x - p.x, c.z - p.z) - c.r);
            }
            return best;
        }

        /// <summary>Quanto passa lontano da un punto il tratto da `a` a `b`.</summary>
        public static double FromLine(Pt p, Pt a, Pt b)
        {
            double dx = b.x - a.x, dz = b.z - a.z;
            var long2 = dx * dx + dz * dz;
            var t = M.Clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (long2 != 0 ? long2 : 1), 0, 1);
            return M.Hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
        }

        /// <summary>Il punto spostato sul bordo dello spazio che serve attorno a un ingombro, se ci cade dentro.</summary>
        internal static Pt PushOut(Pt p, Circle rock)
        {
            var d = M.Distance(rock, p);
            if (d >= rock.r) return p;
            double nx = 1, nz = 0;
            if (d > 0.01) { nx = (p.x - rock.x) / d; nz = (p.z - rock.z) / d; }
            return new Pt(rock.x + nx * (rock.r + 0.5), rock.z + nz * (rock.r + 0.5));
        }

        internal static bool LineIsClear(IReadOnlyList<Island> islands, Pt a, Pt b, double clearance)
        {
            foreach (var island in islands)
            {
                if (FromLine(island.center, a, b) >= island.radius + clearance) continue;
                foreach (var c in island.land) if (FromLine(c, a, b) < c.r + clearance) return false;
            }
            return true;
        }
    }

    /// <summary>Le rotte dentro un mare solo: un quadrato d'acqua con le sue isole.</summary>
    public sealed class Waters
    {
        internal const double Cell = 5;
        const double Clearance = 5;
        static readonly List<Circle> none = new List<Circle>();

        readonly IReadOnlyList<Island> islands;
        readonly Pt center;
        readonly int n;
        readonly double half;
        readonly bool[] blocked;

        public Waters(IReadOnlyList<Island> islands, double size, Pt center = default)
        {
            this.islands = islands;
            this.center = center;
            n = (int)Math.Floor(size / Cell);
            half = size / 2;
            blocked = new bool[n * n];
            for (var i = 0; i < blocked.Length; i++) blocked[i] = Geo.ShoreDistance(islands, ToPoint(i)) < Clearance;
        }

        Pt ToPoint(int i) => new Pt((i % n + 0.5) * Cell - half + center.x, (i / n + 0.5) * Cell - half + center.z);

        /// <summary>La cella di mare libera più vicina al punto.</summary>
        int FreeCell(Pt p)
        {
            int Index(double v) => (int)Math.Max(0, Math.Min(n - 1, Math.Floor((v + half) / Cell)));
            int cx = Index(p.x - center.x), cz = Index(p.z - center.z);
            var best = -1;
            var least = double.PositiveInfinity;
            for (var r = 0; r < n; r++)
            {
                for (var z = Math.Max(0, cz - r); z <= Math.Min(n - 1, cz + r); z++)
                    for (var x = Math.Max(0, cx - r); x <= Math.Min(n - 1, cx + r); x++)
                    {
                        if (Math.Max(Math.Abs(x - cx), Math.Abs(z - cz)) != r) continue;
                        var i = z * n + x;
                        if (blocked[i]) continue;
                        var d = M.Distance(ToPoint(i), p);
                        if (d >= least) continue;
                        best = i;
                        least = d;
                    }
                // Un anello in più, perché gli angoli di un anello sono più lontani dei lati di quello dopo.
                if (best >= 0 && least <= r * Cell) break;
            }
            return best;
        }

        /// <summary>Il punto riportato dentro i confini di questo mare.</summary>
        public Pt Inside(Pt p)
        {
            var limit = half - Cell;
            return new Pt(center.x + M.Clamp(p.x - center.x, -limit, limit), center.z + M.Clamp(p.z - center.z, -limit, limit));
        }

        /// <summary>Il punto stesso se è navigabile, altrimenti il mare più vicino.</summary>
        public Pt NearestSea(Pt p)
        {
            var inside = Inside(p);
            return Geo.ShoreDistance(islands, inside) >= Clearance ? inside : ToPoint(FreeCell(inside));
        }

        /// <summary>Vero se si può andare dritti da un punto all'altro senza toccare la costa né ciò che ingombra.</summary>
        public bool Clear(Pt from, Pt to, List<Circle> rocks = null)
        {
            if (!Geo.LineIsClear(islands, from, to, Clearance - 1)) return false;
            if (rocks != null) foreach (var c in rocks) if (Geo.FromLine(c, from, to) < c.r - 0.1) return false;
            return true;
        }

        // Uno per filo: le isole di prova cercano strade mentre il gioco cerca le sue.
        [ThreadStatic] static float[] costs;
        static float[] cost { get => costs ??= new float[0]; set => costs = value; }
        [ThreadStatic] static int[] previouses;
        static int[] previous { get => previouses ??= new int[0]; set => previouses = value; }
        [ThreadStatic] static Queue opens;
        static Queue open => opens ??= new Queue();

        /// <summary>`rocks`: ciò che ingombra il mare per un po', come le torri, con lo spazio che serve attorno.</summary>
        public List<Pt> Find(Pt from, Pt to, List<Circle> rocks = null)
        {
            rocks ??= none;
            // Chi ci è già dentro deve poterne uscire.
            var round = rocks.Count == 0 ? none : rocks.Where(c => M.Distance(c, from) > c.r).ToList();
            foreach (var rock in rocks) to = Geo.PushOut(to, rock);
            var goal = NearestSea(to);
            if (Clear(from, goal, round)) return new List<Pt> { goal };

            int start = FreeCell(from), end = FreeCell(goal);
            if (Waters.cost.Length < n * n) { Waters.cost = new float[n * n]; Waters.previous = new int[n * n]; }
            var (cost, previous, open) = (Waters.cost, Waters.previous, Waters.open);
            for (var i = 0; i < n * n; i++) { cost[i] = float.PositiveInfinity; previous[i] = -1; }
            open.Reset();
            open.Push(start, 0);
            cost[start] = 0;
            var endPoint = ToPoint(end);

            for (var i = open.Pop(); i >= 0; i = open.Pop())
            {
                if (i == end) break;
                int x = i % n, z = i / n;
                for (var dz = -1; dz <= 1; dz++)
                    for (var dx = -1; dx <= 1; dx++)
                    {
                        int nx = x + dx, nz = z + dz;
                        if (dx == 0 && dz == 0 || nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
                        var j = nz * n + nx;
                        // Accanto alla meta il centro della cella può cadere nell'ingombro anche se la meta è fuori.
                        if (blocked[j] || round.Count > 0 && j != end && Cluttered(round, ToPoint(j))) continue;
                        var c = cost[i] + M.Hypot(dx, dz);
                        if (!(c < cost[j] - 1e-4)) continue;
                        cost[j] = (float)c;
                        previous[j] = i;
                        open.Push(j, c + M.Distance(ToPoint(j), endPoint) / Cell);
                    }
            }
            // Se gli ingombri chiudono ogni passaggio contano solo le isole.
            if (previous[end] < 0) return round.Count > 0 ? Find(from, goal) : new List<Pt> { goal };

            var cells = new List<Pt> { goal };
            for (var i = previous[end]; i != start && i >= 0; i = previous[i]) cells.Add(ToPoint(i));
            cells.Reverse();

            // Tiene solo i punti di svolta.
            var path = new List<Pt>();
            var at = from;
            for (var k = 0; k < cells.Count;)
            {
                var far = k;
                for (var j = cells.Count - 1; j > k; j--)
                    if (Clear(at, cells[j], round)) { far = j; break; }
                path.Add(cells[far]);
                at = cells[far];
                k = far + 1;
            }
            return path;
        }

        static bool Cluttered(List<Circle> rocks, Pt p)
        {
            foreach (var c in rocks) if (M.Distance(c, p) < c.r) return true;
            return false;
        }

        /// <summary>Le celle da visitare, sempre dalla più promettente.</summary>
        sealed class Queue
        {
            (int i, double f)[] items = new (int, double)[1024];
            int count;
            public void Reset() => count = 0;
            public void Push(int i, double f)
            {
                if (count == items.Length) Array.Resize(ref items, count * 2);
                var at = count++;
                while (at > 0)
                {
                    var up = (at - 1) >> 1;
                    if (items[up].f <= f) break;
                    items[at] = items[up];
                    at = up;
                }
                items[at] = (i, f);
            }
            /// <summary>-1 quando è vuota.</summary>
            public int Pop()
            {
                if (count == 0) return -1;
                var top = items[0];
                var last = items[--count];
                if (count > 0)
                {
                    var at = 0;
                    for (; ; )
                    {
                        var down = at * 2 + 1;
                        if (down >= count) break;
                        if (down + 1 < count && items[down + 1].f < items[down].f) down++;
                        if (items[down].f >= last.f) break;
                        items[at] = items[down];
                        at = down;
                    }
                    items[at] = last;
                }
                return top.i;
            }
        }
    }

    /// <summary>Le rotte in tutto il mondo: dentro ogni mare si aggirano le isole, da un mare all'altro si passa dai varchi.</summary>
    public sealed class Navigator
    {
        /// <summary>Acqua tra le mura e il punto più vicino in cui si può andare.</summary>
        const double OffWallRoom = 10;
        /// <summary>Un mare navigabile, da un muro all'altro.</summary>
        public const double Reach = Chart.Pitch - 2 * (Chart.Wall + OffWallRoom) + 2 * Waters.Cell;
        /// <summary>Quanto si sta di lato attraversando un varco: chi va e chi viene tengono ognuno la propria destra.</summary>
        const double Lane = 9;
        /// <summary>Quanto si sta alla larga dai lati del varco.</summary>
        const double Jamb = 6;

        /// <summary>Il passaggio di un varco, uscendo da un mare.</summary>
        sealed class Passage { public int sea; public Pt into, beyond; }

        readonly Dictionary<int, Waters> seas = new Dictionary<int, Waters>();
        readonly List<int> order = new List<int>();
        /// <summary>Il giro di mari da attraversare per andare da uno all'altro. Cambia solo quando se ne apre uno.</summary>
        readonly Dictionary<(int, int), List<int>> tours = new Dictionary<(int, int), List<int>>();
        readonly Func<int, int, bool> joined;

        public Navigator() { joined = Joined; }

        /// <summary>Aggiunge un mare aperto, con le sue isole già al loro posto nel mondo.</summary>
        public void Open(int sea, List<Island> islands)
        {
            if (!seas.ContainsKey(sea)) order.Add(sea);
            seas[sea] = new Waters(islands, Reach, Chart.OriginOf(sea));
            tours.Clear();
        }

        /// <summary>Vero se tra due mari vicini si passa.</summary>
        public bool Joined(int a, int b) => seas.ContainsKey(a) && seas.ContainsKey(b);

        /// <summary>Il mare aperto in cui sta un punto, o il più vicino se lì non si può andare.</summary>
        int Home(Pt p)
        {
            var sea = Chart.SeaAt(p);
            return seas.ContainsKey(sea) ? sea : M.Least(order, n => M.Distance(p, seas[n].Inside(p)));
        }

        /// <summary>Metri d'acqua fino alle mura.</summary>
        public double WallAt(Pt p) => Chart.WallDistance(p, joined);

        /// <summary>Riporta in acqua una nave finita contro le mura, a `margin` metri. In un varco la rimette in mezzo.</summary>
        public void OffWall(Ship ship, double margin)
        {
            var sea = Chart.SeaAt(ship);
            if (!seas.ContainsKey(sea)) { ship.At = Inside(ship); return; }
            var o = Chart.OriginOf(sea);
            foreach (var s in Chart.SidesOf(sea))
            {
                var over = (ship.x - o.x) * s.dx + (ship.z - o.z) * s.dz - (Chart.Pitch / 2 - Chart.Wall - margin);
                if (over <= 0) continue;
                var across = s.dx != 0 ? ship.z - o.z : ship.x - o.x;
                var along = across - Chart.GateBy(across);
                var aside = Math.Abs(along) - (Chart.Gate - margin);
                if (Joined(sea, s.beyond) && aside < Math.Max(over, margin))
                {
                    if (aside <= 0) continue;
                    ship.x -= Math.Sign(along) * aside * Math.Abs(s.dz);
                    ship.z -= Math.Sign(along) * aside * Math.Abs(s.dx);
                }
                else
                {
                    ship.x -= over * s.dx;
                    ship.z -= over * s.dz;
                }
            }
        }

        /// <summary>Il punto riportato in acque dove si può andare.</summary>
        public Pt Inside(Pt p) => seas.ContainsKey(Chart.SeaAt(p)) && WallAt(p) >= OffWallRoom ? p : seas[Home(p)].Inside(p);

        /// <summary>Il punto stesso se è navigabile, altrimenti il mare più vicino.</summary>
        public Pt NearestSea(Pt p) => seas[Home(p)].NearestSea(p);

        /// <summary>Come `NearestSea`, ma dalla stessa parte delle mura di chi è lì accanto.</summary>
        public Pt NearestTo(Pt p, Pt mate)
        {
            var sea = Home(mate);
            return Home(p) == sea || Clear(mate, p) ? NearestSea(p) : seas[sea].NearestSea(p);
        }

        /// <summary>Vero se si può andare dritti da un punto all'altro senza toccare coste né mura.</summary>
        public bool Clear(Pt from, Pt to, List<Circle> rocks = null)
        {
            int a = Chart.SeaAt(from), b = Chart.SeaAt(to);
            if (!Joined(a, b)) return false;
            if (a == b) return seas[a].Clear(from, to, rocks);
            var side = default(Side);
            foreach (var s in Chart.SidesOf(a)) if (s.beyond == b) { side = s; break; }
            if (side.beyond != b) return false;
            var o = Chart.OriginOf(a);
            double Out(Pt p) => (p.x - o.x) * side.dx + (p.z - o.z) * side.dz;
            double Along(Pt p) => (p.x - o.x) * side.dz + (p.z - o.z) * side.dx;
            // Si passa in un varco quando la retta ci sta dentro da una faccia all'altra delle mura.
            double At(double depth)
            {
                var span = Out(to) - Out(from);
                var t = M.Clamp((depth - Out(from)) / (span != 0 ? span : 1), 0, 1);
                return Along(from) + (Along(to) - Along(from)) * t;
            }
            double near = At(Chart.Pitch / 2 - Chart.Wall), far = At(Chart.Pitch / 2 + Chart.Wall), gate = Chart.GateBy(near);
            return Math.Abs(near - gate) < Chart.Gate - Jamb && Math.Abs(far - gate) < Chart.Gate - Jamb && seas[a].Clear(from, to, rocks) && seas[b].Clear(from, to, rocks);
        }

        /// <summary>I mari da attraversare, estremi compresi: la strada con meno varchi.</summary>
        List<int> Tour(int from, int to)
        {
            if (tours.TryGetValue((from, to), out var known)) return known;
            var before = new Dictionary<int, int> { [from] = from };
            var line = new List<int> { from };
            for (var i = 0; i < line.Count && line[i] != to; i++)
                foreach (var s in Chart.SidesOf(line[i]))
                    if (seas.ContainsKey(s.beyond) && !before.ContainsKey(s.beyond))
                    {
                        before[s.beyond] = line[i];
                        line.Add(s.beyond);
                    }
            var tour = new List<int> { to };
            while (tour[0] != from) tour.Insert(0, before[tour[0]]);
            return tours[(from, to)] = tour;
        }

        /// <summary>Una rotta che aggira le isole e passa dai varchi, senza il punto di partenza. `rocks` come in `Waters.Find`.</summary>
        public List<Pt> Find(Pt from, Pt to, List<Circle> rocks = null)
        {
            int start = Home(from), end = Home(to);
            List<Circle> Within(int sea) => rocks?.Where(c => Chart.SeaAt(c) == sea).ToList();
            if (start == end) return seas[start].Find(from, to, Within(start));
            var path = new List<Pt>();
            var at = from;
            foreach (var p in Passages(from, to, Tour(start, end)))
            {
                path.AddRange(seas[p.sea].Find(at, p.into, Within(p.sea)));
                path.Add(p.beyond);
                at = p.beyond;
            }
            path.AddRange(seas[end].Find(at, to, Within(end)));
            return Straighten(from, path, rocks?.Where(c => M.Distance(c, from) > c.r).ToList());
        }

        /// <summary>I punti in cui una nave passa da questo mare a quello oltre, da ogni varco, e quelli da cui torna: ognuna tiene la sua mano.</summary>
        internal static IEnumerable<(Pt leaving, Pt entering)> Mouths(int sea, int beyond)
        {
            var o = Chart.OriginOf(sea);
            const double far = Chart.Pitch / 2 - Chart.Wall - OffWallRoom;
            foreach (var side in Chart.SidesOf(sea))
                foreach (var gate in side.beyond == beyond ? Chart.Gates : new double[0])
                {
                    Pt At(double lane) => new Pt(o.x + side.dx * far + Math.Abs(side.dz) * gate - side.dz * lane, o.z + side.dz * far + Math.Abs(side.dx) * gate + side.dx * lane);
                    yield return (At(Lane), At(-Lane));
                }
        }

        /// <summary>Da quali varchi passare per fare meno strada, con dove si entra e dove si esce da ognuno.</summary>
        static List<Passage> Passages(Pt from, Pt to, List<int> tour)
        {
            var ways = new List<(double length, Pt at, List<Passage> through)> { (0, from, new List<Passage>()) };
            for (var i = 0; i < tour.Count - 1; i++)
            {
                var sea = tour[i];
                var side = Chart.SidesOf(sea).First(s => s.beyond == tour[i + 1]);
                var o = Chart.OriginOf(sea);
                const double depth = Chart.Wall + OffWallRoom;
                var next = new List<(double, Pt, List<Passage>)>();
                foreach (var gate in Chart.Gates)
                {
                    Pt Mouth(double far) => new Pt(o.x + side.dx * far + Math.Abs(side.dz) * gate - side.dz * Lane, o.z + side.dz * far + Math.Abs(side.dx) * gate + side.dx * Lane);
                    Pt into = Mouth(Chart.Pitch / 2 - depth), beyond = Mouth(Chart.Pitch / 2 + depth);
                    double Long((double length, Pt at, List<Passage> through) way) => way.length + M.Distance(way.at, into) + depth * 2;
                    var best = M.Least(ways, Long);
                    next.Add((Long(best), beyond, new List<Passage>(best.through) { new Passage { sea = sea, into = into, beyond = beyond } }));
                }
                ways = next;
            }
            return M.Least(ways, w => w.length + M.Distance(w.at, to)).through;
        }

        /// <summary>Salta i punti di cui si può fare a meno: chi passa già in linea con un varco non fa deviazioni.</summary>
        List<Pt> Straighten(Pt from, List<Pt> path, List<Circle> rocks)
        {
            var shorter = new List<Pt>();
            var at = from;
            for (var i = 0; i < path.Count; i++)
            {
                if (i < path.Count - 1 && Clear(at, path[i + 1], rocks)) continue;
                shorter.Add(at = path[i]);
            }
            return shorter;
        }
    }
}
