using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le conversazioni della storia, lette da `Trama/testi`: nomi, lati e battute stanno tutti lì. Se il file manca, il gioco va avanti senza.</summary>
    public static class Trama
    {
        /// <summary>I testi si vedono nel gioco solo quando sono approvati; prima, solo nelle prove con -trama.</summary>
        const bool Approvati = false;
        static bool Accesa => Approvati || Opzioni.Ha("trama");
        static Json testi;
        static Json Di(string missione)
        {
            if (!Accesa) return Json.Null;
            if (testi == null) { var t = Resources.Load<TextAsset>("Trama/testi"); testi = t != null ? Json.Parse(t.text) : Json.Null; }
            return testi.Items.Find(m => m["id"].text == missione) ?? Json.Null;
        }

        /// <param name="quale">La scena, da 0, nell'ordine del file.</param>
        /// <param name="valori">Ciò che va al posto delle parti tra graffe.</param>
        public static Battuta[] Scena(string missione, int quale, params (string nome, string valore)[] valori)
        {
            var scene = Di(missione)["scene"].Items;
            if (quale >= scene.Count) return null;
            return scene[quale]["paragrafi"].Items.Select(p =>
            {
                var testo = p["testo"].text;
                foreach (var (n, v) in valori) testo = testo.Replace("{" + n + "}", v);
                var chi = p["chi"].text;
                // A chi gioca il personaggio parla guardandolo, se c'è il ritratto apposta.
                var figura = chi.ToLowerInvariant();
                if (p["verso"].text == "giocatore" && Personaggio.Esiste(figura + "fronte")) figura += "fronte";
                return new Battuta(testo, chi, figura, p["lato"].text == "destra");
            }).ToArray();
        }
    }

    /// <summary>La storia tra una missione e l'altra: una scena quando comincia, e per alcune una quando è compiuta.</summary>
    public sealed partial class Sessione
    {
        /// <summary>Le scene da raccontare appena si può, in ordine.</summary>
        readonly List<(string id, int quale)> scene = new List<(string, int)>();
        static string Segno(string id, int quale) => id + ":" + quale;

        /// <summary>La scena di quando una missione è compiuta, se ce l'ha.</summary>
        static int? AllaFine(string id, bool storia) => id == Missions.Defeat ? 5 : id == "conquista" || id == "ammiraglio-2" ? 1 : id == "ammiraglio" ? (storia ? 2 : 3) : (int?)null;

        public void Racconta(string id, int quale, bool subito = false)
        {
            if (gioco.missions.log.told.Contains(Segno(id, quale)) || scene.Contains((id, quale)) || Trama.Scena(id, quale) == null) return;
            if (subito) scene.Insert(0, (id, quale)); else scene.Add((id, quale));
        }

        void SeguiTrama()
        {
            if (dialogo != null || !PuoFesteggiare || Opzioni.Ha("zitta") && !Opzioni.Ha("trama")) return;
            var ora = gioco.missions.Current;
            // Chi l'ha già compiuta quando arriva il suo turno non ha bisogno della presentazione.
            if (Festa == null && feste.Count == 0 && ora != null && !ora.met(gioco)) Racconta(ora.id, 0);
            if (scene.Count == 0) return;
            var (id, quale) = scene[0];
            scene.RemoveAt(0);
            var m = Missions.By(id);
            if (quale == 0 && m != null && gioco.missions.log.met.Contains(id)) return;
            gioco.missions.log.told.Add(Segno(id, quale));
            var porto = m?.aim?.Invoke(gioco) is Aim a ? M.Least(mondo.ports, p => M.Distance(p.dock, a.at)) : gioco.NearestPort();
            dialogo = new Dialogo(Trama.Scena(id, quale, ("porto", porto.name), ("scoperte", $"{gioco.study.points:0}")));
            partita.SalvaPresto();
        }
    }
}
