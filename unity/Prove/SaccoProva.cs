using System;
using System.Linq;
using Arrg.Regole;

/// <summary>Un assalto riuscito saccheggia e basta: un quarto delle merci, cinque minuti senza produrre, e il porto resta. Il nemico arriva davvero, per mare.</summary>
static class SaccoProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }

    public static void Run()
    {
        for (var seme = 1; seme <= 8; seme++)
        {
            double adesso = 1e12;
            var g = new Game(seme, null, () => adesso);
            var casa = g.OwnPorts.First();
            var port = g.world.ports.First(p => p.owner != Owner.Player && p.sea == 1 && p.makes != null);
            g.world.Remove(s => s.guards == port.id);
            port.owner = Owner.Player;
            port.truceUntil = 0;
            var giro = g.world.routes.Count;
            g.sieges.Launch(port);
            var arrivati = g.world.ships.Count(s => s.raids == port.id);
            double prima = 0, oro = 0, durata = 0; var esito = "";
            for (; durata < 400 && esito == ""; durata += 1 / 30.0)
            {
                // Merci ferme fino all'ultimo istante, così si vede solo ciò che prendono i nemici.
                foreach (var id in Data.AllGoods) port.stock[id] = 0;
                port.stock[Good.Plank] = 8; port.stock[Good.Rum] = 4;
                prima = 12; oro = port.chest;
                g.Step(1 / 30.0);
                foreach (var e in g.world.events) if (e.portId == port.id && (e.type == EventType.Plundered || e.type == EventType.Lost || e.type == EventType.Repelled)) esito = $"{e.type} {e.amount}";
                g.world.events.Clear();
            }
            Dice($"mare {seme}: {arrivati} navi, saccheggio dopo {durata:0} secondi", esito == "Plundered 3", esito);
            if (!esito.StartsWith("Plundered")) continue;
            Dice("   il porto resta, con cassa e rotte", port.owner == Owner.Player && port.chest >= oro && g.world.routes.Count == giro && g.world.siege == null);
            Dice("   perso un quarto di ogni merce", Math.Abs(port.stock[Good.Plank] - 6) < .01 && Math.Abs(port.stock[Good.Rum] - 3) < .01, $"{port.stock[Good.Plank]} {port.stock[Good.Rum]}");
            Dice("   fermo per cinque minuti", port.halted > 299 && !Production.IsWorking(port));
            var letto = SaveText.Read(SaveText.Write(g.Save(), 0), out var guasto).game;
            var dopo = new Game(1, letto, () => adesso).world.PortBy(port.id);
            Dice("   il tempo fermo resta nel salvataggio", guasto == null && dopo.owner == Owner.Player && Math.Abs(dopo.halted - port.halted) < .01, $"{dopo.halted:0}");
            double Merce() => port.stock[port.makes.good];
            foreach (var id in Data.AllGoods) port.stock[id] = 0;
            void Passa(double s) { for (; s > 0; s -= 1 / 30.0) { g.Step(1 / 30.0); g.world.events.Clear(); } }
            Passa(280);
            Dice("   dopo quasi cinque minuti non ha prodotto niente", Merce() == 0);
            Passa(60);
            Dice("   poi riprende", Merce() > 0 && port.halted == 0, $"{Merce():0.0}");
            Dice("   chi ha saccheggiato se n'è andato", !g.world.ships.Exists(s => s.raids == port.id && M.Distance(s, port.dock) < 60));
            // A gioco chiuso il tempo fermo passa lo stesso.
            port.halted = 300; port.stock[port.makes.good] = 0;
            var via = new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => adesso);
            via.Absent(3600);
            var q = via.world.PortBy(port.id);
            Dice("   un'ora a gioco chiuso: fermo solo per i primi cinque minuti", q.halted == 0 && q.stock[q.makes.good] > 0, $"{q.stock[q.makes.good]:0}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : $"{male} COSE DA GUARDARE");
    }
}
