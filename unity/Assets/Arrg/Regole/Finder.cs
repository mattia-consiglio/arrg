using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Ciò che si trova cercando sulla mappa: una nave nemica o un covo.</summary>
    public sealed class Found
    {
        public string key;
        /// <summary>Il punto esatto, o la zona in cui si trova: raggio 0 se si sa il punto esatto.</summary>
        public Circle at;
        /// <summary>Qualcuno lo vede adesso.</summary>
        public bool seen;
        public int level;
        /// <summary>Metri dalla nave del giocatore.</summary>
        public double far;
        /// <summary>Chi è. Per un covo null finché non si sa chi arriverà.</summary>
        public Category? category;
        public int? shipId, lairId;
        /// <summary>Il porto che difende.</summary>
        public string guards;
        /// <summary>Secondi al ritorno di chi abita il covo, 0 se è già lì.</summary>
        public double left;
    }

    public sealed class Dealer
    {
        public Port port;
        public bool makes, works, buys;
        public double stock;
    }

    /// <summary>Cercare sulla mappa. Si trova solo ciò che sta nel mare già esplorato: la nebbia non si aggira.</summary>
    public static class Finder
    {
        static Pt From(Game game) => game.Player ?? game.NearestPort().dock;

        /// <summary>Navi nemiche e difese dei porti nel mare conosciuto.</summary>
        public static List<Found> EnemyShips(Game game)
        {
            var from = From(game);
            var list = new List<Found>();
            foreach (var ship in game.world.ships)
            {
                if (ship.owner != Owner.Enemy || ship.IsBeast) continue;
                var seen = game.Sees(ship);
                if (!seen && !game.vision.Knows(ship.home) && !game.vision.Knows(ship)) continue;
                var at = game.Whereabouts(ship);
                list.Add(new Found { key = "ship-" + ship.id, at = at, level = ship.level, far = M.Distance(from, at), category = ship.category, shipId = ship.id, seen = seen, guards = game.world.PortBy(ship.guards)?.name });
            }
            return list.OrderBy(f => f.far).ToList();
        }

        /// <summary>I covi conosciuti, con chi li abita o chi ci tornerà.</summary>
        public static List<Found> Lairs(Game game)
        {
            var from = From(game);
            var list = new List<Found>();
            foreach (var lair in game.world.lairs)
            {
                if (!game.vision.Knows(lair.At)) continue;
                var who = game.lairs.ResidentOf(lair);
                var beast = game.world.ShipBy(lair.shipId);
                var at = beast != null ? game.Whereabouts(beast) : new Circle(lair.x, lair.z, 0);
                list.Add(new Found
                {
                    key = "lair-" + lair.id, lairId = lair.id, at = at, seen = beast != null && game.Sees(beast), level = who?.level ?? lair.next?.level ?? lair.level,
                    far = M.Distance(from, at), category = who?.category, left = lair.shipId == null ? Math.Max(0, lair.left) : 0,
                });
            }
            return list.OrderBy(f => f.far).ToList();
        }

        /// <summary>Chi ha a che fare con una merce, tra i porti già visti: prima quelli del giocatore.</summary>
        public static List<Dealer> Dealers(Game game, Good good) =>
            game.world.ports.Where(port => port.owner == Owner.Player || game.vision.Knows(port.dock)).Select(port => new Dealer
            {
                port = port,
                // Un passaggio non ancora costruito conta comunque: è lì che si può fare.
                makes = Itinerary.MakesHere(port).Contains(good) || port.step?.to == good,
                works = Itinerary.Needs(port, good) || (port.step != null && port.step.from.Any(m => m.good == good)),
                buys = port.Buys(good),
                stock = port.owner == Owner.Player ? Math.Floor(port.stock[good]) : 0,
            }).Where(d => d.makes || d.works || d.buys || d.stock > 0).OrderBy(d => d.port.owner == Owner.Player ? 0 : 1).ToList();

        /// <summary>Le filiere del gioco, dalla materia prima al prodotto finito.</summary>
        public static readonly Good[][] Chains =
        {
            new[] { Good.Cane, Good.Rum, Good.Ration }, new[] { Good.Grain, Good.Flour, Good.Biscuit, Good.Ration }, new[] { Good.Wood, Good.Plank },
            new[] { Good.Iron, Good.Ingot, Good.Cannon }, new[] { Good.Iron, Good.Ingot, Good.Ball }, new[] { Good.Water }, new[] { Good.Cotton, Good.Cloth }, new[] { Good.Nugget, Good.Bullion, Good.Jewel },
        };

        /// <summary>Da cosa si ricava una merce, ovunque la si lavori.</summary>
        public static List<Good> RecipeOf(Game game, Good good)
        {
            foreach (var port in game.world.ports)
            {
                if (port.turns?.to == good) return new List<Good> { port.turns.from };
                var craft = port.step?.to == good ? port.step : Array.Find(port.crafts, c => c.to == good);
                if (craft != null) return craft.from.Select(m => m.good).ToList();
            }
            return new List<Good>();
        }
    }
}
