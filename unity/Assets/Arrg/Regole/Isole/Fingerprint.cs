using System;
using System.Text;

namespace Arrg.Regole.Isole
{
    /// <summary>
    /// Un riassunto di un mondo, per confrontare due apparecchi: se le righe sono uguali le isole sono le stesse, al centimetro.
    /// Le ultime righe dicono anche se un'isola vissuta per un giorno resta senza difetti.
    /// </summary>
    public static class Fingerprint
    {
        public static string Of(long map, int seas, double seconds)
        {
            var text = new StringBuilder();
            for (var n = 1; n <= seas; n++)
            {
                var shore = Shore.Found(n, map, true, null, null, Island.NewestRules);
                foreach (var island in shore.islands)
                {
                    var land = new Land(island, shore.ports);
                    ulong sum = 14695981039346656037;
                    void Add(double v) { unchecked { sum = (sum ^ (ulong)(long)Math.Round(v * 100)) * 1099511628211; } }
                    foreach (var p in land.props)
                    {
                        foreach (var c in p.model ?? "") Add(c);
                        Add(p.x); Add(p.y); Add(p.z); Add(p.yaw);
                    }
                    var flaws = Inspector.Look(land);
                    if (seconds > 0) flaws.AddRange(Inspector.Live(land, seconds));
                    text.Append($"{map} mare {n} isola {island.id}: {land.props.Count} cose, {sum:x16}, difetti {flaws.Count}\n");
                    // Le misure intere: due numeri a cavallo dell'arrotondamento danno somme diverse anche se la cosa è allo stesso posto.
                    foreach (var p in land.props) text.Append(FormattableString.Invariant($"  : {p.model} {p.x:0.0000} {p.y:0.0000} {p.z:0.0000} {p.yaw:0.0000}\n"));
                    foreach (var f in flaws) text.Append("  " + f.text + "\n");
                }
            }
            return text.ToString();
        }
    }
}
