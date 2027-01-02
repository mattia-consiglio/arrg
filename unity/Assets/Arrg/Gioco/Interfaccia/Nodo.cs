using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Arrg.Gioco
{
    /// <summary>
    /// Un pezzo di interfaccia descritto in poche parole. Le schede si descrivono da capo più volte al secondo,
    /// e `Ui.Applica` cambia sullo schermo solo ciò che è diverso: così un pulsante premuto o una lista a metà restano dove sono.
    /// </summary>
    public sealed class Nodo
    {
        public enum Tipo { Riquadro, Testo, Icona, Pulsante, Lista, Cursore, Disegno, Gruppo, Campo }
        public Tipo tipo;
        public string classi = "", testo, icona, chiave, guida;
        public float minimo = .05f;
        public float grande, valore;
        public bool spento, ripete;
        /// <summary>Un elenco che scorre da sinistra a destra invece che dall'alto in basso.</summary>
        public bool fila;
        public Action act;
        public Action<float> cambia;
        public Action<string> scrive;
        public Action<MeshGenerationContext> disegna;
        /// <summary>Ritocchi che non stanno nel foglio di stile, come la larghezza di una barra.</summary>
        public Action<IStyle> stile;
        /// <summary>Ciò che si muove: si chiama a ogni fotogramma, mentre il resto delle schede si aggiorna solo poche volte al secondo.</summary>
        public Action<VisualElement> vivo;
        public IReadOnlyList<Nodo> figli = Array.Empty<Nodo>();

        public Nodo Chiave(string k) { chiave = k; return this; }
        public Nodo Stile(Action<IStyle> s) { stile = s; return this; }
        public Nodo Vivo(Action<VisualElement> v) { vivo = v; return this; }
        /// <summary>Un nome per ritrovarlo sullo schermo: lo usa il dito che insegna dove toccare.</summary>
        public Nodo Guida(string nome, bool si = true) { if (si) guida = nome; return this; }
        public Nodo Spento(bool si) { spento = si; return this; }
        public Nodo Classe(string altra, bool si = true) { if (si) classi = classi.Length == 0 ? altra : classi + " " + altra; return this; }
    }

    public static class Ui
    {
        /// <summary>Si chiama a ogni pulsante premuto: fa il suono e aggiorna subito le schede.</summary>
        public static Action toccato = () => { };
        /// <summary>Quale pulsante si sta toccando, un attimo prima che faccia effetto.</summary>
        public static Action<VisualElement> premuto = _ => { };

        public static Nodo D(string classi, params Nodo[] figli) => new Nodo { tipo = Nodo.Tipo.Riquadro, classi = classi, figli = figli };
        public static Nodo T(string testo, string classi = "") => new Nodo { tipo = Nodo.Tipo.Testo, testo = testo, classi = classi };
        public static Nodo I(string nome, float grande = 24) => new Nodo { tipo = Nodo.Tipo.Icona, icona = nome, grande = grande };
        public static Nodo B(string classi, Action act, params Nodo[] figli) => new Nodo { tipo = Nodo.Tipo.Pulsante, classi = classi, act = act, figli = figli };
        public static Nodo Lista(string classi, params Nodo[] figli) => new Nodo { tipo = Nodo.Tipo.Lista, classi = classi, figli = figli };
        public static Nodo Cursore(float valore, Action<float> cambia, float minimo = .05f) => new Nodo { tipo = Nodo.Tipo.Cursore, valore = valore, cambia = cambia, minimo = minimo };
        public static Nodo Disegno(string classi, Action<MeshGenerationContext> disegna) => new Nodo { tipo = Nodo.Tipo.Disegno, classi = classi, disegna = disegna };
        /// <summary>Più pezzi di seguito, senza un riquadro attorno.</summary>
        public static Nodo Tutti(IEnumerable<Nodo> figli) => new Nodo { tipo = Nodo.Tipo.Gruppo, figli = figli.ToList() };
        public static Nodo Tutti(params Nodo[] figli) => new Nodo { tipo = Nodo.Tipo.Gruppo, figli = figli };

        static void Stendi(IReadOnlyList<Nodo> da, List<Nodo> a)
        {
            foreach (var n in da)
                if (n == null) continue;
                else if (n.tipo == Nodo.Tipo.Gruppo) Stendi(n.figli, a);
                else a.Add(n);
        }

        /// <summary>Ciò che un elemento sullo schermo ricorda del suo nodo.</summary>
        sealed class Memoria { public Nodo nodo; public string classi = ""; public IVisualElementScheduledItem ripeti; public int volte; }

        public static void Applica(VisualElement dentro, params Nodo[] nodi) => Applica(dentro, (IReadOnlyList<Nodo>)nodi);
        static void Applica(VisualElement dentro, IReadOnlyList<Nodo> nodi)
        {
            var tutti = new List<Nodo>(nodi.Count);
            Stendi(nodi, tutti);
            for (var i = 0; i < tutti.Count; i++)
            {
                var n = tutti[i];
                bool Uguale(VisualElement e) => e.userData is Memoria m && m.nodo.tipo == n.tipo && m.nodo.chiave == n.chiave && Stesso(m.nodo.vivo, n.vivo) && Stesso(m.nodo.stile, n.stile);
                if (i >= dentro.childCount || !Uguale(dentro[i]))
                {
                    // Se il pezzo giusto è poco più avanti, quelli prima sono spariti.
                    var dopo = -1;
                    for (var j = i + 1; j < Mathf.Min(dentro.childCount, i + 6); j++) if (n.chiave != null && Uguale(dentro[j])) { dopo = j; break; }
                    if (dopo > 0) for (; dopo > i; dopo--) dentro.RemoveAt(i);
                    else dentro.Insert(i, Fai(n));
                }
                Aggiorna(dentro[i], n);
            }
            while (dentro.childCount > tutti.Count) dentro.RemoveAt(dentro.childCount - 1);
        }

        /// <summary>Chi si dà da solo posto e misure li lascia scritti addosso: il suo pezzo non può servire a un altro.</summary>
        static bool Stesso(Delegate a, Delegate b) => a == null || b == null ? a == b : a.Method == b.Method;

        static readonly List<VisualElement> vivi = new List<VisualElement>();
        /// <summary>Muove ciò che è vivo. Va chiamato a ogni fotogramma.</summary>
        public static void Anima() { for (var i = vivi.Count - 1; i >= 0; i--) ((Memoria)vivi[i].userData).nodo.vivo?.Invoke(vivi[i]); }

        static VisualElement Fai(Nodo n)
        {
            VisualElement e;
            var m = new Memoria { nodo = n };
            switch (n.tipo)
            {
                case Nodo.Tipo.Testo: e = new Label { enableRichText = true }; break;
                case Nodo.Tipo.Icona: e = new Image { scaleMode = ScaleMode.ScaleToFit }; e.AddToClassList("icona"); break;
                case Nodo.Tipo.Lista:
                    var s = new ScrollView(n.fila ? ScrollViewMode.Horizontal : ScrollViewMode.Vertical) { horizontalScrollerVisibility = ScrollerVisibility.Hidden, touchScrollBehavior = ScrollView.TouchScrollBehavior.Clamped, scrollDecelerationRate = Scivola };
                    e = s;
                    if (n.fila)
                    {
                        s.verticalScrollerVisibility = ScrollerVisibility.Hidden;
                        // La voce scelta si vede sempre, anche quando non ci stanno tutte.
                        // E di quella accanto ne spunta un pezzo: si capisce che ce ne sono altre.
                        VisualElement mostrata = null;
                        void Mostra()
                        {
                            if (!(s.Q(className: "acceso") is VisualElement scelta) || float.IsNaN(scelta.layout.width) || scelta.parent != s.contentContainer) return;
                            mostrata = scelta;
                            float largo = s.contentViewport.layout.width, x = s.scrollOffset.x;
                            s.scrollOffset = new Vector2(Mathf.Clamp(Mathf.Min(Mathf.Max(x, scelta.layout.xMax + 34 - largo), scelta.layout.xMin - 34), 0, Mathf.Max(0, s.contentContainer.layout.width - largo)), 0);
                        }
                        s.contentContainer.RegisterCallback<GeometryChangedEvent>(_ => Mostra());
                        s.schedule.Execute(() => { if (s.Q(className: "acceso") != mostrata) Mostra(); }).Every(60);
                    }
                    // Finché l'elenco scivola, il primo tocco serve solo a fermarlo e il pulsante non lo sente: mezzo secondo dopo aver tolto il dito sta fermo.
                    IVisualElementScheduledItem basta = null;
                    void Lasciato() { basta?.Pause(); s.scrollDecelerationRate = Scivola; basta = s.schedule.Execute(() => s.scrollDecelerationRate = 0); basta.ExecuteLater(450); }
                    s.RegisterCallback<PointerUpEvent>(_ => Lasciato(), TrickleDown.TrickleDown);
                    s.RegisterCallback<PointerCaptureOutEvent>(_ => Lasciato(), TrickleDown.TrickleDown);
                    s.contentContainer.RegisterCallback<PointerCaptureOutEvent>(_ => Lasciato());
                    // Dopo uno scorrimento lento l'elenco è fermo ma Unity ne ricorda ancora la velocità, e si mangerebbe il tocco dopo come se dovesse fermarlo.
                    var mosso = -1f;
                    s.verticalScroller.valueChanged += _ => mosso = Time.unscaledTime;
                    s.horizontalScroller.valueChanged += _ => mosso = Time.unscaledTime;
                    s.RegisterCallback<PointerDownEvent>(_ => { if (Time.unscaledTime - mosso > .1f) Velocita?.SetValue(s, Vector2.zero); }, TrickleDown.TrickleDown);
                    break;
                case Nodo.Tipo.Cursore:
                    var c = new Slider(.05f, 1) { fill = true };
                    c.RegisterValueChangedCallback(v => m.nodo.cambia?.Invoke(v.newValue));
                    e = c;
                    break;
                case Nodo.Tipo.Campo:
                    var campo = new TextField { keyboardType = TouchScreenKeyboardType.NumberPad, maxLength = 6, selectAllOnFocus = true };
                    campo.RegisterValueChangedCallback(v => m.nodo.scrive?.Invoke(v.newValue));
                    e = campo;
                    break;
                case Nodo.Tipo.Pulsante:
                    e = new VisualElement();
                    e.AddToClassList("pulsante");
                    Premi(e, m);
                    break;
                default: e = new VisualElement(); break;
            }
            if (n.tipo != Nodo.Tipo.Pulsante && n.tipo != Nodo.Tipo.Lista && n.tipo != Nodo.Tipo.Cursore && n.tipo != Nodo.Tipo.Campo) e.pickingMode = PickingMode.Ignore;
            if (n.tipo == Nodo.Tipo.Disegno) e.generateVisualContent += x => m.nodo.disegna?.Invoke(x);
            e.userData = m;
            if (n.vivo != null)
            {
                e.usageHints |= UsageHints.DynamicTransform;
                vivi.Add(e);
                e.RegisterCallback<DetachFromPanelEvent>(_ => vivi.Remove(e));
            }
            return e;
        }

        const float Scivola = .03f;
        static readonly System.Reflection.FieldInfo Velocita = typeof(ScrollView).GetField("m_Velocity", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);

        /// <summary>Un tocco vale 1; i pulsanti che ripetono, tenuti premuti, continuano sempre più in fretta.</summary>
        static void Premi(VisualElement e, Memoria m)
        {
            void Fai() { m.nodo.act?.Invoke(); toccato(); }
            var tocco = new Clickable(() => { if (m.nodo.ripete || m.nodo.spento) return; premuto(e); Fai(); });
            e.AddManipulator(tocco);
            void Basta() { m.ripeti?.Pause(); m.ripeti = null; }
            e.RegisterCallback<PointerDownEvent>(_ =>
            {
                if (!m.nodo.ripete || m.nodo.spento) return;
                Basta();
                m.volte = 0;
                premuto(e);
                Fai();
                m.ripeti = e.schedule.Execute(() => { if (m.nodo.spento) Basta(); else { m.volte++; Fai(); } }).StartingIn(350).Every(80);
            }, TrickleDown.TrickleDown);
            e.RegisterCallback<PointerUpEvent>(_ => Basta(), TrickleDown.TrickleDown);
            e.RegisterCallback<PointerLeaveEvent>(_ => Basta());
            e.RegisterCallback<PointerCancelEvent>(_ => Basta());
            e.RegisterCallback<DetachFromPanelEvent>(_ => Basta());
            m.nodo.cambia ??= null;
        }

        /// <summary>Come se quel pulsante fosse stato toccato.</summary>
        public static void Premi(VisualElement e) { if (e.userData is Memoria m && !m.nodo.spento) { premuto(e); m.nodo.act?.Invoke(); toccato(); } }

        /// <summary>Quante unità aggiungere a questo colpo: di più se si tiene premuto a lungo.</summary>
        public static int Quante(int volte) => volte < 12 ? 1 : volte < 30 ? 5 : 25;

        static void Aggiorna(VisualElement e, Nodo n)
        {
            var m = (Memoria)e.userData;
            m.nodo = n;
            if (e.name != (n.guida ?? "")) e.name = n.guida ?? "";
            if (n.ripete) { var act = n.cambia; n.act = () => act(Quante(m.volte)); }
            if (m.classi != n.classi)
            {
                foreach (var c in m.classi.Split(' ')) if (c.Length > 0) e.RemoveFromClassList(c);
                foreach (var c in n.classi.Split(' ')) if (c.Length > 0) e.AddToClassList(c);
                m.classi = n.classi;
                if (n.tipo == Nodo.Tipo.Riquadro) e.pickingMode = Array.IndexOf(n.classi.Split(' '), "blocca") >= 0 ? PickingMode.Position : PickingMode.Ignore;
            }
            if (e.enabledSelf == n.spento) e.SetEnabled(!n.spento);
            switch (n.tipo)
            {
                case Nodo.Tipo.Testo: var l = (Label)e; if (l.text != n.testo) l.text = n.testo; break;
                case Nodo.Tipo.Icona:
                    var i = (Image)e;
                    var foglio = Icone.Foglio(n.icona);
                    if (i.image != foglio) { i.image = foglio; i.uv = default; }
                    var dove = Icone.Dove(n.icona);
                    if (i.uv != dove) { i.uv = dove; i.MarkDirtyRepaint(); }
                    if (n.grande > 0 && e.style.width != n.grande) { e.style.width = n.grande; e.style.height = n.grande; }
                    break;
                case Nodo.Tipo.Cursore: ((Slider)e).lowValue = n.minimo; ((Slider)e).SetValueWithoutNotify(n.valore); break;
                // Mentre si scrive comanda chi scrive.
                case Nodo.Tipo.Campo: var campo = (TextField)e; if (campo.value != n.testo && !Scrive(campo)) campo.SetValueWithoutNotify(n.testo); break;
                case Nodo.Tipo.Disegno: if (n.vivo == null) e.MarkDirtyRepaint(); break;
            }
            n.stile?.Invoke(e.style);
            n.vivo?.Invoke(e);
            if (n.tipo != Nodo.Tipo.Testo && n.tipo != Nodo.Tipo.Icona && n.tipo != Nodo.Tipo.Cursore && n.tipo != Nodo.Tipo.Campo) Applica(e, n.figli);
        }

        /// <summary>Si sta scrivendo in un campo di testo? Allora i tasti non sono comandi.</summary>
        public static bool Scrive(VisualElement e) => e?.panel?.focusController?.focusedElement is VisualElement f && (f is TextField || f.GetFirstAncestorOfType<TextField>() != null);
    }

    /// <summary>Tutte le icone stanno in un'immagine sola. Per cambiarle basta sostituire icone.png e icone.json.</summary>
    public static class Icone
    {
        [Serializable] sealed class Elenco { public int width, height; public Voce[] icons; }
        [Serializable] sealed class Voce { public string name; public int x, yBottom, w, h; }
        static Dictionary<string, Rect> dove;
        static readonly HashSet<string> ricerche = new HashSet<string>();
        /// <summary>L'immagine in cui sta un'icona: le ricerche ne hanno una loro.</summary>
        public static Texture2D Foglio(string nome) { Dove(nome); return ricerche.Contains(nome) ? Catalogo.Unico.ricerche : Catalogo.Unico.icone; }

        public static Rect Dove(string nome)
        {
            if (dove == null)
            {
                dove = new Dictionary<string, Rect>();
                foreach (var testo in new[] { Catalogo.Unico.iconeDove, Catalogo.Unico.ricercheDove })
                {
                    var e = JsonUtility.FromJson<Elenco>(testo.text);
                    foreach (var i in e.icons)
                    {
                        dove.Add(i.name, new Rect((float)i.x / e.width, (float)i.yBottom / e.height, (float)i.w / e.width, (float)i.h / e.height));
                        if (testo == Catalogo.Unico.ricercheDove) ricerche.Add(i.name);
                    }
                }
            }
            if (dove.TryGetValue(nome, out var r)) return r;
            Debug.LogWarning("Manca l'icona " + nome);
            return dove[nome] = default;
        }
    }
}
