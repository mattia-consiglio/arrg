using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Arrg.Regole;
using Unity.Collections;
using UnityEngine;
using Material = UnityEngine.Material;
using Bounds = UnityEngine.Bounds;

namespace Arrg.Gioco
{
    /// <summary>L'acqua di ogni mare, le isole che ci stanno e la nebbia su ciò che non si è ancora visto.</summary>
    public sealed class Mari
    {
        /// <summary>Un quadrato del mondo: acqua e isole. Si costruisce da solo in fondo, senza fermare il gioco.</summary>
        public sealed class Mare
        {
            public Shore costa;
            public Material acqua;
            public GameObject piano;
            public readonly List<Isola> isole = new List<Isola>();
            internal Task<Isola>[] lavori;
            internal Task<(byte[] dati, ushort[] fine)> riva;
            /// <summary>I punti della costa, uno ogni metro circa: x, z, da che parte è il largo, quanto è di scoglio.</summary>
            internal Vector4[] orlo;
            public bool pronto;
            /// <summary>Quanto ne è stato costruito, da 0 a 1: le isole finite, poi quelle mandate alla scheda video e infine la riva.</summary>
            public float Fatto
            {
                get
                {
                    if (pronto || lavori == null) return pronto ? 1 : 0;
                    float finite = 0;
                    foreach (var l in lavori) if (l.IsCompleted) finite++;
                    return .8f * finite / Mathf.Max(1, lavori.Length) + (riva != null && riva.IsCompleted ? .15f : 0);
                }
            }
            internal Vector4[] porti;
            internal (Task<Isola> lavoro, int quale)? rifa;
        }

        const int Lato = 1136, Salto = 8;
        static readonly Vector4[] Storia = { new Vector4(1, 1, 1), new Vector4(.8f, 1.12f, .92f), new Vector4(1.25f, .88f, 1.12f) };
        static readonly Vector4[] PerRegola = { new Vector4(.9f, .85f, 1.25f), new Vector4(1.7f, 1.12f, .85f), new Vector4(.75f, 1.02f, .7f) };
        static readonly int IdRiva = Shader.PropertyToID("_Riva"), IdCentro = Shader.PropertyToID("_Centro"), IdAcqua = Shader.PropertyToID("_Acqua");

        readonly Catalogo catalogo;
        /// <summary>Un modello, per sapere quanto è grande.</summary>
        public Modello Forma(string nome) => catalogo.Cerca(nome);
        readonly Transform radice;
        public readonly List<Mare> mari = new List<Mare>();
        readonly Mesh quadro;

        public Mari(Catalogo catalogo, Transform radice)
        {
            this.catalogo = catalogo;
            this.radice = radice;
            quadro = new Mesh { name = "mare" };
            var h = (float)Chart.Pitch / 2;
            quadro.vertices = new[] { new Vector3(-h, 0, -h), new Vector3(-h, 0, h), new Vector3(h, 0, h), new Vector3(h, 0, -h) };
            quadro.triangles = new[] { 0, 1, 2, 0, 2, 3 };
            quadro.RecalculateBounds();
            Shader.SetGlobalTexture("_Rumore", rumore ? rumore : rumore = Rumore());
            Shader.SetGlobalTexture("_Onde", onde ? onde : onde = Onde());
            Shader.SetGlobalTexture("_Banchi", banchi ? banchi : banchi = Banchi());
            Shader.SetGlobalTexture("_Tinte", catalogo.tinte);
            Shader.SetGlobalTexture("_PersonaColore", catalogo.personaColore);
            Shader.SetGlobalTexture("_PersonaRilievo", catalogo.personaRilievo);
            Shader.SetGlobalTexture("_Normali", catalogo.normali);
            Shader.SetGlobalTexture("_Orm", catalogo.orm);
        }

        /// <summary>Mette al loro posto i mari nuovi. Per primo quello del giocatore.</summary>
        public void Stendi(Arrg.Regole.Game gioco, Pt qui)
        {
            foreach (var costa in gioco.shores.Skip(mari.Count).ToList())
            {
                var info = costa.sea.info;
                var centro = Chart.OriginOf(info.number);
                var m = new Mare { costa = costa, acqua = new Material(catalogo.mare) };
                var vuota = new Texture2D(1, 1, TextureFormat.RGBA32, false, true);
                vuota.SetPixel(0, 0, new Color(1, 1, 0, 1));
                vuota.Apply();
                m.acqua.SetTexture(IdRiva, vuota);
                m.acqua.SetVector(IdCentro, new Vector4((float)centro.x, (float)centro.z));
                m.acqua.SetVector(IdAcqua, info.rule != null ? PerRegola[(int)info.rule.Value] : Storia[Mathf.Clamp(info.number - 1, 0, 2)]);
                m.piano = new GameObject("mare " + info.number);
                m.piano.transform.SetParent(radice, false);
                m.piano.transform.position = Posto.Di(centro);
                m.piano.AddComponent<MeshFilter>().sharedMesh = quadro;
                var r = m.piano.AddComponent<MeshRenderer>();
                r.sharedMaterial = m.acqua;
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                // Oltre le mura il mare continua, un po' più in basso: da un varco chiuso non si deve vedere il vuoto.
                var oltre = UnityEngine.Object.Instantiate(m.piano, m.piano.transform);
                oltre.transform.localPosition = new Vector3(0, -1.5f, 0);
                oltre.GetComponent<MeshRenderer>().sharedMaterial = new Material(m.acqua);
                oltre.transform.localScale = new Vector3(1.6f, 1, 1.6f);
                mari.Add(m);
            }
            Avvia(qui);
        }

        /// <summary>Costruisce le isole del mare più vicino, uno alla volta: gli altri aspettano.</summary>
        void Avvia(Pt qui)
        {
            if (mari.Any(m => m.lavori != null && !m.pronto)) return;
            var primo = mari.Where(m => m.lavori == null).OrderBy(m => M.Distance(Chart.OriginOf(m.costa.sea.Number), qui)).FirstOrDefault();
            if (primo == null || Opzioni.Ha("esci")) return; // misurando l'avvio con il profilatore le isole ne coprirebbero il resto
            // I modelli si cercano una volta sola prima di partire, perché l'elenco si riempie al primo uso.
            catalogo.Cerca("");
            primo.lavori = primo.costa.islands.Select(i => Task.Run(() => new Isola(i, primo.costa.ports.Where(p => p.islandId == i.id).ToList(), catalogo))).ToArray();
            var centro = Chart.OriginOf(primo.costa.sea.Number);
            primo.riva = Task.WhenAll(primo.lavori).ContinueWith(t => Riva(primo.costa.islands, t.Result, centro), TaskContinuationOptions.OnlyOnRanToCompletion);
        }

        static readonly int[] IdPorti = Enumerable.Range(0, Chart.PortsEach).Select(i => Shader.PropertyToID("_Porto" + i)).ToArray();
        /// <summary>Di chi è ogni porto: sulla mappa la sua costa ha un alone di quel colore.</summary>
        public void Padroni()
        {
            foreach (var m in mari)
            {
                var porti = new Vector4[Chart.PortsEach];
                for (var i = 0; i < porti.Length; i++)
                    porti[i] = i < m.costa.ports.Count ? new Vector4((float)m.costa.ports[i].dock.x, (float)m.costa.ports[i].dock.z, m.costa.ports[i].owner == Owner.Player ? 1 : 0) : new Vector4(1e6f, 1e6f, 0);
                if (m.porti != null && m.porti.SequenceEqual(porti)) continue;
                m.porti = porti;
                for (var i = 0; i < porti.Length; i++) m.acqua.SetVector(IdPorti[i], porti[i]);
            }
        }

        /// <summary>L'altezza della terra in un punto, 0 dove c'è mare.</summary>
        public float Suolo(Pt p)
        {
            foreach (var m in mari) foreach (var i in m.isole)
                if (M.Distance(p, i.isola.center) < i.isola.radius) return Mathf.Max(0, (float)i.terra.Ground(p));
            return 0;
        }

        readonly List<(Pt, double)> ostacoli = new List<(Pt, double)>();
        Pt doveOstacoli = new Pt(1e9, 0);
        float quantoOstacoli;
        /// <summary>Per le prove: i punti attorno a cui la gente deve girare.</summary>
        public void Ostacoli(Pt qui, float raggio, System.Action<Pt, double> uno)
        {
            if (M.Distance(qui, doveOstacoli) > 2 || Mathf.Abs(raggio - quantoOstacoli) > 2)
            {
                (doveOstacoli, quantoOstacoli) = (qui, raggio);
                ostacoli.Clear();
                var passo = Mathf.Max(.25f, raggio / 48);
                foreach (var m in mari) foreach (var i in m.isole)
                {
                    if (M.Distance(i.isola.center, qui) > i.isola.radius + raggio) continue;
                    for (var x = -raggio; x <= raggio; x += passo)
                        for (var z = -raggio; z <= raggio; z += passo)
                        {
                            var p = new Pt(System.Math.Round((qui.x + x) * 4) / 4, System.Math.Round((qui.z + z) * 4) / 4);
                            if (M.Distance(p, i.isola.center) < i.isola.radius && i.terra.obstacles.Hit(p.x, p.z, .01)) ostacoli.Add((p, i.terra.Ground(p)));
                        }
                }
            }
            foreach (var (p, y) in ostacoli) uno(p, y);
        }

        /// <summary>Un po' di lavoro a ogni fotogramma: `millisecondi` al massimo.</summary>
        public void Avanza(Pt qui, float millisecondi)
        {
            var fine = Time.realtimeSinceStartup + millisecondi / 1000;
            foreach (var m in mari)
            {
                if (m.pronto && m.lavori != null) { Rifai(m, fine); continue; }
                if (m.lavori == null) continue;
                foreach (var l in m.lavori)
                {
                    if (l.IsFaulted) { Debug.LogException(l.Exception); m.pronto = true; return; }
                    if (l.IsCompleted && !m.isole.Contains(l.Result)) m.isole.Add(l.Result);
                }
                foreach (var i in m.isole) while (i.Carica()) if (Time.realtimeSinceStartup > fine) return;
                if (m.riva.IsFaulted) { Debug.LogException(m.riva.Exception); m.pronto = true; return; }
                if (!m.riva.IsCompleted) return;
                var t = new Texture2D(Lato, Lato, TextureFormat.RGBA32, false, true) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
                t.SetPixelData(m.riva.Result.dati, 0);
                t.Apply(false, true);
                m.acqua.SetTexture(IdRiva, t);
                // La stessa distanza in metri e senza gradini, per il mare ricco.
                var f = new Texture2D(Lato, Lato, TextureFormat.RHalf, false, true) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
                f.SetPixelData(m.riva.Result.fine, 0);
                f.Apply(false, true);
                m.acqua.SetTexture("_RivaFine", f);
                m.orlo = Orlo(m.riva.Result.dati, Chart.OriginOf(m.costa.sea.Number));
                m.pronto = true;
                Avvia(qui);
                return;
            }
        }

        /// <summary>Le isole appena sostituite: chi teneva la loro gente la lascia andare.</summary>
        public readonly List<Isola> tolte = new List<Isola>();
        float guardata;

        /// <summary>Un porto conquistato o una lavorazione nuova cambiano case e botteghe: l'isola si rifà in sottofondo e prende il posto di quella di prima, senza aspettare che la partita venga riaperta.</summary>
        void Rifai(Mare m, float fine)
        {
            if (Banco.isola != null) return;
            if (m.rifa == null)
            {
                if (Time.realtimeSinceStartup < guardata) return;
                for (var k = 0; k < m.isole.Count && m.rifa == null; k++)
                {
                    var isola = m.isole[k].isola;
                    var porti = m.costa.ports.Where(p => p.islandId == isola.id).ToList();
                    if (Isola.Firma(isola, porti) != m.isole[k].firma) m.rifa = (Task.Run(() => new Isola(isola, porti, catalogo)), k);
                }
                if (m == mari[mari.Count - 1]) guardata = Time.realtimeSinceStartup + .5f;
                return;
            }
            var (lavoro, quale) = m.rifa.Value;
            if (!lavoro.IsCompleted) return;
            if (lavoro.IsFaulted) { Debug.LogException(lavoro.Exception); guardata = float.PositiveInfinity; m.rifa = null; return; }
            while (lavoro.Result.Carica()) if (Time.realtimeSinceStartup > fine) return;
            var prima = m.isole[quale];
            m.isole[quale] = lavoro.Result;
            m.rifa = null;
            tolte.Add(prima);
            prima.Butta();
        }

        /// <summary>
        /// Distanza dalla costa: precisa vicino a riva, per l'acqua bassa e le onde, e grossolana al largo, per il fondale.
        /// Poi quanto la costa è di scoglio.
        /// </summary>
        static (byte[] dati, ushort[] fine) Riva(List<Island> isole, Isola[] terre, Pt centro)
        {
            var dati = new byte[Lato * Lato * 4];
            var fine = new ushort[Lato * Lato];
            const int largo = Lato / Salto + 1;
            var rada = new float[largo * largo];
            Pt At(double i, double j) => new Pt(centro.x + (i / Lato - 0.5) * Chart.Pitch, centro.z + (j / Lato - 0.5) * Chart.Pitch);
            Parallel.For(0, largo, j => { for (var i = 0; i < largo; i++) rada[j * largo + i] = (float)Geo.ShoreDistance(isole, At(i * Salto, j * Salto)); });
            var sole = isole.Select(i => new List<Island> { i }).ToArray();
            var perIsola = isole.Select(i => terre.First(t => t.isola == i)).ToArray();
            // Le rocce sulla riva, per riquadri: ognuno elenca quelle che possono fermare un'onda lì dentro.
            const double cella = 16, portata = 20;
            var vicini = new Dictionary<(int, int), List<Isola.Scoglio>>();
            foreach (var t in terre) foreach (var s in t.scogli)
            {
                var fin = portata + s.scala * s.sagoma.Max();
                for (var a = (int)Math.Floor((s.x - fin) / cella); a <= (int)Math.Floor((s.x + fin) / cella); a++)
                    for (var b = (int)Math.Floor((s.z - fin) / cella); b <= (int)Math.Floor((s.z + fin) / cella); b++)
                    {
                        if (!vicini.TryGetValue((a, b), out var lista)) vicini[(a, b)] = lista = new List<Isola.Scoglio>();
                        lista.Add(s);
                    }
            }
            double Parete(Pt p)
            {
                var meno = 99.0;
                if (!vicini.TryGetValue(((int)Math.Floor(p.x / cella), (int)Math.Floor(p.z / cella)), out var lista)) return meno;
                foreach (var s in lista)
                {
                    double dx = p.x - s.x, dz = p.z - s.z, r = Math.Sqrt(dx * dx + dz * dz);
                    if (r - s.scala * 6 > meno) continue;
                    var g = Math.Atan2(dx * s.cos - dz * s.sin, dx * s.sin + dz * s.cos) / (Math.PI * 2) * 32 + 32;
                    int k = (int)g; var f = g - k;
                    meno = Math.Min(meno, r - s.scala * (s.sagoma[k & 31] * (1 - f) + s.sagoma[k + 1 & 31] * f));
                }
                return meno;
            }
            byte Byte(double v) => (byte)Math.Max(0, Math.Min(255, v));
            Parallel.For(0, Lato, j =>
            {
                for (var i = 0; i < Lato; i++)
                {
                    double fi = i + 0.5, fj = j + 0.5;
                    int a = (int)(fi / Salto), b = (int)(fj / Salto), q = b * largo + a;
                    double u = fi / Salto - a, v = fj / Salto - b;
                    var riva = (rada[q] * (1 - u) + rada[q + 1] * u) * (1 - v) + (rada[q + largo] * (1 - u) + rada[q + largo + 1] * u) * v;
                    double orlo = riva, scoglio = 0;
                    if (Math.Abs(riva) < 26)
                    {
                        var p = At(fi, fj);
                        orlo = riva = Geo.ShoreDistance(isole, p);
                        if (riva > -8 && riva < 12)
                        {
                            // Vicino a riva conta la costa vera, con le sue insenature, e dove è di scoglio.
                            var vicina = 0; var meno = double.MaxValue;
                            for (var k = 0; k < sole.Length; k++) { var d = Geo.ShoreDistance(sole[k], p); if (d < meno) { meno = d; vicina = k; } }
                            var (dentro, cliff) = perIsola[vicina].terra.Coast(p.x, p.z);
                            var via = Math.Max(0, Math.Min(1, (riva - 7) / 5));
                            orlo = -dentro * (1 - via) + riva * via;
                            scoglio = cliff;
                        }
                        // L'onda si ferma sulla parete che si vede, non sulla costa nascosta sotto la roccia.
                        var parete = Parete(p);
                        if (parete < 99) scoglio = Math.Max(scoglio, Math.Max(0, Math.Min(1, (orlo - parete) / 2 + 0.5)));
                        orlo = Math.Min(orlo, parete);
                    }
                    var c = (j * Lato + i) * 4;
                    dati[c] = Byte(orlo * 10 + 40);
                    fine[j * Lato + i] = Mathf.FloatToHalf((float)orlo);
                    dati[c + 1] = Byte(riva * 2);
                    dati[c + 2] = Byte(scoglio * 255);
                    dati[c + 3] = 255;
                }
            });
            return (dati, fine);
        }

        /// <summary>Dove passa la riva nell'immagine delle distanze.</summary>
        static Vector4[] Orlo(byte[] dati, Pt centro)
        {
            var punti = new List<Vector4>();
            float metro = (float)Chart.Pitch / Lato;
            int A(int i, int j) => dati[(j * Lato + i) * 4];
            for (var j = 3; j < Lato - 3; j++)
                for (var i = 3; i < Lato - 3; i++)
                {
                    var qui = A(i, j);
                    if (qui < 35 || qui > 45) continue;
                    float dx = A(i + 2, j) - A(i - 2, j), dz = A(i, j + 2) - A(i, j - 2), quanto = Mathf.Sqrt(dx * dx + dz * dz);
                    if (quanto < 8) continue;
                    // Dal centro della casella ci si sposta fino alla riva vera.
                    float via = (40 - qui) / 10f, scoglio = dati[(j * Lato + i) * 4 + 2] / 255f;
                    // Dove la costa fa una piega la distanza dalla riva non cresce dritta: lì gli spruzzi cadrebbero fuori dalla cresta, e non si fanno.
                    if (scoglio <= .35f)
                    {
                        int ci = Mathf.RoundToInt(i + dx / quanto * (via + 3) / metro), cj = Mathf.RoundToInt(j + dz / quanto * (via + 3) / metro);
                        if (ci < 0 || cj < 0 || ci >= Lato || cj >= Lato || Mathf.Abs(A(ci, cj) - 70) > 6) scoglio = -1;
                    }
                    punti.Add(new Vector4((float)centro.x + (i + .5f - Lato / 2f) * metro + dx / quanto * via, (float)centro.z + (j + .5f - Lato / 2f) * metro + dz / quanto * via, Mathf.Atan2(dx, dz), scoglio));
                }
            return punti.ToArray();
        }

        /// <summary>Nasconde tutta l'acqua del mondo mentre si guarda un modello sulla sua isoletta.</summary>
        public void Mostra(bool si) { foreach (var m in mari) m.piano.SetActive(si); }

        // --- Immagini calcolate all'avvio ---

        static Texture2D Finita(Texture2D t, bool ripeti = true)
        {
            t.wrapMode = ripeti ? TextureWrapMode.Repeat : TextureWrapMode.Clamp;
            t.filterMode = FilterMode.Trilinear;
            t.Apply(true, true);
            return t;
        }

        static float Liscio(float t) => t * t * (3 - 2 * t);

        /// <summary>Le immagini del mare si tengono qui: se le ricordasse solo la scheda video, al riavvio di una partita Unity le cancellerebbe e il mare resterebbe liscio.</summary>
        static Texture2D rumore, onde, banchi;
        static Texture2D Rumore()
        {
            const int n = 512, caselle = 64;
            var caso = new System.Random(5);
            var v = Enumerable.Range(0, caselle * caselle).Select(_ => (float)caso.NextDouble()).ToArray();
            var dati = new byte[n * n];
            Parallel.For(0, n, y =>
            {
                for (var x = 0; x < n; x++)
                {
                    float fx = (x + .5f) * caselle / n, fy = (y + .5f) * caselle / n;
                    int i = (int)fx, j = (int)fy;
                    float a = Liscio(fx - i), b = Liscio(fy - j);
                    float V(int p, int q) => v[q % caselle * caselle + p % caselle];
                    dati[y * n + x] = (byte)(255 * Mathf.Lerp(Mathf.Lerp(V(i, j), V(i + 1, j), a), Mathf.Lerp(V(i, j + 1), V(i + 1, j + 1), a), b));
                }
            });
            var t = new Texture2D(n, n, TextureFormat.R8, true, true) { name = "rumore" };
            t.SetPixelData(dati, 0);
            return Finita(t);
        }

        /// <summary>Quanti giri fa ogni onda, per il lungo e per il largo: numeri interi, così l'immagine si ripete senza giunte.</summary>
        static readonly (int x, int z)[] Treni = { (2, 3), (3, 1), (-1, 4), (5, 2), (1, 6), (5, 6), (-3, 7), (9, 2), (4, 10), (10, 8), (-5, 13), (15, 3), (8, 17), (18, 12), (-7, 22), (25, 6) };

        static Texture2D Onde()
        {
            const int n = 256;
            var caso = new System.Random(9);
            var fase = Treni.Select(_ => (float)caso.NextDouble() * 6.28f).ToArray();
            var alto = Treni.Select(o => 1 / Mathf.Pow(Mathf.Sqrt(o.x * o.x + o.z * o.z), 1.05f)).ToArray();
            var h = new float[n * n];
            const float giro = Mathf.PI * 2 / n;
            Parallel.For(0, n, j =>
            {
                for (var i = 0; i < n; i++)
                {
                    // Le creste ondeggiano invece di correre dritte come righe. Punte strette e cavi larghi, come nell'acqua vera.
                    float x = i * giro + .13f * Mathf.Sin(j * giro * 2), z = j * giro + .13f * Mathf.Sin(i * giro * 3 + 1), somma = 0;
                    for (var k = 0; k < Treni.Length; k++) somma += alto[k] * (1 - 2 * Mathf.Pow(Mathf.Abs(Mathf.Sin((x * Treni[k].x + z * Treni[k].z + fase[k]) / 2)), 1.6f));
                    h[j * n + i] = somma;
                }
            });
            float basso = h.Min(), cima = h.Max();
            float At(int i, int j) => (h[(j & n - 1) * n + (i & n - 1)] - basso) / (cima - basso);
            byte Pende(float d) => (byte)Mathf.Clamp(127.5f + d * 1100, 0, 255);
            var dati = new Color32[n * n];
            for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) dati[j * n + i] = new Color32(Pende(At(i + 1, j) - At(i - 1, j)), Pende(At(i, j + 1) - At(i, j - 1)), (byte)(At(i, j) * 255), 255);
            var t = new Texture2D(n, n, TextureFormat.RGBA32, true, true) { name = "onde" };
            t.SetPixels32(dati);
            return Finita(t);
        }

        /// <summary>Banchi di nebbia: altezza e luce.</summary>
        static Texture2D Banchi()
        {
            const int n = 256;
            var caso = new System.Random(3);
            var ottave = new[] { 4, 8, 16, 32, 64, 128 }.Select(k => (k, v: Enumerable.Range(0, k * k).Select(_ => (float)caso.NextDouble()).ToArray())).ToArray();
            var h = new float[n * n];
            Parallel.For(0, n, y =>
            {
                for (var x = 0; x < n; x++)
                {
                    var peso = 1f;
                    foreach (var (k, v) in ottave)
                    {
                        float fx = (float)x / n * k, fy = (float)y / n * k;
                        int i = (int)fx, j = (int)fy;
                        float a = Liscio(fx - i), b = Liscio(fy - j);
                        float V(int p, int q) => v[q % k * k + p % k];
                        h[y * n + x] += Mathf.Lerp(Mathf.Lerp(V(i, j), V(i + 1, j), a), Mathf.Lerp(V(i, j + 1), V(i + 1, j + 1), a), b) * peso;
                        peso *= .55f;
                    }
                }
            });
            float basso = h.Min(), cima = h.Max();
            float At(int x, int y) => (h[y % n * n + x % n] - basso) / (cima - basso);
            var dati = new byte[n * n * 2];
            for (var y = 0; y < n; y++)
                for (var x = 0; x < n; x++)
                {
                    float qui = At(x, y), sole = (At(x + 3, y + 6) + At(x + 6, y + 12)) / 2;
                    dati[(y * n + x) * 2] = (byte)(qui * 255);
                    dati[(y * n + x) * 2 + 1] = (byte)(Mathf.Clamp01(.5f + (qui - sole) * 1.6f) * 255);
                }
            var t = new Texture2D(n, n, TextureFormat.RG16, true, true) { name = "banchi" };
            t.SetPixelData(dati, 0);
            return Finita(t);
        }
    }

    /// <summary>L'immagine di ciò che si è esplorato, che si apre piano. Ciò che non si è visto lascia intuire isole e mura.</summary>
    public sealed class Nebbia
    {
        const float Sfuma = 60, Sagoma = .62f, SagomaLunga = 50, MuroLungo = 42, Costa = 20, CostaLunga = 40, Ridisegna = .06f, Apertura = .5f;
        readonly Vision vista;
        float[] caselle = new float[0], sagome, chiaro, coste;
        byte[] punti;
        Texture2D immagine;
        int nx, nz, saputo = -1;
        double daX, daZ;
        float manca;
        /// <summary>Tutto scoperto, solo per guardare: la partita non cambia.</summary>
        public bool alzata;

        public Nebbia(Vision vista, List<Circle> isole, int mari) { this.vista = vista; Allarga(isole, mari); Dipingi(1); }

        /// <summary>Il mondo si è allargato: la nebbia già aperta resta aperta.</summary>
        public void Allarga(List<Circle> isole, int mari)
        {
            var (vecchie, vx, vz, dx, dz) = (caselle, nx, nz, M.RoundInt((daX - vista.bounds.x) / Vision.FogCell), M.RoundInt((daZ - vista.bounds.z) / Vision.FogCell));
            (nx, nz, daX, daZ, saputo) = (vista.nx, vista.nz, vista.bounds.x, vista.bounds.z, -1);
            caselle = new float[nx * nz * 2];
            for (var z = 0; z < vz; z++) Array.Copy(vecchie, z * vx * 2, caselle, ((z + dz) * nx + dx) * 2, vx * 2);
            (punti, sagome, coste, chiaro) = (new byte[nx * nz * 2], new float[nx * nz], new float[nx * nz], new float[nx * nz]);
            float Attorno(double via, double largo, double lungo) => (float)Math.Max(0, Math.Min(1, 1 - (via - largo) / lungo));
            Parallel.For(0, nz, z =>
            {
                for (var x = 0; x < nx; x++)
                {
                    double px = Vision.MiddleOf(x, daX), pz = Vision.MiddleOf(z, daZ), terra = double.MaxValue;
                    foreach (var o in isole) terra = Math.Min(terra, M.Hypot(px - o.x, pz - o.z) - o.r);
                    double Muro(double v) => Math.Abs(((v / Chart.Pitch) % 1 + 1) % 1 - 0.5) * Chart.Pitch;
                    var muro = Math.Min(Muro(px), Muro(pz)) - Chart.Wall;
                    var murato = false;
                    foreach (var a in new[] { -MuroLungo, MuroLungo }) foreach (var b in new[] { -MuroLungo, MuroLungo }) murato |= Chart.SeaAt(new Pt(px + a, pz + b)) <= mari;
                    sagome[z * nx + x] = Math.Max(Attorno(terra, 0, SagomaLunga) * Sagoma, murato ? Attorno(muro, Vision.FogCell, MuroLungo) * Sagoma : 0);
                    coste[z * nx + x] = Attorno(terra, Costa, CostaLunga);
                }
            });
            if (immagine) UnityEngine.Object.Destroy(immagine);
            immagine = new Texture2D(nx, nz, TextureFormat.RG16, false, true) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp, name = "nebbia" };
            Shader.SetGlobalTexture("_Nebbia", immagine);
            Shader.SetGlobalVector("_NebbiaArea", new Vector4((float)vista.bounds.x, (float)vista.bounds.z, 1 / (float)vista.bounds.width, 1 / (float)vista.bounds.depth));
        }

        /// <summary>Quanto è limpido ogni punto: tutto ciò che si è visto, poi sempre meno allontanandosi.</summary>
        void Spargi()
        {
            if (vista.known == saputo) return;
            saputo = vista.known;
            for (var i = 0; i < chiaro.Length; i++) chiaro[i] = vista.explored[i] != 0 ? 1 : sagome[i];
            float dritto = (float)Vision.FogCell / Sfuma, storto = dritto * 1.41421f;
            foreach (var passo in new[] { 1, -1 })
                for (var k = 0; k < chiaro.Length; k++)
                {
                    int i = passo > 0 ? k : chiaro.Length - 1 - k, x = i % nx, z = i / nx, su = i - passo * nx;
                    bool prima = x - passo >= 0 && x - passo < nx, dopo = x + passo >= 0 && x + passo < nx;
                    var meglio = chiaro[i];
                    if (prima) meglio = Math.Max(meglio, chiaro[i - passo] - dritto);
                    if (z - passo >= 0 && z - passo < nz)
                    {
                        meglio = Math.Max(meglio, chiaro[su] - dritto);
                        if (prima) meglio = Math.Max(meglio, chiaro[su - passo] - storto);
                        if (dopo) meglio = Math.Max(meglio, chiaro[su + passo] - storto);
                    }
                    chiaro[i] = meglio;
                }
        }

        Texture2D limpida;
        /// <summary>Per guardare i modelli fuori dal mondo: lì non c'è nebbia. Poi torna quella della partita.</summary>
        public void Altrove(Pt? dove)
        {
            if (!limpida) { limpida = new Texture2D(1, 1, TextureFormat.RG16, false, true); limpida.SetPixelData(new byte[] { 255, 255 }, 0); limpida.Apply(); }
            Shader.SetGlobalTexture("_Nebbia", dove != null ? limpida : immagine);
            Shader.SetGlobalVector("_NebbiaArea", dove is Pt p ? new Vector4((float)p.x - 3000, (float)p.z - 3000, 1 / 6000f, 1 / 6000f)
                : new Vector4((float)vista.bounds.x, (float)vista.bounds.z, 1 / (float)vista.bounds.width, 1 / (float)vista.bounds.depth));
        }

        public void Avanza(float dt)
        {
            manca -= dt;
            if (manca > 0) return;
            Dipingi(1 - Mathf.Exp(-(Ridisegna - manca) / Apertura));
            manca = Ridisegna;
        }

        void Dipingi(float parte)
        {
            Spargi();
            var guardato = vista.watched;
            for (var i = 0; i < chiaro.Length; i++)
            {
                var k = i * 2;
                caselle[k] += ((alzata ? 1 : chiaro[i]) - caselle[k]) * parte;
                caselle[k + 1] += ((alzata ? 1 : Math.Max(guardato[i], coste[i])) - caselle[k + 1]) * parte;
                punti[k] = (byte)(caselle[k] * 255);
                punti[k + 1] = (byte)(caselle[k + 1] * 255);
            }
            immagine.SetPixelData(punti, 0);
            immagine.Apply(false);
        }
    }
}
