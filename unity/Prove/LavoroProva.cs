using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>Quanto lavora un'isola in un giorno: consegne al magazzino di ogni paese, giri dei carretti, ore in giro; e se rifacendola viene identica.</summary>
    static class LavoroProva
    {
        public static void Run(string impronte, int quante, double secondi)
        {
            GenteProva.Impronte(impronte);
            var salto = int.TryParse(Environment.GetEnvironmentVariable("SALTO"), out var su) ? su : 0;
            var random = new Random(9000 + salto);
            var ricette = Enumerable.Range(0, quante).Select(_ => { var r = Recipe.Any(random.NextDouble); r.rules = Island.NewestRules; return r; }).ToList();
            var righe = new List<(string isola, string paese, Work lavoro, int consegne, double lontano)>();
            var carri = new List<(string isola, int soste)>();
            int diverse = 0, rifatte = 0;
            // Quanta gente è in giro a tanti secondi dal buio.
            // Calca davanti ai magazzini: quante persone ferme o in cammino entro quattro metri, ogni secondo di giorno.
            var calca = new int[30]; var peggio = new List<(int lunga, string isola, int quando, Pt dove)>();
            var momenti = new[] { 200, 150, 120, 90, 60, 30, 10 };
            var fuori = new int[momenti.Length]; var tutti = new int[momenti.Length];
            Parallel.For(0, quante, new ParallelOptions { MaxDegreeOfParallelism = 8 }, i =>
            {
                var codice = ricette[i].Code;
                string Vita(bool conta)
                {
                    var mondo = ricette[i].Draw(); var land = new Land(mondo.islands[0], mondo.ports);
                    var viva = new Alive(land);
                    var portava = new Dictionary<Person, bool>();
                    var fatte = new Dictionary<Townsfolk, int>();
                    var soste = 0;
                    var orma = 17L;
                    var dura = new Dictionary<Depot, int>();
                    while (viva.Seconds < secondi)
                    {
                        viva.Step(viva.Night);
                        if (conta && viva.steps % 10 == 0 && !viva.Night) foreach (var d in land.depots)
                        {
                            var davanti = Land.Facing(d.Face, d.yaw, 0, 4.5);
                            var n = viva.folks.Sum(f => f.people.Count(p => !p.hidden && M.Distance(p.At, davanti) < 4));
                            lock (calca) calca[Math.Min(29, n)]++;
                            var l = n >= 7 ? dura.GetValueOrDefault(d) + 1 : 0;
                            dura[d] = l;
                            if (l >= 10) lock (peggio) { peggio.RemoveAll(x => x.isola == codice && x.lunga < l && x.quando == (int)viva.Seconds - 1); peggio.Add((l, codice, (int)viva.Seconds, davanti)); }
                        }
                        if (conta) for (var m = 0; m < momenti.Length; m++) if (Math.Abs(Monsters.UntilNight(viva.Seconds + Inspector.Morning) - momenti[m]) < 0.05 && !viva.Night)
                            lock (righe) foreach (var f in viva.folks) foreach (var p in f.people) if (p.trade != Trade.Watch && p.trade != Trade.Carter) { tutti[m]++; if (!p.hidden) fuori[m]++; }
                        foreach (var f in viva.folks) foreach (var p in f.people)
                        {
                            portava.TryGetValue(p, out var prima);
                            if (prima && !p.load.Any && f.quarter.depot != null && M.Distance(p.At, f.quarter.depot.spot) < 12) fatte[f] = fatte.GetValueOrDefault(f) + 1;
                            portava[p] = p.load.Any;
                            if (viva.steps % 100 == 0) orma = orma * 31 + BitConverter.DoubleToInt64Bits(p.x) + BitConverter.DoubleToInt64Bits(p.z);
                        }
                    }
                    if (conta) lock (righe)
                    {
                        soste = (int)viva.wagons.Sum(w => w.walked);
                        foreach (var f in viva.folks) righe.Add((codice, f.quarter.port.name, f.quarter.work, fatte.GetValueOrDefault(f), f.quarter.depot == null ? -1 : M.Distance(f.quarter.site, f.quarter.depot.spot)));
                        if (viva.wagons.Count > 0) carri.Add((codice, soste));
                    }
                    return orma.ToString();
                }
                var una = Vita(true);
                if (i % 6 != 0) return;
                var due = Vita(false);
                lock (righe) { rifatte++; if (una != due) { diverse++; Console.WriteLine("  DIVERSA " + codice); } }
            });
            Console.WriteLine($"{quante} isole, {righe.Count} paesi, {secondi:0} secondi; rifatte {rifatte}, diverse {diverse}");
            foreach (var g in righe.GroupBy(r => r.lavoro).OrderBy(g => g.Average(r => r.consegne)))
                Console.WriteLine($"  {g.Key,-10} {g.Count(),4} paesi, consegne in media {g.Average(r => r.consegne),5:0.0}, la meno {g.Min(r => r.consegne)}, senza {g.Count(r => r.consegne == 0)}");
            foreach (var r in righe.Where(r => r.consegne < 3).Take(12)) Console.WriteLine($"    {r.isola} {r.paese} {r.lavoro}: {r.consegne}, bottega a {r.lontano:0} m dal magazzino");
            Console.WriteLine($"  carretti: {carri.Count} isole, metri fatti in media {(carri.Count > 0 ? carri.Average(c => c.soste) : 0):0.0}, isole con meno di 60 metri a carretto {carri.Count(c => c.soste < 60)}");
            Console.WriteLine($"  davanti ai magazzini: 5 o più persone {100.0 * calca.Skip(5).Sum() / calca.Sum():0.0}% del tempo, 7 o più {100.0 * calca.Skip(7).Sum() / calca.Sum():0.00}%, 9 o più {100.0 * calca.Skip(9).Sum() / calca.Sum():0.00}%; calche di almeno dieci secondi {peggio.Count}");
            foreach (var x in peggio.OrderByDescending(x => x.lunga).Take(6)) Console.WriteLine($"    {x.isola}: {x.lunga} s fino a {x.quando} ({x.dove.x:0} {x.dove.z:0})");
            Console.WriteLine("  in giro prima del buio: " + string.Join(", ", momenti.Select((m, i) => $"{m} s {(tutti[i] > 0 ? 100.0 * fuori[i] / tutti[i] : 0):0}%")));
            foreach (var c in carri.Where(c => c.soste < 60).Take(5)) Console.WriteLine($"    {c.isola}");
        }
    }
}
