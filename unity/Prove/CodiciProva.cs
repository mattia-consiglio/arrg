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

        static double[] Numeri(string testo) => testo.Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray();

        static void Segui(Land land, double fino)
        {
            var crowd = new Crowd();
            if (Environment.GetEnvironmentVariable("POSTI") != null) foreach (var q in land.quarters) Console.WriteLine($"{q.port.name} {q.work} bottega {q.site.x:0.0} {q.site.z:0.0} verso {q.yaw:0.00}; accanto {q.annex?.good} {q.annex?.spot.x:0.0} {q.annex?.spot.z:0.0}; magazzino {q.depot?.spot.x:0.0} {q.depot?.spot.z:0.0}");
            var folks = land.quarters.Select(q => new Townsfolk(q, land, crowd)).ToList();
            var wagons = Wagon.Of(land, crowd);
            if (Environment.GetEnvironmentVariable("STALLE") != null) foreach (var w in wagons) Console.WriteLine($"giro {w.Round:0} stalle {string.Join(" ", w.Nests)}");
            // Con DOVE si dice anche dove sta quel punto rispetto al magazzino: di lato, e verso la facciata.
            if (Environment.GetEnvironmentVariable("DOVE") is string punto)
            {
                var c = punto.Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
                foreach (var d in land.quarters.Select(q => q.depot).Where(d => d != null).Distinct())
                {
                    double dx = c[0] - d.spot.x, dz = c[1] - d.spot.z, sin = Math.Sin(d.yaw), cos = Math.Cos(d.yaw);
                    if (M.Hypot(dx, dz) < 20) Console.WriteLine($"magazzino {d.Model}: lato {dx * cos - dz * sin:0.00}, avanti {dx * sin + dz * cos:0.00}");
                }
            }
            // STORIA="x,z": che cosa ha fatto negli ultimi 240 secondi chi alla fine si trova lì.
            // STRETTE=1: quanta gente passa tra due cose vicine, su cento passi fatti.
            var strette = Environment.GetEnvironmentVariable("STRETTE") != null; int passi = 0, stretti = 0;
            var storia = new Dictionary<Person, List<string>>();
            for (var i = 0; i * 0.1 < fino; i++)
            {
                if (strette && i % 5 == 0) foreach (var p in folks.SelectMany(f => f.people)) if (!p.hidden) { passi++; if (land.Narrow(p.x, p.z)) stretti++; }
                if (Environment.GetEnvironmentVariable("FILE") != null && i % 100 == 0) Console.WriteLine($"{i * 0.1:0} " + string.Join(" | ", land.quarters.Where(q => q.depot != null).Select(q => crowd.At(q.depot)).Select(q => $"fila {q.line.Count} dentro {q.busy.Count} passati {q.passed}")));
                if (Environment.GetEnvironmentVariable("STORIA") is string fine)
                {
                    if (i * 0.1 > fino - 1600 && i % 40 == 0) foreach (var p in folks.SelectMany(f => f.people)) { if (!storia.TryGetValue(p, out var l)) storia[p] = l = new List<string>(); l.Add($"{i * 0.1:0} {(p.hidden ? "dentro" : "")} ({p.x:0.0} {p.z:0.0}) {p.load.good} {p.Why}"); }
                    if (Math.Abs(i * 0.1 - fino + 0.5) < 0.01)
                    {
                        var chi = fine[0] == '#' ? folks[fine.Contains(':') ? int.Parse(fine.Substring(1).Split(':')[0]) : 0].people[int.Parse(fine.Substring(1).Split(':').Last())] : null; // "#19": la persona 19 del primo paese; "#2:19" del terzo
                        if (chi == null) { var c = fine.Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray(); chi = folks.SelectMany(f => f.people).Where(p => !p.hidden).OrderBy(p => M.Hypot(p.x - c[0], p.z - c[1])).First(); }
                        foreach (var riga in storia[chi]) Console.WriteLine(riga);
                    }
                }
                var night = Monsters.IsNight(i * 0.1 + Inspector.Morning);
                foreach (var f in folks) f.Update(i * 0.1, 0.1, new Hour { rest = night, left = Monsters.UntilNight(i * 0.1 + Inspector.Morning), work = !night, step = !night, ship = i % 900 > 300 });
                // SEGA=1: chi resta a camminare sul posto accanto a chi lavora con un attrezzo.
                if (Environment.GetEnvironmentVariable("SEGA") != null) foreach (var p in folks.SelectMany(f => f.people)) if (!p.hidden && p.Going && p.Jammed > 4 && p.Jammed < 4.1001 && folks.SelectMany(f => f.people).FirstOrDefault(o => o != p && !o.hidden && o.sweep.r > 0 && (M.Distance(o.At, p.At) < 1.5 || M.Hypot(o.sweep.x - p.x, o.sweep.z - p.z) < o.sweep.r + 0.9)) is Person o1) Console.WriteLine($"accanto a chi lavora {i * 0.1:0} {p.trade} {p.x:0.0} {p.z:0.0} vicino a {o1.trade} {o1.gesture} {o1.x:0.0} {o1.z:0.0}");
                if (Environment.GetEnvironmentVariable("CARRO") is string carro && i % (Environment.GetEnvironmentVariable("FITTO") == "1" ? 1 : 10) == 0) foreach (var w in wagons) { var c = w.Spot(0); if (M.Hypot(c.x - Numeri(carro)[0], c.z - Numeri(carro)[1]) < 12) Console.WriteLine($"{i * 0.1:0} carretto {c.x:0.0} {c.z:0.0}{w.Why}"); }
                // CASA=1: chi in pieno giorno è ancora in casa, ogni trenta secondi.
                if (Environment.GetEnvironmentVariable("CASA") != null && i % 300 == 0 && !night && Monsters.UntilNight(i * 0.1 + Inspector.Morning) is var left && left > 60 && left < 200) foreach (var f in folks) foreach (var p in f.people) if (p.hidden) Console.WriteLine($"{i * 0.1:0} casa {f.people.IndexOf(p)} {p.trade} ({p.x:0.0} {p.z:0.0}) fuori {p.outs} dentro {p.backs} manca {left:0} {p.Doing?.kind} {p.Doing?.secs:0.0} {p}");
                // PORTA=1: la fila a ogni magazzino, ogni due secondi negli ultimi sessanta.
                if (Environment.GetEnvironmentVariable("PORTA") != null && i % 20 == 0 && i * 0.1 > fino - 60) foreach (var d in land.depots) Console.WriteLine($"{i * 0.1:0} porta {d.spot.x:0} {d.spot.z:0}: {folks[0].Crowd.At(d).Now}");
                if (Environment.GetEnvironmentVariable("STALLE") != null && i % 10 == 0) foreach (var w in wagons) if (w.Stage != "") Console.WriteLine($"{i * 0.1:0} {w.Stage}");
                foreach (var w in wagons) w.Update(i * 0.1, 0.1, night, wagons, Monsters.UntilNight(i * 0.1 + Inspector.Morning));
                // DOVE="x,z": chi c'è lì attorno e che cosa fa, ogni due secondi negli ultimi quaranta.
                if (Environment.GetEnvironmentVariable("DOVE") is string dove && i * 0.1 > fino - (Environment.GetEnvironmentVariable("SOLO") != null ? 200 : 40) && i % (Environment.GetEnvironmentVariable("FITTO") is string ogni ? (ogni == "2" ? 1 : 5) : 20) == 0)
                {
                    var c = dove.Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
                    foreach (var w in wagons) if (Environment.GetEnvironmentVariable("SOLO") == "carri" || w.discs.Any(d => M.Hypot(d.x - c[0], d.z - c[1]) < 5)) Console.WriteLine($"{i * 0.1:0.#} carretto {string.Join(" ", w.discs.Select(d => $"({d.x:0.0} {d.z:0.0} r{d.r:0.00})"))} {w.Why} stadio {w.Stage} guida {w.Manned}");
                    foreach (var p in folks.SelectMany(f => f.people)) if (Environment.GetEnvironmentVariable("SOLO") is string solo ? p.trade.ToString() == solo : !p.hidden && M.Hypot(p.x - c[0], p.z - c[1]) < 6) Console.WriteLine($"{i * 0.1:0.#} ({p.x:0.0} {p.z:0.0}) dentro {land.obstacles.Gap(p.x, p.z, 1, out _):0.00} {(p.load.Any ? "con " + p.load.good : "")} {p.Why}");
                }
                // QUI="x,z": la pianta dei dintorni un secondo prima della fine. P gente, O carretti, # cose, + troppo vicino, : strada, ~ fonte, c campi.
                // GIOCO="x,z": quanto spazio c'è attorno a quel punto, che cosa tocca e dove si possono mettere i piedi, un secondo prima della fine.
                if (Environment.GetEnvironmentVariable("GIOCO") is string gioco && Math.Abs(i * 0.1 - fino + 1) < 0.01)
                {
                    var c = gioco.Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
                    var chi = folks.SelectMany(f => f.people).OrderBy(p => M.Hypot(p.x - c[0], p.z - c[1])).First(); IGround suolo = folks.First(f => f.people.Contains(chi));
                    for (var dz = -1.2; dz <= 1.21; dz += 0.2) Console.WriteLine(string.Join(" ", Enumerable.Range(-6, 13).Select(k => new Pt(c[0] + k * 0.2, c[1] + dz)).Select(q => $"{suolo.Gap(q),5:0.00}{(suolo.Dry(q, chi) ? ' ' : land.InPond(q) ? '~' : 'x')}")));
                    foreach (var pr in land.props.OrderBy(q => M.Hypot(q.x - c[0], q.z - c[1])).Take(6)) Console.WriteLine($"{pr.kind} {pr.model} {pr.x:0.0} {pr.z:0.0}");
                }
                // MINIERA=1: dove si aspetta, dove si entra e che cosa c'è attorno.
                if (i == 1000 && Environment.GetEnvironmentVariable("MINIERA") != null) foreach (var q in land.quarters.Where(q => q.work == Work.Mine)) { Pt A(double x, double z) => Land.Facing(q.site, q.yaw, x, z); foreach (var (x, z) in new[] { (3.4, 6.4), (1.12, 6.0), (1.12, 3.0), (1.12, -3.0), (0.0, 6.0), (3.4, 7.5), (6.0, 3.1) }) Console.WriteLine($"MINIERA {q.port.name} {x} {z}: {A(x, z).x:0.0} {A(x, z).z:0.0} spazio {land.obstacles.Gap(A(x, z).x, A(x, z).z, 2, out var che):0.00} {che?.model}"); }
                if (Environment.GetEnvironmentVariable("QUI") is string qui && Math.Abs(i * 0.1 - fino + 1) < 0.01)
                {
                    var c = qui.Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
                    for (var z = c[1] + 7; z > c[1] - 7; z -= 0.4)
                    {
                        var riga = "";
                        for (var x = c[0] - 11; x < c[0] + 11; x += 0.2)
                        {
                            var q = new Pt(x, z);
                            bool Sopra(Func<Disc, double> r) => wagons.Any(w => w.discs.Any(d => M.Hypot(d.x - x, d.z - z) < r(d)));
                            riga += folks.SelectMany(f => f.people).Any(p => !p.hidden && M.Distance(p.At, q) < 0.25) ? "P" : Sopra(d => d.core) ? "O" : Sopra(d => d.r) ? "o" : land.InPond(q) ? "~"
                                : land.obstacles.Gap(x, z, 0.3, out _) < 0 ? "#" : land.obstacles.Hit(x, z, 0.25) ? "+" : land.InCrop(q) ? "c" : land.OnRoad(q, 1) ? ":" : land.Ground(q) < 0.35 ? " " : ".";
                        }
                        Console.WriteLine(riga);
                    }
                }
                if (i * 0.1 > fino - (Environment.GetEnvironmentVariable("SOLO") != null ? 200 : 30) && i % 50 == 0)
                    foreach (var w in wagons) if (w.stuck > 2 || w.Waiting > 2 || i * 0.1 > fino - (Environment.GetEnvironmentVariable("SOLO") != null ? 200 : 6))
                        Console.WriteLine($"{i * 0.1:0.0} {w.Why} " + string.Join("", folks.SelectMany(f => f.people).Where(p => !p.hidden && w.discs.Any(d => M.Hypot(d.x - p.x, d.z - p.z) < d.r + 0.6)).Select(p => $"| {p.trade} ({p.x:0.00} {p.z:0.00}) muro {(land.obstacles.Hit(p.x, p.z, 0.25) ? "si" : "no")} terra {land.Ground(p.At):0.0} da ruota {M.Hypot(w.discs[4].x - p.x, w.discs[4].z - p.z):0.00}, avanti {Math.Sin(w.Heading(4)) * (p.x - w.discs[4].x) + Math.Cos(w.Heading(4)) * (p.z - w.discs[4].z):0.00}")));
            }
            if (strette) Console.WriteLine($"stretti {stretti} di {passi}");
        }

        static string Una(string codice, int giorni)
        {
            // "vera 12/3" è la terza isola della partita 12, come le chiama la serie; "vera 12/3/5" è la stessa nel quinto mare.
            var vera = codice.StartsWith("vera ") ? codice.Substring(5).Split('/').Select(int.Parse).ToArray() : null;
            var r = vera != null ? null : Recipe.Read(codice, out _);
            if (r == null && vera == null) return codice + " non si legge";
            if (r != null && Environment.GetEnvironmentVariable("COMERA") == null) r.rules = Recipe.Generator;
            var costa = vera != null ? Shore.Found(vera.Length > 2 ? vera[2] : RicetteProva.Mare, vera[0], true, null, null, int.TryParse(Environment.GetEnvironmentVariable("REGOLE"), out var qr) ? qr : Island.NewestRules) : Shore.Found(1, 1, true, null, r);
            var terra = new Land(costa.islands[vera == null ? 0 : vera[1] - 1], costa.ports);
            if (Environment.GetEnvironmentVariable("SEGUI") is string segui) { Segui(terra, double.Parse(segui)); return ""; }
            var difetti = Inspector.Look(terra);
            var mezzi = new List<Flaw>();
            difetti.AddRange(Inspector.Live(terra, double.TryParse(Environment.GetEnvironmentVariable("SECONDI"), out var secondi) ? secondi : Inspector.WholeDay + (giorni - 1) * Monsters.Day, null, mezzi));
            var carri = Wagon.Of(terra, new Crowd());
            return $"{(r == null ? codice : r.Code)}: {terra.quarters.Count} porti ({r?.Left ?? 0} non ci stavano), carretti {carri.Count}, difetti {difetti.Count}, mezzi difetti {mezzi.Count}, blocchi {terra.crags.Count}\n" + string.Join("", difetti.Concat(mezzi.Take(4)).Select(f => $"   {f.after:0} {Inspector.NameOf(f.kind)} ({f.at.x:0}, {f.at.z:0}): {f.text}\n"));
        }
    }
}
