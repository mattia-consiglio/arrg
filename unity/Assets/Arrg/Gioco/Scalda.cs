using System.IO;
using UnityEngine;
using UnityEngine.Rendering;

namespace Arrg.Gioco
{
    /// <summary>
    /// La scheda video prepara ogni modo di disegnare la prima volta che serve, e il primo fotogramma ne chiede a decine insieme.
    /// Qui c'è l'elenco di quelli che servono all'avvio, raccolto da una partita vera: si preparano da subito, mentre si leggono i modelli.
    /// </summary>
    public static class Scalda
    {
        static GraphicsStateCollection elenco, traccia;

        public static void Comincia()
        {
            if (Opzioni.Ha("traccia")) { traccia = new GraphicsStateCollection(); traccia.BeginTrace(); return; }
            if (Opzioni.Ha("freddo")) return;
            elenco = Resources.Load<GraphicsStateCollection>("Disegni_" + Application.platform);
            if (elenco) elenco.WarmUp();
        }

        /// <summary>"-traccia 1": scrive l'elenco accanto ai salvataggi. Poi va messo in Generati/Resources con il nome della piattaforma.</summary>
        public static void Scrivi()
        {
            if (traccia == null) return;
            traccia.EndTrace();
            var file = Path.Combine(Application.persistentDataPath, "Disegni_" + Application.platform + ".graphicsstate");
            Debug.Log($"traccia: {traccia.SaveToFile(file)}, {traccia.totalGraphicsStateCount} modi di disegnare, {traccia.variantCount} varianti");
            traccia = null;
        }

        public static string Stato => elenco ? $"pronti {elenco.completedWarmupCount} di {elenco.totalGraphicsStateCount}" : "nessun elenco";
    }
}
