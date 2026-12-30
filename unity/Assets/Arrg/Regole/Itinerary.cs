using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>`Stock` riempie la scorta di palle del porto e tiene a bordo il resto.</summary>
    public enum Fate { Store, Sell, Keep, Stock }
    public sealed class Trip
    {
        public Good good;
        /// <summary>Posti delle tappe nell'elenco.</summary>
        public int from, to;
        public Fate fate;
    }

    /// <summary>Cosa succede alle merci lungo un giro. Lo stesso conto muove le navi e scrive le frasi delle schede.</summary>
    public static class Itinerary
    {
        /// <summary>Il porto lavora quella merce, quindi conviene lasciarla nel suo magazzino.</summary>
        public static bool Needs(Port port, Good good) => port.turns?.from == good || (Production.StepOf(port)?.Uses(good) ?? false);

        /// <summary>Cosa ne fa il porto, null se non la lavora.</summary>
        public static Good? MadeWith(Port port, Good good)
        {
            if (port.turns?.from == good) return port.turns.to;
            var step = Production.StepOf(port);
            return step != null && step.Uses(good) ? step.good : (Good?)null;
        }

        /// <summary>Se il porto lavora già il passaggio successivo si spedisce quello, che vale di più.</summary>
        public static Good? ProductOf(Port port) => Production.StepOf(port)?.good ?? port.makes?.good ?? port.turns?.to;

        /// <summary>Le merci che nascono in quel porto.</summary>
        public static List<Good> MakesHere(Port port)
        {
            var list = new List<Good>(2);
            Output main = Production.OutputOf(port), step = Production.StepOf(port);
            if (main != null) list.Add(main.good);
            if (step != null) list.Add(step.good);
            return list;
        }

        /// <summary>Ciò che una nave può caricare lì: quello che il porto produce e quello che ha in magazzino da parte.</summary>
        public static List<Good> LoadsAt(Port port)
        {
            if (port.owner == Owner.Enemy) return Smuggling.OffersOf(port);
            var made = MakesHere(port);
            return made.Concat(Data.AllGoods.Where(id => !made.Contains(id) && port.stock[id] - Materials.ReserveOf(port, id) >= 1 && !Needs(port, id))).ToList();
        }

        /// <summary>Una tappa già pronta per un porto.</summary>
        public static Stop StopAt(Port port) => new Stop(port.id, ProductOf(port));

        /// <summary>Vero se una merce portata lì ci resta, comprata o messa in magazzino.</summary>
        static bool Accepts(Stop stop, Good good, Func<int, Port> portOf)
        {
            var port = portOf(stop.portId);
            if (port.owner == Owner.Enemy) return stop.deliver != Deliver.Keep && stop.load != good && Smuggling.Wants(port, good);
            return stop.deliver == Deliver.Store || stop.deliver != Deliver.Keep && stop.load != good && port.Buys(good);
        }

        /// <summary>Cosa fa una nave con una merce che porta alla tappa `i`.</summary>
        public static Fate FateAt(List<Stop> stops, int i, Good good, Func<int, Port> portOf)
        {
            var stop = stops[i];
            var port = portOf(stop.portId);
            // In un porto nemico non c'è un magazzino del giocatore: o si vende, o resta a bordo.
            if (port.owner == Owner.Enemy) return Accepts(stop, good, portOf) ? Fate.Sell : Fate.Keep;
            if (stop.deliver == Deliver.Store) return Fate.Store;
            if (stop.deliver == Deliver.Keep) return Fate.Keep;
            // Una merce che nessuna tappa vuole si lascia in magazzino, invece di occupare la stiva per sempre.
            var wanted = Fate.Store;
            for (var k = 0; k < stops.Count; k++) if (k != i && Accepts(stops[k], good, portOf)) { wanted = Fate.Keep; break; }
            if (stop.deliver == Deliver.Sell) return port.Buys(good) ? Fate.Sell : wanted;
            // Qui la si carica: quella avanzata dal giro prima resta a bordo.
            if (stop.load == good) return wanted;
            if (Ammo.Is(good)) return Fate.Stock;
            if (Needs(port, good)) return Fate.Store;
            for (var k = 1; k < stops.Count; k++)
            {
                var next = stops[(i + k) % stops.Count];
                if (next.load == good) break;
                if (next.deliver == Deliver.Store || next.deliver == Deliver.Auto && Needs(portOf(next.portId), good)) return Fate.Keep;
            }
            return port.Buys(good) ? Fate.Sell : wanted;
        }

        /// <summary>In quante tappe si vende ancora una merce prima di ricaricarla, contando la `i`: ognuna ne riceve una parte uguale.</summary>
        public static int SalesFrom(List<Stop> stops, int i, Good good, Func<int, Port> portOf)
        {
            var count = 1;
            for (var k = 1; k < stops.Count; k++)
            {
                var next = (i + k) % stops.Count;
                if (stops[next].load == good) break;
                if (FateAt(stops, next, good, portOf) == Fate.Sell) count++;
            }
            return count;
        }

        /// <summary>I viaggi di ogni merce, da dove si carica a dove si lascia. Ciò che si vende si divide tra le tappe che lo comprano.</summary>
        public static List<Trip> TripsOf(List<Stop> stops, Func<int, Port> portOf)
        {
            var trips = new List<Trip>();
            for (var from = 0; from < stops.Count; from++)
            {
                if (stops[from].load == null) continue;
                var load = stops[from].load.Value;
                for (var k = 1; k < stops.Count; k++)
                {
                    var to = (from + k) % stops.Count;
                    if (stops[to].load == load) break;
                    var fate = FateAt(stops, to, load, portOf);
                    if (fate == Fate.Keep || fate == Fate.Store && !Accepts(stops[to], load, portOf)) continue;
                    trips.Add(new Trip { good = load, from = from, to = to, fate = fate });
                    if (fate == Fate.Store) break;
                }
            }
            return trips;
        }

        /// <summary>Toglie i carichi che nessuna tappa prenderebbe.</summary>
        public static List<Stop> Trimmed(List<Stop> stops, Func<int, Port> portOf)
        {
            var trips = TripsOf(stops, portOf);
            return stops.Select((stop, i) =>
            {
                if (stop.load == null || trips.Any(t => t.from == i)) return stop;
                var next = stop.Copy();
                next.load = null;
                return next;
            }).ToList();
        }

        /// <summary>Aggiunge a un giro il trasporto di una merce da un porto a un altro. Chi consegna torna con ciò che produce, se al porto di partenza serve.</summary>
        public static List<Stop> WithTrip(List<Stop> stops, Good good, int fromId, int toId, Func<int, Port> portOf)
        {
            // Un mercantile fermo non ha ancora un giro: comincia da qui.
            var next = stops.Count > 1 ? stops.Select(s => s.Copy(false)).ToList() : new List<Stop>();
            var from = next.FindIndex(s => s.portId == fromId);
            if (from < 0) { next.Add(new Stop(fromId)); from = next.Count - 1; }
            // Il minimo valeva per la merce di prima.
            if (next[from].load != good) { next[from].load = good; next[from].least = 0; }
            if (!next.Exists(s => s.portId == toId)) next.Insert(from + 1, new Stop(toId));
            var to = next.Find(s => s.portId == toId);
            if (to.load == good) to.load = null;
            Port start = portOf(fromId), end = portOf(toId);
            // Da un porto nemico non si compra niente senza averlo chiesto.
            var back = end.owner == Owner.Enemy ? null : ProductOf(end);
            if (to.load == null && !to.collect && back != null && (start.owner == Owner.Enemy ? Smuggling.Wants(start, back.Value) : start.Buys(back.Value)) && !MakesHere(start).Contains(back.Value)) to.load = back;
            return next;
        }

        /// <summary>Il giro comincia sempre da un porto del giocatore: lì l'oro raccolto diventa suo. Null se non ne tocca nessuno.</summary>
        public static List<Stop> HomeFirst(List<Stop> stops, Func<int, Port> portOf)
        {
            var home = stops.FindIndex(s => portOf(s.portId).owner == Owner.Player);
            return home < 0 ? null : stops.Skip(home).Concat(stops.Take(home)).ToList();
        }
    }
}
