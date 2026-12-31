using System;

namespace Arrg.Regole
{
    /// <summary>
    /// Decide quando alleggerire la grafica e quando rialzarla, un gradino alla volta: 0 è il più ricco. Non sa che cosa cambia a ogni gradino.
    /// Scende appena il ritmo non tiene o il telefono scalda, e risale con calma, ricordando dove non ce l'ha fatta.
    /// </summary>
    public sealed class Tuner
    {
        /// <summary>Un intoppo isolato, come un caricamento, non dice niente su quanto regge il dispositivo.</summary>
        const double Hiccup = 0.08;
        const double Hot = 0.9, Warm = 0.78;
        public int rung { get; private set; }
        /// <summary>Il più ricco dei gradini senza prove di avere margine, e l'ultimo.</summary>
        readonly int start, last;
        double wait = 8, mean, work, forget, memory = 15, since = 99, heatWait;
        int failed = -1;

        public Tuner(int start, int last) { this.start = rung = Math.Min(start, last); this.last = last; }

        /// <summary>Un fotogramma: quanto è durato, quanti se ne vogliono al secondo, il lavoro vero in secondi (0 se non si sa) e quanto è vicino a rallentare per il caldo (1 rallenta, 0 se non si sa). Vero se il gradino è cambiato.</summary>
        public bool Frame(double dt, double fps, double busy, double heat)
        {
            wait -= dt; since += dt; heatWait -= dt;
            if (dt > Hiccup) return false;
            mean = mean <= 0 ? dt : mean + (dt - mean) * 0.05;
            if (busy > 0) work = work <= 0 ? busy : work + (busy - work) * 0.02;
            // Dopo un po' si riprova: il telefono può essersi raffreddato, o la scena essere più leggera.
            if ((forget -= dt) <= 0 && failed >= 0) (failed, forget) = (failed - 1, 15);
            if (heat > Hot && heatWait <= 0 && rung < last)
            {
                // Il caldo passa piano: si scende di uno e si aspetta di vedere l'effetto.
                heatWait = 20;
                return Move(rung + 1, 2);
            }
            if (wait > 0) return false;
            var load = mean * fps;
            if (load > 1.05)
            {
                if (rung == last) return false;
                // Se è appena risalita e ci ricasca, la prossima volta aspetta di più.
                memory = since < 10 ? Math.Min(240, memory * 2) : 15;
                (failed, forget, since) = (Math.Max(failed, rung), memory, 10);
                return Move(Math.Min(last, rung + (load > 2 ? 6 : load > 1.5 ? 4 : load > 1.2 ? 2 : 1)), 1);
            }
            if (load > 1.02 || rung == 0 || rung - 1 <= failed || heat > Warm) return false;
            // Oltre il punto di partenza si sale solo se si vede che avanza tempo.
            if (rung <= start && (work <= 0 || work * fps > 0.6)) return false;
            since = 0;
            return Move(rung - 1, rung <= start ? 12 : 4);
        }

        bool Move(int to, double pause) { (rung, wait, mean, work) = (to, pause, 0, 0); return true; }
    }
}
