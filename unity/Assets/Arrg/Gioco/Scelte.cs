using System;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Arrg.Gioco
{
    public enum Grado { Spento, Basso, Medio, Alto }
    /// <summary>La qualità scelta tutta insieme. `Miei`: ogni voce regolata a mano.</summary>
    public enum Insieme { Bassa, Media, Alta, Automatica, Miei }

    /// <summary>Le impostazioni del giocatore, salvate a parte dalla partita: valgono per tutte.</summary>
    [Serializable]
    public sealed class Scelte
    {
        const string Dove = "scelte";
        public Insieme tutto = Insieme.Automatica;
        public Grado ombre = Grado.Medio, luci = Grado.Medio, bagliori = Grado.Medio, nuvole = Grado.Medio, dettagli = Grado.Medio, nitidezza = Grado.Alto, fari = Grado.Medio, fumo = Grado.Medio;
        public int fps = 60;
        public float musica = .5f, suoni = .7f;
        public bool musicaAccesa = true, suoniAccesi = true, centra = true, danni = true, feste = true;
        /// <summary>I numeri per chi prova il gioco: di partenza non si vedono.</summary>
        public bool prestazioni;
        /// <summary>Il pulsante del debug si vede solo dopo averlo sbloccato.</summary>
        public bool debug;

        public static Scelte Leggi()
        {
            var s = new Scelte();
            if (!Application.isMobilePlatform) { s.fps = 120; s.Voci(Grado.Alto); }
            // Le voci nuove, che in un salvataggio vecchio non ci sono, restano come qui sopra.
            var salvate = PlayerPrefs.GetString(Dove, "");
            if (salvate.Length > 0) try { JsonUtility.FromJsonOverwrite(salvate, s); } catch (ArgumentException e) { Debug.LogWarning("Impostazioni illeggibili: " + e.Message); }
            s.Tutte(Enum.TryParse<Insieme>(Opzioni.Testo("qualita"), true, out var q) ? q : s.tutto);
            return s;
        }
        public void Salva() { if (!Opzioni.Ha("foto") && !Opzioni.Ha("provadebug")) { PlayerPrefs.SetString(Dove, JsonUtility.ToJson(this)); PlayerPrefs.Save(); } }

        void Voci(Grado l) => ombre = luci = bagliori = nuvole = dettagli = nitidezza = fari = fumo = l;
        public void Tutte(Insieme q)
        {
            tutto = q;
            var nitida = nitidezza;
            if (q == Insieme.Bassa) Voci(Grado.Basso);
            else if (q == Insieme.Media) Voci(Grado.Medio);
            else if (q == Insieme.Alta) Voci(Grado.Alto);
            // L'automatica parte dalla media sul telefono e dall'alta sul computer, poi alleggerisce i modelli da sola se serve.
            else if (q == Insieme.Automatica) Voci(Application.isMobilePlatform ? Grado.Medio : Grado.Alto);
            // La risoluzione resta piena in tutte: chi la vuole più bassa la abbassa con la sua voce.
            nitidezza = q == Insieme.Miei ? nitida : Grado.Alto;
        }

        static T Tra<T>(Grado l, T spento, T basso, T medio, T alto) => l == Grado.Spento ? spento : l == Grado.Basso ? basso : l == Grado.Medio ? medio : alto;
        public float Nitida => Tra(nitidezza, .6f, .65f, .82f, 1);

        public void Applica(Partita p)
        {
            p.suoni.Volumi(this);
            p.vista.centra = centra;
            var pc = !Application.isMobilePlatform;
            var tubo = (UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline;
            QualitySettings.vSyncCount = 0;
            Application.targetFrameRate = Opzioni.Ha("foto") ? Opzioni.Numero("tetto", pc ? -1 : 120) : fps;
            tubo.renderScale = Nitida;
            tubo.msaaSampleCount = Tra(nitidezza, 1, 2, 2, pc ? 4 : 2);
            tubo.mainLightShadowmapResolution = Tra(ombre, 1024, 1024, 2048, 4096);
            p.cielo.ombre = ombre;
            p.cielo.maxLampade = Tra(luci, 0, 8, 16, 32);
            p.cielo.maxVive = Tra(luci, 1, 3, 6, 14);
            p.vita.fari = fari;
            p.effetti.quantita = Tra(fumo, 0, .4f, .7f, 1);
            p.folla.dettaglio = Tra(dettagli, .5f, .55f, .8f, 1.15f);
            p.folla.ombraMinima = Tra(ombre, 1, .02f, .01f, .005f);
            Catalogo.Unico.nuvole.SetFloat("_Passi", Tra(nuvole, 3, 3, 5, 9));
            if (p.volume.profile.TryGet<Bloom>(out var b))
            {
                b.active = bagliori != Grado.Spento;
                b.highQualityFiltering.Override(bagliori == Grado.Alto);
                b.downscale.Override(bagliori == Grado.Alto ? BloomDownscaleMode.Half : BloomDownscaleMode.Quarter);
                b.maxIterations.Override(Tra(bagliori, 2, 3, 4, 6));
            }
        }

        float attesa = 8, media, lento = -1, dimentica, memoria = 15, salita;
        /// <summary>In automatico, quando il gioco rallenta si semplificano i modelli a partire dai bordi dello schermo, e quando c'è margine tornano ricchi.
        /// La risoluzione resta sempre piena.</summary>
        public void Adatta(float dt, Folla folla)
        {
            if (Opzioni.Ha("alleggerito")) { folla.alleggerito = Opzioni.Numero("alleggerito", 0) / 100f; return; }
            if (tutto != Insieme.Automatica) { folla.alleggerito = 0; return; }
            attesa -= dt;
            salita += dt;
            // Un intoppo isolato, come un caricamento, non dice niente su quanto regge il telefono.
            if (dt > .08f) return;
            media = media <= 0 ? dt : Mathf.Lerp(media, dt, .05f);
            // Dopo un po' si riprova, un gradino per volta: il telefono può essersi raffreddato, o la scena essere più leggera.
            if ((dimentica -= dt) <= 0 && lento >= 0) (lento, dimentica) = (lento - .1f, 15);
            if (attesa > 0) return;
            float peso = media * fps, ora = folla.alleggerito;
            if (peso > 1.05f)
            {
                attesa = 1;
                // Se è appena tornata ricca e ci ricasca, la prossima volta aspetta di più.
                memoria = salita < 10 ? Mathf.Min(240, memoria * 2) : 15;
                (lento, dimentica, salita) = (Mathf.Max(lento, ora), memoria, 10);
                folla.alleggerito = Mathf.Min(1, ora + (peso > 1.2f ? .2f : .1f));
            }
            else if (peso < 1.02f && ora > 0 && ora - .1f > lento + .01f) (folla.alleggerito, attesa, salita) = (Mathf.Max(0, ora - .1f), 4, 0);
        }
    }
}
