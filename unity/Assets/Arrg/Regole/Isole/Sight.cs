using System;

namespace Arrg.Regole.Isole
{
    /// <summary>
    /// Ciò che si vede di un edificio. La camera guarda sempre dallo stesso lato e non gira: una facciata voltata dall'altra parte,
    /// o con un altro edificio davanti, non la vedrà mai nessuno.
    /// </summary>
    public static class Sight
    {
        /// <summary>Quanto sale lo sguardo per ogni metro verso la camera.</summary>
        const double Rises = 0.7071;
        /// <summary>Oltre quest'angolo dalla direzione di chi guarda la facciata non si vede: 65 gradi.</summary>
        public const double Sideways = 65 * Math.PI / 180;
        static readonly double dx = Math.Sin(Land.Viewer), dz = Math.Cos(Land.Viewer);

        /// <summary>Quanto è alto un edificio, più o meno fino a metà del tetto. 0 per ciò che non nasconde niente.</summary>
        public static double Tall(string model) =>
            model.Contains("casa") ? 4.2 : model.Contains("torre") ? 9.5 : model.Contains("magazzino") ? 5.2 : model.Contains("mulino") ? 8 : model.Contains("faro") ? 15
            : model.Contains("scalo") || model.Contains("legname") || model.Contains("fonte") ? 0 : 5.5;

        /// <summary>Ha una facciata che racconta cosa si fa dentro?</summary>
        public static bool Fronted(string model) => !(model.Contains("torre") || model.Contains("scalo") || model.Contains("fonte") || model.Contains("faro"));

        /// <summary>Di quanto è girato rispetto a chi guarda, in radianti.</summary>
        public static double Turned(double yaw) => Math.Abs(Math.Atan2(Math.Sin(yaw - Land.Viewer), Math.Cos(yaw - Land.Viewer)));

        /// <summary>Quali dei tre punti della facciata di `b` sono coperti da `o`: un bit per punto. `over` è quanto `o` sta più in alto.</summary>
        public static int Veil(Block b, Block o, double over = 0)
        {
            var tall = Tall(o.model) + over;
            if (tall <= 1 || !Fronted(b.model)) return 0;
            var far = b.plan.front + o.plan.reach + (tall - 1) / Rises + 2;
            if (M.Distance(b.at, o.at) > far) return 0;
            var veil = 0;
            for (var k = 0; k < 3; k++)
            {
                var from = Land.Facing(b.at, b.yaw, (k - 1) * 1.3, b.plan.front + 0.4);
                for (var t = 0.4; 1 + t * Rises < tall; t += 0.4)
                    if (o.Gap(new Pt(from.x + dx * t, from.z + dz * t)) < 0.3) { veil |= 1 << k; break; }
            }
            return veil;
        }

        /// <summary>Con due punti su tre coperti l'ingresso non si vede.</summary>
        public static bool Lost(int veil) => (veil & 1) + (veil >> 1 & 1) + (veil >> 2 & 1) >= 2;
    }
}
