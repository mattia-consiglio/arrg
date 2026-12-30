using UnityEngine;
using UnityEngine.InputSystem;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Esc, o Indietro sul telefono: chiude la cosa aperta più in alto; se non c'è niente ferma il gioco e apre il menu.</summary>
    public sealed partial class Schermo
    {
        bool pausa, daPausa, nonSalvata;

        void SeguiPausa()
        {
            // Le impostazioni aperte dal menu, chiudendosi, tornano al menu: il gioco non riparte di nascosto.
            if (daPausa && aperto != Pannello.Impostazioni) { daPausa = false; if (!s.vista.libera) ApriPausa(); }
            if (Keyboard.current?.escapeKey.wasPressedThisFrame == true) Indietro();
        }

        void ApriPausa() { (pausa, nonSalvata, partita.ferma) = (true, false, true); partita.Salva(); }
        void Riprendi() => (pausa, partita.ferma) = (false, false);

        internal void Indietro()
        {
            if (scattando) return;
            if (pausa) Riprendi();
            else if (partita.giro != null) partita.giro.Ferma();
            else if (s.vista.libera) { if (elenco) elenco = false; else ChiudiFoto(); }
            else if (Banco.isola != null) { if (foglio != Foglio.Niente) foglio = Foglio.Niente; else ApriPausa(); }
            else if (s.manca != null) s.manca = null;
            else if (s.lezione) s.lezione = false;
            else if (s.lontano != null) s.lontano = null;
            else if (s.vittoria != null) s.vittoria = null;
            else if (tendina != null) tendina = null;
            else if (chiedeNuova) chiedeNuova = false;
            else if (aperto != Pannello.Niente) Chiudi();
            else if (s.InModifica != null || s.ricerca != null) s.Riponi();
            else if (s.vista.mappa) s.vista.ApriChiudi();
            else ApriPausa();
        }

        void Esci()
        {
            partita.Salva();
            if (partita.Scritta()) Application.Quit();
            else (pausa, nonSalvata, partita.ferma) = (true, true, true);
        }

        Nodo MenuPausa()
        {
            var isola = Banco.isola != null;
            return Avviso(T(nonSalvata ? "Non riesco a salvare" : "Pausa", "titolone"),
                nonSalvata ? T(partita.errore + ". Se esci adesso perdi ciò che hai fatto dopo l'ultimo salvataggio.")
                    : partita.errore != null ? T("L'ultimo salvataggio non è riuscito: " + partita.errore)
                    : T(isola ? "La tua partita è salvata, com'era quando hai aperto le isole di prova." : partita.salvata is System.DateTime q ? $"Partita salvata alle {q:HH:mm:ss}. Il gioco salva da solo." : "Il gioco salva da solo.", "nota"),
                Bottone(null, "Riprendi", Riprendi, true).Guida("riprendi"),
                isola ? Bottone(null, "Torna alla partita", partita.LasciaIsola).Guida("torna alla partita")
                    : Bottone(null, "Impostazioni", () => { pausa = false; Apri(Pannello.Impostazioni); daPausa = true; }).Guida("impostazioni di pausa"),
                Bottone(null, nonSalvata ? "Esci senza salvare" : "Esci dal gioco", nonSalvata ? Application.Quit : Esci).Guida("esci"));
        }
    }
}
