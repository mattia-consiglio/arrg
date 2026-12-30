using System;

namespace Arrg.Regole
{
    /// <summary>
    /// Riconosce un telefono scosso con forza per circa un secondo, avanti e indietro in qualunque direzione.
    /// Camminare, appoggiarlo, girarlo o farlo cadere non bastano.
    /// </summary>
    public sealed class Shake
    {
        /// <summary>Forza di ogni colpo in g, tolta la gravità; pausa massima tra due colpi e durata minima, in secondi; quanti colpi.</summary>
        public const double Strength = 1.8, Pause = 0.32, Lasting = 0.8;
        public const int Strokes = 6;

        double gx, gy, gz, px, py, pz, time, first, last = -9;
        int strokes;
        bool ready;

        /// <summary>L'accelerazione misurata adesso, in g. Vero nel momento in cui la scossa è riconosciuta.</summary>
        public bool Feel(double x, double y, double z, double dt)
        {
            if (!ready) { (gx, gy, gz, ready) = (x, y, z, true); return false; }
            time += dt;
            var k = 1 - Math.Exp(-dt / 0.6);
            gx += (x - gx) * k; gy += (y - gy) * k; gz += (z - gz) * k;
            double dx = x - gx, dy = y - gy, dz = z - gz, size = Math.Sqrt(dx * dx + dy * dy + dz * dz);
            if (time - last > Pause) strokes = 0;
            if (size < Strength) return false;
            // Un colpo conta solo se va dalla parte opposta di quello prima.
            if (strokes > 0 && (dx * px + dy * py + dz * pz) / size > -0.3) return false;
            (px, py, pz) = (dx / size, dy / size, dz / size);
            if (strokes++ == 0) first = time;
            last = time;
            if (strokes < Strokes || time - first < Lasting) return false;
            strokes = 0;
            return true;
        }
    }
}
