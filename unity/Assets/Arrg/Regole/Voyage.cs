using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>
    /// Il giro dello stress test, scena per scena: chi naviga dove, chi attacca chi, che ora è e che cosa inquadra la telecamera.
    /// Non sa nulla di grafica, usa una partita tutta sua e a ogni prova va nello stesso identico modo.
    /// </summary>
    public sealed class Voyage
    {
        /// <summary>Il mondo dello stress test: sempre questo, qualunque partita abbia chi gioca.</summary>
        public const long Seed = 21;
        /// <summary>Secondi: il gioco avanza a passi tutti uguali, così va allo stesso modo a 30 come a 144 fotogrammi al secondo.</summary>
        public const double Beat = 1 / 60.0;
        const double Most = 0.1, Gap = 40;
        const int Level = 10;
        public const int Home = 1, Lighthouse = 4;

        /// <summary>Il giro completo, la prova breve dei tre livelli, o quella di ogni voce.</summary>
        public enum Plan { Tour, Presets, Items }
        /// <summary>Come si guarda: come giocando, girando attorno a un'isola, camminando in paese, lungo le navi in fila, sulla mappa.</summary>
        public enum Look { Play, Isle, Street, Parade, Map }

        public struct Shot { public double at, height; public Pt? place; public Shot(double at, Pt? place, double height) { this.at = at; this.place = place; this.height = height; } }

        public sealed class Scene
        {
            public string name;
            public double seconds;
            public Look look;
            /// <summary>L'isola o il porto da guardare.</summary>
            public int id;
            /// <summary>Tappe della telecamera del gioco: senza un posto segue la nave.</summary>
            public Shot[] shots;
            /// <summary>L'ora nella prima e nella seconda metà: di giorno e di notte.</summary>
            public double day = 13, night = 22.5;
            public (double at, Action act)[] cues = new (double, Action)[0];
            /// <summary>Secondi all'inizio in cui la scena si assesta, senza misurare.</summary>
            public double lead;
            internal double start;
        }

        public readonly Game game;
        public readonly List<Scene> scenes;
        public readonly double seconds;
        public double time { get; private set; }
        public int scene { get; private set; }
        double rest, least = 1;
        readonly List<(double at, Action act)> cues;
        readonly List<Pt> legs = new List<Pt>();
        Pt spot, was;
        List<(Ship ship, double until)> foes = new List<(Ship, double)>();
        public List<Ship> parade { get; private set; } = new List<Ship>();
        readonly Dictionary<Ship, (Pt at, double heading)> before = new Dictionary<Ship, (Pt, double)>();
        readonly List<(Ship ship, Pt at, double heading)> real = new List<(Ship, Pt, double)>();

        /// <summary>Le navi della parata, dalla più piccola alla più grande.</summary>
        static readonly (Category, int)[] Row = { (Category.Flagship, 1), (Category.Cargo, 3), (Category.Bomb, 5), (Category.Ward, 7), (Category.Flagship, 10), (Category.Boss, 10) };
        public static Pt Berth(double i) => new Pt(255, 90 + i * Gap);
        public static int Ships => Row.Length;

        public Voyage(Plan plan = Plan.Tour)
        {
            game = Match();
            was = spot = game.Player.At;
            scenes = plan == Plan.Tour ? Tour() : Short(plan == Plan.Presets ? 12 : 24);
            foreach (var s in scenes) { s.start = seconds; seconds += s.seconds; }
            cues = scenes.SelectMany(s => s.cues.Select(c => (s.start + c.at, c.act))).OrderBy(c => c.Item1).ToList();
            Help();
            Shine();
        }

        /// <summary>Una partita che esiste solo per questo: una flotta, quattro porti, tre rotte, e un pezzo di mare mai visto.</summary>
        static Game Match()
        {
            var from = Chart.BoundsOf(1).From;
            var explored = new byte[Game.SeaCells * Game.SeaCells];
            for (var i = 0; i < explored.Length; i++)
            {
                double x = from.x + (i % Game.SeaCells + .5) * Vision.FogCell, z = from.z + (i / Game.SeaCells + .5) * Vision.FogCell;
                var fog = x > -190 && x < -45 && z > 120 && z < 330;
                explored[i] = (byte)(!fog && x < 330 && z > -430 ? 1 : 0);
            }
            var ports = new Game(Seed).world.ports;
            Pt Dock(int id) => ports.Find(p => p.id == id).dock;
            double Whole(Category c, int level) => Data.StatsFor(new Ship { category = c, level = level, points = Data.PointsFor(c, level), cargo = new Goods() }).maxHp;
            Goods Food(double food, double water = 0, double rum = 0) { var g = new Goods(); g[Good.Food] = food; g[Good.Water] = water; g[Good.Rum] = rum; return g; }
            SavedRoute Route(int level, int a, int b) => new SavedRoute
            {
                stops = new List<Stop> { new Stop { portId = a, load = Good.Food }, new Stop { portId = b } }, next = 1, renew = true, level = level,
                ship = new SavedTrader { x = Dock(a).x, z = Dock(a).z, level = level, hp = Whole(Category.Cargo, level), cargo = Food(20) },
            };
            SavedWarship Mate(Category c, int level, int i) => new SavedWarship
            {
                category = c, level = level, points = Data.PointsFor(c, level), hp = Whole(c, level), x = Dock(Home).x - 14 - i * 9, z = Dock(Home).z + (i % 2 != 0 ? 16 : -16), post = new Post(PostKind.Follow, 0),
            };
            var crew = Food(20, 20, 10);
            crew[Good.Ball] = 200;
            return new Game(Seed, new SavedGame
            {
                map = Seed,
                seas = new List<SavedSea> { new SavedSea { number = 1, map = Seed, generated = true, explored = explored } },
                player = new SavedPlayer { x = Dock(Home).x, z = Dock(Home).z, level = Level, points = Data.PointsFor(Category.Flagship, Level), hp = Whole(Category.Flagship, Level), gold = 1e6, mood = 90, dockPort = Home, cargo = crew },
                ports = new[] { Home, 5, 9, Lighthouse }.Select(id => new SavedPort { id = id, owner = Owner.Player, stock = Food(30), levels = new[] { 5, 5, 3, 4 }, garrison = new Garrison { ward = 1, bomb = 1, level = 4 } }).ToList(),
                routes = new List<SavedRoute> { Route(4, Home, 5), Route(6, 5, 9), Route(8, 9, Lighthouse) },
                fleet = new List<SavedWarship> { Mate(Category.Ward, 7, 0), Mate(Category.Bomb, 6, 1), Mate(Category.Ward, 4, 2) },
            }, () => 0);
        }

        /// <summary>Un punto del paese: metri dal molo verso terra, e di lato.</summary>
        public Pt Town(int id, double inland, double side = 0)
        {
            var p = game.world.PortBy(id);
            double s = M.Sin(p.dockHeading), c = M.Cos(p.dockHeading);
            return new Pt(p.dock.x - s * inland + c * side, p.dock.z - c * inland - s * side);
        }

        Action Go(params double[] at) => () =>
        {
            legs.Clear();
            for (var i = 0; i < at.Length; i += 2) legs.Add(new Pt(at[i], at[i + 1]));
            if (game.Player != null) game.Player.path.Clear();
        };
        Action Tough(double share) => () => { least = share; Help(); };

        List<Scene> Tour()
        {
            // La via del paese sta più in alto del mare: per averla al centro si guarda un po' più in là.
            Pt Street(double inland) { var p = Town(Home, inland, 1); return new Pt(p.x - 3.2, p.z - 3.2); }
            Scene Port(string name) => new Scene { name = name, seconds = 14, shots = new[] { new Shot(0, Street(11), 8), new Shot(5, Street(26), 9), new Shot(9, Street(24), 9), new Shot(14, Street(12), 26) } };
            Scene Isle(string name, int id) => new Scene { name = name, seconds = 14, look = Look.Isle, id = id };
            var sail = Go(-58, 10, -30, -45, 40, -80, 60, -140, -20, -165, -110, -150, -175, -120, -215, -90, -225, -30, -235, 40, -190, 60, -170, 0, -130, 60, -170, 90, -230, 60, -170, 20, -150, 80, -215, 30, -170, 60);
            return new List<Scene>
            {
                Port("Il porto di casa"),
                new Scene { name = "Tra la gente del paese", seconds = 16, look = Look.Street, id = Home, cues = new[] { (0.0, sail) } },
                Isle("L'isola dei campi", 1), Isle("L'isola delle miniere", 3), Isle("I cantieri e la segheria", 2), Isle("Il faro e il mulino", 4),
                new Scene { name = "In mare aperto con la scorta", seconds = 14, shots = new[] { new Shot(0, null, 34), new Shot(6, null, 58), new Shot(14, null, 30) } },
                new Scene { name = "Avanti e indietro in fretta", seconds = 8, shots = new[] { new Shot(0, null, 40), new Shot(1, null, 92), new Shot(2, null, 28), new Shot(3, null, 92), new Shot(4, null, 28), new Shot(5, null, 92), new Shot(6, null, 28), new Shot(8, null, 60) } },
                new Scene { name = "Le navi in fila", seconds = 20, look = Look.Parade, cues = new (double, Action)[] { (0, Muster), (19.9, Dismiss) } },
                new Scene
                {
                    name = "La battaglia", seconds = 28, shots = new[] { new Shot(0, null, 34), new Shot(6, null, 60), new Shot(14, null, 40), new Shot(21, null, 32), new Shot(28, null, 60) },
                    cues = new (double, Action)[] { (0, () => Ambush(12, 9)), (0.5, Go(-170, 110, -205, 150, -235, 110, -200, 80, -165, 115, -205, 150, -235, 110)), (1, Tough(.6)), (11, () => Wound(.25)), (15, Tough(.24)), (17, () => Wound(.03)), (27.9, Disperse) },
                },
                new Scene
                {
                    name = "I mostri", seconds = 20, shots = new[] { new Shot(0, null, 44), new Shot(9, null, 30), new Shot(15, null, 36), new Shot(20, null, 64) },
                    cues = new (double, Action)[] { (0, () => { Rouse(); game.RepairNow(); }), (1, Tough(.5)), (4, Go(-200, 90, -230, 120, -205, 150, -170, 120, -200, 95)), (19.9, Disperse) },
                },
                new Scene { name = "La mappa", seconds = 10, look = Look.Map, shots = new[] { new Shot(0, null, 420), new Shot(3, null, 420), new Shot(6, new Pt(0, 0), 1100), new Shot(10, null, 280) } },
                new Scene
                {
                    name = "Tutto insieme", seconds = 20, day = 16, shots = new[] { new Shot(0, null, 60), new Shot(5, null, 34), new Shot(10, null, 80), new Shot(15, null, 30), new Shot(20, null, 76) },
                    cues = new (double, Action)[] { (0, () => { Ambush(12, 12); Rouse(Category.Octopus, Category.Angler, Category.Shark, Category.Serpent); }), (1, Tough(.24)), (3, Go(-170, 60, -200, 30, -230, 70, -200, 100, -170, 70)), (19.9, Disperse) },
                },
                Port("Di nuovo il porto di casa, a caldo"),
            };
        }

        /// <summary>Tre posti che pesano in modo diverso, per confrontare in fretta delle regolazioni: gente e luci, fumo e navi, tanta terra insieme.</summary>
        List<Scene> Short(double each)
        {
            Shot[] Still(Pt? where, double height) => new[] { new Shot(0, where, height) };
            const double lead = 3;
            each += lead;
            return new List<Scene>
            {
                new Scene { name = "il porto di notte", seconds = each, lead = lead, day = 22, night = 22.6, shots = Still(Town(Home, 24, 1), 16) },
                new Scene
                {
                    name = "la battaglia", seconds = each, lead = lead, day = 21.5, night = 22, shots = Still(null, 46),
                    cues = new (double, Action)[] { (0, () => { game.Teleport(new Pt(-200, 60)); was = spot = game.Player.At; Ambush(12, 999); }), (0.1, Tough(.24)), (0.5, Go(-170, 60, -200, 30, -230, 70, -200, 100, -170, 70, -200, 30)), (each - .1, Disperse) },
                },
                new Scene { name = "tutta l'isola di giorno", seconds = each, lead = lead, day = 12, night = 12.5, shots = Still(Town(Home, 40), 120) },
            };
        }

        void Muster() => parade = Row.Select((r, i) => game.Summon(new EnemySpawn(r.Item1, r.Item2, Berth(i).x, Berth(i).z, 0))).ToList();
        void Dismiss() { game.Banish(parade.Select(s => s.id).ToList()); parade = new List<Ship>(); }

        /// <summary>Una cerchia di nemici che arriva da fuori dello schermo. `until` è dopo quanti secondi il primo può affondare.</summary>
        void Ambush(int count, double until)
        {
            var kinds = new[] { Category.Flagship, Category.Ward, Category.Bomb, Category.Flagship, Category.Cargo };
            for (var i = 0; i < count; i++) Enlist(kinds[i % kinds.Length], 1 + i * 3 % Level, (double)i / count * M.TAU + .4, 54, until + i * 1.4);
        }

        /// <summary>Chi combatte resta con poca vita: fumo, fuoco e poi i primi che affondano.</summary>
        void Wound(double share) { foreach (var (ship, _) in foes) ship.hp = Math.Min(ship.hp, Data.StatsFor(ship).maxHp * share); }

        /// <summary>Mostri che emergono attorno alla nave, non dalla parte di chi guarda.</summary>
        void Rouse(params Category[] kinds)
        {
            if (kinds.Length == 0) kinds = new[] { Category.Jelly, Category.Crab, Category.Octopus, Category.Angler, Category.Shark, Category.Serpent, Category.Kraken, Category.Shark, Category.Jelly };
            for (var i = 0; i < kinds.Length; i++)
            {
                var beast = Data.Of(kinds[i]).beast;
                var ship = Enlist(kinds[i], Math.Max(beast.low, Math.Min(beast.high, 6 + i)), Math.PI / 4 + 1.3 + (M.TAU - 2.6) * i / (kinds.Length - 1), 30 + i % 3 * 7, double.PositiveInfinity);
                game.world.events.Add(new GameEvent(EventType.Emerge) { at = ship.At });
            }
        }

        Ship Enlist(Category category, int level, double angle, double far, double until)
        {
            var ship = game.Summon(new EnemySpawn(category, level, spot.x + M.Sin(angle) * far, spot.z + M.Cos(angle) * far, 15) { fierce = true });
            foes.Add((ship, time + until));
            return ship;
        }

        void Disperse() { game.Banish(foes.Select(f => f.ship.id).ToList()); foes.Clear(); }

        /// <summary>Si spara a chi è più vicino, e prima di tutti a chi può già affondare.</summary>
        void Aim(Ship player)
        {
            foes = foes.Where(f => game.world.ShipBy(f.ship.id) != null).ToList();
            double Far((Ship ship, double until) f) => M.Distance(f.ship, player) + (time < f.until ? 40 : 0);
            if (foes.Count == 0) return;
            var best = foes.OrderBy(Far).First();
            var now = foes.FirstOrDefault(f => f.ship.id == player.targetId);
            if (now.ship == null || Far(best) < Far(now) - 15) player.targetId = best.ship.id;
        }

        void Help()
        {
            var s = scenes[scene];
            var seen = new List<Circle>();
            if (s.look == Look.Parade) seen.Add(new Circle(Berth((Row.Length - 1) / 2.0), 240));
            if (s.look == Look.Isle) seen.AddRange(game.world.islands.Where(i => i.id == s.id).Select(i => new Circle(i.center, i.radius + 80)));
            game.SetTrials(new Trials { supplies = true, clock = true, least = least, lookouts = seen });
        }

        /// <summary>Che ora mostra la scena: prima metà di giorno, poi il sole corre e la seconda metà è di notte.</summary>
        public double Hour
        {
            get
            {
                var s = scenes[scene];
                double t = Into / s.seconds, turn = Math.Min(.5, 1 / s.seconds), k = M.Clamp((t - .5 + turn) / (2 * turn), 0, 1);
                return (s.day + (s.night - s.day) * k * k * (3 - 2 * k) + t) % 24;
            }
        }
        /// <summary>Si è nella metà di notte.</summary>
        public bool Dark => Into > scenes[scene].seconds / 2;
        void Shine() => game.SetHour(Hour);

        public bool Done => time >= seconds;
        /// <summary>Secondi dall'inizio della scena.</summary>
        public double Into => time - scenes[scene].start;
        /// <summary>Lo stesso, senza scatti tra un passo e l'altro.</summary>
        public double Smooth => Math.Max(0, Into - Beat + rest);

        public void Advance(double dt, Action<GameEvent> tell)
        {
            rest += Math.Min(dt, Most);
            while (rest >= Beat && !Done)
            {
                rest -= Beat;
                Step();
                foreach (var e in game.world.events) tell?.Invoke(e);
                game.world.events.Clear();
            }
        }

        /// <summary>Arriva a un certo secondo senza disegnare nulla, per rivedere una scena sola.</summary>
        public void Skip(double to) { while (time < to && !Done) { Step(); game.world.events.Clear(); } }

        void Step()
        {
            before.Clear();
            foreach (var s in game.world.ships) before[s] = (s.At, s.heading);
            while (cues.Count > 0 && cues[0].at <= time) { var act = cues[0].act; cues.RemoveAt(0); act(); }
            var player = game.Player;
            if (player != null)
            {
                foreach (var (ship, until) in foes)
                {
                    if (ship.hp <= 0) continue;
                    (ship.targetId, ship.chasing, ship.aggro) = (player.id, true, 60);
                    if (time < until) ship.hp = Math.Max(ship.hp, Data.StatsFor(ship).maxHp * .2);
                }
                Aim(player);
                if (player.path.Count == 0 && legs.Count > 0) { var leg = legs[0]; legs.RemoveAt(0); game.SailTo(leg); }
                // L'esperienza farebbe crescere la nave a metà giro.
                player.xp = 0;
            }
            for (var i = 0; i < parade.Count; i++)
            {
                var s = parade[i];
                (s.At, s.heading, s.speed, s.targetId, s.chasing, s.hp) = (Berth(i), Math.PI / 2, 0, null, false, Data.StatsFor(s).maxHp);
                s.path.Clear();
            }
            game.Step(Beat);
            was = spot;
            if (game.Player != null) spot = game.Player.At;
            time += Beat;
            if (scene < scenes.Count - 1 && time >= scenes[scene + 1].start) { scene++; Help(); }
            Shine();
        }

        /// <summary>Tra un passo e l'altro le navi si disegnano a metà strada: il movimento resta liscio su ogni schermo. `Settle` le rimette a posto.</summary>
        public void Between()
        {
            var share = rest / Beat;
            foreach (var pair in before)
            {
                var (s, old) = (pair.Key, pair.Value);
                if (M.Distance(s.At, old.at) > 3) continue;
                real.Add((s, s.At, s.heading));
                s.At = new Pt(old.at.x + (s.x - old.at.x) * share, old.at.z + (s.z - old.at.z) * share);
                s.heading = old.heading + M.AngleDelta(old.heading, s.heading) * share;
            }
        }
        public void Settle() { foreach (var (s, at, heading) in real) (s.At, s.heading) = (at, heading); real.Clear(); }

        /// <summary>Che cosa inquadra la telecamera del gioco, o la mappa, e quanti metri di altezza si vedono.</summary>
        public (Pt at, double height) View
        {
            get
            {
                var shots = scenes[scene].shots;
                var share = rest / Beat;
                var ship = new Pt(was.x + (spot.x - was.x) * share, was.z + (spot.z - was.z) * share);
                var times = shots.Select(s => s.at).ToArray();
                double Glide(Func<Shot, double> of) => Voyage.Glide(times, shots.Select(of).ToArray(), Smooth);
                return (new Pt(Glide(s => (s.place ?? ship).x), Glide(s => (s.place ?? ship).z)), Math.Exp(Glide(s => Math.Log(s.height))));
            }
        }

        /// <summary>Una curva che passa per tutti i punti senza mai superarli: due tappe uguali di fila sono una sosta.</summary>
        public static double Glide(double[] times, double[] values, double t)
        {
            var last = times.Length - 1;
            if (t <= times[0]) return values[0];
            if (t >= times[last]) return values[last];
            var i = 0;
            while (t >= times[i + 1]) i++;
            double Slope(int n) => (values[n + 1] - values[n]) / (times[n + 1] - times[n]);
            double Tangent(int n)
            {
                if (n == 0 || n == last) return 0;
                double a = Slope(n - 1), b = Slope(n);
                return a * b <= 0 ? 0 : 2 * a * b / (a + b);
            }
            double lung = times[i + 1] - times[i], u = (t - times[i]) / lung, u2 = u * u, u3 = u2 * u;
            return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * lung * Tangent(i) + (3 * u2 - 2 * u3) * values[i + 1] + (u3 - u2) * lung * Tangent(i + 1);
        }
    }
}
