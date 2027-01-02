using System;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    static class IsoleProva
    {
        static string N(double v) => double.IsInfinity(v) || double.IsNaN(v) ? "x" : v.ToString("F4", CultureInfo.InvariantCulture);
        /// <summary>Le stesse misure di confronto/isole.mjs.</summary>
        public static void Run(string file)
        {
            var lines = new List<string>();
            var clock = System.Diagnostics.Stopwatch.StartNew();
            foreach (var island in Data.Islands)
            {
                var t = new Land(island, Data.Ports);
                lines.Add($"isola {island.id} {t.quarters.Count} {t.roads.Count} {t.depots.Count}");
                foreach (var q in t.quarters) lines.Add($"paese {N(q.site.x)} {N(q.site.z)} {N(q.slip)} {(q.annex != null ? N(q.annex.spot.x) + " " + N(q.annex.spot.z) : "-")}");
                foreach (var d in t.depots) lines.Add($"magazzino {N(d.spot.x)} {N(d.spot.z)} {N(d.yaw)}");
                foreach (var q in t.quarters) foreach (var p in t.Plots(q)) lines.Add($"campo {N(p.area.x0)} {N(p.area.x1)} {N(p.area.z0)} {N(p.area.z1)}");
                var r = island.radius;
                for (var i = 0; i < 3000; i++)
                {
                    double x = island.center.x + (i * 0.7548776662 % 1 * 2 - 1) * r, z = island.center.z + (i * 0.5698402910 % 1 * 2 - 1) * r;
                    var s = t.At(x, z);
                    lines.Add("y " + string.Join(" ", new[] { s.y, s.sand, s.soil, s.cliff, s.inland }.Select(N)));
                }
                Console.WriteLine($"isola {island.id}: {t.props.Count} oggetti, {clock.ElapsedMilliseconds} ms");
                clock.Restart();
            }
            File.WriteAllLines(file, lines);
        }
    }
}
