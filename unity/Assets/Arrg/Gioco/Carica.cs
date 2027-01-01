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
        static readonly Color Fondo = Di(0x0c2733), Carta = Di(0xf6e6c2), Rosso = Di(0xd8452f), Spento = new Color(.96f, .9f, .76f, .22f);
        static Color Di(int c) => new Color((c >> 16) / 255f, (c >> 8 & 255) / 255f, (c & 255) / 255f);

        Copertina copertina;
        Partita partita;
        float vero, mostrato, velo = 1;
        string passo = "Apro la stiva";
        GUIStyle nome, scritta;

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

        void OnDestroy() => Copre = false;

        void OnGUI()
        {
            if (Event.current.type != EventType.Repaint) return;
            GUI.depth = -100;
            // La linea insegue il lavoro fatto senza scatti, e non torna mai indietro.
            mostrato = Mathf.Max(mostrato, Mathf.MoveTowards(mostrato, vero, Time.unscaledDeltaTime * Mathf.Max(.5f, (vero - mostrato) * 5)));
            float w = Screen.width, h = Screen.height, lato = Mathf.Min(w, h), chiaro = Mathf.Clamp01(velo);
            // Sul telefono questi disegni passano ancora dalla conversione dello schermo: senza questo il blu scuro diventa celeste.
            Color Con(Color c) { if (Application.platform == RuntimePlatform.Android) { var a = c.a; c = c.linear; c.a = a; } c.a *= chiaro; return c; }
            void Rettangolo(Rect r, Color c, float tondo = 0) => GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, Con(c), 0, tondo);
            Rettangolo(new Rect(0, 0, w, h), Fondo);
            if (nome == null)
            {
                nome = new GUIStyle { alignment = TextAnchor.MiddleCenter, font = copertina ? copertina.carattere : null };
                scritta = new GUIStyle(nome);
            }
            (nome.fontSize, scritta.fontSize) = ((int)(lato * .1f), (int)(lato * .034f));
            float figura = lato * .42f, alto = figura + lato * .34f, y = (h - alto) / 2, mezzo = w / 2;
            if (copertina && copertina.figura) GUI.DrawTexture(new Rect(mezzo - figura / 2, y, figura, figura), copertina.figura, ScaleMode.ScaleAndCrop, true, 0, Con(Color.white), 0, figura * .12f);
            y += figura + lato * .02f;
            nome.normal.textColor = Con(Carta);
            GUI.Label(new Rect(0, y, w, lato * .13f), "Arrg", nome);
            y += lato * .18f;
            // La rotta della mappa: i tratti già percorsi sono rossi, la croce è l'arrivo.
            const int Tratti = 18;
            float lungo = Mathf.Min(w * .72f, lato * .8f), da = mezzo - lungo / 2, uno = lungo / (Tratti + 1.5f), grosso = Mathf.Max(3, lato * .011f);
            for (var i = 0; i < Tratti; i++)
            {
                var r = new Rect(da + i * uno, y - grosso / 2, uno * .62f, grosso);
                Rettangolo(r, Spento, grosso / 2);
                var pieno = Mathf.Clamp01(mostrato * Tratti - i);
                if (pieno > 0) { r.width *= pieno; Rettangolo(r, Rosso, grosso / 2); }
            }
            var croce = new Vector2(da + lungo - uno * .5f, y);
            var prima = GUI.matrix;
            foreach (var giro in new[] { 45f, -45f })
            {
                GUIUtility.RotateAroundPivot(giro, croce);
                Rettangolo(new Rect(croce.x - grosso * 2.4f, croce.y - grosso * .6f, grosso * 4.8f, grosso * 1.2f), mostrato > .995f ? Rosso : Color.Lerp(Spento, Rosso, .35f), grosso * .4f);
                GUI.matrix = prima;
            }
            y += lato * .035f;
            scritta.normal.textColor = Con(new Color(Carta.r, Carta.g, Carta.b, .85f));
            GUI.Label(new Rect(0, y, w, lato * .07f), $"{passo}  {Mathf.RoundToInt(mostrato * 100)}%", scritta);
            // La versione sta in basso, sopra la striscia che sul telefono serve ai gesti del sistema.
            scritta.normal.textColor = Con(new Color(Carta.r, Carta.g, Carta.b, .55f));
            GUI.Label(new Rect(0, h - Screen.safeArea.yMin - lato * .135f, w, lato * .07f), "Versione " + Application.version, scritta);
        }
    }
}
