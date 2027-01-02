using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public sealed class Standing
    {
        public string name;
        /// <summary>Consegne riuscite che servono.</summary>
        public double from;
        /// <summary>Quanto costa in più comprare, e quanto si perde vendendo.</summary>
        public double markup, discount;
        /// <summary>Merce in più che il porto è disposto a trattare.</summary>
        public double extra;
    }

    /// <summary>Il contrabbando: i mercantili del giocatore commerciano di nascosto con i porti nemici. Qui ci sono solo i conti.</summary>
    public static class Smuggling
    {
        public static readonly Standing[] Standings =
        {
            new Standing { name = "Sconosciuto", from = 0, markup = 0.4, discount = 0.3, extra = 0 },
            new Standing { name = "Contatto", from = 4, markup = 0.3, discount = 0.2, extra = 0.15 },
            new Standing { name = "Socio", from = 10, markup = 0.2, discount = 0.1, extra = 0.3 },
        };
        /// <summary>Oltre l'ultimo gradino la fiducia cresce ancora un po': una sola disavventura non fa ricominciare.</summary>
        const double MostTrust = 12;
        /// <summary>Fiducia persa quando la nave viene scoperta.</summary>
        public const double Disgrace = 3;
        /// <summary>Secondi in cui un porto torna disposto a trattare tutta la sua quantità.</summary>
        public const double Renewal = 300;
        /// <summary>Rischio di giorno trattando metà della quantità: cresce con quanto ci si fa notare, e cala col buio.</summary>
        const double Risk = 0.16, InTheDark = 0.4;
        /// <summary>Quanto rende in più un porto conquistato dove si era Soci.</summary>
        public const double Welcome = 1.1;

        /// <summary>Quanta parte della quantità del porto usare: più ci si avvicina al limite, più si dà nell'occhio.</summary>
        public static readonly double[] Doses = { 1.0 / 3, 1.0 / 2, 1 };
        public const double UsualDose = 0.5;
        public static double DoseOf(Stop stop) => stop.dose > 0 ? stop.dose : UsualDose;

        static Standing At(double trust)
        {
            var best = Standings[0];
            foreach (var s in Standings) if (trust >= s.from) best = s;
            return best;
        }
        public static Standing StandingOf(Port port) => At(port.contact.trust);
        /// <summary>Il gradino dopo, null da Socio.</summary>
        public static Standing NextStanding(Port port) => Array.Find(Standings, s => s.from > port.contact.trust);

        /// <summary>Spazio di merce che il porto compra, e altrettanto che vende, prima di doversi rifornire.</summary>
        public static double LimitOf(Port port) => M.Round((16 + 2 * Math.Min(12, port.defence.level)) * (1 + StandingOf(port).extra));

        /// <summary>Ciò che un porto nemico vende sottobanco: quello che produce.</summary>
        public static List<Good> OffersOf(Port port)
        {
            var list = new List<Good>(3);
            if (port.makes != null) list.Add(port.makes.good);
            if (port.turns != null) list.Add(port.turns.to);
            if (port.step != null) list.Add(port.step.to);
            return list;
        }
        /// <summary>Ciò che compra sottobanco.</summary>
        public static bool Wants(Port port, Good good) => port.Buys(good) && !OffersOf(port).Contains(good);
        public static List<Good> WantsOf(Port port)
        {
            var own = OffersOf(port);
            return Data.AllGoods.Where(id => port.Buys(id) && !own.Contains(id)).ToList();
        }

        /// <summary>Oro per comprare una unità, e per venderla.</summary>
        public static double CostOf(Good good, Port port) => Progress.PriceOf(good, port) * (1 + StandingOf(port).markup);
        public static double PriceOf(Good good, Port port) => Progress.SellPrice(good, port) * (1 - StandingOf(port).discount);

        /// <summary>Unità che si possono trattare adesso senza superare la parte scelta. `used`: lo spazio già comprato, o già venduto.</summary>
        public static double RoomAt(Port port, double used, double dose, Good good) => Math.Max(0, Math.Floor((LimitOf(port) * dose - used) / Data.Of(good).size + 1e-6));

        /// <summary>Probabilità di essere scoperti a ogni visita. `share`: parte della quantità del porto già usata, da 0 a 1.</summary>
        public static double RiskOf(double share, bool night) => Risk * (0.5 + Math.Min(1, share)) * (night ? InTheDark : 1);

        /// <summary>Quanto ci si è fatti notare in un porto, contando ciò che si è trattato da poco.</summary>
        public static double NoticeOf(Port port) => Math.Max(port.contact.bought, port.contact.sold) / LimitOf(port);

        public static void Reward(Contact contact)
        {
            contact.trust = Math.Min(MostTrust, contact.trust + 1);
            if (At(contact.trust) == Standings[Standings.Length - 1]) contact.friend = true;
        }
        public static void Shame(Contact contact) => contact.trust = Math.Max(0, contact.trust - Disgrace);

        /// <summary>Col tempo il porto si rifornisce e si dimentica della nave.</summary>
        public static void Calm(Port port, double seconds)
        {
            var contact = port.contact;
            if (contact.bought == 0 && contact.sold == 0) return;
            var forgotten = LimitOf(port) * seconds / Renewal;
            contact.bought = Math.Max(0, contact.bought - forgotten);
            contact.sold = Math.Max(0, contact.sold - forgotten);
        }

        /// <summary>Secondi da arrivare dentro la notte, all'inizio e alla fine: la durata del viaggio è una stima.</summary>
        const double Margin = 8;
        /// <summary>Quanto aspettare prima di salpare per arrivare col buio, dopo `travel` secondi di viaggio.</summary>
        public static double UntilDark(double time, double travel)
        {
            const double day = Monsters.Day;
            var at = ((time + travel - Margin) % day + day) % day;
            if (at < Monsters.Nightfall) return Monsters.Nightfall - at;
            return at + Margin * 2 < day ? 0 : day - at + Monsters.Nightfall;
        }
    }
}
