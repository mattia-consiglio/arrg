using System.Collections.Generic;
using Arrg.Regole;
using UnityEngine;
using Material = UnityEngine.Material;

namespace Arrg.Gioco
{
    /// <summary>Rotte, cerchi e palle di cannone: forme semplici, disegnate a mazzi.</summary>
    public sealed class Segni
    {
        sealed class Mazzo { public Mesh forma; public Material materiale; public readonly List<Matrix4x4> dove = new List<Matrix4x4>(); public readonly List<Vector4> colori = new List<Vector4>(); }
        const int Blocco = 400;
        readonly Mazzo trattini, cerchi, dischi, palle, gittate;
        readonly Mazzo[] tutti;
        readonly MaterialPropertyBlock blocco = new MaterialPropertyBlock();
        readonly Matrix4x4[] pezzo = new Matrix4x4[Blocco];
        readonly Vector4[] tinte = new Vector4[Blocco];
        static readonly int IdColore = Shader.PropertyToID("_Colore");

        public Segni(Catalogo catalogo)
        {
            var sopra = new Material(catalogo.tratto) { renderQueue = 3200 };
            var inLuce = new Material(catalogo.tratto) { renderQueue = 2450 };
            inLuce.SetFloat("_Luce", 1);
            var cubo = Resources.GetBuiltinResource<Mesh>("Cube.fbx");
            var sfera = Resources.GetBuiltinResource<Mesh>("Sphere.fbx");
            trattini = new Mazzo { forma = cubo, materiale = sopra };
            cerchi = new Mazzo { forma = Anello(.94f, 72), materiale = sopra };
            dischi = new Mazzo { forma = Anello(0, 48), materiale = sopra };
            palle = new Mazzo { forma = sfera, materiale = inLuce };
            gittate = new Mazzo { forma = Spicchi(), materiale = sopra };
            tutti = new[] { dischi, cerchi, gittate, trattini, palle };
        }

        static Mesh Anello(float dentro, int lati)
        {
            var v = new Vector3[lati * 2];
            var t = new int[lati * 6];
            for (var i = 0; i < lati; i++)
            {
                var a = i * Mathf.PI * 2 / lati;
                var d = new Vector3(Mathf.Sin(a), 0, Mathf.Cos(a));
                (v[i * 2], v[i * 2 + 1]) = (d * dentro, d);
                int q = i * 2, w = (i + 1) % lati * 2;
                (t[i * 6], t[i * 6 + 1], t[i * 6 + 2], t[i * 6 + 3], t[i * 6 + 4], t[i * 6 + 5]) = (q, q + 1, w + 1, q, w + 1, w);
            }
            var n = new Vector3[v.Length];
            System.Array.Fill(n, Vector3.up);
            return new Mesh { name = "anello", vertices = v, triangles = t, normals = n };
        }

        /// <summary>Il contorno dei due spicchi di mare ai fianchi di una nave, largo 1.</summary>
        static Mesh Spicchi()
        {
            const float mezzo = .005f;
            var v = new List<Vector3>();
            var t = new List<int>();
            void Tratto(Vector3 a, Vector3 b)
            {
                var via = (b - a).normalized;
                var fianco = new Vector3(via.z, 0, -via.x) * mezzo;
                var q = v.Count;
                v.AddRange(new[] { a - fianco, a + fianco, b - fianco, b + fianco });
                t.AddRange(new[] { q, q + 2, q + 1, q + 1, q + 2, q + 3 });
            }
            foreach (var lato in new[] { 1, -1 })
            {
                Vector3 Orlo(int i) { var a = lato * (Mathf.PI / 4 + i / 24f * Mathf.PI / 2); return new Vector3(Mathf.Sin(a), 0, Mathf.Cos(a)); }
                Tratto(Orlo(0) * .3f, Orlo(0));
                for (var i = 0; i < 24; i++) Tratto(Orlo(i), Orlo(i + 1));
                Tratto(Orlo(24), Orlo(24) * .3f);
            }
            var n = new Vector3[v.Count];
            System.Array.Fill(n, Vector3.up);
            return new Mesh { name = "gittata", vertices = v.ToArray(), triangles = t.ToArray(), normals = n };
        }

        static void Metti(Mazzo m, in Matrix4x4 dove, Vector4 colore) { m.dove.Add(dove); m.colori.Add(colore); }
        public void Trattino(Pt p, float grande, Vector4 colore, float y = .15f) => Metti(trattini, Matrix4x4.TRS(Posto.Di(p, y), Quaternion.identity, new Vector3(.5f * grande, .1f, .5f * grande)), colore);
        public void Riga(Vector3 a, Vector3 b, float largo, Vector4 colore) { if (a != b) Metti(trattini, Matrix4x4.TRS((a + b) / 2, Quaternion.LookRotation(b - a), new Vector3(largo, .04f, Vector3.Distance(a, b) + largo * .3f)), colore); }
        public void Cerchio(Pt p, float raggio, Vector4 colore, float y = .2f) => Metti(cerchi, Matrix4x4.TRS(Posto.Di(p, y), Quaternion.identity, new Vector3(raggio, 1, raggio)), colore);
        public void Disco(Pt p, float raggio, Vector4 colore, float y = .14f) => Metti(dischi, Matrix4x4.TRS(Posto.Di(p, y), Quaternion.identity, new Vector3(raggio, 1, raggio)), colore);
        public void Gittata(Pt p, double rotta, float raggio, Vector4 colore) => Metti(gittate, Matrix4x4.TRS(Posto.Di(p, .2f), Posto.Giro(rotta), new Vector3(raggio, 1, raggio)), colore);
        public void Palla(Vector3 dove, float grande, Vector4 colore) => Metti(palle, Matrix4x4.TRS(dove, Quaternion.identity, Vector3.one * grande), colore);

        public void Disegna(UnityEngine.Bounds spazio)
        {
            foreach (var m in tutti)
            {
                for (var da = 0; da < m.dove.Count; da += Blocco)
                {
                    var n = Mathf.Min(Blocco, m.dove.Count - da);
                    m.dove.CopyTo(da, pezzo, 0, n);
                    m.colori.CopyTo(da, tinte, 0, n);
                    blocco.SetVectorArray(IdColore, tinte);
                    Graphics.RenderMeshInstanced(new RenderParams(m.materiale) { worldBounds = spazio, matProps = blocco }, m.forma, 0, pezzo, n);
                }
                m.dove.Clear();
                m.colori.Clear();
            }
        }
    }
}
