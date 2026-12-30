using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Arrg.Regole;
using Arrg.Regole.Isole;

namespace Prove
{
    /// <summary>Le isole segnalate, una per una e per più giorni: che difetti hanno con le regole di adesso, e che cosa fanno i carretti.</summary>
    static class CodiciProva
    {
        public static void Run(string impronte, string elenco, int giorni)
        {
            GenteProva.Impronte(impronte);
            var codici = File.Exists(elenco) ? File.ReadLines(elenco).Select(r => r.Trim()).Where(r => r != "").ToArray() : elenco.Split(',');
            foreach (var testo in codici.AsParallel().AsOrdered().WithDegreeOfParallelism(8).Select(c => Una(c, giorni))) Console.WriteLine(testo);
        }

        static void Segui(Land land, double fino)
        {
            var crowd = new Crowd();
            var folks = land.quarters.Select(q => new Townsfolk(q, land, crowd)).ToList();
            var wagons = Wagon.Of(land, crowd);
            for (var i = 0; i * 0.1 < fino; i++)
            {
                var night = Monsters.IsNight(i * 0.1 + Inspector.Morning);
                foreach (var f in folks) f.Update(i * 0.1, 0.1, new Hour { rest = night, left = Monsters.UntilNight(i * 0.1 + Inspector.Morning), work = !night, step = !night, ship = i % 900 > 300 });
                foreach (var w in wagons) w.Update(i * 0.1, 0.1, night, wagons);
                if (i * 0.1 > fino - 30 && i % 50 == 0)
                    foreach (var w in wagons) if (w.stuck > 2 || w.Waiting > 2 || i * 0.1 > fino - 6)
                        Console.WriteLine($"{i * 0.1:0.0} {w.Why} " + string.Join("", folks.SelectMany(f => f.people).Where(p => !p.hidden && w.discs.Any(d => M.Hypot(d.x - p.x, d.z - p.z) < d.r + 0.6)).Select(p => $"| {p.trade} ({p.x:0.00} {p.z:0.00}) muro {(land.obstacles.Hit(p.x, p.z, 0.25) ? "si" : "no")} terra {land.Ground(p.At):0.0} da ruota {M.Hypot(w.discs[4].x - p.x, w.discs[4].z - p.z):0.00}, avanti {Math.Sin(w.Heading(4)) * (p.x - w.discs[4].x) + Math.Cos(w.Heading(4)) * (p.z - w.discs[4].z):0.00}")));
            }
        }

        static string Una(string codice, int giorni)
        {
            // "vera 12/3" è la terza isola della partita 12, come le chiama la serie.
            var vera = codice.StartsWith("vera ") ? codice.Substring(5).Split('/').Select(int.Parse).ToArray() : null;
            var r = vera != null ? null : Recipe.Read(codice, out _);
            if (r == null && vera == null) return codice + " non si legge";
            if (r != null && Environment.GetEnvironmentVariable("COMERA") == null) r.rules = Recipe.Generator;
            var costa = vera != null ? Shore.Found(1, vera[0], true, null, null, Island.NewestRules) : Shore.Found(1, 1, true, null, r);
            var terra = new Land(costa.islands[vera == null ? 0 : vera[1] - 1], costa.ports);
            if (Environment.GetEnvironmentVariable("SEGUI") is string segui) { Segui(terra, double.Parse(segui)); return ""; }
            var difetti = Inspector.Look(terra);
            var mezzi = new List<Flaw>();
            difetti.AddRange(Inspector.Live(terra, Inspector.WholeDay + (giorni - 1) * Monsters.Day, null, mezzi));
            var carri = Wagon.Of(terra, new Crowd());
            return $"{(r == null ? codice : r.Code)}: {terra.quarters.Count} porti ({r?.Left ?? 0} non ci stavano), carretti {carri.Count}, difetti {difetti.Count}, mezzi difetti {mezzi.Count}, blocchi {terra.crags.Count}\n" + string.Join("", difetti.Concat(mezzi.Take(4)).Select(f => $"   {f.after:0} {Inspector.NameOf(f.kind)} ({f.at.x:0}, {f.at.z:0}): {f.text}\n"));
        }
    }
}
