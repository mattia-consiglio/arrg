using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>
    /// Le regole del gioco, senza grafica. Avanza con `Step` e segnala ciò che è successo in `world.events`,
    /// che la grafica legge e svuota. Qui il mondo che va avanti da solo, in `Orders.cs` i comandi del giocatore.
    /// </summary>
    public sealed partial class Game
    {
        const double ShotSpeed = 34;
        /// <summary>L'acido è denso e vola piano: si vede arrivare.</summary>
        const double AcidSpeed = 21;
        /// <summary>Parte del proprio raggio a cui una nave combatte: quasi al limite, con un margine per non uscirne.</summary>
        const double FightingDistance = 0.92;
        const double BarrelLife = 90, BarrelPull = 26;
        /// <summary>Secondi in cui ciò che si perde nei primi livelli resta in mare. Durante la lezione il conto è fermo.</summary>
        const double WreckLife = 900;
        const double EnemyRespawn = 45;
        /// <summary>I difensori di un porto tornano dopo un po': c'è il tempo di andare a riparare.</summary>
        const double GuardRespawn = 240;
        /// <summary>Oltre il bordo della visuale normale.</summary>
        const double RespawnDistance = 70;
        const double PlayerRespawn = 4;
        /// <summary>Secondi in cui chi è appena tornato in mare non può essere colpito.</summary>
        public const double Shelter = 45;
        const double DockRepair = 0.02;
        /// <summary>Punti di umore al secondo, in mare e in porto.</summary>
        const double MoodAtSea = 0.4, MoodInPort = 2;
        const double Arrive = 2.5;
        /// <summary>Quanto dura una bordata: i cannoni sparano uno dopo l'altro, da poppa a prua.</summary>
        const double Volley = 0.7;
        /// <summary>Livello dell'ammiraglio nel primo mare.</summary>
        const int BossLevel = 10;
        /// <summary>Quanta stiva riempie un mercantile nemico.</summary>
        const double Freight = 0.4;
        /// <summary>Secondi di navigazione che una nave guarda davanti a sé per non urtare le altre.</summary>
        const double Lookout = 4.5;
        /// <summary>Spazio in più da lasciare tra due scafi quando ci si passa accanto.</summary>
        const double Passing = 2.5;
        /// <summary>Chi sta venendo ad attraccare si fa largo già all'imbocco del porto: lì davanti si fermano le navi in attesa.</summary>
        const double HarbourMouth = 24;
        /// <summary>Un mostro attacca solo chi ha davanti.</summary>
        static readonly double front = M.Cos(0.75);
        const double BeastRoom = 22;
        /// <summary>Velocità con cui si arretra al posto di ormeggio.</summary>
        const double Mooring = 4;
        /// <summary>Mare visibile oltre la costa di un'isola tutta del giocatore.</summary>
        const double IslandView = 90;
        /// <summary>Da quanto lontano dalla costa si scopre un'isola tutta intera.</summary>
        const double Landfall = 36;
        const double LookoutRoom = 30;
        /// <summary>Chi è più lontano di così da ogni nave del giocatore, e fuori dalla vista dei suoi porti, resta fermo: il mondo è grande.</summary>
        const double Waking = 300, HarbourWaking = 140;
        /// <summary>Lo stesso attorno a un mercantile nemico: basta che chi gli sta sulla strada si faccia evitare.</summary>
        const double PasserWaking = 60;
        /// <summary>Secondi tra un controllo e l'altro di chi è lontano.</summary>
        const double RollCallEvery = 0.5;
        /// <summary>Chi segue il giocatore ed è rimasto più lontano di così, per esempio in un altro mare, ricompare accanto a lui.</summary>
        const double LeftBehind = 250;
        /// <summary>Le caselle di nebbia salvate per ogni mare, per lato.</summary>
        public const int SeaCells = (int)(Chart.Pitch / Vision.FogCell);
        /// <summary>Virate provate per evitare un ostacolo, dalla più piccola. A parità si va sempre dalla stessa parte.</summary>
        static readonly double[] dodges = { 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1, 1.3, -1.3, 1.6, -1.6 };
        /// <summary>Quanto il bersaglio può stare verso prua o poppa: oltre, i cannoni di fianco non lo vedono.</summary>
        static readonly double broadside = M.Sin(M.PI / 4);

        /// <summary>L'isola di prova da cui è nato il primo mare, null in una partita vera.</summary>
        public readonly Recipe trial;
        public readonly World world;
        public readonly Navigator navigator = new Navigator();
        public readonly Fleet fleet;
        public readonly Squadron squadron;
        public readonly Lairs lairs;
        readonly Assaults assaults;
        public readonly Sieges sieges;
        public readonly Yard yard;
        public readonly Factions factions;
        public readonly Vision vision;
        public readonly Missions missions;
        /// <summary>Il numero da cui nasce tutto il mondo.</summary>
        public readonly long map;
        /// <summary>Ciò che c'è in ogni mare, anche in quelli ancora chiusi: quelli si vedono soltanto.</summary>
        public readonly List<Shore> shores = new List<Shore>();
        /// <summary>L'ora vera, in millisecondi dal 1970. Le prove ne mettono una finta.</summary>
        public readonly Func<double> Now;

        static double RealTime() => (DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;

        /// <summary>La versione delle regole delle isole con cui è nata questa partita.</summary>
        public readonly int isles;

        /// <summary>La ricerca: punti ricerca e albero.</summary>
        public readonly Study study;

        /// <summary>Una partita appena cominciata, in un altro mondo, con le missioni di questa già fatte e i premi già presi.</summary>
        public SavedGame Afresh(long seed)
        {
            var fresh = new Game(seed, null, Now).Save();
            fresh.missions = missions.log.Copy();
            return fresh;
        }

        public Game(long seed = 1, SavedGame saved = null, Func<double> now = null, Recipe trial = null)
        {
            this.trial = trial;
            Now = now ?? RealTime;
            missions = new Missions(this);
            study = saved?.study?.Copy() ?? new Study();
            study.Reach(saved?.player?.level ?? 1);
            if (saved == null) study.granted = true; else study.Grant(saved.player?.level ?? 1);
            map = saved?.map ?? seed;
            isles = saved?.isles ?? Island.NewestRules;
            world = new World { time = saved?.time ?? 0, seed = seed, bounds = Chart.BoundsOf(1), tally = saved?.tally.Copy() ?? new Tally() };
            var seas = saved == null ? null : saved.seas ?? new List<SavedSea> { new SavedSea { number = 1, map = map } };
            var open = 1;
            while (seas != null && seas.Exists(s => s.number == open && s.beaten)) open++;
            Found(Chart.SeasShown(open), open, seas);
            if (saved != null)
                foreach (var old in saved.ports)
                {
                    var port = world.PortBy(old.id);
                    if (port == null) continue;
                    port.owner = old.owner;
                    port.chest = Math.Min(port.chestSize, old.chest);
                    port.share = old.share;
                    port.truceUntil = old.truceUntil;
                    port.stock = old.stock.Copy();
                    port.levels = (int[])old.levels.Clone();
                    port.garrison = old.garrison.Copy();
                    port.refit = old.refit ?? port.refit;
                    port.halted = old.halted;
                    port.made = old.made?.Copy() ?? port.made;
                    port.shelf = old.shelf ?? port.shelf;
                    port.goal = old.goal ?? port.goal;
                    port.workshop = old.workshop;
                    var craft = old.craft == null ? null : Array.Find(port.crafts, c => c.to == old.craft);
                    if (craft != null) Seas.Learn(port, craft);
                    Seas.Start(port);
                }
            if (saved != null)
                foreach (var old in saved.contacts)
                {
                    var port = world.PortBy(old.id);
                    if (port == null) continue;
                    port.contact = old.contact.Copy();
                    port.stall = old.stall.Copy();
                    port.welcome = port.owner == Owner.Player ? old.welcome : 1;
                }
            GradeGoods();
            vision = new Vision(world.bounds);
            if (seas != null) foreach (var s in seas) if (s.explored != null) vision.Fill(s.explored, SeaCells, Chart.BoundsOf(s.number, s.number).From);
            lairs = new Lairs(this);
            assaults = new Assaults(this);
            squadron = new Squadron(this);
            fleet = new Fleet(this);
            var home = world.ports.Find(p => p.owner == Owner.Player) ?? world.ports[0];
            var from = Quay.ApproachTo(home, 1, Category.Flagship, Quay.OpenSide(world.islands, home));
            var player = AddShip(Owner.Player, new EnemySpawn(Category.Flagship, 1, from.x, from.z, 0));
            player.heading = home.dockHeading;
            if (saved != null) Restore(player, saved.player);
            world.playerId = player.id;
            wasSafe = InSafeWater(player);
            if (saved != null)
            {
                foreach (var old in saved.routes) world.routes.Add(Restored(old));
                foreach (var old in saved.fleet) Restore(old, player);
                foreach (var old in saved.laid) Restore(old);
                world.ledger = saved.ledger?.Copy() ?? new Ledger { since = saved.time };
            }
            Empower();
            yard = new Yard(this);
            sieges = new Sieges(this);
            factions = new Factions(this);
            if (saved != null && !saved.armed) Issue();
            foreach (var shore in shores) if (shore.sea.open) Populate(shore, saved?.guards);
            vision.Look(Eyes(), Landfalls());
            if (seas != null) foreach (var s in seas) if (s.owed > 0) Away(s.owed, s.number);
            if (saved != null) missions.Resume(saved.missions);
            if (saved?.player?.goalPort is int toward && world.PortBy(toward) != null) DockAt(toward);
            else if (saved?.player?.goal is Pt goal && Player != null) SailTo(goal);
            if (saved?.player?.via.Count > 0) SetWaypoints(saved.player.via);
            if (saved?.escorting is int lead && lead >= 0 && lead < world.routes.Count) Escort(world.routes[lead].shipId);
            Resume(saved?.battle);
            if (saved != null) foreach (var b in saved.wreck) { b.id = world.nextId++; world.barrels.Add(b); }
            story = saved == null ? Data.Gentle : saved.story;
            // Chi era già a riprendersi il carico con la versione di prima: i barili sono quelli.
            if (missions.Teaching && !missions.AwaitsDefeat && !world.barrels.Exists(b => b.lesson)) foreach (var b in world.barrels) b.lesson = b.own;
            if (!missions.log.met.Contains("affonda")) PlaceFirstPrey();
        }

        void Restore(Ship player, SavedPlayer old)
        {
            player.At = navigator.NearestSea(new Pt(old.x, old.z));
            player.heading = old.heading;
            player.gold = old.gold;
            player.level = old.level;
            player.xp = old.xp;
            player.points = old.points;
            player.gear = (int[])old.gear.Clone();
            player.cargo = old.cargo.Copy();
            player.mood = old.mood;
            player.freeRespec = old.freeRespec;
            player.dockPort = old.dockPort;
            player.prefers = old.prefers;
            player.quota = old.quota;
            player.hp = Math.Max(1, Math.Min(Data.StatsFor(player).maxHp, old.hp));
            var berth = world.PortBy(old.dockPort);
            player.docked = berth != null;
            if (berth == null) return;
            player.At = Quay.BerthAt(world.islands, berth, player);
            player.heading = berth.dockHeading;
        }

        Route Restored(SavedRoute old)
        {
            Ship trader = null;
            if (old.ship != null)
            {
                // I punti di un mercantile dipendono solo dal suo livello.
                var at = new Pt(old.ship.x, old.ship.z);
                trader = AddHelper(Category.Cargo, old.ship.level, at);
                trader.At = navigator.NearestSea(at);
                trader.heading = old.ship.heading;
                trader.hp = Math.Min(old.ship.hp, trader.hp);
                trader.gear = (int[])old.ship.gear.Clone();
                trader.cargo = old.ship.cargo.Copy();
                trader.gold = old.ship.gold;
            }
            return new Route
            {
                id = world.nextId++, shipId = trader?.id ?? 0, stops = old.stops.Select(s => s.Copy()).ToList(), next = old.next, earned = old.earned,
                renew = old.renew, losses = old.losses, level = old.level, selling = old.selling, fresh = old.fresh?.Copy() ?? new Goods(),
            };
        }

        void Restore(SavedWarship old, Ship player)
        {
            var at = new Pt(old.x, old.z);
            var ship = AddHelper(old.category, old.level, at);
            ship.At = navigator.NearestSea(at);
            ship.heading = old.heading;
            ship.points = old.points;
            if (old.cargo != null) ship.cargo = old.cargo.Copy();
            ship.hp = Math.Min(old.hp, ship.hp);
            if (old.post.kind == PostKind.Follow && M.Distance(ship, player) > LeftBehind)
            {
                var place = squadron.Ships.Count;
                ship.At = OffDock(NearestPort(player), 16 * (place % 2 != 0 ? 1 : -1), 16 + 10 * place);
            }
            if (old.post.kind != PostKind.Escort) ship.post = old.post;
            else if (old.post.id >= 0 && old.post.id < world.routes.Count) ship.post = new Post(PostKind.Escort, world.routes[old.post.id].id);
        }

        /// <summary>La partita da conservare. `ship` è la nave del giocatore, anche se in questo momento è affondata.</summary>
        public SavedGame Save()
        {
            var ship = Captain;
            var saved = new SavedGame { wreck = world.barrels.FindAll(b => b.own), map = map, isles = isles, time = world.time, tally = world.tally.Copy(), seas = new List<SavedSea>(), missions = missions.log.Copy(), study = study.Copy(), armed = true, story = story };
            saved.battle = ambush != null ? null : BattleNow();
            if (escorting != null) saved.escorting = world.routes.FindIndex(r => r.shipId == escorting);
            foreach (var sea in world.seas)
                saved.seas.Add(new SavedSea
                {
                    number = sea.Number, map = sea.map, generated = sea.generated, beaten = sea.beaten, isles = sea.rules, plan = sea.plan,
                    dens = Data.Gentle && sea.Number == 1 ? world.lairs.Where(l => l.sea == 1).SelectMany(l => new[] { l.x, l.z, l.r, (double)l.level }).ToArray() : new double[0],
                    lairs = world.lairs.Where(l => l.sea == sea.Number).Select(l => l.shipId == null ? Math.Max(0, l.left) : 0).ToArray(),
                    explored = vision.Tile(Chart.BoundsOf(sea.Number, sea.Number).From, SeaCells),
                });
            saved.player = new SavedPlayer
            {
                x = ship.x, z = ship.z, heading = ship.heading, hp = ship.hp, gold = ship.gold, level = ship.level, xp = ship.xp, points = ship.points,
                gear = (int[])ship.gear.Clone(), cargo = ship.cargo.Copy(), mood = ship.mood, freeRespec = ship.freeRespec, prefers = ship.prefers, quota = ship.quota,
                // Conta solo se è già in porto, non se ci sta andando.
                dockPort = ship.docked ? ship.dockPort : null,
                goalPort = ship.docked ? null : ship.dockPort,
                goal = ship.docked || ship.chasing || ship.path.Count == 0 ? (Pt?)null : ship.path[ship.path.Count - 1],
                via = Waypoints,
            };
            // Nel mezzo della scena i danni non contano: riaprendo ricomincia da capo.
            if (ambush != null && fallen == null) saved.player.hp = Data.StatsFor(ship).maxHp;
            // Affondata: riaprendo riparte dal porto, con la nave riparata.
            if (fallen != null)
            {
                var refuge = NearestPort(ship, world.siege?.portId);
                var by = Quay.ApproachTo(refuge, ship, Quay.OpenSide(world.islands, refuge));
                (saved.player.x, saved.player.z, saved.player.heading, saved.player.hp) = (by.x, by.z, refuge.dockHeading, Data.StatsFor(ship).maxHp);
                (saved.player.goal, saved.player.goalPort, saved.player.dockPort) = (null, null, null);
            }
            foreach (var p in world.ports)
                if (p.owner == Owner.Player || p.Level(WorksId.Store) > 1 || p.Level(WorksId.Work) > 1 || p.Level(WorksId.Step) > 0)
                    saved.ports.Add(new SavedPort
                    {
                        id = p.id, owner = p.owner, chest = p.chest, share = p.share, truceUntil = p.truceUntil, stock = p.stock.Copy(), levels = (int[])p.levels.Clone(), garrison = p.garrison.Copy(),
                        craft = p.step?.to, refit = p.refit, halted = p.halted, shelf = p.shelf, goal = p.goal, workshop = p.workshop, made = p.owner == Owner.Player && study.Level("gemello") > 0 ? p.made.Copy() : null,
                    });
            foreach (var p in world.ports)
                if (!p.stall.Quiet || p.welcome != 1 || p.contact.friend || p.contact.trust != 0 || p.contact.bought != 0 || p.contact.sold != 0) saved.contacts.Add(new SavedContact { id = p.id, contact = p.contact.Copy(), stall = p.stall.Copy(), welcome = p.welcome });
            foreach (var s in world.ships)
                if (s.owner == Owner.Enemy && s.guards != null && s.hp < Data.StatsFor(s).maxHp) saved.guards.Add(new SavedGuard { port = s.guards.Value, x = s.home.x, z = s.home.z, hp = s.hp });
            foreach (var r in world.respawns) if (r.spawn.guards != null) saved.guards.Add(new SavedGuard { port = r.spawn.guards.Value, x = r.spawn.home.x, z = r.spawn.home.z, left = r.left });
            saved.laid = LaidNow();
            saved.ledger = world.ledger.Copy();
            foreach (var s in squadron.Ships)
                saved.fleet.Add(new SavedWarship
                {
                    category = s.category, x = s.x, z = s.z, heading = s.heading, hp = s.hp, level = s.level, points = s.points, cargo = s.cargo.Copy(),
                    post = s.post == null ? new Post(PostKind.Follow, 0) : s.post.kind == PostKind.Escort ? new Post(PostKind.Escort, world.routes.FindIndex(r => r.id == s.post.id)) : s.post,
                });
            foreach (var r in world.routes)
            {
                var trader = fleet.ShipOf(r);
                saved.routes.Add(new SavedRoute
                {
                    stops = r.stops.Select(s => s.Copy()).ToList(), fresh = trader != null && study.Level("gemello") > 0 ? r.fresh.Copy() : null, next = r.next, earned = r.earned, renew = r.renew, losses = r.losses, level = r.level, selling = trader != null && r.selling,
                    ship = trader == null ? null : new SavedTrader { x = trader.x, z = trader.z, heading = trader.heading, hp = trader.hp, gold = trader.gold, level = trader.level, gear = (int[])trader.gear.Clone(), cargo = trader.cargo.Copy() },
                });
            }
            return saved;
        }

        /// <summary>Fa nascere i mari fino a `count`. Quelli oltre `open` si vedono da lontano, ma i varchi sono chiusi.</summary>
        void Found(int count, int open, List<SavedSea> saved = null)
        {
            var first = shores.Count + 1;
            if (count < first) return;
            // Controllare le isole è lungo: i mari nascono insieme.
            var born = new Shore[count - first + 1];
            System.Threading.Tasks.Parallel.For(0, born.Length, i => born[i] = Shore.Found(first + i, map, first + i <= open, saved?.Find(s => s.number == first + i), trial, isles));
            foreach (var shore in born)
            {
                foreach (var port in shore.ports) port.truceUntil = Sieges.TruceFrom(Now());
                shores.Add(shore);
                world.seas.Add(shore.sea);
                if (shore.sea.open) Reveal(shore);
            }
            world.bounds = Chart.BoundsOf(shores.Count);
        }

        /// <summary>Isole e porti di un mare aperto entrano nel gioco.</summary>
        void Reveal(Shore shore)
        {
            world.islands.AddRange(shore.islands);
            world.ports.AddRange(shore.ports);
            navigator.Open(shore.sea.Number, shore.islands.Concat(shore.ports.Select(Quay.PierLand)).ToList());
        }

        /// <summary>Porta in un mare aperto i suoi nemici e i suoi mostri.</summary>
        void Populate(Shore shore, List<SavedGuard> guards = null)
        {
            var (dens, spawns) = shore.dwellers();
            world.lairs.AddRange(dens);
            fleet.Learn(spawns, dens);
            foreach (var spawn in spawns) AddShip(Owner.Enemy, spawn);
            foreach (var port in shore.ports) if (port.owner == Owner.Enemy) PlaceGuards(port, guards);
            SummonBoss(shore.sea.Number);
        }

        /// <summary>Apre i varchi di un mare: di là c'è un porto amico da cui cominciare, e tutti i nemici che aspettavano.</summary>
        void OpenSea(int number)
        {
            Found(Chart.SeasShown(number), 0);
            var shore = shores[number - 1];
            if (shore.sea.open) return;
            shore.sea.open = true;
            shore.ports[0].owner = Owner.Player;
            Reveal(shore);
            GradeGoods();
            vision.Stretch(world.bounds);
            Populate(shore);
            world.events.Add(new GameEvent(EventType.Opened) { sea = number });
        }

        /// <summary>L'ammiraglio che comanda il mare in cui sta un punto, se si è fatto vedere.</summary>
        public Ship BossNear(Pt p) => world.ShipBy(Seas.In(world, p).bossId);

        /// <summary>Con quasi tutti i porti di un mare in mano al giocatore arriva l'ammiraglio, nell'angolo più lontano.</summary>
        void SummonBoss(int number)
        {
            var sea = world.seas[number - 1];
            var ports = world.ports.FindAll(p => p.sea == number);
            if (sea.beaten || sea.bossId != null || ports.Count(p => p.owner == Owner.Player) < Seas.BossPorts) return;
            var area = Chart.BoundsOf(number, number);
            // Lontano anche dalle mura.
            const double rim = 130;
            var side = area.width - rim * 2;
            var start = ports[0].dock;
            var home = new Pt(area.x + rim + side, area.z + rim + side);
            var farthest = 0.0;
            for (var i = 0; i < 20; i++)
                for (var j = 0; j < 20; j++)
                {
                    var at = new Pt(area.x + rim + i * side / 19, area.z + rim + j * side / 19);
                    var far = M.Distance(at, start);
                    if (far <= farthest || Geo.ShoreDistance(world.islands, at) < 45) continue;
                    if (world.lairs.Exists(l => M.Distance(l.At, at) < l.r + 45) || ports.Exists(p => M.Distance(p.dock, at) < 110)) continue;
                    if (world.ships.Exists(s => s.owner == Owner.Enemy && M.Distance(s.home, at) < 60)) continue;
                    home = at;
                    farthest = far;
                }
            var level = sea.info.rise + BossLevel;
            var boss = AddShip(Owner.Enemy, new EnemySpawn(Category.Boss, level, home.x, home.z, 22) { fierce = true });
            boss.gold = 400 + level * 60;
            sea.bossId = boss.id;
            AddShip(Owner.Enemy, new EnemySpawn(Category.Ward, level - 3, home.x - 18, home.z + 10, 22) { fierce = true });
            AddShip(Owner.Enemy, new EnemySpawn(Category.Bomb, level - 3, home.x + 18, home.z + 10, 22) { fierce = true });
            world.events.Add(new GameEvent(EventType.Boss) { sea = number });
        }

        /// <summary>Chi guarda il mare per il giocatore: porti, mercantili e la sua nave.</summary>
        List<Circle> Eyes()
        {
            var eyes = trials.lookouts == null ? new List<Circle>() : new List<Circle>(trials.lookouts);
            foreach (var p in world.ports) if (p.owner == Owner.Player) eyes.Add(new Circle(p.dock, p.vision));
            // Con tutti i porti di un'isola si vede anche il mare tutto intorno.
            foreach (var isle in world.islands)
                if (world.ports.TrueForAll(p => p.islandId != isle.id || p.owner == Owner.Player)) eyes.Add(new Circle(isle.center, isle.radius + IslandView));
            foreach (var s in world.ships) if (s.owner == Owner.Player && s.category != Category.Tower) eyes.Add(new Circle(s, Data.VisionOf(s)));
            return eyes;
        }

        /// <summary>Le isole a cui una nave propria è arrivata vicino: la nebbia se ne va per sempre, con la costa intorno.</summary>
        List<Circle> Landfalls()
        {
            var zones = new List<Circle>();
            foreach (var isle in world.islands)
                if (world.ships.Exists(s => s.owner == Owner.Player && s.category != Category.Tower && M.Distance(s, isle.center) < isle.radius + Landfall))
                    zones.Add(new Circle(isle.center, isle.radius + Landfall));
            return zones;
        }

        void RunPort(Port port, double seconds, double ahead = 0)
        {
            port.pace = PaceOf(port, world.time + ahead);
            port.chest = Math.Min(port.chestSize, port.chest + port.income * port.tithe * seconds / 60);
            // Dopo un saccheggio si lavora solo per il tempo che avanza.
            var still = Math.Min(port.halted, seconds);
            port.halted -= still;
            Production.Produce(port, seconds - still);
            Ammo.Run(port, seconds, seconds - still);
        }

        /// <summary>Una nave debole appena fuori dalla zona sicura, in vista dal porto: chi comincia non deve cercarla lontano.</summary>
        void PlaceFirstPrey()
        {
            var port = NearestPort();
            var far = (port.safeRadius + port.vision) / 2;
            // Prima il largo, poi via via di lato.
            for (var i = 0; i < 12; i++)
            {
                var angle = port.dockHeading + (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * (M.TAU / 12);
                var home = new Pt(port.dock.x + M.Sin(angle) * far, port.dock.z + M.Cos(angle) * far);
                if (IsSafe(home) || M.Distance(navigator.NearestSea(home), home) > 1) continue;
                var seed = world.seed;
                var prey = AddShip(Owner.Enemy, new EnemySpawn(Category.Flagship, 1, home.x, home.z, 8));
                // Il resto del mondo nasce uguale, con o senza di lei.
                world.seed = seed;
                // Già malconcia: ad armi pari la prima battaglia si vince per un soffio.
                prey.hp *= Data.Gentle ? 0.6 : 0.45;
                return;
            }
        }

        /// <summary>Recupera il lavoro di un mare rimasto indietro. L'orologio del mondo resta fermo.</summary>
        void Away(double seconds, int sea)
        {
            var time = world.time;
            Work(M.Clamp(seconds, 0, 86_400), sea, new Absence());
            world.time = time;
            world.events.Clear();
        }

        void UpdatePorts(double dt)
        {
            foreach (var p in world.ports)
            {
                if (p.owner == Owner.Player) RunPort(p, dt);
                else Smuggling.Calm(p, dt);
                Market.Calm(p, dt);
            }
            // In porto si ritira l'oro intero, gli spiccioli restano in cassa.
            var port = Port;
            if (port == null || port.chest < 5) return;
            var gold = Math.Floor(port.chest);
            port.chest -= gold;
            Player.gold += gold;
            Book("casse", gold);
            world.events.Add(new GameEvent(EventType.Collected) { gold = gold });
        }

        /// <summary>Il nemico si riprende un porto: magazzino saccheggiato, i livelli restano.</summary>
        internal void LosePort(Port port)
        {
            port.owner = Owner.Enemy;
            port.chest = 0;
            port.stock = new Goods();
            port.levels[(int)WorksId.Tower] = 0;
            port.welcome = 1;
            port.refit = port.halted = 0;
            GradeGoods();
            PlaceGuards(port);
            var player = Player;
            if (player?.dockPort == port.id) { player.docked = false; player.dockPort = null; }
            // Le rotte saltano il porto perso. Chi resta senza meta aspetta nel porto più vicino.
            foreach (var route in world.routes)
            {
                if (!route.stops.Exists(s => s.portId == port.id)) continue;
                var left = route.stops.Where(s => s.portId != port.id).Select(s => s.Copy(false)).ToList();
                var stops = left.Where((s, i) => i == 0 || s.portId != left[i - 1].portId).ToList();
                if (stops.Count > 2 && stops[0].portId == stops[stops.Count - 1].portId) stops.RemoveAt(stops.Count - 1);
                SetStops(route.id, stops.Exists(s => Owns(s.portId)) ? stops : new List<Stop> { new Stop(NearestPort().id) });
            }
            foreach (var ship in squadron.Mates(new Post(PostKind.Guard, port.id))) squadron.Reassign(ship);
            ClearLaid(port);
            world.events.Add(new GameEvent(EventType.Lost) { portId = port.id });
        }

        /// <summary>Un assalto riuscito: i nemici portano via parte delle merci e il lavoro si ferma per un po'. Il porto, le torri, la cassa e le rotte restano.</summary>
        internal void Plunder(Port port)
        {
            var taken = 0.0;
            foreach (var good in Data.AllGoods)
            {
                var lost = port.stock[good] * Sieges.PlunderShare;
                port.stock[good] -= lost;
                taken += lost;
            }
            port.halted = Sieges.PlunderHalt;
            world.events.Add(new GameEvent(EventType.Plundered) { portId = port.id, amount = M.Round(taken) });
        }

        /// <summary>Un posto davanti al molo: di lato e verso il largo.</summary>
        internal Pt OffDock(Port port, double side, double forward)
        {
            double x = M.Sin(port.dockHeading), z = M.Cos(port.dockHeading);
            return navigator.NearestSea(new Pt(port.dock.x + x * forward + z * side, port.dock.z + z * forward - x * side));
        }

        internal List<Pt> TowerSpots(Port port) => Enumerable.Range(0, port.defence.towers).Select(i => OffDock(port, i % 2 != 0 ? -17 : 17, 5)).ToList();

        void PlaceGuards(Port port, List<SavedGuard> known = null)
        {
            var level = port.defence.level;
            var spawns = TowerSpots(port).Select(home => new EnemySpawn(Category.Tower, level, home.x, home.z, 0)).ToList();
            for (var i = 0; i < port.defence.ships.Length; i++)
            {
                var home = OffDock(port, i % 2 != 0 ? 14 : -14, 26);
                spawns.Add(new EnemySpawn(port.defence.ships[i], level, home.x, home.z, 16));
            }
            foreach (var spawn in spawns)
            {
                spawn.guards = port.id;
                var last = known?.Find(g => g.port == port.id && M.Distance(new Pt(g.x, g.z), spawn.home) < 1);
                if (last?.left != null)
                {
                    world.respawns.Add(new Respawn { spawn = spawn, left = last.left.Value });
                    continue;
                }
                var ship = AddShip(Owner.Enemy, spawn);
                if (last?.hp != null) ship.hp = Math.Max(1, Math.Min(ship.hp, last.hp.Value));
            }
        }

        /// <summary>La qualità di ogni merce vale in tutti i porti.</summary>
        void GradeGoods()
        {
            var quality = Production.Grade(world.ports);
            foreach (var port in world.ports) port.quality = quality;
        }

        internal double Random() => M.NextRandom(ref world.seed);

        /// <summary>Le navi che portano la bandiera di una fazione.</summary>
        static bool IsWarring(Category id) => id == Category.Flagship || id == Category.Bomb || id == Category.Ward;

        internal Ship AddShip(Owner owner, EnemySpawn spawn, int? baseLevel = null)
        {
            var at = navigator.NearestSea(spawn.home);
            var own = owner == Owner.Player;
            var points = Data.PointsFor(spawn.category, spawn.level);
            var ship = new Ship
            {
                id = world.nextId++, owner = owner, category = spawn.category, level = spawn.level, points = points,
                cargo = own ? Data.StartingGoods() : new Goods(), mood = own ? Data.StartingMood : 50,
                x = at.x, z = at.z, heading = Random() * M.TAU, home = spawn.home, roam = spawn.roam, guards = spawn.guards,
                baseLevel = baseLevel ?? spawn.level, fierce = spawn.fierce, wait = Random() * 3, gold = own ? 0 : 20 + points.hold * 6 + spawn.level * 10,
            };
            if (!own && spawn.guards == null && IsWarring(spawn.category) && spawn.level - Seas.In(world, spawn.home).info.rise >= Factions.FlagLevel)
                ship.faction = world.nextId % 2 != 0 ? Faction.Navy : Faction.Bucs;
            Empower(ship);
            ship.hp = Data.StatsFor(ship).maxHp;
            if (!own && ship.category == Category.Cargo) Stow(ship, M.Least(world.ports, p => M.Distance(p.dock, ship)));
            // Una nave da guerra affondata lascia una parte delle sue palle.
            if (!own && (ship.category == Category.Boss || IsWarring(ship.category))) ship.cargo[Good.Ball] = Ammo.BallsFor(ship, Ammo.FoeOutfit);
            world.ships.Add(ship);
            return ship;
        }

        /// <summary>Una nave che aiuta il giocatore: mercantile o nave da guerra.</summary>
        internal Ship AddHelper(Category category, int level, Pt at)
        {
            var ship = AddShip(Owner.Player, new EnemySpawn(category, level, at.x, at.z, 0));
            ship.cargo = new Goods();
            // Una nave da guerra si vara armata: poi si rifornisce nei porti.
            if (ship.IsWarship) ship.cargo[Good.Ball] = Ammo.BallsFor(ship, Ammo.Outfit);
            ship.mood = 50;
            return ship;
        }

        // --- Avanzamento ---

        public void Step(double dt)
        {
            if (ambush != null) { Perform(dt); return; }
            if (!trials.clock) world.time += dt;
            Help(dt);
            KeepEmpowered(dt);
            Regrow(dt);
            Resurface();
            Forge(dt);
            Wonders(dt);
            if (suspended && !InBattle) suspended = false;
            // Chi è appena ripartito e sta ancora leggendo, fermo nelle acque del suo porto, non consuma la protezione.
            if (!(Data.Gentle && Player != null && Player.path.Count == 0 && InSafeWater(Player))) shelter = Math.Max(0, shelter - dt);
            if (shelter == 0) unnoticed = false;
            world.tally.seconds += dt;
            fleet.Step(dt);
            SellArrived();
            lairs.Step(dt);
            sieges.Step(dt);
            factions.Step(dt);
            squadron.Step(dt);
            yard.Step(dt);
            FollowLead(dt);
            Seek(dt);
            RollCall(dt);
            Arm(dt);
            for (var i = 0; i < awake.Count; i++)
            {
                var ship = awake[i];
                // Passata la rabbia, torre e difensori lasciano in pace chi è rimasto al molo: il porto può riaprirgli.
                if (ship.guards != null && ship.owner == Owner.Enemy && ship.targetId == world.playerId && Player is Ship guest && ship.guards == guest.dockPort && Lodged(guest)) { ship.targetId = null; ship.chasing = false; }
                if (ship.category == Category.Tower) Watch(ship);
                else
                {
                    if (ship.IsBeast) lairs.Guide(ship, dt);
                    else if (ship.raids != null && ship.targetId == null) sieges.Guide(ship);
                    else if (ship.owner == Owner.Enemy) Think(ship, dt);
                    if (!Duelling(ship, dt))
                    {
                        Pursue(ship, dt);
                        Move(ship, dt);
                    }
                }
                ship.dash = Math.Max(0, ship.dash - dt);
                Shoot(ship, dt);
            }
            Separate(dt);
            FeedCrew(dt);
            UpdatePorts(dt);
            UpdateShots(dt);
            UpdateBarrels(dt);
            UpdateRespawns(dt);
            vision.Step(dt, Eyes, Landfalls);
            missions.Step(dt);
            if (Data.Gentle) Teach(dt);
        }

        // --- La lezione della sconfitta ---

        /// <summary>Livello della nave che insegna a ripartire, e dopo quanti secondi in mare aperto compare.</summary>
        const int TeacherLevel = 6;
        const double TeacherWait = 2.5;
        double teacherWait;

        /// <summary>Quando è il momento della sconfitta voluta, appena si è al largo comincia la scena.</summary>
        void Teach(double dt)
        {
            var player = Player;
            if (!missions.AwaitsDefeat || player == null || shelter > 0 || InSafeWater(player)) { teacherWait = 0; return; }
            if ((teacherWait += dt) < TeacherWait) return;
            teacherWait = 0;
            Stage(player);
        }

        /// <summary>Navi lontane da tutto ciò che è del giocatore: non si muovono, così un mondo di tanti mari pesa come uno solo. I mercantili invece viaggiano sempre.</summary>
        readonly HashSet<int> asleep = new HashSet<int>();
        double rollLeft;
        List<Ship> awake = new List<Ship>();

        static bool Roams(Ship s) => s.raids != null || s.brawler || s.targetId != null || (s.owner == Owner.Player ? s.category != Category.Tower : s.category == Category.Cargo);

        void RollCall(double dt)
        {
            var ships = world.ships;
            rollLeft -= dt;
            if (rollLeft <= 0)
            {
                rollLeft = RollCallEvery;
                asleep.Clear();
                var near = new List<Circle>();
                foreach (var s in ships) if (Roams(s)) near.Add(new Circle(s, s.owner == Owner.Enemy && s.category == Category.Cargo ? PasserWaking : Waking));
                foreach (var p in world.ports) if (p.owner == Owner.Player) near.Add(new Circle(p.dock, HarbourWaking));
                foreach (var ship in ships) if (!Roams(ship) && !near.Exists(c => M.Distance(c, ship) < c.r)) asleep.Add(ship.id);
            }
            awake = asleep.Count > 0 ? ships.FindAll(s => !asleep.Contains(s.id)) : ships;
        }
        /// <summary>Vero se la nave è troppo lontana per muoversi, e quindi anche per essere disegnata.</summary>
        public bool IsAsleep(Ship ship) => asleep.Contains(ship.id);

        /// <summary>Una torre non insegue: lascia perdere chi esce dal suo tiro.</summary>
        void Watch(Ship tower)
        {
            if (tower.owner == Owner.Player) { tower.targetId = sieges.Threat(tower)?.id; return; }
            var target = world.ShipBy(tower.targetId);
            if (target == null || InSafeWater(target) || M.Distance(tower, target) > Data.StatsFor(tower).range * 1.2) tower.targetId = null;
        }

        void Think(Ship ship, double dt)
        {
            var player = Player;
            if (player != null && !InSafeWater(player) && !Lodged(player) && ship.fierce && ship.targetId == null && M.Distance(player, ship.home) < ship.roam + Data.StatsFor(ship).range)
                Provoke(ship, player.id);
            if (ship.targetId == null && Data.IsHunter(ship.category, ship.fierce, ship.guards))
                foreach (var route in world.routes)
                {
                    var prey = fleet.ShipOf(route);
                    if (prey == null || IsSafe(prey) || M.Distance(prey, ship.home) > ship.roam + Data.HuntMargin) continue;
                    var guarded = M.Pow(Fleet.Escorted, squadron.Mates(new Post(PostKind.Escort, route.id)).Count);
                    if (Random() < Monsters.HuntRate(ship.level, prey.level) * guarded * (prey.gold > 0 ? Fleet.Lure : 1) * (1 - Mist) * dt) Provoke(ship, prey.id);
                }
            if (ship.targetId != null)
            {
                // Chi assalta un porto non si stanca: smette solo quando l'assalto finisce.
                if (ship.raids == null || world.siege == null) ship.aggro -= dt;
                var target = world.ShipBy(ship.targetId);
                if (target != null && ship.aggro > 0 && !InSafeWater(target)) return;
                ship.targetId = null;
                ship.chasing = false;
                ship.path = ship.raids != null && world.siege != null ? new List<Pt>() : navigator.Find(ship, ship.home);
                if (!(Data.Gentle && (ship.raids != null || Player == null))) world.events.Add(new GameEvent(EventType.LostInterest) { shipId = ship.id });
                return;
            }
            if (ship.path.Count > 0) return;
            ship.wait -= dt;
            if (ship.wait > 0) return;
            if (ship.category == Category.Cargo && ship.guards == null && Ferry(ship)) return;
            ship.wait = 1 + Random() * 4;
            var angle = Random() * M.TAU;
            var r = Math.Sqrt(Random()) * ship.roam;
            ship.path = navigator.Find(ship, new Pt(ship.home.x + M.Sin(angle) * r, ship.home.z + M.Cos(angle) * r));
        }

        /// <summary>Un mercantile nemico porta la merce del porto da cui viene.</summary>
        static void Stow(Ship ship, Port port)
        {
            var good = port.turns?.to ?? port.makes?.good ?? Good.Food;
            ship.cargo = new Goods();
            ship.cargo[good] = Math.Max(2, Math.Floor(Data.StatsFor(ship).hold * Freight / Data.Of(good).size));
        }

        /// <summary>I mercantili nemici fanno la spola tra i due porti nemici più vicini a casa loro.</summary>
        bool Ferry(Ship ship)
        {
            var sea = Chart.SeaAt(ship.home);
            var ports = world.ports.Where(p => p.owner == Owner.Enemy && p.sea == sea).OrderBy(p => M.Distance(p.dock, ship.home)).Take(2).ToList();
            if (ports.Count < 2) return false;
            var swap = M.Distance(ports[0].dock, ship) > M.Distance(ports[1].dock, ship);
            Port from = ports[swap ? 1 : 0], to = ports[swap ? 0 : 1];
            Stow(ship, from);
            // Un po' a caso davanti al molo, così due navi non si contendono lo stesso posto.
            var far = 24 + Random() * 10;
            var side = (Random() - 0.5) * 30;
            ship.wait = 6 + Random() * 8;
            double sin = M.Sin(to.dockHeading), cos = M.Cos(to.dockHeading);
            ship.path = navigator.Find(ship, new Pt(to.dock.x + sin * far + cos * side, to.dock.z + cos * far - sin * side));
            return true;
        }

        /// <summary>Chi attacca un difensore se li ritrova tutti contro.</summary>
        void Alarm(Ship ship, int targetId)
        {
            if (targetId == world.playerId || world.ShipBy(targetId)?.owner == Owner.Player) factions.Meddle(ship, targetId);
            var boss = BossNear(ship.home);
            // Toccare l'ammiraglio o la sua scorta vuol dire averli contro tutti.
            if (boss != null && Seas.InSuite(ship, boss)) { foreach (var mate in world.ships) if (Seas.InSuite(mate, boss)) Provoke(mate, targetId); }
            else if (ship.guards == null) Provoke(ship, targetId);
            else foreach (var guard in GuardsOf(ship.guards.Value)) Provoke(guard, targetId);
        }

        internal void Provoke(Ship ship, int targetId)
        {
            if ((unnoticed || Hidden) && targetId == world.playerId) return;
            ship.targetId = targetId;
            ship.chasing = true;
            if (Data.Gentle && ship.owner == Owner.Enemy && !ship.IsBeast) ship.duel ??= Meet(ship, targetId);
            ship.aggro = Data.ChaseSeconds(ship.level);
        }

        void Pursue(Ship ship, double dt)
        {
            var target = world.ShipBy(ship.targetId);
            if (ship.targetId != null && target == null)
            {
                ship.targetId = null;
                ship.chasing = false;
            }
            if (target == null || !ship.chasing) return;
            if (ship.assault != null && ship.assault.phase != Phase.Strike) return;
            ship.repathLeft -= dt;
            if (ship.repathLeft > 0) return;
            ship.repathLeft = 0.5;
            var wanted = Data.StatsFor(ship).range * FightingDistance;
            var d = M.Distance(ship, target);
            if (ship.IsBeast)
            {
                // Una volta partito si avvicina davvero, così non si ferma e riparte di continuo.
                ship.path = d > wanted * (ship.path.Count > 0 ? 0.8 : 1) ? new List<Pt> { target } : new List<Pt>();
                return;
            }
            // Dal porto si esce prima in mare aperto: dentro la zona sicura non si può combattere.
            if (ship.owner == Owner.Player && IsSafe(ship)) { ship.path = Course(ship, WayOut(ship, target)); return; }
            // Una torre non si muove: arrivati a tiro ci si ferma e si spara.
            if (target.category == Category.Tower && d <= wanted) { ship.path = new List<Pt>(); return; }
            if (d > wanted + 5) { ship.path = navigator.Find(ship, target); return; }
            ship.repathLeft = 0.2;
            var next = CircleRound(ship, target, wanted);
            ship.path = next != null ? new List<Pt> { next.Value } : new List<Pt>();
        }

        /// <summary>Il punto più comodo appena fuori dalle acque sicure, dalla parte del bersaglio.</summary>
        Pt WayOut(Ship ship, Ship target)
        {
            var port = NearestPort(ship);
            var room = Data.RadiusOf(ship) + Data.RadiusOf(target) + Passing * 2;
            Pt best = target;
            var least = double.PositiveInfinity;
            for (var i = 0; i < 48; i++)
            {
                var angle = i / 48.0 * M.TAU;
                var r = port.safeRadius + 6;
                var p = new Pt(port.dock.x + M.Sin(angle) * r, port.dock.z + M.Cos(angle) * r);
                if (M.Distance(p, target) < room) continue;
                if (IsSafe(p) || Geo.ShoreDistance(world.islands, p) < 8 || navigator.Inside(p).x != p.x) continue;
                var far = M.Distance(p, ship) + M.Distance(p, target);
                if (far >= least) continue;
                least = far;
                best = p;
            }
            return best;
        }

        /// <summary>Prossimo punto per girare attorno al bersaglio, allontanandosi se è più vicino di `wanted`.</summary>
        Pt? CircleRound(Ship ship, Ship target, double wanted)
        {
            var outward = M.HeadingTo(target, ship);
            // Conta dove sarà il bersaglio tra poco: se si avvicina, si comincia subito ad arretrare.
            var closing = target.speed * M.Cos(M.AngleDelta(target.heading, outward));
            var error = wanted - M.Distance(ship, target) + Math.Max(0, closing) * 0.4;
            // 0 gira in tondo, 90 gradi scappa dritto, negativo si avvicina.
            var away = M.Clamp(error * 0.28, -0.7, 0.72);
            var side = M.AngleDelta(outward, ship.heading) > 0 ? 1 : -1;
            Pt At(int turn, double reach)
            {
                var heading = outward + turn * (M.PI / 2 - away);
                return navigator.Inside(new Pt(ship.x + M.Sin(heading) * reach, ship.z + M.Cos(heading) * reach));
            }
            // Guarda più avanti di dove va, così vira prima della costa invece di finirci contro.
            // Per chi gioca anche il bordo della zona sicura è un limite: rientrare fermerebbe il combattimento.
            bool FreeAt(Pt p) => Geo.ShoreDistance(world.islands, p) > 5 && navigator.WallAt(p) > 5 && !(ship.owner == Owner.Player && IsSafe(p));
            foreach (var turn in new[] { side, -side }) if (FreeAt(At(turn, 12)) && FreeAt(At(turn, 24))) return At(turn, 12);
            // Chiuso dalla costa su entrambi i lati resta dov'è e continua a sparare.
            return null;
        }

        /// <summary>Raggio della virata più larga che passa ancora per un punto: più veloce di così gli si gira attorno per sempre.</summary>
        static double TurningRoom(Ship ship, Pt to)
        {
            var turn = Math.Min(M.PI / 2, Math.Abs(M.AngleDelta(ship.heading, M.HeadingTo(ship, to))));
            return M.Distance(ship, to) / (2 * Math.Max(0.05, M.Sin(turn))) * 0.85;
        }

        void Move(Ship ship, double dt)
        {
            if (ship.IsBeast && assaults.Swim(ship, dt)) return;
            var stats = Data.StatsFor(ship);
            stats.speed = squadron.Pace(ship, stats.speed);
            if (Dashing(ship)) stats.speed *= ship.boon?.dashBoost ?? Data.DashBoost;
            while (ship.path.Count > 0 && Reached(ship, ship.path[0])) ship.path.RemoveAt(0);
            StepAside(ship);
            var wanted = 0.0;
            var yawed = false;
            if (ship.path.Count > 0)
            {
                var next = ship.path[0];
                var (heading, clear) = Steer(ship, next, stats);
                var turn = M.AngleDelta(ship.heading, heading);
                var calm = ship.owner == Owner.Enemy && ship.targetId == null ? 0.5 : 1;
                wanted = stats.speed * calm * Math.Max(0.25, M.Cos(turn));
                if (!clear) wanted *= 0.15;
                if (ship.path.Count == 1 && !ship.chasing) wanted = Math.Min(wanted, M.Distance(ship, next) * 0.9 + 0.8);
                var agility = Math.Max(0.6, 1.5 - ship.level * 0.05);
                var maxTurn = agility * dt;
                if (!ship.chasing && !ship.IsBeast) wanted = Math.Min(wanted, agility * TurningRoom(ship, next));
                if (ship.IsBeast) Assaults.Swerve(ship, turn, dt);
                else if (Data.Gentle) yawed = true;
                else ship.heading += M.Clamp(turn, -maxTurn, maxTurn);
                if (yawed) Yaw(ship, turn, agility, agility * 4, dt);
            }
            else if (ship.chasing)
            {
                // Ferma davanti al bersaglio, mostra il fianco con i cannoni. Un mostro lo guarda in faccia.
                var target = world.ShipBy(ship.targetId);
                if (target != null)
                {
                    var bow = M.AngleDelta(ship.heading, M.HeadingTo(ship, target));
                    if (ship.IsBeast) Assaults.Swerve(ship, bow, dt);
                    else ship.heading += M.Clamp(bow - (bow < 0 ? -1 : 1) * (M.PI / 2), -0.6 * dt, 0.6 * dt);
                }
            }
            else if (ship.dockPort != null && !ship.docked)
            {
                ship.docked = true;
                world.events.Add(new GameEvent(EventType.Docked) { portId = ship.dockPort.Value });
                var amount = Refill(ship, Port);
                if (amount > 0) world.events.Add(new GameEvent(EventType.Restocked) { amount = amount, portId = ship.dockPort.Value });
            }
            if (ship.docked)
            {
                ship.speed = ship.slide = 0;
                if (!ship.IsBeast) ship.spin = 0;
                Moor(ship, stats.maxHp, dt);
                return;
            }
            if (Data.Gentle && !ship.IsBeast)
            {
                if (!yawed) Yaw(ship, 0, 1, 3, dt);
                Drift(ship, dt);
            }
            ship.speed += M.Clamp(wanted - ship.speed, -7 * dt, 4.5 * dt);
            ship.x += M.Sin(ship.heading) * ship.speed * dt;
            ship.z += M.Cos(ship.heading) * ship.speed * dt;
        }

        /// <summary>Nelle acque dei propri porti il giocatore non gira attorno alle navi: si fa largo. Solo lui, e solo lì.</summary>
        bool Elbows(Ship ship, Pt at)
        {
            if (ship.id != world.playerId) return false;
            foreach (var port in world.ports)
                if (port.owner == Owner.Player && M.Distance(port.dock, at) < port.safeRadius + (ship.dockPort == port.id ? HarbourMouth : 0)) return true;
            return false;
        }

        /// <summary>Sposta un po' alla volta una nave che ingombra, senza farle attraversare il molo.</summary>
        void Nudge(Ship player, Ship other, double overlap, double dt)
        {
            var d = M.Distance(player, other);
            // Una accanto all'altra o esattamente sopra: in ogni caso c'è una direzione.
            double nx = M.Cos(player.heading), nz = -M.Sin(player.heading);
            if (d > 0.1) { nx = (other.x - player.x) / d; nz = (other.z - player.z) / d; }
            var port = world.ports.Find(p => M.Distance(p.dock, other) < 25);
            if (port != null)
            {
                var (side, forward) = Quay.FromPier(port, other);
                double sin = M.Sin(port.dockHeading), cos = M.Cos(port.dockHeading);
                var toPier = (nx * cos - nz * sin) * side < 0;
                if (toPier && Math.Abs(side) < Data.RadiusOf(other) + 3 && forward < Data.RadiusOf(other) + 5) { nx = sin; nz = cos; }
            }
            var step = Math.Min(overlap, Math.Min(9, 1.5 + overlap * 1.6) * dt);
            other.x += nx * step;
            other.z += nz * step;
        }

        /// <summary>Il più comodo di sedici punti attorno a un ingombro, per andare da una nave a una meta.</summary>
        static Pt? Around(Ship ship, Pt rock, double reach, Pt to, Func<Pt, bool> free)
        {
            Pt? best = null;
            var least = double.PositiveInfinity;
            for (var i = 0; i < 16; i++)
            {
                var a = i * M.PI / 8;
                var p = new Pt(rock.x + M.Sin(a) * reach, rock.z + M.Cos(a) * reach);
                var length = M.Distance(ship, p) + M.Distance(p, to);
                if (length >= least || !free(p)) continue;
                best = p;
                least = length;
            }
            return best;
        }

        /// <summary>Un punto di passaggio occupato da una nave ferma si sposta di lato: altrimenti le girerebbe attorno per sempre.</summary>
        void StepAside(Ship ship)
        {
            if (ship.path.Count < 2) return;
            Pt next = ship.path[0], after = ship.path[1];
            if (M.Distance(ship, next) > 25) return;
            var elbows = Elbows(ship, next);
            Ship idle = null;
            foreach (var o in awake)
                if (o != ship && !(elbows && o.category != Category.Tower) && o.speed < 1 && M.Distance(o, next) < Data.RadiusOf(ship) + Data.RadiusOf(o) + Passing) { idle = o; break; }
            if (idle == null) return;
            var best = Around(ship, idle, Data.RadiusOf(ship) + Data.RadiusOf(idle) + Passing + 1, after, p => navigator.Clear(ship, p) && navigator.Clear(p, after));
            if (best != null) ship.path[0] = best.Value;
        }

        /// <summary>Arrivata, oppure il posto è occupato da un'altra nave ferma e le è già accanto.</summary>
        bool Reached(Ship ship, Pt to)
        {
            var d = M.Distance(ship, to);
            if (d < Arrive) return true;
            if (ship.path.Count > 1 || d > 20) return false;
            var elbows = Elbows(ship, to);
            foreach (var other in awake)
            {
                if (other == ship || other.speed > 1) continue;
                var gap = Data.RadiusOf(ship) + Data.RadiusOf(other);
                // Le torri non si scostano per nessuno, e chi naviga se ne tiene più lontano.
                if (other.category == Category.Tower)
                {
                    if (M.Distance(other, to) < gap + Passing && M.Distance(other, ship) < gap + Passing + 1.5) return true;
                    continue;
                }
                if (!elbows && M.Distance(other, to) < gap && M.Distance(other, ship) < gap + Passing + 1) return true;
            }
            return false;
        }

        struct Passer { public double x, z, vx, vz, gap; }
        readonly List<Passer> near = new List<Passer>();

        /// <summary>Quanto manca allo spazio giusto nel momento in cui si passa più vicini alle altre navi.</summary>
        double Squeeze(double heading, double pace, double time)
        {
            var worst = 0.0;
            double sin = M.Sin(heading), cos = M.Cos(heading);
            foreach (var o in near)
            {
                double vx = o.vx - sin * pace, vz = o.vz - cos * pace;
                var v2 = vx * vx + vz * vz;
                var t = M.Clamp(-(o.x * vx + o.z * vz) / (v2 != 0 ? v2 : 1), 0, time);
                var closest = M.Hypot(o.x + vx * t, o.z + vz * t);
                // Da troppo vicino basta non avvicinarsi ancora.
                worst = Math.Max(worst, Math.Min(o.gap, M.Hypot(o.x, o.z)) - closest);
            }
            return worst;
        }

        /// <summary>Direzione verso il prossimo punto, girando attorno alle navi che si trovano sulla strada.</summary>
        (double heading, bool clear) Steer(Ship ship, Pt next, ShipStats stats)
        {
            var direct = M.HeadingTo(ship, next);
            var pace = Math.Max(ship.speed, stats.speed * 0.5);
            var time = Math.Min(Lookout, M.Distance(ship, next) / pace);
            var elbows = Elbows(ship, ship);
            near.Clear();
            foreach (var o in awake)
            {
                if (o == ship || elbows && o.category != Category.Tower || ship.IsBeast && o.id == ship.targetId) continue;
                if (M.Distance(o, ship) >= (pace + o.speed) * time + stats.radius + LookoutRoom) continue;
                near.Add(new Passer
                {
                    x = o.x - ship.x, z = o.z - ship.z, vx = M.Sin(o.heading) * o.speed, vz = M.Cos(o.heading) * o.speed,
                    // Solo il giocatore si avvicina apposta a un mostro, gli altri ne stanno alla larga.
                    gap = stats.radius + Data.RadiusOf(o) + (o.IsBeast && ship.id != world.playerId ? BeastRoom : Passing),
                });
            }
            if (Squeeze(direct, pace, time) < 0.1) return (direct, true);
            var best = direct;
            var least = double.PositiveInfinity;
            foreach (var dodge in dodges)
            {
                var heading = direct + dodge;
                var ahead = new Pt(ship.x + M.Sin(heading) * 12, ship.z + M.Cos(heading) * 12);
                if (Squeeze(heading, pace, time) >= 0.1 || Geo.ShoreDistance(world.islands, ahead) < 4 || navigator.WallAt(ahead) < 4) continue;
                // Tra due strade libere vince quella verso cui la prua è già girata.
                var cost = Math.Abs(dodge) + 0.3 * Math.Abs(M.AngleDelta(ship.heading, heading));
                if (cost < least - 0.01) { best = heading; least = cost; }
            }
            return (best, least < double.PositiveInfinity);
        }

        void Moor(Ship ship, double maxHp, double dt)
        {
            var port = world.PortBy(ship.dockPort);
            if (port == null) return;
            var off = M.AngleDelta(ship.heading, port.dockHeading);
            ship.heading += M.Clamp(off, -1.4 * dt, 1.4 * dt);
            BackIn(ship, port, Math.Abs(off) < 0.08 ? Mooring * dt : 0);
            if (port.owner == ship.owner) ship.hp = Math.Min(maxHp, ship.hp + maxHp * DockRepair * (Data.Gentle && ship.id == world.playerId && missions.Current?.id == "porto" ? 3 : 1) * dt);
        }

        /// <summary>Entra di poppa accanto al pontile: prima si mette in linea al largo, poi arretra.</summary>
        void BackIn(Ship ship, Port port, double step)
        {
            var berth = Quay.BerthAt(world.islands, port, ship);
            if (!Elbows(ship, ship) && world.ships.Exists(o => o != ship && o.speed == 0 && M.Distance(o, berth) < Data.RadiusOf(o) + Data.RadiusOf(ship))) return;
            var inLine = Math.Abs(Quay.FromPier(port, ship).side - Quay.FromPier(port, berth).side) < 0.3;
            var to = Quay.Solid ? Quay.WayIn(world.islands, port, ship, berth) : inLine || Quay.BesidePier(port, ship) ? berth : Quay.ApproachTo(port, ship, Quay.OpenSide(world.islands, port));
            var d = M.Distance(ship, to);
            if (d < 0.01) return;
            var part = Math.Min(1, step / d);
            ship.x += (to.x - ship.x) * part;
            ship.z += (to.z - ship.z) * part;
        }

        /// <summary>Navi a cui il giocatore è passato addosso in porto: finiscono di scostarsi piano anche se intanto è uscito.</summary>
        HashSet<int> nudged = new HashSet<int>(), touching = new HashSet<int>();
        double[] radii = new double[0];

        /// <summary>Nessuna nave si sovrappone a un'altra o sale sulla terra.</summary>
        void Separate(double dt)
        {
            var ships = awake;
            var player = Player;
            var elbows = player != null && Elbows(player, player);
            touching.Clear();
            if (radii.Length < ships.Count) radii = new double[ships.Count * 2];
            for (var i = 0; i < ships.Count; i++) radii[i] = Data.RadiusOf(ships[i]);
            for (var pass = 0; pass < 2; pass++)
            {
                for (var i = 0; i < ships.Count; i++)
                    for (var j = i + 1; j < ships.Count; j++)
                    {
                        Ship a = ships[i], b = ships[j];
                        var gap = radii[i] + radii[j];
                        // Un mostro è più lungo del suo cerchio: i conti veri si fanno solo da vicino.
                        var wide = gap * 3;
                        if (Math.Abs(a.x - b.x) >= wide || Math.Abs(a.z - b.z) >= wide) continue;
                        if (Assaults.BeastAndShip(a, b)) { KeepOff(a, b); continue; }
                        if (Math.Abs(a.x - b.x) >= gap || Math.Abs(a.z - b.z) >= gap) continue;
                        var d = M.Distance(a, b);
                        if (d >= gap) continue;
                        var other = a.id == world.playerId ? b : b.id == world.playerId ? a : null;
                        if (player != null && other != null && other.category != Category.Tower && (elbows || nudged.Contains(other.id)))
                        {
                            touching.Add(other.id);
                            if (pass == 0) Nudge(player, other, gap - d, dt);
                            continue;
                        }
                        var nx = d > 0.001 ? (b.x - a.x) / d : 1;
                        var nz = d > 0.001 ? (b.z - a.z) / d : 0;
                        // Cede chi si muove: una nave ferma non viene spinta via, una torre mai.
                        var moving = a.speed + b.speed;
                        var share = a.category == Category.Tower || a.docked ? 0 : b.category == Category.Tower || b.docked ? 1 : moving > 0.1 ? a.speed / moving : 0.5;
                        var push = gap - d;
                        a.x -= nx * push * share;
                        a.z -= nz * push * share;
                        b.x += nx * push * (1 - share);
                        b.z += nz * push * (1 - share);
                    }
                foreach (var ship in ships)
                {
                    if (ship.category == Category.Tower) continue;
                    if (Quay.Solid && !ship.IsBeast)
                        foreach (var port in world.ports)
                        {
                            var deep = Quay.PierOverlap(port, ship, out var way);
                            if (deep <= 0) continue;
                            ship.x += way.x * deep;
                            ship.z += way.z * deep;
                        }
                    foreach (var island in world.islands)
                    {
                        if (M.Distance(island.center, ship) > island.radius + 3) continue;
                        foreach (var c in island.land)
                        {
                            var min = c.r + 2.5;
                            var d = M.Distance(c, ship);
                            if (d >= min) continue;
                            if (d == 0) d = 1;
                            ship.x = c.x + (ship.x - c.x) / d * min;
                            ship.z = c.z + (ship.z - c.z) / d * min;
                        }
                    }
                    navigator.OffWall(ship, 2.5);
                }
            }
            (nudged, touching) = (touching, nudged);
        }

        /// <summary>Un mostro non entra mai in uno scafo: contano le due sagome. Cede lui, a meno che sia la nave ad andargli addosso.</summary>
        static void KeepOff(Ship a, Ship b)
        {
            Ship beast = a.IsBeast ? a : b, ship = a.IsBeast ? b : a;
            var (gap, nx, nz) = Assaults.GapTo(beast, ship);
            if (gap >= 0) return;
            var share = ship.docked || beast.assault != null ? 1 : 0.8;
            beast.x -= nx * gap * share;
            beast.z -= nz * gap * share;
            ship.x += nx * gap * (1 - share);
            ship.z += nz * gap * (1 - share);
        }

        /// <summary>I cannoni stanno sui fianchi: a prua e a poppa non si spara. Una torre ne ha tutto intorno, un mostro attacca di fronte.</summary>
        public bool Bears(Ship ship, Pt target)
        {
            if (ship.category == Category.Tower) return true;
            var ahead = M.Cos(M.AngleDelta(ship.heading, M.HeadingTo(ship, target)));
            return ship.IsBeast ? ahead > front : Math.Abs(ahead) < broadside;
        }

        void Shoot(Ship ship, double dt)
        {
            ship.reloadLeft = Math.Max(0, ship.reloadLeft - dt);
            if (ship.IsBeast) { assaults.Step(ship, dt); return; }
            var target = world.ShipBy(ship.targetId);
            if (target == null || ship.reloadLeft > 0) return;
            // Una torre difende anche dalle acque sicure.
            if (ship.category != Category.Tower && InSafeWater(ship) || InSafeWater(target)) return;
            var stats = Data.StatsFor(ship);
            if (M.Distance(ship, target) > stats.range || !Bears(ship, target) || HoldsFire(ship, target)) return;
            var own = ship.owner == Owner.Player ? SupplyOf(ship) : null;
            if (ship.owner == Owner.Player && own == null)
            {
                if (ship.id != world.playerId) return;
                if (!warned) world.events.Add(new GameEvent(EventType.Dry));
                warned = true;
                return;
            }
            if (ship.id == world.playerId) { warned = false; study.hidden = 0; StillFighting(); }
            ship.reloadLeft = stats.reload;
            // Con poche palle spara solo una parte dei cannoni.
            var fired = stats.cannons;
            var burst = Roll(ship);
            if (own?.store != null)
            {
                fired = Math.Min(fired, (int)Math.Floor(own.Value.store[own.Value.kind]));
                if (!burst.free) own.Value.store[own.Value.kind] -= fired;
            }
            if (own?.hull == true) ship.hp -= stats.maxHp * Ammo.HullPrice;
            // Anche la prima aspetta un attimo: il lampo e il rumore si vedono alla fine dell'attesa.
            for (var round = 0; round < burst.rounds; round++)
                for (var i = 0; i < fired; i++)
                {
                    Launch(ship, target, HitLook.Ball, round * Again + (i + 0.2) * Volley / Math.Max(5, stats.cannons), (i + 0.5) / stats.cannons * 2 - 1);
                    if (!burst.critical) continue;
                    var shot = world.shots[world.shots.Count - 1];
                    (shot.critical, shot.super, shot.damage) = (true, burst.super, shot.damage * burst.power);
                    if (burst.super && Grand(target)) shot.damage = Math.Min(shot.damage, Data.StatsFor(target).maxHp * SuperCap / (fired * burst.rounds));
                }
        }

        /// <summary>Qualcosa che vola verso dove sarà il bersaglio, con un po' di errore.</summary>
        internal void Launch(Ship ship, Ship target, HitLook look, double delay, double along = 0)
        {
            var d = M.Distance(ship, target);
            var flight = Math.Max(0.35, d / (look == HitLook.Ball ? ShotSpeed : AcidSpeed));
            world.shots.Add(new Shot
            {
                id = world.nextId++, look = look, fromId = ship.id, targetId = target.id, along = along, start = ship, end = Lead(target, flight + delay, d),
                delay = delay, flight = flight, damage = Data.StatsFor(ship).damage,
            });
        }

        /// <summary>Dove sarà il bersaglio tra un po', con un errore che cresce con la distanza.</summary>
        Pt Lead(Ship target, double seconds, double d)
        {
            double Spread() => (Random() + Random() - 1) * (1.5 + d * 0.1);
            double sin = M.Sin(target.heading), cos = M.Cos(target.heading);
            var x = target.x + (sin * target.speed + cos * target.slide) * seconds + Spread();
            return new Pt(x, target.z + (cos * target.speed - sin * target.slide) * seconds + Spread());
        }

        internal void UpdateShots(double dt)
        {
            var kept = new List<Shot>();
            foreach (var shot in world.shots) if (Fly(shot, dt)) kept.Add(shot);
            world.shots = kept;
        }

        /// <summary>Falso quando il colpo è arrivato.</summary>
        bool Fly(Shot shot, double dt)
        {
            if (shot.delay > 0)
            {
                shot.delay -= dt;
                if (shot.delay > 0) return true;
                var from = world.ShipBy(shot.fromId);
                // Un mostro prende la mira mentre sputa, non quando apre la bocca.
                var prey = shot.look == HitLook.Venom ? world.ShipBy(shot.targetId) : null;
                if (from != null && prey != null) shot.end = Lead(prey, shot.flight, M.Distance(from, prey));
                // Se nel frattempo la nave ha girato, il cannone non ha più il bersaglio davanti.
                if (from == null || !Bears(from, shot.end)) return false;
                shot.start = Muzzle(from, shot);
                world.events.Add(new GameEvent(EventType.Fire) { shipId = from.id, shot = shot });
            }
            shot.time += dt;
            Bend(shot, dt);
            if (shot.time < shot.flight) return true;
            var target = world.ShipBy(shot.targetId);
            // Battuto l'ultimo nemico, le sue palle ancora in volo non affondano chi ha vinto.
            if (Data.Gentle && target != null && target.id == world.playerId && world.ShipBy(shot.fromId) == null) target = null;
            if (target != null && !InSafeWater(target) && M.Distance(target, shot.end) < Data.RadiusOf(target) * 1.05 && !Through(target))
            {
                var had = target.hp;
                Damage(target, shot.damage, shot.fromId, shot.end, shot.look, shot);
                Drain(shot, had - Math.Max(0, target.hp));
            }
            else world.events.Add(new GameEvent(EventType.Splash) { at = shot.end });
            return false;
        }

        /// <summary>Bocca del cannone, sulla fiancata rivolta al bersaglio.</summary>
        static Pt Muzzle(Ship ship, Shot shot)
        {
            var to = M.HeadingTo(ship, shot.end);
            if (ship.category == Category.Tower || ship.IsBeast) return new Pt(ship.x + M.Sin(to) * 2, ship.z + M.Cos(to) * 2);
            var side = M.AngleDelta(ship.heading, to) > 0 ? 1.4 : -1.4;
            var fore = shot.along * Data.ShipLength(ship.level) * 0.24;
            double sin = M.Sin(ship.heading), cos = M.Cos(ship.heading);
            return new Pt(ship.x + cos * side + sin * fore, ship.z - sin * side + cos * fore);
        }

        internal void Damage(Ship ship, double amount, int fromId, Pt at, HitLook look, Shot shot = null)
        {
            // Chi segue il giocatore non si perde mentre lui è affondato: si stanno già ritirando insieme.
            if ((shelter > 0 || study.spared > 0) && ship.id == world.playerId || Data.Gentle && Player == null && ambush == null && ship.post?.kind == PostKind.Follow)
            {
                world.events.Add(new GameEvent(EventType.Splash) { at = at });
                return;
            }
            if (fromId == world.playerId) unnoticed = false;
            if (fromId == world.playerId || ship.id == world.playerId) StillFighting();
            if (ship.duel != null) ship.duel.stung = 0;
            ship.hp -= amount;
            // La prima nave da affondare non può affondare chi sta imparando.
            if (Data.Gentle && ship.id == world.playerId && !missions.log.met.Contains("affonda") && world.ShipBy(fromId)?.level == 1) ship.hp = Math.Max(ship.hp, Math.Min(ship.hp + amount, Data.StatsFor(ship).maxHp * 0.35));
            world.events.Add(new GameEvent(EventType.Hit) { shipId = ship.id, fromId = fromId, at = at, damage = amount, look = look, critical = shot?.critical == true, super = shot?.super == true });
            var from = world.ShipBy(fromId);
            if (ship.owner == Owner.Enemy && from != null) Alarm(ship, fromId);
            // Chi attacca un porto non ci commercia più: solo la scorta di un mercantile inseguito è scusata.
            if (ship.guards != null && from?.owner == Owner.Player && from.post?.kind != PostKind.Escort)
            {
                var attacked = world.PortBy(ship.guards);
                if (attacked != null) (attacked.contact.trust, attacked.stall.spill, attacked.stall.anger) = (0, 0, Market.Grudge);
            }
            // Chi sta per vivere la sconfitta voluta non affonda prima, per mano di altri.
            if (Data.Gentle && ambush == null && ship.id == world.playerId && missions.AwaitsDefeat) ship.hp = Math.Max(ship.hp, Data.StatsFor(ship).maxHp * SparedLife);
            if (trials.still && ship.id == world.playerId) ship.hp = Math.Max(1, stillHp);
            if (trials.heal && ship.id == world.playerId) ship.hp = Math.Max(1, ship.hp);
            if (trials.least > 0 && ship.id == world.playerId) ship.hp = Math.Max(Data.StatsFor(ship).maxHp * trials.least, ship.hp);
            if (ship.hp > 0 || Stand(ship)) return;
            // Chi segue il giocatore combatte per lui: esperienza e barili sono suoi.
            var own = fromId == world.playerId || from?.post != null && from.post.kind != PostKind.Guard || from?.risen > 0;
            var winner = own ? Player : null;
            Sink(ship, winner != null && (Data.Gentle ? winner.owner == Owner.Player && Knows(AbilityId.Salvage) : Data.KnowsHow(winner, AbilityId.Salvage)));
            if (winner == null) return;
            if (ship.category == Category.Serpent) missions.Count(Missions.Serpent);
            if (ship.IsBeast) world.tally.beasts++; else world.tally.sunk++;
            if (!ship.IsBeast && ship.category != Category.Tower) missions.Count("sunk-" + ship.level);
            Raise(ship);
            GainXp(winner, ship.IsBeast ? Progress.XpForBeast(ship.level) : Progress.XpForSinking(ship.level));
        }

        void Float(Pt at, double life, bool drawn, double gold, Good? good = null, double amount = 0) =>
            world.barrels.Add(new Barrel { id = world.nextId++, x = at.x, z = at.z, life = life, drawn = drawn, gold = gold, good = good, amount = amount });

        void Sink(Ship ship, bool drawn)
        {
            world.Remove(s => s == ship);
            world.events.Add(new GameEvent(EventType.Sunk) { ship = ship });
            // Una nave risorta torna sul fondo e basta.
            if (ship.risen > 0) return;
            if (ship.owner == Owner.Player) yard.Mourn(ship);
            var isPlayer = ship.id == world.playerId;
            // Chi affonda tiene livello, punti e miglioramenti: perde solo ciò che non torna a riprendersi. Nel browser non è così.
            var gentle = isPlayer && Data.Gentle;
            // Le altre navi del giocatore non si perdono: aspettano le riparazioni in porto. Ciò che portavano resta in mare come il suo.
            var fleetShip = !isPlayer && Data.Gentle && ship.owner == Owner.Player && (ship.category == Category.Cargo || ship.IsWarship);
            var life = gentle || fleetShip ? WreckLife : BarrelLife;
            var lost = isPlayer ? Math.Ceiling(ship.gold / 2) : ship.gold;
            var count = lost > 0 ? Math.Min(3, 1 + ship.level / 2) : 0;
            for (var i = 0; i < count; i++)
            {
                var angle = Random() * M.TAU;
                var at = new Pt(ship.x + M.Sin(angle) * 3, ship.z + M.Cos(angle) * 3);
                Float(Geo.ShoreDistance(world.islands, at) > 3 ? at : navigator.NearestSea(at), life, drawn, Math.Floor(lost / count) + (i < lost % count ? 1 : 0));
                world.barrels[world.barrels.Count - 1].own = gentle || fleetShip;
            }
            if (fleetShip) WashBack(ship);
            // Metà di tutto il carico resta a galla e l'altra metà a bordo.
            if (gentle || fleetShip)
                foreach (var id in Data.AllGoods)
                {
                    var half = Math.Floor(ship.cargo[id] / 2);
                    if (half < 1) continue;
                    var angle = Random() * M.TAU;
                    Float(navigator.NearestSea(new Pt(ship.x + M.Sin(angle) * 7, ship.z + M.Cos(angle) * 7)), life, false, 0, id, half);
                    world.barrels[world.barrels.Count - 1].own = true;
                    ship.cargo[id] -= half;
                }
            if (fleetShip) { LayUp(ship); return; }
            // Metà della merce di un nemico resta a galla.
            if (ship.owner == Owner.Enemy)
                foreach (var id in Data.AllGoods)
                {
                    if (ship.cargo[id] < 2) continue;
                    var x = ship.x + (Random() - 0.5) * 6;
                    Float(navigator.NearestSea(new Pt(x, ship.z + (Random() - 0.5) * 6)), BarrelLife, drawn, 0, id, Math.Floor(ship.cargo[id] * (drawn && Data.Gentle ? study.Share("recupero") : .5)));
                }
            var beast = Data.Of(ship.category).beast;
            if (beast != null)
            {
                // Il covo sceglie da solo chi verrà dopo.
                Float(ship, BarrelLife * 2, drawn, 0, beast.good, 1 + ship.level / 3);
                // Nei mari ignoti c'è anche ciò che altrove non esiste.
                var rare = Seas.In(world, ship).info.rare;
                if (rare != null) Float(new Pt(ship.x + 3, ship.z + 3), BarrelLife * 2, drawn, 0, rare, 1 + ship.level / 8);
                return;
            }
            var ruled = world.seas.Find(s => s.bossId == ship.id);
            if (ruled != null)
            {
                ruled.bossId = null;
                ruled.beaten = true;
                world.events.Add(new GameEvent(EventType.BossBeaten) { sea = ruled.Number });
                OpenSea(ruled.Number + 1);
                return;
            }
            if (isPlayer)
            {
                world.tally.lost++;
                ship.gold -= lost;
                Book("perso affondando", -lost);
                if (gentle) Refit(ship); else SetBack(ship);
                if (Data.Gentle && missions.AwaitsDefeat)
                {
                    missions.Count(Missions.Defeat);
                    // Questi barili aspettano, e sono quelli che la missione chiede di riprendere. Ce n'è sempre almeno uno.
                    if (!world.barrels.Exists(b => b.own)) { Float(navigator.NearestSea(new Pt(ship.x + 3, ship.z)), life, false, 10); world.barrels[world.barrels.Count - 1].own = true; }
                    foreach (var b in world.barrels) if (b.own) b.lesson = true;
                }
                fallen = ship;
                // Chi seguiva il giocatore smette di combattere e lo ritrova al porto. Nel gioco del browser affondava con lui.
                foreach (var mate in ambush != null ? new List<Ship>() : squadron.Mates(new Post(PostKind.Follow, 0)).ToList())
                {
                    if (Data.Gentle)
                    {
                        // Anche il loro carico si dimezza: altrimenti basterebbe spostarlo su di loro prima di affondare.
                        foreach (var id in Data.AllGoods)
                        {
                            var half = Math.Floor(mate.cargo[id] / 2);
                            if (half < 1) continue;
                            mate.cargo[id] -= half;
                            var mine = world.barrels.Find(b => b.own && b.good == id && b.life == life);
                            if (mine != null) { mine.amount += half; continue; }
                            var angle = Random() * M.TAU;
                            Float(navigator.NearestSea(new Pt(ship.x + M.Sin(angle) * 9, ship.z + M.Cos(angle) * 9)), life, false, 0, id, half);
                            world.barrels[world.barrels.Count - 1].own = true;
                        }
                        Halt(mate);
                        continue;
                    }
                    world.Remove(s => s == mate);
                    world.events.Add(new GameEvent(EventType.Sunk) { ship = mate });
                }
                world.playerRespawn = PlayerRespawn;
            }
            else if (ship.owner == Owner.Enemy && ship.raids == null && !ship.brawler)
                world.respawns.Add(new Respawn
                {
                    spawn = new EnemySpawn(ship.category, ship.baseLevel, ship.home.x, ship.home.z, ship.roam) { guards = ship.guards, fierce = ship.fierce },
                    left = ship.guards == null ? EnemyRespawn : GuardRespawn,
                });
        }

        /// <summary>Dopo una sconfitta: resta tutto com'è, con almeno le scorte iniziali per ripartire.</summary>
        static void Refit(Ship ship)
        {
            var least = Data.StartingGoods();
            least[Good.Ball] = Math.Max(least[Good.Ball], Ammo.BallsFor(ship, Ammo.Outfit));
            foreach (var id in Data.AllGoods) ship.cargo[id] = Math.Max(ship.cargo[id], least[id]);
            ship.stripping = false;
            ship.mood = Math.Max(ship.mood, Data.StartingMood);
        }

        /// <summary>La sconfitta del gioco nel browser: metà livello, punti da ridistribuire gratis, scorte iniziali.</summary>
        static void SetBack(Ship ship)
        {
            ship.level = (ship.level + 1) / 2;
            ship.xp = 0;
            ship.points = Data.PointsFor(ship.category, ship.level);
            ship.freeRespec = ship.level > 1;
            for (var i = 0; i < ship.gear.Length; i++) ship.gear[i] = Math.Min(ship.gear[i], ship.level);
            ship.cargo = Data.StartingGoods();
            ship.cargo[Good.Ball] = Math.Max(ship.cargo[Good.Ball], Ammo.BallsFor(ship, Ammo.Outfit));
            ship.stripping = false;
            ship.mood = Data.StartingMood;
        }

        Ship fallen;
        /// <summary>Secondi di protezione rimasti dopo una rinascita, 0 se non c'è.</summary>
        public double shelter;
        /// <summary>Appena rinato nessuno lo cerca, finché non è lui a colpire.</summary>
        bool unnoticed;
        /// <summary>Appena rinato il giocatore non è né un bersaglio né un ostacolo.</summary>
        internal bool Ignored(Ship ship) => (unnoticed || Hidden) && ship.id == world.playerId;

        void UpdateBarrels(double dt)
        {
            var player = Player;
            var kept = new List<Barrel>();
            foreach (var barrel in world.barrels) if (Drift(barrel, player, dt)) kept.Add(barrel);
            world.barrels = kept;
        }

        /// <summary>Falso quando un barile è stato preso o è affondato.</summary>
        bool Drift(Barrel barrel, Ship player, double dt)
        {
            if (!barrel.lesson || !missions.Teaching) barrel.life -= dt;
            if (barrel.life <= 0) return false;
            if (player == null) return true;
            var away = M.Distance(player, barrel.At);
            if (away > Data.RadiusOf(player) + 2)
            {
                if (!barrel.drawn) return true;
                var move = Math.Min(1, BarrelPull * dt / away);
                barrel.x += (player.x - barrel.x) * move;
                barrel.z += (player.z - barrel.z) * move;
                return true;
            }
            if (barrel.good != null) return TakeLoot(player, barrel);
            player.gold += barrel.gold;
            Book("barili", barrel.gold);
            missions.Count("barrels");
            world.events.Add(new GameEvent(EventType.Pickup) { at = barrel.At, gold = barrel.gold });
            return false;
        }

        /// <summary>La merce ripescata va in stiva. Vero se ne resta in mare perché non c'è posto.</summary>
        bool TakeLoot(Ship player, Barrel barrel)
        {
            var id = barrel.good.Value;
            var taken = Data.Learning(player) ? barrel.amount : Math.Max(0, Math.Min(barrel.amount, Math.Floor((Data.StatsFor(player).hold - Progress.CargoUsed(player.cargo)) / Data.Of(id).size)));
            player.cargo[id] += taken;
            var full = taken < barrel.amount;
            // Mentre si resta sopra il barile l'avviso di stiva piena compare una volta sola.
            if (taken > 0 || !barrel.refused) world.events.Add(new GameEvent(EventType.Loot) { good = id, amount = taken, flag = full, at = barrel.At });
            barrel.amount -= taken;
            // Un barile preso a metà si conta quando è vuoto.
            if (!full) missions.Count("barrels");
            barrel.drawn = false;
            barrel.refused = full;
            return full;
        }

        void UpdateRespawns(double dt)
        {
            world.respawns = world.respawns.Where(r => StillWaiting(r, dt)).ToList();
            if (world.playerRespawn == null) return;
            world.playerRespawn -= dt;
            if (world.playerRespawn > 0 || fallen == null) return;
            var ship = fallen;
            var port = NearestPort(ship, world.siege?.portId);
            ship.At = Quay.ApproachTo(port, ship, Quay.OpenSide(world.islands, port));
            ship.hp = Data.StatsFor(ship).maxHp;
            ship.heading = port.dockHeading;
            ship.speed = 0;
            Halt(ship);
            world.ships.Add(ship);
            if (Data.Gentle) Regroup(port);
            fallen = null;
            world.playerRespawn = null;
            shelter = Shelter;
            unnoticed = true;
            world.events.Add(new GameEvent(EventType.Respawn));
        }

        /// <summary>Le navi che seguono il giocatore tornano con lui, con i danni che avevano: si fermano al largo del porto, dentro la zona sicura.</summary>
        void Regroup(Port port)
        {
            var place = 0;
            foreach (var mate in squadron.Mates(new Post(PostKind.Follow, 0)).ToList())
            {
                mate.At = navigator.NearestSea(OffDock(port, 16 * (place % 2 != 0 ? 1 : -1), 22 + 10 * place));
                mate.heading = port.dockHeading;
                mate.speed = 0;
                Halt(mate);
                place++;
            }
        }

        static void Halt(Ship ship)
        {
            ship.path = new List<Pt>();
            ship.targetId = null;
            ship.chasing = false;
            ship.dockPort = null;
            ship.docked = false;
        }

        bool StillWaiting(Respawn r, double dt)
        {
            r.left -= dt;
            if (r.left > 0) return true;
            var player = Player;
            var spawn = r.spawn;
            if (spawn.guards != null)
            {
                // Chi aspetta al molo per commerciare li vede tornare: altrimenti il porto non si riaprirebbe mai.
                var calm = player != null && Lodged(player) && player.dockPort == spawn.guards && !IsPrize(world.PortBy(spawn.guards));
                if (player != null && !calm && M.Distance(player, spawn.home) < RespawnDistance) return true;
                AddShip(Owner.Enemy, spawn);
                return false;
            }
            // Torna in un punto vicino alla sua zona, mai davanti agli occhi del giocatore.
            var angle = Random() * M.TAU;
            var far = Random() * spawn.roam * 2;
            var at = new Pt(spawn.home.x + M.Sin(angle) * far, spawn.home.z + M.Cos(angle) * far);
            if (player != null && M.Distance(player, at) < RespawnDistance) return true;
            // Più il giocatore è forte, più può tornare forte anche il nemico.
            var stronger = spawn.Copy();
            stronger.level += (int)Math.Floor(Random() * (1 + ((player?.level ?? 1) - 1) / 3.0));
            AddShip(Owner.Enemy, stronger, spawn.level).At = navigator.NearestTo(at, spawn.home);
            return false;
        }
    }
}
