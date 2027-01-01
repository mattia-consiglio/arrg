using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace Arrg.Gioco
{
    /// <summary>
    /// Raccoglie tutto ciò che si vede in un fotogramma e lo disegna in blocco: ogni modello una volta sola per tutte le sue
    /// copie. Le cose ferme arrivano già in fila, un riquadro di isola per volta.
    /// </summary>
    public sealed class Folla
    {
        const int Blocco = 454;

        sealed class Gruppo
        {
            public Modello modello;
            public int livello;
            public Matrix4x4[] dove = new Matrix4x4[16];
            public int quante;
            public bool attivo;
            /// <summary>La nave fantasma: ci si vede attraverso.</summary>
            public bool spettro;
            /// <summary>Colori del padrone e posa, solo per i gruppi che ne hanno.</summary>
            public List<Vector4> a, b, c, istante;
            public MaterialPropertyBlock blocco;
        }

        readonly Catalogo catalogo;
        readonly Dictionary<(Modello, int, bool, bool), Gruppo> gruppi = new Dictionary<(Modello, int, bool, bool), Gruppo>();
        readonly List<Gruppo> attivi = new List<Gruppo>();
        readonly Dictionary<(Materia, bool, bool, bool), Material> materiali = new Dictionary<(Materia, bool, bool, bool), Material>();
        readonly Vector4[] pezzo = new Vector4[Blocco];
        /// <summary>Copie e triangoli dell'ultimo fotogramma, per la scritta di prova.</summary>
        public int Copie { get; private set; }
        public long Triangoli { get; private set; }
        /// <summary>Quante copie per ogni livello di dettaglio.</summary>
        public readonly int[] Usati = new int[3];
        /// <summary>Per le prove: tutti i modelli a questo livello di dettaglio, -1 per lasciarli scegliere da soli.</summary>
        public int forza = -1;

        /// <summary>Sotto questa altezza sullo schermo (0-1) una cosa non fa più ombra.</summary>
        public float ombraMinima = 0.006f;
        /// <summary>Quanto si anticipa il passaggio ai modelli più semplici: 1 come consigliato da Blender.</summary>
        public float dettaglio { get; private set; } = 1;
        /// <summary>Il dettaglio scelto. Ci si arriva piano: con la vista ferma un gradino intero farebbe cambiare tutti i tetti nello stesso momento, mentre la vista si muove non si nota.</summary>
        public float Dettaglio { set { dettaglioScelto = value; if (!deciso) (dettaglio, deciso) = (value, true); } }
        float dettaglioScelto = 1, ultimaVisuale;
        bool deciso;
        Regole.Pt ultimoCentro;
        public void Assesta(float dt, Regole.Pt centro)
        {
            var mossa = Mathf.Abs(visuale - ultimaVisuale) > visuale * .002f || Regole.M.Distance(centro, ultimoCentro) > visuale * .001f;
            (ultimaVisuale, ultimoCentro) = (visuale, centro);
            var passo = dt * (mossa ? .35f : .012f);
            // L'erba e i fiori non si diradano mai sotto gli occhi: solo mentre la vista si muove.
            if (mossa) dettaglio = Mathf.MoveTowards(dettaglio, dettaglioScelto, passo);
            alleggerito = Mathf.MoveTowards(alleggerito, alleggeritoScelto, passo);
        }
        /// <summary>Quanto si toglie ai modelli quando il gioco rallenta, da 0 a 1: prima ai bordi dello schermo, poi via via fino al centro.</summary>
        public float alleggerito { get; private set; }
        public float Alleggerito { set => alleggeritoScelto = value; }
        float alleggeritoScelto;
        /// <summary>Per le misure: non si disegna nessun modello.</summary>
        public bool nascosta;
        /// <summary>Per le prove: se c'è, vi si scrive che cosa si disegna.</summary>
        public List<(string nome, int livello, int copie, int triangoli, bool ombra)> conto;
        /// <summary>Dal mondo allo schermo, per sapere quanto una cosa è vicina al bordo.</summary>
        public Matrix4x4 occhio;
        /// <summary>Altezza di mare visibile, in metri.</summary>
        public float visuale = 46;
        /// <summary>Solo con la telecamera libera: da dove si guarda, e quanti metri entrano nello schermo a una certa distanza.</summary>
        public Vector3 da;
        public Func<float, float> campoA;

        static readonly int IdA = Shader.PropertyToID("_ColoreA"), IdB = Shader.PropertyToID("_ColoreB"), IdC = Shader.PropertyToID("_ColoreC"), IdIstante = Shader.PropertyToID("_Istante"),
            IdColore = Shader.PropertyToID("_CottaColore"), IdRilievo = Shader.PropertyToID("_CottaRilievo"), IdOrm = Shader.PropertyToID("_CottaOrm"),
            IdPose = Shader.PropertyToID("_Pose"), IdVersi = Shader.PropertyToID("_Versi"), IdRighe = Shader.PropertyToID("_Righe"),
            IdPersona = Shader.PropertyToID("_Persona"), IdDa = Shader.PropertyToID("_PersonaDa"), IdSu = Shader.PropertyToID("_PersonaSu");

        public Folla(Catalogo catalogo) { this.catalogo = catalogo; }

        /// <summary>Il livello di dettaglio di un modello. Con la visuale isometrica dipende solo dallo zoom, non dalla distanza.</summary>
        public int Livello(Modello m, float scala = 1, float resta = 1)
        {
            if (forza >= 0) return Mathf.Min(m.livelli.Length - 1, forza);
            var parte = Mathf.Max(m.misura.size.y, Mathf.Max(m.misura.size.x, m.misura.size.z) * 0.7f) * scala * dettaglio * resta / visuale;
            return Mathf.Min(m.livelli.Length - 1, parte > Soglia(m, 1) ? 0 : parte > Soglia(m, 2) ? 1 : parte > Soglia(m, 3) ? 2 : 3);
        }
        /// <summary>Sotto quale parte dello schermo comincia un livello. Un viso o una mano si guardano più di un tetto: le persone restano più a lungo con quello di mezzo.</summary>
        public static float Soglia(Modello m, int livello) => livello == 1 ? .35f : livello == 3 ? .07f : m.pose != null ? .06f : .12f;
        /// <summary>Troppo piccolo per vedersi. Anche con la qualità più bassa non sparisce mai ciò che è alto un centesimo dello schermo: una casa che va e viene si nota.</summary>
        public bool Sparito(Modello m, float scala = 1, float resta = 1) => Mathf.Max(m.misura.size.x, m.misura.size.y, m.misura.size.z) * scala / visuale < Mathf.Min(0.008f, 0.004f / (Mathf.Max(0.5f, dettaglio) * resta));
        /// <summary>I bordi di ciò che si vede, e quanto si allunga l'ombra di una cosa rispetto alla sua altezza.</summary>
        public readonly Plane[] bordi = new Plane[6];
        public float ombra = 1;
        readonly Dictionary<Modello, float> raggi = new Dictionary<Modello, float>();
        float Raggio(Modello m)
        {
            if (!raggi.TryGetValue(m, out var r)) raggi[m] = r = m.misura.center.magnitude + m.misura.extents.magnitude;
            return r * ombra;
        }
        /// <summary>Vero se si vede la cosa o la sua ombra.</summary>
        bool Vede(in Matrix4x4 dove, float raggio)
        {
            float x = dove.m03, y = dove.m13, z = dove.m23;
            raggio *= Mathf.Sqrt(Mathf.Max(dove.m00 * dove.m00 + dove.m10 * dove.m10 + dove.m20 * dove.m20, dove.m01 * dove.m01 + dove.m11 * dove.m11 + dove.m21 * dove.m21));
            for (var i = 0; i < 4; i++)
            {
                var n = bordi[i].normal;
                if (n.x * x + n.y * y + n.z * z + bordi[i].distance < -raggio) return false;
            }
            return true;
        }
        /// <summary>Quanto dettaglio resta a ciò che sta in quel punto: 1 tutto, meno se si sta alleggerendo.</summary>
        public float Resta(Vector3 qui)
        {
            // Con la telecamera libera ciò che è vicino è grande e ciò che è lontano è piccolo.
            if (campoA != null) return visuale / campoA(Vector3.Distance(qui, da)) * (1 - .5f * alleggerito);
            if (alleggerito <= 0) return 1;
            var p = occhio.MultiplyPoint(qui);
            var bordo = Mathf.Clamp01(Mathf.Max(Mathf.Abs(p.x), Mathf.Abs(p.y)));
            return Mathf.Lerp(1, .4f, 2 * alleggerito - (1 - bordo));
        }
        /// <summary>Quanto è vicino quel punto, senza contare ciò che si toglie per alleggerire: decide se una cosa si vede. Ciuffi e cespugli diventano più semplici, ma non spariscono sotto gli occhi.</summary>
        public float Vicino(Vector3 qui) => campoA != null ? visuale / campoA(Vector3.Distance(qui, da)) : 1;

        Gruppo Prendi(Modello m, int livello, bool speciale, bool spettro = false)
        {
            var chiave = (m, livello, speciale, spettro);
            if (!gruppi.TryGetValue(chiave, out var g))
            {
                gruppi[chiave] = g = new Gruppo { modello = m, livello = livello, spettro = spettro };
                if (speciale) { g.a = new List<Vector4>(); g.b = new List<Vector4>(); g.c = new List<Vector4>(); }
                if (m.pose) g.istante = new List<Vector4>();
                if (speciale || m.pose) g.blocco = new MaterialPropertyBlock();
            }
            if (!g.attivo) { g.attivo = true; attivi.Add(g); }
            return g;
        }

        static void Allarga(Gruppo g, int altre)
        {
            if (g.quante + altre <= g.dove.Length) return;
            Array.Resize(ref g.dove, Mathf.Max(g.quante + altre, g.dove.Length * 2));
        }

        /// <summary>Tante copie ferme dello stesso modello.</summary>
        public void Aggiungi(Modello m, int livello, Matrix4x4[] molte, int quante = int.MaxValue)
        {
            quante = Mathf.Min(quante, molte.Length);
            var g = Prendi(m, livello, false);
            Allarga(g, quante);
            var raggio = Raggio(m);
            for (var i = 0; i < quante; i++) if (Vede(molte[i], raggio)) g.dove[g.quante++] = molte[i];
        }

        public void Aggiungi(Modello m, in Matrix4x4 dove, float scala = 1)
        {
            if (!Vede(dove, Raggio(m))) return;
            var g = Prendi(m, Livello(m, scala, Resta(dove.GetColumn(3))), false);
            Allarga(g, 1);
            if (g.istante != null) g.istante.Add(default);
            g.dove[g.quante++] = dove;
        }

        /// <summary>Una copia con i colori del padrone. `momento` è il punto dell'animazione, da 0 a 1.</summary>
        public void Aggiungi(Modello m, in Matrix4x4 dove, float scala, in Colori colori, float momento = 0)
        {
            if (!Vede(dove, Raggio(m))) return;
            var g = Prendi(m, Livello(m, scala, campoA == null ? 1 : Resta(dove.GetColumn(3))), true, colori.spettro);
            Allarga(g, 1);
            g.a.Add(colori.vele); g.b.Add(colori.fascia); g.c.Add(colori.bandiera);
            if (g.istante != null) g.istante.Add(Istante(m, momento));
            g.dove[g.quante++] = dove;
        }

        /// <summary>Una copia animata.</summary>
        public void Anima(Modello m, in Matrix4x4 dove, float scala, float momento)
        {
            if (!Vede(dove, Raggio(m))) return;
            var g = Prendi(m, Livello(m, scala, Resta(dove.GetColumn(3))), false);
            Allarga(g, 1);
            g.istante?.Add(Istante(m, momento));
            g.dove[g.quante++] = dove;
        }

        static Vector4 Istante(Modello m, float momento)
        {
            // Chi gira all'infinito ha in fondo una posa in più, quella di chi sta fermo: momento negativo.
            var pose = m.gira ? m.quante - 1 : m.quante;
            if (momento < 0) return new Vector4(m.quante - 1, m.quante - 1, 0, 0);
            var t = m.gira ? Mathf.Repeat(momento, 1) * pose : Mathf.Clamp01(momento) * (pose - 1);
            var prima = Mathf.Min((int)t, pose - 1);
            return new Vector4(prima, m.gira ? (prima + 1) % pose : Mathf.Min(prima + 1, pose - 1), t - prima, 0);
        }

        /// <summary>I modelli più semplici usano superfici più piccole, senza rilievo. Si spegne solo per misurare.</summary>
        public static bool Leggere = !Opzioni.Ha("superficipiene");

        Material Di(Materia materia, bool padrone, bool pose, bool lontano)
        {
            if (materia == Materia.Persona) padrone = pose = false;
            if (!padrone && !pose && !lontano) return catalogo.Di(materia);
            var chiave = (materia, padrone, pose, lontano);
            if (materiali.TryGetValue(chiave, out var m)) return m;
            m = new Material(catalogo.Di(materia));
            if (padrone) m.EnableKeyword("_PADRONE");
            if (pose) m.EnableKeyword("_POSE");
            if (lontano) m.EnableKeyword("_LONTANO");
            return materiali[chiave] = m;
        }

        readonly Dictionary<Material, Material> spettri = new Dictionary<Material, Material>();
        /// <summary>Lo stesso materiale in trasparenza: le parti chiare restano, attraverso quelle scure si vede il mare.</summary>
        Material Spettro(Material pieno)
        {
            if (!spettri.TryGetValue(pieno, out var m)) spettri[pieno] = m = new Material(pieno);
            m.CopyPropertiesFromMaterial(pieno);
            m.SetFloat("_DaMescola", (float)BlendMode.One); m.SetFloat("_AMescola", (float)BlendMode.OneMinusSrcColor);
            m.SetFloat("_Scrive", 1); m.SetFloat("_Copre", 0);
            m.renderQueue = 3050;
            return m;
        }

        public void Tinta(Materia materia, int proprieta, Color colore)
        {
            catalogo.Di(materia).SetColor(proprieta, colore);
            foreach (var (chiave, m) in materiali) if (chiave.Item1 == materia) m.SetColor(proprieta, colore);
        }

        /// <summary>Disegna tutto e si prepara al fotogramma dopo.</summary>
        public void Disegna(Bounds dove, bool ombre, bool brace)
        {
            Copie = 0; Triangoli = 0;
            // Solo per le misure: tutto si conta e niente si disegna.
            if (nascosta) { foreach (var g in attivi) { g.quante = 0; g.a?.Clear(); g.b?.Clear(); g.c?.Clear(); g.istante?.Clear(); g.attivo = false; } attivi.Clear(); return; }
            Array.Clear(Usati, 0, 3);
            foreach (var g in attivi)
            {
                if (g.quante == 0) continue;
                var l = g.modello.livelli[g.livello];
                var speciale = g.blocco != null;
                if (g.modello.pose)
                {
                    if (g.modello.versi)
                    {
                        g.blocco.SetTexture(IdPose, g.modello.pose);
                        g.blocco.SetTexture(IdVersi, g.modello.versi);
                    }
                    else
                    {
                        g.blocco.SetTexture(IdPersona, g.modello.pose);
                        g.blocco.SetVector(IdDa, g.modello.basso);
                        g.blocco.SetVector(IdSu, g.modello.ampio);
                    }
                    g.blocco.SetFloat(IdRighe, g.modello.righe);
                    if (g.modello.colore)
                    {
                        g.blocco.SetTexture(IdColore, g.modello.colore);
                        g.blocco.SetTexture(IdRilievo, g.modello.rilievo);
                        g.blocco.SetTexture(IdOrm, g.modello.orm);
                    }
                }
                var grande = g.modello.misura.size.magnitude / visuale > ombraMinima;
                for (var k = 0; k < l.materie.Length; k++)
                {
                    var materia = l.materie[k];
                    if (materia == Materia.Brace && !brace) continue;
                    var materiale = Di(materia, g.a != null, g.modello.pose, g.livello >= 3 && Leggere);
                    var rp = new RenderParams(g.spettro ? Spettro(materiale) : materiale)
                    {
                        worldBounds = dove, receiveShadows = true, matProps = g.blocco,
                        shadowCastingMode = ombre && grande && !g.spettro && materia != Materia.Luce && materia != Materia.Brace ? ShadowCastingMode.On : ShadowCastingMode.Off,
                    };
                    for (var da = 0; da < g.quante; da += Blocco)
                    {
                        var n = Mathf.Min(Blocco, g.quante - da);
                        if (speciale)
                        {
                            if (g.a != null) { Passa(g, IdA, g.a, da, n); Passa(g, IdB, g.b, da, n); Passa(g, IdC, g.c, da, n); }
                            if (g.istante != null) Passa(g, IdIstante, g.istante, da, n);
                        }
                        Graphics.RenderMeshInstanced(rp, l.maglia, k, g.dove, n, da);
                    }
                    Triangoli += (long)l.maglia.GetIndexCount(k) / 3 * g.quante;
                }
                Copie += g.quante;
                Usati[Mathf.Min(2, g.livello)] += g.quante;
                conto?.Add((g.modello.name, g.livello, g.quante, Enumerable.Range(0, l.materie.Length).Sum(k => (int)l.maglia.GetIndexCount(k) / 3), ombre && grande));
                g.quante = 0;
                g.a?.Clear(); g.b?.Clear(); g.c?.Clear(); g.istante?.Clear();
            }
            foreach (var g in attivi) g.attivo = false;
            attivi.Clear();
        }

        /// <summary>Una serie di numeri nel blocco ha lunghezza fissa dalla prima volta: si passa sempre intera. Ciò che avanza in fondo nessuna copia lo legge.</summary>
        void Passa(Gruppo g, int id, List<Vector4> da, int inizio, int quanti)
        {
            da.CopyTo(inizio, pezzo, 0, quanti);
            g.blocco.SetVectorArray(id, pezzo);
        }
    }

    public struct Colori { public Vector4 vele, fascia, bandiera; public bool spettro; }
}
