using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Il contrabbando nelle schede: quanto costa, quanto rende e quanto si rischia.</summary>
    public sealed partial class Schermo
    {
        static string Cento(double parte) => $"{Math.Round(parte * 100)}%";
        static string Segno(double oro) => oro < 0 ? $"−{Math.Floor(-oro):0}" : $"+{Math.Floor(oro):0}";

        /// <summary>Quanto si fida un porto nemico, e cosa cambia al gradino dopo.</summary>
        static Nodo Fiducia(Port p)
        {
            var ora = Smuggling.StandingOf(p);
            var poi = Smuggling.NextStanding(p);
            var manca = poi == null ? 0 : poi.from - p.contact.trust;
            return D("riquadro", T("Fiducia: " + ora.name, "forte"), T($"Compri a +{Cento(ora.markup)}, vendi a −{Cento(ora.discount)}. Tratta merce fino a {Smuggling.LimitOf(p):0} posti di stiva alla volta."),
                T(poi == null ? "È il massimo. Se conquisti il porto, produrrà il 10% in più" : $"{(manca == 1 ? "Manca 1 consegna riuscita" : $"Mancano {manca:0} consegne riuscite")} per {poi.name}: +{Cento(poi.markup)} e −{Cento(poi.discount)}", "piccolo"));
        }

        /// <summary>Le due scelte che cambiano il rischio: quanta merce, e a che ora.</summary>
        Nodo Cautela(Stop t, bool aspetta, Action<double, bool> cambia)
        {
            var dose = Smuggling.Doses.OrderBy(d => Math.Abs(d - Smuggling.DoseOf(t))).First();
            return D("colonna", T("Quanta merce", "piccolo"), Scelta(dose, d => cambia(d, t.dark), (Smuggling.Doses[0], "Poco, un terzo"), (Smuggling.Doses[1], "Metà"), (Smuggling.Doses[2], "Tutto il possibile")),
                T("Quando arriva", "piccolo"), aspetta ? Scelta(t.dark, x => cambia(t.dose, x), (false, "A qualsiasi ora"), (true, "Solo di notte")) : T("A qualsiasi ora: per aspettare il buio la tappa prima deve essere un tuo porto", "nota"));
        }

        /// <summary>I numeri di uno scambio: costo, ricavo e rischio.</summary>
        static Nodo Scambio(Deal d, bool buio) => D("fatti",
            d.buys is var (g, quante, prezzo) ? D("riga fatto", I(Ic(g), 24), T($"Compri {Decimale(quante)} {Piccolo(g)} a {Decimale(prezzo)}", "cresce"), T($"−{Math.Ceiling(quante * prezzo):0} oro", "male")) : null,
            Tutti(d.sells.Where(x => x.units >= 1).Select(x => D("riga fatto", I(Ic(x.good), 24), T($"Vendi {Decimale(Math.Floor(x.units))} {Piccolo(x.good)} a {Decimale(x.price)}", "cresce"), T($"+{Math.Floor(Math.Floor(x.units) * x.price):0} oro", "bene")))),
            D("riga fatto", I("danger", 24), Nome("Rischio di essere scoperto", $"se succede perde circa {Math.Round(d.AtRisk):0} oro"), T(buio ? $"{Cento(d.night)}, di notte" : $"{Cento(d.day)} di giorno,\n{Cento(d.night)} di notte", buio ? "forte" : "male")));

        /// <summary>Prima di far partire il contrabbando: tutto ciò che costa, rende e può andare storto.</summary>
        IEnumerable<Nodo> FoglioAffare()
        {
            var o = s.Proposta();
            if (o == null) { yield return T("Questo scambio non si può più fare: torna indietro e scegli di nuovo.", "nota male"); yield break; }
            var buio = o.tappa.dark && o.aspetta;
            var c = o.conto;
            yield return T($"{Pezzi.Nome(o.affare.merce)}: {o.da.name} ► {o.a.name}", "forte");
            yield return T($"{o.porto.name} è nemico: il mercantile {(o.porto == o.da ? "compra" : "vende")} di nascosto, in una cala lontana dal molo.", "nota");
            foreach (var d in c.deals) yield return Scambio(d, d.portId == o.porto.id && buio);
            if (c.deals.Count == 0) yield return T("Con le altre tappe di questa rotta lo scambio non avviene.", "nota male");
            yield return D("riga", I("gold", 26), D("nome", D("riga stretta", T("A ogni giro circa"), T(Segno(c.earned - c.paid) + " oro", c.earned < c.paid ? "male" : "bene")),
                c.later > 0 ? T($"più circa {c.later:0} quando il tuo porto avrà lavorato la merce", "piccolo") : null, c.earned + c.later < c.paid ? T("Spendi più di quanto incassi: conviene per avere la merce, non per l'oro", "piccolo") : null));
            yield return Dato("clock", $"{Orologio(o.piano.seconds)} a giro, {Cento(o.piano.chance)} senza attacchi in mare");
            yield return Cautela(o.tappa, o.aspetta, s.Cautela);
            yield return T($"<b>Se lo scoprono</b> perde il carico e l'oro speso: fino a circa {c.stake:0} oro. La fiducia cala{(o.insegue ? " e le navi di guardia lo inseguono: di solito scappa, ma può prendere colpi" : "")}.", "riquadro");
            yield return D("riga azioni", Bottone("close", "Annulla", () => s.Prendi(null)), Bottone("check", "Conferma", s.Conferma, true, c.deals.Count == 0));
            yield return Fiducia(o.porto);
            yield return T($"Dopo ogni scambio il mercantile lascia al porto il tempo di rifornirsi, prima di tornare. Carichi piccoli e di notte (dalle {Monsters.DuskHour:0} alle {Monsters.DawnHour:0}) si notano meno. Se attacchi il porto la fiducia si azzera. A gioco chiuso il contrabbando si ferma.", "nota");
        }

        List<Good> Note(IEnumerable<Good> merci) { var ci = Seas.GoodsIn(mondo); return merci.Where(ci.Contains).ToList(); }

        /// <summary>Cosa vende e cosa compra di nascosto un porto nemico, con i suoi prezzi.</summary>
        Nodo Listino(Port p) => T($"Vende {Elencati(Note(Smuggling.OffersOf(p)).Select(g => $"{Piccolo(g)} a {Decimale(Smuggling.CostOf(g, p))}").ToList())}. Compra {Elencati(Note(Smuggling.WantsOf(p)).Select(g => $"{Piccolo(g)} a {Decimale(Smuggling.PriceOf(g, p))}").ToList())}.", "nota");

        /// <summary>Il porto nemico toccato sulla mappa.</summary>
        IEnumerable<Nodo> FoglioNemico(Port p, bool modifica)
        {
            yield return T($"<b>{p.name}</b> è nemico, difesa di livello {p.defence.level}. {(modifica ? "Puoi commerciarci di contrabbando." : "Va conquistato, ma un tuo mercantile può commerciarci di contrabbando.")}", "nota");
            yield return Fiducia(p);
            if (!modifica) { yield return Listino(p); yield break; }
            yield return T("Cosa compri qui?", "capo");
            yield return Griglia(Note(Smuggling.OffersOf(p)), g => s.Prendi(g, p.id), g => $"a {Decimale(Smuggling.CostOf(g, p))} oro l'una");
            var vende = Note(Smuggling.WantsOf(p)).Where(g => s.Fonti(g).Count > 0).ToList();
            if (vende.Count == 0) yield break;
            yield return T("O cosa ci vendi?", "capo");
            yield return Griglia(vende, g => s.Porta(g, s.Fonti(g)[0].id, p.id), g => $"a {Decimale(Smuggling.PriceOf(g, p))} oro l'una");
        }

        /// <summary>Una tappa di contrabbando nel giro: cosa si scambia, quanto costa e quanto si rischia.</summary>
        Nodo TappaNemica(Route r, int i, Forecast conto, Action<Action<Stop>> cambia, Action togli)
        {
            var t = r.stops[i];
            var p = mondo.PortBy(t.portId);
            var affare = conto?.deals.Find(d => d.portId == p.id);
            var aspetta = mondo.PortBy(r.stops[(i + r.stops.Count - 1) % r.stops.Count].portId).owner == Owner.Player;
            var notato = Smuggling.NoticeOf(p);
            return D("riquadro", D("riga", I("danger", 36), Nome($"<b>{i + 1}</b>  {p.name}  <size=80%><color=#a02c1c>nemico, contrabbando</color></size>",
                    notato > .05 ? $"Trattato da poco: {Cento(Math.Min(1, notato))} dei suoi {Smuggling.LimitOf(p):0} di stiva. Si rifornisce in 5 minuti" : "Pronto a trattare"), Quadro("close", togli)),
                affare != null ? Scambio(affare, t.dark && aspetta) : T("Qui non si scambia niente: scegli cosa comprare, o porta qualcosa che il porto compra.", "nota male"),
                T("Cosa compra qui", "piccolo"), Tendina("sottobanco" + p.id, t.load?.ToString() ?? "", x => cambia(q => q.load = x.Length == 0 ? (Good?)null : (Good)Enum.Parse(typeof(Good), x)), new[] { ("", "Niente") }.Concat(Smuggling.OffersOf(p).Select(g => (g.ToString(), Pezzi.Nome(g))))),
                Cautela(t, aspetta, (dose, buio) => cambia(q => (q.dose, q.dark) = (dose, buio))), Fiducia(p)).Chiave("t" + p.id);
        }
    }
}
