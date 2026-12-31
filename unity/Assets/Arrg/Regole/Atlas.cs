using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Dove stanno isole, porti e nemici. Nasce tutto da un numero salvato con la partita.</summary>
    public sealed class Atlas
    {
        public IReadOnlyList<Island> islands;
        public IReadOnlyList<Port> ports;
        public IReadOnlyList<EnemySpawn> spawns;

        /// <summary>La mappa disegnata a mano delle prime versioni: chi l'ha già iniziata la tiene.</summary>
        public static readonly Atlas First = new Atlas { islands = Data.Islands, ports = Data.Ports, spawns = Data.EnemySpawns };

        const double Half = Data.WorldSize / 2;
        /// <summary>Mare libero tra le coste di due isole, e tra una costa e il bordo del mondo.</summary>
        const double Strait = 175, Margin = 48;
        /// <summary>L'isola di partenza sta verso il centro, dove i mostri sono più deboli.</summary>
        const double StartReach = 130;
        /// <summary>La prima rotta non deve essere un viaggio infinito.</summary>
        const double FirstTrip = 500;
        /// <summary>Moli di porti diversi.</summary>
        internal const double DocksApart = 80;

        internal sealed class Dice
        {
            long state;
            public Dice(long seed) { state = seed; }
            public double Next() => M.NextRandom(ref state);
            public double Between(double low, double high) => low + Next() * (high - low);
        }

        /// <summary>Un nucleo, un giro di colline che ci si sovrappongono e qualche punta più al largo.</summary>
        internal static List<Circle> ShapeFor(double size, Dice dice)
        {
            var core = size * dice.Between(0.42, 0.52);
            var shape = new List<Circle> { new Circle(0, 0, core) };
            var lobes = size < 40 ? 2 : 4 + (int)Math.Floor(dice.Next() * 3);
            var turn = dice.Next() * M.TAU;
            for (var i = 0; i < lobes; i++)
            {
                var angle = turn + (i + dice.Between(-0.4, 0.4)) / lobes * M.TAU;
                var r = core * dice.Between(0.55, 0.95);
                var gone = core * dice.Between(0.7, 1.15);
                shape.Add(new Circle(M.Sin(angle) * gone, M.Cos(angle) * gone, r));
                if (size < 40 || dice.Next() < 0.45) continue;
                var tip = r * dice.Between(0.55, 0.75);
                var far = Math.Min(size - tip, gone + r * 0.85);
                shape.Add(new Circle(M.Sin(angle) * far, M.Cos(angle) * far, tip));
            }
            return shape;
        }

        /// <summary>Le stesse quattro isole con i loro porti, ma con forma, posto e moli sempre diversi.</summary>
        static Atlas Draw(Dice dice)
        {
            var islands = new List<Island>();
            foreach (var model in Data.Islands)
            {
                var shape = ShapeFor(model.radius * dice.Between(0.94, 1.04), dice);
                var placed = false;
                for (var tries = 0; tries < 80 && !placed; tries++)
                {
                    var reach = model.id == 1 ? StartReach : Half;
                    var x = dice.Between(-reach, reach);
                    var isle = Data.MakeIsland(model.id, model.biome, new Pt(x, dice.Between(-reach, reach)), shape);
                    placed = Math.Max(Math.Abs(isle.center.x), Math.Abs(isle.center.z)) + isle.radius + Margin < Half &&
                        islands.All(other => M.Distance(other.center, isle.center) > other.radius + isle.radius + Strait);
                    if (placed) islands.Add(isle);
                }
                if (!placed) return null;
            }
            // La seconda isola da conquistare è la più vicina alla partenza, tra le due grandi.
            var near = M.Distance(islands[0].center, islands[1].center);
            if (near > M.Distance(islands[0].center, islands[2].center) || near > FirstTrip) return null;

            var ports = new List<Port>();
            foreach (var isle in islands)
            {
                var here = Data.Ports.Where(p => p.islandId == isle.id).ToList();
                var turn = dice.Next() * M.TAU;
                for (var i = 0; i < here.Count; i++)
                {
                    var heading = turn + (i + dice.Between(-0.18, 0.18)) / here.Count * M.TAU;
                    var port = here[i].Copy();
                    port.dockHeading = M.Atan2(M.Sin(heading), M.Cos(heading));
                    port.dock = Data.DockAt(isle, port.dockHeading);
                    ports.Add(port);
                }
            }
            if (ports.Any(a => ports.Any(b => a != b && M.Distance(a.dock, b.dock) < DocksApart))) return null;
            // Lo stesso ordine di sempre: da lì dipendono nomi e salvataggi.
            ports = ports.OrderBy(p => Array.FindIndex(Data.Ports, q => q.id == p.id)).ToList();
            return new Atlas { islands = islands, ports = ports, spawns = Scatter(islands, ports, dice) };
        }

        /// <summary>I nemici, più forti quanto più si è lontani dal porto di partenza.</summary>
        static List<EnemySpawn> Scatter(List<Island> islands, List<Port> ports, Dice dice)
        {
            Pt home = ports.First(p => p.id == 1).dock, second = ports.First(p => p.id == 2).dock;
            const double edge = Half - 50;
            var most = new[] { new Pt(-edge, -edge), new Pt(-edge, edge), new Pt(edge, -edge), new Pt(edge, edge) }.Max(p => M.Distance(home, p));
            var spawns = new List<EnemySpawn>();
            foreach (var model in Data.EnemySpawns)
            {
                var wanted = 120 + (most - 200) * (model.level - 1) / (Data.AggressiveLevel - 1);
                var best = default(Pt);
                var least = double.PositiveInfinity;
                for (var tries = 0; tries < 160; tries++)
                {
                    var x = dice.Between(-edge, edge);
                    var at = new Pt(x, dice.Between(-edge, edge));
                    if (Geo.ShoreDistance(islands, at) < 24) continue;
                    var cost = Math.Abs(M.Distance(home, at) - wanted);
                    foreach (var other in spawns) cost += Math.Max(0, 110 - M.Distance(other.home, at)) * 3;
                    // I cacciatori stanno alla larga dalla prima rotta di chiunque.
                    if (model.level >= Data.AggressiveLevel) cost += Math.Max(0, 230 - M.Distance(second, at)) * 5;
                    if (cost < least) { best = at; least = cost; }
                }
                var spawn = model.Copy();
                spawn.home = best;
                spawns.Add(spawn);
            }
            return spawns;
        }

        /// <summary>La mappa di un codice: lo stesso numero dà sempre la stessa.</summary>
        /// <summary>`plan`: come era stata corretta la prima volta, se si sa già. Così una partita ripresa non deve ricontrollare niente.</summary>
        public static Atlas Generate(long map, int rules, int sea = 1, string plan = null)
        {
            var atlas = Generate(map);
            if (rules < 3 || atlas == First) return atlas;
            var isles = atlas.islands.ToList();
            foreach (var isle in isles) isle.rules = rules;
            Dictionary<int, (int shape, int attempt)> known = null;
            if (plan != null && plan.StartsWith(rules + ";"))
            {
                known = new Dictionary<int, (int, int)>();
                foreach (var piece in plan.Substring(plan.IndexOf(';') + 1).Split(';'))
                {
                    var n = piece.Split(':');
                    if (n.Length == 3 && int.TryParse(n[0], out var id) && int.TryParse(n[1], out var shape) && int.TryParse(n[2], out var attempt)) known[id] = (shape, attempt);
                }
            }
            var done = new (Island isle, List<(double heading, Pt dock)> docks, Mend how, int shape, int attempt)?[isles.Count];
            // Le isole non si guardano tra loro, tranne lo scoglio che cresce: quello viene per ultimo.
            var last = isles.FindIndex(i => i.id == 4);
            void One(int at)
            {
                var isle = isles[at];
                var target = known != null && known.TryGetValue(isle.id, out var k) ? k : ((int, int)?)null;
                if (known == null || target != null) done[at] = Fix(map, isle, atlas.ports.Where(p => p.islandId == isle.id).ToList(), sea, isles, target);
            }
            System.Threading.Tasks.Parallel.For(0, isles.Count, at => { if (at != last) One(at); });
            for (var pass = 0; pass < 2; pass++)
            {
                if (pass == 1 && last >= 0) One(last);
                for (var at = 0; at < isles.Count; at++)
                    if (at == last == (pass == 1) && done[at] is var (isle, docks, how, _, _))
                    {
                        var here = atlas.ports.Where(p => p.islandId == isle.id).ToList();
                        for (var i = 0; i < here.Count; i++) (here[i].dockHeading, here[i].dock) = docks[i];
                        isles[at] = isle;
                        atlas.mends[isle.id] = how;
                    }
            }
            atlas.plan = rules + ";" + string.Join(";", Enumerable.Range(0, isles.Count).Where(at => done[at] != null).Select(at => $"{isles[at].id}:{done[at].Value.shape}:{done[at].Value.attempt}"));
            // Chi naviga si sceglie guardando i porti: se si sono spostati va rifatto.
            if (atlas.mends.Count > 0) { atlas.islands = isles; atlas.spawns = Scatter(isles, atlas.ports.ToList(), new Dice(map * 104_729 + 72)); }
            return atlas;
        }

        /// <summary>
        /// Se qualcosa non ci sta si girano i moli attorno all'isola finché ogni edificio trova il suo posto. Se non basta si rifà l'isola, nello stesso punto e non più grande.
        /// Null se va bene com'è. Con `target` si ripete il tentativo che era riuscito, senza cercare.
        /// </summary>
        static (Island isle, List<(double heading, Pt dock)> docks, Mend how, int shape, int attempt)? Fix(long map, Island isle, List<Port> ports, int sea, List<Island> isles, (int shape, int attempt)? target)
        {
            // Si prova su copie: gli altri mari e le altre isole si controllano nello stesso momento.
            var here = ports.Select(p => p.Copy()).ToList();
            var least = target != null ? int.MaxValue : Wrong(isle, here, sea);
            if (least == 0) return null;
            var best = (isle, docks: here.Select(p => (p.dockHeading, p.dock)).ToList(), how: Mend.None, shape: -1, attempt: 0);
            if (target?.shape < 0) return best;
            var luck = new Dice(map * 15_485_863 + isle.id * 97);
            // Nei mari lontani sullo scoglio del faro c'è anche una miniera d'oro con il suo paese: lì l'isola cresce quanto serve, senza stringere troppo il mare attorno.
            var tight = isle.rules >= 6 && sea > 1 && isle.id == 4;
            // Se nessuna forma va bene, dalle regole 6 si riprova con meno scogliera e pendii più dolci, sempre di più: su un'isola troppo rocciosa le strade non ci stanno.
            var usual = tight ? Shapes * 2 : Shapes;
            for (var shape = tight ? 1 : 0; shape <= usual + (isle.rules >= 6 ? Milder : 0) && least > 0; shape++)
            {
                var land = isle;
                if (shape > 0)
                {
                    var size = tight ? 40 + 3 * Math.Min(shape, usual) : isle.radius;
                    land = Data.MakeIsland(isle.id, isle.biome, isle.center, ShapeFor(size * 0.97, luck));
                    if (land.radius > size) continue;
                    if (tight && (Math.Max(Math.Abs(land.center.x), Math.Abs(land.center.z)) + land.radius + Margin * 0.6 > Half || isles.Exists(o => o.id != land.id && M.Distance(o.center, land.center) < o.radius + land.radius + Strait * 0.8))) continue;
                    land.rules = isle.rules;
                    if (shape > usual) { land.rocks = isle.rocks - 0.08 * (shape - usual); land.relief = isle.relief * (1 - 0.08 * (shape - usual)); }
                }
                for (var attempt = 0; attempt < (shape == 0 ? Turns : Turns / 2) && least > 0; attempt++)
                {
                    var turn = luck.Next() * M.TAU;
                    for (var i = 0; i < here.Count; i++)
                    {
                        var heading = turn + (i + luck.Between(-0.18, 0.18)) / here.Count * M.TAU;
                        here[i].dockHeading = M.Atan2(M.Sin(heading), M.Cos(heading));
                        here[i].dock = Data.DockAt(land, here[i].dockHeading);
                    }
                    if (target != null && target != (shape, attempt)) continue;
                    if (here.Any(a => here.Any(b => a != b && M.Distance(a.dock, b.dock) < DocksApart))) continue;
                    var wrong = target != null ? 0 : Wrong(land, here, sea, least);
                    if (wrong >= least) continue;
                    least = wrong;
                    best = (land, here.Select(p => (p.dockHeading, p.dock)).ToList(), shape == 0 ? Mend.Turned : tight ? Mend.Larger : Mend.Redrawn, shape, attempt);
                }
            }
            return best;
        }

        /// <summary>Quanti edifici, strade e porte non hanno trovato un posto buono. Un albero di troppo non conta: si toglie da solo.</summary>
        internal static int Wrong(Island isle, IEnumerable<Port> ports, int sea = 1, int enough = int.MaxValue)
        {
            // L'isola va guardata dov'è davvero e con i mestieri di quel mare: rilievi, alberi e ghiaia dipendono dal punto della mappa. Fino alle regole 5 si guardava sempre come se fosse nel primo.
            if (isle.rules < 6) sea = 1;
            var info = Seas.Of(sea);
            var at = sea == 1 ? new Pt(0, 0) : Chart.OriginOf(sea);
            if (sea > 1)
            {
                var model = isle;
                isle = new Island { id = Chart.IdIn(sea, model.id, Chart.IslandsEach), sea = sea, name = model.name, biome = model.biome, radius = model.radius, center = model.center.Plus(at), land = Array.ConvertAll(model.land, c => c.Moved(at)), rules = model.rules, relief = model.relief, woods = model.woods, rocks = model.rocks, crowd = model.crowd };
            }
            var there = ports.Select(model =>
            {
                var port = Seas.PortIn(model, info);
                (port.id, port.islandId, port.dock, port.dockHeading, port.name) = (Chart.IdIn(sea, model.id, Chart.PortsEach), Chart.IdIn(sea, model.islandId, Chart.IslandsEach), model.dock.Plus(at), model.dockHeading, "");
                port.sea = sea;
                return port;
            }).ToList();
            var wrong = 0;
            // Dalle regole 6 l'isola dev'essere giusta anche con le altre lavorazioni che i suoi porti possono imparare.
            for (var k = 0; k == 0 || wrong < enough /* oltre non serve: c'è già di meglio */ && isle.rules >= 6 && there.Exists(p => p.crafts.Length > k); k++)
            {
                if (k > 0) foreach (var p in there) p.step = p.crafts[(k - (p.native == null ? 1 : 0)) % p.crafts.Length];
                // Un controllo nuovo non fa rifare le isole già nate: vale dalle regole con cui è arrivato.
                wrong += Isole.Inspector.Look(new Isole.Land(isle, there)).Count(f => f.kind != Isole.Flaw.Kind.Tree && Isole.Inspector.Since(f.kind) <= isle.rules);
            }
            return wrong;
        }

        /// <summary>Come è venuta un'isola: giusta subito, con i moli girati, o disegnata da capo.</summary>
        public enum Mend { None, Turned, Redrawn, Larger }
        /// <summary>Le isole che si sono dovute correggere da sole.</summary>
        public readonly Dictionary<int, Mend> mends = new Dictionary<int, Mend>();
        /// <summary>Le correzioni fatte, da ripetere senza ricontrollare: regole, poi isola:forma:tentativo.</summary>
        public string plan;
        const int Shapes = 6;
        const int Turns = 16;
        const int Milder = 6;

        public static Atlas Generate(long map)
        {
            var dice = new Dice(map * 104_729 + 71);
            for (var tries = 0; tries < 400; tries++)
            {
                var atlas = Draw(dice);
                if (atlas != null) return atlas;
            }
            return First;
        }
    }
}
