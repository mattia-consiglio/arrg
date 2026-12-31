using System;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>La pianta delle isole di tante partite, una riga per isola: due versioni del gioco si confrontano riga per riga. Le isole delle partite già iniziate non devono cambiare.</summary>
    static class PiantaProva
    {
        public static void Run(string impronte, int partite)
        {
            GenteProva.Impronte(impronte);
            var regole = int.TryParse(Environment.GetEnvironmentVariable("REGOLE"), out var r) ? r : 4;
            foreach (var riga in Enumerable.Range(1, partite).AsParallel().AsOrdered().WithDegreeOfParallelism(8).SelectMany(g =>
            {
                var s = Shore.Found(1, g, true, null, null, regole);
                return s.islands.Select(i =>
                {
                    var l = new Land(i, s.ports);
                    string N(double v) => v.ToString("F2", CultureInfo.InvariantCulture);
                    var edifici = l.props.Where(p => p.kind != PropKind.Plant && p.kind != PropKind.Rock && p.kind != PropKind.Crag).Select(p => $"{p.kind} {N(p.x)} {N(p.z)} {N(p.yaw)}");
                    var piante = l.props.Where(p => p.kind == PropKind.Plant || p.kind == PropKind.Rock || p.kind == PropKind.Crag).Select(p => $"{N(p.x)} {N(p.z)}").ToList();
                    return $"{g}/{i.id}\t{string.Join(";", edifici)}\t{piante.Count}:{string.Join(";", piante)}\t{N(l.roads.Sum(a => Trails.Measure(a.path)))}";
                });
            })) Console.WriteLine(riga);
        }
    }
}
