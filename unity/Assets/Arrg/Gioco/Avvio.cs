using System;
using System.Diagnostics;
using System.Text;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Quanto dura l'avvio, passo per passo: si scrive nel registro, così si vede che cosa lo rallenta.</summary>
    public static class Avvio
    {
        static readonly StringBuilder tempi = new StringBuilder();
        static double ultimo = -1;
        static bool finito;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Primo() { ultimo = -1; finito = false; tempi.Clear(); Segna("motore"); }
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        static void Scena()
        {
            Segna("prima della scena");
            // "-passi 1": anche quando comincia e finisce ogni disegno.
            if (!Opzioni.Ha("passi")) return;
            UnityEngine.Rendering.RenderPipelineManager.beginContextRendering += (c, l) => Segna("disegna");
            UnityEngine.Rendering.RenderPipelineManager.endContextRendering += (c, l) => Segna("fine disegno");
        }

        static double DaQuandoEsiste()
        {
            try { using (var p = Process.GetCurrentProcess()) return (DateTime.Now - p.StartTime).TotalSeconds; }
            catch (Exception) { return Time.realtimeSinceStartupAsDouble; }
        }

        public static void Segna(string passo)
        {
            if (finito) return;
            var ora = Time.realtimeSinceStartupAsDouble;
            tempi.Append(ultimo < 0 ? $"processo {DaQuandoEsiste():0.00} s, {passo} {ora:0.00}" : $"; {passo} +{ora - ultimo:0.00}");
            ultimo = ora;
        }

        public static void Finito(string passo)
        {
            if (finito) return;
            Segna(passo);
            finito = true;
            if (Opzioni.Ha("esci")) { UnityEngine.Profiling.Profiler.enabled = false; Application.Quit(); }
            UnityEngine.Debug.Log($"avvio: {tempi}; in tutto {ultimo:0.00} s, dal lancio {DaQuandoEsiste():0.00}");
        }
    }
}
