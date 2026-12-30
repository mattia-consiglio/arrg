using System;
using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Il molo e il posto accanto dove si ormeggia. `side` è di lato, `forward` verso il largo dal centro del molo.</summary>
    public static class Quay
    {
        /// <summary>Fin dove arriva il pontile verso il largo, e metà della sua larghezza.</summary>
        const double PierEnd = 4, PierHalf = 1.6;
        /// <summary>Acqua tra lo scafo e il pontile, e tra la poppa e la riva.</summary>
        const double Gap = 0.7, Shore = 3;

        static Pt Place(Port port, double side, double forward)
        {
            double sin = M.Sin(port.dockHeading), cos = M.Cos(port.dockHeading);
            return new Pt(port.dock.x + sin * forward + cos * side, port.dock.z + cos * forward - sin * side);
        }

        /// <summary>Dove si trova un punto rispetto al molo.</summary>
        public static (double side, double forward) FromPier(Port port, Pt p)
        {
            double sin = M.Sin(port.dockHeading), cos = M.Cos(port.dockHeading);
            double dx = p.x - port.dock.x, dz = p.z - port.dock.z;
            return (dx * cos - dz * sin, dx * sin + dz * cos);
        }

        /// <summary>Il pontile come terra per chi calcola le rotte, così nessuna nave ci passa sopra.</summary>
        public static Island PierLand(Port port)
        {
            var spots = new[] { -8, -4, 0, PierEnd - PierHalf };
            return new Island { center = port.dock, radius = 12, land = Array.ConvertAll(spots, forward => new Circle(Place(port, 0, forward), PierHalf)) };
        }

        /// <summary>Il lato del molo con più acqua: 1 o -1. Dall'altro si fermano i mercantili.</summary>
        public static int OpenSide(IReadOnlyList<Island> islands, Port port)
        {
            if (port.openSide == 0) port.openSide = Geo.ShoreDistance(islands, Place(port, 5, -4)) >= Geo.ShoreDistance(islands, Place(port, -5, -4)) ? 1 : -1;
            return port.openSide;
        }

        static double Offside(int level, Category category) => PierHalf + Gap + Data.ShipLength(level) * Data.Of(category).beam / 2;

        /// <summary>Accanto al pontile, con la poppa verso riva.</summary>
        public static Pt BerthAt(IReadOnlyList<Island> islands, Port port, Ship ship)
        {
            var side = OpenSide(islands, port) * Offside(ship.level, ship.category);
            var half = Data.ShipLength(ship.level) / 2;
            var forward = 0.0;
            while (forward < 12 && Geo.ShoreDistance(islands, Place(port, side, forward - half)) < Shore) forward += 0.5;
            return Place(port, side, forward);
        }

        /// <summary>Dove si ferma il mercantile numero `index`: il lato migliore del molo resta alla nave del giocatore.</summary>
        public static Pt TraderBerth(IReadOnlyList<Island> islands, Port port, int index)
        {
            var open = OpenSide(islands, port);
            if (index == 0) return Place(port, -11 * open, 4);
            return Place(port, (index % 2 != 0 ? 14 : -14) * open, 22 + 13 * Math.Floor((index - 1) / 2.0));
        }

        /// <summary>Una cala appartata, lontana dal molo e dai cannoni delle torri: qui i contrabbandieri aspettano le barche del porto.</summary>
        public static Pt CoveBerth(IReadOnlyList<Island> islands, Port port, int index) => Place(port, -(40 + 13 * index) * OpenSide(islands, port), 14);

        /// <summary>Al largo del pontile, in linea con il posto di ormeggio: da qui si entra di poppa e si esce di prua.</summary>
        public static Pt ApproachTo(Port port, int level, Category category, double side) =>
            Place(port, Math.Sign(side) * Offside(level, category), PierEnd + Data.ShipLength(level) / 2 + 3);
        public static Pt ApproachTo(Port port, Ship ship, double side) => ApproachTo(port, ship.level, ship.category, side);

        /// <summary>Vero se girandosi la nave urterebbe il pontile.</summary>
        public static bool BesidePier(Port port, Ship ship)
        {
            if (Math.Abs(ship.x - port.dock.x) > 60 || Math.Abs(ship.z - port.dock.z) > 60) return false;
            var (side, forward) = FromPier(port, ship);
            var half = Data.ShipLength(ship.level) / 2;
            return Math.Abs(side) < PierHalf + half && forward > -14 && forward < PierEnd + half;
        }
    }
}
