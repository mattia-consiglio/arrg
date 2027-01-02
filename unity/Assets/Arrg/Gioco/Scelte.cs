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
        /// <summary>Le prove hanno le loro: quelle del giocatore non si toccano.</summary>
        static readonly string Dove = Opzioni.DiProva ? "scelte-prova" : "scelte";
        public Insieme tutto = Insieme.Automatica;
        public Grado ombre = Grado.Medio, luci = Grado.Medio, bagliori = Grado.Medio, nuvole = Grado.Medio, dettagli = Grado.Medio, nitidezza = Grado.Alto, fari = Grado.Medio, fumo = Grado.Medio, mare = Grado.Medio;
        public int fps = 60;
        /// <summary>Con la qualità automatica: consumare il meno possibile invece di tenere i fotogrammi scelti.</summary>
        public bool risparmio;
        /// <summary>Sotto questi dettagli l'automatica non scende; Spento: libera di scendere fino in fondo.</summary>
        public Grado minimo = Grado.Spento;
        /// <summary>E sotto questa parte dei punti dello schermo, in centesimi. Di partenza restano tutti.</summary>
        public int puntiMinimi = 100;
        /// <summary>Le scelte di prima, se il risparmio è stato acceso accettando il suggerimento.</summary>
        public string primaDelRisparmio = "";
        public float musica = .5f, suoni = .7f;
        public bool musicaAccesa = true, suoniAccesi = true, centra = true, danni = true, feste = true;
        /// <summary>I numeri per chi prova il gioco: di partenza non si vedono.</summary>
        public bool prestazioni;
        /// <summary>Il pulsante del debug si vede solo dopo averlo sbloccato.</summary>
        public bool debug;
        /// <summary>Solo sul computer: in finestra o a schermo intero, la risoluzione scelta (0: il 2K, o la più grande) e l'ultima misura della finestra.</summary>
        public bool finestra;
        public int largo, alto, finestraLarga = 1600, finestraAlta = 900;

        public static Scelte Leggi()
        {
            var s = new Scelte();
            if (!Application.isMobilePlatform) { s.fps = 120; s.Voci(Grado.Alto); }
            // Le voci nuove, che in un salvataggio vecchio non ci sono, restano come qui sopra.
            var salvate = PlayerPrefs.GetString(Dove, "");
            if (salvate.Length > 0) try { JsonUtility.FromJsonOverwrite(salvate, s); } catch (ArgumentException e) { Debug.LogWarning("Impostazioni illeggibili: " + e.Message); }
            // "-spento 1": per provare l'avvio di chi aveva già spento tutto.
            if (Opzioni.Ha("spento")) s.musicaAccesa = s.suoniAccesi = false;
            s.Tutte(Enum.TryParse<Insieme>(Opzioni.Testo("qualita"), true, out var q) ? q : s.tutto);
            if (Opzioni.Ha("risparmio")) { s.Tutte(Insieme.Automatica); (s.risparmio, s.fpsRisparmio) = (true, (int)Opzioni.Numero("risparmio", 0)); }
            return s;
        }
        public Scelte Copia() => JsonUtility.FromJson<Scelte>(JsonUtility.ToJson(this));
        /// <summary>Com'è regolata la grafica, in due parole o voce per voce.</summary>
        public string InBreve()
        {
            if (InRisparmio) return "risparmio batteria";
            if (tutto != Insieme.Miei) return tutto.ToString().ToLower();
            return string.Join(", ", Array.ConvertAll(Giro.Voci, v => $"{v.nome.ToLower()} {v.leggi(this).ToString().ToLower()}")) + (nitidezza == Grado.Alto ? "" : $", nitidezza {nitidezza.ToString().ToLower()}");
        }
        public void Salva() { if (!Opzioni.Ha("copione") && !Opzioni.Ha("giro") && !Opzioni.Ha("ritmo") && !Opzioni.Ha("risparmio") && !Opzioni.Ha("foto") && !Opzioni.Ha("provadebug")) { PlayerPrefs.SetString(Dove, JsonUtility.ToJson(this)); PlayerPrefs.Save(); } }

        void Voci(Grado l) => ombre = luci = bagliori = nuvole = dettagli = nitidezza = fari = fumo = mare = l;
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

        public bool InRisparmio => tutto == Insieme.Automatica && risparmio;
        /// <summary>Quanti fotogrammi col risparmio, da provare nel debug; 0 per quelli adatti allo schermo. Contano solo i divisori dello schermo: a 120, chiederne 45 ne mostra 40 e chiederne 50 ne mostra 60.</summary>
        public int fpsRisparmio;
        /// <summary>I fotogrammi al secondo da tenere. Col risparmio 40, che uno schermo da 120 mostra a ritmo regolare; 30 se lo schermo si ferma a 60.</summary>
        public int Ritmo => !InRisparmio ? fps : fpsRisparmio > 0 ? fpsRisparmio : Screen.currentResolution.refreshRateRatio.value > 100 ? 40 : 30;

        /// <summary>Accende il risparmio accettando il suggerimento: si ricorda com'era prima.</summary>
        public void Risparmia()
        {
            primaDelRisparmio = "";
            primaDelRisparmio = JsonUtility.ToJson(this);
            Tutte(Insieme.Automatica);
            risparmio = true;
        }
        /// <summary>Rimette la grafica com'era prima del suggerimento; suoni e resto, cambiati intanto, non si toccano.</summary>
        public void Ripristina()
        {
            var p = JsonUtility.FromJson<Scelte>(primaDelRisparmio);
            (tutto, ombre, luci, bagliori, nuvole, dettagli, nitidezza, fari, fumo, mare) = (p.tutto, p.ombre, p.luci, p.bagliori, p.nuvole, p.dettagli, p.nitidezza, p.fari, p.fumo, p.mare);
            (fps, risparmio, minimo, puntiMinimi, primaDelRisparmio) = (p.fps, p.risparmio, p.minimo, p.puntiMinimi, "");
        }

        static T Tra<T>(Grado l, T spento, T basso, T medio, T alto) => l == Grado.Spento ? spento : l == Grado.Basso ? basso : l == Grado.Medio ? medio : alto;
        public float Nitida => Tra(nitidezza, .6f, .65f, .82f, 1);

        public void Applica(Partita p)
        {
            p.regolatore.Prepara(this, p);
        }

        /// <summary>Mette in opera queste voci. `punti`: la parte di schermo da disegnare, o 0 per quella della nitidezza scelta; `ritmo`: i fotogrammi al secondo.</summary>
        public void Metti(Partita p, float punti, int ritmo)
        {
            p.suoni.Volumi(this);
            p.vista.centra = centra;
            var pc = !Application.isMobilePlatform;
            var tubo = (UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline;
            QualitySettings.vSyncCount = 0;
            Application.targetFrameRate = p.giro != null ? Giro.Limite : Opzioni.Ha("foto") ? Opzioni.Numero("tetto", pc ? -1 : 120) : ritmo;
            tubo.renderScale = punti > 0 ? punti : Nitida;
            // Sotto la misura piena l'immagine si ingrandisce ridisegnando i bordi, invece di sfocarla.
            tubo.upscalingFilter = tubo.renderScale < 1 ? UpscalingFilterSelection.FSR : UpscalingFilterSelection.Auto;
            // "-msaa", "-lucido" e "-morbide" servono a misurare quanto costa ognuna di queste tre cose.
            tubo.msaaSampleCount = Opzioni.Numero("msaa", Tra(nitidezza, 1, 2, 2, pc ? 4 : 2));
            Shader.SetKeyword(GlobalKeyword.Create("_LUCIDO"), Opzioni.Numero("lucido", pc || dettagli == Grado.Alto ? 1 : 0) > 0);
            p.cielo.Morbide = (SoftShadowQuality)Opzioni.Numero("morbide", pc ? 3 : 1); // sul telefono 2 costa 5 fotogrammi al secondo e 3 ne costa 9
            tubo.mainLightShadowmapResolution = Tra(ombre, 1024, 1024, 2048, 4096);
            p.cielo.ombre = ombre;
            // Sul telefono il motore accetta al massimo 32 luci insieme, fasci dei fari compresi: oltre, ne spegne alcune a caso.
            p.cielo.maxLampade = Tra(luci, 0, 8, 16, pc ? 32 : 17);
            p.cielo.maxVive = Tra(luci, 1, 3, 6, pc ? 14 : 13);
            p.vita.fari = fari;
            p.acqua.Ricca = mare == Grado.Alto && !Opzioni.Ha("marenormale");
            p.acqua.Media = mare == Grado.Medio || mare == Grado.Alto && !p.acqua.Ricca;
            p.effetti.quantita = Tra(fumo, 0, .4f, .7f, 1);
            p.folla.Dettaglio = Tra(dettagli, .5f, .55f, .8f, 1.15f);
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
    }
}
