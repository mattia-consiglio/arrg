using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Le torri del giocatore e gli assalti nemici ai suoi porti. Succede tutto solo mentre si gioca.</summary>
    public sealed class Sieges
    {
        /// <summary>Ore vere in cui un porto appena conquistato non può essere attaccato.</summary>
        public const double TruceHours = 12;
        public static double TruceFrom(double now) => now + TruceHours * 3_600_000;
        /// <summary>Secondi di gioco tra un assalto e il successivo, almeno e in più a caso.</summary>
        const double RaidEvery = 540, RaidMore = 420;
        /// <summary>Da quanto lontano arrivano gli assalitori.</summary>
        const double RaidFrom = 230;
        /// <summary>Dopo questo tempo rinunciano.</summary>
        const double RaidPatience = 300;
        /// <summary>Parte di ogni merce che un assalto riuscito porta via, e secondi in cui il porto poi non produce.</summary>
        public const double PlunderShare = 0.25, PlunderHalt = 300;
        /// <summary>Secondi al molo, senza difese, per saccheggiare il porto.</summary>
        public const double SeizeSeconds = 25;
        /// <summary>Una torre distrutta si ricostruisce da sola dopo l'assalto.</summary>
        const double Rebuild = 90;
        /// <summary>Fin dove una nave del giocatore impedisce lo sbarco.</summary>
        const double Guarded = 45;
        static readonly Category[] raiderKinds = { Category.Bomb, Category.Ward, Category.Flagship };

        readonly Game game;
        readonly Dictionary<int, double> rebuild = new Dictionary<int, double>();
        double raidLeft;

        public Sieges(Game game)
        {
            this.game = game;
            raidLeft = Pause();
            foreach (var port in game.world.ports) if (port.owner == Owner.Player) Raise(port);
        }

        double Pause() => RaidEvery + game.Random() * RaidMore;
        public List<Ship> TowersOf(Port port) => game.world.ships.FindAll(s => s.category == Category.Tower && s.guards == port.id && s.owner == Owner.Player);
        List<Ship> Raiders() => game.world.ships.FindAll(s => s.raids != null);

        /// <summary>Costruisce le torri che mancano.</summary>
        public void Raise(Port port)
        {
            var level = port.Level(WorksId.Tower);
            if (level == 0) return;
            var standing = TowersOf(port);
            foreach (var home in game.TowerSpots(port))
                if (!standing.Exists(tower => M.Distance(tower, home) < 4))
                    game.AddShip(Owner.Player, new EnemySpawn(Category.Tower, level, home.x, home.z, 0) { guards = port.id });
            rebuild.Remove(port.id);
        }

        /// <summary>Toglie le torri del giocatore da un porto che ha perso.</summary>
        public void Raze(Port port)
        {
            var towers = TowersOf(port);
            game.world.Remove(towers.Contains);
            rebuild.Remove(port.id);
        }

        /// <summary>Il porto da cui si comincia un mare non si può perdere.</summary>
        public static bool IsHome(Port port) => port.id == Chart.IdIn(port.sea, 1, Chart.PortsEach);
        public bool Exposed(Port port) => port.owner == Owner.Player && !IsHome(port) && (Data.Gentle ? !Production.Shielded(port) : port.truceUntil <= game.Now());

        /// <summary>Fa partire un assalto.</summary>
        public void Launch(Port port)
        {
            var world = game.world;
            var own = game.Player?.level ?? 1;
            // Anche un porto forte si assalta con navi alla portata del giocatore: dopo una sconfitta il suo livello è sceso.
            var level = Math.Min(own, Math.Max(port.defence.level, M.RoundInt(own * 0.65)));
            // Vengono dal largo, da una direzione che nessuno sta guardando.
            var from = port.dock;
            for (var tries = 0; tries < 30; tries++)
            {
                var angle = port.dockHeading + (game.Random() - 0.5) * (1 + tries * 0.15);
                from = game.navigator.NearestTo(new Pt(port.dock.x + M.Sin(angle) * RaidFrom, port.dock.z + M.Cos(angle) * RaidFrom), port.dock);
                if (!game.vision.Sees(from) && M.Distance(from, port.dock) > RaidFrom * 0.6) break;
            }
            var count = level >= 5 ? 3 : 2;
            for (var i = 0; i < count; i++)
            {
                var home = game.navigator.NearestTo(new Pt(from.x + (i - 1) * 16, from.z + i % 2 * 14), port.dock);
                var kind = raiderKinds[(int)Math.Floor(game.Random() * raiderKinds.Length)];
                game.AddShip(Owner.Enemy, new EnemySpawn(kind, level, home.x, home.z, 20)).raids = port.id;
            }
            world.siege = new Siege { portId = port.id };
            world.events.Add(new GameEvent(EventType.Raid) { portId = port.id });
        }

        public void Step(double dt)
        {
            var world = game.world;
            foreach (var p in world.ports) Mend(p, dt);
            var siege = world.siege;
            var raiders = Raiders();
            if (siege == null)
            {
                // Chi si ritira sparisce appena nessuno lo vede più.
                foreach (var ship in raiders) if (!game.vision.Sees(ship) && ship.targetId == null) world.Remove(s => s == ship);
                raidLeft -= dt;
                if (raidLeft > 0 || world.playerRespawn != null) return;
                raidLeft = Pause();
                var open = world.ports.FindAll(Exposed);
                if (open.Count > 0) Launch(open[(int)Math.Floor(game.Random() * open.Count)]);
                return;
            }
            var port = world.PortBy(siege.portId);
            siege.time += dt;
            if (raiders.Count == 0 || siege.time > RaidPatience)
            {
                port.garrison.losses = 0;
                world.events.Add(new GameEvent(EventType.Repelled) { portId = port.id });
                Withdraw(raiders);
                return;
            }
            siege.arrived = siege.arrived || raiders.Exists(s => M.Distance(s, port.dock) < port.safeRadius + Data.StatsFor(s).range);
            var landing = raiders.Exists(s => M.Distance(s, port.dock) < 16);
            var defended = TowersOf(port).Count > 0 ||
                world.ships.Exists(s => s.owner == Owner.Player && s.category != Category.Cargo && !game.Ignored(s) && M.Distance(s, port.dock) < Guarded);
            siege.seizing = landing && !defended ? siege.seizing + dt : 0;
            if (siege.seizing < SeizeSeconds) return;
            if (Data.Gentle)
            {
                // Un porto conquistato non si perde più: chi vince prende un quarto delle merci e se ne va.
                game.Plunder(port);
                Withdraw(raiders);
                return;
            }
            world.siege = null;
            world.Remove(s => s.raids != null);
            game.LosePort(port);
        }

        /// <summary>L'assalto è finito: chi resta torna da dove è venuto.</summary>
        void Withdraw(List<Ship> raiders)
        {
            game.world.siege = null;
            foreach (var ship in raiders)
            {
                ship.targetId = null;
                ship.chasing = false;
                ship.path = game.navigator.Find(ship, ship.home);
            }
        }

        void Mend(Port port, double dt)
        {
            if (port.owner != Owner.Player || port.Level(WorksId.Tower) == 0 || game.world.siege?.portId == port.id) return;
            var standing = TowersOf(port);
            // Chi ha respinto un assalto ritrova le torri intere, nel tempo che ci vuole a rifarne una.
            if (Data.Gentle) foreach (var tower in standing) { var full = Data.StatsFor(tower).maxHp; tower.hp = Math.Min(full, tower.hp + full * dt / Rebuild); }
            if (standing.Count >= port.defence.towers) return;
            var left = (rebuild.TryGetValue(port.id, out var known) ? known : Rebuild) - dt;
            rebuild[port.id] = left;
            if (left <= 0) Raise(port);
        }

        /// <summary>Un assalitore abbatte prima le torri, poi chi difende, poi sbarca.</summary>
        public void Guide(Ship ship)
        {
            var world = game.world;
            var port = world.PortBy(ship.raids);
            if (world.siege == null || ship.targetId != null) return;
            var near = M.Least(world.ships.Where(s => s.owner == Owner.Player && s.category != Category.Cargo && !game.Ignored(s) &&
                // Chi è al riparo nel porto non si può ancora colpire: inseguirlo e lasciarlo di continuo terrebbe ferme le navi al largo.
                !(Data.Gentle && game.InSafeWater(s)) && (s.guards == port.id || M.Distance(s, port.dock) < Guarded)), s => M.Distance(s, ship));
            if (near != null && M.Distance(near, ship) < Data.StatsFor(ship).range * 2) game.Provoke(ship, near.id);
            else if (ship.path.Count == 0 && M.Distance(ship, port.dock) > 14) ship.path = game.navigator.Find(ship, port.dock);
        }

        /// <summary>Una torre propria spara a chi assalta, a chi combatte e alle navi da guerra che entrano in porto.</summary>
        public Ship Threat(Ship tower)
        {
            var port = game.world.PortBy(tower.guards);
            var range = Data.StatsFor(tower).range;
            return M.Least(game.world.ships.Where(s => s.owner == Owner.Enemy && s.category != Category.Tower && M.Distance(s, tower) < range &&
                (s.raids != null || s.targetId != null || s.category != Category.Cargo && !s.IsBeast && M.Distance(s, port.dock) < port.safeRadius)), s => M.Distance(s, tower));
        }
    }

    /// <summary>Le navi da guerra del giocatore: seguono lui, difendono un porto o scortano un mercantile.</summary>
    public sealed class Squadron
    {
        /// <summary>Navi da guerra che possono stare a difesa di un porto, e scortare un mercantile.</summary>
        public const int GuardLimit = 3, EscortLimit = 2;
        /// <summary>Vita recuperata ogni secondo nelle acque dei propri porti.</summary>
        const double Repair = 0.02;
        /// <summary>Fin dove si allontanano per combattere, rispetto a chi o cosa proteggono.</summary>
        static double Leash(PostKind kind) => kind == PostKind.Follow ? 85 : kind == PostKind.Guard ? 95 : 70;
        /// <summary>Vicino al proprio posto, con il capofila fermo, ci si ferma.</summary>
        const double Settled = 7;
        /// <summary>Secondi tra una correzione di rotta e l'altra.</summary>
        const double Replan = 0.4;
        /// <summary>Rispetto al capofila, di lato e in avanti: i vascelli davanti, le bombarde dietro.</summary>
        static readonly (double, double)[] front = { (-13, 13), (13, 13), (0, 23), (-23, 4), (23, 4), (0, 36) };
        static readonly (double, double)[] rear = { (-12, -15), (12, -15), (0, -25), (-23, -8), (23, -8), (0, -38) };
        /// <summary>Davanti al molo, dove non intralciano chi entra.</summary>
        static readonly (double, double)[] harbour = { (-25, 20), (25, 20), (0, 33), (-25, 36), (25, 36) };

        readonly Game game;
        public Squadron(Game game) { this.game = game; }

        public List<Ship> Ships => game.world.ships.FindAll(s => s.owner == Owner.Player && s.IsWarship);
        /// <summary>Chi ha lo stesso ordine.</summary>
        public List<Ship> Mates(Post post) => game.world.ships.FindAll(s => s.owner == Owner.Player && s.IsWarship && post.Same(s.post));

        /// <summary>Posti per un ordine, occupati e in tutto.</summary>
        public (int used, int most) Room(Post post) =>
            (Mates(post).Count, post.kind == PostKind.Follow ? game.FollowLimit : post.kind == PostKind.Guard ? game.GuardLimit : EscortLimit);

        static void Give(Ship ship, Post post)
        {
            ship.post = post;
            StandDown(ship);
        }
        static void StandDown(Ship ship)
        {
            ship.targetId = null;
            ship.chasing = false;
            ship.path = new List<Pt>();
        }

        /// <summary>Dà un ordine a una nave, se c'è ancora posto.</summary>
        public bool Assign(Ship ship, Post post)
        {
            var world = game.world;
            if (post.kind == PostKind.Guard && world.PortBy(post.id)?.owner != Owner.Player) return false;
            if (post.kind == PostKind.Escort && world.ShipBy(world.RouteBy(post.id)?.shipId) == null) return false;
            if (post.Same(ship.post)) return true;
            var (used, most) = Room(post);
            if (used >= most) return false;
            Give(ship, post);
            ship.repathLeft = 0;
            return true;
        }

        /// <summary>Chi resta senza ordine, per esempio perché il porto è perduto, va a difendere quello con più posto.</summary>
        public void Reassign(Ship ship)
        {
            var ports = game.world.ports.Where(p => p.owner == Owner.Player).OrderBy(p => M.Distance(p.dock, ship)).ToList();
            foreach (var port in ports) if (Assign(ship, new Post(PostKind.Guard, port.id))) return;
            // Tutti pieni: si stringono nel porto più vicino.
            Give(ship, new Post(PostKind.Guard, ports[0].id));
        }

        /// <summary>Chi segue o scorta, null per chi difende un porto.</summary>
        internal Ship Leader(Post post)
        {
            if (post.kind == PostKind.Guard) return null;
            return game.world.ShipBy(post.kind == PostKind.Follow ? game.world.playerId : game.world.RouteBy(post.id)?.shipId);
        }

        /// <summary>Al passo del capofila, un po' di più per riprendere il proprio posto.</summary>
        public double Pace(Ship ship, double speed)
        {
            var leader = ship.post != null && ship.targetId == null ? Leader(ship.post) : null;
            return leader == null ? speed : Math.Max(speed, Math.Max(Data.StatsFor(leader).speed * 1.15, leader.speed * 1.15));
        }

        public void Step(double dt)
        {
            foreach (var ship in Ships)
            {
                var maxHp = Data.StatsFor(ship).maxHp;
                if (ship.hp < maxHp && game.IsSafe(ship)) ship.hp = Math.Min(maxHp, ship.hp + maxHp * Repair * dt);
                var post = ship.post;
                // Chi o cosa protegge.
                var centre = post == null ? null : post.kind == PostKind.Guard ? game.world.PortBy(post.id)?.dock : Leader(post)?.At;
                if (centre == null)
                {
                    // La nave del giocatore torna da sola: chi scortava un mercantile affondato cambia ordine.
                    if (post?.kind != PostKind.Follow) Reassign(ship);
                    continue;
                }
                var foe = Foe(ship, post, centre.Value);
                if (foe != null)
                {
                    if (ship.targetId == foe.id) continue;
                    ship.targetId = foe.id;
                    ship.chasing = true;
                    ship.repathLeft = 0;
                    continue;
                }
                if (ship.targetId != null)
                {
                    StandDown(ship);
                    ship.repathLeft = 0;
                }
                KeepPlace(ship, post, dt);
            }
        }

        /// <summary>Il nemico da combattere: quello scelto dal giocatore, oppure chi minaccia ciò che si protegge.</summary>
        Ship Foe(Ship ship, Post post, Pt centre)
        {
            var world = game.world;
            var leader = Leader(post);
            if (leader != null && post.kind == PostKind.Follow && leader.chasing && leader.targetId != null)
            {
                var chosen = world.ShipBy(leader.targetId);
                if (chosen != null) return chosen;
            }
            var leash = Leash(post.kind);
            var friends = new HashSet<int>(Mates(post).Select(s => s.id));
            if (leader != null) friends.Add(leader.id);
            if (post.kind == PostKind.Guard)
                foreach (var s in world.ships) if (s.owner == Owner.Player && M.Distance(s, centre) < leash) friends.Add(s.id);
            var threats = world.ships.FindAll(s => s.owner == Owner.Enemy && M.Distance(s, centre) < leash &&
                (s.targetId != null && friends.Contains(s.targetId.Value) || post.kind == PostKind.Guard && s.raids == post.id));
            // Non si cambia bersaglio finché quello di prima è ancora una minaccia.
            return threats.Find(s => s.id == ship.targetId) ?? M.Least(threats, s => M.Distance(s, ship));
        }

        void KeepPlace(Ship ship, Post post, double dt)
        {
            ship.repathLeft -= dt;
            if (ship.repathLeft > 0) return;
            ship.repathLeft = Replan;
            var mates = Mates(post);
            Pt place;
            if (post.kind == PostKind.Guard)
            {
                var (aside, off) = harbour[mates.IndexOf(ship) % harbour.Length];
                place = game.OffDock(game.world.PortBy(post.id), aside, off);
                if (M.Distance(ship, place) < Settled) ship.path = new List<Pt>();
                else if (ship.path.Count == 0) ship.path = game.navigator.Find(ship, place);
                return;
            }
            var lead = Leader(post);
            var rank = mates.FindAll(s => s.category == ship.category).IndexOf(ship);
            var (side, ahead) = (ship.category == Category.Ward ? front : rear)[rank % front.Length];
            double sin = M.Sin(lead.heading), cos = M.Cos(lead.heading);
            // Si punta a dove sarà quel posto tra poco, altrimenti si resta sempre indietro.
            var forward = ahead + lead.speed * 1.2;
            place = game.navigator.NearestTo(new Pt(lead.x + sin * forward + cos * side, lead.z + cos * forward - sin * side), lead);
            if (lead.speed < 1 && M.Distance(ship, place) < Settled * 2) ship.path = new List<Pt>();
            else ship.path = game.navigator.Find(ship, place);
        }
    }

    /// <summary>Marina e Bucanieri si danno battaglia da soli. I barili di chi affonda sono di chi li prende.</summary>
    public sealed class Factions
    {
        public static string NameOf(Faction id) => id == Faction.Navy ? "Marina" : "Bucanieri";
        /// <summary>Livello, contato dal primo mare, da cui una nave ha una bandiera e il giocatore incontra battaglie altrui.</summary>
        public const int FlagLevel = 4;
        /// <summary>Secondi tra una battaglia e la successiva, almeno e in più a caso.</summary>
        const double Every = 200, More = 160;
        /// <summary>Quanto lontano dal giocatore comincia: abbastanza da sentire i cannoni senza esserci in mezzo.</summary>
        const double Near = 110, Far = 145;
        /// <summary>Quanto dura al massimo.</summary>
        const double Patience = 120;
        /// <summary>Probabilità che chi si combatteva si allei contro il giocatore che si mette in mezzo.</summary>
        const double United = 0.4;
        static readonly Category[] crews = { Category.Flagship, Category.Bomb, Category.Ward };

        readonly Game game;
        double left, time;
        bool meddled;

        public Factions(Game game) { this.game = game; left = Pause(); }

        double Pause() => Every + game.Random() * More;
        List<Ship> Fighters => game.world.ships.FindAll(s => s.brawler);

        /// <summary>Mare libero, lontano da covi e porti.</summary>
        bool Open(Pt p)
        {
            var world = game.world;
            var sea = Chart.SeaAt(p);
            return sea <= world.seas.Count && world.seas[sea - 1].open && game.navigator.WallAt(p) > 50 && Geo.ShoreDistance(world.islands, p) > 32 &&
                world.lairs.TrueForAll(l => M.Distance(l.At, p) > l.r + 30) && world.ports.TrueForAll(port => M.Distance(port.dock, p) > port.safeRadius + 45);
        }

        public void Step(double dt)
        {
            var player = game.Player;
            var fighters = Fighters;
            if (fighters.Count > 0)
            {
                time += dt;
                Fight(fighters, player);
                return;
            }
            if (player == null || player.level < FlagLevel || game.world.siege != null || game.InBattle || player.docked) return;
            left -= dt;
            if (left > 0) return;
            left = Launch(player) ? Pause() : 5;
        }

        /// <summary>Fa cominciare una battaglia vicino al giocatore, dove non sta guardando.</summary>
        public bool Launch(Ship player)
        {
            for (var tries = 0; tries < 30; tries++)
            {
                var angle = game.Random() * M.PI * 2;
                var far = Near + game.Random() * (Far - Near);
                var at = new Pt(player.x + M.Sin(angle) * far, player.z + M.Cos(angle) * far);
                if (!Open(at) || game.vision.Sees(at)) continue;
                var level = Math.Max(FlagLevel, player.level - 2 + (int)Math.Floor(game.Random() * 3));
                for (var side = 0; side < 2; side++)
                    for (var i = 0; i < 2; i++)
                    {
                        var kind = crews[(int)Math.Floor(game.Random() * crews.Length)];
                        var ship = game.AddShip(Owner.Enemy, new EnemySpawn(kind, level, at.x + (side > 0 ? 14 : -14), at.z + (i > 0 ? 9 : -9), 25));
                        ship.faction = (Faction)side;
                        ship.brawler = true;
                    }
                time = 0;
                meddled = false;
                game.world.events.Add(new GameEvent(EventType.Brawl) { at = at });
                return true;
            }
            return false;
        }

        void Fight(List<Ship> fighters, Ship player)
        {
            // Finita la battaglia chi resta se ne va, e sparisce quando nessuno lo vede.
            var over = time > Patience || fighters.TrueForAll(a => !fighters.Exists(b => b.faction != a.faction));
            foreach (var ship in fighters)
            {
                if (ship.targetId != null) continue;
                var rival = over ? null : M.Least(fighters.Where(s => s.faction != ship.faction), s => M.Distance(s, ship));
                if (rival != null) game.Provoke(ship, rival.id);
                else if (!game.vision.Sees(ship) && (player == null || M.Distance(player, ship) > 60)) game.world.Remove(s => s == ship);
            }
        }

        /// <summary>Il giocatore ha colpito uno dei due schieramenti: a volte l'altro approfitta, a volte si mettono d'accordo.</summary>
        public void Meddle(Ship victim, int byId)
        {
            if (!victim.brawler || meddled) return;
            meddled = true;
            if (game.Random() >= United) return;
            foreach (var ship in Fighters) game.Provoke(ship, byId);
            game.world.events.Add(new GameEvent(EventType.United));
        }
    }

    public sealed class YardState
    {
        public Category category;
        public int level;
        public string port;
        public double cost;
        /// <summary>Ripara una nave abbattuta, invece di costruirne una.</summary>
        public bool mends;
        /// <summary>Secondi alla consegna, null se manca qualcosa.</summary>
        public double? left;
        /// <summary>Oro e materiali che mancano.</summary>
        public double shortBy;
        public List<Material> missing;
    }

    /// <summary>Gli ordini fissi: il cantiere rimpiazza da solo le navi perse e le manda dove servono.</summary>
    public sealed class Yard
    {
        /// <summary>Secondi per costruire una nave ordinata una volta per tutte.</summary>
        public const double BuildSeconds = 40;
        /// <summary>Dopo tante navi perse di fila l'ordine si ferma, per non bruciare oro.</summary>
        public const int Setbacks = 2;

        sealed class Job
        {
            public Category category;
            public int level;
            /// <summary>Porto a cui serve la nave.</summary>
            public Port port;
            public Route route;
            /// <summary>La nave da riparare, null se ne va costruita una.</summary>
            public Laid laid;
        }

        readonly Game game;
        double left = BuildSeconds;
        public Yard(Game game) { this.game = game; }

        /// <summary>La prima nave che manca, se un cantiere può costruirla.</summary>
        Job Wanted()
        {
            var world = game.world;
            // Prima le navi da riparare: la prima per cui c'è tutto. I limiti non contano, sono già del giocatore.
            Job waiting = null;
            foreach (var laid in world.laid)
            {
                var ship = laid.ship;
                var route = world.RouteOf(ship.id);
                var place = ship.post?.kind == PostKind.Guard ? world.PortBy(ship.post.id) : null;
                if (route != null ? !route.renew || route.losses >= Setbacks : place == null || place.owner != Owner.Player || place.garrison.losses >= Setbacks || place.garrison.Of(ship.category) == 0) continue;
                if (ship.IsWarship && (world.siege != null || !game.away && game.InBattle)) continue;
                var job = new Job { category = ship.category, level = ship.level, port = world.PortBy(laid.portId), route = route, laid = laid };
                var (gold, _, missing, _) = BillFor(job);
                if (missing.Count == 0 && (game.Captain?.gold ?? 0) >= gold) return job;
                waiting ??= job;
            }
            return NewShip() ?? waiting;
        }

        /// <summary>La prima nave da costruire da zero.</summary>
        Job NewShip()
        {
            var world = game.world;
            if (game.Traders < game.FleetLimit)
                foreach (var route in world.routes)
                    if (route.renew && route.losses < Setbacks && world.ShipBy(route.shipId) == null && game.LaidBy(route.shipId) == null)
                        return new Job { category = Category.Cargo, level = route.level, port = world.PortBy(route.stops[0].portId), route = route };
            if (game.Warships >= game.WarshipLimit) return null;
            foreach (var place in world.ports)
            {
                if (place.owner != Owner.Player || place.garrison.losses >= Setbacks || place.garrison.ward + place.garrison.bomb == 0) continue;
                var mates = game.squadron.Mates(new Post(PostKind.Guard, place.id));
                if (mates.Count >= game.GuardLimit) continue;
                foreach (var category in Data.Warships)
                    if (mates.Count(s => s.category == category) + game.LaidGuards(place, category) < place.garrison.Of(category)) return new Job { category = category, level = place.garrison.level, port = place };
            }
            return null;
        }

        /// <summary>Il cantiere più vicino a dove serve la nave.</summary>
        Port YardFor(Job job) => job == null ? null : job.laid != null ? job.port : M.Least(game.world.ports.Where(p => p.owner == Owner.Player && p.shipyard), p => M.Distance(p.dock, job.port.dock));

        /// <summary>Una nave persa si rifà con oro e materiali, presi da tutti i porti del giocatore.</summary>
        (double cost, List<Material> materials, List<Material> missing, List<Port> stores) BillFor(Job job)
        {
            var stores = game.OwnPorts;
            var (gold, materials) = job.laid != null ? game.MendCost(job.laid.ship) : Materials.RebuildBill(job.category, job.level, Materials.FarGoods(stores));
            var missing = materials.Select(m => new Material(m.good, m.amount - Materials.StoredIn(stores, m.good))).Where(m => m.amount > 0).ToList();
            return (gold, materials, missing, stores);
        }

        public YardState State
        {
            get
            {
                var job = Wanted();
                if (YardFor(job) == null) return null;
                var (cost, _, missing, _) = BillFor(job);
                var lacking = Math.Max(0, cost - (game.Captain?.gold ?? 0));
                return new YardState
                {
                    mends = job.laid != null, category = job.category, level = job.level, port = job.port.name, cost = cost, shortBy = lacking, missing = missing,
                    left = lacking > 0 || missing.Count > 0 ? (double?)null : Math.Ceiling(Math.Max(0, left)),
                };
            }
        }

        public void Step(double dt)
        {
            var job = Wanted();
            var yard = YardFor(job);
            if (yard == null) { left = BuildSeconds; return; }
            left = Math.Max(0, left - dt);
            if (left > 0) return;
            var captain = game.Captain;
            var (cost, materials, missing, stores) = BillFor(job);
            if (captain == null || captain.gold < cost || missing.Count > 0) return;
            captain.gold -= cost;
            game.Book(job.laid != null ? "riparazioni" : "flotta", -cost);
            foreach (var m in materials) Materials.TakeFrom(stores, m.good, m.amount);
            left = BuildSeconds;
            if (job.laid != null)
            {
                game.Relaunch(job.laid);
                game.world.events.Add(new GameEvent(EventType.Built) { category = job.category, portId = job.port.id, flag = true });
                return;
            }
            var ship = game.AddHelper(job.category, job.level, game.OffDock(yard, 14, 14));
            if (job.route != null)
            {
                job.route.shipId = ship.id;
                job.route.next = 0;
                job.route.waiting = null;
                job.route.fleeing = false;
            }
            else game.squadron.Assign(ship, new Post(PostKind.Guard, job.port.id));
            game.world.events.Add(new GameEvent(EventType.Built) { category = job.category, portId = job.port.id });
        }

        /// <summary>Conta una nave affondata, e ferma l'ordine se è la seconda di fila.</summary>
        public void Mourn(Ship ship)
        {
            var world = game.world;
            var route = world.RouteOf(ship.id);
            if (route != null)
            {
                route.losses++;
                if (route.renew && route.losses == Setbacks) world.events.Add(new GameEvent(EventType.SuspendedRoute) { portId = route.stops[0].portId });
                return;
            }
            var port = ship.post?.kind == PostKind.Guard ? world.PortBy(ship.post.id) : null;
            if (port == null) return;
            port.garrison.losses++;
            if (port.garrison.ward + port.garrison.bomb > 0 && port.garrison.losses == Setbacks) world.events.Add(new GameEvent(EventType.SuspendedGarrison) { portId = port.id });
        }
    }
}
