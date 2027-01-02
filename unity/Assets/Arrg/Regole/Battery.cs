using System;

namespace Arrg.Regole
{
    /// <summary>
    /// Quanto in fretta scende la batteria mentre si gioca, a parte per il gioco normale e per il risparmio.
    /// La carica si legge a scatti dell'uno per cento, quindi si misura il tempo fra uno scatto e il successivo.
    /// </summary>
    [Serializable]
    public sealed class Battery
    {
        public enum Hint { None, Save, Restore }
        /// <summary>Sotto questa carica si propone il risparmio finché non si conosce il consumo vero.</summary>
        const double Low = 0.2, Floor = 0.1;
        const double Soon = 45 * 60;
        /// <summary>Un uno per cento ogni minuto e mezzo svuota tutto in due ore e mezza: si propone il risparmio anche con tanta carica.</summary>
        const double Fast = 90;
        /// <summary>Scatti interi da vedere prima di fidarsi, e quanti contano al massimo nella media.</summary>
        const int Enough = 4, Most = 12;

        /// <summary>Secondi per ogni uno per cento, e su quanti scatti: [0] gioco normale, [1] risparmio.</summary>
        public double[] pace = new double[2];
        public int[] seen = new int[2];
        /// <summary>Già proposto in questa scarica, o in questa ricarica.</summary>
        public bool toldSave, toldRestore;

        [NonSerialized] double level = -1, since;
        [NonSerialized] bool whole, saving, charging;

        public bool Knows(bool saver) => seen[saver ? 1 : 0] >= Enough;
        /// <summary>Secondi di gioco rimasti, o null finché la stima non è affidabile o se è in carica.</summary>
        public double? Left(bool saver) => charging || level < 0 || !Knows(saver) ? null : level * 100 * pace[saver ? 1 : 0];

        /// <summary>Il gioco è stato via, o ha fatto altro: lo scatto in corso non vale.</summary>
        public void Break() => whole = false;

        /// <summary>Passano `dt` secondi veri di gioco con questa carica, da 0 a 1; sotto zero non c'è una batteria. Vero se la stima è cambiata.</summary>
        public bool Tick(double dt, double now, bool plugged, bool saver)
        {
            if (now < 0) { level = -1; return false; }
            if (plugged != charging || saver != saving || level < 0 || now > level + 1e-4) { (charging, saving, level, since, whole) = (plugged, saver, now, 0, false); return false; }
            if (plugged) { level = now; return false; }
            since += dt;
            var steps = (int)Math.Round((level - now) * 100);
            if (steps < 1) return false;
            var good = whole;
            var each = since / steps;
            (level, since, whole) = (now, 0, true);
            // Il primo scatto era già cominciato quando si è iniziato a guardare.
            if (!good) return false;
            var k = saver ? 1 : 0;
            for (var i = 0; i < steps; i++) { seen[k] = Math.Min(Most, seen[k] + 1); pace[k] += (each - pace[k]) / seen[k]; }
            return true;
        }

        /// <summary>Che cosa proporre adesso. `suggested`: il risparmio in uso è quello proposto da qui, quindi in carica si può tornare indietro.</summary>
        public Hint Advice(bool saver, bool suggested)
        {
            if (level < 0) return Hint.None;
            if (charging)
            {
                toldSave = false;
                return saver && suggested && !toldRestore ? Hint.Restore : Hint.None;
            }
            toldRestore = false;
            if (saver || toldSave) return Hint.None;
            if (Knows(false) && pace[0] < Fast && level < 0.9) return Hint.Save;
            return level <= Floor + 1e-4 || (Knows(false) ? Left(false) <= Soon : level <= Low + 1e-4) ? Hint.Save : Hint.None;
        }

        /// <summary>Sta scendendo molto in fretta.</summary>
        public bool Hurry => Knows(false) && pace[0] < Fast;
        /// <summary>Minuti in più col risparmio, se si conoscono tutti e due i consumi.</summary>
        public double? Gain => Left(false) is double a && Left(true) is double b && b > a ? (b - a) / 60 : null;
    }
}
