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
        readonly Mazzo trattini, cerchi, dischi, palle;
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
            tutti = new[] { dischi, cerchi, trattini, palle };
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

        static void Metti(Mazzo m, in Matrix4x4 dove, Vector4 colore) { m.dove.Add(dove); m.colori.Add(colore); }
        public void Trattino(Pt p, float grande, Vector4 colore, float y = .15f) => Metti(trattini, Matrix4x4.TRS(Posto.Di(p, y), Quaternion.identity, new Vector3(.5f * grande, .1f, .5f * grande)), colore);
        public void Cerchio(Pt p, float raggio, Vector4 colore, float y = .2f) => Metti(cerchi, Matrix4x4.TRS(Posto.Di(p, y), Quaternion.identity, new Vector3(raggio, 1, raggio)), colore);
        public void Disco(Pt p, float raggio, Vector4 colore, float y = .14f) => Metti(dischi, Matrix4x4.TRS(Posto.Di(p, y), Quaternion.identity, new Vector3(raggio, 1, raggio)), colore);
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
