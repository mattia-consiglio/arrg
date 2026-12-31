using System.Collections;
using System.IO;
using System.Linq;
using System.Text;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace Arrg.Gioco
{
    /// <summary>
    /// Prova il gioco da solo: tocca lo schermo dove indica il dito delle prime missioni, con tocchi veri di uno schermo finto.
    /// "-robot cartella -secondi 60 -fretta 4". Scrive cosa ha fatto e una foto a ogni missione.
    /// </summary>
    public sealed class Robot : MonoBehaviour
    {
        public Partita partita;
        readonly StringBuilder diario = new StringBuilder();
        Touchscreen schermo;
        string dove;
        int tocco = 1, foto;

        string Stato()
        {
            var g = partita.gioco;
            var log = g.missions.log;
            return $"livello {g.Player?.level} oro {g.Player?.gold:0} vita {g.Player?.hp:0} compiute {log.met.Count} riscosse {log.claimed.Count} ora {g.world.time:0}";
        }
        void Scrivi(string cosa) => diario.Append($"{Time.realtimeSinceStartup:0.0}  {cosa}\n");

        void Manda(Vector2 p, TouchPhase fase) => InputSystem.QueueStateEvent(schermo, new TouchState { touchId = tocco, phase = fase, position = p, pressure = 1 });
        IEnumerator Tocca(Vector2 da, Vector2 a)
        {
            tocco++;
            Manda(da, TouchPhase.Began);
            yield return null; yield return null;
            if (da != a) for (var i = 1; i <= 12; i++) { Manda(Vector2.Lerp(da, a, i / 12f), TouchPhase.Moved); yield return null; }
            Manda(a, TouchPhase.Ended);
            yield return null;
        }

        IEnumerator Fotografa(string nome)
        {
            yield return new WaitForEndOfFrame();
            var t = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(dove, $"{foto++:00}_{nome}.jpg"), t.EncodeToJPG(85));
            Destroy(t);
        }

        int passo;
        /// <summary>Chi non segue la guida. "sempre": mai; "sbaglia": un errore e poi la segue; "pulsanti": tocca solo altri pulsanti.</summary>
        IEnumerator Ignora(Schermo mio, string come)
        {
            var s = partita.sessione;
            var m = s.Seguita;
            if (m == null) yield break;
            if (s.Tace(m) && !Sessione.Lunga(m))
            {
                yield return new WaitForSecondsRealtime(1.5f);
                Scrivi($"TACE in {m.id}: dito {(mio.Consigliato() == null ? "assente" : "PRESENTE")}");
                yield return Fotografa("tace");
                if (passo++ > 40) yield break;
                s.MostraMissione(m.id);
                yield return new WaitForSecondsRealtime(1.5f);
                Scrivi($"RICHIAMATA in {m.id}: dito {(mio.Consigliato() == null ? "ASSENTE" : "presente")}");
                yield return Fotografa("richiamata");
                yield break;
            }
            yield return new WaitForSecondsRealtime(1.2f);
            var c = mio.Consigliato();
            if (c == null) { passo++; if (mio.Punto("chiudi") is Vector2 x) yield return Tocca(x, x); yield break; }
            var (cosa, p, trascina) = c.Value;
            var centro = new Vector2(Screen.width, Screen.height) / 2;
            passo++;
            mio.perche = "nessun tocco";
            // Le schede che coprono tutto si chiudono comunque.
            if (cosa == "salpa" || cosa == "capito" || cosa == "riscuoti" || cosa == "punti nuovi") { mio.PremiPerProva(cosa); yield break; }
            if (come == "sbaglia" && passo % 2 == 0)
            {
                if (trascina) { var via = Vector2.ClampMagnitude(centro - p, Mathf.Min(centro.x, centro.y) * .5f); yield return Tocca(centro - via * .5f, centro + via * .5f); yield break; }
                yield return Tocca(p, p);
            }
            else if (come != "pulsanti" && cosa.StartsWith("mare"))
            {
                // Il mare libero più lontano dalla parte opposta a quella indicata.
                var nave = partita.vista.SulloSchermo(partita.gioco.Player.At);
                var meglio = Vector2.zero;
                var voto = 0f;
                for (var x = 1; x < 16; x++) for (var y = 2; y < 14; y++)
                {
                    var q = new Vector2(Screen.width * x / 16f, Screen.height * y / 16f);
                    var mare = partita.vista.SulMare(q);
                    if (partita.comandi.occupato(q) || M.Distance(partita.gioco.navigator.NearestSea(mare), mare) > .5) continue;
                    var v = -Vector2.Dot((q - nave).normalized, (p - nave).normalized) * Mathf.Min(200, (q - nave).magnitude);
                    if (v > voto) (meglio, voto) = (q, v);
                }
                if (voto > 0) yield return Tocca(meglio, meglio);
            }
            else if (mio.Punto(passo % 2 == 0 ? "strumento ship" : "strumento map") is Vector2 altro) yield return Tocca(altro, altro);
            yield return new WaitForSecondsRealtime(.4f);
            Scrivi($"{m.id}: invece di {cosa}, distrazioni {mio.Distrazioni} ({mio.perche}){(s.Tace(m) ? ", ORA TACE" : "")}");
        }

        IEnumerator Start()
        {
            dove = Opzioni.Testo("robot");
            if (string.IsNullOrEmpty(dove) || dove == "1") dove = Path.Combine(Application.persistentDataPath, "robot");
            Directory.CreateDirectory(dove);
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            schermo = InputSystem.AddDevice<Touchscreen>("robot");
            while (Carica.Copre || !partita.mari.mari[0].pronto) yield return null;
            var mio = GetComponent<Schermo>();
            // Una nave più forte, per arrivare in fretta alle missioni di dopo.
            if (Opzioni.Ha("livello")) { partita.gioco.SetLevel(Opzioni.Numero("livello", 6)); partita.gioco.Player.gold += 5000; }
            Scrivi($"inizio: {Stato()}{(Application.isFocused ? "" : ", finestra dietro alle altre")}");
            Time.timeScale = Opzioni.Numero("fretta", 4);
            var fine = Time.realtimeSinceStartup + Opzioni.Numero("secondi", 60);
            string ultima = null, fatto = null;
            var uguali = 0;
            while (Time.realtimeSinceStartup < fine)
            {
                yield return new WaitForSecondsRealtime(.45f);
                var m = partita.gioco.missions.Current;
                if (m?.id != ultima) { ultima = m?.id; Scrivi($"MISSIONE {m?.id} «{m?.title}»  {Stato()}"); yield return Fotografa(ultima ?? "fine"); }
                // Nelle missioni lunghe il dito va chiesto, come farebbe chi tocca "Portami lì".
                if (partita.sessione.Seguita is Mission lunga && Sessione.Lunga(lunga)) partita.sessione.guidata = lunga.id;
                if (Opzioni.Ha("ignora")) { yield return Ignora(mio, Opzioni.Testo("ignora")); continue; }
                var c = mio.Consigliato();
                if (c == null) continue;
                var (cosa, p, trascina) = c.Value;
                uguali = cosa == fatto ? uguali + 1 : 0;
                if (uguali == 0) Scrivi($"{cosa} a {p.x:0},{p.y:0}");
                if (uguali == 25) { Scrivi($"BLOCCATO su {cosa}, {(Application.isFocused ? "in primo piano" : "dietro")}"); yield return Fotografa("bloccato"); }
                fatto = cosa;
                var centro = new Vector2(Screen.width, Screen.height) / 2;
                if (trascina) { var via = Vector2.ClampMagnitude(centro - p, Mathf.Min(centro.x, centro.y) * .5f); yield return Tocca(centro - via * .5f, centro + via * .5f); }
                // Windows non dà i tocchi ai pulsanti di una finestra che non è in primo piano: con più prove insieme capita sempre.
                else if (!Application.isFocused && !cosa.StartsWith("mare")) mio.PremiPerProva(cosa);
                else yield return Tocca(p, p);
            }
            yield return Fotografa("ultima");
            Scrivi("fine: " + Stato());
            File.WriteAllText(Path.Combine(dove, "robot.txt"), diario.ToString());
            Application.Quit();
        }
    }
}
