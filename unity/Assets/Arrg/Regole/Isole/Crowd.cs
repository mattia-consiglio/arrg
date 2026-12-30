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
    }

    /// <summary>Nessuno entra mai dentro qualcun altro: ogni passo si chiede prima qui. Ce n'è uno per isola, perché due porti vicini usano le stesse strade.</summary>
    public sealed class Crowd
    {
        readonly List<Body> bodies = new List<Body>();
        double now;

        public sealed class Queue { public readonly List<Body> line = new List<Body>(), busy = new List<Body>(); }
        readonly Dictionary<object, Queue> queues = new Dictionary<object, Queue>();

        public void Join(Body body) => bodies.Add(body);
        public void Leave(Body body)
        {
            bodies.Remove(body);
            foreach (var q in queues.Values) { q.line.Remove(body); q.busy.Remove(body); }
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
                if (free && ground.Dry(new Pt(x, z)) && ground.Dry(new Pt((x + p.x) / 2, (z + p.z) / 2))) return a;
            }
            return null;
        }

        /// <summary>Chi aspetta davanti a un magazzino, in ordine d'arrivo, e chi ci sta passando.</summary>
        public Queue At(object place)
        {
            if (!queues.TryGetValue(place, out var q)) queues[place] = q = new Queue();
            return q;
        }

        bool Awake(Body b) => Math.Abs(now - b.seen) < 0.5;
        /// <summary>Quanti si stanno muovendo adesso, prima di `until`: nessuno aspetta chi è rimasto fermo in un porto lontano.</summary>
        public int Awake(List<Body> list, Body until = null)
        {
            var n = 0;
            foreach (var b in list) { if (b == until) return n; if (Awake(b)) n++; }
            return until == null ? n : -1;
        }
        bool Other(Body b, Body me) => b != me && !b.hidden && Awake(b);

        /// <summary>Si può spostare un cerchio di `me` da dov'è a `to`? Ci si può sempre allontanare, e sfiorare di lato chi è già accanto.</summary>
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
                    var sum = from.r + d.r;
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

        /// <summary>Nessuno, nemmeno fermo, sta dove sta `me`?</summary>
        public bool Untouched(Body me)
        {
            foreach (var body in bodies) if (body != me && !body.hidden) foreach (var b in body.discs) foreach (var d in me.discs) if (M.Hypot(d.x - b.x, d.z - b.z) < d.r + b.r + 0.3) return false;
            return true;
        }
        /// <summary>Non c'è nessuno attorno a un punto?</summary>
        public bool Vacant(Pt p, double room)
        {
            foreach (var body in bodies)
                if (Other(body, null)) foreach (var d in body.discs) if (M.Hypot(d.x - p.x, d.z - p.z) < room + d.r) return false;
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
