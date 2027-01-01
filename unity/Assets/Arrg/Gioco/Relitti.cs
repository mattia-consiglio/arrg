using System.Collections.Generic;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>I barili di uno stesso affondamento, visti come una cosa sola: un cerchio sull'acqua e un solo conto alla rovescia.</summary>
    public struct Relitto
    {
        public int id;
        public Pt dove;
        public float raggio;
        /// <summary>Secondi prima che il primo vada a fondo.</summary>
        public double resta;
        /// <summary>Le ha perse il giocatore.</summary>
        public bool mio;

        const double Vicini = 15;

        public static void Trova(List<Barrel> barili, List<Relitto> in_)
        {
            in_.Clear();
            foreach (var b in barili)
            {
                // Quelli che arrivano da soli sono già quasi a bordo.
                if (b.drawn) continue;
                var quale = in_.FindIndex(r => r.mio == b.own && M.Distance(r.dove, b.At) < Vicini && System.Math.Abs(r.resta - b.life) < 30);
                if (quale < 0) { in_.Add(new Relitto { id = b.id, dove = b.At, raggio = 2.6f, resta = b.life, mio = b.own }); continue; }
                var g = in_[quale];
                // Il cerchio più piccolo che tiene dentro quello di prima e il barile nuovo.
                var lontano = (float)M.Distance(g.dove, b.At) + 2.6f;
                if (lontano > g.raggio)
                {
                    var nuovo = (g.raggio + lontano) / 2;
                    var passo = (nuovo - g.raggio) / Mathf.Max(.01f, lontano - 2.6f);
                    g.dove = new Pt(g.dove.x + (b.x - g.dove.x) * passo, g.dove.z + (b.z - g.dove.z) * passo);
                    g.raggio = nuovo;
                }
                g.resta = System.Math.Min(g.resta, b.life);
                in_[quale] = g;
            }
        }
    }
}
