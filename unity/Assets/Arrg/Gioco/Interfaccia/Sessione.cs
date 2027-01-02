using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using EventType = Arrg.Regole.EventType;

namespace Arrg.Gioco
{
    /// <summary>Cosa si sta cercando sulla mappa.</summary>
    public sealed class Ricerca
    {
        public enum Cosa { Merci, Navi, Mostri }
        public Cosa cosa;
        public Good? merce;
        /// <summary>Livello esatto, null per tutti.</summary>
        public int? livello;
        /// <summary>Il nemico toccato sulla mappa.</summary>
        public string toccato;
    }

    /// <summary>Ciò che l'interfaccia sa oltre alle regole: messaggi, schede aperte, rotta in modifica, ricerca. E gli ordini dei pulsanti.</summary>
    public sealed partial class Sessione
    {
        /// <summary>Da quanti secondi in su una rotta è lunga.</summary>
        const float LungoViaggio = 15;
        const float SecondiBottino = 6;
        const int RigheBottino = 7;
        static readonly string[] Bussola = { "nord", "nord-est", "est", "sud-est", "sud", "sud-ovest", "ovest", "nord-ovest" };

        public readonly Partita partita;
        public Arrg.Regole.Game gioco => partita.gioco;
        public World mondo => partita.gioco.world;
        public Vista vista => partita.vista;
        /// <summary>La nave del giocatore, o com'era quando è affondata.</summary>
        public Ship Nave => gioco.Captain;

        public sealed class Riga { public int id; public string icona, nome; public double quanto; public bool piena; public float resta; }
        public readonly List<Riga> bottino = new List<Riga>();
        public string messaggio;
        float messaggioResta;
        internal float livelloResta;
        int righe;
        public int? livelloNuovo;
        public (int mare, bool finale, Tally conto)? vittoria;
        public (Arrg.Regole.Absence via, double casse)? lontano;
        public Bill manca;

        public int? rotta, scelto;
        public (Good merce, int? da)? presa;
        public Ricerca ricerca;
        public bool salto;

        public Sessione(Partita partita) { this.partita = partita; }

        // --- Messaggi ---

        /// <summary>Un incasso di tutti i giorni: con un menu aperto non si mostra, coprirebbe ciò che si legge.</summary>
        public bool messaggioMinore;
        public void Dici(string testo, float secondi = 2.6f, bool minore = false)
        {
            // Un messaggio importante non viene coperto da quello dopo.
            if (messaggio != null && messaggioResta > 2.6f && secondi <= 2.6f) return;
            (messaggio, messaggioResta, messaggioMinore) = (testo, secondi, minore);
        }

        void Carica(string icona, string nome, double quanto, bool piena = false)
        {
            bottino.Add(new Riga { id = ++righe, icona = icona, nome = nome, quanto = Math.Floor(quanto), piena = piena, resta = SecondiBottino });
            if (bottino.Count > RigheBottino) bottino.RemoveAt(0);
        }

        /// <summary>Si sta spiegando la prima sconfitta.</summary>
        public Dialogo dialogo;

        public void Avanza(float dt)
        {
            if (messaggio != null && (messaggioResta -= dt) <= 0) messaggio = null;
            if (gioco.ambush != null)
            {
                Riponi();
                (messaggio, partita.scelta) = (null, null);
                if (gioco.ambush.Talks && dialogo == null)
                {
                    var detto = Trama.Scena(Missions.Defeat, gioco.ambush.Talk);
                    if (detto == null) gioco.GoOn(); else dialogo = new Dialogo(detto, gioco.GoOn);
                }
            }
            // In battaglia la finestra coprirebbe i comandi: aspetta che finisca.
            if (livelloNuovo != null && !gioco.InBattle && (livelloResta -= dt) <= 0) livelloNuovo = null;
            foreach (var r in bottino) r.resta -= dt;
            bottino.RemoveAll(r => r.resta <= 0);
            SeguiTrama();
            if (dialogo == null) Festeggia(dt);
            // Avvicinando la mappa durante la ricerca si torna al gioco: il pannello si chiude, la caccia in corso continua.
            if ((ricerca != null || rotta != null) && !vista.mappa) Riponi();
        }

        public string NomePorto(int id) => mondo.PortBy(id).name;
        static string NomeDi(Category c) => Data.Of(c).name;

        public void Succede(GameEvent e)
        {
            // Su un'isola di prova si guarda solo l'isola: niente premi, missioni e avvisi di gioco.
            if (Banco.isola != null) return;
            switch (e.type)
            {
                case EventType.Pickup: Carica("gold", "oro", e.gold); break;
                case EventType.Xp: Dici($"+{e.amount:0} XP"); break;
                case EventType.LevelUp: livelloNuovo = e.level; livelloResta = 8; if (gioco.InBattle) Dici($"La nave è salita al livello {e.level}", 3); if (e.level == Data.LearningLevel + 1) Racconta("finestra-livello-4", 0, true); if (e.level == Research.OpensAt) Racconta("finestra-livello-3", 0, true); break;
                case EventType.Resurfaced: Dici($"{NomeDi(e.ship.category)} {(e.ship.category == Category.Ward ? "riemerso" : "riemersa")}: torna con te", 4); break;
                case EventType.SafeWater: if (e.flag || gioco.Player?.path.Count > 0) Dici(e.flag ? "Zona sicura: qui nessuno ti attacca" : "Lasci la zona sicura", minore: true); break;
                case EventType.Collected: Dici($"+{Pezzi.Soldi(e.gold)} oro dalla cassa del porto", minore: true); break;
                case EventType.Conquered: Dici($"Hai conquistato {e.port.name}!", 5); break;
                case EventType.Sold: Dici(e.flag ? $"Raccolta arrivata a {NomePorto(e.portId)}: +{Pezzi.Soldi(e.gold)} oro, ora è tuo" : $"+{Pezzi.Soldi(e.gold)} oro da una rotta", e.flag ? 4 : 2.6f, !e.flag); break;
                case EventType.Built when e.flag: Dici($"Riparata da sola: {(e.category == Category.Cargo ? "mercantile" : NomeDi(e.category).ToLower())}, a {NomePorto(e.portId)}", 4); break;
                case EventType.Built: Dici($"Il cantiere ha varato {(e.category == Category.Cargo ? "un mercantile" : NomeDi(e.category).ToLower())} per {NomePorto(e.portId)}", 4); break;
                case EventType.SuspendedRoute: Dici("Mercantile abbattuto due volte di fila: la riparazione automatica è sospesa", 7); break;
                case EventType.SuspendedGarrison: Dici($"Due navi abbattute di fila: la difesa fissa di {NomePorto(e.portId)} è sospesa", 7); break;
                case EventType.ShipSold: Dici($"Nave venduta a {NomePorto(e.portId)}: +{Pezzi.Soldi(e.gold)} oro", 5); break;
                case EventType.Hid: Dici("Nessuno ti vede più. Se attacchi, ricompari", 4); break;
                case EventType.Stood: Dici("Ultima resistenza!", 4); break;
                case EventType.Risen: Dici($"{NomeDi(e.category)} {(e.category == Category.Ward ? "risorto" : "risorta")}: combatte per te per {Regole.Game.RisenLasts:0} secondi", 4); break;
                case EventType.Washed: Dici($"Le onde hanno riportato parte del carico a {NomePorto(e.portId)}", 6); break;
                case EventType.Doubled: Dici($"Carico raddoppiato a {NomePorto(e.portId)}: +{e.amount:0} {Pezzi.Piccolo(e.good)}", minore: true); break;
                case EventType.Sunk when e.ship.risen > 0: Dici($"{NomeDi(e.ship.category)}: di nuovo sul fondo", minore: true); break;
                case EventType.Raided: Dici("Un tuo mercantile è sotto attacco!", 4); break;
                case EventType.Sunk when e.ship.owner == Owner.Player && e.ship.id != mondo.playerId:
                    if (gioco.LaidBy(e.ship.id) is Laid guasta) Dici($"{(e.ship.category == Category.Cargo ? "Un tuo mercantile è stato abbattuto" : $"{NomeDi(e.ship.category)} {(e.ship.category == Category.Ward ? "abbattuto" : "abbattuta")}")}: aspetta le riparazioni a {NomePorto(guasta.portId)}", 6);
                    else Dici(e.ship.category == Category.Tower ? "Una tua torre è distrutta" : e.ship.category == Category.Cargo ? "Un tuo mercantile è affondato" : $"{NomeDi(e.ship.category)} della tua flotta {(e.ship.category == Category.Ward ? "affondato" : "affondata")}", 5);
                    break;
                case EventType.Smuggled:
                    var dove = NomePorto(e.portId);
                    if (e.text != null) Dici($"{dove} si fida di più: ora sei {e.text}. Prezzi migliori", 5);
                    else if (e.amount > 0) Dici($"Contrabbando a {dove}: {e.amount:0} {Pezzi.Piccolo(e.good)} per {Pezzi.Prezzo(e.paid)} oro{(e.gold > 0 ? $", venduta merce per {Pezzi.Soldi(e.gold)}" : "")}");
                    else Dici($"Contrabbando a {dove}: +{Pezzi.Soldi(e.gold)} oro");
                    break;
                case EventType.Caught: Dici($"Contrabbando scoperto a {NomePorto(e.portId)}! Carico perduto{(e.paid > 0 ? $" con {Pezzi.Prezzo(e.paid)} oro" : "")}, la fiducia cala{(e.flag ? ". Lo inseguono!" : "")}", 7); break;
                case EventType.Dry: Dici("Palle finite! Tocca il pulsante delle palle per farne altre", 6); break;
                case EventType.Restocked: Dici($"+{e.amount:0} palle dal magazzino di {NomePorto(e.portId)}", 3); break;
                case EventType.Mission: Compiuta(e.text); break;
                case EventType.RanOut: Dici($"{Pezzi.Nome(e.good)}: scorta finita, l'umore cala", 4); break;
                case EventType.Repelled: Dici($"{NomePorto(e.portId)} è salvo!", 5); break;
                case EventType.Plundered: if (e.amount >= 1) RaccontaDi("finestra-saccheggio", NomePorto(e.portId)); Dici($"{NomePorto(e.portId)} saccheggiato: {(e.amount >= 1 ? "perso un quarto delle merci" : "il magazzino era vuoto")}, produzione ferma per {Sieges.PlunderHalt / 60:0} minuti. Il porto resta tuo", 8); break;
                case EventType.Lost: Dici($"Hai perso {NomePorto(e.portId)}. Puoi riconquistarlo", 7); break;
                case EventType.Lair:
                    var covo = mondo.lairs.Find(l => l.id == e.lairId);
                    var qui = covo.shipId == null ? null : gioco.lairs.ResidentOf(covo);
                    Dici(qui != null ? $"Acque di mostri! {NomeDi(qui.category)}, livello {qui.level}" : "Covo vuoto: qui tornerà un mostro", 4);
                    break;
                case EventType.Loot:
                    if (e.amount > 0) Carica(Pezzi.Ic(e.good), Pezzi.Piccolo(e.good), e.amount, e.flag);
                    else Dici($"Stiva piena: {Pezzi.Nome(e.good)} resta in mare", 3);
                    break;
                case EventType.Brawl:
                    var io = gioco.Player;
                    if (io != null) Dici($"Cannonate a {Bussola[((int)Math.Round(Math.Atan2(e.at.x - io.x, io.z - e.at.z) / (Math.PI / 4)) + 8) % 8]}: Marina e Bucanieri si danno battaglia", 6);
                    break;
                case EventType.United: Dici("Marina e Bucanieri si alleano contro di te!", 5); break;
                case EventType.Boss when e.sea == 1 && Trama.Scena("ammiraglio", 1) != null: Racconta("ammiraglio", 1); break;
                case EventType.Boss: Dici($"{Pezzi.Grande(Seas.Of(e.sea).admiral)} è in mare! Cerca la corona sulla mappa", 9); break;
                case EventType.BossBeaten: Battuto(e.sea); break;
                case EventType.Spotted:
                    partita.scelta = e.shipId;
                    Dici(e.flag ? $"{NomeDi(mondo.ShipBy(e.shipId).category)} in vista" : "Nemico in vista: si attacca!", 4);
                    break;
                case EventType.Vanished: Dici("Non c'è più: qualcun altro l'ha affondata", 4); break;
                case EventType.Flees: if (gioco.Player?.targetId == e.shipId) { partita.scelta = e.shipId; Dici("Il nemico scappa"); } break;
                case EventType.Escaped: if (partita.scelta == e.shipId) partita.scelta = null; Dici("Il nemico si è salvato"); break;
                case EventType.LostInterest: Dici("Ha smesso di inseguirti"); break;
                case EventType.Lesson:
                    if (e.flag) dialogo = new Dialogo(Trama.Scena(Missions.Defeat, 4) ?? Schermo.Lezione);
                    break;
                case EventType.Respawn when gioco.ambush != null: break;
                case EventType.Respawn: Dici(mondo.barrels.Exists(b => b.own) ? (mondo.ships.Exists(n => n.post?.kind == PostKind.Follow) ? "Riparti dal porto con la tua squadra, che intanto si ripara. Metà del carico è in mare dove sei affondato: lo trovi sulla mappa" : "Riparti dal porto. Metà del tuo carico è in mare dove sei affondato: lo trovi sulla mappa") : $"Riparti da {gioco.NearestPort().name}, livello {gioco.Player?.level}", 5); break;
            }
        }

        // --- Mappa ---

        public void ApriMappa() { vista.ApriChiudi(); if (!vista.mappa) Riponi(); }
        public void Centra() { vista.Torna(); vista.guardata = null; Riponi(); }
        /// <summary>Chiude ciò che stava accanto alla mappa.</summary>
        public void Riponi() { rotta = null; presa = null; affare = null; scelto = null; ricerca = null; }
        public void Cerca(Ricerca r)
        {
            Riponi();
            ricerca = r;
            if (r != null && !vista.mappa) vista.ApriChiudi();
        }
        public void Mostra(Pt dove) => vista.Porta(dove, Mathf.Min(420, vista.Tutto));
        public void MostraMare(int numero)
        {
            if (!vista.mappa) vista.ApriChiudi();
            Riponi();
            vista.Porta(Chart.OriginOf(numero), (float)Chart.Pitch * 1.05f);
        }

        // --- Ricerca e caccia ---

        /// <summary>Ciò che la mappa evidenzia: solo con un livello scelto, altrimenti sarebbe coperta di segni.</summary>
        public List<Found> Trovati()
        {
            if (ricerca == null || ricerca.cosa == Ricerca.Cosa.Merci || ricerca.livello == null) return new List<Found>();
            return (ricerca.cosa == Ricerca.Cosa.Navi ? Finder.EnemyShips(gioco) : Finder.Lairs(gioco)).FindAll(f => f.level == ricerca.livello);
        }
        public Found Toccato() => ricerca?.toccato == null ? null : Finder.EnemyShips(gioco).Concat(Finder.Lairs(gioco)).FirstOrDefault(f => f.key == ricerca.toccato);
        public List<Found> Segnati()
        {
            var tutti = Trovati();
            var uno = Toccato();
            if (uno != null && !tutti.Exists(f => f.key == uno.key)) tutti.Add(uno);
            return tutti;
        }
        /// <summary>Raggiunge un nemico o un mostro senza attaccarlo, anche se si sposta.</summary>
        public void Raggiungi(Found f)
        {
            if (!gioco.Hunt(f.shipId, f.lairId, true)) return;
            if (ricerca != null) ricerca.toccato = f.key;
            if (gioco.quarry != null) Dici($"Si salpa verso {(f.category is Category c ? NomeDi(c) : "il covo")}");
        }
        /// <summary>Chiude la mappa e va ad attaccare chi si è trovato: subito se è in vista, altrimenti appena lo si vede.</summary>
        public void Caccia(Found f)
        {
            if (!gioco.Hunt(f.shipId, f.lairId)) return;
            Riponi();
            partita.scelta = null;
            vista.mappa = false;
            vista.Torna();
        }
        public Ship Preda => gioco.quarry == null ? null : mondo.ShipBy(gioco.quarry.shipId ?? mondo.lairs.Find(l => l.id == gioco.quarry.lairId)?.shipId);
        /// <summary>Le zone di mare da disegnare: di chi si sta cercando e di chi si sta raggiungendo.</summary>
        public List<Circle> Zone()
        {
            var zone = new Dictionary<string, Circle>();
            var q = gioco.quarry;
            var preda = Preda;
            if (preda != null) zone[q.shipId != null ? $"ship-{q.shipId}" : $"lair-{q.lairId}"] = gioco.Whereabouts(preda);
            if (vista.mappa) foreach (var f in Segnati()) zone[f.key] = f.at;
            return zone.Values.Where(z => z.r > 0).ToList();
        }

        /// <summary>Vero se la nave è già diretta, o ormeggiata, a quel porto.</summary>
        public bool Diretta(int porto) => gioco.Player?.dockPort == porto && !gioco.Player.chasing;
        public void VaiAlPorto(int porto)
        {
            if (gioco.Player == null) return;
            if (Diretta(porto)) { Dici($"{(gioco.Player.docked ? "Sei già a" : "La nave va già a")} {NomePorto(porto)}"); return; }
            gioco.Disengage();
            gioco.DockAt(porto);
            partita.SalvaPresto();
            Dici($"Si salpa verso {NomePorto(porto)}");
        }
        /// <summary>Le prime volte che si salpa dalla mappa: come si fa passare la rotta da un altro punto.</summary>
        public void SpiegaPunti()
        {
            if (vista.Mappa < .5f || !gioco.CanBend || Opzioni.Ha("foto") || Opzioni.Ha("robot")) return;
            var volte = PlayerPrefs.GetInt("punti di rotta", 0);
            if (volte >= 3) return;
            PlayerPrefs.SetInt("punti di rotta", volte + 1);
            Dici("Trascina un + per passare da un altro punto. Tocca un punto per toglierlo", 5);
        }
        public void VaiQui(Pt p)
        {
            if (gioco.Player == null) return;
            // Chi va in un punto preciso non vuole fermarsi a combattere.
            gioco.Disengage();
            gioco.SailTo(p);
            partita.SalvaPresto();
            Dici("Si salpa verso quel punto");
        }

        // --- Viaggi lunghi ---

        bool viaggia;
        public bool Viaggia
        {
            get
            {
                var io = gioco.Player;
                // Chi insegue o segue qualcuno cambia meta di continuo: conta solo quanto è lontana adesso.
                var ferma = io != null && !io.chasing && gioco.escorting == null;
                viaggia = gioco.Arrival >= LungoViaggio || viaggia && ferma && gioco.Arrival > 0;
                return io != null && viaggia;
            }
        }

        // --- Rotte ---

        public Route Rotta(int? id) => mondo.routes.Find(r => r.id == id);
        public Route InModifica => Rotta(rotta);
        public void Modifica(int? id)
        {
            Riponi();
            rotta = id;
            if (id != null != vista.mappa) vista.ApriChiudi();
            Inquadra();
        }
        (int rotta, Pt dove, float campo)? inquadrata;
        /// <summary>Inquadra i porti tra cui scegliere, e la rotta con le sue deviazioni.</summary>
        internal void Inquadra(bool seFerma = false)
        {
            var r = InMostra;
            // Chi ha già spostato la mappa la ritrova dove l'ha messa.
            if (r == null || seFerma && inquadrata is var (quale, verso, largo) && quale == r.id && !vista.Ferma(verso, largo)) return;
            // Una rotta già fatta si guarda da vicino; finché manca una tappa servono anche i porti tra cui scegliere.
            var punti = gioco.fleet.Plan(r).legs.SelectMany(l => l).Concat(r.stops.Count > 1 ? Enumerable.Empty<Pt>() : gioco.OwnPorts.Select(p => p.dock)).ToList();
            if (punti.Count == 0) return;
            double x0 = punti.Min(p => p.x), x1 = punti.Max(p => p.x), z0 = punti.Min(p => p.z), z1 = punti.Max(p => p.z);
            float libero = Mathf.Max(200, Screen.width - vista.coperto.x), alto = Mathf.Max(200, Screen.height - vista.coperto.y - 2 * vista.sopra);
            var campo = Mathf.Max((float)(z1 - z0) * Screen.height / alto, (float)(x1 - x0) * Screen.height / libero) * 1.35f + 60;
            inquadrata = (r.id, new Pt((x0 + x1) / 2, (z0 + z1) / 2), Mathf.Min(vista.Tutto, Mathf.Clamp(campo, 260, vista.Tutto)));
            vista.Porta(inquadrata.Value.dove, inquadrata.Value.campo);
        }
        double Lontano(Port p) { var r = InModifica; var da = r != null ? mondo.PortBy(r.stops[0].portId) : gioco.NearestPort(); return M.Distance(da.dock, p.dock); }
        /// <summary>I porti del giocatore da cui si può caricare una merce, dal più vicino al mercantile.</summary>
        public List<Port> Fonti(Good g) => gioco.OwnPorts.Where(p => Itinerary.LoadsAt(p).Contains(g)).OrderBy(Lontano).ToList();
        /// <summary>Comincia ad assegnare una merce alla rotta aperta.</summary>
        public void Prendi(Good? g, int? da = null)
        {
            var fonti = g is Good m ? Fonti(m) : null;
            // Dai nemici si compra se non c'è altro modo.
            if (fonti != null && fonti.Count == 0) fonti = Contrabbandieri(g.Value);
            affare = null;
            presa = g is Good merce ? (merce, da ?? (fonti.Count == 1 ? fonti[0].id : (int?)null)) : ((Good, int?)?)null;
            scelto = null;
        }
        /// <summary>Il porto scelto è la partenza, se manca ancora, altrimenti la meta.</summary>
        public void ScegliPorto(int id)
        {
            if (!(presa is var (g, da)) || InModifica == null || affare != null) return;
            var p = mondo.PortBy(id);
            var nome = Pezzi.Piccolo(g);
            var nemico = p.owner != Owner.Player;
            if (nemico && !gioco.Smuggles(id)) { Dici("Questo porto non l'hai ancora esplorato", 3); return; }
            if (da == null)
            {
                if (!Itinerary.LoadsAt(p).Contains(g)) Dici($"{p.name} non ha {nome} da caricare", 3);
                else Prendi(g, id);
                return;
            }
            if (id == da) Dici($"{p.name} è già la partenza: ora tocca dove portarla", 3);
            else if (nemico && mondo.PortBy(da).owner != Owner.Player) Dici("Uno dei due porti deve essere tuo", 3);
            else if (!(nemico ? Smuggling.Wants(p, g) : p.Buys(g))) Dici($"{p.name} non compra {nome}", 3);
            else Porta(g, da.Value, id);
        }
        public void Porta(Good g, int da, int a)
        {
            var r = InModifica;
            if (r == null) return;
            scelto = null;
            if (mondo.PortBy(da).owner == Owner.Enemy || mondo.PortBy(a).owner == Owner.Enemy) { Proponi(r, g, da, a); return; }
            presa = null;
            Tappe(r.id, Itinerary.WithTrip(r.stops, g, da, a, id => mondo.PortBy(id)));
            Inquadra();
        }
        /// <summary>Porta una merce a tutti i porti che la comprano.</summary>
        public void Distribuisci(Good g, int da)
        {
            var r = InModifica;
            if (r == null) return;
            presa = null;
            Tappe(r.id, gioco.fleet.Distribution(g, da));
            Inquadra();
        }
        public void Tappe(int id, List<Stop> tappe) => Fatto(gioco.SetStops(id, tappe));
        /// <summary>Il mercantile lascia il giro e aspetta alla prima tappa.</summary>
        public void Svuota(int id) { var r = Rotta(id); if (r != null) Tappe(id, new List<Stop> { new Stop(r.stops[0].portId) }); }
        /// <summary>Una rotta per una merce, con il primo mercantile che non ha niente da fare.</summary>
        public bool RottaPer(Good g, int? da = null, int? a = null)
        {
            var libero = mondo.routes.Find(r => r.stops.Count < 2 && !r.selling && gioco.fleet.ShipOf(r) != null);
            if (libero == null) { Dici("Nessun mercantile libero: comprane uno al cantiere, o togline uno dalla sua rotta", 5); return false; }
            Modifica(libero.id);
            if (da != null && a != null) Porta(g, da.Value, a.Value); else Prendi(g, da);
            return true;
        }
        /// <summary>Il giro che svuota le casse di tutti i porti.</summary>
        public void RaccogliOro(int id, int? centro = null)
        {
            var r = Rotta(id);
            if (r != null) Tappe(id, gioco.fleet.Collection(centro ?? r.stops[0].portId));
            Inquadra();
        }
        public void Rinnova(int id, bool si) { var r = Rotta(id); if (r == null) return; (r.renew, r.losses) = (si, 0); Salva(); }
        /// <summary>Quanta merce aspettare a una tappa prima di ripartire, 0 per non aspettare.</summary>
        public void Almeno(int id, int posto, double quanto) { var r = Rotta(id); if (r == null || posto >= r.stops.Count) return; r.stops[posto].least = quanto; Salva(); }
        public void Libera(int id)
        {
            var r = Rotta(id);
            if (r != null) r.selling = false;
            var p = Fatto(gioco.Retire(id));
            if (p != null) Dici($"Il mercantile è libero: aspetta ordini a {p.name}", 4);
        }

        // --- Acquisti e ordini: ogni volta si salva subito ---

        void Salva() => partita.Salva();
        T Fatto<T>(T esito) { Salva(); return esito; }
        /// <summary>Costruisce se c'è tutto, altrimenti dice cosa manca.</summary>
        public void Paga(Bill conto, Action act)
        {
            if (conto.Ready && (gioco.Player?.gold ?? 0) >= conto.cost) act();
            else manca = conto;
        }
        public bool Scambia(Goods g, bool magazzino = false) => Fatto(gioco.Trade(g, magazzino));
        public void Sacrifica(Good g, double quante) => Fatto(gioco.Scrap(g, quante));
        public void Strappa(bool si) => Fatto(gioco.Strip(si));
        public void Preferisci(Good? palle) { gioco.Prefer(palle); Salva(); }
        public void Dotazione(double bordate) { gioco.SetQuota(bordate); Salva(); }
        public void TieniPalle(int porto, double quante) => Fatto(gioco.SetGoal(porto, quante));
        public void Officina(int porto, WorkshopId? come) => Fatto(gioco.SetWorkshop(porto, come));
        public void Impara(Good g) => Fatto(gioco.ChooseCraft(g));
        public void Attrezza(GearId id) => Fatto(gioco.BuyGear(id));
        public void Sposta(Good id, double quanto) => Fatto(gioco.MoveGoods(id, quanto));
        public void Libera(Good id) => Fatto(gioco.Release(id));
        public void Parte(double quota) => Fatto(gioco.SetShare(quota));
        public void Migliora(WorksId id)
        {
            var p = gioco.Port;
            var perde = p != null && Production.DropsShield(id, p);
            if (Fatto(gioco.Upgrade(id)) && perde) Dici($"{p.name} non ha più lo scudo: ora i nemici possono assaltarlo. Lo difendono le torri e le navi di guardia", 8);
        }
        public void MiglioraMercantile(int id) => Fatto(gioco.UpgradeTrader(id));
        public void MiglioraGuerra(int id) => Fatto(gioco.UpgradeWarship(id));
        public void Ordina(int id, Post posto) => Fatto(gioco.Order(id, posto));
        public void Scatta() => Fatto(gioco.Dash());
        public void Sparisci() => Fatto(gioco.Vanish());
        /// <summary>Dal magazzino del porto più vicino alla stiva, in un attimo.</summary>
        public void Rifornisci()
        {
            var (porto, merci) = gioco.Restocking();
            if (!Fatto(gioco.Restock())) return;
            partita.suoni.Premio();
            Dici($"Da {porto.name}: {string.Join(", ", Data.AllGoods.Where(g => merci[g] > 0).Select(g => $"{merci[g]:0} {Pezzi.Piccolo(g)}"))}", 4);
        }
        public void Conquista() => Fatto(gioco.Conquer());
        public void Ripara() => Fatto(gioco.RepairNow());
        public void Aggiusta(int id) { var n = gioco.LaidBy(id)?.ship; if (Fatto(gioco.Mend(id))) Dici(n.category == Category.Cargo ? "Mercantile riparato" : $"{NomeDi(n.category)}: di nuovo in mare", 4); }
        public void AggiustaTutte() { var n = Fatto(gioco.MendAll()); if (n > 0) Dici(n == 1 ? "Una nave riparata" : $"{n} navi riparate", 4); }
        public void VendiRotta(int id) => Fatto(gioco.SellLaid(id));
        public void Punti(StatPoints p) => Fatto(gioco.AssignPoints(p));
        public void Livello(int l) { if (Fatto(gioco.SetLevel(l))) Dici($"Ora sei al livello {l}"); }
        public void CompraGuerra(Category c)
        {
            var nave = Fatto(gioco.BuyWarship(c));
            if (nave != null) Dici(nave.post?.kind == PostKind.Follow ? $"{NomeDi(c)}: ti segue. Cambia ordine da Flotta" : $"{NomeDi(c)}: resta a difesa di {NomePorto(nave.post.id)}", 5);
        }
        public void CompraMercantile()
        {
            var r = Fatto(gioco.BuyTrader());
            if (r != null) Dici(r.stops.Count < 2 ? "Il mercantile aspetta in questo porto. Dagli una rotta da Rotte" : "Il mercantile riprende la rotta di quello affondato", 5);
        }
        public void Vendi(int id)
        {
            if (Fatto(gioco.SellShip(id))) return;
            var r = mondo.routes.Find(q => q.shipId == id);
            var p = r == null ? null : Fatto(gioco.PutOnSale(r.id));
            if (p != null) Dici($"Il mercantile va a {p.name}: si vende appena attracca", 5);
            else Dici("Una nave da guerra si vende in un tuo porto, lontano da un combattimento", 4);
        }
        public void Trasforma(int id, Category c)
        {
            if (Fatto(gioco.Refit(id, c))) Dici(c == Category.Cargo ? "Ora è un mercantile: dagli una rotta da Mercantili" : $"Ora è: {NomeDi(c)}. Cambia il suo ordine da Navi da guerra", 5);
        }
        public void Presidio(int porto, Action<Garrison> cambia) { var p = mondo.PortBy(porto); if (p == null) return; cambia(p.garrison); p.garrison.losses = 0; Salva(); }

        // --- Nave scelta ---

        public void Attacca() { if (partita.scelta is int id) gioco.Attack(id); }
        /// <summary>La camera segue un mercantile, o torna sulla nave del giocatore.</summary>
        public void Guarda(int? id) { vista.guardata = id; vista.segue = true; if (id != null) partita.scelta = id; }
        /// <summary>La nave del giocatore segue un mercantile, o smette.</summary>
        public void Scorta(int? id) { gioco.Escort(id); if (id != null) { vista.guardata = null; vista.Torna(); } }
        public void Lascia()
        {
            // Chiudere la scheda di un mercantile non interrompe un combattimento.
            if (mondo.ShipBy(partita.scelta)?.owner != Owner.Player)
            {
                if (gioco.Player?.chasing != true) partita.zitto = partita.scelta;
                gioco.Disengage();
            }
            partita.scelta = null;
        }
        /// <summary>Salpa verso un proprio porto, anche sotto assalto.</summary>
        public void Difendi(int porto) { gioco.DockAt(porto); vista.guardata = null; vista.Torna(); }
        public void ACasa() => gioco.DockAt(gioco.NearestPort().id);

        /// <summary>Chi tocca un mare ancora chiuso arriva fino alle mura: gli si dice come si apre.</summary>
        public void AvvisaMura(Pt p)
        {
            var chiuso = Chart.SeaAt(p);
            if (chiuso - 1 < mondo.seas.Count && mondo.seas[chiuso - 1].open) return;
            var prossimo = mondo.seas.Find(s => !s.open);
            if (prossimo == null) return;
            Dici(chiuso == prossimo.Number
                ? $"{prossimo.info.name}: i varchi sono chiusi. Si aprono battendo {mondo.seas[chiuso - 2].info.admiral}"
                : $"Oltre queste mura non si passa ancora. Il prossimo mare ad aprirsi è il {prossimo.info.name}", 5);
        }
    }
}
