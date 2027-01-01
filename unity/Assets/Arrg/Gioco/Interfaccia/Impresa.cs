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
            impresa = new Impresa { porto = p.id, merce = g, aBordo = gioco.Player.cargo[g] };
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

        /// <summary>Il dito che accompagna a costruire una lavorazione. Falso se non ce n'è una in corso.</summary>
        bool GuidaImpresa(float dt, Ship io)
        {
            var i = s.impresa;
            if (i == null) return false;
            var p = mondo.PortBy(i.porto);
            var qui = gioco.Port == p;
            // Chi cambia strada, o riparte dal porto, ha deciso altro.
            if (p.owner != Owner.Player || io.cargo[i.merce] > i.aBordo + .5 || !qui && (i.arrivata || !s.Diretta(p.id))) { s.impresa = null; return false; }
            i.arrivata |= qui;
            var tasti = new List<Consiglio>();
            Consiglio C(string dove, string fai, string perche) => new Consiglio(dove, fai, perche);
            var nome = Piccolo(i.merce);
            var pronta = !DaCostruire(p, i.merce);
            // Chi è andato a vedere dove si trova l'ingrediente che manca trova indicato anche quello.
            if (qui && i.serve is Good ingrediente && merce == ingrediente && aperto == Pannello.Flotta)
            {
                tasti.Add(C("avvia", "Acquista la lavorazione", $"Questo porto è tuo e può produrre: {Piccolo(ingrediente)}."));
                tasti.Add(C("prendi", $"Vai a prendere: {Piccolo(ingrediente)}", $"Poi portane qui, oppure affida la rotta a un mercantile."));
                dito.Aggiorna(dt, tasti, null, null);
                return true;
            }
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
                else if (p.stock[i.merce] >= 1)
                {
                    tasti.Add(C("carica " + i.merce, $"Carica: {nome}", "La merce del porto è tua: caricarla è gratis, finché c'è posto nella stiva."));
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
                    if (manca == null) tasti.Add(C("Sezione.Magazzino", "Aspetta un momento", $"La produzione è partita: {nome} tra poco nel Magazzino."));
                }
                else { s.Dici($"Tra {Math.Ceiling(p.refit / 60):0} minuti {p.name} comincia a farne", 6); s.impresa = null; }
                tasti.Add(C("entra", "Entra nel porto", pronta ? $"Nel Magazzino carichi gratis: {nome}." : $"Dentro si acquista la lavorazione che serve: {nome}."));
            }
            dito.Aggiorna(dt, tasti, null, null);
            return true;
        }
    }
}
