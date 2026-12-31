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
            else if (args.Length >= 1 && args[0] == "assenza") AssenzaProva.Run();
            else if (args.Length >= 1 && args[0] == "giro") GiroProva.Run();
            else if (args.Length >= 1 && args[0] == "regola") RegolaProva.Run();
            else if (args.Length >= 1 && args[0] == "batteria") BatteriaProva.Run();
            else if (args.Length >= 2 && args[0] == "lezione") foreach (var a in args[1..]) LezioneProva.Run(int.Parse(a));
            else Console.WriteLine("Uso: traccia <seme> <secondi> <file>");
        }
    }
}
