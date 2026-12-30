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
        public sealed class Esito { public Recipe ricetta; public List<Flaw> difetti; }

        public static Collaudo ultimo;
        public readonly int quante;
        public readonly bool gente;
        /// <summary>Le isole con difetti, nell'ordine in cui sono state provate.</summary>
        public readonly List<Esito> esiti = new List<Esito>();
        public int fatte, errori;
        readonly CancellationTokenSource ferma = new CancellationTokenSource();
        public bool Finito { get; private set; }
        public bool Fermato => ferma.IsCancellationRequested;

        /// <summary>L'isola come la fa il gioco vero, senza il resto della partita.</summary>
        public static Land Terra(Recipe r) { var costa = Shore.Found(1, 1, true, null, r); return new Land(costa.islands[0], costa.ports); }

        /// <summary>Con `come` si provano isole con le stesse scelte e un altro numero, senza si prova di tutto.</summary>
        public static void Parti(int quante, bool gente, Recipe come)
        {
            ultimo?.Ferma();
            ultimo = new Collaudo(quante, gente, come);
        }
        public void Ferma() => ferma.Cancel();

        Collaudo(int quante, bool gente, Recipe come)
        {
            this.quante = quante;
            this.gente = gente;
            var caso = new System.Random();
            var ricette = Enumerable.Range(0, quante).Select(_ =>
            {
                var r = Recipe.Any(caso.NextDouble);
                if (come == null) return r;
                var c = come.Copy(); c.seed = r.seed; return c;
            }).ToArray();
            var nuclei = Mathf.Max(1, SystemInfo.processorCount - (Application.isMobilePlatform ? 5 : 4));
            Task.Run(() =>
            {
                try { Parallel.ForEach(ricette, new ParallelOptions { MaxDegreeOfParallelism = nuclei, CancellationToken = ferma.Token }, Una); }
                catch (OperationCanceledException) { }
                catch (Exception e) { Debug.LogException(e); }
                Finito = true;
            });
        }

        void Una(Recipe r)
        {
            List<Flaw> difetti = null;
            try
            {
                var terra = Terra(r);
                difetti = Inspector.Look(terra);
                if (gente) difetti.AddRange(Inspector.Live(terra, 90, () => ferma.IsCancellationRequested));
            }
            catch (Exception e) { Debug.LogException(e); Interlocked.Increment(ref errori); }
            lock (esiti) if (difetti?.Count > 0) esiti.Add(new Esito { ricetta = r, difetti = difetti });
            Interlocked.Increment(ref fatte);
        }

        public List<Esito> Copia() { lock (esiti) return esiti.ToList(); }
    }
}
