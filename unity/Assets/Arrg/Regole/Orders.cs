using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Il prezzo di una costruzione o di un miglioramento.</summary>
    public sealed class Bill
    {
        public double cost;
        public List<(Good good, double need, double have)> materials = new List<(Good, double, double)>();
        /// <summary>I materiali ci sono tutti.</summary>
        public bool Ready => materials.TrueForAll(m => m.have >= m.need);
    }

    /// <summary>Chi si va a cercare: una nave, oppure chi abita un covo.</summary>
    public sealed class Quarry
    {
        public int? shipId, lairId;
        /// <summary>Ci si ferma appena lo si intravede, senza attaccare.</summary>
        public bool calm;
        /// <summary>La zona è stata raggiunta senza vederlo: si va dritti da lui.</summary>
        public bool closing;
    }

    public enum RefitProblem { None, Busy, Full, Gold }
    public enum PointsProblem { None, Invalid, Port, Gold, Hold }

    /// <summary>I comandi del giocatore, il negozio e gli aiuti per le prove.</summary>
    public sealed partial class Game
    {
        /// <summary>Quanti porti amici, i più vicini, fanno il prezzo delle riparazioni in mare.</summary>
        const int RepairPorts = 3;
        /// <summary>Chi va verso una nave senza attaccarla si ferma a questa parte della propria vista: lì la nebbia è già a metà.</summary>
        const double Glimpse = 0.8;
        /// <summary>Quanto resta indietro chi segue una nave.</summary>
        const double EscortGap = 13;

        public Ship Player => world.ShipBy(world.playerId);
        /// <summary>La nave del giocatore, anche mentre è affondata.</summary>
        public Ship Captain => Player ?? fallen;
        public List<Port> OwnPorts => world.ports.FindAll(p => p.owner == Owner.Player);

        /// <summary>Vero se il giocatore e un nemico ingaggiato, da lui o contro di lui, sono a tiro almeno in un senso.</summary>
        public bool InBattle
        {
            get
            {
                var player = Player;
                if (player == null || IsSafe(player)) return false;
                var range = Data.StatsFor(player).range;
                var sight = Data.VisionOf(player);
                foreach (var s in world.ships)
                {
                    if (s.owner != Owner.Enemy || s.id != player.targetId && s.targetId != player.id) continue;
                    var d = M.Distance(s, player);
                    var reach = Data.StatsFor(s).range;
                    if (d <= Math.Max(range, reach)) return true;
                    // L'ho scelto e lo vedo, oppure mi ha preso di mira lui e sono dove può arrivare.
                    if (d <= sight && (s.id == player.targetId && player.chasing || s.targetId == player.id && M.Distance(player, s.home) <= s.roam + reach)) return true;
                }
                return false;
            }
        }

        /// <summary>Le navi nemiche fuori vista restano nella nebbia, tranne quelle con cui si sta combattendo.</summary>
        public bool Sees(Ship ship)
        {
            if (ship.owner == Owner.Player) return true;
            var player = Player;
            return player != null && (player.targetId == ship.id || ship.targetId == player.id) || vision.Sees(ship);
        }

        /// <summary>
        /// Dove si trova adesso una nave nemica: il punto esatto (raggio 0) se qualcuno la vede,
        /// altrimenti una zona di mare che la contiene di sicuro, senza dire in che punto.
        /// </summary>
        public Circle Whereabouts(Ship ship)
        {
            // Le torri non si muovono: di un porto già visto si sa dove sono.
            if (Sees(ship) || ship.category == Category.Tower && vision.Knows(ship)) return new Circle(ship, 0);
            var lair = world.lairs.Find(l => l.shipId == ship.id);
            return lair != null && M.Distance(lair.At, ship) < lair.r ? new Circle(lair.x, lair.z, lair.r) : Vision.HidingArea(ship);
        }

        /// <summary>Nave propria che il giocatore sta seguendo.</summary>
        public int? escorting;
        public Quarry quarry;
        /// <summary>Dove porta la rotta di chi sta cercando qualcuno.</summary>
        Pt bound;

        /// <summary>Raggiunge un nemico cercato sulla mappa, anche se intanto si sposta, e lo attacca appena lo vede. Con `calm` si ferma dove lo intravede.</summary>
        public bool Hunt(int? shipId, int? lairId, bool calm = false)
        {
            var player = Player;
            if (player == null) return false;
            Disengage();
            escorting = null;
            player.dockPort = null;
            player.docked = false;
            player.path = new List<Pt>();
            player.repathLeft = 0;
            quarry = new Quarry { shipId = lairId == null ? shipId : null, lairId = lairId, calm = calm };
            bound = new Pt(double.PositiveInfinity, double.PositiveInfinity);
            Seek(0);
            return true;
        }

        void Seek(double dt)
        {
            if (quarry == null) return;
            var player = Player;
            if (player == null) { quarry = null; return; }
            var lair = quarry.lairId == null ? null : world.lairs.Find(l => l.id == quarry.lairId);
            var prey = world.ShipBy(quarry.lairId != null ? lair?.shipId : quarry.shipId);
            // Un covo vuoto si aspetta, una nave affondata no.
            if (prey == null && lair == null)
            {
                Disengage();
                world.events.Add(new GameEvent(EventType.Vanished));
                return;
            }
            var calm = quarry.calm;
            if (prey != null && vision.Sees(prey) && (!calm || M.Distance(player, prey) <= Data.VisionOf(player) * Glimpse))
            {
                if (calm) Disengage();
                else Attack(prey.id);
                world.events.Add(new GameEvent(EventType.Spotted) { shipId = prey.id, flag = calm });
                return;
            }
            player.repathLeft -= dt;
            if (player.repathLeft > 0) return;
            player.repathLeft = 0.5;
            var place = prey != null ? Whereabouts(prey) : new Circle(lair.x, lair.z, 0);
            // Dal centro della zona di solito lo si vede. Se un'isola non lascia arrivare fin lì, si va da lui.
            if (place.r > 0 && player.path.Count == 0 && M.Distance(bound, place) < 1) quarry.closing = true;
            var direct = quarry.closing && prey != null;
            Pt goal = direct ? prey.At : (Pt)place;
            if (M.Distance(bound, goal) < (!direct && place.r > 0 ? 1 : 4)) return;
            bound = goal;
            player.path = Course(player, goal);
        }

        /// <summary>Va in un punto. Un attacco in corso continua finché il bersaglio resta a tiro.</summary>
        public void SailTo(Pt to)
        {
            var player = Player;
            if (player == null) return;
            escorting = null;
            quarry = null;
            truce = null;
            player.chasing = false;
            player.dockPort = null;
            player.docked = false;
            player.path = Course(player, to);
        }

        /// <summary>La rotta con i punti scelti dal giocatore. Un ordine qualsiasi la sostituisce con un'altra, e i punti non contano più.</summary>
        List<Pt> plotted;
        /// <summary>I punti da cui passare, e quanti altri ne ha la rotta dopo ciascuno: così si sa quali sono già alle spalle.</summary>
        readonly List<(Pt at, int after)> marks = new List<(Pt, int)>();

        /// <summary>Vero se la rotta del giocatore si può far passare da altri punti: sta andando in un posto, non insegue e non scorta.</summary>
        public bool CanBend => Player is Ship ship && ship.path.Count > 0 && !ship.chasing && !ship.docked && escorting == null && quarry == null;
        /// <summary>I punti da cui il giocatore ha scelto di passare e che non ha ancora raggiunto.</summary>
        public List<Pt> Waypoints => CanBend && ReferenceEquals(Player.path, plotted) ? marks.Where(m => plotted.Count > m.after).Select(m => m.at).ToList() : new List<Pt>();

        /// <summary>Fa passare la rotta in corso da questi punti, nell'ordine. La meta resta quella, anche quando è un porto.</summary>
        public bool SetWaypoints(List<Pt> via)
        {
            if (!CanBend) return false;
            var player = Player;
            var towers = TowersFor(player);
            var goal = player.path[player.path.Count - 1];
            var path = new List<Pt>();
            var ends = new List<int>();
            foreach (var to in via.Append(goal))
            {
                path.AddRange(path.Count == 0 ? Course(player, to) : navigator.Find(path[path.Count - 1], to, towers));
                ends.Add(path.Count);
            }
            marks.Clear();
            // Un punto messo sulla terra diventa il mare più vicino.
            for (var i = 0; i < via.Count; i++) marks.Add((path[ends[i] - 1], path.Count - ends[i]));
            player.path = plotted = path;
            return true;
        }

        /// <summary>Le torri si aggirano, e una meta troppo vicina a una torre si sposta: altrimenti la nave le girerebbe attorno.</summary>
        List<Circle> TowersFor(Ship ship)
        {
            var room = Data.RadiusOf(ship) + Passing + 0.5;
            return world.ships.Where(s => s.category == Category.Tower).Select(s => new Circle(s, Data.RadiusOf(s) + room)).ToList();
        }

        /// <summary>La rotta di una nave: se è ormeggiata esce prima dritta, senza girarsi contro il pontile.</summary>
        List<Pt> Course(Ship ship, Pt to)
        {
            var towers = TowersFor(ship);
            var port = world.ports.Find(p => Quay.BesidePier(p, ship));
            Pt? first = null;
            if (port != null)
            {
                var side = Quay.FromPier(port, ship).side;
                first = Quay.ApproachTo(port, ship, side != 0 ? side : Quay.OpenSide(world.islands, port));
            }
            else
                foreach (var rock in towers)
                    if (M.Distance(rock, ship) < rock.r)
                    {
                        // Stretti tra una torre e la costa: si esce dal punto più comodo attorno alla torre.
                        first = Around(ship, rock, rock.r + 1, to, p => M.Distance(ship, p) < rock.r && M.Distance(navigator.NearestSea(p), p) < 0.1);
                        break;
                    }
            if (first == null) return navigator.Find(ship, to, towers);
            var path = navigator.Find(first.Value, to, towers);
            path.Insert(0, first.Value);
            return path;
        }

        /// <summary>Naviga in scia a una propria nave finché non riceve un altro ordine.</summary>
        public void Escort(int? shipId)
        {
            var player = Player;
            var lead = world.ShipBy(shipId);
            if (player == null) return;
            if (escorting != null) player.path = new List<Pt>();
            escorting = null;
            if (lead == null || lead == player || lead.owner != Owner.Player || lead.category == Category.Tower) return;
            SailTo(lead);
            escorting = lead.id;
            player.repathLeft = 0;
        }

        void FollowLead(double dt)
        {
            if (escorting == null) return;
            var player = Player;
            var lead = world.ShipBy(escorting);
            if (player == null || lead == null)
            {
                escorting = null;
                if (player != null) player.path = new List<Pt>();
                return;
            }
            player.repathLeft -= dt;
            if (player.repathLeft > 0) return;
            player.repathLeft = 0.25;
            var behind = navigator.NearestSea(new Pt(lead.x - M.Sin(lead.heading) * EscortGap, lead.z - M.Cos(lead.heading) * EscortGap));
            // Con la nave ferma basta esserle vicino, senza girarle intorno.
            player.path = lead.speed < 1 && M.Distance(player, lead) < EscortGap * 1.6 ? new List<Pt>() : Course(player, behind);
        }

        /// <summary>Il proprio porto a cui si attracca toccando il mare in quel punto. Sotto assalto lì si combatte.</summary>
        public Port BerthNear(Pt p) =>
            world.ports.Find(port => port.owner == Owner.Player && !(world.siege != null && world.siege.arrived && world.siege.portId == port.id) && M.Distance(port.dock, p) <= Data.Docking);

        public void DockAt(int portId)
        {
            var port = world.PortBy(portId);
            var player = Player;
            // Già ormeggiati qui: non serve uscire e rientrare.
            if (port == null || player == null || player.docked && player.dockPort == portId) return;
            SailTo(Quay.ApproachTo(port, player, Quay.OpenSide(world.islands, port)));
            player.dockPort = portId;
        }

        public void Attack(int targetId)
        {
            var player = Player;
            if (player == null || world.ShipBy(targetId)?.owner != Owner.Enemy) return;
            escorting = null;
            quarry = null;
            truce = null;
            if (player.targetId != targetId || !player.chasing) Release(player);
            player.pursuit = false;
            player.targetId = targetId;
            player.chasing = true;
            player.dockPort = null;
            player.docked = false;
            player.repathLeft = 0;
        }

        public void Disengage()
        {
            var player = Player;
            if (player == null) return;
            if (quarry != null || player.chasing) player.path = new List<Pt>();
            quarry = null;
            var left = player.chasing ? world.ShipBy(player.targetId) : null;
            if (left != null) (truce, retreats) = (left.id, 6);
            player.targetId = null;
            player.chasing = false;
            // Chi era affiancato va sganciato prima: altrimenti al passo dopo la rotta per allontanarsi verrebbe cancellata.
            Release(player);
            if (Data.Gentle && left != null && !IsSafe(player)) Withdraw(player, left);
        }

        /// <summary>Difensori ancora in piedi.</summary>
        public List<Ship> GuardsOf(int portId) => world.ships.FindAll(s => s.guards == portId);

        /// <summary>Il porto proprio più vicino. Quello da evitare vale solo se non ce n'è un altro.</summary>
        public Port NearestPort(Ship from = null, int? avoid = null)
        {
            from ??= Captain;
            var all = OwnPorts;
            var quiet = all.FindAll(p => p.id != avoid);
            var own = quiet.Count > 0 ? quiet : all;
            return from == null ? own[0] : M.Least(own, p => M.Distance(p.dock, from));
        }

        /// <summary>Il porto nemico rimasto senza difensori in cui si trova il giocatore: basta un tocco per prenderlo.</summary>
        public Port Prize
        {
            get
            {
                var player = Player;
                return player == null ? null : world.ports.Find(p => IsPrize(p) && M.Distance(player, p.dock) <= p.safeRadius);
            }
        }
        public bool IsPrize(Port port) => port.owner == Owner.Enemy && !world.ships.Exists(s => s.guards == port.id);

        static double LengthOf(Pt from, List<Pt> path)
        {
            var length = 0.0;
            foreach (var next in path) { length += M.Distance(from, next); from = next; }
            return length;
        }
        /// <summary>Secondi alla meta del giocatore con l'andatura di adesso, 0 se non ne ha una.</summary>
        public double Arrival
        {
            get
            {
                var player = Player;
                return player == null || player.path.Count == 0 ? 0 : LengthOf(player, player.path) / Data.StatsFor(player).speed;
            }
        }

        /// <summary>I porti del giocatore dal più vicino, con la strada da fare e il tempo che serve.</summary>
        public List<(int id, double length, double seconds)> Harbours()
        {
            var ship = Captain;
            if (ship == null) return new List<(int, double, double)>();
            var speed = Data.StatsFor(ship).speed;
            return OwnPorts.Select(port =>
            {
                var length = ship.docked && ship.dockPort == port.id ? 0 : LengthOf(ship, navigator.Find(ship, port.dock));
                return (port.id, length, length / speed);
            }).OrderBy(h => h.length).ToList();
        }

        public bool Conquer()
        {
            var player = Player;
            var port = Prize;
            if (port == null) return false;
            port.owner = Owner.Player;
            Seas.Start(port);
            // Dove il giocatore era Socio la gente lavora più volentieri.
            port.welcome = port.contact.friend ? Smuggling.Welcome : 1;
            port.contact = new Contact();
            port.stall = new Stall();
            GradeGoods();
            port.truceUntil = Sieges.TruceFrom(Now());
            // La cassa del nemico è il bottino, si ritira subito.
            var gold = Math.Floor(port.chestSize / 2);
            port.chest = 0;
            player.gold += gold;
            Book("conquiste", gold);
            world.respawns = world.respawns.FindAll(r => r.spawn.guards != port.id);
            world.events.Add(new GameEvent(EventType.Conquered) { port = port, portId = port.id });
            world.events.Add(new GameEvent(EventType.Collected) { gold = gold });
            world.tally.conquered++;
            SummonBoss(port.sea);
            GainXp(player, Progress.ConquestXp(port.defence.level));
            // Chi stava già andando verso il molo ora ci può attraccare.
            if (player.path.Count > 0 && !player.chasing && BerthNear(player.path[player.path.Count - 1]) == port) DockAt(port.id);
            return true;
        }

        // --- Negozio e crescita ---

        /// <summary>Il porto amico in cui il giocatore è attraccato: solo lì si compra.</summary>
        public Port Port
        {
            get
            {
                var player = Player;
                if (player == null || !player.docked) return null;
                var port = world.PortBy(player.dockPort);
                return port?.owner == Owner.Player ? port : null;
            }
        }

        bool Pay(double cost, string what, bool atSea = false)
        {
            var player = Player;
            if (player == null || !(atSea || Port != null) || player.gold < cost) return false;
            player.gold -= cost;
            Book(what, -cost);
            return true;
        }

        /// <summary>Compra e vende in un colpo solo, oppure non fa nulla.</summary>
        /// <param name="store">Ciò che si compra va nel magazzino del proprio porto invece che a bordo.</param>
        public bool Trade(Goods trade, bool store = false)
        {
            var player = Player;
            var port = Counter;
            store &= Port != null;
            if (player == null || port == null || !Progress.CanTrade(player, trade, port, store)) return false;
            player.gold -= Progress.TradeCost(trade, port);
            var sold = new Goods();
            foreach (var id in Data.AllGoods) sold[id] = Math.Min(0, trade[id]);
            var income = -Progress.TradeCost(sold, port);
            Book("vendite", income);
            Book("merci", -Progress.TradeCost(trade, port) - income);
            foreach (var id in Data.AllGoods)
                if (store && trade[id] > 0) (port.stock[id], port.stall.kept[id]) = (port.stock[id] + trade[id], port.stall.kept[id] + trade[id]);
                else player.cargo[id] = Math.Max(0, player.cargo[id] + trade[id]);
            if (!Market.Hostile(port)) port.shelf -= Math.Max(0, trade[Good.Ball]);
            var standing = Smuggling.StandingOf(port);
            Market.Note(trade, port);
            if (Market.Hostile(port) && Smuggling.StandingOf(port) != standing) world.events.Add(new GameEvent(EventType.Smuggled) { portId = port.id, text = Smuggling.StandingOf(port).name });
            return true;
        }

        /// <summary>Sposta merce tra la nave e il magazzino del porto: positivo carica, negativo scarica.</summary>
        public double MoveGoods(Good id, double amount)
        {
            var player = Player;
            var port = Port;
            if (player == null || port == null) return 0;
            var size = Data.Of(id).size;
            var space = Data.StatsFor(player).hold - Progress.CargoUsed(player.cargo);
            var moved = amount > 0
                ? Math.Max(0, Math.Min(amount, Math.Min(Math.Floor(space / size), Math.Floor(port.stock[id]))))
                : -Math.Max(0, Math.Min(-amount, Math.Min(Progress.UnitsOf(player.cargo, id), Math.Max(Math.Floor(Production.StoreSpace(port) / size), Materials.LackingOf(port, id)))));
            // Una razione già iniziata torna in magazzino per quello che è.
            var real = moved < 0 ? -Math.Min(-moved, player.cargo[id]) : moved;
            player.cargo[id] += real;
            port.stock[id] -= real;
            if (real > 0) port.stall.kept[id] = Math.Max(0, port.stall.kept[id] - real);
            return moved;
        }
        /// <summary>La merce comprata per il magazzino torna a disposizione dei mercantili.</summary>
        public bool Release(Good id)
        {
            if (Port == null || Port.stall.kept[id] == 0) return false;
            Port.stall.kept[id] = 0;
            return true;
        }

        /// <summary>Quanto lavora il passaggio successivo del porto in cui si è: il resto della materia prima si può spedire.</summary>
        public bool SetShare(double share)
        {
            var port = Port;
            if (port == null) return false;
            port.share = M.Clamp(share, 0, 1);
            return true;
        }

        /// <summary>Tela, oro e gioielli si chiedono solo quando i porti del giocatore sanno farli.</summary>
        List<Good> Far => Materials.FarGoods(world.ports);

        /// <summary>Il conto di una costruzione. I materiali si cercano nei magazzini indicati e, se si è in porto, a bordo.</summary>
        Bill BillFor(double cost, List<Material> materials, List<Port> stores, bool aboard)
        {
            var player = Player;
            return new Bill { cost = cost, materials = materials.Select(m => (m.good, m.amount, (player != null && aboard ? Progress.UnitsOf(player.cargo, m.good) : 0) + Materials.StoredIn(stores, m.good))).ToList() };
        }

        /// <summary>Ciò che si costruisce qui: servono sempre i materiali, e in oro si paga il lavoro.</summary>
        Bill Quote(double full, Need[] needs, int target)
        {
            var port = Port;
            return BillFor(M.Round(full * Data.Labour), Materials.For(needs, target, Far), port == null ? new List<Port>() : new List<Port> { port }, port != null);
        }
        public Bill GearQuote(GearId id) => Quote(Progress.GearCost(id, Captain.gear[(int)id], Port), Data.GearNeeds[(int)id], Captain.gear[(int)id] + 1);
        /// <summary>Una nave nuova: mercantile, vascello o bombarda.</summary>
        public Bill NewShipQuote(Category kind)
        {
            var full = Progress.ShipPrice(kind);
            var bill = Quote(full, Data.NewShipNeeds(kind), 1);
            // Il primo mercantile si può comprare: senza, chi non ha assi non saprebbe come farle arrivare.
            return kind == Category.Cargo && !bill.Ready && Traders == 0 ? new Bill { cost = full } : bill;
        }
        /// <summary>Il prossimo livello di una struttura. Da lontano contano solo i materiali già nel porto.</summary>
        public Bill WorksQuote(WorksId id, Port port) => BillFor(Materials.WorksGold(id, port), Materials.WorksMaterials(id, port), new List<Port> { port }, Port == port);
        /// <summary>Il prossimo livello di una nave della flotta: i materiali arrivano da tutti i porti del giocatore.</summary>
        public Bill ShipQuote(Ship ship)
        {
            var (gold, materials) = Materials.ShipBill(ship.category, ship.level, Far);
            return BillFor(gold, materials, OwnPorts, Port != null);
        }

        /// <summary>Paga e consuma i materiali, prima quelli dei magazzini.</summary>
        bool Settle(Bill bill, List<Port> stores, string what, bool atSea = false)
        {
            if (!bill.Ready || !Pay(bill.cost, what, atSea)) return false;
            var cargo = Player.cargo;
            foreach (var (good, need, _) in bill.materials) cargo[good] = Math.Max(0, cargo[good] - Materials.TakeFrom(stores, good, need));
            return true;
        }
        bool SettleHere(Bill bill, string what) => Port != null && Settle(bill, new List<Port> { Port }, what);

        /// <summary>Il prezzo per passare a un'altra lavorazione. Finché non se ne è costruita una si sceglie gratis.</summary>
        public double CraftCost(Port port) => port.Level(WorksId.Step) > 0 ? M.Round(Production.WorksCost(WorksId.Step, port.Level(WorksId.Step)) / 2) : 0;

        /// <summary>Sceglie la seconda lavorazione del porto in cui si è. Il livello resta, ma per un po' non si produce.</summary>
        public bool ChooseCraft(Good good)
        {
            var port = Port;
            var step = port == null ? null : Array.Find(port.crafts, c => c.to == good);
            if (step == null || port.step?.to == good || Data.Of(good).level > Player.level || !Pay(CraftCost(port), "porti")) return false;
            Seas.Learn(port, step);
            if (port.Level(WorksId.Step) > 0) port.refit = CraftRefit;
            GradeGoods();
            return true;
        }

        /// <summary>Quante palle un porto del giocatore tiene per sé. Si decide anche da lontano.</summary>
        public bool SetGoal(int portId, double goal)
        {
            var port = world.PortBy(portId);
            if (port?.owner != Owner.Player) return false;
            port.goal = Math.Max(0, M.Round(goal));
            return true;
        }
        /// <summary>Con cosa un porto del giocatore fa le palle di fortuna, null per non farne.</summary>
        public bool SetWorkshop(int portId, WorkshopId? workshop)
        {
            var port = world.PortBy(portId);
            if (port?.owner != Owner.Player) return false;
            port.workshop = workshop;
            return true;
        }

        public bool Upgrade(WorksId id)
        {
            var port = Port;
            if (port == null || id == WorksId.Step && port.step == null || Production.WorksLevel(id, port) > Player.level || Production.NeedsTower(id, port)) return false;
            if (!SettleHere(WorksQuote(id, port), "porti")) return false;
            port.levels[(int)id]++;
            GradeGoods();
            if (id != WorksId.Tower) return true;
            foreach (var tower in sieges.TowersOf(port))
                ChangeHull(tower, () =>
                {
                    tower.level = port.Level(WorksId.Tower);
                    tower.points = Data.PointsFor(Category.Tower, tower.level);
                });
            sieges.Raise(port);
            return true;
        }

        /// <summary>Una nave da trasporto per ogni porto conquistato.</summary>
        public int FleetLimit => world.ports.Count(p => p.owner == Owner.Player);
        public int Traders => world.routes.Count(r => fleet.ShipOf(r) != null) + world.laid.Count(l => l.ship.category == Category.Cargo);
        /// <summary>Chi può seguire il giocatore, più due navi per ogni porto.</summary>
        public int WarshipLimit => FollowLimit + FleetLimit * 2;

        /// <summary>Compra un mercantile. Sostituisce una nave persa in rotta, altrimenti aspetta ordini nel porto dove nasce.</summary>
        public Route BuyTrader()
        {
            var port = Port;
            var route = world.routes.Find(r => fleet.ShipOf(r) == null && LaidBy(r.shipId) == null);
            if (port == null || !port.shipyard || FleetLimit < 2 || Traders >= FleetLimit || !SettleHere(NewShipQuote(Category.Cargo), "flotta")) return null;
            var ship = AddHelper(Category.Cargo, 1, port.dock);
            if (route == null) world.routes.Add(route = new Route { id = world.nextId++, stops = new List<Stop> { new Stop(port.id) } });
            route.shipId = ship.id;
            route.waiting = null;
            route.losses = 0;
            route.level = 1;
            ship.At = fleet.Berth(port, route);
            return route;
        }

        /// <summary>Compra una nave da guerra. Segue il giocatore se c'è posto, altrimenti difende un porto.</summary>
        public Ship BuyWarship(Category category)
        {
            var port = Port;
            if (port == null || !port.shipyard || Warships >= WarshipLimit || !SettleHere(NewShipQuote(category), "flotta")) return null;
            var ship = AddHelper(category, 1, OffDock(port, 14, 14));
            if (!squadron.Assign(ship, new Post(PostKind.Follow, 0)) && !squadron.Assign(ship, new Post(PostKind.Guard, port.id))) squadron.Reassign(ship);
            return ship;
        }

        Ship Warship(int id) => squadron.Ships.Find(s => s.id == id);
        public bool Order(int shipId, Post post)
        {
            var ship = Warship(shipId);
            return ship != null && squadron.Assign(ship, post);
        }

        /// <summary>Un livello alla volta, ovunque si trovi la nave, e mai oltre il livello del giocatore.</summary>
        bool RaiseShip(Ship ship)
        {
            if (ship == null || Player == null || ship.level >= Player.level || !Settle(ShipQuote(ship), OwnPorts, "flotta", true)) return false;
            ChangeHull(ship, () =>
            {
                ship.level++;
                ship.points = Data.PointsFor(ship.category, ship.level);
            });
            return true;
        }
        public bool UpgradeTrader(int routeId)
        {
            var route = world.RouteBy(routeId);
            var ship = route == null ? null : fleet.ShipOf(route);
            if (!RaiseShip(ship)) return false;
            route.level = ship.level;
            return true;
        }
        public bool UpgradeWarship(int shipId) => RaiseShip(Warship(shipId));

        /// <summary>Un mercantile o una nave da guerra del giocatore, lontana da un combattimento.</summary>
        Ship IdleShip(int id)
        {
            var ship = world.ShipBy(id);
            if (ship == null || ship.owner != Owner.Player || ship.id == world.playerId || ship.category != Category.Cargo && !ship.IsWarship) return null;
            return ship.targetId == null && !world.ships.Exists(s => s.targetId == ship.id) ? ship : null;
        }

        /// <summary>Toglie una rotta. Chi la scortava va a difendere un porto.</summary>
        public void DropRoute(int routeId)
        {
            var mates = squadron.Mates(new Post(PostKind.Escort, routeId));
            world.routes = world.routes.FindAll(r => r.id != routeId);
            foreach (var ship in mates) squadron.Reassign(ship);
        }

        /// <summary>Ciò che è a bordo diventa oro del giocatore.</summary>
        void CashIn(Ship ship, Ship captain)
        {
            captain.gold += ship.gold + Progress.CargoWorth(ship.cargo);
            Book("navi vendute", ship.gold + Progress.CargoWorth(ship.cargo));
            ship.gold = 0;
            ship.cargo = new Goods();
        }

        /// <summary>Il porto del giocatore in cui una sua nave è ferma: un mercantile al molo, una nave da guerra nelle sue acque.</summary>
        public Port MooredAt(Ship ship)
        {
            var route = world.RouteOf(ship.id);
            if (route != null) {
                var port = route.waiting == null ? null : world.PortBy(route.stops[route.next].portId);
                return port?.owner == Owner.Player ? port : null;
            }
            return world.ports.Find(p => p.owner == Owner.Player && M.Distance(p.dock, ship) <= p.safeRadius);
        }

        /// <summary>Toglie un mercantile dalla sua rotta: va ad aspettare ordini nel porto più vicino.</summary>
        public Port Retire(int routeId)
        {
            var route = world.RouteBy(routeId);
            var ship = route == null ? null : fleet.ShipOf(route);
            if (ship == null) return null;
            var port = MooredAt(ship) ?? NearestPort(ship);
            foreach (var mate in squadron.Mates(new Post(PostKind.Escort, routeId))) squadron.Reassign(mate);
            // Senza rotta il cantiere non deve rimpiazzarlo.
            route.renew = false;
            route.next = 0;
            SetStops(routeId, new List<Stop> { new Stop(port.id) });
            return port;
        }

        /// <summary>Manda un mercantile nel porto più vicino, dove si vende appena attracca.</summary>
        public Port PutOnSale(int routeId)
        {
            var port = Retire(routeId);
            if (port != null) world.RouteBy(routeId).selling = true;
            return port;
        }

        /// <summary>Le navi in vendita che hanno attraccato.</summary>
        void SellArrived()
        {
            foreach (var route in world.routes.FindAll(r => r.selling))
            {
                if (fleet.ShipOf(route) == null) DropRoute(route.id);
                else if (route.waiting != null) SellShip(route.shipId);
            }
        }

        /// <summary>Vende una nave ferma in un porto, con ciò che porta, e con lei la sua rotta.</summary>
        public bool SellShip(int shipId)
        {
            var player = Player;
            var ship = IdleShip(shipId);
            var port = ship == null ? null : MooredAt(ship);
            if (port == null || player == null) return false;
            var before = player.gold;
            CashIn(ship, player);
            player.gold += Progress.ShipWorth(ship.category, ship.level);
            Book("navi vendute", Progress.ShipWorth(ship.category, ship.level));
            world.events.Add(new GameEvent(EventType.ShipSold) { gold = player.gold - before, portId = port.id });
            var route = world.RouteOf(shipId);
            if (escorting == shipId) Escort(null);
            world.Remove(s => s == ship);
            if (route != null) DropRoute(route.id);
            return true;
        }

        /// <summary>Perché una nave non può cambiare tipo.</summary>
        public RefitProblem CanRefit(int shipId, Category category)
        {
            var ship = IdleShip(shipId);
            if (ship == null || Player == null || ship.category == category) return RefitProblem.Busy;
            if (category == Category.Cargo && Traders >= FleetLimit) return RefitProblem.Full;
            if (ship.category == Category.Cargo && Warships >= WarshipLimit) return RefitProblem.Full;
            return Player.gold < Progress.RefitCost(category, ship.level) ? RefitProblem.Gold : RefitProblem.None;
        }

        /// <summary>Trasforma una nave in un altro tipo, allo stesso livello. Un mercantile lascia la sua rotta.</summary>
        public bool Refit(int shipId, Category category)
        {
            if (CanRefit(shipId, category) != RefitProblem.None) return false;
            var ship = world.ShipBy(shipId);
            var player = Player;
            player.gold -= Progress.RefitCost(category, ship.level);
            Book("flotta", -Progress.RefitCost(category, ship.level));
            var share = ship.hp / Data.StatsFor(ship).maxHp;
            CashIn(ship, player);
            var route = world.RouteOf(shipId);
            if (escorting == shipId) Escort(null);
            var wasWarship = ship.IsWarship;
            ship.category = category;
            ship.points = Data.PointsFor(category, ship.level);
            ship.path = new List<Pt>();
            ship.targetId = null;
            ship.chasing = false;
            ship.hp = Math.Max(1, Data.StatsFor(ship).maxHp * share);
            if (category == Category.Cargo)
            {
                ship.post = null;
                world.routes.Add(new Route { id = world.nextId++, shipId = shipId, level = ship.level, stops = new List<Stop> { new Stop(NearestPort(ship).id) } });
            }
            else if (!wasWarship)
            {
                if (route != null) DropRoute(route.id);
                if (!squadron.Assign(ship, new Post(PostKind.Follow, 0))) squadron.Reassign(ship);
            }
            return true;
        }

        /// <summary>Lo scatto del giocatore.</summary>
        public bool Dash() => Player != null && StartDash(Player);
        internal bool StartDash(Ship ship)
        {
            if (!(ship.id == world.playerId ? Knows(AbilityId.Dash) : Data.KnowsHow(ship, AbilityId.Dash)) || ship.dash > 0) return false;
            ship.dash = RestOf(ship);
            world.events.Add(new GameEvent(EventType.Dash) { shipId = ship.id });
            return true;
        }

        bool Owns(int portId) => world.PortBy(portId)?.owner == Owner.Player;

        /// <summary>Vero se con quel porto nemico si può fare contrabbando: basta averlo visto.</summary>
        public bool Smuggles(int portId)
        {
            var port = world.PortBy(portId);
            return port?.owner == Owner.Enemy && vision.Knows(port.dock);
        }

        /// <summary>Cambia le tappe di una rotta. La nave riparte dal punto più vicino. Con una tappa sola va lì e si ferma.</summary>
        public bool SetStops(int routeId, List<Stop> stops)
        {
            var route = world.RouteBy(routeId);
            if (route == null || !stops.TrueForAll(s => Owns(s.portId) || Smuggles(s.portId))) return false;
            stops = Itinerary.HomeFirst(stops, id => world.PortBy(id));
            if (stops == null) return false;
            for (var i = 0; i < stops.Count && stops.Count > 1; i++) if (stops[i].portId == stops[(i + 1) % stops.Count].portId) return false;
            route.stops = stops;
            // Con una rotta nuova la nave non è più in vendita.
            if (stops.Count > 1) route.selling = false;
            route.next %= stops.Count;
            route.waiting = null;
            var ship = fleet.ShipOf(route);
            if (ship != null) ship.path = new List<Pt>();
            return true;
        }

        /// <summary>Il livello dell'equipaggiamento non supera quello della nave.</summary>
        /// <summary>Le scaglie si trovano solo oltre il primo mare: fino ad allora la corazza aspetta. Chi l'ha già, o ha già le scaglie, la migliora.</summary>
        public bool GearLocked(GearId id) => Data.Gentle && id == GearId.Armour && Captain.gear[(int)id] == 0 && !world.seas.Exists(s => s.open && s.Number > 1) &&
            GearQuote(id).materials.Exists(m => m.good == Good.Scale && m.have < m.need);
        public bool BuyGear(GearId id)
        {
            var player = Player;
            if (player == null || GearLocked(id) || player.gear[(int)id] >= player.level || !SettleHere(GearQuote(id), "nave")) return false;
            FitGear(id);
            return true;
        }

        /// <summary>Monta un livello di equipaggiamento già pagato.</summary>
        internal void FitGear(GearId id)
        {
            var player = Player;
            if (player != null) ChangeHull(player, () => player.gear[(int)id]++);
        }

        /// <summary>Oro per punto vita dove si trova la nave: in un porto amico il suo prezzo, altrove quello di mare.</summary>
        public double RepairPrice
        {
            get
            {
                if (Port != null) return Progress.RepairAt(Port);
                var from = Captain;
                IEnumerable<Port> own = OwnPorts;
                if (from != null) own = own.OrderBy(p => M.Distance(p.dock, from));
                return Progress.SeaRepairPrice(own.Take(RepairPorts).ToList(), Data.Gentle && study.Level("carpentiere") > 0 ? 1 + study.Share("carpentiere") : 1.3);
            }
        }

        /// <summary>Ripara subito tutta la nave, in porto o in mare.</summary>
        public bool RepairNow()
        {
            var player = Player;
            if (player == null || !RepairsHere || !Pay(Progress.RepairCost(player, RepairPrice), "riparazioni", true)) return false;
            player.hp = Data.StatsFor(player).maxHp;
            return true;
        }

        /// <summary>Perché una distribuzione dei punti non si può confermare.</summary>
        public PointsProblem CheckPoints(StatPoints points)
        {
            var player = Player;
            if (player == null) return PointsProblem.Invalid;
            var limit = Progress.MaxPerStat(player.level);
            for (var i = 0; i < 3; i++) if (points[i] < 0 || points[i] > limit) return PointsProblem.Invalid;
            if (points.Spent > Progress.FreePoints(player) + player.points.Spent) return PointsProblem.Invalid;
            // Chi ha già la stiva oltre il limite può sempre distribuirli, se non la rimpicciolisce.
            var room = Data.StatsFor(player, points).hold;
            if (room < Progress.CargoUsed(player.cargo) && (!Data.Gentle || room < Data.StatsFor(player).hold)) return PointsProblem.Hold;
            if (!MovesPoints(points) || player.freeRespec) return PointsProblem.None;
            return Port == null ? PointsProblem.Port : player.gold < Progress.RespecCost(player.level) ? PointsProblem.Gold : PointsProblem.None;
        }

        /// <summary>Vero se toglie punti già assegnati: solo allora si paga.</summary>
        public bool MovesPoints(StatPoints points)
        {
            var player = Player;
            return player != null && (points.life < player.points.life || points.attack < player.points.attack || points.hold < player.points.hold);
        }

        public bool AssignPoints(StatPoints points)
        {
            var player = Player;
            if (player == null || CheckPoints(points) != PointsProblem.None) return false;
            if (MovesPoints(points))
            {
                if (player.freeRespec) player.freeRespec = false;
                else Pay(Progress.RespecCost(player.level), "nave");
            }
            ChangeHull(player, () => player.points = points);
            return true;
        }

        /// <summary>Se la vita massima cambia, la nave non guadagna né perde danni.</summary>
        static void ChangeHull(Ship ship, Action change)
        {
            var before = Data.StatsFor(ship).maxHp;
            change();
            var after = Data.StatsFor(ship).maxHp;
            ship.hp = Math.Max(1, Math.Min(after, ship.hp + after - before));
        }

        public void GainXp(Ship ship, double amount)
        {
            ship.xp += amount;
            world.events.Add(new GameEvent(EventType.Xp) { amount = amount });
            while (ship.xp >= Progress.XpToNext(ship.level))
            {
                ship.xp -= Progress.XpToNext(ship.level);
                ship.level++;
                if (ship.id == world.playerId) study.Reach(ship.level);
                world.events.Add(new GameEvent(EventType.LevelUp) { level = ship.level });
            }
        }

        /// <summary>Acque del giocatore: nessuno spara a lui e lui non spara a nessuno.</summary>
        internal bool InSafeWater(Ship ship) => ship.owner == Owner.Player && IsSafe(ship);
        public bool IsSafe(Pt p)
        {
            // Sotto assalto il porto non è più un rifugio.
            var taken = world.siege != null && world.siege.arrived ? world.siege.portId : 0;
            foreach (var port in world.ports) if (port.owner == Owner.Player && port.id != taken && M.Distance(port.dock, p) < port.safeRadius) return true;
            return false;
        }
        bool wasSafe = true;
        /// <summary>Il giocatore è in acque sicure.</summary>
        public bool Sheltered => wasSafe;

        /// <summary>In porto l'equipaggio scende a terra e non tocca le scorte di bordo.</summary>
        public bool CrewAshore
        {
            get
            {
                // Dopo una sconfitta si riparte fermi davanti al proprio porto, senza ormeggio.
                var player = Player;
                return player != null && (player.docked || InSafeWater(player) && player.path.Count == 0);
            }
        }

        void FeedCrew(double dt)
        {
            var player = Player;
            if (player == null) return;
            var safe = InSafeWater(player);
            if (safe != wasSafe) world.events.Add(new GameEvent(EventType.SafeWater) { flag = safe });
            wasSafe = safe;
            void Drift(double goal, double rate) => player.mood += M.Clamp(goal - player.mood, -rate * dt, rate * dt);
            if (CrewAshore)
            {
                if (safe) Drift(100, MoodInPort);
                return;
            }
            var cargo = player.cargo;
            if (!trials.supplies)
                foreach (var id in Data.Supplies)
                {
                    double Left() => id == Good.Food ? Progress.FoodOf(cargo) : cargo[id];
                    var had = Left();
                    var need = Progress.SupplyUse(player.level, id) * (id == Good.Food ? missions.Appetite : 1) * (player.boon?.meals ?? 1) * dt / 60;
                    if (id == Good.Food) Progress.Eat(cargo, need);
                    else cargo[id] = Math.Max(0, had - need);
                    if (had > 0 && Left() < 1e-9 && !(id == Good.Rum && cargo[Good.Ration] > 0)) world.events.Add(new GameEvent(EventType.RanOut) { good = id });
                }
            Drift(Progress.MoodGoal(cargo), MoodAtSea);
        }

        // --- Per le prove ---

        Trials trials;
        /// <summary>Una nave nemica messa lì apposta.</summary>
        public Ship TrialFoe(int level, Pt at) => AddShip(Owner.Enemy, new EnemySpawn(Category.Flagship, level, at.x, at.z, 20));
        /// <summary>Aiuti che valgono finché restano accesi.</summary>
        public void SetTrials(Trials value)
        {
            if (value.still && !trials.still && Player != null) stillHp = Player.hp;
            if (!value.goods) stillCargo = null;
            trials = value;
            // Spegnendo la stiva infinita il carico in più resta a bordo: si può solo alleggerire.
            if (Player != null) Player.boundless = value.hold;
        }

        void Help(double dt)
        {
            var player = Player;
            if (player == null) return;
            player.boundless = trials.hold;
            if (trials.still || trials.goods) Freeze(); else stillCargo = null;
            if (!trials.heal || trials.still) return;
            var maxHp = Data.StatsFor(player).maxHp;
            player.hp = Math.Min(maxHp, player.hp + maxHp * dt);
        }

        /// <summary>Studia il prossimo livello di una ricerca.</summary>
        public bool Learn(string id)
        {
            if (!(Captain is Ship ship) || !study.Learn(id, ship.level)) return false;
            captain = mate = trader = null;
            Empower();
            return true;
        }

        /// <summary>Porta la nave a un livello, con i punti già distribuiti e liberi da spostare.</summary>
        public bool SetLevel(int level)
        {
            var player = Player;
            if (player == null) return false;
            player.level = level;
            study.Reach(level);
            player.xp = 0;
            player.points = Data.PointsFor(player.category, level);
            player.freeRespec = true;
            for (var i = 0; i < player.gear.Length; i++) player.gear[i] = Math.Min(player.gear[i], level);
            player.hp = Data.StatsFor(player).maxHp;
            // Con una stiva più piccola il carico in più si perde.
            foreach (var id in Data.AllGoods.Reverse())
            {
                var extra = Progress.CargoUsed(player.cargo) - Data.StatsFor(player).hold;
                if (extra > 0) player.cargo[id] = Math.Max(0, Math.Ceiling(player.cargo[id]) - Math.Ceiling(extra / Data.Of(id).size));
            }
            var space = Math.Floor((Data.StatsFor(player).hold - Progress.CargoUsed(player.cargo)) / Data.Of(Good.Ball).size);
            player.cargo[Good.Ball] += Math.Max(0, Math.Min(space, Ammo.BallsFor(player, Ammo.Quota) - Ammo.In(player.cargo)));
            return true;
        }

        /// <summary>Sposta il sole. Mostri e luci seguono da soli.</summary>
        public void SetHour(double hour) => world.time = Monsters.AtHour(world.time, hour);

        /// <summary>Chiama un mostro nel covo in cui si trova il giocatore.</summary>
        public bool Call(Category category)
        {
            var lair = Player == null ? null : lairs.Around(Player);
            if (lair == null) return false;
            lairs.Call(lair, category);
            return true;
        }

        /// <summary>Porta subito il giocatore, con chi lo segue, nel mare libero più vicino a un punto.</summary>
        public bool Teleport(Pt to)
        {
            var player = Player;
            if (player == null) return false;
            var party = new List<Ship> { player };
            party.AddRange(world.ships.Where(s => s.post?.kind == PostKind.Follow));
            escorting = null;
            quarry = null;
            var others = world.ships.FindAll(s => !party.Contains(s));
            foreach (var ship in party)
            {
                bool Free(Pt p) => others.TrueForAll(o => M.Distance(o, p) > Data.RadiusOf(o) + Data.RadiusOf(ship) + 1);
                // Si cerca attorno, sempre più largo, finché c'è posto.
                var at = navigator.NearestSea(to);
                for (var i = 1; !Free(at) && i < 200; i++) at = navigator.NearestSea(new Pt(to.x + M.Sin(i * 2.4) * Math.Sqrt(i) * 4, to.z + M.Cos(i * 2.4) * Math.Sqrt(i) * 4));
                ship.At = at;
                ship.speed = 0;
                Halt(ship);
                others.Add(ship);
            }
            foreach (var ship in world.ships)
                if (ship.targetId == player.id && M.Distance(ship, player) > Data.StatsFor(ship).range * 2) { ship.targetId = null; ship.chasing = false; }
            return true;
        }

        /// <summary>Per prova: un porto saccheggiato subito, senza aspettare l'assalto.</summary>
        public bool Plundered(int portId)
        {
            var port = world.PortBy(portId);
            if (port == null || port.owner != Owner.Player) return false;
            Plunder(port);
            return true;
        }

        /// <summary>Per prova: il nemico si riprende subito un porto. Quello di partenza non si può perdere.</summary>
        public bool Surrender(int portId)
        {
            var port = world.PortBy(portId);
            if (port == null || port.owner != Owner.Player || Sieges.IsHome(port)) return false;
            if (world.siege?.portId == portId) world.siege = null;
            sieges.Raze(port);
            LosePort(port);
            return true;
        }
    }
}
