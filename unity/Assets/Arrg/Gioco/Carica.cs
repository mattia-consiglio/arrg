using System.Collections;
using System.Linq;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// La schermata di caricamento: compare al primo fotogramma, segue il lavoro vero e se ne va quando le isole attorno al giocatore ci sono.
    /// Finché copre, la partita sta ferma.
    /// </summary>
    public sealed class Carica : MonoBehaviour
    {
        /// <summary>La schermata copre ancora il gioco.</summary>
        public static bool Copre { get; private set; }

        const float FinoAlCatalogo = .35f, FinoAllaPartita = .45f, FinoAlleIsole = .95f, Sfuma = .35f, Pazienza = 60;
        static readonly Color Fondo = Di(0xdcc69a), Inchiostro = Di(0x4a2c17);
        static Color Di(int c) => new Color((c >> 16) / 255f, (c >> 8 & 255) / 255f, (c & 255) / 255f);

        Copertina copertina;
        Partita partita;
        float vero, mostrato, velo = 1;
        string passo = "Apro la stiva";
        GUIStyle scritta;
        Texture2D illustrazione;
        RottaAPenna rotta;
        bool era, eraAlta;
        Galleggia[] livelli = new Galleggia[0];
        float da0, moto, cambia;
        int frase = -1;

        /// <summary>Si leggono sotto la rotta mentre si aspetta. Ce n'è abbastanza per una ventina di secondi, poi si ricomincia.</summary>
        static readonly string[] Frasi =
        {
            "Conto i dobloni. Ne manca sempre uno",
            "Il pappagallo ripassa le parolacce",
            "Lucido i cannoni uno per uno",
            "Cerco il nord. Era qui un attimo fa",
            "Assaggio il rum, per sicurezza",
            "Convinco il mostro ad aspettare al largo",
            "Il nostromo ha perso di nuovo la mappa",
            "Gonfio le vele a pieni polmoni",
            "Tolgo la sabbia dagli stivali",
            "Chiedo ai gabbiani che tempo farà",
            "Metto le gallette al riparo dai topi",
            "Stringo i nodi. Quasi tutti",
            "Il cuoco giura che è davvero pollo",
            "Dipingo le onde, una alla volta",
        };

        IEnumerator Start()
        {
            Copre = true;
            // Qui non c'è un gioco da tenere fluido: la lettura può prendersi quasi tutto il tempo di ogni fotogramma.
            var (calma, fetta, memoria) = (Application.backgroundLoadingPriority, QualitySettings.asyncUploadTimeSlice, QualitySettings.asyncUploadBufferSize);
            (Application.backgroundLoadingPriority, QualitySettings.asyncUploadTimeSlice, QualitySettings.asyncUploadBufferSize) = (ThreadPriority.High, 33, Mathf.Max(memoria, 64));
            copertina = Resources.Load<Copertina>("Copertina");
            Scalda.Comincia();
            if (Opzioni.Testo("fotoavvio") is string dove) StartCoroutine(Scatta(dove));
            // I modelli si leggono da subito, mentre la schermata si mostra.
            var lettura = Catalogo.Letto ? null : Resources.LoadAsync<Catalogo>("Catalogo");
            yield return null;
            yield return null;
            Avvio.Segna("copertina");
            while (lettura != null && !lettura.isDone) { vero = lettura.progress * FinoAlCatalogo; yield return null; }
            if (Catalogo.Unico == null) { Debug.LogError("Manca il catalogo: lanciare Costruisci.Prepara"); Copre = false; Destroy(this); yield break; }
            (Application.backgroundLoadingPriority, QualitySettings.asyncUploadTimeSlice, QualitySettings.asyncUploadBufferSize) = (calma, fetta, memoria);
            Avvio.Segna("catalogo");
            (vero, passo) = (FinoAlCatalogo, "Preparo la nave");
            yield return null;
            partita = gameObject.AddComponent<Partita>();
            (vero, passo) = (FinoAllaPartita, "Disegno le isole");
            yield return null;
            var mare = partita.mari.mari.FirstOrDefault(m => m.lavori != null);
            for (var fino = Time.realtimeSinceStartup + Pazienza; mare != null && !mare.pronto && Time.realtimeSinceStartup < fino;)
            {
                vero = Mathf.Lerp(FinoAllaPartita, FinoAlleIsole, mare.Fatto);
                yield return null;
            }
            Avvio.Segna("isole");
            (vero, passo) = (1, "Si salpa");
            // I primi fotogrammi con le isole sono i più lenti: si fanno qui sotto.
            for (var i = 0; i < 4; i++) yield return null;
            Avvio.Segna(Scalda.Stato);
            Avvio.Finito("pronto");
            // La penna finisce la riga e riempie la croce: circa un secondo.
            for (var fino = Time.realtimeSinceStartup + 1.8f; rotta != null && !rotta.Finita && Time.realtimeSinceStartup < fino;) yield return null;
            Copre = false;
            if (Opzioni.Ha("traccia")) { yield return new WaitForSecondsRealtime(Opzioni.Numero("traccia", 20)); Scalda.Scrivi(); }
            for (; velo > 0; velo -= Mathf.Min(.05f, Time.unscaledDeltaTime) / Sfuma) yield return null;
            Destroy(this);
        }

        /// <summary>Per prova: una foto a ogni passo del caricamento.</summary>
        IEnumerator Scatta(string dove)
        {
            for (var i = 0; i < 40; i++)
            {
                yield return new WaitForEndOfFrame();
                ScreenCapture.CaptureScreenshot($"{dove}/a{i:00}.png");
                yield return new WaitForSecondsRealtime(.08f);
            }
        }

        void OnDestroy() { Copre = false; rotta?.Butta(); }

        void OnGUI()
        {
            if (Event.current.type != EventType.Repaint) return;
            GUI.depth = -100;
            // La linea insegue il lavoro fatto senza scatti, e non torna mai indietro.
            mostrato = Mathf.Max(mostrato, Mathf.MoveTowards(mostrato, vero, Mathf.Min(.05f, Time.unscaledDeltaTime) * Mathf.Max(vero >= 1 ? 1.2f : .5f, (vero - mostrato) * 5)));
            float w = Screen.width, h = Screen.height, lato = Mathf.Min(w, h), chiaro = Mathf.Clamp01(velo);
            // Sul telefono questi disegni passano ancora dalla conversione dello schermo: senza questo il blu scuro diventa celeste.
            Color Con(Color c) { if (Application.platform == RuntimePlatform.Android) { var a = c.a; c = c.linear; c.a = a; } c.a *= chiaro; return c; }
            void Rettangolo(Rect r, Color c, float tondo = 0) => GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, Con(c), 0, tondo);
            Rettangolo(new Rect(0, 0, w, h), Fondo);
            var verticale = h > w;
            var alta = !verticale && w < h * 2.1f;
            if (!illustrazione || verticale != era || alta != eraAlta) { eraAlta = alta; rotta?.Butta(); (illustrazione, era, livelli, rotta) = (Copertina.Illustrazione(verticale, alta), verticale, Galleggia.Leggi(verticale), RottaAPenna.Leggi(verticale)); }
            if (illustrazione) GUI.DrawTexture(new Rect(0, 0, w, h), illustrazione, ScaleMode.ScaleAndCrop, true, 0, Con(Color.white), 0, 0);
            // Figure e frasi partono ferme: si muovono solo se l'attesa si allunga, e un fotogramma lento non le fa saltare.
            var dt = Mathf.Min(Time.unscaledDeltaTime, .05f);
            da0 += dt;
            float grande = illustrazione ? Mathf.Max(w / illustrazione.width, h / illustrazione.height) : 1, lw = illustrazione ? illustrazione.width * grande : w, lh = illustrazione ? illustrazione.height * grande : h;
            // Figure e rotta hanno le misure dell'illustrazione senza la carta in più.
            if (alta && illustrazione) lh = lw * Copertina.AltaSuLarga;
            if (livelli.Length > 0)
            {
                if (da0 > .8f) moto += dt;
                foreach (var l in livelli) l.Disegna(new Rect((w - lw) / 2, (h - lh) / 2, lw, lh), moto, Mathf.SmoothStep(0, 1, moto / 2.5f), Con(Color.white));
            }
            if (frase < 0) frase = System.Environment.TickCount & 1023;
            var dice = Frasi[frase % Frasi.Length];
            cambia += dt;
            if (cambia > Mathf.Max(1.5f, .5f + dice.Length * .04f)) (cambia, dice) = (0, Frasi[++frase % Frasi.Length]);
            scritta ??= new GUIStyle { alignment = TextAnchor.MiddleCenter, font = copertina ? copertina.carattere : null };
            scritta.fontSize = (int)(lato * .036f);
            if (rotta != null) rotta.Disegna(new Rect((w - lw) / 2, (h - lh) / 2, lw, lh), w, h, mostrato, da0, dt, Con);
            // Le scritte stanno sotto la rotta, in una fascia che nelle illustrazioni è sola carta.
            var riga = lato * .058f;
            // In orizzontale c'è posto per una riga sola: a sinistra il lavoro, in mezzo la frase, a destra la versione.
            var su = verticale ? h * .9f : h - Screen.safeArea.yMin - riga * 1.05f;
            scritta.normal.textColor = Con(Inchiostro);
            if (!verticale) scritta.alignment = TextAnchor.MiddleLeft;
            GUI.Label(new Rect(verticale ? 0 : Screen.safeArea.xMin + lato * .03f, su, w, riga), $"{passo}  {Mathf.RoundToInt(mostrato * 100)}%", scritta);
            scritta.normal.textColor = Con(new Color(Inchiostro.r, Inchiostro.g, Inchiostro.b, .8f * Mathf.Clamp01(cambia / .2f)));
            scritta.alignment = TextAnchor.MiddleCenter;
            GUI.Label(new Rect(0, su + (verticale ? riga : 0), w, riga), dice, scritta);
            // La versione sta in basso, sopra la striscia che sul telefono serve ai gesti del sistema.
            scritta.normal.textColor = Con(new Color(Inchiostro.r, Inchiostro.g, Inchiostro.b, .7f));
            scritta.alignment = verticale ? TextAnchor.MiddleCenter : TextAnchor.MiddleRight;
            GUI.Label(new Rect(Screen.safeArea.xMin, h - Screen.safeArea.yMin - riga * (verticale ? 1.3f : 1.05f), Screen.safeArea.width - (verticale ? 0 : lato * .03f), riga), "Versione " + Application.version, scritta);
            scritta.alignment = TextAnchor.MiddleCenter;
        }
    }
}
