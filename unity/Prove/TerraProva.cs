using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;

namespace Prove
{
    /// <summary>Quanta terra tocca a ogni porto, nelle isole del gioco vero e in quelle a caso: metri quadrati di terra emersa divisi per i porti che ci stanno.</summary>
    static class TerraProva
    {
        static double Terra(Island i)
        {
            var dentro = 0;
            for (var x = i.center.x - i.radius; x <= i.center.x + i.radius; x += 2)
                for (var z = i.center.z - i.radius; z <= i.center.z + i.radius; z += 2)
                    if (i.land.Any(c => M.Hypot(c.x - x, c.z - z) < c.r)) dentro++;
            return dentro * 4.0;
        }

        static void Riga(string nome, IEnumerable<(int porti, double terra)> isole)
        {
            foreach (var g in isole.Where(i => i.porti > 0).GroupBy(i => i.porti).OrderBy(g => g.Key))
            {
                var l = g.Select(i => i.terra / i.porti).OrderBy(x => x).ToList();
                Console.WriteLine($"{nome}: {g.Key} porti, {l.Count} isole, terra per porto minima {l[0]:0}, a meta {l[l.Count / 2]:0}, massima {l[l.Count - 1]:0}");
            }
        }

        public static void Run(int quante)
        {
            var vere = Enumerable.Range(1, quante).AsParallel().WithDegreeOfParallelism(4).SelectMany(s =>
            {
                var c = Shore.Found(1, s, true, null, null, Island.NewestRules);
                return c.islands.Select(i => (c.ports.Count(p => p.islandId == i.id), Terra(i))).ToList();
            }).ToList();
            Riga("gioco vero", vere);
            Console.WriteLine($"gioco vero: {vere.Count(v => v.Item1 == 0)} isole senza porti su {vere.Count}");
        }
    }
}
