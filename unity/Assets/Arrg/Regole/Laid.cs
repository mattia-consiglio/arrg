using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Una nave della flotta abbattuta: aspetta in un porto che la si ripari, e fino ad allora non naviga e non combatte.</summary>
    public sealed class Laid
    {
        /// <summary>La nave com'era, con livello e compito. Il suo posto in acqua è quello in cui aspetta.</summary>
        public Ship ship;
        public int portId;
        /// <summary>A fine battaglia riemerge accanto al giocatore.</summary>
        public bool rises;
    }

    /// <summary>Perché una nave abbattuta non si può riparare adesso.</summary>
    public enum MendProblem { None, Far, Battle, Siege }

    public sealed partial class Game
    {
        /// <summary>Riparare costa un terzo dell'oro speso per la nave e un quarto dei suoi materiali.</summary>
        const double MendGold = 1 / 3.0, MendGoods = 1 / 4.0;
        /// <summary>Una nave da riparare si vende a metà del prezzo.</summary>
        public const double LaidShare = 0.5;

        public Laid LaidBy(int shipId) => world.laid.Find(l => l.ship.id == shipId);
        /// <summary>Le navi da guerra che si possiedono, anche quelle da riparare.</summary>
        public int Warships => squadron.Ships.Count + world.laid.Count(l => l.ship.IsWarship);

        /// <summary>Le navi da riparare di chi difende un porto.</summary>
        internal int LaidGuards(Port port, Category category) => world.laid.Count(l => l.ship.category == category && l.ship.post?.kind == PostKind.Guard && l.ship.post.id == port.id);

        /// <summary>Una nave della flotta con la vita a zero va nel porto più vicino, ad aspettare le riparazioni.</summary>
        internal void LayUp(Ship ship)
        {
            var port = NearestPort(ship, world.siege?.portId);
            if (world.siege != null && world.siege.portId == port.id) port = world.ports.Find(p => p.owner == Owner.Player && Sieges.IsHome(p)) ?? port;
            foreach (var id in Data.AllGoods) ship.cargo[id] = 0;
            ship.gold = 0;
            var route = world.RouteOf(ship.id);
            if (route != null)
            {
                route.selling = route.fleeing = false;
                route.waiting = null;
                route.fresh = new Goods();
                route.next = 0;
            }
            if (escorting == ship.id) Escort(null);
            Lay(ship, port);
            if (Player != null && ship.post?.kind == PostKind.Follow && study.Level("ritorno") > 0 && Random() < study.Share("ritorno")) world.laid[world.laid.Count - 1].rises = true;
        }

        void Lay(Ship ship, Port port)
        {
            ship.hp = 0;
            ship.speed = 0;
            ship.targetId = null;
            ship.chasing = false;
            ship.path = new List<Pt>();
            ship.At = LaidSpot(port);
            ship.heading = port.dockHeading + 1.2;
            world.laid.Add(new Laid { ship = ship, portId = port.id });
        }

        /// <summary>Un posto accanto al molo, sotto costa, dove chi entra non passa.</summary>
        Pt LaidSpot(Port port)
        {
            double x = M.Sin(port.dockHeading), z = M.Cos(port.dockHeading);
            Pt best = OffDock(port, 30, 0);
            var least = double.MaxValue;
            for (var side = 22; side <= 62; side += 8)
                foreach (var hand in new[] { 1, -1 })
                    for (var forward = -20; forward <= 20; forward += 5)
                    {
                        var at = new Pt(port.dock.x + x * forward + z * side * hand, port.dock.z + z * forward - x * side * hand);
                        var shore = Geo.ShoreDistance(world.islands, at);
                        if (shore < 9 || world.laid.Exists(l => M.Distance(l.ship, at) < 17) || sieges != null && sieges.TowersOf(port).Exists(t => M.Distance(t, at) < 14)) continue;
                        var score = Math.Abs(shore - 11) * 2 + side * 0.5;
                        if (score >= least) continue;
                        least = score;
                        best = at;
                    }
            return best;
        }

        /// <summary>Un porto perduto lascia andare le navi che ci aspettavano.</summary>
        void ClearLaid(Port port)
        {
            foreach (var laid in world.laid.FindAll(l => l.portId == port.id))
            {
                world.laid.Remove(laid);
                Lay(laid.ship, NearestPort(laid.ship, world.siege?.portId));
            }
        }

        /// <summary>Quanto costa rimettere in mare una nave abbattuta. I materiali arrivano da tutti i porti del giocatore e dalla sua stiva.</summary>
        public Bill MendQuote(Ship ship)
        {
            var (gold, materials) = MendCost(ship);
            return BillFor(gold, materials, OwnPorts, Port != null);
        }
        internal (double gold, List<Material> materials) MendCost(Ship ship) =>
            (M.Round(Progress.PaidFor(ship.category, ship.level) * MendGold),
                Materials.RebuildBill(ship.category, ship.level, Far).materials.Select(m => new Material(m.good, Math.Ceiling(m.amount * MendGoods))).ToList());

        public MendProblem CanMend(Ship ship) => Port == null ? MendProblem.Far : InBattle ? MendProblem.Battle : world.siege != null && ship.IsWarship ? MendProblem.Siege : MendProblem.None;

        /// <summary>Ripara una nave abbattuta: torna subito intera, al suo compito.</summary>
        public bool Mend(int shipId)
        {
            var laid = LaidBy(shipId);
            if (laid == null || CanMend(laid.ship) != MendProblem.None || !Settle(MendQuote(laid.ship), OwnPorts, "riparazioni")) return false;
            var route = world.RouteOf(shipId);
            if (route != null) route.losses = 0;
            else if (laid.ship.post?.kind == PostKind.Guard && world.PortBy(laid.ship.post.id) is Port guarded) guarded.garrison.losses = 0;
            Relaunch(laid);
            return true;
        }

        /// <summary>Ripara tutte quelle che si possono pagare, e dice quante.</summary>
        public int MendAll()
        {
            var done = 0;
            foreach (var laid in world.laid.OrderBy(l => MendCost(l.ship).gold).ToList()) if (Mend(laid.ship.id)) done++;
            return done;
        }

        /// <summary>Rimette in mare una nave riparata. Se il suo posto è stato preso difende il porto in cui si trova.</summary>
        internal void Relaunch(Laid laid)
        {
            var ship = laid.ship;
            var port = world.PortBy(laid.portId);
            world.laid.Remove(laid);
            world.ships.Add(ship);
            ship.hp = Data.StatsFor(ship).maxHp;
            ship.mood = 50;
            if (ship.category == Category.Cargo)
            {
                var route = world.RouteOf(ship.id);
                if (route == null) world.routes.Add(route = new Route { id = world.nextId++, shipId = ship.id, level = ship.level, stops = new List<Stop> { new Stop(port.id) } });
                route.next = 0;
                route.waiting = null;
                route.fleeing = false;
                return;
            }
            ship.cargo[Good.Ball] = Ammo.BallsFor(ship, Ammo.Outfit);
            var post = ship.post;
            ship.post = null;
            if (post != null && squadron.Assign(ship, post)) return;
            if (!squadron.Assign(ship, new Post(PostKind.Guard, port.id))) squadron.Reassign(ship);
        }

        /// <summary>Quanto si prende vendendo una nave da riparare.</summary>
        public static double LaidWorth(Ship ship) => M.Round(Progress.ShipWorth(ship.category, ship.level) * LaidShare);

        public bool SellLaid(int shipId)
        {
            var laid = LaidBy(shipId);
            var player = Player;
            if (laid == null || player == null) return false;
            player.gold += LaidWorth(laid.ship);
            Book("navi vendute", LaidWorth(laid.ship));
            world.events.Add(new GameEvent(EventType.ShipSold) { gold = LaidWorth(laid.ship), portId = laid.portId });
            world.laid.Remove(laid);
            var route = world.RouteOf(shipId);
            if (route != null) DropRoute(route.id);
            return true;
        }

        /// <summary>Per le prove: una nave in più, e tutta la flotta abbattuta.</summary>
        public Ship Enlist(Category category, int level)
        {
            var ship = AddHelper(category, level, new Pt(Player.x + 15 + 12 * squadron.Ships.Count, Player.z));
            if (category != Category.Cargo) ship.post = new Post(PostKind.Follow, 0);
            else world.routes.Add(new Route { id = world.nextId++, shipId = ship.id, level = level, stops = new List<Stop> { new Stop(NearestPort().id) } });
            return ship;
        }
        public void Wreck()
        {
            foreach (var ship in world.ships.FindAll(s => s.owner == Owner.Player && s.id != world.playerId && s.category != Category.Tower)) Sink(ship, false);
        }

        void Restore(SavedLaid old)
        {
            var port = world.PortBy(old.portId);
            if (port == null || port.owner != Owner.Player) port = NearestPort();
            var ship = AddHelper(old.category, old.level, port.dock);
            world.Remove(s => s == ship);
            ship.gear = (int[])old.gear.Clone();
            ship.cargo = new Goods();
            if (old.route >= 0 && old.route < world.routes.Count) world.routes[old.route].shipId = ship.id;
            if (old.post != null) ship.post = old.post.kind != PostKind.Escort ? old.post : old.post.id >= 0 && old.post.id < world.routes.Count ? new Post(PostKind.Escort, world.routes[old.post.id].id) : null;
            Lay(ship, port);
        }

        List<SavedLaid> LaidNow() => world.laid.Select(l => new SavedLaid
        {
            category = l.ship.category, level = l.ship.level, gear = (int[])l.ship.gear.Clone(), portId = l.portId, route = world.routes.FindIndex(r => r.shipId == l.ship.id),
            post = l.ship.post?.kind == PostKind.Escort ? new Post(PostKind.Escort, world.routes.FindIndex(r => r.id == l.ship.post.id)) : l.ship.post,
        }).ToList();
    }

    public sealed class SavedLaid
    {
        public Category category;
        public int level = 1, portId;
        public int[] gear = new int[4];
        /// <summary>Il posto della sua rotta nell'elenco, -1 se non ne ha.</summary>
        public int route = -1;
        public Post post;
    }
}
