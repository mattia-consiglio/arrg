using System;
using System.Linq;
using Arrg.Regole;

/// <summary>Comprare e vendere di persona nei porti nemici, e nei propri comprare ciò che producono. Nessun giro deve regalare oro.</summary>
static class MercatoProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static void Passa(Game g, double s) { for (; s > 0; s -= 1 / 30.0) { g.Step(1 / 30.0); g.world.events.Clear(); } }
    static Game Nuova(int livello = 6)
    {
        var g = new Game(6, null, () => 0.5);
        g.missions.log.met.AddRange(new[] { "salpa", "affonda", "bottino", "porto", "sconfitta" });
        g.SetLevel(livello);
        g.Player.gold = 50000;
        foreach (var b in Data.AllGoods) g.Player.cargo[b] = 0;
        return g;
    }
    static void Ormeggia(Game g, Port p) { g.Player.At = p.dock; g.Player.docked = true; g.Player.dockPort = p.id; g.Player.path.Clear(); g.Player.chasing = false; g.Player.targetId = null; }
    static Game Riapri(Game g) => new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0.5);
    static Goods Solo(Good b, double n) { var t = new Goods(); t[b] = n; return t; }

    public static void Run()
    {
        // Un porto nemico.
        {
            var g = Nuova();
            var nemici = g.world.ports.Where(p => p.sea == 1 && p.owner == Owner.Enemy).ToList();
            foreach (var p in nemici) Console.WriteLine($"      {p.name}: vende {string.Join(" ", Data.AllGoods.Where(b => Progress.SellsHere(p, b)))}; compra {string.Join(" ", Data.AllGoods.Where(b => Progress.BuysHere(p, b) && !Data.Of(b).rare))}; partita {Market.LotOf(p)}");
            var q = nemici.First(p => Smuggling.OffersOf(p).Any(b => Data.Of(b).size == 1));
            var cosa = Smuggling.OffersOf(q).First(b => Data.Of(b).size == 1);
            g.Player.At = q.dock; g.Player.docked = false;
            Dice("in mare non si entra", g.Den == null && !g.Trade(Solo(cosa, 1)));
            Ormeggia(g, q);
            Dice("ormeggiati si entra", g.Den == q && g.Counter == q && g.Port == null);
            Passa(g, 20);
            Dice("   venti secondi fermi: nessuno attacca", g.Player.hp == Data.StatsFor(g.Player).maxHp && !g.world.ships.Any(s => s.owner == Owner.Enemy && s.targetId == g.world.playerId) && g.Den == q);
            var normale = Progress.PriceOf(cosa, q);
            Dice("   da sconosciuti costa il 40% in più", Math.Abs(Market.CostAt(q, cosa, 0) / normale - 1.4) < 1e-9 && Math.Abs(Market.PriceAt(q, Smuggling.WantsOf(q)[0]) / Progress.SellPrice(Smuggling.WantsOf(q)[0], q) - .7) < 1e-9);
            var lotto = Market.LotOf(q);
            g.Player.cargo[Good.Food] = 0;
            var oro = g.Player.gold;
            Dice("   acqua a volontà, senza toccare fiducia e partite", g.Trade(Solo(Good.Water, 10)) && q.stall.bought == 0 && q.stall.spill == 0 && oro - g.Player.gold == Math.Ceiling(10 * Progress.PriceOf(Good.Water, q) * 1.4 - 1e-9));
            Dice("   l'acqua non si rivende", !g.Trade(Solo(Good.Water, -5)));
            g.Player.cargo[Good.Water] = 0;
            oro = g.Player.gold;
            Dice($"   una partita di {lotto}", g.Trade(Solo(cosa, lotto)) && Math.Abs(oro - g.Player.gold - Math.Ceiling(lotto * normale * 1.4 - 1e-9)) < 1e-6 && g.Player.cargo[cosa] == lotto);
            Dice("   vale uno scambio riuscito", q.contact.trust == 1 && q.stall.spill == 0 && q.contact.bought == 0 && q.contact.sold == 0);
            Dice("   la seconda costa il 25% in più", Math.Abs(Market.CostAt(q, cosa, q.stall.bought) / normale - 1.65) < 1e-9);
            g.Player.cargo[cosa] = 0;
            for (var i = 0; i < 9; i++) { g.Trade(Solo(cosa, Progress.MostOf(cosa, g.Player, new Goods(), q))); g.Player.cargo[cosa] = 0; }
            lotto = Market.LotOf(q); // con la fiducia la partita cresce
            Dice("   dopo cinque partite è finita", !g.Trade(Solo(cosa, 1)) && Progress.MostOf(cosa, g.Player, new Goods(), q) == 0 && q.contact.trust >= 4 && Smuggling.StandingOf(q).name == "Contatto");
            var altra = Riapri(g);
            var ancora = altra.world.PortBy(q.id);
            Dice("   riaprendo se lo ricorda", ancora.stall.bought == q.stall.bought && ancora.contact.trust == q.contact.trust);
            altra.Absent(Smuggling.Renewal);
            Dice("   in cinque minuti torna una partita, anche a gioco chiuso", Math.Abs(ancora.stall.bought - lotto * 4) < .5, $"{ancora.stall.bought:0.0}");
            var fiducia = q.contact.trust; q.stall.spill = 0;
            var vuole = Smuggling.WantsOf(q).First(b => Data.Of(b).size == 1 && Progress.BuysHere(q, b));
            g.Player.cargo[vuole] = 100;
            lotto = Math.Floor(Market.LotOf(q)); Dice("   vende una partita sola", !g.Trade(Solo(vuole, -lotto - 1)) && g.Trade(Solo(vuole, -lotto)) && !g.Trade(Solo(vuole, -1)) && q.contact.trust == fiducia + 1, $"fiducia {q.contact.trust}, resto {q.stall.spill:0.00}");
            Passa(g, Smuggling.Renewal + 1);
            Dice("   cinque minuti dopo compra di nuovo", q.stall.sold == 0 && g.Den == q);
            // L'attacco.
            var difesa = g.GuardsOf(q.id)[0];
            g.Damage(difesa, 5, g.world.playerId, difesa.At, default);
            Dice("   attaccato: fiducia a zero e porta chiusa", q.contact.trust == 0 && q.stall.anger > 230 && g.Den == null && !g.Trade(Solo(cosa, 1)));
            Dice("   e lo ricorda riaprendo", Riapri(g).world.PortBy(q.id).stall.anger > 230);
            g.Player.docked = false; g.Player.At = g.OwnPorts[0].dock;
            Passa(g, 245);
            Ormeggia(g, q);
            Dice("   dopo quattro minuti si rientra", g.Den == q, $"rabbia {q.stall.anger:0}, in battaglia {g.InBattle}, accolgono {g.Welcomes(q)}");
            q.stall.bought = 9; q.owner = Owner.Enemy;
            g.world.ships.RemoveAll(s => s.guards == q.id);
            Dice("   senza difese si può solo conquistare", g.Den == null && g.IsPrize(q));
            Dice("   conquistato: i conti ripartono da zero", g.Conquer() && q.owner == Owner.Player && q.stall.Quiet);
        }
        // Chi aspetta al molo dopo aver abbattuto un difensore.
        {
            var g = Nuova();
            var q = g.world.ports.First(p => p.owner == Owner.Enemy && g.GuardsOf(p.id).Count > 1);
            Ormeggia(g, q);
            var caduto = g.GuardsOf(q.id).OrderBy(s => s.category == Category.Tower).First();
            g.Damage(caduto, 1e6, g.world.playerId, caduto.At, default);
            var chiusa = g.Den == null;
            var quanto = Math.Max(q.stall.anger, g.WholeIn(q));
            var passati = 0;
            for (; passati < 1200 && g.Den == null; passati++) { Passa(g, 1); g.Player.hp = Data.StatsFor(g.Player).maxHp; Ormeggia(g, q); }
            Dice("Abbattuto un difensore, chi resta al molo li rivede e rientra", chiusa && g.Den == q && passati < 1200, $"attesa scritta {quanto:0} s, vera {passati}, rabbia {q.stall.anger:0}, difensori {g.GuardsOf(q.id).Count}, aspettano {g.WholeIn(q):0}, in battaglia {g.InBattle}, chi {string.Join(" ", g.world.ships.Where(s => s.owner == Owner.Enemy && (s.targetId == g.world.playerId || s.id == g.Player.targetId)).Select(s => $"{s.category} di {s.guards} mira {s.targetId} distanza {M.Distance(s, g.Player):0}"))} porto {q.id} mio bersaglio {g.Player.targetId}");
        }
        // I propri porti.
        {
            var g = Nuova();
            foreach (var p in g.world.ports.Where(p => p.sea == 1)) { p.owner = Owner.Player; if (p.step != null) p.levels[(int)WorksId.Step] = 1; p.levels[(int)WorksId.Store] = 5; }
            g.world.ships.RemoveAll(s => s.owner == Owner.Enemy); g.world.respawns.Clear();
            foreach (var p in g.OwnPorts) Console.WriteLine($"      {p.name}: a partite {string.Join(" ", Data.AllGoods.Where(b => Market.ByLot(p, b)))}; sempre {string.Join(" ", Data.AllGoods.Where(b => p.sells[(int)b]))}; partita {Market.LotOf(p)}");
            var q = g.OwnPorts.First(p => Data.AllGoods.Any(b => Market.ByLot(p, b)));
            var cosa = Data.AllGoods.First(b => Market.ByLot(q, b));
            Ormeggia(g, q);
            g.world.ports.ForEach(p => p.chest = 0);
            var n = Math.Floor(Market.LotOf(q) / Data.Of(cosa).size);
            var oro = g.Player.gold; var scorta = q.stock[cosa];
            Dice($"porto proprio: compra {n} {cosa} al prezzo normale, non dal magazzino", g.Trade(Solo(cosa, n)) && oro - g.Player.gold == Math.Ceiling(n * Progress.PriceOf(cosa, q) - 1e-9) && q.stock[cosa] == scorta && q.contact.trust == 0);
            Dice("   poi costa di più", Market.CostAt(q, cosa, q.stall.bought) > Progress.PriceOf(cosa, q));
            g.Player.cargo[cosa] = 0;
            Dice("   direttamente in magazzino", g.Trade(Solo(cosa, 2), true) && q.stock[cosa] == scorta + 2 && g.Player.cargo[cosa] == 0);
            {
                var scorte = Materials.ReserveOf(q, cosa);
                foreach (var b in Data.AllGoods) { q.stock[b] = 0; q.stall.kept[b] = 0; }
                q.stall.bought = 0; g.Trade(Solo(cosa, 18), true);
                Dice("   la merce comprata i mercantili non la toccano", Math.Min(18, q.stock[cosa]) == 18 && Materials.ReserveOf(q, cosa) >= 18 && Materials.LackingOf(q, cosa) <= Math.Max(0, scorte), $"da parte {Materials.ReserveOf(q, cosa)}");
                Dice("   nemmeno riaprendo", Riapri(g).world.PortBy(q.id).stall.kept[cosa] == 18);
                g.MoveGoods(cosa, 8);
                Dice("   caricarne 8 ne lascia 10 da parte", q.stall.kept[cosa] == 10);
                Dice("   liberata torna dei mercantili", g.Release(cosa) && q.stall.kept[cosa] == 0);
            }
            foreach (var b in Data.AllGoods) q.stock[b] = 0; q.stock[Good.Wood] = Production.StoreSize(q);
            Dice("   se è pieno no", !g.Trade(Solo(cosa, 1), true));
            var passo = g.OwnPorts.FirstOrDefault(p => p.step != null && p.step.to != Good.Ball);
            if (passo != null) { passo.levels[(int)WorksId.Step] = 0; Dice("   la seconda lavorazione non costruita non si compra", !Market.ByLot(passo, passo.step.to)); }
        }
        // Nessun giro deve regalare oro: ogni coppia di porti, in ogni stato di possesso e con la fiducia massima.
        {
            var peggio = double.NegativeInfinity; var chi = ""; var giri = 0; var ricchi = 0; var guadagni = new System.Collections.Generic.SortedDictionary<string, double>();
            foreach (var seme in new[] { 6, 11, 23 })
            {
                var g = new Game(seme, null, () => 0.5);
                foreach (var p in g.world.ports) { if (p.step != null) p.levels[(int)WorksId.Step] = 1; }
                foreach (var a in g.world.ports) foreach (var b in g.world.ports)
                    foreach (var mioA in new[] { true, false }) foreach (var mioB in new[] { true, false })
                    {
                        if (a == b && mioA != mioB) continue;
                        (a.owner, b.owner) = (mioA ? Owner.Player : Owner.Enemy, mioB ? Owner.Player : Owner.Enemy);
                        a.contact.trust = b.contact.trust = 10;
                        foreach (var m in Data.AllGoods)
                        {
                            if (!Progress.SellsHere(a, m) || !Progress.BuysHere(b, m) || Ammo.Is(m) || Data.Supplies.Contains(m)) continue; // le provviste valgono spiccioli, e il loro prezzo cambia già da un porto all'altro
                            giri++;
                            var resa = Market.PriceAt(b, m) / Market.CostAt(a, m, 0) - 1;
                            var nuovo = !mioA || !mioB || Market.ByLot(a, m);
                            if (resa > 0) { ricchi++; if (nuovo) guadagni[m + (mioA ? " mio" : " nemico") + (mioB ? " mio" : " nemico")] = Math.Max(guadagni.TryGetValue(m + (mioA ? " mio" : " nemico") + (mioB ? " mio" : " nemico"), out var gia) ? gia : 0, resa); }
                            if (!nuovo) continue;
                            if (a == b && resa > 0) Dice($"stesso porto {a.name} {m}", false, $"{resa:P0}");
                            if (resa > peggio) { peggio = resa; chi = $"{m} da {a.name} ({(mioA ? "mio" : "nemico")}) a {b.name} ({(mioB ? "mio" : "nemico")})"; }
                        }
                    }
            }
            Dice("comprare e rivendere non rende, tolte le provviste", peggio <= 0, $"{giri} giri, in guadagno {ricchi}, il migliore {peggio:P0}: {chi}");
            foreach (var (k, v) in guadagni) Console.WriteLine($"      {k}: {v:P0}");
            foreach (var c in new[] { Category.Cargo, Category.Ward, Category.Bomb })
            {
                var g = Nuova(8);
                var q = g.OwnPorts[0];
                foreach (var p in g.world.ports.Where(p => p.sea == 1).Take(4)) { p.owner = Owner.Player; p.levels[(int)WorksId.Store] = 8; foreach (var b in new[] { Good.Plank, Good.Ingot, Good.Cannon, Good.Cloth }) p.stock[b] = 60; p.shipyard = true; }
                Ormeggia(g, q);
                var materiali = 0.0; var oro = g.Player.gold;
                double Scorte() => g.OwnPorts.Sum(p => Data.AllGoods.Sum(b => p.stock[b] * Data.Of(b).price));
                var prima = Scorte();
                var nave = c == Category.Cargo ? (g.BuyTrader() is Route r ? g.fleet.ShipOf(r) : null) : g.BuyWarship(c);
                materiali = prima - Scorte();
                var speso = oro - g.Player.gold;
                Dice($"nave {c}: venduta rende l'oro speso e non di più", nave != null && Progress.ShipWorth(c, 1) <= speso + 1e-6, $"spesi {speso} oro e {materiali:0} di materiali, torna {Progress.ShipWorth(c, 1)}");
                for (var l = 1; nave != null && l < 8; l++) { nave.level = l; var conto = g.ShipQuote(nave); var sale = Progress.ShipWorth(c, l + 1) - Progress.ShipWorth(c, l); if (sale > conto.cost + conto.materials.Sum(m => m.need * Data.Of(m.good).price) + .5) Dice($"   livello {l}", false, $"costa {conto.cost}, rende {sale}"); }
            }
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }
}
