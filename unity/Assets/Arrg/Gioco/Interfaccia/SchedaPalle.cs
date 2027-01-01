using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Le palle di cannone: quelle della nave, quelle dei porti e chi impara a farle.</summary>
    public sealed partial class Schermo
    {
        /// <summary>Sotto queste bordate il conto diventa rosso.</summary>
        const int Poche = 3;
        static string Bordate(double n) => n == 1 ? "1 bordata" : $"{n:0} bordate";
        static double BordateDi(Ship n) => Math.Floor(Ammo.In(n.cargo) / Data.CannonsOf(n.category, n.level));

        /// <summary>Come tira un tipo di palla rispetto a quelle vere.</summary>
        static string Forza(Good g)
        {
            var (danno, tiro) = Data.ShotOf(g);
            return danno == 1 ? "danno e gittata pieni" : $"danno −{Math.Round((1 - danno) * 100)}%, gittata −{Math.Round((1 - tiro) * 100)}%";
        }

        /// <summary>Le palle rimaste, sempre a portata di pollice.</summary>
        Nodo TastoPalle(Ship io)
        {
            var finite = gioco.Dry;
            return B(finite || io.stripping || BordateDi(io) <= Poche ? "palle poche" : "palle", PalleOraServono, I(Ic(Ammo.Pick(io.cargo, io.prefers) ?? Good.Scrap), 26), T(finite ? "Finite" : io.stripping ? "Scafo" : $"{Ammo.In(io.cargo):0}"));
        }

        /// <summary>In un proprio porto le palle si comprano: si va dritti al negozio. In mare si sceglie come usare quelle che restano.</summary>
        void PalleOraServono()
        {
            if (!(gioco.Port is Port p) || p.owner != Owner.Player) Apri(Pannello.Munizioni);
            else if (aperto == Pannello.Porto && sezione == Sezione.Negozio) Chiudi();
            else ApriPorto(p.id, Sezione.Negozio);
        }

        Nodo SchedaMunizioni()
        {
            var io = gioco.Player;
            var perVolta = Data.CannonsOf(io.category, io.level);
            var finite = gioco.Dry;
            var mie = Ammo.Kinds.Where(g => io.cargo[g] >= 1).ToList();
            var fare = Ammo.Scrappable.Where(g => io.cargo[g] >= 1).ToList();
            var dotazione = io.quota ?? Ammo.Quota;
            var puo = gioco.CanStrip;
            return Scheda("Palle di cannone", Chiudi, null, null,
                T(finite ? "Non hai più niente da sparare. Puoi farne qui sotto con ciò che hai a bordo, o tornare in un tuo porto." : $"Ogni bordata ne usa {perVolta}, una per cannone. Ne hai per {Bordate(BordateDi(io))}.", finite ? "nota male" : "nota"),
                Tutti(mie.Select(g => D("voce", I(Ic(g), 34), Nome($"{Intero(io.cargo[g])} {Piccolo(g)}", Forza(g))).Chiave("p" + g))),
                mie.Count < 2 ? null : D("voce a-capo", Nome("Quali sparare prima", "Le altre restano di riserva"),
                    Tendina("prima", io.prefers?.ToString() ?? "", x => s.Preferisci(x.Length == 0 ? (Good?)null : (Good)Enum.Parse(typeof(Good), x)), new[] { ("", "Le migliori") }.Concat(Ammo.Kinds.Select(g => (g.ToString(), Pezzi.Nome(g)))))),
                T("Fanne altre con la stiva", "capo"),
                Tutti(fare.Select(g =>
                {
                    var (a, quante) = Ammo.Scrapped(g).Value;
                    return D("voce merci", I(Ic(g), 34), D("nome", T($"{Pezzi.Nome(g)}  <size=80%>ne hai {Intero(io.cargo[g])}</size>"), D("riga stretta piccolo", T($"1 diventa {quante}"), I(Ic(a), 20), T(Piccolo(a)))),
                        Passo("Sacrificane 1", false, n => s.Sacrifica(g, n), true)).Chiave("f" + g);
                })),
                T(fare.Count > 0 ? "La merce sacrificata è persa. Tieni premuto per usarne di più." : "A bordo non hai niente di adatto: vanno bene legno, assi, ferro, lingotti, cannoni e, a malincuore, il rum.", "nota"),
                T("Strappa pezzi di scafo", "capo"),
                D("voce", I("life", 34), Nome("Ultima risorsa", $"Ogni bordata costa il {Ammo.HullPrice * 100:0}% della vita, e le palle sono deboli. Ti fermi da solo al {Ammo.HullLeast * 100:0}%"
                        + (puo || io.stripping ? "" : $". {(Ammo.In(io.cargo) > 0 ? "Solo quando hai finito le palle" : gioco.Sheltered ? "Nelle acque di un tuo porto non serve" : "La nave è già troppo danneggiata")}")),
                    Bottone(null, io.stripping ? "Smetti" : "Usa lo scafo", () => s.Strappa(!io.stripping), !io.stripping, !puo && !io.stripping)),
                T("Quando attracchi", "capo"),
                D("voce merci", I("port", 34), Nome(dotazione > 0 ? $"Carica fino a {Bordate(dotazione)}" : "Non caricare palle",
                        (dotazione > 0 ? $"{dotazione * perVolta:0} palle, {Math.Ceiling(dotazione * perVolta * Data.Of(Good.Ball).size):0} di spazio in stiva. " : "") + "Le prende da sola dal magazzino del tuo porto, prima le migliori"),
                    D("riga stretta", Passo("−", dotazione <= 0, n => s.Dotazione(Math.Max(0, dotazione - n))), Passo("+", dotazione >= Ammo.Quota * 5, n => s.Dotazione(Math.Min(Ammo.Quota * 5, dotazione + n))))),
                D("riga azioni", Bottone("search", "Dove trovarle", () => { Chiudi(); s.Cerca(new Ricerca { merce = Good.Ball }); }))).Chiave("munizioni");
        }

        // --- Nei porti ---

        /// <summary>Le palle di un porto: quante ne ha, quante tenerne e se farne di fortuna. Si decide anche da lontano.</summary>
        IEnumerable<Nodo> Armeria(Port p)
        {
            var ha = Ammo.In(p.stock);
            var piena = ha >= p.goal;
            yield return T(ha > 0 ? "Da qui si riforniscono la tua nave, la flotta, le torri e le navi a difesa." : "Senza scorta, torri e navi a difesa sparano solo rottami: poco danno, ma non restano mai disarmate.", "nota");
            yield return D("riga a-capo", Ammo.Kinds.Select(g => Dato(Ic(g), $"{Intero(p.stock[g])} {Piccolo(g)}")).ToArray());
            yield return D("voce merci", Nome($"Scorta da tenere: {p.goal:0}", piena ? "Completa: le palle in più le può portare via un mercantile" : $"Ne mancano {p.goal - ha:0}. I mercantili che ne portano la completano da soli"),
                D("riga stretta", Passo("−", p.goal <= 0, n => s.TieniPalle(p.id, p.goal - n * 10)), Passo("+", p.goal >= 2000, n => s.TieniPalle(p.id, Math.Min(2000, p.goal + n * 10)))));
            string come = "Più deboli, ma bastano legno o ferro. Con tutti e due vengono più forti";
            if (p.workshop is WorkshopId w)
            {
                var (da, a, quante) = Ammo.Workshops[(int)w];
                var mancano = da.Where(g => p.stock[g] < .05).Select(Piccolo).ToList();
                come = $"Da 1 {string.Join(" + 1 ", da.Select(Piccolo))} escono {quante} {Piccolo(a)}. {(piena ? "Ferme: la scorta è completa" : mancano.Count > 0 ? $"Ferme: {(mancano.Count > 1 ? "mancano" : "manca")} {Elencati(mancano)}" : "In lavorazione, fino a completare la scorta")}";
            }
            yield return D("voce a-capo", Nome("Palle di fortuna", come), Tendina("officina" + p.id, p.workshop == null ? -1 : (int)p.workshop.Value, x => s.Officina(p.id, x < 0 ? (WorkshopId?)null : (WorkshopId)x),
                new[] { (-1, "Non farne"), ((int)WorkshopId.Wood, "Con il legno"), ((int)WorkshopId.Iron, "Con il ferro"), ((int)WorkshopId.Both, "Legno e ferro") }));
        }

        /// <summary>Una ricetta a parole. Da un lingotto escono tante palle: si conta al contrario.</summary>
        static string RicettaDi((Good good, double ratio)[] da, Good g) => da.Length == 1 && da[0].ratio < 1 ? $"{Quanti(Math.Round(1 / da[0].ratio), g)} da {Quanti(1, da[0].good)}" : $"{Ingredienti(da)} per {Quanti(1, g)}";
        static string Ingredienti((Good good, double ratio)[] da) => string.Join(" + ", da.Select(f => Quanti(f.ratio, f.good)));

        Good? mestiere;
        /// <summary>La seconda lavorazione del porto: quella con cui nasce, o una imparata.</summary>
        Nodo SceltaMestiere(Port p)
        {
            var ora = p.step?.to;
            if (p.crafts.Length == 0 || p.crafts.Length == 1 && ora != null) return null;
            if (p.refit > 0) return D("riga", I("clock", 22), T($"Si prepara la nuova lavorazione, {Piccolo(ora.Value)}: pronta tra {Orologio(p.refit)}.", "nota cresce"));
            var scelto = Array.Find(p.crafts, c => c.to == mestiere && c.to != ora);
            var serve = scelto == null ? 0 : Data.Of(scelto.to).level;
            var costo = gioco.CraftCost(p);
            var voci = p.crafts.Select(c => (c.to.ToString(), Pezzi.Nome(c.to))).ToList();
            if (ora == null) voci.Insert(0, ("", "Scegli"));
            return D("voce a-capo", Nome("Seconda lavorazione", scelto == null ? "Ogni porto ne ha una sola, ma puoi cambiarla" : serve > Nave.level ? $"Si sblocca con la nave al livello {serve}"
                    : $"{RicettaDi(scelto.from, scelto.to)}.{(p.Level(WorksId.Step) > 0 ? $" Il livello resta, ma il lavoro si ferma per {Arrg.Regole.Game.CraftRefit / 60:0} minuti" : " Finché non costruisci, scegliere è gratis")}"),
                Tendina("mestiere", (scelto?.to ?? ora)?.ToString() ?? "", x => mestiere = x.Length == 0 ? (Good?)null : (Good)Enum.Parse(typeof(Good), x), voci),
                scelto == null ? null : B("fuoco", () => { s.Impara(scelto.to); mestiere = null; }, T("Cambia"), costo > 0 ? Costa(costo) : null).Spento(serve > Nave.level || Nave.gold < costo).Guida("mestiere cambia"));
        }
    }
}
