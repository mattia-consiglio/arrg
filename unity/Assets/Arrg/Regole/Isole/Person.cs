using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    public enum Gesture { None, Pick, Axe, Hammer, Scythe, Cut, Saw, Broom, Ladle, Can, Push, Rod, Gather, Fill, Lift, Drop, Talk, Wait }
    public enum Trade { None, Rough, Mine, Fire, Field, Child, Watch, Porter, Carter }
    /// <summary>Come si porta un carico: in testa o tra le braccia, in spalla, con il giogo.</summary>
    public enum Hold { None, Head, Shoulder, Arms, Yoke }

    /// <summary>Un carico: la merce e come la si tiene. Le foglie secche non hanno merce.</summary>
    public readonly struct Load
    {
        public readonly Hold hold;
        public readonly Good? good;
        Load(Hold hold, Good? good) { this.hold = hold; this.good = good; }
        public bool Any => hold != Hold.None;
        public static readonly Load None = default, Litter = new Load(Hold.Head, null);
        public static Load Of(Good good)
        {
            switch (good)
            {
                case Good.Water: return new Load(Hold.Yoke, good);
                case Good.Food: case Good.Cotton: case Good.Biscuit: return new Load(Hold.Head, good);
                case Good.Grain: case Good.Cane: case Good.Flour: case Good.Cloth: case Good.Wood: case Good.Plank: return new Load(Hold.Shoulder, good);
                default: return new Load(Hold.Arms, good);
            }
        }
    }

    /// <summary>Ciò che si può fare, un gesto dopo l'altro.</summary>
    public sealed class Act
    {
        public enum Kind { To, Along, Do, Inside }
        public Kind kind;
        public Pt to;
        public List<Pt> along;
        public double pace, secs;
        /// <summary>In fila: davanti a una porta stretta si aspetta il proprio turno.</summary>
        public bool file;
        public Gesture gesture;
        /// <summary>Un punto da guardare.</summary>
        public Pt? face;
        /// <summary>Il colore di ciò che salta via a ogni colpo. Negativo: niente.</summary>
        public int chips = -1;
        /// <summary>Non si sposta per far passare.</summary>
        public bool firm;
        /// <summary>Calata la sera si lascia a metà: camminare verso il lavoro, aspettare, lavorare all'aperto. Non chi è dentro una porta, una galleria o su un molo.</summary>
        internal bool loose, sought;
        /// <summary>Riprende fiato con l'attrezzo in mano: finisce il colpo e resta così, invece di cambiare posa.</summary>
        internal bool pause;
        /// <summary>A quanti metri dal punto si è già arrivati: chi si mette in fila non deve sgomitare per il posto esatto.</summary>
        internal double near;
        /// <summary>Quanti metri si sono fatti lungo una linea.</summary>
        public Action<double> each;
        /// <summary>Al chiuso, finché non dice di uscire.</summary>
        public Func<bool> until;

        /// <summary>Camminare fino a un punto girando attorno agli ostacoli.</summary>
        public static Act To(Pt to, double pace = 0) => new Act { kind = Kind.To, to = to, pace = pace };
        /// <summary>Camminare fino a lì vicino.</summary>
        internal static Act Close(Pt to, double near) => new Act { kind = Kind.To, to = to, near = near };
        /// <summary>Camminare lungo una linea precisa.</summary>
        public static Act Along(double pace, params Pt[] line) => new Act { kind = Kind.Along, along = new List<Pt>(line), pace = pace };
        public static Act File(double pace, params Pt[] line) => new Act { kind = Kind.Along, along = new List<Pt>(line), pace = pace, file = true };
        public static Act Do(Gesture gesture, double secs, Pt? face = null, int chips = -1, bool firm = false) => new Act { kind = Kind.Do, gesture = gesture, secs = secs, face = face, chips = chips, firm = firm };
        internal static Act Breath(Gesture gesture, double secs, Pt? face) => new Act { kind = Kind.Do, gesture = gesture, secs = secs, face = face, pause = true };
        public static Act Inside(double secs, Func<bool> until = null) => new Act { kind = Kind.Inside, secs = secs, until = until };
    }

    /// <summary>Il terreno per chi ci cammina.</summary>
    public interface IGround
    {
        /// <summary>Trova la strada.</summary>
        List<Pt> Reach(Pt a, Pt b, Person who);
        /// <summary>Dove poggiano i piedi.</summary>
        double Floor(Pt p);
        /// <summary>C'è posto per tenere la destra, qui e poco più avanti?</summary>
        bool Open(Pt p, double heading);
        /// <summary>Qui si possono mettere i piedi?</summary>
        bool Dry(Pt p, Person who);
        /// <summary>Ci si arriva dai sentieri, senza salire su un molo?</summary>
        bool Ashore(Pt p);
        /// <summary>Qui arriva l'onda più lunga? Ci si passa, ma non ci si lavora.</summary>
        bool Splashed(Pt p);
        /// <summary>Quanto c'è tra un punto e la cosa più vicina, fino a mezzo metro; sotto zero si è dentro.</summary>
        double Gap(Pt p);
        Crowd Crowd { get; }
        /// <summary>Chi cammina guarda qualche metro avanti e si scosta per tempo?</summary>
        bool Foresight { get; }
    }

    /// <summary>Una persona: cammina, lavora e si scansa. Non sa nulla di come la si disegna.</summary>
    public sealed class Person : Body
    {
        /// <summary>Metri al secondo: a mani vuote, carichi, falciando e correndo.</summary>
        public const double Walk = 1.32, Laden = 1.12, Reap = 0.62, Run = 2.7;
        /// <summary>Quanto in fretta si prende velocità e ci si ferma.</summary>
        const double Hurry = 4;
        /// <summary>Quanto si tiene la destra sui sentieri, per non venirsi addosso.</summary>
        public const double Right = 0.5;
        /// <summary>Quanto ci si può allontanare dalla propria strada per girare attorno a qualcuno.</summary>
        const double Detour = 1.7;
        /// <summary>Metri di un giro di passi, a cui le gambe toccano terra senza scivolare: quelli dei modelli.</summary>
        const double Stride = 1.152, Skip = 1.454;
        /// <summary>A che punto del giro arriva il colpo.</summary>
        const double Blow = 0.27;
        /// <summary>Di quanto si gira un passo quando davanti c'è qualcuno: prima da una parte, poi dall'altra, poi di traverso.</summary>
        static readonly double[] veers = { 0.6, -0.6, 1.2, -1.2, 1.8, -1.8 }, squeezed = { 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.6, -2.6 }, aways = { 0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5 };

        /// <summary>Quante volte al secondo si ripete ogni gesto: i tempi delle animazioni.</summary>
        public static double Beats(Gesture g)
        {
            switch (g)
            {
                case Gesture.Pick: return 1 / 1.6;
                case Gesture.Axe: return 1 / 1.533;
                case Gesture.Hammer: return 1 / 1.133;
                case Gesture.Scythe: case Gesture.Broom: return 0.5;
                case Gesture.Cut: case Gesture.Saw: return 1 / 1.467;
                case Gesture.Ladle: return 1 / 2.667;
                case Gesture.Gather: case Gesture.Talk: return 1 / 2.8;
                default: return 1 / 2.4;
            }
        }
        /// <summary>Fin dove arriva un attrezzo in movimento: quanto è avanti il centro, e quanto è largo il giro.</summary>
        static (double ahead, double wide) Reaches(Gesture g)
        {
            switch (g)
            {
                case Gesture.Pick: return (0.9, 0.4);
                case Gesture.Axe: return (0.8, 0.55);
                case Gesture.Hammer: return (0.6, 0.4);
                case Gesture.Scythe: return (0.85, 0.8);
                case Gesture.Cut: return (1.05, 0.72);
                case Gesture.Saw: return (1.35, 0.85);
                case Gesture.Broom: return (0.5, 0.4);
                case Gesture.Ladle: return (1.1, 0.4);
                case Gesture.Can: return (0.9, 0.35);
                case Gesture.Push: return (1.15, 0.75);
                case Gesture.Gather: return (0.6, 0.45);
                default: return (0, 0);
            }
        }

        public double x, y, z, heading;
        /// <summary>A che punto è il passo, in giri.</summary>
        public double phase;
        /// <summary>Da quanti secondi sta fermo.</summary>
        public double still = 9;
        public Gesture gesture;
        /// <summary>A che punto è il gesto, in giri.</summary>
        public double beat;
        public Load load;
        public readonly Trade trade;
        public readonly bool woman;
        public bool Child => trade == Trade.Child;
        public readonly double size, luck;
        public Pt At => new Pt(x, z);
        /// <summary>Sta andando da un posto all'altro.</summary>
        public bool Going => act != null && act.kind == Act.Kind.To;
        public Act Doing => act;
        /// <summary>La strada che ha ancora davanti.</summary>
        public IEnumerable<Pt> Way => act != null && act.kind != Act.Kind.Do && act.kind != Act.Kind.Inside && course != null ? course.From(gone, 400) : new Pt[0];

        // Dove sarebbe senza farsi da parte, e quanto si è scostato: lo scarto cambia sempre piano, anche nelle curve strette.
        double lineX, lineZ, asideX, asideZ;
        /// <summary>In una calca: quando tocca a lui uscire, 0 adesso, -1 se non è in una calca. E da che parte.</summary>
        internal int turn = -1;
        internal double outward;
        /// <summary>Quante volte ha finito un giro del suo lavoro, è uscito di casa e ci è tornato, e quanti carichi ha consegnato.</summary>
        public int rounds, outs, backs, carried;
        internal Pt Line => new Pt(lineX, lineZ);
        /// <summary>Per quanto ancora fa di testa sua: da quella parte non si passava.</summary>
        double spare;
        double speed, urge, gone, tight, left, lead;
        // Da dove, e da quanto, insiste senza avanzare; e per quanto poi lascia passare tutti.
        double heldX, heldZ, heldSecs, truce;
        /// <summary>Da che parte gira attorno a chi incontra.</summary>
        double veer = 1;
        Act act;
        Course course;
        readonly List<Act> retry = new List<Act>();
        internal IEnumerator<Act> routine;
        readonly double core;

        public Person(Trade trade, double luck, double size, bool woman)
        {
            this.trade = trade; this.luck = luck; this.size = size; this.woman = woman;
            core = (trade == Trade.Child ? 0.26 : woman ? 0.37 : 0.35) * size;
            beat = luck * 7;
            hidden = true;
        }

        internal string Why => $"[{trade} {act?.kind} a {act?.to.x:0.0} {act?.to.z:0.0} poi {string.Join(",", retry.ConvertAll(a => a.kind + (a.along == null ? "" : $" {a.along[0].x:0.0} {a.along[0].z:0.0} > {a.along[a.along.Count - 1].x:0.0} {a.along[a.along.Count - 1].z:0.0}")))} {gesture} fermo {stuck:0.0} turno {turn} incastro {Jammed:0.0} ansa {asideX:0.00} {asideZ:0.00} fatti {gone:0.00} mancano {(course == null ? 0 : course.length - gone):0} in casa {backs} smette {quit:0} strada {distant:0} pazienza {patience:0}{(Jammed > 5 && course != null ? " verso " + string.Join(" ", new List<Pt>(course.From(gone, Math.Min(course.length, gone + 8))).ConvertAll(q => q.x.ToString("0.0") + "/" + q.z.ToString("0.0"))) : "")}]";
        public bool Busy => gesture != Gesture.None && gesture != Gesture.Talk && gesture != Gesture.Wait && gesture != Gesture.Lift && gesture != Gesture.Drop && gesture != Gesture.Fill;

        /// <summary>Quanto posto prende adesso.</summary>
        void Room()
        {
            var wide = load.hold == Hold.Yoke ? 0.62 : load.hold == Hold.Shoulder ? 0.55 : load.Any ? 0.48 : gesture == Gesture.Wait || gesture == Gesture.Talk || gesture == Gesture.Lift || gesture == Gesture.Drop ? 0.46 : 0;
            discs[0] = new Disc(x, z, Math.Max(core + 0.04, wide * size), core);
            var (ahead, reach) = hidden ? (0, 0) : Reaches(gesture);
            sweep = new Disc(x + Math.Sin(heading) * ahead * size, z + Math.Cos(heading) * ahead * size, reach * size, 0);
        }

        static double Turn(double a) => Math.Atan2(Math.Sin(a), Math.Cos(a));
        void Settle(Pt line, Pt at)
        {
            lineX = line.x; lineZ = line.z;
            asideX = at.x - line.x; asideZ = at.z - line.z;
            x = at.x; z = at.z;
            discs[0].x = x; discs[0].z = z;
        }

        /// <summary>Messo in un punto da zero, senza strascichi.</summary>
        internal void Place(Pt p, double y) { x = lineX = p.x; z = lineZ = p.z; this.y = y; asideX = asideZ = 0; }

        internal void Update(double dt, IGround ground, Action<Person, int> chip)
        {
            Room();
            if ((urge -= dt) <= 0) push = 0;
            Relent(dt);
            spare -= dt;
            if (turn >= 0 && spare <= 0 && !hidden && !Busy && (act == null ? retry.Count > 0 : !act.file && !act.firm && act.kind != Act.Kind.Along)) { Squeeze(dt, ground); return; }
            if (act == null) Begin(ground);
            var now = act;
            double aim = heading, wasX = x, wasZ = z, wasH = heading, before = beat;
            if (now.kind == Act.Kind.Inside)
            {
                left -= dt;
                // Non si compare mai addosso a qualcuno.
                if (left <= 0 && ground.Crowd.Vacant(At, core + 0.05) && (now.until == null || now.until())) act = null;
                return;
            }
            var crowd = ground.Crowd;
            // Con qualcuno sotto l'attrezzo ci si ferma, e si riprende quando è passato.
            var held = now.kind == Act.Kind.Do && sweep.r > 0 && crowd.Crossed(this);
            if (now.pause && gesture == now.gesture) beat = Math.Min(Math.Max(beat, Math.Ceiling(beat - Blow - 1e-6) + Blow), beat + dt * Beats(gesture));
            else if (gesture != Gesture.None && !held) beat += dt * ((gesture == Gesture.Lift || gesture == Gesture.Drop) && now.secs > 0 ? 0.5 / now.secs : Beats(gesture));
            // Le schegge saltano quando l'attrezzo arriva giù; la polvere e l'acqua di continuo.
            if (chip != null && !held && now.chips >= 0)
            {
                var often = gesture == Gesture.Can ? 14 : gesture == Gesture.Broom ? 4 : 1;
                if (Math.Floor(before * often - Blow) != Math.Floor(beat * often - Blow)) chip(this, now.chips);
            }
            if (now.kind == Act.Kind.Do)
            {
                if (now.face is Pt f) aim = Math.Atan2(f.x - x, f.z - z);
                if ((left -= dt) <= 0) act = null;
            }
            else aim = Advance(now, dt, ground, aim);
            if (now.kind == Act.Kind.Do && !Busy && !now.firm) GiveWay(dt, ground);
            heading += Turn(aim - heading) * Math.Min(1, dt * 7);
            if (act == null || act.kind == Act.Kind.Do) speed = 0;
            // Le gambe seguono i metri fatti davvero. Anche girarsi sul posto è fare dei passetti.
            var gonna = M.Hypot(x - wasX, z - wasZ) + Math.Min(0.02, Math.Abs(heading - wasH) * 0.12);
            still = gonna > dt * 0.12 ? 0 : still + dt;
            if (dusk >= 0) { dusk += dt; strolled += gonna; if (still > 0.4) halted += dt; }
            phase += gonna / ((Child ? Skip : Stride) * size);
            // Chi si ferma posa il piede: i due appoggi sono a zero e a mezzo giro.
            if (still > 0.1) { var rest = Math.Round(phase * 2) / 2 - phase; phase += Math.Sign(rest) * Math.Min(Math.Abs(rest), dt * 0.6); }
            y += (ground.Floor(At) - y) * Math.Min(1, dt * 9);
        }

        // --- Il percorso breve: i prossimi metri, rifatti di continuo guardando dove saranno gli altri ---

        /// <summary>Quanti passi avanti si guarda e quanto è lungo ognuno; quante corsie per parte e quanto sono larghe; ogni quanti secondi si riguarda.</summary>
        const int Ahead = 8, Lanes = 6;
        const double Stage = 0.8, Lateral = 0.4, Glance = 0.35;
        const double Blocked = 40;
        readonly double[] plan = new double[Ahead + 1];
        double planFrom, planLeft;
        int planned;
        /// <summary>Quanto rallentare perché davanti è chiuso: 1 va al suo passo.</summary>
        double brake = 1;
        [ThreadStatic] static List<Body> around;
        [ThreadStatic] static double[] costs, before_;
        [ThreadStatic] static int[] came;
        [ThreadStatic] static List<(double dx, double dz, double both)> seen;
        [ThreadStatic] static List<(Pt at, double from, double to)> lanes;
        /// <summary>Da quanto si aspetta che passi un carretto.</summary>
        double patience;

        /// <summary>Quanto starà a destra della sua strada tra `s` metri di strada.</summary>
        double Offset(double s)
        {
            var k = Math.Max(0, Math.Min(planned, (s - planFrom) / Stage));
            var i = Math.Min(planned - 1, (int)k);
            return plan[i] + (plan[i + 1] - plan[i]) * (k - i);
        }
        Pt Beside(double s, double right) { var (p, way) = course.At(s); return new Pt(p.x - Math.Cos(way) * right, p.z + Math.Sin(way) * right); }

        /// <summary>I prossimi metri, da disegnare. Vuoto se non sta camminando.</summary>
        public IEnumerable<Pt> Short
        {
            get
            {
                if (hidden || planned == 0 || act == null || act.kind != Act.Kind.To) yield break;
                yield return At;
                for (var i = 1; i <= planned; i++) if (planFrom + i * Stage > gone) yield return Beside(planFrom + i * Stage, plan[i]);
            }
        }

        /// <summary>Sceglie, metro per metro, di quanto scostarsi dalla strada: vicino alla sua destra, lontano dalle cose, e dove gli altri non saranno quando ci arriva lui.</summary>
        void Scout(IGround ground, double pace)
        {
            var width = Lanes * 2 + 1;
            around = around ?? new List<Body>(); seen = seen ?? new List<(double, double, double)>();
            costs = costs ?? new double[width]; before_ = before_ ?? new double[width];
            came = came ?? new int[width * (Ahead + 1)];
            planFrom = gone;
            planned = Math.Min(Ahead, (int)Math.Ceiling((course.length - gone) / Stage));
            brake = 1;
            if (planned < 1) { planned = 0; return; }
            ground.Crowd.Near(this, At, Ahead * Stage + 2.5, around);
            // Nessuno in giro: basta la strada, senza fare conti.
            if (around.Count == 0) { planned = 0; return; }
            // La corsia che un carretto sta per fare è già sua, anche se sta ancora caricando: si passa prima, dietro o di fianco.
            lanes = lanes ?? new List<(Pt, double, double)>();
            lanes.Clear();
            if (patience < 6) foreach (var body in around) if (body is Wagon w) w.Claims(lanes);
            var barred = -1.0;
            // Chi c'è già dentro non si ferma lì: finisce di passare.
            if (lanes.Exists(l => M.Distance(l.at, At) < 0.75 + discs[0].r)) lanes.Clear();
            var (_, here) = course.At(gone);
            var now = -Math.Cos(here) * asideX + Math.Sin(here) * asideZ;
            plan[0] = now;
            var mine = discs[0];
            var first = -1.0;
            for (var i = 1; i <= planned; i++)
            {
                var s = Math.Min(course.length, gone + i * Stage);
                double rest = course.length - s, t = i * Stage / pace;
                var like = Math.Min(1, rest / 2) * (Right + (luck - 0.5) * 0.8);
                var least = double.MaxValue;
                var (mid, way) = course.At(s);
                double sideX = -Math.Cos(way), sideZ = Math.Sin(way);
                seen.Clear();
                foreach (var body in around)
                    for (var d = 0; d < body.discs.Length; d++)
                    {
                        var q = body.Later(d, Math.Min(t, 4));
                        double dx = q.x - mid.x, dz = q.z - mid.z, near = Lanes * Lateral + 0.35 + mine.r + body.discs[d].r;
                        if (dx * dx + dz * dz < near * near) seen.Add((dx, dz, mine.r + body.discs[d].r));
                    }
                // Anche dove arriva l'attrezzo di chi lavora non si passa.
                foreach (var body in around)
                    if (body.sweep.r > 0)
                    {
                        double dx = body.sweep.x - mid.x, dz = body.sweep.z - mid.z, near = Lanes * Lateral + 0.35 + mine.core + body.sweep.r;
                        if (dx * dx + dz * dz < near * near) seen.Add((dx, dz, mine.core + body.sweep.r));
                    }
                var people = seen.Count;
                foreach (var (at, from, to) in lanes)
                {
                    double dx = at.x - mid.x, dz = at.z - mid.z, near = Lanes * Lateral + 0.35 + mine.r + 0.75;
                    if (t > from && t < to && dx * dx + dz * dz < near * near) seen.Add((dx, dz, mine.r + 0.75));
                }
                for (var k = 0; k < width; k++)
                {
                    var right = (k - Lanes) * Lateral;
                    var cost = 0.5 * Math.Abs(right - like);
                    // Alla fine si arriva giusti.
                    if (Math.Abs(right) > rest + 0.25) { costs[k] = double.MaxValue; continue; }
                    double lx = sideX * right, lz = sideZ * right;
                    if (!ground.Dry(new Pt(mid.x + lx, mid.z + lz), this)) cost += k == Lanes ? 6 : 200;
                    foreach (var (dx, dz, both) in seen)
                    {
                        double ex = dx - lx, ez = dz - lz, square = ex * ex + ez * ez;
                        if (square > (both + 0.3) * (both + 0.3)) continue;
                        var gap = Math.Sqrt(square) - both;
                        // Più è lontano nel tempo, meno la previsione conta.
                        cost += gap < 0 ? Blocked * (1 - i * 0.07) : (0.3 - gap) * 6;
                    }
                    var best = double.MaxValue;
                    if (i == 1) { var turn = Math.Abs(right - now); best = turn > Stage * 1.2 ? 30 * turn : turn * turn; }
                    else
                        for (var j = Math.Max(0, k - 2); j <= Math.Min(width - 1, k + 2); j++)
                        {
                            if (before_[j] == double.MaxValue) continue;
                            var turn = (k - j) * Lateral;
                            var sum = before_[j] + turn * turn;
                            if (sum < best) { best = sum; came[i * width + k] = j; }
                        }
                    costs[k] = best == double.MaxValue ? best : best + cost;
                    least = Math.Min(least, costs[k]);
                }
                if (first < 0 && least >= Blocked * 0.6 && least < double.MaxValue) { first = i * Stage; if (seen.Count > people) barred = first; }
                (costs, before_) = (before_, costs);
            }
            var last = Lanes;
            for (var k = 0; k < width; k++) if (before_[k] < before_[last]) last = k;
            for (var i = planned; i >= 1; i--) { plan[i] = (last - Lanes) * Lateral; if (i > 1) last = came[i * width + last]; }
            // Nessuna corsia libera: si rallenta prima di arrivarci, senza fermarsi del tutto.
            if (first > 0) brake = Math.Max(0.6, Math.Min(1, (first - 0.4) / 1.6));
            // Se sta per passare un carretto, invece, ci si ferma e lo si lascia andare.
            if (barred > 0) { brake = Math.Max(0.05, Math.Min(1, (barred - 0.8) / 1.6)); patience += Glance; } else if (lanes.Count == 0) patience = 0;
        }

        /// <summary>Da quanti secondi cammina senza allontanarsi da dov'è.</summary>
        internal double Jammed { get; private set; }
        Pt anchor;
        /// <summary>Come `Jammed`, ma non ricomincia quando prova a farsi da parte: chi riprova sempre dallo stesso angolo ci sta chiuso davvero.</summary>
        internal double Pent { get; private set; }
        Pt corner;
        /// <summary>Chi non riesce a uscire da una strettoia ci passa di fianco, sfiorando ma senza entrare in niente.</summary>
        bool Slips(IGround ground, Pt next) => Jammed > 3 && ground.Floor(next) > 0.35 && ground.Gap(next) is var room && (room > 0.195 * size && Jammed > 6 || room > ground.Gap(At) + 1e-4);

        double Advance(Act now, double dt, IGround ground, double aim)
        {
            var crowd = ground.Crowd;
            var walking = now.kind == Act.Kind.To;
            // Una pausa tra un tentativo e l'altro non vuol dire esserne usciti.
            if (now.each != null || M.Distance(corner, At) > 2.5) { corner = At; Pent = 0; }
            else Pent = now.kind != Act.Kind.Do ? Pent + dt : Math.Max(0, Pent - dt * 0.3);
            // Chi cammina ma da parecchio è sempre lì gira in tondo: prima si stringe un po' di più, poi lascia perdere.
            if ((walking || now.gesture == Gesture.Push || now.kind != Act.Kind.Do && now.gesture == Gesture.None && now.each == null) && M.Distance(anchor, At) < 1.5) Jammed += dt; else { anchor = At; Jammed = yielding = 0; }
            // A due passi dal posto in fila, con qualcuno in mezzo, si aspetta lì.
            if (now.near > 0 && Jammed > 3 && M.Distance(now.to, At) < 1.9) { Jammed = 0; Stop(); return aim; }
            if (walking && Jammed > 4 && spare <= 0 && act == now && crowd.Refuge(this, ground) is Pt[] refuge)
            {
                // Un carretto non va all'indietro: ci si fa da parte, lo si lascia passare e poi si riprende.
                Stop();
                Jammed = 0;
                retry.Clear(); retry.Add(Act.Along(0, refuge)); retry.Add(Act.Do(Gesture.Wait, 5)); retry.Add(now);
                return aim;
            }
            if (!walking && (now.gesture == Gesture.Push || now.gesture == Gesture.None && now.each == null) && Math.Max(stuck, Jammed - 1) > (now.file ? 7 : 3.5) && crowd.Refuge(this, ground) is Pt[] aside)
            {
                // Anche chi porta qualcosa su una linea precisa: poi la riprende da dove l'aveva lasciata.
                var left = new List<Pt>(course.From(gone, course.length));
                Stop();
                retry.Clear(); retry.Add(Act.Along(0, aside)); retry.Add(Act.Do(Gesture.Wait, 5)); retry.Add(Act.To(left[0])); var onward = Act.Along(now.pace, left.ToArray());
                (onward.gesture, onward.chips, onward.firm, onward.file) = (now.gesture, now.chips, now.firm, now.file);
                var done = Math.Max(0, gone - lead);
                if (now.each != null) onward.each = m => now.each(done + m);
                retry.Add(onward);
                Jammed = 0;
                return aim;
            }
            // Sulla sua linea diritta c'è un carretto fermo per lui, e da nessuna parte c'è posto per scansarsi: arriva dove doveva girandoci attorno.
            if (!walking && !now.file && now.gesture == Gesture.None && now.each == null && stuck > 9)
            {
                var goal = course.At(course.length).at;
                Stop();
                retry.Clear(); retry.Add(Act.To(goal));
                return aim;
            }
            if (walking && Jammed > 9) crowd.Hush(this);
            if (walking && Jammed > 20 && M.Distance(now.to, At) < 4) { Jammed = 0; Stop(); return aim; }
            var pace = now.pace > 0 ? now.pace : (load.Any ? Laden : Walk) * (0.92 + luck * 0.16);
            // Chi è in ritardo la sera allunga il passo.
            if (hurry && walking) pace *= 1.3;
            var rest = course.length - gone;
            var foresee = walking && ground.Foresight;
            if (foresee)
            {
                if ((planLeft -= dt) <= 0) { Scout(ground, pace); planLeft = Glance * (0.8 + luck * 0.4); }
                pace *= brake;
            }
            // Si parte e ci si ferma in un paio di passi, non di colpo.
            speed = Math.Min(Math.Min(pace, speed + dt * Hurry), Math.Sqrt(2 * Hurry * rest) + 0.15);
            var step = Math.Min(rest, dt * speed);
            var (at, way) = course.At(gone + step);
            // Sui sentieri ognuno tiene la sua destra; ai capi si arriva giusti.
            double ax = 0, az = 0;
            // Dopo essere finiti contro qualcosa, per un po' si segue la strada e basta: scansandosi si tornerebbe lì.
            if (foresee && planned > 0 && gone > tight)
            {
                { var wide = Offset(gone + 0.7); ax = -Math.Cos(way) * wide; az = Math.Sin(way) * wide; }
            }
            else if (walking && gone > tight && ground.Open(new Pt(lineX, lineZ), way))
            {
                var wide = Math.Min(1, Math.Min(gone / 2, (course.length - gone) / 2)) * (Right + (luck - 0.5) * 0.8);
                ax = -Math.Cos(way) * wide; az = Math.Sin(way) * wide;
            }
            // Chi si era scostato molto rientra piano, senza scatti.
            var off = M.Hypot(ax - asideX, az - asideZ);
            var ease = Math.Min(Math.Min(1, dt * 2.5), dt * 1.2 / (off > 0 ? off : 1));
            var next = new Pt(at.x + asideX + (ax - asideX) * ease, at.z + asideZ + (az - asideZ) * ease);
            // Chi si è scostato non finisce dentro le cose mentre rientra.
            // Su una linea precisa ci si torna sempre: è l'unica che passa dalle porte.
            // Dove la strada passa a filo di qualcosa ci si può stringere, ma non andarci dentro: chi c'è già ne può solo uscire.
            var clear = ground.Dry(next, this) || Slips(ground, next) || !ground.Dry(at, this) && (!walking || stuck > 3 || ground.Gap(next) >= Math.Min(0.2, ground.Gap(At) - 0.001)) || !walking && (stuck > 2 && now.file || M.Hypot(asideX, asideZ) < 0.6);
            if (!clear && walking && gone > 0.3)
            {
                // Scostandosi si è finiti dietro a qualcosa: si cerca la strada da qui.
                Stop();
                retry.Clear();
                // Ci ha già provato: per ora da qui non si esce, di solito perché un carretto chiude il passaggio. Aspetta fermo invece di fare avanti e indietro.
                // Se però quel carretto è fermo proprio per lui, aspettarsi a vicenda durerebbe per sempre: continua a cercare di sgusciare via.
                if (Jammed > 8 && !crowd.Halts(this)) retry.Add(Act.Do(Gesture.Wait, 8));
                retry.Add(now);
                tight = 5;
                // Si riparte da dove si è davvero, non dalla linea da cui ci si era scostati.
                lineX = x; lineZ = z; asideX = asideZ = 0;
            }
            else if (clear && crowd.Free(this, discs[0], next))
            {
                gone += step;
                stuck = 0;
                Settle(at, next);
            }
            else
            {
                var round = !(Busy || (now.file && stuck < 2)) && Around(ground, way, Math.Max(step, dt * 0.5));
                if (round)
                {
                    // Chi in fila ha dovuto dare strada continua a farlo finché il passaggio non è libero.
                    if (walking) stuck = Math.Max(0, stuck - dt * 0.5);
                }
                else { speed = 0; stuck += dt; }
            }
            // Ognuno insiste con la sua forza, sempre diversa; chi è su una linea precisa non può cambiare strada, quindi passa prima.
            if (stuck > 1) Insist(luck + (walking ? 1 : 2));
            if (course.length > 0.05) aim = way;
            if (now.gesture != Gesture.None && gone >= lead) gesture = now.gesture;
            if (now.each != null && gone > lead) now.each(gone - lead);
            // Se il posto è già di qualcuno ci si ferma accanto; se la strada è chiusa se ne cerca un'altra.
            if (gone > tight) tight = 0;
            if (gone >= course.length - 1e-4 || now.near > 0 && walking && rest < now.near || (walking && stuck > 0.6 && rest < 1.3)) Stop();
            else if (walking && stuck > 2.5)
            {
                veer = -veer;
                Stop();
                retry.Clear(); retry.Add(now);
            }
            else if (now.file && now.near >= 0 && stuck > 4 + luck * 4 && gone > 0.5)
            {
                // Due di fronte sulla stessa soglia: il meno paziente torna sui suoi passi, lascia uscire l'altro e riprova.
                var way2 = new List<Pt>(course.From(0, gone));
                way2.Reverse();
                Stop();
                retry.Clear(); var back2 = Act.File(0, way2.ToArray()); back2.near = -1; retry.Add(back2); retry.Add(Act.Do(Gesture.Wait, 2.5)); retry.Add(now);
            }
            else if (!walking && now.gesture == Gesture.None && stuck > (now.file ? 3 : 6) && M.Distance(now.along[0], At) > 0.9
                // Chi è sulla soglia di una porta aspetta lì: girando attorno passerebbe dagli stipiti.
                && (!now.file || M.Distance(course.At(gone).at, At) > 0.8 && ground.Gap(At) > 0.4))
            {
                // Spinto lontano dal percorso, o bloccato a metà: ci torna girando attorno alle cose, e poi riprende.
                Stop();
                retry.Clear(); retry.Add(Act.To(now.along[0])); retry.Add(now);
            }
            else if (!walking && !now.file && now.gesture == Gesture.None && now.each == null && stuck > 10)
            {
                // Sulla linea diritta c'è qualcosa che non si toglie: si arriva in fondo girandoci attorno.
                var end = now.along[now.along.Count - 1];
                Stop();
                retry.Clear(); retry.Add(Act.To(end));
            }
            else if (now.file && stuck > 5 && Aback(now) is Pt back && ground.Dry(back, this))
            {
                // Nel vano della porta c'è qualcuno che non può uscire: si fa un passo indietro e poi si riprova.
                Stop();
                var out2 = Act.File(0, At, back); out2.near = -1;
                retry.Clear(); retry.Add(out2); retry.Add(Act.Do(Gesture.Wait, 2.5)); retry.Add(Act.To(now.along[0])); retry.Add(now);
            }
            else if (!walking && now.gesture != Gesture.None && now.gesture != Gesture.Push && stuck > 4)
                // Qualcuno non si toglie da dove si deve lavorare: si smette, e si ricomincia altrove.
                Stop();
            else if (walking && act != null && !(Jammed > 8 && crowd.Halts(this)) && crowd.Pressed(this, discs[0], out _, out _))
            {
                // In una strettoia si torna indietro, si lascia passare e si riprova.
                Stop();
                retry.Clear(); retry.Add(now);
                act = Act.Do(Gesture.Wait, 1.4);
                gesture = Gesture.Wait;
                left = 1.4;
            }
            return aim;
        }

        /// <summary>In una calca si esce a strati: chi è sull'orlo va verso fuori, chi è dentro aspetta il suo turno.</summary>
        void Squeeze(double dt, IGround ground)
        {
            // La strada di prima partiva da un altro punto: una volta fuori la si cerca da lì.
            if (act?.kind == Act.Kind.To) { retry.Clear(); retry.Add(act); act = null; }
            var step = 0.0;
            if (turn == 0)
            {
                speed = Math.Min(1.1, speed + dt * Hurry);
                foreach (var v in new[] { 0, 0.5, -0.5, 1, -1 })
                {
                    var next = new Pt(x + Math.Sin(outward + v) * speed * dt, z + Math.Cos(outward + v) * speed * dt);
                    if (!Fits(ground, next) || !ground.Crowd.Free(this, discs[0], next)) continue;
                    step = speed * dt;
                    Settle(next, next);
                    break;
                }
            }
            if (step == 0) speed = 0;
            else heading += Turn(outward - heading) * Math.Min(1, dt * 5);
            gesture = step > 0 ? Gesture.None : Gesture.Wait;
            stuck = step > 0 ? 0 : stuck + dt;
            if (stuck > (turn == 0 ? 1.2 : 5)) { spare = 3 + luck * 2; stuck = 0; veer = -veer; }
            push = 0;
            still = step > 0 ? 0 : still + dt;
            phase += step / ((Child ? Skip : Stride) * size);
            if (still > 0.1) { var rest = Math.Round(phase * 2) / 2 - phase; phase += Math.Sign(rest) * Math.Min(Math.Abs(rest), dt * 0.6); }
            y += (ground.Floor(At) - y) * Math.Min(1, dt * 9);
        }

        /// <summary>Si può fare un passo fin qui? Chi è già a filo di qualcosa può solo allontanarsene.</summary>
        bool Fits(IGround ground, Pt next) => ground.Dry(next, this) || !ground.Dry(At, this) && ground.Gap(next) >= Math.Min(0.2, ground.Gap(At) - 0.001);

        /// <summary>Un punto un po' prima dell'inizio di una linea, se si è ancora lì.</summary>
        Pt? Aback(Act line)
        {
            Pt a = line.along[0], b = line.along[1];
            var far = Math.Max(M.Distance(a, b), 1e-3);
            return M.Distance(a, At) > 0.9 ? (Pt?)null : new Pt(a.x + (a.x - b.x) / far * 1.7, a.z + (a.z - b.z) / far * 1.7);
        }

        /// <summary>Spostato di lato da un carretto: tiene la sua strada e la riprende appena è passato.</summary>
        internal void Shift(Pt to) => Settle(course != null && act != null && act.kind != Act.Kind.Do ? Line : to, to);

        /// <summary>Da quanto rimanda la partenza per fare posto, da quando si è mosso davvero l'ultima volta.</summary>
        double yielding;

        /// <summary>Chi sta fermo senza attrezzi in mano fa posto a chi deve passare.</summary>
        void GiveWay(double dt, IGround ground)
        {
            var crowd = ground.Crowd;
            if (crowd.Pressed(this, discs[0], out var away, out var by))
            {
                // A ogni passaggio l'insistenza cala: così l'ultimo della catena non la rimanda indietro.
                Insist(by - 0.25);
                // Aspettare che chi preme sia passato va bene, ma non per sempre: se preme un carretto fermo proprio per lui, ci riprova.
                if (retry.Count > 0 && (yielding += dt) < 10) left = Math.Max(left, 0.8);
            }
            else if (!crowd.Yield(this, discs[0], out away)) return;
            var turn = Math.Atan2(away.x, away.z);
            foreach (var v in aways)
            {
                var next = new Pt(x + Math.Sin(turn + v) * dt * 0.7, z + Math.Cos(turn + v) * dt * 0.7);
                if (!Fits(ground, next) || !crowd.Free(this, discs[0], next)) continue;
                Settle(next, next);
                break;
            }
        }

        /// <summary>Un passo di lato, per girare attorno a chi sta davanti senza perdere la strada.</summary>
        bool Around(IGround ground, double way, double step)
        {
            foreach (var v in stuck > 1.5 ? squeezed : veers)
            {
                var turn = way - v * veer;
                var next = new Pt(x + Math.Sin(turn) * step, z + Math.Cos(turn) * step);
                var to = Math.Min(course.length, gone + step * Math.Max(0, Math.Cos(v)));
                var line = course.At(to).at;
                if (M.Distance(next, line) > Detour || !ground.Dry(next, this) && !Slips(ground, next) || !ground.Crowd.Free(this, discs[0], next)) continue;
                if (v < 0) veer = -veer;
                gone = to;
                Settle(line, next);
                return true;
            }
            return false;
        }

        /// <summary>Chi insiste a lungo e non si muove ha davanti qualcuno che non può spostarsi: smette per un po', così la calca si scioglie da un'altra parte.</summary>
        void Relent(double dt)
        {
            truce -= dt;
            if (push <= 0 || M.Hypot(x - heldX, z - heldZ) > 1.5) { heldX = x; heldZ = z; heldSecs = 0; }
            else if ((heldSecs += dt) > 9) { heldSecs = 0; truce = 5 + luck * 8; push = 0; }
        }

        void Insist(double by)
        {
            if (truce > 0) return;
            push = Math.Max(push, by);
            urge = 2;
        }

        // --- La giornata già cominciata: un impegno alla volta, senza fare i passi uno per uno ---

        /// <summary>Quando finisce ciò che sta facendo.</summary>
        internal double due;
        double Pace(Act a) => a.pace > 0 ? a.pace : (load.Any ? Laden : Walk) * (0.92 + luck * 0.16);
        /// <summary>Porta il cammino fino a `to` metri, avvisando a ogni passo chi conta i metri, come le falci nel grano.</summary>
        void Stretch(double to)
        {
            if (act.each != null) while (gone < to - 0.25) { gone += 0.25; if (gone > lead) act.each(gone - lead); }
            gone = to;
            if (act.each != null && gone > lead) act.each(gone - lead);
            var (at, way) = course.At(gone);
            Settle(at, at);
            if (course.length > 0.05) heading = way;
        }
        /// <summary>Finisce ciò che stava facendo e comincia altro.</summary>
        internal void Leap(double now, IGround ground)
        {
            if (act != null)
            {
                if (act.kind == Act.Kind.Inside) { if (act.until != null && !act.until()) { due = now + 1; return; } }
                else if (act.kind != Act.Kind.Do) Stretch(course.length);
                act = null;
            }
            Begin(ground);
            due = now + Math.Max(0.1, act.kind == Act.Kind.Inside || act.kind == Act.Kind.Do ? left : course.length / Pace(act));
        }
        /// <summary>Lo coglie a metà di ciò che sta facendo: da qui in poi si muove davvero.</summary>
        internal void Catch(double now, IGround ground)
        {
            if (act == null) return;
            if (act.kind == Act.Kind.Inside || act.kind == Act.Kind.Do) left = Math.Max(0, due - now);
            else
            {
                Stretch(Math.Max(gone, Math.Min(course.length, course.length - (due - now) * Pace(act))));
                if (act.gesture != Gesture.None && gone >= lead) gesture = act.gesture;
            }
            if (act.kind == Act.Kind.Do && act.face is Pt f) heading = Math.Atan2(f.x - x, f.z - z);
            y = ground.Floor(At);
            Room();
            if (hidden) return;
            // Due nello stesso punto non ci possono stare: chi arriva dopo è un po' più indietro sulla sua strada, o di fianco.
            bool Alone(Pt p) { hidden = true; var yes = ground.Crowd.Vacant(p, core + 0.08); hidden = false; return yes; }
            if (Alone(At)) return;
            if (act.file)
            {
                // In un vano si sta in fila: si parte da più indietro.
                for (var back = gone - 0.2; back > -0.2; back -= 0.2)
                {
                    var (at, way) = course.At(Math.Max(0, back));
                    if (!Alone(at)) continue;
                    gone = Math.Max(0, back); heading = way;
                    Settle(at, at);
                    y = ground.Floor(At);
                    Room();
                    return;
                }
                return;
            }
            if (Busy) { crowded = true; return; }
            if (act.kind != Act.Kind.Do)
                for (var back = gone - 0.4; back > 0; back -= 0.4)
                {
                    var (at, way) = course.At(back);
                    if (!Alone(at)) continue;
                    gone = back; heading = way;
                    Settle(at, at);
                    y = ground.Floor(At);
                    Room();
                    return;
                }
            for (var r = 0.6; r < 5; r += 0.5)
                for (var k = 0; k < 12; k++)
                {
                    var at = new Pt(x + Math.Sin(k * Math.PI / 6 + luck) * r, z + Math.Cos(k * Math.PI / 6 + luck) * r);
                    if (!ground.Dry(at, this) || !Alone(at)) continue;
                    if (act.kind != Act.Kind.Do) { retry.Clear(); retry.Add(act); act = null; }
                    Settle(at, at);
                    y = ground.Floor(At);
                    Room();
                    return;
                }
            crowded = true;
        }

        /// <summary>All'inizio non c'è proprio posto per lui dove dovrebbe stare: è ancora in casa, e ci arriva da lì.</summary>
        internal bool crowded;
        /// <summary>Sta passando da una porta.</summary>
        internal bool Passing => act != null && act.file;
        internal void Home(Pt inner, Pt door, IGround ground, Func<bool> until = null)
        {
            crowded = false;
            // Era sul molo: da casa le strade non ci arrivano. Si dà per finito ciò che faceva là, e riprende da dove sarebbe tornato a terra.
            for (var i = 0; i < 12 && act != null && !ground.Ashore(act.kind == Act.Kind.Do ? At : act.kind == Act.Kind.To ? act.to : act.along[0]); i++)
            {
                if (act.kind == Act.Kind.Along && ground.Ashore(act.along[act.along.Count - 1])) { act = Act.To(act.along[act.along.Count - 1]); break; }
                routine.MoveNext();
                act = routine.Current.kind == Act.Kind.Inside ? Act.To(door) : routine.Current;
            }
            var back = act == null || act.kind == Act.Kind.Do ? At : act.kind == Act.Kind.To ? act.to : act.along[0];
            // Usciva da una galleria: da fuori non può riprendere da lì dentro, va dove sarebbe arrivato.
            if (act != null && act.kind == Act.Kind.Along && act.each == null && ground.Gap(back) < 0 && ground.Gap(act.along[act.along.Count - 1]) > 0) { back = act.along[act.along.Count - 1]; act = null; }
            retry.Clear();
            retry.Add(Act.File(1.3, inner, door));
            if (act == null || act.kind != Act.Kind.To) retry.Add(Act.To(back));
            if (act != null) retry.Add(act);
            act = Act.Inside(2 + luck * 14, until);
            left = act.secs;
            hidden = true;
            gesture = Gesture.None;
            Settle(inner, inner);
            y = ground.Floor(At);
            Room();
        }

        /// <summary>Per le prove: spostato di peso in un punto, con qualcosa da fare da lì.</summary>
        /// <summary>Mette giù l'attrezzo e aspetta: qualcuno deve passare proprio lì.</summary>
        internal void Rest(double secs) { Stop(); gesture = Gesture.None; retry.Clear(); retry.Add(Act.Do(Gesture.Wait, secs)); }
        internal void Cast(Pt at, Act then) { act = null; hidden = false; gesture = Gesture.None; stuck = push = heldSecs = truce = 0; retry.Clear(); retry.Add(then); Settle(at, at); Room(); }

        /// <summary>Finito di camminare: si riparte da dove si è davvero.</summary>
        void Stop() { act = null; stuck = 0; Settle(At, At); }

        /// <summary>Sta fermo in mezzo alla strada: chi arriva dopo gli gira attorno invece di mettersi in coda.</summary>
        internal bool InTheWay => !hidden && still > 0.6;
        /// <summary>I suoi gusti nel scegliere la strada.</summary>
        internal int Taste => 1 + (int)(luck * 997) % Trails.Tastes;

        /// <summary>Da quando è sera: i secondi, i metri fatti e il tempo passato fermo; e a che punto del ritorno è: 0 finisce il lavoro, 1 cammina, 2 è in fila alla porta.</summary>
        double dusk = -1, strolled, halted;
        internal int stage;
        /// <summary>Ha smesso per oggi; sta portando in magazzino l'ultimo carico; ha in mano la spesa per casa.</summary>
        internal bool ended, delivering, shopping, hurry;
        /// <summary>Quando si è messo in fila al magazzino.</summary>
        internal double queued;
        /// <summary>Quando è uscito di casa l'ultima volta, e se oggi deve ancora uscire.</summary>
        internal double sortie = -1000;
        internal bool indoors;
        /// <summary>Per le prove: quanti secondi mancavano al buio quando ha smesso di lavorare, e quanta strada aveva.</summary>
        internal double quit, distant;
        bool slept;
        /// <summary>È stato interrotto: ciò che veniva dopo non si fa.</summary>
        internal bool cut;
        /// <summary>Quanta strada c'è fino a casa, e quando si è guardato.</summary>
        internal double homeward, asked = -99;
        internal void Evening(bool rest)
        {
            if (slept && !rest) ended = false;
            slept = rest;
            if (!rest) { dusk = -1; if (!ended) stage = 0; }
            else if (dusk < 0) dusk = strolled = halted = 0;
        }
        /// <summary>Perché non è ancora a casa.</summary>
        public string Delay => stage == 2 ? "è in fila alla porta di casa" : stage == 0 ? "non ha finito il lavoro" : halted > 25 ? $"è rimasta ferma {halted:0} secondi per strada" : $"la strada è lunga, {strolled:0} metri fatti";

        /// <summary>È sera: chi può lascia lì e va a casa.</summary>
        internal void Dusk()
        {
            if (act == null || !act.loose || retry.Exists(a => !a.loose)) return;
            retry.Clear();
            Stop();
            cut = true;
        }

        void Begin(IGround ground)
        {
            if (retry.Count > 0) { act = retry[0]; retry.RemoveAt(0); }
            else { routine.MoveNext(); act = routine.Current; }
            // Una linea precisa si prende dal suo inizio: chi è lontano ci va camminando, non taglia dritto attraverso ciò che c'è in mezzo.
            if (act.kind == Act.Kind.Along && !act.sought && M.Distance(act.along[0], At) > (act.file ? 4 : 2) && ground.Dry(At, this) && ground.Dry(act.along[0], this))
            {
                act.sought = true;
                retry.Insert(0, act);
                var way = Act.To(act.along[0]);
                way.loose = act.loose;
                act = way;
            }
            hidden = act.kind == Act.Kind.Inside;
            gone = 0;
            planned = 0; planLeft = 0; brake = 1;
            gesture = act.kind == Act.Kind.Do && act.gesture != Gesture.None && act.gesture != Gesture.Talk && ground.Splashed(At) ? Gesture.Wait : act.gesture;
            // Chi solleva comincia da terra, chi posa da in piedi.
            if (act.gesture == Gesture.Lift) beat = 0; else if (act.gesture == Gesture.Drop) beat = 0.5;
            if (act.kind == Act.Kind.Inside || act.kind == Act.Kind.Do) { left = act.secs; return; }
            // Chi ha dovuto scostarsi riprende il giro da dov'è.
            var here = new Pt(lineX, lineZ);
            var far = act.kind == Act.Kind.Along ? M.Distance(act.along[0], here) : 0;
            lead = far > 0.05 ? far : 0;
            // Per raggiungere il posto di lavoro si cammina e basta: l'attrezzo si usa da lì in poi.
            if (lead > 0.25) gesture = Gesture.None;
            if (act.kind == Act.Kind.To) course = new Course(ground.Reach(here, act.to, this));
            else if (lead == 0) course = new Course(act.along);
            else
            {
                var line = new List<Pt> { here };
                for (var i = act.file ? 1 : 0; i < act.along.Count; i++) line.Add(act.along[i]);
                course = new Course(line);
            }
        }
    }
}
