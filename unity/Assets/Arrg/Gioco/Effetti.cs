using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.Rendering;
using Bounds = UnityEngine.Bounds;
using Material = UnityEngine.Material;
using Random = UnityEngine.Random;

namespace Arrg.Gioco
{
    /// <summary>
    /// Fumo, fiamme, spruzzi, scintille, schegge e saette. Ogni granello si scrive una volta sola, quando nasce: dove va,
    /// quanto cresce e quando svanisce lo calcola la scheda grafica. Posti e versi qui sono nelle coordinate del gioco.
    /// </summary>
    public sealed class Effetti
    {
        const int Fumo = 0, Fiamma = 1, Vampata = 2, Goccia = 3, Scintilla = 4, Saetta = 5;

        [StructLayout(LayoutKind.Sequential)]
        struct Granello
        {
            public Vector3 da; public float nato;
            public Vector3 spinta; public float freno;
            public float daGrande, aGrande, vita, sale;
            public Vector4 colore, verso;
            public float tipo, caso, peso, riserva;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct Scheggia
        {
            public Vector3 da; public float nato;
            public Vector3 spinta; public float vita;
            public Vector3 forma; public float caso;
            public Vector4 colore;
        }

        /// <summary>Un anello di posti: i nuovi prendono il posto dei più vecchi, e alla scheda va solo ciò che è cambiato.</summary>
        sealed class Strato<T> where T : struct
        {
            readonly T[] tutti;
            readonly GraphicsBuffer memoria;
            readonly Material materiale;
            readonly int punti;
            readonly MaterialPropertyBlock blocco = new MaterialPropertyBlock();
            int prossimo, primo, nuovi;
            float fino = -1;

            public Strato(int quanti, Material materiale, int punti, int coda)
            {
                (tutti, this.punti) = (new T[quanti], punti);
                this.materiale = new Material(materiale) { renderQueue = coda };
                memoria = new GraphicsBuffer(GraphicsBuffer.Target.Structured, quanti, Marshal.SizeOf<T>());
                memoria.SetData(tutti);
                blocco.SetBuffer("_Granelli", memoria);
            }

            public void Metti(in T g, float muore)
            {
                if (nuovi == 0) primo = prossimo;
                tutti[prossimo] = g;
                prossimo = (prossimo + 1) % tutti.Length;
                nuovi = Mathf.Min(nuovi + 1, tutti.Length);
                fino = Mathf.Max(fino, muore);
            }

            public void Disegna(float ora, Bounds spazio)
            {
                if (nuovi > 0)
                {
                    var coda = Mathf.Min(nuovi, tutti.Length - primo);
                    memoria.SetData(tutti, primo, primo, coda);
                    if (nuovi > coda) memoria.SetData(tutti, 0, 0, nuovi - coda);
                    nuovi = 0;
                }
                if (ora >= fino) return;
                Graphics.RenderPrimitives(new RenderParams(materiale) { worldBounds = spazio, matProps = blocco, shadowCastingMode = ShadowCastingMode.Off }, MeshTopology.Triangles, punti, tutti.Length);
            }

            public void Libera() { memoria.Dispose(); UnityEngine.Object.Destroy(materiale); }
        }

        sealed class Lampo { public Vector3 posto; public Color colore; public float nato, vita, forza, raggio; }

        readonly Strato<Granello> fumo, fuoco;
        readonly Strato<Scheggia> schegge;
        readonly List<Lampo> lampi = new List<Lampo>();
        readonly Acqua acqua;
        /// <summary>Quanti granelli: 0 spento, 1 tutti.</summary>
        public float quantita = 1;
        float ora;
        bool Ricco => quantita > .6f;

        public Effetti(Catalogo c, Acqua acqua)
        {
            this.acqua = acqua;
            fumo = new Strato<Granello>(3072, c.granelli, 6, 3040);
            fuoco = new Strato<Granello>(2048, c.granelli, 6, 3050);
            schegge = new Strato<Scheggia>(512, c.schegge, 36, 2460);
        }
        public void Libera() { fumo.Libera(); fuoco.Libera(); schegge.Libera(); }

        static float R => Random.value * 2 - 1;
        static float U => Random.value;
        static int Uno(params int[] colori) => colori[Random.Range(0, colori.Length)];

        /// <summary>Le luci dei lampi ancora accesi, per il cielo.</summary>
        public void Lampi(List<Viva> dove)
        {
            lampi.RemoveAll(l => ora - l.nato > l.vita);
            foreach (var l in lampi)
            {
                var t = ora - l.nato;
                if (t >= 0) dove.Add(new Viva { posto = l.posto, colore = l.colore, forza = l.forza * (1 - t / l.vita) * (1 - t / l.vita), raggio = l.raggio });
            }
        }
        void Lampeggia(float x, float y, float z, Color colore, float forza, float raggio, float vita, float dopo = 0)
        {
            if (lampi.Count < 40) lampi.Add(new Lampo { posto = Posto.Di(x, y, z), colore = colore, forza = forza, raggio = raggio, vita = vita, nato = ora + dopo });
        }
        static readonly Color Polvere = new Color(1, .55f, .22f), Elettrico = new Color(.4f, .8f, 1);

        void Metti(int tipo, float x, float y, float z, float vx, float vy, float vz, float da, float a, float vita, int colore, float fitto = 1, float freno = 0, float sale = 0, float peso = 0, float dopo = 0, int poi = -1, float brilla = 1)
        {
            if (quantita <= 0) return;
            var c = Posto.Lineare(colore) * brilla;
            c.w = fitto;
            var v = Posto.Lineare(poi < 0 ? colore : poi) * brilla;
            var g = new Granello
            {
                da = new Vector3(-x, y, z), nato = ora + dopo, spinta = new Vector3(-vx, vy, vz), freno = freno, daGrande = da, aGrande = a, vita = vita, sale = sale,
                colore = c, verso = v, tipo = tipo, caso = U, peso = peso,
            };
            (tipo == Fumo || tipo == Goccia ? fumo : fuoco).Metti(g, g.nato + vita);
        }

        /// <summary>Ripete n volte, meno se la qualità è bassa. Riceve quanto è avanti, da 0 a 1.</summary>
        void Volte(float n, Action<float> fai)
        {
            var quanti = quantita <= 0 ? 0 : Mathf.Max(1, Mathf.RoundToInt(n * quantita));
            for (var i = 0; i < quanti; i++) fai(i / (float)quanti);
        }

        // --- Pezzi comuni ---

        static readonly int[] Legni = { 0x8a5230, 0xc08f58, 0x5e3620, 0xd8b380, 0x3b2216 }, Fuliggine = { 0x2b2826, 0x3a3634, 0x54504d }, Acidi = { 0xc8f04a, 0x8fd128, 0x5a9a1a }, Bianchi = { 0xffffff, 0xe4f5f3, 0xbfe6e6 };

        void Schizzo(float x, float y, float z, float vx, float vy, float vz, float grande, float vita, int colore, float peso = 13) => Metti(Goccia, x, y, z, vx, vy, vz, grande, grande * .5f, vita, colore, .85f, .25f, 0, peso);
        void Favilla(float x, float y, float z, float vx, float vy, float vz, float grande, float vita, float peso, float freno = 0, float dopo = 0) => Metti(Scintilla, x, y, z, vx, vy, vz, grande, grande * .6f, vita, 0xffd76a, 1, freno, 0, peso, dopo, 0xe2501e, 5);

        /// <summary>Tante schegge sottili e qualche tavola. `dx` e `dz` dicono da che parte saltano.</summary>
        void Legno(float n, float x, float y, float z, float forza, float dx = 0, float dz = 0, float dopo = 0)
        {
            var i = 0;
            Volte(n, _ =>
            {
                var tavola = i++ % 6 == 0;
                var fretta = .4f + U * 1.1f;
                var spesso = tavola ? .17f : .05f + U * .06f;
                var s = new Scheggia
                {
                    da = new Vector3(-(x + R * .3f), y + R * .25f, z + R * .3f), nato = ora + dopo,
                    spinta = new Vector3(-(dx * 4 + R * 3.4f) * fretta * forza, (2.2f + U * 5.5f) * Mathf.Sqrt(forza), (dz * 4 + R * 3.4f) * fretta * forza),
                    vita = (tavola ? 4.5f : 2.2f) + U * 1.5f, forma = new Vector3(tavola ? .7f + U * .7f : .2f + U * .4f, spesso * .55f, spesso), caso = U, colore = Posto.Lineare(Uno(Legni)),
                };
                schegge.Metti(s, s.nato + s.vita);
            });
        }

        // --- Battaglia ---

        /// <summary>Una cannonata: vampata, getto di fumo che si gonfia e si ferma, polvere ancora accesa. `parte` cala se sparano in tanti.</summary>
        public void Cannonata(Vector3 da, float dx, float dz, float grande = 1, float parte = 1)
        {
            float x = -da.x, y = da.y, z = da.z;
            Metti(Vampata, x + dx * .35f, y, z + dz * .35f, 0, 0, 0, 1.5f * grande, 1.9f * grande, .13f, 0xff9a3a, 1, brilla: 4);
            Lampeggia(x + dx * 1.2f, y + .4f, z + dz * 1.2f, Polvere, 14 * Mathf.Sqrt(parte), 13, .18f);
            Volte(3 * parte, i => Metti(Vampata, x + dx * (.2f + i), y + R * .08f, z + dz * (.2f + i), dx * 9, 0, dz * 9, .35f * grande, .5f * grande, .16f + i * .05f, 0xff8a2a, 1, 9, brilla: 3));
            var spinta = Mathf.Sqrt(grande);
            Volte(8 * parte, i => Metti(Fumo, x + dx * .25f, y, z + dz * .25f, (dx * (15 - i * 11) + R * 1.3f) * spinta, R * .7f, (dz * (15 - i * 11) + R * 1.3f) * spinta, .22f * grande, (.95f + U * .5f) * grande, 1.7f + U * 1.5f, Uno(0xc6c0b4, 0xb4aea4, 0xa19b92), .78f, 4.2f, .22f + U * .25f));
            Volte(7 * parte, _ => { var f = 8 + U * 9; Favilla(x + dx * .4f, y, z + dz * .4f, dx * f + R * 2.2f, R * 1.6f + .8f, dz * f + R * 2.2f, .05f, .45f, 7, 2.5f); });
        }

        /// <summary>Il filo di fumo che una palla si lascia dietro.</summary>
        public void Scia(Vector3 p, float dt) { if (Ricco && U < dt * 18) Metti(Fumo, -p.x, p.y, p.z, 0, 0, 0, .14f, .4f, .55f, 0xcfcac2, .34f); }

        /// <summary>Una palla che sfonda lo scafo: legno che salta, polvere e un lampo breve.</summary>
        public void Urto(float x, float y, float z, float dx = 0, float dz = 0, float parte = 1)
        {
            Metti(Vampata, x + dx * .3f, y, z + dz * .3f, 0, 0, 0, .9f, 1.2f, .11f, 0xffb060, 1, brilla: 3);
            Lampeggia(x + dx * .8f, y + .3f, z + dz * .8f, Polvere, 5 * parte, 7, .12f);
            Legno(20 * parte, x, y, z, 1, dx, dz);
            Volte(6 * parte, _ => Metti(Fumo, x + dx * .2f, y, z + dz * .2f, dx * 3.5f + R * 2, .8f + R, dz * 3.5f + R * 2, .2f, .7f + U * .4f, .9f + U * .8f, Uno(0x8d7a66, 0xa8957e, 0x5d534a), .75f, 4, .4f));
            Volte(6 * parte, _ => Favilla(x, y, z, dx * 5 + R * 4, 2 + U * 4, dz * 5 + R * 4, .045f, .6f, 13));
        }

        /// <summary>Un colpo critico: schegge dappertutto e una fiammata più chiara. Un super critico scoppia.</summary>
        public void Critico(float x, float y, float z, float parte, bool enorme)
        {
            Metti(Vampata, x, y, z, 0, 0, 0, 1.4f, enorme ? 3.4f : 2.2f, .16f, 0xfff0b0, 1, brilla: 5);
            Lampeggia(x, y + 1, z, Polvere, (enorme ? 16 : 9) * parte, 12, .25f);
            Legno(34 * parte, x, y, z, enorme ? 1.9f : 1.5f);
            Volte(16 * parte, _ => Favilla(x, y, z, R * 7, 4 + U * 6, R * 7, .06f, .7f + U * .3f, 12));
            if (enorme) Scoppio(x, y, z, .55f * Mathf.Max(.4f, parte));
        }

        /// <summary>La nebbia che nasconde un mercantile: banchi bassi e chiari che gli restano attorno.</summary>
        public void Foschia(Pt p, double rotta, float lungo, float largo, float dt)
        {
            if (U >= dt * (Ricco ? 9 : 4)) return;
            float s = Mathf.Sin((float)rotta), c = Mathf.Cos((float)rotta), a = R * lungo * .7f, l = R * largo * 1.6f;
            Metti(Fumo, (float)p.x + s * a + c * l, .5f + U * .9f, (float)p.z + c * a - s * l, R * .25f, .05f, R * .25f, 1.6f, 3.6f, 3.2f + U, 0xdfe9ec, .2f, .2f, .05f);
        }

        /// <summary>Una palla che prende un mostro: niente legno, solo acqua che schizza e polvere.</summary>
        public void Carne(float x, float y, float z, float parte)
        {
            Metti(Vampata, x, y, z, 0, 0, 0, .7f, 1, .11f, 0xffb060, 1, brilla: 2.5f);
            Volte(5 * parte, _ => Metti(Fumo, x, y, z, R * 2, .8f + R, R * 2, .2f, .7f + U * .4f, .8f + U * .7f, Uno(0x8d857a, 0xa8a094), .6f, 4, .4f));
            Volte(12 * parte, _ => Schizzo(x, y, z, R * 4, 2 + U * 4, R * 4, .05f + U * .07f, .8f, Uno(Bianchi)));
        }

        /// <summary>Palla di fuoco che diventa fumo nero.</summary>
        void Scoppio(float x, float y, float z, float forza, float dopo = 0)
        {
            Metti(Vampata, x, y, z, 0, 0, 0, 2 * forza, 2.8f * forza, .22f, 0xffa040, 1, dopo: dopo, brilla: 5);
            Lampeggia(x, y + 1, z, Polvere, 26 * forza, 24, .55f, dopo);
            Volte(7 * forza, _ => Metti(Fiamma, x + R * .5f, y - .3f, z + R * .5f, R * 3 * forza, 1.5f + U * 2, R * 3 * forza, .6f * forza, forza, .5f + U * .35f, 0xffffff, 1, 4, dopo: dopo));
            Volte(9 * forza, _ => Metti(Fumo, x + R * .5f, y + .3f, z + R * .5f, R * 4 * forza, 2 + U * 2.5f, R * 4 * forza, .4f * forza, (1.4f + U * .8f) * forza, 2 + U * 1.6f, Uno(Fuliggine), .85f, 2.6f, .8f, dopo: dopo + .06f));
            Volte(10 * forza, _ => Favilla(x, y, z, R * 8, 4 + U * 7, R * 8, .06f, .8f + U * .4f, 13, dopo: dopo));
        }

        /// <summary>Una nave che affonda: scoppi in fila lungo lo scafo, tavole ovunque, poi l'onda d'urto.</summary>
        public void Naufragio(Pt p, double rotta, float lungo)
        {
            float dx = (float)Math.Sin(rotta), dz = (float)Math.Cos(rotta);
            for (var i = 0; i < 5; i++)
            {
                var via = (U - .5f) * lungo * .8f;
                float x = (float)p.x + dx * via, y = 1.2f + U, z = (float)p.z + dz * via;
                Scoppio(x, y, z, i == 0 ? 1.9f : 1.1f, i * .28f);
                Legno(i == 0 ? 34 : 18, x, y, z, 1.3f, 0, 0, i * .28f);
            }
            acqua.Colpo(p, 2);
        }

        /// <summary>Le fiamme di un punto che brucia, da chiamare di continuo. `vx` e `vz` sono la corsa della nave, che le porta con sé.</summary>
        public void Fiamme(Vector3 p, float grande, float vx = 0, float vz = 0)
        {
            Metti(Fiamma, -p.x + R * .35f * grande, p.y + U * .15f, p.z + R * .35f * grande, vx + .25f, 0, vz + .15f, (.5f + U * .45f) * grande, .4f * grande, .5f + U * .35f, 0xffffff, 1, 0, .7f);
            if (U < .14f) Favilla(-p.x, p.y + .6f * grande, p.z, vx + R * .7f, 1.8f + U * 1.6f, vz + R * .7f, .04f, 1.1f, 0);
        }

        /// <summary>Il fumo di una nave colpita: grigio e sottile se è solo danneggiata, nero e denso se brucia.</summary>
        public void Fumiga(Vector3 p, float grande, bool nero) =>
            Metti(Fumo, -p.x + R * .3f, p.y, p.z + R * .3f, R * .3f, .6f, R * .3f, .3f * grande, (nero ? 1.5f : .9f) * grande, (nero ? 3 : 2.2f) + U, nero ? Uno(Fuliggine) : 0x8f8a84, nero ? .72f : .36f, 1, nero ? 1.5f : 1);

        // --- Mostri ---

        /// <summary>Gocce d'acido che cadono da una palla in volo, e il vapore che lascia.</summary>
        public void Cola(Vector3 p, float grande, float dt)
        {
            if (U < dt * 45) Schizzo(-p.x + R * grande * .5f, p.y - grande * .3f, p.z + R * grande * .5f, R * .8f, -.5f, R * .8f, .1f * grande + .03f, .7f, Uno(Acidi), 9);
            if (U < dt * 30) Metti(Fumo, -p.x, p.y, p.z, R * .3f, .6f, R * .3f, .3f * grande, .7f * grande, .6f, 0xb9d98a, .4f);
        }

        /// <summary>L'acido scoppia, schizza e continua a friggere sul legno.</summary>
        public void Corrode(float x, float y, float z)
        {
            Lampeggia(x, y + .5f, z, new Color(.7f, 1, .25f), 4, 8, .5f);
            Volte(46, _ => Schizzo(x, y, z, R * 6, 2 + U * 5, R * 6, .08f + U * .11f, .9f, Uno(Acidi), 12));
            Volte(16, _ => Metti(Fumo, x + R * 1.4f, y + R * .4f, z + R * 1.4f, 0, 1.1f + U, 0, .25f, .8f, 1.3f, 0xb9d98a, .5f, dopo: U * 1.1f));
        }

        /// <summary>Schegge e acqua di un colpo dato con il corpo. `forza` da 0,5 a 2.</summary>
        public void Botta(float x, float y, float z, float forza)
        {
            Legno(26 * forza, x, y, z, 1);
            Volte(44 * forza, _ => Schizzo(x + R * 1.2f, .1f, z + R * 1.2f, R * 4.5f * forza, 4 + U * 6 * forza, R * 4.5f * forza, .06f + U * .1f, 1.1f, Uno(Bianchi), 14));
            acqua.Colpo(new Pt(x, z), forza);
        }

        /// <summary>Un tentacolo che schiaffeggia l'acqua: una corona di schizzi, una colonna e una pioggia di goccioline.</summary>
        public void Schiaffo(float x, float z, float forza)
        {
            var i = 0;
            Volte(40 * forza, _ =>
            {
                var a = i++ * 2.399f;
                var via = (2.6f + U * 3.2f) * Mathf.Pow(forza, .6f);
                Schizzo(x + Mathf.Sin(a) * .5f, .1f, z + Mathf.Cos(a) * .5f, Mathf.Sin(a) * via + R * .5f, (3 + U * 4.5f) * Mathf.Pow(forza, .6f), Mathf.Cos(a) * via + R * .5f, .04f + U * .08f, 1.2f, Uno(Bianchi));
            });
            Volte(26 * forza, _ => Schizzo(x + R * .5f, .1f, z + R * .5f, R * 1.2f, (5 + U * 6) * Mathf.Sqrt(forza), R * 1.2f, .05f + U * .1f, 1.4f, Uno(Bianchi)));
            Volte(10 * forza, _ => Metti(Fumo, x + R * 1.6f, .5f + U, z + R * 1.6f, R * 1.2f, .8f + U * 1.2f, R * 1.2f, .3f, .9f, .8f, 0xe6f4f4, .45f, 1.5f));
            acqua.Colpo(new Pt(x, z), forza);
        }

        /// <summary>Gocce d'acido che la bocca raccoglie nella palla che sta crescendo.</summary>
        public void Raccoglie(Vector3 p, float grande, float dt)
        {
            Volte(dt * 120, _ =>
            {
                float dx = R * 1.5f, dy = R * 1.2f, dz = R * 1.5f;
                // Partono da fuori e arrivano al centro proprio quando finiscono.
                Metti(Goccia, -p.x + dx, p.y + dy, p.z + dz, -dx / .35f, -dy / .35f, -dz / .35f, .05f + grande * .05f, .03f, .33f, Uno(Acidi));
            });
        }

        /// <summary>Scintille di una scossa.</summary>
        public void Scossa(float x, float y, float z)
        {
            Lampeggia(x, y + .5f, z, Elettrico, 8, 9, .15f);
            Volte(22, _ => Metti(Scintilla, x, y, z, R * 8, 2 + R * 5, R * 8, .06f, .03f, .45f, Uno(0xffffff, 0x9ff6ff, 0x58c8ff), 1, 2, 0, 6, brilla: 4));
        }

        /// <summary>Una saetta spezzata tra due punti, che dura un attimo: se ne fanno di nuove di continuo.</summary>
        public void Fulmine(Vector3 da, Vector3 a, float forza)
        {
            if (quantita <= 0) return;
            const int nodi = 9;
            var lungo = (a - da).magnitude;
            var prima = da;
            for (var i = 1; i <= nodi; i++)
            {
                var qui = Vector3.Lerp(da, a, i / (float)nodi);
                if (i < nodi) qui += new Vector3(R, R * .5f, R) * Mathf.Min(.9f, lungo * .1f);
                var g = new Granello { da = prima, nato = ora, spinta = qui - prima, daGrande = .22f * (.6f + forza * .6f) * (1 - i * .05f), vita = .06f, colore = new Vector4(.5f, 1.6f, 2.6f, forza), verso = new Vector4(5, 8, 9, 0), tipo = Saetta, caso = U };
                fuoco.Metti(g, ora + g.vita);
                prima = qui;
            }
        }
        public void LuceFulmine(Vector3 p, float forza) => Lampeggia(-p.x, p.y, p.z, Elettrico, 7 * forza, 12, .1f);

        /// <summary>Lo spruzzo che esce dalla bocca insieme alla palla d'acido.</summary>
        public void Sputo(Vector3 p, float dx, float dz) => Volte(22, _ => Schizzo(-p.x, p.y, p.z, dx * (4 + U * 8) + R * 1.6f, R * 2, dz * (4 + U * 8) + R * 1.6f, .06f + U * .08f, .7f, Uno(Acidi), 8));

        /// <summary>Bolle che salgono dal fondo di un covo.</summary>
        public void Bolle(float x, float z) => Volte(4, _ => Metti(Goccia, x + R, .05f, z + R, 0, .15f, 0, .1f, .2f, .9f, 0xd9f0ee, .6f, dopo: U * .6f));

        /// <summary>L'acqua si apre: qualcosa di grosso emerge o si immerge.</summary>
        public void Emerge(Pt p)
        {
            for (var i = 0; i < 5; i++) { var a = i / 5f * Mathf.PI * 2; Tonfo((float)p.x + Mathf.Sin(a) * 3, (float)p.z + Mathf.Cos(a) * 3); }
            acqua.Colpo(p, 2);
        }

        // --- Acqua e porto ---

        /// <summary>Una palla che cade in mare: colonna alta e stretta, corona bassa, e la nebbiolina che resta in aria.</summary>
        public void Tonfo(float x, float z)
        {
            Volte(24, _ => Schizzo(x + R * .15f, 0, z + R * .15f, R * .7f, 4 + U * 6.5f, R * .7f, .05f + U * .07f, 1.2f, Uno(Bianchi), 14));
            Volte(16, _ => Schizzo(x + R * .2f, 0, z + R * .2f, R * 3, 1.8f + U * 2.4f, R * 3, .03f + U * .05f, .7f, Uno(Bianchi)));
            Volte(4, i => Metti(Fumo, x + R * .15f, .4f + i * 1.6f, z + R * .15f, 0, 3.4f - i, 0, .28f, .85f, .75f + U * .35f, 0xeaf7f7, .6f, 3.5f));
        }

        /// <summary>Gocce o zolle che saltano dove si tocca.</summary>
        public void Tocco(Vector3 p, int colore) => Volte(10, _ => Metti(Goccia, -p.x, p.y + .1f, p.z, R * 1.8f, 2.5f + U * 2, R * 1.8f, .09f, .05f, .5f, colore, .9f, 0, 0, 12));

        /// <summary>Tre anelli di scintille d'oro che salgono attorno a una nave, poi una pioggia dall'alto.</summary>
        public void Festa(Pt p, float lungo)
        {
            float x = (float)p.x, z = (float)p.z;
            for (var giro = 0; giro < 3; giro++)
                Volte(36, i =>
                {
                    float a = i * Mathf.PI * 2 + giro * .3f, s = Mathf.Sin(a), c = Mathf.Cos(a);
                    Metti(Scintilla, x + s * lungo * .6f, .4f, z + c * lungo * .6f, c * 5 + s * 2, 7 + giro * 2, -s * 5 + c * 2, .13f, .05f, 1.7f, Uno(0xffd75e, 0xfff1b8, 0xf2a93b), 1, .8f, 0, 4, giro * .22f, brilla: 3);
                });
            Volte(60, _ => Metti(Scintilla, x + R * lungo * .9f, 12 + R * 3, z + R * lungo * .9f, R, -1, R, .1f, .04f, 2, Uno(0xffd75e, 0xfff1b8, 0xf2a93b), 1, .6f, 0, 3, .7f + U * .8f, brilla: 3));
        }

        /// <summary>Il fumo di un camino: esce denso, sale e si allarga portato dal vento.</summary>
        public void Camino(Vector3 p, float grande, int colore, float fitto) =>
            Metti(Fumo, -p.x + R * .12f * grande, p.y, p.z + R * .12f * grande, R * .12f, .7f, R * .12f, .22f * grande, (.95f + U * .5f) * grande, 3.6f + U * 1.6f, colore, fitto, .9f, .75f + U * .25f);

        /// <summary>Gocce di metallo fuso, o schegge di roccia e legno, dove qualcuno lavora.</summary>
        public void Lavoro(Vector3 p, bool rovente, int colore = 0xb09a78)
        {
            if (rovente) Volte(4, _ => Favilla(-p.x + R * .1f, p.y, p.z + R * .1f, R * 1.6f, 1.4f + U * 2.2f, R * 1.6f, .025f, .55f, 8));
            else Volte(4, _ => Metti(Goccia, -p.x, p.y, p.z, R * 1.4f, 1 + U * 1.4f, R * 1.4f, .03f, .02f, .5f, colore, 1, 0, 0, 9));
        }

        /// <summary>Spruzzi alzati dalla prua. `dx` e `dz` puntano verso l'esterno.</summary>
        public void Prua(float x, float z, float dx, float dz, float forza = 1) => Volte(2 + forza * 4, _ =>
        {
            var fretta = .7f + U * .7f;
            Schizzo(x + R * .3f, .25f, z + R * .3f, (dx * 2.2f * forza + R * .7f) * fretta, (1.3f + U * 1.7f) * Mathf.Pow(forza, .6f), (dz * 2.2f * forza + R * .7f) * fretta, .03f + U * .05f, .45f + forza * .12f, 0xe4f5f3, 9);
        });

        /// <summary>Fa passare il tempo e disegna.</summary>
        public void Avanza(float dt) { ora += dt; }
        public void Disegna(Bounds spazio)
        {
            Shader.SetGlobalFloat("_OraGranelli", ora);
            schegge.Disegna(ora, spazio);
            fumo.Disegna(ora, spazio);
            fuoco.Disegna(ora, spazio);
        }
    }

    /// <summary>Una luce vera che si muove o dura poco: lanterna, lampo, incendio.</summary>
    public struct Viva { public Vector3 posto; public Color colore; public float forza, raggio; }
}
