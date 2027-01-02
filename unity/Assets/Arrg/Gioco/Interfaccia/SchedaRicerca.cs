using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>La Ricerca: un ramo per scheda, le ricerche una sotto l'altra, e il dettaglio di quella toccata di lato o dal basso.</summary>
    public sealed partial class Schermo
    {
        enum Ramo { Capitano, Squadra, Commercio, Mestieri, Artiglieria, Palle, Fusioni }
        static readonly (Ramo id, string nome, string icona)[] Rami =
        {
            (Ramo.Capitano, "Capitano", "ship"), (Ramo.Squadra, "Squadra", "ward"), (Ramo.Commercio, "Commercio", "trader"), (Ramo.Mestieri, "Mestieri", "repair"),
            (Ramo.Artiglieria, "Artiglieria", "guns"), (Ramo.Palle, "Palle", "ball"), (Ramo.Fusioni, "Fusioni", "bullion"),
        };
        Ramo ramo;
        /// <summary>La ricerca di cui si legge il dettaglio.</summary>
        string studiata;

        bool RicercaAperta => gioco.study.OpenFor(Nave.level);
        bool DaStudiare(Research r) => gioco.study.ProblemOf(r.id, Nave.level) == ResearchProblem.None;

        void ApriRicerca()
        {
            if (!RicercaAperta) { s.Dici($"La ricerca si apre con la nave al livello {Research.OpensAt}", 4); return; }
            Apri(Pannello.Ricerca);
        }
        void MostraRicerca(string id)
        {
            studiata = id;
            ramo = (Ramo)Enum.Parse(typeof(Ramo), Research.Of(id).branch, true);
            InVista("ricerca " + id);
        }

        static string Ramo_(Research r) => Grande(r.branch);
        /// <summary>"1 metro di curva", non "1 metri".</summary>
        static string Uno(string dopo) => dopo.Replace("metri ", "metro ").Replace("navi che ti seguono", "nave che ti segue").Replace("navi di", "nave di").Replace("secondi", "secondo");
        /// <summary>Un valore con ciò che misura: "+12% di danno delle bordate".</summary>
        static string Valore(Research r, int livello)
        {
            if (r.steps != null) return "vedi " + r.steps[Math.Min(livello, r.steps.Length) - 1];
            if (!(r.ValueAt(livello) is double v)) return r.gain;
            // Quanto dura conta quanto l'attesa: una sola delle due non direbbe che cosa si compra.
            if (r.id == "invisibile") return $"{(livello >= r.most ? 8 : 6)} secondi invisibile, ogni {v:0} secondi";
            var dopo = v == 1 ? Uno(r.after) : r.after;
            if (v < 0) { v = -v; dopo = dopo.Replace(" in più", " in meno"); }
            return $"{r.before}{(r.before == "" || r.before == "+" ? "" : " ")}{v.ToString("#,0.##", Italiano_)}{(dopo.StartsWith("%") ? "" : " ")}{dopo}";
        }
        static readonly System.Globalization.CultureInfo Italiano_ = System.Globalization.CultureInfo.GetCultureInfo("it-IT");
        /// <summary>Quanto cambia al prossimo livello, in verde accanto a ciò che si ha adesso.</summary>
        static string Crescita(Research r, int livello)
        {
            if (!(r.ValueAt(livello) is double ora) || !(r.ValueAt(livello + 1) is double poi)) return null;
            var d = Math.Round(poi - ora, 2);
            return Piu($"{(d < 0 ? "−" : "+")}{Math.Abs(d).ToString("#,0.##", Italiano_)}{(r.after.StartsWith("%") ? "%" : "")}");
        }

        Nodo SchedaRicerca()
        {
            var nome = ramo.ToString().ToLowerInvariant();
            var qui = Research.All.Where(r => r.branch == nome).ToList();
            var scelta = Research.Of(studiata);
            if (scelta?.branch != nome) scelta = null;
            var schede = Linguette(ramo, x => { ramo = x; studiata = null; }, Rami).Classe("sette");
            for (var i = 0; i < Rami.Length; i++)
            {
                var suo = Rami[i].id.ToString().ToLowerInvariant();
                if (Research.All.Any(r => r.branch == suo && DaStudiare(r))) schede.figli[i].figli = schede.figli[i].figli.Append(T("!", "avviso")).ToArray();
            }
            var righe = new List<Nodo>();
            foreach (var r in qui)
            {
                var prima = qui.IndexOf(r) > 0 ? qui[qui.IndexOf(r) - 1] : null;
                // La riga che unisce due ricerche si accende solo per quella scelta.
                if (prima != null) righe.Add(D(r.needs.Any(n => n.id == prima.id) ? scelta == r || scelta == prima ? "filo-ricerca acceso-filo" : "filo-ricerca" : "filo-ricerca vuoto").Chiave("filo" + r.id));
                righe.Add(Ricercabile(r, scelta));
            }
            if (qui.Any(r => gioco.study.ProblemOf(r.id, int.MaxValue) == ResearchProblem.Soon)) righe.Insert(0, T("Le ricerche segnate «In arrivo» si potranno studiare con i prossimi aggiornamenti: intanto puoi leggere che cosa faranno.", "nota"));
            var punti = gioco.study.points;
            var foglio = Scheda("Ricerca", Chiudi, D("riga stretta punti-ricerca", I("menu_research", 26), T($"{punti:0} {(punti == 1 ? "punto" : "punti")}"), T("ricerca", "dopo-punti")), schede, Tutti(righe));
            // Cambia ramo solo l'elenco: le linguette restano dove si sono fatte scorrere.
            foglio.figli[1].figli[1].Chiave("corpo ricerca " + ramo);
            // Con il dettaglio aperto il resto si scurisce: si capisce che il dettaglio sta sopra. Le altre ricerche si toccano ancora.
            foreach (var f in foglio.figli) f.Classe("sotto-dettaglio", scelta != null);
            // L'elenco e il dettaglio stanno affiancati, o uno sopra l'altro in verticale.
            foglio.figli = new[] { foglio.figli[0], D("affianco", foglio.figli[1], scelta == null ? null : Dettaglio(scelta)) };
            return foglio;
        }

        Nodo Ricercabile(Research r, Research scelta)
        {
            var n = gioco.study.Level(r.id);
            var che = gioco.study.ProblemOf(r.id, Nave.level);
            var legata = scelta != null && (scelta.needs.Any(x => x.id == r.id) || r.needs.Any(x => x.id == scelta.id));
            var grigia = n == 0 && che != ResearchProblem.None && che != ResearchProblem.Points;
            return B("voce ricerca" + (scelta == r ? " aperta" : legata ? " legata" : ""), () => { studiata = studiata == r.id ? null : r.id; if (studiata != null) InVista("ricerca " + r.id); },
                I(r.id, 42).Classe("spenta", grigia),
                D("nome", T(r.name), T(Nuovo(Grande(Valore(r, Math.Max(1, n))), n == 0 && che != ResearchProblem.Soon) + (n > 0 && che != ResearchProblem.Done ? "  " + Crescita(r, n) : ""), "piccolo"),
                    legata && !GiaDetta(r, scelta) ? T(scelta.needs.Any(x => x.id == r.id) ? $"Serve a {scelta.name}" : $"Si apre con {scelta.name}", "legame-ricerca") : null,
                    D("riga stretta livelli", Livelli(r, n), T(Stato(r, che), che == ResearchProblem.None ? "piccolo bene" : "piccolo")).Classe("a-capo-stato", che == ResearchProblem.Needs))).Guida("ricerca " + r.id).Chiave(r.id);
        }

        static Nodo Livelli(Research r, int n) => r.Endless ? T(n == 0 ? "Senza fine" : $"Livello {n}, senza fine", "piccolo senza-fine") : r.most > 8 ? T($"{n} di {r.most}", "piccolo")
            : D("puntini", Enumerable.Range(0, r.most).Select(i => D(i < n ? "puntino pieno" : "puntino")).ToArray());

        string Stato(Research r, ResearchProblem che)
        {
            var costo = $"{r.CostOf(gioco.study.Level(r.id) + 1):0} punti";
            switch (che)
            {
                case ResearchProblem.Done: return "Al massimo";
                case ResearchProblem.Soon: return "In arrivo";
                case ResearchProblem.Needs: return "Serve prima " + Elencati(Mancanti(r).Select(x => Research.Of(x.id).name).ToList());
                case ResearchProblem.Ship: return $"Con la nave al livello {r.ShipLevel(gioco.study.Level(r.id) + 1)}";
                default: return costo;
            }
        }
        /// <summary>In verde ciò che si avrebbe studiandola: non si confonde con ciò che la nave sa già fare.</summary>
        static string Nuovo(string testo, bool daFare) => daFare ? Piu(testo) : testo;
        /// <summary>Manca la ricerca scelta: lo dice già la riga dello stato.</summary>
        bool GiaDetta(Research r, Research scelta) => Mancanti(r).Any(x => x.id == scelta.id) && gioco.study.ProblemOf(r.id, Nave.level) == ResearchProblem.Needs;
        List<(string id, int level)> Mancanti(Research r) => r.needs.Where(x => !gioco.study.Has(x)).ToList();

        /// <summary>La descrizione intera, ciò che si ha e ciò che si avrà, che cosa serve e quanto costa.</summary>
        Nodo Dettaglio(Research r)
        {
            var n = gioco.study.Level(r.id);
            var che = gioco.study.ProblemOf(r.id, Nave.level);
            var finita = che == ResearchProblem.Done;
            var costo = finita ? 0 : r.CostOf(n + 1);
            var manca = costo - gioco.study.points;
            var numeri = r.steps != null
                ? D("fatti", r.steps.Select((x, i) => D("riga fatto", I(i < n ? "check" : "lock", 22), T($"Livello {i + 1}: {x}", i < n ? "cresce" : i == n ? "cresce forte" : "cresce"))).ToArray())
                : r.values == null ? null
                : D("fatti", n > 0 ? D("fatto", T("Adesso", "piccolo"), T($"{Grande(Valore(r, n))}{(finita ? "" : "  " + Crescita(r, n))}")) : null,
                    finita ? null : D("fatto", T($"Al livello {n + 1}", "piccolo"), T(n > 0 ? Grande(Valore(r, n + 1)) : Piu(Grande(Valore(r, n + 1))))));
            var perche = che == ResearchProblem.Soon ? "Arriverà con un prossimo aggiornamento" 
                : che == ResearchProblem.Points ? $"Ti {(manca == 1 ? "manca 1 punto" : $"mancano {manca:0} punti")}: arrivano quando la nave sale di livello" : null;
            return D("dettaglio", D("pagina", Pergamena.Foglietto(),
                D("riga", I(r.id, 48), D("nome", T(r.name, "titolo"), T(r.Endless ? n == 0 ? "Non ancora studiata, senza fine" : $"Livello {n}, senza fine" : n == 0 ? $"Non ancora studiata, {r.most} {(r.most == 1 ? "livello" : "livelli")}" : $"Livello {n} di {r.most}", "piccolo")), B("quadro", () => studiata = null, I("close", 22)).Guida("chiudi dettaglio")),
                D("dettaglio-mezzo", Lista("corpo dettaglio-testo",
                    T(r.text, "capoverso-ricerca"), numeri,
                    r.special == null || finita ? null : T(r.Endless ? $"Ogni 5 livelli anche {r.special}" : $"Al livello {r.most} {char.ToLower(r.special[0])}{r.special.Substring(1)}", "nota"),
                    r.drawback == 0 ? null : T($"Ogni livello toglie {r.drawback.ToString("0.##", Italiano_)}{r.drawbackOf}{(n > 0 ? $". Adesso −{Math.Min(20, r.drawback * n).ToString("0.##", Italiano_)}%" : "")}", "nota male"),
                    D("fatti", r.needs.Select(x => Serve(x)).Append(finita || Nave.level >= r.ShipLevel(n + 1) ? null : D("voce serve", I("lock", 24), Nome($"Nave al livello {r.ShipLevel(n + 1)}", $"La tua è al {Nave.level}"))).ToArray()),
                    r.id == "inseguimento" && n > 0 ? Casella("Insegui chi scappa", gioco.study.hounds ? "Acceso: la nave va da sola" : "Spento: decidi tu con Rincorri", gioco.study.hounds, x => gioco.study.hounds = x) : null,
                    r.id == "forgia" && n > 0 ? Casella("Forgia accesa", gioco.study.forging ? "I lingotti in stiva diventano palle" : "I lingotti restano in stiva", gioco.study.forging, x => gioco.study.forging = x) : null).Chiave("testo" + r.id).Vivo(Pergamena.BarraFissa), Disegno("pagina-sfuma", Pergamena.Sfuma).Vivo(Pergamena.Continua)),
                perche == null ? null : T(perche, che == ResearchProblem.Points ? "nota male" : "nota"),
                finita ? T("Studiata fino in fondo", "nota bene centrato") : che == ResearchProblem.Soon ? null
                    : B("fuoco studia", () => { if (gioco.Learn(r.id)) partita.suoni.Premio(); }, T(n == 0 ? "Studia" : $"Passa al livello {n + 1}"), T($"{costo:0} punti", "costo")).Spento(che != ResearchProblem.None).Guida("studia"))).Chiave("dettaglio" + r.id);
        }

        /// <summary>Un requisito: dice se c'è già, e toccandolo porta a quella ricerca.</summary>
        Nodo Serve((string id, int level) x)
        {
            var r = Research.Of(x.id);
            var fatto = gioco.study.Has(x);
            var livello = x.level == 0 ? r.most == 1 ? "" : " al livello massimo" : r.most == 1 ? "" : $" al livello {x.level}";
            return B("voce serve", () => MostraRicerca(x.id), I(fatto ? "check" : "lock", 24), Nome($"{r.name}{livello}", fatto ? $"Già fatto, ramo {Ramo_(r)}" : $"Serve prima, ramo {Ramo_(r)}"), T("Vedi", "vai"));
        }

        /// <summary>Ciò che la nave sa già fare grazie alle ricerche.</summary>
        IEnumerable<Nodo> Studiate()
        {
            var fatte = Research.All.Where(r => Study.Works(r.id) && gioco.study.Level(r.id) > 0).ToList();
            if (fatte.Count == 0) yield return T(RicercaAperta ? "Niente di studiato, per ora." : $"La ricerca si apre con la nave al livello {Research.OpensAt}.", "nota");
            else yield return D("fatti", fatte.Select(r => D("riga fatto", I(r.id, 24), Nome(r.name, Grande(Valore(r, gioco.study.Level(r.id)))), T(r.most == 1 ? "" : $"Liv {gioco.study.Level(r.id)}", "bene"))).ToArray());
            if (RicercaAperta) yield return D("riga azioni", Bottone("menu_research", "Apri la ricerca", ApriRicerca).Guida("vai ricerca"));
        }
    }
}
