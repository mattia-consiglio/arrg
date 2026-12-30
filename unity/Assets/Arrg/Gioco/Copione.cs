using System.Collections;
using System.Globalization;
using System.IO;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace Arrg.Gioco
{
    /// <summary>
    /// "-copione file": usa il gioco con dita finte, un gesto per riga, e scatta foto di ciò che si vede. Serve a chi lo prova senza poterlo toccare.
    /// tocca x y | tocca "scritta" | trascina x y x y secondi | pizzica da a secondi | aspetta secondi | foto nome. Le posizioni vanno da 0 a 1, da sinistra e dall'alto.
    /// </summary>
    public sealed class Copione : MonoBehaviour
    {
        public Partita partita;
        Touchscreen schermo;
        string dove;
        int tocco = 1;

        void Manda(int dito, Vector2 p, TouchPhase fase) => InputSystem.QueueStateEvent(schermo, new TouchState { touchId = dito, phase = fase, position = p, pressure = 1 });
        static Vector2 Punto(float x, float y) => new Vector2(x * Screen.width, (1 - y) * Screen.height);
        static float N(string s) => float.Parse(s, CultureInfo.InvariantCulture);
        void Scrivi(string cosa) => File.AppendAllText(Path.Combine(dove, "diario.txt"), cosa + "\n");

        IEnumerator Muovi(Vector2 da, Vector2 a, Vector2? da2, Vector2? a2, float secondi)
        {
            int uno = tocco++, due = tocco++;
            Manda(uno, da, TouchPhase.Began);
            if (da2 is Vector2 b) Manda(due, b, TouchPhase.Began);
            yield return null;
            for (var t = 0f; t < secondi;)
            {
                // Due posizioni a fotogramma, come fanno i telefoni che leggono il dito più spesso di quanto disegnano.
                for (var k = 1; k <= 2; k++)
                {
                    var f = Mathf.Clamp01((t + Time.unscaledDeltaTime * k / 2) / secondi);
                    Manda(uno, Vector2.Lerp(da, a, f), TouchPhase.Moved);
                    if (da2 != null) Manda(due, Vector2.Lerp(da2.Value, a2.Value, f), TouchPhase.Moved);
                }
                t += Time.unscaledDeltaTime;
                yield return null;
            }
            Manda(uno, a, TouchPhase.Ended);
            if (a2 is Vector2 c) Manda(due, c, TouchPhase.Ended);
            yield return null;
        }

        IEnumerator Start()
        {
            var file = Opzioni.Testo("copione");
            dove = Path.GetDirectoryName(Path.GetFullPath(file));
            File.Delete(Path.Combine(dove, "diario.txt"));
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            schermo = InputSystem.AddDevice<Touchscreen>("copione");
            while (!partita.mari.mari[0].pronto) yield return null;
            yield return new WaitForSecondsRealtime(2);
            var mio = GetComponent<Schermo>();
            if (Opzioni.Testo("scheda") is string scheda) { mio.PremiPerProva("salpa"); yield return null; mio.Prova(scheda); yield return new WaitForSecondsRealtime(1.5f); }
            foreach (var intera in File.ReadAllLines(file))
            {
                var riga = intera.Trim();
                if (riga == "" || riga[0] == '#') continue;
                var p = riga.Split(new[] { ' ' }, System.StringSplitOptions.RemoveEmptyEntries);
                var volo = partita.vista.volo;
                Scrivi(riga);
                if (p[0] == "tocca" && riga.Contains("\""))
                {
                    var scritta = riga.Split('"')[1];
                    if (mio.PuntoDi(scritta) is Vector2 q) yield return Muovi(q, q, null, null, .08f); else Scrivi("   non c'è: " + scritta);
                }
                else if (p[0] == "tocca") { var q = Punto(N(p[1]), N(p[2])); yield return Muovi(q, q, null, null, .08f); }
                else if (p[0] == "trascina") yield return Muovi(Punto(N(p[1]), N(p[2])), Punto(N(p[3]), N(p[4])), null, null, N(p[5]));
                else if (p[0] == "pizzica")
                {
                    Vector2 mezzo = Punto(.5f, .45f), via = Vector2.right * Mathf.Min(Screen.width, Screen.height) / 2;
                    yield return Muovi(mezzo - via * N(p[1]), mezzo - via * N(p[2]), mezzo + via * N(p[1]), mezzo + via * N(p[2]), N(p[3]));
                }
                else if (p[0] == "aspetta") yield return new WaitForSecondsRealtime(N(p[1]));
                else if (p[0] == "foto")
                {
                    yield return new WaitForSecondsRealtime(.3f);
                    yield return new WaitForEndOfFrame();
                    var t = ScreenCapture.CaptureScreenshotAsTexture();
                    File.WriteAllBytes(Path.Combine(dove, p[1] + ".jpg"), t.EncodeToJPG(90));
                    Destroy(t);
                }
                if (partita.mostra != null) Scrivi($"   giro {Mathf.Repeat(volo.giro, 360):0}°, alzata {-volo.alza:0}°, a {volo.distanza:0.0} m");
            }
            Application.Quit();
        }
    }
}
