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

        /// <summary>L'istante in cui riparte una battaglia rimasta ferma, 0 se non ce n'è.</summary>
        float riparte;

        void Tornato()
        {
            if (s.lontano?.via.battle == true) riparte = Time.unscaledTime + 3;
            s.lontano = null;
        }

        /// <summary>Tre, due, uno: il tempo di ritrovare la propria nave prima che ricomincino a sparare.</summary>
        Nodo Conto() => riparte > 0 ? D("alla-rovescia", T(Mathf.Clamp(Mathf.CeilToInt(riparte - Time.unscaledTime), 1, 3).ToString(), "numerone")) : null;

        void SeguiPausa()
        {
            SeguiSpesa();
            if (riparte > 0 && Time.unscaledTime >= riparte) (riparte, partita.ferma) = (0, false);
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
            else if (riparte > 0) return;
            else if (partita.giro != null) partita.giro.Ferma();
            else if (s.vista.libera) { if (elenco) elenco = false; else ChiudiFoto(); }
            else if (Banco.isola != null) { if (foglio != Foglio.Niente) foglio = Foglio.Niente; else ApriPausa(); }
            else if (s.manca != null) s.manca = null;
            else if (spese) spese = false;
            else if (s.dialogo != null) ToccaDialogo();
            else if (s.lontano != null) Tornato();
            else if (s.vittoria != null) s.vittoria = null;
            else if (tendina != null) tendina = null;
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
            return Bruma("pausa", new[] { T(nonSalvata ? "Non riesco a salvare" : "Pausa", "bruma-titolo"), Filo() }, new[] {
                nonSalvata ? T(partita.errore + ". Se esci adesso perdi ciò che hai fatto dopo l'ultimo salvataggio.")
                    : partita.errore != null ? T("L'ultimo salvataggio non è riuscito: " + partita.errore)
                    : T(isola ? "La tua partita è salvata, com'era quando hai aperto le isole di prova." : partita.salvata is System.DateTime q ? $"Partita salvata alle {q:HH:mm:ss}. Il gioco salva da solo." : "Il gioco salva da solo.", "centrato") },
                D("colonna", Tasto("Riprendi", Riprendi).Guida("riprendi"),
                    InFila(isola ? Piano("Torna alla partita", partita.LasciaIsola).Guida("torna alla partita")
                        : Piano("Impostazioni", () => { pausa = false; Apri(Pannello.Impostazioni); daPausa = true; }).Guida("impostazioni di pausa"),
                        Piano(nonSalvata ? "Esci senza salvare" : "Esci dal gioco", nonSalvata ? Application.Quit : Esci).Guida("esci"))));
        }
    }
}
