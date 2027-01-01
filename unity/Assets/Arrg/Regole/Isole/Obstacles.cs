using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    /// <summary>La forma vera di un modello vista dall'alto, ad altezza d'uomo, precisa a pochi centimetri. Il dentro chiuso è pieno.</summary>
    public sealed class Shape
    {
        readonly double cell;
        readonly int x0, z0, w, h;
        readonly bool[] full;

        public Shape(double cell, int x0, int z0, int w, int h, byte[] bits)
        {
            // Un giro di caselle vuote attorno: da lì si riempie tutto ciò che è aperto.
            (this.cell, this.x0, this.z0, this.w, this.h) = (cell, x0 - 1, z0 - 1, w + 2, h + 2);
            full = new bool[this.w * this.h];
            Array.Fill(full, true);
            var todo = new Stack<int>();
            bool Solid(int i, int j) => i > 0 && j > 0 && i <= w && j <= h && (bits[((j - 1) * w + i - 1) >> 3] >> (((j - 1) * w + i - 1) & 7) & 1) != 0;
            full[0] = false; todo.Push(0);
            while (todo.Count > 0)
            {
                int k = todo.Pop(), i = k % this.w, j = k / this.w;
                void Go(int a, int b) { if (a < 0 || b < 0 || a >= this.w || b >= this.h || !full[b * this.w + a] || Solid(a, b)) return; full[b * this.w + a] = false; todo.Push(b * this.w + a); }
                Go(i + 1, j); Go(i - 1, j); Go(i, j + 1); Go(i, j - 1);
            }
        }

        /// <summary>Quanto manca al bordo da un punto del modello: positivo fuori, negativo dentro. Oltre `reach` non si cerca.</summary>
        public double Gap(double x, double z, double reach)
        {
            double u = x / cell - x0, v = z / cell - z0, n = reach / cell;
            if (u < -n || v < -n || u > w + n || v > h + n) return reach;
            int i = (int)Math.Floor(u), j = (int)Math.Floor(v), m = (int)Math.Ceiling(n);
            bool At(int a, int b) => a >= 0 && b >= 0 && a < w && b < h && full[b * w + a];
            var inside = At(i, j);
            var best = n;
            for (var b = j - m; b <= j + m; b++)
                for (var a = i - m; a <= i + m; a++)
                    if (At(a, b) != inside) best = Math.Min(best, M.Hypot(Math.Max(0, Math.Max(a - u, u - a - 1)), Math.Max(0, Math.Max(b - v, v - b - 1))));
            return (inside ? -best : best) * cell;
        }
    }

    /// <summary>Dove una persona non può stare. La pianta di ogni cosa si legge dal suo stesso modello: un edificio nuovo ingombra giusto senza scriverlo da nessuna parte.</summary>
    public sealed class Obstacles
    {
        /// <summary>Lato delle caselle in cui si segna l'ingombro.</summary>
        public const double Cell = 0.25;
        const double Zone = 16, Reach = 13;
        /// <summary>Conta solo ciò che sta tra le caviglie e il cappello: sotto si scavalca, sopra ci si passa sotto.</summary>
        public const double Low = 0.35, High = 1.7;

        /// <summary>La pianta di un modello: le caselle da 25 cm occupate attorno al suo centro, con il modello non girato. La dà chi conosce i modelli.</summary>
        public static Func<string, Pt[]> Footprint;

        /// <summary>La forma precisa di un modello. La dà chi conosce i modelli.</summary>
        public static Func<string, Shape> Outline;
        static readonly Dictionary<string, Shape> shapes = new Dictionary<string, Shape>();
        static Shape ShapeOf(string model) { lock (shapes) return shapes.TryGetValue(model, out var s) ? s : shapes[model] = Outline?.Invoke(model); }

        /// <summary>Quanto spazio c'è tra un punto e la cosa più vicina, con la sua forma vera: negativo se ci sta dentro. Oltre `reach` non si cerca.</summary>
        public double Gap(double x, double z, double reach, out Prop what)
        {
            what = null;
            var least = reach;
            if (!zones.TryGetValue(Key((int)Math.Floor(x / Zone), (int)Math.Floor(z / Zone)), out var list)) return reach;
            foreach (var p in list)
            {
                double dx = x - p.x, dz = z - p.z;
                double gap;
                if (!double.IsNaN(p.trunk)) gap = M.Hypot(dx, dz) - p.trunk;
                else
                {
                    if (dx * dx + dz * dz > Reach * Reach || ShapeOf(p.model) is not Shape s) continue;
                    double sin = Math.Sin(p.yaw), cos = Math.Cos(p.yaw);
                    gap = s.Gap((dx * cos - dz * sin) / p.scale, (dx * sin + dz * cos) / p.scale, reach / p.scale) * p.scale;
                }
                if (gap < least) (least, what) = (gap, p);
            }
            return least;
        }

        static readonly Dictionary<string, Pt[]> plans = new Dictionary<string, Pt[]>();
        /// <summary>La pianta con il dentro riempito: in un edificio chiuso, come la torre del faro, non ci si può andare.</summary>
        internal static Pt[] Plan(string model)
        {
            lock (plans)
            {
                if (plans.TryGetValue(model, out var known)) return known;
                var plan = Footprint?.Invoke(model);
                if (plan == null || plan.Length == 0) return plans[model] = plan;
                var full = new HashSet<(int, int)>();
                foreach (var q in plan) full.Add(((int)Math.Floor(q.x / Cell), (int)Math.Floor(q.z / Cell)));
                int x0 = int.MaxValue, x1 = int.MinValue, z0 = int.MaxValue, z1 = int.MinValue;
                foreach (var (i, j) in full) { x0 = Math.Min(x0, i - 1); x1 = Math.Max(x1, i + 1); z0 = Math.Min(z0, j - 1); z1 = Math.Max(z1, j + 1); }
                var open = new HashSet<(int, int)> { (x0, z0) };
                var todo = new Stack<(int, int)>(open);
                while (todo.Count > 0)
                {
                    var (i, j) = todo.Pop();
                    foreach (var n in new[] { (i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1) })
                        if (n.Item1 >= x0 && n.Item1 <= x1 && n.Item2 >= z0 && n.Item2 <= z1 && !full.Contains(n) && open.Add(n)) todo.Push(n);
                }
                var all = new List<Pt>();
                for (var i = x0; i <= x1; i++) for (var j = z0; j <= z1; j++) if (!open.Contains((i, j))) all.Add(new Pt((i + 0.5) * Cell, (j + 0.5) * Cell));
                return plans[model] = all.ToArray();
            }
        }

        readonly Func<Pt, double> ground;
        readonly HashSet<long> cells = new HashSet<long>();
        readonly Dictionary<long, List<Prop>> zones = new Dictionary<long, List<Prop>>();
        readonly HashSet<long> seen = new HashSet<long>();
        readonly HashSet<Prop> done = new HashSet<Prop>();
        public Obstacles(Func<Pt, double> ground) { this.ground = ground; }
        /// <summary>Tiene conto anche della forma precisa delle cose, oltre che delle caselle.</summary>
        public bool Fine;

        static long Key(int i, int j) => (long)(i + 32768) * 65536 + (j + 32768);

        public void Add(Prop prop)
        {
            if (prop.trunk < 0) return;
            var reach = double.IsNaN(prop.trunk) ? Reach : prop.trunk;
            for (var i = (int)Math.Floor((prop.x - reach - 1) / Zone); i <= Math.Floor((prop.x + reach + 1) / Zone); i++)
                for (var j = (int)Math.Floor((prop.z - reach - 1) / Zone); j <= Math.Floor((prop.z + reach + 1) / Zone); j++)
                {
                    var zone = Key(i, j);
                    if (!zones.TryGetValue(zone, out var list)) zones[zone] = list = new List<Prop>();
                    list.Add(prop);
                    seen.Remove(zone);
                }
        }

        /// <summary>Toglie una cosa, e segna di nuovo le caselle di chi le stava accanto.</summary>
        public void Remove(Prop prop)
        {
            foreach (var list in zones.Values) list.Remove(prop);
            cells.Clear(); seen.Clear(); done.Clear();
        }

        /// <summary>C'è qualcosa a meno di `room` da un punto?</summary>
        public bool Hit(double x, double z, double room)
        {
            Look(x, z);
            var n = (int)Math.Ceiling(room / Cell);
            int i = M.RoundInt(x / Cell), j = M.RoundInt(z / Cell);
            for (var a = -n; a <= n; a++)
                for (var b = -n; b <= n; b++)
                    if (M.Hypot((i + a) * Cell - x, (j + b) * Cell - z) <= room && cells.Contains(Key(i + a, j + b))) return true;
            // Le caselle arrotondano: dove passa una persona conta anche la forma vera.
            return Fine && room > 0.3 && room < 0.6 && Gap(x, z, room - 0.06, out _) < room - 0.061;
        }

        /// <summary>Questo punto è proprio dentro qualcosa?</summary>
        public bool Inside(double x, double z)
        {
            Look(x, z);
            return cells.Contains(Key(M.RoundInt(x / Cell), M.RoundInt(z / Cell)));
        }

        /// <summary>Il punto libero più vicino.</summary>
        public Pt Free(Pt p, double room)
        {
            if (!Hit(p.x, p.z, room)) return p;
            for (var r = 0.25; r < 4; r += 0.25)
                for (var k = 0; k < 16; k++)
                {
                    var a = k / 16.0 * M.TAU;
                    var at = new Pt(p.x + Math.Sin(a) * r, p.z + Math.Cos(a) * r);
                    if (!Hit(at.x, at.z, room)) return at;
                }
            return p;
        }

        /// <summary>Come `Free`, ma dalla parte in cui ci si può davvero andare: chi è stretto contro qualcosa non lo attraversa per liberarsi.</summary>
        public Pt Away(Pt p, double room)
        {
            if (!Hit(p.x, p.z, room)) return p;
            var here = Gap(p.x, p.z, 0.5, out _);
            for (var r = 0.25; r < 4; r += 0.25)
                for (var k = 0; k < 16; k++)
                {
                    double a = k / 16.0 * M.TAU, sin = Math.Sin(a), cos = Math.Cos(a);
                    if (Hit(p.x + sin * r, p.z + cos * r, room)) continue;
                    var open = true;
                    for (var d = 0.1; d < r && open; d += 0.1) open = Gap(p.x + sin * d, p.z + cos * d, 0.5, out _) >= Math.Min(0.22, here - 0.002);
                    if (open) return new Pt(p.x + sin * r, p.z + cos * r);
                }
            return Free(p, room);
        }

        /// <summary>Si va dritti da un punto all'altro senza urtare niente?</summary>
        public bool Clear(Pt a, Pt b, double room)
        {
            var far = M.Distance(a, b);
            if (far == 0) return !Hit(a.x, a.z, room);
            var n = (int)Math.Ceiling(far / 0.3);
            for (var k = 1; k < n; k++) if (Hit(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, room)) return false;
            return true;
        }

        /// <summary>Le caselle che una cosa occupa nel mondo.</summary>
        public static IEnumerable<(int i, int j)> Spread(Prop prop)
        {
            var plan = Plan(prop.model);
            if (plan == null) yield break;
            double sin = Math.Sin(prop.yaw), cos = Math.Cos(prop.yaw);
            foreach (var q in plan) yield return (M.RoundInt((prop.x + (q.x * cos + q.z * sin) * prop.scale) / Cell), M.RoundInt((prop.z + (q.z * cos - q.x * sin) * prop.scale) / Cell));
        }

        void Look(double x, double z)
        {
            var zone = Key((int)Math.Floor(x / Zone), (int)Math.Floor(z / Zone));
            if (!seen.Add(zone) || !zones.TryGetValue(zone, out var list)) return;
            foreach (var prop in list)
            {
                if (!done.Add(prop)) continue;
                if (!double.IsNaN(prop.trunk)) { Disc(prop.x, prop.z, prop.trunk); continue; }
                var plan = Plan(prop.model);
                if (plan == null) { Disc(prop.x, prop.z, 2.5); continue; }
                double sin = Math.Sin(prop.yaw), cos = Math.Cos(prop.yaw);
                foreach (var q in plan)
                {
                    // Girando, tra una casella e l'altra resterebbero dei buchi: si segnano le quattro attorno.
                    double wx = (prop.x + (q.x * cos + q.z * sin) * prop.scale) / Cell, wz = (prop.z + (q.z * cos - q.x * sin) * prop.scale) / Cell;
                    int i = (int)Math.Floor(wx), j = (int)Math.Floor(wz);
                    cells.Add(Key(i, j)); cells.Add(Key(i + 1, j)); cells.Add(Key(i, j + 1)); cells.Add(Key(i + 1, j + 1));
                }
            }
        }

        void Disc(double x, double z, double r)
        {
            for (var i = (int)Math.Floor((x - r) / Cell); i <= Math.Ceiling((x + r) / Cell); i++)
                for (var j = (int)Math.Floor((z - r) / Cell); j <= Math.Ceiling((z + r) / Cell); j++)
                    if (M.Hypot(i * Cell - x, j * Cell - z) <= r) cells.Add(Key(i, j));
        }
    }
}
