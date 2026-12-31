using System;
using System.Collections.Generic;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// La qualità automatica: una scala di gradini, dal più ricco al più leggero, che abbassa per primo ciò che si nota meno.
    /// Non scende mai sotto il minimo scelto da chi gioca. Tiene d'occhio anche il calore e la batteria.
    /// </summary>
    public sealed class Regolatore
    {
        struct Gradino { public Scelte voci; public float modelli, punti; }

        const string Dove = "batteria";
        readonly List<Gradino> scala = new List<Gradino>();
        readonly FrameTiming[] tempi = new FrameTiming[1];
        public readonly Battery batteria;
        Tuner tuner;
        string fatta;
        float guarda;
        public float Calore { get; private set; }
        /// <summary>A che gradino è e quanti sono, per i numeri di chi prova.</summary>
        public string Stato => tuner == null ? "" : $"gradino {tuner.rung} di {scala.Count - 1}, calore {Calore:0.00}";
        public Battery.Hint Suggerimento { get; private set; }

        public Regolatore()
        {
            try { batteria = JsonUtility.FromJson<Battery>(PlayerPrefs.GetString(Dove, "")); } catch (ArgumentException) { }
            if (batteria?.pace?.Length != 2 || batteria.seen?.Length != 2) batteria = new Battery();
        }

        /// <summary>Dal più ricco al più leggero, fin dove permettono i minimi.</summary>
        void Costruisci(Scelte s)
        {
            scala.Clear();
            var v = s.Copia();
            v.Tutte(Insieme.Alta);
            float modelli = 0, punti = 1;
            void Metti() => scala.Add(new Gradino { voci = v.Copia(), modelli = modelli, punti = punti });
            void Scendi(Action cambia) { cambia(); Metti(); }
            Metti();
            if (s.minimo <= Grado.Medio)
            {
                // Prima la nebbia lontana e le ombre fini, poi i modelli ai bordi, per ultime le luci.
                Scendi(() => v.nuvole = Grado.Medio);
                Scendi(() => v.ombre = Grado.Medio);
                Scendi(() => (v.fumo, v.bagliori) = (Grado.Medio, Grado.Medio));
                Scendi(() => v.mare = Grado.Medio);
                Scendi(() => v.dettagli = Grado.Medio);
                Scendi(() => (v.luci, v.fari) = (Grado.Medio, Grado.Medio));
                Media = scala.Count - 1;
            }
            if (s.minimo <= Grado.Basso)
            {
                Scendi(() => modelli = .2f);
                Scendi(() => modelli = .4f);
                Scendi(() => (v.nuvole, v.fumo) = (Grado.Basso, Grado.Basso));
                Scendi(() => v.ombre = Grado.Basso);
                Scendi(() => v.dettagli = Grado.Basso);
                Scendi(() => (v.bagliori, v.luci, v.fari) = (Grado.Basso, Grado.Basso, Grado.Basso));
            }
            if (s.minimo == Grado.Spento)
            {
                Scendi(() => modelli = .6f);
                Scendi(() => modelli = .8f);
                Scendi(() => modelli = 1);
            }
            // I punti dello schermo per ultimi, a passi piccoli, e solo se chi gioca lo permette.
            for (var p = 95; p >= s.puntiMinimi; p -= 5) { var quanti = p / 100f; Scendi(() => punti = quanti); }
        }
        int Media;

        /// <summary>Le scelte sono cambiate, o la partita comincia: si rimette tutto in opera.</summary>
        public void Prepara(Scelte s, Partita p)
        {
            if (s.tutto != Insieme.Automatica) { (tuner, fatta) = (null, null); p.folla.Alleggerito = 0; s.Metti(p, 0, s.Ritmo); return; }
            var questa = $"{s.risparmio} {s.Ritmo} {s.minimo} {s.puntiMinimi}";
            // Cambiare il volume non deve far ricominciare la ricerca.
            if (questa != fatta)
            {
                Media = 0;
                if (Opzioni.Ha("punti")) s.puntiMinimi = (int)Opzioni.Numero("punti", 100);
                Costruisci(s);
                fatta = questa;
                tuner = new Tuner(Opzioni.Ha("gradino") ? Mathf.Clamp((int)Opzioni.Numero("gradino", 0), 0, scala.Count - 1) : s.risparmio ? scala.Count - 1 : Application.isMobilePlatform ? Media : 0, scala.Count - 1);
            }
            Metti(s, p);
        }

        void Metti(Scelte s, Partita p)
        {
            var g = scala[tuner.rung];
            var v = g.voci.Copia();
            // Il resto delle impostazioni è quello di adesso, non di quando la scala è stata costruita.
            (v.musica, v.suoni, v.musicaAccesa, v.suoniAccesi, v.centra) = (s.musica, s.suoni, s.musicaAccesa, s.suoniAccesi, s.centra);
            p.folla.Alleggerito = g.modelli;
            v.Metti(p, g.punti, s.Ritmo);
        }

        public void Avanza(float dt, Scelte s, Partita p)
        {
            if ((guarda -= dt) <= 0) { guarda = 10; Calore = Caldo(); }
            Carica(dt, s);
            if (Opzioni.Ha("alleggerito")) { p.folla.Alleggerito = Opzioni.Numero("alleggerito", 0) / 100f; return; }
            // Il risparmio resta sul gradino più leggero: risalire consumerebbe.
            if (tuner == null || s.risparmio || p.ferma || Opzioni.Ha("foto")) return;
            FrameTimingManager.CaptureFrameTimings();
            var lavoro = 0.0;
            if (FrameTimingManager.GetLatestTimings(1, tempi) > 0 && tempi[0].gpuFrameTime > 0)
                lavoro = Math.Max(tempi[0].gpuFrameTime, Math.Max(tempi[0].cpuMainThreadFrameTime - tempi[0].cpuMainThreadPresentWaitTime, tempi[0].cpuRenderThreadFrameTime)) / 1000;
            if (tuner.Frame(dt, s.Ritmo, lavoro, Calore)) Metti(s, p);
        }

        void Carica(float dt, Scelte s)
        {
            var finta = Opzioni.Ha("carica");
            var quanta = finta ? Opzioni.Numero("carica", 50) / 100f : SystemInfo.batteryLevel;
            if (!finta && !Application.isMobilePlatform) return;
            // Un'assenza lunga non è gioco.
            if (dt > 5) batteria.Break();
            else if (batteria.Tick(dt, quanta, finta ? Opzioni.Ha("spina") : SystemInfo.batteryStatus is BatteryStatus.Charging or BatteryStatus.Full or BatteryStatus.NotCharging, s.InRisparmio)) Ricorda();
            Suggerimento = batteria.Advice(s.InRisparmio, s.primaDelRisparmio != "");
        }

        /// <summary>Il suggerimento ha avuto risposta: non si ripete fino alla prossima scarica o ricarica.</summary>
        public void Detto()
        {
            if (Suggerimento == Battery.Hint.Save) batteria.toldSave = true;
            if (Suggerimento == Battery.Hint.Restore) batteria.toldRestore = true;
            Suggerimento = Battery.Hint.None;
            Ricorda();
        }

        void Ricorda() { if (!Opzioni.Ha("carica")) PlayerPrefs.SetString(Dove, JsonUtility.ToJson(batteria)); }

        /// <summary>Quanto manca a rallentare per il caldo, previsto fra dieci secondi: 1 rallenta, 0 se il sistema non lo dice.</summary>
        static float Caldo()
        {
            if (Opzioni.Ha("calore")) return Opzioni.Numero("calore", 0) / 100f;
#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                using var giocatore = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
                using var attivita = giocatore.GetStatic<AndroidJavaObject>("currentActivity");
                using var energia = attivita.Call<AndroidJavaObject>("getSystemService", "power");
                var stato = energia.Call<int>("getCurrentThermalStatus");
                var margine = energia.Call<float>("getThermalHeadroom", 10);
                if (float.IsNaN(margine) || margine < 0) margine = 0;
                // Dallo stato "severo" in su il telefono sta già rallentando, qualunque cosa dica il margine.
                return stato >= 3 ? Mathf.Max(1, margine) : margine;
            }
            // I telefoni con Android vecchio non hanno queste misure.
            catch (AndroidJavaException) { return 0; }
#else
            return 0;
#endif
        }
    }
}
