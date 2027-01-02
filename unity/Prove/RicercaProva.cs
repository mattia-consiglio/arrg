using System;
using System.Linq;
using System.Reflection;
using Arrg.Regole;

/// <summary>Punti ricerca e albero della ricerca: si guadagnano salendo di livello, si spendono in ordine, e tutto si ritrova riaprendo il gioco.</summary>
static class RicercaProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static Game Riapri(Game g) => new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0);

    public static void Run()
    {
        var g = new Game(3, null, () => 0);
        Dice("partita nuova: nessun punto ricerca, albero chiuso", g.study.points == 0 && g.study.ProblemOf("carpentiere", g.Player.level) == ResearchProblem.Closed);
        g.GainXp(g.Player, Progress.XpToNext(1));
        Dice("livello 2: ancora chiusa, nessun punto ricerca", g.Player.level == 2 && g.study.points == 0 && g.study.ProblemOf("carpentiere", 2) == ResearchProblem.Closed);
        var prima = Riapri(g); prima.study.points = 20; prima.study.reached = 2; prima = Riapri(prima);
        prima.GainXp(prima.Player, Progress.XpToNext(2));
        Dice("chi aveva già le 20 del livello 2 ne prende 30", prima.study.points == 50, $"{prima.study.points}");
        var aperta = Riapri(g); aperta.study.points = 30; aperta.study.reached = 2; aperta.study.levels["correzione"] = 1; aperta = Riapri(aperta);
        Dice("chi al livello 2 ha già studiato continua", aperta.study.ProblemOf("carpentiere", 2) != ResearchProblem.Closed);
        g.GainXp(g.Player, Progress.XpToNext(2));
        Dice("livello 3: 50 punti ricerca", g.Player.level == 3 && g.study.points == 50, $"{g.study.points}");
        Dice("si compra solo ciò che la nave permette", !g.Learn("scatto") && !g.Learn("inesistente") && g.study.points == 50);
        var tre = Riapri(g); foreach (var x in Research.All.Where(x => x.ShipLevel(1) <= 3).OrderBy(x => x.needs.Length)) tre.Learn(x.id);
        Dice("con 50 si fanno tutte quelle del livello 3", Research.All.Where(x => x.ShipLevel(1) <= 3).All(x => tre.study.Level(x.id) == 1), $"restano {tre.study.points}");
        Dice("prima ricerca: 10 punti ricerca in meno", g.Learn("carpentiere") && g.study.points == 40 && g.study.Level("carpentiere") == 1);
        var r = Riapri(g);
        Dice("riaprendo il gioco si ritrova tutto, senza premi doppi", r.study.points == 40 && r.study.Level("carpentiere") == 1 && r.study.reached == 3);
        r.GainXp(r.Player, Progress.XpToNext(3) + Progress.XpToNext(4));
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
        Bordate();
        Meraviglie();
        // Quanto si può studiare con i soli livelli: per giudicare il ritmo.
        foreach (var livello in new[] { 5, 10, 15, 20 })
        {
            var tutto = Enumerable.Range(2, livello - 1).Sum(Study.Reward);
            Console.WriteLine($"      nave al {livello}: {tutto} punti ricerca in tutto; i primi livelli delle ricerche aperte costano {Research.All.Where(x => x.ShipLevel(1) <= livello).Sum(x => x.CostOf(1))}");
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
    /// <summary>Critici, colpi multipli, palle gratis, e ciò che arriva in stiva dal nulla.</summary>
    static void Bordate()
    {
        ShipStats S(Game g, Ship n = null) => Data.StatsFor(n ?? g.Player);
        Console.WriteLine("   le bordate");
        var spara = typeof(Game).GetMethod("Shoot", BindingFlags.NonPublic | BindingFlags.Instance);
        // Quante bordate su 3000 sono critiche, super, doppie, triple o gratis, e quanto danno fa in media una critica.
        (double crit, double super, double due, double tre, double gratis, double forza, double grossa) Conta(Game g, Ship chi = null, Category contro = Category.Ward, double vita = 1)
        {
            chi ??= g.Player; var altro = g.AddShip(Owner.Enemy, new EnemySpawn(contro, 5, chi.x + 20, chi.z, 0));
            double crit = 0, super = 0, due = 0, tre = 0, gratis = 0, forza = 0, grossa = 0; const int N = 3000;
            var cannoni = Data.StatsFor(chi).cannons; var normale = 0.0;
            for (var i = 0; i < N; i++)
            {
                altro.At = new Pt(chi.x + 20, chi.z); chi.heading = 0; chi.targetId = altro.id; chi.reloadLeft = 0; chi.hp = S(g, chi).maxHp * vita; chi.cargo[Good.Ball] = 500; chi.docked = false;
                g.world.shots.Clear(); spara.Invoke(g, new object[] { chi, 0.01 });
                normale = Data.StatsFor(chi).damage;
                var q = g.world.shots; if (q.Count == 0) continue;
                if (q[0].critical) { crit++; forza += q[0].damage / normale; }
                if (q[0].super) { super++; grossa = Math.Max(grossa, q.Sum(x => x.damage) / S(g, altro).maxHp); }
                if (q.Count == cannoni * 2) due++; if (q.Count == cannoni * 3) tre++;
                if (chi.cargo[Good.Ball] == 500) gratis++;
                if (q.Any(x => x.critical != q[0].critical)) Dice("tutta la bordata uguale", false);
            }
            g.world.shots.Clear(); g.world.ships.Remove(altro);
            return (crit / N, super / N, due / N, tre / N, gratis / N, crit > 0 ? forza / crit : 0, grossa);
        }
        bool Circa(double a, double b) => Math.Abs(a - b) < .03;
        var c0 = Conta(Fuori(Con(20)));
        Dice("senza ricerche: nessun critico, colpo doppio o bordata gratis", c0.crit + c0.due + c0.tre + c0.gratis + c0.super == 0);
        foreach (var (n, p) in new[] { (1, .1), (5, .46), (10, .9) }) { var c = Conta(Fuori(Con(20, ("critP", n)))); Dice($"critici al livello {n}: {p:P0}, con il 15% di danno in più", Circa(c.crit, p) && Quasi(c.forza, 1.15), $"{c.crit:P1}, {c.forza:0.00}"); }
        var d = Conta(Fuori(Con(20, ("critP", 10), ("critD", 10))));
        Dice("danno critico al 10: +75%", Quasi(d.forza, 1.75), $"{d.forza:0.00}");
        var s0 = Con(20); var s1 = Con(20, ("critD", 5)); Dice("danno critico al 5: anche ricarica +1%", Quasi(S(s0).reload / S(s1).reload, 1.01));
        var fr = Conta(Fuori(Con(20, ("critP", 10), ("critD", 10), ("freddo", 5))), null, Category.Ward, .2); var fs = Conta(Fuori(Con(20, ("critP", 10), ("critD", 10), ("freddo", 5))));
        Dice("in pericolo i critici fanno il 50% in più, a nave sana no", Quasi(fr.forza, 2.25) && Quasi(fs.forza, 1.75), $"{fr.forza:0.00}, {fs.forza:0.00}");
        var ci = Con(20, ("critP", 10), ("critD", 10), ("cieca", 5)); var cc = Conta(Fuori(ci));
        Dice("critici più forti, ricarica lenta: +48% e 5% più piano", Quasi(cc.forza, 2.23) && Quasi(S(s0).reload / S(ci).reload, 1 + .02 - .05), $"{cc.forza:0.00}");
        var due = Conta(Fuori(Con(20, ("doppio", 5)))); Dice("doppio colpo al 5: 30%", Circa(due.due, .3) && due.tre == 0, $"{due.due:P1}");
        var tre = Conta(Fuori(Con(20, ("doppio", 5), ("triplo", 5)))); Dice("un quinto dei doppi diventa triplo", Circa(tre.tre, .06) && Circa(tre.due, .24), $"{tre.due:P1}, {tre.tre:P1}");
        var gr = Conta(Fuori(Con(20, ("gratis", 5)))); Dice("bordata gratis al 5: 60%", Circa(gr.gratis, .6), $"{gr.gratis:P1}");
        var ra = Conta(Fuori(Con(20, ("doppio", 5), ("raffica", 5)))); Dice("raffica gratis al 5: tutte le doppie", ra.gratis == ra.due && ra.due > .25, $"{ra.gratis:P1}");
        var su = Conta(Fuori(Con(20, ("super", 1), ("fortunato", 17), ("destino", 8), ("critP", 10), ("critD", 10))));
        Dice("super critico al massimo: una su venti", Circa(su.super, .05) && su.super > .03, $"{su.super:P1}");
        var gg = Conta(Fuori(Con(20, ("super", 1), ("fortunato", 17), ("destino", 8), ("critD", 10), ("danno", 20), ("doppio", 5), ("triplo", 5))), null, Category.Flagship);
        Dice("a un'ammiraglia toglie al massimo un quarto della vita", gg.grossa > 0 && gg.grossa <= .2501, $"{gg.grossa:P1}");
        var sq = Fuori(Con(20, ("critP", 10), ("doppio", 5), ("super", 1), ("gratis", 5))); var mate = sq.Enlist(Category.Ward, 5); mate.At = new Pt(sq.Player.x, sq.Player.z + 30); mate.docked = false;
        var sm = Conta(sq, mate); Dice("la squadra ha i critici, non il resto", Circa(sm.crit, .9) && sm.due + sm.super + sm.gratis == 0, $"{sm.crit:P1}");
        var fu = Con(20, ("furia", 5)); Dice("ricarica furiosa: +12% di tiro, −5% di vita", Quasi(S(s0).reload / S(fu).reload, 1.12) && Quasi(S(fu).maxHp / S(s0).maxHp, .95));
        // Colpo vampiro: solo dalla propria nave, solo critici, mai oltre la vita intera.
        var va = Fuori(Con(20, ("critP", 10), ("vampiro", 5))); va.world.ships.RemoveAll(x => x.owner == Owner.Enemy); var nem = va.AddShip(Owner.Enemy, new EnemySpawn(Category.Flagship, 20, va.Player.x + 20, va.Player.z, 0));
        va.Player.hp = 10; var vola = typeof(Game).GetMethod("Fly", BindingFlags.NonPublic | BindingFlags.Instance);
        void Arriva(bool critica) => vola.Invoke(va, new object[] { new Shot { fromId = va.Player.id, targetId = nem.id, start = va.Player.At, end = nem.At, flight = .01, damage = 100, critical = critica }, 1.0 });
        Arriva(false); var dopoUna = va.Player.hp; Arriva(true);
        Dice("colpo vampiro al 5: il 6% del danno critico", dopoUna == 10 && Quasi(va.Player.hp, 16), $"{va.Player.hp:0.0}");

        // Forgia.
        var fo = Fuori(Con(20, ("forgia", 5))); fo.world.ships.RemoveAll(x => x.owner == Owner.Enemy); foreach (var b in Data.AllGoods) fo.Player.cargo[b] = 0; fo.Player.cargo[Good.Ingot] = 10; fo.Player.cargo[Good.Food] = fo.Player.cargo[Good.Water] = 5;
        Passa(fo, 60); Dice("forgia al 5: 48 palle in un minuto da 2 lingotti", fo.Player.cargo[Good.Ball] == 48 && fo.Player.cargo[Good.Ingot] == 8, $"{fo.Player.cargo[Good.Ball]} palle, {fo.Player.cargo[Good.Ingot]} lingotti");
        fo.study.forging = false; Passa(fo, 60); Dice("spenta non lavora, e resta spenta riaprendo", fo.Player.cargo[Good.Ball] == 48 && !Riapri(fo).study.forging);
        fo.study.forging = true; fo.Player.quota = 2; fo.Player.cargo[Good.Ball] = 2 * S(fo).cannons; Passa(fo, 60); Dice("a scorta piena si ferma: i lingotti restano da vendere", fo.Player.cargo[Good.Ingot] == 8);

        // Rifornimento.
        var rf = Fuori(Con(20, ("rifornimento", 1))); var casa = rf.OwnPorts[0]; foreach (var b in Data.AllGoods) { rf.Player.cargo[b] = 0; casa.stock[b] = 0; } casa.stock[Good.Ball] = 1000; casa.stock[Good.Food] = 3; casa.stock[Good.Water] = 1000;
        var tutto = casa.stock[Good.Ball] + casa.stock[Good.Food] + casa.stock[Good.Water]; var va1 = rf.Restock(); var io = rf.Player.cargo;
        Dice("arriva in stiva ciò che esce dal magazzino", va1 && io[Good.Ball] > 0 && io[Good.Food] == 3 && io[Good.Water] > 0 && Math.Abs(tutto - casa.stock[Good.Ball] - casa.stock[Good.Food] - casa.stock[Good.Water] - io[Good.Ball] - io[Good.Food] - io[Good.Water]) < 1e-6 && Progress.CargoUsed(io) <= S(rf).hold, $"{io[Good.Ball]} palle, {io[Good.Food]} cibo, {io[Good.Water]} acqua");
        Dice("poi aspetta 10 minuti, anche riaprendo", !rf.Restock() && rf.study.restock == 600 && Riapri(rf).study.restock == 600);
        foreach (var manca in new[] { 0, 1, 2 })
        {
            var ri = Fuori(Con(20, ("rifornimento", 1))); foreach (var b in Data.AllGoods) { ri.Player.cargo[b] = 0; foreach (var q in ri.OwnPorts) q.stock[b] = 1000; }
            if (manca == 1) ri.Player.cargo[Good.Plank] = Data.StatsFor(ri.Player).hold * .6 / Data.Of(Good.Plank).size;
            if (manca == 2) foreach (var q in ri.OwnPorts) q.stock[Good.Food] = q.stock[Good.Rum] = q.stock[Good.Ball] = 0;
            ri.Restock(); var c = ri.Player.cargo; var stiva = Data.StatsFor(ri.Player).hold;
            Dice($"il rifornimento non riempie la stiva di una merce sola ({manca})", Progress.CargoUsed(c) <= stiva + 1e-6 && (manca == 2 ? c[Good.Water] > 0 && Progress.CargoUsed(c) < stiva * .5 : c[Good.Ball] > 0 && c[Good.Food] > 0 && c[Good.Water] > 0 && c[Good.Rum] > 0), $"palle {c[Good.Ball]}, cibo {c[Good.Food]}, acqua {c[Good.Water]}, rum {c[Good.Rum]}, stiva {Progress.CargoUsed(c):0.0}/{stiva}");
        }
        var vuoto = Fuori(Con(20, ("rifornimento", 1))); foreach (var b in Data.AllGoods) vuoto.OwnPorts[0].stock[b] = 0; Dice("a magazzino vuoto il pulsante non si consuma", !vuoto.Restock() && vuoto.study.restock == 0);

        // Nebbia: gli incontri dei mercantili.
        double Incontri(int n)
        {
            var g = Fuori(Con(20, ("nebbia", n))); g.world.ships.RemoveAll(x => x.owner == Owner.Enemy); var volte = 0;
            var covo = g.world.lairs[0]; var mostro = g.AddShip(Owner.Enemy, new EnemySpawn(Category.Crab, 5, covo.x, covo.z, 0)); covo.shipId = mostro.id;
            var m = g.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 3, covo.x + 1, covo.z, 0)); g.Player.At = new Pt(covo.x + 900, covo.z);
            for (var i = 0; i < 20000; i++) { mostro.targetId = null; mostro.chasing = false; m.At = new Pt(covo.x + 1, covo.z); g.lairs.Guide(mostro, 1); if (mostro.targetId == m.id) volte++; }
            return volte;
        }
        double senza = Incontri(0), con = Incontri(5); Dice("nebbia al 5: il 60% degli incontri evitati", Math.Abs(con / senza - .4) < .05, $"{senza}, {con}");
    }
    /// <summary>Invisibilità, ultima resistenza, nemici risorti, e le ricerche dei porti e dei mercantili.</summary>
    static void Meraviglie()
    {
        Console.WriteLine("   invisibili, risorti e carichi che tornano");
        Ship Nemico(Game g, double d, Category c = Category.Ward, int liv = 5) { var n = g.AddShip(Owner.Enemy, new EnemySpawn(c, liv, g.Player.x + d, g.Player.z, 60)); n.fierce = true; n.targetId = g.Player.id; n.chasing = true; n.aggro = 60; return n; }
        Game Mare(params (string, int)[] x) { var g = Fuori(Con(20, x)); g.missions.log.met.Add("affonda"); g.world.ships.RemoveAll(n => n.owner == Owner.Enemy); g.Player.hp = Data.StatsFor(g.Player).maxHp; g.Player.cargo[Good.Ball] = 300; return g; }

        // Invisibilità.
        foreach (var (liv, dura, attesa) in new[] { (1, 6.0, 180.0), (5, 8.0, 120.0) })
        {
            var g = Mare(("invisibile", liv)); var n = Nemico(g, 15); g.Attack(n.id); Passa(g, .5);
            var prima = n.targetId == g.Player.id; var va = g.Vanish(); var persa = true; var colpi = 0;
            for (double t = 0; t < dura - .2; t += 1 / 30.0) { g.Step(1 / 30.0); colpi += g.world.events.Count(e => e.type == EventType.Fire && e.shipId == g.Player.id); g.world.events.Clear(); persa &= n.targetId != g.Player.id && g.Hidden; }
            var finita = false; for (var t = 0; t < 30 && !finita; t++) { g.Step(1 / 30.0); finita = !g.Hidden; }
            Dice($"invisibile al {liv}: {dura} secondi, nessuno la mira, attesa {attesa}", prima && va && persa && finita && colpi == 0 && Math.Abs(g.study.vanish - (attesa - dura)) < 1 && !g.Vanish() && Quasi(Riapri(g).study.vanish, g.study.vanish), $"{g.study.vanish:0.0}");
            for (var t = 0; t < 300 && n.targetId != g.Player.id; t++) { g.world.events.Clear(); n.At = new Pt(g.Player.x + 15, g.Player.z); n.home = n.At; g.Step(1 / 30.0); }
            Dice("   poi la rivedono", n.targetId == g.Player.id);
        }
        var sp = Mare(("invisibile", 5)); var bers = Nemico(sp, 15, Category.Cargo); sp.Vanish(); sp.Attack(bers.id); var ricompare = -1.0;
        for (double t = 0; t < 7 && ricompare < 0; t += 1 / 30.0) { sp.Step(1 / 30.0); sp.world.events.Clear(); if (!sp.Hidden) ricompare = t; }
        Dice("se spara ricompare", ricompare >= 0 && ricompare < 6.5, $"dopo {ricompare:0.0} s");
        Dice("senza ricerca niente", !Mare().Vanish());

        // Ultima resistenza.
        foreach (var (liv, secondi) in new[] { (1, 3.0), (5, 6.0) })
        {
            var g = Mare(("ultima", liv)); var io = g.Player; var pieno = Data.StatsFor(io).maxHp;
            g.Damage(io, 1e6, 0, io.At, default); var viva = g.Player == io && Math.Abs(io.hp - Math.Max(1, pieno * .01)) < .01; var a = io.hp;
            g.Damage(io, 50, 0, io.At, default); var salva = io.hp == a; Passa(g, secondi + .1); g.Damage(io, 1e6, 0, io.At, default);
            Dice($"ultima resistenza al {liv}: 1% della vita, {secondi} secondi, poi affonda", viva && salva && g.Player == null);
            var h = Mare(("ultima", liv)); h.Damage(h.Player, 1e6, 0, h.Player.At, default); Passa(h, 20); h.Player.hp = 50; h.Damage(h.Player, 1, 0, h.Player.At, default); Passa(h, 20); var ancora = h.study.stand > 0; Passa(h, 11);
            h.Damage(h.Player, 1e6, 0, h.Player.At, default); Dice("   pronta di nuovo solo dopo 30 secondi senza colpi", ancora && h.Player != null);
        }

        // Nemici risorti.
        int Risorti(int liv, Category c)
        {
            var n = 0; var g = Mare(("vinti", liv));
            for (var i = 0; i < 1000; i++) { g.world.ships.RemoveAll(x => x.risen > 0); var v = Nemico(g, 20, c); g.Damage(v, 1e6, g.Player.id, v.At, default); if (g.world.ships.Any(x => x.risen > 0)) n++; g.world.barrels.Clear(); g.world.events.Clear(); }
            return n;
        }
        int al1 = Risorti(1, Category.Ward), al5 = Risorti(5, Category.Bomb);
        Dice("risorti: 5% e 25%, mai ammiraglie, mercantili o mostri", Math.Abs(al1 - 50) < 25 && Math.Abs(al5 - 250) < 50 && Risorti(5, Category.Flagship) + Risorti(5, Category.Cargo) + Risorti(5, Category.Crab) == 0, $"{al1 / 10.0}%, {al5 / 10.0}%");
        {
            var g = Mare(("vinti", 5)); Ship r = null; while (r == null) { var v = Nemico(g, 20); g.Damage(v, 1e6, g.Player.id, v.At, default); r = g.world.ships.Find(x => x.risen > 0); }
            var due = 0; for (var i = 0; i < 60; i++) { var v = Nemico(g, 20); g.Damage(v, 1e6, g.Player.id, v.At, default); due = Math.Max(due, g.world.ships.Count(x => x.risen > 0)); }
            var mezza = Quasi(r.hp, Data.StatsFor(r).maxHp / 2); var conti = g.squadron.Ships.Count == 0 && Riapri(g).squadron.Ships.Count == 0;
            g.Player.At = new Pt(g.Player.x - 60, g.Player.z); var altro = Nemico(g, 75, Category.Ward, 3); altro.hp = Data.StatsFor(altro).maxHp; var suoi = 0;
            for (var t = 0; t < 28 * 30; t++) { g.Player.hp = 1000; if (altro.hp < 50) altro.hp = 50; g.Step(1 / 30.0); suoi += g.world.events.Count(e => e.type == EventType.Hit && e.fromId == r.id); g.world.events.Clear(); }
            Passa(g, 3);
            Dice("   una alla volta, con metà vita, combatte e dopo 30 secondi sparisce senza entrare in flotta", due == 1 && mezza && conti && suoi > 0 && !g.world.ships.Contains(r) && g.world.laid.Count == 0, $"{suoi} colpi a segno");
        }

        // Squadra.
        var sq = Con(20, ("patto", 5), ("seguito", 5)); var s0 = Con(20); Ship w1 = sq.Enlist(Category.Ward, 5), w0 = s0.Enlist(Category.Ward, 5);
        Dice("squadra feroce al 5: danno +30% sommato al +24%, vita −5%", Quasi(Data.StatsFor(w1).damage / Data.StatsFor(w0).damage, 1.54) && Quasi(Data.StatsFor(w1).maxHp / Data.StatsFor(w0).maxHp, .95));
        {
            var g = Mare(("spettrale", 5), ("scatto", 1), ("posti", 1)); var n = g.Enlist(Category.Ward, 5); g.squadron.Assign(n, new Post(PostKind.Follow, 0)); var ferma = g.Ghostly(n); g.Dash();
            var passa = typeof(Game).GetMethod("Through", BindingFlags.NonPublic | BindingFlags.Instance); var volte = Enumerable.Range(0, 2000).Count(_ => (bool)passa.Invoke(g, new object[] { n }));
            Dice("squadra fantasma al 5: metà delle palle attraversa, solo nello Scatto", !ferma && g.Ghostly(n) && Math.Abs(volte - 1000) < 100, $"{volte / 20.0}%");
        }

        // Porti e provviste.
        var me = Con(20, ("mercato", 5)); Port mp = me.OwnPorts[0], np = s0.OwnPorts[0]; var nem = me.world.ports.Find(p => p.owner == Owner.Enemy); var nem0 = s0.world.PortBy(nem.id);
        Dice("vendite più care al 5: vendere e comprare +24%, tasse −5%; ai nemici si vende come prima", Data.AllGoods.All(g => Quasi(Progress.SellPrice(g, mp) / Progress.SellPrice(g, np), 1.24) && Quasi(Progress.PriceOf(g, mp) / Progress.PriceOf(g, np), 1.24) && Quasi(Progress.PriceOf(g, nem) / Progress.PriceOf(g, nem0), 1.24) && Quasi(Progress.SellPrice(g, nem) / Progress.SellPrice(g, nem0), 1)) && Quasi(mp.tithe, .95));
        mp.chest = np.chest = 0; Passa(me, 60); Passa(s0, 60); Dice("   e la cassa si riempie il 5% più piano", Quasi(mp.chest / np.chest, .95), $"{mp.chest:0.00} e {np.chest:0.00}");
        var tanto = Con(20, ("mercato", 40)); Dice("   lo svantaggio si ferma al 20%", Quasi(tanto.OwnPorts[0].tithe, .8));
        var ci = Con(20, ("ciurme", 5), ("produzione", 5)); Ship c1 = ci.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 3, 0, 250, 0)), c0 = s0.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 3, 0, 250, 0));
        Dice("ciurme al 5: produzione +30% sommata al +24%, mercantili −5% di vita", Quasi(ci.OwnPorts[0].skill, 1.54) && Quasi(Data.StatsFor(c1).maxHp / Data.StatsFor(c0).maxHp, .95));
        {
            Game a = Mare(("cambusa", 5)), b = Mare(); foreach (var g in new[] { a, b }) { foreach (var id in Data.AllGoods) g.Player.cargo[id] = 0; foreach (var id in Data.Supplies) g.Player.cargo[id] = 30; }
            var stima = Progress.EnduranceOf(a.Player) / Progress.EnduranceOf(b.Player); Passa(a, 60); Passa(b, 60);
            Dice("provviste eterne al 5: si consuma la metà, e la stima lo sa", Data.Supplies.All(id => Quasi((30 - a.Player.cargo[id]) / (30 - b.Player.cargo[id]), .5)) && Quasi(stima, 2));
        }

        // Mercantili.
        var ve = Con(20, ("vento", 5)); Ship v1 = ve.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 3, 0, 250, 0)); foreach (var id in Data.AllGoods) v1.cargo[id] = c0.cargo[id] = 0;
        var vuota = Data.StatsFor(v1).speed / Data.StatsFor(c0).speed; v1.cargo[Good.Food] = c0.cargo[Good.Food] = 5;
        Dice("vento al 5: +80% da vuoto, niente da carico", Quasi(vuota, 1.8) && Quasi(Data.StatsFor(v1).speed / Data.StatsFor(c0).speed, 1), $"{vuota:0.00}");
        {
            var g = Mare(("restituisce", 5)); var casa = g.OwnPorts[0]; foreach (var id in Data.AllGoods) casa.stock[id] = 0; var m = g.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 5, g.Player.x, g.Player.z, 0)); foreach (var id in Data.AllGoods) m.cargo[id] = 0; m.cargo[Good.Food] = 20;
            g.world.barrels.Clear(); g.Damage(m, 1e6, 0, m.At, default); var galla = g.world.barrels.Sum(x => x.good == Good.Food ? x.amount : 0); var torna = g.OwnPorts.Sum(p => p.stock[Good.Food]);
            Dice("onde al 5: metà del carico torna, metà resta a galla, niente di più", torna == 10 && galla == 10, $"{torna} e {galla}");
        }
        // Carico raddoppiato: duemila carichi e scarichi.
        (double portato, double doppio, double volte, double arrivi) Giri(int liv)
        {
            var g = Con(20, ("gemello", liv)); foreach (var p in g.world.ports) p.owner = Owner.Player; var ports = g.OwnPorts;
            var (da, bene, a) = (from x in ports from m in Itinerary.MakesHere(x) from y in ports where y != x && Itinerary.TripsOf(new System.Collections.Generic.List<Stop> { new Stop(x.id, m), new Stop(y.id) }, id => g.world.PortBy(id)).Count > 0 select (x, m, y)).First();
            var nave = g.AddShip(Owner.Player, new EnemySpawn(Category.Cargo, 5, da.dock.x, da.dock.z, 0)); foreach (var id in Data.AllGoods) { nave.cargo[id] = 0; foreach (var p in ports) p.stock[id] = 0; }
            var rotta = new Route { id = g.world.nextId++, shipId = nave.id, stops = new System.Collections.Generic.List<Stop> { new Stop(da.id, bene), new Stop(a.id) }, level = 5 }; g.world.routes.Add(rotta);
            void Fa(string cosa) => typeof(Fleet).GetMethod(cosa, BindingFlags.NonPublic | BindingFlags.Instance).Invoke(g.fleet, new object[] { rotta, nave });
            double portato = 0, doppio = 0, volte = 0, arrivi = 0;
            for (var giro = 0; giro < 2000; giro++)
            {
                da.stock[bene] = Materials.ReserveOf(da, bene) + 10; da.made[bene] += 4; a.stock[bene] = 0; g.world.events.Clear();
                rotta.next = 0; Fa("Load"); var aBordo = nave.cargo[bene]; rotta.next = 1; Fa("Unload");
                arrivi++; portato += aBordo - nave.cargo[bene]; nave.cargo[bene] = 0; rotta.fresh[bene] = 0;
                foreach (var e in g.world.events) if (e.type == EventType.Doubled) { volte++; doppio += e.amount; if (e.amount > aBordo) Dice("mai più di quanto portato", false); }
            }
            if (liv > 0 && doppio > 4 * arrivi) Dice("mai più di quanto il porto ha prodotto", false);
            return (portato, doppio, volte, arrivi);
        }
        var (p0, d0, _, a0) = Giri(0); var (p5, d5, v5, a5) = Giri(5);
        Dice("carico raddoppiato: senza ricerca mai, al 5 circa 3 su 10 e mai più di quanto portato", d0 == 0 && p0 > 0 && Math.Abs(v5 / a5 - .3) < .04 && d5 > 0 && d5 < p5, $"{v5} su {a5} arrivi, {d5:0} in più su {p5:0}");
        {
            var pr = Con(20, ("gemello", 5)); Passa(pr, 60); Dice("   il porto tiene il conto di ciò che produce", pr.OwnPorts.Any(p => Itinerary.MakesHere(p).Any(x => p.made[x] > 0)));
            var g = Con(20, ("gemello", 5)); g.OwnPorts[0].made[Good.Food] = 7; var r = Riapri(g); Dice("   i conti si ritrovano riaprendo", r.OwnPorts[0].made[Good.Food] == 7);
        }
    }
    static Game Fuori(Game g)
    {
        var p = g.navigator.NearestSea(new Pt(-120, 250)); g.Player.docked = false; g.Player.dockPort = null; g.Player.At = p; return g;
    }
}
