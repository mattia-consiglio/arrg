using System;
using System.Linq;
using Arrg.Regole;

/// <summary>Gli aiuti del debug e la scossa del telefono.</summary>
static class DebugProva
{
    static void Dice(string cosa, bool bene) { Console.WriteLine($"{(bene ? "bene" : "MALE")}  {cosa}"); if (!bene) Environment.ExitCode = 1; }

    /// <summary>Un movimento: dato il tempo in secondi, l'accelerazione in g con la gravità. Conta quante scosse riconosce.</summary>
    static int Muovi(double secondi, Func<double, (double x, double y, double z)> come, double hz = 60)
    {
        var s = new Shake();
        var n = 0;
        for (var t = 0.0; t < secondi; t += 1 / hz) { var (x, y, z) = come(t); if (s.Feel(x, y, z, 1 / hz)) n++; }
        return n;
    }

    public static void Run()
    {
        double Onda(double t, double hz) => Math.Sin(t * hz * Math.PI * 2);
        foreach (var hz in new[] { 3.0, 4, 5, 6 })
            foreach (var (nome, x, y, z) in new[] { ("di lato", 1.0, 0.0, 0.0), ("su e giù", 0, 1, 0), ("avanti", 0, 0, 1), ("in diagonale", .7, .5, .5) })
                Dice($"scosso {nome} a {hz} Hz", Muovi(2, t => { var a = t is > .4 and < 1.8 ? 3 * Onda(t, hz) : 0; return (x * a, -1 + y * a, z * a); }) >= 1);
        var caso = new Random(4);
        Dice("fermo in mano", Muovi(60, t => (caso.NextDouble() * .1, -1 + caso.NextDouble() * .1, 0)) == 0);
        Dice("camminando", Muovi(60, t => (.3 * Onda(t, 1), -1 + .9 * Onda(t, 2), .3 * Onda(t, 2))) == 0);
        Dice("di corsa", Muovi(60, t => (.5 * Onda(t, 1.4), -1 + 1.5 * Onda(t, 2.8), .4 * Onda(t, 2.8))) == 0);
        Dice("girato in fretta", Muovi(20, t => (Math.Sin(t * 4), -Math.Cos(t * 4), 0)) == 0);
        Dice("dita che picchiano", Muovi(20, t => (0, -1, t % .2 < .02 ? -1.2 : 0)) == 0);
        Dice("caduto e rimbalzato", Muovi(5, t => t is > 1 and < 1.4 ? (0, 0, 0) : t is > 1.4 and < 1.43 ? (0, -9, 3) : t is > 1.6 and < 1.63 ? (0, 5, 0) : (0, -1.0, 0)) == 0);
        Dice("due colpi secchi", Muovi(5, t => (t is > 1 and < 1.3 ? 4 * Onda(t, 4) : 0, -1, 0)) == 0);
        Dice("30 letture al secondo", Muovi(2, t => (3 * Onda(t, 5), -1, 0), 30) >= 1);

        var g = new Game(7);
        void Passa(double s) { for (; s > 0; s -= 1 / 30.0) { g.Step(1 / 30.0); g.world.events.Clear(); } }
        Passa(1);
        g.missions.log.met.AddRange(new[] { "salpa", "affonda", "bottino", "porto", "sconfitta" });
        var p = g.Player;
        g.SetLevel(10); g.Teleport(new Pt(p.x + 200, p.z)); Passa(1);
        var palle = p.cargo[Good.Ball];
        g.Broadside(0); var colpi = g.world.shots.Count; Passa(6);
        Dice($"bordata a vuoto: {colpi} colpi, palle {palle:0} e poi {p.cargo[Good.Ball]:0}", colpi == Data.StatsFor(p).cannons * 2 && p.cargo[Good.Ball] == palle && g.world.shots.Count == 0);
        g.SetTrials(new Trials { still = true }); g.SetHealth(.25);
        var voluta = p.hp;
        var nemica = g.Summon(Category.Flagship, 12);
        Dice($"nave chiamata di livello {nemica?.level}", nemica?.level == 12);
        g.Attack(nemica.id); Passa(40);
        Dice($"vita ferma a {p.hp:0.0} dopo la battaglia", g.Player == p && Math.Abs(p.hp - voluta) < .01);
        g.SetTrials(new Trials { goods = true }); Passa(.1);
        var oro = p.gold; p.gold -= 50; p.cargo[Good.Food] = 0; Passa(.1);
        Dice("oro e merci fermi", p.gold >= oro && p.cargo[Good.Food] > 0);
        g.SetTrials(new Trials()); p.gold -= 50; Passa(.1);
        Dice("spenti, l'oro cala", p.gold < oro);
        foreach (var c in Enum.GetValues<Category>().Where(c => Data.Of(c).beast != null))
        {
            Dice($"mostro {c} livello 9", g.SummonBeast(c, 9) && g.world.ships.Any(s => s.category == c && s.level == 9));
            Passa(1);
        }
        g.Discover();
        // Tutto ciò che esiste si vede; dove il mare non c'è ancora resta la nebbia.
        var aperti = Enumerable.Range(0, g.vision.nx * g.vision.nz).Count(i => Chart.SeaAt(new Pt(Vision.MiddleOf(i % g.vision.nx, g.vision.bounds.x), Vision.MiddleOf(i / g.vision.nx, g.vision.bounds.z))) <= g.world.seas.Count);
        Dice($"mappa scoperta: {g.vision.known} riquadri su {aperti}", g.vision.known == aperti && aperti > 0);
        var ora = g.missions.Current.id; g.Accomplish(ora);
        Dice("missione compiuta", g.missions.log.met.Contains(ora)); g.Rewind(ora);
        Dice("missione riaperta", g.missions.Current.id == ora); g.Rewind(null);
        Dice("tutte da capo", g.missions.log.met.Count == 0);
        Passa(20);
        var testo = SaveText.Write(g.Save(), 0);
        Dice("si salva e si rilegge", SaveText.Read(testo, out _) != null);
        {
            var h = new Game(3); var io = h.Player; var porto = h.NearestPort();
            for (var i = 0; i < 40; i++) h.Step(1 / 30.0);
            h.SailTo(new Pt(io.x + 150, io.z + 90)); var meta = io.path[io.path.Count - 1];
            for (var i = 0; i < 90; i++) h.Step(1 / 30.0);
            var j = new Game(3, SaveText.Read(SaveText.Write(h.Save(), 0), out _).game);
            Dice("la nave riprende la rotta", j.Player.path.Count > 0 && M.Distance(j.Player.path[j.Player.path.Count - 1], meta) < 3 && M.Distance(j.Player, io) < 2);
            h.DockAt(porto.id); if (!io.docked) { j = new Game(3, SaveText.Read(SaveText.Write(h.Save(), 0), out _).game); Dice("e anche verso un porto", j.Player.dockPort == porto.id && !j.Player.docked && j.Player.path.Count > 0); }
        }
            Dice("una partita nuova tiene le regole nuove delle isole", g.isles == Island.NewestRules && SaveText.Read(testo, out _).game.isles == Island.NewestRules);
            var vecchia = System.Text.RegularExpressions.Regex.Replace(testo, "\"isles\":\\s*\\d+,?", "");
            var ripresa = new Game(1, SaveText.Read(vecchia, out _).game);
            Dice("una partita di prima resta con le isole di prima", vecchia != testo && ripresa.isles == 1 && ripresa.world.islands.TrueForAll(i => i.rules == 1) && ripresa.Save().isles == 1);
    }
}
