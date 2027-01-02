using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;

namespace Arrg.Gioco
{
    /// <summary>Cosa fare, e perché: senza il perché si tocca a caso e non si impara niente. `dove` è il nome del pulsante, se c'è.</summary>
    public sealed class Consiglio
    {
        public readonly string dove, fai, perche;
        public Consiglio(string dove, string fai, string perche) { (this.dove, this.fai, this.perche) = (dove, fai, perche); }
    }

    /// <summary>Come si presenta una missione, e i pulsanti da toccare per compierla: vale il primo che si vede.</summary>
    public sealed class Passi
    {
        public string icona = "star";
        public Consiglio[] tasti = Array.Empty<Consiglio>();
        /// <summary>I pulsanti sono quelli di un porto: contano solo se la nave è nel porto indicato.</summary>
        public bool dentro;
        /// <summary>Per il punto del mare da toccare.</summary>
        public Consiglio la;
        /// <summary>Il bersaglio si trova dalla ricerca sulla mappa. `sempre` anche se è già in vista, per insegnarla.</summary>
        public Ricerca.Cosa? cerca;
        public int? livello;
        public bool sempre;
        /// <summary>Assi che servono: se mancano ma sono in un premio, prima si riscuote quello.</summary>
        public int assi;
        /// <summary>Mentre la nave ci va o combatte non c'è niente da toccare: cosa sta succedendo.</summary>
        public string intanto;

        static Consiglio C(string dove, string fai, string perche) => new Consiglio(dove, fai, perche);
        static Consiglio Qui(string fai, string perche) => new Consiglio(null, fai, perche);

        static readonly Consiglio Entra = C("entra", "Entra nel porto", "Dentro spendi l'oro: potenzi la nave, migliori il porto e vendi le merci.");
        static readonly Consiglio Cantiere = C("Sezione.Cantiere", "Apri il Cantiere", "Qui si potenzia la tua nave. Nei porti con cantiere navale se ne costruiscono altre.");
        static readonly Consiglio MancaTrova = C("manca trova", "Trova ciò che manca", "Per costruire non basta l'oro, servono anche i materiali. Qui vedi quali porti li hanno."), MancaChiudi = C("manca chiudi", "Chiudi", "Ti manca ancora qualcosa. Affondando navi trovi oro e merci, poi torna qui.");
        static readonly Consiglio Attacca = C("attacca", "Attacca", "La nave si avvicina, si mette di fianco e spara da sola. Per spostarla tocca il mare vicino al nemico.");
        const string Battaglia = "I cannoni sparano dai fianchi. Se la vita scende troppo, scappa in porto", TuoPorto = "Tocca il tuo porto", TuaNave = "Hai punti da assegnare: finché non li usi, la nave non diventa più forte.";
        public static readonly Consiglio Esci = C("chiudi", "Chiudi questa scheda", "Qui hai finito: il prossimo passo è fuori da qui.");
        /// <summary>Con poca vita non si manda nessuno a combattere: prima si torna in porto.</summary>
        public static readonly Consiglio Ripara = Qui("Torna a riparare", "Con così poca vita un altro scontro ti affonda. In porto la nave si ripara gratis, basta restare al molo.");
        /// <summary>Le assi che servono sono in un premio non ancora preso.</summary>
        public static readonly Consiglio[] Ritira = { C("riscuoti", "Riscuoti il premio", "Le merci finiscono nella stiva: da lì si usano per costruire."), C("forziere", "Apri il forziere", "Tra i premi da riscuotere ci sono le assi che servono per costruire."), Esci };

        /// <summary>Il premio con le assi non entra nella stiva: prima si vende qualcosa.</summary>
        public static readonly Consiglio[] Spazio =
        {
            C("vendi conferma", "Conferma la vendita", "Adesso il premio entra nella stiva."), C("vendi", "Vendine un po'", "Il premio che ti serve non entra: la stiva è piena. Tieni premuto per fare prima."),
            C("Sezione.Negozio", "Apri il Negozio", "La stiva è piena e il premio non ci sta: vendendo qualcosa si fa posto."), Entra, Esci,
        };
        public static readonly Consiglio AlPorto = Qui(TuoPorto, "La stiva è piena: al porto vendi qualcosa e fai posto per il premio.");

        static Passi Affonda(int? livello, bool sempre = false, string icona = "attack") => new Passi { icona = icona, tasti = new[] { Attacca }, la = Qui("Tocca la nave nemica", "Ne vedi il livello e la vita, così capisci se puoi batterla prima di attaccarla."), intanto = Battaglia, cerca = Ricerca.Cosa.Navi, livello = livello, sempre = sempre };
        /// <summary>Prendere un porto: cambia solo perché vale la pena.</summary>
        static Passi Assalto(string perche, string icona = "land") => new Passi
        {
            icona = icona, la = Qui("Vai a questo porto", perche), intanto = "Batti torri e navi di guardia, poi il porto si può prendere",
            tasti = new[] { C("conquista", "Conquista", "Le difese sono cadute: il porto diventa tuo e comincia a lavorare per te."), C("attacca", "Attacca le difese", "Finché torri e navi di guardia resistono, il porto non si può prendere.") },
        };
        static Passi InPorto(string icona, string perche, int assi, params Consiglio[] tasti) => new Passi { icona = icona, dentro = true, assi = assi, tasti = new[] { MancaTrova, MancaChiudi }.Concat(tasti).Append(Entra).ToArray(), la = Qui(TuoPorto, perche) };
        static readonly Passi Mostro = new Passi
        {
            icona = "claw", cerca = Ricerca.Cosa.Mostri, intanto = "I mostri colpiscono solo davanti a loro: resta di lato", la = Qui("Vai a questo covo", "Ogni covo ha il suo mostro, che dopo un po' ritorna. Guarda il livello prima di attaccare."),
            tasti = new[] { C("attacca", "Attacca", "I mostri colpiscono solo davanti a loro, tu solo dai fianchi. Lasciano trofei che si vendono bene.") },
        };

        const string Nebbia = "Con tutti i porti di un'isola, la nebbia attorno sparisce.", Guerra = "Può combattere al tuo fianco, difendere un porto o scortare un mercantile.";
        static readonly Dictionary<string, Passi> Tutti = new Dictionary<string, Passi>
        {
            ["salpa"] = new Passi { icona = "sails", la = Qui("Tocca il mare", "La nave ci va da sola. Dentro il cerchio chiaro nessuno ti attacca, fuori si combatte.") },
            ["affonda"] = Affonda(1, true),
            ["bottino"] = new Passi { icona = "barrels", la = Qui("Passa sopra i barili", "Dentro ci sono l'oro e le merci della nave affondata. Le merci occupano posto nella stiva.") },
            ["porto"] = new Passi { icona = "port", la = Qui(TuoPorto, "In porto la nave si ripara, l'equipaggio si riposa e nessuno ti attacca."), intanto = "Ferma al molo la nave si ripara e l'equipaggio si riposa" },
            [Missions.Defeat] = new Passi { icona = "barrels", la = Qui("Recupera il tuo carico", "Passa sopra i barili: dentro c'è metà dell'oro e delle merci che avevi a bordo. Questa volta non affondano. Per un po' nessuno può colpirti.") },
            ["rinforza"] = InPorto("hull", "L'oro si spende in porto: serve a rendere la nave più forte.", 2, C("offerta hull", "Compra lo scafo rinforzato", "La nave ha più vita e resiste a più cannonate. Costa oro e assi, che si tengono in stiva."), Cantiere),
            ["livello-2"] = Affonda(1, false, "star"),
            ["punti"] = new Passi
            {
                icona = "star",
                tasti = new[]
                {
                    C("punti conferma", "Conferma", "I punti entrano in gioco solo adesso."), C("punti dividi", "Dividi i punti", "Vita per resistere, attacco per fare più danno, stiva per portare più merci. Puoi anche sceglierli tu uno per uno."),
                    C("punti nuovi", "Apri la tua nave", TuaNave), C("punti presto", "Apri la tua nave", TuaNave), C("strumento ship", "Apri la tua nave", TuaNave),
                },
            },
            ["affonda-2"] = Affonda(2), ["cinque-1"] = Affonda(1), ["dieci-2"] = Affonda(2),
            ["dieci-barili"] = new Passi { icona = "barrels", la = Qui("Passa sopra i barili", "Le merci che raccogli si vendono in porto, finché hai posto nella stiva.") },
            ["tre-porti"] = Assalto("Più porti hai, più oro incassi e più mercantili puoi avere."),
            ["cinque-mostri"] = Mostro, [Missions.Serpent] = Mostro, ["mostro"] = Mostro,
            ["conquista"] = Assalto("Un porto tuo produce oro e merci anche quando non giochi."),
            ["migliora"] = InPorto("plus", "Un porto migliorato produce di più e si difende meglio.", 0, C("offerta store", "Migliora il magazzino", "Ci stanno più merci: quando è pieno, il porto smette di produrre."), C("Sezione.Porto", "Apri la scheda Porto", "Qui vedi cosa produce il porto e cosa puoi migliorare.")),
            ["cantiere"] = Assalto("Ha un cantiere navale: solo lì si costruiscono navi nuove.", "repair"),
            ["prime-assi"] = Assalto("È la segheria: lì il legname diventa assi, e le assi servono a costruire tutto."),
            ["carica-assi"] = InPorto("store", "È la segheria: le assi si fanno da sole e restano nel magazzino.", 0, C("carica Plank", "Carica le assi", "Le porti con te e le usi nei cantieri. Se non ce ne sono ancora, aspetta qualche secondo."), C("Sezione.Magazzino", "Apri il Magazzino", "Ciò che il porto produce è già tuo: si carica gratis.")),
            [Missions.Book] = Assalto("Il cuoco ha il ricettario del mugnaio. Parla solo con chi comanda il porto.", "flour"),
            ["ricettario-va"] = new Passi { icona = "flour", la = Qui("Attracca qui", "Ormeggia al molo: chi ti aspetta parla appena arrivi.") },
            ["carica-grano"] = InPorto("flour", "Qui cresce il grano: serve al cuoco per il pane.", 0, C("carica Grain", "Carica 6 sacchi", "Il grano del porto è tuo: caricarlo è gratis. Se non basta ancora, aspetta qualche secondo."), C("Sezione.Magazzino", "Apri il Magazzino", "Qui si carica e si scarica la merce del porto.")),
            ["mercantile"] = InPorto("ship", "Ha un cantiere navale: qui si costruiscono i mercantili.", 0, C("offerta trader", "Costruisci un mercantile", "Porta le merci da un tuo porto a un altro e le vende: guadagni anche mentre fai altro."), Cantiere),
            ["livello-3"] = Affonda(null, false, "star"), ["livello-4"] = Affonda(null, false, "star"), ["livello-5"] = Affonda(null, false, "star"), ["livello-8"] = Affonda(null, false, "star"),
            ["isola"] = Assalto(Nebbia), ["due-isole"] = Assalto(Nebbia),
            ["guerra"] = InPorto("ward", "Ha un cantiere navale: qui si costruiscono le navi da guerra.", 8, C("offerta ward", "Costruisci una nave da guerra", Guerra), C("offerta bomb", "Costruisci una nave da guerra", Guerra), Cantiere),
            ["ammiraglio"] = Assalto("Con 8 porti l'ammiraglio esce in mare. Batterlo apre il passaggio per il mare vicino.", "crown"),
            ["altro-mare"] = new Passi { icona = "sea", la = Qui("Passa dal varco", "Di là ci sono merci nuove e nemici più forti, ma anche un porto amico da cui ripartire.") },
            ["isola-lontana"] = Assalto("In questo mare si lavorano cotone e oro grezzo: servono per tela e gioielli."),
            ["ammiraglio-2"] = Assalto("Con 8 porti in questo mare l'ammiraglio esce. Batterlo apre il mare dopo.", "crown"),
        };
        static readonly Passi Vuoto = new Passi();
        public static Passi Di(string id) => Tutti.TryGetValue(id, out var p) ? p : Vuoto;
        /// <summary>I barili si raccolgono, ma se non ce ne sono prima va affondato qualcuno.</summary>
        public static Passi Ora(Mission m, Arrg.Regole.Game gioco) => Di((m.id == "bottino" || m.id == "dieci-barili") && gioco.world.barrels.Count == 0 ? "cinque-1" : m.id == Missions.Defeat && gioco.missions.AwaitsDefeat ? "salpa" :
            m.id == Missions.Book ? DelRicettario(m, gioco) :
            (m.id == "prime-assi" || m.id == "guerra" && Missions.LacksPlanks(gioco)) && m.aim(gioco) is Aim a ? gioco.OwnPorts.Any(p => M.Distance(p.dock, a.at) < 1) ? "carica-assi" : "prime-assi" : m.id);

        static string DelRicettario(Mission m, Arrg.Regole.Game gioco)
        {
            if (!(m.aim(gioco) is Aim a) || !(gioco.OwnPorts.Find(p => M.Distance(p.dock, a.at) < 1) is Port porto)) return m.id;
            return porto.makes?.good == Good.Grain && gioco.missions.StageOf(m.id) == 1 ? "carica-grano" : "ricettario-va";
        }

        /// <summary>Dalla mappa al bersaglio, dall'ultimo passo al primo.</summary>
        public IEnumerable<Consiglio> Cercando(Ricerca r)
        {
            var mostri = cerca == Ricerca.Cosa.Mostri;
            yield return C("Cosa." + cerca, mostri ? "Scegli Mostri" : "Scegli Nemici", mostri ? "Qui ci sono i covi dei mostri, dal più vicino al più lontano." : "Qui ci sono le navi nemiche, dalla più vicina alla più lontana.");
            if (livello is int l && r?.livello != l) yield return C("livello " + l, $"Scegli il livello {l}", "Il livello dice quanto è forte un nemico: molto sopra il tuo, ti affonda lui.");
            if (livello == null || r?.livello == livello) yield return C("caccia", "Attacca il più vicino", "La nave ci va da sola e appena lo vede spara. Con la vela, invece, ci va senza attaccare.");
            yield return C("cerca", "Tocca Cerca", "Trova nemici, mostri e merci nel mare che hai già esplorato.");
            yield return C("strumento map", "Apri la mappa", "Da qui vedi tutto il mare che conosci e trovi chi affrontare.");
        }
    }

    public sealed partial class Schermo
    {
        /// <summary>Entro questa distanza dal molo si è nel porto indicato, e entro l'altra ci si sta già andando.</summary>
        const float AlMolo = 40, Arrivando = 45;
        const double Debole = .4;
        Dito dito;

        /// <summary>Il primo elemento sullo schermo con quel nome che si possa toccare.</summary>
        VisualElement Trova(string nome) => (esce ? null : TrovaIn(bruma, nome)) ?? TrovaIn(sotto, nome) ?? TrovaIn(indietro, nome);
        static VisualElement TrovaIn(VisualElement dove, string nome) => dove.Query<VisualElement>(nome).Where(e => e.enabledInHierarchy && e.worldBound.width > 1 && e.worldBound.height > 1).First();

        /// <summary>Quanto spazio serve in stiva per il premio con le assi, se è solo quello a impedire di prenderlo.</summary>
        double? PostoPerIlPremio
        {
            get
            {
                var premi = gioco.missions.Owed.Where(q => q.reward.goods.Any(g => g.Item1 == Good.Plank && g.Item2 > 0)).Select(q => gioco.missions.Problem(q)).ToList();
                return premi.Count > 0 && premi.TrueForAll(q => q.kind == ClaimProblem.Hold) ? premi.Min(q => q.need) : (double?)null;
            }
        }

        public void PremiPerProva(string nome) { if (Trova(nome) is VisualElement e) Ui.Premi(e); }

        /// <summary>Per le prove: dove sta una scritta che si vede, in punti dello schermo.</summary>
        public Vector2? PuntoDi(string scritta)
        {
            var e = radice.Query<TextElement>().Where(t => t.text == scritta && t.resolvedStyle.display != DisplayStyle.None && t.worldBound.width > 0).First();
            if (e == null) return null;
            // Una scritta fuori dal pezzo di elenco che si vede non si può toccare.
            if (e.GetFirstAncestorOfType<ScrollView>() is ScrollView elenco && !elenco.contentViewport.worldBound.Contains(e.worldBound.center)) return null;
            return new Vector2(e.worldBound.center.x / radice.worldBound.width * Screen.width, (1 - e.worldBound.center.y / radice.worldBound.height) * Screen.height);
        }

        /// <summary>Per le prove: dove sta un pulsante, in punti dello schermo.</summary>
        public Vector2? Punto(string nome) => Trova(nome) is VisualElement e ? new Vector2(e.worldBound.center.x / radice.worldBound.width * Screen.width, (1 - e.worldBound.center.y / radice.worldBound.height) * Screen.height) : (Vector2?)null;

        /// <summary>Per le prove: cosa toccare adesso, in punti dello schermo, e se invece bisogna scorrere da quella parte.</summary>
        public (string cosa, Vector2 dove, bool trascina)? Consigliato()
        {
            Vector2 Schermata(Vector2 p) { var g = radice.worldBound.size; return new Vector2(p.x / g.x * Screen.width, (1 - p.y / g.y) * Screen.height); }
            // Prima ciò che copre tutto: la festa, il livello nuovo, chi è stato via.
            foreach (var nome in new[] { "salpa", "capito", "riscuoti", "punti nuovi" }) if ((nome == "salpa" ? aiuto : nome == "capito" ? s.dialogo != null : nome == "riscuoti" ? s.Festa != null : s.livelloNuovo != null) && Trova(nome) is VisualElement e) return (nome, Schermata(e.worldBound.center), false);
            var c = dito.Adesso;
            return c == null ? null : (c.Value.cosa, c.Value.tasto ? Schermata(c.Value.dove) : c.Value.dove, c.Value.trascina);
        }

        /// <summary>Nelle prime missioni, quelle che insegnano, il dito c'è sempre; in quelle lunghe solo dopo "Portami lì", finché non si è arrivati.</summary>
        void Indica(float dt)
        {
            var m = s.Seguita;
            var io = gioco.Player;
            if (io == null || s.vista.libera || partita.giro != null || InSospeso || Opzioni.Ha("zitta") || Banco.isola != null || Banco.inProva || aiuto || aperto == Pannello.Impostazioni || s.InModifica != null || s.Festa != null || s.vittoria != null || s.lontano != null || s.dialogo != null || gioco.ambush != null) { dito.Aggiorna(dt, null, null, null); return; }
            if (GuidaImpresa(dt, io)) return;
            // Chi cerca ciò che gli manca per costruire trova subito il porto che può farlo.
            if (s.ricerca?.merce == null) s.mancante = null;
            else if (s.mancante == s.ricerca.merce && Trova("avvia") != null) { dito.Aggiorna(dt, new[] { new Consiglio("avvia", "Acquista la lavorazione", "Questo porto è tuo e può produrre ciò che cerchi: la nave ci va, e lì ti mostro dove toccare.") }, null, null); return; }
            else if (s.mancante == s.ricerca.merce && Trova("prendi") != null) { dito.Aggiorna(dt, new[] { new Consiglio("prendi", "Vai a prenderne", "Questo porto è tuo: la nave ci va, e lì ti mostro dove caricare.") }, null, null); return; }
            if (s.FestaInAttesa && io.level <= Data.LearningLevel + 2 && (aperto == Pannello.Porto || aperto == Pannello.Nave || aperto == Pannello.Flotta))
            {
                dito.Aggiorna(dt, new[] { new Consiglio("chiudi", "Missione compiuta!", "Chiudi questa scheda: c'è un premio per te.") }, null, null);
                return;
            }
            if (m == null || m.met(gioco) || s.Tace(m)) { dito.Aggiorna(dt, null, null, null); return; }
            var scoperto = aperto == Pannello.Niente && s.ricerca == null && s.livelloNuovo == null && s.manca == null && !spese;
            var passi = Passi.Ora(m, gioco);
            var arrivo = io.path.Count > 0 ? io.path[io.path.Count - 1] : (Pt?)null;
            if (Passi.Di(m.id).intanto != null && io.hp < Data.StatsFor(io).maxHp * Debole && !InCaccia && s.ricerca == null)
            {
                var molo = gioco.NearestPort().dock;
                var torna = io.docked || arrivo is Pt x && M.Distance(x, molo) < Arrivando;
                dito.Aggiorna(dt, null, torna || !scoperto ? null : new Aim(molo), Passi.Ripara);
                return;
            }
            var meta = m.aim?.Invoke(gioco);
            var assi = io.cargo[Good.Plank] + (gioco.Port?.stock[Good.Plank] ?? 0);
            if (assi < passi.assi && PostoPerIlPremio != null)
            {
                dito.Aggiorna(dt, Passi.Spazio, scoperto && !io.docked && !(arrivo is Pt y && M.Distance(y, gioco.NearestPort().dock) < Arrivando) ? new Aim(gioco.NearestPort().dock) : null, Passi.AlPorto);
                return;
            }
            if (assi < passi.assi && gioco.missions.Owed.Any(q => q.reward.goods.Any(g => g.Item1 == Good.Plank && g.Item2 > 0))) { s.esci = true; dito.Aggiorna(dt, Passi.Ritira, null, null); return; }
            bool Presso(Pt p, double d) => meta != null && M.Distance(p, meta.at) < d;
            var qui = io.docked && Presso(io.At, AlMolo);
            // Chi ci sta già andando, o combatte, sa cosa fare.
            var occupato = gioco.InBattle || InCaccia || qui || arrivo is Pt f && Presso(f, Arrivando);
            // In una missione che si ripete ha accompagnato fin lì, e basta: per la volta dopo lo si chiede di nuovo.
            if (m.progress != null && occupato && (gioco.InBattle || InCaccia || passi.dentro == false)) { s.guidata = null; dito.Aggiorna(dt, null, null, null); return; }
            // Il bersaglio si cerca sulla mappa, ma solo se la ricerca ne conosce uno.
            var cerca = passi.cerca != null && !occupato && (passi.sempre || s.ricerca != null || meta?.shipId == null) && (passi.cerca == Ricerca.Cosa.Mostri ? Finder.Lairs(gioco) : Finder.EnemyShips(gioco)).Any(n => passi.livello == null || n.level == passi.livello);
            if (s.esci) s.esci = aperto != Pannello.Niente;
            var tasti = new List<Consiglio>();
            if ((!passi.dentro || qui) && !InCaccia) tasti.AddRange(passi.tasti);
            if (s.esci) tasti.Add(Passi.Esci);
            if (cerca) tasti.AddRange(passi.Cercando(s.ricerca));
            // Con la ricerca aperta il mare lo si tocca per navigare: lì si indicano solo i suoi pulsanti.
            dito.Aggiorna(dt, tasti, meta != null && !occupato && !cerca && scoperto ? meta : null, passi.la);
        }

        // --- Chi la guida la ignora apposta ---

        /// <summary>Un tocco sbagliato non basta: andare dalla parte opposta vale due, un'altra cosa qualsiasi uno, e seguire il dito azzera tutto.</summary>
        const int Troppe = 3;
        int distrazioni;
        string distratta;
        /// <summary>Per le prove.</summary>
        public int Distrazioni => distrazioni;
        public string perche = "";

        void Segue() => distrazioni = 0;
        void Distratto(int quanto)
        {
            if (s.impresa != null)
            {
                if ((distrazioni += quanto) >= Troppe) (distrazioni, s.impresa) = (0, null);
                return;
            }
            var m = s.Seguita;
            if (m == null) return;
            if (distratta != m.id) (distratta, distrazioni) = (m.id, 0);
            if ((distrazioni += quanto) < Troppe) return;
            distrazioni = 0;
            s.Ignora(m);
        }

        void Premuto(VisualElement e)
        {
            // Chi apre le missioni o ritira un premio non sta ignorando la guida.
            if (!dito.Letto || e.ClassListContains("traguardo") || e.ClassListContains("forziere") || e.name == "riscuoti") return;
            perche = "pulsante " + e.name;
            if (e == dito.Tasto) Segue(); else Distratto(1);
        }

        Action PrimaDelTocco()
        {
            perche = "non letto";
            if (!dito.Letto || gioco.Player == null) return null;
            var meta = dito.Meta;
            var scelta = partita.scelta;
            return () =>
            {
                var io = gioco.Player;
                perche = "altro";
                if (io == null) return;
                if (meta == null) { Distratto(1); return; }
                if (partita.scelta != scelta || meta.shipId != null && partita.scelta == meta.shipId)
                {
                    // Un nemico diverso da quello indicato va bene lo stesso.
                    if (meta.shipId != null && mondo.ShipBy(partita.scelta)?.owner == Owner.Enemy) Segue(); else Distratto(1);
                    return;
                }
                if (io.path.Count == 0) { Distratto(1); return; }
                var arrivo = io.path[io.path.Count - 1];
                double ax = arrivo.x - io.At.x, az = arrivo.z - io.At.z, mx = meta.at.x - io.At.x, mz = meta.at.z - io.At.z;
                var verso = (ax * mx + az * mz) / Math.Max(1e-6, Math.Sqrt((ax * ax + az * az) * (mx * mx + mz * mz)));
                perche = $"verso {verso:0.00}, da {M.Distance(io.At, meta.at):0} a {M.Distance(arrivo, meta.at):0} m";
                if (verso > .5 || M.Distance(arrivo, meta.at) < M.Distance(io.At, meta.at) * .7) Segue(); else Distratto(verso < 0 ? 2 : 1);
            };
        }

        /// <summary>Il riquadro illuminato e il dito che indicano dove toccare, un pulsante oppure un punto del mare, con scritto a cosa serve.</summary>
        sealed class Dito
        {
            /// <summary>Quanto spazio serve alla mano, e quanto lontano dal punto indicato sta la spiegazione.</summary>
            const float Mano = 54, Posto = 64, Oltre = 74;
            /// <summary>Secondi in cui una spiegazione appena comparsa non si può toccare: un secondo tocco dato per sbaglio non deve eseguire anche il passo dopo.</summary>
            const float Assesta = .35f;
            /// <summary>Quanto è piena la nebbia fuori dal riquadro delle scritte.</summary>
            const float Sfumo = 14;
            readonly Schermo di;
            readonly VisualElement strato = new VisualElement { pickingMode = PickingMode.Ignore }, cornice = new VisualElement { pickingMode = PickingMode.Ignore }, carta = new VisualElement();
            readonly Image mano = new Image { pickingMode = PickingMode.Ignore, scaleMode = ScaleMode.ScaleToFit };
            readonly Label fai = new Label { pickingMode = PickingMode.Ignore }, perche = new Label { pickingMode = PickingMode.Ignore };
            VisualElement tasto;
            Consiglio detto, mostrato;
            Aim meta;
            Vector2 posto;
            bool lontano, eraLontano;
            float cerca, nato;

            public Dito(Schermo di, VisualElement radice)
            {
                this.di = di;
                strato.AddToClassList("strato");
                cornice.AddToClassList("cornice");
                mano.AddToClassList("mano");
                carta.AddToClassList("spiegazione");
                var macchia = new VisualElement { pickingMode = PickingMode.Ignore };
                macchia.AddToClassList("macchia");
                carta.Add(macchia);
                fai.AddToClassList("forte");
                foreach (var e in new VisualElement[] { fai, perche }) carta.Add(e);
                foreach (var e in new VisualElement[] { cornice, mano, carta }) strato.Add(e);
                radice.Add(strato);
                carta.AddManipulator(new Clickable(Segui));
                strato.style.display = DisplayStyle.None;
            }

            /// <summary>Da quando lo si vede: subito dopo che è comparso, un tocco altrove non vuol dire che lo si ignora.</summary>
            float visto = -1;
            public bool Letto => visto >= 0 && Time.unscaledTime - visto > 1;
            public VisualElement Tasto => tasto;
            public string Frase => $"{fai.text}. {perche.text}";
            public Aim Meta => tasto == null ? meta : null;

            public (string cosa, Vector2 dove, bool tasto, bool trascina)? Adesso => strato.style.display == DisplayStyle.None ? null
                : tasto != null ? (detto.dove, tasto.worldBound.center, true, false) : meta == null ? null : ("mare: " + mostrato?.fai, di.partita.vista.SulloSchermo(meta.at), false, lontano);

            /// <summary>Toccare la spiegazione vale come toccare ciò che indica.</summary>
            void Segui()
            {
                if (Time.unscaledTime - nato < Assesta) return;
                var p = di.partita;
                if (tasto != null) Ui.Premi(tasto);
                else if (meta == null) return;
                else if (lontano) di.s.Guida(meta.at);
                else if (di.mondo.ShipBy(meta.shipId) != null) p.scelta = meta.shipId;
                else p.Tocca(p.vista.SulloSchermo(meta.at), false);
            }

            public void Aggiorna(float dt, IEnumerable<Consiglio> tasti, Aim meta, Consiglio la)
            {
                this.meta = meta;
                if ((cerca -= dt) <= 0 || tasto?.panel == null)
                {
                    cerca = .1f;
                    VisualElement trovato = null;
                    if (tasti != null) foreach (var c in tasti) if ((trovato = di.Trova(c.dove)) != null) { detto = c; break; }
                    if (trovato != tasto)
                    {
                        tasto = trovato;
                        // In una scheda lunga il pulsante può essere più in basso di ciò che si vede.
                        if (trovato?.GetFirstAncestorOfType<ScrollView>() is ScrollView elenco)
                        {
                            // Tutta la riga, non solo il pulsante: lì c'è scritto che cosa si compra e quanto costa.
                            var riga = trovato;
                            while (riga.parent != null && riga != elenco && !riga.ClassListContains("voce")) riga = riga.parent;
                            elenco.ScrollTo(riga.ClassListContains("voce") ? riga : trovato);
                        }
                    }
                }
                if (tasti == null) tasto = null;
                var c0 = tasto != null ? detto : la;
                var si = c0 != null && (tasto != null || meta != null);
                strato.style.display = si ? DisplayStyle.Flex : DisplayStyle.None;
                if (!si) { visto = -1; return; }
                if (visto < 0) visto = Time.unscaledTime;
                var schermo = di.radice.worldBound.size;
                var dritto = schermo.y > schermo.x;
                Rect r;
                float gira = 0;
                if (tasto != null)
                {
                    r = tasto.worldBound;
                    lontano = false;
                    var su = r.yMax + Posto > schermo.y;
                    posto = new Vector2(r.center.x, su ? r.yMin : r.yMax);
                    gira = su ? Mathf.PI : 0;
                    r = new Rect(r.x - 5, r.y - 5, r.width + 10, r.height + 10);
                }
                else
                {
                    var v = di.partita.vista.SulloSchermo(meta.at);
                    var scala = schermo.y / Screen.height;
                    var p = new Vector2(v.x * scala, (Screen.height - v.y) * scala);
                    var libero = dritto ? Rect.MinMaxRect(34, 230, schermo.x - 34, schermo.y - 190) : Rect.MinMaxRect(34, 70, schermo.x - 90, schermo.y - 70);
                    lontano = !libero.Contains(p);
                    if (lontano)
                    {
                        // Il punto è fuori dallo schermo: una freccia sul bordo indica da che parte.
                        var d = p - libero.center;
                        gira = Mathf.Atan2(d.x, -d.y);
                        p = libero.center + d * Mathf.Min(libero.width / 2 / Mathf.Max(1e-4f, Mathf.Abs(d.x)), libero.height / 2 / Mathf.Max(1e-4f, Mathf.Abs(d.y)));
                    }
                    else if (p.y + Posto > libero.yMax) gira = Mathf.PI;
                    posto = p;
                    r = new Rect(p.x - 29, p.y - 29, 58, 58);
                }
                var batte = .5f + .5f * Mathf.Sin(Time.unscaledTime * 5);
                cornice.style.display = lontano ? DisplayStyle.None : DisplayStyle.Flex;
                cornice.EnableInClassList("tonda", tasto == null);
                (cornice.style.left, cornice.style.top, cornice.style.width, cornice.style.height) = (r.x, r.y, r.width, r.height);
                cornice.style.opacity = .6f + .4f * batte;
                mano.image = Icone.Foglio("hand");
                // Cambiando solo il ritaglio, l'immagine a volte restava quella di prima: la freccia al posto del dito.
                var quale = Icone.Dove(lontano ? "pointer" : "hand");
                if (mano.uv != quale) { mano.image = null; mano.image = Icone.Foglio("hand"); mano.uv = quale; mano.MarkDirtyRepaint(); }
                // La punta del dito, o della freccia, sta sul punto indicato e tutto gira attorno a lei.
                var punta = new Vector2(lontano ? .5f : .375f, 0) * Mano;
                var via = new Vector2(-Mathf.Sin(gira), Mathf.Cos(gira)) * (4 + 7 * batte);
                (mano.style.width, mano.style.height) = (Mano, Mano);
                mano.style.transformOrigin = new TransformOrigin(punta.x, 0);
                mano.style.rotate = new Rotate(Angle.Radians(gira));
                mano.style.translate = new Translate(posto.x - punta.x + via.x, posto.y + via.y);

                if (c0 != mostrato || lontano != eraLontano)
                {
                    (mostrato, eraLontano, nato) = (c0, lontano, Time.unscaledTime);
                    // Ciò che non si vede non si può toccare: prima ci si arriva scorrendo.
                    fai.text = lontano ? "Scorri da questa parte" : c0.fai;
                    perche.text = lontano ? $"Poi {char.ToLower(c0.fai[0])}{c0.fai.Substring(1)}. {c0.perche}" : c0.perche;
                }
                var grande = new Vector2(carta.layout.width, carta.layout.height);
                if (float.IsNaN(grande.x)) return;
                // La nebbia attorno alle scritte sfuma: un po' di quello spazio conta come se fosse piena.
                var largo = grande + Vector2.one * 2 * Sfumo;
                var a = Accanto(gira, r, largo, schermo);
                // Gli avvisi in alto si devono leggere: con il telefono dritto la spiegazione scende sotto di loro.
                if (dritto && lontano)
                    di.sotto.Query(className: "messaggio").ForEach(q => { if (q.worldBound.Overlaps(new Rect(a, largo)) && q.worldBound.yMax + 8 + largo.y < r.yMin) a.y = q.worldBound.yMax + 8; });
                a += Vector2.one * Sfumo;
                carta.style.translate = new Translate(a.x, a.y);
            }

            /// <summary>La spiegazione sta oltre la mano; se lì non entra passa dall'altra parte, senza mai coprire ciò che si deve toccare.</summary>
            Vector2 Accanto(float gira, Rect r, Vector2 g, Vector2 schermo)
            {
                float Dentro(float v, float spazio) => Mathf.Max(8, Mathf.Min(spazio - 8, v));
                if (lontano)
                {
                    // Dal bordo la freccia indica verso fuori: la spiegazione sta verso il centro, dove di solito c'è la nave con il suo nome sopra.
                    var a = new Vector2(Dentro(posto.x - Mathf.Sin(gira) * (Oltre + g.x / 2) - g.x / 2, schermo.x - g.x), Dentro(posto.y + Mathf.Cos(gira) * (Oltre + g.y / 2) - g.y / 2, schermo.y - g.y));
                    var c = schermo / 2;
                    var largo = schermo.x > schermo.y;
                    if (new Rect(a, g).Overlaps(Rect.MinMaxRect(c.x - 50, c.y - 90, c.x + 50, c.y + 55)))
                        if (largo) a = new Vector2(posto.x > c.x ? c.x - 50 - g.x : c.x + 50, Dentro(c.y - g.y / 2, schermo.y - g.y));
                        else a.y = Dentro(posto.y > c.y + 1 ? c.y - 90 - g.y : c.y + 55, schermo.y - g.y);
                    // In orizzontale in alto c'è la missione, che deve restare da toccare.
                    if (largo) a.y = Mathf.Max(a.y, 84);
                    // In alto a sinistra c'è lo stato della nave: la spiegazione gli va sotto, o accanto se sotto non entra.
                    if (largo && di.indietro.Q(null, "stato") is VisualElement stato && stato.worldBound.Overlaps(new Rect(a, g)))
                        if (stato.worldBound.yMax + 8 + g.y <= schermo.y - 8) a.y = stato.worldBound.yMax + 8;
                        else a.x = stato.worldBound.xMax + 8;
                    return a;
                }
                float sotto = Mathf.Max(posto.y, r.yMax) + Oltre, sopra = Mathf.Min(posto.y, r.yMin) - g.y - (gira != 0 ? Oltre : 30);
                return new Vector2(Dentro(posto.x - g.x / 2, schermo.x - g.x), Dentro(gira == 0 && sotto + g.y <= schermo.y - 8 || sopra < 8 ? sotto : sopra, schermo.y - g.y));
            }
        }
    }
}
