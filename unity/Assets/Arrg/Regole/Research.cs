using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Una ricerca dell'albero. I dati stanno in ResearchList.</summary>
    public sealed partial class Research
    {
        public string id, branch, name;
        /// <summary>Livelli che ha, 0 se non finisce mai.</summary>
        public int most;
        /// <summary>Livello minimo della nave: uno per tutti i livelli, o uno per ciascuno.</summary>
        public int[] ship;
        /// <summary>Ricerche che servono prima. Livello 0: tutta, fino all'ultimo livello.</summary>
        public (string id, int level)[] needs;
        /// <summary>Per le ricerche senza fine ci sono i primi 25 livelli, poi si continua con la stessa regola.</summary>
        public double[] costs, values;
        public string before, after, gain, text, special, drawbackOf;
        public string[] steps;
        /// <summary>Ciò che si perde a ogni livello, in percento.</summary>
        public double drawback;

        /// <summary>Il livello della nave da cui si può studiare.</summary>
        public const int OpensAt = 3;
        // Alla prima domanda: l'elenco sta in un altro file, e l'ordine in cui nascono non è detto.
        static Dictionary<string, Research> known;
        public static Research Of(string id) => id != null && (known ?? (known = All.ToDictionary(r => r.id))).TryGetValue(id, out var r) ? r : null;

        public bool Endless => most == 0;
        public int ShipLevel(int level) => ship[Math.Min(level, ship.Length) - 1];

        /// <summary>Quanti punti ricerca costa passare a questo livello.</summary>
        public double CostOf(int level)
        {
            if (level <= costs.Length) return costs[level - 1];
            var cost = costs[costs.Length - 1];
            for (var n = costs.Length; n < level; n++) cost = Math.Ceiling(cost * 1.5);
            return cost;
        }

        /// <summary>Il valore a questo livello, null se la ricerca non ha un numero o non è ancora fatta.</summary>
        public double? ValueAt(int level)
        {
            if (values == null || level < 1) return null;
            if (level <= values.Length) return values[level - 1];
            // Cresce uguale ogni cinque livelli, compreso il salto del quinto.
            var last = values.Length;
            int over = level - last, rounds = (over + 4) / 5;
            return M.Round((values[level - rounds * 5 - 1] + rounds * (values[last - 1] - values[last - 6])) * 1000) / 1000;
        }
    }

    public enum ResearchProblem { None, Unknown, Closed, Done, Soon, Needs, Ship, Points }

    /// <summary>Ciò che il giocatore ha studiato, e i punti ricerca che gli restano.</summary>
    public sealed partial class Study
    {
        /// <summary>Punti ricerca da spendere.</summary>
        public double points;
        /// <summary>Il livello più alto della nave già premiato: lo stesso livello non paga due volte.</summary>
        public int reached = 1;
        /// <summary>Il livello di ogni ricerca cominciata. Un id che questa versione non conosce resta com'è.</summary>
        public Dictionary<string, int> levels = new Dictionary<string, int>();

        public Study Copy() => new Study { points = points, reached = reached, granted = granted, hounds = hounds, forging = forging, restock = restock, vanish = vanish, stand = stand, levels = new Dictionary<string, int>(levels) };
        public int Level(string id) => levels.TryGetValue(id, out var n) ? n : 0;

        /// <summary>Punti ricerca per essere arrivati a un livello.</summary>
        public static double Reward(int level) => level < 2 ? 0 : 10.0 * level;

        /// <summary>La nave è a questo livello: dà i punti ricerca dei livelli non ancora premiati, e dice quanti.</summary>
        public double Reach(int level)
        {
            // Fino all'apertura non arriva niente: i punti del livello 2 si danno insieme a quelli del 3.
            if (level < Research.OpensAt) return 0;
            var gained = 0.0;
            for (; reached < level; reached++) gained += Reward(reached + 1);
            points += gained;
            return gained;
        }

        /// <summary>Un requisito è soddisfatto?</summary>
        public bool Has((string id, int level) need) => Level(need.id) >= (need.level > 0 ? need.level : Research.Of(need.id).most);

        /// <summary>Perché non si può studiare il prossimo livello di una ricerca. Con più motivi vale il primo da sistemare.</summary>
        public ResearchProblem ProblemOf(string id, int shipLevel)
        {
            var r = Research.Of(id);
            if (r == null) return ResearchProblem.Unknown;
            // Chi ha studiato quando si apriva al livello 2 continua.
            if (!OpenFor(shipLevel)) return ResearchProblem.Closed;
            var next = Level(id) + 1;
            if (!r.Endless && next > r.most) return ResearchProblem.Done;
            if (!Works(id)) return ResearchProblem.Soon;
            if (!r.needs.All(Has)) return ResearchProblem.Needs;
            if (shipLevel < r.ShipLevel(next)) return ResearchProblem.Ship;
            return points < r.CostOf(next) ? ResearchProblem.Points : ResearchProblem.None;
        }

        /// <summary>Studia il prossimo livello e lo paga.</summary>
        public bool Learn(string id, int shipLevel)
        {
            if (ProblemOf(id, shipLevel) != ResearchProblem.None) return false;
            var next = Level(id) + 1;
            points -= Research.Of(id).CostOf(next);
            levels[id] = next;
            return true;
        }
    }
}
