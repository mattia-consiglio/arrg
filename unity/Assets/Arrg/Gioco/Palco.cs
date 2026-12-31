using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.Rendering;
using Bounds = UnityEngine.Bounds;
using Material = UnityEngine.Material;

namespace Arrg.Gioco
{
    /// <summary>
    /// Dove si mettono in mostra i modelli: un pezzo di mare fuori dal mondo, con un'isoletta grande quanto serve.
    /// Le poche piante stanno sul bordo e sono così basse da non coprire mai ciò che si guarda.
    /// </summary>
    public sealed class Palco
    {
        const int Lato = 1136, Giri = 34, Spicchi = 96;
        const float Alto = 1.15f, Pendenza = .2f, Fondo = -.55f;
        /// <summary>Lontano da ogni mare del gioco.</summary>
        public static readonly Pt Centro = new Pt(-6000, -6000);

        readonly Catalogo catalogo;
        readonly GameObject piano, oltre;
        readonly Material acqua;
        readonly Texture2D riva, fine;
        readonly Mesh terra = new Mesh { name = "isoletta" };
        readonly List<(Modello modello, Matrix4x4 dove)> piante = new List<(Modello, Matrix4x4)>();
        bool isola;

        public Palco(Catalogo catalogo)
        {
            this.catalogo = catalogo;
            acqua = new Material(catalogo.mare);
            riva = new Texture2D(Lato, Lato, TextureFormat.RGBA32, false, true) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            fine = new Texture2D(Lato, Lato, TextureFormat.RHalf, false, true) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            acqua.SetTexture("_Riva", riva);
            acqua.SetTexture("_RivaFine", fine);
            acqua.SetVector("_Centro", new Vector4((float)Centro.x, (float)Centro.z));
            acqua.SetVector("_Acqua", new Vector4(1, 1, 1));
            acqua.SetVectorArray("_Porti", Enumerable.Repeat(new Vector4(1e6f, 1e6f, 0), Chart.PortsEach).ToArray());
            var h = (float)Chart.Pitch / 2;
            var quadro = new Mesh { name = "mare", vertices = new[] { new Vector3(-h, 0, -h), new Vector3(-h, 0, h), new Vector3(h, 0, h), new Vector3(h, 0, -h) }, triangles = new[] { 0, 1, 2, 0, 2, 3 } };
            quadro.RecalculateBounds();
            GameObject Acqua(float y, float grande)
            {
                var o = new GameObject("palco");
                o.transform.position = Posto.Di(Centro, y);
                o.transform.localScale = new Vector3(grande, 1, grande);
                o.AddComponent<MeshFilter>().sharedMesh = quadro;
                var r = o.AddComponent<MeshRenderer>();
                r.sharedMaterial = acqua;
                r.shadowCastingMode = ShadowCastingMode.Off;
                return o;
            }
            piano = Acqua(0, 1);
            oltre = Acqua(-1.5f, 1.6f);
        }

        public void Libera()
        {
            foreach (var o in new UnityEngine.Object[] { piano, oltre, acqua, riva, fine, terra }) UnityEngine.Object.Destroy(o);
        }

        static bool InMare(string nome) => nome.StartsWith("navi/") || nome.StartsWith("mostri/") || nome.StartsWith("mare/") || nome.StartsWith("terreno/scogli") || nome == "terreno/isoletta1";

        /// <summary>Un bordo un po' irregolare, sempre lo stesso.</summary>
        static float Onda(float a) => 1 + .05f * Mathf.Sin(a * 2 + .7f) + .035f * Mathf.Sin(a * 3 + 2.1f) + .02f * Mathf.Sin(a * 7);

        /// <summary>Prepara il posto per quel modello e dice dove metterlo.</summary>
        public Matrix4x4 Prepara(Modello m)
        {
            piante.Clear();
            isola = !InMare(m.nome);
            var raggio = new Vector2(Mathf.Abs(m.misura.center.x) + m.misura.extents.x, Mathf.Abs(m.misura.center.z) + m.misura.extents.z).magnitude;
            var prato = Mathf.Max(3.2f, raggio * 1.12f + 2);
            if (isola)
            {
                Coste(a => (prato + Alto / Pendenza) * Onda(a), 0);
                Terra(prato);
                Pianta(raggio, prato);
                return Matrix4x4.TRS(Posto.Di(Centro, Alto), Posto.Giro(0), Vector3.one);
            }
            var sagoma = m.nome.StartsWith("terreno/") ? m.Fetta(0) : null;
            Coste(sagoma == null ? null : new Func<float, float>(a =>
            {
                var g = Mathf.Repeat(a / (Mathf.PI * 2) * 32, 32);
                var k = (int)g;
                return Mathf.Lerp(sagoma[k & 31], sagoma[k + 1 & 31], g - k);
            }), 1);
            return Matrix4x4.TRS(Posto.Di(Centro, -Navi.Sotto(m)), Posto.Giro(0), Vector3.one);
        }

        /// <summary>Quanto dista la riva da ogni punto del mare, per le onde e la schiuma. Senza bordo è mare aperto.</summary>
        void Coste(Func<float, float> bordo, float scoglio)
        {
            var dati = new byte[Lato * Lato * 4];
            var metri = new ushort[Lato * Lato];
            var lontano = Mathf.FloatToHalf(99);
            byte Byte(double v) => (byte)Math.Max(0, Math.Min(255, v));
            Parallel.For(0, Lato, j =>
            {
                for (var i = 0; i < Lato; i++)
                {
                    var k = j * Lato + i;
                    float x = (float)(((i + .5) / Lato - .5) * Chart.Pitch), z = (float)(((j + .5) / Lato - .5) * Chart.Pitch), r = Mathf.Sqrt(x * x + z * z);
                    var via = bordo == null ? 99 : r - bordo(Mathf.Atan2(x, z));
                    dati[k * 4] = Byte(via * 10 + 40);
                    // Il fondale scende in fretta, così l'isoletta sta in mezzo al blu.
                    dati[k * 4 + 1] = Byte(bordo == null ? 255 : via * 6);
                    dati[k * 4 + 2] = (byte)(via < 12 ? scoglio * 255 : 0);
                    dati[k * 4 + 3] = 255;
                    metri[k] = via > 98 ? lontano : Mathf.FloatToHalf(via);
                }
            });
            riva.SetPixelData(dati, 0);
            riva.Apply(false, false);
            fine.SetPixelData(metri, 0);
            fine.Apply(false, false);
        }

        /// <summary>L'altezza a `via` metri dalla riva, verso l'interno.</summary>
        static float Quota(float dentro)
        {
            var y = dentro * Pendenza;
            // Il gradino tra spiaggia e prato è smussato.
            return y < Alto - .25f ? Mathf.Max(Fondo, y) : Alto - .25f * Mathf.Exp(-(y - Alto + .25f) / .25f);
        }

        void Terra(float prato)
        {
            var riva = prato + Alto / Pendenza;
            var fuori = riva - Fondo / Pendenza;
            var punti = new Isola.Punto[Giri * Spicchi + 1];
            var posti = new Vector3[punti.Length];
            for (var g = 0; g < Giri; g++)
                for (var s = 0; s < Spicchi; s++)
                {
                    var a = s * Mathf.PI * 2 / Spicchi;
                    var parte = Mathf.Pow((g + 1f) / Giri, .8f);
                    float r = fuori * parte * Onda(a), dentro = riva * Onda(a) - r;
                    var qui = new Pt(Centro.x + Mathf.Sin(a) * r, Centro.z + Mathf.Cos(a) * r);
                    posti[g * Spicchi + s] = Posto.Di(qui, Quota(dentro));
                }
            posti[punti.Length - 1] = Posto.Di(Centro, Quota(riva));
            var indici = new List<int>();
            for (var s = 0; s < Spicchi; s++)
            {
                var t = (s + 1) % Spicchi;
                indici.AddRange(new[] { punti.Length - 1, t, s });
                for (var g = 0; g + 1 < Giri; g++)
                {
                    int a = g * Spicchi + s, b = g * Spicchi + t, c = a + Spicchi, d = b + Spicchi;
                    indici.AddRange(new[] { a, b, c, b, d, c });
                }
            }
            // Il verso dei triangoli dipende da come il gioco gira gli assi: si controlla sul primo.
            if (Vector3.Cross(posti[indici[1]] - posti[indici[0]], posti[indici[2]] - posti[indici[0]]).y < 0)
                for (var k = 0; k < indici.Count; k += 3) (indici[k + 1], indici[k + 2]) = (indici[k + 2], indici[k + 1]);
            terra.Clear();
            terra.SetVertices(posti);
            terra.SetTriangles(indici, 0);
            terra.RecalculateNormals();
            var versi = terra.normals;
            for (var k = 0; k < punti.Length; k++)
            {
                float y = posti[k].y, dentro = riva - new Vector2(posti[k].x - Posto.Di(Centro).x, posti[k].z - Posto.Di(Centro).z).magnitude;
                var sabbia = 1 - Mathf.SmoothStep(0, 1, Mathf.InverseLerp(Alto - .2f, Alto - .03f, y));
                var chiazza = Mathf.PerlinNoise(posti[k].x * .13f + 900, posti[k].z * .13f + 900);
                punti[k] = new Isola.Punto
                {
                    p = posti[k], n = Verso(versi[k]), pesi = new Color(sabbia, 0, 0, 1),
                    prato = Color.Lerp(new Color(.40f, .53f, .24f), new Color(.50f, .62f, .28f), chiazza).linear,
                };
            }
            terra.Clear();
            terra.SetVertexBufferParams(punti.Length, Isola.Forma);
            terra.SetVertexBufferData(punti, 0, 0, punti.Length);
            terra.SetIndexBufferParams(indici.Count, IndexFormat.UInt16);
            terra.SetIndexBufferData(indici.Select(i => (ushort)i).ToArray(), 0, 0, indici.Count);
            terra.subMeshCount = 1;
            terra.SetSubMesh(0, new SubMeshDescriptor(0, indici.Count));
            terra.RecalculateBounds();
        }

        static uint Verso(Vector3 n)
        {
            uint B(float v) => (byte)(sbyte)Mathf.RoundToInt(Mathf.Clamp(v, -1, 1) * 127);
            return B(n.x) | B(n.y) << 8 | B(n.z) << 16;
        }

        static readonly string[] Basse = { "natura/ciuffo1", "natura/ciuffo2", "natura/ciuffo3", "natura/ciuffo4", "natura/ciuffo5", "natura/cespuglio1", "terreno/masso1" };
        /// <summary>Qualche pianta sul bordo, abbastanza bassa da lasciar vedere tutto il modello anche guardandolo quasi da terra.</summary>
        void Pianta(float raggio, float prato)
        {
            var caso = new System.Random(7);
            var quante = Mathf.RoundToInt(Mathf.Clamp(prato * 2.2f, 7, 34));
            for (var k = 0; k < quante; k++)
            {
                var m = catalogo.Cerca(Basse[caso.Next(Basse.Length)]);
                if (!m) continue;
                float a = (k + (float)caso.NextDouble() * .8f) * Mathf.PI * 2 / quante, r = prato * Onda(a) * (.93f + (float)caso.NextDouble() * .07f), spazio = r - raggio - m.misura.extents.x;
                var scala = Mathf.Min(.9f, Mathf.Max(0, spazio) * .22f / Mathf.Max(.1f, m.misura.size.y));
                if (scala < .25f) continue;
                piante.Add((m, Matrix4x4.TRS(Posto.Di(new Pt(Centro.x + Mathf.Sin(a) * r, Centro.z + Mathf.Cos(a) * r), Alto - .02f), Posto.Giro(caso.NextDouble() * 6.28), Vector3.one * scala)));
            }
        }

        public void Disegna(Folla folla)
        {
            if (!isola) return;
            Graphics.RenderMesh(new RenderParams(catalogo.terreno) { receiveShadows = true, shadowCastingMode = ShadowCastingMode.On, worldBounds = terra.bounds }, terra, 0, Matrix4x4.identity);
            // Le piante attorno si vedono sempre bene: non sono loro che si stanno guardando.
            var forza = folla.forza;
            folla.forza = 0;
            foreach (var (m, dove) in piante) folla.Aggiungi(m, dove);
            folla.forza = forza;
        }
    }
}
