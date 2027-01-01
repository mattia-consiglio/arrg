using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;

namespace Arrg.Gioco
{
    /// <summary>
    /// La nebbia blu delle finestre. È disegnata come se salisse dal basso: in orizzontale si gira tutta di un quarto ed entra da destra.
    /// Strisce e nuvole si disegnano una volta sola, poi scorrono spostandosi.
    /// </summary>
    public sealed class Foschia : VisualElement
    {
        sealed class Striscia : VisualElement
        {
            readonly Texture2D figura;
            readonly bool capovolta;
            readonly float opaca;
            public Color colore;
            public float passo;
            /// <summary>Quanto è alta una ripetizione: zero se la figura è stesa su tutta l'altezza.</summary>
            public float alto;
            public Striscia(string nome, float opaca, bool capovolta = false)
            {
                (figura, this.opaca, this.capovolta) = (Resources.Load<Texture2D>("Bruma/" + nome), opaca, capovolta);
                pickingMode = PickingMode.Ignore;
                usageHints = UsageHints.DynamicTransform;
                style.position = Position.Absolute;
                generateVisualContent += Disegna;
            }
            public void Posa(float lungo, float su, float altezza, float passo, float alto, Color colore)
            {
                (style.left, style.top, style.width, style.height) = (-passo, su, lungo + passo * 2, altezza);
                if (this.colore == colore && this.passo == passo && this.alto == alto) return;
                (this.colore, this.passo, this.alto) = (colore, passo, alto);
                MarkDirtyRepaint();
            }
            public void Scorri(float quanto) => style.translate = new Translate(passo > 0 ? Mathf.Repeat(quanto, passo) : 0, 0);
            void Disegna(MeshGenerationContext x)
            {
                float w = contentRect.width, h = contentRect.height;
                if (!(w > 1) || !(h > 1) || figura == null || passo <= 0) return;
                var m = x.Allocate(4, 6, figura);
                Color c = colore;
                c.a *= opaca;
                float u = w / passo, cima = capovolta ? 0 : 1, fondo = alto > 0 ? 1 - h / alto : 1 - cima;
                void V(float a, float b, float s, float t) => m.SetNextVertex(new Vertex { position = new Vector3(a, b, Vertex.nearZ), tint = c, uv = new Vector2(s, t) });
                V(0, 0, 0, cima); V(w, 0, u, cima); V(w, h, u, fondo); V(0, h, 0, fondo);
                foreach (var i in new ushort[] { 0, 1, 2, 0, 2, 3 }) m.SetNextIndex(i);
            }
        }

        readonly Striscia lontana = new Striscia("orlo-b", .8f), vicina = new Striscia("orlo-a", 1), ferma = new Striscia("orlo-a", 1, true), nuvole = new Striscia("nuvole", .035f);
        readonly VisualElement corpo = new VisualElement { pickingMode = PickingMode.Ignore };
        Color su, giu;
        static readonly Color Nuvola = Tinte.Hex(0xbfe6ea);

        public Foschia()
        {
            pickingMode = PickingMode.Ignore;
            usageHints = UsageHints.DynamicTransform;
            style.position = Position.Absolute;
            style.transformOrigin = new TransformOrigin(0, 0);
            corpo.style.position = Position.Absolute;
            corpo.generateVisualContent += x =>
            {
                float w = corpo.contentRect.width, h = corpo.contentRect.height;
                if (!(w > 1) || !(h > 1)) return;
                var m = x.Allocate(4, 6);
                void V(float a, float b, Color c) => m.SetNextVertex(new Vertex { position = new Vector3(a, b, Vertex.nearZ), tint = c });
                V(0, 0, su); V(w, 0, su); V(w, h, giu); V(0, h, giu);
                foreach (var i in new ushort[] { 0, 1, 2, 0, 2, 3 }) m.SetNextIndex(i);
            };
            foreach (var e in new VisualElement[] { lontana, vicina, corpo, nuvole, ferma }) Add(e);
        }

        /// <summary>Quanto è lunga la riva della nebbia, quanto è profondo il corpo, e quanto sporgono gli orli.</summary>
        public void Misura(float lungo, float fondo, bool bassa, bool computer, Color su, Color giu)
        {
            if (su != this.su || giu != this.giu) { (this.su, this.giu) = (su, giu); corpo.MarkDirtyRepaint(); }
            (corpo.style.left, corpo.style.top, corpo.style.width, corpo.style.height) = (-2, 0, lungo + 4, fondo + 2);
            if (bassa) { lontana.Posa(lungo, -84, 100, 760, 0, su); vicina.Posa(lungo, -62, 76, 600, 0, su); ferma.Posa(lungo, 0, 76, 600, 0, su); }
            else { lontana.Posa(lungo, -150, 176, 760, 0, su); vicina.Posa(lungo, -124, 150, 600, 0, su); ferma.Posa(lungo, 0, 130, 600, 0, su); }
            var nuvola = computer ? 860 : 420;
            nuvole.Posa(lungo, 0, fondo + 2, nuvola, nuvola, Nuvola);
        }

        /// <summary>Quasi ferma: si nota solo se la si guarda.</summary>
        public void Scorri(float t) { vicina.Scorri(t * 6); lontana.Scorri(-t * 5.8f); nuvole.Scorri(t * 3); }
    }

    public sealed partial class Schermo
    {
        /// <summary>Una finestra nella nebbia: in testa ciò che resta fermo, in mezzo ciò che può scorrere, in fondo i pulsanti.</summary>
        sealed class Velata
        {
            public string chiave;
            public Nodo[] testa, mezzo;
            public Nodo piede, sopra;
            /// <summary>Scurisce il gioco e ne ferma i tocchi.</summary>
            public bool velo = true, dialogo;
        }
        /// <summary>Quella da mostrare adesso: se sono più d'una vince l'ultima chiesta.</summary>
        Velata chiesta;
        Velata mostrata;

        const float Velo = .56f, Sale = .48f, Scende = .4f;
        readonly VisualElement bruma = new VisualElement { pickingMode = PickingMode.Ignore }, brumaVelo = new VisualElement(), brumaSopra = new VisualElement { pickingMode = PickingMode.Ignore }, brumaTesti = new VisualElement { pickingMode = PickingMode.Ignore };
        Foschia foschia;
        /// <summary>Quanti punti dell'interfaccia vale un punto dello stile.</summary>
        float brumaK = 1;
        /// <summary>In orizzontale le battute stanno su una macchia di nebbia, tra i due ritratti.</summary>
        readonly VisualElement macchia = new VisualElement { pickingMode = PickingMode.Ignore };
        float brumaDa, testiDa, chiusaDa, profonda, notte;
        bool esce, inPiediPrima, davanti;

        void PreparaBruma()
        {
            foschia = new Foschia();
            bruma.AddToClassList("strato");
            bruma.style.transformOrigin = new TransformOrigin(0, 0);
            brumaVelo.AddToClassList("strato");
            brumaSopra.AddToClassList("strato");
            brumaTesti.AddToClassList("bruma-testi");
            macchia.AddToClassList("macchia");
            macchia.style.position = Position.Absolute;
            macchia.usageHints = UsageHints.DynamicTransform;
            foreach (var e in new[] { brumaVelo, brumaSopra, macchia, foschia, brumaTesti }) bruma.Add(e);
            radice.Add(bruma);
            // Una volta quasi invisibile sotto la schermata di caricamento: così la prima finestra vera non fa aspettare.
            Ui.Applica(brumaTesti, T("Arrg", "bruma-titolo"), T("Arrg", "bruma-riga"), T("<b>12</b>"));
            bruma.style.opacity = .004f;
            scalda = 4;
        }
        int scalda;

        Nodo Bruma(string chiave, Nodo[] testa, Nodo[] mezzo, Nodo piede, Nodo sopra = null, bool velo = true, bool dialogo = false)
        {
            chiesta = new Velata { chiave = chiave, testa = testa, mezzo = mezzo, piede = piede, sopra = sopra, velo = velo, dialogo = dialogo };
            return null;
        }

        // --- I pezzi che si ripetono ---

        static Nodo Tasto(string scritta, Action act) => B("bruma-tasto", act, D("bruma-luce"), T(scritta));
        static Nodo Piano(string scritta, Action act) => B("bruma-piano", act, T(scritta));
        static Nodo InFila(params Nodo[] tasti) => D("bruma-tasti", tasti);
        static Nodo Filo() => D("bruma-filo");
        static Nodo Notizia(string icona, string testo) => D("bruma-notizia", I(icona, 26), T(testo));
        static Nodo Moneta(string quanto) => D("bruma-oro", I("gold", 50), T(quanto));

        /// <summary>Il pezzo di mezzo, che scorre se non ci sta: le righe sfumano dove continua.</summary>
        Nodo Scorre(Nodo[] dentro) => D("bruma-mezzo", Lista("bruma-lista", dentro.Where(n => n != null).Select(n => n.Classe("capoverso")).ToArray()).Chiave("lista").Vivo(SenzaBarra), Sfuma(false), Sfuma(true));
        static void SenzaBarra(VisualElement e) { if (e is ScrollView l && l.verticalScrollerVisibility != ScrollerVisibility.Hidden) l.verticalScrollerVisibility = ScrollerVisibility.Hidden; }
        Nodo Sfuma(bool inCima) => Disegno(inCima ? "bruma-sfuma su" : "bruma-sfuma", x =>
        {
            float w = x.visualElement.contentRect.width, h = x.visualElement.contentRect.height;
            if (!(w > 1) || !(h > 1)) return;
            var c = Nebbie().su;
            Color pieno = c, vuoto = c;
            vuoto.a = 0;
            var m = x.Allocate(4, 6);
            void V(float a, float b, Color q) => m.SetNextVertex(new Vertex { position = new Vector3(a, b, Vertex.nearZ), tint = q });
            V(0, 0, inCima ? pieno : vuoto); V(w, 0, inCima ? pieno : vuoto); V(w, h, inCima ? vuoto : pieno); V(0, h, inCima ? vuoto : pieno);
            foreach (var i in new ushort[] { 0, 1, 2, 0, 2, 3 }) m.SetNextIndex(i);
        }).Vivo(e =>
        {
            if (!(e.parent?[0] is ScrollView l)) return;
            var resta = l.contentContainer.layout.height - l.contentViewport.layout.height;
            var quanto = inCima ? l.scrollOffset.y : resta - l.scrollOffset.y;
            e.style.opacity = resta > 1 ? Mathf.Clamp01(quanto / 8) : 0;
        });

        (Color su, Color giu, Color velo) Nebbie() => Nebbie(notte);
        static (Color su, Color giu, Color velo) Nebbie(float notte) => (Color.Lerp(Tinte.Hex(0x0e3143), Tinte.Hex(0x0b2638), notte), Color.Lerp(Tinte.Hex(0x09202c), Tinte.Hex(0x071824), notte), Color.Lerp(Tinte.Hex(0x0e3143), Tinte.Hex(0x04101c), notte));

        /// <summary>Scrive la finestra chiesta, o comincia a far sparire quella che c'era. Si chiama ogni volta che si rifanno le schede.</summary>
        void ScriviBruma()
        {
            if (scalda > 0) return;
            var ora = Time.unscaledTime;
            if (chiesta == null)
            {
                if (mostrata == null || esce) return;
                (esce, chiusaDa) = (true, ora);
                // Ciò che sta sparendo non prende più tocchi.
                brumaVelo.pickingMode = PickingMode.Ignore;
                foreach (var e in brumaTesti.Query<VisualElement>().ToList()) e.pickingMode = PickingMode.Ignore;
                return;
            }
            if (mostrata == null || esce)
            {
                if (mostrata == null) { brumaDa = ora; profonda = 0; notte = partita.cielo.Buio; }
                else brumaDa = ora - Sale; // tornava giù: risale da dove sta
                testiDa = ora + (mostrata == null ? .2f : 0);
                brumaTesti.Clear();
                brumaSopra.Clear();
                esce = false;
            }
            else if (mostrata.chiave != chiesta.chiave) { testiDa = ora; brumaTesti.Clear(); brumaSopra.Clear(); }
            mostrata = chiesta;
            brumaVelo.pickingMode = mostrata.velo ? PickingMode.Position : PickingMode.Ignore;
            Ui.Applica(brumaTesti, mostrata.testa.Append(mostrata.mezzo == null ? null : Scorre(mostrata.mezzo)).Append(mostrata.piede).ToArray());
            Ui.Applica(brumaSopra, mostrata.sopra);
        }

        static float Piano3(float t) { t = Mathf.Clamp01(t); return 1 - (1 - t) * (1 - t) * (1 - t); }

        /// <summary>A ogni fotogramma: posto, entrata, uscita e il lento scorrere.</summary>
        void MuoviBruma(float scala)
        {
            if (scalda > 0)
            {
                if (--scalda > 0) return;
                brumaTesti.Clear();
                bruma.style.opacity = 1;
                bruma.style.display = DisplayStyle.None;
            }
            bruma.style.display = mostrata == null ? DisplayStyle.None : DisplayStyle.Flex;
            if (mostrata == null) return;
            float w = Screen.width / scala, h = Screen.height / scala, ora = Time.unscaledTime;
            bool inPiedi = h > w, quadro = Mathf.Max(w, h) / Mathf.Min(w, h) < 1.6f, computer = !inPiedi && (quadro || !Application.isMobilePlatform && !Opzioni.Ha("punti"));
            // Le misure dello stile valgono per uno schermo di riferimento: tutto il resto è questa scala.
            var k = inPiedi ? quadro ? h / 844 : w / 390 : h / (computer ? 720 : 390);
            (bruma.style.width, bruma.style.height, bruma.style.right, bruma.style.bottom) = (w / k, h / k, StyleKeyword.Auto, StyleKeyword.Auto);
            bruma.style.scale = new Scale(Vector3.one * k);
            bruma.EnableInClassList("in-piedi", inPiedi);
            bruma.EnableInClassList("computer", computer);
            (w, h) = (w / k, h / k);
            brumaK = k;
            var margini = bordi / k;
            bool dialogo = mostrata.dialogo, lati = dialogo && !inPiedi;
            bruma.EnableInClassList("parlata", dialogo);
            // In piedi la nebbia passa davanti ai ritratti e nasconde dove finiscono; di lato i ritratti stanno davanti.
            if (lati != davanti) { davanti = lati; if (lati) brumaSopra.PlaceInFront(foschia); else brumaSopra.PlaceInFront(brumaVelo); }
            var t = brumaTesti.style;
            float fondo;
            (t.height, t.justifyContent) = (StyleKeyword.Auto, dialogo ? Justify.FlexStart : Justify.Center);
            if (dialogo)
            {
                float fianco = computer ? Mathf.Max(300, (w - 720) / 2) : 184 + Mathf.Max(margini.x, margini.y);
                fondo = (inPiedi ? 238 : computer ? 210 : 186) + margini.w;
                (t.left, t.right, t.top, t.bottom, t.width, t.maxHeight, t.height) = (inPiedi ? Mathf.Max(0, (w - 460) / 2) : fianco, StyleKeyword.Auto, StyleKeyword.Auto, 0, inPiedi ? Mathf.Min(w, 460) : w - fianco * 2, StyleKeyword.None, fondo);
                (t.paddingLeft, t.paddingRight, t.paddingTop, t.paddingBottom) = (inPiedi ? 28 : 40, inPiedi ? 28 : 40, inPiedi ? 0 : 16, 12 + margini.w);
            }
            else if (inPiedi)
            {
                var largo = Mathf.Min(w, 460);
                (t.left, t.right, t.top, t.bottom, t.width, t.maxHeight) = ((w - largo) / 2, StyleKeyword.Auto, StyleKeyword.Auto, 0, largo, h * .86f);
                (t.paddingLeft, t.paddingRight, t.paddingTop, t.paddingBottom) = (30, 30, 0, 30 + margini.w);
                fondo = brumaTesti.layout.height;
            }
            else
            {
                fondo = (computer ? 500 : 404) + margini.y;
                (t.left, t.right, t.top, t.bottom, t.width, t.maxHeight) = (StyleKeyword.Auto, 0, 0, 0, fondo, StyleKeyword.None);
                var bordo = computer ? 40 : 16;
                (t.paddingLeft, t.paddingRight, t.paddingTop, t.paddingBottom) = (computer ? 16 : 8, (computer ? 54 : 30) + margini.y, bordo + margini.z, bordo + margini.w);
            }
            if (float.IsNaN(fondo) || fondo < 1) return;
            // Se il testo cambia misura la nebbia lo segue, senza saltare.
            profonda = profonda == 0 || inPiedi != inPiediPrima ? fondo : Mathf.MoveTowards(profonda, fondo, Mathf.Max(60, Mathf.Abs(fondo - profonda) * 9) * Time.unscaledDeltaTime);
            inPiediPrima = inPiedi;
            var (su, giu, velo) = Nebbie();
            foschia.style.display = lati ? DisplayStyle.None : DisplayStyle.Flex;
            macchia.style.display = lati ? DisplayStyle.Flex : DisplayStyle.None;
            foschia.Misura(inPiedi ? w : h, profonda, dialogo, computer, su, giu);
            foschia.Scorri(partita.scelte.InRisparmio ? 0 : ora);
            // Dentro: sale in fretta e poi piano. Fuori: scompaiono prima le scritte, poi la nebbia scende.
            var fuori = esce ? ora - chiusaDa : 0;
            float entrata = Piano3((ora - brumaDa) / Sale), uscita = Mathf.Clamp01((fuori - .08f) / .32f), dentro = entrata * (1 - uscita * uscita);
            if (fuori > Scende) { mostrata = null; esce = false; brumaTesti.Clear(); brumaSopra.Clear(); bruma.style.display = DisplayStyle.None; return; }
            // Sale da fuori schermo già quasi piena: mezza trasparente mostrerebbe le giunture e i ritratti tagliati.
            var via = profonda * (lati ? .55f : 1.05f) * (1 - dentro);
            (foschia.style.left, foschia.style.top) = inPiedi ? (0, h - profonda) : (w - profonda, h);
            foschia.style.rotate = new Rotate(inPiedi ? 0 : -90);
            foschia.style.translate = inPiedi ? new Translate(0, via) : new Translate(via, 0);
            foschia.style.opacity = Mathf.Clamp01(dentro * 4);
            if (lati)
            {
                (macchia.style.left, macchia.style.top, macchia.style.width, macchia.style.height) = (t.left.value.value - 112, h - fondo - 100, t.width.value.value + 224, fondo + 220);
                macchia.style.unityBackgroundImageTintColor = su;
                (macchia.style.translate, macchia.style.opacity) = (new Translate(0, via), dentro);
            }
            velo.a = mostrata.velo ? Velo * Mathf.SmoothStep(0, 1, (ora - brumaDa) / .3f) * (1 - uscita) : 0;
            brumaVelo.style.backgroundColor = velo;
            (brumaSopra.style.bottom, brumaSopra.style.right) = (inPiedi && !dialogo ? profonda : 0, inPiedi || dialogo ? 0 : profonda);
            brumaSopra.style.opacity = esce ? 1 - Mathf.Clamp01(fuori / .2f) : dialogo ? Mathf.Clamp01((ora - brumaDa - (lati ? 0 : .16f)) / .25f) : 1;
            for (var i = 0; i < brumaTesti.childCount; i++)
            {
                var e = brumaTesti[i].style;
                var a = Mathf.SmoothStep(0, 1, (ora - testiDa - .05f * i) / .28f);
                e.opacity = esce ? Mathf.Min(a, 1 - Mathf.Clamp01(fuori / .12f)) : a;
                e.translate = new Translate(0, 8 * (1 - a));
            }
        }
    }
}
