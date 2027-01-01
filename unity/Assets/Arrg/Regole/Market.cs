using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Ciò che il giocatore ha trattato di persona in un porto. I mercantili hanno il loro conto a parte.</summary>
    public sealed class Stall
    {
        /// <summary>Posti di stiva comprati e venduti da poco: calano con il tempo.</summary>
        public double bought, sold;
        /// <summary>Quanto manca a una partita intera, che vale uno scambio riuscito: da 0 a 1.</summary>
        public double spill;
        /// <summary>Secondi in cui il porto si ricorda di essere stato attaccato.</summary>
        public double anger;
        /// <summary>Merce comprata per il magazzino: resta lì finché il giocatore non la usa, i mercantili non la portano via.</summary>
        public Goods kept = new Goods();
        public Stall Copy() { var next = (Stall)MemberwiseClone(); next.kept = kept.Copy(); return next; }
        public bool Quiet => Data.AllGoods.All(id => kept[id] == 0) && bought == 0 && sold == 0 && spill == 0 && anger == 0;
    }

    /// <summary>
    /// Il commercio di persona. Nei porti nemici è contrabbando: prezzi peggiori e poca merce per volta.
    /// Nei propri, ciò che il porto produce lo vendono altri mercanti, e non si toglie dal magazzino.
    /// </summary>
    public static class Market
    {
        /// <summary>Quante partite si possono comprare di fila, e quanto cresce il prezzo da una all'altra.</summary>
        public const int Lots = 5;
        public const double Dearer = 0.25;
        /// <summary>Secondi in cui un porto attaccato non fa entrare il giocatore.</summary>
        public const double Grudge = 240;

        public static bool Hostile(Port port) => Data.Gentle && port != null && port.owner == Owner.Enemy;
        static bool Staple(Good id) => id == Good.Food || id == Good.Water;

        /// <summary>Merce venduta a partite, sempre più cara.</summary>
        public static bool ByLot(Port port, Good id)
        {
            if (!Data.Gentle || port == null || Staple(id)) return false;
            if (port.owner == Owner.Enemy) return Smuggling.OffersOf(port).Contains(id);
            if (port.sells == null || port.sells[(int)id] || Ammo.Is(id) || Data.Of(id).rare) return false;
            return port.makes?.good == id || port.turns?.to == id || port.step?.to == id && port.Level(WorksId.Step) > 0 && port.refit <= 0;
        }
        public static bool Sells(Port port, Good id) => Hostile(port) ? Staple(id) || ByLot(port, id) : port.sells[(int)id] || ByLot(port, id);
        public static bool Buys(Port port, Good id) => Hostile(port) ? !Staple(id) && Smuggling.Wants(port, id) : port.buys[(int)id];

        /// <summary>Posti di stiva di una partita.</summary>
        public static double LotOf(Port port) => Hostile(port) ? Smuggling.LimitOf(port) : 16 + 2 * Math.Min(12, Production.PortLevel(port));
        /// <summary>Posti che restano da comprare, in tutte le partite.</summary>
        public static double RoomToBuy(Port port) => Math.Max(0, LotOf(port) * Lots - port.stall.bought);
        /// <summary>Posti che restano da vendere. Nei porti propri non c'è limite.</summary>
        public static double RoomToSell(Port port) => Hostile(port) ? Math.Max(0, LotOf(port) - port.stall.sold) : double.PositiveInfinity;
        /// <summary>La partita a cui si è arrivati, da 0 a 4.</summary>
        public static int LotAt(Port port, double used) => (int)Math.Min(Lots - 1, Math.Floor(used / LotOf(port) + 1e-6));

        /// <summary>Oro per la prossima unità, dopo aver comprato `used` posti di merce.</summary>
        public static double CostAt(Port port, Good id, double used)
        {
            var normal = Progress.PriceOf(id, port);
            return normal * (1 + (Hostile(port) ? Smuggling.StandingOf(port).markup : 0) + (ByLot(port, id) ? Dearer * LotAt(port, used) : 0));
        }
        public static double PriceAt(Port port, Good id) => Hostile(port) ? Smuggling.PriceOf(id, port) : Progress.SellPrice(id, port);

        /// <summary>Posti di merce comprata a partite, e di merce venduta, in uno scambio.</summary>
        public static (double bought, double sold) Loads(Goods trade, Port port)
        {
            double bought = 0, sold = 0;
            foreach (var id in Data.AllGoods)
                if (trade[id] > 0 && ByLot(port, id)) bought += trade[id] * Data.Of(id).size;
                else if (trade[id] < 0) sold -= trade[id] * Data.Of(id).size;
            return (bought, sold);
        }

        /// <summary>Oro da pagare per tutto ciò che si compra, partita dopo partita.</summary>
        public static double Cost(Goods trade, Port port)
        {
            double sum = 0, used = port.stall.bought;
            foreach (var id in Data.AllGoods)
            {
                if (trade[id] <= 0) continue;
                if (!ByLot(port, id)) { sum += trade[id] * CostAt(port, id, 0); continue; }
                for (var i = 0; i < trade[id]; i++)
                {
                    sum += CostAt(port, id, used);
                    used += Data.Of(id).size;
                }
            }
            return sum;
        }

        public static bool Fits(Goods trade, Port port)
        {
            var (bought, sold) = Loads(trade, port);
            return (bought == 0 || bought <= RoomToBuy(port) + 1e-6) && (sold == 0 || sold <= RoomToSell(port) + 1e-6);
        }

        /// <summary>Segna uno scambio fatto. Nei porti nemici ogni partita intera vale una consegna riuscita.</summary>
        public static void Note(Goods trade, Port port)
        {
            if (!Data.Gentle) return;
            var (bought, sold) = Loads(trade, port);
            var lot = LotOf(port);
            port.stall.bought += bought;
            if (!Hostile(port)) return;
            port.stall.sold += sold;
            port.stall.spill += (bought + sold) / lot;
            while (port.stall.spill >= 1 - 1e-9)
            {
                port.stall.spill = Math.Max(0, port.stall.spill - 1);
                Smuggling.Reward(port.contact);
            }
        }

        public static void Calm(Port port, double seconds)
        {
            var stall = port.stall;
            stall.anger = Math.Max(0, stall.anger - seconds);
            foreach (var id in Data.AllGoods) if (stall.kept[id] > port.stock[id]) stall.kept[id] = port.stock[id];
            if (stall.bought == 0 && stall.sold == 0) return;
            var forgotten = LotOf(port) * seconds / Smuggling.Renewal;
            stall.bought = Math.Max(0, stall.bought - forgotten);
            stall.sold = Math.Max(0, stall.sold - forgotten);
        }
        /// <summary>Secondi perché un porto torni al prezzo più basso e a vendere tutto.</summary>
        public static double CalmIn(Port port) => Math.Max(port.stall.bought, port.stall.sold) / LotOf(port) * Smuggling.Renewal;
    }

    public sealed partial class Game
    {
        /// <summary>Il porto nemico in cui il giocatore è ormeggiato e lo fanno entrare: non lo ha appena attaccato e i difensori sono tutti in piedi.</summary>
        public Port Den
        {
            get
            {
                var player = Player;
                if (!Data.Gentle || player == null || !player.docked || InBattle) return null;
                var port = world.PortBy(player.dockPort);
                return port != null && port.owner == Owner.Enemy && Welcomes(port) ? port : null;
            }
        }
        public bool Welcomes(Port port) => port.stall.anger <= 0 && !IsPrize(port) && !world.respawns.Exists(r => r.spawn.guards == port.id);
        /// <summary>Secondi perché i difensori abbattuti di un porto siano di nuovo tutti in piedi.</summary>
        public double WholeIn(Port port) => world.respawns.Where(r => r.spawn.guards == port.id).Select(r => r.left).DefaultIfEmpty(0).Max();
        /// <summary>Dove il giocatore può comprare e vendere adesso.</summary>
        public Port Counter => Port ?? Den;

        /// <summary>Ormeggiato in un porto nemico che non ha provocato, nessuno comincia ad attaccare il giocatore.</summary>
        internal bool Lodged(Ship ship) => Data.Gentle && ship.id == world.playerId && ship.docked && world.PortBy(ship.dockPort) is Port port && port.owner == Owner.Enemy && port.stall.anger <= 0;
    }
}
