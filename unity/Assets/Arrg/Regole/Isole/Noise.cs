using System;

namespace Arrg.Regole.Isole
{
    /// <summary>Numeri a caso legati a un posto: gli stessi del gioco nel browser, così le isole nascono uguali.</summary>
    public static class Noise
    {
        /// <summary>Come `|0` in JavaScript: butta i decimali.</summary>
        static int Whole(double v) => unchecked((int)(long)v);

        public static double Hash(double x, double y, double z = 0) => Hash(Whole(x), Whole(y), Whole(z));
        public static double Hash(int x, int y, int z = 0)
        {
            unchecked
            {
                var h = (uint)((x * 374761393) ^ (y * 668265263) ^ (z * 2147483647));
                h = (h ^ (h >> 13)) * 1274126177u;
                return (h ^ (h >> 16)) / 4294967296.0;
            }
        }

        /// <summary>Rumore morbido tra 0 e 1.</summary>
        public static double At(double x, double y)
        {
            double fx0 = Math.Floor(x), fy0 = Math.Floor(y);
            int ix = (int)fx0, iy = (int)fy0;
            double fx = x - fx0, fy = y - fy0;
            double sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
            var top = Hash(ix, iy) * (1 - sx) + Hash(ix + 1, iy) * sx;
            var bottom = Hash(ix, iy + 1) * (1 - sx) + Hash(ix + 1, iy + 1) * sx;
            return top * (1 - sy) + bottom * sy;
        }

        public static double Mix(double a, double b, double t) => a + (b - a) * t;
        public static double Clamp(double v) => v < 0 ? 0 : v > 1 ? 1 : v;
        public static double Smooth(double a, double b, double v)
        {
            var t = Clamp((v - a) / (b - a));
            return t * t * (3 - 2 * t);
        }
    }
}
