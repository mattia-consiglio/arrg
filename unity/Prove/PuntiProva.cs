using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;

/// <summary>La rotta del giocatore con i punti scelti da lui: ci passa davvero, in ordine, e arriva dove doveva. Anche riaprendo il gioco e a gioco chiuso.</summary>
static class PuntiProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static Game Copia(Game g, double at = 0) => new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => at);

    public static void Run()
    {
        var giusti = 0; var tutti = 0;
        foreach (var seme in Enumerable.Range(1, 12))
        {
            var g = new Game(seme, null, () => 0);
            g.SetLevel(5); g.FillSupplies(); g.SetTrials(new Trials { heal = true, supplies = true });
            // Di isola in isola, con due punti a lato della linea diritta.
            var meta = g.world.ports.Where(p => p.sea == 1).OrderByDescending(p => M.Distance(p.dock, g.Player)).First();
            g.DockAt(meta.id);
            var (da, a) = (g.Player.At, meta.dock);
            double dx = a.x - da.x, dz = a.z - da.z;
            var voluti = new List<Pt> { new Pt(da.x + dx * .3 - dz * .2, da.z + dz * .3 + dx * .2), new Pt(da.x + dx * .7 + dz * .15, da.z + dz * .7 - dx * .15) };
            Dice($"seme {seme}: i punti si mettono", g.SetWaypoints(voluti) && g.Waypoints.Count == 2 && g.Player.dockPort == meta.id);
            var punti = g.Waypoints;
            var copia = Copia(g);
            Dice("   riaprendo il gioco ci sono ancora", copia.Waypoints.Count == 2 && M.Distance(copia.Waypoints[1], punti[1]) < 1 && copia.Player.dockPort == meta.id);
            var vicino = new[] { double.MaxValue, double.MaxValue };
            var spariti = new List<double>();
            for (var t = 0.0; t < 400 && !g.Player.docked; t += 1 / 15.0)
            {
                g.Step(1 / 15.0); g.world.events.Clear();
                if (g.Player == null) break;
                for (var i = 0; i < 2; i++) vicino[i] = Math.Min(vicino[i], M.Distance(g.Player, punti[i]));
                while (spariti.Count < 2 - g.Waypoints.Count) spariti.Add(M.Distance(g.Player, punti[spariti.Count]));
            }
            tutti += 2; giusti += vicino.Count(v => v < 12);
            Dice("   ci passa e arriva in porto", g.Player != null && g.Player.docked && g.Player.dockPort == meta.id && vicino.All(v => v < 12), $"a {vicino[0]:0.0} e {vicino[1]:0.0} metri, spariscono a {string.Join(" e ", spariti.Select(s => s.ToString("0")))}");
            copia.Absent(600);
            Dice("   e a gioco chiuso arriva lo stesso", copia.Player.docked && copia.Player.dockPort == meta.id);
        }
        var h = new Game(3, null, () => 0);
        h.SailTo(new Pt(h.Player.x + 120, h.Player.z + 90));
        h.SetWaypoints(new List<Pt> { new Pt(h.Player.x + 20, h.Player.z + 90) });
        h.SailTo(new Pt(h.Player.x - 100, h.Player.z + 90));
        Dice("un ordine nuovo toglie i punti vecchi", h.Waypoints.Count == 0 && h.CanBend);
        Dice("e la partita salvata non li ha", h.Save().player.via.Count == 0);
        Console.WriteLine($"{giusti} punti toccati su {tutti}. " + (male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO"));
    }
}
