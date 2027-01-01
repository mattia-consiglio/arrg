using System;

namespace Prove
{
    static class Program
    {
        static void Main(string[] args)
        {
            if (args.Length > 0 && (args[0] == "traccia" || args[0] == "riprendi")) Arrg.Regole.Quay.Solid = Arrg.Regole.Data.Gentle = false;
            if (args.Length == 4 && args[0] == "traccia") Traccia.Run(int.Parse(args[1]), double.Parse(args[2]), args[3]);
            else if (args.Length == 3 && args[0] == "riprendi") Traccia.Resume(args[1], args[2]);
            else if (args.Length >= 3 && args[0] == "moli") MoliProva.Run(int.Parse(args[1]), double.Parse(args[2]), args.Length < 4);
            else if (args.Length == 2 && args[0] == "isole") IsoleProva.Run(args[1]);
            else if (args.Length >= 2 && args[0] == "gente") GenteProva.Run(args[1], args.Length > 2 ? int.Parse(args[2]) : 4);
            else if (args.Length >= 2 && args[0] == "calca") CalcaProva.Run(args[1]);
            else if (args.Length >= 3 && args[0] == "rilievi") RilieviProva.Run(args[1], int.Parse(args[2]));
            else if (args.Length >= 3 && args[0] == "lavoro") LavoroProva.Run(args[1], int.Parse(args[2]), args.Length > 3 ? double.Parse(args[3]) : 552);
            else if (args.Length >= 3 && args[0] == "ricette") RicetteProva.Run(args[1], int.Parse(args[2]), args.Length > 3 ? double.Parse(args[3]) : 0);
            else if (args.Length >= 3 && args[0] == "codici") CodiciProva.Run(args[1], args[2], args.Length > 3 ? int.Parse(args[3]) : 1);
            else if (args.Length >= 3 && args[0] == "pianta") PiantaProva.Run(args[1], int.Parse(args[2]));
            else if (args.Length >= 2 && args[0] == "terra") TerraProva.Run(int.Parse(args[1]));
            else if (args.Length >= 1 && args[0] == "debug") DebugProva.Run();
            else if (args.Length >= 5 && args[0] == "uguali") { GenteProva.Impronte(args[1]); System.IO.File.WriteAllText(args[2], Arrg.Regole.Isole.Fingerprint.Of(long.Parse(args[3]), 3, double.Parse(args[4]))); }
            else if (args.Length >= 5 && args[0] == "mondi") MondiProva.Run(args[1], args[2], int.Parse(args[3]), int.Parse(args[4]));
            // "nascita impronte.txt 10": quanto ci mette una partita nuova a disegnare i suoi mari, uno per volta come sul telefono.
            else if (args.Length >= 1 && args[0] == "covi") CoviProva.Run(args[1..]);
            else if (args.Length >= 3 && args[0] == "mappa") CoviProva.Mappa(long.Parse(args[1]), args[2], args.Length > 3 ? args[3] : null);
            else if (args.Length >= 3 && args[0] == "nascita") { GenteProva.Impronte(args[1]); for (var k = 1; k <= int.Parse(args[2]); k++) { var tempi = new System.Collections.Generic.List<string>(); for (var m = 1; m <= Arrg.Regole.Chart.SeasShown(1); m++) { var c = System.Diagnostics.Stopwatch.StartNew(); var nata = Arrg.Regole.Shore.Found(m, 77000 + k, m == 1, null, null, Arrg.Regole.Island.NewestRules); var prima = c.Elapsed.TotalSeconds; c.Restart(); var ripresa = Arrg.Regole.Shore.Found(m, 77000 + k, true, new Arrg.Regole.SavedSea { number = m, map = nata.sea.map, generated = true, isles = nata.sea.rules, plan = nata.sea.plan }, null, 1 + (m == 1 ? nata.sea.rules - 1 : 0)); string Forma(Arrg.Regole.Shore x) => string.Join(";", System.Linq.Enumerable.Select(x.islands, i => i.id + " " + i.rules + " " + string.Join(",", System.Linq.Enumerable.Select(i.land, l => $"{l.x:0.000} {l.z:0.000} {l.r:0.000}")))) + string.Join(";", System.Linq.Enumerable.Select(x.ports, q => $"{q.id} {q.dock.x:0.000} {q.dock.z:0.000} {q.dockHeading:0.0000}")) + string.Join(";", System.Linq.Enumerable.Select(x.dwellers().spawns, w => $"{w.home.x:0.00}")); tempi.Add($"{prima:0.0} s, ripresa {c.Elapsed.TotalSeconds:0.00} {(Forma(nata) == Forma(ripresa) ? "uguale" : "DIVERSA")};"); } System.Console.WriteLine($"partita {k}: " + string.Join(" ", tempi)); } }
            else if (args.Length >= 1 && args[0] == "assenza") AssenzaProva.Run();
            else if (args.Length >= 1 && args[0] == "affonda") AffondaProva.Run();
            else if (args.Length >= 1 && args[0] == "ripara") RiparaProva.Run();
            else if (args.Length >= 1 && args[0] == "spese") SpeseProva.Run();
            else if (args.Length >= 1 && args[0] == "mercato") MercatoProva.Run();
            else if (args.Length >= 1 && args[0] == "sacco") SaccoProva.Run();
            else if (args.Length >= 1 && args[0] == "duello") DuelloProva.Run(args.Length > 1 ? args[1] : null);
            else if (args.Length >= 1 && args[0] == "ricerca") RicercaProva.Run();
            else if (args.Length >= 1 && args[0] == "assi") AssiProva.Run(args.Length > 1 ? args[1] : null);
            else if (args.Length >= 1 && args[0] == "punti") PuntiProva.Run();
            else if (args.Length >= 1 && args[0] == "livelli") LivelliProva.Run();
            else if (args.Length >= 1 && args[0] == "giro") GiroProva.Run();
            else if (args.Length >= 1 && args[0] == "regola") RegolaProva.Run();
            else if (args.Length >= 1 && args[0] == "batteria") BatteriaProva.Run();
            else if (args.Length >= 2 && args[0] == "lezione") foreach (var a in args[1..]) LezioneProva.Run(int.Parse(a));
            else Console.WriteLine("Uso: traccia <seme> <secondi> <file>");
        }
    }
}
