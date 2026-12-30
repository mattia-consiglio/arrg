using System;
using Arrg.Regole;
using UnityEngine;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>La qualità automatica e la batteria: gli obiettivi nelle impostazioni e i suggerimenti mentre si gioca.</summary>
    public sealed partial class Schermo
    {
        static bool CeBatteria => Application.isMobilePlatform || Opzioni.Ha("carica");

        Nodo Automatica(Scelte v)
        {
            var obiettivi = new[] { (60, "60 al secondo"), (120, "120 al secondo"), (0, "Batteria") };
            if (!CeBatteria) obiettivi = obiettivi[..2];
            return Tutti(
                D("voce a-capo", Nome("Obiettivo", v.risparmio && CeBatteria ? $"Dettagli al minimo e {v.Ritmo} fotogrammi al secondo, per far durare la batteria" : "Quanti fotogrammi tenere: se non ci riesce toglie dettagli, da quelli che si notano meno"),
                    Scelta(v.risparmio && CeBatteria ? 0 : v.fps, x =>
                    {
                        // Scelto a mano, il risparmio non ha un prima a cui tornare.
                        (v.risparmio, v.primaDelRisparmio) = (x == 0, "");
                        if (x > 0) v.fps = x;
                        partita.Applica();
                    }, obiettivi)),
                D("voce a-capo", Nome("Dettagli minimi", v.minimo == Grado.Alto ? "Restano sempre al massimo, anche se il gioco rallenta" : "Sotto questo livello non scende, anche se il gioco rallenta"),
                    Scelta(v.minimo, x => { v.minimo = x; partita.Applica(); }, (Grado.Spento, "Nessuno"), (Grado.Basso, "Bassi"), (Grado.Medio, "Medi"), (Grado.Alto, "Alti"))),
                D("voce a-capo", Nome("Nitidezza minima", v.puntiMinimi == 100 ? "L'immagine resta sempre piena" : "Nei momenti più pesanti l'immagine perde un po' di nitidezza, dopo tutto il resto"),
                    Scelta(v.puntiMinimi, x => { v.puntiMinimi = x; partita.Applica(); }, (100, "Piena"), (90, "90%"), (80, "80%"))),
                Resta(v) is string quanto ? D("voce", Nome("Batteria", quanto)) : null);
        }

        /// <summary>Se ogni fotogramma resta sullo schermo lo stesso tempo: altrimenti anche più fotogrammi sembrano andare a scatti.</summary>
        static string Regolare(int fps)
        {
            var schermo = Mathf.RoundToInt((float)Screen.currentResolution.refreshRateRatio.value);
            return fps == 0 ? $"Lo schermo adesso va a {schermo}" : schermo % fps == 0 ? $"Regolari: lo schermo va a {schermo}" : $"Irregolari: lo schermo va a {schermo}, che non si divide per {fps}";
        }

        static string Durata(double secondi) { var m = (int)Math.Round(secondi / 300) * 5; return m < 60 ? $"{Math.Max(5, m)} minuti" : m % 60 == 0 ? $"{m / 60} ore" : $"{m / 60} h {m % 60} min"; }

        /// <summary>Quanto si può ancora giocare, o null finché non si sa.</summary>
        string Resta(Scelte v)
        {
            var b = partita.regolatore.batteria;
            if (!CeBatteria || b.Left(v.InRisparmio) is not double resta) return null;
            return $"Giocando così dura ancora circa {Durata(resta)}" + (!v.InRisparmio && b.Gain is double di && di >= 10 ? $"; col risparmio {Durata(di * 60)} in più" : "");
        }

        /// <summary>C'è da rispondere sulla batteria: mai in battaglia né sopra ad altro, e la guida intanto si fa da parte.</summary>
        bool InSospeso => partita.regolatore.Suggerimento != Battery.Hint.None && aperto == Pannello.Niente && s.InModifica == null && s.ricerca == null && !s.vista.mappa && gioco.Player != null && !gioco.InBattle && !Banco.inProva;

        /// <summary>Un cartellino che propone il risparmio, o di tornare com'era: decide sempre chi gioca.</summary>
        Nodo Suggerisci()
        {
            var r = partita.regolatore;
            var accendi = r.Suggerimento == Battery.Hint.Save;
            void Fai() { if (accendi) partita.scelte.Risparmia(); else partita.scelte.Ripristina(); r.Detto(); partita.Applica(); }
            var guadagno = r.batteria.Gain is double di && di >= 10 ? $", {Durata(di * 60)} in più" : "";
            return D("suggerisce", D("suggerisce-dentro foglio", Nome(
                    accendi ? r.batteria.Hurry ? "La batteria scende in fretta" : "La batteria è quasi scarica" : "Il telefono è in carica",
                    accendi ? (r.batteria.Left(false) is double resta ? $"Così dura ancora circa {Durata(resta)}. " : "") + $"Vuoi il risparmio{guadagno}?" : "Vuoi rimettere la grafica com'era prima del risparmio?"),
                D("riga tasti", Bottone(null, "No", r.Detto), Bottone(null, accendi ? "Risparmia" : "Rimetti", Fai, true))));
        }
    }
}
