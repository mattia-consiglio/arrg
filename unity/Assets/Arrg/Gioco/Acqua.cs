using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Arrg.Regole;
using UnityEngine;
using Material = UnityEngine.Material;
using UnityEngine.Rendering;
using Bounds = UnityEngine.Bounds;

namespace Arrg.Gioco
{
    /// <summary>Scie, onde attorno agli scafi e colpi sull'acqua.</summary>
    public sealed class Acqua
    {
        const float Passo = .7f, Vita = 7, Apre = .34f, VitaSchizzo = 2.6f;
        const int MaxPunti = 24000, MaxScafi = 64, MaxFerme = 8;

        /// <summary>Un punto dove la nave è passata, con la direzione di allora.</summary>
        struct Segno { public float x, z, sin, cos, veloce, ora, visibile, strada, svolta; }
        sealed class Scia { public float lungo, largo; public readonly List<Segno> segni = new List<Segno>(); }
        [StructLayout(LayoutKind.Sequential)] struct Punto { public Vector3 p; public Vector4 scia, corso; }

        readonly Material scie, scafi, schizzi, spruzziNavi, spruzziCosta, colonna;
        readonly Dictionary<int, Scia> tutte = new Dictionary<int, Scia>();
        readonly Mesh nastro, griglia, quadretti;
        readonly Punto[] punti = new Punto[MaxPunti];
        readonly ushort[] indici = new ushort[MaxPunti * 5];
        readonly Vector4[] dove = new Vector4[MaxScafi], scafo = new Vector4[MaxScafi], colpiDove = new Vector4[32], rive = new Vector4[MaxScafi], ferma = new Vector4[MaxFerme], fermaScafo = new Vector4[MaxFerme];
        readonly Matrix4x4[] ferme = Enumerable.Repeat(Matrix4x4.identity, MaxScafi).ToArray();
        readonly List<(Pt p, float nato, float forza)> colpi = new List<(Pt, float, float)>();
        readonly MaterialPropertyBlock blocco = new MaterialPropertyBlock();
        int np, ni, scafiOra;
        float ora;

        public Acqua(Catalogo c)
        {
            (scie, scafi, schizzi) = (c.scie, c.scafi, c.schizzi);
            (spruzziNavi, spruzziCosta) = (new Material(c.spruzzi), new Material(c.spruzzi));
            spruzziCosta.SetFloat("_Costa", 1);
            colonna = c.colonna;
            coste = new GraphicsBuffer(GraphicsBuffer.Target.Structured, MaxCoste, 16);
            nastro = new Mesh { name = "scie", indexFormat = IndexFormat.UInt16 };
            nastro.MarkDynamic();
            nastro.SetVertexBufferParams(MaxPunti, new VertexAttributeDescriptor(VertexAttribute.Position), new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float32, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord1, VertexAttributeFormat.Float32, 4));
            nastro.SetIndexBufferParams(indici.Length, IndexFormat.UInt16);
            griglia = Griglia(30, 56);
            quadretti = Griglia(24, 24);
            Shader.SetGlobalTexture("_Bolle", bolle ? bolle : bolle = Bolle());
        }

        static Mesh Griglia(int nx, int nz)
        {
            var v = new List<Vector3>();
            var t = new List<int>();
            for (var j = 0; j <= nz; j++) for (var i = 0; i <= nx; i++) v.Add(new Vector3(i * 2f / nx - 1, 0, j * 2f / nz - 1));
            for (var j = 0; j < nz; j++) for (var i = 0; i < nx; i++) { var a = j * (nx + 1) + i; t.AddRange(new[] { a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1 }); }
            var m = new Mesh { name = "griglia" };
            m.SetVertices(v);
            m.SetTriangles(t, 0);
            return m;
        }

        public void Comincia(float ora) { this.ora = ora; scafiOra = quanteFerme = 0; }

        /// <summary>L'acqua che si muove attorno a uno scafo.</summary>
        public void Scafo(Pt p, double rotta, float lungo, float largo, float veloce, float fase, float visibile, float corsa = 0)
        {
            if (scafiOra >= MaxScafi || visibile <= .01f) return;
            corse[scafiOra] = corsa;
            rive[scafiOra] = ricca ? Riva((float)p.x, (float)p.z, lungo) : Vector4.zero;
            // Quando la prua arriva tra i frangenti li spacca: più spruzzi di quanti ne farebbe a quella velocità in mare aperto.
            if (rive[scafiOra].w > 0) corse[scafiOra] += 4.5f * Mathf.Clamp01(corsa / 1.5f) * Mathf.Clamp01((lungo * .5f + 9 - rive[scafiOra].z) / 5);
            if (rive[scafiOra].w > 0 && quanteFerme < MaxFerme) { ferma[quanteFerme] = new Vector4((float)p.x, (float)p.z, (float)rotta, 1); fermaScafo[quanteFerme++] = new Vector4(lungo, largo, 0, 0); }
            dove[scafiOra] = new Vector4((float)p.x, (float)p.z, (float)rotta, visibile);
            scafo[scafiOra++] = new Vector4(lungo, largo, Mathf.Clamp01(veloce), fase);
        }

        /// <summary>Segna dove si trova una nave in questo momento.</summary>
        public void Segui(int id, Pt p, double rotta, float veloce, float lungo, float largo, float visibile)
        {
            if (!tutte.TryGetValue(id, out var scia)) tutte[id] = scia = new Scia();
            (scia.lungo, scia.largo) = (lungo, largo);
            var s = scia.segni;
            float x = (float)p.x, z = (float)p.z;
            float Via(Segno q) => Mathf.Sqrt((q.x - x) * (q.x - x) + (q.z - z) * (q.z - z));
            // Dopo una sconfitta la nave ricompare altrove: la scia non la insegue.
            if (s.Count > 0 && Via(s[s.Count - 1]) > 6) s.Clear();
            var ha = s.Count > 0;
            var prima = s.Count > 1 ? s[s.Count - 2] : ha ? s[0] : default;
            var fatta = ha ? Via(prima) : 0;
            float sin = Mathf.Sin((float)rotta), cos = Mathf.Cos((float)rotta);
            var segno = new Segno { x = x, z = z, sin = sin, cos = cos, veloce = veloce, ora = ora, visibile = visibile, strada = prima.strada + fatta, svolta = ha && fatta > .2f ? (sin * prima.cos - cos * prima.sin) / fatta : ha ? s[s.Count - 1].svolta : 0 };
            // L'ultimo punto accompagna la nave, e si ferma quando è abbastanza lontano dal precedente.
            if (s.Count > 1 && Via(s[s.Count - 2]) < Passo) s[s.Count - 1] = segno;
            else s.Add(segno);
        }

        public void Colpo(Pt p, float forza) { if (colpi.Count >= 32) colpi.RemoveAt(0); colpi.Add((p, ora, forza)); }

        static readonly float[] Lunghe = { -1, -.5f, 0, .5f, 1 }, Mosse = { -1, 0, 1 }, Creste = { -1, 1 };

        /// <summary>tipo: 2 onde lunghe, 0 acqua rimescolata, 1 e -1 le due onde di prua.</summary>
        void Nastro(Scia scia, int tipo, float[] tagli, float svanisce)
        {
            var s = scia.segni;
            if (np + s.Count * tagli.Length > MaxPunti) return;
            var lato = tipo == 2 ? 0 : tipo;
            var avanti = lato != 0 ? scia.lungo * .4f : tipo == 0 ? -scia.lungo * .47f : scia.lungo * .1f;
            var adesso = s[s.Count - 1].strada;
            for (var i = 0; i < s.Count; i++)
            {
                var q = s[i];
                float eta = ora - q.ora, aperta = scia.largo * .75f + eta * q.veloce * Apre;
                float Posto(float verso) => q.svolta * verso > .01f ? Mathf.Min(aperta, .8f / Mathf.Abs(q.svolta)) : aperta;
                float mezza = lato != 0 ? .42f + scia.largo * .12f + eta * .17f : scia.largo * .72f + eta * .2f, px = q.x + q.sin * avanti, pz = q.z + q.cos * avanti, forza = Mathf.Clamp01((q.veloce - 1) / 6), onda = Mathf.Max(.9f, q.veloce * q.veloce * .062f);
                foreach (var a in tagli)
                {
                    var fuori = tipo == 2 ? a * Posto(a < 0 ? -1 : 1) : lato * (lato != 0 ? Posto(lato) : 0) + a * mezza;
                    var stretta = lato != 0 && Posto(lato) < aperta ? .35f : 1;
                    punti[np++] = new Punto { p = new Vector3(px + q.cos * fuori, 0, pz - q.sin * fuori), corso = new Vector4(q.visibile * svanisce, adesso - q.strada, onda, tipo == 2 ? aperta : mezza), scia = new Vector4(a, eta / Vita, forza * stretta, tipo == 2 ? 2 : lato != 0 ? 1 : 0) };
                }
                if (i == 0) continue;
                var n = tagli.Length;
                for (var k = 0; k < n - 1; k++)
                {
                    var v = np - n * 2 + k;
                    indici[ni++] = (ushort)v; indici[ni++] = (ushort)(v + 1); indici[ni++] = (ushort)(v + n); indici[ni++] = (ushort)(v + 1); indici[ni++] = (ushort)(v + n + 1); indici[ni++] = (ushort)(v + n);
                }
            }
        }

        public void Disegna(Bounds spazio, float svanisce)
        {
            np = ni = 0;
            foreach (var id in tutte.Keys.ToArray())
            {
                var t = tutte[id];
                var vecchi = 0;
                while (vecchi < t.segni.Count && ora - t.segni[vecchi].ora > Vita) vecchi++;
                if (vecchi > 0) t.segni.RemoveRange(0, vecchi);
                if (t.segni.Count == 0) { tutte.Remove(id); continue; }
                if (svanisce <= .01f || t.segni.Count < 2) continue;
                Nastro(t, 2, Lunghe, svanisce); Nastro(t, 0, Mosse, svanisce); Nastro(t, -1, Creste, svanisce); Nastro(t, 1, Creste, svanisce);
            }
            const MeshUpdateFlags zitto = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontNotifyMeshUsers;
            if (ni > 0)
            {
                nastro.SetVertexBufferData(punti, 0, 0, np, 0, zitto);
                nastro.SetIndexBufferData(indici, 0, 0, ni, zitto);
                nastro.SetSubMesh(0, new SubMeshDescriptor(0, ni), zitto);
                nastro.bounds = spazio;
                Graphics.RenderMesh(new RenderParams(scie) { worldBounds = spazio }, nastro, 0, Matrix4x4.identity);
            }
            if (scafiOra > 0)
            {
                blocco.Clear();
                blocco.SetVectorArray("_Dove", dove);
                blocco.SetVectorArray("_Scafo", scafo);
                blocco.SetVectorArray("_Costa", rive);
                Graphics.RenderMeshInstanced(new RenderParams(scafi) { worldBounds = spazio, matProps = blocco }, griglia, 0, ferme, scafiOra);
            }
            colpi.RemoveAll(c => ora - c.nato > VitaSchizzo);
            if (colpi.Count == 0 || svanisce <= .01f) return;
            for (var i = 0; i < colpi.Count; i++) colpiDove[i] = new Vector4((float)colpi[i].p.x, (float)colpi[i].p.z, (ora - colpi[i].nato) / VitaSchizzo, colpi[i].forza);
            var altro = new MaterialPropertyBlock();
            altro.SetVectorArray("_Dove", colpiDove);
            Graphics.RenderMeshInstanced(new RenderParams(schizzi) { worldBounds = spazio, matProps = altro }, quadretti, 0, ferme, colpi.Count);
        }

        // --- Il mare della grafica più alta ---

        const int MaxCoste = 1400, GocceNave = 900, GocceCosta = 84, Colonna = 12 * 6 * 6;
        readonly float[] corse = new float[MaxScafi];
        readonly Vector4[] vicine = new Vector4[MaxCoste];
        readonly GraphicsBuffer coste;
        readonly MaterialPropertyBlock bloccoNavi = new MaterialPropertyBlock(), bloccoCosta = new MaterialPropertyBlock();
        int quanteCoste, mariPronti, quanteFerme;
        Pt doveCoste = new Pt(1e9, 0);
        float campoCoste;
        bool ricca, media;
        /// <summary>Con la qualità media restano solo gli spruzzi delle onde contro la costa, e la metà.</summary>
        public bool Media { set { media = value; Shader.SetGlobalFloat("_MareMedio", value ? 1 : 0); } }
        /// <summary>Onde che si rompono, sabbia che si bagna e spruzzi: solo con il mare al massimo.</summary>
        public bool Ricca { get => ricca; set { ricca = value; Shader.SetKeyword(GlobalKeyword.Create("_MARE_RICCO"), value); Shader.SetGlobalFloat("_RocceBagnate", value ? 1 : 0); } }
        public void Libera() => coste.Dispose();

        /// <summary>Da che parte sta il largo e quanto dista la riva, per una nave tra le onde della costa: lì le onde le schiumano contro.</summary>
        Vector4 Riva(float x, float z, float lungo)
        {
            var (meglio, dx, dz) = (1e9f, 0f, 0f);
            for (var i = 0; i < quanteCoste; i++)
            {
                float a = x - vicine[i].x, b = z - vicine[i].y, d = a * a + b * b;
                if (d < meglio) (meglio, dx, dz) = (d, a, b);
            }
            var via = Mathf.Sqrt(meglio);
            return via > 14 + lungo * .5f || via < .5f ? Vector4.zero : new Vector4(dx / via, dz / via, via, 1);
        }

        /// <summary>Gli spruzzi di prua e quelli della costa. Qui si dice solo dove: il resto lo fa la scheda grafica.</summary>
        public void Spruzzi(Bounds spazio, Pt centro, float campo, Mari mari)
        {
            if (!ricca && !media || campo > (ricca ? 170 : 90)) return;
            if (ricca && scafiOra > 0)
            {
                bloccoNavi.SetVectorArray("_Dove", dove);
                bloccoNavi.SetVectorArray("_Scafo", scafo);
                bloccoNavi.SetFloatArray("_Corsa", corse);
                bloccoNavi.SetFloat("_OraNavi", ora);
                bloccoNavi.SetFloat("_Costa", 0);
                bloccoNavi.SetBuffer("_Coste", coste); // non serve alle navi, ma senza la scheda grafica salterebbe tutto
                Graphics.RenderPrimitives(new RenderParams(spruzziNavi) { worldBounds = spazio, matProps = bloccoNavi }, MeshTopology.Triangles, GocceNave * 6, scafiOra);
            }
            var pronti = mari.mari.Count(m => m.pronto);
            if (M.Distance(centro, doveCoste) > 4 || Mathf.Abs(campo - campoCoste) > 4 || pronti != mariPronti)
            {
                (doveCoste, campoCoste, mariPronti, quanteCoste) = (centro, campo, pronti, 0);
                float x = (float)centro.x, z = (float)centro.z, raggio = Mathf.Min(campo * 1.1f + 14, 130);
                foreach (var m in mari.mari)
                    if (m.pronto && m.orlo != null)
                        foreach (var p in m.orlo)
                            if ((p.x - x) * (p.x - x) + (p.y - z) * (p.y - z) < raggio * raggio && quanteCoste < MaxCoste) vicine[quanteCoste++] = p;
                if (quanteCoste > 0) coste.SetData(vicine, 0, 0, quanteCoste);
            }
            if (quanteCoste == 0) return;
            bloccoCosta.SetFloat("_Costa", 1);
            bloccoCosta.SetInt("_QuanteFerme", quanteFerme);
            bloccoCosta.SetVectorArray("_Ferma", ferma);
            bloccoCosta.SetVectorArray("_FermaScafo", fermaScafo);
            bloccoCosta.SetBuffer("_Coste", coste);
            Graphics.RenderPrimitives(new RenderParams(spruzziCosta) { worldBounds = spazio, matProps = bloccoCosta }, MeshTopology.Triangles, GocceCosta * (ricca ? 6 : 3), quanteCoste);
            Graphics.RenderPrimitives(new RenderParams(colonna) { worldBounds = spazio, matProps = bloccoCosta }, MeshTopology.Triangles, Colonna, quanteCoste);
        }

        /// <summary>La schiuma vera è una rete di bolle con i bordi bianchi: rosso la rete larga, verde quella fitta, blu un rumore morbido.</summary>
        static Texture2D bolle; // tenuta qui, o al riavvio di una partita Unity la cancella
        static Texture2D Bolle()
        {
            const int n = 256;
            var caso = new System.Random(7);
            Func<float, float, float> Celle(int k)
            {
                var c = Enumerable.Range(0, k * k).Select(_ => new Vector2((float)caso.NextDouble(), (float)caso.NextDouble())).ToArray();
                int Piega(int v) => (v % k + k) % k;
                return (u, v) =>
                {
                    int i = Mathf.FloorToInt(u * k), j = Mathf.FloorToInt(v * k);
                    float primo = 9, secondo = 9;
                    for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++)
                    {
                        var p = c[Piega(j + b) * k + Piega(i + a)];
                        var d = Mathf.Sqrt((u * k - i - a - p.x) * (u * k - i - a - p.x) + (v * k - j - b - p.y) * (v * k - j - b - p.y));
                        if (d < primo) (primo, secondo) = (d, primo); else if (d < secondo) secondo = d;
                    }
                    return 1 - Mathf.Min(1, secondo - primo);
                };
            }
            Func<float, float, float> Morbido(int k)
            {
                var c = Enumerable.Range(0, k * k).Select(_ => (float)caso.NextDouble()).ToArray();
                return (u, v) =>
                {
                    float x = u * k, y = v * k;
                    int i = (int)x, j = (int)y;
                    float a = Arrg.Gioco.Posto.Liscio(x - i), b = Arrg.Gioco.Posto.Liscio(y - j);
                    float V(int p, int q) => c[q % k * k + p % k];
                    return Mathf.Lerp(Mathf.Lerp(V(i, j), V(i + 1, j), a), Mathf.Lerp(V(i, j + 1), V(i + 1, j + 1), a), b);
                };
            }
            var (larga, fitta, lento, svelto) = (Celle(9), Celle(26), Morbido(5), Morbido(17));
            var dati = new Color32[n * n];
            Parallel.For(0, n, y =>
            {
                for (var x = 0; x < n; x++)
                {
                    float u = (float)x / n, v = (float)y / n, g = Mathf.PI * 2;
                    float bu = (u + .03f * Mathf.Sin(v * g * 2) + .012f * Mathf.Sin(v * g * 7) + 1) % 1, bv = (v + .03f * Mathf.Sin(u * g * 3 + 1) + .012f * Mathf.Sin(u * g * 6) + 1) % 1;
                    dati[y * n + x] = new Color32((byte)(larga(bu, bv) * 255), (byte)(fitta(bu, bv) * 255), (byte)((lento(u, v) * .6f + svelto(u, v) * .4f) * 255), 255);
                }
            });
            var t = new Texture2D(n, n, TextureFormat.RGBA32, true, true) { name = "bolle", wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear };
            t.SetPixels32(dati);
            t.Apply(true, true);
            return t;
        }
    }
}
