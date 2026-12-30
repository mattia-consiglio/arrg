using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Arrg.Gioco
{
    /// <summary>In alto: motore, versione e fotogrammi al secondo. C'è finché il gioco è in prova.</summary>
    public sealed class Etichetta : MonoBehaviour
    {
        public Partita partita;
        string scritta = "";
        GUIStyle stile;
        float tempo;
        int quanti;
        readonly FrameTiming[] tempi = new FrameTiming[1];

        void Update()
        {
            tempo += Time.unscaledDeltaTime;
            quanti++;
            FrameTimingManager.CaptureFrameTimings();
            if (tempo < .5f) return;
            FrameTimingManager.GetLatestTimings(1, tempi);
            var tubo = (UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline;
            scritta = $"Unity {Application.version}  {quanti / tempo:0} fps\nscheda {tempi[0].gpuFrameTime:0.0} ms  processore {tempi[0].cpuMainThreadFrameTime:0.0} ms  {Screen.width}x{Screen.height}" + (tubo.renderScale < 1 ? $" al {tubo.renderScale * 100:0}%" : "") + (partita.folla.alleggerito > 0 ? $"  alleggerito {partita.folla.alleggerito * 100:0}%" : "")
                + $"\n{partita.folla.Copie} cose  {partita.folla.Triangoli / 1000} mila triangoli";
            (tempo, quanti) = (0, 0);
        }

        void OnGUI()
        {
            if (Event.current.type != EventType.Repaint) return;
            stile ??= new GUIStyle { fontStyle = FontStyle.Bold, normal = { textColor = new Color(1, 1, 1, .9f) } };
            stile.fontSize = Mathf.Max(12, Mathf.Min(Screen.width, Screen.height) / 58);
            var area = Screen.safeArea;
            var testo = new GUIContent(scritta);
            var grande = stile.CalcSize(testo);
            // In orizzontale al centro ci sono la missione e il forziere: sta accanto ai pulsanti di destra.
            var x = area.width > area.height ? area.xMax - grande.x - area.height * .15f : area.x + area.width / 2 - grande.x / 2;
            var y = Screen.height - area.yMax + 4;
            var colore = GUI.color;
            GUI.color = new Color(0, 0, 0, .4f);
            GUI.DrawTexture(new Rect(x - 8, y - 2, grande.x + 16, grande.y + 4), Texture2D.whiteTexture);
            GUI.color = colore;
            stile.Draw(new Rect(x, y, grande.x, grande.y), testo, false, false, false, false);
        }
    }
}
