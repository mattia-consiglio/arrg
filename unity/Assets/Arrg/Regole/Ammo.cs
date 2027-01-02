using System;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Le palle di cannone: da cosa si ricavano, quante tenerne e chi le porta. Il danno e la gittata sono in `Data.Ammo`.</summary>
    public static class Ammo
    {
        /// <summary>Bordate a bordo con cui si esce da un porto, se non si sceglie altro.</summary>
        public const int Quota = 12;
        /// <summary>Palle che un porto tiene per sé, se non si sceglie altro.</summary>
        public const int Goal = 120;
        /// <summary>Le bordate con cui si vara una nave da guerra.</summary>
        public const int Outfit = 6;
        /// <summary>Quelle a bordo di una nemica: se affonda, metà resta a galla.</summary>
        public const int FoeOutfit = 3;
        public const int BallsPerIngot = 24;
        /// <summary>Parte di vita che costa una bordata di pezzi di scafo, e sotto cui non si strappa più niente.</summary>
        public const double HullPrice = 0.04, HullLeast = 0.3;

        /// <summary>Le palle, dalle migliori.</summary>
        public static readonly Good[] Kinds = { Good.Ball, Good.Bound, Good.Scrap };
        public static bool Is(Good id) => id >= Good.Scrap && id <= Good.Ball;

        /// <summary>Quante palle, di ogni tipo insieme.</summary>
        public static double In(Goods goods) => Math.Floor(goods[Good.Ball]) + Math.Floor(goods[Good.Bound]) + Math.Floor(goods[Good.Scrap]);

        /// <summary>Le palle da usare: quelle preferite, o le migliori che ci sono.</summary>
        public static Good? Pick(Goods goods, Good? prefers = null)
        {
            if (prefers != null && goods[prefers.Value] >= 1) return prefers;
            foreach (var id in Kinds) if (goods[id] >= 1) return id;
            return null;
        }

        /// <summary>Palle per tante bordate intere.</summary>
        public static double BallsFor(Ship ship, double volleys) => Data.CannonsOf(ship.category, ship.level) * volleys;

        /// <summary>Quante palle si ricavano in mare da una merce della stiva, che va persa. Mai più spazio di quello che libera.</summary>
        public static (Good to, int many)? Scrapped(Good id)
        {
            switch (id)
            {
                case Good.Wood: return (Good.Scrap, 3);
                case Good.Plank: return (Good.Scrap, 8);
                case Good.Rum: return (Good.Scrap, 2);
                case Good.Iron: return (Good.Scrap, 6);
                case Good.Ingot: return (Good.Bound, 8);
                case Good.Cannon: return (Good.Bound, 32);
                default: return null;
            }
        }
        /// <summary>Le merci che si possono trasformare in palle, dalla più comune.</summary>
        public static readonly Good[] Scrappable = { Good.Wood, Good.Plank, Good.Rum, Good.Iron, Good.Ingot, Good.Cannon };

        /// <summary>Le palle di fortuna fatte in porto, nell'ordine di `WorkshopId`: con calma ne escono di più.</summary>
        public static readonly (Good[] from, Good to, int many)[] Workshops =
        {
            (new[] { Good.Wood }, Good.Scrap, 5), (new[] { Good.Iron }, Good.Scrap, 10), (new[] { Good.Wood, Good.Iron }, Good.Bound, 16),
        };
        /// <summary>Volte al minuto.</summary>
        public const double WorkshopPace = 4;

        /// <summary>Palle che gli altri mercanti lasciano in vendita: bastano a difendersi, non a fare una guerra.</summary>
        public static double ShelfSize(Port port) => 40 + 20 * port.defence.level;
        /// <summary>Parte dello scaffale che torna ogni minuto.</summary>
        const double ShelfPace = 0.1;

        /// <summary>Il lavoro di un porto attorno alle palle. Vale uguale a gioco aperto e chiuso.</summary>
        public static void Run(Port port, double seconds, double? working = null)
        {
            var minutes = seconds / 60;
            var most = ShelfSize(port);
            port.shelf = Math.Min(most, port.shelf + most * ShelfPace * minutes);
            port.refit = Math.Max(0, port.refit - seconds);
            if (port.workshop == null) return;
            var (from, to, many) = Workshops[(int)port.workshop.Value];
            var times = Math.Min(WorkshopPace * port.pace * (working ?? seconds) / 60, Materials.LackingOf(port, to) / many);
            foreach (var id in from) times = Math.Min(times, port.stock[id]);
            foreach (var id in from) port.stock[id] -= times;
            port.stock[to] += times * many;
        }

        /// <summary>Sposta palle da un magazzino a una stiva finché ne ha `wanted`, dalle migliori. Rende quante ne ha caricate.</summary>
        public static double Restock(Goods from, Goods to, double wanted, double space)
        {
            var left = Math.Max(0, Math.Min(wanted - In(to), space));
            var asked = left;
            foreach (var id in Kinds)
            {
                var moved = Math.Min(left, Math.Floor(from[id]));
                from[id] -= moved;
                to[id] += moved;
                left -= moved;
            }
            return asked - left;
        }
    }
}
