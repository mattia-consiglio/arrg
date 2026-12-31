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
        public static Atlas Generate(long map, int rules)
        {
            var atlas = Generate(map);
            if (rules < 3 || atlas == First) return atlas;
            var isles = atlas.islands.ToList();
            for (var at = 0; at < isles.Count; at++)
            {
                var isle = isles[at];
                isle.rules = rules;
                var here = atlas.ports.Where(p => p.islandId == isle.id).ToList();
                var least = Wrong(isle, here);
                if (least == 0) continue;
                // Qualcosa non ci sta: si girano i moli attorno all'isola finché ogni edificio trova il suo posto. Se non basta si rifà l'isola, nello stesso punto e non più grande.
                var best = (isle, docks: here.Select(p => (p.dockHeading, p.dock)).ToList(), how: Mend.None);
                var luck = new Dice(map * 15_485_863 + isle.id * 97);
                for (var shape = 0; shape <= Shapes && least > 0; shape++)
                {
                    var land = isle;
                    if (shape > 0)
                    {
                        land = Data.MakeIsland(isle.id, isle.biome, isle.center, ShapeFor(isle.radius * 0.97, luck));
                        if (land.radius > isle.radius) continue;
                        land.rules = rules;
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
                        if (here.Any(a => here.Any(b => a != b && M.Distance(a.dock, b.dock) < DocksApart))) continue;
                        var wrong = Wrong(land, here);
                        if (wrong >= least) continue;
                        least = wrong;
                        best = (land, here.Select(p => (p.dockHeading, p.dock)).ToList(), shape == 0 ? Mend.Turned : Mend.Redrawn);
                    }
                }
                for (var i = 0; i < here.Count; i++) (here[i].dockHeading, here[i].dock) = best.docks[i];
                isles[at] = best.isle;
                atlas.mends[isle.id] = best.how;
            }
            // Chi naviga si sceglie guardando i porti: se si sono spostati va rifatto.
            if (atlas.mends.Count > 0) { atlas.islands = isles; atlas.spawns = Scatter(isles, atlas.ports.ToList(), new Dice(map * 104_729 + 72)); }
            return atlas;
        }

        /// <summary>Quanti edifici, strade e porte non hanno trovato un posto buono. Un albero di troppo non conta: si toglie da solo.</summary>
        internal static int Wrong(Island isle, IEnumerable<Port> ports)
        {
            var info = Seas.Of(1);
            var there = ports.Select(model =>
            {
                var port = Seas.PortIn(model, info);
                (port.id, port.islandId, port.dock, port.dockHeading, port.name) = (model.id, model.islandId, model.dock, model.dockHeading, "");
                return port;
            }).ToList();
            var wrong = 0;
            // Dalle regole 6 l'isola dev'essere giusta anche con le altre lavorazioni che i suoi porti possono imparare.
            for (var k = 0; k == 0 || isle.rules >= 6 && there.Exists(p => p.crafts.Length > k); k++)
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
        const int Shapes = 6;
        const int Turns = 16;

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
