using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using Arrg.Regole;
using Arrg.Regole.Isole;
using Unity.Collections;
using UnityEngine;
using Bounds = UnityEngine.Bounds;
using UnityEngine.Rendering;

namespace Arrg.Gioco
{
    /// <summary>Un'isola pronta da disegnare: il terreno a riquadri e tutto ciò che ci sta sopra. Si calcola fuori dal filo principale.</summary>
    public sealed class Isola
    {
        public const float Riquadro = 25.6f;
        const int Vicino = 32, Lontano = 14;
        /// <summary>Più giù di così il terreno sta sotto il mare e non si vede.</summary>
        const float Fondale = -0.55f;

        [StructLayout(LayoutKind.Sequential)]
        internal struct Punto { public Vector3 p; public uint n; public Color32 pesi, prato; }
        internal static readonly VertexAttributeDescriptor[] Forma =
        {
            new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3),
            new VertexAttributeDescriptor(VertexAttribute.Normal, VertexAttributeFormat.SNorm8, 4),
            new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.UNorm8, 4),
            new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.UNorm8, 4),
        };
        internal sealed class Tela { public Punto[] punti; public ushort[] indici; }

        /// <summary>Un quadrato di isola: il terreno da vicino e da lontano, e le cose che ci stanno.</summary>
        public sealed class Casella
        {
            internal Tela vicino, lontano;
            public Mesh magliaVicina, magliaLontana;
            public Bounds spazio;
            public (Modello modello, Matrix4x4[] dove)[] cose, minute, campi;
        }

        public readonly Island isola;
        public readonly Land terra;
        public readonly List<Casella> caselle = new List<Casella>();
        /// <summary>Le luci accese di notte, con il loro posto nel mondo.</summary>
        public readonly List<(Vector3 posto, Vector3 verso, float area)> luci = new List<(Vector3, Vector3, float)>();
        public readonly List<Fuoco> fuochi = new List<Fuoco>();
        /// <summary>I mulini, che girano: il perno e il verso.</summary>
        public readonly List<Prop> mulini = new List<Prop>();
        public readonly List<Prop> fari = new List<Prop>();
        /// <summary>Le cime dei camini, con la casa o la bottega a cui appartengono.</summary>
        public readonly List<(Vector3 posto, Prop cosa)> camini = new List<(Vector3, Prop)>();

        /// <summary>Una roccia piantata sulla riva: le onde si fermano sulla sua parete, non sul terreno che ci sta dietro.</summary>
        internal struct Scoglio { public double x, z, sin, cos, scala; public float[] sagoma; }
        internal readonly List<Scoglio> scogli = new List<Scoglio>();

        static readonly (int basso, int alto)[] Prati = { (0x7f9f3f, 0x92aa4a), (0x55803a, 0x688c40), (0x688a42, 0x7c954c), (0x7a8c50, 0x8b945a) };

        readonly Catalogo catalogo;
        readonly Vector3 bassoPrato, altoPrato;
        readonly Dictionary<(int, int), List<Prop>> ombre = new Dictionary<(int, int), List<Prop>>();

        /// <summary>Di chi erano i porti e che cosa si lavorava quando è stata costruita: se cambia, le case e le botteghe non sono più quelle giuste.</summary>
        public readonly string firma;
        public static string Firma(Island isola, IEnumerable<Port> porti) => string.Join(";", porti.Select(p => p.owner + (isola.rules >= 6 ? "," + p.step?.to : "")));

        public Isola(Island isola, IEnumerable<Port> porti, Catalogo catalogo)
        {
            firma = Firma(isola, porti);
            this.isola = isola;
            this.catalogo = catalogo;
            terra = new Land(isola, porti);
            (bassoPrato, altoPrato) = (Radice(Prati[(int)isola.biome].basso), Radice(Prati[(int)isola.biome].alto));
            foreach (var p in terra.props) Adombra(p);
            Riempi();
        }

        static Vector3 Radice(int hex) => new Vector3((hex >> 16 & 255) / 255f, (hex >> 8 & 255) / 255f, (hex & 255) / 255f);

        // --- Ombra morbida ai piedi di ogni cosa ---

        void Adombra(Prop p)
        {
            if (p.shadeR <= 0) return;
            var largo = p.shadeR * 1.35;
            for (var i = (int)Math.Floor((p.x - largo) / 8); i <= (int)Math.Floor((p.x + largo) / 8); i++)
                for (var j = (int)Math.Floor((p.z - largo) / 8); j <= (int)Math.Floor((p.z + largo) / 8); j++)
                {
                    if (!ombre.TryGetValue((i, j), out var lista)) ombre[(i, j)] = lista = new List<Prop>();
                    lista.Add(p);
                }
        }

        double Luce(double x, double z)
        {
            var luce = 1.0;
            if (!ombre.TryGetValue(((int)Math.Floor(x / 8), (int)Math.Floor(z / 8)), out var lista)) return luce;
            foreach (var p in lista)
            {
                var via = M.Hypot(x - p.x, z - p.z) / p.shadeR;
                if (via < 1.35) luce *= 1 - p.shadeK * Noise.Smooth(1.35, 0.5, via);
            }
            return luce;
        }

        // --- Terreno ---

        void Riempi()
        {
            double x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
            foreach (var c in isola.land)
            {
                x0 = Math.Min(x0, c.x - c.r); x1 = Math.Max(x1, c.x + c.r);
                z0 = Math.Min(z0, c.z - c.r); z1 = Math.Max(z1, c.z + c.r);
            }
            const double orlo = 12;
            var perCasella = new Dictionary<(int, int), List<(string, Matrix4x4, bool, int)>>();
            var pianta = -1;
            void Metti(string modello, double x, double y, double z, double yaw, double scala, double alto, bool minuta)
            {
                var chiave = ((int)Math.Floor(x / Riquadro), (int)Math.Floor(z / Riquadro));
                if (!perCasella.TryGetValue(chiave, out var lista)) perCasella[chiave] = lista = new List<(string, Matrix4x4, bool, int)>();
                if (modello.StartsWith("terreno/scogli") && catalogo.Cerca(modello) is Modello sasso && sasso.Fetta((float)(-y / scala)) is float[] fetta)
                    scogli.Add(new Scoglio { x = x, z = z, sin = Math.Sin(yaw), cos = Math.Cos(yaw), scala = scala, sagoma = fetta });
                lista.Add((modello, Matrix4x4.TRS(Posto.Di(x, y, z), Posto.Giro(yaw), new Vector3((float)scala, (float)(scala * alto), (float)scala)), minuta, pianta));
            }
            foreach (var p in terra.props)
            {
                var modello = p.model;
                if (p.kind == PropKind.House) modello = Casa(p);
                Metti(modello, p.x, p.y, p.z, p.yaw, p.scale, p.tall, p.small);
                if (p.kind == PropKind.Mill || modello == "edifici/mulino1") mulini.Add(p);
                if (modello.StartsWith("edifici/faro")) fari.Add(p);
                Illumina(modello, p);
            }
            for (var paese = 0; paese < terra.quarters.Count; paese++)
            {
                var q = terra.quarters[paese];
                if (!Land.IsField(q.work)) continue;
                var specie = q.work == Work.Cane ? "natura/canna" : q.work == Work.Grain ? "natura/grano" : "natura/cotone";
                var quale = 0;
                foreach (var campo in terra.Plots(q))
                {
                    campi[(paese, quale++)] = piante.Count;
                    foreach (var s in Land.Sow(campo))
                    {
                        pianta = piante.Count;
                        piante.Add(default);
                        var p = Land.Facing(campo.middle, campo.yaw, s.x, s.z);
                        Metti(specie + (s.variant + 1), p.x, campo.ground + s.y, p.z, campo.yaw + s.yaw, s.size, 1, true);
                    }
                }
            }
            pianta = -1;
            Argini(x0 - orlo, z0 - orlo, x1 + orlo, z1 + orlo);
            for (var i = (int)Math.Floor((x0 - orlo) / Riquadro); i <= (int)Math.Floor((x1 + orlo) / Riquadro); i++)
                for (var j = (int)Math.Floor((z0 - orlo) / Riquadro); j <= (int)Math.Floor((z1 + orlo) / Riquadro); j++)
                {
                    var c = new Casella { vicino = Tessi(i, j, Vicino, Metti), lontano = Tessi(i, j, Lontano, null) };
                    var basso = 1e9f; var alto = -2f;
                    if (c.vicino != null) foreach (var p in c.vicino.punti) { basso = Mathf.Min(basso, p.p.y); alto = Mathf.Max(alto, p.p.y); }
                    c.spazio = new Bounds(Posto.Di((i + 0.5) * Riquadro, 4, (j + 0.5) * Riquadro), new Vector3(Riquadro + 8, Mathf.Max(24, alto * 2 + 24), Riquadro + 8));
                    perCasella.TryGetValue((i, j), out var lista);
                    if (c.vicino == null && lista == null) continue;
                    perCasella.Remove((i, j));
                    Ordina(c, lista);
                    caselle.Add(c);
                }
            // Ciò che sporge oltre l'ultimo riquadro, come la punta di un molo.
            foreach (var (chiave, lista) in perCasella)
            {
                var c = new Casella { spazio = new Bounds(Posto.Di((chiave.Item1 + 0.5) * Riquadro, 4, (chiave.Item2 + 0.5) * Riquadro), Vector3.one * (Riquadro + 16)) };
                Ordina(c, lista);
                caselle.Add(c);
            }
        }

        static string Casa(Prop p) => Land.HouseModel(p.At, p.port?.owner ?? Owner.Player);

        /// <summary>Le piante dei campi, una per una: in quale fila di copie stanno, a che posto, e com'erano alte. I campi si trovano per paese e numero.</summary>
        readonly List<(Matrix4x4[] fila, int posto, Matrix4x4 alta)> piante = new List<(Matrix4x4[], int, Matrix4x4)>();
        readonly Dictionary<(int, int), int> campi = new Dictionary<(int, int), int>();

        /// <summary>Accorcia le piante appena tagliate e fa crescere le altre.</summary>
        public void Cresce(int paese, int campo, Crop crop)
        {
            if (crop.changed.Count == 0 || !campi.TryGetValue((paese, campo), out var primo)) return;
            foreach (var p in crop.changed)
            {
                var (fila, posto, alta) = piante[primo + p.slot];
                if (fila != null) fila[posto] = alta * Matrix4x4.Scale(new Vector3(1, (float)p.grown, 1));
            }
            crop.changed.Clear();
        }

        void Illumina(string nome, Prop p)
        {
            var m = catalogo.Cerca(nome);
            if (m == null) return;
            var mat = Matrix4x4.TRS(Posto.Di(p.x, p.y, p.z), Posto.Giro(p.yaw), Vector3.one * (float)p.scale);
            foreach (var l in m.luci) luci.Add((mat.MultiplyPoint3x4(l.posto), mat.MultiplyVector(l.verso), l.area));
            if (m.camino != Vector3.zero) camini.Add((mat.MultiplyPoint3x4(m.camino), p));
            foreach (var f in m.fuochi) fuochi.Add(new Fuoco { posto = mat.MultiplyPoint3x4(f.posto), largo = f.largo, alto = f.alto });
        }

        void Ordina(Casella c, List<(string nome, Matrix4x4 dove, bool minuta, int pianta)> lista)
        {
            (Modello, Matrix4x4[])[] Di(bool minute, bool campo = false)
            {
                var file = new List<(Modello, Matrix4x4[])>();
                if (lista == null) return file.ToArray();
                foreach (var g in lista.Where(l => l.minuta == minute && l.pianta >= 0 == campo).GroupBy(l => l.nome))
                {
                    var m = catalogo.Cerca(g.Key);
                    if (m == null) continue;
                    // Mescolate: allontanandosi se ne disegnano sempre meno, un po' dappertutto e non da un lato.
                    var tutte = minute && !campo ? g.OrderBy(l => Noise.Hash(l.dove.m03 * 7.3, l.dove.m23 * 5.1)).ToArray() : g.ToArray();
                    var fila = tutte.Select(l => l.dove).ToArray();
                    for (var i = 0; i < tutte.Length; i++) if (tutte[i].pianta >= 0) piante[tutte[i].pianta] = (fila, i, tutte[i].dove);
                    file.Add((m, fila));
                }
                return file.ToArray();
            }
            c.cose = Di(false);
            c.minute = Di(true);
            c.campi = Di(true, true);
        }

        // Quanto deve salire il mare in più, rispetto alla sabbia di quel punto, per arrivarci: zero su una spiaggia, l'altezza del dosso in una conca riparata.
        float[] argini; int arginiW, arginiH; double arginiX, arginiZ;
        const double Maglia = 1.0;
        /// <summary>L'acqua parte dal mare e passa sempre dal punto più basso: chi sta dietro un dosso si bagna solo quando l'onda lo scavalca.</summary>
        void Argini(double x0, double z0, double x1, double z1)
        {
            const double Alto = 1.3, Gradino = 0.02;
            (arginiX, arginiZ, arginiW, arginiH) = (x0, z0, (int)Math.Ceiling((x1 - x0) / Maglia) + 1, (int)Math.Ceiling((z1 - z0) / Maglia) + 1);
            int w = arginiW, h = arginiH;
            var y = new double[w * h]; var passa = new double[w * h];
            for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) (y[j * w + i], passa[j * w + i]) = (terra.At(x0 + i * Maglia, z0 + j * Maglia).y, 99);
            var file = new List<int>[(int)(Alto / Gradino) + 2];
            for (var i = 0; i < file.Length; i++) file[i] = new List<int>();
            void Arriva(int k, double da) { var su = Math.Max(da, Math.Max(0, y[k])); if (su < Alto && su < passa[k] - 1e-6) { passa[k] = su; file[(int)(su / Gradino)].Add(k); } }
            // Il mare aperto è ai bordi del riquadro.
            for (var i = 0; i < w; i++) { Arriva(i, 0); Arriva((h - 1) * w + i, 0); }
            for (var j = 0; j < h; j++) { Arriva(j * w, 0); Arriva(j * w + w - 1, 0); }
            for (var f = 0; f < file.Length; f++)
                for (var n = 0; n < file[f].Count; n++)
                {
                    int k = file[f][n], i = k % w, j = k / w; var da = passa[k];
                    if ((int)(da / Gradino) != f) continue;
                    if (i > 0) Arriva(k - 1, da); if (i < w - 1) Arriva(k + 1, da); if (j > 0) Arriva(k - w, da); if (j < h - 1) Arriva(k + w, da);
                }
            argini = new float[w * h];
            for (var k = 0; k < argini.Length; k++) argini[k] = (float)(Math.Min(passa[k], Alto) - Math.Min(Alto, Math.Max(0, y[k])));
        }
        float Argine(double x, double z)
        {
            double u = (x - arginiX) / Maglia, v = (z - arginiZ) / Maglia; int i = (int)Math.Floor(u), j = (int)Math.Floor(v);
            if (i < 0 || j < 0 || i >= arginiW - 1 || j >= arginiH - 1) return 0;
            float a = (float)(u - i), b = (float)(v - j); var k = j * arginiW + i;
            return Mathf.Lerp(Mathf.Lerp(argini[k], argini[k + 1], a), Mathf.Lerp(argini[k + arginiW], argini[k + arginiW + 1], a), b);
        }

        /// <summary>Un riquadro di terreno. Attorno si calcola un giro di punti in più, così le ombre combaciano con i riquadri accanto.</summary>
        Tela Tessi(int ci, int cj, int passi, Action<string, double, double, double, double, double, double, bool> metti)
        {
            var n = passi + 3;
            double passo = Riquadro / passi, ox = ci * (double)Riquadro, oz = cj * (double)Riquadro;
            var s = new Surface[n * n];
            var emerge = false;
            for (var j = 0; j < n; j++)
                for (var i = 0; i < n; i++)
                {
                    s[j * n + i] = terra.At(ox + (i - 1) * passo, oz + (j - 1) * passo);
                    if (s[j * n + i].y > Fondale) emerge = true;
                }
            if (!emerge) return null;
            var lato = passi + 1;
            var punti = new Punto[lato * lato];
            for (var j = 0; j < lato; j++)
                for (var i = 0; i < lato; i++)
                {
                    var k = (j + 1) * n + i + 1;
                    var q = s[k];
                    double x = ox + i * passo, z = oz + j * passo;
                    double dx = (s[k + 1].y - s[k - 1].y) / (2 * passo), dz = (s[k + n].y - s[k - n].y) / (2 * passo);
                    var inv = 1 / Math.Sqrt(dx * dx + dz * dz + 1);
                    var ny = inv;
                    var roccia = q.y < 0 ? q.cliff : Math.Max(q.cliff * Noise.Smooth(0.98, 0.8, ny), Noise.Smooth(0.86, 0.68, ny));
                    // Le conche sono più scure delle cime.
                    var conca = (s[k + 1].y + s[k - 1].y + s[k + n].y + s[k - n].y) / 4 - q.y;
                    var luce = Luce(x, z) * M.Clamp(1 - conca / passo * 0.5, 0.72, 1.08);
                    var macchia = (float)M.Clamp(Noise.At(x * 0.05, z * 0.05) * 0.7 + Noise.At(x * 0.21, z * 0.21) * 0.3, 0, 1);
                    var prato = Vector3.Lerp(bassoPrato, altoPrato, macchia);
                    byte B(double v) => (byte)Math.Max(0, Math.Min(255, v * 255));
                    punti[j * lato + i] = new Punto
                    {
                        p = new Vector3(-(float)x, (float)q.y, (float)z),
                        n = N(dx * inv) | N(ny) << 8 | N(-dz * inv) << 16,
                        pesi = new Color32(B(q.sand), B(q.soil), B(roccia), B(luce / 1.1)),
                        prato = new Color32(Lin(prato.x), Lin(prato.y), Lin(prato.z), B(Argine(x, z) / 1.3)),
                    };
                    if (metti != null && i < passi && j < passi) Sparpaglia(q, roccia, x, z, passo, metti);
                }
            var indici = new List<ushort>();
            for (var j = 0; j < passi; j++)
                for (var i = 0; i < passi; i++)
                {
                    int a = j * lato + i, b = a + 1, c = a + lato, d = c + 1;
                    float ya = punti[a].p.y, yb = punti[b].p.y, yc = punti[c].p.y, yd = punti[d].p.y;
                    if (Mathf.Max(ya, yb, yc, yd) < Fondale) continue;
                    // La diagonale va dove il terreno piega meno, altrimenti le creste diventano seghettate.
                    if (Mathf.Abs(ya - yd) < Mathf.Abs(yb - yc)) indici.AddRange(new[] { (ushort)a, (ushort)b, (ushort)d, (ushort)a, (ushort)d, (ushort)c });
                    else indici.AddRange(new[] { (ushort)a, (ushort)b, (ushort)c, (ushort)b, (ushort)d, (ushort)c });
                }
            return new Tela { punti = punti, indici = indici.ToArray() };
        }

        static uint N(double v) => (byte)(sbyte)Math.Round(Math.Max(-1, Math.Min(1, v)) * 127);
        /// <summary>Dal colore scritto al valore lineare: i verdi scuri restano distinti anche in un byte.</summary>
        static byte Lin(float v) => (byte)Mathf.RoundToInt(Mathf.GammaToLinearSpace(v) * 255);

        /// <summary>Sul ciglio di una scogliera un ciuffo resterebbe mezzo nel vuoto: ci sta solo se il terreno tiene da ogni parte.</summary>
        bool Regge(Surface s, double x, double z)
        {
            if (s.cliff < 0.05 || s.inland > 9) return true;
            var y = terra.At(x, z).y;
            foreach (var (dx, dz) in new[] { (0.7, 0.0), (-0.7, 0.0), (0.0, 0.7), (0.0, -0.7) }) if (y - terra.At(x + dx, z + dz).y > 0.4) return false;
            return true;
        }

        /// <summary>Ciuffi d'erba, legni sulla spiaggia, scogli: le cose piccole che riempiono il terreno.</summary>
        void Sparpaglia(Surface s, double roccia, double x, double z, double passo, Action<string, double, double, double, double, double, double, bool> metti)
        {
            // I blocchi delle scogliere li decide chi dispone l'isola, che sa dove passano le strade.
            if (terra.crags.TryGetValue((M.RoundInt(x / Land.Grain), M.RoundInt(z / Land.Grain)), out var blocco)) metti(blocco.model, blocco.x, blocco.y, blocco.z, blocco.yaw, blocco.scale, 1, false);
            var sorte = Noise.Hash(x * 1.7 + 3, z * 2.3 + 1);
            double px = x + (Noise.Hash(x * 10, z * 10, 1) - 0.5) * passo, pz = z + (Noise.Hash(x * 10, z * 10, 2) - 0.5) * passo, giro = Noise.Hash(x * 10, z * 10, 3) * M.TAU, quale = Noise.Hash(x * 10, z * 10, 4), taglia = Noise.Hash(x * 10, z * 10, 5);
            if (s.y > 0.6 && s.y < 12 && s.sand < 0.3 && s.soil < 0.3 && roccia < 0.3)
            {
                if (sorte < 0.26 && terra.obstacles != null && !terra.obstacles.Hit(px, pz, 0.15) && !terra.Indoors(px, pz) && !terra.quarters.Exists(q => q.depot != null && q.depot.Covers(new Pt(px, pz))) && Regge(s, px, pz)) metti("natura/ciuffo" + (1 + (int)(quale * 5)), px, terra.At(px, pz).y - 0.02, pz, giro, 0.8 + taglia * 0.7, 1, true);
            }
            // Conchiglie e legni sono gruppi piatti: dove la spiaggia scende ripida una parte resterebbe per aria.
            else if (s.sand > 0.8 && s.y > 0.35 && sorte < 0.045 && Math.Abs(terra.At(px + 0.5, pz).y - terra.At(px - 0.5, pz).y) + Math.Abs(terra.At(px, pz + 0.5).y - terra.At(px, pz - 0.5).y) < 0.24) metti("natura/riva" + (1 + (int)(quale * 4)), px, terra.At(px, pz).y, pz, giro, 0.7 + taglia * 0.5, 1, true);
            else if (s.cliff > 0.45 && Math.Abs(s.inland) < 1.6 && sorte < 0.16)
            {
                var scala = 0.55 + taglia * 0.5;
                if (quale >= 0.3) metti("terreno/scoglio" + (1 + (int)(taglia * 2)), px, Math.Min(s.y, 0.1) - 0.3, pz, giro, scala, 1, false);
            }
        }

        // --- Sul filo principale ---

        static Mesh Fai(Tela t, string nome)
        {
            if (t == null || t.indici.Length == 0) return null;
            var m = new Mesh { name = nome };
            m.SetVertexBufferParams(t.punti.Length, Forma);
            m.SetVertexBufferData(t.punti, 0, 0, t.punti.Length);
            m.SetIndexBufferParams(t.indici.Length, IndexFormat.UInt16);
            m.SetIndexBufferData(t.indici, 0, 0, t.indici.Length);
            m.SetSubMesh(0, new SubMeshDescriptor(0, t.indici.Length), MeshUpdateFlags.DontRecalculateBounds);
            m.RecalculateBounds();
            m.UploadMeshData(true);
            return m;
        }

        /// <summary>Libera la memoria delle maglie quando un'altra ha preso il suo posto.</summary>
        public void Butta() { foreach (var c in caselle) { if (c.magliaVicina) UnityEngine.Object.Destroy(c.magliaVicina); if (c.magliaLontana) UnityEngine.Object.Destroy(c.magliaLontana); } }

        /// <summary>Manda alla scheda video il prossimo riquadro. Falso quando sono finiti.</summary>
        public bool Carica()
        {
            foreach (var c in caselle)
            {
                if (c.vicino == null && c.lontano == null) continue;
                c.magliaVicina = Fai(c.vicino, "terreno vicino");
                c.magliaLontana = Fai(c.lontano, "terreno lontano");
                c.vicino = c.lontano = null;
                return true;
            }
            return false;
        }
    }
}
