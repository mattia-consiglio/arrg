using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Tutto ciò che lavora per il giocatore: mercantili, filiere, navi da guerra, porti e mari.</summary>
    public sealed partial class Schermo
    {
        /// <summary>I mercantili da mostrare: tutti (0) o quelli che toccano un porto.</summary>
        int filtro;
        (int nave, Category? diventa)? sceltaNave;
        static readonly Good[][] Filiere =
        {
            new[] { Good.Cane, Good.Rum, Good.Ration }, new[] { Good.Grain, Good.Flour, Good.Biscuit, Good.Ration }, new[] { Good.Wood, Good.Plank }, new[] { Good.Iron, Good.Ingot, Good.Cannon }, new[] { Good.Iron, Good.Ingot, Good.Ball },
            new[] { Good.Water }, new[] { Good.Cotton, Good.Cloth }, new[] { Good.Nugget, Good.Bullion, Good.Jewel },
        };

        Nodo SchedaFlotta() => Scheda("Flotta", Chiudi, Oro(Nave.gold),
            Linguette(reparto, x => { reparto = x; tendina = null; sceltaNave = null; }, (Reparto.Mercantili, "Mercantili", "trader"), (Reparto.Risorse, "Risorse", "flow"), (Reparto.Guerra, "Da guerra", "ward"), (Reparto.Porti, "Porti", "port"), (Reparto.Mari, "Mari", "sea")),
            Tutti(reparto switch { Reparto.Risorse => Risorse(), Reparto.Guerra => Guerra(), Reparto.Porti => Porti(), Reparto.Mari => Mari(), _ => Mercantili() })).Chiave("flotta" + reparto);

        List<string> Cantieri => mondo.ports.Where(p => p.shipyard).Select(p => p.name).ToList();

        /// <summary>Ciò che il cantiere sta costruendo da solo.</summary>
        Nodo Lavori()
        {
            var c = gioco.yard.State;
            if (c == null) return null;
            var manca = c.missing.Select(m => $"{m.amount:0} {Piccolo(m.good)}").ToList();
            if (c.shortBy > 0) manca.Add($"{Prezzo(c.shortBy)} oro");
            return D("riga", I(Ic(c.category), 26), T($"{(c.mends ? "Riparazione automatica:" : c.left == null ? "Il cantiere aspetta" : "Il cantiere prepara")} {NomeTipo(c.category).ToLower()} Liv {c.level} {(c.mends ? "a" : "per")} {c.port}: {(c.left == null ? "mancano " + Elencati(manca) : $"{Prezzo(c.cost)} oro, tra {c.left:0} s")}", "nota cresce"));
        }

        IEnumerable<Nodo> Mercantili()
        {
            yield return Lavori();
            yield return AggiustaTutte();
            var miei = gioco.OwnPorts;
            if (mondo.routes.Count == 0)
            {
                yield return T(miei.Count < 2 ? "Una rotta collega due porti tuoi. Conquista il secondo, poi compra un mercantile al cantiere." : $"Compra un mercantile al cantiere: ce l'hanno {Elencati(Cantieri)}. Poi scegli cosa trasporta e dove portarlo.", "nota");
                yield break;
            }
            if (miei.TrueForAll(p => p.id != filtro)) filtro = 0;
            if (miei.Count > 1)
                yield return Tendina("filtro", filtro, x => filtro = x, new[] { (0, $"Tutti i mercantili ({mondo.routes.Count})") }.Concat(miei.Select(p => (p.id, $"Passano da {p.name} ({CheToccano(p.id).Count})"))));
            var quali = filtro == 0 ? mondo.routes : CheToccano(filtro);
            if (quali.Count == 0) yield return T($"Nessun mercantile passa da {s.NomePorto(filtro)}.", "nota");
            foreach (var r in quali) yield return CartaRotta(r);
        }

        string StatoRotta(Route r)
        {
            var qui = s.NomePorto(r.stops[r.next].portId);
            if (r.selling) return $"Va a {qui}, dove sarà venduto";
            if (gioco.fleet.Awaited(r) is var (g, bordo, serve)) return $"A {qui}, aspetta il carico: {bordo:0} di {serve:0} {Piccolo(g)}";
            if (gioco.fleet.Lingers(r) is var attesa && attesa > 0) return $"A {qui}, aspetta il momento buono per il contrabbando: salpa tra {Orologio(attesa)}";
            if (gioco.LaidBy(r.shipId) is Laid guasta) return $"Abbattuto: è a {s.NomePorto(guasta.portId)}, da riparare";
            return gioco.fleet.ShipOf(r) == null ? "Senza nave: comprane una al cantiere" : r.fleeing ? "In fuga da un nemico" : r.waiting == null ? $"Verso {qui}" : r.stops.Count < 2 ? $"Fermo a {qui}, senza rotta" : $"In porto: {qui}";
        }

        /// <summary>I conti di un giro, null se non passa da porti nemici.</summary>
        Forecast Contrabbando(Route r)
        {
            var nave = gioco.fleet.ShipOf(r);
            return nave == null || r.stops.Count < 2 || !r.stops.Any(t => mondo.PortBy(t.portId).owner == Owner.Enemy) ? null : Advice.Tell(gioco, nave, r.stops, gioco.fleet.Plan(r).seconds);
        }

        Nodo Rischio(RoutePlan piano, Forecast conto) => Tutti(Dato("clock", $"{Orologio(piano.seconds)} a giro"), Dato("danger", $"{piano.chance * 100:0}% senza attacchi", piano.chance < .7 ? "male" : piano.quiet ? "bene" : ""), conto == null ? null : Dato("danger", $"{Cento(conto.caught)} scoperto", "male"));

        /// <summary>Un mercantile: dove va, cosa porta e tutto ciò che si può farne.</summary>
        Nodo CartaRotta(Route r)
        {
            var nave = gioco.fleet.ShipOf(r);
            var guasta = nave == null ? gioco.LaidBy(r.shipId)?.ship : null;
            var gira = r.stops.Count > 1;
            var piano = gira ? gioco.fleet.Plan(r) : null;
            var st = nave == null ? default : Data.StatsFor(nave);
            var merci = nave == null ? new List<Good>() : Data.AllGoods.Where(g => Progress.UnitsOf(nave.cargo, g) > 0).ToList();
            var sospesa = r.renew && r.losses >= Yard.Setbacks;
            return D("riquadro",
                D("riga a-capo", I("trader", 36).Guida("nave" + r.shipId), Nome(nave == null && guasta == null ? "Mercantile" : $"Mercantile Liv {(nave ?? guasta).level}", StatoRotta(r)),
                    nave == null ? null : Dato("life", $"{Math.Ceiling(nave.hp):0}/{st.maxHp:0}"), gira ? Rischio(piano, Contrabbando(r)) : null, Dato("gold", $"{Segno(r.earned)} finora")),
                gira ? D("riga viaggio", D("cresce", T(string.Join(" ► ", r.stops.Select(t => s.NomePorto(t.portId))), "forte"), Racconto(r.stops)), Mappina(r, piano)) : null,
                nave == null ? null : D("riga a-capo", Dato("hold", $"{Carico(Progress.CargoUsed(nave.cargo), st.hold)}/{Capienza(st.hold)}"), Tutti(merci.Select(g => Dato(Ic(g), $"{Progress.UnitsOf(nave.cargo, g):0} {Piccolo(g)}"))),
                    nave.gold > 0 ? Dato("gold", $"{Soldi(nave.gold)}, tuo all'arrivo a {s.NomePorto(r.stops[0].portId)}") : null, merci.Count == 0 && nave.gold <= 0 ? T("Stiva vuota", "piccolo") : null),
                D("riga a-capo azioni", r.selling ? null : Bottone("map", gira ? "Modifica rotta" : "Scegli la rotta", () => ApriRotta(r.id), !gira),
                    guasta != null ? null : nave == null ? Bottone("close", "Elimina rotta", () => { gioco.DropRoute(r.id); partita.Salva(); }) : Bottone("center", "Mostra", () => { s.Guarda(nave.id); Chiudi(); }),
                    nave == null || r.selling ? null : MiglioraNave(nave, () => s.MiglioraMercantile(r.id))),
                guasta == null ? null : Aggiusta(guasta),
                nave == null ? null : Affari(nave),
                gira ? Casella("Ripara da sola", sospesa ? "Sospesa: abbattuto due volte di fila. Spegni e riaccendi per riprovare" : "Se viene abbattuto si ripara in 40 secondi, a tue spese, e riprende la rotta", r.renew, x => s.Rinnova(r.id, x)) : null).Chiave("r" + r.id);
        }

        Nodo MiglioraNave(Ship n, Action act)
        {
            if (n.level >= Nave.level) return T($"Livello massimo per ora: non può superare il tuo ({Nave.level}).", "piccolo");
            var conto = gioco.ShipQuote(n);
            var (ora, poi) = (Data.StatsFor(n), Data.StatsFor(n.category, n.level + 1, Data.PointsFor(n.category, n.level + 1), n.gear, n.mood, n.cargo, n.boundless, n.ammo, n.boon));
            var mercantile = n.category == Category.Cargo;
            return Tutti(Bottone(Ic(n.category), $"Migliora al livello {n.level + 1}", () => s.Paga(conto, act)), Conto(conto),
                D("riga a-capo intera", ora.maxHp == poi.maxHp ? null : Dato("life", "Vita " + Cresce(ora.maxHp, poi.maxHp, 0)), mercantile ? null : Dato("attack", "Attacco " + Cresce(Data.AttackOf(ora), Data.AttackOf(poi), 0)),
                    ora.hold >= Data.EndlessHold ? null : Dato("hold", "Stiva " + Cresce(ora.hold, poi.hold, 0)), Dato("sails", "Velocità " + Cresce(ora.speed, poi.speed))));
        }

        /// <summary>Una nave abbattuta: quanto costa rimetterla in mare, o quanto si prende vendendola.</summary>
        Nodo Aggiusta(Ship n)
        {
            var conto = gioco.MendQuote(n);
            var no = gioco.CanMend(n);
            var vale = $"+{Soldi(Arrg.Regole.Game.LaidWorth(n))}";
            if (sceltaNave is var (id, _) && id == n.id)
                return D("riga a-capo", Nome("Vendere questa nave?", "Da riparare vale metà del suo prezzo" + (n.category == Category.Cargo ? ". Perdi anche la sua rotta" : "")),
                    B("fuoco", () => { sceltaNave = null; s.VendiRotta(n.id); }, T("Conferma"), Oro(vale)), Bottone(null, "Annulla", () => sceltaNave = null));
            return Tutti(D("riga a-capo", Bottone("repair", "Ripara", () => s.Paga(conto, () => s.Aggiusta(n.id)), true, no != MendProblem.None).Guida("aggiusta"), Conto(conto), B("", () => sceltaNave = (n.id, null), T("Vendi"), Oro(vale))),
                no == MendProblem.None ? null : T(no == MendProblem.Far ? "Per ripararla attracca a un tuo porto, uno qualsiasi." : no == MendProblem.Battle ? "Non si può riparare durante una battaglia." : "Le navi da guerra si riparano quando finisce l'assalto al porto.", "nota"));
        }

        /// <summary>Le navi da riparare di un reparto, tutte insieme, quando sono più di una.</summary>
        Nodo AggiustaTutte()
        {
            if (mondo.laid.Count < 2) return null;
            var conti = mondo.laid.Select(l => gioco.MendQuote(l.ship)).ToList();
            var tutto = new Bill { cost = conti.Sum(c => c.cost), materials = conti.SelectMany(c => c.materials).GroupBy(m => m.good).Select(m => (m.Key, m.Sum(x => x.need), m.First().have)).ToList() };
            // Se non basta per nessuna si dice che cosa manca, altrimenti si riparano quelle che si può.
            void Tutte() { if (conti.Exists(c => c.Ready && Nave.gold >= c.cost)) s.AggiustaTutte(); else s.Paga(tutto, s.AggiustaTutte); }
            return D("riga a-capo", I("repair", 30), Nome($"Navi da riparare: {mondo.laid.Count}", gioco.Port == null ? "Attracca a un tuo porto per ripararle" : "Se non basta per tutte, ripara prima le meno care"), Conto(tutto), Bottone(null, "Ripara tutte", Tutte, true, mondo.laid.TrueForAll(l => gioco.CanMend(l.ship) != MendProblem.None)));
        }

        static string NomeTipo(Category c) => c == Category.Cargo ? "Mercantile" : Data.Of(c).name;

        /// <summary>Vendere una nave o cambiarle tipo. Si conferma con un secondo tocco, perché non si torna indietro gratis.</summary>
        Nodo Affari(Ship n)
        {
            var r = mondo.RouteOf(n.id);
            var vale = $"+{Soldi(Progress.ShipWorth(n.category, n.level) + n.gold + Progress.CargoWorth(n.cargo))}";
            if (r?.selling == true) return D("riga a-capo", Nome("In vendita", "Appena attracca ricevi l'oro"), Oro(vale), Bottone(null, "Non venderla più", () => s.Libera(r.id)));
            var ormeggiata = gioco.MooredAt(n);
            if (sceltaNave is var (id, diventa) && id == n.id)
            {
                var no = diventa is Category c ? gioco.CanRefit(n.id, c) : RefitProblem.None;
                var nota = no == RefitProblem.Busy ? "La nave sta combattendo: aspetta che sia al sicuro" : no == RefitProblem.Full ? "Hai già il massimo di navi di quel tipo" : no == RefitProblem.Gold ? "Non hai abbastanza oro"
                    : diventa == null ? (ormeggiata == null ? "Prima va nel porto più vicino: si vende appena attracca. " : "") + "Riprendi l'oro speso per comprarla e metà dei miglioramenti" : $"Resta al livello {n.level}" + (r != null && r.stops.Count > 1 ? ". Lascia la sua rotta" : "");
                return D("riga a-capo", Nome(diventa == null ? "Vendere questa nave?" : $"Trasformarla in {NomeTipo(diventa.Value).ToLower()}?", nota),
                    B("fuoco", () => { sceltaNave = null; if (diventa is Category d) s.Trasforma(n.id, d); else s.Vendi(n.id); }, T("Conferma"), Oro(diventa is Category e ? $"−{Prezzo(Progress.RefitCost(e, n.level))}" : vale)).Spento(no != RefitProblem.None),
                    Bottone(null, "Annulla", () => sceltaNave = null));
            }
            return D("riga a-capo",
                Tendina("tipo" + n.id, n.category, c => sceltaNave = (n.id, c), new[] { Category.Cargo, Category.Ward, Category.Bomb }.Select(c => (c, c == n.category ? $"Tipo: {NomeTipo(c).ToLower()}" : $"Trasforma in {NomeTipo(c).ToLower()}, {Progress.RefitCost(c, n.level):0} oro"))),
                r != null && r.stops.Count > 1 ? Bottone("close", "Togli dalla rotta", () => s.Libera(r.id)) : null,
                B("", () => sceltaNave = (n.id, null), T("Vendi"), Oro(vale)).Spento(r == null && ormeggiata == null),
                r == null && ormeggiata == null ? T("Si vende in un tuo porto: mandala a difenderne uno", "piccolo") : null);
        }

        /// <summary>Il giro raccontato a frasi: cosa si porta, da dove a dove, e a cosa serve.</summary>
        Nodo Racconto(List<Stop> tappe)
        {
            Port A(int i) => mondo.PortBy(tappe[i].portId);
            var giri = Itinerary.TripsOf(tappe, id => mondo.PortBy(id));
            var righe = new List<string>();
            for (var da = 0; da < tappe.Count; da++)
            {
                var miei = giri.Where(t => t.from == da).ToList();
                if (!(tappe[da].load is Good g) || miei.Count == 0) continue;
                var dove = miei.Where(t => t.fate != Fate.Sell).Select(t => t.fate == Fate.Stock ? $"a {A(t.to).name}, per la scorta" : Itinerary.MadeWith(A(t.to), g) is Good m ? $"a {A(t.to).name}, che ne fa {Piccolo(m)}" : $"a {A(t.to).name}, in magazzino").ToList();
                var venduta = miei.Where(t => t.fate == Fate.Sell).Select(t => A(t.to).name + (A(t.to).owner == Owner.Enemy ? " (contrabbando)" : "")).ToList();
                if (venduta.Count > 0) dove.Add($"a {Elencati(venduta)}, dove si vende{(venduta.Count > 1 ? " in parti uguali" : "")}");
                var scorta = miei.Where(t => t.fate == Fate.Sell && A(t.to).owner == Owner.Player && tappe[t.to].deliver == Deliver.Auto && Materials.LackingOf(A(t.to), g) > 0).Select(t => A(t.to).name).ToList();
                var nemico = A(da).owner == Owner.Enemy;
                righe.Add($"{(nemico ? $"Compra {Piccolo(g)} di contrabbando a {A(da).name} e ne porta" : $"Porta {Piccolo(g)} da {A(da).name}")} {Elencati(dove)}.{(tappe[da].least > 0 && !nemico ? $" Parte solo con almeno {tappe[da].least:0} a bordo." : "")}{(scorta.Count > 0 ? $" Prima ne lascia la scorta per i miglioramenti a {Elencati(scorta)}." : "")}");
            }
            var casse = tappe.Skip(1).Where(t => t.collect).Select(t => s.NomePorto(t.portId)).ToList();
            if (casse.Count > 0) righe.Add($"Ritira l'oro dalle casse di {(casse.Count > 3 ? $"{casse.Count} porti" : Elencati(casse))}. L'oro resta a bordo e diventa tuo quando la nave arriva a {A(0).name}.");
            return Tutti(righe.Count == 0 ? new[] { T("Questo giro non porta niente: nessuna tappa compra ciò che si carica.", "nota male") } : righe.Select(x => T(x, "nota")).ToArray());
        }

        /// <summary>Le isole toccate da un giro e la strada della nave, viste dall'alto come sulla mappa grande.</summary>
        Nodo Mappina(Route r, RoutePlan piano)
        {
            var porti = r.stops.Select(t => mondo.PortBy(t.portId)).Distinct().ToList();
            var terre = mondo.islands.Where(i => porti.Any(p => p.islandId == i.id)).SelectMany(i => i.land).ToList();
            var linea = new List<Pt> { piano.legs[piano.legs.Count - 1].Last() };
            linea.AddRange(piano.legs.SelectMany(l => l));
            double x0 = Math.Min(terre.Min(c => c.x - c.r), linea.Min(p => p.x)), x1 = Math.Max(terre.Max(c => c.x + c.r), linea.Max(p => p.x)), z0 = Math.Min(terre.Min(c => c.z - c.r), linea.Min(p => p.z)), z1 = Math.Max(terre.Max(c => c.z + c.r), linea.Max(p => p.z));
            const float largo = 160, alto = 104, orlo = 10;
            var scala = (float)Math.Min((largo - orlo * 2) / (x1 - x0), (alto - orlo * 2) / (z1 - z0));
            Vector2 A(double x, double z) => new Vector2(largo / 2 + (float)(x - (x0 + x1) / 2) * scala, alto / 2 + (float)(z - (z0 + z1) / 2) * scala);
            var nave = gioco.fleet.ShipOf(r);
            return Disegno("mappina", c =>
            {
                var d = c.painter2D;
                void Tondo(Vector2 p, float raggio, Color colore) { d.fillColor = colore; d.BeginPath(); d.Arc(p, raggio, 0, 360); d.Fill(); }
                foreach (var t in terre) Tondo(A(t.x, t.z), (float)t.r * scala + 2, Tinte.Hex(0xe9d9a4));
                foreach (var t in terre) Tondo(A(t.x, t.z), (float)t.r * scala, Tinte.Hex(0x7fae55));
                foreach (var (spesso, colore) in new[] { (4f, Tinte.Hex(0x2a1a10)), (2f, Tinte.Hex(0xfff3cf)) })
                {
                    d.strokeColor = colore; d.lineWidth = spesso; d.lineJoin = LineJoin.Round;
                    d.BeginPath(); d.MoveTo(A(linea[0].x, linea[0].z)); foreach (var p in linea) d.LineTo(A(p.x, p.z)); d.Stroke();
                }
                foreach (var p in porti) { Tondo(A(p.dock.x, p.dock.z), 5, Tinte.Hex(0x2a1a10)); Tondo(A(p.dock.x, p.dock.z), 3.5f, Tinte.Hex(0xf2c14e)); }
                if (nave != null) { Tondo(A(nave.x, nave.z), 5.5f, Color.white); Tondo(A(nave.x, nave.z), 4, Tinte.Hex(0xb93a26)); }
            });
        }

        Nodo CartaMercantile(Route r, Ship n)
        {
            var st = Data.StatsFor(n);
            var guarda = s.vista.guardata == n.id && s.vista.segue;
            var scorta = gioco.escorting == n.id;
            return D("carta pergamena blocca", Pergamena.Foglietto(),
                D("cresce", Nome($"Mio mercantile  <size=80%>Liv {n.level}</size>", StatoRotta(r)), Barra(n.hp / st.maxHp, $"{Math.Ceiling(n.hp):0}/{st.maxHp:0}", "", "life"),
                    D("riga numeri", Dato("attack", $"{Data.AttackOf(st):0}"), Dato("sails", Decimale(st.speed)), Dato("gold", Segno(r.earned)), Dato("hold", $"{Progress.CargoUsed(n.cargo):0}/{st.hold:0}")), Stiva(n.cargo, st.hold),
                    D("riga", T("Segui con", "piccolo"), Bottone("center", "Vista", () => s.Guarda(guarda ? null : n.id), acceso: guarda), Bottone("ship", "Nave", () => s.Scorta(scorta ? null : n.id), acceso: scorta))),
                D("colonnina", Quadro("close", s.Lascia), Quadro("route", () => ApriRotta(r.id))));
        }

        // --- Navi da guerra ---

        Nodo Ordini(Ship n)
        {
            var posti = new List<(Post posto, string nome)> { (new Post(PostKind.Follow, 0), "Segui me") };
            posti.AddRange(gioco.OwnPorts.Select(p => (new Post(PostKind.Guard, p.id), $"Difendi {p.name}")));
            posti.AddRange(mondo.routes.Where(r => r.stops.Count > 1 && gioco.fleet.ShipOf(r) != null).Select(r => (new Post(PostKind.Escort, r.id), $"Scorta il mercantile per {s.NomePorto(r.stops[r.next].portId)}")));
            var suo = n.post ?? posti[0].posto;
            string Id(Post p) => $"{p.kind}-{p.id}";
            var voci = new List<(string, string)>();
            foreach (var (posto, nome) in posti)
            {
                var (usati, massimo) = gioco.squadron.Room(posto);
                if (usati < massimo || posto.Same(suo)) voci.Add((Id(posto), $"{nome} ({usati}/{massimo})"));
            }
            return Tendina("ordine" + n.id, Id(suo), k => s.Ordina(n.id, posti.Find(p => Id(p.posto) == k).posto), voci);
        }

        IEnumerable<Nodo> Guerra()
        {
            var navi = gioco.squadron.Ships;
            yield return AggiustaTutte();
            yield return T(gioco.Warships > 0 ? $"Navi da guerra: {gioco.Warships} su {gioco.WarshipLimit}. Possono seguirti in {gioco.FollowLimit}{(gioco.FollowLimit < 6 ? ", di più con la Ricerca" : "")}. Una nave abbattuta non si perde: si ripara in un tuo porto."
                : $"Vascelli e bombarde si comprano al cantiere: ce l'hanno {Elencati(Cantieri)}. Ti seguono, difendono un porto o scortano un mercantile.", "nota");
            foreach (var l in mondo.laid.Where(l => l.ship.IsWarship))
                yield return D("riquadro", D("riga a-capo", I(Ic(l.ship.category), 36), Nome($"{Data.Of(l.ship.category).name} Liv {l.ship.level}", $"{(l.ship.category == Category.Ward ? "Abbattuto" : "Abbattuta")}: è a {s.NomePorto(l.portId)}, da riparare")), Aggiusta(l.ship)).Chiave("g" + l.ship.id);
            foreach (var n in navi)
            {
                var st = Data.StatsFor(n);
                yield return D("riquadro",
                    D("riga a-capo", I(Ic(n.category), 36).Guida("nave" + n.id), Nome($"{Data.Of(n.category).name} Liv {n.level}", n.targetId != null ? "In combattimento" : Data.WarshipUse(n.category)), Dato("life", $"{Math.Ceiling(n.hp):0}/{st.maxHp:0}"), Dato("attack", $"{Data.AttackOf(st):0}"), Dato("ball", Bordate(BordateDi(n)), BordateDi(n) <= Poche ? "male" : "")),
                    D("riga a-capo", Ordini(n), Bottone("center", "Mostra", () => { s.Guarda(n.id); Chiudi(); }), MiglioraNave(n, () => s.MiglioraGuerra(n.id))),
                    Affari(n)).Chiave("g" + n.id);
            }
        }

        Nodo CartaGuerra(Ship n)
        {
            var st = Data.StatsFor(n);
            return D("carta pergamena blocca", Pergamena.Foglietto(),
                D("cresce", Nome($"{Data.Of(n.category).name}  <size=80%>Liv {n.level}</size>"), Barra(n.hp / st.maxHp, $"{Math.Ceiling(n.hp):0}/{st.maxHp:0}", "", "life"), D("riga", Dato("attack", $"{Data.AttackOf(st):0}"), Dato("ball", Bordate(BordateDi(n)), BordateDi(n) <= Poche ? "male" : ""), Ordini(n))),
                D("colonnina", Quadro("close", s.Lascia), Quadro("route", () => { Chiudi(); (aperto, reparto) = (Pannello.Flotta, Reparto.Guerra); })));
        }

        // --- Porti ---

        IEnumerable<Nodo> Porti()
        {
            yield return Lavori();
            foreach (var p in gioco.OwnPorts)
            {
                var o = Production.OutputOf(p);
                var torri = gioco.sieges.TowersOf(p).Count;
                var difesa = gioco.squadron.Mates(new Post(PostKind.Guard, p.id)).Count;
                var avvisi = new List<string>();
                if (p.halted > 0) avvisi.Add($"Saccheggiato: la produzione riprende tra {Orologio(p.halted)}");
                if (Pieno(p)) avvisi.Add("Magazzino pieno: la produzione è ferma");
                if (Fermo(p) is Good g) avvisi.Add($"Manca {Piccolo(g)}: la lavorazione è ferma");
                if (gioco.sieges.Exposed(p) && torri == 0 && difesa == 0) avvisi.Add("Può essere attaccato e non ha difese");
                if (new[] { WorksId.Store, WorksId.Work, WorksId.Step, WorksId.Tower }.Any(id =>
                {
                    if (id == WorksId.Work && o == null || id == WorksId.Step && p.step == null || Production.WorksLevel(id, p) > Nave.level || Production.NeedsTower(id, p)) return false;
                    var conto = gioco.WorksQuote(id, p);
                    return conto.Ready && Nave.gold >= conto.cost;
                })) avvisi.Add("Puoi permetterti un miglioramento");
                var pronte = Data.AllGoods.Where(x => p.stock[x] >= 1).ToList();
                yield return D("riquadro",
                    D("riga a-capo", NomePorto(p), Bottone("port", "Apri", () => ApriPorto(p.id), true), Bottone("sails", "Vai", () => { s.Difendi(p.id); Chiudi(); })),
                    D("riga a-capo", Dato("store", $"{Math.Floor(Production.StockUsed(p)):0}/{Production.StoreSize(p):0}"), Dato("gold", Soldi(p.chest)), Dato("tower", torri.ToString()), Dato("ward", difesa.ToString()), Protetto(p) ? Dato("shield", "Protetto") : null),
                    pronte.Count > 0 ? D("riga a-capo", pronte.Select(x => Dato(Ic(x), $"{Intero(p.stock[x])} {Piccolo(x)}", "piccolo")).ToArray()) : null,
                    Presidio(p), Tutti(avvisi.Select(a => T("! " + a, "nota male")))).Chiave("p" + p.id);
            }
        }

        /// <summary>Quante navi deve avere un porto: quelle che mancano le costruisce il cantiere.</summary>
        Nodo Presidio(Port p)
        {
            var g = p.garrison;
            var vuole = g.ward + g.bomb;
            Nodo Conta(string icona, string quanto, bool meno, bool piu, Action<int> cambia) => D("riga stretta", Passo("−", !meno, _ => cambia(-1)), icona == null ? null : I(icona, 26), T(quanto, "quanti"), Passo("+", !piu, _ => cambia(1)));
            return D("riga a-capo", Nome("Difesa fissa", g.losses >= Yard.Setbacks && vuole > 0 ? "Sospesa: due navi abbattute di fila. Cambia un numero per riprovare" : vuole > 0 ? "Il cantiere costruisce le navi che mancano e ripara quelle abbattute" : "Scegli quante navi deve avere sempre"),
                Conta("ward", g.ward.ToString(), g.ward > 0, vuole < gioco.GuardLimit, n => s.Presidio(p.id, q => q.ward += n)),
                Conta("bomb", g.bomb.ToString(), g.bomb > 0, vuole < gioco.GuardLimit, n => s.Presidio(p.id, q => q.bomb += n)),
                vuole > 0 ? Conta(null, $"Liv {g.level}", g.level > 1, g.level < Nave.level, n => s.Presidio(p.id, q => q.level += n)) : null);
        }

        // --- Mari ---

        IEnumerable<Nodo> Mari()
        {
            yield return T("I mari stanno uno accanto all'altro sulla stessa mappa, divisi da mura. Battuto l'ammiraglio di un mare, gli sbarramenti dei varchi calano e si passa navigando. Le navi e le rotte possono andare da un mare aperto all'altro.", "nota");
            var qui = Seas.In(mondo, gioco.Player?.At ?? s.vista.centro).Number;
            foreach (var m in mondo.seas)
            {
                var miei = mondo.ports.Count(p => p.sea == m.Number && p.owner == Owner.Player);
                var capo = Grande(m.info.admiral);
                var stato = !m.open ? "I varchi sono chiusi: si aprono battendo l'ammiraglio del mare prima" : $"Porti tuoi: {miei} di 10. " + (m.beaten ? $"{capo} è in fondo al mare" : miei >= Seas.BossPorts ? $"{capo} ti aspetta: è la corona sulla mappa" : $"Con {Seas.BossPorts} arriva {m.info.admiral}");
                yield return D("riquadro", D("riga", I(m.beaten ? "crown" : m.open ? "sea" : "lock", 38), Nome(m.info.name + (m.info.rise > 0 ? $"  <size=80%>nemici +{m.info.rise} livelli</size>" : ""), $"{m.info.about}\n{stato}"),
                    m.Number == qui ? T("Sei qui", "forte") : null, Bottone("map", "Vedi", () => { Chiudi(); s.MostraMare(m.Number); })));
            }
        }

        // --- Filiere ---

        /// <summary>Come una merce arriva a chi la lavora: sul posto, con una nave, o ancora no.</summary>
        (bool va, string testo) Passaggio(Good da, Good a, List<Port> miei)
        {
            var chi = miei.Where(p => Itinerary.MadeWith(p, da) == a).ToList();
            var posto = chi.Any(p => Itinerary.MakesHere(p).Contains(da));
            var navi = mondo.routes.Count(r => Itinerary.TripsOf(r.stops, id => mondo.PortBy(id)).Any(t => t.good == da && chi.Any(p => p.id == r.stops[t.to].portId)));
            if (posto || navi > 0) return (true, string.Join(", ", new[] { posto ? "sul posto" : null, navi > 0 ? navi == 1 ? "1 nave" : $"{navi} navi" : null }.Where(x => x != null)));
            return (false, chi.Count > 0 && miei.Any(p => Itinerary.MakesHere(p).Contains(da)) ? "manca la rotta" : "");
        }

        IEnumerable<Nodo> Risorse()
        {
            var miei = gioco.OwnPorts;
            var ci = Seas.GoodsIn(mondo);
            yield return T("Ogni riga va dalla materia prima al prodotto finito, che vale di più. Tocca una merce per sapere chi la produce, chi la lavora e chi la compra.", "nota");
            if (miei.Any(p => p.pace < 1)) yield return Notte();
            if (merce is Good scelta)
                yield return D("riquadro", D("riga azioni", Bottone("map", "Sulla mappa", () => { Chiudi(); s.Cerca(new Ricerca { merce = scelta }); }), Quadro("close", () => merce = null)), Tutti(SchedaMerce(scelta, true)));
            foreach (var fila in Filiere.Where(f => ci.Contains(f[0])))
                yield return D("catena", fila.Select((g, i) =>
                {
                    var ritmo = miei.SelectMany(p => new[] { Production.OutputOf(p), Production.StepOf(p) }).Where(o => o?.good == g).Sum(o => o.perMinute);
                    var scorta = miei.Sum(p => Math.Floor(p.stock[g]));
                    var chi = Finder.Dealers(gioco, g).Where(d => d.makes).ToList();
                    var dove = miei.Where(p => Itinerary.MakesHere(p).Contains(g)).Select(p => p.name).ToList();
                    var stato = ritmo > 0 ? $"{Decimale(ritmo)} al minuto" : chi.Any(d => d.port.owner == Owner.Player) ? "da acquistare" : miei.Any(p => p.crafts.Any(c => c.to == g)) ? "un tuo porto può produrre, dopo l'acquisto" : chi.Count > 0 ? "in mano nemica" : "da scoprire";
                    var (va, testo) = i > 0 ? Passaggio(fila[i - 1], g, miei) : default;
                    return D("tratto", i > 0 ? Freccia(testo, va) : null, B(merce == g ? "anello acceso" : ritmo > 0 ? "anello" : "anello fioco", () => merce = merce == g ? null : g, I(Ic(g), 40), D("nome", T(Pezzi.Nome(g), "forte"), T(stato, "piccolo"),
                        dove.Count > 0 ? T(dove.Count > 1 ? $"in {dove.Count} porti" : $"a {dove[0]}", "piccolo") : null, scorta > 0 ? T($"{scorta:0} da parte", "piccolo") : null)));
                }).ToArray());
            yield return T($"Le razioni vogliono gallette e rum insieme. Cibo, acqua e rum si vendono in tutti i porti{(miei.Count > 1 ? ": un mercantile può distribuire il rum tra i tuoi, dalla scelta della rotta" : "")}.", "nota");
        }

        /// <summary>Cosa fa un porto con una merce, a parole.</summary>
        string Traffico(Dealer d, Good g)
        {
            var p = d.port;
            var ne = Itinerary.MadeWith(p, g);
            var poi = p.step != null && p.step.from.Any(f => f.good == g) ? p.step.to : (Good?)null;
            var b = Production.BalanceOf(p).Find(x => x.good == g);
            var fa = b != null && b.made > 0;
            var parti = new List<string>();
            if (ne is Good m && fa) parti.Add($"ne fa {Decimale(b.made)} al minuto e ne usa {Decimale(b.used)} per {Piccolo(m)}");
            else if (d.makes) parti.Add(fa ? $"ne fa {Decimale(b.made)} al minuto" : poi == null && p.step?.to == g ? "può produrre, acquistando la lavorazione" : "produce questa merce");
            if (ne is Good n && !fa) parti.Add($"ne fa {Piccolo(n)}");
            else if (d.works && poi is Good q && ne == null) parti.Add($"ne farebbe {Piccolo(q)}, acquistando la lavorazione");
            var scorta = Ammo.Is(g) && p.owner == Owner.Player;
            if (g == Good.Ball && scorta) parti.Add($"ne vende {Intero(p.shelf)}");
            if (scorta && Materials.LackingOf(p, g) > 0) parti.Add($"ne mancano {Materials.LackingOf(p, g):0} alla sua scorta");
            if (d.buys && ne == null && !d.makes && !scorta) parti.Add($"compra a {Decimale(Market.PriceAt(p, g))} oro");
            if (Market.ByLot(p, g)) parti.Add($"si compra a {Decimale(Market.CostAt(p, g, p.stall.bought))} oro, ne {(Math.Floor(Market.RoomToBuy(p) / Data.Of(g).size) is var quanti && quanti == 1 ? "resta 1" : $"restano {quanti:0}")}{(p.owner == Owner.Enemy && !gioco.Welcomes(p) ? ", ma adesso non ti fanno entrare" : "")}");
            if (d.stock > 0) parti.Add($"{d.stock:0} in magazzino");
            return string.Join(", ", parti);
        }

        /// <summary>Tutto su una merce: chi la produce, chi la lavora, chi la compra e chi la trasporta.</summary>
        IEnumerable<Nodo> SchedaMerce(Good g, bool chiude)
        {
            var tutti = Finder.Dealers(gioco, g);
            var navi = mondo.routes.Count(r => r.stops.Any(t => t.load == g));
            yield return D("riga a-capo", I(Ic(g), 38), Nome(Pezzi.Nome(g), navi > 0 ? navi == 1 ? "Su una rotta di mercantili" : $"Su {navi} rotte di mercantili" : "Su nessuna rotta di mercantili"),
                s.Fonti(g).Count > 0 || s.Contrabbandieri(g).Count > 0 ? Bottone("route", "Nuova rotta", () => { if (s.RottaPer(g) && chiude) Chiudi(); }) : null);
            // Prima chi la fa già, poi i propri porti in cui si può acquistare la lavorazione, poi quelli da conquistare.
            var capaci = gioco.OwnPorts.Where(p => DaCostruire(p, g)).OrderBy(p => p.step?.to == g ? 0 : p.Level(WorksId.Step) == 0 ? 1 : 2).ThenBy(p => M.Distance(p.dock, Nave.At)).ToList();
            var primo = true;
            IEnumerable<Nodo> DaAcquistare()
            {
                if (capaci.Count == 0) yield break;
                yield return T("Tuoi porti che possono produrre", "capo");
                foreach (var p in capaci.Take(4))
                {
                    var (si, testo) = Acquisto(p, g);
                    yield return D("voce", D("nome", D("riga stretta", Legame(p)), T(testo + ".", "piccolo")), si ? Bottone("repair", "Acquista", () => { if (chiude) Chiudi(); s.Avvia(p, g); }, true).Guida("avvia", primo) : null);
                    primo = false;
                }
            }
            // Nei propri porti che ne hanno, o che ne stanno facendo, il dito accompagna fino a caricarla.
            Nodo Prendere(Dealer d)
            {
                var mio = d.port.owner == Owner.Player && !DaCostruire(d.port, g) && (d.stock >= 1 || d.makes);
                if (gioco.Port == d.port && mio) return Bottone("store", "Carica", () => { if (chiude) Chiudi(); s.Avvia(d.port, g); });
                if (s.Diretta(d.port.id) && !mio) return null;
                if (!mio) return Bottone("sails", "Vai lì", () => { s.VaiAlPorto(d.port.id); if (chiude) Chiudi(); });
                var uno = primo;
                primo = false;
                return Bottone("sails", "Vai lì", () => { if (chiude) Chiudi(); s.Avvia(d.port, g); }).Guida("prendi", uno);
            }
            foreach (var (titolo, chi) in new[] { ("Chi produce", tutti.Where(d => d.makes && d.port.owner == Owner.Player && !DaCostruire(d.port, g))), ("Porti nemici che la producono", tutti.Where(d => d.makes && d.port.owner == Owner.Enemy)), ("Già in magazzino", tutti.Where(d => (!d.makes || DaCostruire(d.port, g)) && d.stock > 0)), ("Chi lavora questa merce", tutti.Where(d => !d.makes && d.stock <= 0 && d.works)), (Ammo.Is(g) ? "Gli altri porti" : "Chi compra questa merce", tutti.Where(d => !d.makes && d.stock <= 0 && !d.works && d.buys)) })
            {
                if (titolo == "Porti nemici che la producono") foreach (var n in DaAcquistare()) yield return n;
                var lista = chi.ToList();
                if (lista.Count == 0) continue;
                yield return T(titolo, "capo");
                foreach (var d in lista)
                    yield return D("voce", D("nome", D("riga stretta", Legame(d.port), d.port.owner == Owner.Enemy ? T("nemico", "piccolo male") : null), T(Traffico(d, g), "piccolo")),
                        Prendere(d), chiude ? null : Quadro("center", () => s.Mostra(d.port.dock)));
            }
            if (tutti.Count == 0 && capaci.Count == 0) yield return T(Data.Of(g).rare ? "La lasciano i mostri." : "Nessun porto conosciuto ha a che fare con questa merce. Esplora ancora.", "nota");
        }
    }
}
