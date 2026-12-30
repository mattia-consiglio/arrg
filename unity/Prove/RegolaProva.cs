using System;
using Arrg.Regole;

/// <summary>Il regolatore della grafica con dispositivi finti: più o meno veloci, che scaldano, con momenti pesanti.</summary>
static class RegolaProva
{
    public static void Run()
    {
        void Dice(string cosa, bool bene) { Console.WriteLine($"{(bene ? "bene" : "MALE")}  {cosa}"); if (!bene) Environment.ExitCode = 1; }
        // `costo` dà i millisecondi di lavoro a quel gradino e a quell'ora; lo schermo mostra al massimo `fps`.
        (int fine, int cambi, double lenti) Va(double secondi, double fps, Func<int, double, double> costo, Func<double, double> caldo = null, int parte = 4, int ultimo = 14)
        {
            var r = new Tuner(parte, ultimo);
            int cambi = 0; double lenti = 0, contati = 0;
            var caso = new Random(3);
            for (var t = 0.0; t < secondi;)
            {
                var ms = costo(r.rung, t) * (.95 + caso.NextDouble() * .1);
                var dt = Math.Max(1000 / fps, ms) / 1000;
                if (r.Frame(dt, fps, ms / 1000, caldo?.Invoke(t) ?? 0)) cambi++;
                if (t > 30) { contati += dt; if (dt * fps > 1.1) lenti += dt; }
                t += dt;
            }
            return (r.rung, cambi, lenti / Math.Max(1, contati));
        }
        var a = Va(300, 60, (g, _) => 8 - g * .3); Dice($"veloce: sale al massimo {a}", a.fine == 0 && a.lenti == 0);
        a = Va(300, 60, (g, _) => 14 - g * .3); Dice($"giusto: resta dov'è {a}", a.fine == 4 && a.cambi == 0);
        a = Va(600, 60, (g, _) => 24 - g * .9); Dice($"lento: scende quanto basta e non balla {a}", a.fine is >= 8 and <= 10 && a.cambi < 30 && a.lenti < .06);
        a = Va(300, 60, (g, _) => 40 - g * .5); Dice($"troppo lento: resta all'ultimo {a}", a.fine >= 13);
        a = Va(400, 60, (g, t) => t is > 100 and < 160 ? 22 - g * .7 : 13 - g * .3); Dice($"una battaglia pesante: scende e poi torna {a}", a.fine <= 5 && a.lenti < .06);
        a = Va(300, 60, (g, _) => 12 - g * .3, t => t > 60 ? .95 : .5); Dice($"scotta: si alleggerisce anche se tiene il ritmo {a}", a.fine >= 12);
        a = Va(300, 60, (g, _) => 12 - g * .3, t => t is > 60 and < 130 ? .95 : .5); Dice($"scotta e poi si raffredda: torna {a}", a.fine <= 4);
        a = Va(300, 120, (g, _) => 12 - g * .5); Dice($"a 120 {a}", a.fine >= 7 && a.lenti < .08);
        a = Va(120, 60, (g, _) => 30, null, 0, 0); Dice($"vincolo stretto: un gradino solo, non si muove {a}", a.fine == 0 && a.cambi == 0);
    }
}
