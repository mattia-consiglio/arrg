using System;
using System.Collections.Generic;

namespace Arrg.Gioco
{
    /// <summary>
    /// Somma le voci del gioco in un solo suono stereo. Lo fa il gioco e non Unity: Unity tiene l'uscita aperta anche quando è tutto muto, e se la chiude non sa più riaprirla.
    /// Chi gioca cambia le voci, chi suona (`Uscita`) chiede il pezzo successivo: per questo ogni passaggio sta nel `lock`.
    /// </summary>
    public sealed class Orchestra
    {
        public const int Ritmo = 48000;
        /// <summary>Un campione registrato: dove comincia nel nastro comune e quanto dura.</summary>
        public sealed class Nastro { public string nome; public int da, quanti; public double Durata => quanti / (double)Ritmo; }

        public sealed class Voce
        {
            public Nastro nastro;
            /// <summary>Forza, lato (-1 sinistra, 1 destra) e velocità: 1 è come è stata registrata.</summary>
            public float forza, lato, passo = 1;
            public bool gira;
            internal double posto;
            internal long parte, ferma;
            internal float sinistra, destra;
            internal bool viva, nuova;
            public bool Suona => viva;
        }

        short[] nastri;
        readonly List<Voce> voci = new List<Voce>();
        long battuti;
        float[] registro;
        int scritti;
        float livello;

        /// <summary>I secondi suonati finora: si fermano quando l'uscita è chiusa, così tutto riprende da dove era rimasto.</summary>
        public double Ora { get { lock (voci) return battuti / (double)Ritmo; } }

        public Voce Nuova() { var v = new Voce(); lock (voci) voci.Add(v); return v; }
        public void Carica(short[] tutti) { lock (voci) nastri = tutti; }

        /// <summary>Fa partire una voce, subito o a un momento preciso. `fine`: quando tagliarla.</summary>
        public void Parti(Voce v, Nastro n, double? quando = null, double? fine = null)
        {
            lock (voci)
            {
                (v.nastro, v.posto, v.viva, v.nuova) = (n, 0, true, true);
                v.parte = quando == null ? battuti : (long)Math.Round(quando.Value * Ritmo);
                v.ferma = fine == null ? long.MaxValue : (long)Math.Round(fine.Value * Ritmo);
            }
        }
        public void Taglia(Voce v, double quando) { lock (voci) v.ferma = (long)Math.Round(quando * Ritmo); }
        public void Zitta(Voce v) { lock (voci) v.viva = false; }

        /// <summary>Riempie `d` (sinistra, destra, sinistra…) con il pezzo successivo.</summary>
        public void Avanti(float[] d)
        {
            lock (voci)
            {
                Array.Clear(d, 0, d.Length);
                var quanti = d.Length / 2;
                if (nastri != null) foreach (var v in voci) if (v.viva) Somma(v, d, quanti);
                battuti += quanti;
                Stringi(d);
                if (registro != null && scritti < registro.Length) { var n = Math.Min(d.Length, registro.Length - scritti); Array.Copy(d, 0, registro, scritti, n); scritti += n; }
            }
        }

        void Somma(Voce v, float[] d, int quanti)
        {
            // Lo spostamento di lato tiene la stessa potenza: al centro ogni lato prende 0,707.
            var angolo = (Math.Max(-1, Math.Min(1, v.lato)) + 1) * Math.PI / 4;
            float s1 = (float)Math.Cos(angolo) * v.forza, d1 = (float)Math.Sin(angolo) * v.forza;
            if (v.nuova) { v.sinistra = s1; v.destra = d1; v.nuova = false; }
            // La forza cambia poco alla volta dentro il pezzo: a scatti si sentirebbe un ronzio.
            float ps = (s1 - v.sinistra) / quanti, pd = (d1 - v.destra) / quanti;
            var n = v.nastro;
            for (var i = (int)Math.Max(0, Math.Min(quanti, v.parte - battuti)); i < quanti; i++)
            {
                if (battuti + i >= v.ferma) { v.viva = false; break; }
                var k = (int)v.posto;
                if (k >= n.quanti) { if (!v.gira) { v.viva = false; break; } v.posto -= n.quanti; k = (int)v.posto; }
                float x = nastri[n.da + k];
                var resto = (float)(v.posto - k);
                if (resto > 0) { var dopo = k + 1 < n.quanti ? nastri[n.da + k + 1] : v.gira ? nastri[n.da] : 0; x += (dopo - x) * resto; }
                x /= 32768;
                d[2 * i] += x * (v.sinistra + ps * i);
                d[2 * i + 1] += x * (v.destra + pd * i);
                v.posto += v.passo;
            }
            (v.sinistra, v.destra) = (s1, d1);
        }

        /// <summary>Tiene a bada le bordate: oltre una certa forza stringe, e le punte che scappano si arrotondano invece di gracchiare.</summary>
        void Stringi(float[] d)
        {
            const int pezzo = 32;
            float sale = 1 - (float)Math.Exp(-pezzo / 2 / (Ritmo * .004)), scende = 1 - (float)Math.Exp(-pezzo / 2 / (Ritmo * .2));
            for (var i = 0; i < d.Length; i += pezzo)
            {
                var fine = Math.Min(d.Length, i + pezzo);
                var punta = 0f;
                // I file sono registrati a un quarto della forza, per non tagliare le punte.
                for (var k = i; k < fine; k++) { d[k] *= 4 * 1.9f; punta = Math.Max(punta, Math.Abs(d[k])); }
                livello += (punta - livello) * (punta > livello ? sale : scende);
                var guadagno = .5f * 1.207f;
                if (livello > .2f)
                {
                    var oltre = 20 * (float)Math.Log10(livello) + 14;
                    var via = oltre < 30 ? oltre * oltre / 60 : oltre - 15;
                    guadagno *= (float)Math.Pow(10, -via * .8333f / 20);
                }
                for (var k = i; k < fine; k++)
                {
                    var x = d[k] * guadagno;
                    var forte = Math.Abs(x);
                    d[k] = forte < .6f ? x : Math.Sign(x) * (.6f + .36f * (float)Math.Tanh((forte - .6f) / .36f));
                }
            }
        }

        // --- Prove ---

        public void Registra(int secondi) { lock (voci) registro = new float[Ritmo * 2 * secondi]; }
        /// <summary>Per le prove: ciò che si sarebbe sentito, come file.</summary>
        public void Salva(string dove)
        {
            if (registro == null) return;
            using var f = new System.IO.BinaryWriter(System.IO.File.Create(dove));
            void S(string s) => f.Write(System.Text.Encoding.ASCII.GetBytes(s));
            S("RIFF"); f.Write(36 + scritti * 2); S("WAVEfmt "); f.Write(16); f.Write((short)1); f.Write((short)2); f.Write(Ritmo); f.Write(Ritmo * 4); f.Write((short)4); f.Write((short)16); S("data"); f.Write(scritti * 2);
            for (var i = 0; i < scritti; i++) f.Write((short)(Math.Max(-1, Math.Min(1, registro[i])) * 32767));
        }
    }
}
