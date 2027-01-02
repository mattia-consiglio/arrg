using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Arrg.Officina
{
    /// <summary>
    /// Toglie triangoli a un corpo che si muove. A ogni passo unisce due punti vicini, scegliendo la coppia che cambia meno la forma
    /// sommando più pose insieme: così un ginocchio che si piega o una gonna aperta non spariscono perché in una posa sola sembravano piatti.
    /// I punti rimasti sono tutti punti di partenza, quindi le pose già scritte valgono anche per la maglia leggera.
    /// </summary>
    public static class Semplifica
    {
        /// <summary>Le liste di triangoli, una per ogni quantità chiesta, dalla più grande alla più piccola.</summary>
        public static List<int[]> Fai(int[] T, int vertici, Vector3[][] pose, Vector2[] uv, params int[] quanti)
        {
            int K = pose.Length;
            // I vertici che stanno sempre nello stesso posto sono un punto solo, anche se il colore li divide.
            var trova = new Dictionary<(Vector3, Vector3), int>();
            var gruppo = new int[vertici];
            var capo = new List<int>();
            for (var i = 0; i < vertici; i++)
            {
                var chiave = (pose[0][i], pose[K / 2][i]);
                if (!trova.TryGetValue(chiave, out var g)) { trova[chiave] = g = capo.Count; capo.Add(i); }
                gruppo[i] = g;
            }
            var n = capo.Count;
            var P = new Vector3[K][];
            for (var k = 0; k < K; k++) P[k] = capo.Select(i => pose[k][i]).ToArray();

            var t = (int[])T.Clone();
            var vivo = new bool[t.Length / 3];
            var vivi = 0;
            var suoi = new List<int>[n];
            for (var g = 0; g < n; g++) suoi[g] = new List<int>();
            for (var f = 0; f < vivo.Length; f++)
            {
                int a = gruppo[t[f * 3]], b = gruppo[t[f * 3 + 1]], c = gruppo[t[f * 3 + 2]];
                if (a == b || b == c || a == c) continue;
                vivo[f] = true; vivi++;
                suoi[a].Add(f); suoi[b].Add(f); suoi[c].Add(f);
            }

            var Q = new double[n * K * 10];
            void Piano(int g, int k, Vector3 v, float d, double peso)
            {
                var o = (g * K + k) * 10;
                double x = v.x, y = v.y, z = v.z, w = d;
                Q[o] += x * x * peso; Q[o + 1] += x * y * peso; Q[o + 2] += x * z * peso; Q[o + 3] += x * w * peso; Q[o + 4] += y * y * peso;
                Q[o + 5] += y * z * peso; Q[o + 6] += y * w * peso; Q[o + 7] += z * z * peso; Q[o + 8] += z * w * peso; Q[o + 9] += w * w * peso;
            }
            var orli = new Dictionary<(int, int), int>();
            (int, int) Lato(int a, int b) => a < b ? (a, b) : (b, a);
            for (var f = 0; f < vivo.Length; f++)
                if (vivo[f]) for (var c = 0; c < 3; c++) { var l = Lato(gruppo[t[f * 3 + c]], gruppo[t[f * 3 + (c + 1) % 3]]); orli.TryGetValue(l, out var q); orli[l] = q + 1; }
            for (var f = 0; f < vivo.Length; f++)
            {
                if (!vivo[f]) continue;
                for (var k = 0; k < K; k++)
                {
                    int a = gruppo[t[f * 3]], b = gruppo[t[f * 3 + 1]], c = gruppo[t[f * 3 + 2]];
                    var v = Vector3.Cross(P[k][b] - P[k][a], P[k][c] - P[k][a]);
                    var area = v.magnitude;
                    if (area < 1e-10f) continue;
                    v /= area;
                    foreach (var g in new[] { a, b, c }) Piano(g, k, v, -Vector3.Dot(v, P[k][g]), area);
                    // L'orlo di una manica o di una gonna si tiene al suo posto con un piano di traverso.
                    for (var e = 0; e < 3; e++)
                    {
                        int x = gruppo[t[f * 3 + e]], y = gruppo[t[f * 3 + (e + 1) % 3]];
                        if (orli[Lato(x, y)] != 1) continue;
                        var lato = P[k][y] - P[k][x];
                        var di = Vector3.Cross(lato, v).normalized;
                        Piano(x, k, di, -Vector3.Dot(di, P[k][x]), lato.sqrMagnitude * 2);
                        Piano(y, k, di, -Vector3.Dot(di, P[k][x]), lato.sqrMagnitude * 2);
                    }
                }
            }
            double Errore(int u, int v)
            {
                double somma = 0;
                for (var k = 0; k < K; k++)
                {
                    int a = (u * K + k) * 10, b = (v * K + k) * 10;
                    double x = P[k][v].x, y = P[k][v].y, z = P[k][v].z;
                    double C(int i) => Q[a + i] + Q[b + i];
                    somma += Math.Max(0, x * x * C(0) + 2 * x * y * C(1) + 2 * x * z * C(2) + 2 * x * C(3) + y * y * C(4) + 2 * y * z * C(5) + 2 * y * C(6) + z * z * C(7) + 2 * z * C(8) + C(9));
                }
                return somma / K;
            }

            var sostituto = new Dictionary<int, int>();
            var vietato = false;
            /// Per ogni vertice di u, quale vertice di v prende il suo posto; falso se il colore non troverebbe un compagno sullo stesso lembo.
            bool Compagni(int u, int v)
            {
                sostituto.Clear();
                vietato = false;
                foreach (var f in suoi[u])
                {
                    int da = -1, a = -1;
                    for (var c = 0; c < 3; c++) { var i = t[f * 3 + c]; if (gruppo[i] == u) da = i; else if (gruppo[i] == v) a = i; }
                    if (a >= 0 && !sostituto.ContainsKey(da)) sostituto[da] = a;
                }
                var tutti = true;
                foreach (var f in suoi[u])
                    for (var c = 0; c < 3; c++)
                    {
                        var i = t[f * 3 + c];
                        if (gruppo[i] != u || sostituto.ContainsKey(i)) continue;
                        // Un lembo senza compagno: va bene solo se c'è un colore vicino, altrimenti la stoffa si striscerebbe.
                        var meglio = -1; var quanto = 1e9f;
                        foreach (var a in sostituto.Values) { var d = (uv[a] - uv[i]).sqrMagnitude; if (d < quanto) (meglio, quanto) = (a, d); }
                        foreach (var g in suoi[v]) for (var e = 0; e < 3; e++) { var a = t[g * 3 + e]; if (gruppo[a] != v) continue; var d = (uv[a] - uv[i]).sqrMagnitude; if (d < quanto) (meglio, quanto) = (a, d); }
                        // Chi chiama separa le materie diverse mettendole a mille di distanza: quelle non si mescolano mai.
                        if (quanto > 90000) vietato = true;
                        if (quanto > .0001f) tutti = false;
                        if (meglio >= 0) nuovi.Add((i, meglio));
                    }
                foreach (var (i, a) in nuovi) sostituto[i] = a;
                nuovi.Clear();
                return tutti;
            }
            bool Regge(int u, int v)
            {
                // I vicini in comune devono essere solo quelli dei triangoli che spariscono, o la stoffa si incolla su se stessa.
                vicini.Clear(); comuni.Clear();
                var spariscono = 0;
                foreach (var f in suoi[u]) { var suo = false; for (var c = 0; c < 3; c++) { var g = gruppo[t[f * 3 + c]]; if (g == v) suo = true; vicini.Add(g); } if (suo) spariscono++; }
                if (spariscono == 0) return false;
                foreach (var f in suoi[v]) for (var c = 0; c < 3; c++) { var g = gruppo[t[f * 3 + c]]; if (g != u && g != v && vicini.Contains(g)) comuni.Add(g); }
                if (comuni.Count > spariscono) return false;
                foreach (var f in suoi[u])
                {
                    int a = gruppo[t[f * 3]], b = gruppo[t[f * 3 + 1]], c = gruppo[t[f * 3 + 2]];
                    if (a == v || b == v || c == v) continue;
                    for (var k = 0; k < K; k++)
                    {
                        var p = P[k];
                        var prima = Vector3.Cross(p[b] - p[a], p[c] - p[a]);
                        Vector3 x = p[a == u ? v : a], y = p[b == u ? v : b], z = p[c == u ? v : c];
                        var poi = Vector3.Cross(y - x, z - x);
                        if (Vector3.Dot(prima, poi) < .25f * prima.magnitude * poi.magnitude) return false;
                    }
                }
                return true;
            }

            var versione = new int[n];
            var coda = new Coda();
            void Metti(int u, int v)
            {
                var costo = Errore(u, v) + 1e-9 * (P[0][u] - P[0][v]).sqrMagnitude;
                var tutti = Compagni(u, v);
                if (vietato) return;
                if (!tutti) costo = costo * 10 + 1e-6;
                coda.Metti(costo, u, v, versione[u], versione[v]);
            }
            foreach (var l in orli.Keys) { Metti(l.Item1, l.Item2); Metti(l.Item2, l.Item1); }

            var r = new List<int[]>();
            int[] Adesso() { var x = new List<int>(); for (var f = 0; f < vivo.Length; f++) if (vivo[f]) for (var c = 0; c < 3; c++) x.Add(t[f * 3 + c]); return x.ToArray(); }
            foreach (var meta in quanti)
            {
                while (vivi > meta && coda.Togli(out var u, out var v, out var vu, out var vv))
                {
                    if (vu != versione[u] || vv != versione[v] || !Regge(u, v)) continue;
                    Compagni(u, v);
                    if (vietato) continue;
                    foreach (var f in suoi[u])
                    {
                        var suo = false;
                        for (var c = 0; c < 3; c++) if (gruppo[t[f * 3 + c]] == v) suo = true;
                        if (suo) { vivo[f] = false; vivi--; for (var c = 0; c < 3; c++) { var g = gruppo[t[f * 3 + c]]; if (g != u) suoi[g].Remove(f); } }
                        else { for (var c = 0; c < 3; c++) if (gruppo[t[f * 3 + c]] == u) t[f * 3 + c] = sostituto[t[f * 3 + c]]; suoi[v].Add(f); }
                    }
                    suoi[u].Clear();
                    versione[u] = -1;
                    versione[v]++;
                    for (var i = 0; i < K * 10; i++) Q[v * K * 10 + i] += Q[u * K * 10 + i];
                    var attorno = new HashSet<int>();
                    foreach (var f in suoi[v]) for (var c = 0; c < 3; c++) attorno.Add(gruppo[t[f * 3 + c]]);
                    attorno.Remove(v);
                    foreach (var g in attorno) { Metti(v, g); Metti(g, v); }
                }
                r.Add(Adesso());
            }
            return r;
        }
        [ThreadStatic] static List<(int, int)> nuovi_;
        static List<(int, int)> nuovi => nuovi_ ??= new List<(int, int)>();
        [ThreadStatic] static HashSet<int> vicini_, comuni_;
        static HashSet<int> vicini => vicini_ ??= new HashSet<int>();
        static HashSet<int> comuni => comuni_ ??= new HashSet<int>();

        /// <summary>Una coda che dà sempre la coppia che costa meno.</summary>
        sealed class Coda
        {
            readonly List<(double costo, int u, int v, int vu, int vv)> x = new List<(double, int, int, int, int)>();
            public void Metti(double costo, int u, int v, int vu, int vv)
            {
                x.Add((costo, u, v, vu, vv));
                for (var i = x.Count - 1; i > 0;) { var su = (i - 1) / 2; if (x[su].costo <= x[i].costo) break; (x[su], x[i]) = (x[i], x[su]); i = su; }
            }
            public bool Togli(out int u, out int v, out int vu, out int vv)
            {
                u = v = vu = vv = 0;
                if (x.Count == 0) return false;
                (_, u, v, vu, vv) = x[0];
                x[0] = x[x.Count - 1];
                x.RemoveAt(x.Count - 1);
                for (var i = 0; ;)
                {
                    int a = i * 2 + 1, m = i;
                    if (a < x.Count && x[a].costo < x[m].costo) m = a;
                    if (a + 1 < x.Count && x[a + 1].costo < x[m].costo) m = a + 1;
                    if (m == i) return true;
                    (x[m], x[i]) = (x[i], x[m]);
                    i = m;
                }
            }
        }
    }
}
