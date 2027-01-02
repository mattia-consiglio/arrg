using System;
using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Cosa si vede adesso e cosa si è già visto.</summary>
    public sealed class Vision
    {
        /// <summary>Lato di una casella di nebbia.</summary>
        public const double FogCell = 12;
        const double Every = 0.2;
        /// <summary>Parte del raggio in cui la vista va calando.</summary>
        const double Dimming = 0.35;
        /// <summary>Raggio della zona in cui si nasconde una nave: dal centro anche la nave più piccola vede fino al bordo.</summary>
        public const double Hiding = 45;
        const double HidingCell = 60;

        /// <summary>Quanto bene si vede a una certa distanza: tutto da vicino, poi sempre meno fino al limite.</summary>
        static double Sharpness(double d, double r) => M.Clamp((1 - d / r) / Dimming, 0, 1);
        /// <summary>La posizione nel mondo del centro della casella `i` lungo un lato che comincia in `from`.</summary>
        public static double MiddleOf(int i, double from) => from + (i + 0.5) * FogCell;

        /// <summary>
        /// Una zona di mare che contiene la nave, ma non attorno a lei: il mare è diviso in caselle, diverse
        /// per ogni nave, e la zona resta ferma finché la nave non cambia casella.
        /// </summary>
        public static Circle HidingArea(Ship ship)
        {
            double Middle(double v, double shift) => (Math.Floor((v - shift) / HidingCell) + 0.5) * HidingCell + shift;
            return new Circle(Middle(ship.x, ship.id * 37 % HidingCell), Middle(ship.z, ship.id * 23 % HidingCell), Hiding);
        }

        public Bounds bounds;
        /// <summary>Caselle per il largo e per il lungo.</summary>
        public int nx, nz;
        /// <summary>Quanto bene si vede adesso ogni casella: 1 vicino a chi guarda, poi sempre meno fino a 0.</summary>
        public float[] watched = new float[0];
        public byte[] explored = new byte[0];
        /// <summary>Quante caselle si sono viste finora.</summary>
        public int known;
        /// <summary>Cresce ogni volta che si guarda: chi disegna la nebbia sa quando rifarla.</summary>
        public int looks;
        List<Circle> eyes = new List<Circle>();
        double left;

        public Vision(Bounds bounds) { this.bounds = bounds; Stretch(bounds); }

        /// <summary>Allarga il mondo, senza dimenticare ciò che si è visto.</summary>
        public void Stretch(Bounds wider)
        {
            var old = explored;
            var side = nx;
            var from = bounds.From;
            bounds = wider;
            nx = M.RoundInt(wider.width / FogCell);
            nz = M.RoundInt(wider.depth / FogCell);
            watched = new float[nx * nz];
            explored = new byte[nx * nz];
            known = 0;
            if (old.Length > 0) Fill(old, side, from);
        }

        /// <summary>Segna come viste le caselle di un riquadro largo `side` che comincia in `from`.</summary>
        public void Fill(byte[] cells, int side, Pt from)
        {
            int x0 = Column(from.x + 1), z0 = Row(from.z + 1);
            for (var i = 0; i < cells.Length; i++) if (cells[i] != 0) Mark((z0 + i / side) * nx + x0 + i % side);
        }

        /// <summary>Le caselle di un riquadro quadrato: è così che si salva ogni mare.</summary>
        public byte[] Tile(Pt from, int side)
        {
            int x0 = Column(from.x + 1), z0 = Row(from.z + 1);
            var tile = new byte[side * side];
            for (var i = 0; i < tile.Length; i++) tile[i] = explored[(z0 + i / side) * nx + x0 + i % side];
            return tile;
        }

        void Mark(int i)
        {
            if (explored[i] != 0) return;
            explored[i] = 1;
            known++;
        }
        int Column(double x) => (int)Math.Floor((x - bounds.x) / FogCell);
        int Row(double z) => (int)Math.Floor((z - bounds.z) / FogCell);

        public void Step(double dt, Func<List<Circle>> look, Func<List<Circle>> found)
        {
            left -= dt;
            if (left > 0) return;
            left = Every;
            Look(look(), found());
        }

        /// <summary>`found` sono le zone scoperte per intero, anche dove adesso non guarda nessuno.</summary>
        public void Look(List<Circle> from, List<Circle> found)
        {
            eyes = from;
            looks++;
            Array.Clear(watched, 0, watched.Length);
            foreach (var eye in from) Within(eye, true);
            foreach (var zone in found) Within(zone, false);
        }

        /// <summary>Le caselle con il centro dentro un cerchio.</summary>
        void Within(Circle eye, bool watching)
        {
            int z1 = Math.Min(nz - 1, Row(eye.z + eye.r)), x0 = Math.Max(0, Column(eye.x - eye.r)), x1 = Math.Min(nx - 1, Column(eye.x + eye.r));
            for (var z = Math.Max(0, Row(eye.z - eye.r)); z <= z1; z++)
                for (var x = x0; x <= x1; x++)
                {
                    var d = M.Hypot(MiddleOf(x, bounds.x) - eye.x, MiddleOf(z, bounds.z) - eye.z);
                    if (d > eye.r) continue;
                    var i = z * nx + x;
                    Mark(i);
                    if (watching) watched[i] = Math.Max(watched[i], (float)Sharpness(d, eye.r));
                }
        }

        /// <summary>Qualcuno di amico lo vede adesso.</summary>
        public bool Sees(Pt p)
        {
            foreach (var eye in eyes) if (M.Distance(eye, p) <= eye.r) return true;
            return false;
        }

        /// <summary>Quanto si vede bene adesso, da 0 a 1.</summary>
        public double Clarity(Pt p)
        {
            var best = 0.0;
            foreach (var eye in eyes) best = Math.Max(best, Sharpness(M.Distance(eye, p), eye.r));
            return best;
        }

        /// <summary>È già stato visto almeno una volta.</summary>
        public bool Knows(Pt p)
        {
            int x = Column(p.x), z = Row(p.z);
            return x >= 0 && z >= 0 && x < nx && z < nz && explored[z * nx + x] == 1;
        }
    }
}
