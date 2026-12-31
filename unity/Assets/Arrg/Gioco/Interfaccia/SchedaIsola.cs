using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Le isole di prova: si scelgono com'è fatta, si guardano linee e difetti, se ne provano tante in fila.</summary>
    public sealed partial class Schermo
    {
        enum Foglio { Niente, Scelte, Linee, Tempo, Difetti, Serie }
        static Foglio foglio;
        /// <summary>Le scelte non ancora diventate un'isola.</summary>
        Recipe bozzaIsola;
        Task<List<Flaw>> cerca;
        static Flaw.Kind? soloQuesti;
        static int primaRiga;

        void ApriProva(Recipe r, Pt? guarda = null) => partita.ApriIsola(r, guarda);

        static CancellationTokenSource lascia = new CancellationTokenSource();
        /// <summary>Le isole guardate finora, per tornare indietro.</summary>
        static readonly List<Recipe> viste = new List<Recipe>();
        bool finita;

        void PreparaIsola()
        {
            bozzaIsola = Banco.isola.Copy();
            var r = Banco.isola;
            if (!viste.Exists(x => x.Code == r.Code)) viste.Add(r.Copy());
            if (viste.Count > 500) viste.RemoveAt(0);
            // L'isola di prima non interessa più: la sua ricerca si ferma.
            lascia.Cancel();
            lascia = new CancellationTokenSource();
            var ferma = lascia.Token;
            cerca = Task.Run(() => { var t = Collaudo.Terra(r); var d = Inspector.Look(t); var mezzi = new List<Flaw>(); d.AddRange(Inspector.Live(t, Inspector.WholeDay, () => ferma.IsCancellationRequested, mezzi)); d.AddRange(mezzi); return d; });
            cerca.ContinueWith(t => Debug.LogException(t.Exception), TaskContinuationOptions.OnlyOnFaulted);
        }

        /// <summary>I difetti trovati in anticipo e quelli visti succedere: lo stesso difetto nello stesso posto conta una volta.</summary>
        void RaccogliDifetti()
        {
            if (cerca.Status != TaskStatus.RanToCompletion) return;
            var tutti = new List<Flaw>(cerca.Result);
            if (partita.gente.Rivista == null && partita.gente.Vigile is Vigil v)
            {
                if (!finita && !oraCambiata && v.Seconds >= Inspector.WholeDay)
                {
                    finita = true;
                    v.Close();
                }
                foreach (var f in v.flaws) if (!tutti.Exists(x => !x.half && x.kind == f.kind && M.Distance(x.at, f.at) < 5)) tutti.Add(f);
                if (finita && !detta) { detta = true; s.Dici(tutti.Count(x => !x.half) is var n && n == 0 ? "Giornata intera provata: nessun difetto" : $"Giornata intera provata: {n} {(n == 1 ? "difetto" : "difetti")}", 8); }
            }
            if (tutti.Count != raccolti || Banco.isola.Code != raccolta) { raccolti = tutti.Count; raccolta = Banco.isola.Code; Archivio.Giudica(raccolta, tutti); }
            // Prima i più gravi, poi quelli in cui si entra di più: l'ordine di nascita resta tra uguali.
            banco.difetti = tutti.OrderByDescending(Inspector.Grade).ThenBy(x => x.half).ToList();
        }
        int raccolti;
        string raccolta;
        bool detta, oraCambiata;

        string OraIsola { get { var ora = partita.cielo.Ora; return $"{Math.Floor(ora):0}:{(int)(ora % 1 * 60):00}"; } }
        string Correre => banco.Sospeso ? "sospesa" : banco.fermo ? "pausa" : "×" + Decimale(banco.Corre);
        string Giornata => partita.gente.Vigile is not Vigil v ? "" : finita ? "giorno finito" : oraCambiata ? "ora cambiata" : $"giorno {Math.Min(99, v.Seconds / Inspector.WholeDay * 100):0}%";

        // --- Avanti e indietro ---

        static List<Collaudo.Esito> Filtrate() => Collaudo.ultimo == null ? new List<Collaudo.Esito>() : Collaudo.ultimo.Copia().Where(e => soloQuesti == null || e.difetti.Exists(x => x.kind == soloQuesti)).ToList();
        static Pt Primo(Collaudo.Esito e) => e.difetti.First(x => soloQuesti == null || x.kind == soloQuesti).at;

        /// <summary>A che punto si è: nell'elenco della prova in serie se l'isola viene da lì, altrimenti tra quelle guardate finora.</summary>
        (int ora, int quante, bool elenco) DoveSono()
        {
            var qui = Banco.isola.Code;
            var elenco = Filtrate();
            var i = elenco.FindIndex(e => e.ricetta.Code == qui);
            return i >= 0 ? (i, elenco.Count, true) : (viste.FindIndex(r => r.Code == qui), viste.Count, false);
        }

        void Vicina(int passo)
        {
            var (ora, quante, elenco) = DoveSono();
            var dove = ora + passo;
            if (dove < 0 || dove >= quante) return;
            if (!elenco) { ApriProva(viste[dove]); return; }
            var e = Filtrate()[dove];
            primaRiga = dove / RigheInPagina * RigheInPagina;
            ApriProva(e.ricetta, Primo(e));
        }

        /// <summary>Sul computer: frecce per l'isola prima e dopo, Ctrl+C per la foto.</summary>
        void TastiIsola()
        {
            var t = Keyboard.current;
            if (Banco.isola == null || t == null || s.vista.libera || Ui.Scrive(radice)) return;
            if (t.leftArrowKey.wasPressedThisFrame) Vicina(-1);
            else if (t.rightArrowKey.wasPressedThisFrame) Vicina(1);
            else if (t.spaceKey.wasPressedThisFrame) banco.fermo = !banco.fermo;
            else if (t.periodKey.wasPressedThisFrame) { banco.fermo = true; banco.Passo(); }
            else if (t.ctrlKey.isPressed && t.cKey.wasPressedThisFrame) StartCoroutine(CopiaFoto());
        }

        // --- La foto da mandare ---

        /// <summary>I difetti in poche righe, uguali insieme: "Carretti fermi senza motivo ×2 (12, -30)".</summary>
        string DifettiInBreve() => banco.difetti == null ? "ricerca dei difetti in corso" : banco.difetti.Count == 0 ? "nessun difetto trovato"
            : (banco.Veri == 0 ? "nessun difetto vero · " : "") + string.Join(" · ", banco.difetti.GroupBy(d => Inspector.NameOf(d)).Select(g => $"{g.Key}{(g.Count() > 1 ? " ×" + g.Count() : "")} ({g.First().at.x:0}, {g.First().at.z:0})"));

        /// <summary>Tutto lo schermo com'è, con sotto una fascia che dice quale isola è e che cosa non va. La fascia si aggiunge in basso, quindi non copre niente.</summary>
        public IEnumerator CopiaFoto(string prova = null)
        {
            if (scattando) yield break;
            scattando = true;
            string capo = $"{Banco.isola.Code}   Arrg {Application.version}", sotto_ = $"Ore {OraIsola}, tempo {Correre}, {Giornata}" + (Banco.isola.Left > 0 ? $", {Banco.isola.Left} {(Banco.isola.Left == 1 ? "porto non ci stava" : "porti non ci stavano")}" : ""), difetti = "Difetti: " + DifettiInBreve();
            yield return new WaitForEndOfFrame();
            var scena = ScreenCapture.CaptureScreenshotAsTexture();
            var fascia = new VisualElement { pickingMode = PickingMode.Ignore };
            fascia.AddToClassList("fascia");
            foreach (var riga in new[] { capo, sotto_, difetti }) { var l = new Label(riga); if (riga == capo) l.AddToClassList("fascia-capo"); fascia.Add(l); }
            radice.Add(fascia);
            yield return null;
            yield return null;
            yield return new WaitForEndOfFrame();
            var bassa = ScreenCapture.CaptureScreenshotAsTexture();
            var alta = Mathf.Clamp(Mathf.CeilToInt(fascia.layout.height * documento.panelSettings.scale), 1, bassa.height);
            fascia.RemoveFromHierarchy();
            var foto = new Texture2D(scena.width, scena.height + alta, TextureFormat.RGBA32, false);
            // Se intanto la finestra ha cambiato misura le due foto non combaciano: resta la prima.
            if (bassa.width == scena.width) foto.SetPixels(0, 0, scena.width, alta, bassa.GetPixels(0, 0, scena.width, alta));
            foto.SetPixels(0, alta, scena.width, scena.height, scena.GetPixels());
            foto.Apply();
            Destroy(scena); Destroy(bassa);
            if (prova != null) System.IO.File.WriteAllBytes(prova, foto.EncodeToJPG(92));
            if (prova == null || Opzioni.Ha("appunti"))
                try { s.Dici(Appunti.Immagine(foto, capo + "\n" + sotto_ + "\n" + difetti), 4); }
                catch (Exception e) { Debug.LogException(e); s.Dici("Non riesco a copiare la foto", 4); }
            Destroy(foto);
            scattando = false;
            resta = 0;
        }

        Nodo[] PannelloIsola()
        {
            if (cerca == null) PreparaIsola();
            RaccogliDifetti();
            if (attesa.difetto != null && attesa.codice == Banco.isola.Code && partita.gente.Vigile is Vigil gia && gia.Seconds > .2)
            {
                var d = attesa.difetto;
                attesa = default;
                Rivedi(d, true);
            }
            var (ora, quante, _) = DoveSono();
            var r = Banco.isola;
            var trovati = banco.difetti;
            Nodo Voce(Foglio f, string nome) => B(foglio == f ? "acceso" : "", () => { foglio = foglio == f ? Foglio.Niente : f; primaRiga = 0; }, T(nome)).Guida("isola " + f);
            return new[]
            {
                D("isola-su",
                    Quadro("close", partita.LasciaIsola).Guida("chiudi isola"),
                    D("isola-codice blocca", T(r.Code), T($"Ore {OraIsola} · {Correre} · {Giornata}" + (r.Left > 0 ? $" · {r.Left} {(r.Left == 1 ? "porto non ci stava" : "porti non ci stavano")}" : ""), "piccolo")),
                    B("", () => { Appunti.Testo = r.Code; s.Dici("Codice copiato"); }, T("Copia")).Guida("copia codice"),
                    B("", Incolla, T("Incolla")).Guida("incolla codice")),
                D("isola-giro",
                    B("quadro segno", () => Vicina(-1), T("‹", "punta")).Spento(ora <= 0).Guida("isola prima"),
                    D("isola-codice", T($"{ora + 1} di {quante}")),
                    B("quadro segno", () => Vicina(1), T("›", "punta")).Spento(ora >= quante - 1).Guida("isola dopo"),
                    B("", () => StartCoroutine(CopiaFoto()), T(Application.isMobilePlatform ? "Foto" : "Copia foto")).Guida("copia foto")),
                D("isola-giu",
                    B(banco.fermo ? "acceso tempo" : "tempo", () => banco.fermo = !banco.fermo, T(partita.gente.Cerca ? "Attendi…" : banco.fermo ? "Riprendi" : "Pausa")).Spento(partita.gente.Cerca).Guida("isola pausa"),
                    banco.fermo ? B("", banco.Passo, T("Un passo")).Guida("isola passo") : null,
                    Voce(Foglio.Scelte, "Scelte"), Voce(Foglio.Linee, "Linee"), Voce(Foglio.Tempo, "Tempo"),
                    Voce(Foglio.Difetti, trovati == null ? "Difetti…" : trovati.Count > banco.Veri ? $"Difetti: {banco.Veri}, mezzi {trovati.Count - banco.Veri}" : $"Difetti: {banco.Veri}"), Voce(Foglio.Serie, "In serie"),
                    B("fuoco", () => ApriProva(Recipe.Any(Caso)), T("A caso")).Guida("isola a caso")),
                foglio == Foglio.Scelte ? FoglioScelte() : foglio == Foglio.Linee ? FoglioLinee() : foglio == Foglio.Tempo ? FoglioIsola("Tempo", TempoIsola()) : foglio == Foglio.Difetti ? FoglioDifetti() : foglio == Foglio.Serie ? FoglioSerie() : null,
                Rivedendo(),
                s.messaggio != null ? D("messaggi", T(s.messaggio, "messaggio")) : null,
            };
        }

        static double Caso() => UnityEngine.Random.value * .999999;

        void Incolla()
        {
            var r = Recipe.Read(Appunti.Testo, out var versione);
            if (r == null) { s.Dici("Negli appunti non c'è il codice di un'isola", 5); return; }
            if (versione != Recipe.Generator) Banco.avviso = "Codice di un'altra versione del generatore: l'isola può essere diversa";
            ApriProva(r);
        }

        Nodo FoglioIsola(string titolo, params Nodo[] dentro) =>
            D("scheda isola blocca", D("testata", T(titolo, "titolo"), B("quadro chiudi", () => foglio = Foglio.Niente, I("close", 24)).Guida("chiudi")), Lista("corpo", dentro).Chiave("corpo " + titolo)).Chiave("foglio " + titolo);

        // --- Com'è fatta ---

        static string Mestiere(int n)
        {
            if (n == 0) return "A caso";
            var p = Data.Ports.First(x => x.id == n);
            var fa = p.makes?.good ?? p.turns?.to;
            var poi = p.step?.to;
            return (fa is Good g ? Nome(g) : "Solo case") + (poi is Good h ? " e " + Piccolo(h) : "");
        }

        Nodo FoglioScelte()
        {
            var b = bozzaIsola;
            Nodo Riga(string nome, string sotto, int ora, Action<int> cambia, params string[] voci) => D("voce a-capo", Nome(nome, sotto), Scelta(ora, cambia, voci.Select((v, i) => (i, v)).ToArray()));
            var parti = new List<Nodo>
            {
                D("riga tasti", B("", () => { b.seed = (long)(Caso() * Recipe.Seeds); ApriProva(b); }, T("Un'altra così")).Guida("un'altra così"), Bottone(null, "Crea l'isola", () => ApriProva(b), true, b.Code == Banco.isola.Code).Guida("crea isola")),
                Riga("Grandezza", null, b.size, x => b.size = x, "Piccola", "Media", "Grande", "Enorme"),
                Riga("Forma", null, b.shape, x => b.shape = x, "Tonda", "Frastagliata", "Allungata"),
                Riga("Rilievo", null, b.relief, x => b.relief = x, "Piatta", "Come nel gioco", "Montuosa"),
                Riga("Coste", null, b.coast, x => b.coast = x, "Spiagge", "Come nel gioco", "Scogliere"),
                Riga("Terra", null, (int)b.biome, x => b.biome = (Biome)x, Enum.GetValues(typeof(Biome)).Cast<Biome>().Select(NomeTerra).ToArray()),
                Riga("Alberi", null, b.wood, x => b.wood = x, "Nessuno", "Pochi", "Come nel gioco", "Tanti"),
                Riga("Abitanti in più", "Oltre a chi lavora", b.crowd, x => b.crowd = x, "Nessuno", "6 per porto", "14 per porto"),
                Riga("Porti", "Se non ci stanno tutti, se ne mettono di meno", b.ports - 1, x => b.ports = x + 1, "1", "2", "3", "4"),
                Riga("Livello dei porti", null, b.level, x => b.level = x, "0", "1", "2", "3", "4"),
                Casella("Tutti tuoi", "Senza, dal secondo in poi sono dei nemici", b.mine, x => b.mine = x),
            };
            for (var i = 0; i < b.ports; i++)
            {
                var quale = i;
                parti.Add(D("voce a-capo", Nome($"Porto {i + 1}", "Edifici e lavorazione"), D("riga", Passo("−", false, _ => b.trades[quale] = (b.trades[quale] + 10) % 11), T(Mestiere(b.trades[quale]), "mestiere"), Passo("+", false, _ => b.trades[quale] = (b.trades[quale] + 1) % 11))).Chiave("porto " + i));
            }
            return FoglioIsola("Com'è fatta", parti.ToArray());
        }

        static string NomeTerra(Biome b) => b switch { Biome.Farm => "Campagna", Biome.Forest => "Bosco", Biome.Mountain => "Montagna", _ => "Roccia" };

        // --- Le linee ---

        Nodo FoglioLinee()
        {
            Nodo Linea(Linee quale, string nome, string sotto, Vector4 colore)
            {
                var si = (banco.linee & quale) != 0;
                return B("voce", () => banco.linee ^= quale, D("tinta").Stile(x => x.backgroundColor = (Color)new Vector4(Mathf.LinearToGammaSpace(colore.x), Mathf.LinearToGammaSpace(colore.y), Mathf.LinearToGammaSpace(colore.z), 1)), Nome(nome, sotto), D(si ? "casella spunta" : "casella", si ? I("check", 24) : null)).Guida("linea " + quale);
            }
            return FoglioIsola("Linee",
                Linea(Linee.Strade, "Strade", "Quelle che uniscono i porti", Banco.Strada),
                Linea(Linee.Sentieri, "Sentieri", "Vialetti, piazze e spiazzi", Banco.Sentiero),
                Linea(Linee.Ingombri, "Ingombri", "Ciò che la gente deve aggirare, da vicino", Banco.Cosa),
                Linea(Linee.Ingressi, "Ingressi", "Verdi se ci si arriva, rossi se sono bloccati", Banco.Porta),
                Linea(Linee.Percorsi, "Percorsi", "Dove stanno andando persone e carri", Banco.Percorso),
                Linea(Linee.Scansi, "Prossimi metri", "Come ognuno scansa chi ha davanti", Banco.Scanso),
                Linea(Linee.Difetti, "Difetti", "Un cerchio attorno a ognuno", Banco.Difetto),
                Tasti(Tasto("Tutte", () => banco.linee = (Linee)127), Tasto("Nessuna", () => banco.linee = 0)));
        }

        Nodo[] TempoIsola()
        {
            var ora = partita.cielo.Ora;
            return new[]
            {
                D("voce a-capo", Nome("Velocità", "A ×10 la giornata intera passa in un minuto. Resta anche nelle prossime isole"), Scelta(banco.velocita, x => banco.velocita = x, (.3f, "×0,3"), (1f, "Normale"), (3f, "×3"), (10f, "×10"), (20f, "×20"))),
                D("voce a-capo", Nome("Ora del giorno", $"{Math.Floor(ora):0}:{(int)(ora % 1 * 6) * 10:00}"), Cursore(ora / 24, x => { oraCambiata = true; partita.gente.Vigile?.Rush(); gioco.SetHour(Mathf.Min(23.98f, x * 24)); })),
                D("voce a-capo", Nome("Telecamera libera", "Per camminare in mezzo alle case"), Bottone(null, "Vola", () => ApriFoto(false))),
            };
        }

        // --- I difetti ---

        /// <summary>Torna a poco prima di un difetto, in pausa e da vicino. Un difetto di ciò che sta fermo si guarda e basta.</summary>
        void Rivedi(Flaw d, bool sicuro = false)
        {
            var stavo = (s.vista.Centro, s.vista.altezza);
            Porta(d.at);
            // Si rifà dal codice: ciò che è successo dopo aver cambiato l'ora a mano non si ripeterebbe.
            if (!(d.after is double quando) || !sicuro && !(cerca.IsCompletedSuccessfully && cerca.Result.Contains(d))) return;
            if (partita.gente.Rivista == null && !partita.gente.Cerca) guardavo = stavo;
            s.vista.Fissa(d.at, 20);
            banco.linee |= Linee.Ingombri;
            rivisto = d;
            banco.fermo = true;
            partita.gente.Rivivi(Banco.isola, quando);
        }
        Flaw rivisto;
        /// <summary>Che cosa si guardava prima di andare a vedere un difetto, e da che altezza.</summary>
        (Pt centro, float altezza) guardavo;
        /// <summary>Il difetto da rivedere appena l'isola scelta dall'elenco della serie è pronta.</summary>
        static (string codice, Flaw difetto) attesa;

        /// <summary>Chi guarda dice se il difetto c'è davvero. Premere di nuovo toglie il giudizio.</summary>
        Nodo Giudica(Flaw x)
        {
            Nodo Scelta(string quale, string nome) => B(x.verdict == quale ? "acceso" : "", () => Archivio.Giudizio(Banco.isola.Code, x, x.verdict == quale ? null : quale), T(nome)).Guida("giudizio " + quale);
            return D("riga tasti", Scelta("vero", "È vero"), Scelta("falso", "Falso allarme"));
        }

        /// <summary>Mentre si rivede un difetto: che cos'è, rivederlo da capo, e tornare a prima.</summary>
        Nodo Rivedendo()
        {
            var g = partita.gente;
            if (rivisto == null || g.Rivista == null && !g.Cerca) return null;
            return D("isola-rivedi blocca", T(g.Cerca ? g.Quanto > 0 ? $"Torno a quel momento… {g.Quanto * 100:0}%" : "Rifaccio l'isola…" : Grande(rivisto.text), "grassetto"),
                T(g.Cerca ? "" : g.Vigile.Seconds is var x && banco.fermo ? "In pausa, tre secondi prima. Premi Riprendi, o vai avanti un passo alla volta" : "", "piccolo"),
                D("riga", B("", () => { banco.fermo = true; g.Rivivi(Banco.isola, rivisto.after.Value); }, T("Rivedi")).Spento(g.Cerca).Guida("rivedi difetto"),
                    B("", () => { g.Lascia(gioco); banco.fermo = false; rivisto = null; s.vista.Fissa(guardavo.centro, guardavo.altezza); }, T("Torna a dove ero")).Guida("torna dal difetto")),
                Giudica(rivisto));
        }

        void Porta(Pt dove) { s.vista.Fissa(dove, 40); banco.linee |= Linee.Difetti; banco.scelto = dove; if (Screen.height > Screen.width) foglio = Foglio.Niente; }

        Nodo FoglioDifetti()
        {
            var d = banco.difetti;
            if (cerca.IsFaulted) return FoglioIsola("Difetti", T("La ricerca si è interrotta per un errore", "male"));
            if (d == null) return FoglioIsola("Difetti", T("Sto cercando, anche tra la gente che si muove…"));
            if (d.Count == 0) return FoglioIsola("Difetti", T("Nessun difetto trovato, nemmeno in una giornata intera di vita del paese."));
            int Di(int g) => d.Count(x => !x.half && Inspector.Grade(x) == g);
            var mezzi = d.Count(x => x.half);
            var righe = new List<Nodo> { T($"{Di(2)} {(Di(2) == 1 ? "grave" : "gravi")}, {Di(1)} {(Di(1) == 1 ? "medio" : "medi")}, {Di(0)} {(Di(0) == 1 ? "lieve" : "lievi")}. {(mezzi == 1 ? "Un mezzo difetto" : mezzi + " mezzi difetti")}: gente passata a filo di qualcosa, senza entrarci", "nota") };
            foreach (var (x, i) in d.Take(60).Select((x, i) => (x, i)))
            {
                var aperto = banco.scelto is Pt qui && M.Distance(qui, x.at) < .1;
                righe.Add(B(aperto ? "voce aperta" : "voce", () => Rivedi(x), D("tinta").Stile(t => t.backgroundColor = Banco.Vernice(x)),
                    Nome(Inspector.NameOf(x), Grande(x.text) + (x.verdict == "vero" ? ". Per te è vero" : x.verdict == "falso" ? ". Per te è un falso allarme" : "")), T("Vai", "vai")).Chiave("d" + i).Guida("vai difetto " + i));
                if (aperto) righe.Add(Giudica(x).Chiave("g" + i));
            }
            return FoglioIsola("Difetti", righe.ToArray());
        }

        // --- La prova in serie ---

        const int RigheInPagina = 30;
        Nodo FoglioSerie()
        {
            var c = Collaudo.ultimo;
            var r = Banco.Ricorda;
            var quali = (Collaudo.Quali)r.quali;
            var corre = c != null && !c.Finito;
            int vecchie = quali == Collaudo.Quali.Nuove ? 0 : quali == Collaudo.Quali.Tutte ? Archivio.Quante : Archivio.Difettose, tutteInsieme = vecchie + (quali == Collaudo.Quali.Difettose ? 0 : r.quante);
            void Quante(int n) { r.quante = Mathf.Clamp(n, 1, 100000); Banco.Salva(); }
            Nodo Pronto(int n) => B("", () => Quante(n), T(n.ToString("#,0", new System.Globalization.CultureInfo("it-IT"))));
            var parti = new List<Nodo>
            {
                D("voce a-capo", Nome("Quali", quali == Collaudo.Quali.Nuove ? "Mai provate finora" : quali == Collaudo.Quali.Tutte ? $"Le {Archivio.Quante} già provate, più altre nuove" : $"Le {Archivio.Difettose} che avevano difetti: si vede se sono corrette"),
                    Scelta(quali, x => { r.quali = (int)x; Banco.Salva(); }, (Collaudo.Quali.Nuove, "Nuove"), (Collaudo.Quali.Tutte, "Provate e nuove"), (Collaudo.Quali.Difettose, "Con difetti"))),
                quali == Collaudo.Quali.Difettose ? null : D("voce a-capo", Nome("Quante nuove", "Scrivi il numero che vuoi"), D("riga numeri-isole", Campo(r.quante.ToString(), x => { if (int.TryParse(x, out var n)) Quante(n); }), Pronto(200), Pronto(1000), Pronto(10000))),
                quali == Collaudo.Quali.Difettose ? null : D("voce a-capo", Nome("Come", "Ognuna con un numero diverso"), Scelta(r.comeQuesta, x => { r.comeQuesta = x; Banco.Salva(); }, (false, "Di ogni tipo"), (true, "Con le scelte"))),
                Casella("Giornata intera", "Fa vivere ogni isola dalla mattina alla mattina dopo: ci mette di più", r.gente, x => { r.gente = x; Banco.Salva(); }),
                corre
                    ? D("voce a-capo", D("nome", Barra(c.fatte / (double)c.quante, $"{c.fatte} di {c.quante}"), T(c.Restano is double manca ? manca < 60 ? "Manca meno di un minuto" : $"Mancano circa {Math.Ceiling(manca / 60):0} minuti" : c.fatte == 0 ? "Comincio…" : "Provo le altre…", "piccolo")), Bottone(null, "Ferma", c.Ferma).Guida("ferma serie"))
                    : D("riga tasti", Bottone(null, $"Prova {tutteInsieme} {(tutteInsieme == 1 ? "isola" : "isole")}", () => { soloQuesti = null; primaRiga = 0; Collaudo.Parti(r.quante, r.gente, r.comeQuesta ? Banco.isola : null, quali); banco.Sospendi(); }, true, tutteInsieme == 0).Guida("comincia serie")),
            };
            if (c != null)
            {
                var tutte = c.Copia();
                parti.Add(T($"{(c.fatte == 1 ? "1 isola provata" : c.fatte + " isole provate")}, {c.fatte - tutte.Count - c.errori} senza difetti" + (c.errori > 0 ? $", {c.errori} non riuscite" : ""), "capo"));
                if (c.corrette + c.ancora + c.peggiorate > 0) parti.Add(T($"Rispetto a prima: {c.corrette} corrette, {c.ancora} ancora con difetti, {c.peggiorate} con difetti nuovi", "nota"));
                if (c.mezzi > 0) parti.Add(T($"{(c.mezzi == 1 ? "1 mezzo difetto" : c.mezzi + " mezzi difetti")}: gente passata a filo di qualcosa. Non contano", "nota"));
                if (c.senzaPorto > 0) parti.Add(T($"A {c.senzaPorto} manca almeno un porto che non ci stava", "nota"));
                var tipi = tutte.SelectMany(e => e.difetti.Select(x => x.kind).Distinct()).GroupBy(k => k).OrderByDescending(g => g.Count()).ToList();
                if (tipi.Count > 0) parti.Add(Tasti(tipi.Select(g => Tasto($"{Inspector.NameOf(g.Key)}: {g.Count()}", () => { soloQuesti = soloQuesti == g.Key ? (Flaw.Kind?)null : g.Key; primaRiga = 0; }, soloQuesti == g.Key)).ToArray()));
                var scelte = Filtrate();
                if (scelte.Count > 0) parti.Add(Tasti(Tasto("Copia l'elenco", () => { Appunti.Testo = string.Join("\n", scelte.Select(e => e.ricetta.Code + "\t" + string.Join(", ", e.difetti.Select(d => d.text)))); s.Dici($"{scelte.Count} isole copiate"); })));
                if (!corre && scelte.Count > 0) parti.Add(Esporta("Esporta questa prova", $"{scelte.Count} isole, una riga per ogni difetto", "serie", () => (scelte.Select(e => Solo(e.prova)).ToList(), c.fatte, c.errori)));
                primaRiga = Mathf.Clamp(primaRiga, 0, Mathf.Max(0, scelte.Count - 1));
                foreach (var e in scelte.Skip(primaRiga).Take(RigheInPagina))
                {
                    var primo = e.difetti.First(x => soloQuesti == null || x.kind == soloQuesti);
                    parti.Add(B(e.ricetta.Code == Banco.isola.Code ? "voce aperta" : "voce", () => { if (Screen.height > Screen.width) foglio = Foglio.Niente; attesa = (e.ricetta.Code, primo); ApriProva(e.ricetta, primo.at); }, Nome(Grande(primo.text), e.ricetta.Code + (e.difetti.Count > 1 ? $", in tutto {e.difetti.Count} difetti" : "")), T("Apri", "vai")).Chiave(e.ricetta.Code).Guida("apri " + e.ricetta.Code));
                }
                if (scelte.Count > RigheInPagina)
                    parti.Add(D("riga tasti", Bottone(null, "Prima", () => primaRiga -= RigheInPagina, false, primaRiga == 0), T($"{primaRiga + 1}–{Math.Min(scelte.Count, primaRiga + RigheInPagina)} di {scelte.Count}"), Bottone(null, "Dopo", () => primaRiga += RigheInPagina, false, primaRiga + RigheInPagina >= scelte.Count)));
            }
            if (Archivio.Difettose > 0) parti.Add(Esporta("Esporta l'archivio", $"Tutte le {Archivio.Difettose} isole con difetti provate finora", "archivio", () => (Archivio.Prove(), Archivio.Quante, 0)));
            return FoglioIsola("Prova in serie", parti.ToArray());
        }

        // --- L'elenco dei difetti in un file ---

        /// <summary>Con un filtro acceso si esportano solo i difetti di quel tipo.</summary>
        static Report.Trial Solo(Report.Trial t) => soloQuesti == null ? t
            : new Report.Trial { code = t.code, version = t.version, whole = t.whole, born = t.born, flaws = t.flaws.Where(f => f.kind == soloQuesti).ToList() };

        Nodo Esporta(string nome, string sotto, string quale, Func<(List<Report.Trial> prove, int provate, int errori)> prendi)
        {
            Nodo Tipo(string tipo) => B("", () =>
            {
                try
                {
                    var (prove, provate, errori) = prendi();
                    var testo = tipo == "csv" ? Report.Csv(prove) : Report.Json(prove, quale, provate, errori, Application.version);
                    s.Dici(Consegna.File($"Difetti {quale} {DateTime.Now:yyyy-MM-dd HH.mm.ss}.{tipo}", testo, tipo == "csv" ? "text/csv" : "application/json"), 6);
                }
                catch (Exception e) { Debug.LogException(e); s.Dici("Non riesco a salvare il file", 5); }
            }, T(tipo.ToUpper())).Guida($"esporta {quale} {tipo}");
            return D("voce a-capo", Nome(nome, sotto), D("riga", Tipo("csv"), Tipo("json")));
        }
    }
}
