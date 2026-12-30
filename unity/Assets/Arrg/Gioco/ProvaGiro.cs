using System.Collections;
using System.IO;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>"-giro Tour|Presets|Items -girofoto cartella": fa una prova di velocità, con una foto per ogni tratto, poi salva risultati e chiude.</summary>
    public sealed class ProvaGiro : MonoBehaviour
    {
        public Partita partita;
        static int quante;

        static IEnumerator Foto(string nome)
        {
            yield return new WaitForEndOfFrame();
            var t = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(Opzioni.Testo("girofoto"), nome + ".jpg"), t.EncodeToJPG(85));
            Destroy(t);
        }

        IEnumerator Start()
        {
            // "-senzafoto 1" per misurare: una foto ferma il gioco per un attimo.
            if (partita.giro != null)
            {
                if (Opzioni.Ha("senzafoto")) yield break;
                // "-girofilm 1": una foto al secondo, per vedere che cosa resta sullo schermo da un tratto all'altro.
                if (Opzioni.Ha("girofilm")) { while (!partita.giro.Pronto) yield return null; for (var n = 0; ; n++) { yield return Foto($"f{n:000}"); yield return new WaitForSecondsRealtime(.75f); } }
                partita.giro.cambiaTratto = t => { if (partita.giro.prova == Arrg.Regole.Voyage.Plan.Tour) StartCoroutine(FraPoco($"{++quante:00}")); };
                yield break;
            }
            var dove = Opzioni.Testo("girofoto");
            var mio = GetComponent<Schermo>();
            yield return new WaitForSecondsRealtime(3);
            File.WriteAllText(Path.Combine(dove, "rapporto.txt"), mio.RapportoPerProva());
            yield return Foto("risultati");
            Application.Quit();
        }

        IEnumerator FraPoco(string nome) { yield return new WaitForSecondsRealtime(3); yield return Foto(nome); }
    }
}
