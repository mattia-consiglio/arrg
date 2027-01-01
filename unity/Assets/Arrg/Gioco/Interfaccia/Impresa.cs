using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Pezzi;
using static Arrg.Gioco.Ui;

namespace Arrg.Gioco
{
    /// <summary>Costruire in un proprio porto la lavorazione di una merce: il dito accompagna dal molo al pulsante d'acquisto, e poi al carico.</summary>
    public sealed class Impresa
    {
        public int porto;
        public Good merce;
        /// <summary>Quanta ce n'era a bordo all'inizio, e se la nave è già stata nel porto.</summary>
        public double aBordo;
        public bool arrivata;
        /// <summary>Si è già detto che la lavorazione è partita.</summary>
        public bool detto;
        /// <summary>L'ingrediente che manca per cominciare.</summary>
        public Good? serve;
        /// <summary>Il lavoro rimasto a metà che aspetta questa merce: presa la merce, si torna lì a scaricarla.</summary>
        public Impresa dopo;
        /// <summary>La merce è a bordo: adesso si riporta.</summary>
        public bool riporta;
    }

    public sealed partial class Sessione
    {
        public Impresa impresa;
        /// <summary>La merce che mancava per costruire, e che si sta cercando sulla mappa: lì il dito indica chi può farla.</summary>
        public Good? mancante;

        public void Avvia(Port p, Good g)
        {
            if (gioco.Player == null) return;
            if (vista.mappa) vista.ApriChiudi();
            Riponi();
            mancante = null;
            var prima = impresa;
            impresa = new Impresa { porto = p.id, merce = g, aBordo = gioco.Player.cargo[g], dopo = prima != null && prima.serve == g && prima.porto != p.id ? prima : null };
            if (gioco.Port != p && !Diretta(p.id)) VaiAlPorto(p.id);
        }
    }

    public sealed partial class Schermo
    {
        /// <summary>A che cosa serve una merce, in poche parole: senza, chi deve pagare una lavorazione non sa se gli conviene.</summary>
        static string AChe(Good g)
        {
            if (g == Good.Ball) return "Servono ai cannoni";
            if (Data.GearNeeds.SelectMany(n => n).Concat(Data.Warships.Append(Category.Cargo).SelectMany(Data.NewShipNeeds)).Any(n => n.good == g)) return "Serve per costruire e migliorare";
            foreach (var fila in Finder.Chains)
            {
                var i = Array.IndexOf(fila, g);
                if (i >= 0 && i < fila.Length - 1) return $"Serve per fare {Piccolo(fila[i + 1])}";
            }
            return "Si vende bene";
        }

        /// <summary>Il prezzo di una costruzione a parole, e ciò che ancora manca per pagarlo.</summary>
        string Prezzario(Bill conto)
        {
            var costa = new[] { conto.cost > 0 ? $"{Prezzo(conto.cost)} oro" : null }.Concat(conto.materials.Select(m => $"{m.need:0} {Piccolo(m.good)}")).Where(x => x != null).ToList();
            var manca = new[] { Nave.gold < conto.cost ? $"{Prezzo(conto.cost - Nave.gold)} oro" : null }.Concat(conto.materials.Where(m => m.have < m.need).Select(m => $"{Math.Ceiling(m.need - m.have):0} {Piccolo(m.good)}")).Where(x => x != null).ToList();
            return $"Costa {(costa.Count > 0 ? Elencati(costa) : "niente")}{(manca.Count > 0 ? $": ti mancano {Elencati(manca)}" : "")}";
        }

        /// <summary>Un proprio porto che può fare una merce ma non la fa ancora.</summary>
        static bool DaCostruire(Port p, Good g) => p.owner == Owner.Player && !(p.step?.to == g && p.Level(WorksId.Step) > 0) && !Itinerary.MakesHere(p).Contains(g) && (p.step?.to == g || p.crafts.Any(c => c.to == g));

        /// <summary>Cosa bisogna fare in quel porto per avere la merce, quanto costa e che cosa manca. `si` è falso finché la nave non è al livello giusto.</summary>
        (bool si, string testo) Acquisto(Port p, Good g)
        {
            var serve = Data.Of(g).level;
            if (serve > Nave.level) return (false, $"La lavorazione si sblocca con la nave al livello {serve}: ora è al {Nave.level}. Affonda navi per salire");
            if (p.step?.to == g) return (true, $"Lavorazione da acquistare. {Prezzario(gioco.WorksQuote(WorksId.Step, p))}");
            var costo = gioco.CraftCost(p);
            return (true, p.Level(WorksId.Step) > 0 ? $"Può produrre al posto di {Piccolo(p.step.to)}. Cambiare costa {Prezzo(costo)} oro" : "Può produrre: si sceglie come seconda lavorazione, gratis, e poi si acquista");
        }

        /// <summary>Per le prove.</summary>
        public void MercePerProva(Good g) => ApriMerce(g);
        public bool InImpresa => s.impresa != null;
        public string Detto => dito.Frase;
        public IEnumerable<string> CapaciPerProva() => Data.AllGoods.SelectMany(g => gioco.OwnPorts.Where(p => DaCostruire(p, g)).Select(p => $"{g} a {p.name}: {Acquisto(p, g).testo}"));

        /// <summary>Con l'ingrediente a bordo: il pulsante che riporta la nave al porto che lo aspetta.</summary>
        Nodo DaRiportare()
        {
            if (!(s.impresa is Impresa i) || Nave == null || s.vista.mappa) return null;
            // Lavorazione pagata, ma ferma: chi è ripartito senza scegliere dove prendere l'ingrediente lo ritrova qui.
            if (i.dopo == null) return i.arrivata && i.serve is Good q && gioco.Port?.id != i.porto && !s.Diretta(i.porto)
                ? D("assedio", B("", () => ApriMerce(q), I(Ic(q), 26), Nome($"Serve: {Piccolo(q)}", $"Per fare {Piccolo(i.merce)}. Tocca per vedere dove")).Guida("riprendi")) : null;
            var p = mondo.PortBy(i.riporta ? i.dopo.porto : i.porto);
            if (gioco.Port == p || s.Diretta(p.id)) return null;
            // Prima di avere l'ingrediente il pulsante porta dove si fa.
            if (!i.riporta) return D("assedio", B("", () => s.VaiAlPorto(p.id), I("sails", 26), Nome($"Vai a {p.name}", $"Là si fa: {Piccolo(i.merce)}. Serve per {Piccolo(i.dopo.merce)}")).Guida("riprendi"));
            return D("assedio", B("", () => s.VaiAlPorto(p.id), I("sails", 26), Nome($"Torna a {p.name}", $"Là serve: {Piccolo(i.merce)}. A bordo: {Progress.UnitsOf(Nave.cargo, i.merce):0}")).Guida("riporta"));
        }

        /// <summary>Riporta l'ingrediente e lo scarica; poi riprende il lavoro che lo aspettava.</summary>
        bool GuidaRitorno(float dt, Ship io, Impresa i)
        {
            var p = mondo.PortBy(i.dopo.porto);
            var qui = gioco.Port == p;
            var nome = Piccolo(i.merce);
            // Chi perde o scarica altrove la merce ha finito qui.
            if (p.owner != Owner.Player || !qui && Progress.UnitsOf(io.cargo, i.merce) < 1) { s.impresa = null; return false; }
            // Chi intanto va da un'altra parte non viene tirato per la manica: resta il pulsante per tornare, e al porto si riprende da dove si era.
            if (!qui && gioco.Port != mondo.PortBy(i.porto) && !s.Diretta(p.id)) return false;
            var tasti = new List<Consiglio>();
            Consiglio C(string dove, string fai, string perche) => new Consiglio(dove, fai, perche);
            if (!qui && aperto == Pannello.Porti) tasti.Add(C("vai " + p.id, $"Torna a {p.name}", $"Lì si aspetta: {nome}."));
            else if (!qui)
            {
                tasti.Add(C("riporta", $"Torna a {p.name}", $"Lì si aspetta: {nome}."));
                if (!s.Diretta(p.id)) tasti.Add(C("chiudi", "Chiudi questa scheda", $"Carica quanto ti serve, poi si torna a {p.name}."));
            }
            else if (io.cargo[i.merce] < i.aBordo - .5 || p.stock[i.merce] >= 1)
            {
                s.impresa = i.dopo;
                (s.impresa.aBordo, s.impresa.arrivata, s.impresa.serve, s.impresa.detto) = (io.cargo[i.dopo.merce], true, null, false);
            }
            else if (Production.StoreSpace(p) < Math.Min(3, Progress.UnitsOf(io.cargo, i.merce)) * Data.Of(i.merce).size)
            {
                // Il magazzino è pieno di altro: se ne porta un po' a bordo, e si apre il posto per cominciare.
                var troppo = Data.AllGoods.OrderByDescending(g => p.stock[g] * Data.Of(g).size).First();
                if (Data.StatsFor(io).hold - Progress.CargoUsed(io.cargo) < Data.Of(troppo).size) { s.Dici($"Magazzino e stiva sono pieni: vendi qualcosa, poi scarica {nome}", 6); s.impresa = null; return false; }
                tasti.Add(C("carica " + troppo, $"Fai posto: {Piccolo(troppo)}", $"Il magazzino è pieno. Caricane un po', così ci sta: {nome}."));
                tasti.Add(C("Sezione.Magazzino", "Apri il Magazzino", $"Qui si scarica: {nome}."));
                tasti.Add(C("entra", "Entra nel porto", $"Nel Magazzino si scarica: {nome}."));
            }
            else
            {
                tasti.Add(C("scarica " + i.merce, $"Scarica: {nome}", $"Con questo {p.name} può fare {Piccolo(i.dopo.merce)}."));
                tasti.Add(C("Sezione.Magazzino", "Apri il Magazzino", $"Qui si scarica: {nome}."));
                tasti.Add(C("entra", "Entra nel porto", $"Nel Magazzino si scarica: {nome}."));
            }
            dito.Aggiorna(dt, tasti, null, null);
            return true;
        }

        /// <summary>Minuti di lavoro che si aspettano prima di ripartire con un ingrediente.</summary>
        const double Attesa = .6;
        /// <summary>Il porto in cui si è già deciso se offrire la guida: una volta per ogni attracco.</summary>
        int? offerta;
        bool riaperta;

        /// <summary>Chi attracca con a bordo proprio ciò che manca a una lavorazione nuova trova indicato dove scaricarlo, anche se la guida era finita o il gioco è stato chiuso.</summary>
        void Riprendi(Ship io)
        {
            // Riaprendo il gioco a metà viaggio torna anche il pulsante per il porto che aspetta.
            if (!riaperta) { riaperta = true; s.impresa ??= gioco.OwnPorts.Select(q => Attesa_(q, io)).FirstOrDefault(i => i != null) ?? (io.level > Principiante ? null : gioco.OwnPorts.Select(q => Vuota(q, io)).FirstOrDefault(i => i != null)); }
            var p = gioco.Port;
            if (p == null) { offerta = null; return; }
            if (s.impresa != null || offerta == p.id) return;
            offerta = p.id;
            s.impresa = Attesa_(p, io);
        }

        /// <summary>Il lavoro che si può riprendere in un porto: la lavorazione è nuova, è ferma, e ciò che le manca è a bordo.</summary>
        static Impresa Attesa_(Port p, Ship io)
        {
            if (p.owner != Owner.Player || p.step == null || p.Level(WorksId.Step) != 1 || p.refit > 0 || p.stock[p.step.to] >= 1) return null;
            if (!(Production.MissingFor(p, Production.StepOf(p)) is Good q) || Data.Supplies.Contains(q) || Progress.UnitsOf(io.cargo, q) < 1) return null;
            return new Impresa { porto = p.id, merce = q, riporta = true, aBordo = io.cargo[q], dopo = new Impresa { porto = p.id, merce = p.step.to } };
        }

        /// <summary>Fin qui, riaprendo il gioco, si ricorda anche la lavorazione comprata e mai cominciata.</summary>
        const int Principiante = 5;
        static Impresa Vuota(Port p, Ship io)
        {
            if (p.owner != Owner.Player || p.step == null || p.Level(WorksId.Step) != 1 || p.refit > 0 || p.stock[p.step.to] >= 1) return null;
            return Production.MissingFor(p, Production.StepOf(p)) is Good q && !Data.Supplies.Contains(q) ? new Impresa { porto = p.id, merce = p.step.to, serve = q, arrivata = true, detto = true, aBordo = io.cargo[p.step.to] } : null;
        }

        /// <summary>Quanta merce conviene aspettare prima di partire: quella che basta per le prime due unità del lavoro che la aspetta.</summary>
        double Bastano(Impresa i)
        {
            if (i.dopo == null) return 1;
            var dose = Production.StepOf(mondo.PortBy(i.dopo.porto), 1)?.from.Where(f => f.good == i.merce).Select(f => f.ratio).DefaultIfEmpty(1).Max() ?? 1;
            var posto = (Data.StatsFor(Nave).hold - Progress.CargoUsed(Nave.cargo)) / Data.Of(i.merce).size;
            // Un viaggio deve rendere: si aspetta mezzo minuto abbondante di lavoro, ma almeno due dosi e mai più di dieci.
            var qui = mondo.PortBy(i.porto);
            var fa = (Production.OutputOf(qui) is Output o && o.good == i.merce ? o.perMinute : Production.StepOf(qui) is Output q && q.good == i.merce ? q.perMinute : 0) * Attesa;
            return Math.Max(1, Math.Min(Math.Ceiling(Math.Min(dose * 10, Math.Max(dose * 2, fa))), Math.Floor(posto)));
        }

        /// <summary>Il dito che accompagna a costruire una lavorazione. Falso se non ce n'è una in corso.</summary>
        bool GuidaImpresa(float dt, Ship io)
        {
            Riprendi(io);
            var i = s.impresa;
            if (i == null) return false;
            if (!i.riporta && i.dopo != null && io.cargo[i.merce] > i.aBordo + .5) { i.riporta = true; s.Dici($"Ora porta {Piccolo(i.merce)} a {mondo.PortBy(i.dopo.porto).name}", 6); }
            if (i.riporta) { i.aBordo = Math.Max(i.aBordo, io.cargo[i.merce]); return GuidaRitorno(dt, io, i); }
            var p = mondo.PortBy(i.porto);
            var qui = gioco.Port == p;
            // Chi cambia strada, o riparte dal porto, ha deciso altro.
            var altrove = !qui && !s.Diretta(p.id);
            // Chi è andato a vedere dove si trova l'ingrediente che manca trova indicato anche quello.
            if (i.serve is Good ingrediente && merce == ingrediente && aperto == Pannello.Flotta)
            {
                var passi = new List<Consiglio>();
                passi.Add(new Consiglio("avvia", "Acquista la lavorazione", $"Questo porto è tuo e può produrre: {Piccolo(ingrediente)}."));
                passi.Add(new Consiglio("prendi", $"Vai a prendere: {Piccolo(ingrediente)}", $"Poi portane dove serve, oppure affida la rotta a un mercantile."));
                dito.Aggiorna(dt, passi, null, null);
                return true;
            }
            // Arrivati da soli nel proprio porto che può fare l'ingrediente, si riprende da lì.
            if (!qui && i.dopo == null && i.serve is Good cercato && gioco.Port is Port la && la.owner == Owner.Player && (Production.StepOf(la, 1)?.good == cercato || la.makes?.good == cercato))
            {
                s.impresa = new Impresa { porto = la.id, merce = cercato, aBordo = io.cargo[cercato], dopo = i };
                return GuidaImpresa(dt, io);
            }
            // Chi cerca un ingrediente per un lavoro già pagato ritrova il pulsante, senza il dito.
            if (altrove && (i.dopo != null || i.arrivata && i.serve != null) && p.owner == Owner.Player) return false;
            if (qui && i.serve is Good portato && io.cargo[portato] >= 1 && !Data.Supplies.Contains(portato) && p.stock[portato] < 1)
            {
                s.impresa = new Impresa { porto = p.id, merce = portato, riporta = true, aBordo = io.cargo[portato], dopo = i };
                return GuidaRitorno(dt, io, s.impresa);
            }
            if (p.owner != Owner.Player || io.cargo[i.merce] > i.aBordo + .5 || altrove || !qui && i.arrivata && i.dopo == null && i.serve == null) { s.impresa = null; return false; }
            i.arrivata |= qui;
            var tasti = new List<Consiglio>();
            Consiglio C(string dove, string fai, string perche) => new Consiglio(dove, fai, perche);
            var nome = Piccolo(i.merce);
            var pronta = !DaCostruire(p, i.merce);
            if (qui && s.manca == null && !(aperto == Pannello.Porto && luogo != p.id))
            {
                if (!pronta)
                {
                    if (p.step?.to != i.merce)
                    {
                        mestiere = i.merce;
                        tasti.Add(C("mestiere cambia", $"Scegli: {nome}", "Ogni porto ha una seconda lavorazione sola, e decidi tu quale."));
                    }
                    else tasti.Add(C("offerta " + Ic(i.merce), $"Acquista la lavorazione: {nome}", $"{AChe(i.merce)}. {Prezzario(gioco.WorksQuote(WorksId.Step, p))}. {(p.step.from.Where(f => p.stock[f.good] < 1 && Production.OutputOf(p)?.good != f.good).Select(f => Piccolo(f.good)).ToList() is var porta && porta.Count > 0 ? $"Poi andrà portato qui: {Elencati(porta)}" : "Poi il lavoro va avanti da solo")}."));
                    tasti.Add(C("Sezione.Porto", "Apri Porto", "Qui si acquistano e si migliorano le lavorazioni."));
                }
                else if (p.stock[i.merce] >= Bastano(i))
                {
                    tasti.Add(C((i.dopo != null ? "tutto " : "carica ") + i.merce, $"Carica: {nome}", "La merce del porto è tua: caricarla è gratis, finché c'è posto nella stiva."));
                    tasti.Add(C("Sezione.Magazzino", "Apri il Magazzino", "Ciò che il porto produce finisce qui."));
                }
                else if (p.refit <= 0)
                {
                    var passo = p.step?.to == i.merce ? Production.StepOf(p) : null;
                    var manca = passo == null ? null : Production.MissingFor(p, passo);
                    i.serve = manca;
                    if (manca is Good q)
                    {
                        // Non basta aver pagato: si dice che cosa serve per cominciare, e toccandolo si vede dove prenderlo.
                        tasti.Add(C("dose " + q, $"Per cominciare serve: {Piccolo(q)}", "Tocca qui per sapere dove prenderne."));
                        tasti.Add(C("Sezione.Porto", "Apri Porto", $"Qui vedi che cosa serve per fare {nome}."));
                    }
                    else if (passo != null && passo.perMinute <= 0) { s.Dici("Questa lavorazione è ferma per tua scelta: riattivala dalla scheda Porto", 6); s.impresa = null; }
                    else if (!i.detto)
                    {
                        i.detto = true;
                        s.Dici($"{p.name} sta producendo {nome}: tra poco si può caricare", 6);
                    }
                    if (manca == null) tasti.Add(C("Sezione.Magazzino", "Aspetta un momento", i.dopo == null ? $"La produzione è partita: {nome} tra poco nel Magazzino." : $"Ne bastano {Bastano(i):0} per cominciare. Se aspetti un po' di più, con un viaggio solo ne porti tante. Pronte: {Math.Floor(p.stock[i.merce]):0}."));
                }
                else { s.Dici($"Tra {Math.Ceiling(p.refit / 60):0} minuti {p.name} comincia a farne", 6); s.impresa = null; }
                tasti.Add(C("entra", "Entra nel porto", pronta ? p.stock[i.merce] >= Bastano(i) ? $"Nel Magazzino carichi gratis: {nome}." : i.serve is Good manca1 ? $"Per cominciare a fare {nome} serve: {Piccolo(manca1)}." : $"La produzione è partita: tra poco si carica {nome}." : $"Dentro si acquista la lavorazione che serve: {nome}."));
            }
            dito.Aggiorna(dt, tasti, null, null);
            return true;
        }
    }
}
