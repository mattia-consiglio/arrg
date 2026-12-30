using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Arrg.Gioco;
using Arrg.Regole;
using UnityEditor;
using UnityEditor.AssetImporters;
using UnityEngine;
using UnityEngine.Rendering;
using Bounds = UnityEngine.Bounds;

namespace Arrg.Officina
{
    /// <summary>
    /// Legge le persone di Blender nello stesso file che usa il browser: una maglia, e dove sta ogni suo punto in ogni posa.
    /// I due livelli da lontano li ricava Unity togliendo triangoli, così le pose valgono per tutti e tre.
    /// </summary>
    [ScriptedImporter(4, "persona")]
    public sealed class PersonaImporter : ScriptedImporter
    {
        const int Largo = 2048;

        public override void OnImportAsset(AssetImportContext ctx)
        {
            var dati = File.ReadAllBytes(ctx.assetPath);
            var strato = BitConverter.ToInt32(dati, 0);
            var lungo = BitConverter.ToInt32(dati, 4);
            var testa = Json.Parse(Encoding.UTF8.GetString(dati, 8, lungo));
            var qui = 8 + lungo;
            int punti = testa["punti"].Int(), vertici = testa["vertici"].Int(), indici = testa["indici"].Int(), pose = testa["pose"].Int();
            ushort[] Corti(int quanti) { var r = new ushort[quanti]; Buffer.BlockCopy(dati, qui, r, 0, quanti * 2); qui += quanti * 2; return r; }
            var punto = Corti(vertici);
            var uv = Corti(vertici * 2);
            var lista = Corti(indici);
            var posti = Corti(pose * punti * 3);
            var versi = new sbyte[pose * punti * 3];
            Buffer.BlockCopy(dati, qui, versi, 0, versi.Length);
            qui += versi.Length;
            var acceso = new byte[vertici];
            if (!testa["luce"].IsNull) Buffer.BlockCopy(dati, qui, acceso, 0, vertici);
            // Nel file è 0 o 1. Il ferro rovente brilla sempre, il vetro della lanterna solo quando fa buio.
            var brilla = Path.GetFileNameWithoutExtension(ctx.assetPath) == "lanternaio" ? (byte)110 : (byte)255;
            for (var i = 0; i < vertici; i++) if (acceso[i] > 0) acceso[i] = brilla;
            Vector3 Tre(Json j) => new Vector3((float)j.Items[0].Number(), (float)j.Items[1].Number(), (float)j.Items[2].Number());
            Vector3 basso = Tre(testa["lo"]), alto = Tre(testa["hi"]), ampio = alto - basso;

            var m = ScriptableObject.CreateInstance<Modello>();
            m.name = Path.GetFileNameWithoutExtension(ctx.assetPath);
            m.nome = "persone/" + m.name;
            // La x cambia segno: si parte dall'altro capo e si torna indietro.
            m.basso = new Vector3(-basso.x, basso.y, basso.z);
            m.ampio = new Vector3(-ampio.x, ampio.y, ampio.z);
            m.gira = true;
            m.quante = pose + 1;
            m.secondi = (float)testa["durata"].Number();
            m.righe = (punti + Largo - 1) / Largo;

            var tutto = new ushort[Largo * m.righe * pose * 4];
            for (var k = 0; k < pose; k++)
                for (var i = 0; i < punti; i++)
                {
                    int da = (k * punti + i) * 3, a = (k * m.righe * Largo + i) * 4;
                    for (var c = 0; c < 3; c++) tutto[a + c] = posti[da + c];
                    tutto[a + 3] = Ottaedro(new Vector3(-versi[da], versi[da + 1], versi[da + 2]));
                }
            // Otto byte per punto, in due colori: ogni telefono legge questo formato, non tutti quelli a 16 bit.
            var t = new Texture2D(Largo * 2, m.righe * pose, TextureFormat.RGBA32, false, true) { name = m.name + "_pose", filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
            t.SetPixelData(tutto, 0);
            t.Apply(false, true);
            ctx.AddObjectToAsset("pose", t);
            m.pose = t;

            Vector3 Posto(int posa, int p) { var da = (posa * punti + p) * 3; return new Vector3(-(basso.x + posti[da] / 65535f * ampio.x), basso.y + posti[da + 1] / 65535f * ampio.y, basso.z + posti[da + 2] / 65535f * ampio.z); }
            var P = Enumerable.Range(0, vertici).Select(i => Posto(0, punto[i])).ToArray();
            var N = Enumerable.Range(0, vertici).Select(i => { var da = punto[i] * 3; return new Vector3(-versi[da], versi[da + 1], versi[da + 2]).normalized; }).ToArray();
            var U = Enumerable.Range(0, vertici).Select(i => new Vector2(uv[i * 2] / 65535f, uv[i * 2 + 1] / 65535f)).ToArray();
            var T = new int[indici];
            for (var i = 0; i < indici; i += 3) { T[i] = lista[i]; T[i + 1] = lista[i + 2]; T[i + 2] = lista[i + 1]; }

            var prova = new Mesh();
            prova.SetVertices(P); prova.SetNormals(N); prova.SetUVs(0, U); prova.SetTriangles(T, 0);
            MeshLodUtility.GenerateMeshLods(prova, 6);
            var gradi = new List<int[]>();
            for (var k = 0; k < prova.lodCount; k++) gradi.Add(Indici(prova, k));
            DestroyImmediate(prova);
            int[] Vicino(float quanto) => gradi.OrderBy(g => Mathf.Abs(g.Length / (float)indici - quanto)).First();

            var spazio = new Bounds(m.basso + m.ampio / 2, new Vector3(ampio.x, ampio.y, ampio.z));
            m.livelli = new[] { T, Vicino(.28f), Vicino(.08f) }.Select((triangoli, livello) =>
            {
                // Ogni livello tiene solo i punti che usa.
                var nuovo = new Dictionary<int, int>();
                var tenuti = new List<int>();
                var suoi = triangoli.Select(i => { if (!nuovo.TryGetValue(i, out var n)) { nuovo[i] = n = tenuti.Count; tenuti.Add(i); } return n; }).ToArray();
                var maglia = new Mesh { name = m.name + "_" + livello };
                var forma = new List<Vector4>();
                foreach (var i in tenuti) forma.Add(new Vector4(strato, 0, punto[i] % Largo, punto[i] / Largo));
                maglia.SetVertices(tenuti.Select(i => P[i]).ToArray());
                maglia.SetNormals(tenuti.Select(i => N[i]).ToArray());
                maglia.SetColors(tenuti.Select(i => new Color32(acceso[i], 0, 0, 255)).ToArray());
                maglia.SetUVs(0, tenuti.Select(i => U[i]).ToArray());
                maglia.SetUVs(1, forma);
                maglia.SetTriangles(suoi, 0, false);
                maglia.bounds = spazio;
                maglia.Optimize();
                maglia.UploadMeshData(false);
                ctx.AddObjectToAsset("maglia" + livello, maglia);
                return new Livello { maglia = maglia, materie = new[] { Materia.Persona } };
            }).ToArray();
            m.misura = spazio;
            // Dove sta ciò che fa luce: il vetro della lanterna o il ferro rovente.
            var chiari = Enumerable.Range(0, vertici).Where(i => acceso[i] > 0).Select(i => P[i]).ToArray();
            if (chiari.Length > 0) m.luci = new[] { new Lume { posto = chiari.Aggregate(Vector3.zero, (a, b) => a + b) / chiari.Length, verso = Vector3.zero, area = .1f } };
            if (!testa["luce"].IsNull) m.luceMossa = testa["luce"].Items.Select(j => { var v = Tre(j); return new Vector3(-v.x, v.y, v.z); }).ToArray();
            ctx.AddObjectToAsset("modello", m);
            ctx.SetMainObject(m);
            Debug.Log($"PERSONA {m.name} {string.Join("/", m.livelli.Select(l => l.maglia.GetIndexCount(0) / 3))} triangoli");
        }

        static int[] Indici(Mesh m, int grado)
        {
            var r = new List<int>();
            m.GetIndices(r, 0, grado, true);
            return r.ToArray();
        }

        /// <summary>Un verso in due byte.</summary>
        static ushort Ottaedro(Vector3 n)
        {
            n /= Mathf.Max(1e-6f, Mathf.Abs(n.x) + Mathf.Abs(n.y) + Mathf.Abs(n.z));
            float x = n.x, y = n.y;
            if (n.z < 0) (x, y) = ((1 - Mathf.Abs(n.y)) * (n.x >= 0 ? 1 : -1), (1 - Mathf.Abs(n.x)) * (n.y >= 0 ? 1 : -1));
            return (ushort)(Mathf.RoundToInt((x * .5f + .5f) * 255) | Mathf.RoundToInt((y * .5f + .5f) * 255) << 8);
        }
    }
}
