using System;
using System.Collections.Generic;
using System.Linq;
using static Arrg.Regole.Good;

namespace Arrg.Regole
{
    /// <summary>Ciò che distingue un mostro da una nave.</summary>
    public sealed class Beast
    {
        /// <summary>Quando esce: di notte, di giorno, o sempre se null.</summary>
        public bool? night;
        /// <summary>Livelli a cui si trova.</summary>
        public int low, high;
        /// <summary>Ciò che lascia.</summary>
        public Good good;
        public Style style;
        /// <summary>Colpi di un attacco.</summary>
        public int shots;
        /// <summary>Forza di un attacco intero rispetto alla bordata di una nave dello stesso livello.</summary>
        public double might;
        /// <summary>Raggio d'attacco, vita e ingombro rispetto a una nave dello stesso livello.</summary>
        public double reach, tough, bulk;
        public Beast(bool? night, int low, int high, Good good, Style style, int shots, double might, double reach, double tough, double bulk)
        {
            this.night = night; this.low = low; this.high = high; this.good = good; this.style = style; this.shots = shots;
            this.might = might; this.reach = reach; this.tough = tough; this.bulk = bulk;
        }
    }

    public sealed class CategoryInfo
    {
        public string name;
        /// <summary>Quota dei punti statistica, somma 1.</summary>
        public double life, attack, hold;
        public double speed;
        /// <summary>Larghezza dello scafo rispetto alla lunghezza.</summary>
        public double beam;
        /// <summary>Vita rispetto a una nave dello stesso livello.</summary>
        public double tough = 1;
        public Beast beast;
        public CategoryInfo(string name, double life, double attack, double hold, double speed, double beam)
        {
            this.name = name; this.life = life; this.attack = attack; this.hold = hold; this.speed = speed; this.beam = beam;
        }
    }

    public sealed class GoodInfo
    {
        public string name;
        /// <summary>Lasciata da un mostro: si vende ma non si compra.</summary>
        public bool rare;
        /// <summary>Prodotta da una filiera: si vende ma non si compra.</summary>
        public bool made;
        /// <summary>Spazio occupato da una unità.</summary>
        public double size = 1;
        /// <summary>Livello del giocatore che serve per produrla come passaggio successivo.</summary>
        public int level = 1;
        /// <summary>Consumo dell'equipaggio rispetto al cibo, 0 se è solo merce.</summary>
        public double use;
        /// <summary>Prezzo in un porto senza specialità.</summary>
        public double price;
        /// <summary>L'edificio in cui nasce, se ne ha uno.</summary>
        public string workshop;
    }

    /// <summary>Un materiale, quanto ne serve per il primo livello, e da quale livello si aggiunge.</summary>
    public struct Need
    {
        public Good good;
        public double amount;
        public int from;
        public Need(Good good, double amount, int from = 1) { this.good = good; this.amount = amount; this.from = from; }
    }

    /// <summary>
    /// Tutto ciò che si aggiunge al gioco senza scrivere nuove regole sta qui:
    /// categorie, valori delle navi, isole e nemici sono righe di dati.
    /// </summary>
    public static class Data
    {
        /// <summary>Da un'isola alla vicina una nave di livello 1 impiega circa mezzo minuto.</summary>
        public const double WorldSize = 1080;
        public const int BasePoints = 9;
        public const int MaxLookLevel = 10;
        /// <summary>Una sola statistica non può superare questa quota dei punti.</summary>
        public const double MaxStatShare = 0.7;
        public const double SafeRadius = 36;
        /// <summary>Entro questi metri dal molo di un proprio porto un tocco sul mare fa attraccare.</summary>
        public const double Docking = 30;
        public const int GoodCount = 31;

        static readonly CategoryInfo[] categories =
        {
            new CategoryInfo("Ammiraglio nemico", 0.6, 0.25, 0.15, 0.95, 0.34) { tough = 1.8 },
            new CategoryInfo("Ammiraglia", 0.35, 0.35, 0.3, 1, 0.3),
            new CategoryInfo("Fluyt", 0.15, 0.15, 0.7, 0.85, 0.38),
            new CategoryInfo("Bombarda", 0.2, 0.7, 0.1, 0.95, 0.28),
            new CategoryInfo("Vascello", 0.65, 0.25, 0.1, 0.8, 0.34),
            new CategoryInfo("Torre", 0.65, 0.35, 0, 0, 1),
            new CategoryInfo("Granchio gigante", 0.6, 0.4, 0, 0.4, 0.5) { beast = new Beast(false, 1, 9, Claw, Style.Claw, 1, 1.1, 1.04, 1.3, 1) },
            new CategoryInfo("Squalo martello", 0.5, 0.5, 0, 1.12, 0.5) { beast = new Beast(false, 1, 13, Tooth, Style.Ram, 1, 1, 0.42, 0.9, 0.8) },
            new CategoryInfo("Polpo gigante", 0.6, 0.4, 0, 0.35, 0.5) { beast = new Beast(false, 4, 99, Ink, Style.Slap, 2, 0.85, 1, 1.2, 1.1) },
            new CategoryInfo("Medusa luminosa", 0.55, 0.45, 0, 0.3, 0.5) { beast = new Beast(true, 1, 11, Glow, Style.Shock, 4, 0.75, 0.95, 1, 0.9) },
            new CategoryInfo("Rana pescatrice", 0.5, 0.5, 0, 1, 0.5) { beast = new Beast(true, 1, 99, Lamp, Style.Bite, 1, 0.8, 0.6, 1.1, 1) },
            new CategoryInfo("Serpente marino", 0.55, 0.45, 0, 0.8, 0.5) { beast = new Beast(null, 8, 99, Scale, Style.Spit, 2, 0.4, 1.05, 1.2, 1.1) },
            new CategoryInfo("Kraken", 0.6, 0.4, 0, 0.3, 0.5) { beast = new Beast(null, 20, 30, Heart, Style.Slap, 3, 0.9, 1.1, 3, 2) },
        };
        public static CategoryInfo Of(Category id) => categories[(int)id];
        public static bool IsBeast(Category id) => id >= Category.Crab;
        public static readonly Category[] Beasts = { Category.Crab, Category.Shark, Category.Octopus, Category.Jelly, Category.Angler, Category.Serpent, Category.Kraken };

        /// <summary>Nello stesso ordine dell'elenco `Good`.</summary>
        static readonly GoodInfo[] goods =
        {
            new GoodInfo { name = "Cibo", use = 1, price = 3 },
            new GoodInfo { name = "Acqua", use = 1, price = WaterPrice, workshop = "Sorgente" },
            new GoodInfo { name = "Rum", use = 0.5, price = 7, workshop = "Distilleria" },
            new GoodInfo { name = "Canna da zucchero", price = 2, workshop = "Piantagione" },
            new GoodInfo { name = "Legname", price = 4, workshop = "Boscaioli" },
            new GoodInfo { name = "Ferro", price = 8, workshop = "Miniera" },
            new GoodInfo { name = "Grano", made = true, price = 3, workshop = "Campi di grano" },
            new GoodInfo { name = "Farina", made = true, level = 2, price = 9, workshop = "Mulino" },
            new GoodInfo { name = "Gallette", made = true, level = 2, price = 14, workshop = "Forno" },
            new GoodInfo { name = "Assi", size = 2, made = true, level = 2, price = 13, workshop = "Segheria" },
            new GoodInfo { name = "Lingotti", made = true, level = 4, price = 26, workshop = "Fonderia" },
            new GoodInfo { name = "Cannoni", size = 4, made = true, level = 5, price = 130, workshop = "Fonderia di cannoni" },
            new GoodInfo { name = "Razioni da viaggio", made = true, level = 4, price = 32, workshop = "Affumicatoio" },
            new GoodInfo { name = "Cotone", made = true, price = 6, workshop = "Campi di cotone" },
            new GoodInfo { name = "Tela", made = true, level = 6, price = 26, workshop = "Tessitura" },
            new GoodInfo { name = "Oro grezzo", made = true, price = 16, workshop = "Miniera d'oro" },
            new GoodInfo { name = "Lingotti d'oro", made = true, level = 8, price = 60, workshop = "Zecca" },
            new GoodInfo { name = "Gioielli", made = true, level = 8, price = 190, workshop = "Oreficeria" },
            // Otto palle nello spazio di una cassa.
            new GoodInfo { name = "Palle di fortuna", size = 0.125, made = true, price = 0.8 },
            new GoodInfo { name = "Palle rinforzate", size = 0.125, made = true, price = 1 },
            new GoodInfo { name = "Palle di cannone", size = 0.125, made = true, level = 4, price = 1.5, workshop = "Fonderia di palle" },
            new GoodInfo { name = "Chela gigante", rare = true, price = 30 },
            new GoodInfo { name = "Dente di squalo", rare = true, price = 44 },
            new GoodInfo { name = "Inchiostro nero", rare = true, price = 64 },
            new GoodInfo { name = "Gelatina lucente", rare = true, price = 36 },
            new GoodInfo { name = "Lanterna abissale", rare = true, price = 80 },
            new GoodInfo { name = "Scaglia di serpente", rare = true, price = 110 },
            new GoodInfo { name = "Cuore del Kraken", rare = true, price = 4000 },
            new GoodInfo { name = "Perla di luna", rare = true, price = 260 },
            new GoodInfo { name = "Sale rosa", rare = true, price = 220 },
            new GoodInfo { name = "Osso di leviatano", rare = true, price = 240 },
        };
        public const double WaterPrice = 2;
        public const double RepairPrice = 0.4;
        public static GoodInfo Of(Good id) => goods[(int)id];

        /// <summary>Vendere rende questa parte del prezzo di acquisto.</summary>
        public const double SellShare = 0.5;

        /// <summary>Ciò che l'equipaggio consuma.</summary>
        public static readonly Good[] Supplies = { Food, Water, Rum };
        public static readonly Good[] AllGoods = Enumerable.Range(0, GoodCount).Select(i => (Good)i).ToArray();
        public static readonly Good[] CommonGoods = AllGoods.Where(id => !Of(id).rare).ToArray();
        /// <summary>Nascono solo dal secondo mare in poi.</summary>
        public static readonly Good[] FarGoods = { Cotton, Cloth, Nugget, Bullion, Jewel };
        public static bool IsFar(Good id) => id >= Cotton && id <= Jewel;
        /// <summary>Falso per le merci dei mostri e delle filiere.</summary>
        public static bool IsSold(Good id) => !Of(id).rare && !Of(id).made;
        /// <summary>Quanto cibo vale una unità: si mangiano in quest'ordine, quando il cibo è finito.</summary>
        public static readonly (Good id, double worth)[] Meals = { (Biscuit, 3), (Ration, 5) };
        public static Goods StartingGoods() => new Goods { [Food] = 12, [Water] = 12, [Rum] = 6, [Ball] = 60 };
        /// <summary>Danno e gittata rispetto a una palla vera.</summary>
        public static (double damage, double range) ShotOf(Good? ammo) => ammo == Bound ? (0.9, 0.96) : ammo == Scrap ? (0.75, 0.92) : (1, 1);
        public const double StartingMood = 80;

        public static readonly (string name, string effect, double price)[] Gear =
        {
            ("Scafo rinforzato", "vita", 70), ("Batteria navale", "attacco", 80), ("Velatura completa", "velocità", 60), ("Corazza di scaglie", "vita", 400),
        };
        /// <summary>Da questo livello in su porti e navi della flotta chiedono materiali: prima basta l'oro, o non si potrebbe cominciare.</summary>
        public const int MaterialsFrom = 3;

        /// <summary>
        /// Ciò che si costruisce con i prodotti delle filiere. Le quantità crescono con il livello.
        /// Tela, lingotti d'oro e gioielli si chiedono solo dove si possono fare.
        /// </summary>
        public static readonly Need[][] GearNeeds =
        {
            new[] { new Need(Plank, 2), new Need(Ingot, 1, 5), new Need(Jewel, 0.25, 12) },
            new[] { new Need(Plank, 1), new Need(Cannon, 0.5, 5), new Need(Jewel, 0.25, 12) },
            new[] { new Need(Plank, 2), new Need(Cloth, 2, 3), new Need(Jewel, 0.25, 12) },
            new[] { new Need(Scale, 1), new Need(Ingot, 3) },
        };
        static readonly Need[] traderNeeds = { new Need(Plank, 8) }, wardNeeds = { new Need(Plank, 10) }, bombNeeds = { new Need(Plank, 8) };
        /// <summary>Una nave nuova: mercantile, vascello o bombarda.</summary>
        public static Need[] NewShipNeeds(Category kind) => kind == Category.Cargo ? traderNeeds : kind == Category.Ward ? wardNeeds : bombNeeds;
        static readonly Need[] cargoLevel = { new Need(Plank, 2), new Need(Cloth, 1, 5) };
        static readonly Need[] wardLevel = { new Need(Plank, 2), new Need(Ingot, 1, 5) };
        static readonly Need[] bombLevel = { new Need(Plank, 2), new Need(Cannon, 0.25, 5) };
        /// <summary>Per far salire di livello una nave della flotta.</summary>
        public static Need[] ShipNeeds(Category kind) => kind == Category.Cargo ? cargoLevel : kind == Category.Ward ? wardLevel : bombLevel;
        /// <summary>Per migliorare magazzino e torri.</summary>
        public static readonly Need[] StoreNeeds = { new Need(Plank, 3), new Need(Ingot, 1, 5), new Need(Bullion, 0.5, 8) };
        public static readonly Need[] TowerNeeds = { new Need(Plank, 2), new Need(Cannon, 0.5, 5) };
        static Need[] Maker(double planks, Good? second = null, double amount = 0)
        {
            var list = new List<Need> { new Need(Plank, planks) };
            if (second != null) list.Add(new Need(second.Value, amount, 5));
            list.Add(new Need(Bullion, 0.5, 8));
            return list.ToArray();
        }
        /// <summary>Per migliorare la lavorazione di ogni merce: all'inizio assi, poi qualcosa che viene da un'altra filiera.</summary>
        public static readonly Dictionary<Good, Need[]> MakerNeeds = new Dictionary<Good, Need[]>
        {
            [Water] = Maker(3, Ingot, 1), [Cane] = Maker(3, Ingot, 1), [Rum] = Maker(3, Ingot, 2), [Grain] = Maker(3, Ingot, 1),
            [Flour] = Maker(3, Cloth, 2), [Biscuit] = Maker(3, Ingot, 2), [Ration] = Maker(3, Ingot, 1), [Wood] = Maker(3, Ingot, 2),
            [Plank] = Maker(3, Ingot, 2), [Iron] = Maker(4), [Ingot] = Maker(4), [Cannon] = Maker(4), [Cotton] = Maker(3, Ingot, 1),
            [Cloth] = Maker(3, Ingot, 2), [Nugget] = Maker(4), [Bullion] = Maker(3, Ingot, 2), [Jewel] = Maker(3, Cloth, 2), [Ball] = Maker(4),
        };
        /// <summary>Oltre ai materiali si paga il lavoro, almeno questa parte del prezzo.</summary>
        public const double Labour = 0.4;

        /// <summary>Moltiplicatore dato dall'equipaggiamento. Le vele rallentano la crescita, fino a +40%.</summary>
        public static double GearBonus(GearId id, int level) => level == 0 ? 1 : id == GearId.Sails ? 1 + 0.4 * (1 - M.Pow(0.88, level)) : 1 + 0.08 * level;

        /// <summary>Effetto dell'umore su velocità e ricarica: da -30% a +10%.</summary>
        public static double MoodFactor(double mood) => mood < 50 ? 0.7 + mood * 0.006 : 1 + (mood - 50) * 0.002;

        /// <summary>Punti guadagnati arrivando a un livello: 3 al secondo, poi sempre di più fino ai 7 del decimo, e da lì sempre 7.</summary>
        public static int PointsGained(int level) => 2 + (Math.Min(level, 10) + 1) / 2;

        public static int TotalPoints(int level)
        {
            var total = BasePoints;
            for (var l = 2; l <= level; l++) total += PointsGained(l);
            return total;
        }

        public static StatPoints PointsFor(Category category, int level)
        {
            var total = TotalPoints(level);
            var split = Of(category);
            var life = M.RoundInt(total * split.life);
            var attack = M.RoundInt(total * split.attack);
            return new StatPoints(life, attack, total - life - attack);
        }

        /// <summary>Lunghezza dello scafo in unità di mondo.</summary>
        public static double ShipLength(int level) => 7 + Math.Min(level, MaxLookLevel) * 0.9;

        /// <summary>Raggio di ingombro, l'unica misura che serve a ogni passo per ogni coppia di navi.</summary>
        public static double RadiusOf(Category category, int level) => category == Category.Tower ? 4 : ShipLength(level) * 0.42 * (Of(category).beast?.bulk ?? 1);
        public static double RadiusOf(Ship ship) => RadiusOf(ship.category, ship.level);

        /// <summary>Per le prove: una stiva che non si riempie mai.</summary>
        public const double EndlessHold = 1_000_000;

        /// <summary>Spazio occupato dal carico, a unità intere come in stiva.</summary>
        static double WeightOf(Goods cargo)
        {
            var sum = 0.0;
            for (var i = 0; i < GoodCount; i++) if (cargo.v[i] > 0) sum += Math.Ceiling(cargo.v[i]) * goods[i].size;
            return sum;
        }

        /// <summary>Quanto rallenta una nave con la stiva piena.</summary>
        const double Heaviest = 0.1;
        /// <summary>La parte di velocità che resta con questo carico: a stiva piena un decimo in meno.</summary>
        /// <summary>
        /// L'inizio più facile: fino a questo livello chi affonda non perde livelli, ciò che perde resta in mare, e premi e bottino entrano anche oltre la stiva.
        /// Il gioco nel browser non ce l'ha: per confrontare le due versioni si spegne con `Gentle`.
        /// </summary>
        public const int LearningLevel = 3;
        public static bool Gentle = true;
        public static bool Learning(Ship ship) => Gentle && ship.level <= LearningLevel;

        public static double UnderLoad(double load) => 1 - Heaviest * Math.Min(1, Math.Max(0, load));

        /// <summary>Cannoni su ogni fianco, dalla barca al vascello a tre ponti. Oltre l'ultimo aspetto della nave non aumentano.</summary>
        static readonly int[] broadsides = { 2, 3, 4, 5, 6, 7, 10, 12, 18, 21 };

        /// <summary>Quanti cannoni ha una nave per fianco: gli stessi che si vedono sul modello e che sparano insieme. I mercantili ne portano la metà.</summary>
        public static int CannonsOf(Category category, int level)
        {
            var most = broadsides[Math.Min(level, MaxLookLevel) - 1];
            return category == Category.Cargo ? (most + 1) / 2 : most;
        }

        static readonly int[] noGear = new int[4];
        public static ShipStats StatsFor(Ship ship) => StatsFor(ship, ship.points);
        /// <summary>Come sarebbe la nave con altri punti.</summary>
        public static ShipStats StatsFor(Ship ship, StatPoints points) => StatsFor(ship.category, ship.level, points, ship.gear, ship.mood, ship.cargo, ship.boundless, ship.ammo, ship.boon);
        /// <summary>`cargo`: ciò che ha a bordo. Più pesa, più la nave è lenta. Con null si conta vuota.</summary>
        public static ShipStats StatsFor(Category category, int level, StatPoints points, int[] gear = null, double mood = 50, Goods cargo = null, bool boundless = false, Good? ammo = null, Boon boon = null)
        {
            boon ??= Boon.None;
            gear ??= noGear;
            var spirit = MoodFactor(mood);
            var info = Of(category);
            var beast = info.beast;
            var shot = ShotOf(ammo);
            // Quanto pesa una bordata intera: con più cannoni si divide in più colpi.
            var battery = 2 + level / 3;
            var cannons = category == Category.Tower ? battery : CannonsOf(category, level);
            var range = 22.5 + Math.Min(level, 10) * 1.5;
            double room = boon.hold == 1 ? 20 + points.hold * 10 : M.Round((20 + points.hold * 10) * boon.hold);
            return new ShipStats
            {
                maxHp = M.Round((60 + points.life * 14) * GearBonus(GearId.Hull, gear[0]) * GearBonus(GearId.Armour, gear[3]) * (beast?.tough ?? info.tough) * boon.life),
                damage = (4 + points.attack) * GearBonus(GearId.Guns, gear[1]) * shot.damage * (battery * (beast?.might ?? 1) / (beast?.shots ?? cannons)) * boon.damage,
                cannons = beast?.shots ?? cannons,
                hold = boundless ? EndlessHold : room,
                speed = (8.65 + Math.Min(level, 10) * 0.1) * info.speed * GearBonus(GearId.Sails, gear[2]) * spirit * (cargo != null && beast == null ? UnderLoad(WeightOf(cargo) / room) : 1) * boon.speed * (boon.wind > 1 && cargo != null && WeightOf(cargo) <= 0 ? boon.wind : 1),
                range = (range * (beast?.reach ?? 1) + (category == Category.Tower ? 6 : 0)) * shot.range * boon.range,
                radius = RadiusOf(category, level),
                reload = 2.6 / spirit / boon.rate,
            };
        }

        /// <summary>Danno di una bordata intera andata a segno.</summary>
        public static double AttackOf(ShipStats stats) => M.Round(stats.damage * stats.cannons);

        /// <summary>Quanto oltre la propria zona un cacciatore avvista un mercantile.</summary>
        public const double HuntMargin = 15;
        /// <summary>Da questo livello in su, contato dal primo mare, le navi attaccano chi entra nella loro zona.</summary>
        public const int AggressiveLevel = 9;
        /// <summary>Navi che assaltano i mercantili di passaggio nella loro zona.</summary>
        public static bool IsHunter(Category category, bool fierce, int? guards) =>
            (guards ?? 0) == 0 && fierce && category != Category.Cargo && category != Category.Tower && !IsBeast(category);

        public static double ChaseSeconds(int level) => 6 + level * 3;

        /// <summary>Fin dove una nave vede attraverso la nebbia.</summary>
        public static double VisionOf(Ship ship) => (50 + 2.5 * Math.Min(ship.level, 12)) * (ship.category == Category.Cargo ? 0.8 : 1);

        /// <summary>`shape`: cerchi di terra rispetto al centro.</summary>
        public static Island MakeIsland(int id, Biome biome, Pt center, IEnumerable<Circle> shape)
        {
            var list = shape.ToArray();
            return new Island
            {
                id = id, biome = biome, center = center,
                radius = list.Max(c => M.Hypot(c.x, c.z) + c.r),
                land = list.Select(c => new Circle(center.x + c.x, center.z + c.z, c.r)).ToArray(),
            };
        }
        static Island Isle(int id, Biome biome, double x, double z, params double[] shape) =>
            MakeIsland(id, biome, new Pt(x, z), Enumerable.Range(0, shape.Length / 3).Select(i => new Circle(shape[i * 3], shape[i * 3 + 1], shape[i * 3 + 2])));

        /// <summary>Nomi e posto nel mondo arrivano quando nasce la partita.</summary>
        public static readonly Island[] Islands =
        {
            Isle(1, Biome.Farm, -285, 235, 0, 0, 36, -32, 8, 28, 30, -10, 30, -8, -28, 26, 12, 26, 24, -54, -6, 18, 54, -20, 18),
            Isle(2, Biome.Forest, 225, 290, 0, 0, 38, -34, -8, 30, 34, 6, 30, -6, 30, 28, 10, -30, 26, -60, 6, 20, 60, -14, 20),
            Isle(3, Biome.Mountain, 130, -250, 0, 0, 46, -42, 10, 34, 44, 8, 36, 10, -36, 32, -20, 34, 28, 26, 38, 26, -72, -6, 24, 76, -10, 24),
            Isle(4, Biome.Rock, -345, -250, 0, 0, 22, 16, 12, 13, -14, -10, 14),
        };

        /// <summary>Il molo sta appena al largo della costa, nella direzione data dal centro dell'isola.</summary>
        public static Pt DockAt(Island isle, double bearing)
        {
            var only = new[] { isle };
            double sin = M.Sin(bearing), cos = M.Cos(bearing);
            Pt At(double r) => new Pt(isle.center.x + sin * r, isle.center.z + cos * r);
            var far = isle.radius + 20;
            while (Geo.ShoreDistance(only, At(far)) > 9) far -= 0.5;
            return At(far);
        }

        static Port Harbour(double bearing, Port data)
        {
            data.dock = DockAt(Islands.First(i => i.id == data.islandId), bearing);
            data.dockHeading = bearing;
            return data;
        }
        static Discounts Cheap(Good good, double price) { var d = new Discounts(); d.goods[good] = price; return d; }

        public static readonly Port[] Ports =
        {
            Harbour(0.75, new Port
            {
                id = 1, islandId = 1, owner = Owner.Player, defence = new Defence(1, 1),
                specialty = "Viveri", effect = "Cibo e acqua costano meno",
                demand = new[] { Grain, Flour, Biscuit, Plank },
                prices = new Discounts { goods = { [Food] = 2, [Water] = 1 } },
                income = 4, chestSize = 60, makes = new Makes(Cane, 12), step = new Step(Rum, 2.4, (Cane, 2)), storeSize = 80,
            }),
            Harbour(-1.35, new Port
            {
                id = 5, islandId = 1, owner = Owner.Enemy, defence = new Defence(1, 1),
                specialty = "Granai", effect = "Il cibo costa pochissimo, e qui cresce il grano",
                demand = new[] { Plank, Ration, Jewel }, prices = Cheap(Food, 1),
                income = 4, chestSize = 80, makes = new Makes(Grain, 10), step = new Step(Flour, 3, (Grain, 2)), storeSize = 80,
            }),
            Harbour(-1.9, new Port
            {
                id = 2, islandId = 2, owner = Owner.Enemy, defence = new Defence(2, 1, Category.Ward),
                specialty = "Bacino e distilleria", effect = "Riparazioni e rum costano meno",
                demand = new[] { Wood, Iron, Plank, Cannon, Cotton, Cloth },
                prices = new Discounts { repair = 0.2, goods = { [Rum] = 4 } },
                income = 8, chestSize = 160, shipyard = true, turns = new Turns(Cane, Rum, 2, 6), step = new Step(Ration, 2, (Biscuit, 1), (Rum, 1)), storeSize = 120,
            }),
            Harbour(0.1, new Port
            {
                id = 6, islandId = 2, owner = Owner.Enemy, defence = new Defence(3, 1, Category.Bomb),
                specialty = "Segheria", effect = "Il legname costa meno",
                demand = new[] { Biscuit, Ingot, Ration }, prices = Cheap(Wood, 2),
                income = 8, chestSize = 160, makes = new Makes(Wood, 8), step = new Step(Plank, 3, (Wood, 2)), storeSize = 120,
            }),
            Harbour(1.75, new Port
            {
                id = 7, islandId = 2, owner = Owner.Enemy, defence = new Defence(3, 2),
                specialty = "Sorgente", effect = "L'acqua costa pochissimo",
                demand = new[] { Plank, Ration }, prices = Cheap(Water, 0.5),
                income = 9, chestSize = 180, makes = new Makes(Water, 14), step = new Step(Biscuit, 4, (Flour, 1)), storeSize = 120,
            }),
            Harbour(-0.45, new Port
            {
                id = 3, islandId = 3, owner = Owner.Enemy, defence = new Defence(5, 2, Category.Ward),
                specialty = "Arsenale", effect = "Equipaggiamenti scontati del 25%, e una fonderia di cannoni",
                demand = new[] { Wood, Iron, Plank, Cannon, Cloth, Bullion }, prices = new Discounts { gear = 0.75 },
                income = 20, chestSize = 500, shipyard = true, turns = new Turns(Ingot, Cannon, 4, 1), storeSize = 200,
            }),
            Harbour(0.95, new Port
            {
                id = 8, islandId = 3, owner = Owner.Enemy, defence = new Defence(6, 1, Category.Bomb),
                specialty = "Miniera", effect = "Il ferro costa meno",
                demand = new[] { Biscuit, Plank, Ration }, prices = Cheap(Iron, 5),
                income = 16, chestSize = 400, makes = new Makes(Iron, 6), step = new Step(Ingot, 2.4, (Iron, 2)), storeSize = 160,
            }),
            Harbour(2.3, new Port
            {
                id = 9, islandId = 3, owner = Owner.Enemy, defence = new Defence(6, 2, Category.Ward),
                specialty = "Grande distilleria", effect = "Il rum costa meno",
                demand = new[] { Biscuit, Ingot, Nugget, Cloth }, prices = Cheap(Rum, 4),
                income = 18, chestSize = 450, turns = new Turns(Cane, Rum, 2, 12), storeSize = 200,
            }),
            Harbour(-1.75, new Port
            {
                id = 10, islandId = 3, owner = Owner.Enemy, defence = new Defence(4, 1, Category.Ward),
                specialty = "Piantagione", effect = "La canna da zucchero costa meno",
                demand = new[] { Flour, Biscuit, Ration }, prices = Cheap(Cane, 1),
                income = 14, chestSize = 350, makes = new Makes(Cane, 20), step = new Step(Rum, 4, (Cane, 2)), storeSize = 200,
            }),
            Harbour(0.9, new Port
            {
                id = 4, islandId = 4, owner = Owner.Enemy, defence = new Defence(5, 1, Category.Bomb),
                specialty = "Faro e mulini a vento", effect = "Zona sicura più grande, si vede lontano nella nebbia, e il vento macina il grano",
                demand = new[] { Biscuit, Ingot, Cannon, Ration, Jewel }, turns = new Turns(Grain, Flour, 2, 8),
                income = 10, chestSize = 200, safeRadius = 72, vision = 190, storeSize = 120,
            }),
        };

        /// <summary>Più si è lontani dal porto di partenza, più i nemici sono forti.</summary>
        public static readonly EnemySpawn[] EnemySpawns =
        {
            new EnemySpawn(Category.Cargo, 1, -150, 215, 45), new EnemySpawn(Category.Flagship, 1, -210, 120, 45),
            new EnemySpawn(Category.Cargo, 1, -160, 330, 45), new EnemySpawn(Category.Cargo, 2, -60, 250, 45),
            new EnemySpawn(Category.Bomb, 2, -100, 110, 45), new EnemySpawn(Category.Flagship, 2, -330, 90, 45),
            new EnemySpawn(Category.Flagship, 3, 40, 200, 45), new EnemySpawn(Category.Ward, 3, -40, 400, 45),
            new EnemySpawn(Category.Cargo, 4, -180, -36, 45), new EnemySpawn(Category.Bomb, 4, 72, 72, 45),
            new EnemySpawn(Category.Ward, 5, -350, -100, 45), new EnemySpawn(Category.Flagship, 5, 260, 130, 45),
            new EnemySpawn(Category.Flagship, 6, -20, -100, 45), new EnemySpawn(Category.Bomb, 7, 330, -60, 45),
            new EnemySpawn(Category.Flagship, 7, -150, -280, 45), new EnemySpawn(Category.Ward, 8, 40, -420, 45),
            new EnemySpawn(Category.Flagship, 9, 330, -400, 45), new EnemySpawn(Category.Flagship, 9, -300, -440, 45),
        };

        /// <summary>Abilità della nave del giocatore, dal livello indicato in poi.</summary>
        public static readonly (string name, int level, string effect)[] Abilities =
        {
            ("Recupero", 3, "I barili delle navi che affondi arrivano da soli"),
            ("Scatto", 4, "Con il pulsante delle vele vai molto più veloce per 5 secondi"),
            ("Conta dei cannoni", 5, "Toccando un nemico vedi l'attacco e i punti che ha speso"),
            ("Fiuto da mercante", 7, "Toccando un nemico vedi oro e merci che porta"),
            ("Rotte rubate", 9, "Toccando un nemico vedi dove sta andando"),
        };
        /// <summary>Vero se la nave è abbastanza esperta.</summary>
        public static bool KnowsHow(Ship ship, AbilityId id) => ship.level >= Abilities[(int)id].level;

        /// <summary>Lo scatto: secondi di durata e di attesa, e quanto si va più veloci.</summary>
        public const double DashLasts = 5, DashRest = 60, DashBoost = 1.5;

        public static readonly Category[] Warships = { Category.Ward, Category.Bomb };
        public static double WarshipPrice(Category id) => id == Category.Ward ? 260 : 280;
        public static string WarshipUse(Category id) => id == Category.Ward ? "Molto resistente, sta davanti e assorbe i colpi" : "Attacco altissimo ma fragile, spara da dietro";
        /// <summary>Navi da guerra che possono seguire il giocatore, da 1 a 5.</summary>
        public static int FollowLimit(int level) => Math.Max(1, Math.Min(5, level / 2));
    }
}
