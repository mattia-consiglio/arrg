using System;
using System.Linq;
using Arrg.Regole;

/// <summary>"Dove spendere": ciò che l'elenco dice di poter pagare si paga davvero, a quel prezzo. E il conto dell'oro torna.</summary>
static class SpeseProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static void Ormeggia(Game g, Port p) { g.Player.At = p.dock; g.Player.docked = true; g.Player.dockPort = p.id; g.Player.path.Clear(); }

    public static void Run()
    {
        foreach (var (oro, merci) in new[] { (60.0, 0), (400.0, 6), (20000.0, 30) })
        {
            var caso = new Random(7);
            var g = new Game(6, null, () => 0.5);
            g.SetLevel(6);
            g.world.ships.RemoveAll(s => s.owner == Owner.Enemy); g.world.respawns.Clear();
            foreach (var p in g.world.ports.Where(p => p.sea == 1).Take(4)) { p.owner = Owner.Player; p.levels[(int)WorksId.Store] = 2; p.chest = 0; foreach (var b in new[] { Good.Plank, Good.Ingot, Good.Cannon }) p.stock[b] = caso.Next(merci + 1); }
            g.Player.gold = oro;
            g.Enlist(Category.Ward, 3); g.Enlist(Category.Cargo, 2);
            if (merci > 0) { g.Enlist(Category.Bomb, 2); g.Enlist(Category.Bomb, 4).hp = 0; foreach (var s in g.world.ships.Where(s => s.hp == 0).ToList()) typeof(Game).GetMethod("Sink", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance).Invoke(g, new object[] { s, false }); }
            var tutte = g.Expenses();
            Dice($"oro {oro}, merci {merci}: {tutte.Count} spese possibili, {g.Affordable().Count} mostrate", tutte.Count > 8 && g.Affordable().Count <= 5);
            var inizio = g.Player.gold;
            double Conto() => g.world.ledger.got.Values.Sum() - g.world.ledger.spent.Values.Sum();
            var prima = Conto();
            int fatte = 0;
            for (var giro = 0; giro < 60; giro++)
            {
                var lista = g.Affordable();
                if (lista.Count == 0) break;
                if (lista.Count > 1 && lista.Any(e => e.kind == ExpenseKind.Mend) && lista[0].kind != ExpenseKind.Mend) Dice("le riparazioni stanno in cima", false);
                var e = lista[giro % lista.Count];
                if (e.port != null) Ormeggia(g, e.port); else { g.Player.docked = false; }
                var ha = g.Player.gold;
                var si = e.kind switch { ExpenseKind.Mend => g.Mend(e.ship.id), ExpenseKind.Ship => e.ship.category == Category.Cargo ? g.UpgradeTrader(g.world.RouteOf(e.ship.id).id) : g.UpgradeWarship(e.ship.id), ExpenseKind.Gear => g.BuyGear(e.gear), _ => g.Upgrade(e.works) };
                if (!si || Math.Abs(ha - g.Player.gold - e.bill.cost) > .01) Dice($"   {e.kind} {e.gear} {e.works} {e.port?.name}", false, $"riuscita {si}, chiesti {e.bill.cost}, pagati {ha - g.Player.gold}");
                fatte++;
            }
            Dice($"   {fatte} spese fatte, tutte al prezzo detto", fatte > 0 || oro < 100);
            Dice("   il conto torna", Math.Abs(Conto() - prima - (g.Player.gold - inizio)) < .01, $"{string.Join(", ", g.world.ledger.spent.Select(x => $"{x.Key} {x.Value}"))}");
            var poi = g.Closest();
            Dice("   poi mostra la più vicina", g.Affordable().Count > 0 || poi != null && poi.lacking > 0, poi == null ? "" : $"{poi.kind} {poi.lacking:0}");
            var altra = new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0.5);
            Dice("   il conto resta riaprendo", altra.world.ledger.spent.SequenceEqual(g.world.ledger.spent) && altra.world.ledger.got.SequenceEqual(g.world.ledger.got));
        }
        // Venti minuti di gioco qualunque: ogni moneta entrata o uscita ha il suo perché.
        {
            var g = new Game(6, null, () => 0.5);
            g.SetLevel(4);
            var porti = g.world.ports.Where(p => p.sea == 1).Take(3).ToList();
            foreach (var p in porti) p.owner = Owner.Player;
            var nave = g.Enlist(Category.Cargo, 3);
            var legno = porti.FirstOrDefault(p => p.makes != null);
            g.world.RouteOf(nave.id).stops = new System.Collections.Generic.List<Stop> { new Stop(legno.id, legno.makes.good), new Stop(porti.First(p => p != legno).id) };
            Ormeggia(g, porti[0]);
            var oro = g.Player.gold;
            for (var i = 0; i < 20 * 60 * 30; i++) { g.Step(1 / 30.0); g.world.events.Clear(); }
            g.Absent(3600);
            var l = g.world.ledger;
            Dice("in venti minuti e un'ora a gioco chiuso il conto torna", Math.Abs(l.got.Values.Sum() - l.spent.Values.Sum() - (g.Player.gold - oro)) < .5, $"{g.Player.gold - oro:0} oro: {string.Join(", ", l.got.Select(x => $"{x.Key} {x.Value:0}"))}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }
}
