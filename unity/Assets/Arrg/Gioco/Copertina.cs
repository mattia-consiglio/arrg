using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Il poco che serve alla schermata di caricamento: sta a parte perché si legge in un attimo, prima di tutto il resto.</summary>
    public sealed class Copertina : ScriptableObject
    {
        public Texture2D figura;
        /// <summary>Le illustrazioni a tutto schermo: se ne legge solo una, quella che serve.</summary>
        public static Texture2D Illustrazione(bool verticale, bool alta) => Resources.Load<Texture2D>("Caricamento/" + (verticale ? "verticale" : alta ? "orizzontale-alta" : "orizzontale"));
        /// <summary>Le proporzioni dell'illustrazione orizzontale. Quella "alta" è la stessa con altra carta sopra e sotto, per gli schermi meno larghi del telefono: la fa strumenti/caricamento/carta.py.</summary>
        public const float AltaSuLarga = 1152 / 2560f;
        public Font carattere;
    }

    /// <summary>La rotta scritta a penna: quanta strada ha fatto il caricamento. Le misure sono parti dell'illustrazione intera.</summary>
    public sealed class RottaAPenna
    {
        static readonly CultureInfo Conti = CultureInfo.InvariantCulture;
        readonly Texture2D penna, ombra, gocce;
        readonly Inchiostro linea;
        readonly (Inchiostro segno, Vector2 da, Vector2 a)[] colpi;
        readonly (float a, float x, float y, float gradi)[] punti;
        readonly (float da, float a)[] tratti;
        readonly Rect posto, postoX;
        readonly Vector2 puntaPenna, puntaOmbra;
        readonly float largaPenna, largaOmbra;
        readonly List<(Vector2 da, Vector2 a, float nata, float raggio, int quale)> schizzi = new List<(Vector2, Vector2, float, float, int)>();
        float secca, prossimo, fine = -1;
        int spruzzati;

        /// <summary>I tempi del finale: la penna va al primo colpo, lo traccia, va al secondo, lo traccia, ed esce.</summary>
        const float Va1 = .11f, Fa1 = .26f, Va2 = .36f, Fa2 = .51f, Esce = .38f;
        /// <summary>La croce è riempita: il gioco si può aprire.</summary>
        public bool Finita => fine >= Fa2;

        /// <summary>Un segno d'inchiostro che si scrive da un capo all'altro e poi si asciuga.</summary>
        sealed class Inchiostro
        {
            readonly Texture2D base_;
            readonly Material materia;
            readonly RenderTexture foglio;
            public Inchiostro(Shader shader, string nome, Texture2D sotto, string tratti, float bordo, float sfumo)
            {
                Texture2D T(string n) => Resources.Load<Texture2D>(nome + n);
                materia = new Material(shader);
                var percorso = T(tratti == "" ? "percorso" : tratti + "percorso");
                base_ = sotto != null ? sotto : percorso;
                materia.SetTexture("_Percorso", percorso);
                materia.SetTexture("_Bagnata", T((tratti == "" ? "tratti-" : tratti) + "bagnata"));
                materia.SetTexture("_Asciutta", T((tratti == "" ? "tratti-" : tratti) + "asciutta"));
                materia.SetFloat("_Bordo", bordo);
                materia.SetFloat("_Sfumo", sfumo);
                materia.SetFloat("_Sotto", sotto != null ? 1 : 0);
                foglio = new RenderTexture(base_.width, base_.height, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            }
            public void Disegna(Rect r, float avanza, float secca, Color tinta)
            {
                materia.SetFloat("_Avanza", avanza);
                materia.SetFloat("_Secca", secca);
                var prima = RenderTexture.active;
                Graphics.Blit(base_, foglio, materia);
                RenderTexture.active = prima;
                GUI.DrawTexture(r, foglio, ScaleMode.StretchToFill, true, 0, tinta, 0, 0);
            }
            public void Butta() { foglio.Release(); Object.Destroy(foglio); Object.Destroy(materia); }
        }

        public static RottaAPenna Leggi(bool verticale)
        {
            var nome = "Caricamento/" + (verticale ? "verticale-" : "orizzontale-");
            return Resources.Load<Shader>("Caricamento/Inchiostro") is Shader s && s.isSupported && Resources.Load<TextAsset>(nome + "linea") is TextAsset t && Resources.Load<TextAsset>("Caricamento/penna") is TextAsset p ? new RottaAPenna(nome, s, t.text, p.text) : null;
        }

        /// <summary>Le righe "colpo 1 da x y a x y".</summary>
        static IEnumerable<(Vector2 da, Vector2 a)> Colpi(string testo) => testo.Split('\n').Select(r => r.Split(new[] { ' ', '\t', '\r' }, System.StringSplitOptions.RemoveEmptyEntries)).Where(r => r.Length == 8 && r[0] == "colpo")
            .Select(r => { float N(int i) => float.Parse(r[i], Conti); return (new Vector2(N(3), N(4)), new Vector2(N(6), N(7))); });

        static IEnumerable<(string nome, float[] n)> Righe(string testo) => testo.Split('\n').Where(r => !r.StartsWith("colpo")).Select(r => r.Split(new[] { ' ', '\t', '\r' }, System.StringSplitOptions.RemoveEmptyEntries)).Where(r => r.Length > 1).Select(r => (r[0], r.Skip(1).Select(x => float.Parse(x, Conti)).ToArray()));

        RottaAPenna(string nome, Shader shader, string linea, string misure)
        {
            Texture2D T(string n) => Resources.Load<Texture2D>(n);
            (penna, ombra, gocce) = (T("Caricamento/penna"), T("Caricamento/penna-ombra"), T("Caricamento/gocce"));
            this.linea = new Inchiostro(shader, nome, T(nome + "manca"), "", .004f, .16f);
            var righe = Righe(linea).ToArray();
            posto = righe.Where(r => r.nome == "riquadro").Select(r => new Rect(r.n[0], r.n[1], r.n[2], r.n[3])).First();
            postoX = righe.Where(r => r.nome == "riquadro_x").Select(r => new Rect(r.n[0], r.n[1], r.n[2], r.n[3])).First();
            colpi = Colpi(linea).Select((c, i) => (new Inchiostro(shader, nome, null, $"x{i + 1}-", .02f, 1000), c.da, c.a)).ToArray();
            punti = righe.Where(r => r.nome == "punto").Select(r => (r.n[0], r.n[1], r.n[2], r.n[3])).ToArray();
            tratti = righe.Where(r => r.nome == "tratto").Select(r => (r.n[0], r.n[1])).ToArray();
            foreach (var (k, n) in Righe(misure))
                if (k == "punta_penna") puntaPenna = new Vector2(n[0], n[1]);
                else if (k == "punta_ombra") puntaOmbra = new Vector2(n[0], n[1]);
                else if (k == "larga_penna") largaPenna = n[0];
                else if (k == "larga_ombra") largaOmbra = n[0];
        }

        public void Butta() { linea.Butta(); foreach (var c in colpi) c.segno.Butta(); }

        (Vector2 dove, float gradi) Punto(float t)
        {
            var i = 0;
            while (i < punti.Length - 2 && punti[i + 1].a < t) i++;
            var (p, q) = (punti[i], punti[i + 1]);
            var f = Mathf.InverseLerp(p.a, q.a, t);
            return (new Vector2(Mathf.Lerp(p.x, q.x, f), Mathf.Lerp(p.y, q.y, f)), Mathf.Lerp(p.gradi, q.gradi, f));
        }

        /// <param name="tutta">Dove sta sullo schermo l'illustrazione intera, anche la parte tagliata.</param>
        /// <param name="avanza">Il caricamento, da 0 a 1.</param>
        /// <param name="con">Il colore giusto per lo schermo, con la trasparenza di adesso.</param>
        public void Disegna(Rect tutta, float w, float h, float avanza, float ora, float dt, System.Func<Color, Color> con)
        {
            // Dove lo schermo è più stretto dell'illustrazione la rotta si rimpicciolisce attorno al suo centro, per vedersi sempre intera.
            var r = new Rect(tutta.x + posto.x * tutta.width, tutta.y + posto.y * tutta.height, posto.width * tutta.width, posto.height * tutta.height);
            var k = Mathf.Min(1, w * .96f / r.width);
            if (r.xMin < w * .02f || r.xMax > w * .98f || k < 1) r = new Rect((w - r.width * k) / 2, r.center.y - r.height * k / 2, r.width * k, r.height * k);
            Vector2 Qui(Vector2 p) => new Vector2(r.x + (p.x - posto.x) / posto.width * r.width, r.y + (p.y - posto.y) / posto.height * r.height);
            var lato = Mathf.Min(tutta.width, tutta.height) * k;
            secca = Mathf.MoveTowards(secca, avanza >= 1 ? 1.15f : avanza, dt * Mathf.Max(.12f, (avanza - secca) / .9f + (avanza >= 1 ? .4f : 0)));
            linea.Disegna(r, avanza >= 1 ? 1.03f : avanza * 1.03f, avanza <= 0 ? -1 : secca, con(Color.white));
            fine = avanza < 1 ? -1 : fine < 0 ? 0 : fine + dt;
            float Colpo(float da, float a) { var v = Mathf.Clamp01((fine - da) / (a - da)); return v * v * (1.6f - .6f * v); }
            var x = new Rect(Qui(postoX.min), Vector2.zero) { max = Qui(postoX.max) };
            var fatti = new[] { Colpo(Va1, Fa1), Colpo(Va2, Fa2) };
            for (var i = 0; i < 2; i++)
                if (fatti[i] > 0) colpi[i].segno.Disegna(x, 1.03f * fatti[i], (.5f - Mathf.Exp(-(fine - (i == 0 ? Va1 : Va2)) / 1.1f)) * 1000, con(Color.white));

            var (dove, gradi) = Punto(Mathf.Min(avanza, 1));
            var scrive = avanza < 1 && tratti.Any(t => avanza >= t.da && avanza <= t.a);
            float alza = 0, giro = gradi * .55f + 9 - 20 * avanza + 2.2f * Mathf.Sin(2.1f * ora) + 1.3f * Mathf.Sin(5.3f * ora + 1) + (scrive ? 1.5f * Mathf.Sin(17 * ora) : 0);
            for (var i = 0; i < tratti.Length - 1; i++) if (avanza > tratti[i].a && avanza < tratti[i + 1].da) alza = Mathf.Sin(Mathf.PI * Mathf.InverseLerp(tratti[i].a, tratti[i + 1].da, avanza)) * .014f;
            var punta = Qui(dove);
            if (fine >= 0)
            {
                // Da un posto all'altro per aria, con partenza e arrivo morbidi.
                void Aria(float da, float a, Vector2 p, Vector2 q, float g0, float g1)
                {
                    var u = Mathf.Clamp01((fine - da) / (a - da)); u = u * u * (3 - 2 * u);
                    (punta, giro, alza) = (Vector2.Lerp(p, q, u), Mathf.Lerp(g0, g1, u), .018f * Mathf.Sin(Mathf.PI * u));
                }
                Vector2 a1 = Qui(colpi[0].da), b1 = Qui(colpi[0].a), a2 = Qui(colpi[1].da), b2 = Qui(colpi[1].a);
                if (fine < Va1) Aria(0, Va1, Qui(dove), a1, giro, 6);
                else if (fine < Fa1) (punta, giro) = (Vector2.Lerp(a1, b1, fatti[0]), Mathf.Lerp(6, 1, fatti[0]));
                else if (fine < Va2) Aria(Fa1, Va2, b1, a2, 1, 9);
                else if (fine < Fa2) (punta, giro) = (Vector2.Lerp(a2, b2, fatti[1]), Mathf.Lerp(9, 14, fatti[1]));
                else { var via = Mathf.Pow((fine - Fa2) / Esce, 1.5f); (punta, giro, alza) = (b2 + new Vector2(.3f, -.04f) * via * lato, 14 - 30 * via, .16f * via); }
                // In fondo a ogni colpo partono tre goccioline nel verso del tratto.
                for (; spruzzati < (fine >= Fa2 ? 2 : fine >= Fa1 ? 1 : 0); spruzzati++)
                {
                    Vector2 giu = spruzzati == 0 ? b1 : b2, verso = (giu - (spruzzati == 0 ? a1 : a2)).normalized;
                    for (var i = 0; i < 3; i++) schizzi.Add((giu, giu + (verso + Random.insideUnitCircle * .5f) * lato * Random.Range(.012f, .03f), ora, lato / 720 * Random.Range(1f, 3f), Random.Range(0, 20)));
                }
            }
            alza *= lato;
            if (scrive && ora > prossimo)
            {
                prossimo = ora + Random.Range(.06f, .14f);
                for (var i = Random.Range(0, 3); i > 0; i--) schizzi.Add((punta, punta + Random.insideUnitCircle * lato * .03f, ora, lato / 720 * Random.Range(1f, 3f), Random.Range(0, 20)));
            }
            schizzi.RemoveAll(x => ora - x.nata > 2);
            foreach (var g in schizzi)
            {
                float eta = ora - g.nata, resta = g.quale % 5 == 0 ? .25f : 0, c = Mathf.Max(resta * Mathf.Clamp01((2 - eta) * 2), 1 - eta / 1.4f);
                var p = Vector2.Lerp(g.da, g.a, Mathf.Sqrt(Mathf.Clamp01(eta / .16f)));
                GUI.color = con(new Color(1, 1, 1, Mathf.Clamp01(c)));
                GUI.DrawTextureWithTexCoords(new Rect(p.x - g.raggio * 1.6f, p.y - g.raggio * 1.6f, g.raggio * 3.2f, g.raggio * 3.2f), gocce, new Rect(g.quale % 4 / 4f, 0, .25f, 1), true);
            }
            GUI.color = Color.white;
            if (fine > Fa2 + .9f) return;
            var colore = con(Color.white);
            void Figura(Texture2D f, float larga, Vector2 perno, Vector2 p)
            {
                float fw = larga * lato, fh = fw * f.height / f.width;
                var era = GUI.matrix;
                GUIUtility.RotateAroundPivot(-giro, p);
                GUI.DrawTexture(new Rect(p.x - perno.x * fw, p.y - perno.y * fh, fw, fh), f, ScaleMode.StretchToFill, true, 0, colore, 0, 0);
                GUI.matrix = era;
            }
            Figura(ombra, largaOmbra, puntaOmbra, punta + new Vector2(alza, alza * .55f - alza));
            Figura(penna, largaPenna, puntaPenna, punta + new Vector2(0, -alza));
        }
    }

    /// <summary>Una figura che galleggia piano sopra l'illustrazione. Le misure sono parti dell'illustrazione intera.</summary>
    public sealed class Galleggia
    {
        Texture2D figura;
        float x, y, larga, alta, diLato, inAlto, gradi, periodo, fase;

        /// <summary>Le righe di `livelli.txt`: nome, x, y, larghezza, altezza, di quanto si sposta di lato e in alto, di quanti gradi dondola, in quanti secondi.</summary>
        public static Galleggia[] Leggi(bool verticale)
        {
            var foglio = Resources.Load<TextAsset>("Caricamento/livelli");
            var inizio = verticale ? "verticale-" : "orizzontale-";
            return foglio == null ? new Galleggia[0] : foglio.text.Split('\n').Select(r => r.Split(new[] { ' ', '\t', '\r' }, System.StringSplitOptions.RemoveEmptyEntries)).Where(r => r.Length > 8 && r[0].StartsWith(inizio)).Select((r, i) =>
            {
                float N(int k) => float.Parse(r[k], CultureInfo.InvariantCulture);
                return new Galleggia { figura = Resources.Load<Texture2D>("Caricamento/" + r[0]), x = N(1), y = N(2), larga = N(3), alta = N(4), diLato = N(5), inAlto = N(6), gradi = N(7), periodo = N(8), fase = i * 1.7f };
            }).Where(l => l.figura != null).ToArray();
        }

        /// <param name="tutta">Dove sta sullo schermo l'illustrazione intera, anche la parte tagliata.</param>
        /// <param name="quanto">Da 0, ferma, a 1.</param>
        public void Disegna(Rect tutta, float ora, float quanto, Color tinta)
        {
            var giro = ora * 2 * Mathf.PI / periodo;
            var r = new Rect(tutta.x + (x + diLato * quanto * Mathf.Sin(giro + fase)) * tutta.width, tutta.y + (y + inAlto * quanto * Mathf.Sin(giro * .77f + fase * 2)) * tutta.height, larga * tutta.width, alta * tutta.height);
            var prima = GUI.matrix;
            GUIUtility.RotateAroundPivot(gradi * quanto * Mathf.Sin(giro * .9f + fase), r.center);
            GUI.DrawTexture(r, figura, ScaleMode.StretchToFill, true, 0, tinta, 0, 0);
            GUI.matrix = prima;
        }
    }
}
