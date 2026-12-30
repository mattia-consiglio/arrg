using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace Arrg.Regole
{
    public struct Danger
    {
        public Circle zone;
        public int level;
        /// <summary>Un covo: chi lo abita non bada all'oro.</summary>
        public bool lair;
    }

    public sealed class RoutePlan
    {
        /// <summary>Punti da toccare per ogni tratto, dalla tappa `i` alla successiva.</summary>
        public List<List<Pt>> legs;
        /// <summary>Durata di un giro, soste comprese.</summary>
        public double seconds;
        /// <summary>Probabilità che un giro intero fili liscio, mai più del 99%.</summary>
        public double chance;
        /// <summary>Non attraversa nessuna zona di caccia.</summary>
        public bool quiet;
    }

    /// <summary>Le navi del giocatore che lavorano da sole.</summary>
    public sealed class Fleet
    {
        /// <summary>Soste: il minimo per scaricare e il massimo ad aspettare che ci sia merce.</summary>
        const double MinStop = 4, MaxStop = 20;
        const double Repair = 0.02;
        /// <summary>Quanto cala il rischio per ogni nave di scorta.</summary>
        public const double Escorted = 0.55;
        /// <summary>Quanto cresce il rischio con l'oro a bordo: ai mostri non interessa, ai cacciatori sì.</summary>
        public const double Lure = 1.6;
        /// <summary>Distanza a cui un mercantile è arrivato al suo posto in porto.</summary>
        const double Berthed = 6;
        /// <summary>Se il posto è occupato va bene anche fermarsi lì accanto.</summary>
        const double Crowded = 18;

        readonly Game game;
        readonly Func<int, Port> portOf;
        /// <summary>Dove un mercantile rischia: vicino ai cacciatori e nei covi dei mostri.</summary>
        public readonly List<Danger> dangers = new List<Danger>();

        public Fleet(Game game) { this.game = game; portOf = id => game.world.PortBy(id); }

        /// <summary>I nemici e i covi di un mare appena aperto: conta dove cacciano, uguale per tutta la partita.</summary>
        public void Learn(List<EnemySpawn> spawns, List<Lair> lairs)
        {
            foreach (var s in spawns) if (Data.IsHunter(s.category, s.fierce, s.guards)) dangers.Add(new Danger { zone = new Circle(s.home, s.roam + Data.HuntMargin), level = s.level });
            foreach (var l in lairs) dangers.Add(new Danger { zone = new Circle(l.x, l.z, l.r), level = l.level, lair = true });
        }

        public Ship ShipOf(Route route) => game.world.ShipBy(route.shipId);

        /// <summary>Vale anche per la copia di una rotta, con cui si prova un giro prima di sceglierlo.</summary>
        int PlaceOf(Route route) => game.world.routes.FindIndex(r => r.id == route.id);

        /// <summary>Ogni rotta ha un posto suo, di lato al molo che resta libero per il giocatore.</summary>
        public Pt Berth(Port port, Route route) => game.navigator.NearestSea(Quay.TraderBerth(game.world.islands, port, PlaceOf(route)));

        List<Pt> Chain(Pt from, IEnumerable<Pt> points)
        {
            var path = new List<Pt>();
            foreach (var to in points)
            {
                path.AddRange(game.navigator.Find(from, to));
                from = path[path.Count - 1];
            }
            return path;
        }

        string KeyOf(Route route, Ship ship, int owned, int escorts)
        {
            var key = new StringBuilder();
            // Il carico minimo non cambia la strada.
            foreach (var s in route.stops)
            {
                key.Append(s.portId).Append(',').Append((int)s.deliver).Append(',').Append(s.load == null ? -1 : (int)s.load).Append(s.collect ? "c" : "");
                foreach (var p in s.via) key.Append(' ').Append(p.x.ToString("R")).Append(' ').Append(p.z.ToString("R"));
                key.Append(';');
            }
            if (ship != null) key.Append(ship.level).Append(',').Append(ship.points.life).Append(',').Append(ship.points.attack).Append(',').Append(ship.points.hold);
            return key.Append('|').Append(owned).Append('|').Append(PlaceOf(route)).Append('|').Append(escorts).ToString();
        }

        public RoutePlan Plan(Route route)
        {
            var ship = ShipOf(route);
            var level = ship?.level ?? 1;
            var owned = game.world.ports.Count(p => p.owner == Owner.Player);
            var escorts = game.squadron.Mates(new Post(PostKind.Escort, route.id)).Count;
            var key = KeyOf(route, ship, owned, escorts);
            if (route.planKey == key) return route.plan;

            // Si conta a stiva piena ogni tratto con merce a bordo: quanta ce ne sarà davvero non si sa.
            var light = ship != null ? Data.StatsFor(ship.category, ship.level, ship.points, ship.gear, ship.mood).speed : Data.StatsFor(Category.Cargo, level, default).speed;
            var stops = route.stops;
            var berths = stops.Select(s => Berth(portOf(s.portId), route)).ToList();
            var legs = stops.Select((stop, i) => Chain(berths[i], stop.via.Append(berths[(i + 1) % berths.Count]))).ToList();
            var trips = Itinerary.TripsOf(stops, portOf);
            bool Loaded(int leg) => trips.Any(t => t.from < t.to ? t.from <= leg && leg < t.to : leg >= t.from || leg < t.to);
            double sailing = 0, exposure = 0;
            var guarded = M.Pow(Escorted, escorts);
            for (var i = 0; i < legs.Count; i++)
            {
                var gold = false;
                for (var k = 1; k <= i; k++) gold |= stops[k].collect;
                var speed = light * Data.UnderLoad(Loaded(i) ? 1 : 0);
                var at = berths[i];
                foreach (var to in legs[i])
                {
                    var d = M.Distance(at, to);
                    sailing += d / speed;
                    var steps = (int)Math.Max(1, Math.Ceiling(d / 3));
                    for (var k = 0; k < steps; k++)
                    {
                        var t = (k + 0.5) / steps;
                        var p = new Pt(at.x + (to.x - at.x) * t, at.z + (to.z - at.z) * t);
                        if (game.IsSafe(p)) continue;
                        foreach (var danger in dangers)
                            if (M.Distance(p, danger.zone) < danger.zone.r)
                                exposure += Monsters.HuntRate(danger.level, level) * (gold && !danger.lair ? Lure : 1) * guarded * d / steps / speed;
                    }
                    at = to;
                }
            }
            route.planKey = key;
            return route.plan = new RoutePlan { legs = legs, seconds = sailing + legs.Count * MinStop, chance = Math.Min(0.99, M.Exp(-exposure)), quiet = exposure == 0 };
        }

        /// <summary>Vero se in quel punto un mercantile può essere avvistato.</summary>
        public bool Risky(Pt p) => !game.IsSafe(p) && dangers.Exists(d => M.Distance(p, d.zone) < d.zone.r);

        /// <summary>Riprende la rotta dal punto di passaggio più vicino.</summary>
        void Resume(Route route, Ship ship)
        {
            var stops = route.stops;
            var points = new List<Pt>(stops[(route.next + stops.Count - 1) % stops.Count].via) { Berth(portOf(stops[route.next].portId), route) };
            var near = 0;
            for (var i = 0; i < points.Count; i++) if (M.Distance(points[i], ship) < M.Distance(points[near], ship)) near = i;
            ship.path = Chain(ship, points.Skip(near));
        }

        public void Step(double dt)
        {
            foreach (var route in game.world.routes)
            {
                var ship = ShipOf(route);
                if (ship != null) Guide(route, ship, dt);
            }
        }

        void Guide(Route route, Ship ship, double dt)
        {
            var world = game.world;
            if (world.ships.Exists(s => s.targetId == ship.id))
            {
                if (!route.fleeing)
                {
                    world.events.Add(new GameEvent(EventType.Raided) { shipId = ship.id });
                    ship.repathLeft = 0;
                }
                route.fleeing = true;
                route.waiting = null;
                game.StartDash(ship);
                ship.repathLeft -= dt;
                if (ship.repathLeft > 0) return;
                ship.repathLeft = 2;
                var refuge = M.Least(world.ports.Where(p => p.owner == Owner.Player), p => M.Distance(p.dock, ship));
                ship.path = game.navigator.Find(ship, Berth(refuge, route));
                return;
            }
            if (route.fleeing)
            {
                route.fleeing = false;
                ship.path = new List<Pt>();
            }

            var stop = route.stops[route.next];
            var port = portOf(stop.portId);
            if (route.waiting == null)
            {
                if (M.Distance(ship, Berth(port, route)) < (ship.path.Count > 0 ? Berthed : Crowded))
                {
                    ship.path = new List<Pt>();
                    route.waiting = 0;
                    // Arrivata fin qui dalla prima tappa: la strada si può fare.
                    if (route.next == route.stops.Count - 1) route.losses = 0;
                    Unload(route, ship);
                }
                else if (ship.path.Count == 0) Resume(route, ship);
                return;
            }

            route.waiting += dt;
            var stats = Data.StatsFor(ship);
            ship.hp = Math.Min(stats.maxHp, ship.hp + stats.maxHp * Repair * dt);
            if (route.stops.Count < 2) return;
            Load(route, ship);
            if (route.waiting < MinStop || ship.hp < stats.maxHp || Awaited(route) != null) return;
            if (stop.load != null && stop.least == 0 && route.waiting < MaxStop && Progress.CargoUsed(ship.cargo) < stats.hold / 2) return;
            // Riparte.
            var leg = Plan(route).legs[route.next];
            route.next = (route.next + 1) % route.stops.Count;
            route.waiting = null;
            ship.path = new List<Pt>(leg);
        }

        static void Collect(Port port, Ship ship)
        {
            var gold = Math.Floor(port.chest);
            port.chest -= gold;
            ship.gold += gold;
        }

        void Unload(Route route, Ship ship)
        {
            var stops = route.stops;
            var next = route.next;
            var port = portOf(stops[next].portId);
            double gold = 0, chests = 0;
            if (next == 0)
            {
                // La prima tappa è quella centrale: qui l'oro raccolto diventa del giocatore.
                if (stops[0].collect) Collect(port, ship);
                chests = gold = ship.gold;
                ship.gold = 0;
            }
            foreach (var id in Data.AllGoods)
            {
                var units = Progress.UnitsOf(ship.cargo, id);
                if (units == 0) continue;
                var fate = Itinerary.FateAt(stops, next, id, portOf);
                if (fate == Fate.Keep) continue;
                // Ciò che si vende si divide tra le tappe che lo comprano, così ogni porto ne riceve.
                // Prima la scorta per i miglioramenti, che trova posto anche a magazzino pieno.
                var kept = stops[next].deliver == Deliver.Sell || stops[next].load == id ? 0 : Math.Min(units, Materials.LackingOf(port, id));
                ship.cargo[id] -= kept;
                port.stock[id] += kept;
                var left = units - kept;
                var amount = fate == Fate.Sell ? Math.Ceiling(left / Itinerary.SalesFrom(stops, next, id, portOf)) : Math.Min(left, Math.Floor(Production.RoomFor(port, id)));
                ship.cargo[id] = Math.Max(0, ship.cargo[id] - amount);
                if (fate == Fate.Sell) gold += amount * Progress.SellPrice(id, port);
                else port.stock[id] += amount;
            }
            gold = Math.Floor(gold);
            if (gold == 0) return;
            route.earned += gold;
            var captain = game.Captain;
            if (captain != null) captain.gold += gold;
            game.world.events.Add(new GameEvent(EventType.Sold) { gold = gold, flag = chests > gold / 2, portId = port.id, at = ship });
        }

        /// <summary>Vero se la merce che si carica a quella tappa interessa a qualcuno: altrimenti resterebbe in stiva per sempre.</summary>
        bool Carries(List<Stop> stops, int i) => stops[i].load != null && Itinerary.TripsOf(stops, portOf).Exists(t => t.from == i);

        /// <summary>Il carico minimo che una nave ferma sta aspettando, null se può ripartire.</summary>
        public (Good good, double aboard, double need)? Awaited(Route route)
        {
            var stop = route.stops[route.next];
            var ship = ShipOf(route);
            if (ship == null || route.waiting == null || route.stops.Count < 2 || stop.load == null || stop.least == 0 || !Carries(route.stops, route.next)) return null;
            var good = stop.load.Value;
            var aboard = Progress.UnitsOf(ship.cargo, good);
            // Più di così in stiva non entra: con la nave piena si parte comunque.
            var room = Math.Max(0, Math.Floor((Data.StatsFor(ship).hold - Progress.CargoUsed(ship.cargo)) / Data.Of(good).size));
            var need = Math.Min(stop.least, aboard + room);
            return aboard < need ? (good, aboard, need) : ((Good, double, double)?)null;
        }

        void Load(Route route, Ship ship)
        {
            var stop = route.stops[route.next];
            var port = portOf(stop.portId);
            if (stop.collect && route.next > 0) Collect(port, ship);
            if (stop.load == null || !Carries(route.stops, route.next)) return;
            var good = stop.load.Value;
            // Ciò che serve qui per il prossimo miglioramento non parte.
            var amount = Math.Min(Math.Floor(port.stock[good] - Materials.ReserveOf(port, good)), Math.Floor((Data.StatsFor(ship).hold - Progress.CargoUsed(ship.cargo)) / Data.Of(good).size));
            if (amount <= 0) return;
            port.stock[good] -= amount;
            ship.cargo[good] += amount;
        }

        /// <summary>
        /// Le rotte senza pericoli lavorano anche a gioco chiuso, senza muovere le navi
        /// sulla mappa. Le altre restano ferme: nessuno perde una nave mentre non gioca.
        /// </summary>
        public void AwayStep(double dt, Dictionary<Route, double> timers, List<Route> routes)
        {
            foreach (var route in routes)
            {
                var ship = ShipOf(route);
                if (ship == null || route.stops.Count < 2) continue;
                var plan = Plan(route);
                if (!plan.quiet) continue;
                timers.TryGetValue(route, out var left);
                timers[route] = left -= dt;
                if (left > 0) continue;
                // Una nave che aspettava il carico ha già scaricato.
                if (route.waiting == null) Unload(route, ship);
                Load(route, ship);
                ship.At = Berth(portOf(route.stops[route.next].portId), route);
                ship.path = new List<Pt>();
                ship.speed = 0;
                route.waiting = 0;
                if (Awaited(route) != null) continue;
                route.next = (route.next + 1) % route.stops.Count;
                route.waiting = null;
                timers[route] = plan.seconds / plan.legs.Count;
            }
        }

        /// <summary>Andata e ritorno tra due porti, con il carico che ha senso per ciò che producono.</summary>
        public List<Stop> Between(int fromId, int toId) => Itinerary.Trimmed(new List<Stop> { Itinerary.StopAt(portOf(fromId)), Itinerary.StopAt(portOf(toId)) }, portOf);

        /// <summary>Il giro di tutte le casse: l'oro arriva al porto centrale, e lì diventa del giocatore.</summary>
        public List<Stop> Collection(int centreId) =>
            Round(centreId, game.world.ports.Where(p => p.owner == Owner.Player && p.id != centreId)).Select(p => new Stop(p.id) { collect = true }).ToList();

        /// <summary>Un giro che porta una merce a tutti i porti del giocatore che la comprano e non la fanno.</summary>
        public List<Stop> Distribution(Good good, int fromId) =>
            Round(fromId, game.world.ports.Where(p => p.owner == Owner.Player && p.id != fromId && p.Buys(good) && !Itinerary.MakesHere(p).Contains(good)))
                .Select((p, i) => new Stop(p.id, i > 0 ? (Good?)null : good)).ToList();

        /// <summary>Dal porto di partenza si va ogni volta al più vicino non ancora visto.</summary>
        List<Port> Round(int startId, IEnumerable<Port> others)
        {
            var left = others.ToList();
            var round = new List<Port> { portOf(startId) };
            while (left.Count > 0)
            {
                var at = round[round.Count - 1].dock;
                var next = M.Least(left, p => M.Distance(p.dock, at));
                left.Remove(next);
                round.Add(next);
            }
            return round;
        }
    }
}
