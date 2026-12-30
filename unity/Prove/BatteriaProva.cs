using System;
using Arrg.Regole;

/// <summary>La stima della batteria con scariche finte, lette come fa un telefono: a scatti dell'uno per cento.</summary>
static class BatteriaProva
{
    public static void Run()
    {
        void Dice(string cosa, bool bene) { Console.WriteLine($"{(bene ? "bene" : "MALE")}  {cosa}"); if (!bene) Environment.ExitCode = 1; }
        // Gioca finché succede qualcosa: `minuti` per scaricarla tutta.
        double Scarica(Battery b, double da, double minuti, bool risparmio, Func<double, bool> basta)
        {
            var c = da;
            while (c > .01) { b.Tick(1, Math.Ceiling(c * 100 - 1e-6) / 100, false, risparmio); if (basta(c)) break; c -= 1 / (minuti * 60); }
            return c;
        }
        var b = new Battery();
        var c = Scarica(b, .213, 200, false, _ => b.Advice(false, false) == Battery.Hint.Save);
        Dice($"senza dati propone al 20%: {c:0.000}", c is > .19 and < .2001);
        b = new Battery();
        c = Scarica(b, .905, 200, false, _ => b.Left(false) != null);
        Dice($"stima dopo cinque scatti, {(.905 - c) * 200:0} minuti: ne restano {b.Left(false) / 60:0}, veri {c * 200:0}", b.Left(false) / 60 is double m && Math.Abs(m - c * 200) < 6);
        c = Scarica(b, c, 200, false, _ => b.Advice(false, false) == Battery.Hint.Save);
        Dice($"scarica in 200 minuti: propone al {c * 100:0}%", c is > .21 and < .24);
        b.toldSave = true; Dice("detto una volta non lo ripete", b.Advice(false, false) == Battery.Hint.None);
        b = new Battery();
        c = Scarica(b, .8, 120, false, _ => b.Advice(false, false) == Battery.Hint.Save);
        Dice($"scarica velocissima: propone già al {c * 100:0}%", c is > .7 and < .77);
        b = new Battery();
        c = Scarica(b, .9, 500, false, _ => b.Advice(false, false) == Battery.Hint.Save);
        Dice($"scarica lenta: aspetta il {c * 100:0}%", c is > .08 and < .1001);
        b = new Battery();
        Scarica(b, .9, 100, false, x => x < .6); Scarica(b, .6, 180, true, x => x < .5);
        b.Tick(1, .5, false, false);
        Dice($"col risparmio guadagna {b.Gain:0} minuti, veri 40", b.Gain is > 36 and < 44);
        b.toldSave = true;
        b.Tick(1, .5, true, true);
        Dice("in carica propone di tornare, solo se il risparmio l'aveva proposto lui", b.Advice(true, true) == Battery.Hint.Restore && b.Advice(true, false) == Battery.Hint.None && !b.toldSave && b.Left(true) == null);
        b.Tick(1, .8, true, true); b.Tick(1, .8, false, false);
        var prima = b.pace[0]; b.Tick(3000, .79, false, false);
        Dice("lo scatto cominciato in carica non conta", b.pace[0] == prima);
        b.Tick(60, .78, false, false); b.Break(); prima = b.pace[0]; b.Tick(5, .7, false, false);
        Dice("il tempo fuori dal gioco non conta", b.pace[0] == prima);
        b.Tick(1, -1, false, false); Dice("senza batteria tace", b.Advice(false, false) == Battery.Hint.None && b.Left(false) == null);
    }
}
