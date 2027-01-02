using System;
using System.Collections.Generic;

namespace Arrg.Regole.Isole
{
    /// <summary>Un cerchio per terra: dove sta un corpo e quanto è largo davvero, con la gonna e ciò che porta.</summary>
    public struct Disc
    {
        public double x, z, r;
        /// <summary>Il corpo soltanto, senza ciò che porta né l'aria attorno: qui non si entra mai.</summary>
        public double core;
        public Disc(double x, double z, double r, double core) { this.x = x; this.z = z; this.r = r; this.core = core; }
    }

    /// <summary>Chi occupa posto: una persona è un cerchio solo, un carretto con la sua bestia una fila di cerchi.</summary>
    public abstract class Body
    {
        public Disc[] discs = new Disc[1];
        /// <summary>L'ultima volta che si è mosso: chi è lontano da chi guarda sta fermo e non si vede, quindi non conta.</summary>
        public double seen = double.NegativeInfinity;
        public bool hidden;
        /// <summary>Da quanti secondi qualcuno gli sbarra la strada.</summary>
        public double stuck;
        /// <summary>Quanto forte chiede strada: 0 se non la chiede. Nelle strettoie passa chi insiste di più, gli altri tornano indietro.</summary>
        public double push;
        /// <summary>Dove arriva l'attrezzo di chi lavora: gli altri ci girano attorno. Raggio 0 se non ne usa.</summary>
        public Disc sweep;
        /// <summary>Quanto in fretta va e da che parte, misurato sui passi appena fatti: chi guarda avanti prevede da qui dove sarà tra poco.</summary>
        internal double driftX, driftZ;
        internal void Drift(double dx, double dz, double dt)
        {
            if (dt <= 0) return;
            var quick = Math.Min(1, dt * 5);
            driftX += (dx / dt - driftX) * quick; driftZ += (dz / dt - driftZ) * quick;
        }
        /// <summary>Dove sarà un suo cerchio tra `t` secondi, se continua così.</summary>
        internal virtual Pt Later(int disc, double t) => new Pt(discs[disc].x + driftX * t, discs[disc].z + driftZ * t);
    }

    /// <summary>Nessuno entra mai dentro qualcun altro: ogni passo si chiede prima qui. Ce n'è uno per isola, perché due porti vicini usano le stesse strade.</summary>
    public sealed class Crowd
    {
        readonly List<Body> bodies = new List<Body>();
        double now;

        public sealed class Queue
        {
            public readonly List<Body> line = new List<Body>(), busy = new List<Body>();
            /// <summary>Le tre corsie della porta: chi le sta usando, e se per entrare (1) o per uscire (-1).</summary>
            readonly List<Body>[] lanes = { new List<Body>(), new List<Body>(), new List<Body>() };
            readonly int[] ways = new int[3];
            readonly Body[] spots = new Body[5];
            /// <summary>Quanti sono passati, e la fila più lunga che qualcuno ha fatto, in secondi.</summary>
            public int passed;
            public double longest;
            /// <summary>Dove si aspetta, calcolato una volta sola.</summary>
            internal List<Pt> row;
            /// <summary>Quanto stanno di lato le due corsie esterne.</summary>
            internal double Gate;
            /// <summary>Il carretto che sta usando la porta carraia, e se la porta è aperta.</summary>
            internal Wagon barn;
            public bool open;

            /// <summary>Una corsia libera in quel verso, o -1. Al massimo due per verso: una resta sempre per chi va dall'altra parte.</summary>
            public int Take(Body me, int way, int near)
            {
                int best = -1, same = 0;
                for (var i = 0; i < 3; i++) if (lanes[i].Count > 0 && ways[i] == way) same++;
                var least = 99;
                for (var i = 0; i < 3; i++)
                {
                    var mine = lanes[i].Count > 0 && ways[i] == way;
                    if (lanes[i].Count > (mine ? 1 : 0) || !mine && same >= 2) continue;
                    // Chi entra usa volentieri i lati e chi esce il centro, così non si tagliano la strada.
                    var cost = lanes[i].Count * 3 + (way > 0 == (i == 1) ? 2 : 0) + Math.Abs(i - near);
                    if (cost < least) { best = i; least = cost; }
                }
                if (best >= 0) { lanes[best].Add(me); ways[best] = way; }
                return best;
            }
            public void Clear(Body me) { foreach (var l in lanes) l.Remove(me); }
            /// <summary>Un posto dentro, davanti alla merce, o -1 se sono tutti presi.</summary>
            public int Spot(Body me, int near)
            {
                var best = -1;
                for (var i = 0; i < spots.Length; i++) if (spots[i] == null && (best < 0 || Math.Abs(i - near) < Math.Abs(best - near))) best = i;
                if (best >= 0) spots[best] = me;
                return best;
            }
            /// <summary>Per le prove: chi aspetta, chi tiene una corsia e da dove, quanti posti dentro restano.</summary>
            public string Now { get {
                string Of(Body b) => b is Person p ? $"{p.trade}({p.x:0.0} {p.z:0.0}){(p.hidden ? "nascosto" : "")}" : "carretto";
                return $"fila {string.Join(" ", line.ConvertAll(Of))} | corsie {string.Join(" / ", Array.ConvertAll(lanes, l => string.Join("+", l.ConvertAll(Of))))} versi {ways[0]} {ways[1]} {ways[2]} | posti {Spots} stalla {barn != null}";
            } }
            public int Spots { get { var n = 0; foreach (var s in spots) if (s == null) n++; return n; } }
            /// <summary>Se ne va del tutto, da dovunque fosse arrivato.</summary>
            public void Drop(Body me) { line.Remove(me); busy.Remove(me); Clear(me); for (var i = 0; i < spots.Length; i++) if (spots[i] == me) spots[i] = null; }
        }
        readonly Dictionary<object, Queue> queues = new Dictionary<object, Queue>();

        public void Join(Body body) => bodies.Add(body);
        public void Leave(Body body)
        {
            bodies.Remove(body);
            foreach (var q in queues.Values) q.Drop(body);
        }

        /// <summary>Segna chi si sta muovendo adesso.</summary>
        public void Mark(double time, Body body) { now = time; body.seen = time; }

        // --- Le calche: si sciolgono da fuori verso dentro ---

        /// <summary>Quanti devono essere addosso l'uno all'altro perché sia una calca, e ogni quanto si riguarda.</summary>
        const int Many = 5;
        const double Look = 0.3;
        double looked = double.NegativeInfinity;
        readonly List<Person> packed = new List<Person>();
        readonly List<List<int>> beside = new List<List<int>>();

        /// <summary>
        /// Trova chi è pigiato insieme e gli dà un turno: 0 a chi sta sull'orlo e ha spazio per uscire, 1 a chi si libera quando quelli se ne sono andati, e così via.
        /// Chi ha il turno 0 esce verso l'esterno, gli altri aspettano senza spingere: spingendo tutti insieme non si muoverebbe nessuno.
        /// </summary>
        public void Untangle(IGround ground)
        {
            if (Math.Abs(now - looked) < Look) return;
            looked = now;
            packed.Clear();
            foreach (var b in bodies) if (b is Person p) { p.turn = -1; if (!p.hidden && Awake(p)) packed.Add(p); }
            var n = packed.Count;
            while (beside.Count < n) beside.Add(new List<int>());
            for (var i = 0; i < n; i++) beside[i].Clear();
            for (var i = 0; i < n; i++)
                for (var j = i + 1; j < n; j++)
                {
                    double dx = packed[i].x - packed[j].x, dz = packed[i].z - packed[j].z, near = packed[i].discs[0].r + packed[j].discs[0].r + 0.25;
                    if (dx * dx + dz * dz < near * near) { beside[i].Add(j); beside[j].Add(i); }
                }
            var group = new int[n];
            for (var i = 0; i < n; i++)
            {
                if (group[i] != 0) continue;
                var all = new List<int> { i };
                group[i] = i + 1;
                for (var k = 0; k < all.Count; k++) foreach (var o in beside[all[k]]) if (group[o] == 0) { group[o] = i + 1; all.Add(o); }
                if (all.Count < Many || !all.Exists(k => packed[k].stuck > 0.8)) continue;
                double cx = 0, cz = 0;
                foreach (var k in all) { cx += packed[k].x / all.Count; cz += packed[k].z / all.Count; }
                var left = new HashSet<int>(all);
                for (var turn = 0; left.Count > 0 && turn < 12; turn++)
                {
                    var outer = new List<int>();
                    foreach (var k in left)
                    {
                        var p = packed[k];
                        if (WayOut(p, k, left, cx, cz, ground) is double way) { outer.Add(k); p.turn = turn; p.outward = way; }
                    }
                    if (outer.Count == 0)
                    {
                        // Tutti proprio nello stesso punto: esce chi è più lontano dal centro, uno alla volta.
                        var most = -1; var far = -1.0;
                        foreach (var k in left) { var d = M.Hypot(packed[k].x - cx, packed[k].z - cz) + packed[k].luck * 0.01; if (d > far) { far = d; most = k; } }
                        outer.Add(most);
                        packed[most].turn = turn;
                        packed[most].outward = packed[most].luck * M.TAU;
                    }
                    foreach (var k in outer) left.Remove(k);
                }
            }
        }

        /// <summary>La direzione più verso l'esterno in cui si può fare un passo lungo senza toccare chi è ancora dentro né le cose. Null se è chiuso da ogni parte.</summary>
        double? WayOut(Person p, int me, HashSet<int> left, double cx, double cz, IGround ground)
        {
            var away = Math.Atan2(p.x - cx, p.z - cz);
            for (var k = 0; k < 12; k++)
            {
                var a = away + (k + 1) / 2 * (k % 2 == 0 ? 1 : -1) * Math.PI / 6;
                double x = p.x + Math.Sin(a) * 0.9, z = p.z + Math.Cos(a) * 0.9;
                var free = true;
                foreach (var o in beside[me])
                {
                    if (!left.Contains(o)) continue;
                    var q = packed[o];
                    double dx = q.x - p.x, dz = q.z - p.z;
                    if (M.Hypot(q.x - x, q.z - z) < p.discs[0].r + q.discs[0].r - 0.05 && dx * Math.Sin(a) + dz * Math.Cos(a) > -0.02) { free = false; break; }
                }
                if (free && ground.Dry(new Pt(x, z), p) && ground.Dry(new Pt((x + p.x) / 2, (z + p.z) / 2), p)) return a;
            }
            return null;
        }

        /// <summary>Chi aspetta davanti a un magazzino, in ordine d'arrivo, e chi ci sta passando.</summary>
        public Queue At(object place)
        {
            if (!queues.TryGetValue(place, out var q)) queues[place] = q = new Queue();
            return q;
        }

        internal bool Awake(Body b) => Math.Abs(now - b.seen) < 0.5;
        /// <summary>Quanti si stanno muovendo adesso, prima di `until`: nessuno aspetta chi è rimasto fermo in un porto lontano.</summary>
        public int Awake(List<Body> list, Body until = null)
        {
            var n = 0;
            foreach (var b in list) { if (b == until) return n; if (Awake(b)) n++; }
            return until == null ? n : -1;
        }
        bool Other(Body b, Body me) => b != me && !b.hidden && Awake(b);

        /// <summary>Si può spostare un cerchio di `me` da dov'è a `to`? Ci si può sempre allontanare, e sfiorare di lato chi è già accanto.</summary>
        /// <summary>Accompagna di lato, un passo piccolo per volta, chi sta davanti a un carretto che non riesce a ripartire.</summary>
        internal void Shove(Wagon cart, Land land, double step)
        {
            // Chi è stretto contro un muro ci striscia accanto.
            var tight = cart.stuck > 4 ? 0.12 : 0.25;
            foreach (var body in bodies)
            {
                if (!(body is Person p) || !Other(body, cart)) continue;
                // Chi spazza o lavora con un attrezzo dove deve passare il carretto lascia stare, e riprende dopo.
                if (p.sweep.r > 0 && Array.Exists(cart.discs, d => M.Hypot(p.sweep.x - d.x, p.sweep.z - d.z) < d.core + p.sweep.r + 0.12)) { p.Rest(3); continue; }
                // Conta il pezzo del convoglio più vicino: gli altri lo rimanderebbero avanti e indietro.
                var nearest = -1;
                var gap = 0.3;
                for (var i = 0; i < cart.discs.Length; i++)
                {
                    var g = M.Hypot(p.x - cart.discs[i].x, p.z - cart.discs[i].z) - cart.discs[i].core - p.discs[0].core;
                    if (g < gap) { gap = g; nearest = i; }
                }
                if (nearest >= 0)
                {
                    // Di lato rispetto a come va il carretto, dalla parte in cui già si trova; poi un po' per volta attorno, dove c'è terra libera.
                    var ahead = cart.Heading(nearest);
                    var side = (p.x - cart.discs[nearest].x) * Math.Cos(ahead) - (p.z - cart.discs[nearest].z) * Math.Sin(ahead);
                    var away = ahead + (side >= 0 ? 1 : -1) * Math.PI / 2;
                    Pt? any = null;
                    var gone = false;
                    for (var k = 0; k < 13 && !gone; k++)
                    {
                        var a = away + (k + 1) / 2 * (k % 2 == 0 ? 1 : -1) * 0.5;
                        var to = new Pt(p.x + Math.Sin(a) * step, p.z + Math.Cos(a) * step);
                        if (land.obstacles.Hit(to.x, to.z, tight) && !land.obstacles.Hit(p.x, p.z, tight) || land.obstacles.Gap(to.x, to.z, 0.24, out _) is var room && room < (cart.Idle > 6 ? 0.19 * p.size : 0.23) && room <= land.obstacles.Gap(p.x, p.z, 0.24, out _) || land.Ground(to) < 0.1) continue;
                        // Neanche a forza si finisce sotto un altro pezzo del convoglio.
                        if (any == null && !Array.Exists(cart.discs, d => M.Hypot(to.x - d.x, to.z - d.z) is var far && far < d.core + p.discs[0].core + 0.02 && far < M.Hypot(p.x - d.x, p.z - d.z))) any = to;
                        if (Free(p, p.discs[0], to)) { p.Shift(to); gone = true; }
                    }
                    if (!gone && any is Pt t) p.Shift(t);
                }
            }
        }

        /// <summary>Dove il carretto deve girarsi c'è qualcuno fermo: si toglie da lì, un passo per volta, dove c'è posto.</summary>
        internal void Usher(Wagon cart, Land land, Pt from, double room, double step)
        {
            foreach (var body in bodies)
            {
                if (!(body is Person p) || !Other(body, cart) || M.Distance(p.At, from) > room + p.discs[0].r) continue;
                var away = Math.Atan2(p.x - from.x, p.z - from.z);
                for (var k = 0; k < 7; k++)
                {
                    var a = away + (k + 1) / 2 * (k % 2 == 0 ? 1 : -1) * 0.5;
                    var to = new Pt(p.x + Math.Sin(a) * step, p.z + Math.Cos(a) * step);
                    if (land.obstacles.Hit(to.x, to.z, 0.25) && !land.obstacles.Hit(p.x, p.z, 0.25) || !Free(p, p.discs[0], to)) continue;
                    p.Shift(to);
                    break;
                }
            }
        }

        /// <summary>Un carretto di questo paese che per oggi ha finito, se c'è.</summary>
        internal Wagon Retiring(Quarter q) { foreach (var b in bodies) if (b is Wagon w && w.Retiring && w.Inn == q) return w; return null; }
        /// <summary>Un carretto fermo in questo paese con ancora qualcosa da portare giù o su, se c'è.</summary>
        internal Wagon Docked(Quarter q) { foreach (var b in bodies) if (b is Wagon w && w.Place == q && w.Served && w.Wanting) return w; return null; }

        /// <summary>Dove farsi da parte quando un carretto e una persona si bloccano a vicenda: un punto lì vicino, fuori dalla strada che il carretto ha davanti. Null se non c'è nessun carretto fermo per lui.</summary>
        internal Pt[] Refuge(Person p, IGround ground)
        {
            foreach (var body in bodies)
            {
                if (!(body is Wagon cart) || cart.Parked || cart.Idle < 2 && cart.Waiting < 2 && p.Jammed < 8 || !Other(cart, p)) continue;
                if (!Array.Exists(cart.discs, d => M.Hypot(p.x - d.x, p.z - d.z) < d.r + 1.2 || p.discs.Length > 1 && Array.Exists(p.discs, o => M.Hypot(o.x - d.x, o.z - d.z) < d.r + o.r + 0.8))) continue;
                var way = new List<Pt>(cart.Way);
                for (var r = 1.2; r < 6; r += 0.6)
                    for (var k = 0; k < 16; k++)
                    {
                        double a = k * M.TAU / 16, sin = Math.Sin(a), cos = Math.Cos(a);
                        var to = new Pt(p.x + sin * r, p.z + cos * r);
                        if (!ground.Dry(to, p) || way.Exists(q => M.Distance(q, to) < 1.7) || Array.Exists(cart.discs, d => M.Hypot(to.x - d.x, to.z - d.z) < d.r + 0.5)) continue;
                        var open = true;
                        for (var d = 0.3; d < r && open; d += 0.3)
                        {
                            var by = new Pt(p.x + sin * d, p.z + cos * d);
                            open = (ground.Dry(by, p) || ground.Gap(by) > Math.Min(0.2, ground.Gap(p.At) - 0.002)) && !Array.Exists(cart.discs, c => M.Hypot(by.x - c.x, by.z - c.z) < c.core + 0.25);
                        }
                        if (open) return new[] { p.At, to };
                    }
                if (Creep(p, cart, cart.Soon(12), ground) is Pt[] round) return round;
            }
            return null;
        }

        /// <summary>Se dritti non si va da nessuna parte, si striscia tra il carretto e il muro a passi di dieci centimetri, fino a dove il carretto non passerà.</summary>
        static Pt[] Creep(Person p, Wagon cart, List<Pt> way, IGround ground)
        {
            const double pace = 0.1;
            const int far = 60;
            var start = p.At;
            var came = new Dictionary<(int, int), (int, int)> { [(0, 0)] = (0, 0) };
            var open = new Queue<(int i, int j)>();
            open.Enqueue((0, 0));
            Pt Spot((int i, int j) c) => new Pt(start.x + c.i * pace, start.z + c.j * pace);
            // Quanto spazio resta dal carretto: chi è già a filo può solo staccarsene.
            double Aside(Pt q) { var least = 9.0; foreach (var d in cart.discs) least = Math.Min(least, M.Hypot(q.x - d.x, q.z - d.z) - d.core); return least; }
            double room = Math.Min(0.18, Aside(start) - 0.02), gap = Math.Min(0.18, ground.Gap(start) - 0.002);
            while (open.Count > 0)
            {
                var c = open.Dequeue();
                var at = Spot(c);
                if (ground.Dry(at, p) && Aside(at) > 0.5 && !way.Exists(q => M.Distance(q, at) < 1.5))
                {
                    var line = new List<Pt>();
                    for (var k = c; k != (0, 0); k = came[k]) line.Add(Spot(k));
                    line.Add(start);
                    line.Reverse();
                    return line.ToArray();
                }
                for (var t = 0; t < 4; t++)
                {
                    var n = (i: c.i + (t == 0 ? 1 : t == 1 ? -1 : 0), j: c.j + (t == 2 ? 1 : t == 3 ? -1 : 0));
                    if (Math.Abs(n.i) > far || Math.Abs(n.j) > far || came.ContainsKey(n)) continue;
                    var to = Spot(n);
                    if (Aside(to) < room || !ground.Dry(to, p) && (ground.Floor(to) < 0.35 || ground.Gap(to) < gap)) continue;
                    came[n] = c;
                    open.Enqueue(n);
                }
            }
            return null;
        }

        /// <summary>C'è lì accanto un carretto che non va avanti per colpa sua?</summary>
        internal bool Halts(Person p)
        {
            foreach (var body in bodies)
                if (body is Wagon w && !w.Hidden && !w.Parked && (w.Idle > 1 || w.stuck > 1))
                    foreach (var d in w.discs) if (M.Hypot(p.x - d.x, p.z - d.z) < d.r + 0.8) return true;
            return false;
        }

        /// <summary>Andando dritti da qui a lì si finirebbe contro un carretto?</summary>
        internal bool Carted(Pt a, Pt b)
        {
            double dx = b.x - a.x, dz = b.z - a.z, all = dx * dx + dz * dz;
            foreach (var body in bodies)
                if (body is Wagon w && !w.Hidden)
                    foreach (var d in w.discs)
                    {
                        var t = all < 1e-9 ? 0 : Math.Max(0, Math.Min(1, ((d.x - a.x) * dx + (d.z - a.z) * dz) / all));
                        if (M.Hypot(a.x + dx * t - d.x, a.z + dz * t - d.z) < d.r + 0.2) return true;
                    }
            return false;
        }

        /// <summary>C'è qualcuno accanto che spinge per passare e non ci riesce?</summary>
        internal bool Pinned(Body cart)
        {
            foreach (var body in bodies)
                if (body is Person p && p.push > 0 && !p.hidden && Other(body, cart))
                    foreach (var d in cart.discs) if (M.Hypot(p.x - d.x, p.z - d.z) < d.r + p.discs[0].r + 0.35) return true;
            return false;
        }

        /// <summary>La gente ferma sui primi metri di un percorso, se è abbastanza da fare coda. Più lontano non si guarda: quando ci si arriva sarà andata via.</summary>
        internal List<Pt> Queued(Person me, List<Pt> path)
        {
            var near = new List<Pt> { path[0] };
            var gone = 0.0;
            for (var i = 1; i < path.Count && gone < 14; i++) { gone += M.Distance(path[i], path[i - 1]); near.Add(path[i]); }
            List<Pt> found = null;
            var met = false;
            foreach (var body in bodies)
            {
                if (!(body is Person p) || p == me || !p.InTheWay || M.Distance(p.At, me.At) > 18) continue;
                (found = found ?? new List<Pt>()).Add(p.At);
                met |= Trails.Meets(near, p.At, 0.7);
            }
            return met ? found : null;
        }

        /// <summary>I carretti fermi e chi lavora con un attrezzo, se un percorso li incontrerebbe, e quanto girare al largo.</summary>
        internal List<(Pt at, double r)> Standing(List<Pt> path, double elbows)
        {
            List<(Pt, double)> found = null;
            foreach (var body in bodies)
            {
                if (body is Person o && o.sweep.r > 0 && !o.hidden && o.Doing?.kind == Act.Kind.Do)
                {
                    var tool = new Pt(o.sweep.x, o.sweep.z);
                    if (!Trails.Meets(path, tool, o.sweep.r + elbows) && !Trails.Meets(path, o.At, o.discs[0].core + elbows)) continue;
                    found = found ?? new List<(Pt, double)>();
                    found.Add((tool, o.sweep.r + elbows)); found.Add((o.At, o.discs[0].core + elbows));
                    continue;
                }
                if (!(body is Wagon w) || !w.Standing || !Array.Exists(body.discs, d => Trails.Meets(path, new Pt(d.x, d.z), d.r + elbows))) continue;
                foreach (var d in body.discs) (found = found ?? new List<(Pt, double)>()).Add((new Pt(d.x, d.z), d.r + elbows));
            }
            return found;
        }

        /// <summary>Chi c'è entro `far` metri, da tenere d'occhio guardando avanti.</summary>
        internal void Near(Body me, Pt at, double far, List<Body> into)
        {
            into.Clear();
            foreach (var body in bodies)
            {
                if (!Other(body, me)) continue;
                double dx = body.discs[0].x - at.x, dz = body.discs[0].z - at.z, reach = far + (body is Wagon ? 5 : 0);
                if (dx * dx + dz * dz < reach * reach) into.Add(body);
            }
        }

        public bool Free(Body me, in Disc from, Pt to)
        {
            var step = M.Hypot(to.x - from.x, to.z - from.z);
            foreach (var body in bodies)
            {
                if (!Other(body, me)) continue;
                foreach (var d in body.discs)
                {
                    var dx = to.x - d.x;
                    var dz = to.z - d.z;
                    // Chi ha cominciato a passare di stretta misura finisce: fermarsi a ogni passo lascerebbe l'altro stretto per minuti.
                    var sum = me is Wagon slow && (me.stuck > 1.5 || slow.Idle > 6) && body is Person || me is Person q && (q.Jammed > 3 || q.Pent > 12) && body is Wagon w && (w.Parked || (w.Still || w.stuck > 5) && (q.Jammed > 8 || q.Pent > 16)) ? from.core + d.core + (me is Wagon c && c.Idle > 8 ? -0.1 : me is Person stretto && (stretto.Jammed > 20 || stretto.Pent > 28) ? -0.2 /* chiuso da tempo tra il carro e un muro: meglio che si strusci fuori piuttosto che restarci per giorni */ : 0.06) : from.r + d.r;
                    if (dx >= sum || dx <= -sum || dz >= sum || dz <= -sum) continue;
                    var far = M.Hypot(dx, dz);
                    if (far >= sum) continue;
                    var nearer = M.Hypot(from.x - d.x, from.z - d.z) - far;
                    if (nearer > (far < from.core + d.core ? 1e-6 : step * 0.45)) return false;
                }
            }
            return me.sweep.r > 0 || !Swept(me, from, to);
        }

        /// <summary>Un passo porterebbe sotto l'attrezzo di qualcuno? Chi ci si trova già può sempre uscirne.</summary>
        bool Swept(Body me, in Disc from, Pt to)
        {
            foreach (var body in bodies)
            {
                if (body.sweep.r <= 0 || !Other(body, me)) continue;
                var s = body.sweep;
                var far = M.Hypot(to.x - s.x, to.z - s.z);
                if (far < from.core + s.r && far < M.Hypot(from.x - s.x, from.z - s.z) - 1e-6) return true;
            }
            return false;
        }

        /// <summary>C'è qualcuno sotto l'attrezzo di `me`? Prima di colpire si aspetta che passi.</summary>
        public bool Crossed(Body me)
        {
            if (me.sweep.r <= 0) return false;
            foreach (var body in bodies)
                if (body.sweep.r <= 0 && Other(body, me))
                    foreach (var d in body.discs) if (M.Hypot(d.x - me.sweep.x, d.z - me.sweep.z) < d.core + me.sweep.r * 0.9) return true;
            return false;
        }

        /// <summary>Chi lavora proprio nell'unico passaggio smette un momento, così chi è rimasto preso può passare.</summary>
        internal void Hush(Person me)
        {
            foreach (var body in bodies) if (body is Person o && o != me && Other(o, null) && o.Busy && (M.Distance(o.At, me.At) < 1.4 || o.sweep.r > 0 && M.Hypot(o.sweep.x - me.x, o.sweep.z - me.z) < o.sweep.r + 0.5)) o.Rest(6); // anche chi sega o picchia lì accanto
        }
        /// <summary>Nessuno, nemmeno fermo, sta dove sta `me`?</summary>
        public bool Untouched(Body me)
        {
            foreach (var body in bodies) if (body != me && !body.hidden) foreach (var b in body.discs) foreach (var d in me.discs) if (M.Hypot(d.x - b.x, d.z - b.z) < d.r + b.r + 0.3) return false;
            return true;
        }
        /// <summary>Non c'è nessuno attorno a un punto?</summary>
        /// <summary>Qui non c'è nessuno a piedi, a parte chi chiede?</summary>
        internal bool Clear(Person me, Pt p, double room)
        {
            foreach (var body in bodies) if (body is Person o && o != me && Other(o, null) && M.Distance(o.At, p) < room) return false;
            return true;
        }
        public bool Vacant(Pt p, double room, Body but = null)
        {
            foreach (var body in bodies)
                if (Other(body, but)) foreach (var d in body.discs) if (M.Hypot(d.x - p.x, d.z - p.z) < room + d.r) return false;
            return true;
        }

        /// <summary>Da che parte deve spostarsi `me` per fare posto a chi insiste più di lui, e quanto insiste l'altro.</summary>
        public bool Pressed(Body me, in Disc at, out Pt away, out double by)
        {
            double ax = 0, az = 0;
            by = 0;
            foreach (var body in bodies)
            {
                if (body.push <= me.push || !Other(body, me)) continue;
                foreach (var d in body.discs)
                {
                    double dx = at.x - d.x, dz = at.z - d.z;
                    var far = Math.Max(M.Hypot(dx, dz), 1e-3);
                    if (far > at.r + d.r + 0.3) continue;
                    ax += dx / far; az += dz / far;
                    by = Math.Max(by, body.push);
                }
            }
            away = new Pt(ax, az);
            return by > 0;
        }

        /// <summary>Da che parte deve spostarsi chi sta fermo per fare posto: a chi gli è addosso, o a chi aspetta di passare.</summary>
        public bool Yield(Body me, in Disc at, out Pt away)
        {
            double ax = 0, az = 0;
            var any = false;
            foreach (var body in bodies)
            {
                if (!Other(body, me)) continue;
                var s = body.sweep;
                if (s.r > 0 && M.Hypot(at.x - s.x, at.z - s.z) < at.r + s.r)
                {
                    var far = Math.Max(M.Hypot(at.x - s.x, at.z - s.z), 1e-3);
                    any = true;
                    ax += (at.x - s.x) / far; az += (at.z - s.z) / far;
                }
                foreach (var d in body.discs)
                {
                    double dx = at.x - d.x, dz = at.z - d.z;
                    var far = Math.Max(M.Hypot(dx, dz), 1e-3);
                    if (far > at.r + d.r + (body.stuck > 0.5 ? 0.3 : 0)) continue;
                    any = true;
                    ax += dx / far; az += dz / far;
                }
            }
            away = new Pt(ax, az);
            return any;
        }
    }
}
