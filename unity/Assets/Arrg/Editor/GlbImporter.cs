using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using Arrg.Gioco;
using Arrg.Regole;
using Unity.Collections;
using UnityEditor;
using UnityEditor.AssetImporters;
using UnityEngine;
using UnityEngine.Rendering;

namespace Arrg.Officina
{
    /// <summary>
    /// Legge i .glb di Blender. Ogni nodo "_LOD0/1/2" diventa una maglia con al massimo cinque pezzi: tutte le materie
    /// opache stanno in uno solo, perché il numero della materia è scritto in ogni punto. X e V si capovolgono.
    /// </summary>
    [ScriptedImporter(21, "glb")]
    public sealed class GlbImporter : ScriptedImporter
    {
        const float Casella = 0.25f, Basso = 0.35f, Alto = 1.7f;
        const int Largo = 2048;
        static readonly HashSet<int> Bucate = new HashSet<int> { 7, 8, 9, 10, 11, 12, 26, 27 };

        [StructLayout(LayoutKind.Sequential)]
        struct Punto
        {
            public Vector3 p;
            public uint n, t;
            public Color32 c;
            public Vector2 uv;
            /// <summary>Materia, colore del padrone, e poi quanto si piega e quanto freme, o la casella delle pose.</summary>
            public ushort strato, padrone, a, b;
            /// <summary>Dove cade l'emblema. Se non c'è, sotto a -1 sta quanta luce manda di notte quel punto.</summary>
            public ushort emblemaU, emblemaV;
        }

        static readonly VertexAttributeDescriptor[] Forma =
        {
            new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3),
            new VertexAttributeDescriptor(VertexAttribute.Normal, VertexAttributeFormat.SNorm8, 4),
            new VertexAttributeDescriptor(VertexAttribute.Tangent, VertexAttributeFormat.SNorm8, 4),
            new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.UNorm8, 4),
            new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float32, 2),
            new VertexAttributeDescriptor(VertexAttribute.TexCoord1, VertexAttributeFormat.Float16, 4),
            new VertexAttributeDescriptor(VertexAttribute.TexCoord2, VertexAttributeFormat.Float16, 2),
        };

        byte[] dati;
        int inizio;
        bool cotta;
        Json glb;

        float[] Numeri(Json quale, int quanti)
        {
            var a = glb["accessors"].Items[quale.Int()];
            var vista = glb["bufferViews"].Items[a["bufferView"].Int()];
            var r = new float[a["count"].Int() * quanti];
            Buffer.BlockCopy(dati, inizio + vista["byteOffset"].Int() + a["byteOffset"].Int(), r, 0, r.Length * 4);
            return r;
        }

        Vector3[] Vettori(Json quale)
        {
            var f = Numeri(quale, 3);
            var r = new Vector3[f.Length / 3];
            for (var i = 0; i < r.Length; i++) r[i] = new Vector3(-f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
            return r;
        }

        static uint Piccolo(Vector4 v)
        {
            uint B(float x) => (byte)(sbyte)Mathf.RoundToInt(Mathf.Clamp(x, -1, 1) * 127);
            return B(v.x) | B(v.y) << 8 | B(v.z) << 16 | B(v.w) << 24;
        }

        static Vector3 V(Json j) => new Vector3(-(float)j.Items[0].Number(), (float)j.Items[1].Number(), (float)j.Items[2].Number());

        public override void OnImportAsset(AssetImportContext ctx)
        {
            dati = File.ReadAllBytes(ctx.assetPath);
            var lungo = BitConverter.ToInt32(dati, 12);
            inizio = 28 + lungo;
            glb = Json.Parse(Encoding.UTF8.GetString(dati, 20, lungo));
            var notizie = Path.ChangeExtension(ctx.assetPath, ".json");
            ctx.DependsOnSourceAsset(notizie);
            var voce = File.Exists(notizie) ? Json.Parse(File.ReadAllText(notizie)) : Json.Null;

            var m = ScriptableObject.CreateInstance<Modello>();
            var cartella = Path.GetFileName(Path.GetDirectoryName(ctx.assetPath));
            m.nome = cartella + "/" + Path.GetFileNameWithoutExtension(ctx.assetPath);
            m.name = Path.GetFileNameWithoutExtension(ctx.assetPath);
            var nodi = glb["nodes"].Items.Where(n => n["name"].text != null && n["name"].text.Contains("_LOD")).OrderBy(n => n["name"].text).ToList();
            var pose = nodi.Max(n => glb["meshes"].Items[n["mesh"].Int()]["primitives"].Items[0]["targets"].Items.Count);
            var sposta = Enumerable.Range(0, pose).Select(_ => new List<Vector3>()).ToArray();
            var volge = Enumerable.Range(0, pose).Select(_ => new List<Vector3>()).ToArray();
            var livelli = new List<Livello>();
            // Un mostro può avere immagini tutte sue, uguali per fermo, attacco e colpo.
            var sue = "Assets/Immagini/cotte/" + m.name.Split('_')[0].TrimEnd('1', '2', '3');
            if (cotta = File.Exists(sue + "_colore.png"))
            {
                Texture2D Sua(string tipo) { var dove = sue + tipo + ".png"; ctx.DependsOnArtifact(dove); return AssetDatabase.LoadAssetAtPath<Texture2D>(dove); }
                (m.colore, m.rilievo, m.orm) = (Sua("_colore"), Sua("_normale"), Sua("_orm"));
            }
            foreach (var nodo in nodi)
            {
                var livello = Maglia(glb["meshes"].Items[nodo["mesh"].Int()], m.name + "_" + livelli.Count, sposta, volge, livelli.Count == 0 ? m : null);
                ctx.AddObjectToAsset("maglia" + livelli.Count, livello.maglia);
                livelli.Add(livello);
            }
            // Da molto lontano rocce e mura pesavano più di tutto il resto insieme: una versione con un quarto dei triangoli. Navi, case e boe no: perderebbero vele e strisce di colore.
            if (pose == 0 && !cotta && nodi.Count == 3 && new[] { "scogli", "muro", "varco" }.Any(m.name.StartsWith))
            {
                var ultimo = Maglia(glb["meshes"].Items[nodi[2]["mesh"].Int()], m.name + "_3", sposta, volge, null, .25f);
                if (ultimo.maglia) { ctx.AddObjectToAsset("maglia3", ultimo.maglia); livelli.Add(ultimo); }
            }
            m.livelli = livelli.ToArray();
            m.misura = livelli[0].maglia.bounds;
            if (pose > 0) Pose(ctx, m, sposta, volge, voce);
            m.luci = voce["luci"].Items.Select(l => new Lume { posto = V(l["posto"]), verso = V(l["verso"]), area = (float)l["area"].Number() }).ToArray();
            m.fuochi = voce["fuochi"].Items.Select(f => new Fuoco { posto = V(f), largo = (float)f.Items[4].Number(), alto = (float)f.Items[6].Number() }).ToArray();
            m.tempi = voce["animazione"]["tempi"].Items.Select(t => (float)t.Number()).ToArray();
            m.colpi = voce["colpi"].Items.Select(c => new Bersaglio { t = (float)c["t"].Number(), posto = V(c["posto"]), acqua = c["acqua"].Flag }).ToArray();
            var nave = voce["nave"].Items;
            m.naveSposta = nave.Select(V).ToArray();
            m.naveGira = nave.Select(n => new Vector3((float)n.Items[3].Number(), (float)n.Items[4].Number(), (float)n.Items[5].Number())).ToArray();
            var posti = voce["posti"];
            // Uno solo è un punto e basta, più d'uno un elenco di punti.
            Vector4[] Dove(string chi) { var j = posti[chi].Items; return (j.Count > 0 && j[0].Items.Count == 0 ? new[] { posti[chi] } : j.ToArray()).Select(p => { var v = V(p); return new Vector4(v.x, v.y, v.z, p.Items.Count > 3 ? (float)p.Items[3].Number() : 0); }).ToArray(); }
            m.cannoni = posti["cannoni"].Items.Select(V).ToArray();
            (m.cannonieri, m.timone, m.vedetta, m.carrettiere) = (Dove("cannonieri"), Dove("timone"), Dove("vedetta"), Dove("carrettiere"));
            m.perno = Dove("perno").Select(p => (Vector3)p).FirstOrDefault();
            ctx.AddObjectToAsset("modello", m);
            ctx.SetMainObject(m);
        }

        Livello Maglia(Json maglia, string nome, List<Vector3>[] sposta, List<Vector3>[] volge, Modello impronta, float resta = 1)
        {
            var P = new List<Vector3>(); var N = new List<Vector3>(); var U = new List<Vector2>(); var altri = new List<Punto>();
            var pezzi = new SortedDictionary<int, List<int>>();
            var partenza = sposta.Length > 0 ? sposta[0].Count : 0;
            foreach (var pezzo in maglia["primitives"].Items)
            {
                var nomeMateria = glb["materials"].Items[pezzo["material"].Int()]["name"].text;
                var materia = Materia.Solido; var strato = 0; var pelle = 0;
                if (nomeMateria.StartsWith("T")) { strato = int.Parse(nomeMateria.Substring(1)); if (strato == 33) strato = 30; if (Bucate.Contains(strato)) materia = Materia.Foglia; }
                else if (nomeMateria == "Luce") materia = Materia.Luce;
                else if (nomeMateria == "Brace") materia = Materia.Brace;
                else if (nomeMateria == "Velo") { materia = Materia.Velo; strato = 29; }
                else if (nomeMateria == "Iride") { strato = 25; pelle = 4; }
                else if (nomeMateria == "Osso") { strato = 29; pelle = 5; }
                else throw new Exception("materia sconosciuta " + nomeMateria);
                if (cotta && materia == Materia.Solido) materia = Materia.Cotta;
                // Occhi ed esche dei mostri splendono da soli, di giorno e di notte, con il colore dei loro punti: non sono finestre che si accendono la sera.
                if (cotta && materia == Materia.Luce) (materia, pelle) = (Materia.Cotta, 6);
                if (cotta && materia == Materia.Velo) materia = Materia.CottaVelo;

                var campi = pezzo["attributes"];
                var v = Vettori(campi["POSITION"]); var basi = P.Count;
                P.AddRange(v); N.AddRange(Vettori(campi["NORMAL"]));
                float[] Coppie(string c) => campi[c].IsNull ? new float[v.Length * 2] : Numeri(campi[c], 2);
                // Con le immagini cotte conta solo il posto dentro di loro, e serve preciso.
                var uv = Coppie(cotta ? "TEXCOORD_3" : "TEXCOORD_0"); var vento = Coppie("TEXCOORD_1"); var di = Coppie("TEXCOORD_2");
                var emblema = cotta || campi["TEXCOORD_3"].IsNull ? null : Numeri(campi["TEXCOORD_3"], 2);
                var colori = campi["COLOR_0"].IsNull ? -1 : inizio + glb["bufferViews"].Items[glb["accessors"].Items[campi["COLOR_0"].Int()]["bufferView"].Int()]["byteOffset"].Int();
                for (var i = 0; i < v.Length; i++)
                {
                    U.Add(new Vector2(uv[i * 2], 1 - uv[i * 2 + 1]));
                    var id = partenza + basi + i;
                    altri.Add(new Punto
                    {
                        c = colori < 0 ? new Color32(255, 255, 255, 255) : new Color32(dati[colori + i * 4], dati[colori + i * 4 + 1], dati[colori + i * 4 + 2], dati[colori + i * 4 + 3]),
                        strato = Mathf.FloatToHalf(strato),
                        padrone = Mathf.FloatToHalf(pelle > 0 ? pelle : Mathf.Round(di[i * 2])),
                        a = Mathf.FloatToHalf(sposta.Length > 0 ? id % Largo : vento[i * 2]),
                        b = Mathf.FloatToHalf(sposta.Length > 0 ? id / Largo : vento[i * 2 + 1]),
                        emblemaU = Mathf.FloatToHalf(emblema == null ? -1 - di[i * 2 + 1] : emblema[i * 2]),
                        emblemaV = Mathf.FloatToHalf(emblema == null ? -1 : 1 - emblema[i * 2 + 1]),
                    });
                }
                var forme = pezzo["targets"].Items;
                for (var k = 0; k < sposta.Length; k++) { sposta[k].AddRange(Vettori(forme[k]["POSITION"])); volge[k].AddRange(Vettori(forme[k]["NORMAL"])); }

                var indici = glb["accessors"].Items[pezzo["indices"].Int()];
                var da = inizio + glb["bufferViews"].Items[indici["bufferView"].Int()]["byteOffset"].Int();
                var corti = indici["componentType"].Int() == 5123;
                if (!pezzi.TryGetValue((int)materia, out var lista)) pezzi[(int)materia] = lista = new List<int>();
                int Indice(int i) => basi + (corti ? BitConverter.ToUInt16(dati, da + i * 2) : BitConverter.ToInt32(dati, da + i * 4));
                for (var i = 0; i < indici["count"].Int(); i += 3) { lista.Add(Indice(i)); lista.Add(Indice(i + 2)); lista.Add(Indice(i + 1)); }
            }

            // Le scogliere hanno il retro che finisce a filo del mare: il piede si allunga sotto, così da nessun lato sembrano sospese sull'acqua.
            if (nome.StartsWith("scogliera")) for (var i = 0; i < P.Count; i++) if (P[i].y < .02f) P[i] += Vector3.down * 1.6f;
            if (nome.StartsWith("scogliera")) Arrotonda(P, pezzi.Values.SelectMany(l => l).ToList());

            if (resta < 1)
            {
                // Le foglie, i vetri e i fuochi restano come sono: si alleggerisce solo ciò che è pieno.
                if (!pezzi.TryGetValue((int)Materia.Solido, out var pieni) || pieni.Count / 3 < 350) return default;
                // Le materie diverse non si mescolano: ognuna sta a mille di distanza dalle altre.
                var separati = U.Select((u, i) => u + Vector2.right * 1000 * (Mathf.HalfToFloat(altri[i].strato) + 40 * Mathf.HalfToFloat(altri[i].padrone))).ToArray();
                var leggeri = Semplifica.Fai(pieni.ToArray(), P.Count, new[] { P.ToArray() }, separati, (int)(pieni.Count / 3 * resta))[0];
                if (leggeri.Length > pieni.Count * .7f) return default;
                pezzi[(int)Materia.Solido] = leggeri.ToList();
                // Si tengono solo i punti che servono ancora.
                var nuovo = new Dictionary<int, int>(); var tenuti = new List<int>();
                foreach (var lista in pezzi.Values) for (var i = 0; i < lista.Count; i++) { if (!nuovo.TryGetValue(lista[i], out var n)) { nuovo[lista[i]] = n = tenuti.Count; tenuti.Add(lista[i]); } lista[i] = n; }
                (P, N, U, altri) = (tenuti.ConvertAll(i => P[i]), tenuti.ConvertAll(i => N[i]), tenuti.ConvertAll(i => U[i]), tenuti.ConvertAll(i => altri[i]));
            }

            // Le rocce hanno facce mancanti, soprattutto nelle versioni leggere: con le facce doppie da un buco si vede la roccia dietro e non il mare.
            if (nome.StartsWith("scogli")) foreach (var lista in pezzi.Values) for (int i = 0, fine = lista.Count; i < fine; i += 3) { lista.Add(lista[i]); lista.Add(lista[i + 2]); lista.Add(lista[i + 1]); }

            if (pezzi.TryGetValue((int)Materia.Foglia, out var foglie)) Sfoltisci(P, foglie);

            // Nelle versioni leggere due punti nello stesso posto possono avere un vento diverso: muovendosi si staccherebbero, e nelle vele si aprirebbero crepe.
            if (sposta.Length == 0)
                foreach (var posto in Enumerable.Range(0, P.Count).GroupBy(i => Vector3Int.RoundToInt(P[i] * 1000)))
                {
                    var insieme = posto.ToArray();
                    if (insieme.Length < 2) continue;
                    ushort a = Mathf.FloatToHalf(insieme.Average(i => Mathf.HalfToFloat(altri[i].a))), b = Mathf.FloatToHalf(insieme.Average(i => Mathf.HalfToFloat(altri[i].b)));
                    foreach (var i in insieme) { var punto = altri[i]; (punto.a, punto.b) = (a, b); altri[i] = punto; }
                }

            // Le tangenti le calcola Unity su una maglia di prova.
            var prova = new Mesh { indexFormat = IndexFormat.UInt32 };
            prova.SetVertices(P); prova.SetNormals(N); prova.SetUVs(0, U);
            prova.SetTriangles(pezzi.Values.SelectMany(l => l).ToArray(), 0);
            prova.RecalculateTangents();
            var T = prova.tangents;
            DestroyImmediate(prova);

            var punti = new NativeArray<Punto>(P.Count, Allocator.Temp);
            for (var i = 0; i < P.Count; i++)
            {
                var punto = altri[i];
                punto.p = P[i]; punto.uv = U[i]; punto.n = Piccolo(N[i].normalized); punto.t = Piccolo(T[i]);
                punti[i] = punto;
            }
            var mesh = new Mesh { name = nome, indexFormat = P.Count > 65535 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            mesh.SetVertexBufferParams(P.Count, Forma);
            mesh.SetVertexBufferData(punti, 0, 0, P.Count);
            mesh.subMeshCount = pezzi.Count;
            var quale = 0;
            foreach (var lista in pezzi.Values) mesh.SetTriangles(lista, quale++, false);
            mesh.RecalculateBounds();
            if (sposta.Length > 0)
            {
                // Le pose si muovono fuori dalla sagoma ferma.
                var b = mesh.bounds;
                foreach (var posa in sposta) for (var i = 0; i < P.Count; i++) b.Encapsulate(P[i] + posa[partenza + i]);
                mesh.bounds = b;
            }
            mesh.Optimize();
            mesh.UploadMeshData(false);
            if (impronta && Fumanti.Any(f => impronta.nome.StartsWith("edifici/" + f))) impronta.camino = Camino(P);
            if (impronta && impronta.nome.StartsWith("navi/")) (impronta.fianchi, impronta.scafo, impronta.ponte) = Fianchi(P, pezzi.Values.SelectMany(l => l).ToList());
            if (impronta && impronta.nome.StartsWith("terreno/scogli")) impronta.fette = Fette(P, pezzi.Values.SelectMany(l => l).ToList());
            if (impronta)
            {
                // Un blocco di scogliera sta quasi tutto sotto il prato: di lui conta solo la cima, quella che si vede e copre la strada.
                var (da, a) = impronta.nome.StartsWith("terreno/scogliera") ? (3.6f, 99f) : (Basso, Alto);
                var tutti = pezzi.Values.SelectMany(l => l).ToList();
                impronta.impronta = Impronta(P, tutti, Casella, da, a).Select(q => new Vector2((q.x + 0.5f) * Casella, (q.y + 0.5f) * Casella)).ToArray();
                impronta.Sagoma(Impronta(P, tutti, Modello.Fine, da, a));
            }
            return new Livello { maglia = mesh, materie = pezzi.Keys.Select(k => (Materia)k).ToArray() };
        }

        /// <summary>
        /// Toglie le foglie doppie: due strati uguali nello stesso piano si contendono ogni punto, e muovendosi la chioma sfarfalla. Le foglie si vedono già dai due lati.
        /// Si toglie un pezzo solo se un altro lo copre per intero.
        /// </summary>
        static void Sfoltisci(List<Vector3> p, List<int> t)
        {
            var radice = Enumerable.Range(0, p.Count).ToArray();
            int Capo(int i) { while (radice[i] != i) i = radice[i] = radice[radice[i]]; return i; }
            for (var i = 0; i < t.Count; i += 3) { radice[Capo(t[i])] = Capo(t[i + 1]); radice[Capo(t[i + 1])] = Capo(t[i + 2]); }
            var ciuffi = Enumerable.Range(0, t.Count / 3).GroupBy(k => Capo(t[k * 3])).Select(g => g.ToArray()).ToList();
            bool Copre(int k, Vector3 q)
            {
                Vector3 a = p[t[k * 3]], b = p[t[k * 3 + 1]], c = p[t[k * 3 + 2]], n = Vector3.Cross(b - a, c - a);
                var area = n.magnitude;
                if (area < 1e-9f) return false;
                n /= area;
                if (Mathf.Abs(Vector3.Dot(q - a, n)) > .003f) return false;
                return Vector3.Dot(Vector3.Cross(b - a, q - a), n) > -.002f * area && Vector3.Dot(Vector3.Cross(c - b, q - b), n) > -.002f * area && Vector3.Dot(Vector3.Cross(a - c, q - c), n) > -.002f * area;
            }
            var restano = new List<int[]>();
            foreach (var ciuffo in ciuffi)
            {
                bool Coperto(int[] sotto) => ciuffo.All(k => Enumerable.Range(0, 4).All(v =>
                {
                    Vector3 a = p[t[k * 3]], b = p[t[k * 3 + 1]], c = p[t[k * 3 + 2]], m = (a + b + c) / 3;
                    var q = v == 3 ? m : Vector3.Lerp(p[t[k * 3 + v]], m, .1f);
                    return sotto.Any(h => Copre(h, q));
                }));
                if (!restano.Any(Coperto)) restano.Add(ciuffo);
            }
            var nuovi = restano.SelectMany(g => g).SelectMany(k => new[] { t[k * 3], t[k * 3 + 1], t[k * 3 + 2] }).ToArray();
            if (nuovi.Length < t.Count) Debug.Log($"SFOLTITE da {t.Count / 3} a {nuovi.Length / 3} foglie");
            t.Clear(); t.AddRange(nuovi);
        }

        /// <summary>Il prato in cima a una scogliera non sporge come una tettoia: segue la roccia e scende ai bordi. E i fianchi, tagliati dritti, girano dentro la terra.</summary>
        static void Arrotonda(List<Vector3> p, List<int> t)
        {
            var fette = Fette(p, t);
            var mezza = p.Max(v => Mathf.Abs(v.x));
            for (var i = 0; i < p.Count; i++)
            {
                var v = p[i];
                if (v.y > 3.1f)
                {
                    var giro = Mathf.Repeat(Mathf.Atan2(-v.x, v.z) / (Mathf.PI * 2) * 32, 32);
                    int a = (int)giro & 31, b = (a + 1) & 31;
                    float roccia = Mathf.Max(.4f, Mathf.Lerp(fette[6 * 32 + a], fette[6 * 32 + b], giro - (int)giro)), via = new Vector2(v.x, v.z).magnitude, stretta = Mathf.Min(1, roccia * .97f / Mathf.Max(.01f, via));
                    v = new Vector3(v.x * stretta, v.y - Mathf.SmoothStep(0, 1, Mathf.InverseLerp(.5f, 1, via * stretta / roccia)) * .6f, v.z * stretta);
                }
                var lato = v.x / mezza;
                v.z -= lato * lato * mezza * .45f;
                p[i] = v;
            }
        }

        /// <summary>Quanto è larga una roccia in 32 direzioni, a otto altezze.</summary>
        static float[] Fette(List<Vector3> p, List<int> t)
        {
            var r = new float[8 * 32];
            for (var piano = 0; piano < 8; piano++)
            {
                var y = piano * .5f + .013f;
                for (var i = 0; i < t.Count; i += 3)
                {
                    var taglio = new List<Vector3>();
                    for (var k = 0; k < 3; k++) { Vector3 a = p[t[i + k]], b = p[t[i + (k + 1) % 3]]; if (a.y < y != b.y < y) taglio.Add(Vector3.Lerp(a, b, (y - a.y) / (b.y - a.y))); }
                    if (taglio.Count < 2) continue;
                    for (var f = 0; f <= 12; f++)
                    {
                        var q = Vector3.Lerp(taglio[0], taglio[1], f / 12f);
                        var dove = piano * 32 + (Mathf.RoundToInt(Mathf.Atan2(-q.x, q.z) / (Mathf.PI * 2) * 32) & 31);
                        r[dove] = Mathf.Max(r[dove], new Vector2(q.x, q.z).magnitude);
                    }
                }
            }
            return r;
        }

        static readonly string[] Fumanti = { "casa", "distilleria", "forno", "fonderia", "arsenale", "affumicatoio", "zecca" };

        /// <summary>Quanto è largo lo scafo dalla poppa alla prua, senza contare vele e pennoni, e a che altezza sta il ponte.</summary>
        static (float[] fianchi, Vector2 scafo, float ponte) Fianchi(List<Vector3> p, List<int> t)
        {
            var legno = p.Where(v => v.y > .2f && v.y < 1.6f).ToList();
            var scafo = new Vector2(legno.Min(v => v.z), legno.Max(v => v.z));
            var fianchi = new float[16];
            foreach (var v in legno) { var i = Mathf.Clamp((int)(Mathf.InverseLerp(scafo.x, scafo.y, v.z) * 16), 0, 15); fianchi[i] = Mathf.Max(fianchi[i], Mathf.Abs(v.x)); }
            for (var i = 1; i < 16; i++) if (fianchi[i] == 0) fianchi[i] = fianchi[i - 1];
            // Il ponte è il piano più esteso a mezza nave.
            var piani = new float[60];
            for (var i = 0; i < t.Count; i += 3)
            {
                Vector3 a = p[t[i]], b = p[t[i + 1]], c = p[t[i + 2]], n = Vector3.Cross(b - a, c - a), m = (a + b + c) / 3;
                if (Mathf.Abs(n.y) < n.magnitude * .95f || m.y < .3f || m.y > 6 || Mathf.Abs(m.z) > (scafo.y - scafo.x) * .25f) continue;
                piani[(int)(m.y * 10) % 60] += n.magnitude;
            }
            return (fianchi, scafo, (System.Array.IndexOf(piani, piani.Max()) + .5f) / 10);
        }

        /// <summary>La cima più alta che sia stretta come un camino. Se in alto c'è il colmo del tetto non è un camino.</summary>
        static Vector3 Camino(List<Vector3> p)
        {
            var alto = p.Max(v => v.y);
            var cima = p.Where(v => v.y > alto - .3f).ToList();
            var (da, a) = (new Vector2(cima.Min(v => v.x), cima.Min(v => v.z)), new Vector2(cima.Max(v => v.x), cima.Max(v => v.z)));
            return Mathf.Max(a.x - da.x, a.y - da.y) > 2 ? Vector3.zero : new Vector3((da.x + a.x) / 2, alto, (da.y + a.y) / 2);
        }

        /// <summary>Le caselle toccate dai triangoli tra le ginocchia e la testa di chi cammina.</summary>
        static HashSet<Vector2Int> Impronta(List<Vector3> p, List<int> t, float Casella, float Basso, float Alto)
        {
            var caselle = new HashSet<Vector2Int>();
            for (var i = 0; i < t.Count; i += 3)
            {
                Vector3 a = p[t[i]], b = p[t[i + 1]], c = p[t[i + 2]];
                if (Mathf.Max(a.y, b.y, c.y) < Basso || Mathf.Min(a.y, b.y, c.y) > Alto) continue;
                var passi = Mathf.Clamp(Mathf.CeilToInt(Mathf.Max((a - b).magnitude, (b - c).magnitude, (c - a).magnitude) / (Casella * 0.6f)), 1, 400);
                for (var u = 0; u <= passi; u++)
                    for (var v = 0; v <= passi - u; v++)
                    {
                        var q = a + (b - a) * u / passi + (c - a) * v / passi;
                        if (q.y >= Basso && q.y <= Alto) caselle.Add(new Vector2Int(Mathf.FloorToInt(-q.x / Casella), Mathf.FloorToInt(q.z / Casella)));
                    }
            }
            return caselle;
        }

        static void Pose(AssetImportContext ctx, Modello m, List<Vector3>[] sposta, List<Vector3>[] volge, Json voce)
        {
            int punti = sposta[0].Count, righe = (punti + Largo - 1) / Largo, alto = righe * sposta.Length;
            if (alto > 4096) throw new Exception(m.nome + ": troppe pose");
            Texture2D Scrivi(List<Vector3>[] da, string nome)
            {
                var colori = new Color[Largo * alto];
                for (var k = 0; k < da.Length; k++) for (var i = 0; i < punti; i++) { var d = da[k][i]; colori[k * righe * Largo + i] = new Color(d.x, d.y, d.z, 0); }
                var t = new Texture2D(Largo, alto, TextureFormat.RGBAHalf, false, true) { name = m.name + nome, filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
                t.SetPixels(colori);
                t.Apply(false, true);
                ctx.AddObjectToAsset(nome, t);
                return t;
            }
            m.pose = Scrivi(sposta, "_pose");
            m.versi = Scrivi(volge, "_versi");
            m.righe = righe;
            m.quante = sposta.Length;
            m.secondi = (float)voce["animazione"]["secondi"].Number(1);
            m.gira = voce["animazione"]["gira"].Flag;
        }
    }
}
