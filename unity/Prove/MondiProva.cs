using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>
    /// Cerca mondi interi senza nessun difetto: cinque mari, venti isole, tre giorni di vita ciascuna. Quelli buoni si aggiungono al file, con le correzioni già fatte,
    /// e diventano i mondi da cui cominciano le partite nuove (`Regole/Worlds.cs`, scritto da strumenti/mondi.py).
    /// </summary>
    static class MondiProva
    {
        const int Mari = 5;
        public static void Run(string impronte, string file, int primo, int quanti)
        {
            GenteProva.Impronte(impronte);
            int buoni = 0, visti = 0;
            var insieme = int.TryParse(Environment.GetEnvironmentVariable("INSIEME"), out var n) ? n : 12;
            Parallel.For(primo, primo + quanti, new ParallelOptions { MaxDegreeOfParallelism = insieme }, seme =>
            {
                var piani = new string[Mari];
                string male = null;
                for (var m = 1; m <= Mari && male == null; m++)
                {
                    var costa = Shore.Found(m, seme, true, null, null, Island.NewestRules);
                    piani[m - 1] = costa.sea.plan;
                    foreach (var isola in costa.islands)
                    {
                        var terra = new Land(isola, costa.ports);
                        var f = Inspector.Look(terra);
                        if (f.Count == 0) f.AddRange(Inspector.Live(terra, 1440));
                        if (f.Count > 0) { male = $"mare {m} isola {isola.id}: {f[0].text}"; break; }
                    }
                }
                lock (piani.GetType())
                {
                    visti++;
                    if (male == null) { buoni++; File.AppendAllText(file, $"{Island.NewestRules}|{seme}|{string.Join("|", piani)}\n"); }
                    Console.WriteLine($"{seme} {male ?? "buono"} ({buoni} su {visti})");
                }
            });
        }
    }
}
