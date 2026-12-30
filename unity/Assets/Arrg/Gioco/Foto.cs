using System.Collections;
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

        IEnumerator Start()
        {
            var dove = Opzioni.Testo("foto");
            if (string.IsNullOrEmpty(dove) || dove == "1") dove = Path.Combine(Application.persistentDataPath, "foto");
            Directory.CreateDirectory(dove);
            while (!partita.mari.mari[0].pronto) yield return null;
            var gioco = partita.gioco;
            var vista = partita.vista;
            var mio = gioco.world.ports.First(p => p.owner == Owner.Player);
            var faro = partita.mari.mari[0].isole.SelectMany(i => i.fari).FirstOrDefault();
            var viste = new (string nome, Pt dove, float campo, int ora, bool mappa)[]
            {
                ("porto", mio.dock, 46, 11, false), ("isola", gioco.world.islands[0].center, 95, 9, false), ("vicino", new Pt(mio.dock.x - 14 * System.Math.Sin(mio.dockHeading), mio.dock.z - 14 * System.Math.Cos(mio.dockHeading)), 14, 15, false),
                ("mare", gioco.Player.At, 30, 12, false), ("tramonto", mio.dock, 60, 20, false), ("notte", mio.dock, 46, 23, false), ("faro", faro?.At ?? mio.dock, 60, 23, false), ("mappa", mio.dock, 700, 12, true),
            };
            var solo = Opzioni.Testo("viste")?.Split(',');
            var testo = new StringBuilder($"{SystemInfo.graphicsDeviceName} {SystemInfo.graphicsDeviceType} {Screen.width}x{Screen.height}\n");
            // Per le foto si vede tutto, senza nebbia.
            for (var i = 0; i < gioco.vision.explored.Length; i++) gioco.vision.explored[i] = 1;
            gioco.vision.known++;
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
                testo.Append($"{v.nome}: {fps:0.0} fps, fotogramma peggiore {peggio * 1000:0.0} ms, {partita.folla.Copie} cose, {partita.folla.Triangoli / 1000} mila triangoli\n");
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
                for (var t = 0f; t < 1.5f; t += Time.unscaledDeltaTime) { var ora = pezzi[0] == "carretto" ? trovato : partita.gente.Trova(pezzi[0], partita.cielo.Buio); if (ora is Pt qui) vista.centro = qui; yield return null; }
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, "chi_" + c.Replace(':', '_') + ".png"), foto.EncodeToPNG());
                Destroy(foto);
                testo.Append($"{c}: {partita.gente.Visibili} persone, {partita.folla.Triangoli / 1000} mila triangoli, {1 / Time.smoothDeltaTime:0} fps\n");
            }
            // "-schede nave,porto.negozio": una foto per scheda, su una partita già avviata.
            var schede = Opzioni.Testo("schede")?.Split(',') ?? new string[0];
            if (schede.Length > 0) { Avvia(gioco); gioco.SetHour(13); vista.mappa = false; vista.altezza = 46; vista.centro = gioco.Player.At; }
            foreach (var s in schede)
            {
                GetComponent<Schermo>().Prova(s);
                yield return new WaitForSeconds(s.StartsWith("cerca") || s.StartsWith("rotta") ? 2.5f : .8f);
                yield return new WaitForEndOfFrame();
                var foto = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(dove, "scheda_" + s + ".png"), foto.EncodeToPNG());
                Destroy(foto);
            }
            File.WriteAllText(Path.Combine(dove, "misure.txt"), testo.ToString());
            Debug.Log("FOTO FINITE\n" + testo);
            Application.Quit();
        }
    }
}
