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
            if (Opzioni.Ha("conquista"))
            {
                // Un porto cambia padrone sotto gli occhi: le case devono cambiare senza riaprire la partita.
                while (Carica.Copre || !partita.mari.mari[0].pronto) yield return null;
                mio.PremiPerProva("salpa");
                var isola = partita.mari.mari[0].isole.First(i => i.terra.quarters.Any(q => q.port.owner == Owner.Player));
                var posto = partita.mari.mari[0].isole.IndexOf(isola);
                var porto = isola.terra.quarters.First(q => q.port.owner == Owner.Player).port;
                partita.vista.Fissa(isola.terra.quarters.First(q => q.port == porto).site, 40);
                yield return new WaitForSecondsRealtime(2);
                yield return Foto("prima");
                var quante = isola.terra.props.Count;
                porto.owner = Owner.Enemy;
                var da = Time.realtimeSinceStartup;
                while (partita.mari.mari[0].isole[posto] == isola && Time.realtimeSinceStartup < da + 60) yield return null;
                var nuova = partita.mari.mari[0].isole[posto];
                Scrivi($"rifatta in {Time.realtimeSinceStartup - da:0.0} s: {Bene(nuova != isola)}, cose {quante} e {nuova.terra.props.Count}, stessi posti {Bene(quante == nuova.terra.props.Count && nuova.terra.props.Zip(isola.terra.props, (x, y) => M.Hypot(x.x - y.x, x.z - y.z) < .01).All(x => x))}, modelli cambiati {nuova.terra.props.Zip(isola.terra.props, (x, y) => x.model != y.model).Count(x => x)}");
                yield return new WaitForSecondsRealtime(2);
                yield return Foto("dopo");
                Application.Quit();
                yield break;
            }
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
                    if (Opzioni.Ha("stalla"))
                    {
                        // La sera e il mattino davanti a un magazzino con la porta carraia, un'istantanea ogni due secondi.
                        var quando = Opzioni.Testo("stalla").Split(',').Select(n => double.Parse(n, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
                        var d = partita.mari.mari[0].isole.First(x => x.isola.id == 1).terra.quarters.Select(q => q.depot).Where(x => x != null && x.wide).Distinct().OrderBy(x => M.Hypot(x.spot.x - quando[0], x.spot.z - quando[1])).First();
                        partita.vista.Fissa(d.At(1, 4), 20);
                        partita.banco.linee = 0;
                        Scrivi($"magazzino {d.spot.x:0} {d.spot.z:0}");
                        foreach (var ora in quando.Skip(2))
                        {
                            partita.gente.Rivivi(Banco.isola, ora);
                            for (var i = 0; i < 400 && partita.gente.Rivista != ora; i++) yield return new WaitForSecondsRealtime(.1f);
                            partita.banco.fermo = false;
                            partita.banco.velocita = 1;
                            for (var i = 0; i < 12; i++) yield return Foto($"stalla-{ora:000}-{i:00}");
                        }
                        Application.Quit(); yield break;
                    }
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
                    (Banco.Ricorda.quante, Banco.Ricorda.quali, Banco.Ricorda.gente) = (24, 0, true);
                    yield return new WaitForSecondsRealtime(.4f);
                    mio.PremiPerProva("comincia serie");
                    for (var i = 0; i < 600 && !Collaudo.ultimo.Finito; i++) yield return new WaitForSecondsRealtime(.5f);
                    yield return Foto("7-serie");
                    foreach (var tipo in new[] { "csv", "json" })
                    {
                        mio.PremiPerProva("esporta serie " + tipo);
                        mio.PremiPerProva("esporta archivio " + tipo);
                    }
                    var esportati = Directory.Exists(Consegna.Cartella) ? Directory.GetFiles(Consegna.Cartella).Length : 0;
                    Scrivi($"file dei difetti: {esportati} in {Consegna.Cartella} {Bene(esportati >= 4)}");
                    {
                        var era = partita.banco.velocita;
                        mio.PremiPerProva("isola pausa");
                        yield return null; yield return null;
                        var fermo = g.world.time;
                        yield return new WaitForSecondsRealtime(.6f);
                        Scrivi("pausa: " + Bene(g.world.time == fermo));
                        mio.PremiPerProva("isola passo");
                        yield return null; yield return null; yield return null;
                        Scrivi($"un passo: {g.world.time - fermo:0.00} s " + Bene(g.world.time > fermo && g.world.time - fermo < .2));
                        yield return Foto("7-pausa");
                        mio.PremiPerProva("isola pausa");
                        yield return new WaitForSecondsRealtime(.4f);
                        Scrivi("ripresa: " + Bene(g.world.time > fermo + .5 && partita.banco.velocita == era));
                    }
                    var c = Collaudo.ultimo;
                    Scrivi($"serie: {c.fatte} di {c.quante}, con difetti {c.Copia().Count}, errori {c.errori} {Bene(c.Finito && c.errori == 0)}");
                    yield return mio.CopiaFoto(Path.Combine(dove, "copiata.jpg"));
                    partita.banco.velocita = 10;
                    // Una serie senza difetti non ha niente da aprire: si riapre l'isola di partenza.
                    if (c.Copia().Count > 0) mio.PremiPerProva("apri " + c.Copia()[0].ricetta.Code);
                    else { Scrivi("nessun difetto nella serie"); partita.ApriIsola(Recipe.Read(codice, out _)); }
                    yield break;
                case 2:
                    Scrivi("aperta dall'elenco: " + Bene(Banco.isola.Code == (Collaudo.ultimo.Copia().Count > 0 ? Collaudo.ultimo.Copia()[0].ricetta.Code : codice)));
                    Scrivi("velocità rimasta: " + Bene(partita.banco.velocita == 10));
                    yield return new WaitForSecondsRealtime(3);
                    yield return Foto("8-difetto");
                    {
                        for (var i = 0; i < 80 && partita.banco.difetti == null; i++) yield return new WaitForSecondsRealtime(.5f);
                        var k = partita.banco.difetti?.FindIndex(d => d.after != null) ?? -1;
                        Scrivi("un difetto da rivedere: " + k);
                        if (k >= 0)
                        {
                            var quale = partita.banco.difetti[k];
                            mio.PremiPerProva("isola Difetti");
                            yield return new WaitForSecondsRealtime(.4f);
                            mio.PremiPerProva("vai difetto " + k);
                            for (var i = 0; i < 80 && partita.gente.Rivista == null; i++) yield return new WaitForSecondsRealtime(.25f);
                            Scrivi($"tornati a {partita.gente.Vigile.Seconds:0.0}: " + Bene(partita.gente.Rivista != null && partita.banco.fermo));
                            yield return Foto("8-rivedi");
                            partita.banco.velocita = 1;
                            mio.PremiPerProva("isola pausa");
                            for (var i = 0; i < 24 && partita.gente.Vigile.flaws.Count + partita.gente.Vigile.near.Count == 0; i++) yield return new WaitForSecondsRealtime(.25f);
                            mio.PremiPerProva("isola pausa");
                            Scrivi($"si rivede lo stesso difetto ({quale.text}): " + Bene(partita.gente.Vigile.flaws.Concat(partita.gente.Vigile.near).Any(d => d.kind == quale.kind && Arrg.Regole.M.Distance(d.at, quale.at) < 3)));
                            yield return Foto("8-rivisto");
                            mio.PremiPerProva("torna dal difetto");
                            yield return new WaitForSecondsRealtime(.5f);
                            Scrivi("tornati a dove si era: " + Bene(partita.gente.Rivista == null && !partita.banco.fermo));
                            partita.banco.velocita = 10;
                        }
                    }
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
