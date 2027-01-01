using System;
using System.Linq;
using System.Reflection;
using Arrg.Regole;

/// <summary>Scoperte e albero della ricerca: si guadagnano salendo di livello, si spendono in ordine, e tutto si ritrova riaprendo il gioco.</summary>
static class RicercaProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static Game Riapri(Game g) => new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0);

    public static void Run()
    {
        var g = new Game(3, null, () => 0);
        Dice("partita nuova: nessuna Scoperta, albero chiuso", g.study.points == 0 && g.study.ProblemOf("carpentiere", g.Player.level) == ResearchProblem.Closed);
        var sale = typeof(Game).GetMethod("GainXp", BindingFlags.NonPublic | BindingFlags.Instance);
        sale.Invoke(g, new object[] { g.Player, Progress.XpToNext(1) });
        Dice("livello 2: ancora chiusa, nessuna Scoperta", g.Player.level == 2 && g.study.points == 0 && g.study.ProblemOf("carpentiere", 2) == ResearchProblem.Closed);
        var prima = Riapri(g); prima.study.points = 20; prima.study.reached = 2; prima = Riapri(prima);
        sale.Invoke(prima, new object[] { prima.Player, Progress.XpToNext(2) });
        Dice("chi aveva già le 20 del livello 2 ne prende 30", prima.study.points == 50, $"{prima.study.points}");
        var aperta = Riapri(g); aperta.study.points = 30; aperta.study.reached = 2; aperta.study.levels["carpentiere"] = 1; aperta = Riapri(aperta);
        Dice("chi al livello 2 ha già studiato continua", aperta.study.ProblemOf("carpentiere", 2) != ResearchProblem.Closed);
        sale.Invoke(g, new object[] { g.Player, Progress.XpToNext(2) });
        Dice("livello 3: 50 Scoperte", g.Player.level == 3 && g.study.points == 50, $"{g.study.points}");
        Dice("si compra solo ciò che la nave permette", !g.Learn("scatto") && !g.Learn("inesistente") && g.study.points == 50);
        var tre = Riapri(g); foreach (var x in Research.All.Where(x => x.ShipLevel(1) <= 3).OrderBy(x => x.needs.Length)) tre.Learn(x.id);
        Dice("con 50 si fanno tutte quelle del livello 3", Research.All.Where(x => x.ShipLevel(1) <= 3).All(x => tre.study.Level(x.id) == 1), $"restano {tre.study.points}");
        Dice("prima ricerca: 10 Scoperte in meno", g.Learn("carpentiere") && g.study.points == 40 && g.study.Level("carpentiere") == 1);
        var r = Riapri(g);
        Dice("riaprendo il gioco si ritrova tutto, senza premi doppi", r.study.points == 40 && r.study.Level("carpentiere") == 1 && r.study.reached == 3);
        sale.Invoke(r, new object[] { r.Player, Progress.XpToNext(3) + Progress.XpToNext(4) });
        Dice("due livelli insieme: 40 e 50 in più", r.Player.level == 5 && r.study.points == 130, $"{r.study.points}");
        Dice("i requisiti contano", r.study.ProblemOf("scatto", 4) == ResearchProblem.Needs && r.Learn("recupero") && r.Learn("scatto"));
        r.SetLevel(2); r.SetLevel(5);
        Dice("tornare su un livello già premiato non paga di nuovo", r.study.points == 100, $"{r.study.points}");

        var testo = SaveText.Write(new Game(5, null, () => 0).Save(), 0);
        var vecchio = SaveText.Read(testo, out _).game; vecchio.study = null; vecchio.player.level = 5;
        Dice("partita di prima della ricerca, livello 5: 20+30+40+50", new Game(1, vecchio, () => 0).study.points == 140);
        g.study.levels["futura"] = 3;
        Dice("una ricerca sconosciuta resta nel salvataggio", Riapri(g).study.Level("futura") == 3);

        // Tutto l'albero si può completare, rispettando i requisiti a ogni passo.
        var s = new Study { points = 1e15 }; var fatte = true;
        while (fatte) { fatte = false; foreach (var x in Research.All) if ((!x.Endless || s.Level(x.id) < 30) && s.Learn(x.id, 99)) fatte = true; }
        Dice("tutte le ricerche si raggiungono", Research.All.All(x => s.Level(x.id) == (x.Endless ? 30 : x.most)));
        foreach (var x in Research.All.Where(x => x.Endless))
        {
            var costi = Enumerable.Range(1, 40).Select(x.CostOf).ToArray(); var valori = Enumerable.Range(1, 40).Select(n => x.ValueAt(n).Value).ToArray();
            var regola = Enumerable.Range(25, 15).All(n => costi[n] == Math.Ceiling(costi[n - 1] * 1.5)) && Enumerable.Range(1, 39).All(n => costi[n] > costi[n - 1] && valori[n] > valori[n - 1]);
            var passo = Enumerable.Range(10, 30).All(n => Math.Abs(valori[n] - valori[n - 5] - (valori[9] - valori[4])) < 1e-6);
            Dice($"   senza fine, {x.id}: oltre il 25 continua uguale", regola && passo, $"costo 26: {costi[25]}, valore 26: {valori[25]}");
        }
        // Quanto si può studiare con i soli livelli: per giudicare il ritmo.
        foreach (var livello in new[] { 5, 10, 15, 20 })
        {
            var tutto = Enumerable.Range(2, livello - 1).Sum(Study.Reward);
            Console.WriteLine($"      nave al {livello}: {tutto} Scoperte in tutto; i primi livelli delle ricerche aperte costano {Research.All.Where(x => x.ShipLevel(1) <= livello).Sum(x => x.CostOf(1))}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : $"{male} COSE DA GUARDARE");
    }
}
