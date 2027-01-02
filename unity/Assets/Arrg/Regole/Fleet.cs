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
        /// <summary>Secondi di navigazione di ogni tratto.</summary>
        public double[] times;
        /// <summary>Quanto si rischia in ogni tratto.</summary>
        public double[] risks;
        /// <summary>Non attraversa nessuna zona di caccia, e non tocca porti nemici.</summary>
        public bool quiet;
    }

    /// <summary>Un tratto percorso a gioco chiuso.</summary>
    public sealed class Passage
    {
        readonly List<Pt> path;
        readonly Pt from;
        readonly double speed;
        /// <summary>Secondi del tratto, quanti ne sono passati, e a quale la nave viene affondata.</summary>
        public readonly double total;
        public double gone, sinks = double.PositiveInfinity;

        const double Handling = 3.7;

        public Passage(Pt from, List<Pt> path, double speed)
        {
            (this.from, this.path, this.speed) = (from, new List<Pt>(path), Math.Max(0.5, speed));
            var at = from;
            var length = 0.0;
            foreach (var p in path) { length += M.Distance(at, p); at = p; }
            // Salpare, virare e accostare costa qualche secondo in più della strada: misurato a gioco aperto.
            total = length / this.speed + (length > 30 ? Handling : length / 30 * Handling);
            this.speed = total > 0 ? length / total : this.speed;
        }

        public void Place(Ship ship)
        {
            var left = gone * speed;
            var at = from;
            for (var i = 0; i < path.Count; i++)
            {
                var d = M.Distance(at, path[i]);
                if (left < d)
                {
                    ship.At = new Pt(at.x + (path[i].x - at.x) * left / d, at.z + (path[i].z - at.z) * left / d);
                    ship.heading = M.HeadingTo(at, path[i]);
                    ship.speed = speed;
                    ship.path = path.GetRange(i, path.Count - i);
                    return;
                }
                left -= d;
                at = path[i];
            }
            ship.At = at;
            ship.path = new List<Pt>();
        }
    }

    /// <summary>Le navi del giocatore che lavorano da sole.</summary>
    public sealed class Fleet
    {
        /// <summary>Soste: il minimo per scaricare e il massimo ad aspettare che ci sia merce.</summary>
        const double MinStop = 4, MaxStop = 20;
        const double Repair = 0.02;
        /// <summary>Quanti incontri previsti finiscono con la nave affondata: di solito il mercantile scappa. Misurato a gioco aperto.</summary>
        const double Fatal = 0.05;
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
            // I mostri del primo mare lasciano passare i mercantili.
            foreach (var l in lairs) if (!Data.Gentle || l.sea != 1) dangers.Add(new Danger { zone = new Circle(l.x, l.z, l.r), level = l.level, lair = true });
        }

        public Ship ShipOf(Route route) => game.world.ShipBy(route.shipId);

        /// <summary>Vale anche per la copia di una rotta, con cui si prova un giro prima di sceglierlo.</summary>
        int PlaceOf(Route route) => game.world.routes.FindIndex(r => r.id == route.id);

        /// <summary>Ogni rotta ha un posto suo, di lato al molo che resta libero per il giocatore.</summary>
        public Pt Berth(Port port, Route route)
        {
            var place = Math.Max(0, PlaceOf(route));
            return game.navigator.NearestSea(port.owner == Owner.Enemy ? Quay.CoveBerth(game.world.islands, port, place) : Quay.TraderBerth(game.world.islands, port, place));
        }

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
                key.Append(s.portId).Append(',').Append((int)s.deliver).Append(',').Append(s.load == null ? -1 : (int)s.load).Append(s.collect ? "c" : "").Append(s.dark ? "d" : "").Append(portOf(s.portId).owner == Owner.Enemy ? "e" : "").Append(s.dose.ToString("R"));
                foreach (var p in s.via) key.Append(' ').Append(p.x.ToString("R")).Append(' ').Append(p.z.ToString("R"));
                key.Append(';');
            }
            if (ship != null) key.Append(ship.level).Append(',').Append(ship.points.life).Append(',').Append(ship.points.attack).Append(',').Append(ship.points.hold);
            return key.Append('|').Append(owned).Append('|').Append(PlaceOf(route)).Append('|').Append(escorts).Append('|').Append(game.Mist).Append('|').Append(ship?.boon?.wind ?? 1).ToString();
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
            var light = ship != null ? Data.StatsFor(ship.category, ship.level, ship.points, ship.gear, ship.mood, boon: ship.boon).speed : Data.StatsFor(Category.Cargo, level, default).speed;
            var stops = route.stops;
            var berths = stops.Select(s => Berth(portOf(s.portId), route)).ToList();
            var legs = stops.Select((stop, i) => Chain(berths[i], stop.via.Append(berths[(i + 1) % berths.Count]))).ToList();
            var trips = Itinerary.TripsOf(stops, portOf);
            bool Loaded(int leg) => trips.Any(t => t.from < t.to ? t.from <= leg && leg < t.to : leg >= t.from || leg < t.to);
            var exposure = 0.0;
            var times = new double[legs.Count];
            var risks = new double[legs.Count];
            var guarded = M.Pow(Escorted, escorts);
            for (var i = 0; i < legs.Count; i++)
            {
                var gold = false;
                for (var k = 1; k <= i; k++) gold |= stops[k].collect;
                var speed = light * Data.UnderLoad(Loaded(i) ? 1 : 0) * (Loaded(i) ? 1 : ship?.boon?.wind ?? 1);
                var at = berths[i];
                foreach (var to in legs[i])
                {
                    var d = M.Distance(at, to);
                    times[i] += d / speed;
                    var steps = (int)Math.Max(1, Math.Ceiling(d / 3));
                    for (var k = 0; k < steps; k++)
                    {
                        var t = (k + 0.5) / steps;
                        var p = new Pt(at.x + (to.x - at.x) * t, at.z + (to.z - at.z) * t);
                        if (game.IsSafe(p)) continue;
                        foreach (var danger in dangers)
                            if (M.Distance(p, danger.zone) < danger.zone.r)
                                exposure += Monsters.HuntRate(danger.level, level) * (gold && !danger.lair ? Lure : 1) * guarded * (1 - game.Mist) * d / steps / speed;
                    }
                    at = to;
                }
                risks[i] = exposure - risks.Take(i).Sum();
            }
            route.planKey = key;
            return route.plan = new RoutePlan
            {
                legs = legs, times = times, risks = risks, seconds = Lasting(stops, times), chance = Math.Min(0.99, M.Exp(-exposure)),
                quiet = exposure == 0 && !stops.Exists(s => portOf(s.portId).owner == Owner.Enemy),
            };
        }

        /// <summary>Durata di un giro. Chi fa contrabbando a volte aspetta prima di partire: si fa la media di qualche giorno.</summary>
        double Lasting(List<Stop> stops, double[] times)
        {
            const int rounds = 6;
            var visits = new double?[stops.Count];
            double t = 0, first = 0;
            for (var round = 0; round <= rounds; round++)
            {
                if (round == 1) first = t;
                for (var i = 0; i < times.Length; i++)
                {
                    var next = (i + 1) % stops.Count;
                    var last = visits[next];
                    t += MinStop;
                    t += Patience(stops, i, t, times[i], last == null ? 0 : last.Value + Smuggling.DoseOf(stops[next]) * Smuggling.Renewal - t) + times[i];
                    visits[next] = t;
                }
            }
            return (t - first) / rounds;
        }

        /// <summary>
        /// Quanto aspettare alla tappa `i` prima di andare in un porto nemico: che sia di nuovo rifornito, tra `restock`
        /// secondi, e che ci si arrivi col buio se così è stato chiesto. Tornare prima vorrebbe dire rischiare per niente.
        /// </summary>
        double Patience(List<Stop> stops, int i, double time, double travel, double restock)
        {
            var next = stops[(i + 1) % stops.Count];
            var goal = portOf(next.portId);
            // Fermarsi ad aspettare in un porto nemico sarebbe peggio.
            if (goal.owner != Owner.Enemy || portOf(stops[i].portId).owner == Owner.Enemy) return 0;
            var ready = Math.Max(0, restock - travel);
            return next.dark && Seas.In(game.world, goal.dock).Rule != SeaRule.Night ? ready + Smuggling.UntilDark(time + ready, travel) : ready;
        }

        /// <summary>Secondi che una nave in un porto del giocatore aspetta ancora prima di andare da un nemico, 0 se non aspetta.</summary>
        public double Lingers(Route route)
        {
            var stops = route.stops;
            if (route.waiting == null || stops.Count < 2 || ShipOf(route) == null) return 0;
            var goal = portOf(stops[(route.next + 1) % stops.Count].portId);
            if (goal.owner != Owner.Enemy) return 0;
            return Patience(stops, route.next, game.world.time, Plan(route).times[route.next], Smuggling.NoticeOf(goal) * Smuggling.Renewal);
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
                var held = !game.away && Held(route, ship, dt);
                if (M.Distance(ship, Berth(port, route)) < (held ? 3 * Crowded : ship.path.Count > 0 ? Berthed : Crowded))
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
            if (port.owner == Owner.Enemy)
            {
                // Lo scambio si fa appena arrivati: poi si va via senza dare nell'occhio.
                if (route.waiting >= MinStop) Depart(route, ship);
                return;
            }
            var stats = Data.StatsFor(ship);
            ship.hp = Math.Min(stats.maxHp, ship.hp + stats.maxHp * Repair * dt);
            if (route.stops.Count < 2) return;
            Load(route, ship);
            if (route.waiting < MinStop || ship.hp < stats.maxHp || Awaited(route) != null || Lingers(route) > 0) return;
            if (stop.load != null && stop.least == 0 && route.waiting < MaxStop && Progress.CargoUsed(ship.cargo) < stats.hold / 2 && Progress.UnitsOf(ship.cargo, stop.load.Value) < Cap(route.stops, route.next)) return;
            Depart(route, ship);
        }

        /// <summary>
        /// Una nave ferma in mezzo al mare non deve restarci: prima cerca un'altra strada attorno a chi la blocca, poi si stacca dalla costa.
        /// Vero se nemmeno così si è mossa: allora vicino al porto vale come arrivata, e altrove riprende poco più avanti.
        /// </summary>
        bool Held(Route route, Ship ship, double dt)
        {
            if (M.Distance(ship, route.mark) > 3) { (route.mark, route.idle) = (ship, 0); return false; }
            route.idle += dt;
            if (route.idle < 5) return false;
            route.idle = 0;
            if (M.Distance(ship, route.stuck) > 12) (route.stuck, route.tries) = (ship, 0);
            var goal = Berth(portOf(route.stops[route.next].portId), route);
            var room = Data.RadiusOf(ship) + (route.tries == 0 ? 4 : 9);
            var rocks = game.world.ships.Where(o => o != ship && o.speed < 2 && M.Distance(o, ship) < 60 && M.Distance(o, goal) > Data.RadiusOf(o) + room).Select(o => new Circle(o, Data.RadiusOf(o) + room)).ToList();
            if (++route.tries > 1) ship.At = game.navigator.NearestSea(ship);
            ship.path = game.navigator.Find(ship, goal, rocks);
            if (route.tries < 4) return false;
            route.tries = 0;
            if (M.Distance(ship, goal) < 3 * Crowded) return true;
            var ahead = ship.path[0];
            var part = Math.Min(1, 25 / Math.Max(1, M.Distance(ship, ahead)));
            ship.At = game.navigator.NearestSea(new Pt(ship.x + (ahead.x - ship.x) * part, ship.z + (ahead.z - ship.z) * part));
            return false;
        }

        void Depart(Route route, Ship ship)
        {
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
            if (port.owner == Owner.Enemy) { Smuggle(route, ship, port); return; }
            double gold = 0, chests = 0;
            bool? doubles = null;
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
                var amount = fate == Fate.Stock ? 0 : fate == Fate.Sell ? Math.Ceiling(left / Itinerary.SalesFrom(stops, next, id, portOf)) : Math.Min(left, Math.Floor(Production.RoomFor(port, id)));
                ship.cargo[id] = Math.Max(0, ship.cargo[id] - amount);
                if (fate == Fate.Sell) gold += amount * Progress.SellPrice(id, port);
                else port.stock[id] += amount;
                // Solo ciò che viene da dove si produce può raddoppiare, e mai più di quanto quel porto ne ha fatto dall'ultima volta.
                var fresh = Math.Min(route.fresh[id], kept + amount);
                route.fresh[id] -= fresh;
                var maker = fresh >= 1 ? MakerOf(stops, next, id) : null;
                if (maker == null || !(doubles ??= game.Doubles)) continue;
                var more = Math.Floor(Math.Min(fresh, maker.made[id]) + 1e-9);
                if (fate != Fate.Sell) more = Math.Min(more, Math.Floor(Production.RoomFor(port, id)));
                if (more < 1) continue;
                maker.made[id] = 0;
                if (fate == Fate.Sell) gold += more * Progress.SellPrice(id, port);
                else port.stock[id] += more;
                game.world.events.Add(new GameEvent(EventType.Doubled) { portId = port.id, good = id, amount = more, flag = fate == Fate.Sell });
            }
            gold = Math.Floor(gold);
            if (gold == 0) return;
            route.earned += gold;
            var captain = game.Captain;
            if (captain != null) { captain.gold += gold; game.Book("casse", Math.Min(chests, gold)); game.Book("rotte", Math.Max(0, gold - chests)); }
            game.world.events.Add(new GameEvent(EventType.Sold) { gold = gold, flag = chests > gold / 2, portId = port.id, at = ship });
        }

        /// <summary>L'ultima tappa prima di questa dove quella merce è stata caricata ed è prodotta, null se non c'è.</summary>
        Port MakerOf(List<Stop> stops, int at, Good id)
        {
            for (var k = 1; k <= stops.Count; k++)
            {
                var stop = stops[(at - k + stops.Count) % stops.Count];
                var port = portOf(stop.portId);
                if (stop.load == id && port.owner == Owner.Player && Itinerary.MakesHere(port).Contains(id)) return port;
            }
            return null;
        }

        /// <summary>Uno scambio di nascosto in un porto nemico: si vende, si compra, e si spera che nessuno se ne accorga.</summary>
        void Smuggle(Route route, Ship ship, Port port)
        {
            var world = game.world;
            var stops = route.stops;
            var next = route.next;
            var stop = stops[next];
            var dose = Smuggling.DoseOf(stop);
            var contact = port.contact;
            var captain = game.Captain;
            var earned = 0.0;
            foreach (var id in Data.AllGoods)
            {
                var units = Progress.UnitsOf(ship.cargo, id);
                if (units == 0 || Itinerary.FateAt(stops, next, id, portOf) != Fate.Sell) continue;
                var amount = Math.Min(Math.Ceiling(units / Itinerary.SalesFrom(stops, next, id, portOf)), Smuggling.RoomAt(port, contact.sold, dose, id));
                ship.cargo[id] = Math.Max(0, ship.cargo[id] - amount);
                contact.sold += amount * Data.Of(id).size;
                earned += amount * Smuggling.PriceOf(id, port);
            }
            earned = Math.Floor(earned);
            double paid = 0, bought = 0;
            var good = stop.load ?? Good.Food;
            if (stop.load != null && Smuggling.OffersOf(port).Contains(good) && Carries(stops, next))
            {
                var purse = Math.Floor(captain?.gold ?? 0);
                var price = Smuggling.CostOf(good, port);
                var space = Math.Floor((Data.StatsFor(ship).hold - Progress.CargoUsed(ship.cargo)) / Data.Of(good).size);
                var amount = Math.Min(space, Math.Min(Smuggling.RoomAt(port, contact.bought, dose, good), Math.Floor(purse / price)));
                if (amount > 0)
                {
                    paid = Math.Min(purse, Math.Ceiling(amount * price));
                    bought = amount;
                    contact.bought += amount * Data.Of(good).size;
                    ship.cargo[good] += amount;
                }
            }
            // Una nave che non ha trattato niente è solo di passaggio.
            if (bought == 0 && earned == 0) return;
            if (captain != null) { captain.gold -= paid; game.Book("merci delle rotte", -paid); }
            if (game.Random() < Smuggling.RiskOf(Smuggling.NoticeOf(port), Seas.NightIn(world.time, Seas.In(world, port.dock).Rule)))
            {
                var lost = Progress.CargoUsed(ship.cargo);
                ship.cargo = new Goods();
                route.earned -= paid;
                Smuggling.Shame(contact);
                world.events.Add(new GameEvent(EventType.Caught) { portId = port.id, shipId = ship.id, lost = lost, paid = paid, flag = game.Chase(port, ship) });
                // Via subito: finita la fuga riprende dalla tappa dopo, non torna da chi l'ha scoperto.
                Depart(route, ship);
                return;
            }
            if (captain != null) { captain.gold += earned; game.Book("rotte", earned); }
            route.earned += earned - paid;
            var before = Smuggling.StandingOf(port);
            Smuggling.Reward(contact);
            var after = Smuggling.StandingOf(port);
            world.events.Add(new GameEvent(EventType.Smuggled) { portId = port.id, good = good, amount = bought, paid = paid, gold = earned, text = after == before ? null : after.name, at = ship });
        }

        /// <summary>Quanta merce ha senso caricare a una tappa: un porto nemico ne prende poca, e quella in più rischierebbe per niente.</summary>
        public double Cap(List<Stop> stops, int i)
        {
            if (stops[i].load == null) return double.PositiveInfinity;
            var size = Data.Of(stops[i].load.Value).size;
            var sum = 0.0;
            foreach (var trip in Itinerary.TripsOf(stops, portOf))
            {
                if (trip.from != i) continue;
                var port = portOf(stops[trip.to].portId);
                if (port.owner != Owner.Enemy) return double.PositiveInfinity;
                sum += Math.Floor(Smuggling.LimitOf(port) * Smuggling.DoseOf(stops[trip.to]) / size + 1e-6);
            }
            return sum;
        }

        /// <summary>Vero se la merce che si carica a quella tappa interessa a qualcuno: altrimenti resterebbe in stiva per sempre.</summary>
        bool Carries(List<Stop> stops, int i) => stops[i].load != null && Itinerary.TripsOf(stops, portOf).Exists(t => t.from == i);

        /// <summary>Il carico minimo che una nave ferma sta aspettando, null se può ripartire.</summary>
        public (Good good, double aboard, double need)? Awaited(Route route)
        {
            var stop = route.stops[route.next];
            var ship = ShipOf(route);
            if (ship == null || route.waiting == null || route.stops.Count < 2 || stop.load == null || stop.least == 0 || portOf(stop.portId).owner == Owner.Enemy || !Carries(route.stops, route.next)) return null;
            var good = stop.load.Value;
            var aboard = Progress.UnitsOf(ship.cargo, good);
            // Più di così in stiva non entra: con la nave piena si parte comunque.
            var room = Math.Max(0, RoomFor(route, ship, good));
            var need = Math.Min(Math.Min(stop.least, aboard + room), Cap(route.stops, route.next));
            return aboard < need ? (good, aboard, need) : ((Good, double, double)?)null;
        }

        /// <summary>Quanto si può ancora caricare di una merce. Di palle solo quante ne mancano alle tappe dopo, o la stiva resterebbe sempre piena.</summary>
        double RoomFor(Route route, Ship ship, Good good)
        {
            var space = Math.Floor((Data.StatsFor(ship).hold - Progress.CargoUsed(ship.cargo)) / Data.Of(good).size);
            if (!Ammo.Is(good)) return space;
            var lacking = 0.0;
            foreach (var trip in Itinerary.TripsOf(route.stops, portOf))
            {
                if (trip.from != route.next) continue;
                if (trip.fate != Fate.Stock) return space;
                lacking += Materials.LackingOf(portOf(route.stops[trip.to].portId), good);
            }
            return Math.Min(space, lacking - ship.cargo[good]);
        }

        void Load(Route route, Ship ship)
        {
            var stop = route.stops[route.next];
            var port = portOf(stop.portId);
            if (stop.collect && route.next > 0) Collect(port, ship);
            if (stop.load == null || !Carries(route.stops, route.next)) return;
            var good = stop.load.Value;
            // Ciò che serve qui per il prossimo miglioramento non parte.
            var amount = Math.Min(Cap(route.stops, route.next) - Progress.UnitsOf(ship.cargo, good), Math.Min(Math.Floor(port.stock[good] - Materials.ReserveOf(port, good)), RoomFor(route, ship, good)));
            if (amount <= 0) return;
            port.stock[good] -= amount;
            ship.cargo[good] += amount;
            if (Data.Gentle && Itinerary.MakesHere(port).Contains(good)) route.fresh[good] += amount;
        }

        /// <summary>
        /// I mercantili a gioco chiuso: gli stessi giri, le stesse soste e gli stessi scambi, senza muovere le navi un metro alla volta.
        /// Chi attraversa una zona di caccia rischia quanto dice il suo piano. Senza `risky` partono solo le rotte tranquille.
        /// </summary>
        public void AwayStep(double dt, Dictionary<Route, Passage> trips, List<Route> routes, bool risky, Absence report)
        {
            foreach (var route in routes)
            {
                var ship = ShipOf(route);
                if (ship == null) { trips.Remove(route); continue; }
                if (route.stops.Count < 2 || !risky && !Plan(route).quiet) continue;
                route.fleeing = false;
                if (route.waiting == null)
                {
                    if (!trips.TryGetValue(route, out var trip))
                    {
                        if (ship.path.Count == 0) Resume(route, ship);
                        trips[route] = trip = new Passage(ship, ship.path, Data.StatsFor(ship).speed);
                        // Il pericolo del tratto vale per la parte che manca.
                        var leg = (route.next + route.stops.Count - 1) % route.stops.Count;
                        var plan = Plan(route);
                        var risk = Fatal * plan.risks[leg] * Math.Min(1, trip.total / Math.Max(1, plan.times[leg]));
                        if (risk > 0 && game.Random() > M.Exp(-risk)) trip.sinks = trip.total * game.Random();
                    }
                    trip.gone += dt;
                    if (trip.gone >= trip.sinks)
                    {
                        trips.Remove(route);
                        game.world.Remove(s => s == ship);
                        game.yard.Mourn(ship);
                        game.WashBack(ship);
                        if (Data.Gentle) game.LayUp(ship);
                        report.lost++;
                        continue;
                    }
                    if (trip.gone < trip.total) continue;
                    trips.Remove(route);
                    ship.At = Berth(portOf(route.stops[route.next].portId), route);
                    ship.path = new List<Pt>();
                    ship.speed = 0;
                }
                Guide(route, ship, dt);
            }
        }

        /// <summary>Alla fine ogni mercantile in viaggio sta nel punto della rotta a cui era arrivato.</summary>
        public void Settle(Dictionary<Route, Passage> trips)
        {
            foreach (var pair in trips)
            {
                var ship = ShipOf(pair.Key);
                if (ship == null) continue;
                var from = ship.At;
                pair.Value.Place(ship);
                foreach (var mate in game.squadron.Mates(new Post(PostKind.Escort, pair.Key.id)))
                    mate.At = game.navigator.NearestSea(new Pt(mate.x + ship.x - from.x, mate.z + ship.z - from.z));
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
