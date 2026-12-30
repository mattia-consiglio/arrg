using System;
using System.Collections;
using System.IO;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>"-provadebug cartella": sblocca il debug come farebbe una persona, usa la copia, torna indietro e controlla che la partita vera non sia cambiata.</summary>
    public sealed class ProvaDebug : MonoBehaviour
    {
        public Partita partita;
        static int passo;
        static string prima, dove;

        static string Conta(Arrg.Regole.Game g) => $"livello {g.Player.level} oro {g.Player.gold:0} vita {g.Player.hp:0} missioni {g.missions.log.met.Count} mari {g.world.seas.Count}";
        static void Scrivi(string cosa) => File.AppendAllText(Path.Combine(dove, "diario.txt"), cosa + "\n");

        IEnumerator Foto(string nome)
        {
            yield return new WaitForEndOfFrame();
            var t = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(dove, nome + ".jpg"), t.EncodeToJPG(88));
            Destroy(t);
        }

        IEnumerator Start()
        {
            dove = Opzioni.Testo("provadebug");
            Directory.CreateDirectory(dove);
            yield return new WaitForSecondsRealtime(passo == 0 ? 6 : 4);
            var mio = GetComponent<Schermo>();
            var g = partita.gioco;
            mio.PremiPerProva("salpa");
            yield return new WaitForSecondsRealtime(.3f);
            if (passo == 0)
            {
                File.Delete(Path.Combine(dove, "diario.txt"));
                partita.scelte.debug = false;
                mio.Prova("impostazioni");
                yield return new WaitForSecondsRealtime(.4f);
                for (var i = 0; i < 9; i++) { mio.PremiPerProva("versione"); yield return new WaitForSecondsRealtime(.15f); }
                Scrivi("dopo 9 tocchi: " + (partita.scelte.debug ? "MALE, già acceso" : "bene, spento"));
                mio.PremiPerProva("versione");
                yield return new WaitForSecondsRealtime(.4f);
                Scrivi("dopo 10 tocchi: " + (partita.scelte.debug ? "bene, acceso" : "MALE, spento"));
                yield return Foto("1-sbloccato");
                mio.PremiPerProva("strumento debug");
                yield return new WaitForSecondsRealtime(.4f);
                yield return Foto("2-partita-vera");
                prima = Conta(g);
                Scrivi("vera: " + prima);
                passo = 1;
                mio.PremiPerProva("apri una copia");
                yield break;
            }
            if (passo == 1)
            {
                Scrivi("copia: " + Conta(g) + (Banco.inProva && Conta(g) == prima ? "  bene, uguale" : "  MALE"));
                g.SetLevel(20); g.Grant(50000); g.Discover();
                foreach (var m in new[] { "salpa", "affonda", "bottino", "porto", "sconfitta" }) g.Accomplish(m);
                var qui = g.Player.At;
                partita.banco.Salta(partita, new Pt(qui.x + 160, qui.z + 60));
                Scrivi($"salto di {M.Distance(qui, g.Player.At):0} m");
                yield return new WaitForSecondsRealtime(2);
                var nemica = g.Summon(Category.Flagship, 15);
                Scrivi("nave chiamata: " + (nemica == null ? "MALE" : $"livello {nemica.level} a {M.Distance(nemica.At, g.Player.At):0} m"));
                g.SetHealth(.3); g.SetTrials(new Trials { still = true });
                partita.banco.forme = true;
                partita.vista.altezza = 60;
                yield return new WaitForSecondsRealtime(1);
                g.Broadside(0);
                yield return new WaitForSecondsRealtime(.35f);
                partita.banco.velocita = .1f;
                for (var i = 0; i < 3; i++) { mio.PremiPerProva("riscuoti"); mio.PremiPerProva("punti nuovi"); yield return new WaitForSecondsRealtime(.4f); }
                yield return Foto("3-bordata-e-forme");
                partita.banco.velocita = 0;
                var t = g.world.time;
                yield return new WaitForSecondsRealtime(1);
                Scrivi("in pausa: " + (g.world.time == t ? "bene, fermo" : "MALE, va avanti"));
                partita.banco.velocita = 1;
                var porto = g.world.ports[0];
                partita.vista.centra = partita.vista.segue = false; partita.vista.centro = porto.dock; partita.vista.altezza = 26;
                yield return new WaitForSecondsRealtime(6);
                partita.vista.centro = porto.dock; partita.vista.segue = false;
                yield return new WaitForSecondsRealtime(.3f);
                yield return Foto("4-forme-a-terra");
                partita.Salva();
                Scrivi("copia cambiata: " + Conta(g));
                passo = 2;
                partita.LasciaCopia();
                yield break;
            }
            Scrivi("tornati: " + Conta(g) + (!Banco.inProva && Conta(g) == prima ? "  bene, come prima" : "  MALE, diversa"));
            yield return Foto("5-tornati");
            Application.Quit();
        }
    }
}
