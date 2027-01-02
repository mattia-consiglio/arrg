using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Tutto su un porto del giocatore, da dentro o da lontano.</summary>
    public sealed partial class Schermo
    {
        /// <summary>Lo scambio che si sta preparando al negozio.</summary>
        Goods scambio;
        /// <summary>Ciò che si compra va nel magazzino del porto, non a bordo.</summary>
        bool inMagazzino;

        Nodo SchedaPorto(Port p)
        {
            if (p.owner == Owner.Enemy) return PortoNemico(p);
            var qui = gioco.Port == p;
            var mostra = qui || sezione <= Sezione.Navi ? sezione : Sezione.Porto;
            var voci = new List<(Sezione, string, string)> { (Sezione.Porto, "Porto", "port"), (Sezione.Navi, "Navi", "ship") };
            // Quasi sempre in porto si entra per comprare o vendere: il negozio sta davanti agli altri.
            if (qui) voci.Insert(0, (Sezione.Negozio, "Negozio", "shop"));
            if (qui) voci.AddRange(new[] { (Sezione.Magazzino, "Magazzino", "store"), (Sezione.Cantiere, "Cantiere", "repair") });
            return Scheda($"{p.name}  <size=80%>Liv {Production.PortLevel(p)}</size>", Chiudi,
                qui ? Protetto(p) ? D("riga stretta", I("shield", 24), Oro(Nave.gold)) : Oro(Nave.gold) : Bottone("port", "Vai", () => { s.VaiAlPorto(p.id); Chiudi(); }, true),
                Linguette(mostra, x => { sezione = x; tendina = null; }, voci.ToArray()),
                Tutti(mostra switch { Sezione.Navi => NaviDelPorto(p), Sezione.Negozio => Negozio(p), Sezione.Magazzino => Magazzino(p), Sezione.Cantiere => Cantiere(p), _ => Panoramica(p, qui) })).Piede(mostra == Sezione.Negozio ? PiedeNegozio(p) : null).Chiave("porto" + p.id + mostra);
        }

        IEnumerable<Nodo> Panoramica(Port p, bool qui)
        {
            var fatti = Production.TowardsNext(p);
            var mancano = Production.WorksPerLevel - fatti;
            var torri = gioco.sieges.TowersOf(p).Count;
            var difesa = gioco.squadron.Mates(new Post(PostKind.Guard, p.id)).Count;
            yield return D("riga a-capo", T($"Livello {Production.PortLevel(p)}", "forte"), Tutti(Enumerable.Range(0, Production.WorksPerLevel).Select(i => D(i < fatti ? "tacca fatta" : "tacca"))),
                T($"{(mancano == 1 ? "manca 1 miglioramento" : $"mancano {mancano} miglioramenti")} al livello {Production.PortLevel(p) + 1}", "piccolo"));
            if (Protetto(p)) yield return D("riga", I("shield", 24), T(Sieges.IsHome(p) ? "Protetto: questo porto non può mai essere assaltato." : Production.PortLevel(p) > Production.ShieldLevel ? $"Protetto finché la torre non arriva al livello {Production.ShieldLevel}. Fino ad allora si migliora solo la torre." : p.Level(WorksId.Tower) >= Production.ShieldLevel ? $"Protetto fino al livello {Production.ShieldLevel}. Al livello {Production.ShieldLevel + 1} perde lo scudo, e lo difende la torre." : $"Protetto: nessuno può assaltarlo fino al livello {Production.ShieldLevel}. Per salire ancora serve una torre di livello {Production.ShieldLevel}.", "nota cresce"));
            else yield return D("riga", I("danger", 24), T("Senza scudo: i nemici possono assaltarlo. Lo difendono le torri e le navi che ci metti a guardia.", "nota cresce"));
            yield return D("riga a-capo", Dato("store", $"{Math.Floor(Production.StockUsed(p)):0}/{Production.StoreSize(p):0} magazzino"), Dato("gold", $"{Soldi(p.chest)} in cassa, +{Decimale(p.income * p.tithe)} al minuto"),
                Dato("tower", $"{torri} {(torri == 1 ? "torre" : "torri")}"), Dato("ward", $"{difesa} {(difesa == 1 ? "nave" : "navi")} a difesa"));
            yield return T("Cosa si lavora qui", "capo");
            yield return Lavorazioni(p, true);
            if (qui) { yield return T("Migliora ogni risorsa", "capo"); foreach (var n in Miglioramenti(p)) yield return n; }
            else yield return T("Per migliorare le lavorazioni devi essere in questo porto.", "nota");
            yield return T("Palle per difendersi", "capo");
            foreach (var n in Armeria(p)) yield return n;
            foreach (var n in DaPortare(p)) yield return n;
            yield return D("colonne", D("colonna", T("A chi vendere", "capo"), Tutti(Sbocchi(p, true))), D("colonna", T("Cosa compra", "capo"), Tutti(Richieste(p, true))));
            yield return T("Navi che passano di qui", "capo");
            foreach (var n in Passano(p, true)) yield return n;
        }

        /// <summary>I materiali che mancano per i prossimi miglioramenti, chi li fa e come farli arrivare.</summary>
        IEnumerable<Nodo> DaPortare(Port p)
        {
            var mancano = new Dictionary<Good, (double need, double have)>();
            foreach (var id in new[] { WorksId.Work, WorksId.Step, WorksId.Store, WorksId.Tower })
            {
                if (Production.WorksLevel(id, p) > Nave.level || id == WorksId.Step && p.step == null) continue;
                foreach (var (good, need, have) in gioco.WorksQuote(id, p).materials)
                    if (have < need && need > (mancano.TryGetValue(good, out var gia) ? gia.need : 0)) mancano[good] = (need, have);
            }
            if (mancano.Count == 0) yield break;
            yield return T("Materiali da portare qui", "capo");
            foreach (var (g, (need, have)) in mancano)
            {
                var fonti = s.Fonti(g);
                var quiStesso = fonti.Contains(p);
                var fonte = fonti.Find(f => f != p);
                var chi = Finder.Dealers(gioco, g).Find(d => d.makes)?.port;
                var testo = quiStesso ? "si fanno qui: la scorta resta da parte da sola"
                    : fonte != null ? $"da {fonte.name}{Serviti(g, fonte.id, p.id, ", ")}"
                    : chi != null ? chi.owner == Owner.Player ? $"si fanno a {chi.name}, se ci costruisci la lavorazione" : $"prima conquista {chi.name}" : "nessun porto conosciuto li fa: esplora ancora";
                yield return D("voce", I(Ic(g), 34), Nome($"{Pezzi.Nome(g)}  <size=80%>{have:0} di {need:0}</size>", testo),
                    fonte != null && !quiStesso ? Bottone("route", "Rotta", () => { if (s.RottaPer(g, fonte.id, p.id)) Chiudi(); }) : Bottone("search", "Chi produce", () => ApriMerce(g)));
            }
            yield return T("Dal livello 3 ogni miglioramento del porto chiede materiali. I mercantili ne lasciano qui quanto serve al prossimo, e vendono il resto.", "nota");
        }

        // --- La catena di lavorazione ---

        /// <summary>Una merce della ricetta: l'icona intera, e sotto il nome, quanta al minuto e quanta ce n'è.</summary>
        Nodo Anello(Port p, Good g, string stato, bool male, bool apre)
        {
            var dentro = new[] { I(Ic(g), 40), T(Pezzi.Nome(g), "forte"), T(stato, male ? "piccolo male" : "piccolo"), p.owner == Owner.Player ? T($"{Intero(p.stock[g])} in magazzino", "piccolo") : null };
            return apre ? B("dose", () => ApriMerce(g), dentro).Guida("dose " + g, true) : D("dose", dentro);
        }
        static Nodo Freccia(string testo, bool va) => D(va ? "freccia" : "freccia ferma", T(testo, "piccolo"), T("►"));
        Nodo Notte() => D("riga", I("moon", 22), T(gioco.study.Level("turno") > 0 ? $"Di notte lavorano gli spiriti: {gioco.study.Share("turno"):0%} del ritmo di giorno." : $"Di notte la gente riposa: si lavora a metà ritmo. Alle {Monsters.DawnHour:0} torna quello pieno.", "nota cresce"));
        /// <summary>Una lavorazione per riquadro, una sotto l'altra: in testa l'edificio che la fa e come va, sotto gli ingredienti, la freccia e il prodotto.</summary>
        Nodo Lavorazioni(Port p, bool apre)
        {
            var prima = Production.OutputOf(p);
            var mio = p.owner == Owner.Player;
            var serve = Production.WorksLevel(WorksId.Step, p);
            var fatta = p.Level(WorksId.Step) > 0;
            var poi = p.step == null ? null : Production.StepOf(p, Math.Max(1, p.Level(WorksId.Step)));
            if (prima == null && poi == null) return T("Qui non si produce niente: il porto può conservare merci e comprarle.", "nota");
            var conto = Production.BalanceOf(p);
            var pieno = mio && Production.StockUsed(p) >= Production.StoreSize(p) - .01;
            var sacco = mio && p.halted > 0 ? $"ferma dopo il saccheggio, riprende tra {Orologio(p.halted)}" : null;
            Good? Ferma(Output o) => mio ? Production.MissingFor(p, o) : null;
            string Fa(Output o) { var b = conto.Find(x => x.good == o.good); return $"{Decimale(b != null && b.made > 0 ? b.made : o.perMinute)} al minuto{(p.pace < 1 ? ", è notte" : "")}"; }
            Nodo Ricetta(Output o, string dove, string ferma)
            {
                var fila = new List<Nodo>();
                foreach (var (serve, quanto) in o.from)
                {
                    var sulPosto = prima?.good == serve && o != prima;
                    var manca = mio && !sulPosto && p.stock[serve] < .05;
                    if (fila.Count > 0) fila.Add(T("+", "verso"));
                    fila.Add(Anello(p, serve, manca ? "da portare qui" : $"ne {(quanto * o.perMinute == 1 ? "serve" : "servono")} {Decimale(quanto * o.perMinute)} al minuto", manca, apre));
                }
                if (fila.Count > 0) fila.Add(T("►", ferma == null ? "verso" : "verso ferma"));
                fila.Add(Anello(p, o.good, sacco == null && o.perMinute > 0 ? Fa(o) : "produzione ferma", false, apre));
                return D("ricetta", D("ricetta-testa", T(dove, "forte"), ferma == null ? null : T(ferma, "piccolo male")), D("ricetta-fila", fila.ToArray()));
            }
            static string Bottega(Output o) => Data.Of(o.good).workshop ?? "Lavorazione";
            string Blocco(Output o) => sacco ?? (Ferma(o) is Good q ? pieno && p.stock[q] < 1 && Production.OutputOf(p)?.good == q ? "ferma, magazzino pieno" : $"ferma, serve: {Piccolo(q)}" : null);
            return D("colonna",
                p.pace < 1 ? Notte() : null,
                prima == null ? null : Ricetta(prima, Bottega(prima) + (mio ? $" · Liv {p.Level(WorksId.Work)}" : ""), Blocco(prima) ?? (pieno && prima.from.Length == 0 ? "ferma, magazzino pieno" : null)),
                poi == null ? null : Ricetta(poi, Bottega(poi) + (fatta ? $" · Liv {p.Level(WorksId.Step)}" : ""),
                    !fatta ? serve > Nave.level ? $"si sblocca con la nave al livello {serve}" : mio ? "da acquistare" : "da acquistare dopo la conquista" : p.refit > 0 ? "in allestimento" : poi.perMinute <= 0 ? "ferma per tua scelta" : Blocco(poi)),
                Tutti(conto.Where(b => mio && b.used > 0 && b.made > 0).Select(b => T($"{Pezzi.Nome(b.good)}: {Decimale(b.made)} al minuto, {Decimale(b.used)} si lavorano qui, {(b.left > .05 ? $"{Decimale(b.left)} restano da spedire" : "non ne avanza")}.", "nota"))));
        }

        // --- Chi compra e da chi arriva ---

        /// <summary>Quante navi portano già una merce da un porto a un altro, a parole.</summary>
        string Serviti(Good g, int? da, int? a, string prima = "")
        {
            var n = mondo.routes.Count(r => gioco.fleet.ShipOf(r) != null && Itinerary.TripsOf(r.stops, id => mondo.PortBy(id)).Any(t => t.good == g && (da == null || r.stops[t.from].portId == da) && (a == null || r.stops[t.to].portId == a)));
            return n == 0 ? "" : prima + (n == 1 ? "già servito da 1 nave" : $"già servito da {n} navi");
        }

        /// <summary>Per ogni merce fatta qui, i porti che la prendono.</summary>
        IEnumerable<Nodo> Sbocchi(Port p, bool chiude)
        {
            var merci = Itinerary.MakesHere(p).Concat(Seas.GoodsIn(mondo).Where(g => Itinerary.MadeWith(p, g) == null && p.stock[g] >= 1)).Distinct().ToList();
            if (merci.Count == 0) { yield return T("Niente da spedire: qui non si produce e il magazzino è vuoto.", "nota"); yield break; }
            foreach (var g in merci)
            {
                var chi = Finder.Dealers(gioco, g).Where(d => (d.port.owner == Owner.Enemy ? Smuggling.Wants(d.port, g) : d.buys) && d.port != p && !Itinerary.MakesHere(d.port).Contains(g))
                    .OrderByDescending(d => d.port.owner == Owner.Player).ThenByDescending(d => Itinerary.MadeWith(d.port, g) != null).ThenByDescending(d => Progress.SellPrice(g, d.port)).Select(d => d.port).ToList();
                yield return D("riga", I(Ic(g), 26), T($"{Pezzi.Nome(g)}  <size=80%>{Intero(p.stock[g])} pronti</size>", "forte"));
                yield return Primi("sbocchi" + p.id + g, chi, a =>
                {
                    var ne = Itinerary.MadeWith(a, g);
                    return D("voce", D("nome", Legame(a), T(a.owner == Owner.Enemy ? $"nemico, di contrabbando la paga {Decimale(Smuggling.PriceOf(g, a))} oro" : (ne is Good m ? $"ne fa {Piccolo(m)}" : Ammo.Is(g) ? Materials.LackingOf(a, g) is var manca && manca > 0 ? $"ne mancano {manca:0} alla sua scorta" : "ha la scorta completa" : $"paga {Decimale(Progress.SellPrice(g, a))} oro l'unità") + Serviti(g, p.id, a.id, ", "), "piccolo")),
                        a.owner == Owner.Player || gioco.Smuggles(a.id) ? Bottone("route", "Rotta", () => { if (s.RottaPer(g, p.id, a.id) && chiude) Chiudi(); }) : null);
                });
                if (chi.Count == 0) yield return T("Nessun porto conosciuto compra questa merce.", "piccolo");
            }
        }

        /// <summary>Ciò che il porto compra o lavora, e da quali porti del giocatore può arrivare.</summary>
        IEnumerable<Nodo> Richieste(Port p, bool chiude)
        {
            var fatte = Itinerary.MakesHere(p);
            foreach (var g in Seas.GoodsIn(mondo).Where(g => p.Buys(g) && !Data.Supplies.Contains(g) && !fatte.Contains(g) && (!Ammo.Is(g) || s.Fonti(g).Any(f => f != p))).OrderByDescending(g => Itinerary.MadeWith(p, g) != null))
            {
                var fonti = s.Fonti(g).Where(f => f != p).ToList();
                var lascia = p.owner == Owner.Player ? Materials.LackingOf(p, g) : 0;
                yield return D("voce", I(Ic(g), 32), Nome($"{Pezzi.Nome(g)}  <size=80%>{(Itinerary.MadeWith(p, g) is Good m ? $"per fare {Piccolo(m)}" : Ammo.Is(g) && p.owner == Owner.Player ? "per la scorta" : $"a {Decimale(Progress.SellPrice(g, p))} oro")}</size>",
                        (fonti.Count > 0 ? "da " + string.Join(", ", fonti.Select(f => f.name)) : "ancora nessun tuo porto ne produce") + Serviti(g, null, p.id, ", ") + (lascia > 0 ? $", i primi {lascia:0} restano per {(Ammo.Is(g) ? "difendersi" : "i miglioramenti")}" : "")),
                    fonti.Count > 0 && p.owner == Owner.Player ? Bottone("route", "Rotta", () => { if (s.RottaPer(g, fonti[0].id, p.id) && chiude) Chiudi(); }) : null);
            }
            yield return T($"Come tutti i porti compra anche {Elencati(Data.Supplies.Where(g => !fatte.Contains(g)).Select(Piccolo).ToList())}, le palle di cannone e i trofei dei mostri.", "nota");
        }

        // --- Le navi di un porto ---

        List<Route> CheToccano(int porto) => mondo.routes.Where(r => r.stops.Any(t => t.portId == porto)).ToList();

        IEnumerable<Nodo> Passano(Port p, bool gestisci)
        {
            var rotte = CheToccano(p.id);
            if (rotte.Count == 0) yield return T("Nessun mercantile passa di qui.", "nota");
            foreach (var r in rotte)
            {
                var i = r.stops.FindIndex(t => t.portId == p.id);
                var giri = Itinerary.TripsOf(r.stops, id => mondo.PortBy(id));
                var lascia = giri.Where(t => t.to == i).Select(t => t.good).ToList();
                var carica = giri.Any(t => t.from == i) ? r.stops[i].load : null;
                var oro = r.stops[i].collect && i > 0;
                yield return D("voce", I("trader", 32), D("nome", T($"Mercantile Liv {gioco.fleet.ShipOf(r)?.level ?? 0}  <size=80%>{StatoRotta(r)}</size>"),
                        D("riga a-capo", Tutti(lascia.Select(g => Dato(Ic(g), "lascia " + Piccolo(g), "piccolo"))), carica is Good c ? Dato(Ic(c), "carica " + Piccolo(c), "piccolo") : null, oro ? Dato("gold", "ritira l'oro", "piccolo") : null,
                            lascia.Count == 0 && carica == null && !oro ? T(r.stops.Count > 1 ? "fa solo sosta" : "senza rotta", "piccolo") : null)),
                    gestisci ? Bottone(null, "Gestisci", () => sezione = Sezione.Navi) : null);
            }
        }

        IEnumerable<Nodo> NaviDelPorto(Port p)
        {
            var rotte = CheToccano(p.id);
            if (rotte.Count == 0) yield return T("Nessun mercantile passa di qui. Nella scheda Porto trovi a chi vendere e cosa portare.", "nota");
            foreach (var r in rotte) yield return CartaRotta(r);
        }

        // --- Negozio ---

        static string Qualita(double v) => v > 1 ? Production.Qualities[(int)Math.Round((v - 1) / .25)] : null;

        /// <summary>Si prepara lo scambio e si conferma una volta sola: cambiare una merce non tocca le altre.</summary>
        IEnumerable<Nodo> Negozio(Port p)
        {
            var io = gioco.Player;
            var t = scambio ?? new Goods();
            var stiva = Data.StatsFor(io).hold;
            void Metti(Good g, double quanto)
            {
                var ora = scambio ??= new Goods();
                ora[g] = Math.Max(-Progress.UnitsOf(io.cargo, g), Math.Min(Progress.MostOf(g, io, ora, p, inMagazzino), quanto));
            }
            var troppa = DaVendere(io, t);
            if (!inMagazzino) yield return D("riga", I("hold", 26), Stiva(io.cargo, stiva, t), T($"{Carico(Progress.UsedAfter(io.cargo, t), stiva)}/{Capienza(stiva)}"));
            else
            {
                var compra = new Goods();
                foreach (var g in Data.AllGoods) compra[g] = Math.Max(0, t[g]);
                yield return D("riga", I("store", 26), Stiva(p.stock, Production.StoreSize(p), compra), T($"{Production.StockUsed(p) + Data.AllGoods.Sum(g => compra[g] * Data.Of(g).size):0}/{Production.StoreSize(p):0}"));
                if (Production.StoreSpace(p) < 1) yield return T("Il magazzino è pieno: miglioralo, oppure compra a bordo.", "nota male");
            }
            yield return T("Con + compri, con − vendi quello che hai a bordo. Poi conferma.", "nota");
            yield return D("riga", T("Gli acquisti vanno", "cresce"), Scelta(inMagazzino, x => { inMagazzino = x; scambio = null; }, (false, "A bordo"), (true, "In magazzino")));
            var rifiutate = Data.AllGoods.Where(g => io.cargo[g] >= 1 && !Progress.BuysHere(p, g)).ToList();
            if (rifiutate.Count > 0)
                yield return T("Questo porto non compra: " + string.Join(", ", rifiutate.Select(g =>
                {
                    var chi = gioco.OwnPorts.Where(q => q.Buys(g)).Select(q => q.name).ToList();
                    return $"{Piccolo(g)} ({(chi.Count > 0 ? $"si vende a {Elencati(chi)}" : "nessun tuo porto la vuole ancora")})";
                })) + ". Puoi lasciarla nel magazzino.", "nota");
            // Senza palle non si combatte: stanno in cima, con il pulsante per scegliere quali usare e quante caricarne.
            yield return D("riga", T("Palle di cannone", "capo cresce"), Bottone(null, "Scegli quali usare", () => Apri(Pannello.Munizioni)));
            var merci = Data.AllGoods.Where(g => Progress.SellsHere(p, g) || io.cargo[g] > 0 && Progress.BuysHere(p, g)).OrderByDescending(Ammo.Is).ToList();
            if (!merci.Any(Ammo.Is)) yield return T("Questo porto non ne vende.", "nota");
            var partite = Partite(p, t);
            foreach (var g in merci)
            {
                if (!Ammo.Is(g) && g == merci.FirstOrDefault(x => !Ammo.Is(x))) yield return T("Provviste e merci", "capo");
                if (partite != null && g == merci.FirstOrDefault(x => Market.ByLot(p, x))) yield return partite;
                yield return VoceMerce(p, g, io, t, g == troppa, inMagazzino, Metti);
            }
            var altre = Data.AllGoods.Where(g => io.cargo[g] > 0 && !Data.Supplies.Contains(g) && Progress.BuysHere(p, g)).ToList();
            if (altre.Count > 0) yield return D("riga azioni", Bottone(null, "Vendi tutto il carico", () => { foreach (var g in altre) Metti(g, -Progress.UnitsOf(io.cargo, g)); }));
        }

        /// <summary>Una merce del negozio: quanta se ne ha, e i pulsanti per comprarla e venderla.</summary>
        Nodo VoceMerce(Port p, Good g, Ship io, Goods t, bool troppa, bool magazzino, Action<Good, double> Metti)
        {
            var stiva = Data.StatsFor(io).hold;
            var ha = Progress.UnitsOf(io.cargo, g);
            var ora = ha + t[g];
            var massimo = Progress.MostOf(g, io, t, p, magazzino);
            var q = Qualita(p.quality?[(int)g] ?? 1);
            var spazio = stiva < Data.EndlessHold ? stiva : Math.Max(1, ha + massimo);
            // Un porto nemico che non compra altro spegne i pulsanti per vendere, non quelli per ripensarci.
            var basta = Market.Hostile(p) && Market.RoomToSell(p) - Market.Loads(t, p).sold < Math.Max(1, Data.Of(g).size);
            return D("voce merci", I(Ic(g), 34),
                Nome(Pezzi.Nome(g), Prezzi(p, g, t, q)),
                D("riga stretta", Passo("−", ora <= 0 || t[g] <= 0 && (basta || !Progress.BuysHere(p, g)), n => Metti(g, (t[g]) - n)).Guida("vendi", troppa),
                    D("quantita", T($"{ora:0}", "forte"), D("tacche", D("piena").Stile(x => { x.width = UnityEngine.UIElements.Length.Percent((float)Math.Min(100, ora / spazio * 100)); x.backgroundColor = Tinte.Di(g); })), T(t[g] != 0 ? $"{(t[g] > 0 ? "+" : "−")}{Math.Abs(t[g]):0}" : $"fino a {ha + massimo:0}", "piccolo")),
                    Passo("+", t[g] >= massimo, n => Metti(g, (t[g]) + n)),
                    Bottone(null, "Max", () => Metti(g, massimo), false, t[g] >= massimo), Progress.BuysHere(p, g) ? Bottone(null, Market.Hostile(p) ? "Vendi" : "Vendi tutto", () => Metti(g, -ha), false, ora <= 0 || basta) : null)).Chiave("n" + g);
        }

        /// <summary>A quanto si compra e si vende, e di quanto si allontana dal prezzo normale.</summary>
        string Prezzi(Port p, Good g, Goods t, string qualita)
        {
            var nemico = Market.Hostile(p);
            string Scarto(double prezzo, double normale) => nemico || Math.Abs(prezzo / normale - 1) > .005 ? $" ({(prezzo < normale ? "−" : "+")}{Cento(Math.Abs(prezzo / normale - 1))})" : "";
            var parti = new List<string>();
            if (Progress.SellsHere(p, g))
            {
                var costo = Market.CostAt(p, g, p.stall.bought + Market.Loads(t, p).bought);
                parti.Add($"compri a {Decimale(costo)}{Scarto(costo, Progress.PriceOf(g, p))}{(g == Good.Ball && !nemico ? $", ne restano {Intero(p.shelf)}" : "")}");
            }
            if (Progress.BuysHere(p, g)) parti.Add($"vendi a {Decimale(Market.PriceAt(p, g))}{(nemico ? Scarto(Market.PriceAt(p, g), Progress.SellPrice(g, p)) : "")}{(qualita != null ? $", qualità {qualita}" : "")}");
            if (Data.Of(g).size > 1) parti.Add($"occupa {Decimale(Data.Of(g).size)}");
            if (Servono.Contains(g) && Progress.SellsHere(p, g)) parti.Add("<color=#2c6b2f>ti serve per un miglioramento</color>");
            return string.Join(", ", parti);
        }

        /// <summary>Le merci che mancano per un miglioramento già permesso dal livello.</summary>
        HashSet<Good> Servono
        {
            get
            {
                if (Time.frameCount == servonoDi) return servono;
                servonoDi = Time.frameCount;
                servono.Clear();
                var miei = gioco.OwnPorts;
                void Conta(Bill b) { foreach (var m in b.materials) if (m.need > Materials.StoredIn(miei, m.good) + Progress.UnitsOf(Nave.cargo, m.good)) servono.Add(m.good); }
                foreach (var p in miei)
                    foreach (var id in new[] { WorksId.Store, WorksId.Work, WorksId.Step, WorksId.Tower })
                        if (!(id == WorksId.Work && Production.OutputOf(p) == null || id == WorksId.Step && p.step == null || Production.WorksLevel(id, p) > Nave.level || Production.NeedsTower(id, p))) Conta(gioco.WorksQuote(id, p));
                foreach (GearId id in Enum.GetValues(typeof(GearId))) if (!gioco.GearLocked(id) && Nave.gear[(int)id] < Nave.level) Conta(gioco.GearQuote(id));
                foreach (var n in mondo.ships) if (n.owner == Owner.Player && n.id != mondo.playerId && n.category != Category.Tower && n.level < Nave.level) Conta(gioco.ShipQuote(n));
                foreach (var l in mondo.laid) Conta(gioco.MendQuote(l.ship));
                return servono;
            }
        }
        readonly HashSet<Good> servono = new HashSet<Good>();
        int servonoDi = -1;

        /// <summary>Quanta merce resta a questo prezzo, e quando il porto si rifornisce.</summary>
        Nodo Partite(Port p, Goods t)
        {
            if (!Data.AllGoods.Any(g => Market.ByLot(p, g))) return null;
            var usati = p.stall.bought + Market.Loads(t, p).bought;
            var lotto = Market.LotOf(p);
            var quale = Market.LotAt(p, usati);
            var restano = Math.Max(0, (quale + 1) * lotto - usati);
            var fra = p.stall.bought > 0 ? $" Tra {Orologio(p.stall.bought / lotto * Smuggling.Renewal)} torna al prezzo più basso." : "";
            return T($"{(Market.Hostile(p) ? "" : "Questa merce la vendono altri mercanti: il tuo magazzino non cambia. ")}{(usati >= lotto * Market.Lots - .01 ? "Per ora è finita." : $"{string.Join(", ", Data.AllGoods.Where(g => Market.ByLot(p, g)).Select(Pezzi.Nome))}: a questo prezzo puoi riempire ancora {(restano < 1.5 ? "1 posto" : $"{Math.Floor(restano):0} posti")}{(quale < Market.Lots - 1 ? ", poi i prezzi salgono" : ", gli ultimi")}.")}{fra}", "nota");
        }

        // --- Porti nemici ---

        /// <summary>Il mercato nascosto di un porto nemico: si compra ciò che produce, si vende ciò che gli serve.</summary>
        Nodo PortoNemico(Port p) => Scheda(p.name, Chiudi, Oro(Nave.gold), null, Tutti(Sottobanco(p))).Piede(PiedeNegozio(p)).Chiave("nemico" + p.id);

        IEnumerable<Nodo> Sottobanco(Port p)
        {
            var io = gioco.Player;
            var t = scambio ?? new Goods();
            var stiva = Data.StatsFor(io).hold;
            void Metti(Good g, double quanto)
            {
                var ora = scambio ??= new Goods();
                var posto = Math.Floor((Market.RoomToSell(p) - Market.Loads(ora, p).sold) / Data.Of(g).size + 1e-6) - Math.Min(0, ora[g]);
                var bordo = Progress.BuysHere(p, g) ? Math.Min(Progress.UnitsOf(io.cargo, g), Math.Max(0, posto)) : 0;
                ora[g] = Math.Max(-bordo, Math.Min(Progress.MostOf(g, io, ora, p), quanto));
            }
            yield return D("riga", I("hold", 26), Stiva(io.cargo, stiva, t), T($"{Carico(Progress.UsedAfter(io.cargo, t), stiva)}/{Capienza(stiva)}"));
            yield return T("Porto nemico: rispetto al prezzo normale compri più caro e vendi a meno. Finché resti al molo nessuno ti attacca.", "nota");
            yield return T("Vendono", "capo");
            yield return Partite(p, t);
            foreach (var g in Data.AllGoods.Where(g => Progress.SellsHere(p, g)).OrderByDescending(g => Market.ByLot(p, g))) yield return VoceMerce(p, g, io, t, false, false, Metti);
            yield return T("Comprano", "capo");
            var posti = Math.Max(0, Market.RoomToSell(p) - Market.Loads(t, p).sold);
            var quando = p.stall.sold > 0 ? Orologio(p.stall.sold / Market.LotOf(p) * Smuggling.Renewal) : null;
            yield return T(posti < 1 ? quando == null ? "Di più non comprano." : $"Di più non comprano. Tra {quando} tornano a comprare {Market.LotOf(p):0} posti." : $"Comprano fino a {Math.Floor(posti + 1e-6):0} posti di merce.{(quando == null ? "" : $" Tra {quando} di nuovo {Market.LotOf(p):0}.")}", "nota");
            var vuole = Data.AllGoods.Where(g => Progress.BuysHere(p, g)).ToList();
            var ho = vuole.Where(g => io.cargo[g] > 0).ToList();
            foreach (var g in ho) yield return VoceMerce(p, g, io, t, false, false, Metti);
            var altre = Note(vuole.Where(g => !ho.Contains(g) && !Data.Of(g).rare && !Ammo.Is(g)));
            if (altre.Count > 0) yield return T($"{(ho.Count == 0 ? "A bordo non hai niente che interessi. " : "")}Cercano anche {Elencati(altre.Select(g => $"{Piccolo(g)} a {Decimale(Market.PriceAt(p, g))}").ToList())}.", "nota");
            var ora_ = Smuggling.StandingOf(p);
            var poi = Smuggling.NextStanding(p);
            var manca = poi == null ? 0 : poi.from - p.contact.trust - p.stall.spill;
            yield return D("riquadro", T(ora_.from == 0 ? "Qui non si fidano ancora di te" : "Fiducia: " + ora_.name, "forte"), T(poi == null ? "È il massimo. Se conquisti il porto, produrrà il 10% in più." : $"Per diventare {poi.name} tratta ancora {Math.Ceiling(manca * Market.LotOf(p) - 1e-6):0} posti di merce, oppure manda i mercantili. Poi compri a +{Cento(poi.markup)} e vendi a −{Cento(poi.discount)}.", "piccolo"),
                T("Se attacchi questo porto la fiducia si azzera.", "piccolo"));
        }

        /// <summary>Il dito che insegna indica cosa vendere solo finché serve posto per un premio.</summary>
        Good? DaVendere(Ship io, Goods t) => PostoPerIlPremio is double serve && Data.StatsFor(io).hold - Progress.UsedAfter(io.cargo, t) < serve
            ? Data.AllGoods.Where(g => Data.Supplies.Contains(g) && io.cargo[g] + t[g] > 0).OrderByDescending(g => io.cargo[g] + t[g]).Select(g => (Good?)g).FirstOrDefault() : null;

        /// <summary>Sotto il foglio, sempre in vista: le provviste per un tempo di mare, e la conferma dello scambio.</summary>
        Nodo PiedeNegozio(Port p)
        {
            var io = gioco.Player;
            var t = scambio ?? new Goods();
            var costo = Progress.TradeCost(t, p);
            var toccato = Data.AllGoods.Any(g => t[g] != 0);
            return Tutti(
                D("piede-fila", I("clock", 26), T("Viveri per"), Tutti(new[] { 10, 20, 30 }.Select(m => Bottone(null, m + " min", () => { inMagazzino = false; scambio = Progress.ProvisionsFor(m, io, p); }).Classe("tempo")))),
                D("piede-fila", Quadro("undo", () => scambio = null, spento: !toccato),
                    B("conferma", () => { if (s.Scambia(t, inMagazzino && gioco.Port != null)) scambio = null; }, T("Conferma"), toccato ? I("gold", 24) : null, toccato ? T(costo > 0 ? $"−{Prezzo(costo)}" : $"+{Soldi(-costo)}") : null).Spento(!toccato || !Progress.CanTrade(io, t, p, inMagazzino && gioco.Port != null))
                        .Guida("vendi conferma", PostoPerIlPremio != null && DaVendere(io, t) == null && toccato)));
        }

        // --- Magazzino ---

        IEnumerable<Nodo> Magazzino(Port p)
        {
            var io = gioco.Player;
            var stiva = Data.StatsFor(io).hold;
            var carico = Progress.CargoUsed(io.cargo);
            var usato = Production.StockUsed(p);
            var grande = Production.StoreSize(p);
            var nave = carico >= stiva;
            var pieno = usato >= grande - .01;
            var si = new HashSet<Good>();
            foreach (var o in new[] { Production.OutputOf(p), p.Level(WorksId.Step) > 0 ? Production.StepOf(p) : null })
                if (o != null) { si.Add(o.good); foreach (var f in o.from) si.Add(f.good); }
            yield return T("La merce del porto è già tua: si carica e si scarica gratis.", "nota");
            yield return D("riga", I("store", 28), Nome("Nel porto", $"{Math.Floor(usato):0} di {grande:0}{(pieno ? ", pieno" : "")}").Classe("stretto"), Stiva(p.stock, grande));
            yield return D("riga", I("ship", 28), Nome("Sulla tua nave", $"{Carico(carico, stiva)} di {Capienza(stiva)}{(nave ? ", piena" : "")}").Classe("stretto"), Stiva(io.cargo, stiva));
            foreach (var g in Data.AllGoods.Where(g => p.stock[g] >= 1 || io.cargo[g] > 0 || si.Contains(g)))
            {
                var bordo = Progress.UnitsOf(io.cargo, g);
                var porto = Math.Floor(p.stock[g]);
                var carica = porto > 0 && !nave;
                var scarica = bordo > 0 && !pieno;
                var q = Qualita(p.quality?[(int)g] ?? 1);
                yield return D("voce merci", I(Ic(g), 34), Nome(Pezzi.Nome(g), $"Porto {porto:0} · nave {bordo:0}{(q != null ? $" · qualità {q}" : "")}{(p.stall.kept[g] >= 1 ? $" · {Math.Floor(p.stall.kept[g]):0} comprate, i mercantili non le toccano" : "")}"),
                    p.stall.kept[g] >= 1 ? Bottone(null, "Libera", () => s.Libera(g)) : null,
                    D("riga stretta", Bottone(null, "Tutto", () => s.Sposta(g, -bordo), false, !scarica).Guida("scarica " + g, scarica), Passo("◄ Scarica", !scarica, n => s.Sposta(g, -n), true), Passo("Carica ►", !carica, n => s.Sposta(g, n), true).Guida("carica " + g, carica), Bottone(null, "Tutto", () => s.Sposta(g, porto), false, !carica).Guida("tutto " + g, carica))).Chiave("m" + g);
            }
        }

        // --- Cantiere e miglioramenti ---

        IEnumerable<Nodo> Miglioramenti(Port p)
        {
            var o = Production.OutputOf(p);
            var livello = p.Level(WorksId.Work);
            if (o != null)
            {
                var poi = Con(p, WorksId.Work, q => Production.OutputOf(q).perMinute);
                yield return Lavoro(WorksId.Work, p, Ic(o.good), $"{Pezzi.Nome(o.good)}, livello {livello}", $"{Cresce(o.perMinute, poi)} al minuto{(Production.QualityAt(livello + 1) > Production.QualityAt(livello) ? $", qualità {Piu(Production.Qualities[Production.QualityAt(livello + 1)])}" : "")}",
                    gioco.WorksQuote(WorksId.Work, p), false, () => s.Migliora(WorksId.Work));
            }
            yield return SceltaMestiere(p);
            if (p.step != null)
            {
                var ora = p.Level(WorksId.Step);
                var (quota, attesa) = (p.share, p.refit);
                (p.share, p.refit) = (1, 0);
                var passo = Production.StepOf(p, Math.Max(1, ora));
                var poi = Production.StepOf(p, ora + 1).perMinute;
                (p.share, p.refit) = (quota, attesa);
                var serve = ora > 0 ? 0 : Data.Of(passo.good).level;
                yield return Lavoro(WorksId.Step, p, Ic(passo.good), ora > 0 ? $"{Pezzi.Nome(passo.good)}, livello {ora}" : $"Lavorazione: {Piccolo(passo.good)}",
                    Nave.level < serve ? $"Si sblocca quando la tua nave arriva al livello {serve}. Ora è al {Nave.level}" : ora > 0 ? $"{Cresce(passo.perMinute, poi)} al minuto" : $"Da acquistare: poi se ne fanno {Decimale(poi)} al minuto, {RicettaDi(p.step.from, p.step.to)}",
                    gioco.WorksQuote(WorksId.Step, p), Nave.level < serve, () => s.Migliora(WorksId.Step), ora > 0 ? "Migliora" : "Acquista");
                if (ora > 0) yield return D("voce a-capo", Nome("Quanta lavorarne qui", "Quello che non lavori resta da spedire"), Scelta(quota, s.Parte, (0d, "Niente"), (.5, "Metà"), (1d, "Al massimo")));
            }
            yield return Lavoro(WorksId.Store, p, "store", $"Magazzino, livello {p.Level(WorksId.Store)}", $"Spazio {Cresce(Production.StoreSize(p), Con(p, WorksId.Store, Production.StoreSize), 0)}", gioco.WorksQuote(WorksId.Store, p), false, () => s.Migliora(WorksId.Store));
        }

        static bool Protetto(Port p) => p.owner == Owner.Player && (Sieges.IsHome(p) || Production.Shielded(p));

        /// <summary>Un miglioramento del porto. Se prima serve la torre, il pulsante porta lì.</summary>
        Nodo Lavoro(WorksId id, Port p, string icona, string nome, string dettaglio, Bill conto, bool bloccata, Action act, string verbo = "Migliora") =>
            bloccata || !Production.NeedsTower(id, p) ? Offerta(icona, nome, dettaglio + PerdeScudo(id, p), conto, bloccata, act, verbo)
                : D("voce offerta", I(icona, 36), Nome(nome, $"{dettaglio}\nPrima serve una torre di livello {Production.ShieldLevel}, che difenda il porto quando perde lo scudo. {(p.Level(WorksId.Tower) is var torre && torre > 0 ? $"Ora è al {torre}" : "Ora non ce n'è")}"),
                    Bottone("tower", "Alla torre", () => { sezione = Sezione.Cantiere; tendina = null; }));

        /// <summary>Chi sta per togliere lo scudo al porto lo legge prima di toccare.</summary>
        static string PerdeScudo(WorksId id, Port p) => Production.DropsShield(id, p) ? "\n<b>Attenzione: con questo miglioramento il porto perde lo scudo, e i nemici potranno assaltarlo</b>" : "";

        /// <summary>Come sarebbe il porto con una struttura un livello più su.</summary>
        static double Con(Port p, WorksId id, Func<Port, double> conta)
        {
            p.levels[(int)id]++;
            try { return conta(p); } finally { p.levels[(int)id]--; }
        }

        static ShipStats Torre(int livello) => Data.StatsFor(Category.Tower, livello, Data.PointsFor(Category.Tower, livello));

        /// <summary>Quanto ha adesso la nave, e quanto le dà un altro livello di equipaggiamento.</summary>
        string Montato(GearId id)
        {
            var ora = Data.StatsFor(Nave);
            Nave.gear[(int)id]++;
            ShipStats poi;
            try { poi = Data.StatsFor(Nave); } finally { Nave.gear[(int)id]--; }
            return id == GearId.Guns ? $"Attacco {Cresce(Data.AttackOf(ora), Data.AttackOf(poi), 0)}" : id == GearId.Sails ? $"Velocità {Cresce(ora.speed, poi.speed)}" : $"Vita {Cresce(ora.maxHp, poi.maxHp, 0)}";
        }

        IEnumerable<Nodo> Cantiere(Port p)
        {
            yield return T($"{p.specialty}: {p.effect.ToLower()}. Tasse: {Decimale(p.income * p.tithe)} oro al minuto.", "nota");
            if (p.shipyard)
            {
                int limite = gioco.FleetLimit, ho = gioco.Traders;
                var no = limite < 2 ? "Prima conquista un secondo porto" : ho >= limite ? $"Ne hai già {ho}, uno per porto. Conquistane altri per averne di più" : null;
                yield return Offerta("trader", "Mercantile, livello 1", no ?? (mondo.routes.Any(r => gioco.fleet.ShipOf(r) == null && gioco.LaidBy(r.shipId) == null) ? $"Riprende la rotta di quello affondato. Ne hai {ho} su {limite}" : $"{(ho > 0 ? "" : "Il primo si può comprare anche solo con l'oro. ")}Resta fermo in questo porto finché non gli dai una rotta. Ne hai {ho} su {limite}"),
                    gioco.NewShipQuote(Category.Cargo), no != null, s.CompraMercantile, "Costruisci");
                var guerra = gioco.Warships;
                foreach (var c in Data.Warships)
                    yield return Offerta(Ic(c), $"{Data.Of(c).name}, livello 1", guerra >= gioco.WarshipLimit ? $"Hai già {guerra} navi da guerra, il massimo per ora" : Data.WarshipUse(c), gioco.NewShipQuote(c), guerra >= gioco.WarshipLimit, () => s.CompraGuerra(c), "Costruisci");
            }
            var torri = p.Level(WorksId.Tower);
            var rischio = Sieges.IsHome(p) ? "Questo porto non può essere assaltato" : Protetto(p) ? "Questo porto è protetto dallo scudo: per ora nessuno può assaltarlo" : "I nemici possono assaltare questo porto mentre giochi: se vincono prendono un quarto delle merci e la produzione si ferma per 5 minuti, ma il porto resta tuo";
            yield return Offerta("tower", torri > 0 ? $"Torri di difesa, livello {torri}" : "Torri di difesa",
                $"{rischio}. {(torri >= Nave.level ? $"Per il livello {torri + 1} serve la nave al livello {torri + 1}" : torri > 0 ? $"In piedi {gioco.sieges.TowersOf(p).Count} su {p.defence.towers}. {(p.defence.towers > 1 ? "Ognuna: vita" : "Vita")} {Cresce(Torre(torri).maxHp, Torre(torri + 1).maxHp, 0)}, attacco {Cresce(Data.AttackOf(Torre(torri)), Data.AttackOf(Torre(torri + 1)), 0)}" : $"{(p.defence.towers == 1 ? "Una torre spara" : $"{p.defence.towers} torri sparano")} a chi attacca. Vita {Torre(1).maxHp:0}, attacco {Data.AttackOf(Torre(1)):0}")}{PerdeScudo(WorksId.Tower, p)}",
                gioco.WorksQuote(WorksId.Tower, p), torri >= Nave.level, () => s.Migliora(WorksId.Tower), torri > 0 ? "Migliora" : "Costruisci");
            var costo = Progress.RepairCost(Nave, gioco.RepairPrice);
            yield return Offerta("repair", "Riparazione", costo > 0 ? "Subito. Gratis, ma lenta, restando in porto" : "La nave è intatta", new Bill { cost = costo }, costo <= 0, s.Ripara, "Ripara");
            foreach (GearId id in Enum.GetValues(typeof(GearId)))
            {
                var ora = Nave.gear[(int)id];
                var chiusa = gioco.GearLocked(id);
                yield return Offerta(Ic(id), Data.Gear[(int)id].name + (ora > 0 ? $" {ora}" : ""), chiusa ? "Le scaglie le lasciano i serpenti marini, oltre il primo mare" : ora >= Nave.level ? $"Serve la nave al livello {ora + 1}" : Montato(id),
                    gioco.GearQuote(id), chiusa || ora >= Nave.level, () => s.Attrezza(id));
            }
        }
    }
}
