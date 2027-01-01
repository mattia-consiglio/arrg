using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Ciò che si ricorda di un mare da una partita all'altra. Porti, navi e rotte stanno con quelli degli altri mari.</summary>
    public sealed class SavedSea
    {
        public int number;
        /// <summary>Seme della sua mappa.</summary>
        public long map;
        /// <summary>Falso per il primo mare delle partite cominciate quando la mappa era uguale per tutti.</summary>
        public bool generated;
        public bool beaten;
        /// <summary>Regole delle sue isole, o 0 se sono quelle della partita: nei salvataggi più vecchi non c'era scritto.</summary>
        public int isles;
        /// <summary>Come si sono corrette le sue isole alla nascita: riaprendo si rifanno uguali senza ricontrollarle.</summary>
        public string plan;
        /// <summary>Secondi di attesa di ogni covo.</summary>
        public double[] lairs = new double[0];
        /// <summary>Dove stanno i covi del primo mare: x, z, raggio e livello di ognuno. Trovarli vuol dire provare tutte le rotte, e si fa una volta sola.</summary>
        public double[] dens = new double[0];
        /// <summary>Il mare già esplorato: un quadrato di caselle da un muro all'altro.</summary>
        public byte[] explored;
        /// <summary>Secondi di produzione ancora da recuperare, per i mari lasciati quando ognuno era una mappa a sé.</summary>
        public double owed;
    }

    /// <summary>Un mare appena nato, con le sue isole e i suoi porti.</summary>
    public sealed class Shore
    {
        public Sea sea;
        public List<Island> islands;
        public List<Port> ports;
        /// <summary>Le isole che si sono corrette da sole alla nascita, e come.</summary>
        public Dictionary<int, Atlas.Mend> mends;
        /// <summary>Chi ci vive. Si calcola solo quando il mare si apre.</summary>
        public Func<(List<Lair> lairs, List<EnemySpawn> spawns)> dwellers;

        /// <summary>Fa nascere un mare al suo posto nel mondo. Lo stesso numero di partenza dà sempre lo stesso mondo.</summary>
        public static Shore Found(int number, long firstMap, bool open, SavedSea saved = null, Recipe trial = null, int rules = 1)
        {
            var info = Seas.Of(number);
            if (number > 1) rules = !open ? Island.NewestRules : saved?.isles > 0 ? saved.isles : rules;
            // Un mare ancora chiuso, in un mondo che non è tra quelli controllati, si prende da uno che lo è: nasce subito e senza difetti.
            var world = number > 1 && !open && trial == null && !Worlds.Checked(firstMap) ? Worlds.Pick(firstMap) : firstMap;
            if (world != firstMap && saved != null) saved = new SavedSea { number = saved.number, map = Seas.MapOf(world, number), generated = true, beaten = saved.beaten };
            var map = saved?.map ?? (number == 1 ? firstMap : Seas.MapOf(world, number));
            var generated = saved?.generated ?? true;
            var atlas = trial != null && number == 1 ? trial.Draw() : generated ? Atlas.Generate(map, rules, number, saved?.plan ?? Worlds.PlanOf(world, number)) : Atlas.First;
            var at = Chart.OriginOf(number);
            var lands = number == 1 ? Names.Islands(map, Chart.IslandsEach) : Names.FarIslands(firstMap, number, Chart.IslandsEach);
            var harbours = number == 1 ? Names.Ports(map, Chart.PortsEach) : Names.FarPorts(firstMap, number, Chart.PortsEach);
            return new Shore
            {
                mends = atlas.mends.ToDictionary(m => Chart.IdIn(number, m.Key, Chart.IslandsEach), m => m.Value),
                sea = new Sea { info = info, map = map, generated = generated, rules = rules, plan = atlas.plan, open = open, beaten = saved?.beaten ?? false },
                islands = atlas.islands.Select((island, i) => new Island
                {
                    id = Chart.IdIn(number, island.id, Chart.IslandsEach), sea = number, name = lands[i], biome = island.biome, radius = island.radius,
                    center = island.center.Plus(at), land = Array.ConvertAll(island.land, c => c.Moved(at)), rules = trial?.rules ?? rules, relief = island.relief, woods = island.woods, rocks = island.rocks, crowd = island.crowd,
                }).ToList(),
                ports = atlas.ports.Select((model, i) =>
                {
                    var port = Seas.PortIn(model, info);
                    port.id = Chart.IdIn(number, model.id, Chart.PortsEach);
                    port.islandId = Chart.IdIn(number, model.islandId, Chart.IslandsEach);
                    port.sea = number;
                    port.name = harbours[i];
                    port.dock = model.dock.Plus(at);
                    port.openSide = 0;
                    // Oltre un varco chiuso non c'è ancora nessuno ad aspettare.
                    if (!open) port.owner = Owner.Enemy;
                    return port;
                }).ToList(),
                dwellers = () =>
                {
                    // La posa dei covi si calcola attorno al centro, com'è sempre stata: così non si spostano nelle partite già cominciate.
                    var lairs = Data.Gentle && number == 1 ? Monsters.HomeLairs(atlas, saved?.dens) : Monsters.PlaceLairs(map, atlas, info.rise, info.rule);
                    for (var i = 0; i < lairs.Count; i++)
                    {
                        var lair = lairs[i];
                        lair.x += at.x;
                        lair.z += at.z;
                        lair.id = Chart.IdIn(number, lair.id, Chart.LairsEach);
                        lair.sea = number;
                        lair.left = saved != null && i < saved.lairs.Length ? saved.lairs[i] : 0;
                    }
                    var spawns = atlas.spawns.Select(model =>
                    {
                        var spawn = model.Copy();
                        spawn.home = model.home.Plus(at);
                        spawn.level += info.rise;
                        spawn.fierce = model.level >= Data.AggressiveLevel;
                        return spawn;
                    }).ToList();
                    return (lairs, spawns);
                },
            };
        }
    }
}
