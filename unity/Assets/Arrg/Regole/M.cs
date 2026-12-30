using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>
    /// I conti di base. Seno, coseno e simili si arrotondano a precisione singola: le ultime cifre cambiano da un
    /// processore all'altro, e la stessa partita deve avere la stessa mappa su PC e telefono.
    /// </summary>
    public static class M
    {
        public const double PI = Math.PI;
        public const double TAU = Math.PI * 2;
        public static double Sin(double v) => (float)Math.Sin(v);
        public static double Cos(double v) => (float)Math.Cos(v);
        public static double Atan2(double y, double x) => (float)Math.Atan2(y, x);
        public static double Exp(double v) => (float)Math.Exp(v);
        public static double Pow(double v, double e) => (float)Math.Pow(v, e);
        public static double Hypot(double x, double z) => Math.Sqrt(x * x + z * z);
        /// <summary>I mezzi vanno sempre in su, anche sotto zero.</summary>
        public static double Round(double v) => Math.Floor(v + 0.5);
        public static int RoundInt(double v) => (int)Math.Floor(v + 0.5);
        public static double Clamp(double v, double low, double high) => Math.Max(low, Math.Min(high, v));

        public static double Distance(Pt a, Pt b) => Hypot(a.x - b.x, a.z - b.z);

        /// <summary>Differenza tra due direzioni, tra -PI e PI.</summary>
        public static double AngleDelta(double from, double to)
        {
            var d = ((to - from) % TAU + TAU) % TAU;
            return d > PI ? d - TAU : d;
        }
        public static double HeadingTo(Pt a, Pt b) => Atan2(b.x - a.x, b.z - a.z);

        /// <summary>Il primo tra quelli con il valore più basso, o niente se l'elenco è vuoto.</summary>
        public static T Least<T>(IEnumerable<T> items, Func<T, double> value)
        {
            var best = default(T);
            var least = 0.0;
            var any = false;
            foreach (var item in items)
            {
                var v = value(item);
                if (any && !(v < least)) continue;
                best = item;
                least = v;
                any = true;
            }
            return best;
        }

        /// <summary>Numeri tra 0 e 1, sempre gli stessi per lo stesso seme (mulberry32).</summary>
        public static double NextRandom(ref long seed)
        {
            unchecked
            {
                var s = (int)(seed + 0x6d2b79f5);
                seed = s;
                var t = s;
                t = (t ^ (int)((uint)t >> 15)) * (t | 1);
                t ^= t + (t ^ (int)((uint)t >> 7)) * (t | 61);
                return (uint)(t ^ (int)((uint)t >> 14)) / 4294967296.0;
            }
        }

        public static List<T> Shuffled<T>(IEnumerable<T> items, long seed)
        {
            var state = seed;
            var list = items.ToList();
            for (var i = list.Count - 1; i > 0; i--)
            {
                var j = (int)Math.Floor(NextRandom(ref state) * (i + 1));
                (list[i], list[j]) = (list[j], list[i]);
            }
            return list;
        }
    }

    public struct Pt
    {
        public double x, z;
        public Pt(double x, double z) { this.x = x; this.z = z; }
        public Pt Plus(Pt by) => new Pt(x + by.x, z + by.z);
    }

    public struct Circle
    {
        public double x, z, r;
        public Circle(double x, double z, double r) { this.x = x; this.z = z; this.r = r; }
        public Circle(Pt p, double r) : this(p.x, p.z, r) { }
        public static implicit operator Pt(Circle c) => new Pt(c.x, c.z);
        public Circle Moved(Pt by) => new Circle(x + by.x, z + by.z, r);
    }
}
