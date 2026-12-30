using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>"-ritmo 1": ogni cinque secondi scrive nel registro quanto sono regolari i fotogrammi, a quanto va lo schermo e che cosa fa la qualità automatica.</summary>
    public sealed class Ritmo : MonoBehaviour
    {
        public Partita partita;
        readonly List<float> durate = new List<float>();
        float passati;

        void Start() { if (Opzioni.Ha("scatta")) StartCoroutine(GetComponent<Schermo>().ScattaPerProva()); }

        void Update()
        {
            var dt = Time.unscaledDeltaTime * 1000;
            durate.Add(dt);
            if ((passati += dt) < 5000) return;
            var media = durate.Average();
            Debug.LogWarning($"ritmo: {1000 / media:0.0} fps, da {durate.Min():0.0} a {durate.Max():0.0} ms, fuori ritmo {100f * durate.Count(d => Mathf.Abs(d - media) > 3) / durate.Count:0}%, schermo {Screen.currentResolution.refreshRateRatio.value:0} Hz, {partita.regolatore.Stato}, batteria {SystemInfo.batteryLevel * 100:0}% {SystemInfo.batteryStatus}");
            durate.Clear();
            passati = 0;
        }
    }
}
