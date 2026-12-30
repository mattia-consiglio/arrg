using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Solo sul computer: finestra o schermo intero, e a quale risoluzione.</summary>
    public static class Finestra
    {
        /// <summary>Le prove decidono da sole la misura della finestra.</summary>
        public static readonly bool Ce = !Application.isMobilePlatform && !Application.isEditor && !Opzioni.DiProva && Opzioni.Testo("screen-width") == null && Opzioni.Testo("screen-fullscreen") == null || Opzioni.Ha("schermo");

        static List<(int w, int h)> misure;
        /// <summary>Le risoluzioni del monitor, dalla più grande, senza quelle troppo piccole per giocare.</summary>
        public static List<(int w, int h)> Misure
        {
            get
            {
                if (misure != null) return misure;
                misure = Screen.resolutions.Select(r => (r.width, r.height)).Where(r => r.height >= 720).Distinct().OrderByDescending(r => r.width * r.height).ToList();
                if (misure.Count == 0) misure.Add((Display.main.systemWidth, Display.main.systemHeight));
                return misure;
            }
        }

        /// <summary>Quella scelta; se il monitor non ce l'ha, il 2K, e se manca anche quello la più grande.</summary>
        public static (int w, int h) Scelta(Scelte v) => Misure.Contains((v.largo, v.alto)) ? (v.largo, v.alto) : Misure.Contains((2560, 1440)) ? (2560, 1440) : Misure[0];

        public static void Metti(Scelte v)
        {
            if (!Ce) return;
            if (v.finestra)
            {
                if (Screen.fullScreenMode != FullScreenMode.Windowed) Screen.SetResolution(Mathf.Clamp(v.finestraLarga, 480, Display.main.systemWidth), Mathf.Clamp(v.finestraAlta, 360, Display.main.systemHeight), FullScreenMode.Windowed);
                return;
            }
            var (w, h) = Scelta(v);
            if (Screen.fullScreenMode != FullScreenMode.FullScreenWindow || Screen.width != w || Screen.height != h) Screen.SetResolution(w, h, FullScreenMode.FullScreenWindow);
        }
    }

    public sealed partial class Schermo
    {
        /// <summary>La risoluzione di prima, finché quella nuova non è confermata, e quanti secondi restano per farlo.</summary>
        (int w, int h) misuraPrima;
        float conferma;
        const float PerConfermare = 12;

        void CambiaFinestra(bool si)
        {
            var v = partita.scelte;
            v.finestra = si;
            conferma = 0;
            Finestra.Metti(v);
            v.Salva();
        }

        void CambiaMisura((int w, int h) m)
        {
            var v = partita.scelte;
            if (conferma <= 0) misuraPrima = Finestra.Scelta(v);
            (v.largo, v.alto) = m;
            conferma = m == misuraPrima ? 0 : PerConfermare;
            Finestra.Metti(v);
        }

        /// <summary>A ogni fotogramma: Alt+Invio, la misura della finestra da ricordare, e il ritorno indietro se nessuno conferma.</summary>
        void SeguiFinestra()
        {
            if (!Finestra.Ce) return;
            var v = partita.scelte;
            var t = Keyboard.current;
            if (t != null && t.altKey.isPressed && t.enterKey.wasPressedThisFrame) { CambiaFinestra(!v.finestra); resta = 0; }
            if (v.finestra && Screen.fullScreenMode == FullScreenMode.Windowed && (v.finestraLarga != Screen.width || v.finestraAlta != Screen.height)) (v.finestraLarga, v.finestraAlta) = (Screen.width, Screen.height);
            if (conferma <= 0 || (conferma -= Time.unscaledDeltaTime) > 0) return;
            (v.largo, v.alto) = misuraPrima;
            Finestra.Metti(v);
            v.Salva();
        }

        Nodo VociSchermo()
        {
            if (!Finestra.Ce) return null;
            var v = partita.scelte;
            return Tutti(
                D("voce a-capo", Nome("Schermo", "Si cambia anche con Alt+Invio"), Scelta(v.finestra, CambiaFinestra, (false, "Schermo intero"), (true, "Finestra"))),
                v.finestra
                    ? D("voce", Nome("Risoluzione", "Quella della finestra: trascina il bordo per cambiarla"), T($"{Screen.width} × {Screen.height}", "quanto"))
                    : D("voce a-capo", Nome("Risoluzione", "Quelle del tuo monitor"), Scelta(Finestra.Scelta(v), CambiaMisura, Finestra.Misure.AsEnumerable().Reverse().Select(m => (m, $"{m.w} × {m.h}")).ToArray())),
                conferma > 0
                    ? D("voce a-capo", Nome("Va bene così?", $"Tra {Mathf.CeilToInt(conferma)} secondi torna {misuraPrima.w} × {misuraPrima.h}"), Bottone(null, "Torna indietro", () => conferma = .001f), Bottone(null, "Tieni", () => { conferma = 0; v.Salva(); }, true))
                    : null);
        }
    }
}
