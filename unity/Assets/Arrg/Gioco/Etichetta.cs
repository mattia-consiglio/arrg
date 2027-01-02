using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Arrg.Gioco
{
    /// <summary>Motore, versione e fotogrammi al secondo, per chi li accende nelle impostazioni. Sta sopra al resto e non sposta niente.</summary>
    public sealed class Etichetta : MonoBehaviour
    {
        public Partita partita;
        string scritta = "";
        GUIStyle stile;
        static readonly bool chiesta = Opzioni.Ha("prestazioni");
        bool Accesa => !nascosta && partita.giro == null && (chiesta || partita.scelte.debug && partita.scelte.prestazioni);
        /// <summary>Mentre si scatta una foto.</summary>
        public static bool nascosta;
        float tempo;
        int quanti;
        readonly FrameTiming[] tempi = new FrameTiming[1];

        void Update()
        {
            if (!Accesa) return;
            tempo += Time.unscaledDeltaTime;
            quanti++;
            FrameTimingManager.CaptureFrameTimings();
            if (tempo < .5f) return;
            FrameTimingManager.GetLatestTimings(1, tempi);
            var tubo = (UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline;
            scritta = (partita.regolatore.Stato is string g && g != "" ? g + "\n" : "") + $"Unity {Application.version}  {quanti / tempo:0} fps\nscheda {tempi[0].gpuFrameTime:0.0} ms  processore {tempi[0].cpuMainThreadFrameTime:0.0} ms  {Screen.width}x{Screen.height}" + (tubo.renderScale < 1 ? $" al {tubo.renderScale * 100:0}%" : "") + (partita.folla.alleggerito > 0 ? $"  alleggerito {partita.folla.alleggerito * 100:0}%" : "")
                + $"\n{partita.folla.Copie} oggetti  {partita.folla.Triangoli / 1000} mila triangoli\ndettaglio: {partita.folla.Usati[0]} ricchi, {partita.folla.Usati[1]} medi, {partita.folla.Usati[2]} semplici";
            (tempo, quanti) = (0, 0);
        }

        void OnGUI()
        {
            if (Event.current.type != EventType.Repaint || !Accesa) return;
            stile ??= new GUIStyle { fontStyle = FontStyle.Bold, normal = { textColor = new Color(1, 1, 1, .9f) } };
            stile.fontSize = Mathf.Max(12, Mathf.Min(Screen.width, Screen.height) / 58);
            var area = Screen.safeArea;
            var testo = new GUIContent(scritta);
            var grande = stile.CalcSize(testo);
            // Dove copre meno: in orizzontale accanto ai pulsanti di destra, in verticale a metà del bordo sinistro.
            // Con una scheda aperta, in verticale, nell'angolo in alto che la scheda lascia libero.
            var sdraiato = area.width > area.height;
            var scheda = !sdraiato && partita.sessione?.schedaAperta?.Invoke() == true;
            var x = scheda ? area.xMax - grande.x - 8 : sdraiato ? area.xMax - grande.x - area.height * .15f : area.x + 8;
            var y = Screen.height - area.yMax + (sdraiato || scheda ? 4 : area.height * .27f);
            var colore = GUI.color;
            GUI.color = new Color(0, 0, 0, .4f);
            GUI.DrawTexture(new Rect(x - 8, y - 2, grande.x + 16, grande.y + 4), Texture2D.whiteTexture);
            GUI.color = colore;
            stile.Draw(new Rect(x, y, grande.x, grande.y), testo, false, false, false, false);
        }
    }
}
