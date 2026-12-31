using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    /// <summary>Un carretto tirato da un asino o da un cavallo, che fa la spola tra due porti. Chi lo guida cammina dietro, e alla fermata carica e scarica.</summary>
    public sealed class Wagon : Body
    {
        const double Speed = 1.9;
        /// <summary>Quanto si tiene la destra, e quanto è larga la curva per tornare indietro.</summary>
        const double Lane = 0.75, Bend = 2;
        /// <summary>Con le strade larghe per due: chi va e chi viene si passano accanto senza toccarsi.</summary>
        const double Apart = 1.15;
        /// <summary>Distanza dall'animale all'asse delle ruote, e raggio delle ruote.</summary>
        public const double Shaft = 2.45, Wheel = 0.56;
        /// <summary>Aria tra il centro del carretto e una casa: metà carro, più un po'.</summary>
        const double Room = 0.7;
        /// <summary>Spazio da lasciare al carretto davanti.</summary>
        const double Gap = 9.5;
        /// <summary>Una strada più lunga di così ha due carretti; più corta di `Short` non ne ha bisogno.</summary>
        const double Long = 90, Short = 24;
        /// <summary>Quanto può stare lontano dalla strada un magazzino perché il carretto parta da lì.</summary>
        const double Aside = 12;
        /// <summary>Secondi per ogni pezzo caricato o scaricato, prima di cominciare, e quanti pezzi porta.</summary>
        public const double Heave = 2.2, Rest = 1.1;
        public const int Most = 3;
        /// <summary>Quanto posto occupa: distanza dalla bestia e mezza larghezza di ogni pezzo. L'ultimo è chi guida.</summary>
        static readonly (double behind, double core)[] train = { (-1.1, 0.35), (-0.35, 0.45), (0.45, 0.45), (1.4, 0.6), (2, 0.8), (2.9, 0.8), (Behind, 0.37) };
        public const double Behind = 4.45;

        /// <summary>Da dove a dove arriva il convoglio, rispetto alla bestia.</summary>
        double Nose => 1.7 * size;
        double Tail => -(Behind + 0.5) * size;

        public double x, z;
        /// <summary>Metri fatti dall'inizio, e quanto va al passo da 0 a 1.</summary>
        public double walked, gait;
        /// <summary>Cosa porta, quanti pezzi, e da quanti secondi è fermo. Negativo se è in viaggio.</summary>
        public Good load;
        public int count;
        /// <summary>Quanti pezzi nuovi ci sono già sopra mentre si finisce di scaricare, e se il cassone si riempie dal fondo.</summary>
        public int fresh;
        public bool flip;
        public Good Next => to;
        /// <summary>Il paese dove è fermo. Null in viaggio.</summary>
        internal Quarter Place { get; private set; }
        /// <summary>Qui la merce la portano in magazzino i facchini, un pezzo per volta, e dal magazzino portano quella nuova: chi guida la passa giù e la sistema.</summary>
        internal bool Served => Place?.depot != null && M.Distance(Hand(0), Place.depot.yard) < Carry;
        /// <summary>Fin dove si porta la merce a mano dalla fermata alla porta del magazzino.</summary>
        public const double Carry = 32;
        /// <summary>Per le prove: un carretto riparte, dopo quanti secondi, e se ha scaricato e caricato tutto.</summary>
        public static Action<double, bool> Left;
        int leaving, coming;
        double done, hand, waited;
        int handing;
        bool settled;
        /// <summary>Dove sta chi aiuta, dietro al carro, accanto a chi guida.</summary>
        internal Pt Hand(int k) { var (p, h) = course.At((at - (Behind + 1.05) * size + course.length * 2) % course.length); var side = (k % 3 - 1) * 0.85; return new Pt(p.x + Math.Cos(h) * side, p.z - Math.Sin(h) * side); }
        /// <summary>Chi guida è sceso e aspetta i facchini dietro al carro.</summary>
        public bool Down => Manned && halted > Rest && (dark || Late || Served && !closed && done <= 0);
        /// <summary>Per le prove: quanto dista ogni fermata dalla porta del suo magazzino. Meno di zero se il paese non ne ha uno.</summary>
        public IEnumerable<(Quarter q, double far)> Walks { get { foreach (var (s, q) in new[] { (stops[0], b), (stops[1], a) }) yield return (q, q.depot == null ? -1 : M.Distance(course.At((s - Behind * size + course.length) % course.length).at, q.depot.yard)); } }
        internal Pt Bed => Spot(Shaft * size + 0.6);
        /// <summary>C'è un pezzo da portare giù che nessuno sta già venendo a prendere? Allora è suo.</summary>
        /// <summary>Dietro c'è un altro carretto che aspetta da un po': si finisce ciò che è già in mano e si riparte, anche a mezzo carico.</summary>
        bool hasty;
        internal bool Claim() { if (closed || settled || count - leaving <= 0) return false; leaving++; return true; }
        internal bool Wanting => !closed && (!settled && count - leaving > 0 || !hasty && (settled ? count : fresh) + coming < Most);
        internal void Unclaim() => leaving--;
        /// <summary>Manca un pezzo nuovo che nessuno sta già portando?</summary>
        internal bool Promise() { if (closed || hasty || (settled ? count : fresh) + coming >= Most) return false; coming++; return true; }
        internal void Unpromise() => coming--;
        /// <summary>Un pezzo cambia di mano: chi guida lo passa (1) o lo prende (-1).</summary>
        internal void Pass(int way) { handing = way; hand = Heave; }
        internal void Taken() { leaving--; if (count > 0) count--; Empty(); }
        internal void Given() { coming--; if (settled) count++; else fresh++; Empty(); }
        void Empty()
        {
            if (settled || count > 0) return;
            settled = true; load = to; count = fresh; fresh = 0; flip = !flip;
        }
        public double halted = -1;
        /// <summary>Chi guida sta sollevando (1), posando (-1) o niente (0); e da quanti secondi.</summary>
        public int heaving;
        public double heave;
        public readonly bool horse;
        public readonly double size;
        public readonly int seed;
        Good from, to;
        bool started;
        double at;
        /// <summary>Da quanto qualcuno non riesce a passargli accanto, e quanti metri deve ancora spostarsi per lasciarlo andare.</summary>
        double pinned, creep;
        /// <summary>Quanto va adesso, in metri al secondo: riparte piano.</summary>
        double run;
        bool closed, dark, queued;
        /// <summary>Quanti secondi mancano al buio, zero se non si sa; e da quanto è giorno senza che chi guida sia tornato.</summary>
        double daylight, orphan;
        /// <summary>C'è chi guida? La sera va a casa, e il carretto resta alla fermata fino al mattino.</summary>
        public bool Manned { get; private set; } = true;
        /// <summary>Prima del buio non arriverebbe alla prossima fermata: resta qui.</summary>
        bool Late => daylight > 0 && daylight < ToStop / Speed * 1.3 + 70;
        /// <summary>Per oggi ha finito: chi guida può andare a casa.</summary>
        internal bool Retiring => Manned && (halted < 0 ? run == 0 && (dark || Late && (Waiting > 0 || queued)) : halted > Rest && (dark || Late && (hand <= 0 && (!Wanting && leaving + coming == 0 || daylight < 50))));
        /// <summary>In che paese dorme chi guida: quello della fermata, o il più vicino se la notte l'ha colto in coda per strada.</summary>
        internal Quarter Inn => Place ?? (M.Distance(a.site, Spot(0)) < M.Distance(b.site, Spot(0)) ? a : b);
        /// <summary>Dove sta chi guida quando è a terra, dietro al carro.</summary>
        internal Pt Seat => Spot(Behind * size);
        internal void Unman() { Manned = false; heaving = 0; orphan = 0; Trace(); }
        internal void Man() { Manned = true; Trace(); }
        /// <summary>I tratti dove passa un carretto alla volta, in comune con gli altri dell'isola.</summary>
        readonly Turns turns;
        /// <summary>Da quanti secondi aspetta che un altro carretto liberi un tratto stretto.</summary>
        public double Waiting { get; private set; }
        readonly Land land;
        readonly Quarter a, b;
        readonly Course course;
        readonly double[] stops;
        readonly Crowd crowd;

        static Good GoodOf(Quarter q) => q.port.makes?.good ?? q.port.turns?.to ?? Good.Food;

        Wagon(Land land, Crowd crowd, Quarter a, Quarter b, Course course, double[] stops, double at, int seed, Turns turns)
        {
            this.turns = turns;
            this.land = land; this.crowd = crowd; this.a = a; this.b = b; this.course = course; this.stops = stops; this.at = at; this.seed = seed;
            horse = Noise.Hash(seed, 1) < 0.45;
            size = horse ? 1.14 : 0.96;
            discs = new Disc[train.Length];
            Trace();
            load = GoodOf(this.at < stops[0] ? a : b);
            count = Most;
            crowd.Join(this);
        }
        /// <summary>Il pezzo di giro che ha davanti.</summary>
        public IEnumerable<Pt> Way => course.From(at, 40);
        public void Leave() { crowd.Leave(this); turns.Drop(this); }
        /// <summary>Fermo a caricare, per la notte, o perché davanti c'è qualcuno: chi cammina gli gira attorno.</summary>
        internal bool Standing => halted >= 0 || run == 0;
        /// <summary>Da quanti secondi è in viaggio e non riesce ad andare avanti: né carico, né scarico, né notte.</summary>
        public double Idle { get; private set; }
        /// <summary>Quanti metri di giro ha davanti in tutto, e se la strada è di due porti nemici.</summary>
        public double Round => course.length;

        /// <summary>Per disegnarlo tra un passo e l'altro: torna indietro di una parte dell'ultimo passo, e poi al suo posto.</summary>
        public double Shown { set { at = (at + (value - shown) * last + course.length) % course.length; shown = value; } }
        double shown = 1, last;

        /// <summary>Un punto del convoglio: quanti metri dietro la bestia. Il carro ha la sua misura, la bestia cresce con la taglia.</summary>
        public Pt Spot(double behind) => course.At((at - behind + course.length) % course.length).at;

        /// <summary>Un carretto segue il suo giro anche in curva; davanti a una fermata si ferma.</summary>
        internal override Pt Later(int disc, double t)
        {
            if (halted >= 0)
            {
                // Sta caricando, ma si sa quando riparte.
                var gone = Math.Max(0, t - Leaving) * Speed * 0.6;
                return gone > 0 ? Spot(train[disc].behind * size - gone) : new Pt(discs[disc].x, discs[disc].z);
            }
            if (gait < 0.05) return new Pt(discs[disc].x, discs[disc].z);
            return Spot(train[disc].behind * size - Math.Min(Speed * gait * t, ToStop));
        }
        const double Loaded = Rest * 2 + Most * Heave * 2;
        /// <summary>Tra quanti secondi riparte. 0 se è già in viaggio, moltissimi se resta lì per la notte.</summary>
        double Leaving => halted < 0 ? 0 : Served ? closed ? 1e6 : done > 0 ? Math.Max(0, Rest - done) : 20 : closed ? 1e6 : Math.Max(0, Loaded - halted);

        /// <summary>La corsia che sta per percorrere, anche se adesso è fermo: i punti, e tra quanti secondi ci arriva. Chi cammina non ci si ferma e non gli taglia la strada.</summary>
        internal void Claims(List<(Pt at, double from, double to)> into)
        {
            var start = Leaving;
            // Se è bloccato la corsia torna di tutti: chi aspettasse che si muova lo terrebbe fermo.
            if (start > 6 || Waiting > 1 || stuck > 0.8) return;
            var most = halted >= 0 ? 6 : Math.Min(8, ToStop + 1.5);
            for (var far = 0.8; far <= most; far += 0.9)
            {
                var when = start + far / Speed;
                into.Add((Spot(-far), when - 2, when + 1));
            }
        }

        double ToStop { get { double To(double s) { var g = (s - at + course.length) % course.length; return g > 0 ? g : course.length; } return Math.Min(To(stops[0]), To(stops[1])); } }

        /// <summary>Quanto andare piano per chi sta per trovarsi davanti: 1 strada libera.</summary>
        double Caution()
        {
            crowd.Near(this, Spot(-2), 5, near);
            foreach (var b in near)
                if (b is Person p)
                    for (var far = 0.6; far <= 3.6; far += 0.6)
                    {
                        Pt a = Spot(-far), q = p.Later(0, far / Speed);
                        if (M.Hypot(a.x - q.x, a.z - q.z) < 0.55 + p.discs[0].r) return Math.Max(0.2, (far - 0.3) / 3.6);
                    }
            return 1;
        }
        readonly List<Body> near = new List<Body>();

        void Trace()
        {
            var head = Spot(0);
            x = head.x; z = head.z;
            for (var i = 0; i < train.Length; i++)
            {
                // Senza chi guida, dietro al carro si passa.
                var j = i == train.Length - 1 && !Manned ? i - 1 : i;
                var p = Spot(train[j].behind * size);
                discs[i] = new Disc(p.x, p.z, train[j].core + 0.05, train[j].core);
            }
        }

        /// <summary>La strada davanti è libera? Se c'è qualcuno la bestia si ferma e aspetta.</summary>
        bool Open(double far)
        {
            for (var i = 0; i < train.Length; i++) if (!crowd.Free(this, discs[i], Spot(train[i].behind * size - far))) return false;
            return true;
        }

        /// <summary>Da che parte va un pezzo del convoglio.</summary>
        internal double Heading(int disc) => course.At((at - train[disc].behind * size + course.length) % course.length).heading;

        internal string Tag => $"c{at:0}/{course.length:0}";
        internal Course Course => course;
        internal string Why
        {
            get
            {
                crowd.Near(this, Spot(1), 9, near);
                var s = $" [a {at:0.0} di {course.length:0} fermo {stuck:0.0} aspetta {Waiting:0.0} sosta {halted:0.0} {(Place != null ? $"pezzi {count}+{fresh} giù {leaving} su {coming} {(settled ? "nuovi" : "vecchi")} a {Hand(0).x:0.0} {Hand(0).z:0.0} " : "")}{turns.Who(this)}";
                foreach (var b in near)
                    for (var i = 0; i < train.Length; i++)
                    {
                        var p = Spot(train[i].behind * size - 0.2);
                        var gap = double.MaxValue;
                        foreach (var d in b.discs) gap = Math.Min(gap, M.Hypot(p.x - d.x, p.z - d.z) - d.r - discs[i].r);
                        if (gap < 0) { s += $"; pezzo {i} contro {(b is Person q ? q.Why : "un carretto " + (b as Wagon)?.halted.ToString("0"))} di {gap:0.00}"; break; }
                    }
                return s + "]";
            }
        }

        /// <summary>I primi metri davanti alla bestia sono liberi?</summary>
        bool Free()
        {
            crowd.Near(this, Spot(-2), 4, near);
            for (var far = 0.6; far <= 3.4; far += 0.7)
            {
                var p = Spot(-1.1 * size - far);
                foreach (var b in near) foreach (var d in b.discs) if (M.Hypot(p.x - d.x, p.z - d.z) < 0.6 + d.core) return false;
            }
            return true;
        }

        public void Update(double time, double dt, bool rest, List<Wagon> others, double left = 0)
        {
            (dark, daylight) = (rest, left);
            // Se il paese si è svuotato perché nessuno guardava, al mattino il carretto ha di nuovo chi lo guida.
            if (!Manned) { orphan = rest || left > 0 && left < 200 ? 0 : orphan + dt; if (orphan > 90 && crowd.Vacant(Seat, train[train.Length - 1].core)) Man(); }
            // Tra porti di bandiere diverse non si commercia.
            if (!started)
            {
                // Chi cammina prende posto al primo passo: se il carretto si trova addosso a qualcuno comincia poco più avanti.
                started = true;
                for (var i = 0; i < 24 && !crowd.Untouched(this) && turns.Vacant(this, course, at + 1 + Tail, at + 1 + Nose); i++) { at = (at + 1) % course.length; Trace(); }
                load = GoodOf(at < stops[0] ? a : b);
            }
            closed = rest || !Manned || a.port.owner != b.port.owner;
            double speed = 0, length = course.length;
            crowd.Mark(time, this);
            var here = at;
            var behind = queued = false;
            if (halted < 0)
            {
                var ahead = false;
                foreach (var o in others) if (o != this && o.course == course && (o.at - at + length) % length < Gap) { ahead = true; behind = queued |= o.halted >= 0 || !o.Manned; }
                double To(double s) { var g = (s - at + length) % length; return g > 0 ? g : length; }
                var next = To(stops[0]) < To(stops[1]) ? 0 : 1;
                var stop = To(stops[next]);
                if (!ahead && Manned) speed = Speed * Math.Min(1, 0.25 + stop / 3) * (land.Tidier && stuck < 3 ? Caution() : 1);
                // Dove non ci si passa in due si entra uno alla volta: se il tratto è di un altro ci si ferma prima dell'imbocco.
                var clear = turns.Clear(this, course, at + Tail, at + Nose, 7);
                if (clear < 7) speed = Math.Min(speed, Speed * Math.Max(0, (clear - 0.4) / 3));
                // Di notte chi ha davanti è fermo fino al mattino: quell'attesa non conta.
                // Nemmeno la sera, quando chi è alla fermata non riparte più, e la mattina si ricomincia a contare.
                Waiting = clear >= 0.8 ? 0 : closed || daylight > 0 && daylight < 170 ? dt : Waiting + dt;
                // Si riparte piano: chi sta già passando davanti fa in tempo a finire.
                run = speed = Math.Min(speed, Math.Max(run, 0.35) + dt * 0.9);
                if (speed < 0.02) speed = 0;
                else if (Open(dt * speed)) stuck = 0;
                else { speed = 0; stuck += dt; }
                if (speed == 0) run = 0;
                // Chi non riesce a togliersi, chiuso tra il carretto e un muro, viene accompagnato di lato. Un cavallo con il carro non va all'indietro.
                pinned = stuck > 1 && crowd.Pinned(this) ? pinned + dt : Math.Max(0, pinned - dt);
                if (pinned > 2 || stuck > 2) crowd.Shove(this, land, dt * 0.6);
                // Chi gli sta davanti si scosta; se non basta, si passa di stretta misura.
                push = stuck > 3 ? 3 : 0;
                if (speed > 0 && stop <= dt * speed + 1e-3)
                {
                    at = stops[next];
                    halted = 0; run = 0;
                    from = load;
                    Place = next == 1 ? a : b;
                    to = GoodOf(Place);
                    (leaving, coming, fresh, done, hand, waited, settled) = (0, 0, 0, 0, 0, 0, false);
                }
                else at = (at + dt * speed) % length;
            }
            else
            {
                hasty = false;
                foreach (var o in others) if (o != this && o.Waiting > 45 && !closed && M.Distance(o.Spot(0), Spot(0)) < 45) hasty = true;
                Serve(dt, closed);
                // Qualcuno è rimasto preso tra il carretto e un muro: chi guida va avanti di un paio di metri e lo lascia passare.
                pinned = crowd.Pinned(this) ? pinned + dt : Math.Max(0, pinned - dt);
                if (pinned > 3) { creep = 2.5; pinned = 0; }
                if (halted >= 0 && creep > 0 && turns.Clear(this, course, at + Tail, at + Nose, 1) > 1)
                {
                    if (Open(dt * Speed * 0.4)) { speed = Speed * 0.4; at = (at + dt * speed) % length; }
                    creep -= dt * Speed * 0.4;
                }
            }
            last = (at - here + length) % length;
            Trace();
            // Dietro a un altro che carica si aspetta il proprio turno.
            if (halted >= 0 || behind || Waiting > 0 || !Manned) Idle = 0; else if (at == here) Idle += dt; else Idle = Math.Max(0, Idle - dt * 3);
            walked += dt * speed;
            gait += (speed / Speed - gait) * Math.Min(1, dt * 5);
        }

        /// <summary>Alla fermata: si scarica un pezzo per volta, poi si carica la merce del posto. Di notte si resta lì.</summary>
        void Serve(double dt, bool closed)
        {
            halted += dt;
            if (Served)
            {
                // Fermo finché tutto è sceso e tutto è salito; se qualcosa va storto non resta lì per sempre.
                heaving = (hand -= dt) > 0 ? handing : 0;
                heave = heaving == 0 ? 0 : Heave - hand;
                done = settled && (count >= Most || hasty) && leaving + coming == 0 || waited > 300 && !closed ? done + dt : 0;
                if (!closed) waited += dt;
                if (done > Rest && !closed && !Late && (done > Rest + 8 || Free())) { Left?.Invoke(waited, settled && count >= Most); halted = -1; heaving = 0; Place = null; }
                return;
            }
            double unloaded = Rest + Most * Heave, loaded = unloaded + Most * Heave;
            var empty = halted >= unloaded;
            load = empty ? to : from;
            count = empty ? Math.Min(Most, (int)((halted - unloaded) / Heave)) : Math.Min(Most, Most - (int)Math.Floor((halted - Rest) / Heave));
            heaving = halted < Rest || halted >= loaded ? 0 : empty ? 1 : -1;
            heave = heaving == 0 ? 0 : (halted - Rest) % Heave;
            // Prima di muoversi guarda che davanti non ci sia nessuno. Se la gente non finisce mai di passare, dopo un po' parte lo stesso, piano.
            if (halted > loaded + Rest && !closed && !Late && (halted > loaded + Rest + 8 || Free())) { halted = -1; heaving = 0; Place = null; }
        }

        /// <summary>Quanto può salire la via dei carri, quanto può pendere di lato e quanto può essere alto un gradino.</summary>
        public const double Climb = 0.3, Lean = 0.3, Bump = 0.22;
        /// <summary>Mezza larghezza del cassone con le ruote.</summary>
        public const double Hull = 0.8;
        /// <summary>I punti in cui un carretto non passerebbe bene: salite, gradini, terreno più alto da un lato, curve a zigzag. Uno per tipo e per tratto.</summary>
        public static List<(Pt at, string text)> Bumps(Land land)
        {
            var found = new List<(Pt, string)>();
            var crowd = new Crowd();
            var seen = new HashSet<Course>();
            foreach (var w in Of(land, crowd, true))
            {
                w.Leave();
                if (!seen.Add(w.course)) continue;
                // La parte più larga del carro contro le piante vere, alambicchi e barili compresi, lungo tutto il giro.
                double inside = 0; Pt hit = default;
                for (var s = 0.0; s < w.course.length; s += 0.25)
                {
                    var p = w.course.At(s).at;
                    if (land.obstacles.Hit(p.x, p.z, Hull)) { inside += 0.25; hit = p; }
                }
                if (inside > 0) found.Add((hit, $"un carretto passa dentro qualcosa per {inside:0.0} metri"));
                (double much, Pt at) climb = default, lean = default, bump = default, zig = default;
                var n = (int)(w.course.length / 0.5);
                var ys = new double[n];
                for (var i = 0; i < n; i++) ys[i] = land.Ground(w.course.At(i * 0.5).at);
                for (var i = 0; i < n; i++)
                {
                    var (p, h) = w.course.At(i * 0.5);
                    var rise = Math.Abs(ys[(i + 4) % n] - ys[i]) / 2;
                    if (rise > climb.much) climb = (rise, p);
                    var step = Math.Abs(ys[(i + 1) % n] + ys[(i + n - 1) % n] - 2 * ys[i]);
                    if (step > bump.much) bump = (step, p);
                    double sx = Math.Cos(h) * 0.8, sz = -Math.Sin(h) * 0.8;
                    var side = Math.Abs(land.Ground(new Pt(p.x + sx, p.z + sz)) - land.Ground(new Pt(p.x - sx, p.z - sz))) / 1.6;
                    if (side > lean.much) lean = (side, p);
                    var turn = Math.Abs(Math.Atan2(Math.Sin(w.course.At((i + 3) % n * 0.5).heading - h), Math.Cos(w.course.At((i + 3) % n * 0.5).heading - h)));
                    if (turn > zig.much) zig = (turn, p);
                }
                if (climb.much > Climb) found.Add((climb.at, $"la strada dei carri sale del {climb.much * 100:0}%"));
                if (bump.much > Bump) found.Add((bump.at, $"la strada dei carri ha un gradino di {bump.much * 100:0} centimetri"));
                if (lean.much > Lean) found.Add((lean.at, $"la strada dei carri pende di lato del {lean.much * 100:0}%"));
                if (zig.much > 1.75) found.Add((zig.at, $"la strada dei carri gira di {zig.much * 180 / Math.PI:0} gradi in un metro e mezzo"));
            }
            return found;
        }

        /// <summary>I facchini servono in questo paese? Solo se ci si ferma un carretto.</summary>
        internal static bool Serves(Land land, Quarter q)
        {
            if (land.carted == null)
            {
                land.carted = new List<(Quarter, Quarter, Course)>();
                foreach (var w in Of(land, new Crowd(), false, true)) land.carted.Add((w.a, w.b, w.course));
            }
            return land.carted.Exists(t => (t.a == q || t.b == q) && t.a.port.owner == t.b.port.owner);
        }

        /// <summary>I carretti di un'isola: uno o due per ogni strada tra due porti, o tra il paese e un magazzino lontano.</summary>
        public static List<Wagon> Of(Land land, Crowd crowd, bool everyone = false, bool foes = false)
        {
            var all = new List<Wagon>();
            var trips = new List<(Quarter a, Quarter b, Course course, double[] stops, int seed)>();
            void Trip(Quarter a, Quarter b, List<Pt> path, int i)
            {
                if (new Course(path).length < Short) return;
                var (course, stops) = Circuit(land, path, a.depot, b.depot);
                // Un carretto ha senso solo se ai due capi c'è un magazzino diverso, abbastanza vicino da portarci la merce a mano.
                double Off(double s, Depot d) => M.Distance(course.At((s - Behind + course.length) % course.length).at, d.yard);
                if (!everyone && (a.depot == null || b.depot == null || a.depot == b.depot || Off(stops[0], b.depot) > Carry - 3 || Off(stops[1], a.depot) > Carry - 3)) return;
                trips.Add((a, b, course, stops, a.port.id * 13 + i));
            }
            var n = 0;
            foreach (var r in land.roads) Trip(r.a, r.b, r.a.depot == null || r.b.depot == null || r.a.depot == r.b.depot ? r.path : Between(r.path, r.a.depot.yard, r.b.depot.yard, land.Tidier), n++);
            foreach (var q in land.quarters)
                if (q.depot != null && !land.roads.Exists(r => r.a == q || r.b == q)) Trip(q, q, land.walks.Path(q.At(18.6, 1), q.depot.yard), n++);
            // Un giro che sta tutto addosso a un altro non ha un posto in cui aspettare: la strada regge un carretto di meno.
            Turns turns;
            for (; ; )
            {
                var whole = new List<int>();
                turns = new Turns(trips.ConvertAll(t => t.course), whole);
                if (whole.Count == 0) break;
                var least = whole[0];
                foreach (var k in whole) if (trips[k].course.length < trips[least].course.length) least = k;
                trips.RemoveAt(least);
            }
            foreach (var (a, b, course, stops, seed) in trips)
            {
                // Tra porti di bandiere diverse non si commercia: un carretto fermo lì per sempre chiuderebbe la strada agli altri.
                if (!everyone && !foes && a.port.owner != b.port.owner) continue;
                for (var k = 0; k < (course.length / 2 > Long && !turns.Shared(course) ? 2 : 1); k++)
                {
                    var w = new Wagon(land, crowd, a, b, course, stops, (0.2 + k * 0.5) * course.length % course.length, seed + k * 7, turns);
                    if (w.Settle()) all.Add(w); else w.Leave();
                }
            }
            return all;
        }

        /// <summary>Trova dove cominciare senza stare in un tratto già preso da un altro.</summary>
        bool Settle()
        {
            for (var i = 0; i < course.length; i++)
            {
                if (turns.Vacant(this, course, at + Tail, at + Nose))
                {
                    turns.Clear(this, course, at + Tail, at + Nose, 0.5);
                    Trace();
                    return true;
                }
                at = (at + 1) % course.length;
            }
            return false;
        }

        /// <summary>Dalla porta di un magazzino all'altra, restando sulla strada. Se uno è lontano dalla via si va da un paese all'altro.</summary>
        static List<Pt> Between(List<Pt> path, Pt a, Pt b, bool straight)
        {
            int Nearest(Pt p) { var best = 0; for (var i = 1; i < path.Count; i++) if (M.Distance(path[i], p) < M.Distance(path[best], p)) best = i; return best; }
            int i0 = Nearest(a), j0 = Nearest(b);
            if (i0 >= j0 || M.Distance(path[i0], a) > Aside || M.Distance(path[j0], b) > Aside) return path;
            if (straight) return path.GetRange(i0, j0 - i0 + 1);
            var line = new List<Pt> { a };
            for (var i = i0 + 1; i < j0; i++) line.Add(path[i]);
            line.Add(b);
            return line;
        }

        /// <summary>Il giro di un carretto: va tenendo la destra, si gira in fondo con una curva larga e torna.</summary>
        static (Course course, double[] stops) Circuit(Land land, List<Pt> path, Depot start = null, Depot end = null)
        {
            var line = new Course(path);
            double from = Bend * 1.6, to = line.length - Bend * 1.6;
            var shifts = new[] { 1, 0.75, 0.5, 0.25, 0, 1.3, -0.4, -0.8, 1.7, -1.2, 2.2, -1.7, -2.2 };
            Pt Side(double s, double side)
            {
                var (p, way) = line.At(s);
                if (land.Tidier)
                {
                    // Di solito al suo posto; dove un edificio sporge ci si stringe verso il mezzo, e se serve si passa dall'altra parte.
                    Pt best = default;
                    foreach (var room in new[] { Hull + 0.25, Hull + 0.05 })
                        foreach (var k in shifts)
                        {
                            var q = new Pt(p.x - Math.Cos(way) * side * k, p.z + Math.Sin(way) * side * k);
                            if (k == 1) best = q;
                            if (!land.obstacles.Hit(q.x, q.z, room)) return q;
                        }
                    return best;
                }
                return land.Skirt(new Pt(p.x - Math.Cos(way) * side, p.z + Math.Sin(way) * side), Room);
            }
            // Si gira dove la curva ci sta tutta: se in fondo c'è un muro ci si ferma prima.
            if (land.Tidier)
            {
                bool Round(double s, int way)
                {
                    var bow = new List<Pt> { Side(s - 1.6 * way, Apart * way) };
                    bow.AddRange(Bow(s, way));
                    bow.Add(Side(s - 1.6 * way, -Apart * way));
                    var c = new Course(Trails.Soften(bow));
                    for (var d = 0.0; d < c.length; d += 0.3) { var p = c.At(d).at; if (land.obstacles.Hit(p.x, p.z, Hull + 0.05) || land.Ground(p) < 0.3) return false; }
                    return true;
                }
                double span = to - from, last = to, first = from;
                while (last > from + span * 0.65 && !Round(last, 1)) last -= 0.8;
                if (last > from + span * 0.65) to = last;
                while (first < from + span * 0.35 && !Round(first, -1)) first += 0.8;
                if (first < from + span * 0.35) from = first;
            }
            var steps = Math.Max(2, M.RoundInt((to - from) / 1.6));
            var there = new List<Pt>();
            var home = new List<Pt>();
            var Lane = land.Tidier ? Apart : Wagon.Lane;
            for (var i = 0; i <= steps; i++)
            {
                there.Add(Side(from + (to - from) * i / steps, Lane));
                home.Add(Side(to - (to - from) * i / steps, -Lane));
            }
            // Dove la via gira stretto i punti della corsia interna tornano indietro: si tolgono.
            void Clean(List<Pt> lane)
            {
                if (!land.Tidier) return;
                for (var again = true; again && lane.Count > 6;)
                {
                    again = false;
                    for (var i = 1; i < lane.Count - 1; i++)
                    {
                        Pt p = lane[i - 1], q = lane[i], r = lane[i + 1];
                        double ax = q.x - p.x, az = q.z - p.z, bx = r.x - q.x, bz = r.z - q.z, la = M.Hypot(ax, az), lb = M.Hypot(bx, bz);
                        if (la > 0.5 && lb > 0.5 && ax * bx + az * bz > 0.5 * la * lb) continue;
                        lane.RemoveAt(i); again = true; i--;
                        if (i < 1) i = 0;
                    }
                }
            }
            Clean(there); Clean(home);
            // La curva in fondo, a goccia: si allarga a destra e rientra da sinistra.
            IEnumerable<Pt> Bow(double s, int way)
            {
                var (p, h) = line.At(s);
                double sin = Math.Sin(h) * way, cos = Math.Cos(h) * way;
                foreach (var (ahead, right) in new[] { (1.2, 1.3), (2.6, 2.0), (4.2, 1.3), (4.8, 0.0), (4.2, -1.3), (2.6, -2.0), (1.2, -1.3) })
                    yield return new Pt(p.x + (sin * ahead * 0.8 - cos * right) * (Bend / 2), p.z + (cos * ahead * 0.8 + sin * right) * (Bend / 2));
            }
            var loop = new List<Pt>(there);
            loop.AddRange(Bow(to, 1));
            loop.AddRange(home);
            loop.AddRange(Bow(from, -1));
            loop.Add(loop[0]);
            var course = new Course(Trails.Soften(loop));
            var far = new Course(there).length;
            // Ci si ferma dove finisce la strada, prima della curva, ma mai davanti a una porta.
            var doors = new List<Pt>();
            foreach (var q in land.quarters) foreach (var h in land.Homes(q)) for (var out_ = 0; out_ < 3; out_++) doors.Add(Land.DoorOf(h, q.port.owner, out_ * 0.8));
            // Nemmeno davanti a un magazzino: lì passa tutto il paese.
            foreach (var q in land.quarters) if (q.depot != null) for (var out_ = 3.4; out_ < 5.5; out_ += 1) { doors.Add(Land.Facing(q.depot.spot, q.depot.yaw, 0.7, out_)); doors.Add(Land.Facing(q.depot.spot, q.depot.yaw, -0.7, out_)); }
            // Di fianco deve restare da passare: chi va a piedi non può aspettare che riparta.
            // La fermata sta il più vicino possibile alla porta del magazzino: da lì la merce si porta a mano.
            double Near(double s, Depot depot)
            {
                if (depot == null) return Halt(s, true) ?? Halt(s, false) ?? s;
                foreach (var beside in new[] { true, false })
                {
                    double? best = null; var least = double.MaxValue;
                    for (var k = -4.0; k < far * 0.45; k += 1)
                    {
                        if (!(Halt(s - k, beside, true) is double at)) continue;
                        var p = course.At((at - Behind * 1.1 + course.length) % course.length).at;
                        var way = M.Distance(p, depot.yard);
                        if (way < least - 0.5) (best, least) = (at, way);
                    }
                    if (best != null) return best.Value;
                }
                return s;
            }
            double? Halt(double s, bool beside, bool here = false)
            {
                for (var back = 0.0; back < (here ? 0.1 : Math.Min(beside ? 24 : 16, far / 3)); back += 0.5)
                {
                    var free = true;
                    foreach (var (behind, core) in train)
                    {
                        var p = course.At((s - back - behind * 1.1 + course.length) % course.length).at;
                        foreach (var d in doors) if (M.Distance(p, d) < core + 0.85) free = false;
                        if (!beside || !free) continue;
                        var h = course.At((s - back - behind * 1.1 + course.length) % course.length).heading;
                        bool Beside(int k) { for (var w = 0.55; w < 1.3; w += 0.3) if (land.obstacles.Hit(p.x + Math.Cos(h) * k * (core + w), p.z - Math.Sin(h) * k * (core + w), 0.42)) return false; return land.Ground(new Pt(p.x + Math.Cos(h) * k * (core + 1), p.z - Math.Sin(h) * k * (core + 1))) > 0.5; }
                        if (!Beside(1) && !Beside(-1)) free = false;
                    }
                    if (free) return s - back;
                }
                return null;
            }
            return (course, new[] { Near(far - 0.5, end), Near(far + (course.length - 2 * far) / 2 + far - 0.5, start) });
        }
    }
}
