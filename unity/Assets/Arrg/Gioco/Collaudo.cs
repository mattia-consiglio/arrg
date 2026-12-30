using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>La prova in serie: genera tante isole in sottofondo e tiene l'elenco di quelle con difetti. Resta anche passando da un'isola all'altra.</summary>
    public sealed class Collaudo
    {
        public sealed class Esito { public Recipe ricetta; public List<Flaw> difetti; public Report.Trial prova; }
        /// <summary>Quali isole provare: mai viste, quelle già provate più altre nuove, o solo quelle che avevano difetti.</summary>
        public enum Quali { Nuove, Tutte, Difettose }

        public static Collaudo ultimo;
        public readonly int quante;
        public readonly bool gente;
        /// <summary>Le isole con difetti, nell'ordine in cui sono state provate.</summary>
        public readonly List<Esito> esiti = new List<Esito>();
        public int fatte, errori;
        /// <summary>Rispetto all'ultima volta: corrette, ancora difettose, e difettose che prima erano a posto. E a quante manca un porto che non ci stava.</summary>
        public int corrette, ancora, peggiorate, senzaPorto, mezzi;
        readonly CancellationTokenSource ferma = new CancellationTokenSource();
        readonly System.Diagnostics.Stopwatch tempo = System.Diagnostics.Stopwatch.StartNew();
        readonly string versione = Application.version;
        public bool Finito { get; private set; }
        public bool Fermato => ferma.IsCancellationRequested;
        /// <summary>Quanti secondi mancano, a questo passo. Null finché non si può dire.</summary>
        public double? Restano => fatte < 8 ? (double?)null : tempo.Elapsed.TotalSeconds / fatte * (quante - fatte);

        /// <summary>L'isola come la fa il gioco vero, senza il resto della partita.</summary>
        public static Land Terra(Recipe r) => Terra(r, out _);
        static Land Terra(Recipe r, out string nata) { var costa = Shore.Found(1, 1, true, null, r); nata = Report.Born(costa.mends.TryGetValue(costa.islands[0].id, out var m) ? m : Atlas.Mend.None); return new Land(costa.islands[0], costa.ports); }

        /// <summary>Con `come` le isole nuove hanno le stesse scelte e un altro numero, senza sono di ogni tipo.</summary>
        public static void Parti(int nuove, bool gente, Recipe come, Quali quali = Quali.Nuove)
        {
            ultimo?.Ferma();
            Archivio.Apri();
            var ricette = quali == Quali.Nuove ? new List<Recipe>() : Archivio.Da_capo(quali == Quali.Difettose);
            var caso = new System.Random();
            for (var i = 0; quali != Quali.Difettose && i < nuove; i++)
            {
                Recipe r = null;
                // Con poche scelte i numeri possono finire: dopo un po' di tentativi va bene anche un'isola già vista.
                for (var k = 0; k < 20 && (r == null || Archivio.Conosce(r)); k++)
                {
                    r = Recipe.Any(caso.NextDouble);
                    if (come != null) { var c = come.Copy(); c.seed = r.seed; c.rules = Recipe.Generator; r = c; }
                }
                ricette.Add(r);
            }
            ultimo = new Collaudo(ricette.ToArray(), gente);
        }
        public void Ferma() => ferma.Cancel();

        Collaudo(Recipe[] ricette, bool gente)
        {
            quante = ricette.Length;
            this.gente = gente;
            var nuclei = Mathf.Max(1, SystemInfo.processorCount - (Application.isMobilePlatform ? 5 : 6));
            Task.Run(() =>
            {
                try { Parallel.ForEach(ricette, new ParallelOptions { MaxDegreeOfParallelism = nuclei, CancellationToken = ferma.Token }, Una); }
                catch (OperationCanceledException) { }
                catch (Exception e) { Debug.LogException(e); }
                Archivio.Scrivi();
                tempo.Stop();
                Finito = true;
            });
        }

        void Una(Recipe r)
        {
            List<Flaw> difetti = null, mezzi = new List<Flaw>();
            string nata = null;
            try
            {
                var terra = Terra(r, out nata);
                difetti = Inspector.Look(terra);
                if (gente) difetti.AddRange(Inspector.Live(terra, Inspector.WholeDay, () => ferma.IsCancellationRequested, mezzi));
            }
            catch (Exception e) { Debug.LogException(e); Interlocked.Increment(ref errori); }
            // Una giornata interrotta a metà non dice niente.
            if (ferma.IsCancellationRequested) return;
            if (difetti != null)
            {
                var prova = new Report.Trial { code = r.Code, version = versione, whole = gente, born = nata, flaws = difetti.Concat(mezzi).ToList() };
                Interlocked.Add(ref this.mezzi, mezzi.Count);
                var prima = Archivio.Segna(prova);
                // Si confrontano solo due prove uguali: senza la gente i suoi difetti non si vedono.
                if (prima != null && prima.gente == gente)
                    if (prima.difetti != "") { if (difetti.Count > 0) Interlocked.Increment(ref ancora); else Interlocked.Increment(ref corrette); }
                    else if (difetti.Count > 0) Interlocked.Increment(ref peggiorate);
                if (r.Left > 0) Interlocked.Increment(ref senzaPorto);
                if (difetti.Count > 0) lock (esiti) esiti.Add(new Esito { ricetta = r, difetti = difetti, prova = prova });
            }
            Interlocked.Increment(ref fatte);
        }

        public List<Esito> Copia() { lock (esiti) return esiti.ToList(); }
    }
}
