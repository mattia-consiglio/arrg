using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Un'isola di prova: da quale numero nasce e con quali scelte. La fa lo stesso generatore delle isole vere, altrimenti non proverebbe niente.</summary>
    public sealed class Recipe
    {
        /// <summary>Da alzare quando cambia una regola che sposta qualcosa sulle isole: un codice vecchio allora può dare un'isola diversa.</summary>
        public const int Generator = Island.NewestRules;
        const string Mark = "ISOLA";
        const string Digits = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
        public const int MostPorts = 4;
        /// <summary>Quanti semi diversi ci sono.</summary>
        public const long Seeds = 32L * 32 * 32 * 32 * 32;

        public static readonly double[] Sizes = { 40, 62, 84, 106 };
        static readonly double[] reliefs = { 0.25, 1, 1.7 }, woods = { 0, 0.4, 1, 2.2 };
        static readonly int[] crowds = { 0, 6, 14 };
        /// <summary>I porti che nella prova stanno sull'isola, nell'ordine in cui si aggiungono: il primo è quello del giocatore.</summary>
        static readonly int[] slots = { 1, 5, 10, 9 };

        public long seed;
        /// <summary>La versione del generatore: un codice vecchio rifà l'isola con le regole di allora.</summary>
        public int rules = Generator;
        public Biome biome;
        /// <summary>Posizioni negli elenchi delle scelte.</summary>
        public int size = 2, shape = 1, relief = 1, coast = 1, ports = 2, wood = 2, crowd, level = 1;
        /// <summary>Il mestiere di ogni porto: il numero del porto vero da cui è preso, 0 a caso.</summary>
        public int[] trades = new int[MostPorts];
        /// <summary>Tutti i porti dell'isola sono del giocatore.</summary>
        public bool mine = true;
        /// <summary>Quanti porti non ci sono stati, tra quelli chiesti.</summary>
        public int Left { get; private set; }

        public Recipe Copy() { var r = (Recipe)MemberwiseClone(); r.trades = (int[])trades.Clone(); return r; }

        /// <summary>Un'isola qualunque.</summary>
        public static Recipe Any(Func<double> random)
        {
            int To(int n) => (int)(random() * n);
            // L'isola è grande quanto serve ai suoi porti, a volte un po' di più: un paese solo su un'isola enorme lascia tutto vuoto.
            var ports = 1 + To(MostPorts);
            return new Recipe
            {
                seed = (long)(random() * Seeds), biome = (Biome)To(4), size = Math.Min(Sizes.Length - 1, ports - 1 + (random() < 0.3 ? 1 : 0)), shape = To(3), relief = To(3), coast = To(3), ports = ports, wood = To(4), crowd = To(3), level = To(5),
                trades = Enumerable.Range(0, MostPorts).Select(_ => To(11)).ToArray(), mine = random() < 0.5,
            };
        }

        // --- Il codice da copiare ---

        /// <summary>Tutto in una riga: versione del generatore, numero di partenza e scelte.</summary>
        public string Code
        {
            get
            {
                var number = "";
                for (long left = seed, i = 0; i < 5; i++, left /= 32) number = Digits[(int)(left % 32)] + number;
                var choices = new[] { (int)biome, size, shape, relief, coast, ports, wood, crowd, level, mine ? 1 : 0 }.Concat(trades);
                return $"{Mark}-{rules}-{number}-{string.Concat(choices.Select(c => Digits[c]))}";
            }
        }

        /// <summary>Legge un codice, anche con spazi attorno o in minuscolo. Null se non è un codice.</summary>
        public static Recipe Read(string code, out int generator)
        {
            generator = 0;
            var parts = (code ?? "").Trim().ToUpperInvariant().Split('-');
            if (parts.Length != 4 || parts[0] != Mark || !int.TryParse(parts[1], out generator) || parts[2].Length != 5 || parts[3].Length != 10 + MostPorts) return null;
            var c = parts[3].Select(x => Digits.IndexOf(x)).ToArray();
            var n = parts[2].Select(x => Digits.IndexOf(x)).ToArray();
            var most = new[] { 3, Sizes.Length - 1, 2, reliefs.Length - 1, 2, MostPorts, woods.Length - 1, crowds.Length - 1, 4, 1, 10, 10, 10, 10 };
            if (n.Any(x => x < 0) || c.Where((x, i) => x < 0 || x > most[i]).Any() || c[5] < 1) return null;
            return new Recipe
            {
                rules = Math.Max(1, Math.Min(Generator, generator)), seed = n.Aggregate(0L, (sum, x) => sum * 32 + x), biome = (Biome)c[0], size = c[1], shape = c[2], relief = c[3], coast = c[4], ports = c[5], wood = c[6], crowd = c[7], level = c[8], mine = c[9] == 1,
                trades = c.Skip(10).ToArray(),
            };
        }

        // --- La mappa ---

        /// <summary>
        /// L'isola di prova al centro del mare, e le altre tre lontane, agli angoli. I moli si provano girati in più modi: vale il primo in cui
        /// ogni edificio ha il suo posto. Se non basta si toglie un porto, e se anche uno solo sta stretto si tiene il modo meno peggio.
        /// </summary>
        public Atlas Draw()
        {
            // Un codice vecchio rifà la sua isola, difetti compresi.
            if (rules < 3) return Draw(ports, -1);
            // Prima di togliere un porto si cambia forma all'isola, poi la si fa un po' più grande.
            if (rules >= 5 && Fit() is Atlas whole) return whole;
            Atlas best = null;
            var (least, left, how) = (int.MaxValue, 0, Atlas.Mend.None);
            for (var shape = 0; shape <= Shapes && least > 0; shape++)
                for (var wanted = shape == 0 ? (rules >= 5 && ports > 1 ? ports - 1 : ports) : best == null ? ports : ports - left; wanted > 0; wanted--)
                {
                    for (var attempt = 0; attempt < Turns; attempt++)
                    {
                        var atlas = Draw(wanted, attempt, shape);
                        if (atlas == null) continue;
                        var wrong = Atlas.Wrong(atlas.islands[0], atlas.ports);
                        // Un porto in meno non è un pareggio: si preferisce tenerne di più.
                        if (wrong < least) (best, least, left, how) = (atlas, wrong, ports - wanted, shape > 0 ? Atlas.Mend.Redrawn : attempt > 0 || wanted < ports ? Atlas.Mend.Turned : Atlas.Mend.None);
                        if (wrong == 0) break;
                    }
                    if (least == 0 || shape > 0) break;
                }
            // Su certe isole minuscole non c'è posto nemmeno per un paese solo: crescono poco per volta finché ci sta.
            if (rules >= 6)
                for (var step = 1; step <= 7 && least > 0; step++)
                    for (var attempt = 0; attempt < Turns / 2 && least > 0; attempt++)
                    {
                        var wanted = Math.Max(1, ports - left);
                        var atlas = Draw(wanted, attempt, Shapes + step, 1 + step * 0.08);
                        if (atlas == null) continue;
                        var wrong = Atlas.Wrong(atlas.islands[0], atlas.ports);
                        if (wrong < least) (best, least, left, how) = (atlas, wrong, ports - wanted, Atlas.Mend.Larger);
                    }
            Left = left;
            if (best != null && how != Atlas.Mend.None) best.mends[1] = how;
            return best;
        }
        const int Turns = 6, Shapes = 6;
        static readonly double[] growths = { 1, 1, 1, 1.08, 1.17, 1.28 };

        /// <summary>Tutti i porti chiesti, ognuno al suo posto e senza niente di sbagliato. Null se non c'è modo.</summary>
        Atlas Fit()
        {
            for (var g = 0; g < growths.Length; g++)
                for (var attempt = 0; attempt < (g == 0 ? Turns : Turns / 2); attempt++)
                {
                    var atlas = Draw(ports, attempt, g, growths[g]);
                    if (atlas == null || Atlas.Wrong(atlas.islands[0], atlas.ports) > 0) continue;
                    Left = 0;
                    if (g + attempt > 0) atlas.mends[1] = growths[g] > 1 ? Atlas.Mend.Larger : g > 0 ? Atlas.Mend.Redrawn : Atlas.Mend.Turned;
                    return atlas;
                }
            return null;
        }

        Atlas Draw(int wanted, int attempt, int redo = 0, double grow = 1)
        {
            var dice = new Atlas.Dice(seed * 104_729 + 71 + redo * 7_368_787L);
            var isle = Data.MakeIsland(1, biome, new Pt(0, 0), Outline(dice, grow));
            isle.relief = reliefs[relief];
            isle.woods = woods[wood];
            isle.rocks = coast - 1;
            isle.crowd = crowds[crowd];
            isle.rules = rules;
            var islands = new List<Island> { isle };
            foreach (var model in Data.Islands.Where(i => i.id != 1))
                islands.Add(Data.MakeIsland(model.id, model.biome, new Pt(model.id == 2 ? 420 : model.id == 3 ? 420 : -420, model.id == 2 ? 420 : -420), model.land.Select(c => new Circle(c.x - model.center.x, c.z - model.center.z, c.r))));

            // I moli delle isole vere stanno sempre a questa distanza.
            var here = new List<(double heading, Pt dock)>();
            var luck = new Atlas.Dice(seed * 15_485_863 + wanted * 97 + attempt * 7919);
            if (attempt < 0)
                for (; ; wanted--)
                {
                    for (var tries = 0; tries < 60; tries++)
                    {
                        here.Clear();
                        var turn = dice.Next() * M.TAU;
                        for (var i = 0; i < wanted; i++)
                        {
                            var heading = turn + (i + dice.Between(-0.18, 0.18)) / wanted * M.TAU;
                            heading = M.Atan2(M.Sin(heading), M.Cos(heading));
                            here.Add((heading, Data.DockAt(isle, heading)));
                        }
                        if (!here.Any(a => here.Any(b => a.heading != b.heading && M.Distance(a.dock, b.dock) < Atlas.DocksApart))) break;
                        if (tries == 59) here.Clear();
                    }
                    if (here.Count > 0) { Left = ports - wanted; break; }
                }
            else for (var tries = 0; ; tries++)
            {
                if (tries == 60) return null;
                here.Clear();
                var turn = luck.Next() * M.TAU;
                for (var i = 0; i < wanted; i++)
                {
                    var heading = turn + (i + luck.Between(-0.18, 0.18)) / wanted * M.TAU;
                    heading = M.Atan2(M.Sin(heading), M.Cos(heading));
                    here.Add((heading, Data.DockAt(isle, heading)));
                }
                if (!here.Any(a => here.Any(b => a.heading != b.heading && M.Distance(a.dock, b.dock) < Atlas.DocksApart))) break;
            }

            var list = new List<Port>();
            foreach (var model in Data.Ports)
            {
                var slot = Array.IndexOf(slots, model.id);
                if (slot >= 0 && slot < here.Count)
                {
                    var kind = trades[slot] > 0 ? trades[slot] : 1 + (int)(dice.Next() * 10);
                    var port = Data.Ports.First(p => p.id == kind).Copy();
                    (port.id, port.islandId, port.dockHeading, port.dock) = (model.id, 1, here[slot].heading, here[slot].dock);
                    port.owner = slot == 0 || mine ? Owner.Player : Owner.Enemy;
                    if (level > 0) { port.levels[(int)WorksId.Step] = level; port.levels[(int)WorksId.Store] = level; }
                    list.Add(port);
                }
                else
                {
                    var port = model.Copy();
                    // Un porto tolto dalla sua isola perché non ci sta torna su un'altra, ben distante dagli altri.
                    if (port.islandId == 1) port.islandId = 2;
                    var its = islands.First(i => i.id == port.islandId);
                    var others = list.Where(p => p.islandId == its.id).Select(p => p.dock).ToList();
                    port.dockHeading = Enumerable.Range(0, 32).Select(i => i / 32.0 * M.TAU - M.PI).OrderByDescending(h => others.Count == 0 ? Math.Cos(h - model.dockHeading) : others.Min(o => M.Distance(o, Data.DockAt(its, h)))).First();
                    port.dock = Data.DockAt(its, port.dockHeading);
                    list.Add(port);
                }
            }
            return new Atlas { islands = islands, ports = list, spawns = new List<EnemySpawn>() };
        }

        List<Circle> Outline(Atlas.Dice dice, double grow)
        {
            var full = Sizes[size] * dice.Between(0.94, 1.04) * grow;
            // Frastagliata è la forma delle isole vere.
            if (shape == 1) return Atlas.ShapeFor(full, dice);
            var list = new List<Circle>();
            var turn = dice.Next() * M.TAU;
            if (shape == 0)
            {
                list.Add(new Circle(0, 0, full * 0.78));
                for (var i = 0; i < 6; i++)
                {
                    var angle = turn + (i + dice.Between(-0.3, 0.3)) / 6 * M.TAU;
                    var r = full * dice.Between(0.3, 0.42);
                    list.Add(new Circle(M.Sin(angle) * (full - r), M.Cos(angle) * (full - r), r));
                }
                return list;
            }
            for (var i = -3; i <= 3; i++)
            {
                var r = full * dice.Between(0.3, 0.4) * (1 - Math.Abs(i) * 0.09);
                double along = i / 3.0 * (full - full * 0.26), aside = dice.Between(-0.14, 0.14) * full;
                list.Add(new Circle(M.Sin(turn) * along + M.Cos(turn) * aside, M.Cos(turn) * along - M.Sin(turn) * aside, r));
            }
            return list;
        }
    }
}
