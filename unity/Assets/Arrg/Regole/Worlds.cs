using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>
    /// I mondi già controllati, isola per isola e per tre giorni di vita: una partita nuova comincia da uno di questi. Così parte subito e nessuna isola ha difetti.
    /// Di ognuno si ricorda anche come si erano corrette le isole, per non doverlo cercare di nuovo.
    /// </summary>
    public static partial class Worlds
    {
        static Dictionary<long, string[]> known;
        static Dictionary<long, string[]> Known
        {
            get
            {
                if (known != null) return known;
                var all = new Dictionary<long, string[]>();
                foreach (var row in Rows)
                {
                    var parts = row.Split('|');
                    // Mondi controllati con regole di prima non valgono più.
                    if (parts.Length > 2 && parts[0] == Island.NewestRules.ToString() && long.TryParse(parts[1], out var map)) all[map] = parts;
                }
                return known = all;
            }
        }
        public static int Count => Known.Count;
        /// <summary>Questo mondo è tra quelli controllati?</summary>
        internal static bool Checked(long map) => Known.ContainsKey(map);

        /// <summary>Il numero di mappa di un mondo controllato, scelto con un numero qualsiasi. Se non ce ne sono resta quello.</summary>
        public static long Pick(long any)
        {
            if (Known.Count == 0) return any;
            var maps = new List<long>(Known.Keys);
            maps.Sort();
            return maps[(int)((any % maps.Count + maps.Count) % maps.Count)];
        }

        /// <summary>Le correzioni già trovate per un mare di questo mondo, o null.</summary>
        internal static string PlanOf(long map, int sea) => Known.TryGetValue(map, out var parts) && parts.Length > sea + 1 ? parts[sea + 1] : null;
    }
}
