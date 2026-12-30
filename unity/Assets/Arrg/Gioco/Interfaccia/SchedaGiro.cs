using System;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;
using Velocita = Arrg.Gioco.Giro;

namespace Arrg.Gioco
{
    /// <summary>Le prove di velocità viste da chi gioca: la barra mentre girano e i risultati alla fine.</summary>
    public sealed partial class Schermo
    {
        Esito esito, prima;
        public string RapportoPerProva() => esito?.Rapporto() ?? "nessun risultato";
        bool numeri;

        /// <summary>Mentre gira una prova sullo schermo c'è solo questa barra.</summary>
        Nodo[] PannelloGiro()
        {
            var g = partita.giro;
            return new[]
            {
                D("giro", D("giro-dentro", D("cresce", T($"{g.Titolo}: {char.ToLower(g.Didascalia[0]) + g.Didascalia.Substring(1)}", "giro-testo"), Barra(g.Parte, "")),
                    T(Orologio(Math.Ceiling(g.Manca)), "giro-tempo"), Bottone(null, "Ferma", g.Ferma).Guida("ferma giro"))),
            };
        }

        /// <summary>All'avvio, se una prova è appena finita, si aprono i suoi risultati.</summary>
        void Raccogli()
        {
            if (Velocita.finito == null) return;
            esito = Velocita.finito;
            Velocita.finito = null;
            prima = Esito.Conserva(esito);
            aperto = Pannello.Risultati;
        }

        Nodo Prove()
        {
            var ultimo = Esito.Ultimo;
            return Tutti(
                D("voce a-capo", Nome("Trova la grafica giusta", "In meno di un minuto prova i tre livelli e consiglia"), Bottone(null, "Prova", () => partita.ApriGiro(Voyage.Plan.Presets)).Guida("prova grafica")),
                D("voce a-capo", Nome("Stress test", ultimo == null ? "Un giro di quattro minuti per isole e battaglie, con un punteggio" : $"L'ultimo punteggio è {Intero(ultimo.punteggio)}, con la grafica {ultimo.grafica}"),
                    Bottone(null, "Avvia", () => partita.ApriGiro(Voyage.Plan.Tour)).Guida("stress test")));
        }

        static Nodo Riga(string nome, string sotto, string valore) => D("voce", Nome(nome, sotto), T(valore, "valore"));
        static string Fps(float n) => $"{Mathf.Min(n, Application.isMobilePlatform ? 120 : 999):0} fps";

        Nodo SchedaRisultati()
        {
            var e = esito;
            var copia = Bottone(null, "Copia i numeri", () => { GUIUtility.systemCopyBuffer = e.Rapporto(); s.Dici("Copiati: puoi incollarli dove vuoi", 3); });
            Nodo Fine(Voyage.Plan p) => D("riga tasti", copia, Bottone(null, "Rifai", () => partita.ApriGiro(p)));
            if (e.interrotta != null && e.prova != Voyage.Plan.Tour || e.righe.Count == 0)
                return Scheda("Prova interrotta", Chiudi, null, null, T("È stata fermata prima della fine, quindi non c'è un risultato. Le impostazioni sono rimaste com'erano."), Fine(e.prova));
            return e.prova == Voyage.Plan.Tour ? Punteggio(e, Fine(e.prova)) : e.prova == Voyage.Plan.Presets ? TreLivelli(e, Fine(e.prova)) : Pesi(e, Fine(e.prova));
        }

        Nodo Punteggio(Esito e, Nodo fine)
        {
            var cambia = prima == null || e.punteggio == 0 ? 0 : (float)e.punteggio / prima.punteggio - 1;
            return Scheda("Stress test", Chiudi, null, null,
                e.interrotta != null ? T("Il giro è stato fermato prima della fine: ecco i numeri fin lì, ma senza punteggio.") : D("punteggio",
                    T(Intero(e.punteggio), "punti"),
                    prima == null ? T("Cambia la grafica e rifallo: qui vedrai i due punteggi vicini", "piccolo")
                        : T($"{(Mathf.Abs(cambia) < .03f ? "Come" : cambia > 0 ? $"{cambia * 100:0}% più di" : $"{-cambia * 100:0}% meno di")} prima: {Intero(prima.punteggio)}, con la grafica {prima.grafica}", Mathf.Abs(cambia) < .03f ? "piccolo" : cambia > 0 ? "piccolo bene" : "piccolo male")),
                // La seconda parte è a scelta: il punteggio c'è già.
                D("voce a-capo prova", Nome("Seconda parte: quanto pesa ogni effetto", "Alza e abbassa una voce alla volta, poi propone il profilo adatto a questo dispositivo. Dura poco più di un minuto"),
                    Bottone(null, "Continua", () => partita.ApriGiro(Voyage.Plan.Items), true).Guida("seconda parte")),
                Riga("Velocità", $"Quanti fotogrammi al secondo regge anche nei momenti pesanti: di giorno {e.giorno:0}, di notte {e.notte:0}", Fps(e.regge)),
                Riga("Regolarità", "Quanto i fotogrammi arrivano a ritmo: se è bassa il gioco va a scatti anche quando sono tanti", $"{e.regolare * 100:0}%"),
                Riga("Fotogrammi persi", $"In ritardo rispetto ai {partita.scelte.Ritmo} al secondo scelti", $"{e.persi * 100:0.0}%"),
                Riga("Scatti", $"Fermi per più di un ventesimo di secondo; il più lungo è durato {e.peggiore:0} millesimi", $"{e.scatti}"),
                Riga("Momenti peggiori", "L'uno per cento più lento", Fps(e.uno)),
                e.inizio > 0 ? Riga("Con il dispositivo caldo", $"Lo stesso porto all'inizio reggeva {Fps(e.inizio)}", Fps(e.fine)) : null,
                Bottone(null, numeri ? "Nascondi le scene" : "Scena per scena", () => numeri = !numeri),
                !numeri ? null : Tutti(e.righe.OrderBy(r => r.regge).Select(r => Riga(r.nome, $"{(r.notte ? "Di notte" : "Di giorno")}: scheda video {r.scheda:0.0} ms, processore {r.processore:0.0} ms", Fps(r.regge)))),
                T(Application.isMobilePlatform ? "Per confrontare due punteggi parti ogni volta dal telefono fresco: il caldo lo rallenta." : "Per confrontare due punteggi chiudi gli altri programmi: ciò che lavora intanto li abbassa.", "piccolo"),
                fine);
        }

        Nodo TreLivelli(Esito e, Nodo fine)
        {
            var meglio = e.Consigliato;
            Nodo Livello(string nome, string sotto, Insieme q)
            {
                var l = e.livelli.Find(x => x.nome == q.ToString());
                var suo = partita.scelte.tutto == q;
                return D("voce a-capo" + (nome == "Bilanciato" ? " prova" : ""), Nome(nome, $"{sotto}. In media {Fps(l.regge)}, nel punto più pesante {Fps(l.fps)}"),
                    Bottone(null, suo ? "In uso" : "Usa questo", () =>
                    {
                        partita.scelte.Tutte(q);
                        // Oltre i 60 solo a chi vuole la fluidità, e solo se il dispositivo ci arriva davvero.
                        partita.scelte.fps = !Application.isMobilePlatform || nome == "Massima fluidità" && l.fps > 115 ? 120 : 60;
                        partita.Applica();
                    }, nome == "Bilanciato").Spento(suo));
            }
            return Scheda("La grafica giusta", Chiudi, null, null,
                T("Ogni livello è stato provato nel porto di notte, in battaglia e su un'isola intera. I punti dello schermo restano sempre tutti."),
                Livello("Bilanciato", $"Consigliato: il più bello che resta fluido, qualità {meglio.ToString().ToLower()}", meglio),
                meglio == Insieme.Bassa ? null : Livello("Massima fluidità", "Meno dettagli, meno calore e più batteria", Insieme.Bassa),
                meglio == Insieme.Alta ? null : Livello("Massimi dettagli", "Tutto al massimo, ma può andare a scatti", Insieme.Alta),
                meglio == Insieme.Alta ? T("Questo dispositivo regge già i dettagli più alti.", "piccolo") : null,
                T("Con la qualità Automatica il gioco continua a regolarsi da solo.", "piccolo"), fine);
        }

        Nodo Pesi(Esito e, Nodo fine)
        {
            string Ms(float x) => Mathf.Abs(x) < .1f ? "niente" : $"{(x > 0 ? "+" : "−")}{Mathf.Abs(x):0.0} ms";
            var uguale = e.proposta.InBreve() == partita.scelte.InBreve();
            return Scheda("Quanto pesa ogni effetto", Chiudi, null, null,
                T("Quanto cambia un fotogramma, nella scena in cui si sente di più, abbassando o alzando una voce alla volta rispetto a com'è adesso."),
                Tutti(e.pesi.OrderBy(p => p.senza - p.alto).Select(p => D("voce", Nome(p.voce, $"Al minimo {Ms(p.senza)}, al massimo {Ms(p.alto)}")))),
                D("voce a-capo prova", Nome("Il profilo per questo dispositivo", $"{e.proposta.InBreve()}. Nel punto più pesante circa {Fps(e.regge)}"),
                    Bottone(null, uguale ? "In uso" : "Usa questo", () => { partita.scelte = e.proposta.Copia(); partita.Applica(); }, true).Spento(uguale)),
                fine);
        }
    }
}
