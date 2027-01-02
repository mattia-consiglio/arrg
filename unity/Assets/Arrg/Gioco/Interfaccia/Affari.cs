using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Un contrabbando da confermare: il giro com'è se si accetta. Si vede sulla mappa, ma la nave non lo segue ancora.</summary>
    public sealed class Affare
    {
        public Good merce;
        public int da, a;
        public Route giro;
    }

    /// <summary>I numeri di un affare, per decidere.</summary>
    public sealed class Proposta
    {
        public Affare affare;
        /// <summary>Il porto nemico dei due, e la sua tappa.</summary>
        public Port porto, da, a;
        public Stop tappa;
        /// <summary>La tappa prima è un porto del giocatore, dove aspettare il buio.</summary>
        public bool aspetta;
        public Forecast conto;
        public RoutePlan piano;
        /// <summary>Il porto ha navi di guardia che possono inseguire.</summary>
        public bool insegue;
    }

    public sealed partial class Sessione
    {
        public Affare affare;

        /// <summary>I porti nemici conosciuti che vendono una merce di contrabbando, dal meno caro.</summary>
        public List<Port> Contrabbandieri(Good g) => mondo.ports.Where(p => gioco.Smuggles(p.id) && Smuggling.OffersOf(p).Contains(g)).OrderBy(p => Smuggling.CostOf(g, p)).ToList();

        /// <summary>La rotta da disegnare sulla mappa: quella in modifica, o come diventerebbe.</summary>
        public Route InMostra => InModifica == null ? null : affare?.giro ?? InModifica;

        void Proponi(Route r, Good g, int da, int a, Stop come = null)
        {
            var nemico = mondo.PortBy(da).owner == Owner.Enemy ? da : a;
            var tappe = Itinerary.WithTrip(r.stops, g, da, a, id => mondo.PortBy(id));
            if (come != null) foreach (var t in tappe) if (t.portId == nemico) (t.dose, t.dark) = (come.dose, come.dark);
            tappe = Itinerary.HomeFirst(tappe, id => mondo.PortBy(id));
            if (tappe == null) return;
            presa = (g, da);
            affare = new Affare { merce = g, da = da, a = a, giro = r.With(tappe) };
            Inquadra();
        }

        /// <summary>Quanta merce e a che ora, prima di confermare.</summary>
        public void Cautela(double dose, bool buio)
        {
            if (affare == null || InModifica == null) return;
            Proponi(InModifica, affare.merce, affare.da, affare.a, new Stop(0) { dose = dose, dark = buio });
        }

        public Proposta Proposta()
        {
            var nave = affare == null ? null : gioco.fleet.ShipOf(affare.giro);
            if (nave == null) return null;
            Port da = mondo.PortBy(affare.da), a = mondo.PortBy(affare.a), porto = da.owner == Owner.Enemy ? da : a;
            // Il porto può cambiare padrone mentre si decide.
            if (porto.owner != Owner.Enemy) return null;
            var tappe = affare.giro.stops;
            var i = tappe.FindIndex(t => t.portId == porto.id);
            var piano = gioco.fleet.Plan(affare.giro);
            return new Proposta
            {
                affare = affare, da = da, a = a, porto = porto, tappa = tappe[i], piano = piano, conto = Advice.Tell(gioco, nave, tappe, piano.seconds),
                aspetta = mondo.PortBy(tappe[(i + tappe.Count - 1) % tappe.Count].portId).owner == Owner.Player, insegue = gioco.GuardsOf(porto.id).Any(n => n.category != Category.Tower),
            };
        }

        public void Conferma()
        {
            var fatto = affare;
            (affare, presa) = (null, null);
            if (fatto != null) Tappe(fatto.giro.id, fatto.giro.stops);
            Inquadra();
        }

        // --- Missioni ---

        /// <summary>Quanto resta a schermo una missione compiuta: la festa, oppure il solo avviso.</summary>
        const float SecondiFesta = 14, SecondiAvviso = 8;
        /// <summary>La missione di cui il giocatore ha chiesto dove si compie.</summary>
        public string mostrata;
        /// <summary>La missione verso cui il dito sta guidando perché lo si è chiesto con "Portami lì".</summary>
        public string guidata;
        /// <summary>Le missioni in cui la guida è stata ignorata apposta. Dopo la seconda tace in tutte, finché non la si richiama con "Portami lì".</summary>
        readonly List<string> ignorate = Opzioni.Ha("foto") || Opzioni.Ha("robot") ? new List<string>() : PlayerPrefs.GetString(Ignorate, "").Split(',').Where(x => x != "").ToList();
        const string Ignorate = "guida ignorata";
        const int Basta = 2;
        void SalvaIgnorate() { if (!Opzioni.Ha("foto") && !Opzioni.Ha("robot")) { PlayerPrefs.SetString(Ignorate, string.Join(",", ignorate)); PlayerPrefs.Save(); } }
        /// <summary>In una partita nuova la guida ricomincia da capo.</summary>
        public static void DimenticaIgnorate() => PlayerPrefs.DeleteKey(Ignorate);
        public bool Tace(Mission m) => guidata != m.id && (Lunga(m) || ignorate.Count >= Basta || ignorate.Contains(m.id));
        public void Ignora(Mission m)
        {
            if (guidata == m.id) guidata = null;
            if (Lunga(m) || ignorate.Contains(m.id)) return;
            ignorate.Add(m.id);
            SalvaIgnorate();
        }
        /// <summary>Le missioni con un conto da riempire e quelle dal terzo capitolo in poi durano a lungo: lì il dito c'è solo per chi lo chiede.</summary>
        public static bool Lunga(Mission m) => m.chapter > 1 || m.progress != null;
        /// <summary>Missioni compiute da annunciare, la prima è quella a schermo.</summary>
        readonly List<string> feste = new List<string>();
        float festaResta;
        /// <summary>Una missione si è compiuta in una scheda: se la prossima è altrove, si indica come uscirne.</summary>
        public bool esci;
        /// <summary>Vero se c'è una scheda aperta.</summary>
        public Func<bool> schedaAperta = () => false;

        /// <summary>Le missioni in corso, la principale per prima.</summary>
        public List<Mission> InCorso { get { var m = gioco.missions; var tutte = m.Sides; if (m.Current != null) tutte.Insert(0, m.Current); return tutte; } }
        /// <summary>Quella in vista: finita la storia, la prima accettata.</summary>
        public Mission Seguita { get { var tutte = InCorso; return tutte.Find(m => m.id == mostrata) ?? tutte.FirstOrDefault(); } }

        /// <summary>Porta la visuale su un punto, sulla mappa o nel gioco.</summary>
        public void Guida(Pt dove) { if (vista.mappa) vista.Porta(dove, 420); else vista.Visita(dove); }

        /// <summary>La mette in vista e porta la visuale dove si compie: da lì il dito indica cosa toccare.</summary>
        public void MostraMissione(string id)
        {
            var m = InCorso.Find(x => x.id == id);
            if (m == null) return;
            mostrata = guidata = id;
            // Chi chiede aiuto lo rivuole anche dopo.
            if (ignorate.Remove(id)) SalvaIgnorate();
            var meta = m.aim?.Invoke(gioco);
            if (meta == null) { if (!m.Story) Dici("Adesso non ce ne sono in giro: torneranno tra poco", 4); return; }
            Guida(meta.at);
            if (meta.shipId != null) partita.scelta = meta.shipId;
        }
        public void Accetta(string id) { if (gioco.missions.Accept(id)) Racconta(id, 0, true); Salva(); }
        public void Abbandona(string id) { gioco.missions.Leave(id); if (mostrata == id) mostrata = null; Salva(); }
        public bool Riscuoti(string id)
        {
            var premio = Fatto(gioco.missions.Claim(id));
            if (premio != null) partita.suoni.Premio();
            return premio != null;
        }
        /// <summary>Perché adesso un premio non si può riscuotere, null se si può.</summary>
        public string Impedisce(Mission m)
        {
            var (che, serve, libero) = gioco.missions.Problem(m);
            return che == ClaimProblem.None ? null : che == ClaimProblem.Hold ? $"Servono {Pezzi.Decimale(serve)} posti in stiva, liberi {Math.Floor(libero):0}" : che == ClaimProblem.Gear ? $"Serve la nave al livello {serve:0}" : "La tua nave è affondata";
        }

        void Compiuta(string id) { if (AllaFine(id) is int fine) Racconta(id, fine, true); feste.Add(id); esci = schedaAperta(); }
        /// <summary>Si annuncia quando non copre un combattimento, una scheda, la mappa o un'altra festa: finché aspetta, il suo tempo non passa.</summary>
        bool PuoFesteggiare => dialogo == null && gioco.ambush == null && livelloNuovo == null && vittoria == null && lontano == null && gioco.Player != null && !gioco.InBattle && !schedaAperta() && InModifica == null && !vista.mappa;
        public Mission Festa => festaResta > 0 && PuoFesteggiare && feste.Count > 0 && !gioco.missions.log.claimed.Contains(feste[0]) ? Missions.By(feste[0]) : null;
        /// <summary>Per le foto: annuncia una missione anche se non è compiuta.</summary>
        /// <summary>Una missione è compiuta, ma il suo avviso aspetta che si chiuda ciò che è aperto.</summary>
        public bool FestaInAttesa => Festa == null && feste.Count > 0 && !gioco.missions.log.claimed.Contains(feste[0]);
        public void ProvaFesta(string id) { ChiudiFesta(); feste.Insert(0, id); festaResta = SecondiFesta; }
        public void ChiudiFesta() { if (feste.Count > 0) feste.RemoveAt(0); festaResta = 0; }
        void Festeggia(float dt)
        {
            if (feste.Count == 0) return;
            // Riscossa dal forziere mentre aspettava: non c'è più niente da annunciare.
            if (gioco.missions.log.claimed.Contains(feste[0])) { ChiudiFesta(); return; }
            if (!PuoFesteggiare) return;
            if (festaResta > 0)
            {
                // Chi non risponde ritrova il premio nel forziere.
                if ((festaResta -= dt) <= 0) ChiudiFesta();
                return;
            }
            festaResta = partita.scelte.feste ? SecondiFesta : SecondiAvviso;
            if (partita.scelte.feste) partita.suoni.Compiuta();
        }
    }
}
