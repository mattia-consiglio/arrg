using System;
using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>`width` e `depth` sono i lati del rettangolo che comincia in (x, z).</summary>
    public struct Bounds { public double x, z, width, depth; public Pt From => new Pt(x, z); }

    /// <summary>Una direzione di un mare, con il mare che c'è oltre.</summary>
    public struct Side { public int dx, dz, beyond; }

    /// <summary>
    /// Dove sta ogni mare nell'unica mappa del mondo. I mari sono quadrati uguali, uno accanto all'altro, che si
    /// avvolgono a chiocciola attorno al primo: ognuno confina con quello prima, e quasi sempre con uno più vecchio.
    /// </summary>
    public static class Chart
    {
        /// <summary>Distanza tra i centri di due mari vicini: un multiplo delle caselle di nebbia.</summary>
        public const double Pitch = 1200;
        const double Half = Pitch / 2;
        /// <summary>Metà dello spessore delle mura tra due mari.</summary>
        public const double Wall = 5;
        /// <summary>Metà della larghezza di un varco.</summary>
        public const double Gate = 24;
        /// <summary>Dove stanno i varchi lungo ogni lato, contando dal suo centro: tutti alla stessa distanza, anche girato l'angolo.</summary>
        public const double GateGap = Pitch / 3;
        public static readonly double[] Gates = { -GateGap, 0, GateGap };
        /// <summary>Il varco più vicino a un punto del lato.</summary>
        public static double GateBy(double along) => GateGap * Math.Max(-1, Math.Min(1, M.Round(along / GateGap)));
        /// <summary>I mari della campagna si vedono sulla mappa fin dall'inizio, anche chiusi.</summary>
        const int Shown = 3;
        /// <summary>Quanti numeri ha ogni mare per i suoi porti, le sue isole e i suoi covi.</summary>
        public const int PortsEach = 10, IslandsEach = 4, LairsEach = 20;

        /// <summary>Il numero nel mondo di qualcosa che in ogni mare si conta da 1. Nel primo mare è lo stesso.</summary>
        public static int IdIn(int sea, int id, int each) => (sea - 1) * each + id;
        /// <summary>Quanti mari ha il mondo quando ne sono aperti `open`: c'è sempre anche il prossimo.</summary>
        public static int SeasShown(int open) => Math.Max(Shown, open + 1);

        static readonly List<(int cx, int cz)> cells = new List<(int, int)> { (0, 0) };
        static readonly Dictionary<(int, int), int> numbers = new Dictionary<(int, int), int> { [(0, 0)] = 1 };
        static readonly (int cx, int cz)[] steps = { (1, 0), (0, 1), (-1, 0), (0, -1) };

        /// <summary>I primi mille mari si contano subito: poi li si può leggere da più fili insieme.</summary>
        static Chart() => Unroll(() => cells.Count >= 1024);

        /// <summary>Un passo a est, uno a sud, due a ovest, due a nord, tre a est e così via.</summary>
        static void Unroll(Func<bool> done)
        {
            var at = cells[0];
            var count = 1;
            for (var side = 0; !done(); side++)
                for (var i = 0; i <= side >> 1; i++)
                {
                    at = (at.cx + steps[side % 4].cx, at.cz + steps[side % 4].cz);
                    if (++count <= cells.Count) continue;
                    cells.Add(at);
                    numbers[at] = count;
                }
        }
        static (int cx, int cz) CellOf(int sea)
        {
            if (cells.Count < sea) Unroll(() => cells.Count >= sea);
            return cells[sea - 1];
        }
        static int NumberOf((int, int) cell)
        {
            if (numbers.TryGetValue(cell, out var known)) return known;
            Unroll(() => numbers.ContainsKey(cell));
            return numbers[cell];
        }

        /// <summary>Il centro di un mare.</summary>
        public static Pt OriginOf(int sea)
        {
            var (cx, cz) = CellOf(sea);
            return new Pt(cx * Pitch, cz * Pitch);
        }

        /// <summary>In quale mare si trova un punto, aperto o no.</summary>
        public static int SeaAt(Pt p) => NumberOf((M.RoundInt(p.x / Pitch), M.RoundInt(p.z / Pitch)));

        static readonly Dictionary<int, Side[]> sides = new Dictionary<int, Side[]>();
        /// <summary>Le quattro direzioni di un mare, con il mare che c'è oltre.</summary>
        public static Side[] SidesOf(int sea)
        {
            lock (sides) return SidesNow(sea);
        }
        static Side[] SidesNow(int sea)
        {
            if (sides.TryGetValue(sea, out var known)) return known;
            var (cx, cz) = CellOf(sea);
            var list = new Side[4];
            for (var i = 0; i < 4; i++) list[i] = new Side { dx = steps[i].cx, dz = steps[i].cz, beyond = NumberOf((cx + steps[i].cx, cz + steps[i].cz)) };
            return sides[sea] = list;
        }

        /// <summary>Il rettangolo che contiene i mari da `from` a `count`.</summary>
        public static Bounds BoundsOf(int count, int from = 1)
        {
            double x0 = double.PositiveInfinity, z0 = x0, x1 = -x0, z1 = -x0;
            for (var i = from; i <= count; i++)
            {
                var o = OriginOf(i);
                x0 = Math.Min(x0, o.x); z0 = Math.Min(z0, o.z);
                x1 = Math.Max(x1, o.x); z1 = Math.Max(z1, o.z);
            }
            return new Bounds { x = x0 - Half, z = z0 - Half, width = x1 - x0 + Pitch, depth = z1 - z0 + Pitch };
        }

        /// <summary>Metri d'acqua fino alle mura, negativi dentro. `open` dice se i varchi verso un altro mare si possono passare.</summary>
        public static double WallDistance(Pt p, Func<int, int, bool> open)
        {
            var sea = SeaAt(p);
            var o = OriginOf(sea);
            double x = p.x - o.x, z = p.z - o.z;
            var best = double.PositiveInfinity;
            foreach (var s in SidesOf(sea))
            {
                var gone = Math.Max(0, Half - Wall - (x * s.dx + z * s.dz));
                if (gone >= best) continue;
                // Gli assi scambiati bastano a dire quanto si è lontani dal centro del lato: i varchi sono simmetrici.
                var across = Math.Abs(x * s.dz + z * s.dx);
                var along = Math.Abs(across - GateBy(across));
                var depth = x * s.dx + z * s.dz - (Half - Wall);
                if (!open(sea, s.beyond)) best = Math.Min(best, -depth);
                else if (along < Gate) best = Math.Min(best, M.Hypot(gone, Gate - along));
                else best = Math.Min(best, gone != 0 ? gone : -Math.Min(depth, along - Gate));
            }
            return best;
        }
    }
}
