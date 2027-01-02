using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public enum ExpenseKind { Mend, Ship, Gear, Works }

    /// <summary>Un modo di spendere l'oro: riparare una nave, o migliorare qualcosa.</summary>
    public sealed class Expense
    {
        public ExpenseKind kind;
        public Ship ship;
        public GearId gear;
        public WorksId works;
        /// <summary>Il porto in cui va fatto, null se si può fare anche adesso dal mare.</summary>
        public Port port;
        public Bill bill;
        /// <summary>L'oro che vale ciò che manca, 0 se si può pagare subito.</summary>
        public double lacking;
    }

    /// <summary>Da dove arriva l'oro e dove va: serve solo a regolare il gioco.</summary>
    public sealed class Ledger
    {
        /// <summary>Il momento della partita in cui si è cominciato a contare.</summary>
        public double since;
        public SortedDictionary<string, double> got = new SortedDictionary<string, double>(StringComparer.Ordinal), spent = new SortedDictionary<string, double>(StringComparer.Ordinal);
        public void Note(string what, double gold)
        {
            if (gold == 0 || double.IsNaN(gold)) return;
            var book = gold > 0 ? got : spent;
            book[what] = (book.TryGetValue(what, out var old) ? old : 0) + Math.Abs(gold);
        }
        public Ledger Copy() => new Ledger { since = since, got = new SortedDictionary<string, double>(got, StringComparer.Ordinal), spent = new SortedDictionary<string, double>(spent, StringComparer.Ordinal) };
    }

    public sealed partial class Game
    {
        /// <summary>Tutto ciò che il livello permette, con ciò che manca a pagarlo. Conta la stiva come se fosse già arrivata nel porto giusto.</summary>
        public List<Expense> Expenses()
        {
            var list = new List<Expense>();
            var player = Player;
            if (player == null) return list;
            var own = OwnPorts;
            var near = Port ?? NearestPort();
            Expense Add(Expense e, double gold, List<Material> materials, List<Port> stores)
            {
                e.bill = new Bill { cost = gold, materials = materials.Select(m => (m.good, m.amount, Progress.UnitsOf(player.cargo, m.good) + Materials.StoredIn(stores, m.good))).ToList() };
                e.lacking = Math.Max(0, gold - player.gold) + e.bill.materials.Sum(m => Math.Max(0, m.need - m.have) * Data.Of(m.good).price);
                if (!e.bill.Ready) e.lacking = Math.Max(1, e.lacking);
                return e;
            }
            foreach (var laid in world.laid)
            {
                var (gold, materials) = MendCost(laid.ship);
                list.Add(Add(new Expense { kind = ExpenseKind.Mend, ship = laid.ship, port = near }, gold, materials, own));
            }
            foreach (var ship in world.ships)
            {
                if (ship.owner != Owner.Player || ship.id == player.id || ship.category == Category.Tower || ship.level >= player.level) continue;
                var (gold, materials) = Materials.ShipBill(ship.category, ship.level, Far);
                // Dal mare valgono solo le scorte dei porti: se bastano non serve andare da nessuna parte.
                var anywhere = materials.All(m => Materials.StoredIn(own, m.good) >= m.amount);
                list.Add(Add(new Expense { kind = ExpenseKind.Ship, ship = ship, port = anywhere ? null : near }, gold, materials, own));
            }
            foreach (GearId id in Enum.GetValues(typeof(GearId)))
            {
                var now = player.gear[(int)id];
                if (now >= player.level || GearLocked(id)) continue;
                var materials = Materials.For(Data.GearNeeds[(int)id], now + 1, Far);
                // Il porto dove manca meno, e a parità il più vicino.
                list.Add(own.Select(p => Add(new Expense { kind = ExpenseKind.Gear, gear = id, port = p }, M.Round(Progress.GearCost(id, now, p) * Data.Labour), materials, new List<Port> { p }))
                    .OrderBy(e => e.lacking).ThenBy(e => M.Distance(e.port.dock, player)).First());
            }
            foreach (var port in own)
                foreach (var id in new[] { WorksId.Work, WorksId.Step, WorksId.Store, WorksId.Tower })
                {
                    if (id == WorksId.Work && Production.OutputOf(port) == null || id == WorksId.Step && port.step == null || Production.WorksLevel(id, port) > player.level || Production.NeedsTower(id, port)) continue;
                    list.Add(Add(new Expense { kind = ExpenseKind.Works, works = id, port = port }, Materials.WorksGold(id, port), Materials.WorksMaterials(id, port), new List<Port> { port }));
                }
            return list;
        }

        /// <summary>Al massimo cinque spese che si possono fare subito: prima le navi da riparare, poi dalla più grande: chi ha molto oro cerca quelle. Non più di due dello stesso tipo, altrimenti sarebbero tutti magazzini.</summary>
        public List<Expense> Affordable()
        {
            var all = Expenses().Where(e => e.lacking == 0).OrderBy(e => e.kind == ExpenseKind.Mend ? 0 : 1).ThenBy(e => e.kind == ExpenseKind.Mend ? e.bill.cost : -e.bill.cost).ToList();
            var few = all.Where(e => e.kind == ExpenseKind.Mend || all.Where(o => o.kind == e.kind && o.works == e.works && o.ship?.category == e.ship?.category && (e.kind != ExpenseKind.Gear || o == e)).Take(2).Contains(e)).Take(5).ToList();
            return few;
        }
        /// <summary>La spesa a cui manca meno.</summary>
        public Expense Closest() => Expenses().OrderBy(e => e.kind == ExpenseKind.Mend ? 0 : 1).ThenBy(e => e.lacking).FirstOrDefault();

        internal void Book(string what, double gold) => world.ledger.Note(what, gold);
    }
}
