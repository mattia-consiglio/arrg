using System;
using System.Collections.Generic;
using System.Linq;
using static Arrg.Regole.Isole.Noise;

namespace Arrg.Regole.Isole
{
    /// <summary>Cosa si fa in un porto: decide edifici, attrezzi e movimenti di chi ci lavora.</summary>
    public enum Work { Cane, Grain, Cotton, Lumber, Spring, Mine, Craft, Lighthouse }

    /// <summary>Un magazzino: dove sta, dove guarda e lo spiazzo davanti alla porta.</summary>
    public sealed class Depot
    {
        public Pt spot, yard; public double yaw;
        /// <summary>Quello con la porta carraia: di notte i carretti stanno dentro.</summary>
        public bool wide;
        public string Model => wide ? "edifici/magazzino2" : "edifici/magazzino1";
        /// <summary>Un punto dell'edificio, in metri dal suo centro: di lato, e verso la facciata.</summary>
        public Pt At(double side, double ahead) => Land.Facing(spot, yaw, side, ahead);
        /// <summary>Da dove si misurano la porta della gente e la sua fila: come nel magazzino piccolo, dove la porta sta in mezzo.</summary>
        public Pt Face => wide ? At(-2.8, 1.4) : spot;
        /// <summary>L'asse della porta carraia, e fin dove il carretto sparisce.</summary>
        public const double Gate = 3.16, Sill = 3.6;
        /// <summary>Quanto è alto il pavimento sopra il terreno, rampa compresa.</summary>
        public double Rise(Pt p)
        {
            if (!wide) return M.Distance(p, spot) < 2.4 ? 0.22 : 0;
            double dx = p.x - spot.x, dz = p.z - spot.z, sin = Math.Sin(yaw), cos = Math.Cos(yaw), side = dx * cos - dz * sin, ahead = dx * sin + dz * cos;
            return Math.Abs(side) > 5.3 || ahead < -4 ? 0 : 0.27 * Math.Max(0, Math.Min(1, (5.51 - ahead) / 1.75));
        }
        /// <summary>Sotto l'edificio, rampa compresa: lì non spunta erba.</summary>
        public bool Covers(Pt p)
        {
            double dx = p.x - spot.x, dz = p.z - spot.z, sin = Math.Sin(yaw), cos = Math.Cos(yaw), side = dx * cos - dz * sin, ahead = dx * sin + dz * cos;
            return Math.Abs(side) < 5.9 && ahead > -4.4 && ahead < (wide ? 5.8 : 4.8);
        }
        /// <summary>Dentro le mura.</summary>
        public bool Within(Pt p)
        {
            double dx = p.x - spot.x, dz = p.z - spot.z, sin = Math.Sin(yaw), cos = Math.Cos(yaw), side = dx * cos - dz * sin, ahead = dx * sin + dz * cos;
            return wide ? Math.Abs(side) < 5.6 && Math.Abs(ahead) < 4.4 : Math.Abs(side) < 3 && Math.Abs(ahead) < 3;
        }
        /// <summary>Davanti alla porta carraia: lì non ci si ferma e non si fa la fila.</summary>
        public bool Apron(Pt p, double room = 0)
        {
            if (!wide) return false;
            double dx = p.x - spot.x, dz = p.z - spot.z, sin = Math.Sin(yaw), cos = Math.Cos(yaw), side = dx * cos - dz * sin, ahead = dx * sin + dz * cos;
            return Math.Abs(side - Gate) < 1.5 + room && ahead > 3 && ahead < 12;
        }
    }

    /// <summary>Un paese attorno al suo molo.</summary>
    public sealed class Quarter
    {
        public Port port;
        public Work work;
        /// <summary>Centro del terreno spianato dove si lavora.</summary>
        public Pt site;
        /// <summary>Dove guardano le botteghe.</summary>
        public double yaw;
        /// <summary>Quanto entra nell'isola lo scalo del cantiere: abbastanza da stare all'asciutto.</summary>
        public double slip = 5;
        /// <summary>L'edificio della seconda lavorazione. Null se il porto non può averla.</summary>
        public Annex annex;
        /// <summary>Dove si porta ciò che si produce. Due porti vicini ne hanno uno in comune.</summary>
        public Depot depot;
        internal double sin, cos;
        /// <summary>I posti delle case e della torre, scelti dove il terreno regge. Null con le regole di prima, che li hanno fissi.</summary>
        internal List<Home> homes;
        internal Pt? tower, mill;
        public Pt Mill => mill ?? At(Land.MillAt.inland, Land.MillAt.side);
        public Pt Tower => tower ?? At(6, 13);
        /// <summary>Coordinate dal molo: quanto si entra nell'isola e quanto ci si sposta di lato.</summary>
        public Pt At(double inland, double side) => new Pt(port.dock.x - sin * (inland + 9) + cos * side, port.dock.z - cos * (inland + 9) - sin * side);
    }
    public sealed class Annex
    {
        /// <summary>Che cosa vi si lavora adesso, e con che cosa è nato il porto. L'isola si dispone sempre sulla seconda: cambiare mestiere cambia la bottega, non il paese.</summary>
        public Good good, born; public Pt spot; public double inland, side; }
    public sealed class Road { public Quarter a, b; public List<Pt> path; }
    public struct Home { public Pt at; public double inland, side, yaw; public int seed; }

    /// <summary>Com'è il terreno in un punto: quota, sabbia, terra battuta e scogliera da 0 a 1, e quanto è dentro la costa (negativo in mare).</summary>
    public struct Surface { public double y, sand, soil, cliff, inland; }

    /// <summary>Un oggetto fermo sull'isola: quale modello, dove, girato di quanto.</summary>
    public sealed class Prop
    {
        /// <summary>Nome nel catalogo dei modelli. Null per le rocce, che scelgono da sole.</summary>
        public string model;
        public double x, y, z, yaw, scale = 1, tall = 1;
        /// <summary>Quanto terreno resta in ombra attorno, e quanto.</summary>
        public double shadeR, shadeK;
        /// <summary>Sulla mappa non si vede: si salta.</summary>
        public bool small;
        /// <summary>Raggio di ciò che ingombra ad altezza d'uomo. NaN: lo dice il modello. Negativo: non ingombra.</summary>
        public double trunk = double.NaN;
        /// <summary>Il porto a cui appartiene: cambia bandiera con lui.</summary>
        public Port port;
        /// <summary>Quale edificio è: serve a chi ci lavora.</summary>
        public PropKind kind;
        public Pt At => new Pt(x, z);
    }
    public enum PropKind { Plant, Rock, House, Pier, Tower, Slip, Depot, Work, Annex, Mill, Stump, Barrels, Crag }

    public struct Area { public double x0, x1, z0, z1; }
    /// <summary>Un campo da seminare. `Lift` è la quota del terreno rispetto al centro.</summary>
    public sealed class Plot
    {
        public Work kind;
        public Port port;
        public Pt middle;
        public double ground, yaw, seed;
        public Func<double, double, double> Lift;
        public Area area;
    }
    /// <summary>Una pianta di un campo, rispetto al centro.</summary>
    public struct Sown { public int row, variant; public double x, y, z, yaw, size, light; }

    /// <summary>La forma di un'isola e ciò che ci sta sopra. Ogni correzione alle isole si fa qui, e vale per tutte.</summary>
    public sealed class Land
    {
        /// <summary>Altezza delle colline, in metri.</summary>
        static readonly double[] height = { 3.2, 5.2, 20, 5.6 };
        /// <summary>In quanto spazio attorno ai paesi le colline arrivano alla loro altezza.</summary>
        static readonly double[] foothills = { 16, 24, 38, 20 };
        /// <summary>Alberi per metro quadrato, e quanto è probabile una costa di roccia.</summary>
        static readonly double[] trees = { 0.0075, 0.047, 0.019, 0.0075 };
        static readonly double[] cliffs = { 0.5, 0.56, 0.68, 0.7 };
        const double Beach = 4.5, PlotSide = 1.6, Landing = 5, Pool = 7, AnnexRoom = 6.5, Shared = 78, DepotRoom = 5.4, Patch = 12, Seaside = 3.5;
        /// <summary>Quota del ponte dei moli.</summary>
        public const double Deck = 1.2;
        public const double PierHalf = 1.62, PierLong = 17.8;
        /// <summary>Lo scalo del cantiere sta di lato al molo.</summary>
        public const double SlipSide = -19;
        /// <summary>Quanto spazio chiede una persona attorno a sé.</summary>
        public const double Elbows = 0.32;
        public const double FieldX = 7.2, FieldZ = 5.4, Furrow = 0.9;
        /// <summary>Da che parte soffia il vento, lo stesso per tutto il mondo.</summary>
        public const double WindX = 0.8643, WindZ = 0.5029;
        public static readonly double Downwind = Math.Atan2(WindX, WindZ);
        public static readonly (double inland, double side) MillAt = (20, -11);
        public static readonly (double inland, double side)[] FieldsAt = { (30, -13), (30, 5), (43, -4) };
        static readonly (double, double)[] annexes = { (29, 19), (29, -27), (22, 21), (42, 17), (44, -21), (50, 4), (20, -24) };
        /// <summary>Da dove guarda la camera, che non gira mai.</summary>
        internal const double Viewer = Math.PI / 4;

        sealed class Flat { public double x, z, r, y = double.NaN; public bool site; public Port port; public Quarter quarter; public Pt At => new Pt(x, z); }
        struct Lane { public Pt a, b; public double wide; public int way; }
        struct Field { public Pt middle; public double sin, cos; }
        struct Base { public Pt at; public double y; }
        struct Pad { public Pt at; public double r, y; }
        /// <summary>Il piano su cui poggia ogni edificio, con le regole nuove.</summary>
        readonly List<Pad> pads = new List<Pad>();
        /// <summary>Il fondo di una strada dei carri, un punto al metro, con la sua quota.</summary>
        struct Bed { public Pt at; public double y; public int road; }
        readonly Dictionary<(int, int), List<Bed>> beds = new Dictionary<(int, int), List<Bed>>();
        int graded;
        /// <summary>Mezza larghezza spianata, e quanto è lungo il raccordo con il terreno di fianco.</summary>
        const double Flatbed = 2.7, Verge = 4.5;
        /// <summary>Mezza larghezza della via dove si incrociano due carri.</summary>
        const double Cartway = 2.1;

        /// <summary>Spiana la strada lungo un percorso: niente gradini, salite dolci, e in piano da un lato all'altro.</summary>
        void Grade(List<Pt> path)
        {
            if (!Tidier || path.Count < 2) return;
            var course = new Course(path);
            var n = Math.Max(2, (int)Math.Ceiling(course.length));
            var at = new Pt[n + 1];
            var y = new double[n + 1];
            for (var i = 0; i <= n; i++) { at[i] = course.At(course.length * i / n).at; y[i] = Ground(at[i]); }
            double first = y[0], last = y[n];
            for (var turn = 0; turn < 3; turn++)
            {
                var soft = new double[n + 1];
                for (var i = 0; i <= n; i++)
                {
                    double sum = 0; var many = 0;
                    var reach = Math.Min(5, Math.Min(i, n - i));
                    for (var k = -reach; k <= reach; k++) { sum += y[i + k]; many++; }
                    soft[i] = sum / many;
                }
                y = soft;
            }
            // Dove sale troppo si taglia il dosso, mai si riempie.
            const double most = 0.17;
            for (var i = 1; i <= n; i++) y[i] = Math.Min(y[i], y[i - 1] + most);
            for (var i = n - 1; i >= 0; i--) y[i] = Math.Min(y[i], y[i + 1] + most);
            graded++;
            for (var i = 0; i <= n; i++)
            {
                var bed = new Bed { at = at[i], y = y[i], road = graded };
                const double far = Flatbed + Verge + 1;
                for (var cx = (int)Math.Floor((at[i].x - far) / Patch); cx <= (int)Math.Floor((at[i].x + far) / Patch); cx++)
                    for (var cz = (int)Math.Floor((at[i].z - far) / Patch); cz <= (int)Math.Floor((at[i].z + far) / Patch); cz++)
                    {
                        if (!beds.TryGetValue((cx, cz), out var list)) beds[(cx, cz)] = list = new List<Bed>();
                        list.Add(bed);
                    }
            }
        }
        /// <summary>Quanto è largo lo specchio d'acqua di una fonte, dal centro alla riva.</summary>
        public const double Pond = 5.2;
        /// <summary>Questo punto è nell'acqua di una fonte?</summary>
        /// <summary>Le botteghe aperte sui lati hanno un pavimento: lì l'erba non cresce, anche se non c'è niente contro cui sbattere.</summary>
        public bool Indoors(double x, double z)
        {
            foreach (var (prop, box) in floors.Value)
            {
                double dx = x - prop.x, dz = z - prop.z, sin = Math.Sin(prop.yaw), cos = Math.Cos(prop.yaw), side = (dx * cos - dz * sin) / prop.scale, ahead = (dx * sin + dz * cos) / prop.scale;
                if (side > box.x0 && side < box.x1 && ahead > box.z0 && ahead < box.z1) return true;
            }
            return false;
        }
        Lazy<List<(Prop, (double x0, double x1, double z0, double z1))>> floors => floorsKept ??= new Lazy<List<(Prop, (double, double, double, double))>>(() => props.Where(p => p.kind is PropKind.Work or PropKind.Annex && p.model != null && Obstacles.Plan(p.model)?.Length > 0).Select(p =>
        {
            var plan = Obstacles.Plan(p.model);
            return (p, (plan.Min(q => q.x), plan.Max(q => q.x), plan.Min(q => q.z), plan.Max(q => q.z)));
        }).ToList());
        Lazy<List<(Prop, (double x0, double x1, double z0, double z1))>> floorsKept;
        public bool InPond(Pt p, double room = 0) => pools.Exists(o => M.Distance(o.at, p) < Pond + room);
        /// <summary>Questo punto è sulla strada dei carri, o a meno di `room` metri dal suo mezzo?</summary>
        public bool OnRoad(Pt p, double room) => beds.TryGetValue(((int)Math.Floor(p.x / Patch), (int)Math.Floor(p.z / Patch)), out var near) && near.Exists(b => M.Distance(b.at, p) < room);
        /// <summary>A che altezza costruire accanto a una strada: quella del fondo più vicino, o del terreno se la strada è lontana.</summary>
        double Roadside(Pt spot, Pt yard)
        {
            double least = 11, y = Ground(spot);
            foreach (var list in beds.Values)
                foreach (var b in list)
                {
                    var d = M.Distance(b.at, yard);
                    if (d < least) { least = d; y = b.y; }
                }
            return y;
        }
        /// <summary>La quota dopo aver spianato le strade che passano di qui, nell'ordine in cui sono state fatte.</summary>
        double Levelled(double x, double z, double y, double flat = Flatbed, double verge = Verge)
        {
            if (graded == 0 || !beds.TryGetValue(((int)Math.Floor(x / Patch), (int)Math.Floor(z / Patch)), out var near)) return y;
            for (var i = 0; i < near.Count;)
            {
                var road = near[i].road;
                double least = double.PositiveInfinity, sum = 0, all = 0;
                for (; i < near.Count && near[i].road == road; i++)
                {
                    double dx = near[i].at.x - x, dz = near[i].at.z - z, d2 = dx * dx + dz * dz;
                    if (d2 < least) least = d2;
                    var w = 1 / (0.3 + d2); w *= w * w;
                    sum += near[i].y * w; all += w;
                }
                var d = Math.Sqrt(least);
                if (d < flat + verge) y = Mix(sum / all, y, Smooth(flat, flat + verge, d));
            }
            return y;
        }

        public readonly Island island;
        public readonly List<Quarter> quarters;
        public readonly List<Road> roads = new List<Road>();
        public readonly List<Depot> depots = new List<Depot>();
        /// <summary>Tra quali paesi va un carretto.</summary>
        internal List<(Quarter a, Quarter b, Course course)> carted;
        /// <summary>Qui passa un carretto? Chi aspetta fermo non ci si mette.</summary>
        internal bool OnTrack(Pt p, double room)
        {
            if (quarters.Exists(q => q.depot != null && q.depot.Apron(p, room - 1))) return true;
            if (carted != null) foreach (var t in carted) for (var s = 0.0; s < t.course.length; s += 0.7) if (M.Distance(t.course.At(s).at, p) < room) return true;
            return false;
        }
        /// <summary>Le strade tra i paesi.</summary>
        public readonly Trails trails;
        /// <summary>Le vie di chi va a piedi: girano attorno a ogni tronco e a ogni cassa.</summary>
        public readonly Trails walks;
        /// <summary>I vialetti del paese: girano attorno alle case e si uniscono dove possono.</summary>
        readonly Trails alleys;
        public readonly Obstacles obstacles;
        public readonly List<Prop> props = new List<Prop>();

        readonly List<Flat> flats = new List<Flat>();
        readonly List<Lane> lanes = new List<Lane>();
        readonly Dictionary<(int, int), List<Lane>> laneMap = new Dictionary<(int, int), List<Lane>>();
        readonly List<Circle> solids = new List<Circle>();
        readonly List<Field> fields = new List<Field>();
        /// <summary>Attorno ai laghetti il terreno è proprio in piano, così l'erba non copre l'acqua.</summary>
        readonly List<Base> pools = new List<Base>();
        /// <summary>Sotto le case la spiaggia si alza, così le fondamenta non restano per aria.</summary>
        readonly List<Base> bases = new List<Base>();
        readonly Island[] only;
        readonly int biome;

        public static bool IsField(Work work) => work <= Work.Cotton;
        public static Work WorkOf(Port port, Biome biome)
        {
            if (port.makes != null)
                switch (port.makes.good)
                {
                    case Good.Cane: return Work.Cane;
                    case Good.Grain: return Work.Grain;
                    case Good.Wood: return Work.Lumber;
                    case Good.Water: return Work.Spring;
                    case Good.Iron: case Good.Nugget: return Work.Mine;
                    case Good.Cotton: return Work.Cotton;
                }
            if (port.turns != null) return port.turns.to == Good.Flour ? Work.Lighthouse : Work.Craft;
            return biome == Biome.Rock ? Work.Lighthouse : Work.Craft;
        }

        static double Wrap(double a) => Math.Atan2(Math.Sin(a), Math.Cos(a));
        /// <summary>Le botteghe danno verso il molo, ma mai le spalle a chi guarda: altrimenti non si capirebbe cosa fanno.</summary>
        static double Showing(double heading) => Viewer + Math.Max(-0.85, Math.Min(0.85, Wrap(heading - Viewer)));
        /// <summary>Un punto davanti a un edificio girato di `yaw`: `dx` di lato, `dz` verso la facciata.</summary>
        public static Pt Facing(Pt p, double yaw, double dx, double dz) => new Pt(p.x + Math.Cos(yaw) * dx + Math.Sin(yaw) * dz, p.z - Math.Sin(yaw) * dx + Math.Cos(yaw) * dz);

        static double ToLane(in Lane lane, Pt p)
        {
            double dx = lane.b.x - lane.a.x, dz = lane.b.z - lane.a.z, long2 = dx * dx + dz * dz;
            var t = Clamp(((p.x - lane.a.x) * dx + (p.z - lane.a.z) * dz) / (long2 == 0 ? 1 : long2));
            return M.Hypot(p.x - lane.a.x - dx * t, p.z - lane.a.z - dz * t);
        }
        static bool InField(in Field f, Pt p)
        {
            double dx = p.x - f.middle.x, dz = p.z - f.middle.z;
            return Math.Abs(dx * f.cos - dz * f.sin) < FieldX + 1.1 && Math.Abs(dx * f.sin + dz * f.cos) < FieldZ + 1.1;
        }

        public Land(Island island, IEnumerable<Port> ports)
        {
            this.island = island;
            only = new[] { island };
            biome = (int)island.biome;
            trails = Tidier ? new Trails(OnFoot, 1.6, (a, b) => !Bars(a, b, 0.9)) : new Trails(OnFoot);
            alleys = new Trails(InTown, 0.8, (a, b) => !Bars(a, b, 0.5));
            obstacles = new Obstacles(Ground) { Fine = Facaded };
            walks = new Trails(Passage, 0.8, (a, b) => obstacles.Clear(a, b, Elbows) && !(Hedged && built && Cuts(a, b)));
            quarters = ports.Where(p => p.islandId == island.id).Select(MakeQuarter).ToList();
            foreach (var q in quarters) while (q.port.shipyard && q.slip < 18 && Ground(q.At(q.slip - 4, SlipSide)) < 0.5) q.slip++;
            if (Tidier) Arrange();
            else
            {
                if (Newer) foreach (var q in quarters) PlaceSite(q);
                foreach (var q in quarters) PlaceAnnex(q);
                if (Newer) foreach (var q in quarters) PlaceMill(q);
                if (Newer) foreach (var q in quarters) PlaceTower(q);
                if (Newer) foreach (var q in quarters) PlaceHomes(q);
            }
            foreach (var q in quarters) if (q.work == Work.Spring) pools.Add(new Base { at = q.site, y = Ground(q.site) });
            bases.AddRange(quarters.SelectMany(Homes).Select(h => new Base { at = h.at, y = Ground(h.at) }).ToList());
            if (Newer)
            {
                // Ogni edificio poggia su un suo piano: le quote si prendono tutte prima, così non dipendono dall'ordine.
                var all = quarters.SelectMany(q => Homes(q).Select(h => (h.at, 3.3)).Append((q.Tower, 3.0))
                    .Concat(IsField(q.work) || q.work == Work.Spring ? new (Pt, double)[0] : new[] { (q.site, q.work == Work.Lighthouse ? 4.2 : 8.2) })
                    .Concat(q.work == Work.Lighthouse ? new[] { (q.Mill, 4.0) } : new (Pt, double)[0])
                    .Concat(q.annex == null ? new (Pt, double)[0] : new[] { (q.annex.spot, 7.6) })).Select(b => new Pad { at = b.Item1, r = b.Item2, y = Ground(b.Item1) }).ToList();
                bases.Clear();
                // Con la pianta vera il piano è largo quanto l'edificio: i più larghi prima, così i piccoli non li intaccano.
                if (Tidier) all = bodies.Where(b => b.plan != Plan.Of("edifici/scalo1")).OrderByDescending(b => b.plan.reach).Select(b => new Pad { at = b.at, r = b.plan.reach + 0.3, y = Ground(b.at) }).ToList();
                pads.AddRange(all);
            }
            // I sentieri girano attorno agli edifici: prima si deve sapere dove stanno.
            if (Tidier) foreach (var q in quarters) Obstruct(q);
            foreach (var q in quarters) Pave(q);
            if (!Tidier) foreach (var q in quarters) Obstruct(q);
            Connect();
            if (Stowed) foreach (var q in quarters) if (q.port.step != null && q.port.native == null) Late(q);
            foreach (var q in quarters) Settle(q);
            foreach (var d in depots) Add(d.Model, d.spot, d.yaw, d.wide ? 5.6 : 4.8, 0.42, PropKind.Depot);
            PlantTrees();
            if (Facaded) props.RemoveAll(p => p.kind == PropKind.Plant && InPond(p.At));
            if (Hedged)
            {
                // Davanti a una porta di casa non cresce niente: chi esce ci finirebbe dentro.
                var sills = quarters.SelectMany(Homes).Select(h => { var plan = PlanOf(HouseModel(h.at, 0)); return (Facing(h.at, h.yaw, plan.off, plan.d / 2), Facing(h.at, h.yaw, plan.off, plan.d / 2 + 2.6)); }).ToList();
                props.RemoveAll(p => p.kind == PropKind.Plant && sills.Exists(s => ToLane(new Lane { a = s.Item1, b = s.Item2 }, p.At) < (double.IsNaN(p.trunk) ? 0.9 : p.trunk + 0.5)));
            }
            // Un masso nato prima di un sentiero non ci resta in mezzo.
            if (Hedged) props.RemoveAll(p => p.kind == PropKind.Rock && OnPath(p.At, p.trunk * p.scale));
            if (Hedged)
            {
                // Ai lati di un campo cammina chi lo miete: niente cespugli, ceppi o sassi in quella striscia.
                var strips = new List<Lane>();
                foreach (var f in quarters.SelectMany(Plots))
                {
                    double sin = Math.Sin(f.yaw), cos = Math.Cos(f.yaw);
                    Pt Out(double x, double z) => new Pt(f.middle.x + x * cos + z * sin, f.middle.z + z * cos - x * sin);
                    foreach (var x in new[] { f.area.x0 - 0.15, f.area.x1 + 0.15 }) strips.Add(new Lane { a = Out(x, f.area.z0), b = Out(x, f.area.z1 + 1.4) });
                }
                props.RemoveAll(p => p.kind is PropKind.Plant or PropKind.Stump or PropKind.Rock && strips.Exists(s => ToLane(s, p.At) < (double.IsNaN(p.trunk) ? 0.3 : p.trunk * p.scale) + 0.6));
            }
            foreach (var p in props) obstacles.Add(p);
            PlaceCrags();
            if (Tidier) foreach (var o in pools) obstacles.Add(new Prop { x = o.at.x, z = o.at.z, trunk = Pond });
            trails.Forget();
            built = true;
        }
        /// <summary>Finché l'isola nasce i campi non hanno ancora la loro forma.</summary>
        readonly bool built;

        // --- I blocchi di roccia lungo le scogliere ---

        /// <summary>Quanto dista un punto del terreno dal prossimo, da vicino: a ogni punto può toccare un blocco.</summary>
        public const double Grain = 0.8;
        /// <summary>I blocchi, con il punto del terreno da cui nascono.</summary>
        public readonly Dictionary<(int, int), Prop> crags = new Dictionary<(int, int), Prop>();
        static readonly bool careless = Environment.GetEnvironmentVariable("SCOGLIERE") == "prima";

        void PlaceCrags()
        {
            var far = (int)Math.Ceiling((island.radius + 4) / Grain);
            int ci = M.RoundInt(island.center.x / Grain), cj = M.RoundInt(island.center.z / Grain);
            for (var j = cj - far; j <= cj + far; j++)
                for (var i = ci - far; i <= ci + far; i++)
                {
                    double x = i * Grain, z = j * Grain;
                    if (Noise.Hash(x * 1.7 + 3, z * 2.3 + 1) >= 0.16 || Noise.Hash(x * 10, z * 10, 4) >= 0.3) continue;
                    var s = At(x, z);
                    if (s.cliff <= 0.45 || Math.Abs(s.inland) >= 1.6 || s.y > 0.6 && s.y < 12 && s.sand < 0.3 && s.soil < 0.3 && Bare(x, z, s) < 0.3) continue;
                    // Dove coprirebbe una strada, un campo o un edificio se ne prova uno più piccolo, e poi si lascia la roccia del terreno.
                    foreach (var less in new[] { 1, 0.75, 0.55 })
                        if (Crag(x, z, less) is Prop crag && (careless || Spare(crag))) { crags[(i, j)] = crag; break; }
                }
            if (Facaded) foreach (var c in crags.Values) obstacles.Add(c);
        }

        /// <summary>Quanta roccia si vede in un punto del terreno.</summary>
        double Bare(double x, double z, Surface s)
        {
            if (s.y < 0) return s.cliff;
            double dx = (At(x + Grain, z).y - At(x - Grain, z).y) / (2 * Grain), dz = (At(x, z + Grain).y - At(x, z - Grain).y) / (2 * Grain), ny = 1 / Math.Sqrt(dx * dx + dz * dz + 1);
            return Math.Max(s.cliff * Noise.Smooth(0.98, 0.8, ny), Noise.Smooth(0.86, 0.68, ny));
        }

        /// <summary>Una scogliera guarda il mare con la sua faccia di roccia e tiene il retro, che è piatto, dentro la terra. In cima arriva poco sopra il prato che ha dietro.</summary>
        Prop Crag(double x, double z, double less)
        {
            double Luck(int k) => Noise.Hash(x * 10, z * 10, k);
            double px = x + (Luck(1) - 0.5) * Grain, pz = z + (Luck(2) - 0.5) * Grain, size = Luck(5), scale = (0.55 + size * 0.5) * less;
            double inside = Coast(px, pz).inland, vx = Coast(px - 1.5, pz).inland - Coast(px + 1.5, pz).inland, vz = Coast(px, pz - 1.5).inland - Coast(px, pz + 1.5).inland, far = M.Hypot(vx, vz);
            if (far < 0.6) return null;
            (vx, vz) = (vx / far, vz / far);
            // Ai capi, dove la roccia lascia il posto alla spiaggia, un blocco sporgerebbe sulla sabbia.
            foreach (var side in new[] { -2.4, 2.4 }) if (At(px + vz * side * scale, pz - vx * side * scale).cliff < 0.3) return null;
            // Su una punta stretta si vedrebbe il retro piatto, e davanti alla sabbia resterebbe sospeso.
            var behind = At(px - vx * 4 * scale, pz - vz * 4 * scale);
            if (behind.inland < 2.6 * scale || behind.sand > 0.6) return null;
            var off = inside - scale * (0.7 + Luck(4) * 2);
            (px, pz) = (px + vx * off, pz + vz * off);
            var lawn = (At(px - vx * 3 * scale, pz - vz * 3 * scale).y + At(px - vx * scale, pz - vz * scale).y) / 2;
            return new Prop { model = "terreno/scogliera" + (1 + (int)(size * 3)), kind = PropKind.Crag, x = px, y = M.Clamp(lawn + 0.12 - 4.2 * scale, -2.2, -0.3), z = pz, yaw = Math.Atan2(vx, vz) + (Luck(3) - 0.5) * 0.5, scale = scale };
        }

        /// <summary>Quanto si tiene lontano un blocco da dove si cammina.</summary>
        const double CragRoom = 0.7;
        bool Spare(Prop crag)
        {
            foreach (var (i, j) in Obstacles.Spread(crag))
            {
                var p = new Pt(i * Obstacles.Cell, j * Obstacles.Cell);
                if (OnPath(p, CragRoom) || Barred(p, CragRoom)) return false;
                foreach (var f in fields) if (InField(f, p)) return false;
                foreach (var c in yards) if (M.Hypot(c.x - p.x, c.z - p.z) < c.r) return false;
            }
            return true;
        }

        Quarter MakeQuarter(Port port)
        {
            var q = new Quarter { port = port, work = WorkOf(port, island.biome), sin = Math.Sin(port.dockHeading), cos = Math.Cos(port.dockHeading), yaw = Showing(port.dockHeading) };
            q.site = q.work == Work.Lighthouse ? q.At(15, 0) : q.At(33, 0);
            var town = q.At(14, 0);
            flats.Add(new Flat { x = town.x, z = town.z, r = 11, port = port, quarter = q });
            flats.Add(new Flat { x = q.site.x, z = q.site.z, r = q.work == Work.Lighthouse ? 7 : IsField(q.work) ? 19 : 12, site = true, port = port, quarter = q });
            return q;
        }

        Good Born(Port port) => Stowed && port.native != null ? port.native.to : port.step.to;
        /// <summary>Le botteghe che potranno stare al posto della seconda lavorazione, per prima quella con cui il porto nasce.</summary>
        Good[] Crafts(Quarter q) => Stowed && q.port.native != null && q.port.crafts?.Length > 0 ? q.port.crafts.Select(c => c.to).Distinct().ToArray() : new[] { Born(q.port) };
        double Turn(Quarter q, Good good) => good == Good.Flour ? Downwind : q.yaw;

        /// <summary>Sceglie il posto della seconda lavorazione: all'asciutto e lontano dagli altri paesi.</summary>
        void PlaceAnnex(Quarter q)
        {
            if (q.port.step == null) return;
            double Room((double inland, double side) spot)
            {
                var p = q.At(spot.inland, spot.side);
                var worst = 0.0;
                foreach (var f in flats) if (f.port != q.port) worst = Math.Max(worst, f.r + AnnexRoom - M.Distance(f.At, p));
                // Anche lontano dalla propria bottega, dai propri campi e dalla propria strada.
                if (Newer)
                {
                    worst = Math.Max(worst, 17 - M.Distance(q.site, p));
                    worst = Math.Max(worst, AnnexRoom + 3 - ToLane(new Lane { a = q.At(3, 0.3), b = q.At(28, 1) }, p));
                    if (IsField(q.work)) foreach (var (inland, side) in FieldsAt) worst = Math.Max(worst, AnnexRoom + 8 - M.Distance(q.At(inland, side), p));
                    return Inside(p, AnnexRoom) - 2.5 - worst;
                }
                return Coast(p.x, p.z).inland - AnnexRoom - 1.5 - worst;
            }
            var best = annexes[0];
            var room = double.NegativeInfinity;
            foreach (var spot in Newer ? annexes.Concat(moreAnnexes) : annexes)
            {
                var r = Room(spot);
                if (r > room) { best = spot; room = r; }
                if (r > 0) break;
            }
            var at = q.At(best.Item1, best.Item2);
            q.annex = new Annex { good = q.port.step.to, born = Born(q.port), spot = at, inland = best.Item1, side = best.Item2 };
            flats.Add(new Flat { x = at.x, z = at.z, r = AnnexRoom, site = true, port = q.port, quarter = q });
        }

        // --- Regole 2: ogni edificio cerca un posto dove sta tutto all'asciutto, in piano e lontano dagli altri ---

        bool Newer => island.rules >= 2;

        // --- Regole 3: nessun sentiero passa sotto un edificio ---

        internal bool Tidier => island.rules >= 3;

        // --- Regole 4: gli ingressi guardano chi gioca, e nessun edificio ne copre un altro ---

        internal bool Facaded => island.rules >= 4;
        /// <summary>I campi lasciano libero dove si passa, e ci entra solo chi li coltiva.</summary>
        internal bool Hedged => island.rules >= 5;
        /// <summary>Le botti non stanno più dove si passa.</summary>
        internal bool Stowed => island.rules >= 6;

        /// <summary>Dove ammucchiare le botti accanto a una distilleria: fuori dalle vie, dagli edifici e dai piazzali. Null se non c'è posto.</summary>
        Pt? Heap(Quarter q)
        {
            foreach (var ahead in new[] { 5.0, 2.5, 0, 7.5, -2.5 })
                foreach (var side in new[] { 7.5, -7.5, 8.8, -8.8 })
                {
                    var p = Facing(q.site, q.yaw, side, ahead);
                    var y = Ground(p);
                    if (OnPath(p, 1.5) || OnRoad(p, 1.5) || bodies.Exists(b => b.Gap(p) < 1.6) || depots.Exists(d => d.Apron(p, 1.6)) || yards.Exists(c => M.Hypot(c.x - p.x, c.z - p.z) < c.r + 1.5) || Coast(p.x, p.z).inland < 3) continue;
                    var flat = true;
                    for (var k = 0; k < 8 && flat; k++) flat = Math.Abs(Ground(new Pt(p.x + Math.Sin(k * 0.7854) * 1.3, p.z + Math.Cos(k * 0.7854) * 1.3)) - y) < 0.35;
                    if (flat) return p;
                }
            return null;
        }

        /// <summary>Un sentiero che si allarga di `room` toccherebbe un edificio, qui?</summary>
        bool Barred(Pt p, double room)
        {
            foreach (var b in bodies) if (b.Gap(p) < room) return true;
            // Tra la strada e la fonte deve passare una persona, anche con un carretto fermo.
            if (Hedged && room >= 0.9 && (InPond(p, room + 0.7) || carried.Exists(c => M.Hypot(c.x - p.x, c.z - p.z) < c.r + room - 0.4))) return true;
            return false;
        }
        bool Bars(Pt a, Pt b, double room)
        {
            var n = Math.Max(1, (int)Math.Ceiling(M.Distance(a, b) / 0.4));
            for (var i = 0; i <= n; i++) if (Barred(new Pt(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n), room)) return true;
            return false;
        }
        Footing InTown(double x, double z)
        {
            var s = At(x, z);
            var p = new Pt(x, z);
            if (s.inland < 1.2 || Barred(p, 0.6)) return new Footing(s.y, 60);
            foreach (var f in fields) if (InField(f, p)) return new Footing(s.y, 45);
            return new Footing(s.y, s.soil > 0.4 ? 0.75 : 1.2 + s.sand * 0.3);
        }
        /// <summary>Gli edifici con la loro pianta vera, e gli spazi da lasciare liberi: davanti alle porte e dove si lavora.</summary>
        readonly List<Block> bodies = new List<Block>();
        readonly List<Circle> yards = new List<Circle>();

        /// <summary>La via verso il magazzino: tre persone cariche una di fianco all'altra.</summary>
        const double Broad = 2.3;
        IEnumerable<Lane> StreetOf(Quarter q)
        {
            yield return new Lane { a = q.At(-8, 0), b = q.At(3, 0.3), wide = 2 };
            yield return new Lane { a = q.At(3, 0.3), b = q.At(13, 1), wide = 1.5 };
            if (q.work != Work.Lighthouse) yield return new Lane { a = q.At(13, 1), b = q.At(19.5, 1), wide = Tidier ? Broad : 1.4 };
        }

        /// <summary>Un edificio sta bene qui: tutto all'asciutto, staccato di `gap` dagli altri, fuori da vie, campi e cortili, e con il suo cortile libero.</summary>
        bool Fits(Block b, Circle yard, double gap, double dry = 2)
        {
            if (Coast(b.at.x, b.at.z).inland < dry || Coast(yard.x, yard.z).inland < (Hedged && !lowland ? Swash : 1.4)) return false;
            foreach (var o in bodies) if (o.Gap(new Pt(yard.x, yard.z)) < yard.r) return false;
            var near = bodies.Where(o => M.Distance(o.at, b.at) < o.plan.reach + b.plan.reach + gap).ToList();
            var open = yards.Where(c => M.Hypot(c.x - b.at.x, c.z - b.at.z) < c.r + b.plan.reach).ToList();
            var paths = lanes.Concat(quarters.SelectMany(StreetOf)).Where(l => ToLane(l, b.at) < b.plan.reach + l.wide + 1).ToList();
            var sown = fields.Where(f => M.Distance(f.middle, b.at) < b.plan.reach + 11).ToList();
            if (Stowed && bodies.Exists(o => Mill.Sweeps(o, b) || Mill.Sweeps(b, o))) return false;
            foreach (var cell in b.plan.cells)
            {
                var p = b.World(cell);
                foreach (var o in near) if (o.Gap(p) < gap) return false;
                foreach (var c in open) if (M.Hypot(c.x - p.x, c.z - p.z) < c.r) return false;
                foreach (var l in paths) if (ToLane(l, p) < (l.wide == Cartway ? Cartway : l.wide * 0.6 + 0.6)) return false;
                foreach (var f in sown) if (InField(f, p)) return false;
            }
            for (var i = 0; i < b.plan.cells.Length; i += 5) { var p = b.World(b.plan.cells[i]); if (Coast(p.x, p.z).inland < dry) return false; }
            // Una pozza piccola può stare tra un punto e l'altro: nelle isole nuove si guardano tutti.
            if (Hedged) foreach (var cell in b.plan.cells) { var p = b.World(cell); if (Coast(p.x, p.z).inland < Math.Min(dry, 1)) return false; }
            return !Facaded || Shows(b);
        }

        /// <summary>Messo qui si vede il suo ingresso, e si vedono ancora quelli degli altri?</summary>
        bool Shows(Block b)
        {
            double High(Block o) => At(o.at.x, o.at.z).y;
            var y = High(b);
            var mine = 0;
            foreach (var o in bodies)
            {
                if (M.Distance(o.at, b.at) > 40) continue;
                var over = High(o) - y;
                mine |= Sight.Veil(b, o, over + 0.6);
                if (Sight.Lost(mine)) return false;
                var his = Sight.Veil(o, b, 0.6 - over);
                if (his == 0) continue;
                foreach (var other in bodies) if (other != o && M.Distance(other.at, o.at) < 40) his |= Sight.Veil(o, other, High(other) - High(o) + 0.6);
                if (Sight.Lost(his)) return false;
            }
            return true;
        }

        /// <summary>Una lavorazione imparata da un porto nato senza: la bottega trova posto dove ne è rimasto, e il resto del paese non si muove.</summary>
        void Late(Quarter q)
        {
            var good = q.port.step.to;
            var yaw = Turn(q, good);
            foreach (var gap in new[] { 2.4, 1.2 })
                foreach (var spot in annexes.Concat(moreAnnexes).Concat(Around((30, 0), 60)))
                {
                    if (spot.Item1 < 8) continue;
                    var b = new Block(CraftOf(good), q.At(spot.Item1, spot.Item2), yaw);
                    var yard = new Circle(Facing(b.at, yaw, 0, b.plan.front + 2.6), 2.6);
                    if (!Fits(b, yard, gap) || b.plan.cells.Any(c => OnRoad(b.World(c), 1.2)) || quarters.Exists(o => o != q && M.Distance(o.At(18, 0), b.at) < M.Distance(q.At(18, 0), b.at))) continue;
                    var y = Ground(b.at);
                    if (b.plan.cells.Any(c => Math.Abs(Ground(b.World(c)) - y) > 1.2)) continue;
                    q.annex = new Annex { good = good, born = good, spot = b.at, inland = spot.Item1, side = spot.Item2 };
                    flats.Add(new Flat { x = b.at.x, z = b.at.z, r = AnnexRoom, site = true, port = q.port, quarter = q });
                    pads.Add(new Pad { at = b.at, r = b.plan.reach + 0.3, y = y });
                    Put(b, yard);
                    solids.Add(new Circle(b.at, 5));
                    alleys.Forget();
                    Alley(Facing(b.at, yaw, 0, b.plan.front + 1.6), q.At(18.6, 1), 0.9);
                    AddLane(b.at, Facing(b.at, yaw, 0, 5), 3.4);
                    return;
                }
        }

        /// <summary>Il posto tenuto da parte per il magazzino.</summary>
        Block berth;
        /// <summary>Non c'è posto all'asciutto per il magazzino: ci si accontenta di uno spiazzo dove l'onda più grossa può arrivare.</summary>
        bool lowland;
        /// <summary>Dove si porta roba a mano avanti e indietro: le strade dei carretti girano al largo.</summary>
        readonly List<Circle> carried = new List<Circle>();
        void Put(Block b, Circle yard)
        {
            bodies.Add(b); yards.Add(yard);
            // In fonderia si passa anche di fianco, per portare via i lingotti.
            if (Hedged && b.model == "edifici/fonderia1") { var side = new Circle(Facing(b.at, b.yaw, 5.9, 5.6), 1.7); yards.Add(side); carried.Add(side); }
        }

        /// <summary>Dal posto preferito in fuori, a cerchi.</summary>
        static IEnumerable<(double inland, double side)> Around((double inland, double side) first, double far)
        {
            yield return first;
            for (var r = 3.0; r <= far; r += 3)
            {
                var n = (int)Math.Ceiling(r * 2);
                for (var i = 0; i < n; i++) yield return (first.inland + Math.Cos(i * M.TAU / n) * r, first.side + Math.Sin(i * M.TAU / n) * r);
            }
        }

        static string SiteModel(Quarter q) => q.work == Work.Lighthouse ? "edifici/faro1" : q.work == Work.Lumber ? "edifici/legname1" : q.work == Work.Spring ? "edifici/fonte1"
            : q.work == Work.Mine ? q.port.makes?.good == Good.Nugget ? "edifici/miniera_oro1" : "edifici/miniera1" : CraftOf(q.port.turns?.to ?? Good.Cannon);

        /// <summary>Ogni edificio cerca il posto libero più vicino a quello preferito. Si comincia da quelli che contano di più: di case, alla peggio, ce n'è qualcuna in meno.</summary>
        void Arrange()
        {
            Circle Ahead(Block b, double yaw, double r) => new Circle(Facing(b.at, yaw, 0, b.plan.front + r), r);
            foreach (var q in quarters) if (IsField(q.work)) foreach (var (inland, side) in FieldsAt) fields.Add(new Field { middle = q.At(inland, side), sin = q.sin, cos = q.cos });
            foreach (var q in quarters)
            {
                if (IsField(q.work)) continue;
                var (model, yaw) = (SiteModel(q), q.work == Work.Lighthouse ? q.port.dockHeading : q.yaw);
                if (model == "edifici/mulino1") yaw = Downwind;
                foreach (var (inland, side) in q.work == Work.Lighthouse ? new[] { (15.0, 0.0) } : Around((33, 0), 30))
                {
                    var b = new Block(model, q.At(inland, side), yaw);
                    var yard = Ahead(b, yaw, q.work == Work.Lighthouse ? 1 : 3);
                    if (q.work != Work.Lighthouse && (inland < 24 || !Fits(b, yard, 3))) continue;
                    q.site = b.at;
                    var flat = flats.Find(f => f.quarter == q && f.site);
                    (flat.x, flat.z) = (b.at.x, b.at.z);
                    break;
                }
                var body = new Block(model, q.site, yaw);
                Put(body, Ahead(body, yaw, q.work == Work.Lighthouse ? 1 : 3));
            }
            foreach (var q in quarters) if (q.port.shipyard) { var b = new Block("edifici/scalo1", q.At(q.slip, SlipSide), q.port.dockHeading); Put(b, new Circle(q.At(q.slip + 8, SlipSide), 1.5)); }
            foreach (var q in quarters)
            {
                if (q.port.step == null || Stowed && q.port.native == null) continue;
                var crafts = Crafts(q);
                (double inland, double side) best = annexes[0];
                var second = false;
                foreach (var spot in annexes.Concat(moreAnnexes).Concat(Around((30, 0), 60)))
                {
                    if (spot.Item1 < 8) continue;
                    var at = q.At(spot.Item1, spot.Item2);
                    // Dalle regole 6 il posto va bene per ogni bottega che si potrà scegliere.
                    if (!Array.TrueForAll(crafts, c => { var b = new Block(CraftOf(c), at, Turn(q, c)); return Fits(b, Ahead(b, Turn(q, c), 2.6), 2.4); })) continue;
                    // Chi porta il grano e ritira la farina sta davanti: lì l'onda non deve arrivare. Se non c'è di meglio, il primo posto dove ci sta.
                    if (Hedged && new[] { -1.0, 1.1, 2.5 }.Any(s => { var p = Facing(at, Turn(q, crafts[0]), s, 6.4); return Coast(p.x, p.z).inland < Swash + 0.8; }))
                    {
                        if (!second) best = spot;
                        second = true;
                        continue;
                    }
                    best = spot;
                    break;
                }
                q.annex = new Annex { good = q.port.step.to, born = Born(q.port), spot = q.At(best.inland, best.side), inland = best.inland, side = best.side };
                flats.Add(new Flat { x = q.annex.spot.x, z = q.annex.spot.z, r = AnnexRoom, site = true, port = q.port, quarter = q });
                foreach (var c in crafts) { var body = new Block(CraftOf(c), q.annex.spot, Turn(q, c)); Put(body, Ahead(body, Turn(q, c), 2.6)); }
            }
            // Su un'isoletta con un porto solo il magazzino prende posto prima del resto: è il più grande, dopo non ci starebbe.
            if (Hedged && quarters.Count == 1)
            {
                var q = quarters[0];
                // Prima dove l'onda non arriva; se l'isola è tutta bassa, dove capita.
                foreach (var dry in new[] { true, false })
                foreach (var (inland, side) in Around((20, 14), 60))
                {
                    if (inland < 9 || berth != null) continue;
                    lowland = !dry;
                    var b = new[] { 0, 0.4, -0.4, 0.8, -0.8 }.Select(more => new Block("edifici/magazzino1", q.At(inland, side), Showing(q.port.dockHeading + more)))
                        .FirstOrDefault(o => !(dry && Splashed(o.at, o.yaw)) && Fits(o, new Circle(Facing(o.at, o.yaw, 0, 6.2), 1.8), 1.6));
                    if (b == null) continue;
                    Put(b, new Circle(Facing(b.at, b.yaw, 0, 6.2), 1.8));
                    berth = b;
                    break;
                }
                lowland = false;
            }
            foreach (var q in quarters)
            {
                if (q.work != Work.Lighthouse) continue;
                // La gente del mulino sta davanti alla porta: prima si cerca dove l'onda non arriva.
                foreach (var dry in Hedged ? new[] { true, false } : new[] { false })
                foreach (var (inland, side) in Around((MillAt.inland, MillAt.side), 40))
                {
                    if (q.mill != null) break;
                    var b = new Block("edifici/mulino1", q.At(inland, side), Downwind);
                    if (inland < 8 || !Fits(b, Ahead(b, Downwind, 1.2), 2)) continue;
                    if (dry && new[] { -1.2, 1.2 }.Any(s => { var p = Facing(b.at, Downwind, s, 4.8); return Coast(p.x, p.z).inland < Swash + 0.6; })) continue;
                    q.mill = b.at;
                    break;
                }
                Put(new Block("edifici/mulino1", q.Mill, Downwind), new Circle(Facing(q.Mill, Downwind, 0, 3.6), 1.2));
            }
            foreach (var q in quarters)
            {
                foreach (var (inland, side) in Around((6, 13), 40))
                {
                    var b = new Block("edifici/torre1", q.At(inland, side), q.port.dockHeading);
                    if (inland < 5 || !Fits(b, new Circle(b.at, 0), 1.8)) continue;
                    q.tower = b.at;
                    break;
                }
                Put(new Block("edifici/torre1", q.Tower, q.port.dockHeading), new Circle(q.Tower, 0));
            }
            // Una casa per paese a giro, così nessuno resta senza.
            foreach (var q in quarters) q.homes = new List<Home>();
            var spots = quarters.ToDictionary(q => q, q => new Queue<(double, double)>(homesAt.Concat(moreHomes).Concat(Facaded ? Around((20, 0), 36).Skip(1).Where(s => s.inland > 6) : new (double, double)[0])));
            for (var more = true; more;)
            {
                more = false;
                foreach (var q in quarters)
                {
                    if (q.homes.Count == (q.work == Work.Lighthouse ? 2 : q.port.shipyard ? 6 : 7)) continue;
                    while (spots[q].Count > 0)
                    {
                        var (inland, side) = spots[q].Dequeue();
                        var h = HomeAt(q, q.homes.Count, inland, side);
                        // Verso la strada quanto si può, ma con la porta in vista.
                        if (Facaded) h.yaw = Showing(h.yaw);
                        var b = new Block("edifici/casa", h.at, h.yaw);
                        var yard = Ahead(b, h.yaw, 1.1);
                        if (!Fits(b, yard, 1.7, 1.8)) continue;
                        Put(b, yard);
                        q.homes.Add(h);
                        more = true;
                        break;
                    }
                }
            }
        }
        int ways;
        void AddWay(List<Pt> path, double wide)
        {
            ways++;
            for (var i = 1; i < path.Count; i++) AddLane(path[i - 1], path[i], wide, ways);
        }
        /// <summary>Un vialetto fino a un punto della via del paese.</summary>
        void Alley(Pt from, Pt to, double wide) { AddWay(alleys.Path(from, to), wide); alleys.Forget(); }
        /// <summary>Le vie intere, dal primo all'ultimo punto.</summary>
        public IEnumerable<(List<Pt> path, double wide)> Ways => lanes.GroupBy(l => l.way).Select(g => (g.Select(l => l.a).Append(g.Last().b).ToList(), g.First().wide));

        /// <summary>Quanto è dentro la costa il punto più esposto di un cerchio.</summary>
        double Inside(Pt p, double r)
        {
            var least = Coast(p.x, p.z).inland;
            for (var i = 0; i < 8; i++) least = Math.Min(least, Coast(p.x + Math.Sin(i * Math.PI / 4) * r, p.z + Math.Cos(i * Math.PI / 4) * r).inland);
            return least;
        }

        /// <summary>Il posto di lavoro si sposta se finirebbe in mare o addosso a un altro paese.</summary>
        void PlaceSite(Quarter q)
        {
            if (q.work == Work.Lighthouse || IsField(q.work)) return;
            var flat = flats.Find(f => f.quarter == q && f.site);
            double Room(Pt p)
            {
                var worst = Math.Min(0, Inside(p, 8) - 2.5);
                foreach (var f in flats) if (f.quarter != q) worst = Math.Min(worst, M.Distance(f.At, p) - f.r - 10);
                return worst;
            }
            var best = q.site;
            var most = Room(best);
            foreach (var inland in new[] { 33, 30, 37, 42, 47 })
                foreach (var side in new[] { 0, 6, -6, 12, -12 })
                {
                    if (most >= 0) break;
                    var p = q.At(inland, side);
                    var r = Room(p) - Math.Abs(side) * 0.02;
                    if (r > most) { best = p; most = r; }
                }
            q.site = best;
            flat.x = best.x; flat.z = best.z;
        }

        /// <summary>Quanto manca, o avanza, perché un edificio largo `r` stia qui senza toccare gli altri.</summary>
        double Clear(Pt p, double r, Quarter mine)
        {
            var least = Inside(p, r) - 2;
            foreach (var q in quarters)
            {
                least = Math.Min(least, M.Distance(p, q.port.dock) - 9 - r);
                if (!IsField(q.work)) least = Math.Min(least, q.work == Work.Lighthouse ? M.Distance(p, q.site) - r - 4 : q.work == Work.Mine ? M.Distance(p, Facing(q.site, q.yaw, 0, -2)) - r - 12 : Math.Min(M.Distance(p, q.site), M.Distance(p, Facing(q.site, q.yaw, -1, 4))) - r - 7.6);
                else foreach (var (inland, side) in FieldsAt) if (q != mine) least = Math.Min(least, M.Distance(p, q.At(inland, side)) - r - 7);
                if (q.work == Work.Lighthouse) least = Math.Min(least, M.Distance(p, q.Mill) - r - 3.6);
                if (q.annex != null) least = Math.Min(least, Math.Min(M.Distance(p, q.annex.spot), M.Distance(p, Facing(q.annex.spot, q.yaw, -1, 4))) - r - 7);
                if (q.port.shipyard) least = Math.Min(least, M.Distance(p, q.At(q.slip, SlipSide)) - r - 6);
                if (q.tower is Pt t) least = Math.Min(least, M.Distance(p, t) - r - 2.8);
                if (q.homes != null) foreach (var h in q.homes) least = Math.Min(least, M.Distance(p, h.at) - r - 3.2);
                // La strada del paese resta libera.
                least = Math.Min(least, ToLane(new Lane { a = q.At(3, 0.3), b = q.At(28, 1) }, p) - r - 1.8);
            }
            return least;
        }

        /// <summary>Il mulino accanto al faro, dove sta tutto a terra.</summary>
        void PlaceMill(Quarter q)
        {
            if (q.work != Work.Lighthouse) return;
            double Room(Pt p)
            {
                var least = Math.Min(Inside(p, 3.8) - 2, Math.Min(M.Distance(p, q.site) - 8, ToLane(new Lane { a = q.At(3, 0.3), b = q.At(28, 1) }, p) - 5.4));
                foreach (var f in flats) if (f.quarter != q) least = Math.Min(least, M.Distance(f.At, p) - f.r - 4);
                return least;
            }
            var best = q.Mill;
            var most = Room(best);
            foreach (var (inland, side) in new[] { (20.0, 11.0), (24.0, -10.0), (24.0, 10.0), (28.0, -9.0), (28.0, 9.0), (32.0, 0.0), (36.0, 8.0), (36.0, -8.0), (16.0, 13.0), (16.0, -13.0), (12.0, 11.0), (12.0, -11.0) })
            {
                if (most >= 0) break;
                var p = q.At(inland, side);
                var room = Room(p);
                if (room > most) { best = p; most = room; }
            }
            q.mill = best;
        }

        void PlaceTower(Quarter q)
        {
            Pt? best = null;
            var most = double.NegativeInfinity;
            foreach (var (inland, side) in new[] { (6.0, 13.0), (9.0, 15.0), (8.0, -13.0), (12.0, 17.0), (15.0, 19.0), (12.0, -17.0), (20.0, 17.0), (20.0, -18.0), (26.0, 14.0), (27.0, -15.0), (34.0, 15.0), (34.0, -16.0), (9.0, 7.0), (9.0, -8.0) })
            {
                var p = q.At(inland, side);
                var room = Clear(p, 2.4, q);
                if (room > most) { best = p; most = room; }
                if (room >= 0) break;
            }
            q.tower = best;
        }

        /// <summary>Le case ai loro posti di sempre se il terreno regge; altrimenti in altri lì attorno, o qualcuna in meno.</summary>
        void PlaceHomes(Quarter q)
        {
            q.homes = new List<Home>();
            var wanted = q.work == Work.Lighthouse ? 2 : q.port.shipyard ? 6 : 7;
            var field = IsField(q.work);
            foreach (var (inland, side) in homesAt.Take(wanted).Concat(moreHomes))
            {
                if (q.homes.Count == wanted) break;
                // Dove si semina non si costruisce.
                if (field && inland > 22) continue;
                var at = q.At(inland, side);
                if (Clear(at, 2.9, q) < 0) continue;
                var home = HomeAt(q, q.homes.Count, inland, side);
                // La porta deve restare libera, di chiunque sia il porto.
                if (Clear(DoorOf(home, Owner.Player, 1.3), 0.1, q) < -1 || Clear(DoorOf(home, Owner.Enemy, 1.3), 0.1, q) < -1) continue;
                q.homes.Add(home);
            }
        }
        static readonly (double, double)[] moreAnnexes = Enumerable.Range(0, 6).SelectMany(i => Enumerable.Range(0, 8).Select(j => (16.0 + i * 8, (j % 2 == 0 ? 1.0 : -1.0) * (13 + j / 2 * 7)))).ToArray();
        static readonly (double inland, double side)[] moreHomes = { (21.8, -15), (21.8, 15), (15.4, 15), (9, -15), (28, -8.5), (28, 9), (28, 16), (28, -16), (12, 8), (12, -8), (18.6, 8), (18.6, -8), (34, 12), (34, -12), (24.8, 8), (24.8, -8) };
        Home HomeAt(Quarter q, int i, double inland, double side) => new Home { at = q.At(inland, side), inland = inland, side = side, seed = q.port.id * 5 + i, yaw = q.port.dockHeading - Math.Sign(side) * Math.PI / 2 + (Hash(q.port.id, i) - 0.5) * 0.3 };

        static readonly (double inland, double side)[] homesAt = { (9, -8), (9, 7), (15.4, -9), (15.4, 8), (21.8, -8), (21.8, 8), (15.4, -17) };
        /// <summary>Le case, con la porta verso la strada che va dal molo al posto di lavoro.</summary>
        public IEnumerable<Home> Homes(Quarter q)
        {
            if (q.homes != null) { foreach (var h in q.homes) yield return h; yield break; }
            var n = q.work == Work.Lighthouse ? 2 : q.port.shipyard ? 6 : 7;
            for (var i = 0; i < n; i++)
            {
                var (inland, side) = homesAt[i];
                yield return new Home { at = q.At(inland, side), inland = inland, side = side, seed = q.port.id * 5 + i, yaw = q.port.dockHeading - Math.Sign(side) * Math.PI / 2 + (Hash(q.port.id, i) - 0.5) * 0.3 };
            }
        }

        /// <summary>Quale modello ha una casa: uno di tre, o di due se è dei nemici.</summary>
        public static string HouseModel(Pt at, Owner owner)
        {
            var luck = Hash(M.Round(at.x * 3), M.Round(at.z * 3));
            return owner == Owner.Enemy ? "edifici/casa_nemica" + (luck < 0.5 ? 1 : 2) : "edifici/casa" + (1 + (int)(luck * 3));
        }
        /// <summary>Le misure di una casa, le stesse con cui l'ha costruita Blender: larga, profonda e quanto la porta sta di lato.</summary>
        public static (double w, double d, double off) PlanOf(string house)
        {
            int k = house == "edifici/casa1" ? 3 : house == "edifici/casa2" ? 2 : house == "edifici/casa3" ? 1 : house == "edifici/casa_nemica1" ? 5 : 7;
            double Part(int a) { var v = Math.Abs(Math.Sin(k * 12.9898 + a * 78.233) * 43758.5453); return v - Math.Floor(v); }
            return (3.9 + Part(1) * 0.7, 3.3 + Part(2) * 0.5, k % 2 == 1 ? -0.8 : 0.8);
        }

        /// <summary>Un punto davanti alla porta di una casa, a `ahead` metri dalla facciata.</summary>
        public static Pt DoorOf(Home h, Owner owner, double ahead)
        {
            var plan = PlanOf(HouseModel(h.at, owner));
            return Facing(h.at, h.yaw, plan.off, plan.d / 2 + ahead);
        }

        void AddLane(Pt a, Pt b, double wide, int way = 0)
        {
            var lane = new Lane { a = a, b = b, wide = wide, way = way > 0 ? way : ++ways };
            lanes.Add(lane);
            var reach = wide + 1.7;
            for (var i = (int)Math.Floor((Math.Min(a.x, b.x) - reach) / Patch); i <= Math.Floor((Math.Max(a.x, b.x) + reach) / Patch); i++)
                for (var j = (int)Math.Floor((Math.Min(a.z, b.z) - reach) / Patch); j <= Math.Floor((Math.Max(a.z, b.z) + reach) / Patch); j++)
                {
                    if (!laneMap.TryGetValue((i, j), out var list)) laneMap[(i, j)] = list = new List<Lane>();
                    list.Add(lane);
                }
        }

        /// <summary>I sentieri: la strada, un vialetto per ogni casa e lo spiazzo del lavoro.</summary>
        void Pave(Quarter q)
        {
            var field = IsField(q.work);
            AddLane(q.At(3, 0.3), q.At(13, 1), 1.5);
            if (Tidier)
            {
                if (q.work != Work.Lighthouse) AddLane(q.At(13, 1), q.At(18.6, 1), Broad);
                if (!field && q.work != Work.Lighthouse)
                {
                    var front = Plan.Of(SiteModel(q)).front;
                    var yaw = SiteModel(q) == "edifici/mulino1" ? Downwind : q.yaw;
                    Alley(Facing(q.site, yaw, 0, front + 1.8), q.At(18.6, 1), 1.2);
                    if (q.work != Work.Spring) AddLane(q.site, Facing(q.site, yaw, 0, Math.Max(6, front + 1.5)), 5);
                }
            }
            else AddLane(q.At(13, 1), q.work == Work.Lighthouse ? q.At(12.5, 0) : field ? q.At(24, 1) : q.At(28, 1), 1.4);
            if (field)
            {
                if (Tidier) AddLane(q.At(18.6, 1), q.At(24, 1), 1.4);
                AddLane(q.At(24, 1), q.At(27, -4), 1);
                AddLane(q.At(27, -4), q.At(37, -4), 0.9);
            }
            else if (!Tidier && q.work != Work.Lighthouse && q.work != Work.Spring)
            {
                AddLane(q.site, q.At(25, 2), 5);
                AddLane(q.site, Facing(q.site, q.yaw, 0, 6), 5);
            }
            if (q.annex != null)
            {
                // Dal lato della strada, passando davanti ai campi e non in mezzo.
                var door = Tidier ? Facing(q.annex.spot, q.yaw, 0, Crafts(q).Max(c => Plan.Of(CraftOf(c)).front) + 1.6) : q.At(q.annex.inland - 6, q.annex.side);
                var bend = q.At(21, Math.Sign(q.annex.side) * 13);
                if (Tidier) Alley(door, q.At(18.6, 1), 0.9);
                else { AddLane(q.At(18.6, 1), bend, 0.9); AddLane(bend, door, 0.9); }
                if (!Tidier) AddLane(door, q.annex.spot, 2);
                AddLane(q.annex.spot, Facing(q.annex.spot, q.yaw, 0, 5), 3.4);
            }
            if (Tidier)
            {
                // Prima le case vicine alla via, poi le altre, che così si attaccano ai vialetti già fatti.
                foreach (var h in Homes(q).OrderBy(h => Math.Abs(h.side)))
                {
                    var front = Facing(h.at, h.yaw, 0, 3);
                    AddLane(Facing(h.at, h.yaw, 0, 1.7), front, 0.65);
                    Alley(front, q.At(Math.Max(4, Math.Min(q.work == Work.Lighthouse ? 11 : 24, h.inland - 0.6)), 0.8), 0.65);
                }
                return;
            }
            foreach (var h in Homes(q)) AddLane(q.At(h.inland, h.side - Math.Sign(h.side) * 1.6), q.At(h.inland - 0.6, 0.8), 0.65);
        }

        /// <summary>Un sentiero passa a meno di `room` da qui?</summary>
        public bool OnPath(Pt p, double room) => laneMap.TryGetValue(((int)Math.Floor(p.x / Patch), (int)Math.Floor(p.z / Patch)), out var near) && near.Exists(lane => ToLane(lane, p) < lane.wide * 0.6 + room);
        /// <summary>I sentieri come si tracciano: da dove a dove, e quanto sono larghi.</summary>
        public IEnumerable<(Pt a, Pt b, double wide)> Paths => lanes.Select(l => (l.a, l.b, l.wide));

        /// <summary>Un punto spostato quanto basta per restare a `room` metri da ogni edificio.</summary>
        public Pt Skirt(Pt p, double room)
        {
            foreach (var s in solids)
            {
                double dx = p.x - s.x, dz = p.z - s.z, d = M.Hypot(dx, dz);
                if (d < s.r + room && d >= 0.01) p = new Pt(s.x + dx / d * (s.r + room), s.z + dz / d * (s.r + room));
            }
            return p;
        }

        void Obstruct(Quarter q)
        {
            foreach (var h in Homes(q)) solids.Add(new Circle(h.at, 2.9));
            void Solid(Pt p, double r) => solids.Add(new Circle(p, r));
            Solid(q.Tower, 2.4);
            if (q.port.shipyard) Solid(q.At(q.slip, SlipSide), 5.6);
            if (q.annex != null) Solid(q.annex.spot, 5);
            // Attorno alle forme della fonderia si gira: dentro c'è metallo rovente.
            if (q.annex != null && Crafts(q).Contains(Good.Ingot)) Solid(Facing(q.annex.spot, q.yaw, -2, 5), 3.2);
            switch (q.work)
            {
                case Work.Craft:
                    if (q.port.turns?.to == Good.Ingot) Solid(Facing(q.site, q.yaw, -2, 5), 3.2);
                    Solid(q.site, 4.4);
                    break;
                case Work.Spring: Solid(q.site, 5.6); break;
                case Work.Lumber: Solid(q.site, 4.6); break;
                case Work.Mine: for (var side = -6; side <= 6; side += 6) Solid(Facing(q.site, q.yaw, side, -4.4), side != 0 ? 5 : 5.6); break;
                case Work.Lighthouse:
                    Solid(q.site, 3);
                    Solid(q.Mill, 3);
                    break;
                default:
                    if (!Tidier) foreach (var (inland, side) in FieldsAt) fields.Add(new Field { middle = q.At(inland, side), sin = q.sin, cos = q.cos });
                    break;
            }
        }

        /// <summary>Quanto è faticoso camminare in un punto: sui sentieri si va volentieri, in acqua e attraverso le case mai.</summary>
        Footing OnFoot(double x, double z)
        {
            var s = At(x, z);
            if (s.inland < 1.4) return new Footing(s.y, 60);
            var p = new Pt(x, z);
            if (Tidier && Barred(p, 1)) return new Footing(s.y, 45);
            foreach (var c in solids) if (M.Hypot(c.x - x, c.z - z) < c.r) return new Footing(s.y, 45);
            foreach (var f in fields) if (InField(f, p)) return new Footing(s.y, 45);
            return new Footing(s.y, s.soil > 0.4 ? 0.55 : 1 + s.sand * 0.4 + Math.Max(0, s.y - 9) * 0.5);
        }
        internal bool Narrow(double x, double z)
        {
            if (!obstacles.Hit(x, z, 1.05)) return false;
            for (var k = 0; k < 4; k++)
            {
                double dx = Math.Sin(k * Math.PI / 4) * 0.85, dz = Math.Cos(k * Math.PI / 4) * 0.85;
                if (obstacles.Hit(x + dx, z + dz, 0.25) && obstacles.Hit(x - dx, z - dz, 0.25)) return true;
            }
            return false;
        }

        Footing Passage(double x, double z)
        {
            var s = At(x, z);
            // Nell'acqua non si passa mai, e dove arriva l'onda solo se non c'è altro.
            if (built && s.y < 0.5) return new Footing(s.y, 400);
            if (s.inland < 1.2) return new Footing(s.y, 60);
            if (obstacles.Hit(x, z, Elbows)) return new Footing(s.y, 400);
            // Una strettoia: ci si passa uno alla volta, se non c'è di meglio.
            if (obstacles.Hit(x, z, Elbows + 0.1)) return new Footing(s.y, 30);
            var p = new Pt(x, z);
            // Tra le piante non si passa; nella striscia libera tra due campi sì, se serve.
            if (Hedged && built && InCrop(p, 0.25)) return new Footing(s.y, 120);
            // Rasente alle piante solo se non c'è altro: agli angoli ci si finirebbe dentro.
            if (Hedged && built && InCrop(p, 0.6)) return new Footing(s.y, 5);
            foreach (var f in fields) if (InField(f, p)) return new Footing(s.y, Hedged && built ? 4 : 60);
            foreach (var o in pools) if (M.Distance(o.at, p) < 6.3) return new Footing(s.y, 60);
            // Tra due muri vicini non ci si incrocia: chi può fa il giro largo.
            if (Narrow(x, z)) return new Footing(s.y, 5);
            if (built && s.y < 0.95) return new Footing(s.y, 12);
            // I sentieri sono la prima scelta: sul prato si taglia solo se si fa molta meno strada.
            return new Footing(s.y, s.soil > 0.4 ? 0.7 : 1.5 + s.sand * 0.4 + Math.Max(0, s.y - 9) * 0.5);
        }
        /// <summary>Ci si può fermare qui senza stare nell'acqua o addosso a qualcosa?</summary>
        public bool Free(Pt p) => Passage(p.x, p.z).toil < 40 && !(Hedged && built && walks.Penned(p));

        /// <summary>La via dei carri tra due punti: prima si cerca con il posto per due carri, poi più stretta.</summary>
        List<Pt> Roadway(Pt a, Pt b)
        {
            if (Tidier)
                foreach (var room in new[] { 1.95, 1.6, 1.25 })
                {
                    var path = new Trails(OnFoot, 1.6, (p, q) => !Bars(p, q, room)).Path(a, b);
                    var good = true;
                    for (var i = 1; i < path.Count && good; i++) good = !Bars(path[i - 1], path[i], room - 0.1) && Coast(path[i].x, path[i].z).inland >= 3;
                    if (good) return path;
                }
            return trails.Path(a, b);
        }

        /// <summary>Le strade tra i porti, le più corte che li uniscono tutti, e i magazzini lungo la via.</summary>
        void Connect()
        {
            static Pt GateOf(Quarter q) => q.At(18.6, 1);
            var joined = new List<Quarter>(quarters.Take(1));
            while (joined.Count < quarters.Count)
            {
                Quarter a = null, b = null;
                var least = double.PositiveInfinity;
                foreach (var from in joined)
                    foreach (var to in quarters)
                    {
                        if (joined.Contains(to)) continue;
                        var far = M.Distance(GateOf(from), GateOf(to));
                        if (far < least) { a = from; b = to; least = far; }
                    }
                joined.Add(b);
                var path = Roadway(GateOf(a), GateOf(b));
                // Se tra i due c'è il mare la strada non si fa.
                if (path.Exists(p => Coast(p.x, p.z).inland < 1)) continue;
                roads.Add(new Road { a = a, b = b, path = path });
                Grade(path);
                AddWay(path, Tidier ? Cartway : 1.05);
                trails.Forget();
            }
            foreach (var road in roads.OrderBy(r => Trails.Measure(r.path)))
            {
                var whole = Trails.Measure(road.path);
                if (whole > Shared || road.a.depot != null || road.b.depot != null) continue;
                var middle = new List<Pt>();
                var run = 0.0;
                for (var i = 0; i < road.path.Count; i++)
                {
                    if (i > 0) run += M.Distance(road.path[i], road.path[i - 1]);
                    if (Math.Abs(run / whole - 0.5) < 0.2) middle.Add(road.path[i]);
                }
                var depot = MakeDepot(middle);
                if (depot != null) road.a.depot = road.b.depot = depot;
            }
            foreach (var q in quarters)
            {
                if (q.depot != null) continue;
                // Da solo: lungo la sua strada appena fuori dal paese, o comunque lì vicino.
                var gate = GateOf(q);
                var nearby = roads.Where(r => r.a == q || r.b == q).SelectMany(r => r.path).Where(p => M.Distance(p, gate) > 14 && M.Distance(p, gate) < 34).ToList();
                var around = new[] { (20, 14), (20, -14), (27, 15), (27, -16), (38, 14), (38, -14), (11, 14), (11, -14) }.Select(s => q.At(s.Item1, s.Item2)).ToList();
                if (berth != null)
                {
                    bodies.Remove(berth); pads.RemoveAll(p => M.Distance(p.at, berth.at) < 0.01);
                    var yard = Facing(berth.at, berth.yaw, 0, 6.2);
                    yards.RemoveAll(c => M.Hypot(c.x - yard.x, c.z - yard.z) < 0.01);
                    q.depot = Raise(berth.at, berth.yaw, yard);
                }
                q.depot ??= MakeDepot(nearby) ?? MakeDepot(around);
                // Se lì non c'è posto si cerca più lontano, tutt'attorno al paese.
                for (var ring = 10; Newer && q.depot == null && ring < 140; ring += 7)
                    q.depot = MakeDepot(Enumerable.Range(0, 16).Select(i => new Pt(gate.x + Math.Sin(i * Math.PI / 8) * (ring % 70), gate.z + Math.Cos(i * Math.PI / 8) * (ring % 70))).Where(p => Coast(p.x, p.z).inland > 2).ToList(), ring >= 70);
                // E se nemmeno così, il primo posto dell'isola dove l'edificio ci sta davvero.
                if (Tidier && q.depot == null)
                {
                    lowland = true;
                    var spots = new List<Pt>();
                    for (var i = -40; i <= 40; i++) for (var j = -40; j <= 40; j++) { var p = new Pt(gate.x + i * 1.5, gate.z + j * 1.5); if (Coast(p.x, p.z).inland > 4) spots.Add(p); }
                    foreach (var p in spots.OrderBy(p => M.Distance(p, gate) + (Splashed(p, Viewer) ? 1000 : 0)))
                    {
                        for (var k = 0; k < (Facaded ? 9 : 16) && q.depot == null; k++)
                        {
                            var yaw = Facaded ? Viewer + (k % 2 == 0 ? 1 : -1) * ((k + 1) / 2) * 0.21 : k * M.TAU / 16;
                            var yard = Facing(p, yaw, 0, 6.2);
                            if (Fits(new Block("edifici/magazzino1", p, yaw), new Circle(yard, 1.4), 1.2)) q.depot = Raise(p, yaw, yard);
                        }
                        if (q.depot != null) break;
                    }
                    if (Hedged && q.depot == null)
                    {
                        // Più stretto di così no: allora ci si serve dal magazzino del porto più vicino a cui si arriva a piedi.
                        var tight = spots.OrderBy(p => M.Distance(p, gate)).FirstOrDefault(p => Fits(new Block("edifici/magazzino1", p, Viewer), new Circle(Facing(p, Viewer, 0, 6.2), 1.4), 0.8, 1.2));
                        if (M.Hypot(tight.x, tight.z) > 0) q.depot = Raise(tight, Viewer, Facing(tight, Viewer, 0, 6.2));
                        else
                            foreach (var o in quarters.Where(o => o.depot != null && o.port.owner == q.port.owner).OrderBy(o => M.Distance(o.depot.yard, gate)))
                            {
                                var way = trails.Path(gate, o.depot.yard);
                                if (Trails.Measure(way) > 90 || way.Exists(p => Coast(p.x, p.z).inland < 1)) continue;
                                q.depot = o.depot;
                                break;
                            }
                    }
                }
                lowland = false;
                if (q.depot == null) continue;
                var path = trails.Path(gate, q.depot.yard);
                if (!roads.Exists(r => r.a == q || r.b == q)) Grade(path);
                AddWay(path, Tidier ? Cartway : 0.9);
                trails.Forget();
            }
        }

        /// <summary>Costruisce un magazzino accanto a uno di questi punti, dove il terreno è più libero e più piano. Null se non c'è posto.</summary>
        /// <summary>L'onda arriverebbe al magazzino o davanti alla sua porta?</summary>
        bool Splashed(Pt spot, double yaw) => Hedged && new[] { spot, Facing(spot, yaw, -4, 3), Facing(spot, yaw, 4, 3), Facing(spot, yaw, 0, 6.2) }.Any(q => Coast(q.x, q.z).inland < Swash);
        Depot MakeDepot(List<Pt> points, bool tight = false)
        {
            Depot best = null;
            var least = double.PositiveInfinity;
            foreach (var p in points)
                for (var k = 0; k < 8; k++)
                {
                    var a = k / 8.0 * Math.PI * 2;
                    var spot = new Pt(p.x + Math.Sin(a) * 8.5, p.z + Math.Cos(a) * 8.5);
                    var s = At(spot.x, spot.z);
                    if (s.inland < DepotRoom + 2 || s.y > 11) continue;
                    if (!Tidier && solids.Exists(o => M.Distance(o, spot) < o.r + DepotRoom + (o.r > 4 ? 3 : 0) + (Newer && !tight ? 1 : 0) - (tight ? 0.8 : 0))) continue;
                    if (Newer && !Tidier && Inside(spot, DepotRoom) < (tight ? 0.8 : 2)) continue;
                    if (!Tidier && fields.Exists(f => Enumerable.Range(0, 6).Any(i => InField(f, new Pt(spot.x + Math.Sin(i) * DepotRoom, spot.z + Math.Cos(i) * DepotRoom))))) continue;
                    if (!Tidier && lanes.Exists(lane => ToLane(lane, spot) < lane.wide + (tight ? 3.4 : 4))) continue;
                    var yaw = Showing(a + Math.PI);
                    // Dove arriva l'onda non si mettono le merci.
                    if (Splashed(spot, yaw)) continue;
                    if (Tidier && !Fits(new Block("edifici/magazzino1", spot, yaw), new Circle(Facing(spot, yaw, 0, 6.2), 1.4), tight ? 1.2 : 2)) continue;
                    // Meglio in piano, e con la porta proprio verso la strada.
                    var score = Steep(spot.x, spot.z, s.y) * 6 + Math.Abs(Wrap(yaw - a - Math.PI)) * 2 + Math.Abs(s.y - Ground(p));
                    if (score < least) { best = new Depot { spot = spot, yaw = yaw, yard = Facing(spot, yaw, 0, 6.2) }; least = score; }
                }
            if (best == null) return null;
            best = Raise(best.spot, best.yaw, best.yard);
            var by = M.Least(points, p => M.Distance(p, best.yard));
            var span = M.Distance(by, best.yard);
            if (span > 1.5) Grade(new List<Pt> { new Pt(by.x + (best.yard.x - by.x) / span, by.z + (best.yard.z - by.z) / span), best.yard });
            if (!Tidier || !Bars(best.yard, by, 0.8)) AddLane(best.yard, by, Tidier ? Broad : 1.3);
            AddLane(best.spot, best.yard, 2.8);
            trails.Forget();
            return best;
        }
        /// <summary>Dove ci sta, il magazzino è quello grande con la porta carraia: nello stesso posto, o spostato di poco. Null se non ci sta.</summary>
        Depot Widen(Pt spot, double yaw)
        {
            if (!Hedged) return null;
            foreach (var back in new[] { 0, -1.0, 1, -2, 2, -3.5 })
                foreach (var side in new[] { 0, 1.2, -1.2, 2.4, -2.4, 4, -4 })
                {
                    var d = new Depot { spot = Facing(spot, yaw, side, back), yaw = yaw, wide = true };
                    d.yard = Facing(d.Face, yaw, 0, 6.2);
                    var b = new Block(d.Model, d.spot, yaw);
                    var free = true;
                    // Davanti alla porta carraia ci deve arrivare un carretto.
                    foreach (var ahead in new[] { 7.0, 9.5 })
                    {
                        var p = d.At(Depot.Gate, ahead);
                        if (Coast(p.x, p.z).inland < 1.6 || Washed(p) || bodies.Exists(o => o.Gap(p) < 1.8)) free = false;
                    }
                    if (free && Fits(b, new Circle(d.yard, 1.6), 1.4)) return d;
                }
            return null;
        }
        Depot Raise(Pt spot, double yaw, Pt yard)
        {
            var depot = Widen(spot, yaw) ?? new Depot { spot = spot, yaw = yaw, yard = yard };
            (spot, yard) = (depot.spot, depot.yard);
            var level = Tidier ? Roadside(spot, yard) : Ground(spot);
            flats.Add(new Flat { x = spot.x, z = spot.z, r = DepotRoom + (depot.wide ? 3.5 : 1), site = true, y = level });
            if (Newer) pads.Add(new Pad { at = depot.wide ? depot.At(0, 1.5) : spot, r = depot.wide ? 8.5 : 6, y = Tidier ? level : Ground(spot) });
            solids.Add(new Circle(spot, 5.3));
            if (Tidier) Put(new Block(depot.Model, spot, yaw), new Circle(yard, 1.8));
            if (depot.wide)
            {
                yards.Add(new Circle(depot.At(Depot.Gate, 8), 1.8));
                AddLane(depot.At(Depot.Gate, 5.5), depot.At(Depot.Gate, 11), 2);
            }
            depots.Add(depot);
            trails.Forget();
            return depot;
        }

        /// <summary>Dove passa la costa vera: quanto si è dentro la terra, negativo in mare, e quanto è di roccia.</summary>
        public (double inland, double cliff) Coast(double x, double z) => Coast(x, z, Geo.ShoreDistance(only, new Pt(x, z)));
        (double inland, double cliff) Coast(double x, double z, double shore)
        {
            var inland = -shore + (Noise.At(x * 0.16, z * 0.16) - 0.5) * 5 + (Noise.At(x * 0.6 + 9, z * 0.6) - 0.5) * 0.9 - 0.5;
            // Il pontile arriva sempre a terra: dove la costa rientra troppo, una lingua di sabbia lo raggiunge.
            if (Newer && quarters != null)
                foreach (var q in quarters)
                    if (Math.Abs(q.port.dock.x - x) < 32 && Math.Abs(q.port.dock.z - z) < 32)
                        inland = Math.Max(inland, 3.6 - 0.8 * ToLane(new Lane { a = q.At(7.5, 0), b = q.At(17, 0.6) }, new Pt(x, z)));
            // Vicino ai moli la costa è sempre di sabbia.
            var harbour = double.PositiveInfinity;
            if (quarters != null) foreach (var q in quarters) harbour = Math.Min(harbour, M.Hypot(q.port.dock.x - x, q.port.dock.z - z));
            var cliff = harbour <= 24 ? 0 : Smooth(0, 0.09, Noise.At(x * 0.034 + 80, z * 0.034) - 1 + cliffs[biome] + island.rocks) * (harbour >= 34 ? 1 : Smooth(24, 34, harbour));
            return (inland, cliff);
        }

        /// <summary>Il terreno in un punto del mondo.</summary>
        public Surface At(double x, double z)
        {
            var p = new Pt(x, z);
            var shore = Geo.ShoreDistance(only, p);
            if (shore > 6) return new Surface { y = -2, sand = 1, inland = -9 };
            var (inland, cliff) = Coast(x, z, shore);
            if (inland < 0) return new Surface { y = Bank(x, z, Math.Max(-2, inland * Mix(0.42, 1.5, cliff))), sand = 1 - cliff, cliff = cliff, inland = inland };

            var wide = Beach * Mix(0.75 + Noise.At(x * 0.05, z * 0.05 + 30) * 0.8, 0.25, cliff);
            // La sabbia sale piano, poi un gradino di duna dove comincia l'erba.
            var beach = 0.24 * Math.Min(inland, wide) + 0.45 * Smooth(0, 2.2, inland - wide);
            var step = cliff * (1.3 + Noise.At(x * 0.12, z * 0.12) * 2) * Smooth(0, 1.6, inland);
            var mountain = island.biome == Biome.Mountain;
            var rise = Clamp((inland - wide) / (mountain ? 34 : 18));
            var hills = Noise.At(x * 0.055 + 40, z * 0.055) * 0.72 + Noise.At(x * 0.14, z * 0.14 + 20) * 0.2 + Noise.At(x * 0.36, z * 0.36) * 0.08;
            // Le montagne hanno creste, non cupole.
            if (mountain) hills = Mix(hills, 1 - Math.Abs(Noise.At(x * 0.062 + 40, z * 0.062) * 2 - 1), 0.42 * rise);
            // I paesi stanno ai piedi delle colline: un pianoro ritagliato in un pendio sembrerebbe una cava.
            var calm = 1.0;
            foreach (var f in flats) if (double.IsNaN(f.y)) calm = Math.Min(calm, 0.1 + 0.9 * Smooth(0, 1, (M.Hypot(f.x - x, f.z - z) - f.r * 0.8) / foothills[biome]));
            var y = beach + step * calm + rise * height[biome] * island.relief * (0.2 + hills * 0.95) * calm;
            var level = 0.0;
            foreach (var f in flats)
            {
                var d = M.Hypot(f.x - x, f.z - z);
                if (d >= f.r + 12) continue;
                var t = Math.Max(0, (d - f.r) / 12);
                level = Math.Max(level, 1 - t);
                var lawn = double.IsNaN(f.y) ? 0 : f.y;
                if (f.port != null)
                {
                    // Il paese sale appena, dal molo verso l'interno.
                    var back = (f.port.dock.x - x) * f.quarter.sin + (f.port.dock.z - z) * f.quarter.cos - 9;
                    lawn = 1.5 + 0.045 * Math.Max(0, back - 8);
                }
                y = Mix(Math.Min(lawn, beach + 0.9 * Smooth(0.5, 6, inland)), y, t * t * (3 - 2 * t));
            }
            // Dove la roccia affiora il profilo si spezza.
            var crag = Math.Max(cliff * Smooth(0.2, 1.5, inland), Smooth(8, 13, y)) * (1 - level);
            if (crag > 0) y += crag * ((Math.Abs(Noise.At(x * 0.42, z * 0.42) * 2 - 1) - 0.4) * 1.7 + (Noise.At(x * 1.1, z * 1.1) - 0.5) * 0.7);
            y = Levelled(x, z, y);
            foreach (var pool in pools)
            {
                var d = M.Hypot(pool.at.x - x, pool.at.z - z);
                if (d < Pool + 4.5) y = Mix(pool.y, y, Smooth(Pool, Pool + 4.5, d));
            }
            foreach (var b in bases)
                if (Math.Abs(b.at.x - x) < 6 && Math.Abs(b.at.z - z) < 6) y = Math.Max(y, Math.Min(b.y - Math.Max(0, M.Hypot(b.at.x - x, b.at.z - z) - 3) * 0.4, inland * 0.45));
            foreach (var b in pads)
            {
                double dx = b.at.x - x, dz = b.at.z - z, far = b.r + 3.5;
                if (Math.Abs(dx) > far || Math.Abs(dz) > far) continue;
                var d = M.Hypot(dx, dz);
                if (d < far) y = Mix(Math.Min(b.y, 0.6 + inland * 0.9), y, Smooth(b.r, far, d));
            }
            if (pads.Count > 0) y = Levelled(x, z, y, 2, 1.4);
            // Sotto il pontile la spiaggia resta più bassa delle assi, e ci arriva proprio dove si sale.
            foreach (var q in quarters ?? none)
            {
                double dx = q.port.dock.x - x, dz = q.port.dock.z - z;
                if (Math.Abs(dx) > 24 || Math.Abs(dz) > 24) continue;
                var back = dx * q.sin + dz * q.cos - 9 - Landing;
                var aside = Math.Max(0, Math.Abs(dx * q.cos - dz * q.sin) - PierHalf - 0.5);
                if (back < 5 && aside < 3) y = Math.Min(y, Deck - 0.5 + 0.42 * Smooth(-0.9, 0.7, back) + Math.Max(0, back - 0.7) * 0.2 + aside * 0.45);
            }

            y = Bank(x, z, y);
            var soil = 0.0;
            if (laneMap.TryGetValue(((int)Math.Floor(x / Patch), (int)Math.Floor(z / Patch)), out var near))
                foreach (var lane in near)
                {
                    var d = ToLane(lane, p);
                    if (d < lane.wide + 1.5) soil = Math.Max(soil, 1 - Smooth(lane.wide * 0.55, lane.wide + 0.9, d + (Noise.At(x * 0.8, z * 0.8) - 0.5) * 1.4));
                }
            return new Surface { y = y, sand = (1 - Smooth(wide - 0.7, wide + 1, inland)) * (1 - cliff), soil = soil, cliff = cliff * (1 - Smooth(5, 9, inland)), inland = inland };
        }
        /// <summary>Dove la spiaggia è più bassa del pontile la sabbia ci sale contro, invece di lasciarne il capo per aria, anche se cade sul bagnasciuga. Vale a isola finita: non sposta niente di ciò che ci sta sopra.</summary>
        double Bank(double x, double z, double y)
        {
            if (!built) return y;
            foreach (var q in quarters)
            {
                double dx = q.port.dock.x - x, dz = q.port.dock.z - z;
                if (Math.Abs(dx) > 24 || Math.Abs(dz) > 24) continue;
                var back = dx * q.sin + dz * q.cos - 9 - Landing;
                var aside = Math.Max(0, Math.Abs(dx * q.cos - dz * q.sin) - PierHalf - 0.3);
                if (back > -3 && back < 5 && aside < 3) y = Math.Max(y, Deck - 0.1 - Math.Max(0, -0.2 - back) * 0.5 - Math.Max(0, back - 1) * 0.3 - aside * 0.5);
            }
            return y;
        }
        static readonly List<Quarter> none = new List<Quarter>();

        /// <summary>Quanto risale l'onda più grossa sulla sabbia, con un passo di margine: 3,6 metri di spiaggia, come la disegna il mare.</summary>
        public const double Swash = 4.2;
        /// <summary>L'acqua ci arriva? Non vale per il molo, che sta alto sopra il mare.</summary>
        public bool Washed(Pt p) { var s = At(p.x, p.z); return s.inland > 0 && s.inland < Swash && s.y < 1.3; }
        /// <summary>Quota del terreno, dove poggiano i piedi.</summary>
        public double Ground(Pt p) => At(p.x, p.z).y;
        /// <summary>Su un pendio un masso affonda finché il lato a valle tocca terra, ma mai tutto.</summary>
        double Rooted(Pt p, double y, double size)
        {
            var low = y;
            for (var i = 0; i < 8; i++) low = Math.Min(low, Ground(new Pt(p.x + Math.Sin(i * Math.PI / 4) * size * 0.9, p.z + Math.Cos(i * Math.PI / 4) * size * 0.9)));
            return Math.Max(low, y - size * 0.8);
        }
        double Steep(double x, double z, double y) => M.Hypot(At(x + 0.8, z).y - y, At(x, z + 0.8).y - y) / 0.8;

        Prop Add(string model, Pt at, double yaw, double r, double k, PropKind kind, Port port = null, double dry = 0.35)
        {
            var y = Ground(at);
            if (y < dry) return null;
            var prop = new Prop { model = model, x = at.x, y = y, z = at.z, yaw = yaw, shadeR = r, shadeK = k, kind = kind, port = port };
            props.Add(prop);
            return prop;
        }

        /// <summary>Quale bottega lavora una merce.</summary>
        public static string CraftOf(Good good)
        {
            switch (good)
            {
                case Good.Rum: return "edifici/distilleria1";
                case Good.Flour: return "edifici/mulino1";
                case Good.Biscuit: return "edifici/forno1";
                case Good.Plank: return "edifici/segheria1";
                case Good.Ingot: return "edifici/fonderia1";
                case Good.Ration: return "edifici/affumicatoio1";
                case Good.Cloth: return "edifici/tessitoria1";
                case Good.Bullion: return "edifici/zecca1";
                case Good.Jewel: return "edifici/gioielleria1";
                default: return "edifici/arsenale1";
            }
        }

        /// <summary>Molo, case, torre con la bandiera e gli edifici del mestiere.</summary>
        void Settle(Quarter q)
        {
            var port = q.port;
            var heading = port.dockHeading;
            var start = q.At(Landing, 0);
            props.Add(new Prop { model = "edifici/molo1", x = start.x, z = start.z, yaw = heading, trunk = -1, kind = PropKind.Pier, port = port });
            foreach (var h in Homes(q)) Add("edifici/casa1", h.at, h.yaw, 3.4, 0.5, PropKind.House, port);
            Add("edifici/torre1", q.Tower, heading, 2.6, 0.5, PropKind.Tower, port);
            if (port.shipyard) Add("edifici/scalo1", q.At(q.slip, SlipSide), heading, 4, 0.35, PropKind.Slip, port);
            Build(q);
            // Le pale di un mulino stanno sempre sottovento.
            if (q.annex != null) Add(CraftOf(q.annex.good), q.annex.spot, q.annex.good == Good.Flour ? Downwind : q.yaw, 5.4, 0.35, PropKind.Annex, port);
        }

        void Build(Quarter q)
        {
            switch (q.work)
            {
                case Work.Craft:
                    var good = q.port.turns?.to ?? Good.Cannon;
                    Add(CraftOf(good), q.site, good == Good.Flour ? Downwind : q.yaw, 5.6, 0.45, PropKind.Work, q.port);
                    if (good == Good.Rum)
                    {
                        var heap = Stowed ? Heap(q) : Facing(q.site, q.yaw, 7.5, 5);
                        if (heap is Pt by) for (var i = 0; i < 5; i++)
                        {
                            var cask = Add("merci/botte", new Pt(by.x + Math.Sin(i * 2.4) * (i == 0 ? 0 : 0.8), by.z + Math.Cos(i * 2.4) * (i == 0 ? 0 : 0.8)), i * 1.3, 0.6, 0.3, PropKind.Barrels, q.port);
                            if (cask != null) { cask.scale = 1.5; cask.trunk = 0.4; cask.small = true; }
                        }
                    }
                    break;
                case Work.Lumber:
                    Add("edifici/legname1", q.site, q.yaw, 5, 0.3, PropKind.Work, q.port);
                    var n = 0;
                    foreach (var p in Stumps(q))
                    {
                        var seed = Hash(n++, 8);
                        var stump = Add("natura/ceppo1", p, seed * 97, 0.7, 0.3, PropKind.Stump);
                        if (stump != null) { stump.small = true; stump.trunk = 0.5; stump.scale = 0.9 + Hash(seed * 1e5, 12) * 0.4; stump.y = Rooted(p, stump.y, stump.scale * 0.8); }
                    }
                    break;
                case Work.Spring: Add("edifici/fonte1", q.site, q.yaw, 6, 0.12, PropKind.Work, q.port); break;
                case Work.Mine: Add(q.port.makes?.good == Good.Nugget ? "edifici/miniera_oro1" : "edifici/miniera1", q.site, q.yaw, 7, 0.45, PropKind.Work, q.port); break;
                case Work.Lighthouse:
                    Add("edifici/faro1", q.site, q.port.dockHeading, 3.6, 0.5, PropKind.Work, q.port);
                    Add("edifici/mulino1", q.Mill, Downwind, 3.4, 0.5, PropKind.Mill, q.port);
                    break;
            }
        }

        /// <summary>I ceppi attorno a una falegnameria: mai su un sentiero, contro una casa o nell'acqua.</summary>
        IEnumerable<Pt> Stumps(Quarter q)
        {
            if (q.work != Work.Lumber) yield break;
            var homes = quarters.SelectMany(Homes).ToList();
            for (var i = 0; i < 16; i++)
            {
                var p = Facing(q.site, i * 2.4, 0, 9 + Hash(i, 3) * 6);
                // Sulla sabbia e sui pendii non è mai cresciuto un albero da tagliare.
                if (Stowed && (At(p.x, p.z).sand > 0.35 || Rooted(p, Ground(p), 0.9) < Ground(p) - 0.3)) continue;
                if (Ground(p) > 0.8 && !lanes.Exists(lane => ToLane(lane, p) < lane.wide + 0.8) && !homes.Exists(h => M.Distance(p, h.at) < 4) && !depots.Exists(d => M.Distance(p, d.spot) < 5.5) && !pools.Exists(o => M.Distance(o.at, p) < 7.5)) yield return p;
            }
        }

        void PlantTrees()
        {
            var homes = quarters.SelectMany(Homes).ToList();
            var stumps = quarters.SelectMany(Stumps).ToList();
            var planted = new List<Pt>();
            var shrubs = new List<Prop>();
            // Davanti alle botteghe niente chiome: devono vedersi.
            var fronts = quarters.SelectMany(q => new[] { (Pt?)q.annex?.spot, q.site }).Where(p => p != null).Select(p => new Circle(Facing(p.Value, Viewer, 0, 9), 7.5)).Concat(depots.Select(d => new Circle(Facing(d.spot, Viewer, 0, 8), 7))).ToList();
            // Il magazzino grande è largo e ha due porte: si devono vedere tutte e due, con il carretto che entra.
            if (Hedged) foreach (var d in depots) foreach (var side in new[] { -6.5, 6.5 }) { fronts.Add(new Circle(Facing(d.spot, Viewer, side, 8.5), 7)); fronts.Add(new Circle(Facing(d.spot, Viewer, side, 16), 5.5)); }
            var kept = quarters.SelectMany(q => new[] { new Circle(q.port.dock, 18), new Circle(q.Tower, 4), new Circle(q.At(q.slip, SlipSide), q.port.shipyard ? 8 : 0) }).Concat(homes.Select(h => new Circle(h.at, 4.4))).Concat(stumps.Select(s => new Circle(s, 1.7))).ToList();
            bool Busy(Pt p) =>
                flats.Exists(f => f.site && M.Distance(p, f.At) < f.r + 2) || fronts.Exists(c => M.Distance(p, c) < c.r) || kept.Exists(c => M.Distance(p, c) < c.r) || lanes.Exists(lane => ToLane(lane, p) < lane.wide + 1.2);
            var n = (int)Math.Ceiling(island.radius / PlotSide);
            for (var j = -n; j <= n; j++)
                for (var i = -n; i <= n; i++)
                {
                    int cx = M.RoundInt(island.center.x / PlotSide) + i, cz = M.RoundInt(island.center.z / PlotSide) + j;
                    var luck = Hash(cx, cz, 9);
                    // I boschi hanno radure e macchie fitte.
                    var wood = 0.25 + 1.5 * Smooth(0.3, 0.65, Noise.At(cx * 0.11, cz * 0.11 + 60));
                    var tree = trees[biome] * island.woods * PlotSide * PlotSide * wood;
                    var shrub = tree + 0.02;
                    if (luck > shrub + 0.012) continue;
                    var p = new Pt((cx + Hash(cx, cz, 1)) * PlotSide, (cz + Hash(cx, cz, 2)) * PlotSide);
                    if (Geo.ShoreDistance(only, p) > 3 || Busy(p)) continue;
                    var s = At(p.x, p.z);
                    if (s.y < 0.7 || s.y > 11.5) continue;
                    var slope = Steep(p.x, p.z, s.y);
                    var seed = Hash(cx, cz, 3);
                    if (luck < tree && slope < 0.75)
                    {
                        // Sul ciglio di una scarpata le radici resterebbero per aria.
                        var root = Rooted(p, s.y, 1.1);
                        if (Stowed && root < s.y - 0.7) continue;
                        var kind = s.inland < 9 || (island.biome == Biome.Farm && seed < 0.35) || (island.biome == Biome.Rock && seed < 0.6) ? "palma"
                            : island.biome == Biome.Mountain || (island.biome == Biome.Forest && Noise.At(cx * 0.07, cz * 0.07) > 0.5) ? (Hash(cx, cz, 4) < 0.55 ? "abete" : "pino") : "latifoglia";
                        var palm = kind == "palma";
                        var kinds = kind == "pino" ? 2 : 3;
                        props.Add(new Prop
                        {
                            model = "natura/" + kind + (1 + (int)(Hash(seed * 1e4, 2) * kinds)), x = p.x, y = Math.Max(root, s.y - 0.35), z = p.z, yaw = seed * M.TAU, scale = 0.82 + Hash(seed * 1e4, 1) * 0.42,
                            shadeR = palm ? 1.5 : 2.3, shadeK = palm ? 0.3 : 0.5, trunk = kind == "abete" ? 0.8 : 0.34, tall = 0.86 + Hash(seed * 1e4, 3) * 0.28,
                        });
                        planted.Add(p);
                    }
                    else if (luck >= tree && luck < shrub && slope < 0.8 && s.sand < 0.4)
                        shrubs.Add(new Prop { model = "natura/cespuglio" + (1 + (int)(Hash(seed * 1e5, 11) * 3)), x = p.x, y = s.y, z = p.z, yaw = seed * 97, scale = 0.8 + Hash(seed * 1e5, 12) * 0.6, shadeR = 0.9, shadeK = 0.4, small = true, trunk = 0.75 });
                    else if (luck >= shrub)
                    {
                        var crag = 0.55 + seed * 0.65;
                        shrubs.Add(new Prop { model = "terreno/masso" + (1 + (int)(Hash(seed * 1e5, 11) * 3)), x = p.x, y = Rooted(p, s.y, crag) - 0.1, z = p.z, yaw = seed * 97, scale = crag, shadeR = crag * 1.3, shadeK = 0.25, small = true, trunk = crag * 1.15, kind = PropKind.Rock });
                    }
                }
            // I cespugli e i massi stanno per conto loro: mai infilati in un tronco o uno nell'altro, né davanti a una porta.
            foreach (var s in shrubs)
            {
                if (planted.Exists(o => M.Distance(o, s.At) < 1.7) || homes.Exists(h => M.Distance(h.at, s.At) < 5.6)) continue;
                props.Add(s);
                planted.Add(s.At);
            }
        }

        /// <summary>Il rettangolo più largo di un campo dove la terra è tutta buona, recinzione compresa. Si accorcia dal lato che ne ha di meno.</summary>
        static Area Arable(Func<double, double, bool> good)
        {
            var area = new Area { x0 = -FieldX, x1 = FieldX, z0 = -FieldZ, z1 = FieldZ };
            int Bad(double x0, double x1, double z0, double z1)
            {
                var count = 0;
                for (var i = 0; i <= 6; i++) for (var j = 0; j <= 6; j++) if (!good(x0 + (x1 - x0) * i / 6, z0 + (z1 - z0) * j / 6)) count++;
                return count;
            }
            while (area.x1 - area.x0 > 1 && area.z1 - area.z0 > Furrow)
            {
                double a = area.x0 - 0.9, b = area.x1 + 0.9, c = area.z0 - 0.9, d = area.z1 + 1.6;
                if (Bad(a, b, c, d) == 0) break;
                // Quanta terra cattiva c'è lungo ogni lato: si toglie dal peggiore.
                var sides = new[] { Bad(a, a + 1.6, c, d), Bad(b - 1.6, b, c, d), Bad(a, b, c, c + 1.6), Bad(a, b, d - 1.6, d) };
                switch (Array.IndexOf(sides, sides.Max()))
                {
                    case 0: area.x0 += 0.5; break;
                    case 1: area.x1 -= 0.5; break;
                    case 2: area.z0 += Furrow; break;
                    default: area.z1 -= Furrow; break;
                }
            }
            return area;
        }

        /// <summary>Dove passa la gente non si semina: sentieri, strade e lo spiazzo davanti ai magazzini, dove si fa la fila.</summary>
        bool Trodden(Pt p) => Hedged && (OnPath(p, 0.4) || OnRoad(p, 1.7) || quarters.Exists(q => q.depot != null && M.Distance(Facing(q.depot.Face, q.depot.yaw, 0, 6.6), p) < 4.2));

        /// <summary>I campi di un porto agricolo.</summary>
        public List<Plot> Plots(Quarter q)
        {
            var list = new List<Plot>();
            if (!IsField(q.work)) return list;
            var homes = quarters.SelectMany(Homes).ToList();
            foreach (var (inland, side) in FieldsAt)
            {
                var middle = q.At(inland, side);
                var ground = Ground(middle);
                // Dove c'è già il campo di un altro porto non si semina.
                var taken = fields.TakeWhile(f => M.Distance(f.middle, middle) >= 0.01).ToList();
                Pt World(double x, double z) => new Pt(middle.x + x * q.cos + z * q.sin, middle.z + z * q.cos - x * q.sin);
                double Lift(double x, double z) { var p = World(x, z); return taken.Exists(f => InField(f, p)) ? double.PositiveInfinity : Ground(p) - ground; }
                var area = Arable((x, z) => { var p = World(x, z); return Coast(p.x, p.z).inland > Seaside && !homes.Exists(h => M.Distance(h.at, p) < 3.1) && !(Hedged && bodies.Exists(o => M.Distance(o.at, p) < 14 && o.Gap(p) < 1.2)) && !taken.Exists(f => InField(f, p)) && !Trodden(p); });
                if (area.x1 - area.x0 > 4 && area.z1 - area.z0 > Furrow * 3) list.Add(new Plot { kind = q.work, port = q.port, middle = middle, ground = ground, yaw = q.port.dockHeading, seed = Hash(inland, side), Lift = Lift, area = area });
            }
            return list;
        }

        List<Plot> sownPlots;
        /// <summary>Si è in mezzo alle piante di un campo? `room`: quanto attorno conta ancora.</summary>
        /// <summary>Andando dritti da qui a lì si taglierebbe un campo? Chi parte o arriva tra le piante può.</summary>
        bool Cuts(Pt a, Pt b)
        {
            var far = M.Distance(a, b);
            if (far < 0.5 || InCrop(a, -0.4) || InCrop(b, -0.4)) return false;
            for (var d = 0.4; d < far; d += 0.4) if (InCrop(new Pt(a.x + (b.x - a.x) * d / far, a.z + (b.z - a.z) * d / far), -0.05)) return true;
            return false;
        }
        public bool InCrop(Pt p, double room = 0)
        {
            sownPlots ??= quarters.SelectMany(Plots).ToList();
            foreach (var f in sownPlots)
            {
                double dx = p.x - f.middle.x, dz = p.z - f.middle.z, sin = Math.Sin(f.yaw), cos = Math.Cos(f.yaw), x = dx * cos - dz * sin, z = dx * sin + dz * cos;
                if (x > f.area.x0 - room && x < f.area.x1 + room && z > f.area.z0 - room && z < f.area.z1 + room && Tillable(f, x, z)) return true;
            }
            return false;
        }

        /// <summary>Il solco va seminato solo dove il terreno non scende troppo.</summary>
        public static bool Tillable(Plot plot, double x, double z) => Math.Abs(plot.Lift(x, z - 0.5 * Furrow)) < 0.9 && Math.Abs(plot.Lift(x, z)) < 0.9 && Math.Abs(plot.Lift(x, z + 0.5 * Furrow)) < 0.9;

        /// <summary>Dove sta ogni pianta di un campo, rispetto al suo centro.</summary>
        public static IEnumerable<Sown> Sow(Plot plot)
        {
            var step = plot.kind == Work.Cane ? 0.52 : plot.kind == Work.Grain ? 0.4 : 0.7;
            var a = plot.area;
            for (var row = 0; row < (int)Math.Floor(FieldZ * 2 / Furrow); row++)
            {
                var z = -FieldZ + (row + 0.5) * Furrow;
                for (var x = -FieldX + 0.25; x < FieldX; x += step)
                {
                    var s = Hash(M.Round(x * 9), row, M.Round(plot.seed * 1e4));
                    // Qualche pianta manca.
                    if (s > 0.94 || x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1 || !Tillable(plot, x, z)) continue;
                    yield return new Sown { row = row, x = x + (s - 0.5) * 0.15, y = plot.Lift(x, z) + 0.2, z = z + (Hash(row, M.Round(x * 7)) - 0.5) * 0.16, variant = (int)(s * 40) % 3, yaw = s * 40, size = 0.85 + s * 0.35, light = 0.82 + Hash(M.Round(x), row, 5) * 0.34 };
                }
            }
        }
    }
}
