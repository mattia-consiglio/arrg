using System;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>"Dove spendere": si apre toccando l'oro, mai da solo.</summary>
    public sealed partial class Schermo
    {
        bool spese;
        /// <summary>La spesa verso cui si sta navigando: appena si attracca si apre la scheda giusta.</summary>
        Expense verso;

        Nodo Spese()
        {
            var pronte = gioco.Affordable();
            var poi = pronte.Count > 0 ? null : gioco.Closest();
            var righe = pronte.Select(Riga).ToList();
            if (poi != null)
            {
                righe.Add(Riga(poi));
                foreach (var m in poi.bill.materials.Where(m => m.have < m.need)) righe.Add(MancaMerce(m.good, m.have, m.need, () => spese = false));
                if (Nave.gold < poi.bill.cost) righe.Add(MancaOro(poi.bill.cost));
            }
            var sotto = pronte.Count > 0 ? pronte.Count == 1 ? "Questo puoi già pagarlo, materiali compresi" : "Questi puoi già pagarli, materiali compresi" : poi != null ? "Per ora l'oro o i materiali non bastano. A questo manca meno:" : "Hai già migliorato tutto ciò che il livello della nave permette. Sali di livello per continuare";
            return Bruma("spese", new[] { T("Dove spendere", "bruma-titolo"), Filo(), D("bruma-oro", I("gold", 30), T(Soldi(Nave.gold))).Classe("piccola"), T(sotto, "centrato capoverso") }, righe.ToArray(), Tasto("Chiudi", () => spese = false).Guida("chiudi"));
        }

        Nodo Riga(Expense e)
        {
            var (icona, nome, testo) = Spiega(e);
            var qui = e.port == null || gioco.Port == (e.kind == ExpenseKind.Gear || e.kind == ExpenseKind.Works ? e.port : gioco.Port) && gioco.Port != null;
            var costo = string.Join(", ", new[] { $"{Prezzo(e.bill.cost)} oro" }.Concat(e.bill.materials.Select(m => $"{m.need:0} {Piccolo(m.good)}")));
            return D("bruma-voce", I(icona, 40), Nome(nome, $"{(testo == "" ? "" : testo + "\n")}<color=#ffc766>{costo}</color>{(!qui && e.kind != ExpenseKind.Works ? $", a {e.port.name}" : "")}"),
                B("bruma-piano", () => Porta(e, qui), T(qui ? "Apri" : "Portami lì")).Guida("spesa")).Chiave($"spesa{e.kind}{e.ship?.id}{e.gear}{e.works}{e.port?.id}");
        }

        (string icona, string nome, string testo) Spiega(Expense e)
        {
            switch (e.kind)
            {
                case ExpenseKind.Mend: return (Ic(e.ship.category), $"Ripara {Tipo(e.ship).ToLower()} Liv {e.ship.level}", "Torna subito in mare al suo compito");
                case ExpenseKind.Ship:
                    var ora = Data.StatsFor(e.ship);
                    var punti = e.ship.points;
                    e.ship.level++;
                    e.ship.points = Data.PointsFor(e.ship.category, e.ship.level);
                    ShipStats poi;
                    try { poi = Data.StatsFor(e.ship); } finally { e.ship.level--; e.ship.points = punti; }
                    return (Ic(e.ship.category), $"{Tipo(e.ship)} al livello {e.ship.level + 1}", e.ship.category == Category.Cargo ? Giro(e.ship) + (poi.hold > ora.hold ? $"Stiva {Cresce(ora.hold, poi.hold, 0)}, vita " : "Vita ") + Cresce(ora.maxHp, poi.maxHp, 0) : $"Attacco {Cresce(Data.AttackOf(ora), Data.AttackOf(poi), 0)}, vita {Cresce(ora.maxHp, poi.maxHp, 0)}");
                case ExpenseKind.Gear: return (Ic(e.gear), $"{Data.Gear[(int)e.gear].name} al livello {Nave.gear[(int)e.gear] + 1}", Montato(e.gear));
            }
            var p = e.port;
            switch (e.works)
            {
                case WorksId.Work:
                    var o = Production.OutputOf(p);
                    return (Ic(o.good), $"{Pezzi.Nome(o.good)} a {p.name}", $"{Cresce(o.perMinute, Con(p, WorksId.Work, q => Production.OutputOf(q).perMinute))} al minuto{PerdeScudoCorto(e)}");
                case WorksId.Step:
                    var livello = p.Level(WorksId.Step);
                    return (Ic(p.step.to), livello > 0 ? $"{Pezzi.Nome(p.step.to)} a {p.name}" : $"Lavorazione a {p.name}: {Piccolo(p.step.to)}", (livello > 0 ? $"Dal livello {livello} al {livello + 1}" : RicettaDi(p.step.from, p.step.to)) + PerdeScudoCorto(e));
                case WorksId.Store: return ("store", $"Magazzino di {p.name}", $"Spazio {Cresce(Production.StoreSize(p), Con(p, WorksId.Store, Production.StoreSize), 0)}{PerdeScudoCorto(e)}");
                default: return ("tower", $"Torre di {p.name}", $"Dal livello {p.Level(WorksId.Tower)} al {p.Level(WorksId.Tower) + 1}");
            }
        }
        /// <summary>Le tappe di un mercantile: senza, due dello stesso livello sembrano la stessa voce.</summary>
        string Giro(Ship n) => mondo.routes.Find(r => r.shipId == n.id) is Route r && r.stops.Count > 0 ? string.Join(" ► ", r.stops.Select(t => s.NomePorto(t.portId)).Distinct()) + "\n" : "";
        static string Tipo(Ship n) => n.category == Category.Cargo ? "Mercantile" : Data.Of(n.category).name;
        static string PerdeScudoCorto(Expense e) => Production.DropsShield(e.works, e.port) ? ". Il porto perde lo scudo" : "";

        void Porta(Expense e, bool qui)
        {
            spese = false;
            if (qui) { MostraSpesa(e); return; }
            Chiudi();
            if (s.vista.mappa) s.vista.ApriChiudi();
            s.VaiAlPorto(e.port.id);
            verso = e;
        }
        void MostraSpesa(Expense e)
        {
            if (e.kind == ExpenseKind.Gear || e.kind == ExpenseKind.Works)
            {
                ApriPorto(e.port.id, e.kind == ExpenseKind.Gear || e.works == WorksId.Tower ? Sezione.Cantiere : Sezione.Porto);
                // La riga da pagare può stare molto più sotto: si porta in vista.
                var nome = "offerta " + (e.kind == ExpenseKind.Gear ? Ic(e.gear) : e.works == WorksId.Store ? "store" : e.works == WorksId.Tower ? "tower" : Ic(e.works == WorksId.Step ? e.port.step.to : Production.OutputOf(e.port).good));
                InVista(nome);
                return;
            }
            Chiudi();
            (aperto, reparto) = (Pannello.Flotta, e.ship.category == Category.Cargo ? Reparto.Mercantili : Reparto.Guerra);
            filtro = 0;
            InVista("nave" + e.ship.id);
        }
        /// <summary>Scorre la scheda fino alla voce che contiene quel pezzo.</summary>
        void InVista(string nome) => radice.schedule.Execute(() =>
        {
            var riga = Trova(nome);
            var elenco = riga?.GetFirstAncestorOfType<UnityEngine.UIElements.ScrollView>();
            if (elenco == null) return;
            while (riga.parent != elenco.contentContainer && !riga.ClassListContains("voce") && !riga.ClassListContains("riquadro")) riga = riga.parent;
            // In fondo la pagina sfuma: la riga si ferma un po' più su, intera.
            float alto = elenco.contentViewport.layout.height, y = elenco.scrollOffset.y;
            y = UnityEngine.Mathf.Max(0, UnityEngine.Mathf.Min(UnityEngine.Mathf.Max(y, riga.layout.yMax + 30 - alto), riga.layout.yMin - 6));
            elenco.scrollOffset = new UnityEngine.Vector2(0, y);
        }).StartingIn(120);
        /// <summary>Arrivati dove si doveva spendere si apre la scheda. Chi cambia rotta, o intanto apre altro, non viene disturbato.</summary>
        void SeguiSpesa()
        {
            if (verso == null) return;
            if (!s.Diretta(verso.port.id)) { verso = null; return; }
            if (gioco.Port != verso.port) return;
            var e = verso;
            verso = null;
            if (aperto == Pannello.Niente && s.dialogo == null && s.InModifica == null && s.ricerca == null) MostraSpesa(e);
        }
    }
}
