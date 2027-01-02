using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public enum ReasonKind { Stopped, Build, Arms, Full, Works, Sell }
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
        /// <summary>L'oro di un giro è tolto ciò che si spende per comprare; `caught` è la probabilità che il contrabbando venga scoperto.</summary>
        public double seconds, chance, gold, caught;
        /// <summary>Una parte dell'oro arriva solo dopo la lavorazione.</summary>
        public bool later;
    }

    /// <summary>Uno scambio in un porto nemico, come andrà a ogni giro.</summary>
    public sealed class Deal
    {
        public int portId;
        public (Good good, double units, double price)? buys;
        public List<(Good good, double units, double price)> sells = new List<(Good, double, double)>();
        /// <summary>Probabilità di essere scoperti a ogni visita: di giorno, di notte, e quella da aspettarsi con le scelte fatte.</summary>
        public double day, night, usual;
        public double AtRisk => (buys == null ? 0 : buys.Value.units * buys.Value.price) + sells.Sum(s => s.units * s.price);
    }

    /// <summary>Cosa rende un giro.</summary>
    public sealed class Forecast
    {
        public List<Deal> deals;
        /// <summary>Oro speso e incassato a ogni giro, e quello che i porti ricaveranno dalla merce dopo averla lavorata.</summary>
        public double paid, earned, later;
        /// <summary>Valore di ciò che si perde se si viene scoperti, nel porto dove si rischia di più.</summary>
        public double stake, caught;
    }

    /// <summary>Le rotte che convengono di più per una merce.</summary>
    public static class Advice
    {
        /// <summary>Ritmo medio tra giorno e notte: la stima non deve cambiare con l'ora.</summary>
        const double Average = 1 - Monsters.NightShare * (1 - Production.NightPace);
        const int Most = 4;
        /// <summary>Quanto pesa ogni motivo: far ripartire un porto viene prima di tutto.</summary>
        static double Urgency(ReasonKind k) => k == ReasonKind.Stopped ? 4 : k == ReasonKind.Build || k == ReasonKind.Arms ? 3 : k == ReasonKind.Full ? 2 : 0;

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

        /// <summary>Cosa rende un giro, con i carichi che la nave farebbe davvero.</summary>
        public static Forecast Tell(Game game, Ship ship, List<Stop> stops, double seconds)
        {
            Port PortOf(int i) => game.world.PortBy(stops[i].portId);
            var hold = Data.StatsFor(ship).hold;
            var trips = Itinerary.TripsOf(stops, id => game.world.PortBy(id));
            bool Foreign(int i) => PortOf(i).owner == Owner.Enemy;
            // Spazio che un porto nemico tratta in un giro: la parte scelta, se fa in tempo a rifornirsi.
            double Quota(int i) => Smuggling.LimitOf(PortOf(i)) * Math.Min(Smuggling.DoseOf(stops[i]), seconds / Smuggling.Renewal);
            var left = stops.Select((_, i) => Quota(i)).ToArray();
            var deals = new List<(int place, Deal deal)>();
            Deal DealAt(int i)
            {
                var known = deals.Find(d => d.place == i).deal;
                if (known != null) return known;
                var port = PortOf(i);
                // La nave si ferma alla parte scelta: è lì che si fa notare di più.
                double day = Smuggling.RiskOf(Smuggling.DoseOf(stops[i]), false), night = Smuggling.RiskOf(Smuggling.DoseOf(stops[i]), true);
                var dark = Seas.In(game.world, port.dock).Rule == SeaRule.Night || stops[i].dark && !Foreign((i + stops.Count - 1) % stops.Count) ? 1 : Monsters.NightShare;
                var deal = new Deal { portId = port.id, day = day, night = night, usual = day * (1 - dark) + night * dark };
                deals.Add((i, deal));
                return deal;
            }
            double paid = 0, earned = 0, later = 0;
            for (var from = 0; from < stops.Count; from++)
            {
                var mine = trips.FindAll(t => t.from == from);
                if (!(stops[from].load is Good load) || mine.Count == 0) continue;
                var size = Data.Of(load).size;
                var port = PortOf(from);
                var most = Math.Floor(hold / size);
                var units = Math.Min(most, Foreign(from) ? Math.Floor(Quota(from) / size + 1e-6) : Supply(port, load, seconds));
                if (Foreign(from))
                {
                    var price = Smuggling.CostOf(load, port);
                    DealAt(from).buys = (load, units, price);
                    paid += Math.Ceiling(units * price);
                }
                foreach (var trip in mine)
                {
                    var goal = PortOf(trip.to);
                    if (!Foreign(trip.to))
                    {
                        // Ciò che si compra apposta per i miglioramenti resta nel porto: non è un incasso.
                        var kept = Foreign(from) && trip.fate == Fate.Sell && stops[trip.to].deliver == Deliver.Auto ? Materials.LackingOf(goal, trip.good) : 0;
                        var gold = Math.Max(0, units / mine.Count - kept) * Worth(goal, trip);
                        if (trip.fate == Fate.Store) later += gold; else earned += gold;
                        continue;
                    }
                    var amount = Math.Min(units / mine.Count, Math.Floor(left[trip.to] / size + 1e-6));
                    left[trip.to] -= amount * size;
                    var pays = Smuggling.PriceOf(trip.good, goal);
                    DealAt(trip.to).sells.Add((trip.good, amount, pays));
                    earned += amount * pays;
                }
            }
            var list = deals.ConvertAll(d => d.deal);
            var clean = 1.0;
            var stake = 0.0;
            foreach (var d in list) { clean *= 1 - d.usual; stake = Math.Max(stake, d.AtRisk); }
            return new Forecast { deals = list, paid = M.Round(paid), earned = M.Round(earned), later = M.Round(later), stake = M.Round(stake), caught = 1 - clean };
        }

        static List<Reason> ReasonsFor(Port from, Port to, Good good)
        {
            if (to.owner == Owner.Enemy) return new List<Reason> { new Reason(ReasonKind.Sell, to) };
            var list = new List<Reason>();
            var made = Itinerary.MadeWith(to, good);
            var maker = made is Good m ? MakerOf(to, m) : null;
            var lacking = Materials.LackingOf(to, good);
            var main = from.owner == Owner.Player ? Production.OutputOf(from) : null;
            if (maker != null && maker.perMinute > 0 && Production.MissingFor(to, new Output { good = maker.good, perMinute = maker.perMinute, from = maker.from.Where(f => f.good == good).ToArray() }) != null) list.Add(new Reason(ReasonKind.Stopped, to));
            if (lacking > 0) list.Add(new Reason(Ammo.Is(good) ? ReasonKind.Arms : ReasonKind.Build, to, lacking));
            if (main?.good == good && main.from.Length == 0 && from.halted <= 0 && !Production.IsWorking(from)) list.Add(new Reason(ReasonKind.Full, from));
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
            (double gold, bool later, double caught) GoldOf(List<Stop> stops, double seconds)
            {
                var told = Tell(game, ship, stops, seconds);
                return (told.earned + told.later - told.paid, told.later > 0, told.caught);
            }
            double Pressing(List<Reason> reasons, int served) => reasons.Max(r => Urgency(r.kind)) - (served > 0 ? 1.5 : 0);

            var options = new List<(Port from, Port to, List<Stop> stops, List<Reason> reasons, int served, double rate)>();
            foreach (var from in sources)
                foreach (var to in game.world.ports)
                {
                    if (to.id == from.id || !(to.owner == Owner.Player ? to.Buys(good) && !Itinerary.MakesHere(to).Contains(good) : from.owner == Owner.Player && game.Smuggles(to.id) && Smuggling.Wants(to, good))) continue;
                    var stops = Itinerary.HomeFirst(Itinerary.WithTrip(route.stops, good, from.id, to.id, PortOf), PortOf);
                    if (stops == null || !Carries(stops, from.id, to.id)) continue;
                    var about = Math.Max(2 * M.Distance(from.dock, to.dock) / stats.speed, from.owner == Owner.Player && to.owner == Owner.Player ? 0 : Smuggling.Renewal * Smuggling.UsualDose);
                    if (from.owner == Owner.Player && Math.Max(SpareOf(from, good), Supply(from, good, about)) < 1) continue;
                    var served = game.world.routes.Count(r => r.id != route.id && game.fleet.ShipOf(r) != null && Carries(r.stops, from.id, to.id));
                    options.Add((from, to, stops, ReasonsFor(from, to, good), served, GoldOf(stops, about).gold / about));
                }
            // La strada vera si cerca solo per le migliori: costa più di tutto il resto.
            return options.OrderByDescending(o => Pressing(o.reasons, o.served)).ThenByDescending(o => o.rate).Take(Most).Select(o =>
            {
                var plan = game.fleet.Plan(route.With(o.stops));
                var back = Itinerary.TripsOf(o.stops, PortOf).Find(t => o.stops[t.from].portId == o.to.id && o.stops[t.to].portId == o.from.id);
                var (gold, later, caught) = GoldOf(o.stops, plan.seconds);
                return new Suggestion { from = o.from.id, to = o.to.id, reasons = o.reasons, back = back?.good, seconds = plan.seconds, chance = plan.chance, served = o.served, gold = gold, later = later, caught = caught };
            }).OrderByDescending(o => Pressing(o.reasons, o.served)).ThenByDescending(o => o.gold * o.chance * (1 - o.caught) / o.seconds).ToList();
        }
    }
}
