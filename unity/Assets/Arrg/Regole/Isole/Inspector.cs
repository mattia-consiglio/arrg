using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole.Isole
{
    /// <summary>Un difetto di un'isola: cosa non va e dove.</summary>
    public sealed class Flaw
    {
        public enum Kind { Overlap, Hanging, Wet, Door, Road, Depot, Tree, Field, Stuck, Merged, Crossed, Buried, Crammed, Late, Idle, Cart, Clash, Rough, Pond, Backwards, Hidden, Covered, Soaked, Trample, Tide, Litter, Steep, Shallow, Detour }
        public Kind kind;
        public string text;
        public Pt at;
        /// <summary>Dopo quanti secondi di vita dell'isola è successo. Null se è un difetto di ciò che sta fermo.</summary>
        public double? after;
        /// <summary>Mezzo difetto: qualcuno è passato troppo vicino a qualcosa, ma senza entrarci. Non conta contro l'isola.</summary>
        public bool half;
        /// <summary>Che cosa ne ha detto chi l'ha guardato: "vero", "falso" o niente.</summary>
        public string verdict;
    }

    /// <summary>Guarda un'isola appena nata e cerca ciò che non dovrebbe mai succedere: edifici uno nell'altro o nell'acqua, porte chiuse, strade che mancano, gente bloccata.</summary>
    public static class Inspector
    {
        /// <summary>Quanto può scendere il terreno sotto un edificio: le fondamenta arrivano fin lì.</summary>
        const double Footing = 0.95;

        /// <summary>Quanto pesa: 2 grave, chi passa dentro le cose o non può andare avanti; 1 medio, edifici e terreno; 0 lieve, le piante e i mezzi difetti.</summary>
        public static int Grade(Flaw f) => f.half ? 0 : f.kind switch
        {
            Flaw.Kind.Soaked or Flaw.Kind.Tree => 0,
            Flaw.Kind.Overlap or Flaw.Kind.Hanging or Flaw.Kind.Wet or Flaw.Kind.Rough or Flaw.Kind.Buried or Flaw.Kind.Field or Flaw.Kind.Backwards or Flaw.Kind.Hidden or Flaw.Kind.Tide or Flaw.Kind.Litter or Flaw.Kind.Steep or Flaw.Kind.Shallow or Flaw.Kind.Detour => 1,
            _ => 2
        };
        public static string GradeName(int grade) => grade == 2 ? "Grave" : grade == 1 ? "Medio" : "Lieve";
        /// <summary>Il nome da mostrare: un mezzo difetto lo dice.</summary>
        public static string NameOf(Flaw f) => f.half ? "Gente troppo vicina agli oggetti" : NameOf(f.kind);
        public static string NameOf(Flaw.Kind kind) => kind switch
        {
            Flaw.Kind.Overlap => "Edifici uno nell'altro", Flaw.Kind.Hanging => "Edifici sospesi", Flaw.Kind.Wet => "Edifici nell'acqua", Flaw.Kind.Door => "Porte bloccate",
            Flaw.Kind.Road => "Strade che mancano", Flaw.Kind.Depot => "Magazzini isolati", Flaw.Kind.Tree => "Alberi sui sentieri", Flaw.Kind.Field => "Campi che mancano",
            Flaw.Kind.Stuck => "Gente bloccata", Flaw.Kind.Tide => "Gente al lavoro nell'acqua", Flaw.Kind.Crammed => "Gente ammassata all'inizio", Flaw.Kind.Late => "Gente fuori la notte", Flaw.Kind.Idle => "Giornate incomplete", Flaw.Kind.Pond => "Gente nella fonte", Flaw.Kind.Cart => "Carretti fermi senza motivo", Flaw.Kind.Clash => "Carretti uno nell'altro", Flaw.Kind.Backwards => "Edifici girati di spalle", Flaw.Kind.Hidden => "Ingressi nascosti", Flaw.Kind.Covered => "Strade coperte", Flaw.Kind.Soaked => "Piante nella fonte", Flaw.Kind.Trample => "Gente in mezzo ai campi", Flaw.Kind.Rough => "Strade dei carri sconnesse", Flaw.Kind.Buried => "Sentieri sotto gli edifici", Flaw.Kind.Merged => "Gente che si attraversa", Flaw.Kind.Litter => "Cose in mezzo alla strada", Flaw.Kind.Steep => "Vie troppo ripide", Flaw.Kind.Shallow => "Moli senza fondale", Flaw.Kind.Detour => "Giri troppo lunghi", _ => "Gente dentro le cose",
        };

        /// <summary>Da quale versione delle regole il generatore si corregge da solo per un difetto.</summary>
        public static int Since(Flaw.Kind kind) => kind >= Flaw.Kind.Litter ? 6 : kind >= Flaw.Kind.Backwards ? 4 : 1;

        static bool Built(Prop p) => p.kind is PropKind.House or PropKind.Tower or PropKind.Slip or PropKind.Depot or PropKind.Work or PropKind.Annex or PropKind.Mill;
        static string Called(Prop p) => p.kind switch
        {
            PropKind.House => "una casa", PropKind.Tower => "la torre", PropKind.Slip => "lo scalo", PropKind.Depot => "un magazzino", PropKind.Mill => "il mulino", PropKind.Annex => "la seconda bottega", _ => "la bottega",
        };

        /// <summary>Che cos'è, per chi legge: gli edifici per mestiere, il resto dal suo modello.</summary>
        /// <summary>"la bottega" diventa "dalla bottega", "una casa" resta "da una casa".</summary>
        internal static string From(string name) => name.StartsWith("la ") ? "dalla " + name.Substring(3) : name.StartsWith("lo ") ? "dallo " + name.Substring(3) : name.StartsWith("il ") ? "dal " + name.Substring(3) : name.StartsWith("l'") ? "dall'" + name.Substring(2) : "da " + name;
        internal static string Named(Prop p) => p == null ? "qualcosa" : Built(p) ? Called(p) : p.kind == PropKind.Crag ? "una roccia della scogliera" : p.kind == PropKind.Rock ? "un masso" : p.kind == PropKind.Plant ? p.small ? "un cespuglio" : "un albero"
            : p.model == null ? "la fonte" : "«" + p.model.Substring(p.model.LastIndexOf('/') + 1).TrimEnd('1', '2', '3', '4', '5').Replace('_', ' ') + "»";

        /// <summary>I difetti di ciò che sta fermo.</summary>
        public static List<Flaw> Look(Land land)
        {
            var flaws = new List<Flaw>();
            void Say(Flaw.Kind kind, Pt at, string text) => flaws.Add(new Flaw { kind = kind, at = at, text = text });
            var built = land.props.Where(Built).ToList();
            var plans = built.ToDictionary(p => p, p => new HashSet<(int, int)>(Obstacles.Spread(p)));
            for (var i = 0; i < built.Count; i++)
                for (var j = i + 1; j < built.Count; j++)
                {
                    Prop a = built[i], b = built[j];
                    if (M.Distance(a.At, b.At) > 26) continue;
                    var shared = plans[a].Count(plans[b].Contains);
                    // Una o due caselle sono il bordo che si arrotonda, non un muro dentro l'altro.
                    if (shared > 3) Say(Flaw.Kind.Overlap, a.At, $"{Called(a)} e {Called(b)}{(a.port != null && a.port == b.port ? " di " + a.port.name : "")} si toccano");
                }
            foreach (var p in built)
            {
                var plan = plans[p];
                if (plan.Count == 0) continue;
                double least = double.PositiveInfinity, wet = 0;
                foreach (var (i, j) in plan)
                {
                    var q = new Pt(i * Obstacles.Cell, j * Obstacles.Cell);
                    var y = land.Ground(q);
                    least = Math.Min(least, y);
                    if (y < 0) wet++;
                }
                if (p.kind == PropKind.Slip) continue;
                if (wet / plan.Count > 0.02) Say(Flaw.Kind.Wet, p.At, $"{Called(p)} sta per il {wet / plan.Count * 100:0}% nell'acqua");
                else if (p.y - least > Footing) Say(Flaw.Kind.Hanging, p.At, $"sotto {Called(p)} il terreno scende di {p.y - least:0.0} metri");
            }
            // Le rampe del magazzino grande poggiano per terra, e davanti alle porte non c'è un gradino.
            foreach (var d in land.depots)
            {
                if (!d.wide) continue;
                var floor = land.Ground(d.spot);
                foreach (var side in new[] { -4.6, -2.8, -1, 1.6, Depot.Gate, 4.7 })
                {
                    var before = floor;
                    for (var ahead = 4.0; ahead < 8.1; ahead += 0.5)
                    {
                        var y = land.Ground(d.At(side, ahead));
                        if (ahead < 5.6 && Math.Abs(y - floor) > 0.4 || Math.Abs(y - before) > 0.45) { Say(Flaw.Kind.Hanging, d.At(side, ahead), $"davanti a un magazzino c'è un gradino di {Math.Max(Math.Abs(y - before), ahead < 5.6 ? Math.Abs(y - floor) : 0) * 100:0} centimetri"); break; }
                        before = y;
                    }
                }
            }
            foreach (var q in land.quarters)
            {
                var gate = q.At(18.6, 1);
                var homes = land.Homes(q).ToList();
                foreach (var h in homes)
                {
                    if (!land.props.Exists(p => p.kind == PropKind.House && M.Distance(p.At, h.at) < 0.1)) { Say(Flaw.Kind.Wet, h.at, $"una casa di {q.port.name} non c'è: il suo posto è nell'acqua"); continue; }
                    var door = Land.DoorOf(h, q.port.owner, 1.3);
                    if (land.obstacles.Hit(door.x, door.z, Land.Elbows)) Say(Flaw.Kind.Door, door, $"davanti alla porta di una casa di {q.port.name} c'è qualcosa");
                    else if (!Walkable(land, door, gate)) Say(Flaw.Kind.Door, door, $"da una casa di {q.port.name} non si arriva alla strada");
                }
                var works = land.props.Where(p => p.port == q.port).ToList();
                if (!Land.IsField(q.work) && !works.Exists(p => p.kind == PropKind.Work)) Say(Flaw.Kind.Wet, q.site, $"la bottega di {q.port.name} non c'è: il suo posto è nell'acqua");
                if (q.annex != null && !works.Exists(p => p.kind == PropKind.Annex)) Say(Flaw.Kind.Wet, q.annex.spot, $"la seconda bottega di {q.port.name} non c'è: il suo posto è nell'acqua");
                if (!works.Exists(p => p.kind == PropKind.Tower)) Say(Flaw.Kind.Wet, q.Tower, $"la torre di {q.port.name} non c'è: il suo posto è nell'acqua");
                if (Land.IsField(q.work) && land.Plots(q).Count == 0) Say(Flaw.Kind.Field, q.site, $"{q.port.name} vive dei campi ma non ne ha nessuno");
                if (!Walkable(land, q.At(6, 0), gate)) Say(Flaw.Kind.Road, q.At(6, 0), $"dal molo di {q.port.name} non si arriva al paese");
                if (q.depot == null) Say(Flaw.Kind.Depot, q.site, $"{q.port.name} non ha un magazzino");
                else if (!Walkable(land, q.depot.yard, gate)) Say(Flaw.Kind.Depot, q.depot.yard, $"dal magazzino non si arriva a {q.port.name}");
            }
            // Un sentiero può arrivare a un edificio, non passarci sotto e uscire dall'altra parte.
            foreach (var (path, wide) in land.Ways)
                foreach (var p in built)
                {
                    if (p.kind == PropKind.Slip) continue;
                    var plan = plans[p];
                    var hits = new List<(Pt at, bool inside)>();
                    for (var i = 1; i < path.Count; i++)
                    {
                        Pt a = path[i - 1], b = path[i];
                        var far = M.Distance(a, b);
                        if (far < 0.01) continue;
                        double nx = (b.z - a.z) / far * wide * 0.5, nz = (a.x - b.x) / far * wide * 0.5;
                        bool In(double x, double z) => plan.Contains((M.RoundInt(x / Obstacles.Cell), M.RoundInt(z / Obstacles.Cell)));
                        for (var d = 0.0; d < far; d += 0.2) { double x = a.x + (b.x - a.x) * d / far, z = a.z + (b.z - a.z) * d / far; hits.Add((new Pt(x, z), In(x, z) || In(x + nx, z + nz) || In(x - nx, z - nz))); }
                    }
                    int from = hits.FindIndex(h => h.inside), to = hits.FindLastIndex(h => h.inside);
                    // Chi comincia o finisce davanti all'edificio ci arriva soltanto.
                    if (from < 0 || (to - from) * 0.2 < 0.8 || M.Distance(path[0], p.At) < 4 || M.Distance(path[path.Count - 1], p.At) < 4) continue;
                    Say(Flaw.Kind.Buried, hits[(from + to) / 2].at, $"un sentiero passa per {(to - from) * 0.2:0.0} metri sotto {Called(p)}" + (System.Environment.GetEnvironmentVariable("DOVE") == null ? "" : $" [largo {wide}, {path.Count} punti, lungo {hits.Count * .2:0.0}, da {from * .2:0.0} a {to * .2:0.0}, lontano dal centro {hits.Skip(from).Take(to - from + 1).Min(h => M.Distance(h.at, p.At)):0.0}, capi {M.Distance(path[0], p.At):0.0} {M.Distance(path[path.Count - 1], p.At):0.0} {p.model}]"));
                }
            foreach (var p in built) Entrance(p, built, Say);
            // Solo sulle isole nuove: su quelle di prima farebbe scegliere un'altra disposizione, e le partite cominciate cambierebbero.
            foreach (var p in built)
                if (land.Stowed && p.model.Contains("mulino"))
                    foreach (var o in built)
                        if (o != p && Mill.Sweeps(new Block(p.model, p.At, p.yaw), new Block(o.model, o.At, o.yaw), 0.1)) Say(Flaw.Kind.Overlap, p.At, $"le pale del mulino toccano {Called(o)}");
            Passable(land, Say);
            // Senza una strada si è uniti solo se si passa per un altro paese.
            var joined = new HashSet<Quarter>(land.quarters.Take(1));
            for (var grown = true; grown;) { grown = false; foreach (var r in land.roads) if (joined.Contains(r.a) != joined.Contains(r.b)) { joined.Add(r.a); joined.Add(r.b); grown = true; } }
            foreach (var q in land.quarters) if (!joined.Contains(q)) Say(Flaw.Kind.Road, q.At(18.6, 1), $"{q.port.name} non ha una strada verso gli altri porti");
            foreach (var p in land.props) if (p.kind == PropKind.Plant && land.InPond(p.At)) Say(Flaw.Kind.Soaked, p.At, "una pianta di terra cresce nell'acqua della fonte");
            // Ciò che si vede dall'alto su una strada dev'essere la strada: un blocco di scogliera la nasconderebbe.
            foreach (var c in land.crags.Values)
            {
                var hid = Obstacles.Spread(c).Select(k => new Pt(k.i * Obstacles.Cell, k.j * Obstacles.Cell)).Where(p => land.OnPath(p, 0)).ToList();
                if (hid.Count > 2) Say(Flaw.Kind.Covered, hid[hid.Count / 2], "un blocco della scogliera copre la strada");
            }
            foreach (var (at, text) in Wagon.Bumps(land)) Say(Flaw.Kind.Rough, at, text);
            foreach (var p in land.props)
                if (p.kind is PropKind.Plant or PropKind.Rock && land.OnPath(p.At, p.kind == PropKind.Plant && p.small ? 0.3 : p.trunk * p.scale)) Say(Flaw.Kind.Tree, p.At, $"{(p.kind == PropKind.Rock ? "un masso" : p.small ? "un cespuglio" : "un albero")} in mezzo a un sentiero");
            return flaws;
        }

        /// <summary>Un edificio mostra la facciata a chi gioca, e nessun altro le sta davanti.</summary>
        static void Entrance(Prop p, List<Prop> built, Action<Flaw.Kind, Pt, string> say)
        {
            if (!Sight.Fronted(p.model)) return;
            var me = new Block(p.model, p.At, p.yaw);
            var door = Land.Facing(p.At, p.yaw, 0, me.plan.front);
            var turned = Sight.Turned(p.yaw);
            if (turned > Sight.Sideways) { say(Flaw.Kind.Backwards, door, $"{Called(p)}: la facciata è girata di {turned * 180 / Math.PI:0} gradi rispetto a chi guarda"); return; }
            var veil = 0;
            foreach (var o in built) if (o != p) veil |= Sight.Veil(me, new Block(o.model, o.At, o.yaw), o.y - p.y);
            if (Sight.Lost(veil)) say(Flaw.Kind.Hidden, door, $"davanti all'ingresso di {Called(p)} c'è un altro edificio, che lo copre");
        }

        /// <summary>Si va dappertutto comodi: per terra niente in mezzo, salite che si salgono, strade che non girano al largo, e acqua abbastanza sotto le navi.</summary>
        static void Passable(Land land, Action<Flaw.Kind, Pt, string> say)
        {
            foreach (var p in land.props)
                if (p.kind is PropKind.Barrels or PropKind.Stump && land.OnPath(p.At, p.trunk * 0.5)) say(Flaw.Kind.Litter, p.At, p.kind == PropKind.Barrels ? "una botte sta in mezzo a una via" : "un ceppo sta in mezzo a una via");
            foreach (var (path, wide) in land.Ways)
            {
                var course = new Course(path);
                double worst = 0, before = land.Ground(course.At(0).at); var where = path[0];
                for (var s = 0.5; s < course.length; s += 0.5)
                {
                    var at = course.At(s).at; var y = land.Ground(at);
                    if (Math.Abs(y - before) > worst) (worst, where) = (Math.Abs(y - before), at);
                    before = y;
                }
                if (worst > Climb) say(Flaw.Kind.Steep, where, $"una via sale di {worst:0.0} metri in mezzo metro");
            }
            foreach (var q in land.quarters)
            {
                var least = double.PositiveInfinity;
                for (var out_ = 0.0; out_ <= 60; out_ += 3) for (var side = -4.0; side <= 4; side += 4) least = Math.Min(least, -land.Ground(q.At(-9 - out_, side)));
                if (least < Draught) say(Flaw.Kind.Shallow, q.port.dock, $"davanti al molo di {q.port.name} ci sono solo {Math.Max(0, least):0.0} metri d'acqua");
                var gate = q.At(18.6, 1);
                void Far(string from, Pt a, string to, Pt b)
                {
                    var straight = M.Distance(a, b);
                    var walked = Trails.Measure(land.walks.Path(land.obstacles.Free(a, Land.Elbows), land.obstacles.Free(b, Land.Elbows)));
                    if (walked > straight * 3 && walked - straight > 15) say(Flaw.Kind.Detour, a, $"{from} {to} si fanno {walked:0} metri, in linea d'aria sono {straight:0}");
                }
                foreach (var h in land.Homes(q))
                {
                    var door = Land.DoorOf(h, q.port.owner, 1.3);
                    Far("da una casa", door, "alla piazza", gate);
                    if (q.depot != null) Far("da una casa", door, "al magazzino", q.depot.yard);
                }
                if (q.depot != null) Far("dal molo", q.At(6, 0), "al magazzino", q.depot.yard);
            }
        }
        /// <summary>Quanto può salire una via in mezzo metro, e quanta acqua serve a una nave.</summary>
        const double Climb = 0.9, Draught = 1.2;

        static bool Walkable(Land land, Pt a, Pt b)
        {
            var path = land.walks.Path(land.obstacles.Free(a, Land.Elbows), land.obstacles.Free(b, Land.Elbows));
            for (var i = 1; i < path.Count; i++)
            {
                if (!land.obstacles.Clear(path[i - 1], path[i], 0.15)) return false;
                var n = (int)Math.Ceiling(M.Distance(path[i - 1], path[i]) / 1.5);
                for (var k = 0; k <= n; k++) if (land.Ground(new Pt(path[i - 1].x + (path[i].x - path[i - 1].x) * k / Math.Max(1, n), path[i - 1].z + (path[i].z - path[i - 1].z) * k / Math.Max(1, n))) < -0.1) return false;
            }
            return true;
        }

        internal static double Width(Person p) => (p.trade == Trade.Child ? 0.26 : p.woman ? 0.35 : 0.31) * p.size;

        /// <summary>Una giornata intera e la mattina dopo, in secondi di gioco.</summary>
        public const double WholeDay = Monsters.Day * 1.15;
        public const double Morning = Monsters.Day * 0.1, Bedtime = 30;

        /// <summary>Fa vivere l'isola per un po' e segna chi resta bloccato, chi si attraversa e chi passa dentro le cose. Ogni difetto si dice una volta sola.</summary>
        public static List<Flaw> Live(Land land, double seconds, Func<bool> stop = null, List<Flaw> near = null)
        {
            var whole = seconds >= Monsters.Day;
            var alive = new Alive(land);
            var vigil = new Vigil(land, alive.folks, alive.wagons);
            var steps = (int)(seconds * 10);
            for (var i = 0; i < steps && stop?.Invoke() != true; i++)
            {
                // Con una giornata intera l'alba e il tramonto sono quelli veri: si comincia a metà mattina e si finisce la mattina dopo.
                var night = whole ? alive.Night : i > steps * 0.65 && i < steps * 0.8;
                alive.Step(night);
                vigil.Look(whole && night);
            }
            if (whole && stop?.Invoke() != true) vigil.Close();
            foreach (var f in alive.folks) f.Leave();
            near?.AddRange(vigil.near);
            return vigil.flaws;
        }
    }

    /// <summary>Un'isola con la sua gente e i suoi carretti, che vive a passi di un decimo di secondo. Dallo stesso codice viene sempre la stessa vita: si può rifare fino a un istante qualunque.</summary>
    public sealed class Alive
    {
        public readonly Crowd crowd = new Crowd();
        public readonly List<Townsfolk> folks;
        public readonly List<Wagon> wagons;
        public int steps;
        public double Seconds => steps * Vigil.Beat;
        public bool Night => Monsters.IsNight(Seconds + Inspector.Morning);

        public Alive(Land land)
        {
            folks = land.quarters.Select(q => new Townsfolk(q, land, crowd)).ToList();
            wagons = Wagon.Of(land, crowd);
        }

        public void Step(bool night)
        {
            var hour = new Hour { rest = night, left = Monsters.UntilNight(Seconds + Inspector.Morning), work = !night, step = !night, ship = steps % 900 > 300 };
            foreach (var f in folks) f.Update(Seconds, Vigil.Beat, hour);
            foreach (var w in wagons) w.Update(Seconds, Vigil.Beat, night, wagons, hour.left);
            steps++;
        }
    }

    /// <summary>Chi sorveglia un'isola viva: ogni decimo di secondo guarda persone e carretti e segna ciò che non dovrebbe succedere. Lo usano la prova in serie e l'isola che si sta guardando.</summary>
    public sealed class Vigil
    {
        /// <summary>Ogni quanti secondi si guarda.</summary>
        public const double Beat = 0.1;
        public readonly List<Flaw> flaws = new List<Flaw>();
        readonly Land land;
        readonly List<Townsfolk> folks;
        readonly List<Wagon> wagons;
        readonly HashSet<(Flaw.Kind, int, int)> said = new HashSet<(Flaw.Kind, int, int)>();
        /// <summary>Le persone passate a filo di qualcosa senza entrarci: mezzi difetti, contati a parte.</summary>
        public readonly List<Flaw> near = new List<Flaw>();
        /// <summary>Chi sta toccando qualcosa: da quando, di quanto al massimo, dove e che cosa.</summary>
        sealed class Touch { public double since, deep; public Pt at; public Prop what; public int beats; public string why; }
        readonly Dictionary<Person, Touch> inside = new Dictionary<Person, Touch>(), close = new Dictionary<Person, Touch>();
        readonly HashSet<(int, int)> grazed = new HashSet<(int, int)>();
        /// <summary>Quanto è largo il corpo senza le braccia, e quanto spazio deve restare tra il corpo e le cose.</summary>
        const double Torso = 0.22, Berth = 0.12;

        void Touches(Person p)
        {
            var free = !p.Going;
            Prop what = null;
            var gap = free ? 1 : land.obstacles.Gap(p.x, p.z, Torso * p.size + Berth, out what) - Torso * p.size;
            // Meno di tre centimetri è l'arrotondamento della pianta.
            Track(inside, p, gap < -0.03, -gap, what, true);
            Track(close, p, gap < Berth - 0.001 && gap >= -0.03, Berth - gap, what, false);
        }
        void Track(Dictionary<Person, Touch> open, Person p, bool touching, double deep, Prop what, bool real)
        {
            open.TryGetValue(p, out var t);
            if (touching)
            {
                if (t == null) open[p] = t = new Touch { since = Seconds };
                t.beats++;
                if (deep > t.deep) (t.deep, t.at, t.what, t.why) = (deep, p.At, what, Why(p));
                return;
            }
            if (t == null) return;
            open.Remove(p);
            Tell(t, real);
        }
        void Tell(Touch t, bool real)
        {
            // Un passo solo non si vede.
            if (t.beats < 3) return;
            var time = $"per {t.beats * Beat:0.0} secondi";
            if (real) { Say(Flaw.Kind.Crossed, t.at, $"una persona entra per {t.deep * 100:0} cm in {Inspector.Named(t.what)}, {time}" + t.why, t.since); return; }
            if (grazed.Add(((int)Math.Floor(t.at.x / 4), (int)Math.Floor(t.at.z / 4)))) near.Add(new Flaw { half = true, kind = Flaw.Kind.Crossed, at = t.at, after = t.since, text = $"una persona passa a {(Berth - t.deep < 0.015 ? "meno di 1" : $"{(Berth - t.deep) * 100:0}")} cm {Inspector.From(Inspector.Named(t.what))}, {time}" });
        }
        int i;
        /// <summary>Da quanti secondi è buio. Chi comincia a guardare a notte fatta lo dice.</summary>
        public double dark;
        bool abed, rushed;
        /// <summary>L'ora è stata spostata a mano: chi era lontano non ha avuto il tempo di tornare, e per quella notte non si conta chi è fuori.</summary>
        public void Rush() => rushed = true;
        /// <summary>Quante notti ha visto cominciare: ognuno deve essere tornato a casa altrettante volte.</summary>
        int nights;
        /// <summary>Da quanti secondi sorveglia.</summary>
        public double Seconds => i * Beat;

        public Vigil(Land land, List<Townsfolk> folks, List<Wagon> wagons) { this.land = land; this.folks = folks; this.wagons = wagons; }

        void Say(Flaw.Kind kind, Pt at, string text, double? when = null) { if (said.Add((kind, (int)Math.Floor(at.x / 4), (int)Math.Floor(at.z / 4)))) flaws.Add(new Flaw { kind = kind, at = at, text = text, after = when ?? Seconds }); }

        /// <summary>Un'occhiata, dopo ogni passo. `night`: è buio e la gente dovrebbe rientrare.</summary>
        public void Look(bool night)
        {
            if (night && dark == 0) nights++;
            if (night) dark += Beat; else { if (dark > 0) rushed = false; dark = 0; abed = false; }
            // Quando fa buio sono tutti a casa, tranne il guardiano.
            if (night && !rushed && dark >= Inspector.Bedtime && !abed)
            {
                abed = true;
                foreach (var f in folks) foreach (var p in f.people) if (!p.hidden && p.trade != Trade.Watch && p.trade != Trade.Carter) Say(Flaw.Kind.Late, p.At, $"una persona è ancora fuori dopo {Inspector.Bedtime:0} secondi di buio: {p.Delay}" + Why(p));
            }
            // Dove c'è il magazzino con la porta carraia, dopo un paio di minuti di buio nessun carretto è rimasto fuori.
            if (night && !rushed && land.Hedged && dark >= Inspector.Bedtime + 100 && dark < Inspector.Bedtime + 100 + Beat)
                foreach (var w in wagons) if (!w.Hidden && !w.Arriving) Say(Flaw.Kind.Cart, new Pt(w.x, w.z), $"un carretto è ancora fuori dopo {Inspector.Bedtime + 100:0} secondi di buio" + (explain ? w.Why : ""));
            // Chi guida un carretto arriva quando può: ha qualche secondo in più per chiuderlo in magazzino e tornare a casa.
            if (night && !rushed && dark >= Inspector.Bedtime + 50 && dark < Inspector.Bedtime + 50 + Beat)
                foreach (var f in folks) foreach (var p in f.people) if (!p.hidden && p.trade == Trade.Carter) Say(Flaw.Kind.Late, p.At, $"una persona è ancora fuori dopo {Inspector.Bedtime + 50:0} secondi di buio: {p.Delay}" + Why(p));
            if (i == 0)
                foreach (var f in folks)
                {
                    var there = f.people.Where(p => !p.hidden).ToList();
                    var worst = there.OrderByDescending(p => there.Count(o => M.Distance(o.At, p.At) < 3)).FirstOrDefault();
                    var many = worst == null ? 0 : there.Count(o => M.Distance(o.At, worst.At) < 3);
                    if (many > 6 && many * 2 > there.Count) Say(Flaw.Kind.Crammed, worst.At, $"{many} persone su {there.Count} cominciano nello stesso punto" + (explain ? string.Concat(there.Where(o => M.Distance(o.At, worst.At) < 3).Select(o => $" | {o.x:0.0} {o.z:0.0}" + Why(o))) : ""));
                }
            if (i++ >= 20) Bodies((i - 1) / 10); // appena nati si sistemano
        }

        /// <summary>Per chi cerca la causa: che cosa stava facendo.</summary>
        static readonly bool explain = Environment.GetEnvironmentVariable("PERCHE") != null;
        static string Why(Person p) => explain ? " " + p.Why : "";

        /// <summary>In mezzo alle piante, non a filo: ce ne sono anche mezzo passo più in là, da ogni parte. Gli orli dei campi sono frastagliati.</summary>
        bool Amid(Pt p) => land.InCrop(p, -0.35) && land.InCrop(new Pt(p.x + 0.35, p.z)) && land.InCrop(new Pt(p.x - 0.35, p.z)) && land.InCrop(new Pt(p.x, p.z + 0.35)) && land.InCrop(new Pt(p.x, p.z - 0.35));

        void Bodies(int secs)
        {
            for (var k = 0; k < wagons.Count; k++)
            {
                var w = wagons[k];
                if (w.Waiting > 150) Say(Flaw.Kind.Cart, new Pt(w.x, w.z), $"un carretto aspetta da {w.Waiting:0} secondi che un altro liberi la strada, dopo {secs} secondi");
                if (w.Idle > 25) Say(Flaw.Kind.Cart, new Pt(w.x, w.z), $"un carretto è fermo da {w.Idle:0} secondi senza motivo, dopo {secs} secondi" + (explain ? w.Why : ""));
                for (var j = k + 1; j < wagons.Count; j++)
                    if (w.discs.Any(d => wagons[j].discs.Any(e => M.Hypot(d.x - e.x, d.z - e.z) < d.core + e.core - 0.12))) Say(Flaw.Kind.Clash, new Pt(w.x, w.z), $"due carretti si toccano, dopo {secs} secondi");
            }
            var seen = folks.SelectMany(f => f.people).Where(p => !p.hidden).ToList();
            for (var k = 0; k < seen.Count; k++)
            {
                var p = seen[k];
                // Nei campi entra solo chi li coltiva; gli altri passano dai sentieri, o tra un campo e l'altro.
                if (p.trade != Trade.Field && p.Going && Amid(p.At)) Say(Flaw.Kind.Trample, p.At, $"qualcuno che non coltiva attraversa un campo, dopo {secs} secondi" + Why(p));
                // Dove l'onda si stende sulla sabbia si passa, ma non ci si mette a lavorare.
                if (p.Doing is Act job && job.kind == Act.Kind.Do && job.gesture is not (Gesture.Wait or Gesture.Talk) && p.gesture is not (Gesture.Wait or Gesture.Talk) && folks.Exists(f => f.people.Contains(p) && f.Wet(p.At))) Say(Flaw.Kind.Tide, p.At, $"una persona lavora dove arriva l'onda, dopo {secs} secondi" + Why(p));
                if (land.InPond(p.At, -0.3)) Say(Flaw.Kind.Pond, p.At, $"una persona è nell'acqua della fonte, dopo {secs} secondi" + Why(p));
                if (p.stuck > 12) Say(Flaw.Kind.Stuck, p.At, $"una persona resta ferma e non riesce a passare, dopo {secs} secondi" + Why(p));
                if (p.Jammed > 30) Say(Flaw.Kind.Stuck, p.At, $"una persona gira in tondo da {p.Jammed:0} secondi, dopo {secs} secondi" + Why(p));
                if (p.Pent > 60) Say(Flaw.Kind.Stuck, p.At, $"una persona non riesce a uscire da un angolo da {p.Pent:0} secondi, dopo {secs} secondi" + Why(p));
                Touches(p);
                for (var j = k + 1; j < seen.Count; j++) if (M.Hypot(seen[j].x - p.x, seen[j].z - p.z) < Inspector.Width(p) + Inspector.Width(seen[j]) - 0.03) Say(Flaw.Kind.Merged, p.At, $"due persone si attraversano, dopo {secs} secondi");
                foreach (var w in wagons) if (w.discs.Any(d => M.Hypot(d.x - p.x, d.z - p.z) < d.r + Inspector.Width(p) - 0.25)) Say(Flaw.Kind.Merged, p.At, $"un carretto passa addosso a una persona, dopo {secs} secondi" + (explain ? w.Why + $" via {w.Stage} persona {p.x:0.0} {p.z:0.0}" : "") + Why(p));
            }
        }

        /// <summary>A giornata finita: ognuno deve aver fatto almeno un giro del suo mestiere, essere tornato a casa ed esserne uscito di nuovo.</summary>
        public void Close()
        {
            foreach (var t in inside.Values) Tell(t, true);
            foreach (var f in folks)
            {
                foreach (var p in f.people)
                    if (p.trade != Trade.Carter && (p.rounds == 0 || p.backs < Math.Max(1, nights) - (p.trade == Trade.Watch && !p.hidden ? 1 : 0) /* il guardiano finisce all'alba: può essere ancora per strada */ || p.outs < Math.Max(1, nights))) Say(Flaw.Kind.Idle, p.At, $"una persona di {f.quarter.port.name} in un giorno intero ha finito {p.rounds} giri di lavoro, è uscita {p.outs} volte e rientrata {p.backs}" + (explain ? $" notti {nights}, n. {f.people.IndexOf(p)}" : "") + Why(p));
                foreach (var h in f.houses) if (!h.used && f.people.Count >= f.houses.Count) Say(Flaw.Kind.Idle, h.door, $"in un giorno intero nessuno è uscito da una casa di {f.quarter.port.name}");
                if (f.quarter.depot != null && f.people.Sum(p => p.carried) == 0) Say(Flaw.Kind.Idle, f.quarter.depot.yard, $"in un giorno intero nessuno ha portato niente al magazzino di {f.quarter.port.name}");
            }
        }
    }
}
