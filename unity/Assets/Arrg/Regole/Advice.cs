using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public enum ReasonKind { Stopped, Build, Full, Works, Sell }
    /// <summary>Perché una rotta conviene.</summary>
    public sealed class Reason
    {
        public ReasonKind kind;
        public Port port;
        public double amount;
        public Reason(ReasonKind kind, Port port, double amount = 0) { this.kind = kind; this.port = port; this.amount = amount; }
    }
    public sealed class Suggestion
    {
        public int from, to, served;
        public List<Reason> reasons;
        /// <summary>Cosa porta al ritorno.</summary>
        public Good? back;
        public double seconds, chance, gold;
        /// <summary>Una parte dell'oro arriva solo dopo la lavorazione.</summary>
        public bool later;
    }

    /// <summary>Le rotte che convengono di più per una merce.</summary>
    public static class Advice
    {
        /// <summary>Ritmo medio tra giorno e notte: la stima non deve cambiare con l'ora.</summary>
        const double Average = 1 - Monsters.NightShare * (1 - Production.NightPace);
        const int Most = 4;
        /// <summary>Quanto pesa ogni motivo: far ripartire un porto viene prima di tutto.</summary>
        static double Urgency(ReasonKind k) => k == ReasonKind.Stopped ? 4 : k == ReasonKind.Build ? 3 : k == ReasonKind.Full ? 2 : 0;

        static Output MakerOf(Port port, Good good) => new[] { Production.OutputOf(port), Production.StepOf(port) }.FirstOrDefault(o => o?.good == good);
        /// <summary>Ciò che è già pronto da spedire.</summary>
        static double SpareOf(Port port, Good good) => Math.Max(0, port.stock[good] - Materials.ReserveOf(port, good));

        /// <summary>Unità che un porto può dare a ogni giro: ciò che avanza mentre la nave è via, o la scorta se non la produce.</summary>
        static double Supply(Port port, Good good, double seconds)
        {
            var output = MakerOf(port, good);
            var spare = SpareOf(port, good);
            if (output == null || Production.MissingFor(port, output) != null) return spare;
            var left = Production.BalanceOf(port, Average).Find(b => b.good == good)?.left ?? 0;
            return left > 0 ? left * seconds / 60 : spare;
        }

        /// <summary>Quanto vale una unità dove arriva: il prezzo, oppure la sua parte di ciò che il porto ne fa.</summary>
        static double Worth(Port port, Trip trip)
        {
            var made = trip.fate == Fate.Store ? Itinerary.MadeWith(port, trip.good) : null;
            if (!(made is Good m)) return trip.fate == Fate.Sell ? Progress.SellPrice(trip.good, port) : 0;
            var total = MakerOf(port, m).from.Sum(f => f.ratio * Progress.SellPrice(f.good, port));
            return Progress.SellPrice(m, port) * Progress.SellPrice(trip.good, port) / total;
        }

        static List<Reason> ReasonsFor(Port from, Port to, Good good)
        {
            var list = new List<Reason>();
            var made = Itinerary.MadeWith(to, good);
            var maker = made is Good m ? MakerOf(to, m) : null;
            var lacking = Materials.LackingOf(to, good);
            var main = Production.OutputOf(from);
            if (maker != null && maker.perMinute > 0 && Production.MissingFor(to, new Output { good = maker.good, perMinute = maker.perMinute, from = maker.from.Where(f => f.good == good).ToArray() }) != null) list.Add(new Reason(ReasonKind.Stopped, to));
            if (lacking > 0) list.Add(new Reason(ReasonKind.Build, to, lacking));
            if (main?.good == good && main.from.Length == 0 && !Production.IsWorking(from)) list.Add(new Reason(ReasonKind.Full, from));
            if (made != null && !list.Exists(r => r.kind == ReasonKind.Stopped)) list.Add(new Reason(ReasonKind.Works, to));
            if (list.Count == 0) list.Add(new Reason(ReasonKind.Sell, to));
            return list;
        }

        public static List<Suggestion> Suggest(Game game, Route route, Good good, List<Port> sources)
        {
            var ship = game.fleet.ShipOf(route);
            if (ship == null) return new List<Suggestion>();
            Port PortOf(int id) => game.world.PortBy(id);
            var stats = Data.StatsFor(ship);
            bool Carries(List<Stop> stops, int from, int to) => Itinerary.TripsOf(stops, PortOf).Exists(t => t.good == good && stops[t.from].portId == from && stops[t.to].portId == to);
            // L'oro di un giro, con i carichi che la nave farebbe davvero.
            (double gold, bool later) Earned(List<Stop> stops, double seconds)
            {
                double gold = 0;
                var later = false;
                var trips = Itinerary.TripsOf(stops, PortOf);
                foreach (var t in trips)
                {
                    var units = Math.Min(Math.Floor(stats.hold / Data.Of(t.good).size), Supply(PortOf(stops[t.from].portId), t.good, seconds)) / trips.Count(o => o.from == t.from);
                    gold += units * Worth(PortOf(stops[t.to].portId), t);
                    later |= t.fate == Fate.Store;
                }
                return (M.Round(gold), later);
            }
            double Pressing(List<Reason> reasons, int served) => reasons.Max(r => Urgency(r.kind)) - (served > 0 ? 1.5 : 0);

            var options = new List<(Port from, Port to, List<Stop> stops, List<Reason> reasons, int served, double rate)>();
            foreach (var from in sources)
                foreach (var to in game.world.ports)
                {
                    if (to.owner != Owner.Player || to.id == from.id || !to.Buys(good) || Itinerary.MakesHere(to).Contains(good)) continue;
                    var stops = Itinerary.WithTrip(route.stops, good, from.id, to.id, PortOf);
                    if (!Carries(stops, from.id, to.id)) continue;
                    var about = 2 * M.Distance(from.dock, to.dock) / stats.speed;
                    if (Math.Max(SpareOf(from, good), Supply(from, good, about)) < 1) continue;
                    var served = game.world.routes.Count(r => r.id != route.id && game.fleet.ShipOf(r) != null && Carries(r.stops, from.id, to.id));
                    options.Add((from, to, stops, ReasonsFor(from, to, good), served, Earned(stops, about).gold / about));
                }
            // La strada vera si cerca solo per le migliori: costa più di tutto il resto.
            return options.OrderByDescending(o => Pressing(o.reasons, o.served)).ThenByDescending(o => o.rate).Take(Most).Select(o =>
            {
                var plan = game.fleet.Plan(route.With(o.stops));
                var back = Itinerary.TripsOf(o.stops, PortOf).Find(t => o.stops[t.from].portId == o.to.id && o.stops[t.to].portId == o.from.id);
                var (gold, later) = Earned(o.stops, plan.seconds);
                return new Suggestion { from = o.from.id, to = o.to.id, reasons = o.reasons, back = back?.good, seconds = plan.seconds, chance = plan.chance, served = o.served, gold = gold, later = later };
            }).OrderByDescending(o => Pressing(o.reasons, o.served)).ThenByDescending(o => o.gold * o.chance / o.seconds).ToList();
        }
    }
}
