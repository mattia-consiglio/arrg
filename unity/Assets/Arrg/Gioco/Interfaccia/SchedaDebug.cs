using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Il menu del debug, a sezioni che si aprono una per volta. Si sblocca con dieci tocchi sulla versione o scuotendo il telefono.</summary>
    public sealed partial class Schermo
    {
        const int TocchiPerSbloccare = 10;
        internal int tocchi;
        float ultimoTocco = -9;
        string sezioneDebug = "tempo", chiede;
        bool tuttiIPorti;

        Banco banco => partita.banco;

        /// <summary>Il numero di versione in fondo alle impostazioni: sembra solo una scritta. Dal secondo tocco dice quanti ne mancano.</summary>
        Nodo Versione()
        {
            return B("versione", () =>
            {
                tocchi = Time.unscaledTime - ultimoTocco < Pausa ? tocchi + 1 : 1;
                ultimoTocco = Time.unscaledTime;
                if (partita.scelte.debug || tocchi < TocchiPerSbloccare) return;
                partita.scelte.debug = true;
                partita.Applica();
                // Il pulsante appena comparso si vede subito.
                radice.schedule.Execute(() => { var e = Trova("menu di debug"); e?.GetFirstAncestorOfType<UnityEngine.UIElements.ScrollView>()?.ScrollTo(e.parent); }).StartingIn(60);
            }, T(VersioneScritta, "piccolo")).Guida("versione");
        }
        static string versioneScritta;
        /// <summary>Numero e momento della compilazione, scritti da Costruisci.</summary>
        static string VersioneScritta => versioneScritta ??= Resources.Load<TextAsset>("compilazione") is TextAsset t ? $"Arrg {Application.version}, del {t.text}" : $"Arrg {Application.version}";

        /// <summary>Che cosa dire a chi sta toccando la versione, o null.</summary>
        string Mancano()
        {
            if (tocchi < 2 || Time.unscaledTime - ultimoTocco > Pausa) return null;
            if (partita.scelte.debug) return "Modalità debug attiva: il pulsante è qui, sopra la versione";
            var mancano = TocchiPerSbloccare - tocchi;
            return mancano == 1 ? "Ti manca 1 tocco su 10 per attivare la modalità debug" : $"Ti mancano {mancano} tocchi su {TocchiPerSbloccare} per attivare la modalità debug";
        }
        /// <summary>Oltre questi secondi senza toccare si ricomincia a contare.</summary>
        const float Pausa = 3;

        /// <summary>Scuotendo il telefono compare solo l'icona a lato: il menu si apre toccandola.</summary>
        void Scosso()
        {
            if (!partita.scelte.debug) { partita.scelte.debug = true; partita.Applica(); }
            s.Dici("Modalità debug attiva: tocca l'ampolla per aprire il menu", 5);
        }

        /// <summary>Una sezione del menu: aperta mostra ciò che contiene, e chiude quella di prima.</summary>
        IEnumerable<Nodo> Piega(string id, string icona, string nome, string sotto, Func<Nodo[]> dentro)
        {
            var qui = sezioneDebug == id;
            yield return B(qui ? "voce piega aperta" : "voce piega", () => { sezioneDebug = qui ? null : id; chiede = null; }, I(icona, 28), Nome(nome, sotto), T(qui ? "▲" : "▼", "freccia")).Chiave("piega " + id);
            if (qui) yield return D("piegato", dentro()).Chiave("piegato " + id);
        }

        static Nodo Tasti(params Nodo[] tasti) => D(tasti.Length > 4 ? "pulsanti tanti" : "pulsanti", tasti);
        static Nodo Tasto(string nome, Action act, bool acceso = false) => B(acceso ? "acceso" : "", act, T(nome));

        void Aiuta(Func<Trials, Trials> cambia) => gioco.SetTrials(cambia(gioco.Trials));

        Nodo Livello(string nome, string sotto, int ora, int massimo, Action<int> cambia) =>
            D("voce a-capo", Nome(nome, sotto), D("riga", Passo("−", ora <= 1, n => cambia(Mathf.Clamp(ora - n, 1, massimo))), T($"{ora}", "quanto"), Passo("+", ora >= massimo, n => cambia(Mathf.Clamp(ora + n, 1, massimo)))));

        Nodo SchedaDebug()
        {
            var v = partita.scelte;
            var prova = Banco.inProva;
            var parti = new List<Nodo>
            {
                prova
                    ? D("voce prova a-capo", Nome("Partita di prova", "Qui puoi cambiare tutto: la partita vera è al sicuro com'era"), Bottone(null, "Torna alla vera", partita.LasciaCopia, true).Guida("torna alla vera"))
                    : D("voce a-capo", Nome("Partita vera", "Per cambiare qualcosa si apre una copia, così i progressi non si toccano"), Bottone(null, "Apri una copia", partita.ApriCopia, true).Guida("apri una copia")),
            };
            if (prova && Banco.isola == null)
                parti.Add(D("voce a-capo", Nome(chiede == "ricomincia" ? "Ricominciare la prova?" : "Ricomincia la prova", "Un mondo nuovo dal livello 1. Le missioni già fatte restano fatte"),
                    Tasti(chiede == "ricomincia" ? Tasto("No", () => chiede = null) : null, Tasto(chiede == "ricomincia" ? "Sì" : "Ricomincia", () => { if (chiede == "ricomincia") { chiede = null; partita.RicominciaCopia(); } else chiede = "ricomincia"; }))));
            parti.AddRange(Piega("vista", "search", "Grafica e misure", "Fotogrammi, dettaglio dei modelli, forme degli urti", () => new[]
            {
                Casella("Mostra le prestazioni", "Fotogrammi al secondo e altri numeri, sopra al gioco", v.prestazioni, x => { v.prestazioni = x; partita.Applica(); }),
                D("voce a-capo", Nome("Dettaglio dei modelli", "Forzandolo si vede la differenza tra i livelli"), Scelta(partita.folla.forza, x => partita.folla.forza = x, (-1, "Automatico"), (0, "Ricco"), (1, "Medio"), (2, "Semplice"))),
                !CeBatteria ? null : D("voce a-capo", Nome("Fotogrammi col risparmio", v.InRisparmio ? Regolare(v.Ritmo) : "Si vede quando l'obiettivo è Batteria"),
                    Scelta(v.fpsRisparmio, x => { v.fpsRisparmio = x; partita.Applica(); }, (0, "Automatico"), (30, "30"), (40, "40"), (60, "60"))),
                Casella("Forme degli urti", "Navi in giallo, terra in rosso, ostacoli per la gente in viola", banco.forme, x => banco.forme = x),
            }));
            parti.Add(D("voce a-capo", Nome("Telecamera libera", "Vola come un drone, con il gioco che va avanti"), Bottone(null, "Vola", () => ApriFoto(false))));
            parti.Add(D("voce a-capo", Nome("Isole di prova", "Lo stesso generatore del gioco: si sceglie com'è fatta l'isola e si cercano i difetti"), Bottone(null, "Genera", () => ApriProva(Recipe.Any(Caso))).Guida("isole di prova")));
            parti.Add(D("voce a-capo", Nome("Tutti i modelli", "Uno alla volta, nel loro ambiente"), Bottone(null, "Guarda", ApriModelli)));
            parti.Add(Prove());
            parti.Add(D("voce a-capo", Nome("Quanto pesa ogni effetto", "Alza e abbassa una voce alla volta, poi propone un profilo: circa un minuto e un quarto"), Bottone(null, "Misura", () => partita.ApriGiro(Voyage.Plan.Items))));
            if (prova)
            {
                parti.AddRange(Piega("tempo", "clock", "Tempo", "Ora del giorno, pausa e rallentatore", Tempo_));
                parti.AddRange(Piega("nave", "ship", "Nave", "Livello, vita, cannonate", NaveDebug));
                parti.AddRange(Piega("risorse", "hold", "Risorse", "Oro, stiva e provviste", Risorse_));
                parti.AddRange(Piega("viaggi", "map", "Spostamenti", "Porti, salti e nebbia", Viaggi_));
                parti.AddRange(Piega("nemici", "danger", "Navi, mostri e porti", "Farli comparire al livello che serve", Nemici_));
                parti.AddRange(Piega("missioni", "star", "Missioni", "Compierle o ricominciarle", Missioni_));
                parti.Add(Casella("Tasti rapidi sullo schermo", "Pausa e cannoni sempre a portata di mano", banco.rapidi, x => banco.rapidi = x));
            }
            parti.Add(D("voce a-capo", Nome("Nascondi il debug", prova ? "Prima torna alla partita vera" : "Per riaverlo: dieci tocchi sulla versione, nelle impostazioni"),
                Bottone(null, "Nascondi", () => { v.debug = false; partita.folla.forza = -1; banco.forme = false; partita.Applica(); Chiudi(); }).Spento(prova)));
            return Scheda("Debug", Chiudi, null, null, parti.ToArray());
        }

        Nodo[] Tempo_()
        {
            var ora = partita.cielo.Ora;
            var t = gioco.Trials;
            return new[]
            {
                D("voce a-capo", Nome("Ora del giorno", $"{Math.Floor(ora):0}:{(int)(ora % 1 * 6) * 10:00}"), Cursore(ora / 24, x => gioco.SetHour(Mathf.Min(23.98f, x * 24)))),
                Tasti(Tasto("Alba", () => gioco.SetHour(6)), Tasto("Mezzogiorno", () => gioco.SetHour(12)), Tasto("Tramonto", () => gioco.SetHour(19.5)), Tasto("Mezzanotte", () => gioco.SetHour(0))),
                D("voce a-capo", Nome("Il giorno", "Quanto corre il sole rispetto al gioco"), Scelta(t.clock ? 0 : banco.giorno, x => { Aiuta(a => { a.clock = x == 0; return a; }); banco.giorno = Mathf.Max(1, x); }, (0f, "Fermo"), (1f, "Normale"), (10f, "×10"), (60f, "×60"))),
                D("voce a-capo", Nome("Il gioco", "Navi, colpi, gente e affari"), Scelta(banco.velocita, x => banco.velocita = x, (0f, "Pausa"), (.1f, "×0,1"), (.3f, "×0,3"), (1f, "Normale"), (3f, "×3"), (10f, "×10"))),
            };
        }

        Nodo[] NaveDebug()
        {
            var io = gioco.Player;
            if (io == null) return new[] { T("La nave è affondata: riparte tra poco", "piccolo") };
            var t = gioco.Trials;
            var massima = Data.StatsFor(io).maxHp;
            var parte = (float)(io.hp / massima);
            return new[]
            {
                Livello("Livello", "I punti si ridistribuiscono gratis", io.level, 60, x => gioco.SetLevel(x)),
                Tasti(new[] { 1, 5, 10, 15, 20, 30 }.Select(n => Tasto($"{n}", () => gioco.SetLevel(n), io.level == n)).ToArray()),
                D("voce a-capo", Nome("Punti ricerca", $"{gioco.study.points:0} da spendere"), Tasti(Tasto("+100", () => gioco.study.points += 100), Tasto("+5000", () => gioco.study.points += 5000))),
                D("voce a-capo", Nome("Vita", $"{Math.Ceiling(io.hp):0} su {massima:0}: più è bassa, più la nave è rovinata"), Cursore(parte, x => gioco.SetHealth(x))),
                Tasti(new[] { 100, 75, 50, 25, 5 }.Select(n => Tasto($"{n}%", () => gioco.SetHealth(n / 100.0), Mathf.Abs(parte * 100 - n) < .6f)).ToArray()),
                Casella("Vita ferma", "Resta al valore scelto, qualunque colpo prenda", t.still, x => Aiuta(a => { a.still = x; return a; })),
                Casella("Vita infinita", "Si ripara da sola e non può affondare", t.heal, x => Aiuta(a => { a.heal = x; return a; })),
                D("voce a-capo", Nome("Cannonate a vuoto", "Non consumano palle"), Tasti(Tasto("A sinistra", () => Spara(-1)), Tasto("Tutte", () => Spara(0)), Tasto("A destra", () => Spara(1)))),
            };
        }

        void Spara(int lato) { if (gioco.Broadside(lato)) Chiudi(); }

        /// <summary>Da dove è arrivato l'oro e dove è andato, e quanto in un'ora di partita.</summary>
        Nodo ContoOro()
        {
            var l = mondo.ledger;
            var ore = Math.Max(1 / 60.0, (mondo.time - l.since) / 3600);
            string Voci(System.Collections.Generic.SortedDictionary<string, double> v) => v.Count == 0 ? "niente" : string.Join(", ", v.OrderByDescending(x => x.Value).Select(x => $"{x.Key} {Soldi(x.Value)}"));
            return D("voce", Nome($"Conto dell'oro in {Decimale(ore)} ore di partita", $"Arrivato {Soldi(l.got.Values.Sum())}, {Soldi(l.got.Values.Sum() / ore)} l'ora: {Voci(l.got)}.\nSpeso {Soldi(l.spent.Values.Sum())}: {Voci(l.spent)}."));
        }

        Nodo[] Risorse_()
        {
            var t = gioco.Trials;
            return new[]
            {
                Casella("Oro e merci fermi", "Ciò che spendi o consegni torna subito", t.goods, x => Aiuta(a => { a.goods = x; return a; })),
                Casella("Provviste e palle ferme", "L'equipaggio non consuma e i cannoni non finiscono", t.supplies, x => Aiuta(a => { a.supplies = x; return a; })),
                Casella("Stiva infinita", "Entra tutto", t.hold, x => Aiuta(a => { a.hold = x; return a; })),
                ContoOro(),
                D("voce a-capo", Nome("Oro", $"{Soldi(Nave.gold)} a bordo"), Tasti(Tasto("+1000", () => gioco.Grant(1000)), Tasto("+50 000", () => gioco.Grant(50000)))),
                D("voce a-capo", Nome("Provviste e palle", "Fin dove entrano nella stiva"), Tasti(Tasto("Riempi", gioco.FillSupplies))),
            };
        }

        Nodo[] Viaggi_()
        {
            var qui = Nave.At;
            var porti = mondo.ports.OrderBy(p => M.Distance(p.dock, qui)).ToList();
            return new[]
            {
                D("voce a-capo", Nome("Salta in un punto", "Poi tocca il mare, anche sulla mappa"), Tasti(Tasto("Scegli il punto", () => { banco.salto = true; Chiudi(); s.Dici("Tocca il mare dove vuoi arrivare", 6); }))),
                D("voce a-capo", Nome("Nebbia", "Mostra tutto il mondo aperto finora"), Tasti(Tasto("Scopri tutto", gioco.Discover))),
                T("Vai subito a un porto", "capo"),
                Tasti(porti.Take(tuttiIPorti ? porti.Count : 8).Select(p => Tasto(p.name, () => VaiSubito(p), p.owner == Owner.Player)).ToArray()),
                tuttiIPorti || porti.Count <= 8 ? null : Bottone(null, $"Tutti i {porti.Count} porti", () => tuttiIPorti = true),
            };
        }

        void VaiSubito(Port p)
        {
            gioco.Teleport(p.dock);
            if (s.vista.mappa) s.vista.ApriChiudi();
            s.vista.Torna();
            Chiudi();
        }

        static readonly Category[] NaviDaChiamare = { Category.Flagship, Category.Cargo, Category.Bomb, Category.Ward };

        Nodo[] Nemici_()
        {
            var miei = gioco.OwnPorts.Skip(1).ToList();
            return new[]
            {
                Livello("Livello", "Di ciò che si fa comparire", banco.livello, 60, x => banco.livello = x),
                D("voce a-capo", Nome("Navi nemiche", "Compaiono poco lontano, in mare aperto"), Tasti(NaviDaChiamare.Select(c => Tasto(Data.Of(c).name, () =>
                {
                    var nata = gioco.Summon(c, banco.livello, 26);
                    if (nata == null) { s.Dici("Qui non c'è mare aperto: allontanati dal porto"); return; }
                    partita.scelta = nata.id;
                    // Si allarga quanto basta per vederle tutte e due.
                    s.vista.Torna();
                    if (gioco.Player != null) s.vista.altezza = Mathf.Clamp((float)M.Distance(nata, gioco.Player) * 2.4f, s.vista.altezza, 90);
                    Chiudi();
                })).ToArray())),
                D("voce a-capo", Nome("Mostri", gioco.Player != null && mondo.lairs.Any(l => M.Distance(l.At, gioco.Player.At) < l.r) ? "Emerge in questo covo" : "Ti porta nel covo più vicino"),
                    Tasti(((Category[])Enum.GetValues(typeof(Category))).Where(c => Data.Of(c).beast != null).Select(c => Tasto(Data.Of(c).name, () => { gioco.SummonBeast(c, banco.livello); s.vista.Torna(); Chiudi(); })).ToArray())),
                gioco.OwnPorts.Any() ? D("voce a-capo", Nome("Saccheggia un porto", "Come dopo un assalto riuscito"),
                    Tasti(gioco.OwnPorts.Select(p => Tasto(p.name, () => gioco.Plundered(p.id))).ToArray())) : null,
                miei.Count == 0 ? null : D("voce a-capo", Nome("Ridai un porto al nemico", chiede != null ? "Tocca di nuovo per confermare" : "Per riprovare la conquista"),
                    Tasti(miei.Select(p => Tasto(p.name, () => { if (chiede == "porto" + p.id) { gioco.Surrender(p.id); chiede = null; } else chiede = "porto" + p.id; }, chiede == "porto" + p.id)).ToArray())),
            };
        }

        Nodo[] Missioni_()
        {
            var m = gioco.missions;
            var ora = m.Current;
            var ultima = m.log.met.Count == 0 ? null : Missions.All.FirstOrDefault(x => x.id == m.log.met[m.log.met.Count - 1]);
            return new[]
            {
                ora == null ? null : D("voce a-capo", Nome(ora.title, "Quella in corso"), Tasti(Tasto("Compi", () => gioco.Accomplish(ora.id)))),
                Tutti(m.Sides.Select(x => D("voce a-capo", Nome(x.title, "A scelta, accettata"), Tasti(Tasto("Compi", () => gioco.Accomplish(x.id)))))),
                ultima == null ? null : D("voce a-capo", Nome(ultima.title, "L'ultima compiuta"), Tasti(Tasto("Riapri", () => gioco.Rewind(ultima.id)))),
                D("voce a-capo", Nome("Tutte le missioni", chiede == "missioni" ? "Ricominciarle da capo?" : "Quelle già vere nella partita si compiono di nuovo da sole"),
                    Tasti(chiede == "missioni" ? Tasto("No", () => chiede = null) : null, Tasto(chiede == "missioni" ? "Sì, da capo" : "Ricomincia", () => { if (chiede == "missioni") { gioco.Rewind(null); chiede = null; } else chiede = "missioni"; }))),
            };
        }

        /// <summary>I tasti rapidi della partita di prova, a sinistra a metà schermo.</summary>
        Nodo Rapidi() => D("rapidi",
            Quadro(banco.velocita == 0 ? "flow" : "clock", () => banco.velocita = banco.velocita == 0 ? 1 : 0, banco.velocita == 0),
            Quadro("cannon", () => gioco.Broadside(0)),
            banco.salto ? Quadro("close", () => banco.salto = false) : null);
    }
}
