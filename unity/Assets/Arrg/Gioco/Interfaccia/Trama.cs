using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le conversazioni della storia, lette da `Trama/testi`: nomi, lati e battute stanno tutti lì. Se il file manca, il gioco va avanti senza.</summary>
    public static class Trama
    {
        /// <summary>Nelle prove che guardano altro (-zitta) la storia tace, a meno di chiederla con -trama.</summary>
        public static bool Accesa => Opzioni.Ha("trama") || !Opzioni.Ha("zitta");
        static Json testi;
        static Json Di(string missione)
        {
            if (!Accesa) return Json.Null;
            if (testi == null) { var t = Resources.Load<TextAsset>("Trama/testi"); testi = t != null ? Json.Parse(t.text) : Json.Null; }
            return testi.Items.Find(m => m["id"].text == missione) ?? Json.Null;
        }

        /// <summary>Tutte le scene, per controllare che ogni battuta ci stia.</summary>
        public static IEnumerable<(string id, int quale)> Tutte()
        {
            if (!Accesa) yield break;
            Di("");
            foreach (var m in testi.Items) for (var i = 0; i < m["scene"].Items.Count; i++) yield return (m["id"].text, i);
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
                // Il ritratto ha il nome, o solo la prima parola: la Vedova Scarlatta è "vedova".
                var figura = chi.ToLowerInvariant();
                if (!Personaggio.Esiste(figura)) figura = figura.Split(' ')[0];
                if (p["verso"].text == "giocatore" && Personaggio.Esiste(figura + "fronte")) figura += "fronte";
                return new Battuta(testo, chi, figura, p["lato"].text == "destra");
            }).ToArray();
        }
    }

    /// <summary>La storia tra una missione e l'altra: una scena quando comincia, e per alcune una quando è compiuta.</summary>
    public sealed partial class Sessione
    {
        /// <summary>Per le prove: una scena con i nomi veri, anche se è già stata vista.</summary>
        public Dialogo Scena(string id, int quale) => new Dialogo(Trama.Scena(id, quale, ("porto", mondo.ports.Select(p => p.name).OrderByDescending(n => n.Length).First()), ("isola", mondo.islands.Select(i => i.name).OrderByDescending(n => n.Length).First()), ("scoperte", "50")));
        /// <summary>Le scene da raccontare appena si può, in ordine.</summary>
        readonly List<(string id, int quale)> scene = new List<(string, int)>();
        /// <summary>Il porto di cui parla una scena, quando non è quello della missione.</summary>
        readonly Dictionary<string, string> luoghi = new Dictionary<string, string>();
        static string Segno(string id, int quale) => id + ":" + quale;

        /// <summary>La scena di quando una missione è compiuta, se ce l'ha.</summary>
        static int? AllaFine(string id) => id == Missions.Defeat ? 5 : id == "conquista" || id == "isola-lontana" ? 1 : id == Missions.Book ? 3 : (int?)null;
        /// <summary>La scena con cui si presenta la missione, o il passaggio a cui è arrivata.</summary>
        int Presenta(string id) => id == "livello-5" && !gioco.story ? 1 : gioco.missions.StageOf(id);
        /// <summary>Un ammiraglio parla quando lo si incontra, prima che qualcuno sia a tiro, e quando è battuto.</summary>
        static readonly (string id, int incontro, int battuto)[] Ammiragli = { ("ammiraglio", 2, 3), ("ammiraglio-2", 1, 2), ("finestra-vittoria-finale", 0, 1) };
        const double Incontro = 75;

        /// <summary>Un ammiraglio è battuto: lo racconta la storia, e i numeri della campagna restano in una finestra dopo.</summary>
        void Battuto(int mare)
        {
            (int, bool, Tally) conto = (mare, mare == Seas.Campaign, mondo.tally.Copy());
            if (mare > Ammiragli.Length) { vittoria = conto; return; }
            var (id, _, scena) = Ammiragli[mare - 1];
            if (mare == 1 && !gioco.story) scena++;
            if (Trama.Scena(id, scena) == null || gioco.missions.log.told.Contains(Segno(id, scena))) { vittoria = conto; return; }
            Racconta(id, scena, true);
        }

        void Incontra()
        {
            if (gioco.Player == null) return;
            foreach (var mare in mondo.seas)
            {
                if (mare.beaten || mare.Number > Ammiragli.Length || !(mondo.ShipBy(mare.bossId) is Ship capo) || M.Distance(capo, gioco.Player) > Incontro || !gioco.Sees(capo)) continue;
                var (id, scena, _) = Ammiragli[mare.Number - 1];
                Racconta(id, scena, true);
            }
        }

        public void Racconta(string id, int quale, bool subito = false)
        {
            Riprendi();
            // Un'isola presa a chi è già in fondo al mare: la Vedova Scarlatta non può più commentarla.
            if (id == "isola-lontana" && quale == 1 && mondo.seas.Count > 1 && mondo.seas[1].beaten) return;
            if (gioco.missions.log.told.Contains(Segno(id, quale)) || scene.Contains((id, quale)) || Trama.Scena(id, quale) == null) return;
            if (subito) scene.Insert(0, (id, quale)); else scene.Add((id, quale));
            Attende(id, quale);
        }

        /// <summary>Le scene in attesa, o lasciate a metà, restano nella partita con un "+" davanti: riaprendo si raccontano dall'inizio.</summary>
        const string InAttesa = "+";
        Arrg.Regole.Game ripresa;
        void Riprendi()
        {
            if (ripresa == gioco) return;
            ripresa = gioco;
            scene.Clear();
            foreach (var t in gioco.missions.log.told)
            {
                if (!t.StartsWith(InAttesa)) continue;
                var pezzi = t.Substring(1).Split(new[] { ':' }, 3);
                if (pezzi.Length < 2 || !int.TryParse(pezzi[1], out var quale) || Trama.Scena(pezzi[0], quale) == null) continue;
                if (pezzi.Length > 2) luoghi[pezzi[0]] = pezzi[2];
                scene.Add((pezzi[0], quale));
            }
        }
        void Attende(string id, int quale)
        {
            var segno = InAttesa + Segno(id, quale);
            if (!gioco.missions.log.told.Exists(t => t == segno || t.StartsWith(segno + ":"))) gioco.missions.log.told.Add(segno + (luoghi.TryGetValue(id, out var porto) ? ":" + porto : ""));
        }
        void NonAttende(string id, int quale) { var segno = InAttesa + Segno(id, quale); gioco.missions.log.told.RemoveAll(t => t == segno || t.StartsWith(segno + ":")); }

        /// <summary>Una scena che parla di un porto preciso.</summary>
        void RaccontaDi(string id, string porto)
        {
            if (gioco.missions.log.told.Contains(Segno(id, 0))) return;
            luoghi[id] = porto;
            Racconta(id, 0);
        }

        void SeguiTrama()
        {
            if (dialogo != null || !PuoFesteggiare || !Trama.Accesa || Banco.isola != null || partita.giro != null) return;
            Riprendi();
            var ora = gioco.missions.Current;
            Incontra();
            // Chi l'ha già compiuta quando arriva il suo turno non ha bisogno della presentazione.
            if (Festa == null && feste.Count == 0 && ora != null && !ora.met(gioco))
            {
                // Una partita cominciata prima della storia la sente dall'inizio, e poi riprende da dov'è.
                if (ora.id != "salpa" && !mondo.seas[0].beaten) Racconta("salpa", 0);
                if (ora.id == Missions.Book) Racconta("conquista", 1);
                Racconta(ora.id, Presenta(ora.id));
            }
            if (Festa == null && feste.Count == 0 && mondo.ports.Find(p => gioco.sieges.Exposed(p)) is Port nudo) RaccontaDi("finestra-scudo", nudo.name);
            if (scene.Count == 0) return;
            var (id, quale) = scene[0];
            scene.RemoveAt(0);
            var m = Missions.By(id);
            if (m != null && id != "salpa" && quale <= (id == Missions.Book ? 2 : 0) && gioco.missions.log.met.Contains(id)) { NonAttende(id, quale); return; }
            var porto = m?.aim?.Invoke(gioco) is Aim a ? M.Least(mondo.ports, p => M.Distance(p.dock, a.at)) : gioco.NearestPort();
            var isola = mondo.islands.Find(i => i.id == porto.islandId);
            var fine = id == "finestra-vittoria-finale" && quale == 1;
            var battute = Trama.Scena(id, quale, ("porto", luoghi.TryGetValue(id, out var nome) ? nome : porto.name), ("isola", isola?.name ?? ""), ("scoperte", $"{gioco.study.points:0}"));
            // Chi ha già riparato la nave non si sente dire che è malconcia.
            if (id == "porto" && gioco.Player is Ship sana && sana.hp >= Arrg.Regole.Data.StatsFor(sana).maxHp)
                battute = battute.Select(b => new Battuta(b.testo.Replace("Con una nave malconcia non si trovano tesori. Torniamo al molo: lì si ripara gratis.", "Torniamo al molo: se la nave è malconcia, lì si ripara gratis."), b.nome, b.ritratto, b.destra)).ToArray();
            // Chi è affondato a stiva e forziere vuoti ritrova solo un barile in regalo: non si parla di metà dell'oro.
            if (id == Missions.Defeat && quale == 4 && mondo.barrels.FindAll(b => b.own) is var persi && persi.Count == 1 && persi[0].good == null && persi[0].gold == 10)
                battute = battute.Select(b => b.testo.StartsWith("Metà dell'oro") ? new Battuta("Laggiù, però, galleggia ancora un nostro barile.", b.nome, b.ritratto, b.destra) : b).ToArray();
            dialogo = new Dialogo(battute, () =>
            {
                NonAttende(id, quale);
                gioco.missions.log.told.Add(Segno(id, quale));
                partita.SalvaPresto();
                if (fine) vittoria = (Seas.Campaign, true, mondo.tally.Copy());
            });
            partita.SalvaPresto();
        }
    }
}
