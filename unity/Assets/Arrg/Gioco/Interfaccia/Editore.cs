using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Accanto alla mappa: la scelta di una rotta e la ricerca.</summary>
    public sealed partial class Schermo
    {
        int? tappaAperta;
        bool altraMerce;
        (string chiave, List<Suggestion> rotte) consigli;

        static Nodo Fianco(string titolo, Nodo tasto, params Nodo[] dentro) => Fianco(titolo, tasto, null, dentro);
        static Nodo Fianco(string titolo, Nodo tasto, Nodo linguette, Nodo[] dentro) =>
            D("fianco pergamena blocca", D("macchia dietro"), Pergamena.Testata(titolo, tasto.Classe("chiudi"), null, linguette, true), Pergamena.Pagina("", dentro));

        /// <summary>Le merci come tasti con l'icona.</summary>
        static Nodo Griglia(IEnumerable<Good> merci, Action<Good> act, Func<Good, string> nota = null) =>
            D("griglia", merci.Select(g => B("", () => act(g), I(Ic(g), 34), Pezzi.Nome(Pezzi.Nome(g), nota?.Invoke(g)))).ToArray());

        /// <summary>Prima la merce, poi da dove e dove.</summary>
        Nodo Editore()
        {
            var r = s.InModifica;
            if (s.affare != null) return Fianco("Contrabbando", Bottone("undo", "Indietro", () => s.Prendi(null)), Tutti(FoglioAffare())).Chiave("affare");
            if (s.presa is var (g, da))
                return Fianco(Pezzi.Nome(g), Bottone("undo", "Indietro", () => s.Prendi(null)), Consigli(r, g, da), Tutti(Scegli(g, da))).Chiave($"presa{g}{da}");
            if (s.scelto is int id) return Fianco("Porto", Bottone("undo", "Indietro", () => s.scelto = null), Tutti(FoglioPorto(mondo.PortBy(id)))).Chiave("porto" + id);
            return Fianco("Rotta del mercantile", Bottone("check", "Fatto", () => { tappaAperta = null; altraMerce = false; s.Modifica(null); }, true), Tutti(r.stops.Count > 1 ? Giro(r) : PrimaMerce(r))).Chiave("giro");
        }

        /// <summary>Le merci che si possono caricare; quelle che nessun porto suo ha si comprano di nascosto.</summary>
        Nodo GrigliaCarico()
        {
            var nemiche = Seas.GoodsIn(mondo).Where(g => s.Fonti(g).Count == 0 && s.Contrabbandieri(g).Count > 0).ToList();
            return Tutti(GrigliaMia(), nemiche.Count == 0 ? null : Tutti(T("Di contrabbando, dai porti nemici", "capo"), T("Costa di più e si rischia, ma è merce che i tuoi porti non hanno.", "nota"),
                Griglia(nemiche, g => s.Prendi(g), g => { var p = s.Contrabbandieri(g)[0]; return $"a {Decimale(Smuggling.CostOf(g, p))} oro da {p.name}"; })));
        }
        Nodo GrigliaMia() => Griglia(Seas.GoodsIn(mondo).Where(g => s.Fonti(g).Count > 0), g => s.Prendi(g), g => { var f = s.Fonti(g); return f.Count > 1 ? $"da {f.Count} porti" : $"da {f[0].name}"; });

        IEnumerable<Nodo> PrimaMerce(Route r)
        {
            yield return T($"Il mercantile aspetta a {s.NomePorto(r.stops[0].portId)}. <b>Cosa deve trasportare?</b> Scegli una merce, oppure tocca un tuo porto sulla mappa.", "nota");
            yield return GrigliaCarico();
            foreach (var n in GiriPronti(r)) yield return n;
            var nave = gioco.fleet.ShipOf(r);
            if (nave != null) yield return Affari(nave);
        }

        /// <summary>I giri che toccano tutti i porti.</summary>
        IEnumerable<Nodo> GiriPronti(Route r)
        {
            var miei = gioco.OwnPorts;
            if (miei.Count < 2) yield break;
            var raccoglie = r.stops.Skip(1).Any(t => t.collect);
            yield return T("Giri già pronti", "capo");
            yield return D("riga", I("gold", 34), Pezzi.Nome("Raccolta dell'oro", "Passa da tutti i tuoi porti, svuota le casse e porta l'oro nel porto che scegli: lì diventa tuo. Con l'oro a bordo attira più nemici"));
            yield return Tendina("raccolta", raccoglie ? r.stops[0].portId : 0, id => { if (id != 0) s.RaccogliOro(r.id, id); }, (raccoglie ? new (int, string)[0] : new[] { (0, "Porta l'oro a…") }).Concat(miei.Select(p => (p.id, $"Porta l'oro a {p.name}"))));
            var rum = s.Fonti(Good.Rum).Find(p => Itinerary.MakesHere(p).Contains(Good.Rum));
            if (rum != null && gioco.fleet.Distribution(Good.Rum, rum.id).Count > 1)
                yield return D("voce", I("rum", 34), Pezzi.Nome("Distribuisci il rum", $"Da {rum.name} a tutti i tuoi porti che non lo fanno, in parti uguali"), Bottone(null, "Imposta", () => s.Distribuisci(Good.Rum, rum.id)));
            // Le palle migliori che si possono spedire, dal porto che ne ha di più.
            var (palle, armi) = new[] { Good.Ball, Good.Bound, Good.Scrap }.Select(g => (g, s.Fonti(g).OrderByDescending(p => p.stock[g]).FirstOrDefault())).FirstOrDefault(x => x.Item2 != null);
            if (armi != null && gioco.fleet.Distribution(palle, armi.id).Count > 1)
                yield return D("voce", I(Ic(palle), 34), Pezzi.Nome("Distribuisci le palle", $"Da {armi.name} a tutti i tuoi porti: a ognuno quelle che mancano alla sua scorta"), Bottone(null, "Imposta", () => s.Distribuisci(palle, armi.id)));
        }

        static string Perche(Reason x, Good g)
        {
            switch (x.kind)
            {
                case ReasonKind.Stopped: return $"{x.port.name} è fermo: è senza {Piccolo(g)}";
                case ReasonKind.Build: return $"Per migliorare {x.port.name}: {x.amount:0} {Piccolo(g)}";
                case ReasonKind.Arms: return $"A {x.port.name} ne mancano {x.amount:0} per la scorta";
                case ReasonKind.Full: return $"Il magazzino di {x.port.name} è pieno e la produzione è ferma";
                case ReasonKind.Works: return $"{x.port.name} ne fa {Piccolo(Itinerary.MadeWith(x.port, g).Value)}";
                default: return Ammo.Is(g) && x.port.owner == Owner.Player ? $"{x.port.name} ha già la scorta completa" : $"{x.port.name} paga {Decimale(x.port.owner == Owner.Enemy ? Smuggling.PriceOf(g, x.port) : Progress.SellPrice(g, x.port))} oro l'unità";
            }
        }

        /// <summary>Le rotte complete che convengono di più per la merce scelta. Si calcolano una volta sola: cercare la strada costa.</summary>
        Nodo Consigli(Route r, Good g, int? da)
        {
            var chiave = $"{r.id} {g} {da}";
            if (consigli.chiave != chiave) consigli = (chiave, Advice.Suggest(gioco, r, g, da is int id ? new List<Port> { mondo.PortBy(id) } : s.Fonti(g).Count > 0 ? s.Fonti(g) : s.Contrabbandieri(g)));
            if (consigli.rotte.Count == 0) return null;
            return Tutti(T("Rotte suggerite", "capo"),
                Tutti(consigli.rotte.Select(c => D("voce", D("nome", T($"{s.NomePorto(c.from)} ► {s.NomePorto(c.to)}", "forte"), c.caught > 0 ? T($"Contrabbando: {Cento(c.caught)} di essere scoperto", "piccolo male") : null, Tutti(c.reasons.Select(x => T(Perche(x, g), "piccolo"))),
                        c.back is Good b ? Dato(Ic(b), "Al ritorno porta " + Piccolo(b), "piccolo") : null, c.served > 0 ? T(c.served == 1 ? "La porta già una nave" : $"La portano già {c.served} navi", "piccolo") : null,
                        D("riga a-capo", Dato("clock", Orologio(c.seconds), "piccolo"), Dato("danger", $"{(1 - c.chance) * 100:0}% di rischio", c.chance < .7 ? "piccolo male" : "piccolo"), c.gold == 0 ? null : Dato("gold", $"{(c.gold < 0 ? $"costa circa {Prezzo(-c.gold)}" : $"circa {Soldi(c.gold)}")} a giro{(c.later ? ", dopo la lavorazione" : "")}", "piccolo"))),
                    Bottone(null, c.caught > 0 ? "Valuta" : "Imposta", () => s.Porta(g, c.from, c.to), true)))),
                T("Oppure scegli tu", "capo"));
        }

        /// <summary>La merce è scelta: si vedono solo i porti adatti, qui e sulla mappa.</summary>
        IEnumerable<Nodo> Scegli(Good g, int? da)
        {
            Nodo Riga(Port p, string testo) => D("voce", Pezzi.Nome(p.name, testo), Bottone(null, "Scegli", () => s.ScegliPorto(p.id)));
            if (da == null)
            {
                yield return T("<b>Da dove la prendi?</b> Tocca un porto evidenziato sulla mappa, o scegli qui.", "nota");
                foreach (var p in s.Fonti(g)) yield return Riga(p, Itinerary.MakesHere(p).Contains(g) ? "la produce" : $"{Intero(p.stock[g])} in magazzino");
                var dai = s.Contrabbandieri(g);
                if (dai.Count > 0) yield return T("Di contrabbando", "capo");
                foreach (var p in dai) yield return Riga(p, $"nemico, la vende a {Decimale(Smuggling.CostOf(g, p))} oro");
                yield break;
            }
            var altri = Finder.Dealers(gioco, g).Where(d => d.port.id != da && d.buys).ToList();
            var miei = altri.Where(d => d.port.owner == Owner.Player).OrderByDescending(d => Progress.SellPrice(g, d.port)).ToList();
            var lavora = miei.Where(d => Itinerary.MadeWith(d.port, g) != null).ToList();
            var compra = miei.Except(lavora).ToList();
            var straniero = mondo.PortBy(da).owner == Owner.Enemy;
            var nemici = altri.Where(d => !straniero && d.port.owner == Owner.Enemy && gioco.Smuggles(d.port.id) && Smuggling.Wants(d.port, g)).OrderByDescending(d => Smuggling.PriceOf(g, d.port)).ToList();
            yield return T($"{(straniero ? "Si compra di contrabbando" : "Si carica")} a {s.NomePorto(da.Value)}. <b>Dove la porti?</b> Tocca un porto evidenziato sulla mappa, o scegli qui.", "nota");
            foreach (var (titolo, chi) in new[] { ("La lavorano", lavora), ("La comprano", compra), ("Di contrabbando", nemici) })
            {
                if (chi == nemici && miei.Count == 0) yield return T("Per ora nessun altro tuo porto vuole questa merce.", "nota");
                if (chi.Count == 0) continue;
                yield return T(titolo, "capo");
                foreach (var d in chi) yield return Riga(d.port, chi == nemici ? $"nemico, compra a {Decimale(Smuggling.PriceOf(g, d.port))} oro" : Traffico(d, g));
                if (chi == compra && compra.Count > 1 && !straniero) yield return Bottone("route", Ammo.Is(g) ? "A tutti, dove mancano" : "A tutti, in parti uguali", () => s.Distribuisci(g, da.Value));
            }
        }

        /// <summary>Il porto toccato sulla mappa: cosa si carica, cosa ci si porta.</summary>
        IEnumerable<Nodo> FoglioPorto(Port p)
        {
            var mio = p.owner == Owner.Player;
            var modifica = s.InModifica != null;
            if (!gioco.vision.Knows(p.dock)) { yield return T("Un porto mai visto da vicino: avvicinati per sapere cosa fa.", "nota"); yield break; }
            var fatte = Itinerary.MakesHere(p);
            var compra = Seas.GoodsIn(mondo).Where(p.Buys).ToList();
            if (mio) yield return D("riga", NomePorto(p)); else foreach (var n in FoglioNemico(p, modifica)) yield return n;
            if (modifica && mio)
            {
                var carica = Itinerary.LoadsAt(p);
                if (carica.Count > 0) { yield return T("Cosa carichi qui?", "capo"); yield return Griglia(carica, g => s.Prendi(g, p.id), g => $"{(fatte.Contains(g) ? "fatto qui, " : "")}{Intero(p.stock[g])} pronti"); }
                var porta = compra.Where(g => !fatte.Contains(g) && s.Fonti(g).Any(f => f != p)).ToList();
                if (porta.Count > 0) { yield return T("O cosa ci porti?", "capo"); yield return Griglia(porta, g => s.Porta(g, s.Fonti(g).First(f => f != p).id, p.id), g => Itinerary.MadeWith(p, g) is Good m ? $"ne fa {Piccolo(m)}" : Ammo.Is(g) ? $"ne mancano {Materials.LackingOf(p, g):0}" : $"compra a {Decimale(Progress.SellPrice(g, p))} oro"); }
            }
            yield return T("Cosa si lavora qui", "capo");
            yield return Lavorazioni(p, false);
            if (!modifica && mio)
            {
                { yield return T("A chi vendere", "capo"); foreach (var n in Sbocchi(p, false)) yield return n; }
                yield return T("Cosa compra", "capo");
                foreach (var n in Richieste(p, false)) yield return n;
            }
            else if (mio) yield return T($"Compra: {Elencati(compra.Select(Piccolo).ToList())}.", "nota");
            if (mio) { yield return T("Navi che passano di qui", "capo"); foreach (var n in Passano(p, false)) yield return n; }
        }

        /// <summary>Quanta merce aspettare prima di ripartire: così ogni viaggio porta abbastanza da lavorare.</summary>
        Nodo Aspetta(Route r, int i, Port p)
        {
            if (!(r.stops[i].load is Good g)) return null;
            var nave = gioco.fleet.ShipOf(r);
            // A un porto nemico se ne vende poca: caricarne di più non serve. Le palle si contano a dozzine.
            var massimo = nave == null ? 0 : Math.Min(Math.Floor(Data.StatsFor(nave).hold / Data.Of(g).size), gioco.fleet.Cap(r.stops, i));
            var passo = Ammo.Is(g) ? 24 : 5;
            var ora = Math.Min(r.stops[i].least, massimo);
            void Metti(double n) => s.Almeno(r.id, i, Math.Max(0, Math.Min(massimo, n)));
            var b = Production.BalanceOf(p).Find(x => x.good == g);
            return D("riga a-capo", Pezzi.Nome(ora > 0 ? $"Parte con almeno {ora:0} di {massimo:0}" : "Parte subito, anche con poco", ora <= 0 ? null : b != null && b.left > 0 ? $"il porto li fa in circa {Math.Ceiling(ora / b.left):0} min" : b != null && b.made > 0 ? "il porto li lavora tutti: non ne avanza" : "qui non si produce: conta solo la scorta"),
                D("riga stretta", Passo("−", ora <= 0, n => Metti(Math.Min(r.stops[i].least, massimo) - n * passo)), Passo("+", ora >= massimo, n => Metti(r.stops[i].least + n * passo)), Bottone(null, "Pieno", () => Metti(massimo), false, ora >= massimo)));
        }

        /// <summary>Il giro già composto: cosa succede a ogni tappa, e come continua.</summary>
        IEnumerable<Nodo> Giro(Route r)
        {
            var tappe = r.stops;
            Port A(int i) => mondo.PortBy(tappe[i].portId);
            void Cambia(int i, Action<Stop> come) { var nuove = tappe.Select(t => t.Copy()).ToList(); come(nuove[i]); s.Tappe(r.id, nuove); }
            // Cambiando l'ordine i punti intermedi non valgono più.
            void Riordina(IEnumerable<Stop> nuove) => s.Tappe(r.id, nuove.Select(t => t.Copy(false)).ToList());
            var giri = Itinerary.TripsOf(tappe, id => mondo.PortBy(id));
            var raccoglie = tappe.Skip(1).Any(t => t.collect);
            var nave = gioco.fleet.ShipOf(r);
            yield return Racconto(tappe);
            var conto = Contrabbando(r);
            yield return D("riga a-capo", Rischio(gioco.fleet.Plan(r), conto));
            if (nave != null && nave.gold > 0) yield return Dato("gold", $"A bordo adesso: {Soldi(nave.gold)} oro, tuo all'arrivo a {A(0).name}");
            for (var k = 0; k < tappe.Count; k++)
            {
                var i = k;
                var t = tappe[i];
                var p = A(i);
                if (p.owner != Owner.Player) { yield return TappaNemica(r, i, conto, come => Cambia(i, come), () => { tappaAperta = null; Riordina(tappe.Where((_, j) => j != i)); }); continue; }
                var arrivano = giri.Where(x => x.to == i).ToList();
                var parte = t.load != null && giri.Any(x => x.from == i);
                var puo = Itinerary.LoadsAt(p);
                if (t.load is Good suo && !puo.Contains(suo)) puo.Insert(0, suo);
                yield return D("riquadro",
                    D("riga", NomePorto(p, i + 1), Quadro("close", () => { tappaAperta = null; Riordina(tappe.Where((_, j) => j != i)); })),
                    D("riga a-capo", T("Lascia", "forte"), Tutti(arrivano.Select(x =>
                    {
                        var serve = t.deliver == Deliver.Auto ? Materials.LackingOf(p, x.good) : 0;
                        var fine = x.fate == Fate.Stock ? Materials.LackingOf(p, x.good) is var meno && meno > 0 ? $"per la scorta, ne mancano {meno:0}" : "la scorta è completa, restano a bordo" : x.fate == Fate.Sell ? serve > 0 ? $"{serve:0} per i miglioramenti, il resto si vende" : "da vendere" : Itinerary.MadeWith(p, x.good) is Good m ? $"per fare {Piccolo(m)}" : "in magazzino";
                        return Dato(Ic(x.good), $"{Piccolo(x.good)}: {fine}");
                    })), i == 0 && raccoglie ? Dato("gold", "l'oro raccolto, che diventa tuo") : null, arrivano.Count == 0 && !(i == 0 && raccoglie) ? T("niente") : null),
                    D("riga a-capo", T("Carica", "forte"), t.load is Good g ? Dato(Ic(g), Piccolo(g) + (parte ? "" : ": nessuna tappa compra questa merce"), parte ? "" : "male") : null, t.collect && i > 0 ? Dato("gold", "l'oro della cassa") : null, t.load == null && !(t.collect && i > 0) ? T("niente") : null,
                        Bottone(null, "Cambia", () => tappaAperta = tappaAperta == i ? null : i, acceso: tappaAperta == i)),
                    parte ? Aspetta(r, i, p) : null,
                    tappaAperta != i ? null : D("colonna",
                        T("Cosa carica", "piccolo"), Tendina("carica", t.load?.ToString() ?? "", x => Cambia(i, q => { q.load = x.Length == 0 ? (Good?)null : (Good)Enum.Parse(typeof(Good), x); q.least = 0; }), new[] { ("", "Niente") }.Concat(puo.Select(x => (x.ToString(), Pezzi.Nome(x) + (Itinerary.MakesHere(p).Contains(x) ? ", fatto qui" : ", in magazzino"))))),
                        T("Quando arriva", "piccolo"), Tendina("arriva", t.deliver, x => Cambia(i, q => q.deliver = x), new[] { (Deliver.Auto, "Decide da solo"), (Deliver.Sell, "Vende tutto"), (Deliver.Store, "Deposita tutto"), (Deliver.Keep, "Non scarica") }),
                        Casella("Ritira l'oro della cassa", null, t.collect, x => Cambia(i, q => q.collect = x)),
                        i > 0 && tappe.Count > 2 ? Bottone(null, "Fallo prima", () => { var nuove = tappe.ToList(); (nuove[i], nuove[i - 1]) = (nuove[i - 1], nuove[i]); tappaAperta = null; Riordina(nuove); }) : null)).Chiave("t" + p.id);
            }
            // Una tappa che riparte vuota può portare via ciò che produce, se qualcuno lo vuole.
            foreach (var t in tappe.Where(t => t.load == null && mondo.PortBy(t.portId).owner == Owner.Player))
                foreach (var g in Itinerary.MakesHere(mondo.PortBy(t.portId)).Where(g => gioco.OwnPorts.Any(p => p.id != t.portId && p.Buys(g) && !Itinerary.MakesHere(p).Contains(g))))
                    yield return Bottone(Ic(g), $"Porta anche {Piccolo(g)} da {s.NomePorto(t.portId)}", () => s.Prendi(g, t.portId));
            yield return D("riga a-capo azioni", Bottone(null, "Aggiungi una merce", () => altraMerce = !altraMerce, acceso: altraMerce), Bottone("undo", "Ricomincia", () => { tappaAperta = null; s.Svuota(r.id); }));
            if (altraMerce) yield return GrigliaCarico();
            yield return T("Tocca un porto sulla mappa per aggiungerlo. Trascina un + per deviare il percorso, tocca un punto per toglierlo.", "nota");
            foreach (var n in GiriPronti(r)) yield return n;
            if (nave != null) yield return Affari(nave);
        }

        // --- Ricerca ---

        Nodo Cerca()
        {
            var r = s.ricerca;
            var preso = s.Toccato();
            return Fianco("Cerca", Quadro("close", () => s.Cerca(null)),
                Linguette(r.cosa, x => s.Cerca(new Ricerca { cosa = x }), (Ricerca.Cosa.Merci, "Risorse", "store"), (Ricerca.Cosa.Navi, "Nemici", "attack"), (Ricerca.Cosa.Mostri, "Mostri", "danger")), new[] {
                preso != null ? Preda(preso, true) : null,
                s.scelto is int id ? Tutti(s.Diretta(id) ? null : Bottone("sails", "Vai lì", () => s.VaiAlPorto(id)), Tutti(FoglioPorto(mondo.PortBy(id)))) : null,
                r.cosa != Ricerca.Cosa.Merci ? Tutti(Nemici(r)) : r.merce is Good g ? Tutti(Bottone("undo", "Altra risorsa", () => r.merce = null), Tutti(SchedaMerce(g, false)))
                    : Tutti(T("Tocca qualsiasi punto o porto della mappa per andarci.", "nota"), Griglia(Seas.GoodsIn(mondo).Concat(Data.AllGoods.Where(x => Data.Of(x).rare && Nave.cargo[x] > 0)).Distinct(), x => r.merce = x)) }).Chiave("cerca");
        }

        IEnumerable<Nodo> Nemici(Ricerca r)
        {
            var tutti = r.cosa == Ricerca.Cosa.Navi ? Finder.EnemyShips(gioco) : Finder.Lairs(gioco);
            yield return T("La vela ti porta dal nemico, le spade lo attaccano, anche se si sposta. Chi è nella nebbia si trova di sicuro dentro il cerchio rosso.", "nota");
            yield return D("riga a-capo", Bottone(null, "Tutti", () => r.livello = null, acceso: r.livello == null), Tutti(tutti.Select(f => f.level).Distinct().OrderBy(n => n).Select(n => Bottone(null, n.ToString(), () => r.livello = n, acceso: r.livello == n).Guida("livello " + n, r.livello != n))));
            var mostra = tutti.Where(f => r.livello == null || f.level == r.livello).ToList();
            // La guida indica una nave libera: torri e difensori di un porto sono un brutto inizio.
            var facile = mostra.Find(f => string.IsNullOrEmpty(f.guards)) ?? mostra.FirstOrDefault();
            foreach (var f in mostra) yield return Preda(f, false, f == facile);
            if (mostra.Count == 0) yield return T(r.livello != null ? "Nessuno di questo livello nel mare che conosci." : r.cosa == Ricerca.Cosa.Navi ? "Nessuna nave nemica nel mare che conosci. Esplora ancora." : "Nessun covo nel mare che conosci. Esplora ancora.", "nota");
        }

        /// <summary>Un nemico o un covo trovato, con il tasto che ci porta ad attaccarlo.</summary>
        Nodo Preda(Found f, bool preso, bool guida = false)
        {
            var dove = f.at.r > 0 ? "Nella nebbia, ma in questa zona" : f.seen ? "In vista" : "Sempre qui";
            var testo = f.lairId != null && f.left > 0 ? $"Torna tra {Orologio(f.left)}" : string.IsNullOrEmpty(f.guards) ? dove : $"Difende {f.guards}. {dove}";
            return D(preso ? "voce presa" : "voce", I(f.category is Category c ? Ic(c) : "danger", 38), Pezzi.Nome($"{(f.category is Category k ? Data.Of(k).name : "Mostro")} Liv {f.level}", $"{testo}, a {(f.at.r > 0 ? "circa " : "")}{f.far:0} m"),
                Quadro("center", () => { s.ricerca.toccato = f.key; s.Mostra(f.at); }), Quadro("sails", () => s.Raggiungi(f)), B("quadro fuoco", () => s.Caccia(f), I("attack", 28)).Guida("caccia", guida)).Chiave((preso ? "x" : "f") + f.key);
        }
    }
}
