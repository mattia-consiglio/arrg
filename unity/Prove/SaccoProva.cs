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
        Ormeggiato();
        Scudo();
        Console.WriteLine(male == 0 ? "TUTTO BENE" : $"{male} COSE DA GUARDARE");
    }

    /// <summary>Fino al livello 3 un porto non si assalta; per il 4 serve prima la torre al 3.</summary>
    /// <summary>Il giocatore fermo nel proprio porto, con una torre forte: l'assalto deve arrivare e finire, non restare al largo.</summary>
    static void Ormeggiato()
    {
        foreach (var livello in new[] { 4, 9, 14, 20 })
            for (var seme = 1; seme <= 6; seme++)
            {
                double adesso = 1e12;
                var g = new Game(seme, null, () => adesso);
                g.SetLevel(livello);
                var port = g.world.ports.First(p => p.owner != Owner.Player && p.sea == 1 && p.makes != null);
                g.world.Remove(s => s.guards == port.id);
                port.owner = Owner.Player;
                port.levels[(int)WorksId.Tower] = livello;
                port.levels[(int)WorksId.Work] = 12;
                g.sieges.Raise(port);
                g.Player.At = port.dock;
                foreach (var altra in g.world.ships.Where(s => s.owner == Owner.Enemy && s.raids == null).ToList()) g.world.Remove(s => s == altra);
                g.sieges.Launch(port);
                double arrivo = -1, t = 0; var esito = ""; var lasciati = 0;
                for (; t < 400 && esito == ""; t += 1 / 30.0)
                {
                    g.Step(1 / 30.0);
                    if (arrivo < 0 && g.world.siege?.arrived == true) arrivo = t;
                    foreach (var e in g.world.events) { if (e.type == EventType.LostInterest) lasciati++; if (e.portId == port.id && (e.type == EventType.Plundered || e.type == EventType.Repelled)) esito = e.type.ToString(); }
                    g.world.events.Clear();
                }
                Dice($"ormeggiato, nave e torre {livello}, mare {seme}", arrivo >= 0 && arrivo < 120 && esito != "" && lasciati == 0, $"arrivo {arrivo:0} s, {esito} dopo {t:0} s, inseguimenti lasciati {lasciati}");
            }
    }

    static void Scudo()
    {
        var g = new Game(4, null, () => 1e12);
        g.SetLevel(12);
        var port = g.world.ports.First(p => p.owner != Owner.Player && p.sea == 1 && p.makes != null && p.step != null);
        g.world.Remove(s => s.guards == port.id);
        port.owner = Owner.Player;
        void Livelli(int magazzino, int lavoro, int torre) { port.levels[(int)WorksId.Store] = magazzino; port.levels[(int)WorksId.Work] = lavoro; port.levels[(int)WorksId.Step] = 0; port.levels[(int)WorksId.Tower] = torre; }
        Livelli(1, 1, 0);
        Dice("appena preso: scudo, nessun assalto, si migliora tutto", !g.sieges.Exposed(port) && !Production.NeedsTower(WorksId.Store, port));
        Livelli(7, 6, 0);
        Dice("livello 3 quasi 4 senza torre: lo scudo resta e serve la torre", Production.PortLevel(port) == 3 && !g.sieges.Exposed(port) && Production.NeedsTower(WorksId.Store, port) && Production.NeedsTower(WorksId.Work, port) && !Production.NeedsTower(WorksId.Tower, port));
        Livelli(6, 4, 3);
        Dice("torre al 3: si può salire, e allora si può essere assaltati", Production.PortLevel(port) == 3 && !Production.NeedsTower(WorksId.Store, port) && !g.sieges.Exposed(port));
        Livelli(7, 4, 3);
        Dice("livello 4: niente scudo", Production.PortLevel(port) == 4 && g.sieges.Exposed(port));
        Livelli(12, 9, 1);
        Dice("vecchio porto già oltre il 3 con la torre all'1: scudo, e solo la torre si migliora", Production.PortLevel(port) > 4 && !g.sieges.Exposed(port) && Production.NeedsTower(WorksId.Work, port) && !Production.NeedsTower(WorksId.Tower, port));
        var casa = g.world.ports.First(Sieges.IsHome);
        casa.levels[0] = casa.levels[1] = 9;
        Dice("porto di partenza: mai assaltato, e non gli serve la torre", !g.sieges.Exposed(casa) && !Production.NeedsTower(WorksId.Store, casa));
        // Il pulsante vero: in porto, con tutto il necessario.
        var io = g.Player;
        Livelli(7, 6, 0); io.x = port.dock.x; io.z = port.dock.z; io.dockPort = port.id; io.docked = true; io.gold = 1e9;
        foreach (var id in Data.AllGoods) port.stock[id] = 5000;
        Dice("   il miglioramento senza torre viene rifiutato", g.Port == port && !g.Upgrade(WorksId.Store) && port.Level(WorksId.Store) == 7);
        Dice("   la torre si costruisce", g.Upgrade(WorksId.Tower) && g.Upgrade(WorksId.Tower) && g.Upgrade(WorksId.Tower) && g.Upgrade(WorksId.Store));
    }
}
