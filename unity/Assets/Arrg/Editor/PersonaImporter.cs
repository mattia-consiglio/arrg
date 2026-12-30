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
    /// I due livelli da lontano li ricava Semplifica togliendo triangoli, così le pose valgono per tutti e tre.
    /// </summary>
    [ScriptedImporter(7, "persona")]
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

            var fuori = Vedibili(T, vertici, pose, (posa, i) => Posto(posa, punto[i]));
            var guardate = Mathf.Min(6, pose);
            var pochi = Vedibili(T, vertici, pose, (posa, i) => Posto(posa, punto[i]), false);
            var corpi = Enumerable.Range(0, guardate).Select(k => Enumerable.Range(0, vertici).Select(i => Posto(k * pose / guardate, punto[i])).ToArray()).ToArray();
            // Da lontano si parte solo da ciò che si vede: ogni lembo nascosto finirebbe per bucare la stoffa che lo copre.
            var gradi = new[] { Semplifica.Fai(fuori, vertici, corpi, U, (int)(indici / 3 * .26f))[0], Semplifica.Fai(pochi, vertici, corpi, U, (int)(indici / 3 * .08f))[0] };

            var spazio = new Bounds(m.basso + m.ampio / 2, new Vector3(ampio.x, ampio.y, ampio.z));
            m.livelli = new[] { T, gradi[0], gradi[1] }.Select((triangoli, livello) =>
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
            Debug.Log($"PERSONA {m.name} visibili {fuori.Length / 3}, {string.Join("/", m.livelli.Select(l => l.maglia.GetIndexCount(0) / 3))} triangoli");
        }

        /// <summary>
        /// Toglie i triangoli che non si vedono mai da nessuna parte e in nessuna posa: il corpo sotto i vestiti, il rovescio delle stoffe.
        /// Semplificando a pochi triangoli due strati vicini si bucherebbero a vicenda, e ciò che è nascosto consumerebbe quelli che servono fuori.
        /// </summary>
        static int[] Vedibili(int[] T, int vertici, int pose, Func<int, int, Vector3> posto, bool orlo = true)
        {
            const int Lato = 320, Pose = 10, Giri = 12;
            const float Vicino = .006f;
            var visto = new bool[T.Length / 3];
            var alzate = new[] { -8f, 22, 48, 75 };
            var lavori = (from k in Enumerable.Range(0, Mathf.Min(Pose, pose)) from a in alzate from g in Enumerable.Range(0, Giri) select (posa: k * pose / Mathf.Min(Pose, pose), alza: a, giro: g * 360f / Giri)).ToArray();
            System.Threading.Tasks.Parallel.ForEach(lavori, l =>
            {
                var guarda = Quaternion.Inverse(Quaternion.Euler(l.alza, l.giro, 0));
                var q = new Vector3[vertici];
                Vector2 poco = Vector2.one * 1e9f, molto = Vector2.one * -1e9f;
                for (var i = 0; i < vertici; i++) { q[i] = guarda * posto(l.posa, i); poco = Vector2.Min(poco, q[i]); molto = Vector2.Max(molto, q[i]); }
                var scala = (Lato - 3) / Mathf.Max(molto.x - poco.x, molto.y - poco.y);
                for (var i = 0; i < vertici; i++) q[i] = new Vector3((q[i].x - poco.x) * scala + 1, (q[i].y - poco.y) * scala + 1, q[i].z);
                var fondo = new float[Lato * Lato];
                Array.Fill(fondo, 1e9f);
                for (var t = 0; t < T.Length; t += 3)
                {
                    Vector3 a = q[T[t]], b = q[T[t + 1]], c = q[T[t + 2]];
                    var area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
                    if (Mathf.Abs(area) < 1e-6f) continue;
                    int x0 = Mathf.CeilToInt(Mathf.Min(a.x, Mathf.Min(b.x, c.x))), x1 = Mathf.FloorToInt(Mathf.Max(a.x, Mathf.Max(b.x, c.x))), y0 = Mathf.CeilToInt(Mathf.Min(a.y, Mathf.Min(b.y, c.y))), y1 = Mathf.FloorToInt(Mathf.Max(a.y, Mathf.Max(b.y, c.y)));
                    for (var y = y0; y <= y1; y++)
                        for (var x = x0; x <= x1; x++)
                        {
                            float v = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / area, w = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / area;
                            if (v < 0 || w < 0 || v + w > 1) continue;
                            var z = a.z + v * (b.z - a.z) + w * (c.z - a.z);
                            if (z < fondo[y * Lato + x]) fondo[y * Lato + x] = z;
                        }
                }
                for (var t = 0; t < visto.Length; t++)
                {
                    if (visto[t]) continue;
                    var m = (q[T[t * 3]] + q[T[t * 3 + 1]] + q[T[t * 3 + 2]]) / 3;
                    // Vale solo di fronte: di taglio anche uno strato nascosto sembrerebbe in superficie.
                    var n = Vector3.Cross((q[T[t * 3 + 1]] - q[T[t * 3]]), (q[T[t * 3 + 2]] - q[T[t * 3]]));
                    n = new Vector3(n.x / scala, n.y / scala, n.z / (scala * scala)).normalized;
                    if (Mathf.Abs(n.z) < .35f) continue;
                    if (m.z <= fondo[Mathf.RoundToInt(m.y) * Lato + Mathf.RoundToInt(m.x)] + Vicino) visto[t] = true;
                }
            });
            // Un giro di vicini in più, perché l'orlo di un vestito non lasci un buco nelle pose non provate.
            var toccato = new HashSet<Vector3>();
            for (var t = 0; t < visto.Length; t++) if (visto[t]) for (var c = 0; c < 3; c++) toccato.Add(posto(0, T[t * 3 + c]));
            var r = new List<int>();
            for (var t = 0; t < visto.Length; t++)
                if (visto[t] || orlo && Enumerable.Range(0, 3).Count(c => toccato.Contains(posto(0, T[t * 3 + c]))) >= 2) for (var c = 0; c < 3; c++) r.Add(T[t * 3 + c]);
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
