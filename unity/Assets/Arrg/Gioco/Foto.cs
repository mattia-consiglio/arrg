using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// Prova automatica: "-foto cartella" gira alcune inquadrature, misura i fotogrammi, salva le foto ed esce.
    /// "-viste porto,mare" ne sceglie alcune.
    /// </summary>
    public sealed class Foto : MonoBehaviour
    {
        public Partita partita;

        /// <summary>Oro, livelli, qualche porto e un mercantile in viaggio, per vedere le schede piene.</summary>
        static void Avvia(Arrg.Regole.Game gioco)
        {
            var io = gioco.Player;
            var casa = gioco.OwnPorts[0];
            casa.shipyard = true;
            (io.x, io.z, io.docked, io.dockPort) = (casa.dock.x, casa.dock.z, true, casa.id);
            io.path.Clear();
            io.gold = 9000;
            gioco.SetLevel(8);
            foreach (var p in gioco.world.ports.Where(p => p.owner == Owner.Enemy).OrderBy(p => M.Distance(p.dock, io.At)).Take(4)) { p.owner = Owner.Player; p.chest = 120; }
            foreach (var p in gioco.OwnPorts) foreach (var g in new[] { Good.Wood, Good.Iron, Good.Grain, Good.Cane, Good.Water }) p.stock[g] = 14;
            gioco.BuyTrader();
            var r = gioco.world.routes.FirstOrDefault();
            var tuoi = gioco.OwnPorts;
            if (r != null) gioco.SetStops(r.id, new System.Collections.Generic.List<Stop> { Itinerary.StopAt(tuoi[0]), Itinerary.StopAt(tuoi[1]) });
        }

        static readonly string[] Mostri = { "granchio", "squalo", "polpo", "medusa", "pescatrice", "serpente", "kraken" };

        IEnumerator Lotta(string[] come, string dove, StringBuilder testo)
        {
            var (gioco, vista) = (partita.gioco, partita.vista);
            var io = gioco.Player;
            gioco.SetHour(come.Length > 1 ? int.Parse(come[1]) : 13);
            gioco.SetLevel(14);
            foreach (var g in Data.Supplies) io.cargo[g] = 40;
            vista.mappa = false; vista.trascina = true; vista.segue = false; vista.altezza = come.Length > 2 ? int.Parse(come[2]) : 34;
            var quale = System.Array.IndexOf(Mostri, come[0]);
            Ship altro;
            if (quale >= 0)
            {
                var covo = gioco.world.lairs.OrderBy(c => M.Distance(c.At, io.At)).First();
                gioco.lairs.Call(covo, Category.Crab + quale);
                altro = gioco.world.ShipBy(covo.shipId);
            }
            else altro = gioco.world.ships.Where(n => n.owner == Owner.Enemy && !n.IsBeast && n.category != Category.Tower && n.category != Category.Boss).OrderByDescending(n => n.level).First();
            // Accanto, di fianco, in acqua libera.
            var meglio = Enumerable.Range(0, 16).Select(i => new Pt(altro.x + System.Math.Sin(i * .3927) * 20, altro.z + System.Math.Cos(i * .3927) * 20)).OrderByDescending(p => Geo.ShoreDistance(gioco.world.islands, p)).First();
            (io.x, io.z, io.docked, io.dockPort, io.speed) = (meglio.x, meglio.z, false, null, 0);
            io.path.Clear();
            gioco.shelter = 0;
            gioco.Attack(altro.id);
            var (inizio, fatte, prossima, colpi) = (Time.time, 0, 0f, 0);
            while (Time.time - inizio < 45 && fatte < 6)
            {
                io.hp = Data.StatsFor(io).maxHp * (come[0] == "brucia" ? .25 : 1);
                if (altro.hp > 0 && come[0] != "affonda") altro.hp = Data.StatsFor(altro).maxHp; else if (altro.hp > 1) altro.hp = 1;
                vista.centro = new Pt((io.x + altro.x) / 2, (io.z + altro.z) / 2);
                var moto = partita.navi.Di(altro.id);
                var via = quale >= 0 ? moto != null && moto.secondi > .05f : gioco.world.shots.Count > 0;
                if (fatte == 0 && via && prossima == 0) prossima = Time.time;
                if (prossima > 0 && Time.time >= prossima)
                {
                    yield return new WaitForEndOfFrame();
                    var foto = ScreenCapture.CaptureScreenshotAsTexture();
                    File.WriteAllBytes(Path.Combine(dove, $"lotta_{come[0]}_{fatte++}.jpg"), foto.EncodeToJPG(88));
                    Destroy(foto);
                    prossima = Time.time + (quale == 1 || quale == 4 ? .22f : .42f);
                    if (moto != null) testo.Append($"{come[0]} rollio {partita.navi.Di(io.id)?.colpo:0.00} cannoni {Data.StatsFor(io).cannons:0} {moto.secondi:0.00} avanti {moto.avanti:0.0} volge {moto.volge:0.00} distacco {(quale >= 0 ? Assaults.GapTo(altro, io).gap : 0):0.0}\n");
                }
                yield return null;
            }
            if (fatte == 0) testo.Append($"{come[0]}: nessun attacco in 45 s, distanza {M.Distance(io.At, altro.At):0}\n");
        }

        /// <summary>"-film spiaggia:11:24:8": posto (spiaggia, scogli, nave, costa, virata, approdo; con "bassa" in fondo la telecamera libera, vicina all'acqua), ora, quanto campo, secondi. Un'immagine ogni trentesimo di secondo, da montare con strumenti/film.sh.</summary>
        IEnumerator Film(string[] come, string dove, StringBuilder testo)
        {
            var (gioco, vista, io) = (partita.gioco, partita.vista, partita.gioco.Player);
            gioco.SetHour(int.Parse(come[1]));
            vista.mappa = false; vista.trascina = true; vista.segue = false; vista.altezza = int.Parse(come[2]);
            var bassa = come[0].EndsWith("bassa");
            var nome = come[0];
            come[0] = come[0].Replace("bassa", "");
            // "scogli3": la terza scogliera del mare, contando dalla più lunga e saltando quelle vicine a una già contata.
            var numero = char.IsDigit(come[0][^1]) ? come[0][^1] - '0' : 0;
            come[0] = come[0].TrimEnd("0123456789".ToCharArray());
            Vector4 punto = default;
            var orlo = partita.mari.mari[0].orlo;
            float Quanto(Vector4 q, bool scoglio) => orlo.Sum(p => (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) < 144 ? scoglio ? p.w : 1 - Mathf.Max(p.w, 0) * 3 : 0);
            Vector4 Cerca(bool scoglio) => orlo.Where((p, i) => i % 9 == 0 && Mathf.Cos(p.z) > .6f && M.Distance(new Pt(p.x, p.y), io.At) < 220).OrderByDescending(p => Quanto(p, scoglio)).First();
            Vector4 Altra(int quale)
            {
                var prese = new System.Collections.Generic.List<Vector4>();
                foreach (var p in orlo.Where((p, i) => i % 9 == 0 && Mathf.Cos(p.z) > .3f).OrderByDescending(p => Quanto(p, true)))
                {
                    if (prese.Any(q => (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) < 60 * 60)) continue;
                    prese.Add(p);
                    if (prese.Count == quale) break;
                }
                return prese[^1];
            }
            var naviga = come[0] is "nave" or "costa" or "virata" or "approdo";
            if (naviga)
            {
                gioco.SetLevel(come.Length > 4 ? int.Parse(come[4]) : 9);
                (io.docked, io.dockPort) = (false, null);
                gioco.shelter = 0;
                var qui = come[0] is "costa" or "approdo" ? Cerca(false) : default;
                var via = Enumerable.Range(0, 32).Select(i => new Pt(io.x + System.Math.Sin(i * .1963) * 90, io.z + System.Math.Cos(i * .1963) * 90)).OrderByDescending(p => Geo.ShoreDistance(gioco.world.islands, p)).First();
                if (come[0] == "costa") { io.x = qui.x + System.Math.Sin(qui.z) * 22 - System.Math.Cos(qui.z) * 40; io.z = qui.y + System.Math.Cos(qui.z) * 22 + System.Math.Sin(qui.z) * 40; via = new Pt(io.x + System.Math.Cos(qui.z) * 90, io.z - System.Math.Sin(qui.z) * 90); }
                if (come[0] == "approdo") // dal largo verso la spiaggia, fin dove la nave si ferma
                {
                    io.x = qui.x + System.Math.Sin(qui.z) * 60; io.z = qui.y + System.Math.Cos(qui.z) * 60; io.heading = qui.z + System.Math.PI;
                    via = new Pt(qui.x + System.Math.Sin(qui.z) * 6, qui.y + System.Math.Cos(qui.z) * 6);
                }
                gioco.SailTo(via);
            }
            else { var q = punto = numero > 0 ? Altra(numero) : Cerca(come[0] == "scogli"); vista.centro = new Pt(q.x + System.Math.Sin(q.z) * 5, q.y + System.Math.Cos(q.z) * 5); }
            testo.AppendLine($"{nome} al punto {punto.x:0.#} {punto.y:0.#}");
            var schermo = GetComponent<UnityEngine.UIElements.UIDocument>();
            if (schermo && !Opzioni.Ha("conpulsanti")) schermo.rootVisualElement.style.display = UnityEngine.UIElements.DisplayStyle.None;
            partita.passoFisso = 1 / 30f / Opzioni.Numero("rallenta", 1);
            var fotogrammi = int.Parse(come[3]) * 30;
            for (var i = -90; i < fotogrammi; i++)
            {
                if (come[0] == "virata" && i > 0 && i % 120 == 0) // un colpo di timone ogni quattro secondi
                {
                    var verso = io.heading + (i / 120 % 3 == 0 ? -1.9 : 1.5);
                    gioco.SailTo(new Pt(io.x + System.Math.Sin(verso) * 60, io.z + System.Math.Cos(verso) * 60));
                }
                if (naviga) vista.centro = io.At;
                if (bassa)
                {
                    if (!vista.libera) vista.Libera(true);
                    var largo = float.Parse(come[2]);
                    double si = System.Math.Sin(io.heading), co = System.Math.Cos(io.heading);
                    // La nave si guarda dal fianco e un po' da prua; la costa dal largo, quasi di profilo.
                    var (da, a) = punto != default
                        ? (Posto.Di(new Pt(punto.x + System.Math.Sin(punto.z) * largo * .7 + System.Math.Cos(punto.z) * largo * .7, punto.y + System.Math.Cos(punto.z) * largo * .7 - System.Math.Sin(punto.z) * largo * .7), largo * .22f), Posto.Di(new Pt(punto.x, punto.y), .5f))
                        : (Posto.Di(new Pt(io.x + si * largo * .5 + co * largo, io.z + co * largo * .5 - si * largo), largo * .25f), Posto.Di(io.At, 1.5f));
                    vista.volo.Parti(da, Quaternion.LookRotation(a - da));
                }
                if (i < 0) { yield return null; continue; }
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, $"film_{nome}_{come[1]}_{i:0000}.jpg"), foto.EncodeToJPG(92));
                Destroy(foto);
                yield return null;
            }
            partita.passoFisso = 0;
            var (t0, n0, peggio) = (Time.realtimeSinceStartup, Time.frameCount, 0f);
            yield return null;
            while (Time.realtimeSinceStartup - t0 < 2) { yield return null; peggio = Mathf.Max(peggio, Time.unscaledDeltaTime); }
            testo.Append($"{(Time.frameCount - n0) / (Time.realtimeSinceStartup - t0):0} fps, fotogramma peggiore {peggio * 1000:0.0} ms; ");
            if (bassa) vista.Libera(false);
            if (schermo) schermo.rootVisualElement.style.display = UnityEngine.UIElements.DisplayStyle.Flex;
            testo.Append($"film {string.Join(":", come)}: velocità {io.speed:0.0}, scogli {orlo.Count(p => p.w > .35f)} e sabbia {orlo.Count(p => p.w <= .35f)} punti di costa\n");
        }

        IEnumerator Start()
        {
            var dove = Opzioni.Testo("foto");
            if (string.IsNullOrEmpty(dove) || dove == "1") dove = Path.Combine(Application.persistentDataPath, "foto");
            Directory.CreateDirectory(dove);
            while (Carica.Copre || !partita.mari.mari[0].pronto) yield return null;
            var gioco = partita.gioco;
            var vista = partita.vista;
            var mio = gioco.world.ports.First(p => p.owner == Owner.Player);
            var faro = partita.mari.mari[0].isole.SelectMany(i => i.fari).FirstOrDefault();
            var origine = Chart.OriginOf(1);
            var lato = Chart.SidesOf(1).First();
            var varco = new Pt(origine.x + lato.dx * Chart.Pitch / 2 + (lato.dx == 0 ? Chart.Gates[0] : 0), origine.z + lato.dz * Chart.Pitch / 2 + (lato.dz == 0 ? Chart.Gates[0] : 0));
            var fuori = Chart.SidesOf(1).FirstOrDefault(s => !gioco.shores.Any(c => c.sea.info.number == s.beyond));
            var chiuso = new Pt(origine.x + fuori.dx * Chart.Pitch / 2 + (fuori.dx == 0 ? Chart.Gates[0] : 0), origine.z + fuori.dz * Chart.Pitch / 2 + (fuori.dz == 0 ? Chart.Gates[0] : 0));
            var viste = new (string nome, Pt dove, float campo, int ora, bool mappa)[]
            {
                ("porto", mio.dock, 46, 11, false), ("isola", gioco.world.islands[0].center, 95, 9, false), ("vicino", new Pt(mio.dock.x - 14 * System.Math.Sin(mio.dockHeading), mio.dock.z - 14 * System.Math.Cos(mio.dockHeading)), 14, 15, false),
                ("mare", gioco.Player.At, 30, 12, false), ("tramonto", mio.dock, 60, 20, false), ("notte", mio.dock, 46, 23, false), ("faro", faro?.At ?? mio.dock, 60, 23, false), ("mappa", mio.dock, 700, 12, true),
                ("varco", varco, 110, 10, false), ("varconotte", varco, 110, 23, false), ("pranzo", mio.dock, 34, 12, false), ("varcochiuso", chiuso, 110, 10, false),
                // Solo a richiesta: la mappa con i nomi dei porti e quella con tutti i mari.
                ("marenotte", gioco.Player.At, 30, 23, false), ("marelontano", gioco.Player.At, 110, 23, false), ("mappavicina", mio.dock, 420, 12, true), ("mappalontana", mio.dock, 2600, 12, true),
            };
            var solo = Opzioni.Testo("viste")?.Split(',');
            // "-relitti 1": vicino alla nave le cose perse affondando, e più in là il bottino di un nemico.
            if (Opzioni.Ha("relitti"))
            {
                var io = gioco.Player.At;
                for (var i = 0; i < 5; i++) gioco.world.barrels.Add(new Barrel { id = gioco.world.nextId++, x = io.x + 13 + System.Math.Sin(i * 2.1) * (i < 3 ? 3 : 7), z = io.z + 3 + System.Math.Cos(i * 2.1) * (i < 3 ? 3 : 7), life = 754, own = true, gold = 30 });
                for (var i = 0; i < 2; i++) gioco.world.barrels.Add(new Barrel { id = gioco.world.nextId++, x = io.x - 14 + i * 4, z = io.z + 2 + i, life = 68, gold = 12 });
                for (var i = 0; i < 2; i++) gioco.world.barrels.Add(new Barrel { id = gioco.world.nextId++, x = io.x + 70 + i * 4, z = io.z + 50 + i, life = 76, own = true, gold = 12 });
            }
            var testo = new StringBuilder($"{SystemInfo.graphicsDeviceName} {SystemInfo.graphicsDeviceType} {Screen.width}x{Screen.height}\n");
            // Per le foto si vede tutto, senza nebbia.
            for (var i = 0; i < gioco.vision.explored.Length; i++) gioco.vision.explored[i] = 1;
            gioco.vision.known++;
            testo.Append(partita.mura.Prova(varco) + "\n");
            foreach (var v in viste)
            {
                if (solo != null && !solo.Contains(v.nome)) continue;
                gioco.SetHour(v.ora);
                vista.trascina = true;
                vista.segue = false;
                vista.centro = v.dove;
                if (v.mappa) { vista.mappa = true; vista.Porta(v.dove, v.campo); } else { vista.mappa = false; vista.altezza = v.campo; }
                yield return new WaitForSeconds(5);
                var (t, n, peggio) = (Time.realtimeSinceStartup, Time.frameCount, 0f);
                while (Time.realtimeSinceStartup - t < 5) { peggio = Mathf.Max(peggio, Time.unscaledDeltaTime); yield return null; }
                var fps = (Time.frameCount - n) / (Time.realtimeSinceStartup - t);
                testo.Append($"{v.nome}: {fps:0.0} fps, fotogramma peggiore {peggio * 1000:0.0} ms, {partita.folla.Copie} cose, {partita.folla.Triangoli / 1000} mila triangoli, alleggerito {partita.folla.alleggerito * 100:0}%\n");
                if (Opzioni.Ha("conto"))
                {
                    partita.folla.conto = new List<(string nome, int livello, int copie, int triangoli, bool ombra)>();
                    yield return null;
                    foreach (var c in partita.folla.conto.OrderByDescending(c => c.copie * c.triangoli).Take(14)) testo.Append($"   {c.nome} livello {c.livello}: {c.copie} x {c.triangoli} = {c.copie * c.triangoli / 1000} mila{(c.ombra ? ", ombra" : "")}\n");
                    partita.folla.conto = null;
                }
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, v.nome + ".png"), foto.EncodeToPNG());
                Destroy(foto);
            }
            // "-chi fabbro,donna:23,carretto": da vicino, chi in quel momento ha quel modello.
            foreach (var c in Opzioni.Testo("chi")?.Split(',') ?? new string[0])
            {
                var pezzi = c.Split(':');
                gioco.SetHour(pezzi.Length > 1 ? int.Parse(pezzi[1]) : 11);
                vista.mappa = false; vista.trascina = true; vista.segue = false;
                vista.altezza = pezzi.Length > 2 ? int.Parse(pezzi[2]) : 7;
                Pt? trovato = null;
                partita.gente.pazienza = .05f;
                for (var giro = 0; giro < 2 && trovato == null; giro++)
                    foreach (var p in gioco.world.ports.Where(p => p.sea == mio.sea).OrderBy(p => M.Distance(p.dock, vista.centro)))
                    {
                        vista.centro = p.dock;
                        for (var t = 0f; t < 2.5f && trovato == null; t += Time.unscaledDeltaTime) { trovato = pezzi[0] == "carretto" ? partita.gente.TrovaCarretto() : partita.gente.Trova(pezzi[0], partita.cielo.Buio); yield return null; }
                        if (trovato != null) break;
                    }
                if (trovato == null) { testo.Append(c + ": non trovato\n"); continue; }
                for (var t = 0f; t < 1.5f; t += Time.unscaledDeltaTime) { var ora = pezzi[0] == "carretto" ? partita.gente.TrovaCarretto() : partita.gente.Trova(pezzi[0], partita.cielo.Buio); if (ora is Pt qui) vista.centro = qui; yield return null; }
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, "chi_" + c.Replace(':', '_') + ".png"), foto.EncodeToPNG());
                Destroy(foto);
                testo.Append($"{c}: {partita.gente.Visibili} persone, {partita.folla.Triangoli / 1000} mila triangoli, {1 / Time.smoothDeltaTime:0} fps\n");
            }
            // "-lotte granchio,cannoni:23": una battaglia vera, in sei foto dal primo colpo.
            foreach (var l in Opzioni.Testo("lotte")?.Split(',') ?? new string[0]) yield return Lotta(l.Split(':'), dove, testo);
            foreach (var f in Opzioni.Testo("film")?.Split(',') ?? new string[0]) yield return Film(f.Split(':'), dove, testo);
            // "-voli paese,nave:20,alto": la telecamera libera da posti scelti, con l'ora dopo i due punti.
            foreach (var volo in Opzioni.Testo("voli")?.Split(',') ?? new string[0])
            {
                var pezzi = volo.Split(':');
                gioco.SetHour(pezzi.Length > 1 ? int.Parse(pezzi[1]) : 11);
                var io = gioco.Player;
                var quartiere = partita.mari.mari.SelectMany(m => m.isole).SelectMany(i => i.terra.quarters).First(q => q.port.id == mio.id);
                // Da dove si guarda, a che altezza, verso cosa e a che altezza: in coordinate del gioco.
                var largo = new Pt(M.Sin(mio.dockHeading), M.Cos(mio.dockHeading));
                var (da, alto, verso, altoVerso) = pezzi[0] switch
                {
                    "nave" => (new Pt(io.x + 14, io.z + 11), 5f, io.At, 4f),
                    "ponte" => (new Pt(io.x + 3.5, io.z + 2), 3.6f, io.At, 2f),
                    "alto" => (new Pt(mio.dock.x + 60, mio.dock.z + 60), 55f, quartiere.site, 0f),
                    "mare" => (new Pt(io.x + 14, io.z + 11), 3f, new Pt(io.x + largo.x * 100, io.z + largo.z * 100), 6f),
                    "sole" => (new Pt(mio.dock.x + 12, mio.dock.z + 12), 4f, Posto.DaUnity(Posto.Di(mio.dock) - GameObject.FindFirstObjectByType<Light>().transform.forward * 100), 14f),
                    _ => (new Pt(mio.dock.x - largo.x * 14, mio.dock.z - largo.z * 14), partita.mari.Suolo(new Pt(mio.dock.x - largo.x * 14, mio.dock.z - largo.z * 14)) + 2.4f, new Pt(mio.dock.x - largo.x * 40, mio.dock.z - largo.z * 40), partita.mari.Suolo(new Pt(mio.dock.x - largo.x * 40, mio.dock.z - largo.z * 40)) + 2.5f),
                };
                partita.ferma = false;
                vista.Libera(true);
                Vector3 a = Posto.Di(da, alto), b = Posto.Di(verso, altoVerso);
                vista.volo.Parti(a, Quaternion.LookRotation(b - a));
                yield return new WaitForSeconds(3);
                vista.volo.Parti(a, Quaternion.LookRotation(b - a));
                var (t, n) = (Time.realtimeSinceStartup, Time.frameCount);
                yield return new WaitForSeconds(1.5f);
                testo.Append($"volo {volo}: {(Time.frameCount - n) / (Time.realtimeSinceStartup - t):0} fps, {partita.folla.Copie} cose, {partita.folla.Triangoli / 1000} mila triangoli\n");
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, "volo_" + volo.Replace(':', '_') + ".png"), foto.EncodeToPNG());
                Destroy(foto);
            }
            if (Opzioni.Ha("voli")) { GetComponent<Schermo>().PremiPerProva("scatta foto"); yield return new WaitForSeconds(1.5f); GetComponent<Schermo>().PremiPerProva("chiudi foto"); yield return new WaitForSeconds(.3f); }
            // "-schede nave,porto.negozio": una foto per scheda, su una partita già avviata.
            var schede = Opzioni.Testo("schede")?.Split(',') ?? new string[0];
            if (schede.Length > 0) { Avvia(gioco); gioco.SetHour(13); vista.mappa = false; vista.altezza = 46; vista.centro = gioco.Player.At; }
            foreach (var s in schede)
            {
                GetComponent<Schermo>().Prova(s);
                yield return new WaitForSeconds(s.StartsWith("cerca") || s.StartsWith("rotta") ? 2.5f : .8f);
                if (s.StartsWith("festa"))
                {
                    var schermo = GetComponent<Schermo>();
                    var (t, n, mosse, peggio) = (Time.realtimeSinceStartup, Time.frameCount, schermo.mosse, 0f);
                    while (Time.realtimeSinceStartup - t < 6) { peggio = Mathf.Max(peggio, Time.unscaledDeltaTime); yield return null; }
                    var durata = Time.realtimeSinceStartup - t;
                    testo.Append($"{s}: {(Time.frameCount - n) / durata:0.0} fps, raggi mossi {(schermo.mosse - mosse) / durata:0.0} volte al secondo, fotogramma peggiore {peggio * 1000:0.0} ms\n");
                }
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, "scheda_" + s + ".png"), foto.EncodeToPNG());
                Destroy(foto);
            }
            if (Opzioni.Ha("registra")) { partita.suoni.Salva(Path.Combine(dove, "suoni.wav")); testo.Append("brani: " + string.Join(", ", partita.suoni.passati) + "\n"); }
            File.WriteAllText(Path.Combine(dove, "misure.txt"), testo.ToString());
            Debug.Log("FOTO FINITE\n" + testo);
            Application.Quit();
        }
    }
}
