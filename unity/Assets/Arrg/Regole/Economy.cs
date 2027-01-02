using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public struct Material
    {
        public Good good;
        public double amount;
        public Material(Good good, double amount) { this.good = good; this.amount = amount; }
    }

    /// <summary>I materiali che servono per migliorare porti e navi, e quanto oro fanno risparmiare.</summary>
    public static class Materials
    {
        static readonly Need[] nothing = new Need[0];
        static readonly List<Good> nowhere = new List<Good>();

        /// <summary>Materiali per arrivare al livello `target`. `far`: quali si possono chiedere tra quelli dal secondo mare in poi.</summary>
        public static List<Material> For(Need[] needs, int target, ICollection<Good> far = null)
        {
            far ??= nowhere;
            var list = new List<Material>();
            foreach (var need in needs)
                if (target >= need.from && (far.Contains(need.good) || !Data.IsFar(need.good))) list.Add(new Material(need.good, Math.Ceiling(need.amount * (target + 1.0) / 2)));
            return list;
        }

        static Need[] NeedsOf(WorksId id, Port port)
        {
            if (id == WorksId.Store) return Data.StoreNeeds;
            if (id == WorksId.Tower) return Data.TowerNeeds;
            var good = id == WorksId.Work ? port.makes?.good ?? port.turns?.to : port.step?.to;
            return good != null && Data.MakerNeeds.TryGetValue(good.Value, out var needs) ? needs : nothing;
        }

        static ICollection<Good> FarAt(Port port) => port.far ? (ICollection<Good>)Data.FarGoods : nowhere;

        /// <summary>
        /// Le merci lontane che i porti del giocatore sanno fare da soli, dalla materia prima in poi.
        /// Un solo porto oltre il varco non basta: chiederle prima fermerebbe tutta la flotta.
        /// </summary>
        public static List<Good> FarGoods(IEnumerable<Port> ports)
        {
            var own = ports.Where(p => p.owner == Owner.Player).ToList();
            bool Can(Good good) => own.Any(p => p.makes?.good == good || p.turns?.to == good && Can(p.turns.from) || p.step?.to == good && p.step.from.All(f => Can(f.good)));
            return Data.FarGoods.Where(Can).ToList();
        }

        public static readonly WorksId[] AllWorks = { WorksId.Store, WorksId.Work, WorksId.Step, WorksId.Tower };

        /// <summary>Tutto ciò che un porto può chiedere per crescere.</summary>
        public static HashSet<Good> BuildsWith(Port port) => new HashSet<Good>(AllWorks.SelectMany(id => For(NeedsOf(id, port), 1_000_000, FarAt(port)).Select(m => m.good)));

        /// <summary>Materiali per il prossimo livello di una struttura del porto: i primi due livelli costano solo oro.</summary>
        public static List<Material> WorksMaterials(WorksId id, Port port)
        {
            var target = port.Level(id) + 1;
            return target < Data.MaterialsFrom ? new List<Material>() : For(NeedsOf(id, port), target, FarAt(port));
        }

        /// <summary>Il valore dei materiali si toglie dal prezzo in oro, ma il lavoro si paga sempre.</summary>
        static double GoldWith(double price, List<Material> materials) => Math.Max(M.Round(price * Data.Labour), M.Round(price - materials.Sum(m => m.amount * Data.Of(m.good).price)));

        public static double WorksGold(WorksId id, Port port) => GoldWith(Production.WorksCost(id, port.Level(id)), WorksMaterials(id, port));

        /// <summary>Una nave nuova, al livello 1.</summary>
        static List<Material> NewShip(Category kind) => For(Data.NewShipNeeds(kind), 1);

        /// <summary>Quanto tenere da parte di una merce: per il miglioramento, o la nave, che ne chiede di più, e per la difesa.</summary>
        public static double ReserveOf(Port port, Good good) => Math.Max(NeededOf(port, good), Math.Min(port.stall.kept[good], port.stock[good]));
        static double NeededOf(Port port, Good good)
        {
            if (Ammo.Is(good))
            {
                // Le palle uguali o migliori contano già per la scorta.
                var better = 0.0;
                foreach (var id in Ammo.Kinds) { if (id == good) break; better += Math.Floor(port.stock[id]); }
                return Math.Max(0, port.goal - better);
            }
            var most = 0.0;
            void Weigh(List<Material> list) { foreach (var m in list) if (m.good == good) most = Math.Max(most, m.amount); }
            foreach (var id in AllWorks) Weigh(WorksMaterials(id, port));
            if (!port.shipyard) return most;
            Weigh(NewShip(Category.Cargo));
            foreach (var id in Data.Warships) Weigh(NewShip(id));
            return most;
        }

        /// <summary>Quanto manca alla scorta: per questo c'è sempre posto, anche a magazzino pieno.</summary>
        public static double LackingOf(Port port, Good good) => Math.Max(0, Math.Ceiling(ReserveOf(port, good) - port.stock[good]));

        /// <summary>Oro e materiali per far salire di un livello una nave della flotta.</summary>
        public static (double gold, List<Material> materials) ShipBill(Category kind, int level, ICollection<Good> far)
        {
            var materials = level + 1 < Data.MaterialsFrom ? new List<Material>() : For(Data.ShipNeeds(kind), level + 1, far);
            return (GoldWith(Progress.UpgradeCost(kind, level), materials), materials);
        }

        /// <summary>Oro e materiali per rifare una nave perduta, con tutti i suoi livelli.</summary>
        public static (double gold, List<Material> materials) RebuildBill(Category kind, int level, ICollection<Good> far)
        {
            var total = new List<Material>();
            void Add(List<Material> list)
            {
                foreach (var m in list)
                {
                    var at = total.FindIndex(t => t.good == m.good);
                    if (at < 0) total.Add(m); else total[at] = new Material(m.good, total[at].amount + m.amount);
                }
            }
            Add(NewShip(kind));
            var gold = M.Round(Progress.ShipPrice(kind) * Data.Labour);
            for (var l = 1; l < level; l++)
            {
                var bill = ShipBill(kind, l, far);
                Add(bill.materials);
                gold += bill.gold;
            }
            return (gold, total);
        }

        /// <summary>Unità intere di una merce in più magazzini.</summary>
        public static double StoredIn(IEnumerable<Port> stores, Good good) => stores.Sum(p => Math.Floor(p.stock[good]));

        /// <summary>Toglie una merce dai magazzini, prima da quello che ne ha di più. Rende ciò che non ha trovato.</summary>
        public static double TakeFrom(IEnumerable<Port> stores, Good good, double amount)
        {
            foreach (var port in stores.OrderByDescending(p => p.stock[good]).ToList())
            {
                var taken = Math.Min(amount, Math.Floor(port.stock[good]));
                port.stock[good] -= taken;
                amount -= taken;
            }
            return amount;
        }
    }

    public sealed class Output
    {
        public Good good;
        public double perMinute;
        /// <summary>Ingredienti per ogni unità, vuoto per una materia prima.</summary>
        public (Good good, double ratio)[] from;
        public bool Uses(Good id) { foreach (var f in from) if (f.good == id) return true; return false; }
    }

    /// <summary>Cosa succede a una merce in un porto, in unità al minuto.</summary>
    public sealed class Balance
    {
        public Good good;
        /// <summary>`used`: ciò che le lavorazioni del porto consumano. `left`: ciò che avanza, da spedire o vendere.</summary>
        public double made, used, left;
    }

    /// <summary>Magazzini e lavorazioni dei porti. Vale uguale a gioco aperto e chiuso.</summary>
    public static class Production
    {
        static readonly (Good, double)[] raw = new (Good, double)[0];

        public static double StoreSize(Port port) => M.Round(port.storeSize * (1 + 0.5 * (port.Level(WorksId.Store) - 1)) * port.room);
        static double SpeedAt(int level) => 1 + 0.3 * (level - 1);
        /// <summary>Di notte la gente riposa, e si lavora a metà ritmo.</summary>
        public const double NightPace = 0.5;

        public static double StockUsed(Port port)
        {
            var sum = 0.0;
            foreach (var id in Data.AllGoods) sum += port.stock[id] * Data.Of(id).size;
            return sum;
        }
        public static double StoreSpace(Port port) => Math.Max(0, StoreSize(port) - StockUsed(port));

        /// <summary>La produzione principale del porto, se non mancano spazio e materie prime. `pace`: il ritmo, se non quello di adesso.</summary>
        public static Output OutputOf(Port port, double? pace = null)
        {
            var speed = SpeedAt(port.Level(WorksId.Work)) * (pace ?? port.pace) * port.welcome * port.skill;
            if (port.makes != null) return new Output { good = port.makes.good, perMinute = port.makes.perMinute * speed, from = raw };
            return port.turns == null ? null : new Output { good = port.turns.to, perMinute = port.turns.perMinute * speed, from = new[] { (port.turns.from, port.turns.ratio) } };
        }

        /// <summary>Il passaggio successivo, al livello indicato o a quello di adesso. Null se il porto non ne ha o non è costruito.</summary>
        public static Output StepOf(Port port, int? level = null, double? pace = null)
        {
            var at = level ?? port.Level(WorksId.Step);
            return port.step == null || at == 0 ? null : new Output { good = port.step.to, perMinute = port.step.perMinute * SpeedAt(at) * port.skill * (port.refit > 0 ? 0 : port.share * (pace ?? port.pace) * port.welcome), from = port.step.from };
        }

        /// <summary>
        /// Con ingredienti che arrivano dal mare ogni merce ha la sua parte di magazzino,
        /// altrimenti la più veloce lo riempirebbe e fermerebbe tutto il resto.
        /// </summary>
        public static double RoomFor(Port port, Good good)
        {
            var free = StoreSpace(port);
            Output main = OutputOf(port), step = StepOf(port);
            var size = Data.Of(good).size;
            if (step == null || step.from.All(f => f.good == main?.good)) return free / size;
            var involved = new HashSet<Good>();
            foreach (var o in new[] { main, step })
                if (o != null)
                {
                    involved.Add(o.good);
                    foreach (var f in o.from) involved.Add(f.good);
                }
            var share = StoreSize(port) / Math.Max(1, involved.Count) - port.stock[good] * size;
            return Math.Max(0, Math.Min(free, share)) / size;
        }

        /// <summary>Unità che una lavorazione può fare adesso, con ciò che c'è e lo spazio libero.</summary>
        static double Possible(Port port, Output output)
        {
            // Ciò che si consuma libera il suo spazio.
            var eaten = 0.0;
            foreach (var (id, ratio) in output.from) eaten += ratio * Data.Of(id).size;
            var growth = Data.Of(output.good).size - eaten;
            var most = growth > 0 ? StoreSpace(port) / growth : double.PositiveInfinity;
            if (output.from.Length == 0) most = Math.Min(most, RoomFor(port, output.good));
            foreach (var (id, ratio) in output.from) most = Math.Min(most, port.stock[id] / ratio);
            return most;
        }

        static bool IsRunning(Port port, Output output) => port.halted <= 0 && output.perMinute > 0 && Possible(port, output) > 0.01;

        /// <summary>Falso se la produzione principale è ferma: manca posto o manca la materia prima.</summary>
        public static bool IsWorking(Port port)
        {
            var output = OutputOf(port);
            return output == null || IsRunning(port, output);
        }
        /// <summary>Lo stesso per il passaggio successivo: falso anche se non è costruito.</summary>
        public static bool IsStepWorking(Port port)
        {
            var output = StepOf(port);
            return output != null && IsRunning(port, output);
        }

        /// <summary>L'ingrediente che tiene ferma una lavorazione.</summary>
        public static Good? MissingFor(Port port, Output output)
        {
            if (output != null) foreach (var (id, ratio) in output.from) if (port.stock[id] / ratio < 0.02) return id;
            return null;
        }

        static void Run(Port port, Output output, double seconds)
        {
            if (output == null) return;
            var made = Math.Min(output.perMinute * seconds / 60, Possible(port, output));
            foreach (var (id, ratio) in output.from) port.stock[id] = Math.Max(0, port.stock[id] - made * ratio);
            port.stock[output.good] += made;
            port.made[output.good] += made;
        }
        public static void Produce(Port port, double seconds)
        {
            Output main = OutputOf(port), step = StepOf(port);
            Run(port, main, seconds);
            Run(port, step, seconds);
        }

        static readonly double[] worksPrice = { 80, 120, 200, 240 };
        /// <summary>Il livello è quello attuale. Il passaggio successivo parte da 0: va costruito.</summary>
        public static double WorksCost(WorksId id, int level) => M.Round(worksPrice[(int)id] * M.Pow(1.6, level - (id == WorksId.Step ? 0 : 1)));

        /// <summary>Livello del giocatore che serve per il prossimo miglioramento, 0 se basta l'oro.</summary>
        public static int WorksLevel(WorksId id, Port port) =>
            id == WorksId.Tower ? port.Level(id) + 1 : id == WorksId.Step && port.step != null && port.Level(id) == 0 ? Data.Of(port.step.to).level : 0;

        /// <summary>Produzione e consumo del porto a pieno ritmo: gli ingredienti che arrivano dal mare si contano presenti.</summary>
        public static List<Balance> BalanceOf(Port port, double? pace = null)
        {
            Output main = OutputOf(port, pace), step = StepOf(port, null, pace);
            var list = new List<Balance>();
            Balance At(Good good)
            {
                var entry = list.Find(b => b.good == good);
                if (entry == null) list.Add(entry = new Balance { good = good });
                return entry;
            }
            void Count(Output output, double perMinute)
            {
                At(output.good).made += perMinute;
                foreach (var (id, ratio) in output.from) At(id).used += perMinute * ratio;
            }
            if (main != null) Count(main, main.perMinute);
            if (step != null)
            {
                // Il passaggio successivo non può lavorare più di quanto il porto gli dà.
                var most = step.perMinute;
                foreach (var (id, ratio) in step.from) if (id == main?.good) { most = Math.Min(most, main.perMinute / ratio); break; }
                Count(step, most);
            }
            foreach (var entry in list) entry.left = Math.Max(0, entry.made - entry.used);
            return list;
        }

        /// <summary>Miglioramenti che servono per ogni livello del porto.</summary>
        public const int WorksPerLevel = 4;
        /// <summary>Quanti miglioramenti ha avuto un porto. Magazzino e produzione partono dal livello 1.</summary>
        static int WorksDone(Port port) => port.levels.Sum() - 2;
        /// <summary>Il livello del porto riassume tutti i suoi miglioramenti: ne sale uno ogni quattro.</summary>
        public static int PortLevel(Port port) => 1 + WorksDone(port) / WorksPerLevel;
        /// <summary>Fino a questo livello un porto ha lo scudo. Per salire ancora, e per perderlo, serve una torre almeno di questo livello.</summary>
        public const int ShieldLevel = 3;
        /// <summary>Un porto del giocatore che nessuno può assaltare perché è ancora piccolo, o perché non ha ancora una torre abbastanza forte.</summary>
        public static bool Shielded(Port port) => port.owner == Owner.Player && (PortLevel(port) <= ShieldLevel || port.Level(WorksId.Tower) < ShieldLevel);
        /// <summary>Questo miglioramento farebbe uscire il porto dallo scudo senza una torre che lo difenda. Il porto di partenza non si assalta mai, e non ne ha bisogno.</summary>
        public static bool NeedsTower(WorksId id, Port port) => Data.Gentle && id != WorksId.Tower && !Sieges.IsHome(port) && port.Level(WorksId.Tower) < ShieldLevel && 1 + (WorksDone(port) + 1) / WorksPerLevel > ShieldLevel;
        /// <summary>Questo miglioramento toglie lo scudo al porto: da lì in poi si può assaltare.</summary>
        public static bool DropsShield(WorksId id, Port port)
        {
            if (!Data.Gentle || Sieges.IsHome(port) || !Shielded(port)) return false;
            port.levels[(int)id]++;
            try { return !Shielded(port); } finally { port.levels[(int)id]--; }
        }
        /// <summary>Miglioramenti già fatti verso il prossimo livello.</summary>
        public static int TowardsNext(Port port) => WorksDone(port) % WorksPerLevel;

        public static readonly string[] Qualities = { "comune", "pregiata", "rara" };
        /// <summary>Ogni 3 livelli di produzione la merce migliora, e si vende più cara.</summary>
        public static int QualityAt(int level) => Math.Min(Qualities.Length - 1, level / 3);
        const double QualityValue = 0.25;

        /// <summary>Il valore di ogni merce, dal migliore dei porti che la producono.</summary>
        public static double[] Grade(IEnumerable<Port> ports)
        {
            var best = Enumerable.Repeat(1.0, Data.GoodCount).ToArray();
            void Mark(Output output, int level) { if (output != null) best[(int)output.good] = Math.Max(best[(int)output.good], 1 + QualityValue * QualityAt(level)); }
            foreach (var port in ports)
            {
                if (port.owner != Owner.Player) continue;
                Mark(OutputOf(port), port.Level(WorksId.Work));
                Mark(StepOf(port), port.Level(WorksId.Step));
            }
            return best;
        }
    }

    /// <summary>Conti su esperienza, punti, provviste e prezzi. Nessuno di questi cambia lo stato, tranne `Eat`.</summary>
    public static class Progress
    {
        public static double XpToNext(int level) => M.Round(25 + 50 * M.Pow(level, 1.6));
        public static double XpForSinking(int level) => M.Round(25 * M.Pow(level, 1.2));
        /// <summary>Un mostro insegna più di una nave dello stesso livello.</summary>
        public static double XpForBeast(int level) => M.Round(XpForSinking(level) * 1.6);
        public static double ConquestXp(int level) => XpForSinking(level) * 3;

        public static int FreePoints(Ship ship) => Data.TotalPoints(ship.level) - ship.points.Spent;
        public static int MaxPerStat(int level) => (int)Math.Floor(Data.TotalPoints(level) * Data.MaxStatShare);

        /// <summary>Distribuisce i punti liberi seguendo le percentuali della categoria.</summary>
        public static StatPoints AutoAssign(Category category, int level, StatPoints points)
        {
            var info = Data.Of(category);
            var split = new[] { info.life, info.attack, info.hold };
            var total = Data.TotalPoints(level);
            for (var left = total - points.Spent; left > 0; left--)
            {
                var most = -1;
                for (var s = 0; s < 3; s++)
                    if (points[s] < MaxPerStat(level) && (most < 0 || split[s] * total - points[s] > split[most] * total - points[most])) most = s;
                points[most]++;
            }
            return points;
        }

        public static double RespecCost(int level) => 30 * level;

        /// <summary>Spazio occupato in stiva. Le frazioni consumate liberano posto solo a unità intere, e una cassa di palle iniziata occupa il suo.</summary>
        public static double CargoUsed(Goods cargo)
        {
            var sum = 0.0;
            foreach (var id in Data.AllGoods) sum += Math.Ceiling(Math.Ceiling(cargo[id]) * Data.Of(id).size);
            return sum;
        }

        public static int CrewOf(int level) => 6 + level * 2;
        /// <summary>Unità consumate ogni minuto in mare.</summary>
        public static double SupplyUse(int level, Good id) => CrewOf(level) / 8.0 * Data.Of(id).use;

        /// <summary>Cibo a bordo, contando ciò che si mangia quando finisce quello fresco.</summary>
        public static double FoodOf(Goods cargo)
        {
            var sum = cargo[Good.Food];
            foreach (var (id, worth) in Data.Meals) sum += cargo[id] * worth;
            return sum;
        }

        static readonly (Good, double)[] table = { (Good.Food, 1), Data.Meals[0], Data.Meals[1] };
        /// <summary>L'equipaggio mangia `amount` di cibo, cominciando da quello fresco.</summary>
        public static void Eat(Goods cargo, double amount)
        {
            foreach (var (id, worth) in table)
            {
                var eaten = Math.Min(cargo[id], amount / worth);
                cargo[id] -= eaten;
                amount -= eaten * worth;
            }
        }

        /// <summary>Umore verso cui tende l'equipaggio con ciò che ha a bordo. Le razioni da viaggio tengono alto il morale anche senza rum.</summary>
        public static double MoodGoal(Goods cargo) => (FoodOf(cargo) > 0 ? 35 : 0) + (cargo[Good.Water] > 0 ? 35 : 0) + (cargo[Good.Rum] > 0 || cargo[Good.Ration] > 0 ? 30 : 0);

        public static double PriceOf(Good id, Port port) => (port != null && port.prices.goods.TryGetValue(id, out var own) ? own : Data.Of(id).price) * (port?.dear ?? 1);
        public static double RepairAt(Port port) => port?.prices.repair ?? Data.RepairPrice;
        /// <summary>Oro per ogni unità venduta.</summary>
        public static double SellPrice(Good id, Port port) => PriceOf(id, port) * Data.SellShare * (port?.quality?[(int)id] ?? 1) / (port != null && port.owner != Owner.Player ? port.dear : 1);

        public static double GearCost(GearId id, int owned, Port port) => M.Round(Data.Gear[(int)id].price * M.Pow(1.45, owned) * (port?.prices.gear ?? 1));

        /// <summary>`price` è l'oro per ogni punto vita.</summary>
        public static double RepairCost(Ship ship, double price) => Math.Ceiling(Math.Max(0, Data.StatsFor(ship).maxHp - ship.hp) * price);
        /// <summary>Riparare in mare costa di più della media dei porti intorno.</summary>
        public static double SeaRepairPrice(List<Port> ports, double more = 1.3) => more * ports.Sum(RepairAt) / ports.Count;

        // --- Compravendita: unità da comprare (positive) o da vendere (negative) per ogni merce ---

        /// <summary>Unità intere a bordo: una razione iniziata occupa ancora il suo posto.</summary>
        public static double UnitsOf(Goods cargo, Good id) => Math.Ceiling(cargo[id]);

        /// <summary>Oro da pagare, negativo se si incassa. Arrotonda sempre a favore del porto.</summary>
        public static double TradeCost(Goods trade, Port port)
        {
            var sum = 0.0;
            if (Data.Gentle && port != null)
            {
                foreach (var id in Data.AllGoods) if (trade[id] < 0) sum += trade[id] * Market.PriceAt(port, id);
                return Math.Ceiling(sum + Market.Cost(trade, port) - 1e-9);
            }
            foreach (var id in Data.AllGoods) sum += trade[id] * (trade[id] < 0 ? SellPrice(id, port) : PriceOf(id, port));
            return Math.Ceiling(sum);
        }

        /// <summary>Stiva occupata dopo lo scambio.</summary>
        public static double UsedAfter(Goods cargo, Goods trade)
        {
            var sum = 0.0;
            foreach (var id in Data.AllGoods) sum += Math.Ceiling(Math.Ceiling(cargo[id] + trade[id]) * Data.Of(id).size);
            return sum;
        }

        /// <param name="store">Ciò che si compra va nel magazzino del porto invece che a bordo.</param>
        public static bool CanTrade(Ship ship, Goods trade, Port port, bool store = false)
        {
            foreach (var id in Data.AllGoods)
            {
                var n = trade[id];
                if (n == 0) continue;
                if (!(n > 0 ? SellsHere(port, id) : BuysHere(port, id)) || n != Math.Floor(n) || n < -UnitsOf(ship.cargo, id)) return false;
            }
            // Le palle in vendita sono poche.
            if (port != null && !Market.Hostile(port) && trade[Good.Ball] > Math.Floor(port.shelf)) return false;
            if (Data.Gentle && port != null && !Market.Fits(trade, port)) return false;
            if (store)
            {
                var need = 0.0;
                foreach (var id in Data.AllGoods) need += Math.Max(0, trade[id]) * Data.Of(id).size;
                return need <= Production.StoreSpace(port) + 1e-6 && TradeCost(trade, port) <= ship.gold;
            }
            var used = UsedAfter(ship.cargo, trade);
            // Una stiva già troppo piena si può sempre alleggerire.
            return (used <= CargoUsed(ship.cargo) || used <= Data.StatsFor(ship).hold) && TradeCost(trade, port) <= ship.gold;
        }

        /// <summary>Vero se il porto ha quella merce da vendere, o la vuole comprare.</summary>
        public static bool SellsHere(Port port, Good id) => Data.Gentle && port?.sells != null ? Market.Sells(port, id) : port?.sells?[(int)id] ?? Data.IsSold(id);
        public static bool BuysHere(Port port, Good id) => Data.Gentle && port?.buys != null ? Market.Buys(port, id) : port?.buys?[(int)id] ?? true;

        /// <summary>Il massimo che si può comprare di una merce senza toccare il resto dello scambio.</summary>
        public static double MostOf(Good id, Ship ship, Goods trade, Port port, bool store = false)
        {
            var low = trade[id];
            var high = Math.Max(low, Math.Ceiling((store ? Production.StoreSize(port) : Data.StatsFor(ship).hold) / Data.Of(id).size));
            var trial = trade.Copy();
            while (low < high)
            {
                var middle = Math.Ceiling((low + high) / 2);
                trial[id] = middle;
                if (CanTrade(ship, trial, port, store)) low = middle;
                else high = middle - 1;
            }
            return low;
        }

        /// <summary>Finché ci sono razioni il rum non serve.</summary>
        static double SupplyLeft(Goods cargo, Good id) => id == Good.Food ? FoodOf(cargo) : id == Good.Rum && cargo[Good.Ration] > 0 ? double.PositiveInfinity : cargo[id];

        /// <summary>Minuti di mare prima che finisca la prima provvista.</summary>
        public static double EnduranceOf(Ship ship) => Data.Supplies.Min(id => SupplyLeft(ship.cargo, id) / SupplyUse(ship.level, id)) / (ship.boon?.meals ?? 1);

        /// <summary>
        /// Le provviste che mancano per navigare `minutes` minuti, nelle giuste proporzioni.
        /// Se oro o stiva non bastano, riduce la durata invece di togliere una sola merce.
        /// </summary>
        public static Goods ProvisionsFor(int minutes, Ship ship, Port port)
        {
            for (var m = minutes; m > 0; m--)
            {
                var trade = new Goods();
                foreach (var id in Data.Supplies) if (SellsHere(port, id)) trade[id] = Math.Max(0, Math.Ceiling(SupplyUse(ship.level, id) * (ship.boon?.meals ?? 1) * m - SupplyLeft(ship.cargo, id)));
                if (CanTrade(ship, trade, port)) return trade;
            }
            return new Goods();
        }

        /// <summary>Prezzo di un mercantile al cantiere: nasce sempre al livello 1.</summary>
        public const double TraderPrice = 220;
        public static double ShipPrice(Category kind) => kind == Category.Cargo ? TraderPrice : Data.WarshipPrice(kind);
        /// <summary>Per portare una nave della flotta dal livello indicato a quello dopo.</summary>
        public static double UpgradeCost(Category kind, int level) => kind == Category.Cargo ? 60 + 40 * level : 80 + 50 * level;

        /// <summary>Ciò che è costata una nave, livelli compresi.</summary>
        internal static double PaidFor(Category kind, int level)
        {
            var paid = ShipPrice(kind);
            for (var l = 1; l < level; l++) paid += UpgradeCost(kind, l);
            return paid;
        }
        /// <summary>Vendendo una nave torna il prezzo di acquisto, più metà di ogni miglioramento.</summary>
        public static double ShipWorth(Category kind, int level)
        {
            var price = PaidFor(kind, 1);
            // Solo l'oro davvero speso: il resto erano assi, che ora si comprano, e rivendere non deve dare un guadagno.
            return M.Round((Data.Gentle ? M.Round(price * Data.Labour) : price) + (PaidFor(kind, level) - price) * Data.SellShare);
        }
        /// <summary>Cambiare tipo tiene il livello e costa un terzo della nave nuova.</summary>
        public static double RefitCost(Category kind, int level) => M.Round(PaidFor(kind, level) / 3);
        /// <summary>L'oro che vale un carico, ai prezzi normali.</summary>
        public static double CargoWorth(Goods cargo)
        {
            var sum = 0.0;
            foreach (var id in Data.AllGoods) sum += cargo[id] * Data.Of(id).price * Data.SellShare;
            return Math.Floor(sum);
        }
    }
}
