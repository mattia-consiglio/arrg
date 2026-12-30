using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Le isole di prova: si scelgono com'è fatta, si guardano linee e difetti, se ne provano tante in fila.</summary>
    public sealed partial class Schermo
    {
        enum Foglio { Niente, Scelte, Linee, Tempo, Difetti, Serie }
        static Foglio foglio;
        /// <summary>Le scelte non ancora diventate un'isola.</summary>
        Recipe bozzaIsola;
        Task<List<Flaw>> cerca;
        static Flaw.Kind? soloQuesti;
        static int quanteInFila = 200;
        static bool conLaGente, comeQuesta;
        int primaRiga;

        void ApriProva(Recipe r, Pt? guarda = null) => partita.ApriIsola(r, guarda);

        void PreparaIsola()
        {
            bozzaIsola = Banco.isola.Copy();
            var r = Banco.isola;
            cerca = Task.Run(() => { var t = Collaudo.Terra(r); var d = Inspector.Look(t); d.AddRange(Inspector.Live(t, 90)); return d; });
            cerca.ContinueWith(t => Debug.LogException(t.Exception), TaskContinuationOptions.OnlyOnFaulted);
        }

        Nodo[] PannelloIsola()
        {
            if (cerca == null) PreparaIsola();
            if (cerca.Status == TaskStatus.RanToCompletion) banco.difetti = cerca.Result;
            var r = Banco.isola;
            var trovati = banco.difetti;
            Nodo Voce(Foglio f, string nome) => B(foglio == f ? "acceso" : "", () => { foglio = foglio == f ? Foglio.Niente : f; primaRiga = 0; }, T(nome)).Guida("isola " + f);
            return new[]
            {
                D("isola-su",
                    Quadro("close", partita.LasciaIsola).Guida("chiudi isola"),
                    D("isola-codice blocca", T(r.Code), T(r.Left > 0 ? $"{r.Left} {(r.Left == 1 ? "porto non ci stava" : "porti non ci stavano")}" : "Il codice rifà questa stessa isola", "piccolo")),
                    B("", () => { GUIUtility.systemCopyBuffer = r.Code; s.Dici("Codice copiato"); }, T("Copia")).Guida("copia codice"),
                    B("", Incolla, T("Incolla")).Guida("incolla codice")),
                D("isola-giu", Voce(Foglio.Scelte, "Scelte"), Voce(Foglio.Linee, "Linee"), Voce(Foglio.Tempo, "Tempo"),
                    Voce(Foglio.Difetti, trovati == null ? "Difetti…" : $"Difetti: {trovati.Count}"), Voce(Foglio.Serie, "In serie"),
                    B("fuoco", () => ApriProva(Recipe.Any(Caso)), T("A caso")).Guida("isola a caso")),
                foglio == Foglio.Scelte ? FoglioScelte() : foglio == Foglio.Linee ? FoglioLinee() : foglio == Foglio.Tempo ? FoglioIsola("Tempo", TempoIsola()) : foglio == Foglio.Difetti ? FoglioDifetti() : foglio == Foglio.Serie ? FoglioSerie() : null,
                s.messaggio != null ? D("messaggi", T(s.messaggio, "messaggio")) : null,
            };
        }

        static double Caso() => UnityEngine.Random.value * .999999;

        void Incolla()
        {
            var r = Recipe.Read(GUIUtility.systemCopyBuffer, out var versione);
            if (r == null) { s.Dici("Negli appunti non c'è il codice di un'isola", 5); return; }
            if (versione != Recipe.Generator) Banco.avviso = "Codice di un'altra versione del generatore: l'isola può essere diversa";
            ApriProva(r);
        }

        Nodo FoglioIsola(string titolo, params Nodo[] dentro) =>
            D("scheda isola blocca", D("testata", T(titolo, "titolo"), B("quadro chiudi", () => foglio = Foglio.Niente, I("close", 24)).Guida("chiudi")), Lista("corpo", dentro).Chiave("corpo " + titolo)).Chiave("foglio " + titolo);

        // --- Com'è fatta ---

        static string Mestiere(int n)
        {
            if (n == 0) return "A caso";
            var p = Data.Ports.First(x => x.id == n);
            var fa = p.makes?.good ?? p.turns?.to;
            var poi = p.step?.to;
            return (fa is Good g ? Nome(g) : "Solo case") + (poi is Good h ? " e " + Piccolo(h) : "");
        }

        Nodo FoglioScelte()
        {
            var b = bozzaIsola;
            Nodo Riga(string nome, string sotto, int ora, Action<int> cambia, params string[] voci) => D("voce a-capo", Nome(nome, sotto), Scelta(ora, cambia, voci.Select((v, i) => (i, v)).ToArray()));
            var parti = new List<Nodo>
            {
                D("riga tasti", B("", () => { b.seed = (long)(Caso() * Recipe.Seeds); ApriProva(b); }, T("Un'altra così")).Guida("un'altra così"), Bottone(null, "Crea l'isola", () => ApriProva(b), true, b.Code == Banco.isola.Code).Guida("crea isola")),
                Riga("Grandezza", null, b.size, x => b.size = x, "Piccola", "Media", "Grande", "Enorme"),
                Riga("Forma", null, b.shape, x => b.shape = x, "Tonda", "Frastagliata", "Allungata"),
                Riga("Rilievo", null, b.relief, x => b.relief = x, "Piatta", "Come nel gioco", "Montuosa"),
                Riga("Coste", null, b.coast, x => b.coast = x, "Spiagge", "Come nel gioco", "Scogliere"),
                Riga("Terra", null, (int)b.biome, x => b.biome = (Biome)x, Enum.GetValues(typeof(Biome)).Cast<Biome>().Select(NomeTerra).ToArray()),
                Riga("Alberi", null, b.wood, x => b.wood = x, "Nessuno", "Pochi", "Come nel gioco", "Tanti"),
                Riga("Abitanti in più", "Oltre a chi lavora", b.crowd, x => b.crowd = x, "Nessuno", "6 per porto", "14 per porto"),
                Riga("Porti", "Se non ci stanno tutti, se ne mettono di meno", b.ports - 1, x => b.ports = x + 1, "1", "2", "3", "4"),
                Riga("Livello dei porti", null, b.level, x => b.level = x, "0", "1", "2", "3", "4"),
                Casella("Tutti tuoi", "Senza, dal secondo in poi sono dei nemici", b.mine, x => b.mine = x),
            };
            for (var i = 0; i < b.ports; i++)
            {
                var quale = i;
                parti.Add(D("voce a-capo", Nome($"Porto {i + 1}", "Edifici e lavorazione"), D("riga", Passo("−", false, _ => b.trades[quale] = (b.trades[quale] + 10) % 11), T(Mestiere(b.trades[quale]), "mestiere"), Passo("+", false, _ => b.trades[quale] = (b.trades[quale] + 1) % 11))).Chiave("porto " + i));
            }
            return FoglioIsola("Com'è fatta", parti.ToArray());
        }

        static string NomeTerra(Biome b) => b switch { Biome.Farm => "Campagna", Biome.Forest => "Bosco", Biome.Mountain => "Montagna", _ => "Roccia" };

        // --- Le linee ---

        Nodo FoglioLinee()
        {
            Nodo Linea(Linee quale, string nome, string sotto, Vector4 colore)
            {
                var si = (banco.linee & quale) != 0;
                return B("voce", () => banco.linee ^= quale, D("tinta").Stile(x => x.backgroundColor = (Color)new Vector4(Mathf.LinearToGammaSpace(colore.x), Mathf.LinearToGammaSpace(colore.y), Mathf.LinearToGammaSpace(colore.z), 1)), Nome(nome, sotto), D(si ? "casella spunta" : "casella", si ? I("check", 24) : null)).Guida("linea " + quale);
            }
            return FoglioIsola("Linee",
                Linea(Linee.Strade, "Strade", "Quelle che uniscono i porti", Banco.Strada),
                Linea(Linee.Sentieri, "Sentieri", "Vialetti, piazze e spiazzi", Banco.Sentiero),
                Linea(Linee.Ingombri, "Ingombri", "Ciò che la gente deve aggirare, da vicino", Banco.Cosa),
                Linea(Linee.Ingressi, "Ingressi", "Verdi se ci si arriva, rossi se sono bloccati", Banco.Porta),
                Linea(Linee.Percorsi, "Percorsi", "Dove stanno andando persone e carri", Banco.Percorso),
                Linea(Linee.Difetti, "Difetti", "Un cerchio attorno a ognuno", Banco.Difetto),
                Tasti(Tasto("Tutte", () => banco.linee = (Linee)63), Tasto("Nessuna", () => banco.linee = 0)));
        }

        Nodo[] TempoIsola()
        {
            var ora = partita.cielo.Ora;
            return new[]
            {
                D("voce a-capo", Nome("La gente e i carri", "Per vedere prima dove si incontrano"), Scelta(banco.velocita, x => banco.velocita = x, (0f, "Pausa"), (.3f, "×0,3"), (1f, "Normale"), (3f, "×3"), (10f, "×10"))),
                D("voce a-capo", Nome("Ora del giorno", $"{Math.Floor(ora):0}:{(int)(ora % 1 * 6) * 10:00}"), Cursore(ora / 24, x => gioco.SetHour(Mathf.Min(23.98f, x * 24)))),
                D("voce a-capo", Nome("Telecamera libera", "Per camminare in mezzo alle case"), Bottone(null, "Vola", () => ApriFoto(false))),
            };
        }

        // --- I difetti ---

        void Porta(Pt dove) { s.vista.Fissa(dove, 40); banco.linee |= Linee.Difetti; banco.scelto = dove; if (Screen.height > Screen.width) foglio = Foglio.Niente; }

        Nodo FoglioDifetti()
        {
            var d = banco.difetti;
            if (cerca.IsFaulted) return FoglioIsola("Difetti", T("La ricerca si è interrotta per un errore", "male"));
            if (d == null) return FoglioIsola("Difetti", T("Sto cercando, anche tra la gente che si muove…"));
            if (d.Count == 0) return FoglioIsola("Difetti", T("Nessun difetto trovato, nemmeno in un minuto e mezzo di vita del paese."));
            return FoglioIsola("Difetti", d.Take(60).Select((x, i) => B("voce", () => Porta(x.at), Nome(Inspector.NameOf(x.kind), Grande(x.text)), T("Vai", "vai")).Chiave("d" + i)).ToArray());
        }

        // --- La prova in serie ---

        const int RigheInPagina = 30;
        Nodo FoglioSerie()
        {
            var c = Collaudo.ultimo;
            var parti = new List<Nodo>
            {
                D("voce a-capo", Nome("Quante isole", "Si genera ogni isola e si cercano i difetti"), Scelta(quanteInFila, x => quanteInFila = x, (50, "50"), (200, "200"), (1000, "1000"))),
                D("voce a-capo", Nome("Quali", "Tutte con un numero diverso"), Scelta(comeQuesta, x => comeQuesta = x, (false, "Di ogni tipo"), (true, "Con queste scelte"))),
                Casella("Prova anche la gente", "Fa vivere ogni isola per un minuto e mezzo: ci mette di più", conLaGente, x => conLaGente = x),
                c != null && !c.Finito
                    ? D("voce a-capo", Barra(c.fatte / (double)c.quante, $"{c.fatte} di {c.quante}"), Bottone(null, "Ferma", c.Ferma))
                    : D("riga tasti", Bottone(null, "Comincia", () => { soloQuesti = null; primaRiga = 0; Collaudo.Parti(quanteInFila, conLaGente, comeQuesta ? Banco.isola : null); }, true).Guida("comincia serie")),
            };
            if (c != null)
            {
                var tutte = c.Copia();
                parti.Add(T($"{c.fatte} isole provate, {c.fatte - tutte.Count - c.errori} senza difetti" + (c.errori > 0 ? $", {c.errori} non riuscite" : ""), "capo"));
                var tipi = tutte.SelectMany(e => e.difetti.Select(x => x.kind).Distinct()).GroupBy(k => k).OrderByDescending(g => g.Count()).ToList();
                if (tipi.Count > 0) parti.Add(Tasti(tipi.Select(g => Tasto($"{Inspector.NameOf(g.Key)}: {g.Count()}", () => { soloQuesti = soloQuesti == g.Key ? (Flaw.Kind?)null : g.Key; primaRiga = 0; }, soloQuesti == g.Key)).ToArray()));
                var scelte = tutte.Where(e => soloQuesti == null || e.difetti.Exists(x => x.kind == soloQuesti)).ToList();
                primaRiga = Mathf.Clamp(primaRiga, 0, Mathf.Max(0, scelte.Count - 1));
                foreach (var e in scelte.Skip(primaRiga).Take(RigheInPagina))
                {
                    var primo = e.difetti.First(x => soloQuesti == null || x.kind == soloQuesti);
                    parti.Add(B("voce", () => { if (Screen.height > Screen.width) foglio = Foglio.Niente; ApriProva(e.ricetta, primo.at); }, Nome(Grande(primo.text), e.ricetta.Code + (e.difetti.Count > 1 ? $", in tutto {e.difetti.Count} difetti" : "")), T("Apri", "vai")).Chiave(e.ricetta.Code).Guida("apri " + e.ricetta.Code));
                }
                if (scelte.Count > RigheInPagina)
                    parti.Add(D("riga tasti", Bottone(null, "Prima", () => primaRiga -= RigheInPagina, false, primaRiga == 0), T($"{primaRiga + 1}–{Math.Min(scelte.Count, primaRiga + RigheInPagina)} di {scelte.Count}"), Bottone(null, "Dopo", () => primaRiga += RigheInPagina, false, primaRiga + RigheInPagina >= scelte.Count)));
            }
            return FoglioIsola("Prova in serie", parti.ToArray());
        }
    }
}
