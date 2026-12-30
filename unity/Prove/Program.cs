using System;

namespace Prove
{
    static class Program
    {
        static void Main(string[] args)
        {
            if (args.Length == 4 && args[0] == "traccia") Traccia.Run(int.Parse(args[1]), double.Parse(args[2]), args[3]);
            else Console.WriteLine("Uso: traccia <seme> <secondi> <file>");
        }
    }
}
