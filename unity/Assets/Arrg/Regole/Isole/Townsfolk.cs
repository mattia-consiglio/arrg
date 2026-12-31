using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole.Isole
{
    /// <summary>Cosa succede a quest'ora in un porto.</summary>
    public struct Hour
    {
        public bool rest;
        /// <summary>Quanti secondi mancano al buio; zero se non si sa.</summary>
        public double left;
        /// <summary>Si lavora alla produzione principale, e al passaggio successivo.</summary>
        public bool work, step;
        /// <summary>C'è una nave al molo.</summary>
        public bool ship;
    }

    /// <summary>Chi abita un porto: ognuno ha un mestiere, una casa e una giornata. Qui non c'è niente di disegnato, così si può provare da solo.</summary>
    public sealed class Townsfolk : IGround
    {
        /// <summary>Quanto la falce arriva davanti ai piedi.</summary>
        const double Blade = 1.2;
        /// <summary>Le due corsie del portone del magazzino: si entra da una, si esce dall'altra.</summary>
        /// <summary>Covoni a terra al massimo: oltre, chi falcia si ferma a portarli via.</summary>
        const int Most = 9;
        /// <summary>Dopo un'assenza si rifanno in fretta gli ultimi secondi, così nessuno compare dal nulla.</summary>
        const double CatchUp = 75, CatchStep = 0.25;
        /// <summary>Altezza del terreno da cui in su si cammina all'asciutto.</summary>
        const double DryLand = 0.6;
        /// <summary>Fin dove arriva l'onda più lunga sulla spiaggia, con un margine: chi lavora sta sopra.</summary>
        const double Surf = 1.3;
        /// <summary>L'incudine davanti al fabbro, il vaso davanti a chi annaffia, il tronco davanti al boscaiolo: quanto sono avanti.</summary>
        public const double AnvilAhead = 0.6, PotAhead = 0.98, LogAhead = 0.85;
        /// <summary>I colori di ciò che salta via lavorando.</summary>
        public const int Dust = 0xcdb48c, Drops = 0x9fd4e6, Splinters = 0xe3bd82, Shards = 0xb9c6cf, Sparks = 0xffb040;
        const int Fallen = 26;

        /// <summary>Un fascio appena falciato, che aspetta chi lo porti via.</summary>
        public sealed class Sheaf { public Pt at, local; public Crop crop; public double yaw; public bool taken; }
        /// <summary>Le foglie cadute davanti a una porta, in attesa della scopa.</summary>
        public sealed class Leaf { public Pt at; public double since, turn; }
        public sealed class House
        {
            public Pt door, inner;
            public double yaw, y;
            /// <summary>Dove si sta per annaffiare i fiori, se c'è posto.</summary>
            public Pt? stand;
            public Pt pot;
            public double potYaw;
            /// <summary>Quante persone stanno passando dalla porta.</summary>
            public int busy;
            /// <summary>A chi tocca passare dalla porta.</summary>
            public Person next;
            /// <summary>Qualcuno ne è uscito, da quando si guarda.</summary>
            public bool used;
            /// <summary>Quando è uscito l'ultimo.</summary>
            internal double left = -9;
            /// <summary>Chi aspetta di entrare, in ordine, e dove aspetta: di lato, così chi passa dalla porta ha la via libera.</summary>
            internal readonly List<Person> line = new List<Person>();
            internal List<Pt> row;
            /// <summary>Dove ci si ferma la sera a prendere il fresco, e chi c'è.</summary>
            internal List<Pt> porch;
            internal readonly Person[] sitting = new Person[4];
            /// <summary>Chi sta tornando: gli si lascia libera la porta.</summary>
            internal readonly HashSet<Person> bound = new HashSet<Person>();
        }
        /// <summary>L'incudine di un artigiano, di fianco alla bottega.</summary>
        public sealed class Bench { public Pt spot; public double yaw; public Person smith; }

        public readonly Quarter quarter;
        public readonly Land land;
        public readonly List<Person> people = new List<Person>();
        public readonly List<Crop> crops = new List<Crop>();
        public readonly List<Sheaf> sheaves = new List<Sheaf>();
        public readonly List<Leaf> leaves = new List<Leaf>();
        public readonly List<House> houses = new List<House>();
        public readonly List<Bench> benches = new List<Bench>();
        /// <summary>La fonderia e il carrello, se il porto li ha.</summary>
        public Forge forge;
        public Minecart cart;
        public double clock;

        /// <summary>Salta via qualcosa: da chi, e di che colore.</summary>
        public Action<Person, int> chip;
        readonly Random random;
        readonly Good? good;
        readonly HashSet<(int, int)> claimed = new HashSet<(int, int)>();
        /// <summary>Chi aspetta compagnia per parlare, e chi gli sta andando incontro.</summary>
        readonly List<Person> lonely = new List<Person>();
        readonly Dictionary<Person, Person> met = new Dictionary<Person, Person>();
        readonly List<Prop> added = new List<Prop>();
        bool forgeStep;
        Hour hour;
        double behind = CatchUp, seen = double.NaN;

        public Crowd Crowd { get; }
        public bool Foresight => land.Tidier;

        public Townsfolk(Quarter quarter, Land land, Crowd crowd, int day = 0)
        {
            turn = day; this.quarter = quarter; this.land = land; Crowd = crowd;
            var port = quarter.port;
            Pt site = quarter.site;
            var yaw = quarter.yaw;
            random = new Random(port.id * 7919 + 17 + day);
            foreach (var home in land.Homes(quarter))
            {
                var y = land.Ground(home.at);
                if (y < 0.35) continue;
                var plan = Land.PlanOf(Land.HouseModel(home.at, port.owner));
                Pt At(double side, double ahead) => Land.Facing(home.at, home.yaw, side, ahead);
                var house = new House { door = At(plan.off, plan.d / 2 + 1.3), inner = At(plan.off, plan.d / 2 - 0.15), yaw = home.yaw, y = y };
                // I vasi stanno di fianco alla casa, dal lato opposto alla porta. Chi annaffia sta davanti.
                var side = -Math.Sign(plan.off) * (plan.w / 2 + 0.55);
                house.pot = At(side, plan.d / 2 - 0.4);
                house.potYaw = home.yaw + Math.PI;
                var stand = At(side, plan.d / 2 - 0.4 + PotAhead);
                if (land.Free(stand) && !land.obstacles.Hit(house.pot.x, house.pot.z, 0.2)) house.stand = stand;
                houses.Add(house);
            }
            // Senza case all'asciutto si dorme in magazzino.
            if (houses.Count == 0) houses.Add(new House { door = Yard, inner = Yard, yaw = yaw, y = land.Ground(Yard) });
            good = port.makes?.good ?? port.turns?.to;

            foreach (var plot in land.Plots(quarter))
            {
                var crop = new Crop(plot);
                crops.Add(crop);
                // Le file sono a punti diversi: qualcuna è appena falciata, qualcuna ricresce.
                for (var row = 0; row < 6; row++) crop.Started(row, 0, (3 - row / 2) * 50);
            }
            Pt Front(double side, double ahead) => Land.Facing(site, yaw, side, ahead);
            // La porta di un mulino guarda sempre sottovento, non verso la strada.
            double Door(Good? made) => land.Hedged && made == Good.Flour ? Land.Downwind : yaw;
            var work = quarter.work;
            if (crops.Count > 0)
            {
                for (var i = 0; i < 2; i++) { var turn = i; Hire(me => ReapField(me, turn), Trade.Field); }
                for (var i = 0; i < 3; i++) Hire(GatherSheaf, Trade.Field);
            }
            else if (work == Work.Lumber)
            {
                foreach (var stump in land.props.Where(p => p.kind == PropKind.Stump && M.Distance(p.At, site) < 16).Take(3).ToList())
                    if (LogSpot(stump.At) is (Pt spot, Pt face)) Hire(me => Chop(me, spot, face), Trade.Rough);
            }
            else if (work == Work.Spring)
                for (var i = 0; i < 4; i++) { var k = i; var spot = Bank(k % 2 == 1 ? Front(4.4, 4.6) : Front(-1.5 - k, 5.4)); Hire(me => Fetch(me, spot, site), Trade.Rough); }
            else if (work == Work.Mine)
            {
                cart = new Minecart();
                Hire(PushCart, Trade.Mine);
                Hire(DigInside, Trade.Mine);
                foreach (var ahead in new[] { -1.0, 1.0 }) Hire(me => Scoop(me, Front(Minecart.Spill.x - 1.9, Minecart.Spill.z + ahead), Front(Minecart.Spill.x, Minecart.Spill.z)), Trade.Mine);
                // Chi stacca la vena a cielo aperto batte sulla parete, accanto all'ingresso.
                Hire(me => Stand(me, Gesture.Pick, Front(6, 3.1), Front(4.8, 1.6), false, true, Shards), Trade.Mine);
            }
            else if (work == Work.Craft)
            {
                var raw = port.turns == null ? new Good[0] : new[] { port.turns.from };
                if (good == Good.Ingot) Smelt(site, raw, false);
                else
                {
                    for (var i = 0; i < 3; i++) served.Add(Front(0.55 - i * 0.95, 6.4));
                    AddBench(Front(3.4, 6), good, false);
                    AddBench(Front(-5, 6.4), good, false);
                    for (var i = 0; i < 3; i++) { var k = i; Hire(me => Supply(me, Front(0.55 - k * 0.95, 6.4), Front(0.6, 0), raw, good, false), Trade.None, false); }
                }
            }
            else if (work == Work.Lighthouse)
            {
                Hire(me => Stand(me, Gesture.Broom, Ashore(Land.Facing(site, port.dockHeading, 2, 4), site), site, false, false, Dust));
                var mill = quarter.Mill;
                if (good != null) for (var i = 0; i < 3; i++) { var k = i; Hire(me => Supply(me, Land.Facing(mill, Door(Good.Flour), k - 1, 4.4), mill, port.turns == null ? new Good[0] : new[] { port.turns.from }, good, false), Trade.None, false); }
            }
            if (quarter.annex != null && port.step != null)
            {
                Pt By(double side, double ahead) => Land.Facing(quarter.annex.spot, Door(port.step.to), side, ahead);
                var raw = port.step.from.Select(f => f.good).ToArray();
                var to = port.step.to;
                var built = port.Level(WorksId.Step) > 0;
                if (to == Good.Ingot && built) Smelt(quarter.annex.spot, raw, true);
                else
                {
                    for (var i = 0; i < 2; i++) { var k = i; Hire(me => Supply(me, By(0.6 + k * 1.0, 6), quarter.annex.spot, raw, to, true), Trade.None, false); }
                    served.Add(By(0.6, 6)); served.Add(By(1.6, 6));
                    if (built) AddBench(By(-2.8, 6), to, true);
                }
            }
            if (port.shipyard)
                foreach (var (ahead, side) in new[] { (-1.0, 7.4), (2.0, -7.4) })
                    AddSaw(Dry(quarter.slip + ahead, Land.SlipSide + side), port.dockHeading, false, false, Surf);
            for (var i = 0; i < 2; i++) { var k = i; Hire(me => LoadShip(me, k), Trade.Rough); }
            Hire(Fish, Trade.Rough);
            Hire(SweepDoor, Trade.None, true);
            Hire(Idle, Trade.None, false);
            Hire(Idle, Trade.None, true);
            for (var i = 0; i < 2; i++) Hire(me => Play(me), Trade.Child);
            Hire(null, Trade.Watch, false);
            // Ma non più di quanti ne possono dormire nelle case: dalla porta si passa uno per volta, e in troppi qualcuno non esce mai.
            for (var i = 0; i < land.island.crowd && people.Count < houses.Count * 9; i++) Hire(Idle, Trade.None, i % 2 == 0);
            // Tre facchini per i carretti, dove un carretto si ferma: un pezzo a testa.
            if (quarter.depot != null && Wagon.Serves(land, quarter)) 
            {
                for (var i = 0; i < Wagon.Most; i++) { var k = i; Hire(me => Haul(me, k), Trade.Porter); }
                for (var i = 0; i < 2; i++) Hire(null, Trade.Carter, false);
            }
            // Incudini e forme sono ostacoli nuovi.
            land.walks.Forget();
        }

        /// <summary>Se ne vanno tutti: il porto ha cambiato padrone o si è costruito qualcosa.</summary>
        public void Leave()
        {
            foreach (var p in people) Crowd.Leave(p);
            foreach (var p in added) land.obstacles.Remove(p);
            if (added.Count > 0) land.walks.Forget();
        }

        /// <summary>Si chiama solo per i porti vicini a chi guarda: negli altri non si muove nessuno. Vero se è tutto pronto da disegnare. `patience` dice se c'è ancora tempo per recuperare.</summary>
        public bool Update(double time, double dt, Hour now, Func<bool> patience = null)
        {
            hour = now;
            if (double.IsNaN(seen)) Begun(time);
            if (!double.IsNaN(seen) && time - seen > 3) behind = Math.Min(CatchUp, time - seen);
            seen = time;
            foreach (var p in people) Crowd.Mark(time, p);
            if (behind > 0)
            {
                do { Tick(CatchStep, false); behind -= CatchStep; } while (behind > 0 && (patience == null || patience()));
                if (behind > 0) return false;
                // Intanto chi veniva da parti diverse può essersi trovato tutto allo stesso incrocio: nessuno li ha ancora visti.
                if (settling) { settling = false; Thin(3.5, 5); }
            }
            Tick(dt, true);
            return true;
        }

        /// <summary>Da quanto è cominciata la giornata quando si arriva, e per quanto poi ci si muove davvero, così chi si è trovato vicino si scansa.</summary>
        const double Already = 170, Settling = 10;

        /// <summary>
        /// Chi arriva trova il paese già al lavoro: ognuno dove il suo mestiere lo vuole a quest'ora, e non tutti sulla porta di casa.
        /// La giornata si fa in fretta, un impegno alla volta, nell'ordine in cui succedono.
        /// </summary>
        void Begun(double time)
        {
            behind = Settling;
            settling = true;
            var from = clock;
            var until = clock + Already;
            foreach (var p in people) p.due = clock;
            void Go(double to)
            {
                while (clock < to)
                {
                    var dt = Math.Min(0.5, to - clock);
                    clock += dt;
                    foreach (var crop in crops) crop.Update(clock, dt);
                    cart?.Tick(dt);
                    forge?.Tick(dt, forgeStep ? hour.step : hour.work);
                }
            }
            for (var leaps = 0; leaps < 60 * people.Count; leaps++)
            {
                var next = people[0];
                foreach (var p in people) if (p.due < next.due) next = p;
                if (next.due >= until) break;
                Go(next.due);
                next.Leap(clock, this);
            }
            Go(until);
            // Prima chi lavora, che non si può spostare.
            foreach (var p in people.OrderByDescending(p => p.Busy)) { p.Catch(clock, this); Crowd.Mark(time, p); }
            // E se in un punto sono già in tanti, gli altri cominciano da casa e ci arrivano a poco a poco.
            Thin(7, 4);
        }

        /// <summary>Le persone appena arrivate si stanno ancora scostando, e nessuno le ha viste.</summary>
        bool settling;
        /// <summary>Dove sono già in tanti ne restano pochi: gli altri cominciano da casa e arrivano a poco a poco.</summary>
        void Thin(double wide, int most)
        {
            foreach (var p in people)
            {
                if (p.hidden) continue;
                var near = people.Where(o => !o.hidden && !o.crowded && M.Distance(o.At, p.At) < wide).OrderBy(o => o.Busy).ToList();
                for (var i = 0; i < near.Count - most && !near[i].Busy; i++) near[i].crowded = true;
            }
            // Chi stava già passando dalla porta la tiene occupata: esce per primo, senza aspettare chi vuole entrare.
            for (var i = 0; i < people.Count; i++) if (people[i].crowded && houses.Count > 0) { var home = houses[i % houses.Count]; var passing = people[i].Passing; people[i].Home(home.inner, home.door, this, () => Vacant(home, passing)); }
        }

        void Tick(double dt, bool live)
        {
            clock += dt;
            foreach (var crop in crops) crop.Update(clock, dt);
            cart?.Tick(dt);
            forge?.Tick(dt, forgeStep ? hour.step : hour.work);
            foreach (var p in people)
            {
                p.Evening(hour.rest);
                p.hurry = p.ended && (hour.rest || hour.left > 0 && hour.left < 25);
                if (Late(p)) p.Dusk();
            }
            Crowd.Untangle(this);
            foreach (var p in people)
            {
                double x = p.x, z = p.z;
                p.Update(dt, this, live ? chip : null);
                p.Drift(p.x - x, p.z - z, dt);
            }
        }

        // --- Il terreno ---

        public List<Pt> Reach(Pt a, Pt b, Person who)
        {
            // Chi si è scostato fin contro un muro prima se ne stacca: cercando da lì la strada taglierebbe lo spigolo.
            var from = land.obstacles.Away(a, Land.Elbows + 0.02);
            var to = land.obstacles.Free(b, Land.Elbows);
            // Un angolino tra uno scoglio e la fonte può avere un'uscita più stretta delle caselle con cui si cerca la strada: chi non riesce ad andarsene la cerca passo per passo.
            if ((who.Jammed > 8 || who.Pent > 12) && land.walks.Penned(from) && Wriggle(a, who) is List<Pt> out_)
            {
                var away = out_[out_.Count - 1];
                out_.AddRange(Passable(land.walks.Path(away, to, who.Taste, null, null), away, to, who, null, null).Skip(1));
                return out_;
            }
            var path = land.walks.Path(from, to, who.Taste, null, null);
            // Un carretto fermo non si scansa: se sta sulla strada se ne cerca una che gli giri attorno.
            // Lo stesso con la gente ferma, che però si scansa: si gira al largo solo se non è molto più lungo.
            var standing = Crowd.Standing(path, Land.Elbows + 0.05);
            // Chi ci sta già accanto, o deve arrivarci accanto, non è "dentro": altrimenti nessuna strada andrebbe bene.
            if (standing != null) for (var i = 0; i < standing.Count; i++) standing[i] = (standing[i].at, Math.Max(0.1, Math.Min(standing[i].r, Math.Min(M.Distance(standing[i].at, from), M.Distance(standing[i].at, to)) - 0.08)));
            // Chi gira in tondo ha davanti qualcuno che lavora e non si scosta: è come un muro.
            if (who.Jammed > 6) foreach (var p in people) if (p != who && !p.hidden && p.Busy && M.Distance(p.At, a) is var far && far < 5 && far > 0.8) (standing = standing ?? new List<(Pt, double)>()).Add((p.At, Math.Min(0.35 + Land.Elbows, far - 0.1)));
            var queued = Crowd.Queued(who, path);
            if (standing != null || queued != null) path = land.walks.Path(from, to, who.Taste, standing, queued);
            if (who.Jammed > 8 || who.Pent > 15) path = Passable(path, from, to, who, standing, queued);
            if (from.x != a.x || from.z != a.z) path.Insert(0, a);
            return path;
        }

        /// <summary>
        /// Le caselle con cui si cerca la strada sono larghe, e a volte ne uniscono due con in mezzo una fessura dove una persona non passa.
        /// Chi ci è rimasto davanti la considera un muro, e cerca un'altra strada.
        /// </summary>
        List<Pt> Passable(List<Pt> path, Pt from, Pt to, Person who, List<(Pt at, double r)> standing, List<Pt> queued)
        {
            var walls = standing == null ? new List<(Pt at, double r)>() : new List<(Pt at, double r)>(standing);
            var way = path;
            for (var turn = 0; turn < 20; turn++)
            {
                if (!(Slit(way, who) is Pt slit)) return way;
                walls.Add((slit, Math.Max(0.1, Math.Min(0.5, Math.Min(M.Distance(slit, from), M.Distance(slit, to)) - 0.08))));
                way = land.walks.Path(from, to, who.Taste, walls, queued);
            }
            return path;
        }
        /// <summary>Il primo punto troppo stretto nei prossimi cinque metri di strada.</summary>
        Pt? Slit(List<Pt> way, Person who)
        {
            var gone = 0.0;
            for (var i = 1; i < way.Count && gone < 5; i++)
            {
                var far = M.Distance(way[i - 1], way[i]);
                for (var s = 0.0; s < far && gone + s < 5; s += 0.1)
                {
                    if (gone + s < 0.3) continue;
                    var p = new Pt(way[i - 1].x + (way[i].x - way[i - 1].x) * s / far, way[i - 1].z + (way[i].z - way[i - 1].z) * s / far);
                    if (M.Distance(p, way[way.Count - 1]) > 0.5 && !((IGround)this).Dry(p, who) && ((IGround)this).Gap(p) < 0.2) return p;
                }
                gone += far;
            }
            return null;
        }

        /// <summary>La via d'uscita da un angolino chiuso, a passi di venti centimetri e fino a quattro metri. Null se è chiuso davvero.</summary>
        List<Pt> Wriggle(Pt a, Person who)
        {
            const double pace = 0.2;
            const int far = 20;
            var came = new Dictionary<(int, int), (int, int)> { [(0, 0)] = (0, 0) };
            var open = new Queue<(int i, int j)>();
            open.Enqueue((0, 0));
            Pt At((int i, int j) c) => new Pt(a.x + c.i * pace, a.z + c.j * pace);
            while (open.Count > 0)
            {
                var c = open.Dequeue();
                if (Math.Abs(c.i) + Math.Abs(c.j) > 4 && ((IGround)this).Dry(At(c), who) && !land.walks.Penned(At(c)))
                {
                    var way = new List<Pt>();
                    for (var k = c; k != (0, 0); k = came[k]) way.Add(At(k));
                    way.Add(a);
                    way.Reverse();
                    return way;
                }
                for (var t = 0; t < 4; t++)
                {
                    var n = (i: c.i + (t == 0 ? 1 : t == 1 ? -1 : 0), j: c.j + (t == 2 ? 1 : t == 3 ? -1 : 0));
                    if (Math.Abs(n.i) > far || Math.Abs(n.j) > far || came.ContainsKey(n)) continue;
                    // I primi passi possono essere stretti quanto il posto in cui si è finiti.
                    if (!((IGround)this).Dry(At(n), who) && !(Math.Abs(n.i) + Math.Abs(n.j) < 5 && ((IGround)this).Gap(At(n)) > 0.2)) continue;
                    came[n] = c;
                    open.Enqueue(n);
                }
            }
            return null;
        }

        /// <summary>Dove si poggiano i piedi: il ponte del molo, il pavimento del magazzino oppure il terreno.</summary>
        public double Floor(Pt p)
        {
            var port = quarter.port;
            double sin = Math.Sin(port.dockHeading), cos = Math.Cos(port.dockHeading), dx = p.x - port.dock.x, dz = p.z - port.dock.z;
            var ground = land.Ground(p);
            if (cart != null)
            {
                // Dentro la galleria il pavimento sale.
                double mx = p.x - quarter.site.x, mz = p.z - quarter.site.z;
                var deep = mx * Math.Sin(quarter.yaw) + mz * Math.Cos(quarter.yaw);
                if (deep < 2.3 && Math.Abs(mx * Math.Cos(quarter.yaw) - mz * Math.Sin(quarter.yaw)) < 1.5) ground += Minecart.Climb(deep);
            }
            if (-(dx * sin + dz * cos) - 9 < 5.2 && Math.Abs(dx * cos - dz * sin) < 1.8) return Math.Max(ground, Land.Deck);
            var depot = quarter.depot;
            return depot != null ? ground + depot.Rise(p) : ground;
        }

        public bool Open(Pt p, double heading)
        {
            double sin = Math.Sin(heading), cos = Math.Cos(heading);
            for (var ahead = 0.0; ahead < 2; ahead += 0.8)
                if (land.obstacles.Hit(p.x + sin * ahead - cos * Person.Right, p.z + cos * ahead + sin * Person.Right, Land.Elbows + 0.2)) return false;
            return true;
        }
        bool IGround.Splashed(Pt p) => Wet(p);
        double IGround.Gap(Pt p) => land.obstacles.Gap(p.x, p.z, 0.5, out _);
        bool IGround.Ashore(Pt p) => land.Ground(p) > 0.35 || Floor(p) < land.Ground(p) + 0.1;
        bool IGround.Dry(Pt p, Person who) => (who.trade == Trade.Field || !land.Hedged || !land.InCrop(p, -0.05)) && Beside(p, who.Jammed > 12 ? 0.225 : 0.25) && Floor(p) > 0.35;
        /// <summary>Chi gira in tondo passa più stretto: a filo delle cose, ma senza entrarci.</summary>
        bool Beside(Pt p, double room) => !land.obstacles.Hit(p.x, p.z, room) && land.obstacles.Gap(p.x, p.z, 0.25, out _) > room - 0.015;

        /// <summary>All'asciutto anche con l'onda più grossa: qui ci si può fermare a lavorare.</summary>
        bool Firm(Pt p) => land.Ground(p) >= DryLand && !Wet(p);
        /// <summary>L'onda arriva fin qui? Sul molo no: sta alto sopra il mare.</summary>
        internal bool Wet(Pt p) => land.Washed(p) && Floor(p) < land.Ground(p) + 0.1;
        /// <summary>Se lì arriva l'onda, si sta più vicini alla bottega: il primo punto asciutto e libero andando verso di lei.</summary>
        Pt Ashore(Pt spot, Pt shop) => Ashore(spot, shop, Solid) ?? Ashore(spot, shop, Firm) ?? spot;
        Pt? Ashore(Pt spot, Pt shop, Func<Pt, bool> fine)
        {
            for (var t = 0.0; t < 0.5; t += 0.05)
            {
                var p = new Pt(spot.x + (shop.x - spot.x) * t, spot.z + (shop.z - spot.z) * t);
                if (fine(p) && !land.obstacles.Hit(p.x, p.z, 0.5)) return p;
            }
            // Dritto non c'è posto: si prova di fianco, restando attorno alla bottega.
            var wide = M.Distance(spot, shop);
            var turn = Math.Atan2(spot.x - shop.x, spot.z - shop.z);
            for (var k = 1; k < 16; k++)
                for (var side = -1; side < 2; side += 2)
                    foreach (var far in new[] { 1, 0.85 })
                    {
                        var p = new Pt(shop.x + Math.Sin(turn + side * k * 0.12) * wide * far, shop.z + Math.Cos(turn + side * k * 0.12) * wide * far);
                        if (fine(p) && land.Free(p) && !land.obstacles.Hit(p.x, p.z, 0.5) && !land.OnTrack(p, 1.9)) return p;
                    }
            // Ancora niente: tutto il giro della bottega, anche un po' più stretti o più lontani.
            for (var k = 0; k < 40; k++)
                foreach (var far in new[] { 1, 1.2, 0.8, 1.45, 1.7 })
                {
                    var angle = turn + (k % 2 == 0 ? 1 : -1) * ((k + 1) / 2) * M.TAU / 40;
                    var p = new Pt(shop.x + Math.Sin(angle) * wide * far, shop.z + Math.Cos(angle) * wide * far);
                    if (fine(p) && land.Free(p) && !land.obstacles.Hit(p.x, p.z, 0.4) && !land.InCrop(p, 0.3)) return p;
                }
            return null;
        }
        /// <summary>Un punto del paese all'asciutto: dove la costa rientra si va verso l'interno.</summary>
        Pt Dry(double inland, double side)
        {
            var spot = quarter.At(inland, side);
            for (var more = 1; more < 24 && !Firm(spot); more++) spot = quarter.At(inland + more, side);
            return spot;
        }
        Pt Yard => quarter.depot?.yard ?? Dry(18, 3);

        void Block(Pt at, double trunk)
        {
            var prop = new Prop { x = at.x, z = at.z, trunk = trunk };
            added.Add(prop);
            land.obstacles.Add(prop);
        }

        // --- Chi c'è ---

        readonly int turn;
        Person Hire(Func<Person, IEnumerable<Act>> day, Trade trade = Trade.None, bool? woman = null)
        {
            var id = people.Count;
            var seed = quarter.port.id * 31 + id + turn * 1000;
            var luck = Noise.Hash(seed, 5, 0);
            // Dove si scava, si batte il ferro o si sollevano pesi i modelli sono uomini.
            var her = woman ?? (trade == Trade.None && Noise.Hash(seed, 1, 77) < 0.5);
            var me = new Person(trade, luck, (trade == Trade.Child ? 0.94 : 0.96) + Noise.Hash(seed, 3, 77) * 0.08, her);
            var home = houses[id % houses.Count];
            me.Place(home.inner, home.y);
            me.routine = (trade == Trade.Watch ? Watch(me, home) : trade == Trade.Carter ? Drive(me, home) : Live(me, home, day)).GetEnumerator();
            people.Add(me);
            Crowd.Join(me);
            return me;
        }

        /// <summary>Un tronco e il suo boscaiolo accanto a un ceppo, dove c'è posto per tutti e due.</summary>
        (Pt spot, Pt face)? LogSpot(Pt stump)
        {
            for (var k = 0; k < 16; k++)
            {
                double a = k / 16.0 * M.TAU, r = 1.7;
                var spot = new Pt(stump.x + Math.Sin(a) * r, stump.z + Math.Cos(a) * r);
                // Si lavora di fianco al ceppo, mai con il tronco sopra.
                var turn = a + Math.PI / 2;
                // Un metro d'asciutto tutto attorno: chi arriva o si scansa non deve finire dove passa l'onda.
                // Il pavimento di un magazzino sembra uno spiazzo libero: lì dentro non si taglia la legna.
                if (Solid(spot) && Fits(spot, turn, LogAhead, 0.6) && !Threshold(spot)) return (spot, Land.Facing(spot, turn, 0, 2));
            }
            return null;
        }
        /// <summary>Lo spiazzo davanti a un magazzino, o a una porta: lì si fa la fila, e chi ci lavorasse chiuderebbe il passaggio a tutti.</summary>
        bool Threshold(Pt p)
        {
            if (!land.Hedged) return false;
            // Nemmeno davanti alla porta di una casa: chi ci abita resterebbe chiuso dentro tutto il giorno.
            if (houses.Exists(h => M.Distance(h.door, p) < 2.6)) return true;
            foreach (var q in land.quarters)
            {
                if (q.depot == null) continue;
                if (q.depot.Within(p)) return true;
                double dx = p.x - q.depot.Face.x, dz = p.z - q.depot.Face.z, sin = Math.Sin(q.depot.yaw), cos = Math.Cos(q.depot.yaw), ahead = dx * sin + dz * cos;
                if (ahead > 0 && ahead < 8.5 && Math.Abs(dx * cos - dz * sin) < 5.5) return true;
            }
            return false;
        }
        /// <summary>Un passaggio tra due cose: chi ci lavorasse in mezzo lo chiuderebbe.</summary>
        bool Narrow(Pt p)
        {
            if (!land.Hedged) return false;
            for (var k = 0; k < 8; k++)
            {
                double Room(int way)
                {
                    for (var r = 0.4; r < 2.8; r += 0.3) if (land.obstacles.Hit(p.x + Math.Sin(k * Math.PI / 8) * r * way, p.z + Math.Cos(k * Math.PI / 8) * r * way, 0.1)) return r;
                    return 9;
                }
                if (Room(1) + Room(-1) < 4.2) return true;
            }
            return false;
        }
        /// <summary>C'è posto per chi lavora e per ciò che ha davanti?</summary>
        bool Fits(Pt spot, double turn, double ahead, double room)
        {
            var work = Land.Facing(spot, turn, 0, ahead);
            return !Threshold(spot) && !Threshold(work) && land.Free(spot) && !land.OnRoad(spot, 3) && !land.OnRoad(work, 3) && !land.obstacles.Hit(work.x, work.z, room) && Firm(work) && Firm(spot) && Math.Abs(land.Ground(work) - land.Ground(spot)) < 0.3;
        }

        /// <summary>Dove si posano i carichi davanti a una bottega: chi sega sta più in là, o chi arriva gli finisce addosso.</summary>
        readonly List<Pt> served = new List<Pt>();
        /// <summary>Un artigiano al suo banco, di fianco alla bottega: chi lavora il legno sega, gli altri battono sull'incudine.</summary>
        void AddBench(Pt spot, Good? makes, bool step)
        {
            if (makes == Good.Plank || makes == Good.Rum) { AddSaw(spot, quarter.yaw + Math.PI / 2, true, step); return; }
            var yaw = quarter.yaw;
            // Davanti alla porta di una casa no: si prova un po' più in là, e se non c'è posto il banco non si mette.
            bool Room(Pt p, Pt s) => !land.obstacles.Hit(p.x, p.z, 0.35) && land.Free(s) && !land.OnRoad(s, 3) && Firm(s) && Firm(p);
            var stand = Land.Facing(spot, yaw, 0, AnvilAhead);
            if (!Room(spot, stand)) return;
            if (Threshold(stand))
            {
                var first = spot; var found = false;
                foreach (var (side, ahead) in new[] { (1.5, 0.0), (-1.5, 0.0), (0.0, 1.5), (0.0, -1.5), (3.0, 0.0), (-3.0, 0.0), (0.0, 3.0), (2.2, 2.2), (-2.2, 2.2) })
                {
                    spot = Land.Facing(first, yaw, side, ahead); stand = Land.Facing(spot, yaw, 0, AnvilAhead);
                    if (Room(spot, stand) && !Threshold(stand) && !Threshold(spot)) { found = true; break; }
                }
                if (!found) return;
            }
            Block(spot, 0.2);
            var bench = new Bench { spot = spot, yaw = yaw + Math.PI };
            benches.Add(bench);
            bench.smith = Hire(me => Stand(me, Gesture.Hammer, stand, spot, step, true, Sparks), Trade.Fire);
        }

        /// <summary>Chi sega un tronco sui cavalletti: cerca lì attorno un posto dove ci stia tutto.</summary>
        /// <summary>`dry`: quanto dev'essere alto il terreno. Sulla spiaggia l'onda sale più su del mare calmo.</summary>
        void AddSaw(Pt near, double yaw, bool job, bool step, double dry = DryLand)
        {
            // Chi lavora si ferma a qualche centimetro dal punto: un margine, o i piedi finiscono comunque nell'onda.
            if (dry > DryLand && land.Hedged) dry += 0.12;
            for (var r = 0.0; r < (dry > DryLand ? 13 : land.Hedged ? 10 : 5); r += 0.8)
                for (var k = 0; k < (r == 0 ? 1 : 10); k++)
                    for (var t = 0; t < 4; t++)
                    {
                        var spot = new Pt(near.x + Math.Sin(k * 0.628) * r, near.z + Math.Cos(k * 0.628) * r);
                        var turn = yaw + t * Math.PI / 2;
                        if (served.Exists(p => M.Distance(p, spot) < 1.9 || M.Distance(p, Land.Facing(spot, turn, 0, 1.3)) < 2.2)) continue;
                        if (!Solid(spot) || Narrow(spot) || Narrow(Land.Facing(spot, turn, 0, 1.3)) || !Fits(spot, turn, 1.3, 0.95) || land.Ground(spot) < dry || land.Ground(Land.Facing(spot, turn, 0, 1.3)) < dry) continue;
                        Hire(me => Stand(me, Gesture.Saw, spot, Land.Facing(spot, turn, 0, 2), step, job, Splinters), Trade.Rough);
                        return;
                    }
        }

        /// <summary>La fonderia: chi porta il minerale, chi cola, chi svuota le forme sotto la tettoia e chi da lì porta tutto in magazzino.</summary>
        void Smelt(Pt spot, Good[] raw, bool step)
        {
            var f = forge = new Forge(spot, quarter.yaw);
            forgeStep = step;
            // Canale e forme sono bassi, ma nessuno ci deve passare: scottano.
            for (var x = -3.4; x <= -0.55; x += 0.7) for (var z = 2.6; z <= 5.85; z += 0.8) Block(f.Place(x, z), 0.56);
            Hire(me => Supply(me, f.Place(-5.6, 6.6), f.Place(-4.8, 3), raw, null, step), Trade.Fire);
            Hire(me => Stand(me, Gesture.Ladle, f.Place(-4.9, 5), f.Place(-3, 4.55), step, true, Sparks), Trade.Fire);
            Hire(me => Unmold(me, f), Trade.Fire);
            for (var i = 0; i < 2; i++) { var k = i; Hire(me => Clear(me, f, k), Trade.Fire); }
        }

        // --- Le giornate ---

        /// <summary>È sera anche per lui: ognuno smette con i suoi tempi, non tutti nello stesso istante.</summary>
        bool Late(Person me) => Rest(me) && !(me.delivering && !hour.rest && hour.left > M.Distance(me.At, houses[people.IndexOf(me) % houses.Count].door) * 1.5 / Person.Laden + 18); // se la consegna va per le lunghe il carico si porta a casa

        /// <summary>
        /// Per lui la giornata è finita? Si va verso casa di sera, prima del buio: chi abita lontano o ha ancora un carico da consegnare parte prima.
        /// Una volta deciso vale fino al mattino.
        /// </summary>
        bool Rest(Person me)
        {
            if (hour.rest || me.ended) return true;
            if (hour.left <= 0 || hour.left > 215 || me.trade == Trade.Watch) return false;
            // Chi stamattina ha trovato la porta di casa occupata a lungo esce lo stesso, almeno per poco.
            if (hour.left > 100 && (me.indoors || clock >= me.sortie && clock - me.sortie < 45)) return false;
            var number = people.IndexOf(me);
            var home = houses[number % houses.Count];
            // Con un carico la strada passa dal magazzino, finché c'è tempo: dopo se lo porta a casa.
            var via = !me.shopping && me.load.Any;
            var way = via ? M.Distance(me.At, Yard) + M.Distance(Yard, home.door) : M.Distance(me.At, home.door);
            // Il margine è per la porta e per non arrivare tutti insieme.
            var spare = (via ? 42 : 32) + (me.trade == Trade.Field ? 14 : 0) + me.luck * 26;
            // Con un carretto da finire i facchini restano un po' di più.
            if (me.trade == Trade.Porter) spare = 18 + me.luck * 12;
            // Dalla porta si passa uno per volta: in una casa affollata ci si avvia a turno.
            else spare += Math.Min(160, number / houses.Count * 10) + Math.Min(40, Math.Max(0, people.Count / houses.Count - 4) * 4);
            // E chi ha un carico conta anche la fila al magazzino.
            if (via && quarter.depot != null) spare += Math.Min(60, Crowd.Awake(Crowd.At(quarter.depot).line) * 7);
            // La strada vera si cerca solo quando potrebbe servire, e di rado: gira attorno alle cose, anche parecchio.
            if (hour.left > way * 4 / Person.Laden + spare) return false;
            if (clock - me.asked > 12 || me.asked > clock)
            {
                me.asked = clock;
                me.homeward = via ? Length(me, me.At, Yard) + Length(me, Yard, home.door) : Length(me, me.At, home.door);
            }
            me.ended = hour.left < Math.Max(way, me.homeward) * 1.35 / Person.Laden + 14 + spare;
            if (me.ended) (me.quit, me.distant) = (hour.left, Math.Max(way, me.homeward));
            return me.ended;
        }

        /// <summary>Quanti metri di strada vera ci sono tra due punti.</summary>
        double Length(Person me, Pt a, Pt b) { var path = land.walks.Path(land.obstacles.Free(a, Land.Elbows + 0.02), land.obstacles.Free(b, Land.Elbows), me.Taste, null, null); var sum = 0.0; for (var i = 1; i < path.Count; i++) sum += M.Distance(path[i - 1], path[i]); return sum; }

        /// <summary>La vita di una persona: di giorno il suo mestiere, di notte a casa.</summary>
        IEnumerable<Act> Live(Person me, House home, Func<Person, IEnumerable<Act>> day)
        {
            for (;;)
            {
                // Ognuno si sveglia con i suoi tempi.
                me.indoors = true;
                // Al mattino si esce un po' per volta, più scaglionati dove si è in tanti, e nessuno esce mentre al magazzino c'è già la fila.
                var woke = -1.0;
                bool Calm()
                {
                    // Aspetta poco: dove la fila c'è tutto il giorno non uscirebbe mai.
                    if (woke < 0) woke = clock;
                    return clock - woke > 30 || quarter.depot == null || Crowd.Awake(Crowd.At(quarter.depot).line) + people.Count(p => p != me && p.outs > 0 && !p.indoors && clock - p.sortie < 12) < 5;
                }
                yield return Act.Inside(1 + me.luck * Math.Max(14, people.Count * 1.2), () => !Rest(me) && Calm() && !Yields(me, home) && Vacant(home));
                foreach (var a in Cross(me, home, home.inner, home.door)) yield return a;
                me.outs++;
                me.sortie = clock;
                me.indoors = false;
                home.used = true;
                while (!Rest(me))
                {
                    me.shopping = false;
                    foreach (var a in day(me))
                    {
                        a.loose = a.kind == Act.Kind.To || a.kind == Act.Kind.Do && !a.firm;
                        if (a.loose && Late(me)) break;
                        me.cut = false;
                        yield return a;
                        if (me.cut) break;
                    }
                    me.rounds++;
                }
                // Il carico in mano si consegna prima di andare a casa, finché c'è luce. Pochi per volta: se ci andassero tutti insieme davanti al magazzino ci sarebbe la calca, e gli altri lo portano domani.
                if (me.load.Any && !me.shopping && !hour.rest && hour.left > me.homeward * 1.2 / Person.Laden + 25 && people.Count(p => p.delivering) < 3
                    // Il carico può essere stato preso dopo aver deciso di rientrare: il giro dal magazzino si misura adesso.
                    && hour.left > (Length(me, me.At, Yard) + Length(me, Yard, houses[people.IndexOf(me) % houses.Count].door)) * 1.2 / Person.Laden + 40 + (quarter.depot == null ? 0 : Crowd.Awake(Crowd.At(quarter.depot).line) * 5))
                {
                    me.delivering = true;
                    foreach (var a in Store(me, Load.None))
                    {
                        a.loose = a.kind == Act.Kind.To || a.kind == Act.Kind.Do && !a.firm;
                        if (a.loose && hour.rest) break;
                        me.cut = false;
                        yield return a;
                        if (me.cut) break;
                    }
                    me.delivering = false;
                }
                me.shopping = false;
                // Chi era già in casa ci resta.
                if (me.hidden && M.Distance(me.At, home.inner) < 0.3) { me.load = Load.None; me.backs++; continue; }
                foreach (var a in Linger(me, home)) yield return a;
                foreach (var a in Knock(me, home)) yield return a;
                me.load = Load.None;
                foreach (var a in Cross(me, home, Within(me.At, home) ? me.At : home.door, home.inner)) yield return a;
                me.backs++;
            }
        }

        /// <summary>Il guardiano dorme di giorno. Quando gli altri sono a casa gira per il paese con la lanterna, dal molo alle botteghe.</summary>
        IEnumerable<Act> Watch(Person me, House home)
        {
            for (;;)
            {
                yield return Act.Inside(12 + me.luck * 10, () => hour.rest && Vacant(home));
                foreach (var a in Cross(me, home, home.inner, home.door)) yield return a;
                me.outs++;
                me.sortie = clock;
                me.indoors = false;
                home.used = true;
                // Rientra un po' prima dell'alba: dopo si troverebbe in mezzo a chi va al lavoro.
                var until = clock + (1 - Monsters.Dusk) * Monsters.Day - 80;
                for (var i = 0; hour.rest && clock < until; i++)
                {
                    var stop = i % 4 == 0 ? quarter.At(4.8, 0) : i % 4 == 1 ? Dry(13, 1) : i % 4 == 2 ? Yard : Land.Facing(quarter.site, quarter.yaw, 1.5, 7.5);
                    // Il giro del guardiano non passa in mezzo ai campi.
                    yield return Act.To(land.Free(stop) && !land.InCrop(stop, 0.3) ? stop : Yard, 0.95);
                    yield return Act.Do(Gesture.Wait, 4 + me.luck * 4);
                }
                me.rounds++;
                foreach (var a in Knock(me, home)) yield return a;
                foreach (var a in Cross(me, home, Within(me.At, home) ? me.At : home.door, home.inner)) yield return a;
                me.backs++;
            }
        }

        /// <summary>Chi guida un carretto: di giorno è sul carretto; la sera lo lascia alla fermata, va a dormire in paese, e al mattino torna a prenderlo.</summary>
        IEnumerable<Act> Drive(Person me, House home)
        {
            for (;;)
            {
                yield return Act.Inside(0.5, () => Crowd.Retiring(quarter) != null);
                var w = Crowd.Retiring(quarter);
                if (w == null) continue;
                if (w.Housed != null && (w.Night > 25 || w.Night > 0 && w.Night + M.Distance(w.Seat, home.door) * 1.2 > 60))
                {
                    // È arrivato a buio fatto: dorme in magazzino accanto al cavallo, invece di attraversare il paese di notte.
                    w.Unman();
                    w.Shut();
                    yield return Act.Inside(5, () => !hour.rest && !w.Tardy && (w.Manned || w.Knock()));
                    if (!w.Manned) w.Man();
                    continue;
                }
                w.Unman();
                me.Place(w.Seat, Floor(w.Seat));
                var barn = w.Housed;
                me.heading = w.Heading(5);
                me.ended = true;
                yield return Act.Do(Gesture.Wait, 1.5, w.Bed);
                // Dal magazzino esce per la porta carraia, e gliela chiude dietro.
                if (barn != null) { yield return Act.File(0, w.Seat, barn.At(Depot.Gate, 7)); w.Shut(); }
                foreach (var a in Knock(me, home)) yield return a;
                foreach (var a in Cross(me, home, Within(me.At, home) ? me.At : home.door, home.inner)) yield return a;
                me.backs++;
                // Quando il giorno che resta non basta più per un giro, i carretti non escono.
                bool Gone() => hour.rest || w.Tardy;
                Morning:
                yield return Act.Inside(3 + me.luck * 10, () => !hour.rest && !w.Tardy && Vacant(home));
                foreach (var a in Cross(me, home, home.inner, home.door)) yield return a;
                me.outs++;
                if (barn != null && !w.Manned)
                {
                    // Apre, entra, e poco dopo esce con il carretto.
                    yield return Act.To(barn.At(Depot.Gate, 6.6));
                    while (!w.Manned && !w.Knock() && !Gone()) yield return Act.Do(Gesture.Wait, 0.5, barn.At(Depot.Gate, 0));
                    if (!w.Manned && !w.Knock())
                    {
                        // Dallo stesso magazzino è uscito prima un altro, e ormai è tardi per partire: torna a casa e riprova domani.
                        foreach (var a in Knock(me, home)) yield return a;
                        foreach (var a in Cross(me, home, Within(me.At, home) ? me.At : home.door, home.inner)) yield return a;
                        me.backs++;
                        goto Morning;
                    }
                    if (!w.Manned && M.Distance(me.At, barn.At(Depot.Gate, 6.6)) < 2) yield return Act.File(0, me.At, barn.At(Depot.Gate, 4.4), barn.At(Depot.Gate, 0.5));
                }
                else for (var i = 0; i < 4 && !w.Manned && M.Distance(me.At, w.Seat) > 0.8; i++) yield return Act.To(w.Seat);
                // Se qualcuno sta passando proprio lì, aspetta che si tolga.
                for (var i = 0; i < 24 && !w.Manned && !Crowd.Clear(me, w.Seat, 0.75); i++) yield return Act.Do(Gesture.Wait, 0.5, w.Seat);
                // Sale sul carretto: da qui lo si vede lì.
                if (!w.Manned) w.Man();
                me.Place(home.inner, home.y);
            }
        }

        /// <summary>In casa c'è qualcuno pronto a uscire che è rimasto dentro più giorni di lui? Allora tocca a quello: dalla porta si passa uno per volta.</summary>
        bool Yields(Person me, House home)
        {
            for (var i = 0; i < people.Count; i++)
            {
                var o = people[i];
                if (o != me && houses[i % houses.Count] == home && o.hidden && o.indoors && o.outs < me.outs && !o.ended && o.trade != Trade.Watch && o.trade != Trade.Carter) return true;
            }
            return false;
        }

        /// <summary>Si può uscire: davanti non c'è nessuno, e nessuno sta per entrare.</summary>
        bool Vacant(House home, bool passing = false)
        {
            // Se un altro ha appena avuto il permesso di uscire, si aspetta che sia fuori.
            if (clock - home.left < 2 || !Crowd.Vacant(home.inner, 0.1) /* chi lavora contro il muro, dall'altra parte, non c'entra */ || !Crowd.Vacant(home.door, 0.45)) return false;
            if (!passing) foreach (var o in home.bound) if (!o.hidden && M.Distance(o.At, home.door) < 4) return false;
            home.left = clock;
            return true;
        }

        /// <summary>Chi ha finito presto non si chiude in casa con il sole ancora alto: resta lì davanti a prendere il fresco con i vicini, e rientra prima del buio, uno alla volta.</summary>
        IEnumerable<Act> Linger(Person me, House home)
        {
            var porch = home.porch ?? (home.porch = Porch(home));
            var place = Enumerable.Range(0, porch.Count).Where(i => home.sitting[i] == null).DefaultIfEmpty(-1).First();
            // Gli ultimi posti rientrano per primi: alla porta non si fa la fila.
            var until = 26 + place * 7;
            if (place < 0 || me.load.Any || hour.rest || hour.left < until + 15) yield break;
            home.sitting[place] = me;
            try
            {
                yield return Act.To(porch[place]);
                while (!hour.rest && hour.left > until && M.Distance(me.At, porch[place]) < 1)
                {
                    var near = Array.Find(home.sitting, o => o != null && o != me && M.Distance(o.At, me.At) < 4);
                    yield return Act.Do(near != null ? Gesture.Talk : Gesture.Wait, 3 + me.luck * 3, near != null ? near.At : Land.Facing(home.door, home.yaw, 0, 8));
                }
            }
            finally { home.sitting[place] = null; }
        }
        /// <summary>Fino a quattro posti vicino alla porta, fuori dalla strada, dai campi e dal passaggio di chi entra.</summary>
        List<Pt> Porch(House home)
        {
            var found = new List<Pt>();
            for (var r = 3.4; r < 6.5 && found.Count < 4; r += 0.8)
                foreach (var side in new[] { 0.9, -0.9, 0.6, -0.6, 1.25, -1.25 })
                {
                    var p = Land.Facing(home.door, home.yaw, Math.Sin(side) * r, Math.Cos(side) * r);
                    if (found.Count < 4 && land.Free(p) && !land.OnRoad(p, 3) && !Threshold(p) && !Narrow(p) && !land.InCrop(p, 0.5) && Firm(p) && !land.obstacles.Hit(p.x, p.z, 0.6) && !found.Exists(o => M.Distance(o, p) < 1.5)) found.Add(p);
                }
            return found;
        }

        /// <summary>Torna a casa e aspetta che la porta sia libera.</summary>
        IEnumerable<Act> Knock(Person me, House home)
        {
            home.bound.Add(me);
            me.stage = 1;
            var front = Land.Facing(home.door, home.yaw, 0, 0.9);
            var row = home.row ?? (home.row = Row(front, home.yaw, 0.75, 3));
            Pt Slot(int i) => row.Count == 0 ? front : row[Math.Min(i, row.Count - 1)];
            yield return Act.To(home.line.Count == 0 && home.busy == 0 ? front : Slot(home.line.Count));
            home.line.Add(me);
            me.stage = 2;
            try
            {
                for (var place = -1; ;)
                {
                    // Chi facendo posto è finito nel vano della porta entra per primo: da lì non potrebbe scansarsi.
                    if (Within(me.At, home)) yield break;
                    var now = home.line.IndexOf(me);
                    // Tocca a chi è più vicino alla porta: chi è dietro nella calca non potrebbe arrivarci.
                    // La sera, quando nessuno esce più, si entra uno dietro l'altro.
                    var open = home.busy == 0 || me.ended && home.busy == 1 && hour.left < 60;
                    if (open && (home.next == null || !home.line.Contains(home.next))) home.next = home.line.OrderBy(o => M.Distance(o.At, front)).First();
                    if (home.next == me && open) break;
                    if (now != place && place >= 0) yield return Act.To(Slot(now));
                    else yield return Act.Do(Gesture.Wait, 0.4, home.door);
                    place = now;
                }
                if (M.Distance(me.At, front) > 0.3) yield return Act.To(front);
            }
            finally { home.line.Remove(me); }
        }

        /// <summary>I posti di chi aspetta davanti a una porta: ai lati, dal più vicino, dove c'è spazio e si arriva dritti all'ingresso.</summary>
        /// <summary>Quanto si sta distanti in fila.</summary>
        const double Pace = 0.95;
        List<Pt> Row(Pt front, double yaw, double lane, double deep)
        {
            var row = new List<Pt>();
            bool Good(Pt p, double room) => Firm(p) && !land.obstacles.Hit(p.x, p.z, room) && !(land.Hedged && land.InCrop(p, 0.2)) && !land.OnRoad(p, 1.5) && !(quarter.depot != null && quarter.depot.Apron(p, 0.4));
            // Prima di tutto una fila vera, uno dietro l'altro di fianco alla porta: dritta, lungo la facciata, o ad angolo. Si prende la più lunga che ci sta.
            foreach (var side in new[] { 1, -1 })
                foreach (var bend in new[] { 9, 0, 3, 4, 2 })
                {
                    var line = new List<Pt>();
                    for (var i = 0; i < 9; i++)
                    {
                        // `front` è a 5,4 metri dal centro del magazzino.
                        var p = Land.Facing(front, yaw, side * (lane + 0.15 + Math.Max(0, i - bend) * Pace), Math.Min(i, bend) * Pace);
                        if (!Good(p, 0.4) || i > 0 && !land.obstacles.Clear(line[i - 1], p, 0.35)) break;
                        line.Add(p);
                    }
                    if (line.Count > row.Count) row = line;
                }
            for (var r = 1.6; r < 7 && row.Count < 16; r += 0.55)
                for (var k = 0; k < 14 && row.Count < 16; k++)
                {
                    var turn = (k / 2 * 0.24 + 0.1) * (k % 2 == 0 ? 1 : -1);
                    var p = Land.Facing(front, yaw, Math.Sin(turn) * r, Math.Cos(turn) * r);
                    if (Math.Abs(Math.Sin(turn) * r) < lane && r < deep || row.Exists(o => M.Distance(o, p) < 1.05)) continue;
                    if (!Firm(p) || land.obstacles.Hit(p.x, p.z, 0.45) || !land.obstacles.Clear(p, front, 0.4) || land.Hedged && land.InCrop(p, 0.2)) continue;
                    row.Add(p);
                }
            return row;
        }

        /// <summary>Ha già passato la soglia?</summary>
        static bool Within(Pt me, House home)
        {
            double dx = home.inner.x - home.door.x, dz = home.inner.z - home.door.z, ax = me.x - home.door.x, az = me.z - home.door.z;
            var far = Math.Max(M.Hypot(dx, dz), 1e-3);
            // Solo lì attorno: chi è lontano, ma per caso in linea con la porta, non è dentro.
            return (ax * dx + az * dz) / far > 0.15 && M.Distance(me, home.inner) < 2.2 && Math.Abs(ax * dz - az * dx) / far < 0.6;
        }

        /// <summary>Passa dalla porta di casa, che resta aperta finché serve.</summary>
        IEnumerable<Act> Cross(Person me, House home, Pt from, Pt to)
        {
            home.busy++;
            // Anche se smette a metà, la porta torna libera.
            try { yield return Act.File(1.3, from, to); }
            finally { home.busy--; home.bound.Remove(me); }
        }

        /// <summary>Quanto è larga la porta di un magazzino, misurata sul posto: le corsie esterne stanno a mezzo metro dagli stipiti.</summary>
        double GateOf(Depot depot)
        {
            var half = 0.0;
            bool Wall(double x) => land.obstacles.Inside(Land.Facing(depot.Face, depot.yaw, x, 2.4).x, Land.Facing(depot.Face, depot.yaw, x, 2.4).z);
            while (half < 2 && !Wall(half) && !Wall(-half)) half += 0.05;
            return Math.Max(0.7, Math.Min(1.1, half - 0.42));
        }

        /// <summary>Entra in magazzino, posa ciò che ha in mano e prende `take`.</summary>
        IEnumerable<Act> Store(Person me, Load take)
        {
            // Calata la sera le consegne aspettano il mattino.
            if (hour.rest || Rest(me) && !me.delivering) yield break;
            var depot = quarter.depot;
            if (depot == null)
            {
                yield return Act.To(Yard);
                yield return Act.Do(me.load.Any ? Gesture.Drop : Gesture.Lift, 1.6);
                me.load = take;
                yield break;
            }
            // Tre corsie nella porta, due al massimo per verso: mentre due entrano uno può sempre uscire, e viceversa.
            Pt At(double side, double ahead) => Land.Facing(depot.Face, depot.yaw, side, ahead);
            var queue = Crowd.At(depot);
            if (queue.Gate == 0) queue.Gate = GateOf(depot);
            Pt Lane(int k, double ahead) => At((k - 1) * queue.Gate, ahead);
            // Nel magazzino grande la porta non sta in mezzo alla stanza: i posti si spostano verso il centro.
            Pt Place(int k, double ahead) => At((k - 2) * 1.25 + (depot.wide ? 0.95 : 0), ahead);
            var front = At(0, 5.4);
            // Chi trova altri davanti aspetta ai lati dello spiazzo, e lascia libera la strada di chi esce.
            var row = queue.row ?? (queue.row = Row(front, depot.yaw, queue.Gate + 0.95, 4.5));
            Pt Slot(int i) => row.Count == 0 ? At(0, 6.2) : row[Math.Min(i, row.Count - 1)];
            if (Crowd.Awake(queue.line) > 0 || queue.Spots == 0) yield return Act.Close(Slot(Crowd.Awake(queue.line)), 2);
            else yield return Act.Close(At(0, 6.2), 1.2);
            queue.line.Add(me);
            var since = me.queued = clock;
            // Tocca a chi è più vicino alla porta: chiamando chi sta dietro, quello dovrebbe attraversare tutti gli altri. Ogni dieci secondi d'attesa valgono un metro.
            // I facchini passano avanti, perché un carretto aspetta loro.
            double Turn(Person p) => M.Distance(p.At, front) - (clock - p.queued) * 0.1 - (p.trade == Trade.Porter ? 2.5 : 0) + (Shut(p) ? 99 : 0);
            // Chi ha un carretto tra sé e la porta non entra: la sua fila dritta ci finirebbe contro, e resterebbe lì con la corsia presa.
            bool Shut(Person p) => Crowd.Carted(p.At, At(0, 4.6));
            bool Next() { var mine = Turn(me); return !queue.line.Exists(o => o != me && o is Person q && Crowd.Awake(q) && Turn(q) < mine); }
            try
            {
                var lane = -1;
                for (var place = -1; ;)
                {
                    var now = Crowd.Awake(queue.line, me);
                    if (Next() && !Shut(me) && queue.Spots > 0 && (lane = queue.Take(me, 1, (me.x - depot.Face.x) * Math.Cos(depot.yaw) - (me.z - depot.Face.z) * Math.Sin(depot.yaw) < 0 ? 0 : 2)) >= 0) break;
                    if (now != place && (place >= 0 || now > 0) && M.Distance(me.At, Slot(now)) > 0.6)
                    {
                        // Di un posto per volta si va dritti, come su un binario.
                        if (now >= 0 && now == place - 1 && M.Distance(me.At, Slot(place)) < 0.4 && M.Distance(Slot(place), Slot(now)) < 1.1) yield return Act.Along(0, me.At, Slot(now));
                        else yield return Act.Close(Slot(now), 0.3);
                    }
                    else yield return Act.Do(Gesture.Wait, 0.4, At(0, 3));
                    place = now;
                }
                queue.line.Remove(me);
                queue.busy.Add(me);
                queue.longest = Math.Max(queue.longest, clock - since);
                var spot = queue.Spot(me, lane * 2);
                yield return Act.File(0, Lane(lane, 4.6), Lane(lane, 1.7), Place(spot, 0.45));
                queue.Clear(me);
                if (me.load.Any)
                {
                    me.load = Load.None;
                    me.carried++;
                    yield return Act.Do(Gesture.Drop, 1.6, Place(spot, -3), -1, true);
                }
                if (take.Any)
                {
                    yield return Act.Do(Gesture.Lift, 1.6, Place(spot, -3), -1, true);
                    me.load = take;
                }
                while ((lane = queue.Take(me, -1, spot / 2)) < 0) yield return Act.Do(Gesture.Wait, 0.3, At(0, 5), -1, true);
                yield return Act.File(0, Place(spot, 0.45), Lane(lane, 1.7), Lane(lane, 4.6));
                queue.passed++;
            }
            // Anche chi lascia la fila per andare a casa libera il posto.
            finally { queue.Drop(me); }
        }

        /// <summary>Senza lavoro c'è sempre qualcosa da fare: le piante di casa, la spesa, due chiacchiere se c'è con chi.</summary>
        IEnumerable<Act> Idle(Person me)
        {
            // Calata la sera non si comincia più niente: si va a casa.
            if (Rest(me)) yield break;
            var host = lonely.Find(p => p != me);
            if (host != null)
            {
                lonely.Remove(host);
                met[host] = me;
                var beside = new Pt(host.x + 0.9, host.z + 0.6);
                // Accanto a lui, dalla parte dove si può stare.
                for (var k = 1; k < 8 && !land.Free(beside); k++) beside = new Pt(host.x + Math.Sin(0.98 + k * M.TAU / 8) * 1.08, host.z + Math.Cos(0.98 + k * M.TAU / 8) * 1.08);
                try { yield return Act.To(beside); }
                finally { met.Remove(host); }
                yield return Act.Do(Gesture.Talk, 12, host.At);
                yield break;
            }
            var home = houses[people.IndexOf(me) % houses.Count];
            var luck = random.NextDouble();
            if (luck < 0.45 && home.stand is Pt stand && me.trade == Trade.None && me.woman)
            {
                yield return Act.To(stand);
                if (M.Distance(me.At, stand) < 0.4 && !Wet(me.At)) yield return Act.Do(Gesture.Can, 8 + me.luck * 5, home.pot, Drops);
                yield break;
            }
            // Al magazzino si va a prendere da mangiare pochi alla volta: se c'è già la fila si fa un giro.
            if (luck < 0.62 && errands < 2 && (quarter.depot == null || Crowd.Awake(Crowd.At(quarter.depot).line) < 2))
            {
                errands++;
                me.shopping = true;
                try { foreach (var a in Store(me, Load.Of(Good.Food))) yield return a; }
                finally { errands--; }
                if (Rest(me)) yield break;
                foreach (var a in Knock(me, home)) yield return a;
                foreach (var a in Cross(me, home, home.door, home.inner)) yield return a;
                me.load = Load.None;
                yield return Act.Inside(6 + me.luck * 10, () => Rest(me) || Vacant(home));
                if (Rest(me)) yield break;
                foreach (var a in Cross(me, home, home.inner, home.door)) yield return a;
                yield break;
            }
            if (luck < 0.86)
            {
                // A spasso per il paese: il molo, le botteghe, le case degli altri, la strada verso l'interno.
                var stops = 1 + random.Next(3);
                for (var i = 0; i < stops && !Rest(me); i++)
                {
                    var spot = Somewhere();
                    yield return Act.To(spot);
                    yield return Act.Do(Gesture.Wait, 3 + random.NextDouble() * 6, new Pt(spot.x + random.NextDouble() - 0.5, spot.z + random.NextDouble() - 0.5));
                }
                yield break;
            }
            yield return Act.To(Somewhere());
            lonely.Add(me);
            try { for (var i = 0; i < 6 && lonely.Contains(me); i++) yield return Act.Do(Gesture.Wait, 1); if (lonely.Contains(me)) yield break; }
            finally { lonely.Remove(me); }
            // Qualcuno sta arrivando: lo si aspetta e si chiacchiera guardandosi in faccia.
            met.TryGetValue(me, out var guest);
            while (guest != null && met.ContainsKey(me)) yield return Act.Do(Gesture.Wait, 0.5, guest.At);
            yield return Act.Do(Gesture.Talk, 12, guest?.At);
        }

        int errands;
        /// <summary>Un posto dove si può stare, fuori dai campi: si riprova qualche volta, poi va bene lo spiazzo del magazzino.</summary>
        /// <summary>All'asciutto anche un passo più in là: non sempre ci si ferma proprio sul punto.</summary>
        bool Solid(Pt p) => Firm(p) && Firm(new Pt(p.x + 1, p.z)) && Firm(new Pt(p.x - 1, p.z)) && Firm(new Pt(p.x, p.z + 1)) && Firm(new Pt(p.x, p.z - 1));
        Pt Meadow(Func<Pt> any)
        {
            for (var k = 0; k < 25; k++) { var p = any(); if (land.Free(p) && Solid(p) && !OnTrack(p)) return p; }
            // Nessun posto asciutto da quella parte: davanti a casa di qualcuno.
            foreach (var h in houses) { var p = Land.Facing(h.door, h.yaw, 1.6, 1.4); if (!Solid(Yard) && land.Free(p) && Solid(p)) return p; }
            // O il primo posto asciutto attorno allo spiazzo.
            if (!Solid(Yard))
                for (var r = 2.0; r < 26; r += 1.5)
                    for (var k = 0; k < 16; k++) { var p = new Pt(Yard.x + Math.Sin(k * M.TAU / 16) * r, Yard.z + Math.Cos(k * M.TAU / 16) * r); if (land.Free(p) && Solid(p) && !land.InCrop(p, 0.4)) return p; }
            return Yard;
        }
        /// <summary>Sui binari della miniera, dove passa chi spinge il carrello: non può girarti attorno.</summary>
        bool OnTrack(Pt p)
        {
            if (cart == null) return false;
            double dx = p.x - quarter.site.x, dz = p.z - quarter.site.z, sin = Math.Sin(quarter.yaw), cos = Math.Cos(quarter.yaw), ahead = dx * sin + dz * cos;
            return Math.Abs(dx * cos - dz * sin) < 1.7 && ahead > 0 && ahead < Minecart.Halt + 2.5;
        }
        /// <summary>Un punto qualunque del paese dove ci si può fermare senza dare fastidio.</summary>
        Pt Somewhere()
        {
            for (var tries = 0; tries < 12; tries++)
            {
                var p = quarter.At(6 + random.NextDouble() * 26, (random.NextDouble() - 0.5) * 30);
                if (land.Free(p) && !land.InCrop(p, 0.5) && Firm(p) && land.At(p.x, p.z).inland > 2.5 && Crowd.Vacant(p, 2.2) && houses.TrueForAll(h => M.Distance(h.door, p) > 1.8) && (quarter.depot == null || M.Distance(quarter.depot.yard, p) > 5) && !OnTrack(p)) return p;
            }
            return Meadow(() => Dry(12 + random.NextDouble() * 9, random.NextDouble() < 0.5 ? 3.8 : -3.2));
        }

        /// <summary>Falcia due file per volta camminandoci in mezzo, e lascia i covoni dietro di sé.</summary>
        IEnumerable<Act> ReapField(Person me, int turn)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            if (sheaves.Count(s => !s.taken) >= Most) { foreach (var a in GatherSheaf(me)) yield return a; yield break; }
            // Prima il campo suo, poi quelli degli altri.
            for (var k = 0; k < crops.Count; k++)
            {
                var which = (turn + k) % crops.Count;
                var crop = crops[which];
                var row = -1;
                for (var i = 0; i < crop.rows.Length && row < 0; i += 2) if (crop.Ripe(i) && crop.Ripe(i + 1) && !claimed.Contains((which, i)) && crop.rows[i].Count + (i + 1 < crop.rows.Length ? crop.rows[i + 1].Count : 0) > 0) row = i;
                if (row < 0) continue;
                claimed.Add((which, row));
                try
                {
                double low = double.PositiveInfinity, high = double.NegativeInfinity;
                for (var i = row; i < row + 2 && i < crop.rows.Length; i++) foreach (var p in crop.rows[i]) { low = Math.Min(low, p.x); high = Math.Max(high, p.x); }
                var z = Crop.RowAt(row + 0.5);
                var way = Nearer(me, crop) > 0 ? -1 : 1;
                var cotton = crop.kind == Work.Cotton;
                var ahead = cotton ? 0.5 : Blade;
                Pt Spot(int side, double? at = null) => crop.World(crop.Margin(side, at));
                var start = crop.Margin(-way).x;
                // Ci si ferma quando la lama arriva sull'ultima pianta, non quando ci arrivano i piedi.
                var stop = (way < 0 ? low : high) - way * (ahead - 0.15);
                yield return Act.To(Spot(-way));
                yield return Act.Along(0, Spot(-way), Spot(-way, z));
                double cut = start, longish = high - low;
                var dropped = 0;
                var reap = Act.Along(Person.Reap * (cotton ? 0.8 : 1), crop.World(start, z), crop.World(stop, z));
                reap.gesture = cotton ? Gesture.Gather : crop.kind == Work.Cane ? Gesture.Cut : Gesture.Scythe;
                reap.each = gone =>
                {
                    var edge = start + way * (gone + ahead * Math.Min(1, gone));
                    if (Math.Abs(edge - cut) > 0.12)
                    {
                        for (var r = row; r < row + 2; r++) crop.Reap(r, cut, edge, clock);
                        cut = edge;
                    }
                    // Due covoni per fila, di lato a dove è già passato.
                    if (dropped >= 2 || gone <= longish * (dropped > 0 ? 0.8 : 0.4)) return;
                    dropped++;
                    var local = new Pt(start + way * (gone - 1), z - 0.5);
                    sheaves.Add(new Sheaf { at = crop.World(local), crop = crop, local = local, yaw = Noise.Hash(gone, row) * 6 });
                };
                yield return reap;
                for (var r = row; r < row + 2; r++) crop.Reap(r, crop.area.x0, crop.area.x1 + 0.2, clock);
                claimed.Remove((which, row));
                yield return Act.Do(Gesture.Wait, 1.5 + me.luck * 2, null, -1, true);
                yield return Act.Along(0, crop.World(stop, z), Spot(way, z), Spot(way));
                }
                finally { claimed.Remove((which, row)); }
                yield break;
            }
            foreach (var a in Idle(me)) yield return a;
        }

        /// <summary>Da che capo di un campo conviene entrare: -1 o 1.</summary>
        static int Nearer(Person me, Crop crop) => M.Distance(crop.World(crop.Margin(-1)), me.At) < M.Distance(crop.World(crop.Margin(1)), me.At) ? -1 : 1;

        /// <summary>Raccoglie il covone più vicino e lo porta in magazzino.</summary>
        IEnumerable<Act> GatherSheaf(Person me)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            Sheaf sheaf = null;
            foreach (var s in sheaves) if (!s.taken && (sheaf == null || M.Distance(s.at, me.At) < M.Distance(sheaf.at, me.At))) sheaf = s;
            if (sheaf == null)
            {
                // Appena uscito di casa non aspetta i covoni davanti alla porta: chi deve ancora uscire a mietere resterebbe chiuso dentro, e i covoni non arriverebbero mai.
                var near = houses.Exists(h => M.Distance(h.door, me.At) < 2.6) && crops.Count > 0 ? crops.OrderBy(c => M.Distance(c.World(c.Margin(Nearer(me, c))), me.At)).First() : null;
                if (near != null) yield return Act.To(near.World(near.Margin(Nearer(me, near))));
                yield return Act.Do(Gesture.Wait, 3); yield break;
            }
            sheaf.taken = true;
            var crop = sheaf.crop;
            var edge = crop.Margin(sheaf.local.x * 2 < crop.area.x0 + crop.area.x1 ? -1 : 1);
            var way = new[] { crop.World(edge), crop.World(edge.x, sheaf.local.z + 0.5), crop.World(sheaf.local.x, sheaf.local.z + 0.6) };
            try
            {
                yield return Act.To(way[0]);
                yield return Act.Along(0, way);
                yield return Act.Do(Wet(me.At) ? Gesture.Wait : Gesture.Fill, 1.4, sheaf.at, -1, true);
                sheaves.Remove(sheaf);
            }
            // Lasciato lì per la sera, domani lo può prendere chiunque.
            finally { sheaf.taken = !sheaves.Contains(sheaf); }
            me.load = Load.Of(good ?? Good.Grain);
            yield return Act.Along(Person.Laden, way[2], way[1], way[0]);
            foreach (var a in Store(me, Load.None)) yield return a;
        }

        /// <summary>Spacca un tronco, poi se lo porta via in spalla.</summary>
        IEnumerable<Act> Chop(Person me, Pt spot, Pt face)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            yield return Act.To(spot);
            yield return Act.Do(Gesture.Axe, 16 + me.luck * 8, face, Splinters);
            yield return Act.Do(Gesture.Lift, 1.5, face);
            me.load = Load.Of(good ?? Good.Wood);
            foreach (var a in Store(me, Load.None)) yield return a;
        }

        readonly List<Pt> banks = new List<Pt>();
        /// <summary>Accanto al carro: se c'è già qualcuno in mezzo, ci si allunga da lì.</summary>
        static Act Beside(Wagon w, int k) { var a = Act.To(w.Hand(k)); a.near = 1; return a; }
        /// <summary>Un punto sull'orlo della fonte dove ci si arriva dritti da fuori, tra una pietra e l'altra, il più vicino a quello voluto.</summary>
        Pt Bank(Pt wanted)
        {
            var site = quarter.site;
            var best = wanted;
            var least = double.PositiveInfinity;
            for (var r = 4.8; r < 7; r += 0.3)
                for (var k = 0; k < 48; k++)
                {
                    double dx = Math.Sin(k * M.TAU / 48), dz = Math.Cos(k * M.TAU / 48);
                    var p = new Pt(site.x + dx * r, site.z + dz * r);
                    var cost = M.Distance(p, wanted) + r * 1.5;
                    if (cost >= least || !Firm(p) || banks.Exists(b => M.Distance(b, p) < 1.5)) continue;
                    if (land.obstacles.Hit(p.x, p.z, 0.45) || !land.obstacles.Clear(p, new Pt(site.x + dx * 8, site.z + dz * 8), 0.42) || !land.Free(new Pt(site.x + dx * 8, site.z + dz * 8))) continue;
                    best = p;
                    least = cost;
                }
            // Nessun posto buono attorno alla fonte: almeno non dentro un albero.
            if (double.IsPositiveInfinity(least))
                for (var r = 4.4; r < 11; r += 0.5)
                    for (var k = 0; k < 32; k++)
                    {
                        var p = new Pt(site.x + Math.Sin(k * M.TAU / 32) * r, site.z + Math.Cos(k * M.TAU / 32) * r);
                        var cost = M.Distance(p, wanted);
                        if (cost >= least || !Firm(p) || !land.Free(p) || land.obstacles.Hit(p.x, p.z, 0.45) || banks.Exists(b => M.Distance(b, p) < 1.3)) continue;
                        (best, least) = (p, cost);
                    }
            banks.Add(best);
            return best;
        }

        /// <summary>Riempie i secchi in un punto, e porta tutto in magazzino.</summary>
        IEnumerable<Act> Fetch(Person me, Pt spot, Pt face)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            yield return Act.To(spot);
            // Se c'era folla ed è rimasto dove arriva l'onda, non si mette a lavorare lì.
            if (Wet(me.At)) yield return Act.To(Ashore(me.At, face));
            if (Wet(me.At)) { yield return Act.Do(Gesture.Wait, 2); yield break; }
            me.load = Load.Of(good ?? Good.Water);
            yield return Act.Do(Gesture.Fill, 5 + me.luck * 3, face);
            foreach (var a in Store(me, Load.None)) yield return a;
        }

        /// <summary>Chi scava al buio: entra, sta dentro un bel po' ed esce a prendere aria.</summary>
        IEnumerable<Act> DigInside(Person me)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            Pt At(double x, double z) => Land.Facing(quarter.site, quarter.yaw, x, z);
            foreach (var a in Enter(me, At(1.12, 6), At(1.12, -3))) yield return a;
            yield return Act.Inside(35 + me.luck * 20, () => (!cart.abroad || !hour.work) && Pass(me));
            yield return Act.Along(1.4, At(1.12, -3), At(1.12, 6));
            passage = null;
            yield return Act.To(At(3.4, 7.5));
            yield return Act.Do(Gesture.Wait, 6 + me.luck * 5);
        }

        Person passage;
        /// <summary>Accanto ai binari si passa uno alla volta: chi entra aspetta chi esce, e viceversa.</summary>
        bool Pass(Person me)
        {
            if (passage != null && passage != me) return false;
            passage = me;
            return true;
        }
        /// <summary>Entra nella galleria quando il passaggio è libero.</summary>
        IEnumerable<Act> Enter(Person me, params Pt[] line)
        {
            var wait = Land.Facing(quarter.site, quarter.yaw, 3.4, 6.4);
            yield return Act.To(wait);
            while (cart.abroad && hour.work || !Pass(me)) yield return Act.Do(Gesture.Wait, 0.5, quarter.site);
            try { yield return Act.To(line[0]); yield return Act.Along(1.4, line); }
            finally { passage = null; }
        }

        /// <summary>Entra a piedi nella galleria, riempie il carrello, lo spinge fuori, lo ribalta e lo riporta dentro.</summary>
        IEnumerable<Act> PushCart(Person me)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            Pt At(double x, double z) => Land.Facing(quarter.site, quarter.yaw, x, z);
            // Quanto si sta dietro al carrello.
            const double back = 1.14;
            foreach (var a in Enter(me, At(1.12, 6), At(1.12, -3), At(0, Minecart.In - back))) yield return a;
            for (var trip = 0; trip < 4; trip++)
            {
                // Se qualcuno sta passando accanto ai binari lo si lascia finire.
                yield return Act.Inside(7 + me.luck * 3, () => passage == null || passage == me || !hour.work || !cart.Room);
                if (!hour.work || !cart.Room) { yield return Act.Inside(0, () => Pass(me)); break; }
                cart.abroad = true;
                try
                {
                    cart.full = 1;
                    cart.pusher = me;
                    var push = Act.Along(1.0, At(0, Minecart.In - back), At(0, Minecart.Halt - back));
                    push.gesture = Gesture.Push;
                    push.each = gone => cart.z = Math.Max(cart.z, Math.Min(Minecart.Halt, Minecart.In + gone));
                    yield return push;
                    cart.z = Minecart.Halt;
                    cart.pusher = null;
                    cart.Tip();
                    yield return Act.Do(Gesture.Wait, Minecart.Tipping, At(0, Minecart.Halt), -1, true);
                    // Un giro attorno al carrello, e lo si riporta dentro spingendo dall'altra parte.
                    yield return Act.Along(0, At(0, Minecart.Halt - back), At(1.35, Minecart.Halt - 1.2), At(1.35, Minecart.Halt + 1.1), At(0, Minecart.Halt + back));
                    cart.pusher = me;
                    push = Act.Along(1.1, At(0, Minecart.Halt + back), At(0, Minecart.In + back));
                    push.gesture = Gesture.Push;
                    push.each = gone => cart.z = Math.Min(cart.z, Math.Max(Minecart.In, Minecart.Halt - gone));
                    yield return push;
                    cart.z = Minecart.In;
                    cart.pusher = null;
                }
                finally { cart.abroad = false; }
            }
            Pass(me);
            yield return Act.Along(1.4, At(1.12, -3), At(1.12, 6));
            passage = null;
            yield return Act.To(At(3.4, 6.2));
            yield return Act.Do(Gesture.Wait, 5 + me.luck * 5);
        }

        /// <summary>Spacca il minerale del mucchio accanto ai binari e lo porta in magazzino.</summary>
        IEnumerable<Act> Scoop(Person me, Pt spot, Pt face)
        {
            if (!hour.work) { foreach (var a in Idle(me)) yield return a; yield break; }
            if (M.Distance(me.At, spot) > 0.5) yield return Act.To(spot);
            if (cart.heap < 1) { yield return Act.Do(Gesture.Wait, 1.5, face); yield break; }
            yield return Act.Do(Gesture.Pick, 4.8 + me.luck * 3, face, Shards);
            if (cart.heap < 1) yield break;
            cart.heap--;
            me.load = Load.Of(good ?? Good.Iron);
            foreach (var a in Store(me, Load.None)) yield return a;
        }

        /// <summary>Lavora fermo al suo posto, e ogni tanto tira il fiato. `job` è falso per chi lavora anche se la bottega è ferma.</summary>
        IEnumerable<Act> Stand(Person me, Gesture gesture, Pt spot, Pt face, bool step, bool job, int chips)
        {
            if (job && !(step ? hour.step : hour.work)) { foreach (var a in Idle(me)) yield return a; yield break; }
            if (M.Distance(me.At, spot) > 0.12) yield return Act.To(spot);
            // Se il posto è occupato si aspetta invece di lavorare storti.
            if (M.Distance(me.At, spot) > 0.35) { yield return Act.Do(Gesture.Wait, 2, face); yield break; }
            yield return Act.Do(gesture, 8 + me.luck * 9, face, chips);
            // Se qualcuno non riesce a passare si mette via l'attrezzo e gli si fa posto.
            var blocked = people.Exists(p => p != me && !p.hidden && (p.Pent > 10 || p.Jammed > 10) && M.Distance(p.At, me.At) < 5);
            yield return blocked ? Act.Do(Gesture.Wait, 4, face) : Act.Breath(gesture, 2 + me.luck * 2, face);
        }

        /// <summary>Toglie dalle forme i lingotti freddi e li accatasta sotto la tettoia.</summary>
        IEnumerable<Act> Unmold(Person me, Forge f)
        {
            Pt corner = f.Place(0.7, 6.7), inside = f.Place(Forge.Pile.x - 0.5, Forge.Pile.z + 1.75), bend = f.Place(1.2, 3.4), pile = f.Place(Forge.Pile.x, Forge.Pile.z);
            var mold = f.Full ? -1 : f.Ready();
            if (M.Distance(me.At, corner) > 1) yield return Act.To(corner);
            if (mold < 0)
            {
                // Mentre il metallo si raffredda non c'è da avere fretta.
                yield return Act.Do(Gesture.Wait, 1.5, f.Place(-2, 5.4));
                yield break;
            }
            Pt stand = f.Place(Forge.Molds[mold], 6.8), face = f.Place(Forge.Molds[mold], 5.4);
            yield return Act.Along(0, me.At, stand);
            yield return Act.Do(Gesture.Lift, 1.2, face, -1, true);
            f.Take(mold);
            me.load = Load.Of(Good.Ingot);
            yield return Act.Along(1.5, stand, corner, bend, inside);
            me.load = Load.None;
            yield return Act.Do(Gesture.Drop, 0.9, pile, -1, true);
            f.pile++;
            yield return Act.Along(0, inside, bend, corner);
        }

        /// <summary>Dalla tettoia al magazzino, un lingotto per volta.</summary>
        IEnumerable<Act> Clear(Person me, Forge f, int i)
        {
            if (f.pile == 0) { foreach (var a in Idle(me)) yield return a; yield break; }
            Pt street = f.Place(5.4 + i * 0.95, 5.4), inside = f.Place(Forge.Pile.x + 0.7 + i * 0.95, Forge.Pile.z + 1.8);
            // Un masso o un cespuglio può stare proprio lì: si prende la corsia un po' più vicino alla tettoia.
            for (var t = 0; t < 8 && land.obstacles.Hit(street.x, street.z, 0.35); t++) street = new Pt(street.x + (inside.x - street.x) * 0.1, street.z + (inside.z - street.z) * 0.1);
            yield return Act.To(street);
            yield return Act.Along(0, street, inside);
            yield return Act.Do(Gesture.Lift, 1.3, f.Place(Forge.Pile.x, Forge.Pile.z), -1, true);
            if (f.pile > 0) { f.pile--; me.load = Load.Of(Good.Ingot); }
            yield return Act.Along(0, inside, street);
            if (me.load.Any) foreach (var a in Store(me, Load.None)) yield return a;
        }

        /// <summary>Porta gli ingredienti dal magazzino alla bottega, e il prodotto dalla bottega al magazzino.</summary>
        IEnumerable<Act> Supply(Person me, Pt spot, Pt face, Good[] from, Good? to, bool step)
        {
            spot = Ashore(spot, face);
            if (!(step ? hour.step : hour.work)) { foreach (var a in Idle(me)) yield return a; yield break; }
            foreach (var a in Store(me, from.Length > 0 ? Load.Of(from[(int)clock % from.Length]) : Load.None)) yield return a;
            yield return Act.To(spot);
            // Se c'era folla ed è rimasto dove arriva l'onda, si avvicina ancora.
            for (var i = 0; i < 3 && Wet(me.At); i++) yield return Act.To(Ashore(me.At, face));
            if (me.load.Any && !Wet(me.At))
            {
                me.load = Load.None;
                yield return Act.Do(Gesture.Drop, 1.5, face);
            }
            yield return Act.Do(Gesture.Talk, 3 + me.luck * 3, face);
            if (to == null) yield break;
            yield return Act.Do(Gesture.Lift, 1.5, face);
            me.load = Load.Of(to.Value);
        }

        /// <summary>Al molo si portano le merci solo se c'è una nave da caricare.</summary>
        /// <summary>I facchini: quando arriva un carretto portano la merce in magazzino, e tornano con quella che parte. Tra un carretto e l'altro tengono pulito lo spiazzo.</summary>
        IEnumerable<Act> Haul(Person me, int k)
        {
            if (me.load.Any) { foreach (var a in Store(me, Load.None)) yield return a; yield break; }
            var w = Crowd.Docked(quarter);
            bool Still() => w.Place == quarter && w.Served && !hour.rest;
            var down = w != null && !Rest(me) && w.Claim();
            if (down)
            {
                var got = false;
                try
                {
                    yield return Beside(w, k);
                    if (Still() && M.Distance(me.At, w.Hand(k)) < 1.95)
                    {
                        w.Pass(1);
                        yield return Act.Do(Gesture.Lift, Wagon.Heave, w.Bed, -1, true);
                        if (Still()) { me.load = Load.Of(w.load); w.Taken(); got = true; }
                    }
                }
                finally { if (!got) w.Unclaim(); }
                if (!got) yield break;
            }
            if (w == null || Rest(me) || !w.Promise())
            {
                if (down) { foreach (var a in Store(me, Load.None)) yield return a; yield break; }
                yield return Act.To(Post(k));
                yield return k == 0 ? Act.Do(Gesture.Broom, 4 + me.luck * 3, quarter.depot.yard, Dust) : Act.Do(Gesture.Wait, 3 + me.luck * 3, quarter.depot.yard);
                yield break;
            }
            var gave = false;
            try
            {
                foreach (var a in Store(me, Load.Of(w.Next))) yield return a;
                if (me.load.Any && Still())
                {
                    yield return Beside(w, k);
                    if (Still() && M.Distance(me.At, w.Hand(k)) < 1.95)
                    {
                        w.Pass(-1);
                        yield return Act.Do(Gesture.Drop, Wagon.Heave, w.Bed, -1, true);
                        me.load = Load.None; w.Given(); gave = true;
                    }
                }
            }
            finally { if (!gave) w.Unpromise(); }
        }
        readonly Pt?[] posts = new Pt?[Wagon.Most];
        /// <summary>Dove i facchini aspettano: di fianco allo spiazzo del magazzino, fuori dalla fila e dalla strada.</summary>
        Pt Post(int k)
        {
            if (posts[k] is Pt known) return known;
            for (var r = 3.6; r < 9; r += 0.7)
                for (var i = 0; i < 10; i++)
                {
                    var a = (1.6 - i / 2 * 0.2) * ((i + k) % 2 == 0 ? 1 : -1);
                    var p = Land.Facing(quarter.depot.yard, quarter.depot.yaw, Math.Sin(a) * r, Math.Cos(a) * r - 0.5);
                    if (Math.Abs(Math.Sin(a) * r) < 3) continue;
                    if (!land.Free(p) || !Firm(p) || land.InCrop(p, 0.5) || land.OnRoad(p, 2.2) || land.OnTrack(p, 1.9) || land.obstacles.Hit(p.x, p.z, 0.6)) continue;
                    if (Crowd.At(quarter.depot).row is List<Pt> row && row.Exists(o => M.Distance(o, p) < 1.1) || Enumerable.Range(0, k).Any(o => M.Distance(Post(o), p) < 1.6) || houses.Exists(h => M.Distance(h.door, p) < 1.8)) continue;
                    return (posts[k] = p).Value;
                }
            return (posts[k] = Yard).Value;
        }

        IEnumerable<Act> LoadShip(Person me, int i)
        {
            if (!hour.ship) { foreach (var a in Idle(me)) yield return a; yield break; }
            foreach (var a in Store(me, Load.Of(good ?? Good.Food))) yield return a;
            var lane = i % 2 == 1 ? 0.35 : -0.25;
            Pt near = quarter.At(4.6, lane), far = quarter.At(-9 + i * 2, lane);
            yield return Act.To(near);
            // Arrivati quando è già sera, non si comincia.
            if (Rest(me)) yield break;
            yield return Act.Along(0, near, far);
            me.load = Load.None;
            yield return Act.Do(Gesture.Drop, 1.8, quarter.At(-9 + i * 2, 6), -1, true);
            yield return Act.Along(0, far, near);
        }

        IEnumerable<Act> Fish(Person me)
        {
            Pt near = quarter.At(4.6, 0.75), far = quarter.At(-11.9, 0.75);
            yield return Act.To(near);
            // Arrivati quando è già sera, non si comincia.
            if (Rest(me)) yield break;
            yield return Act.Along(0, near, far);
            for (var i = 0; i < 6 && !Rest(me); i++) yield return Act.Do(Gesture.Rod, 12, quarter.At(-30, 0.75), -1, true);
            yield return Act.Along(0, far, near);
            foreach (var a in Idle(me)) yield return a;
        }

        /// <summary>Spazza davanti a una porta: raduna le foglie cadute in un mucchio, lo raccoglie e lo porta via.</summary>
        IEnumerable<Act> SweepDoor(Person me)
        {
            // Meglio le porte girate verso chi guarda: dietro alle case il suo lavoro non si vedrebbe.
            const double from = -2.6, to = 1.8;
            // E solo dove lo spazzino può camminare dritto senza trovarsi un albero o un muro davanti.
            bool Room(House h) => !Wet(h.door) && !land.InCrop(Land.Facing(h.door, h.yaw, from, 0.5), 0.2) && !land.InCrop(Land.Facing(h.door, h.yaw, to, 0.5), 0.2) && !Wet(Land.Facing(h.door, h.yaw, from, 0.5)) && !Wet(Land.Facing(h.door, h.yaw, to, 0.5)) && Solid(Land.Facing(h.door, h.yaw, to, 0.5)) && land.obstacles.Clear(Land.Facing(h.door, h.yaw, from, 0.5), Land.Facing(h.door, h.yaw, to + 0.2, 0.5), 0.3) && !land.obstacles.Hit(Land.Facing(h.door, h.yaw, to, 0.5).x, Land.Facing(h.door, h.yaw, to, 0.5).z, 0.5);
            var open = houses.Where(h => Math.Cos(h.yaw - Math.PI / 4) > 0.3 && Room(h)).ToList();
            if (open.Count == 0) open = houses.Where(Room).ToList();
            if (open.Count == 0) { foreach (var a in Idle(me)) yield return a; yield break; }
            var home = open[random.Next(open.Count)];
            Pt At(double side, double ahead = 0.5) => Land.Facing(home.door, home.yaw, side, ahead);
            leaves.Clear();
            for (var i = 0; i < Fallen; i++) leaves.Add(new Leaf { at = At(from + 0.8 + random.NextDouble() * (to - from), 0.5 + (random.NextDouble() - 0.5) * 1.5), since = clock + random.NextDouble() * 5, turn = random.NextDouble() * 6 });
            yield return Act.To(At(from));
            var sweep = Act.Along(0.32, At(from), At(to));
            sweep.gesture = Gesture.Broom;
            sweep.chips = Dust;
            double sin = Math.Sin(home.yaw), cos = Math.Cos(home.yaw);
            sweep.each = gone =>
            {
                // Le foglie arrivate sotto la scopa vengono spinte avanti, tutte insieme.
                var edge = from + gone + 0.7;
                foreach (var leaf in leaves)
                {
                    double dx = leaf.at.x - home.door.x, dz = leaf.at.z - home.door.z, side = dx * cos - dz * sin, ahead = dx * sin + dz * cos;
                    var front = edge + leaf.turn % 1 * 0.35;
                    if (side < front) leaf.at = At(front, 0.5 + (ahead - 0.5) * 0.985);
                }
            };
            yield return sweep;
            yield return Act.Do(Wet(me.At) ? Gesture.Wait : Gesture.Fill, 2, At(to + 1));
            leaves.Clear();
            me.load = Load.Litter;
            yield return Act.To(Meadow(() => Dry(24 + random.NextDouble() * 6, 10 + random.NextDouble() * 4)));
            me.load = Load.None;
            yield return Act.Do(Gesture.Drop, 1.6);
        }

        IEnumerable<Act> Play(Person me)
        {
            yield return Act.To(Meadow(() => Dry(8 + random.NextDouble() * 12, (random.NextDouble() - 0.5) * 8)), Person.Run * 0.8);
            if (random.NextDouble() < 0.5) yield return Act.Do(Gesture.Wait, 1 + random.NextDouble() * 3);
        }
    }
}
