using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public struct DayTime
    {
        /// <summary>Da 0 a 24.</summary>
        public double hour;
        public bool night;
        /// <summary>Quanto è già buio, da 0 a 1.</summary>
        public double dark;
        /// <summary>Qui il sole non sorge mai.</summary>
        public bool endless;
    }

    public static class Monsters
    {
        /// <summary>Un giorno dura otto minuti, di cui tre di notte.</summary>
        public const double Day = 480;
        /// <summary>Secondi dall'alba al tramonto.</summary>
        public const double Nightfall = 300;
        public const double Dusk = Nightfall / Day;
        const int LairCount = 10;
        /// <summary>Quanti in più nel mare dei mostri.</summary>
        const int MoreLairs = 6;
        /// <summary>Attorno al porto di partenza non ci sono covi, così chi comincia non ci finisce per caso.</summary>
        const double QuietStart = 190;
        const double LairRadius = 34;
        /// <summary>Secondi prima che un covo svuotato abbia un altro mostro.</summary>
        public const double LairRest = 300;

        /// <summary>Quanto è buio, da 0 a 1, con alba e tramonto graduali.</summary>
        public static double Darkness(double time)
        {
            var t = time % Day / Day;
            const double fade = 0.05;
            return Math.Max(0, Math.Min(1, Math.Min((t - Dusk) / fade, (1 - t) / fade)));
        }
        /// <summary>La parte del giorno in cui è notte.</summary>
        public const double NightShare = 1 - Dusk;
        /// <summary>Quanti secondi mancano al buio; zero se è già notte.</summary>
        public static double UntilNight(double time) => Math.Max(0, Dusk * Day - time % Day);
        /// <summary>Da quanti secondi è buio.</summary>
        public static double DarkFor(double time) => Math.Max(0, time % Day - Dusk * Day);
        public static bool IsNight(double time) => time % Day / Day >= Dusk;
        /// <summary>Il giorno in ore: il sole sorge alle 6 e tramonta alle 21.</summary>
        public const double DawnHour = 6, DuskHour = DawnHour + Dusk * 24;
        public static DayTime DayTimeAt(double time, bool endless = false) =>
            new DayTime { endless = endless, hour = (time % Day / Day * 24 + DawnHour) % 24, night = IsNight(time), dark = Darkness(time) };
        /// <summary>Lo stesso giorno, a un'altra ora.</summary>
        public static double AtHour(double time, double hour) => (Math.Floor(time / Day) + (hour - DawnHour + 24) % 24 / 24) * Day;

        /// <summary>La strada tra i primi due porti resta libera: è la prima rotta di chiunque.</summary>
        static bool NearRoute(Pt p, List<Pt> route)
        {
            for (var i = 1; i < route.Count; i++) if (Geo.FromLine(p, route[i - 1], route[i]) < LairRadius + Data.HuntMargin) return true;
            return false;
        }

        /// <summary>I covi sono fissi per tutta la partita: deboli verso il centro del mare, forti ai bordi.</summary>
        public static List<Lair> PlaceLairs(long map, Atlas atlas, int rise = 0, SeaRule? rule = null)
        {
            var islands = atlas.islands;
            var ports = atlas.ports;
            var waters = new Waters(islands.Concat(ports.Select(Quay.PierLand)).ToList(), Data.WorldSize);
            var wanted = LairCount + (rule == SeaRule.Beasts ? MoreLairs : 0);
            Pt first = Quay.TraderBerth(islands, ports.First(p => p.id == 1), 0), second = Quay.TraderBerth(islands, ports.First(p => p.id == 2), 0);
            var route = new List<Pt> { first };
            route.AddRange(waters.Find(first, second));
            route.AddRange(waters.Find(second, first));
            var state = map * 7919 + 13;
            var lairs = new List<Lair>();
            const double most = Data.WorldSize / 2 - LairRadius - 10;
            var stuck = 0;
            for (var tries = 0; lairs.Count < wanted && tries < 20_000; tries++)
            {
                // Uno per anello. Dove le isole non lasciano posto si cerca sempre più lontano dal proprio anello.
                var drift = (M.NextRandom(ref state) - 0.5) * (stuck++ / 40.0);
                var far = most * M.Clamp((lairs.Count + M.NextRandom(ref state) + drift) / wanted, 0, 1);
                var angle = M.NextRandom(ref state) * M.PI * 2;
                var at = new Pt(M.Sin(angle) * far, M.Cos(angle) * far);
                if (Geo.ShoreDistance(islands, at) < LairRadius + 12 ||
                    ports.Any(port => M.Distance(port.dock, at) < port.safeRadius + LairRadius + 20) ||
                    lairs.Any(lair => M.Distance(lair.At, at) < LairRadius * 3) ||
                    NearRoute(at, route) || M.Distance(ports[0].dock, at) < QuietStart) continue;
                stuck = 0;
                lairs.Add(new Lair
                {
                    x = at.x, z = at.z, id = lairs.Count + 1, r = LairRadius,
                    level = rise + (int)Math.Max(1, M.Round(1 + 9 * far / most + M.NextRandom(ref state) - 0.5)),
                    rest = LairRest,
                });
            }
            return lairs;
        }

        /// <summary>Nel primo mare i covi sono pochi e deboli, e nessuna rotta diretta tra i porti ci passa vicino.</summary>
        const int HomeCount = 2;
        /// <summary>Metri tra l'orlo di un covo del primo mare e la rotta più vicina: quanto un mostro può inseguire fuori dal covo.</summary>
        public const double OffRoute = Lairs.Leash + 2;

        /// <summary>I tratti di tutte le rotte dirette del primo mare: tra ogni coppia di porti, nei due versi, e da ogni porto ai varchi del secondo mare.</summary>
        static List<(Pt from, Pt to)> HomeRoutes(Atlas atlas)
        {
            // Il lato libero del molo si era scelto mentre l'isola nasceva: la partita lo sceglie a isola finita.
            foreach (var port in atlas.ports) port.openSide = 0;
            var lands = atlas.islands.Concat(atlas.ports.Select(Quay.PierLand)).ToList();
            // Ogni mercantile ha un posto suo accanto al molo, e da un posto all'altro la strada può cambiare lato di un'isola: si provano tutti, insieme.
            var found = new List<(Pt, Pt)>[Chart.PortsEach];
            System.Threading.Tasks.Parallel.For(0, found.Length, place =>
            {
                // Lo stesso navigatore della partita, così le strade sono proprio quelle che faranno le navi. Uno per posto: non si divide tra più lavori.
                var waters = new Navigator();
                waters.Open(1, lands);
                var routes = found[place] = new List<(Pt, Pt)>();
                void Trace(Pt from, Pt to)
                {
                    foreach (var p in waters.Find(from, to)) { routes.Add((from, p)); from = p; }
                }
                var berths = atlas.ports.Select(p => waters.NearestSea(Quay.TraderBerth(atlas.islands, p, place))).ToList();
                foreach (var from in berths)
                {
                    foreach (var to in berths) if (M.Distance(from, to) > 1) Trace(from, to);
                    foreach (var (leaving, entering) in Navigator.Mouths(1, 2)) { Trace(from, leaving); Trace(entering, from); }
                }
            });
            return found.SelectMany(r => r).ToList();
        }

        /// <summary>I covi del primo mare come sono stati salvati, o da trovare se la partita è nuova o di prima.</summary>
        internal static List<Lair> HomeLairs(Atlas atlas, double[] saved)
        {
            if (saved == null || saved.Length == 0 || saved.Length % 4 != 0) return PlaceHomeLairs(atlas);
            return Enumerable.Range(0, saved.Length / 4).Select(i => new Lair { x = saved[i * 4], z = saved[i * 4 + 1], r = saved[i * 4 + 2], level = (int)saved[i * 4 + 3], id = i + 1, rest = LairRest }).ToList();
        }
        /// <summary>I covi del primo mare: di livello 1 e 2, i più vicini al porto di partenza tra i posti lontani da ogni rotta. Se lo spazio non c'è, si stringono.</summary>
        public static List<Lair> PlaceHomeLairs(Atlas atlas)
        {
            var routes = HomeRoutes(atlas);
            var start = atlas.ports[0].dock;
            var lairs = new List<Lair>();
            for (var r = LairRadius; r >= 22 && lairs.Count < HomeCount; r -= 4)
            {
                var most = Data.WorldSize / 2 - r - 10;
                var free = new List<(Pt at, double far)>();
                for (var x = -most; x <= most; x += 8)
                    for (var z = -most; z <= most; z += 8)
                    {
                        var at = new Pt(x, z);
                        var far = M.Distance(start, at);
                        if (far < QuietStart || atlas.ports.Any(p => M.Distance(p.dock, at) < p.safeRadius + r + 20) ||
                            routes.Exists(l => Geo.FromLine(at, l.from, l.to) < r + OffRoute) || Geo.ShoreDistance(atlas.islands, at) < r + 12) continue;
                        free.Add((at, far));
                    }
                foreach (var (at, _) in free.OrderBy(f => f.far))
                {
                    if (lairs.Count == HomeCount) break;
                    if (lairs.Exists(l => M.Distance(l.At, at) < 160)) continue;
                    lairs.Add(new Lair { x = at.x, z = at.z, id = lairs.Count + 1, r = r, level = lairs.Count + 1, rest = LairRest });
                }
            }
            return lairs;
        }

        /// <summary>Probabilità al secondo di essere avvistati: conta il livello di entrambi.</summary>
        public static double HuntRate(double hunter, double prey) => 0.05 * hunter / (hunter + prey);
    }

    /// <summary>I covi e chi li abita.</summary>
    public sealed class Lairs
    {
        /// <summary>Parte dell'attesa dopo cui si scopre chi arriverà.</summary>
        const double Foreseen = 0.6;
        /// <summary>Al tramonto e all'alba un mostro si immerge e poco dopo ne emerge un altro.</summary>
        const double ChangeOver = 6;
        /// <summary>Quanto un mostro si allontana dal suo covo per inseguire.</summary>
        internal const double Leash = 28;
        /// <summary>Di notte escono quelli più forti.</summary>
        const int NightLevels = 2;
        const double KrakenChance = 1e-6;

        readonly Game game;
        Lair inside;
        public Lairs(Game game) { this.game = game; }

        public Lair Of(Ship beast) => game.world.lairs.Find(l => l.shipId == beast.id);

        /// <summary>Chi c'è adesso, o chi arriverà se si è già capito.</summary>
        public Resident ResidentOf(Lair lair)
        {
            var beast = game.world.ShipBy(lair.shipId);
            if (beast != null && beast.IsBeast) return new Resident(beast.category, beast.level);
            return lair.left < lair.rest * (1 - Foreseen) ? lair.next : null;
        }

        Resident Pick(Lair lair, bool night)
        {
            // Nel primo mare di notte non escono mostri più forti, e il Kraken non arriva.
            var calm = Data.Gentle && lair.sea == 1;
            if (!calm && game.Random() < KrakenChance)
            {
                var kraken = Data.Of(Category.Kraken).beast;
                return new Resident(Category.Kraken, kraken.low + (int)Math.Floor(game.Random() * (kraken.high - kraken.low + 1)));
            }
            var level = lair.level + (night && !calm ? NightLevels : 0);
            var able = Data.Beasts.Where(id =>
            {
                var beast = Data.Of(id).beast;
                return id != Category.Kraken && beast.low <= level && level <= beast.high && (beast.night == null || beast.night == night);
            }).ToList();
            return new Resident(able[(int)Math.Floor(game.Random() * able.Count)], level);
        }

        /// <summary>Se nel mare del covo è notte, adesso o tra un po'.</summary>
        bool NightAt(Lair lair, double seconds = 0) => Seas.NightIn(game.world.time + seconds, game.world.seas[lair.sea - 1].Rule);

        void Rest(Lair lair, double seconds)
        {
            lair.called = false;
            lair.shipId = null;
            lair.left = lair.rest = seconds;
            lair.next = Pick(lair, NightAt(lair, seconds));
        }

        /// <summary>Il covo in cui si trova un punto.</summary>
        public Lair Around(Pt p) => game.world.lairs.Find(l => M.Distance(l.At, p) < l.r);

        void Emerge(Lair lair, Category category, int level)
        {
            lair.shipId = game.AddShip(Owner.Enemy, new EnemySpawn(category, level, lair.x, lair.z, 15)).id;
            lair.next = null;
            game.world.events.Add(new GameEvent(EventType.Emerge) { at = lair.At });
        }

        /// <summary>Rimette nel suo covo il mostro con cui si stava combattendo.</summary>
        internal Ship Recall(Pt home, Category category, int level)
        {
            var lair = game.world.lairs.Find(l => M.Distance(l.At, home) < 1);
            if (lair == null) return null;
            Call(lair, category, level);
            lair.called = false;
            return game.world.ShipBy(lair.shipId);
        }

        /// <summary>Per le prove: fa emergere un mostro a scelta al posto di quello che c'è.</summary>
        public void Call(Lair lair, Category category, int? level = null)
        {
            var beast = Data.Of(category).beast;
            var gone = lair.shipId;
            game.world.Remove(s => s.id == gone);
            Emerge(lair, category, level ?? Math.Max(beast.low, Math.Min(beast.high, lair.level)));
            lair.called = true;
        }

        public void Step(double dt)
        {
            var world = game.world;
            foreach (var lair in world.lairs)
            {
                var night = NightAt(lair);
                var beast = world.ShipBy(lair.shipId);
                if (beast != null)
                {
                    var when = Data.Of(beast.category).beast.night;
                    if (lair.called || when == null || when == night || beast.targetId != null) continue;
                    world.Remove(s => s == beast);
                    world.events.Add(new GameEvent(EventType.Dive) { at = beast.At });
                    Rest(lair, ChangeOver);
                    continue;
                }
                // Il mostro di prima è stato ucciso.
                if (lair.shipId != null) Rest(lair, Monsters.LairRest);
                lair.left -= dt;
                if (lair.left > 0) continue;
                var next = lair.next ??= Pick(lair, night);
                Emerge(lair, next.category, next.level);
            }
            var player = game.Player;
            var now = player == null ? null : Around(player);
            if (now != null && now != inside) world.events.Add(new GameEvent(EventType.Lair) { lairId = now.id });
            inside = now;
        }

        /// <summary>Si muove appena, attacca chi entra nel covo e lo insegue per poco.</summary>
        public void Guide(Ship beast, double dt)
        {
            var world = game.world;
            var lair = Of(beast);
            if (lair == null) return;
            if (beast.targetId != null)
            {
                var target = world.ShipBy(beast.targetId);
                beast.aggro -= dt;
                if (target != null && beast.aggro > 0 && M.Distance(target, lair.At) < lair.r + Leash && !game.IsSafe(target) && !game.Ignored(target)) return;
                beast.targetId = null;
                beast.chasing = false;
                beast.path = new List<Pt> { beast.home };
                if (target != null) world.events.Add(new GameEvent(EventType.LostInterest) { shipId = beast.id });
                return;
            }
            foreach (var prey in world.ships)
            {
                if (prey.owner != Owner.Player || M.Distance(prey, lair.At) > lair.r || game.IsSafe(prey) || game.Ignored(prey) || game.Lodged(prey)) continue;
                if (Data.Gentle && lair.sea == 1 && world.RouteOf(prey.id) != null) continue;
                // La nave del giocatore è un'intrusa, un mercantile può passare inosservato.
                if (prey.id != world.playerId && !(game.Random() < Monsters.HuntRate(beast.level, prey.level) * (prey.category == Category.Cargo ? 1 - game.Mist : 1) * dt)) continue;
                game.Provoke(beast, prey.id);
                return;
            }
            // Gira attorno al covo senza fermarsi: c'è sempre già un punto dopo quello a cui sta andando.
            if (beast.path.Count > 1) return;
            var from = beast.path.Count > 0 ? beast.path[0] : beast.At;
            var way = beast.id % 2 != 0 ? 1 : -1;
            var angle = M.Atan2(from.x - lair.x, from.z - lair.z) + way * (0.7 + game.Random() * 0.5);
            var far = beast.roam * (0.75 + game.Random() * 0.6);
            beast.path.Add(new Pt(lair.x + M.Sin(angle) * far, lair.z + M.Cos(angle) * far));
        }
    }

    /// <summary>Gli attacchi dei mostri: ognuno ha il suo, con una preparazione, il colpo e il ritorno.</summary>
    public sealed class Assaults
    {
        /// <summary>Quanto in fretta gira un mostro, e quanto ci mette a cominciare: radianti al secondo.</summary>
        const double MostSpin = 1, SpinUp = 1.6;

        /// <summary>Un mostro comincia e finisce di girare un po' alla volta. `keen` è quanto è più agile del solito.</summary>
        public static void Swerve(Ship beast, double turn, double dt, double keen = 1)
        {
            var wanted = M.Clamp(turn * 1.4 * keen, -MostSpin * keen, MostSpin * keen);
            beast.spin += M.Clamp(wanted - beast.spin, -SpinUp * keen * dt, SpinUp * keen * dt);
            beast.heading += beast.spin * dt;
        }

        /// <summary>Il corpo di ogni mostro a livello 1, come cerchi: di lato, in avanti, raggio. I tentacoli sono morbidi e non contano.</summary>
        static readonly (double side, double ahead, double r)[][] bodies =
        {
            new (double, double, double)[] { (0, 0, 3.6), (3.8, 3.6, 1.9), (-3.8, 3.6, 1.9), (4.5, -0.5, 1.4), (-4.5, -0.5, 1.4) },
            new (double, double, double)[] { (0, 4.4, 1.1), (2.2, 4.4, 1), (-2.2, 4.4, 1), (0, 1, 1.4), (0, -3, 1.1), (0, -6.6, 0.9) },
            new (double, double, double)[] { (0.0, 0.0, 4.4) },
            new (double, double, double)[] { (0.0, 0.0, 3.6) },
            new (double, double, double)[] { (0, -0.6, 2.9), (0, 2.3, 2.4), (0, -5, 1.1) },
            new (double, double, double)[] { (0, 5.6, 1.6), (0, 2.4, 1.5), (0, -1, 1.5), (0, -5, 1.2), (0, -9, 0.8) },
            new (double, double, double)[] { (0.0, 0.0, 7.0) },
        };
        /// <summary>Acqua che resta sempre tra un mostro e il fasciame.</summary>
        const double Room = 0.35;

        static double SizeOf(Ship beast) => Data.ShipLength(beast.level) / Data.ShipLength(1);

        /// <summary>Il pezzo di chiglia più vicino a un punto, e quanto è largo lo scafo attorno. `along` sposta verso prua.</summary>
        static Circle Keel(Ship ship, Pt p, double along = 0)
        {
            var length = Data.ShipLength(ship.level);
            var half = length * Data.Of(ship.category).beam / 2;
            var most = length / 2 - half;
            double sin = M.Sin(ship.heading), cos = M.Cos(ship.heading);
            var at = M.Clamp((p.x - ship.x) * sin + (p.z - ship.z) * cos + along * length, -most, most);
            return new Circle(ship.x + sin * at, ship.z + cos * at, half);
        }

        /// <summary>Quanto manca perché un mostro tocchi lo scafo, negativo se ci è dentro, e da che parte sta.</summary>
        public static (double gap, double nx, double nz) GapTo(Ship beast, Ship ship)
        {
            var size = SizeOf(beast);
            double sin = M.Sin(beast.heading), cos = M.Cos(beast.heading);
            var best = (gap: double.PositiveInfinity, nx: 1.0, nz: 0.0);
            foreach (var (side, ahead, r) in bodies[beast.category - Category.Crab])
            {
                var p = new Pt(beast.x + (cos * side + sin * ahead) * size, beast.z + (cos * ahead - sin * side) * size);
                var near = Keel(ship, p);
                var d = M.Distance(p, near);
                var gap = d - near.r - r * size - Room;
                if (gap >= best.gap) continue;
                best = d > 0.01 ? (gap, (p.x - near.x) / d, (p.z - near.z) / d) : (gap, M.Cos(ship.heading), -M.Sin(ship.heading));
            }
            return best;
        }

        /// <summary>Il punto della fiancata da cui un mostro raggiunge la nave.</summary>
        public static Pt Flank(Ship ship, Pt from, double along = 0)
        {
            var near = Keel(ship, from, along);
            var d = M.Distance(near, from);
            if (d == 0) d = 1;
            return new Pt(near.x + (from.x - near.x) / d * near.r, near.z + (from.z - near.z) / d * near.r);
        }

        /// <summary>Quando arrivano i colpi e quanto dura tutto l'attacco, in secondi. `lockBy` è quanto prima il punto è ormai deciso.</summary>
        public struct Tempo { public double first, apart, after, lockBy; }
        public static Tempo TempoOf(Style style) =>
            style == Style.Slap ? new Tempo { first = 1.35, apart = 0.6, after = 1.1, lockBy = 0.2 } :
            style == Style.Claw ? new Tempo { first = 0.95, apart = 0, after = 1.7, lockBy = 0.24 } :
            style == Style.Shock ? new Tempo { first = 1.5, apart = 0.24, after = 0.9, lockBy = 0.05 } :
            new Tempo { first = 1.15, apart = 0.95, after = 0.6, lockBy = 0 };

        /// <summary>Quanta acqua può esserci tra il corpo e lo scafo perché un tentacolo, che non si allunga, arrivi, e quanta ne vuole il mostro. A livello 1.</summary>
        static (double far, double near)? GraspOf(Style style) => style == Style.Slap ? (2.2, 1) : style == Style.Shock ? (4.8, 3.2) : ((double, double)?)null;
        /// <summary>Chi ha tentacoli si avvicina a spinte: quanto va veloce rispetto a una nave tra una spinta e l'altra, e quanto in più nella spinta.</summary>
        const double Calm = 0.8, Burst = 1.2, JetEvery = 1.5;
        /// <summary>Dove cadono i tentacoli lungo la nave, dal primo al terzo e poi da capo.</summary>
        static readonly double[] spread = { -0.24, 0.26, 0.02 };
        /// <summary>Quanto può spostarsi la nave dopo che il colpo è partito prima di averlo schivato.</summary>
        const double Dodge = 2.6;
        static bool IsRunner(Style style) => style == Style.Ram || style == Style.Bite;
        public static Style StyleOf(Ship ship) => Data.Of(ship.category).beast.style;
        static HitLook LookOf(Style style) => (HitLook)((int)style + (int)HitLook.Slap);
        static double Spread(Style style, int i) => style == Style.Claw ? 0 : spread[i % spread.Length];

        readonly Game game;
        public Assaults(Game game) { this.game = game; }

        void Started(Ship beast) => game.world.events.Add(new GameEvent(EventType.Assault) { shipId = beast.id, style = StyleOf(beast), at = beast.At });

        /// <summary>Fa avanzare l'attacco di un mostro che colpisce da fermo.</summary>
        public void Step(Ship beast, double dt)
        {
            var style = StyleOf(beast);
            if (IsRunner(style)) return;
            var target = game.world.ShipBy(beast.targetId);
            var stats = Data.StatsFor(beast);
            var tempo = TempoOf(style);
            if (beast.assault != null)
            {
                var assault = beast.assault;
                assault.age += dt;
                if (assault.age > assault.length || target == null || target.id != assault.targetId || game.InSafeWater(target) ||
                    M.Distance(beast, target) > stats.range * 1.35 || Beyond(beast, target, 2.6)) { beast.assault = null; return; }
                if (style == Style.Spit) return;
                for (var i = assault.dealt; i < stats.cannons; i++) if (assault.age < tempo.first + i * tempo.apart - tempo.lockBy) assault.aims[i] = Flank(target, beast, Spread(style, i));
                if (assault.dealt >= stats.cannons || assault.age < tempo.first + assault.dealt * tempo.apart) return;
                var at = assault.aims[assault.dealt++];
                if (M.Distance(Flank(target, at), at) < Dodge && !Beyond(beast, target, 1.5)) game.Damage(target, stats.damage, beast.id, at, LookOf(style));
                else game.world.events.Add(new GameEvent(EventType.Splash) { at = at });
                return;
            }
            if (target == null || beast.reloadLeft > 0 || game.InSafeWater(target) || M.Distance(beast, target) > stats.range || !game.Bears(beast, target) || Beyond(beast, target, 1)) return;
            var length = tempo.first + (stats.cannons - 1) * tempo.apart + tempo.after;
            beast.reloadLeft = Math.Max(stats.reload, length + 0.5);
            beast.assault = new Assault { phase = Phase.Strike, length = length, targetId = target.id, side = game.Random() < 0.5 ? -1 : 1 };
            for (var i = 0; i < stats.cannons; i++) beast.assault.aims.Add(Flank(target, beast, Spread(style, i)));
            Started(beast);
            if (style == Style.Spit) for (var i = 0; i < stats.cannons; i++) game.Launch(beast, target, HitLook.Venom, tempo.first + i * tempo.apart);
        }

        /// <summary>Vero se lo scafo è più lontano di dove arrivano i tentacoli, contati `share` volte.</summary>
        static bool Beyond(Ship beast, Ship target, double share)
        {
            var grasp = GraspOf(StyleOf(beast));
            return grasp != null && GapTo(beast, target).gap > grasp.Value.far * share * SizeOf(beast);
        }

        /// <summary>Chi ha tentacoli va addosso alla nave a spinte, e quando è a un braccio di distanza le resta accanto.</summary>
        void Close(Ship beast, Ship target, double room, double dt)
        {
            var speed = Data.StatsFor(beast).speed;
            var near = room * SizeOf(beast);
            var off = M.AngleDelta(beast.heading, M.HeadingTo(beast, target));
            Swerve(beast, off, dt, 1.5);
            var thrust = M.Pow(Math.Max(0, M.Sin((game.world.tally.seconds / JetEvery + beast.id * 0.37) * M.TAU)), 1.5);
            var most = speed / Data.Of(beast.category).speed * (Calm + Burst * thrust);
            // Vicino conta quanto la nave si allontana: le sta dietro senza finirle addosso.
            var leaving = target.speed * M.Cos(M.AngleDelta(target.heading, beast.heading));
            var wanted = Math.Max(0, Math.Min(most, (GapTo(beast, target).gap - near) * 1.6 + leaving)) * Math.Max(0.1, M.Cos(off));
            beast.speed += M.Clamp(wanted - beast.speed, -9 * dt, 9 * dt);
            Advance(beast, dt);
        }

        static void Advance(Ship ship, double dt)
        {
            ship.x += M.Sin(ship.heading) * ship.speed * dt;
            ship.z += M.Cos(ship.heading) * ship.speed * dt;
        }

        /// <summary>Chi ha tentacoli o si lancia nuota da sé. Chi si lancia: rincorsa, carica, colpo, rimbalzo e da capo, senza mai fermarsi. Falso se non è il suo caso.</summary>
        public bool Swim(Ship beast, double dt)
        {
            var style = StyleOf(beast);
            var target = game.world.ShipBy(beast.targetId);
            var grasp = GraspOf(style);
            if (grasp != null)
            {
                if (target == null || !beast.chasing) return false;
                Close(beast, target, grasp.Value.near, dt);
                return true;
            }
            if (!IsRunner(style)) return false;
            if (target == null || !beast.chasing) { beast.assault = null; return false; }
            var ram = style == Style.Ram;
            // Da quanto lontano parte, quanto va più veloce del solito e quanto è agile.
            double run = ram ? 15 : 5.5, fast = ram ? 2.3 : 2, keen = ram ? 1.9 : 1.6;
            var stats = Data.StatsFor(beast);
            var speed = stats.speed;
            var assault = beast.assault ??= new Assault { phase = Phase.Approach, targetId = target.id };
            assault.age += dt;
            double TurnTo(Pt p) => M.AngleDelta(beast.heading, M.HeadingTo(beast, p));
            void Pace(double wanted, double haste) => beast.speed += M.Clamp(wanted - beast.speed, -haste * dt, haste * dt);
            void Go(Phase phase) { assault.phase = phase; assault.age = 0; }
            var gap = GapTo(beast, target).gap;
            // Mira a dove sarà la nave quando la raggiunge.
            var soon = Math.Min(1.2, Math.Max(0, gap) / (speed * fast));
            var ahead = new Pt(target.x + M.Sin(target.heading) * target.speed * soon, target.z + M.Cos(target.heading) * target.speed * soon);

            if (assault.phase == Phase.Approach)
            {
                Swerve(beast, TurnTo(target), dt, keen);
                Pace(speed, 6);
                if (gap < run * 1.25) Go(Phase.Aim);
            }
            else if (assault.phase == Phase.Away)
            {
                // Si allontana di lato, in un giro largo, così la prossima testata arriva da un'altra parte.
                var bearing = M.HeadingTo(target, beast) + assault.side * 0.7;
                var far = run + 12;
                Swerve(beast, TurnTo(new Pt(target.x + M.Sin(bearing) * far, target.z + M.Cos(bearing) * far)), dt, keen);
                Pace(speed * 1.15, 8);
                if (gap > run || assault.age > 4.5) Go(Phase.Aim);
            }
            else if (assault.phase == Phase.Aim)
            {
                var turn = TurnTo(ahead);
                Swerve(beast, turn, dt, keen);
                // Lo squalo gira stretto, la rana arretra a bocca aperta senza perdere di vista la nave.
                Pace(ram ? speed * 0.55 : gap < run ? -speed * 0.55 : 0, 9);
                if (Math.Abs(turn) < 0.22 && assault.age > 0.55 && (ram || gap > run * 0.75 || assault.age > 2.2))
                {
                    Go(Phase.Charge);
                    Started(beast);
                }
            }
            else if (assault.phase == Phase.Charge)
            {
                var turn = TurnTo(ahead);
                Swerve(beast, turn, dt, keen);
                Pace(speed * fast, 26);
                if (gap <= 0.25)
                {
                    var at = Flank(target, beast);
                    beast.speed = 0;
                    beast.spin = 0;
                    assault.side = game.Random() < 0.5 ? -1 : 1;
                    Go(ram ? Phase.Recoil : Phase.Hold);
                    assault.aims = new List<Pt> { at };
                    if (!game.InSafeWater(target)) game.Damage(target, stats.damage, beast.id, at, LookOf(style));
                }
                else if (assault.age > 3 || Math.Abs(turn) > 1.5) Go(ram ? Phase.Away : Phase.Aim);
            }
            else if (assault.phase == Phase.Hold)
            {
                // Resta attaccata con i denti e si fa trascinare.
                beast.x += M.Sin(target.heading) * target.speed * dt;
                beast.z += M.Cos(target.heading) * target.speed * dt;
                assault.aims[0] = Flank(target, beast);
                Swerve(beast, TurnTo(assault.aims[0]), dt, 1);
                if (assault.age > 0.9) Go(Phase.Recoil);
            }
            else
            {
                var left = Math.Max(0, 1 - assault.age / 0.8);
                beast.speed = -7 * left;
                if (left == 0) Go(ram ? Phase.Away : Phase.Aim);
            }
            Advance(beast, dt);
            return true;
        }

        /// <summary>Vero se tra due scafi c'è di mezzo un solo mostro: allora contano le sagome, non due cerchi.</summary>
        public static bool BeastAndShip(Ship a, Ship b) => a.IsBeast != b.IsBeast && a.category != Category.Tower && b.category != Category.Tower;
    }
}
