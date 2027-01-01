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
        var aperta = Riapri(g); aperta.study.points = 30; aperta.study.reached = 2; aperta.study.levels["correzione"] = 1; aperta = Riapri(aperta);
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
        while (fatte) { fatte = false; foreach (var x in Research.All.Where(x => Study.Works(x.id))) if ((!x.Endless || s.Level(x.id) < 30) && s.Learn(x.id, 99)) fatte = true; }
        Dice("tutte le ricerche si raggiungono", Research.All.Where(x => Study.Works(x.id)).All(x => s.Level(x.id) == (x.Endless ? 30 : x.most)) && Research.All.All(x => Study.Works(x.id) || s.ProblemOf(x.id, 99) == ResearchProblem.Soon));
        foreach (var x in Research.All.Where(x => x.Endless))
        {
            var costi = Enumerable.Range(1, 40).Select(x.CostOf).ToArray(); var valori = Enumerable.Range(1, 40).Select(n => x.ValueAt(n).Value).ToArray();
            var regola = Enumerable.Range(25, 15).All(n => costi[n] == Math.Ceiling(costi[n - 1] * 1.5)) && Enumerable.Range(1, 39).All(n => costi[n] > costi[n - 1] && valori[n] > valori[n - 1]);
            var passo = Enumerable.Range(10, 30).All(n => Math.Abs(valori[n] - valori[n - 5] - (valori[9] - valori[4])) < 1e-6);
            Dice($"   senza fine, {x.id}: oltre il 25 continua uguale", regola && passo, $"costo 26: {costi[25]}, valore 26: {valori[25]}");
        }
        Effetti();
        // Quanto si può studiare con i soli livelli: per giudicare il ritmo.
        foreach (var livello in new[] { 5, 10, 15, 20 })
        {
            var tutto = Enumerable.Range(2, livello - 1).Sum(Study.Reward);
            Console.WriteLine($"      nave al {livello}: {tutto} Scoperte in tutto; i primi livelli delle ricerche aperte costano {Research.All.Where(x => x.ShipLevel(1) <= livello).Sum(x => x.CostOf(1))}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : $"{male} COSE DA GUARDARE");
    }

    static Game Con(int livello, params (string id, int n)[] fatte)
    {
        var g = new Game(6, null, () => 0.5);
        g.SetLevel(livello);
        foreach (var (id, n) in fatte) g.study.levels[id] = n;
        // Come se fossero state studiate: si rilegge la partita, così ogni nave riceve la sua parte.
        return new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0.5);
    }
    static void Passa(Game g, double s) { for (; s > 0; s -= 1 / 30.0) { g.Step(1 / 30.0); g.world.events.Clear(); } }
    static bool Quasi(double a, double b) => Math.Abs(a - b) < .012 * Math.Max(1, Math.Abs(b));

    static void Effetti()
    {
        Console.WriteLine("   gli effetti");
        ShipStats S(Game g, Ship n = null) => Data.StatsFor(n ?? g.Player);
        var base_ = Con(12);
        var vita = Con(12, ("vita", 5), ("danno", 5), ("ricarica", 5));
        Dice("vita +24% e velocità +1%", Quasi(S(vita).maxHp / S(base_).maxHp, 1.24) && Math.Abs(S(vita).speed / S(base_).speed - 1.01) < 1e-6);
        Dice("danno +12%, gittata +1%, ricarica +12%", Quasi(S(vita).damage / S(base_).damage, 1.12) && Math.Abs(S(vita).range / S(base_).range - 1.01) < 1e-6 && Quasi(S(base_).reload / S(vita).reload, 1.12));
        vita.Player.hp = S(vita).maxHp;
        Dice("la vita in più resta riaprendo", Quasi(Riapri(vita).Player.hp, S(vita).maxHp), $"{Riapri(vita).Player.hp} di {S(vita).maxHp}");
        var studia = Con(12, ("ricarica", 1), ("fantasma", 1), ("scatto", 1), ("recupero", 1)); studia.study.points = 1000; studia.Player.hp = S(studia).maxHp;
        Dice("studiare vita a nave intera la lascia intera", studia.Learn("vita") && Quasi(studia.Player.hp, S(studia).maxHp) && S(studia).maxHp > S(base_).maxHp);

        // Chi c'era prima dell'albero.
        foreach (var (liv, attesi) in new[] { (2, "carpentiere1"), (4, "carpentiere1 recupero1 scatto1 posti1"), (9, "carpentiere1 recupero1 scatto1 cannocchiale3 posti3"), (12, "carpentiere1 recupero1 scatto1 cannocchiale3 posti4") })
        {
            var v = new Game(5, null, () => 0.5); v.SetLevel(liv); var dati = v.Save(); dati.study.granted = false; dati.study.levels.Clear();
            var g = new Game(1, dati, () => 0.5);
            var ha = string.Join(" ", g.study.levels.Where(l => l.Value > 0).Select(l => l.Key + l.Value));
            Dice($"partita vecchia al {liv}: non si perde niente", ha == attesi && g.FollowLimit == Data.FollowLimit(liv), ha);
        }
        Dice("partita nuova: nessuna abilità regalata", new Game(5, null, () => 0.5).study.levels.Count == 0 && Riapri(base_).study.levels.Count == 0);
        Dice("senza ricerca niente scatto, riparazione in mare, notizie", !base_.Dash() && !base_.Knows(AbilityId.Arms) && !Fuori(base_).RepairNow());
        var sa = Con(12, ("scatto", 5), ("cannocchiale", 2), ("carpentiere", 5), ("posti", 4), ("sesto", 1), ("guardia", 2));
        sa.Dash(); Dice("scatto al massimo: attesa 50, +110%", sa.Player.dash == 50 && sa.Player.boon.dashBoost == 2.1);
        Dice("cannocchiale 2: cannoni e merci, non la rotta", sa.Knows(AbilityId.Arms) && sa.Knows(AbilityId.Freight) && !sa.Knows(AbilityId.Course));
        Fuori(sa); Dice("carpentiere 5: in mare costa il 10% in meno che in porto", Quasi(sa.RepairPrice / Progress.RepairAt(sa.OwnPorts[0]), .9) && sa.RepairsHere, $"{sa.RepairPrice:0.000}");
        Dice("sei navi al seguito, cinque di guardia", sa.FollowLimit == 6 && sa.GuardLimit == 5);

        // Porti e mercantili.
        var po = Con(12, ("produzione", 5), ("turno", 5), ("stiva", 5));
        Port mio = po.OwnPorts[0], suo = base_.OwnPorts[0];
        double Giorno(Port p) => Production.OutputOf(p, 1)?.perMinute ?? Production.StepOf(p, null, 1)?.perMinute ?? p.skill;
        Dice("produzione +24%, magazzino +5%", Quasi(Giorno(mio) / Giorno(suo), 1.24) && Quasi(Production.StoreSize(mio) / Production.StoreSize(suo), 1.05));
        var notte = Enumerable.Range(0, 400).Select(i => i * 3.0).First(t => Seas.PaceIn(t, null) < 1);
        Dice("di notte si lavora come di giorno", po.PaceOf(mio, notte) == 1 && base_.PaceOf(suo, notte) == .5);
        Ship Merc(Game g) { var n = g.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 3, g.Player.x, g.Player.z, 0)); return n; }
        Ship m1 = Merc(po), m0 = Merc(base_); foreach (var b in Data.AllGoods) m1.cargo[b] = m0.cargo[b] = 0;
        Dice("mercantile: +30% di carico, −2,5% di velocità", Quasi(S(po, m1).hold / S(base_, m0).hold, 1.3) && Quasi(S(po, m1).speed / S(base_, m0).speed, .975), $"{S(base_, m0).hold} {S(po, m1).hold}");

        // La squadra.
        var sq = Con(12, ("seguito", 5), ("danno", 5));
        Ship w1 = sq.Enlist(Category.Ward, 3), w0 = base_.Enlist(Category.Ward, 3);
        Dice("squadra: danno +12% e +24% insieme", Quasi(S(sq, w1).damage / S(base_, w0).damage, 1.12 * 1.24));

        // Scafo che ricresce.
        var ri = Fuori(Con(12, ("riparazione", 5))); ri.world.ships.RemoveAll(n => n.owner == Owner.Enemy); ri.Player.hp = 50; var pieno = S(ri).maxHp;
        Passa(ri, 20); Dice("ricresce dello 0,5% al secondo", Math.Abs(ri.Player.hp - 50 - pieno * .1) < 1, $"{ri.Player.hp - 50:0.0} in 20 secondi su {pieno}");

        // Palle che curvano, e nave fantasma: quante bordate vanno a segno.
        double Colpi(Game g, bool nemico, double andatura)
        {
            var io = g.Player; int dentro = 0, tutti = 0;
            var altro = g.AddShip(Owner.Enemy, new EnemySpawn(Category.Flagship, 5, io.x + 22, io.z, 0));
            for (var i = 0; i < 400; i++)
            {
                altro.At = new Pt(io.x + 22, io.z); altro.heading = 0; altro.speed = andatura; altro.hp = io.hp = 1e9;
                io.dash = nemico ? 60 : 0;
                g.world.shots.Clear(); g.world.events.Clear();
                g.Launch(nemico ? altro : io, nemico ? io : altro, HitLook.Ball, 0);
                g.world.shots[0].start = nemico ? altro.At : io.At; g.world.shots[0].delay = 0;
                // Mentre la palla vola il nemico vira e si sposta di lato.
                for (var t = 0; t < 90 && g.world.shots.Count > 0; t++) { if (!nemico) { altro.heading += .09; altro.At = new Pt(altro.x + M.Sin(altro.heading) * andatura / 30, altro.z + M.Cos(altro.heading) * andatura / 30); } g.UpdateShots(1 / 30.0); }
                tutti++; if (g.world.events.Any(e => e.type == EventType.Hit)) dentro++;
            }
            return (double)dentro / tutti;
        }
        double dritte = Colpi(Fuori(Con(12)), false, 14), curve = Colpi(Fuori(Con(12, ("correzione", 1))), false, 14), molte = Colpi(Fuori(Con(12, ("correzione", 5))), false, 14);
        Dice("contro chi vira le palle che curvano colpiscono di più", curve > dritte && molte > curve, $"{dritte:P0}, {curve:P0} al livello 1, {molte:P0} al 5");
        double solida = Colpi(Fuori(Con(12, ("scatto", 1))), true, 0), vaga = Colpi(Fuori(Con(12, ("scatto", 1), ("fantasma", 1))), true, 0), niente = Colpi(Fuori(Con(12, ("scatto", 1), ("fantasma", 5))), true, 0);
        Dice("nello Scatto: 20% attraversano al livello 1, tutte al 5", Math.Abs(vaga / solida - .8) < .07 && niente == 0, $"{solida:P0}, {vaga:P0}, {niente:P0}");

        // Navi che riemergono.
        var su = 0;
        var mare = Fuori(Con(12, ("ritorno", 5), ("posti", 4)));
        for (var i = 0; i < 60; i++)
        {
            var g = mare; g.world.laid.Clear();
            g.world.ships.RemoveAll(n => n.owner == Owner.Enemy || n.IsWarship);
            var n = g.Enlist(Category.Ward, 3); g.squadron.Assign(n, new Post(PostKind.Follow, 0));
            g.Damage(n, 1e6, 0, n.At, default); Passa(g, .1);
            if (g.LaidBy(n.id) == null && g.world.ships.Contains(n) && Quasi(n.hp, S(g, n).maxHp * .1) && M.Distance(n, g.Player) < 40) su++;
        }
        Dice("con il 60% riemergono circa 36 navi su 60, le altre aspettano in porto", su > 26 && su < 46, $"{su}");

        // Inseguimento automatico.
        foreach (var acceso in new[] { true, false })
        {
            var g = Fuori(Con(12, ("inseguimento", 1))); g.study.hounds = acceso; g.missions.log.met.Add("affonda");
            g.world.ships.RemoveAll(n => n.owner == Owner.Enemy);
            var preda = g.AddShip(Owner.Enemy, new EnemySpawn(Category.Cargo, 6, g.Player.x + 15, g.Player.z, 0));
            g.Attack(preda.id); var visto = false; preda.hp = Data.StatsFor(preda).maxHp * .3;
            for (var t = 0; t < 600 && !visto; t++) { g.Step(1 / 30.0); g.world.events.Clear(); visto = g.Player.pursuit; }
            Dice(acceso ? "insegue da sola chi scappa" : "spento, non insegue", visto == acceso);
        }
    }
    static Game Fuori(Game g)
    {
        var p = g.navigator.NearestSea(new Pt(-120, 250)); g.Player.docked = false; g.Player.dockPort = null; g.Player.At = p; return g;
    }
}
