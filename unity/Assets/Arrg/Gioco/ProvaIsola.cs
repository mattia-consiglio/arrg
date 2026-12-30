using System.Collections;
using System.IO;
using System.Linq;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>"-provaisola cartella": usa le isole di prova come farebbe una persona, dal menu fino al ritorno alla partita vera.</summary>
    public sealed class ProvaIsola : MonoBehaviour
    {
        public Partita partita;
        static int passo;
        static string prima, dove, codice, forma, appunti;

        static string Conta(Arrg.Regole.Game g) => $"livello {g.Player.level} oro {g.Player.gold:0} porti {g.OwnPorts.Count()} isola {g.world.islands[0].name}";
        static void Scrivi(string cosa) => File.AppendAllText(Path.Combine(dove, "diario.txt"), cosa + "\n");
        static string Bene(bool si) => si ? "bene" : "MALE";
        string Forma() { var i = partita.mari.mari[0].isole.First(x => x.isola.id == 1); return string.Join(";", i.terra.props.Select(p => $"{p.model}{p.x:F3}{p.y:F3}{p.z:F3}")); }

        IEnumerator Foto(string nome)
        {
            yield return new WaitForSecondsRealtime(.5f);
            yield return new WaitForEndOfFrame();
            var t = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(dove, nome + ".jpg"), t.EncodeToJPG(88));
            Destroy(t);
        }

        IEnumerator Start()
        {
            dove = Opzioni.Testo("provaisola");
            Directory.CreateDirectory(dove);
            yield return new WaitForSecondsRealtime(6);
            var mio = GetComponent<Schermo>();
            var g = partita.gioco;
            switch (passo++)
            {
                case 0:
                    File.Delete(Path.Combine(dove, "diario.txt"));
                    appunti = Appunti.Testo;
                    mio.PremiPerProva("salpa");
                    partita.Salva();
                    prima = Conta(g);
                    Scrivi("vera: " + prima);
                    partita.scelte.debug = true;
                    mio.Prova("debug");
                    Banco.inProva = false;
                    yield return Foto("0-debug");
                    var r = Recipe.Read(Opzioni.Testo("codice"), out _);
                    if (r != null) partita.ApriIsola(r); else mio.PremiPerProva("isole di prova");
                    yield break;
                case 1:
                    codice = Banco.isola.Code;
                    forma = Forma();
                    Scrivi("isola: " + codice + " " + Bene(g.trial != null));
                    yield return Foto("1-isola");
                    mio.PremiPerProva("isola Linee");
                    yield return new WaitForSecondsRealtime(.3f);
                    mio.PremiPerProva("linea Percorsi");
                    yield return Foto("2-linee");
                    mio.PremiPerProva("isola Scelte");
                    yield return Foto("3-scelte");
                    mio.PremiPerProva("isola Tempo");
                    yield return Foto("4-tempo");
                    mio.PremiPerProva("isola Difetti");
                    yield return new WaitForSecondsRealtime(4);
                    Scrivi("ricerca dei difetti: " + Bene(partita.banco.difetti != null) + " " + partita.banco.difetti?.Count);
                    yield return Foto("5-difetti");
                    mio.PremiPerProva("copia codice");
                    Scrivi("codice negli appunti: " + Bene(Appunti.Testo == codice));
                    partita.vista.Fissa(g.world.ports.First(p => p.islandId == 1).dock, 34);
                    partita.banco.linee |= Linee.Ingombri | Linee.Scansi;
                    partita.banco.velocita = 3;
                    mio.PremiPerProva("isola Difetti");
                    yield return new WaitForSecondsRealtime(3);
                    yield return Foto("6-da-vicino");
                    if (Opzioni.Ha("soloscansi")) { Application.Quit(); yield break; }
                    mio.PremiPerProva("isola Serie");
                    yield return new WaitForSecondsRealtime(.4f);
                    (Banco.Ricorda.quante, Banco.Ricorda.quali, Banco.Ricorda.gente) = (120, 0, true);
                    yield return new WaitForSecondsRealtime(.4f);
                    mio.PremiPerProva("comincia serie");
                    for (var i = 0; i < 120 && !Collaudo.ultimo.Finito; i++) yield return new WaitForSecondsRealtime(.5f);
                    yield return Foto("7-serie");
                    var c = Collaudo.ultimo;
                    Scrivi($"serie: {c.fatte} di {c.quante}, con difetti {c.Copia().Count}, errori {c.errori} {Bene(c.Finito && c.errori == 0)}");
                    yield return mio.CopiaFoto(Path.Combine(dove, "copiata.jpg"));
                    partita.banco.velocita = 10;
                    mio.PremiPerProva("apri " + c.Copia()[0].ricetta.Code);
                    yield break;
                case 2:
                    Scrivi("aperta dall'elenco: " + Bene(Banco.isola.Code == Collaudo.ultimo.Copia()[0].ricetta.Code));
                    Scrivi("velocità rimasta: " + Bene(partita.banco.velocita == 10));
                    yield return new WaitForSecondsRealtime(3);
                    yield return Foto("8-difetto");
                    if (Opzioni.Ha("giornata"))
                    {
                        partita.vista.Fissa(new Pt(0, 0), 130);
                        for (var i = 0; i < 160 && partita.gente.Vigile.Seconds < Inspector.WholeDay; i++) yield return new WaitForSecondsRealtime(.5f);
                        yield return new WaitForSecondsRealtime(.6f);
                        Scrivi($"giornata intera guardata in {Time.timeSinceLevelLoad:0} secondi: visti {partita.gente.Vigile.flaws.Count}, in tutto {partita.banco.difetti.Count}, dall'elenco {Collaudo.ultimo.Copia()[0].difetti.Count}");
                        yield return Foto("8-giornata");
                    }
                    mio.PremiPerProva("incolla codice");
                    yield break;
                case 3:
                    Scrivi("rifatta dal codice: " + Bene(Banco.isola.Code == codice && Forma() == forma));
                    mio.PremiPerProva("chiudi isola");
                    yield break;
                default:
                    Scrivi("tornati: " + Conta(g) + " " + Bene(Conta(g) == prima && Banco.isola == null && !Banco.inProva));
                    yield return Foto("9-tornati");
                    Appunti.Testo = appunti;
                    Application.Quit();
                    yield break;
            }
        }
    }
}
