using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public sealed class Reward
    {
        public double gold;
        public (Good id, double amount)[] goods = new (Good, double)[0];
        /// <summary>Un livello di equipaggiamento già montato.</summary>
        public GearId? gear;
        /// <summary>Un vantaggio che resta per sempre, a parole.</summary>
        public string perk;
        public Reward(double gold, params (Good, double)[] goods) { this.gold = gold; this.goods = goods; }
    }

    /// <summary>Ciò che resta salvato delle missioni.</summary>
    public sealed class MissionLog
    {
        /// <summary>Compiute, nell'ordine in cui è successo.</summary>
        public List<string> met = new List<string>();
        /// <summary>Quelle di cui si è già preso il premio.</summary>
        public List<string> claimed = new List<string>();
        /// <summary>Quante volte è successo ciò che non lascia traccia nel mondo. `sunk-2` sono le navi di livello 2 affondate dal giocatore o da chi lo segue.</summary>
        public Dictionary<string, int> counts = new Dictionary<string, int>();
        /// <summary>Le missioni che esistevano: quelle aggiunte dopo si danno per fatte a chi le ha già superate.</summary>
        public List<string> known = new List<string>();
        /// <summary>Quelle a scelta che il giocatore ha accettato. Null nelle partite di quando partivano da sole.</summary>
        public List<string> taken = new List<string>();
        /// <summary>Quelle a scelta già viste nell'elenco: le altre si segnalano come nuove.</summary>
        public List<string> seen = new List<string>();
        /// <summary>Le scene della storia già viste: ognuna si racconta una volta sola.</summary>
        public List<string> told = new List<string>();
        public MissionLog Copy() => new MissionLog
        {
            met = met.ToList(), claimed = claimed.ToList(), counts = new Dictionary<string, int>(counts), known = known.ToList(), taken = taken?.ToList(), seen = seen.ToList(), told = told.ToList(),
        };
    }

    /// <summary>Dove si compie una missione. `shipId`: la nave da raggiungere, se in questo momento si vede.</summary>
    public sealed class Aim
    {
        public Pt at;
        public int? shipId;
        public Aim(Pt at, int? shipId = null) { this.at = at; this.shipId = shipId; }
    }

    /// <summary>`Free` si può accettare, `Locked` non ancora.</summary>
    public enum MissionState { Done, Taken, Free, Locked }
    /// <summary>Perché un premio non si può riscuotere adesso.</summary>
    public enum ClaimProblem { None, Sunk, Hold, Gear }

    public sealed class Mission
    {
        public string id, title;
        public int chapter;
        public Func<Game, string> text;
        public Reward reward;
        public Func<Game, bool> met;
        /// <summary>A scelta: si può accettare quando sono compiute queste missioni, e con la nave a questo livello. Null se fa parte della storia.</summary>
        public string[] after;
        public int level;
        /// <summary>A che punto si è, e quanto serve.</summary>
        public Func<Game, (double now, double goal)> progress;
        public Func<Game, Aim> aim;
        public bool Story => after == null;
    }

    /// <summary>
    /// Le missioni sono righe di `All`: aggiungerne una non chiede altre regole. La principale è la prima della storia
    /// non ancora compiuta, ed è sempre in corso; le altre le accetta il giocatore, quando ne ha i requisiti. Si compiono solo
    /// quelle in corso, ma ciò che si è già fatto conta. I premi aspettano finché il giocatore non li riscuote.
    /// </summary>
    public sealed class Missions
    {
        /// <summary>Ogni capitolo ha un nome, e un livello da cui non insegna più niente a una partita cominciata prima delle missioni.</summary>
        public static readonly (string name, double outgrown)[] Chapters =
        {
            ("Primi passi", 4), ("Il primo porto", 7), ("La tua isola", 10), ("Signore del mare", double.PositiveInfinity), ("Oltre il Mare di Casa", double.PositiveInfinity),
        };

        // --- Domande sul mondo ---

        static int AdmiralsBeaten(Game game) => game.world.seas.Count(s => s.beaten);
        /// <summary>L'ammiraglio di un mare, se si è fatto vedere.</summary>
        static Ship AdmiralOf(Game game, int sea) => sea <= game.world.seas.Count ? game.world.ShipBy(game.world.seas[sea - 1].bossId) : null;
        static List<Port> PortsOf(Game game, Island island) => game.world.ports.FindAll(p => p.islandId == island.id);
        static int Held(Game game, Island island) => PortsOf(game, island).Count(p => p.owner == Owner.Player);
        static bool IsWhole(Game game, Island island) => PortsOf(game, island).TrueForAll(p => p.owner == Owner.Player);
        /// <summary>Quante isole intere chiede la missione, contando quella di partenza.</summary>
        static int Isles => Data.Gentle ? 3 : 2;
        /// <summary>Con un porto solo non è una conquista a pezzi.</summary>
        static bool IsLarge(Game game, Island island) => PortsOf(game, island).Count > 1;
        static bool IsFar(Game game, Island island) => PortsOf(game, island).Exists(p => p.far);

        /// <summary>L'isola grande più vicina a essere tutta del giocatore.</summary>
        static Island ClosestToWhole(Game game, bool far = false, bool away = false) =>
            game.world.islands.Where(i => IsLarge(game, i) && !(away && IsHomeland(game, i)) && !IsWhole(game, i) && (!far || IsFar(game, i))).OrderBy(i => PortsOf(game, i).Count - Held(game, i)).ThenByDescending(i => Held(game, i)).FirstOrDefault();

        static Pt Here(Game game) => game.Player ?? game.NearestPort().dock;

        /// <summary>Il porto nemico più debole, e a parità il più vicino.</summary>
        static Port WeakestPort(Game game, Func<Port, bool> wanted = null) =>
            game.world.ports.Where(p => p.owner == Owner.Enemy && (wanted == null || wanted(p))).OrderBy(p => p.defence.level).ThenBy(p => M.Distance(p.dock, Here(game))).FirstOrDefault();
        static Port PortOnClosest(Game game, bool far = false, bool away = false)
        {
            var island = ClosestToWhole(game, far, away);
            return island == null ? null : WeakestPort(game, p => p.islandId == island.id);
        }

        /// <summary>Da questa distanza si indicano i difensori uno per uno, prima il porto.</summary>
        const double Assault = 90;

        /// <summary>Nella nebbia non si svela dov'è: si indica la zona in cui naviga di solito.</summary>
        static Aim AtSea(Game game, Ship ship) => game.Sees(ship) ? new Aim(ship, ship.id) : new Aim(ship.home);

        static Aim AtPort(Game game, Port port)
        {
            if (port == null) return null;
            var guard = game.GuardsOf(port.id).OrderBy(g => M.Distance(g, Here(game))).FirstOrDefault();
            return port.owner == Owner.Enemy && guard != null && M.Distance(port.dock, Here(game)) < Assault && game.Sees(guard) ? AtSea(game, guard) : new Aim(port.dock);
        }
        static Aim AtAdmiral(Game game, int sea)
        {
            var admiral = AdmiralOf(game, sea);
            return admiral != null ? AtSea(game, admiral) : AtPort(game, WeakestPort(game, p => p.sea == sea));
        }
        static Aim AtHome(Game game) => new Aim(game.NearestPort().dock);
        static Aim AtYard(Game game)
        {
            var yard = game.OwnPorts.Where(p => p.shipyard).OrderBy(p => M.Distance(p.dock, Here(game))).FirstOrDefault();
            return yard == null ? null : new Aim(yard.dock);
        }

        /// <summary>Una nave in mare aperto alla portata del giocatore: la più debole, poi la più vicina. Con `level` solo di quel livello.</summary>
        static Aim Prey(Game game, int? level = null)
        {
            var picked = game.Player == null ? null : game.world.ShipBy(game.Player.targetId);
            var from = Here(game);
            bool Roams(Ship s) => s.owner == Owner.Enemy && s.guards == null && s.raids == null && !s.brawler && !s.IsBeast && s.category != Category.Boss && (level == null || s.level == level);
            // Finché ne insegue una si resta su quella.
            var best = picked != null && Roams(picked) ? picked : game.world.ships.Where(Roams).OrderBy(s => s.level).ThenBy(s => M.Distance(s.home, from)).ThenBy(s => s.id).FirstOrDefault();
            return best == null ? null : AtSea(game, best);
        }

        static Aim AtLair(Game game)
        {
            var from = Here(game);
            var known = game.world.lairs.FindAll(l => game.vision.Knows(l.At));
            var best = (known.Count > 0 ? known : game.world.lairs).OrderBy(l => l.level).ThenBy(l => M.Distance(l.At, from)).FirstOrDefault();
            if (best == null) return null;
            var beast = game.world.ShipBy(best.shipId);
            return beast != null && game.Sees(beast) ? AtSea(game, beast) : new Aim(best.At);
        }

        /// <summary>Un serpente già emerso, o il covo più vicino oltre il primo mare in cui può arrivarne uno.</summary>
        static Aim AtSerpent(Game game)
        {
            var from = Here(game);
            var low = Data.Of(Category.Serpent).beast.low;
            var best = game.world.lairs.Where(l => l.sea > 1 && (game.lairs.ResidentOf(l)?.category == Category.Serpent || l.level >= low))
                .OrderBy(l => game.lairs.ResidentOf(l)?.category == Category.Serpent ? 0 : 1).ThenBy(l => M.Distance(l.At, from)).FirstOrDefault();
            if (best == null) return null;
            var beast = game.world.ShipBy(best.shipId);
            return beast != null && beast.category == Category.Serpent && game.Sees(beast) ? AtSea(game, beast) : new Aim(best.At);
        }

        static Aim AtBarrel(Game game)
        {
            var from = Here(game);
            var near = game.world.barrels.OrderBy(b => M.Distance(b.At, from)).FirstOrDefault();
            return near != null ? new Aim(near.At) : Prey(game);
        }

        /// <summary>Appena fuori dalla zona sicura, verso il largo.</summary>
        static Aim OpenSea(Game game)
        {
            var port = game.NearestPort();
            var far = port.safeRadius + 10;
            return new Aim(game.navigator.NearestSea(new Pt(port.dock.x + M.Sin(port.dockHeading) * far, port.dock.z + M.Cos(port.dockHeading) * far)));
        }

        /// <summary>Dove si fanno le assi: la segheria del giocatore più vicina, o la più debole ancora da prendere.</summary>
        static Port Sawmill(Game game) => game.OwnPorts.Where(p => p.step?.to == Good.Plank && p.Level(WorksId.Step) > 0).OrderBy(p => M.Distance(p.dock, Here(game))).FirstOrDefault() ?? WeakestPort(game, p => p.native?.to == Good.Plank);
        /// <summary>Le assi che si possono usare al cantiere: quelle nella stiva e quelle già lì.</summary>
        static double Planks(Game game) => (game.Player?.cargo[Good.Plank] ?? 0) + game.OwnPorts.Where(p => p.shipyard).Select(p => p.stock[Good.Plank]).DefaultIfEmpty(0).Max();
        static double PlanksFor(Category kind) => Data.NewShipNeeds(kind).Where(n => n.good == Good.Plank).Sum(n => n.amount);
        static string GetPlanks(Game game, double need) => Sawmill(game) is not Port saw ? $"Servono {need:0} assi" : saw.owner == Owner.Player ? $"Servono {need:0} assi: caricale a {saw.name}, la segheria" : $"Servono {need:0} assi: conquista {NameOf(game, saw)}, la segheria";
        /// <summary>Mancano le assi per la nave da guerra: prima si va a prenderle.</summary>
        public static bool LacksPlanks(Game game) => Planks(game) < PlanksFor(Category.Bomb);

        static int LevelOf(Game game) => game.Player?.level ?? 0;
        static int Tally(Game game, string what) => game.missions.log.counts.TryGetValue(what, out var n) ? n : 0;
        /// <summary>Un porto si nomina solo se si è già visto.</summary>
        static string NameOf(Game game, Port port) => port != null && game.vision.Knows(port.dock) ? port.name : "un porto nemico";

        static Mission Reach(Mission mission, int goal)
        {
            mission.title = "Arriva al livello " + goal;
            mission.met = g => LevelOf(g) >= goal;
            // Verso il livello dopo si contano i punti esperienza, altrimenti i livelli.
            mission.progress = g => g.Player != null && g.Player.level == goal - 1 ? (g.Player.xp, Progress.XpToNext(g.Player.level)) : (LevelOf(g), goal);
            mission.aim = g => Prey(g);
            return mission;
        }
        /// <summary>Un obiettivo di quantità.</summary>
        static Mission Amount(Mission mission, int goal, Func<Game, double> now)
        {
            mission.met = g => now(g) >= goal;
            mission.progress = g => (Math.Min(goal, now(g)), goal);
            return mission;
        }
        static Mission SinkOf(Mission mission, int level, int goal)
        {
            mission.title = $"Affonda {goal} navi di livello {level}";
            mission.text = g => "Contano anche quelle affondate da chi ti segue";
            mission.aim = g => Prey(g, level);
            return Amount(mission, goal, g => Tally(g, "sunk-" + level));
        }
        static (double, double) IslandProgress(Game game, bool far, bool away = false)
        {
            var island = ClosestToWhole(game, far, away);
            return island == null ? (0, 1) : (Held(game, island), PortsOf(game, island).Count);
        }

        /// <summary>La missione che insegna a ripartire dopo una sconfitta, e il conto di quando la sconfitta è arrivata.</summary>
        public const string Defeat = "sconfitta";
        public const string Serpent = "serpente";
        /// <summary>Il ricettario del mugnaio: si va dal cuoco, gli si porta il grano, si torna dal mugnaio.</summary>
        public const string Book = "ricettario";
        public const double BookGrain = 6;
        /// <summary>Chi ha riportato il ricettario mangia meglio: la ciurma consuma meno cibo.</summary>
        public double Appetite => log.claimed.Contains(Book) && Tally(game, Book) > 2 ? 0.9 : 1;
        static Port Mill(Game game) => game.world.ports.Find(p => p.sea == 1 && p.specialty == "Granai");
        /// <summary>Il nome scritto sulla mappa, tra parentesi, di un porto che la storia chiama in un altro modo.</summary>
        static string Here(Port port) => port == null ? "" : $" ({port.name})";
        static Port Kitchen(Game game) => game.world.ports.Find(p => p.sea == 1 && p.specialty.StartsWith("Bacino"));
        /// <summary>Dove bisogna essere adesso per il ricettario.</summary>
        static Port BookPort(Game game) => Tally(game, Book) is int at && (at == 2 || at == 1 && (game.Player?.cargo[Good.Grain] ?? 0) < BookGrain) ? Mill(game) : Kitchen(game);
        static bool IsHere(Game game, Port port) => port != null && port.owner == Owner.Player && game.Port == port;
        /// <summary>A che punto è una missione fatta di più passaggi: ognuno ha la sua scena.</summary>
        public int StageOf(string id) => id == Book ? Math.Min(2, Tally(game, Book)) : 0;
        /// <summary>Un passaggio del ricettario alla volta, ormeggiati nel porto giusto.</summary>
        void FollowBook()
        {
            if (Current?.id != Book || game.Player == null || game.InBattle) return;
            var at = Tally(game, Book);
            if (at == 0 && IsHere(game, Kitchen(game))) Count(Book);
            else if (at == 1 && IsHere(game, Kitchen(game)) && game.Player.cargo[Good.Grain] >= BookGrain) { game.Player.cargo[Good.Grain] -= BookGrain; Count(Book); }
            else if (at == 2 && IsHere(game, Mill(game))) Count(Book);
        }
        static bool IsHomeland(Game game, Island island) => PortsOf(game, island).Exists(Sieges.IsHome);

        static bool Beaten(Game game) => Tally(game, Defeat) > 0;
        /// <summary>Una propria perdita ancora in mare, la più vicina.</summary>
        static Barrel Wreck(Game game) => game.world.barrels.Where(b => b.lesson).OrderBy(b => M.Distance(b.At, Here(game))).FirstOrDefault();
        /// <summary>È il momento della sconfitta: la missione è in corso e non si è ancora affondati.</summary>
        public bool AwaitsDefeat => Teaching && !Beaten(game);
        public bool Teaching => Current?.id == Defeat && (game.story || (game.Player?.level ?? 0) <= Data.LearningLevel);

        public static readonly Mission[] All = Listed.Where(m => Data.Gentle || m.id != Defeat && m.id != Serpent && m.id != Book && m.id != "livello-3" && m.id != "livello-5").ToArray();
        static Mission[] Listed => new[]
        {
            new Mission
            {
                id = "salpa", chapter = 0, title = "Prendi il largo", reward = new Reward(30),
                text = g => "Tocca il mare fuori dalla zona sicura",
                met = g => g.Player != null && !g.Sheltered,
                aim = OpenSea,
            },
            new Mission
            {
                id = "affonda", chapter = 0, title = "Affonda la tua prima nave", reward = new Reward(60),
                text = g => "Cercane una sulla mappa e attaccala",
                met = g => g.world.tally.sunk > 0,
                aim = g => Prey(g),
            },
            new Mission
            {
                id = "bottino", chapter = 0, title = "Raccogli il bottino", reward = new Reward(0, (Good.Food, 6), (Good.Water, 6)),
                text = g => "Passa sopra i barili delle navi affondate",
                met = g => Tally(g, "barrels") > 0,
                aim = AtBarrel,
            },
            new Mission
            {
                id = "porto", chapter = 0, title = "Torna in porto", reward = new Reward(40, (Good.Plank, 3)),
                text = g => $"Attracca a {g.NearestPort().name}: la nave si ripara da sola",
                met = g => g.Player != null && g.Port != null && g.Player.hp >= Data.StatsFor(g.Player).maxHp - 0.5,
                aim = AtHome,
            },
            new Mission
            {
                id = Defeat, chapter = 0, title = "Un incontro al largo", reward = new Reward(80),
                text = g => Beaten(g) ? "Recupera i tuoi barili" : g.Sheltered ? "Prendi il largo: là fuori c'è una nave più forte di te" : "Una nave di livello 6 ti dà la caccia: è troppo forte, ma affondare non ti toglie il livello",
                met = g => !g.story && LevelOf(g) > Data.LearningLevel || g.Player != null && Beaten(g) && Wreck(g) == null,
                aim = g => Beaten(g) ? Wreck(g) is Barrel b ? new Aim(b.At) : null : g.Sheltered ? OpenSea(g) : null,
            },
            new Mission
            {
                id = "rinforza", chapter = 0, title = "Rinforza la nave", reward = new Reward(50),
                text = g => "In porto, dal Cantiere: servono oro e assi",
                // Chi ha venduto le assi del premio non deve restare fermo qui: all'inizio non saprebbe dove trovarne altre.
                met = g => LevelOf(g) > 2 || g.Player != null && g.Player.gear.Any(l => l > 0),
                aim = AtHome,
            },
            Reach(new Mission { id = "livello-2", chapter = 0, reward = new Reward(0) { gear = GearId.Guns }, text = g => "Affonda navi per guadagnare esperienza" }, 2),
            new Mission
            {
                id = "punti", chapter = 0, title = "Assegna i tuoi punti", reward = new Reward(40),
                text = g => "Scegli tra vita, attacco e stiva, poi conferma",
                met = g => g.Player != null && g.Player.level > 1 && Progress.FreePoints(g.Player) == 0,
            },
            new Mission
            {
                id = "affonda-2", chapter = 0, title = "Affonda una nave di livello 2", reward = new Reward(80),
                text = g => "Più forte, ma ora lo sei anche tu",
                met = g => Tally(g, "sunk-2") > 0,
                aim = g => Prey(g, 2),
            },
            Reach(new Mission { id = "livello-3", chapter = 0, reward = new Reward(80), text = g => "Affonda altre navi prima di attaccare i Granai" }, 3),
            SinkOf(new Mission { id = "cinque-1", chapter = 0, after = new[] { "affonda" }, reward = new Reward(100) }, 1, 5),
            Amount(new Mission
            {
                id = "dieci-barili", chapter = 0, after = new[] { "bottino" }, title = "Raccogli 10 barili", reward = new Reward(80, (Good.Rum, 6)),
                text = g => "Li lasciano le navi che affondi",
                aim = AtBarrel,
            }, 10, g => Tally(g, "barrels")),
            SinkOf(new Mission { id = "dieci-2", chapter = 0, after = new[] { "affonda-2" }, reward = new Reward(250, (Good.Plank, 4)) }, 2, 10),
            new Mission
            {
                id = "conquista", chapter = 1, title = "Conquista un porto", reward = new Reward(100, (Good.Plank, 8)),
                text = g => $"Batti le difese di {NameOf(g, WeakestPort(g))}, poi tocca Conquista",
                met = g => g.OwnPorts.Count > 1,
                aim = g => AtPort(g, WeakestPort(g)),
            },
            Amount(new Mission
            {
                id = "tre-porti", chapter = 1, after = new[] { "conquista" }, title = "Conquista 3 porti", reward = new Reward(200, (Good.Ingot, 2)),
                text = g => "Più porti hai, più mercantili puoi avere",
                aim = g => AtPort(g, WeakestPort(g)),
                // Quello di partenza non conta.
            }, 3, g => g.OwnPorts.Count - 1),
            new Mission
            {
                id = "migliora", chapter = 1, after = new[] { "conquista" }, title = "Migliora un porto", reward = new Reward(80),
                text = g => "Entra in un tuo porto e migliora una risorsa, il magazzino o le torri",
                met = g => g.OwnPorts.Exists(p => p.Level(WorksId.Store) > 1 || p.Level(WorksId.Work) > 1 || p.Level(WorksId.Step) > (Seas.Ready(p) ? 1 : 0) || p.Level(WorksId.Tower) > 0),
                aim = AtHome,
            },
            new Mission
            {
                id = "cantiere", chapter = 1, title = "Prendi un porto con cantiere", reward = new Reward(150),
                text = g => $"Solo lì si costruiscono navi: punta su {NameOf(g, WeakestPort(g, p => p.shipyard))}",
                met = g => g.OwnPorts.Exists(p => p.shipyard),
                aim = g => AtPort(g, WeakestPort(g, p => p.shipyard)),
            },
            new Mission
            {
                id = Book, chapter = 1, title = "Il ricettario perduto", reward = new Reward(0) { perk = "La ciurma mangia il 10% in meno" },
                text = g =>
                {
                    var port = BookPort(g);
                    if (port != null && port.owner != Owner.Player) return $"Prima conquista {port.name}";
                    var at = Tally(g, Book);
                    return at == 0 ? $"Vai dal cuoco, al Bacino{Here(Kitchen(g))}" : at == 1 ? $"Porta {BookGrain:0} sacchi di grano dai Granai{Here(Mill(g))} al Bacino{Here(Kitchen(g))}" : $"Riporta il ricettario ai Granai{Here(Mill(g))}";
                },
                met = g => Tally(g, Book) > 2 || Mill(g) == null || Kitchen(g) == null,
                aim = g => AtPort(g, BookPort(g)),
            },
            new Mission
            {
                id = "prime-assi", chapter = 1, title = "Prendi le prime assi", reward = new Reward(120),
                text = g => Sawmill(g) is Port saw && saw.owner == Owner.Player ? $"A {saw.name} si fanno da sole: caricale dal Magazzino" : $"Le fa la segheria: conquista {NameOf(g, Sawmill(g))}",
                met = g => g.Port != null && Sawmill(g) == g.Port && g.Player.cargo[Good.Plank] >= 1,
                aim = g => AtPort(g, Sawmill(g)),
            },
            new Mission
            {
                id = "mercantile", chapter = 1, title = "Costruisci un mercantile", reward = new Reward(120),
                // Il primo si può pagare anche tutto in oro.
                text = g => Planks(g) >= PlanksFor(Category.Cargo) ? "Dal Cantiere di un porto che costruisce navi" : $"Dal Cantiere, tutto in oro. {GetPlanks(g, PlanksFor(Category.Cargo)).Replace("Servono", "Oppure con")}",
                met = g => g.Traders > 0,
                aim = AtYard,
            },
            Reach(new Mission { id = "livello-4", chapter = 2, reward = new Reward(150, (Good.Ingot, 3)), text = g => "Potrai ricercare lo Scatto, per inseguire e per scappare" }, 4),
            new Mission
            {
                id = "isola", chapter = 2, title = "Prendi un'isola intera", reward = new Reward(250, (Good.Plank, 10), (Good.Ingot, 3)),
                text = g =>
                {
                    var island = ClosestToWhole(g, false, Data.Gentle);
                    return island != null && Held(g, island) > 0 ? $"Conquista tutti i porti di {island.name}" : "Conquista tutti i porti di un'isola grande";
                },
                // Quella di partenza non conta: di solito è già tutta del giocatore.
                met = g => g.world.islands.Exists(i => IsLarge(g, i) && IsWhole(g, i) && !(Data.Gentle && IsHomeland(g, i))),
                progress = g => IslandProgress(g, false, Data.Gentle),
                aim = g => AtPort(g, PortOnClosest(g, false, Data.Gentle)),
            },
            Reach(new Mission { id = "livello-5", chapter = 2, reward = new Reward(200), text = g => "Affonda navi più forti: danno più esperienza" }, 5),
            new Mission
            {
                id = "guerra", chapter = 2, after = new[] { "cantiere" }, level = 4, title = "Aggiungi una nave da guerra", reward = new Reward(200, (Good.Cannon, 1)),
                text = g => LacksPlanks(g) ? GetPlanks(g, PlanksFor(Category.Bomb)) : "Costruisci al Cantiere un Vascello o una Bombarda: combatte con te",
                met = g => g.squadron.Ships.Count > 0,
                aim = g => LacksPlanks(g) && Sawmill(g) is Port saw ? AtPort(g, saw) : AtYard(g),
            },
            new Mission
            {
                id = "mostro", chapter = 2, after = new[] { "conquista" }, level = 4, title = "Batti un mostro", reward = new Reward(250, (Good.Ration, 6)),
                text = g => "Cercane uno alla tua portata nel suo covo",
                met = g => g.world.tally.beasts > 0,
                aim = AtLair,
            },
            Amount(new Mission
            {
                id = "cinque-mostri", chapter = 2, after = new[] { "mostro" }, level = 6, title = Data.Gentle ? "Batti 3 mostri" : "Batti 5 mostri", reward = new Reward(500, (Good.Cannon, 1)),
                text = g => "Ognuno lascia un trofeo che si vende bene",
                aim = AtLair,
            }, Data.Gentle ? 3 : 5, g => g.world.tally.beasts),
            Reach(new Mission { id = "livello-8", chapter = 3, reward = new Reward(400, (Good.Cannon, 2)), text = g => "Le navi più lontane da casa valgono di più" }, 8),
            new Mission
            {
                id = "due-isole", chapter = 3, title = Data.Gentle ? "Prendi tre isole intere" : "Prendi due isole intere", reward = new Reward(500, (Good.Ingot, 10)),
                text = g => "Un porto dopo l'altro, fino all'ultimo",
                met = g => AdmiralsBeaten(g) > 0 || g.world.islands.Count(i => IsWhole(g, i)) >= Isles,
                progress = g => (Math.Min(Isles, g.world.islands.Count(i => IsWhole(g, i))), Isles),
                aim = g => AtPort(g, PortOnClosest(g)),
            },
            new Mission
            {
                id = "ammiraglio", chapter = 3, title = "Affonda l'ammiraglio", reward = new Reward(1000, (Good.Bullion, 6)),
                text = g => AdmiralOf(g, 1) != null ? "È in mare: cerca la corona sulla mappa" : $"Si fa vedere quando hai {Seas.BossPorts} porti",
                met = g => AdmiralsBeaten(g) > 0,
                progress = g => (Math.Min(Seas.BossPorts, g.OwnPorts.Count(p => p.sea == 1)), Seas.BossPorts),
                aim = g => AtAdmiral(g, 1),
            },
            new Mission
            {
                id = "altro-mare", chapter = 4, title = "Passa in un altro mare", reward = new Reward(500, (Good.Cloth, 10)),
                text = g => "Il varco nelle mura è aperto: di là ti aspetta un porto amico",
                met = g => g.Player != null && Chart.SeaAt(g.Player) > 1,
                aim = g =>
                {
                    var landing = g.OwnPorts.Find(p => p.far);
                    return landing == null ? null : new Aim(landing.dock);
                },
            },
            new Mission
            {
                id = Serpent, chapter = 4, after = new[] { "altro-mare" }, level = 8, title = "Batti un serpente marino", reward = new Reward(600, (Good.Ingot, 6)),
                text = g => "Vive oltre il primo mare. Le sue scaglie servono per la corazza",
                met = g => Tally(g, Serpent) > 0,
                aim = AtSerpent,
            },
            new Mission
            {
                id = "isola-lontana", chapter = 4, title = "Un'isola intera, più lontano", reward = new Reward(800, (Good.Jewel, 2)),
                text = g => "Oltre il Mare di Casa, prendi tutti i porti di un'isola grande",
                met = g => g.world.islands.Exists(i => IsLarge(g, i) && IsFar(g, i) && IsWhole(g, i)),
                progress = g => IslandProgress(g, true),
                aim = g => AtPort(g, PortOnClosest(g, true)),
            },
            new Mission
            {
                id = "ammiraglio-2", chapter = 4, title = "Affonda il secondo ammiraglio", reward = new Reward(2000, (Good.Jewel, 6)),
                text = g => AdmiralOf(g, 2) != null ? "È in mare: cerca la corona sulla mappa" : $"Nel secondo mare si fa vedere quando hai {Seas.BossPorts} porti",
                met = g => AdmiralsBeaten(g) > 1,
                aim = g => AtAdmiral(g, 2),
            },
        };
        static readonly Mission[] story = All.Where(m => m.Story).ToArray();
        public static Mission By(string id) => Array.Find(All, m => m.id == id);

        /// <summary>Secondi tra un controllo e l'altro.</summary>
        const double Every = 0.25;

        public readonly MissionLog log = new MissionLog { known = All.Select(m => m.id).ToList() };
        double left;
        readonly Game game;
        public Missions(Game game) { this.game = game; }

        /// <summary>Riprende una partita. Una di prima delle missioni non riceve quelle che ha già superato, né i loro premi.</summary>
        internal void Resume(MissionLog old)
        {
            List<string> Existing(List<string> ids) => ids == null ? new List<string>() : ids.FindAll(id => By(id) != null);
            log.met = Existing(old?.met);
            log.claimed = Existing(old?.claimed);
            log.counts = old == null ? new Dictionary<string, int>() : new Dictionary<string, int>(old.counts);
            var veteran = AdmiralsBeaten(game) > 0;
            var done = All.Where(m => !(old?.known.Contains(m.id) ?? false) && !log.met.Contains(m.id))
                .Where(m => veteran && m.chapter < 4 || LevelOf(game) >= Chapters[m.chapter].outgrown || m.id != "salpa" && m.met(game)
                    // La lezione della sconfitta è arrivata dopo: chi è già più avanti non deve tornare indietro.
                    || m.id == Defeat && story.SkipWhile(x => x != m).Any(x => log.met.Contains(x.id))).ToList();
            foreach (var m in done)
            {
                log.met.Add(m.id);
                log.claimed.Add(m.id);
            }
            // Prima partivano da sole: quelle in corso restano in corso.
            log.taken = new List<string>();
            log.taken = old != null && old.taken == null ? All.Where(m => StateOf(m) == MissionState.Free).Select(m => m.id).ToList() : Existing(old?.taken);
            log.seen = Existing(old?.seen);
            log.told = old?.told?.ToList() ?? new List<string>();
        }

        /// <summary>La missione principale.</summary>
        public Mission Current => Array.Find(story, m => !log.met.Contains(m.id));

        /// <summary>Quelle a scelta in corso, nell'ordine in cui sono state accettate.</summary>
        public List<Mission> Sides => log.taken.Where(id => !log.met.Contains(id)).Select(By).ToList();

        /// <summary>Cosa serve per cominciare una missione, a parole.</summary>
        public List<(string text, bool ok)> NeedsOf(Mission mission)
        {
            var before = mission.after;
            if (before == null)
            {
                var at = Array.IndexOf(story, mission);
                before = at > 0 ? new[] { story[at - 1].id } : new string[0];
            }
            var needs = before.Select(id => ($"Compi «{By(id).title}»", log.met.Contains(id))).ToList();
            if (mission.level > 0) needs.Add(($"Nave al livello {mission.level}", LevelOf(game) >= mission.level));
            return needs;
        }

        public MissionState StateOf(Mission mission)
        {
            if (log.met.Contains(mission.id)) return MissionState.Done;
            if (mission.Story) return mission == Current ? MissionState.Taken : MissionState.Locked;
            if (log.taken.Contains(mission.id)) return MissionState.Taken;
            return mission.after.All(id => log.met.Contains(id)) && (mission.level == 0 || LevelOf(game) >= mission.level) ? MissionState.Free : MissionState.Locked;
        }

        List<Mission> Free => All.Where(m => StateOf(m) == MissionState.Free).ToList();
        /// <summary>Quante si possono accettare e il giocatore non le ha ancora viste nell'elenco.</summary>
        public int Fresh => Free.Count(m => !log.seen.Contains(m.id));
        public void MarkSeen() { foreach (var m in Free) if (!log.seen.Contains(m.id)) log.seen.Add(m.id); }

        public bool Accept(string id)
        {
            if (!Free.Exists(m => m.id == id)) return false;
            log.taken.Add(id);
            return true;
        }

        /// <summary>Chi la lascia può riprenderla: i conti già fatti restano.</summary>
        public void Leave(string id)
        {
            if (log.met.Contains(id)) return;
            log.taken.Remove(id);
            if (!log.seen.Contains(id)) log.seen.Add(id);
        }

        internal void Count(string what) => log.counts[what] = (log.counts.TryGetValue(what, out var n) ? n : 0) + 1;

        /// <summary>Le missioni compiute con il premio ancora da prendere.</summary>
        public List<Mission> Owed => log.met.Where(id => !log.claimed.Contains(id)).Select(By).ToList();

        internal void Step(double dt)
        {
            left -= dt;
            if (left > 0) return;
            left = Every;
            FollowBook();
            foreach (var mission in All)
            {
                if (StateOf(mission) != MissionState.Taken || !mission.met(game)) continue;
                log.met.Add(mission.id);
                game.world.events.Add(new GameEvent(EventType.Mission) { text = mission.id });
            }
        }

        /// <summary>Cosa impedisce di prendere un premio. Con `Hold` dice lo spazio che serve e quello libero, con `Gear` il livello che serve.</summary>
        public (ClaimProblem kind, double need, double free) Problem(Mission mission)
        {
            var player = game.Player;
            if (player == null) return (ClaimProblem.Sunk, 0, 0);
            var need = mission.reward.goods.Sum(g => g.amount * Data.Of(g.id).size);
            var free = Math.Max(0, Data.StatsFor(player).hold - Progress.CargoUsed(player.cargo));
            if (need > free && !Data.Learning(player)) return (ClaimProblem.Hold, need, free);
            // Come al cantiere, l'equipaggiamento non supera il livello della nave.
            var gear = mission.reward.gear;
            if (gear != null && player.gear[(int)gear.Value] >= player.level) return (ClaimProblem.Gear, player.gear[(int)gear.Value] + 1, 0);
            return (ClaimProblem.None, 0, 0);
        }

        /// <summary>Prende il premio di una missione compiuta, tutto o niente.</summary>
        public Reward Claim(string id)
        {
            var mission = Owed.Find(m => m.id == id);
            var player = game.Player;
            if (mission == null || player == null || Problem(mission).kind != ClaimProblem.None) return null;
            log.claimed.Add(id);
            player.gold += mission.reward.gold;
            game.Book("missioni", mission.reward.gold);
            foreach (var (good, amount) in mission.reward.goods) player.cargo[good] += amount;
            if (mission.reward.gear != null) game.FitGear(mission.reward.gear.Value);
            return mission.reward;
        }
    }
}
