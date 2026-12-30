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
        public const int Most = 5;
        /// <summary>Quanto posto occupa: distanza dalla bestia e mezza larghezza di ogni pezzo. L'ultimo è chi guida.</summary>
        static readonly (double behind, double core)[] train = { (-1.1, 0.35), (-0.35, 0.45), (0.45, 0.45), (1.4, 0.6), (2, 0.8), (2.9, 0.8), (Behind, 0.37) };
        public const double Behind = 4.45;

        public double x, z;
        /// <summary>Metri fatti dall'inizio, e quanto va al passo da 0 a 1.</summary>
        public double walked, gait;
        /// <summary>Cosa porta, quanti pezzi, e da quanti secondi è fermo. Negativo se è in viaggio.</summary>
        public Good load;
        public int count;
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
        readonly Land land;
        readonly Quarter a, b;
        readonly Course course;
        readonly double[] stops;
        readonly Crowd crowd;

        static Good GoodOf(Quarter q) => q.port.makes?.good ?? q.port.turns?.to ?? Good.Food;

        Wagon(Land land, Crowd crowd, Quarter a, Quarter b, Course course, double[] stops, double at, int seed)
        {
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
        public void Leave() => crowd.Leave(this);

        /// <summary>Un punto del convoglio: quanti metri dietro la bestia. Il carro ha la sua misura, la bestia cresce con la taglia.</summary>
        public Pt Spot(double behind) => course.At((at - behind + course.length) % course.length).at;

        void Trace()
        {
            var head = Spot(0);
            x = head.x; z = head.z;
            for (var i = 0; i < train.Length; i++)
            {
                var p = Spot(train[i].behind * size);
                discs[i] = new Disc(p.x, p.z, train[i].core + 0.05, train[i].core);
            }
        }

        /// <summary>La strada davanti è libera? Se c'è qualcuno la bestia si ferma e aspetta.</summary>
        bool Open(double far)
        {
            for (var i = 0; i < train.Length; i++) if (!crowd.Free(this, discs[i], Spot(train[i].behind * size - far))) return false;
            return true;
        }

        public void Update(double time, double dt, bool rest, List<Wagon> others)
        {
            // Tra porti di bandiere diverse non si commercia.
            if (!started)
            {
                // Chi cammina prende posto al primo passo: se il carretto si trova addosso a qualcuno comincia poco più avanti.
                started = true;
                for (var i = 0; i < 24 && !crowd.Untouched(this); i++) { at = (at + 1) % course.length; Trace(); }
                load = GoodOf(at < stops[0] ? a : b);
            }
            var closed = rest || a.port.owner != b.port.owner;
            double speed = 0, length = course.length;
            crowd.Mark(time, this);
            if (halted < 0)
            {
                var ahead = false;
                foreach (var o in others) if (o != this && o.course == course && (o.at - at + length) % length < Gap) ahead = true;
                double To(double s) { var g = (s - at + length) % length; return g > 0 ? g : length; }
                var next = To(stops[0]) < To(stops[1]) ? 0 : 1;
                var stop = To(stops[next]);
                if (!ahead) speed = Speed * Math.Min(1, 0.25 + stop / 3);
                if (Open(dt * speed)) stuck = 0;
                else { speed = 0; stuck += dt; }
                if (speed > 0 && stop <= dt * speed + 1e-3)
                {
                    at = stops[next];
                    halted = 0;
                    from = load;
                    to = GoodOf(next == 1 ? a : b);
                }
                else at = (at + dt * speed) % length;
            }
            else Serve(dt, closed);
            Trace();
            walked += dt * speed;
            gait += (speed / Speed - gait) * Math.Min(1, dt * 5);
        }

        /// <summary>Alla fermata: si scarica un pezzo per volta, poi si carica la merce del posto. Di notte si resta lì.</summary>
        void Serve(double dt, bool closed)
        {
            halted += dt;
            double unloaded = Rest + Most * Heave, loaded = unloaded + Most * Heave;
            var empty = halted >= unloaded;
            load = empty ? to : from;
            count = empty ? Math.Min(Most, (int)((halted - unloaded) / Heave)) : Math.Min(Most, Most - (int)Math.Floor((halted - Rest) / Heave));
            heaving = halted < Rest || halted >= loaded ? 0 : empty ? 1 : -1;
            heave = heaving == 0 ? 0 : (halted - Rest) % Heave;
            if (halted > loaded + Rest && !closed) { halted = -1; heaving = 0; }
        }

        /// <summary>I carretti di un'isola: uno o due per ogni strada tra due porti, o tra il paese e un magazzino lontano.</summary>
        public static List<Wagon> Of(Land land, Crowd crowd)
        {
            var all = new List<Wagon>();
            void Trip(Quarter a, Quarter b, List<Pt> path, int i)
            {
                if (new Course(path).length < Short) return;
                var (course, stops) = Circuit(land, path);
                var seed = a.port.id * 13 + i;
                for (var k = 0; k < (course.length / 2 > Long ? 2 : 1); k++) all.Add(new Wagon(land, crowd, a, b, course, stops, (0.2 + k * 0.5) * course.length % course.length, seed + k * 7));
            }
            var n = 0;
            foreach (var r in land.roads) Trip(r.a, r.b, r.a.depot == null || r.b.depot == null || r.a.depot == r.b.depot ? r.path : Between(r.path, r.a.depot.yard, r.b.depot.yard), n++);
            foreach (var q in land.quarters)
                if (q.depot != null && !land.roads.Exists(r => r.a == q || r.b == q)) Trip(q, q, land.walks.Path(q.At(18.6, 1), q.depot.yard), n++);
            return all;
        }

        /// <summary>Dalla porta di un magazzino all'altra, restando sulla strada. Se uno è lontano dalla via si va da un paese all'altro.</summary>
        static List<Pt> Between(List<Pt> path, Pt a, Pt b)
        {
            int Nearest(Pt p) { var best = 0; for (var i = 1; i < path.Count; i++) if (M.Distance(path[i], p) < M.Distance(path[best], p)) best = i; return best; }
            int i0 = Nearest(a), j0 = Nearest(b);
            if (i0 >= j0 || M.Distance(path[i0], a) > Aside || M.Distance(path[j0], b) > Aside) return path;
            var line = new List<Pt> { a };
            for (var i = i0 + 1; i < j0; i++) line.Add(path[i]);
            line.Add(b);
            return line;
        }

        /// <summary>Il giro di un carretto: va tenendo la destra, si gira in fondo con una curva larga e torna.</summary>
        static (Course course, double[] stops) Circuit(Land land, List<Pt> path)
        {
            var line = new Course(path);
            double from = Bend * 1.6, to = line.length - Bend * 1.6;
            Pt Side(double s, double side)
            {
                var (p, way) = line.At(s);
                return land.Skirt(new Pt(p.x - Math.Cos(way) * side, p.z + Math.Sin(way) * side), Room);
            }
            var steps = Math.Max(2, M.RoundInt((to - from) / 1.6));
            var there = new List<Pt>();
            var home = new List<Pt>();
            for (var i = 0; i <= steps; i++)
            {
                there.Add(Side(from + (to - from) * i / steps, Lane));
                home.Add(Side(to - (to - from) * i / steps, -Lane));
            }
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
            double Stop(double s)
            {
                for (var back = 0.0; back < Math.Min(16, far / 3); back += 0.5)
                {
                    var free = true;
                    foreach (var (behind, core) in train)
                    {
                        var p = course.At((s - back - behind * 1.1 + course.length) % course.length).at;
                        foreach (var d in doors) if (M.Distance(p, d) < core + 0.85) free = false;
                    }
                    if (free) return s - back;
                }
                return s;
            }
            return (course, new[] { Stop(far - 0.5), Stop(far + (course.length - 2 * far) / 2 + far - 0.5) });
        }
    }
}
