using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le mura tra un mare e l'altro, con tre varchi per lato: lo sbarramento cala quando si apre il mare che c'è oltre.</summary>
    public sealed class Mura
    {
        /// <summary>Il muro comincia dietro i torrioni del varco. Quattro tratti arrivano all'angolo, o a metà strada verso il varco vicino.</summary>
        const double Torrione = Chart.Gate + 5, Tratto = (Chart.GateGap / 2 - Torrione) / Tratti;
        const int Tratti = 4;
        /// <summary>Secondi che ci mette lo sbarramento a calare, e di quanto.</summary>
        const float Cala = 7, Fondo = 9;

        sealed class Lato { public int da, a; public Pt[] varchi; public double yaw, dx, dz; public bool aperto; public float calato; }

        readonly Arrg.Regole.Game gioco;
        readonly Effetti effetti;
        readonly Modello[] muri;
        readonly Modello angolo, varco, chiuso;
        readonly Dictionary<(int, int), Lato> lati = new Dictionary<(int, int), Lato>();
        readonly HashSet<(int, int)> angoli = new HashSet<(int, int)>();
        readonly List<(Modello modello, Matrix4x4 dove, Pt qui)> cose = new List<(Modello, Matrix4x4, Pt)>();
        public readonly List<(Vector3 posto, Vector3 verso, float area)> luci = new List<(Vector3, Vector3, float)>();
        /// <summary>I bracieri dei torrioni, accesi tutta la notte.</summary>
        public readonly List<Fuoco> fuochi = new List<Fuoco>();
        int mari;

        public Mura(Arrg.Regole.Game gioco, Catalogo c, Effetti effetti)
        {
            (this.gioco, this.effetti) = (gioco, effetti);
            muri = new[] { c.Cerca("mare/muro1"), c.Cerca("mare/muro2") };
            (angolo, varco, chiuso) = (c.Cerca("mare/muro_angolo1"), c.Cerca("mare/varco1"), c.Cerca("mare/varco_chiuso1"));
        }

        bool Uniti(int a, int b) => gioco.shores.Any(s => s.sea.info.number == a) && gioco.shores.Any(s => s.sea.info.number == b);

        void Alza()
        {
            foreach (var costa in gioco.shores.Skip(mari).ToList())
            {
                mari++;
                var numero = costa.sea.info.number;
                var o = Chart.OriginOf(numero);
                foreach (var s in Chart.SidesOf(numero))
                {
                    var qui = new Pt(o.x + s.dx * Chart.Pitch / 2, o.z + s.dz * Chart.Pitch / 2);
                    var chiave = (M.RoundInt(qui.x), M.RoundInt(qui.z));
                    if (lati.ContainsKey(chiave)) continue;
                    // Lungo il lato: x se il muro è a nord o a sud, z se è a est o a ovest.
                    double dx = s.dx != 0 ? 0 : 1, dz = 1 - dx;
                    Pt Lungo(double t) => new Pt(qui.x + dx * t, qui.z + dz * t);
                    var l = new Lato { da = numero, a = s.beyond, dx = dx, dz = dz, yaw = Math.Atan2(-dz, dx), varchi = Chart.Gates.Select(Lungo).ToArray() };
                    l.aperto = Uniti(l.da, l.a);
                    l.calato = l.aperto ? 1 : 0;
                    lati[chiave] = l;
                    foreach (var g in Chart.Gates)
                        foreach (var verso in new[] { -1, 1 })
                        {
                            for (var k = 0; k < Tratti; k++)
                            {
                                var caso = Math.Abs(M.RoundInt(g * 3 + qui.x + qui.z * 7) + k * 5 + verso);
                                Metti(muri[k % 2], Lungo(g + verso * (Torrione + (k + .5) * Tratto)), l.yaw + (caso % 3 == 0 ? Math.PI : 0));
                            }
                            foreach (var k in new[] { 2, 4 })
                            {
                                var p = Lungo(g + verso * (Torrione + k * Tratto));
                                // A metà strada tra due varchi, e dove si incontrano quattro muri, la torre è una sola.
                                if (angoli.Add((M.RoundInt(p.x), M.RoundInt(p.z)))) Metti(angolo, p, 0);
                            }
                            // Il passaggio sta verso il centro del varco: il torrione dall'altra parte è girato, non specchiato.
                            Metti(varco, Lungo(g + verso * Torrione), l.yaw + (verso > 0 ? Math.PI : 0));
                        }
                }
            }
        }

        /// <summary>Per le prove: lo sbarramento c'è, e dove sta.</summary>
        public string Prova(Pt qui) { var l = lati.Values.OrderBy(x => x.varchi.Min(v => M.Distance(v, qui))).First(); return $"sbarramento {(chiuso == null ? "senza modello" : chiuso.misura.ToString())}, tra {l.da} e {l.a}, aperto {l.aperto}, calato {l.calato}, a {l.varchi.Min(v => M.Distance(v, qui)):0} m"; }

        void Metti(Modello m, Pt p, double yaw)
        {
            if (m == null) return;
            var dove = Matrix4x4.TRS(Posto.Di(p), Posto.Giro(yaw), Vector3.one);
            cose.Add((m, dove, p));
            foreach (var l in m.luci) luci.Add((dove.MultiplyPoint3x4(l.posto), dove.MultiplyVector(l.verso), l.area));
            foreach (var f in m.fuochi) fuochi.Add(new Fuoco { posto = dove.MultiplyPoint3x4(f.posto), largo = f.largo, alto = f.alto });
        }

        public void Disegna(float dt, Vista vista, Folla folla, Plane[] piani)
        {
            if (mari < gioco.shores.Count) Alza();
            foreach (var (m, dove, p) in cose)
            {
                if (folla.Sparito(m) || !GeometryUtility.TestPlanesAABB(piani, new UnityEngine.Bounds(Posto.Di(p, 8), new Vector3(46, 30, 46)))) continue;
                folla.Aggiungi(m, dove);
            }
            foreach (var l in lati.Values)
            {
                if (!l.aperto && Uniti(l.da, l.a)) l.aperto = true;
                if (l.calato >= 1) continue;
                if (l.aperto) l.calato = Mathf.Min(1, l.calato + dt / Cala);
                foreach (var v in l.varchi)
                {
                    if (!vista.Inquadra(v) && vista.Mappa < .5f && M.Distance(v, vista.centro) > vista.Campo * 2) continue;
                    if (chiuso != null) folla.Aggiungi(chiuso, Matrix4x4.TRS(Posto.Di(v, -Fondo * l.calato * l.calato), Posto.Giro(l.yaw), Vector3.one));
                    // Mentre cala, l'acqua ribolle tutto lungo il varco.
                    if (!l.aperto || vista.Mappa > .5f || UnityEngine.Random.value > dt * 30) continue;
                    var t = (UnityEngine.Random.value * 2 - 1) * Chart.Gate;
                    effetti.Tonfo((float)(v.x + l.dx * t), (float)(v.z + l.dz * t));
                }
            }
        }
    }
}
