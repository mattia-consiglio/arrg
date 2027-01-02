using System;
using System.Collections;
using System.IO;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>"-sfarfalla cartella -modelli natura/abete1,...": a camera ferma misura quanto cambia la luce di un modello da un fotogramma all'altro, tutto acceso e poi senza ombre e senza vento.</summary>
    public sealed class ProvaSfarfallii : MonoBehaviour
    {
        const int Fotogrammi = 60, Lato = 420;
        public static bool senzaVento;
        public Partita partita;

        IEnumerator Start()
        {
            var dove = Opzioni.Testo("sfarfalla");
            Directory.CreateDirectory(dove);
            yield return new WaitForSecondsRealtime(4);
            var mio = GetComponent<Schermo>();
            mio.PremiPerProva("salpa");
            yield return null;
            partita.gioco.SetHour(Opzioni.Numero("ora", 12));
            partita.passoFisso = 1 / 60f; // tempo uguale a ogni prova
            foreach (var nome in (Opzioni.Testo("modelli") ?? "natura/abete1").Split(','))
                foreach (var come in new[] { "tutto", "senza ombre", "senza vento" })
                {
                    mio.Prova("modelli." + nome.Replace('/', '.'));
                    var ombre = partita.cielo.ombre;
                    if (come == "senza ombre") partita.cielo.ombre = Grado.Spento;
                    senzaVento = come == "senza vento";
                    for (var i = 0; i < 40; i++) yield return null;
                    var t = new Texture2D(Lato, Lato, TextureFormat.RGB24, false);
                    float[] prima = null;
                    double punti = 0, massimo = 0, media = 0, scarto = 0, scatti = 0;
                    for (var f = 0; f < Fotogrammi; f++)
                    {
                        yield return new WaitForEndOfFrame();
                        t.ReadPixels(new Rect((Screen.width - Lato) / 2, (Screen.height - Lato) / 2, Lato, Lato), 0, 0);
                        var c = t.GetPixels32();
                        var ora = new float[c.Length];
                        double somma = 0;
                        for (var i = 0; i < c.Length; i++) somma += ora[i] = c[i].r * .3f + c[i].g * .59f + c[i].b * .11f;
                        somma /= c.Length;
                        if (prima != null)
                        {
                            double d = 0; var forti = 0;
                            for (var i = 0; i < c.Length; i++) { var e = Math.Abs(ora[i] - prima[i]); d += e; if (e > 25) forti++; }
                            punti += d / c.Length; scatti += forti * 100.0 / c.Length;
                            scarto += Math.Abs(somma - media); massimo = Math.Max(massimo, Math.Abs(somma - media));
                        }
                        (prima, media) = (ora, somma);
                        if (f < 6) File.WriteAllBytes(Path.Combine(dove, $"{nome.Replace('/', '-')}-{come.Replace(' ', '-')}-{f}.jpg"), t.EncodeToJPG(92));
                    }
                    var n = Fotogrammi - 1;
                    File.AppendAllText(Path.Combine(dove, "misure.txt"), $"{nome} {come}: ogni punto cambia di {punti / n:0.00}, scatti forti {scatti / n:0.00}% dei punti, luce intera {scarto / n:0.000} (al massimo {massimo:0.000}) su 255\n");
                    partita.cielo.ombre = ombre;
                    senzaVento = false;
                    Destroy(t);
                }
            Application.Quit();
        }
    }
}
