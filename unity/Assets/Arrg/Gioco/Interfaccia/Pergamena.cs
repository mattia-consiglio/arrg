using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;

namespace Arrg.Gioco
{
    /// <summary>
    /// I menu: sulla nebbia stanno nome, oro e schede, e ciò che si legge e si tocca sta su un foglio di pergamena strappata.
    /// Il contorno è una maglia calcolata sulla misura vera, quindi non si stira e non ha giunte: la carta è una figura sola che si ripete,
    /// e il bruno del bordo sta nei colori dei vertici.
    /// </summary>
    public static class Pergamena
    {
        /// <summary>Quanti punti copre una ripetizione della carta, quanto è tondo l'angolo, e quanto spazio resta tra il bordo del foglio e ciò che scorre.</summary>
        const float Carta = 480, Raggio = 5, Lati = 17;
        static Texture2D carta;
        static Texture2D Figura => carta != null ? carta : carta = Resources.Load<Texture2D>("Pergamena/carta");

        // --- I pezzi ---

        /// <summary>Un nome grande e, accanto, una parola piccola come il livello. Il titolo può portarla con sé dopo due spazi.</summary>
        public static Nodo Insegna(string titolo, string accanto = null)
        {
            var pezzi = titolo.Split(new[] { "  <size=80%>" }, System.StringSplitOptions.None);
            if (pezzi.Length > 1) accanto = pezzi[1].Replace("</size>", "");
            return D("insegna-nome", T(pezzi[0], "titolo"), accanto == null ? null : T(accanto, "piccolo"));
        }

        /// <summary>In alto, sulla nebbia. Con il telefono di lato sta tutto su una riga, altrimenti le schede vanno sotto.</summary>
        public static Nodo Testata(string titolo, Nodo chiudi, Nodo lato, Nodo linguette, bool stretta = false) =>
            Schermo.Basso && !stretta ? D("testata", Insegna(titolo), linguette, lato, chiudi) : D("testata", D("testata-riga", Insegna(titolo), lato, chiudi), linguette);

        public static Nodo Pagina(string chiave, params Nodo[] dentro) =>
            D("pagina", Strappato(), Lista("corpo", dentro).Chiave("corpo " + chiave).Vivo(Barra), Disegno("pagina-sfuma", Sfuma).Vivo(Continua));

        /// <summary>Il foglio dietro a una carta piccola; sulla mappa, di lato, con una macchia di nebbia attorno.</summary>
        public static Nodo Foglietto() => Tutti(D("macchia dietro"), Strappato());
        static Nodo Strappato() => Disegno("strappato", Foglio).Vivo(Fermo); // si ridisegna solo quando cambia misura

        static void Fermo(VisualElement e) { }

        /// <summary>La barra di scorrimento si vede solo mentre si scorre.</summary>
        /// <summary>In un riquadro basso la barra resta: una riga nascosta sotto il bordo altrimenti non si indovina.</summary>
        internal static void BarraFissa(VisualElement e)
        {
            if (!(e is ScrollView l)) return;
            var nuovo = l.contentContainer.layout.height - l.contentViewport.layout.height > 1 ? 1 : 0;
            if (l.verticalScroller.style.opacity.keyword != StyleKeyword.Undefined || l.verticalScroller.style.opacity.value != nuovo) l.verticalScroller.style.opacity = nuovo;
        }
        internal static void Barra(VisualElement e)
        {
            if (!(e is ScrollView l)) return;
            var b = l.verticalScroller;
            var prima = b.userData is float y ? y : l.scrollOffset.y;
            var ora = l.scrollOffset.y;
            b.userData = ora;
            var chiaro = b.style.opacity.keyword == StyleKeyword.Undefined ? b.style.opacity.value : 0;
            var nuovo = Mathf.Abs(ora - prima) > .1f ? 1 : Mathf.Max(0, chiaro - Time.unscaledDeltaTime * 1.6f);
            if (nuovo != chiaro || b.style.opacity.keyword != StyleKeyword.Undefined) b.style.opacity = nuovo;
        }

        /// <summary>In fondo le righe sfumano finché c'è altro da leggere.</summary>
        internal static void Continua(VisualElement e)
        {
            if (!(e.parent?.Q<ScrollView>(className: "corpo") is ScrollView l)) return;
            var resta = l.contentContainer.layout.height - l.contentViewport.layout.height;
            var quanto = resta > 1 ? Mathf.Clamp01((resta - l.scrollOffset.y) / 8) : 0;
            if (e.resolvedStyle.opacity != quanto) e.style.opacity = quanto;
        }

        // --- Il foglio ---

        static float Caso(int i, int seme)
        {
            unchecked
            {
                int h = i * 374761393 + seme * 668265263;
                h = (h ^ (int)((uint)h >> 13)) * 1274126177;
                return (uint)(h ^ (int)((uint)h >> 16)) / 4294967296f;
            }
        }

        /// <summary>Rumore morbido che, fatto il giro del foglio, torna da dove era partito.</summary>
        static float Onda(float s, float giro, float passo, int seme)
        {
            int n = Mathf.Max(3, Mathf.RoundToInt(giro / passo));
            float x = s / giro * n;
            int i = Mathf.FloorToInt(x);
            float f = x - i, k = f * f * (3 - 2 * f);
            return Mathf.Lerp(Caso(i % n, seme), Caso((i + 1) % n, seme), k);
        }

        static float Strappo(float s, float giro) => 9 * (.45f * Onda(s, giro, 34, 1) + .3f * Onda(s, giro, 13, 2) + .25f * Onda(s, giro, 5, 3));

        // Ogni giro: quanto è dentro, quanto segue lo strappo, colore. Il primo è trasparente e ammorbidisce il bordo.
        static readonly (float dentro, float segue, Color32 tinta)[] Giri =
        {
            (0, 1, new Color32(150, 104, 66, 0)), (.9f, 1, new Color32(150, 104, 66, 255)), (2.4f, .9f, new Color32(214, 178, 134, 255)),
            (9, .5f, new Color32(240, 224, 200, 255)), (18, 0, new Color32(255, 255, 255, 255)),
        };

        static Vertex Punto(Vector2 p, Color32 c, Vector2 da = default) => new Vertex { position = new Vector3(p.x, p.y, Vertex.nearZ), tint = c, uv = new Vector2((p.x + da.x) / Carta, 1 - (p.y + da.y) / Carta) };

        static void Foglio(MeshGenerationContext x)
        {
            float w = x.visualElement.contentRect.width, h = x.visualElement.contentRect.height;
            if (!(w > 50) || !(h > 50) || Figura == null) return;
            var punti = new List<(Vector2 p, Vector2 n, float s)>();
            float arco = Mathf.PI * Raggio / 2, giro = 2 * (w + h) - 8 * Raggio + 4 * arco, fatto = 0;
            foreach (var (da, d, l) in new[]
            {
                (new Vector2(Raggio, 0), new Vector2(1, 0), w - 2 * Raggio), (new Vector2(w, Raggio), new Vector2(0, 1), h - 2 * Raggio),
                (new Vector2(w - Raggio, h), new Vector2(-1, 0), w - 2 * Raggio), (new Vector2(0, h - Raggio), new Vector2(0, -1), h - 2 * Raggio),
            })
            {
                var n = new Vector2(-d.y, d.x);
                int passi = Mathf.CeilToInt(l / 2.5f);
                for (int i = 0; i < passi; i++) punti.Add((da + d * (l * i / passi), n, fatto + l * i / passi));
                fatto += l;
                var centro = da + d * l + n * Raggio;
                for (int i = 0; i < 4; i++)
                {
                    float a = Mathf.PI / 8 * i;
                    var m = n * Mathf.Cos(a) - d * Mathf.Sin(a);
                    punti.Add((centro - m * Raggio, m, fatto + arco * i / 4));
                }
                fatto += arco;
            }
            int q = punti.Count, g = Giri.Length;
            var maglia = x.Allocate(q * g + 1, (q * (g - 1) * 2 + q) * 3, Figura);
            foreach (var (dentro, segue, tinta) in Giri)
                foreach (var (p, n, s) in punti)
                {
                    // Verso l'interno senza mai scavalcare il lato vicino: agli angoli i giri si fermano sulla diagonale e non si incrociano.
                    float o = dentro + Strappo(s, giro) * segue;
                    var v = p + n * o;
                    maglia.SetNextVertex(Punto(new Vector2(Mathf.Clamp(v.x, o, w - o), Mathf.Clamp(v.y, o, h - o)), tinta));
                }
            maglia.SetNextVertex(Punto(new Vector2(w / 2, h / 2), new Color32(255, 255, 255, 255)));
            void Tre(int a, int b, int c) { maglia.SetNextIndex((ushort)a); maglia.SetNextIndex((ushort)b); maglia.SetNextIndex((ushort)c); }
            for (int r = 0; r < g - 1; r++)
                for (int i = 0; i < q; i++)
                {
                    int j = (i + 1) % q, a = r * q + i, b = r * q + j, c = a + q, e = b + q;
                    Tre(a, b, e); Tre(a, e, c);
                }
            for (int i = 0; i < q; i++) Tre((g - 1) * q + i, (g - 1) * q + (i + 1) % q, q * g);
        }

        /// <summary>Una striscia della stessa carta, nello stesso punto, che da niente diventa piena.</summary>
        internal static void Sfuma(MeshGenerationContext x)
        {
            var e = x.visualElement;
            float w = e.contentRect.width, h = e.contentRect.height;
            if (!(w > 1) || !(h > 1) || Figura == null) return;
            var m = x.Allocate(4, 6, Figura);
            var da = e.layout.position;
            Color32 vuoto = new Color32(255, 255, 255, 0), pieno = new Color32(240, 224, 200, 255); // in fondo la carta è già un po' bruna
            m.SetNextVertex(Punto(Vector2.zero, vuoto, da)); m.SetNextVertex(Punto(new Vector2(w, 0), vuoto, da)); m.SetNextVertex(Punto(new Vector2(w, h), pieno, da)); m.SetNextVertex(Punto(new Vector2(0, h), pieno, da));
            foreach (var i in new ushort[] { 0, 1, 2, 0, 2, 3 }) m.SetNextIndex(i);
        }
    }

    public sealed partial class Schermo
    {
        /// <summary>La nebbia dietro i menu: una sola per tutti, così cambiando scheda resta ferma.</summary>
        readonly VisualElement stratoMenu = new VisualElement { pickingMode = PickingMode.Ignore }, campione = new VisualElement { pickingMode = PickingMode.Ignore };
        Foschia nebbiaMenu;
        VisualElement menu;
        float menuDa, menuVia = -9, menuProfondo, menuNotte;
        bool menuInPiedi;

        void PreparaMenu()
        {
            stratoMenu.AddToClassList("strato");
            nebbiaMenu = new Foschia();
            stratoMenu.Add(nebbiaMenu);
            // Un menu in miniatura, quasi invisibile, sotto la schermata di caricamento: così il primo vero non fa aspettare.
            campione.AddToClassList("campione");
            Ui.Applica(campione, D("scheda pergamena", Pergamena.Testata("Arrg  <size=80%>Liv 0</size>", null, null, null), Pergamena.Pagina("prova", T("Arrg", "capo"), D("voce", T("12"), B("", null, T("12")), B("fuoco", null, T("12"))))));
            stratoMenu.Add(campione);
            stratoMenu.style.opacity = .004f;
            radice.Add(stratoMenu);
        }

        /// <summary>Quale menu è sullo schermo adesso. In battaglia e in porto la carta in basso resta senza nebbia, che coprirebbe le navi.</summary>
        void CercaMenu()
        {
            var ora = sotto.Q(className: "scheda");
            if (ora != null && ora.ClassListContains("isola")) ora = null;
            if (ora == null) ora = sotto.Q(className: "fianco") ?? (InPiedi && s.vista.Mappa > .5f ? sotto.Q(className: "carta") : null);
            if (ora != null && menu == null && Time.unscaledTime - menuVia > .25f) { menuDa = Time.unscaledTime; menuProfondo = 0; menuNotte = partita.cielo.Buio; }
            if (ora == null && menu != null) menuVia = Time.unscaledTime;
            if (menu != null && ora != menu) (menu.style.opacity, menu.style.translate) = (StyleKeyword.Null, StyleKeyword.Null);
            menu = ora;
            radice.EnableInClassList("in-mappa-ora", s.vista.Mappa > .5f);
        }

        void MuoviMenu(float scala)
        {
            if (campione.parent != null)
            {
                if (scalda > 0) return;
                campione.RemoveFromHierarchy();
                stratoMenu.style.opacity = 1;
            }
            float ora = Time.unscaledTime, w = Screen.width / scala, h = Screen.height / scala, uscita = menu != null ? 0 : Mathf.Clamp01((ora - menuVia) / .25f);
            stratoMenu.style.display = menu == null && uscita >= 1 ? DisplayStyle.None : DisplayStyle.Flex;
            if (menu == null && uscita >= 1) return;
            if (menu != null)
            {
                var posto = menu.parent.worldBound.position + menu.layout.position;
                if (float.IsNaN(posto.x) || float.IsNaN(menu.layout.width) || menu.layout.width < 1) return;
                var fondo = InPiedi ? h - posto.y + (menu.ClassListContains("carta") ? 14 : 0) : w - posto.x;
                // Passando da un menu a un altro più alto la nebbia lo segue, senza saltare.
                menuProfondo = menuProfondo == 0 || menuInPiedi != InPiedi ? fondo : Mathf.MoveTowards(menuProfondo, fondo, Mathf.Max(60, Mathf.Abs(fondo - menuProfondo) * 12) * Time.unscaledDeltaTime);
                menuInPiedi = InPiedi;
            }
            float dentro = Piano3((ora - menuDa) / Sale) * (1 - uscita * uscita), via = Mathf.Min(menuProfondo * .55f, 260) * (1 - dentro);
            var (su, giu, _) = Nebbie(menuNotte);
            nebbiaMenu.Misura(menuInPiedi ? w : h, menuProfondo, true, !menuInPiedi && !Basso, su, giu);
            nebbiaMenu.Scorri(partita.scelte.InRisparmio ? 0 : ora);
            (nebbiaMenu.style.left, nebbiaMenu.style.top) = menuInPiedi ? (0, h - menuProfondo) : (w - menuProfondo, h);
            nebbiaMenu.style.rotate = new Rotate(menuInPiedi ? 0 : -90);
            nebbiaMenu.style.translate = menuInPiedi ? new Translate(0, via) : new Translate(via, 0);
            nebbiaMenu.style.opacity = Mathf.Clamp01(dentro * 4);
            if (menu == null) return;
            if (dentro < 1) { menu.style.opacity = dentro; menu.style.translate = menuInPiedi ? new Translate(0, via) : new Translate(via, 0); }
            else if (menu.style.opacity.keyword == StyleKeyword.Undefined) (menu.style.opacity, menu.style.translate) = (StyleKeyword.Null, StyleKeyword.Null);
        }
    }
}
