using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>La nave del giocatore, i suoi porti dal più vicino, e le impostazioni.</summary>
    public sealed partial class Schermo
    {
        static readonly string[] Voci = { "Vita", "Attacco", "Stiva" };
        static readonly string[] IconeVoci = { "life", "attack", "hold" };
        /// <summary>I punti che si stanno provando, null finché non si tocca niente.</summary>
        StatPoints? bozza;
        int bozzaLivello;

        Nodo SchedaNave()
        {
            var io = gioco.Player;
            if (bozzaLivello != io.level) (bozza, bozzaLivello) = (null, io.level);
            var prova = bozza ?? io.points;
            var restano = Progress.FreePoints(io) + io.points.Spent - prova.Spent;
            var limite = Progress.MaxPerStat(io.level);
            var ora = Data.StatsFor(io);
            var poi = Data.StatsFor(io, prova);
            var valori = new[] { poi.maxHp, Data.AttackOf(poi), poi.hold };
            var prima = new[] { ora.maxHp, Data.AttackOf(ora), ora.hold };
            // Accanto a ogni voce, in verde, quanto darebbero i punti che si stanno provando; finché non si prova niente, quanto darebbe il prossimo.
            string Voce(int i)
            {
                if (valori[i] >= Data.EndlessHold) return Capienza(valori[i]);
                // Ciò che si perde spostando un punto è in rosso: non è un miglioramento.
                if (prova[i] != io.points[i] || restano <= 0 || prova[i] >= limite) return Cresce(prima[i], valori[i], 0).Replace(valori[i] < prima[i] ? "#2a7a26" : "-", valori[i] < prima[i] ? "#a02c1c" : "-");
                var uno = Data.StatsFor(io, new StatPoints(prova.life + (i == 0 ? 1 : 0), prova.attack + (i == 1 ? 1 : 0), prova.hold + (i == 2 ? 1 : 0)));
                return Cresce(prima[i], new[] { uno.maxHp, Data.AttackOf(uno), uno.hold }[i], 0) + " <size=75%>per punto</size>";
            }
            var cambiato = Enumerable.Range(0, 3).Any(i => prova[i] != io.points[i]);
            var problema = cambiato ? gioco.CheckPoints(prova) : PointsProblem.None;
            var costo = gioco.MovesPoints(prova) && !io.freeRespec ? Progress.RespecCost(io.level) : 0;
            var carico = Progress.CargoUsed(io.cargo);
            var lenta = Math.Round((1 - Data.UnderLoad(carico / ora.hold)) * 100);
            var scorte = Progress.EnduranceOf(io);
            void Muovi(int voce, int quanto)
            {
                var p = bozza ?? io.points;
                var liberi = Progress.FreePoints(io) + io.points.Spent - p.Spent;
                var ha = p[voce];
                var nuovo = Math.Max(0, Math.Min(Math.Min(limite, ha + Math.Max(0, liberi)), ha + quanto));
                bozza = new StatPoints(voce == 0 ? nuovo : p.life, voce == 1 ? nuovo : p.attack, voce == 2 ? nuovo : p.hold);
            }
            var nota = problema == PointsProblem.Port ? "Per spostare punti già assegnati devi essere nel tuo porto" : problema == PointsProblem.Gold ? "Non hai abbastanza oro per spostare i punti"
                : problema == PointsProblem.Hold ? "La stiva sarebbe troppo piccola per il carico a bordo" : problema == PointsProblem.Invalid ? "Distribuzione non valida"
                : io.freeRespec ? "Dopo la sconfitta puoi ridistribuire tutti i punti gratis, una volta." : costo > 0 ? $"Spostare punti già assegnati costa {Prezzo(costo)} oro." : $"Al massimo {limite} punti nella stessa voce.";
            return Scheda($"La tua nave  <size=80%>Liv {io.level}</size>", Chiudi, Oro(io.gold), null, D("colonne",
                D("colonna",
                    T((restano > 0 ? restano == 1 ? "<b>1 punto da assegnare.</b>" : $"<b>{restano} punti da assegnare.</b>" : "Punti tutti assegnati.") + $" Ancora {Progress.XpToNext(io.level) - Math.Floor(io.xp):0} XP al livello {io.level + 1}.", "nota"),
                    Tutti(Enumerable.Range(0, 3).Select(i => D("voce", I(IconeVoci[i], 30), Nome(Voce(i), Voci[i]),
                        Passo("−", prova[i] == 0, n => Muovi(i, -n)), T(prova[i].ToString(), "quanti"), Passo("+", restano == 0 || prova[i] >= limite, n => Muovi(i, n))))),
                    T(nota, "nota"),
                    D("riga azioni", Bottone("auto", "Automatico", () => bozza = Progress.AutoAssign(io.category, io.level, prova), false, restano == 0).Guida("punti dividi"), Quadro("undo", () => bozza = null, spento: !cambiato),
                        B("fuoco", () => { s.Punti(prova); bozza = null; }, I("check"), T("Conferma"), costo > 0 ? Costa(costo) : null).Spento(!cambiato || problema != PointsProblem.None).Guida("punti conferma"))),
                D("colonna",
                    D("fatti", Fatto_("life", "Vita", $"{Math.Ceiling(io.hp):0}/{ora.maxHp:0}"), Fatto_("attack", $"Attacco, {ora.cannons} cannoni per lato", $"{Data.AttackOf(ora):0}"),
                        Fatto_("sails", "Velocità", Decimale(ora.speed) + (lenta > 0 ? $" (carico −{lenta:0}%)" : "")), Fatto_("range", "Raggio di tiro", $"{ora.range:0}"), Fatto_("mood", "Umore", $"{Math.Round(io.mood):0}%"),
                        Fatto_("clock", "Durata delle provviste", scorte < 1 ? "meno di 1 minuto" : $"{Math.Floor(scorte):0} minut{(Math.Floor(scorte) == 1 ? "o" : "i")}")),
                    T("Stiva", "capo"), D("riga", Stiva(io.cargo, ora.hold), T($"{Carico(carico, ora.hold)}/{Capienza(ora.hold)}")),
                    D("fatti", Data.AllGoods.Where(id => Data.Supplies.Contains(id) || io.cargo[id] > 0).Select(id => Fatto_(Ic(id), Pezzi.Nome(id), $"{Progress.UnitsOf(io.cargo, id):0}")).ToArray()),
                    T("Ricerche fatte", "capo"), Tutti(Studiate()))));
        }

        List<(int id, double length, double seconds)> strade = new List<(int, double, double)>();

        /// <summary>Nome, isola e specialità di un porto: uguali in ogni scheda.</summary>
        Nodo NomePorto(Port p, int? posto = null)
        {
            var o = Production.OutputOf(p);
            var altra = Production.StepOf(p);
            string Riga(Output x) => $"{(x.from.Length > 0 ? $"trasforma {Elencati(x.from.Select(f => Piccolo(f.good)).ToList())} in" : "produce")} {Piccolo(x.good)}{(p.halted > 0 ? "" : $" ({Decimale(x.perMinute)} al minuto)")}";
            var fa = new[] { o, altra }.Where(x => x != null).Select(Riga).ToList();
            return Tutti(I(altra != null ? Ic(altra.good) : o != null ? Ic(o.good) : "port", 38),
                Nome($"{(posto == null ? "" : $"<b>{posto}</b>  ")}{p.name}  <size=80%>Liv {Production.PortLevel(p)} · {mondo.islands.Find(i => i.id == p.islandId).name}</size>",
                    $"<b>{p.specialty}</b>: {p.effect.ToLower()}\n{Grande(fa.Count > 0 ? Elencati(fa) : "non produce merci")}{(p.owner == Owner.Player && p.halted > 0 ? $"\n<b>Saccheggiato: la produzione riprende tra {Orologio(p.halted)}</b>" : "")}"));
        }

        Nodo SchedaPorti() => Scheda("In quale porto?", Chiudi, null, null, Tutti(strade.Select(d =>
        {
            var p = mondo.PortBy(d.id);
            if (p == null || p.owner != Owner.Player) return null;
            return D("voce", NomePorto(p), Nome(d.length > 0 ? $"{d.length:0} m" : "Sei qui", d.length > 0 ? $"Viaggio: {Orologio(d.seconds)}" : null).Classe("stretto"),
                Bottone(null, "Vai", () => { s.VaiAlPorto(p.id); Chiudi(); }, true, d.length <= 0).Guida("vai " + p.id));
        })));

        bool avanzate;

        Nodo SchedaImpostazioni()
        {
            var v = partita.scelte;
            Nodo Livelli(string nome, string sotto, Grado ora, Action<Grado> cambia, bool spegnibile = true)
            {
                var voci = new List<(Grado, string)> { (Grado.Basso, "Basso"), (Grado.Medio, "Medio"), (Grado.Alto, "Alto") };
                if (spegnibile) voci.Insert(0, (Grado.Spento, "Spento"));
                return D("voce a-capo", Nome(nome, sotto), Scelta(ora, x => { cambia(x); v.tutto = Insieme.Miei; partita.Applica(); }, voci.ToArray()));
            }
            Nodo Suono(string nome, string sotto, float volume, bool acceso, Action<float> cambia, Action accendi) =>
                // A zero è spento, come dal pulsante: l'uscita si chiude e l'icona lo dice. Da lì il pulsante riaccende con un volume che si sente.
                D("voce", Nome(nome, sotto), Cursore(volume, x => { cambia(x < .02f ? 0 : x); partita.Applica(); }, 0).Spento(!acceso),
                    Quadro(acceso && volume > 0 ? "sound" : "mute", () => { if (acceso && volume <= 0) cambia(.5f); else { accendi(); if (!acceso && volume <= 0) cambia(.5f); } partita.Applica(); }));
            return Scheda("Impostazioni", Chiudi, null, null,
                T("Suoni", "capo"),
                Suono("Musica", "Temi di navigazione e di battaglia", v.musica, v.musicaAccesa, x => v.musica = x, () => v.musicaAccesa = !v.musicaAccesa),
                Suono("Effetti sonori", "Mare, cannoni, monete e tocchi sui pulsanti", v.suoni, v.suoniAccesi, x => v.suoni = x, () => v.suoniAccesi = !v.suoniAccesi),
                T("Gioco", "capo"),
                Casella("Centratura automatica", "Dopo aver trascinato la vista, torna da sola sulla nave", v.centra, x => { v.centra = x; partita.Applica(); }),
                Casella("Danni in numeri", "A ogni colpo: in oro quelli che fai, in rosso quelli che ricevi", v.danni, x => { v.danni = x; partita.Applica(); }),
                Casella("Festa per le missioni", "Spenta, a missione compiuta compare solo un avviso con il premio", v.feste, x => { v.feste = x; partita.Applica(); }),
                D("voce", Nome("Modalità foto", "Ferma il tempo, gira liberamente e scatta senza pulsanti intorno"), Bottone("camera", "Apri", () => ApriFoto(true)).Guida("foto")),
                D("voce", Nome("Comandi", "Come si naviga, si attacca e si sposta la vista"), Bottone(null, "Rileggi", () => aiuto = true)),
                // Chi aveva messo da parte una partita, quando si poteva, la ritrova ancora qui. Nella copia di prova no: sono le partite vere.
                partita.CeUnAltra && !Banco.inProva ? D("voce", Nome("Partita messa da parte", "Quella in corso prende il suo posto"), Bottone(null, "Riprendi", () => partita.CambiaPartita(false))) : null,
                T("Grafica", "capo"),
                VociSchermo(),
                D("voce a-capo", Nome("Qualità", v.tutto == Insieme.Automatica ? "Si regola da sola per restare fluida" : v.tutto == Insieme.Miei ? "Regolata a mano nelle avanzate" : "Regola tutto insieme"),
                    Scelta(v.tutto, x => { v.Tutte(x); partita.Applica(); }, (Insieme.Bassa, "Bassa"), (Insieme.Media, "Media"), (Insieme.Alta, "Alta"), (Insieme.Automatica, "Automatica"))),
                v.tutto == Insieme.Automatica ? Automatica(v) : null,
                Prove(),
                Bottone(null, avanzate ? "Nascondi le avanzate" : "Avanzate", () => avanzate = !avanzate),
                !avanzate ? null : Tutti(
                    Livelli("Ombre", "Ombre del sole, della luna e delle lanterne", v.ombre, x => v.ombre = x),
                    Livelli("Luci di notte", "Quante lanterne illuminano davvero ciò che hanno intorno", v.luci, x => v.luci = x),
                    Livelli("Fumo e schizzi", "Cannonate, incendi, spruzzi e camini", v.fumo, x => v.fumo = x),
                    Livelli("Fasci dei fari", "La luce che gira nell'aria; da medio in su illumina anche il mare", v.fari, x => v.fari = x),
                    Livelli("Bagliori", "L'alone attorno a fuochi e finestre", v.bagliori, x => v.bagliori = x),
                    Livelli("Nuvole", "Lo spessore della nebbia sul mare mai visto", v.nuvole, x => v.nuvole = x, false),
                    Livelli("Dettagli", "Fin da quanto lontano si vedono erba, sassi e finiture", v.dettagli, x => v.dettagli = x, false),
                    D("voce a-capo", Nome("Mare e costa", "Ricco: onde che si rompono, spruzzi, sabbia che si bagna e si riasciuga"), Scelta(v.mare == Grado.Alto, x => { v.tutto = Insieme.Miei; v.mare = x ? Grado.Alto : Grado.Medio; partita.Applica(); }, (false, "Normale"), (true, "Ricco"))),
                    Livelli("Nitidezza", "Quanti punti si disegnano: è ciò che pesa di più", v.nitidezza, x => v.nitidezza = x, false),
                    v.tutto == Insieme.Automatica ? null : D("voce a-capo", Nome("Fotogrammi al secondo", "Di più è più fluido, ma scalda e consuma"), Scelta(v.fps, x => { v.fps = x; partita.Applica(); }, (60, "60"), (120, "120")))),
                partita.scelte.debug ? D("voce a-capo", Nome("Menu di debug", "Tempo, isole di prova, tutti i modelli e misure"), Bottone("bench", "Apri", () => Apri(Pannello.Debug)).Guida("menu di debug")) : null,
                D("voce", Nome("Esci dal gioco", "La partita si salva da sola"), Bottone(null, "Esci", Esci).Guida("esci dalle impostazioni")),
                Versione());
        }
    }
}
