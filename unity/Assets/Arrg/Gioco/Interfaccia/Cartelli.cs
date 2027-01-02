using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;

namespace Arrg.Gioco
{
    /// <summary>Le scritte sopra navi, porti, isole, covi e mari, e i punti da trascinare per deviare una rotta.</summary>
    public sealed class Cartelli
    {
        /// <summary>Metri inquadrati oltre i quali i nomi dei porti si coprirebbero.</summary>
        const float MappaVicina = 620;
        const float Trascina = 8, TrattoCorto = 80;
        /// <summary>Punti per metro sotto i quali i nomi delle isole si coprirebbero, e quanto è corta una nave che si vede meglio come freccia.</summary>
        const float Affollata = .27f, Minuscola = 30;

        sealed class Cartello { public VisualElement tutto, targa, piede, testa, icone, vita; public Label nome, sotto; public string classi = ""; public bool usato, giu; public Vector2 scarto; public float campo; }
        sealed class Danno { public Label scritta; public int nave; public double quanto; public Pt dove; public bool mio, critico, enorme; public float eta, lato, su, spinta; }
        readonly Dictionary<string, Cartello> cartelli = new Dictionary<string, Cartello>();
        readonly List<Danno> danni = new List<Danno>();
        readonly Partita partita;
        readonly VisualElement strato;
        readonly List<Rect> scritti = new List<Rect>();
        float punto;

        Arrg.Regole.Game gioco => partita.gioco;
        Vista vista => partita.vista;
        Sessione sessione => partita.sessione;

        public Cartelli(Partita partita, VisualElement strato) { this.partita = partita; this.strato = strato; partita.sulSegno = SulSegno; partita.colpita = Colpita; }

        /// <summary>Il dito è sul segno di questi barili, icona e scritta comprese.</summary>
        bool SulSegno(int relitto, Vector2 dove)
        {
            if (!cartelli.TryGetValue("r" + relitto, out var c) || !c.usato || strato.panel == null) return false;
            var tutto = strato.panel.visualTree.worldBound;
            var p = new Vector2(dove.x / Screen.width * tutto.width, (1 - dove.y / Screen.height) * tutto.height);
            var r = c.tutto.worldBound;
            return new Rect(r.x - 6, r.y - 6, r.width + 12, r.height + 12).Contains(p);
        }

        Cartello Prendi(string chiave, string classi)
        {
            if (!cartelli.TryGetValue(chiave, out var c))
            {
                c = new Cartello { tutto = new VisualElement { pickingMode = PickingMode.Ignore }, nome = new Label { pickingMode = PickingMode.Ignore }, sotto = new Label { pickingMode = PickingMode.Ignore } };
                c.tutto.AddToClassList("cartello");
                c.nome.AddToClassList("cartello-nome");
                c.sotto.AddToClassList("cartello-sotto");
                c.testa = new VisualElement { pickingMode = PickingMode.Ignore };
                c.testa.AddToClassList("cartello-testa");
                c.testa.Add(c.nome);
                // Nome e riga sotto stanno insieme: sulla mappa, da vicino, dietro hanno un cartellino di legno.
                VisualElement Riquadro(string classe) { var e = new VisualElement { pickingMode = PickingMode.Ignore }; e.AddToClassList(classe); return e; }
                c.targa = Riquadro("cartello-targa");
                c.piede = Riquadro("cartello-piede");
                c.piede.Add(c.sotto);
                c.targa.Add(c.testa);
                c.targa.Add(c.piede);
                c.tutto.Add(c.targa);
                strato.Add(c.tutto);
                cartelli[chiave] = c;
            }
            c.usato = true;
            if (c.classi != classi)
            {
                foreach (var k in c.classi.Split(' ')) if (k.Length > 0) c.tutto.RemoveFromClassList(k);
                foreach (var k in classi.Split(' ')) if (k.Length > 0) c.tutto.AddToClassList(k);
                c.classi = classi;
            }
            return c;
        }

        static void Scrivi(Label l, string testo)
        {
            if (l.text == testo) return;
            l.text = testo;
            l.style.display = testo.Length == 0 ? DisplayStyle.None : DisplayStyle.Flex;
        }

        /// <summary>Le icone di un cartello: sopra il nome sulla mappa, accanto nelle insegne dei porti.</summary>
        void Icona(Cartello c, params string[] nomi)
        {
            if (c.icone == null)
            {
                if (nomi.Length == 0) return;
                c.icone = new VisualElement { pickingMode = PickingMode.Ignore };
                c.icone.AddToClassList("cartello-icone");
            }
            // Nel cartellino le icone stanno accanto alla riga piccola, altrimenti sopra o accanto al nome.
            var casa = c.tutto.ClassListContains("targa") ? c.piede : c.testa;
            if (c.icone.parent != casa) { if (casa == c.testa) casa.Insert(0, c.icone); else casa.Add(c.icone); }
            while (c.icone.childCount < nomi.Length)
            {
                var nuova = new Image { pickingMode = PickingMode.Ignore, image = Icone.Foglio("gold"), scaleMode = ScaleMode.ScaleToFit };
                nuova.AddToClassList("cartello-icona");
                c.icone.Add(nuova);
            }
            for (var i = 0; i < c.icone.childCount; i++)
            {
                var una = (Image)c.icone[i];
                una.style.display = i < nomi.Length ? DisplayStyle.Flex : DisplayStyle.None;
                if (i < nomi.Length) { var dove = Icone.Dove(nomi[i]); if (una.uv != dove) { una.uv = dove; una.MarkDirtyRepaint(); } }
            }
        }

        /// <summary>Tutto ciò che un porto produce adesso, e per ultimo il cantiere se lì si costruiscono navi.</summary>
        static string[] Insegna(Port p)
        {
            var fa = Itinerary.MakesHere(p).Select(g => Pezzi.Ic(g)).Distinct().ToList();
            if (fa.Count == 0) fa.Add(Itinerary.ProductOf(p) is Good g ? Pezzi.Ic(g) : "port");
            if (p.shipyard) fa.Add("yard");
            if (p.owner == Owner.Player && (Sieges.IsHome(p) || Production.Shielded(p))) fa.Add("shield");
            return fa.ToArray();
        }

        Vector2 Sul(Pt p, float y = 0) { var v = vista.SulloSchermo(p, y); return new Vector2(v.x * punto, (Screen.height - v.y) * punto); }

        void Metti(Cartello c, Vector2 dove, float chiaro = 1)
        {
            c.tutto.style.translate = new Translate(Mathf.Round(dove.x * 2) / 2, Mathf.Round(dove.y * 2) / 2);
            // Sulla mappa le scritte evitano già i riquadri, e lui con loro.
            c.tutto.style.opacity = vista.Mappa > .5f ? chiaro : chiaro * Mathf.Min(Libero(c.nome.worldBound), Libero(c.sotto.worldBound)); // le parole, non il riquadro, che è molto più largo
        }

        /// <summary>Il segnalatore del giorno non ha un riquadro dietro: le scritte del mare che ci finiscono sotto svaniscono.</summary>
        public Rect segnalatore;
        float Libero(Rect r)
        {
            if (!(segnalatore.width > 0) || !(r.width > 0)) return 1;
            float x = Mathf.Max(segnalatore.xMin - r.xMax, r.xMin - segnalatore.xMax), y = Mathf.Max(segnalatore.yMin - r.yMax, r.yMin - segnalatore.yMax);
            return Mathf.Clamp01((Mathf.Max(x, y) - 2) / 14);
        }

        public void Disponi(float puntoPerPixel)
        {
            punto = puntoPerPixel;
            foreach (var c in cartelli.Values) c.usato = false;
            scritti.Clear();
            var mappa = vista.Mappa > .5f;
            if (mappa)
            {
                // Il carico perso sceglie il posto per primo: è ciò che si cerca aprendo la mappa.
                scritti.AddRange(occupati);
                Relitti(true); DallAlto(); Navi(true); Guaste(true); Covi(true);
            }
            else if (vista.Mappa < .02f) { Insegne(); Varchi(false); Navi(false); Guaste(false); Covi(false); Relitti(false); }
            List<string> via = null;
            foreach (var (k, c) in cartelli) if (!c.usato) (via ??= new List<string>()).Add(k);
            Frecce();
            if (via != null) foreach (var k in via) { cartelli[k].tutto.RemoveFromHierarchy(); cartelli.Remove(k); }
            Danni();
            Maniglie();
        }

        /// <summary>I riquadri dell'interfaccia, in punti.</summary>
        public readonly List<Rect> occupati = new List<Rect>();
        float Largo => Screen.width * punto;
        float Lungo => Screen.height * punto;

        /// <summary>Ciò che una scritta fa meglio a non coprire: le navi, e per i nomi dei mari anche le isole.</summary>
        readonly List<Rect> sotto = new List<Rect>();

        /// <summary>
        /// Mette una scritta intera nello schermo, tra i posti dati, dove copre meno. Il posto scelto resta finché va bene: così non salta quando passa una nave.
        /// Falso se non c'è posto, e allora la scritta non si mostra.
        /// </summary>
        bool Posa(Cartello c, Vector2 dove, float mezza, float alta, IEnumerable<Vector2> scarti)
        {
            Rect Di(Vector2 q) => new Rect(q.x - mezza, q.y - alta, mezza * 2, alta);
            bool Intera(Vector2 q) { var r = Di(q); return r.xMin >= 3 && r.xMax <= Largo - 3 && r.yMin >= 3 && r.yMax <= Lungo - 3 && !scritti.Exists(o => o.Overlaps(r)); }
            var dentro = new Vector2(Mathf.Clamp(dove.x, mezza + 4, Mathf.Max(mezza + 4, Largo - mezza - 4)), dove.y);
            // Di un posto quasi tutto fuori dallo schermo non si scrive il nome.
            var meglio = float.MaxValue;
            if (Mathf.Abs(dentro.x - dove.x) <= mezza)
            {
                if (c.campo > 0 && Mathf.Abs(vista.Campo / c.campo - 1) < .03f && Intera(dentro + c.scarto)) meglio = 0;
                else foreach (var k in scarti)
                {
                    if (!Intera(dentro + k)) continue;
                    var r = Di(dentro + k);
                    var costa = k.magnitude * .01f + sotto.Count(o => o.Overlaps(r));
                    if (costa < meglio) (meglio, c.scarto, c.campo) = (costa, k, vista.Campo);
                }
            }
            if (meglio == float.MaxValue) { c.campo = 0; Metti(c, dove, 0); return false; }
            scritti.Add(Di(dentro + c.scarto));
            Metti(c, dentro + c.scarto);
            return true;
        }

        bool Vicino(Vector2 p, float orlo = 60) => p.x > -orlo && p.y > -orlo && p.x < Screen.width * punto + orlo && p.y < Screen.height * punto + orlo;

        void Navi(bool mappa)
        {
            var mondo = gioco.world;
            foreach (var n in mappa ? mondo.ships.OrderBy(n => n.id == mondo.playerId ? 0 : n.owner == Owner.Player ? 1 : 2).ThenBy(n => n.id) : (IEnumerable<Ship>)mondo.ships)
            {
                if (!gioco.Sees(n) || mappa && (n.category == Category.Tower || n.IsBeast)) continue;
                var io = n.id == mondo.playerId;
                var alta = mappa ? 0 : n.category == Category.Tower ? 13 : n.IsBeast ? 5 : (float)Data.ShipLength(n.level) * .95f;
                var dove = Sul(n.At, alta);
                if (!Vicino(dove)) continue;
                var mia = n.owner == Owner.Player;
                var c = Prendi("n" + n.id, $"nave {(io ? "io" : mia ? "mia" : "nemica")}{(mappa ? " in-mappa" : "")}{(n.targetId != null && !mia ? " arrabbiata" : "")}");
                var chi = n.IsBeast ? Data.Of(n.category).name + " " : n.category == Category.Boss ? Pezzi.Grande(Seas.In(mondo, n.home).info.admiral) + " " : n.category == Category.Tower ? "Torre " : mia && !io && !mappa ? "Tua " : "";
                Scrivi(c.nome, chi + "Liv " + n.level);
                var massima = Data.StatsFor(n).maxHp;
                Scrivi(c.sotto, mappa ? "" : $"{Math.Max(0, Math.Ceiling(n.hp)):0}/{massima:0}");
                if (c.vita == null)
                {
                    var barra = new VisualElement { pickingMode = PickingMode.Ignore };
                    barra.AddToClassList("vita");
                    c.vita = new VisualElement { pickingMode = PickingMode.Ignore };
                    barra.Add(c.vita);
                    c.targa.Insert(1, barra);
                }
                c.vita.style.width = Length.Percent((float)Math.Max(0, n.hp / massima) * 100);
                // Se il nemico sta subito dietro la propria nave la scritta passa sotto lo scafo: sopra gli finirebbe addosso.
                if (io && !mappa)
                {
                    var altro = mondo.ShipBy(n.targetId) ?? mondo.ships.Find(q => q.targetId == n.id && q.owner == Owner.Enemy);
                    var piede = Sul(n.At, 0);
                    if (altro == null) c.giu = false;
                    else
                    {
                        var d = Sul(altro.At, 0) - piede;
                        float alto = piede.y - dove.y, limite = c.giu ? 1.15f : 1;
                        c.giu = Mathf.Abs(d.x) < alto * 1.1f * limite && d.y < 0 && -d.y < alto * 2 * limite;
                    }
                    if (c.giu) dove = piede + new Vector2(0, (piede.y - dove.y) * .3f + 42);
                }
                // Il nome di una nave lontana non finisce sopra il riquadro della missione: resta appena sotto, accanto alle vele.
                if (!mappa && !c.giu)
                {
                    var striscia = c.tutto.panel?.visualTree.Q(className: "missione")?.worldBound ?? default;
                    if (striscia.height > 0 && dove.x > striscia.xMin - 30 && dove.x < striscia.xMax + 30 && dove.y > striscia.yMin && dove.y < striscia.yMax + 44 && Sul(n.At, 0).y > striscia.yMax) dove.y = striscia.yMax + 44;
                }
                if (mappa) Accanto(c, dove, Punta(n, dove)); else Metti(c, dove);
            }
        }

        /// <summary>Le navi abbattute, ferme in un porto.</summary>
        void Guaste(bool mappa)
        {
            foreach (var l in gioco.world.laid)
            {
                var dove = Sul(l.ship.At, mappa ? 0 : (float)Data.ShipLength(l.ship.level) * .95f);
                if (!Vicino(dove)) continue;
                var c = Prendi("g" + l.ship.id, "nave mia" + (mappa ? " in-mappa" : ""));
                Scrivi(c.nome, "Da riparare");
                Scrivi(c.sotto, mappa ? "" : $"{(l.ship.category == Category.Cargo ? "Mercantile" : Data.Of(l.ship.category).name)} Liv {l.ship.level}");
                if (mappa) Accanto(c, dove, Punta(l.ship, dove)); else Metti(c, dove);
            }
        }

        // --- Navi piccole sulla mappa ---

        sealed class Freccia { public VisualElement tutto; public bool usata; public string classi = ""; }
        readonly Dictionary<int, Freccia> frecce = new Dictionary<int, Freccia>();

        /// <summary>Una nave troppo piccola sulla mappa si indica con una freccia. Dà lo spazio da lasciare prima della scritta.</summary>
        float Punta(Ship n, Vector2 dove)
        {
            var prua = Sul(new Pt(n.x + Math.Sin(n.heading) * 10, n.z + Math.Cos(n.heading) * 10)) - dove;
            var lunga = (float)Data.ShipLength(n.level) * vista.ScalaNavi * Screen.height * punto / vista.Campo;
            if (lunga >= Minuscola) return 3 + lunga / 2 * Mathf.Max(.35f, Mathf.Abs(prua.y) / Mathf.Max(1e-4f, prua.magnitude));
            if (!frecce.TryGetValue(n.id, out var f))
            {
                f = new Freccia { tutto = new VisualElement { pickingMode = PickingMode.Ignore } };
                f.tutto.AddToClassList("freccia-nave");
                f.tutto.generateVisualContent += x => Disegna(x);
                strato.Insert(0, f.tutto);
                frecce[n.id] = f;
            }
            f.usata = true;
            var classi = n.id == gioco.world.playerId ? "mia-nave" : n.owner == Owner.Player ? "mercante" : "nemico";
            if (f.classi != classi) { if (f.classi != "") f.tutto.RemoveFromClassList(f.classi); f.tutto.AddToClassList(f.classi = classi); f.tutto.MarkDirtyRepaint(); }
            f.tutto.style.translate = new Translate(dove.x, dove.y);
            f.tutto.style.rotate = new Rotate(Angle.Radians(Mathf.Atan2(prua.x, -prua.y)));
            return 10;
        }

        /// <summary>Una punta con il bordo scuro, rivolta verso l'alto. Il colore è quello del testo.</summary>
        static void Disegna(MeshGenerationContext x)
        {
            var e = x.visualElement;
            float w = e.contentRect.width, h = e.contentRect.height;
            var p = x.painter2D;
            p.BeginPath();
            p.MoveTo(new Vector2(w / 2, 1)); p.LineTo(new Vector2(w - 1, h - 1)); p.LineTo(new Vector2(w / 2, h * .8f)); p.LineTo(new Vector2(1, h - 1));
            p.ClosePath();
            p.fillColor = e.resolvedStyle.color;
            p.Fill();
            p.strokeColor = new Color(.08f, .05f, .02f);
            p.lineWidth = 1.6f;
            p.lineJoin = LineJoin.Round;
            p.Stroke();
        }

        void Frecce()
        {
            List<int> via = null;
            foreach (var (k, f) in frecce) if (f.usata) f.usata = false; else (via ??= new List<int>()).Add(k);
            if (via != null) foreach (var k in via) { frecce[k].tutto.RemoveFromHierarchy(); frecce.Remove(k); }
        }

        /// <summary>La scritta di una nave va sopra o sotto, dove c'è posto. Se non ce n'è, resta solo la nave.</summary>
        void Accanto(Cartello c, Vector2 dove, float spazio)
        {
            const float alta = 16;
            var mezza = c.nome.text.Length * 3.5f;
            float su = dove.y - spazio - alta, giu = dove.y + spazio;
            foreach (var sotto in new[] { c.giu, !c.giu })
            {
                var r = new Rect(dove.x - mezza, sotto ? giu : su, mezza * 2, alta);
                if (r.xMin < 0 || r.xMax > Largo || scritti.Exists(o => o.Overlaps(r))) continue;
                scritti.Add(r);
                c.giu = sotto;
                Metti(c, new Vector2(dove.x, r.y));
                return;
            }
            Metti(c, dove, 0);
        }

        /// <summary>Un lucchetto sui varchi che si apriranno.</summary>
        void Varchi(bool mappa)
        {
            var mari = gioco.world.seas;
            var poi = mari.FirstOrDefault(m => !m.open);
            if (poi == null || poi.Number < 2) return;
            Pt a = Chart.OriginOf(poi.Number), da = Chart.OriginOf(poi.Number - 1);
            foreach (var varco in Chart.Gates)
            {
                var qui = new Pt((a.x + da.x) / 2 + (a.x == da.x ? varco : 0), (a.z + da.z) / 2 + (a.x == da.x ? 0 : varco));
                // Sulla mappa basta il lucchetto di mezzo: i tre varchi si aprono insieme.
                if (mappa ? varco != 0 : M.Distance(qui, vista.centro) >= Chart.Gate * 3) continue;
                var c = Prendi("v" + varco, "porto varco");
                Icona(c, "lock");
                Scrivi(c.nome, mappa ? "Varchi chiusi" : "Varco chiuso");
                Scrivi(c.sotto, $"{(mappa ? "si aprono" : "si apre")} battendo {mari.First(m => m.Number == poi.Number - 1).info.admiral}");
                var dove = Sul(qui, mappa ? 0 : 9);
                Metti(c, dove);
                if (!mappa) continue;
                // I nomi dei mari contano di più: se la frase li coprirebbe resta il lucchetto.
                var mezza = Mathf.Max(c.nome.text.Length, c.sotto.text.Length) * 3.4f;
                var tutta = new Rect(dove.x - mezza, dove.y - 60, mezza * 2, 60);
                if (tutta.xMin < 2 || tutta.xMax > Largo - 2 || scritti.Exists(r => r.Overlaps(tutta)))
                {
                    Scrivi(c.sotto, "");
                    mezza = c.nome.text.Length * 3.9f;
                    tutta = new Rect(dove.x - mezza, dove.y - 46, mezza * 2, 46);
                }
                var stretto = tutta.xMin < 2 || tutta.xMax > Largo - 2 || scritti.Exists(r => r.Overlaps(tutta));
                if (stretto) { Scrivi(c.nome, ""); Scrivi(c.sotto, ""); }
                if (stretto) tutta = new Rect(dove.x - 16, dove.y - 30, 32, 30);
                if (scritti.Exists(r => r.Overlaps(tutta))) Metti(c, dove, 0); else scritti.Add(tutta);
            }
        }

        // --- Dall'alto ---

        /// <summary>Che parte ha un porto mentre si sceglie una merce: da dove prenderla o dove portarla.</summary>
        (bool adatto, string testo)? Parte(Port p)
        {
            if (sessione.affare != null) return null;
            if (sessione.InModifica != null && sessione.presa is var (g, da))
            {
                var nemico = p.owner == Owner.Enemy;
                if (nemico && da == null) return gioco.Smuggles(p.id) && Smuggling.OffersOf(p).Contains(g) ? (true, $"la vende a {Pezzi.Decimale(Smuggling.CostOf(g, p))}") : (false, "");
                if (da == null) return Itinerary.LoadsAt(p).Contains(g) && p.owner == Owner.Player ? (true, $"{Math.Floor(p.stock[g]):0} pronti") : (false, "");
                if (p.id == da) return (true, nemico ? "si compra qui" : "si carica qui");
                if (nemico) return gioco.world.PortBy(da).owner == Owner.Player && gioco.Smuggles(p.id) && Smuggling.Wants(p, g) ? (true, $"compra a {Pezzi.Decimale(Smuggling.PriceOf(g, p))} oro") : (false, "");
                return p.Buys(g) && !Itinerary.MakesHere(p).Contains(g) ? (true, Itinerary.MadeWith(p, g) is Good m ? $"ne fa {Pezzi.Piccolo(m)}" : $"paga {Pezzi.Decimale(Progress.SellPrice(g, p))}") : (false, "");
            }
            if (sessione.ricerca?.merce is Good c)
                return Itinerary.LoadsAt(p).Contains(c) ? (true, "la produce") : p.Buys(c) && !Data.Supplies.Contains(c) ? (true, Itinerary.MadeWith(p, c) is Good m ? $"ne fa {Pezzi.Piccolo(m)}" : $"paga {Pezzi.Decimale(Market.PriceAt(p, c))}") : (false, "");
            return null;
        }

        void DallAlto()
        {
            var mondo = gioco.world;
            var vicina = vista.Campo < MappaVicina;
            var tappe = sessione.InMostra?.stops;
            var affollata = Screen.height * punto / vista.Campo <= Affollata;
            var poi = mondo.seas.FirstOrDefault(m => !m.open);
            sotto.Clear();
            foreach (var n in mondo.ships)
                if (n.category != Category.Tower && !n.IsBeast && gioco.Sees(n)) { var q = Sul(n.At); if (Vicino(q)) sotto.Add(new Rect(q.x - 10, q.y - 10, 20, 20)); }
            var navi = sotto.Count;
            if (!vicina && tappe == null)
                foreach (var i in mondo.islands)
                {
                    Vector2 a = Sul(new Pt(i.center.x - i.radius * .7, i.center.z - i.radius * .7)), b = Sul(new Pt(i.center.x + i.radius * .7, i.center.z + i.radius * .7));
                    sotto.Add(Rect.MinMaxRect(a.x, a.y, b.x, b.y));
                    if (!affollata) { var su = Sul(new Pt(i.center.x, i.center.z - i.radius)); sotto.Add(new Rect(su.x - i.name.Length * 5, su.y - 40, i.name.Length * 10, 40)); }
                }
            foreach (var m in mondo.seas)
            {
                // Da vicino basta il nome delle isole.
                if (!vicina && tappe == null)
                {
                    var o = Chart.OriginOf(m.Number);
                    var c = Prendi("m" + m.Number, m.open ? "mare" : "mare chiuso");
                    Scrivi(c.nome, m.info.name);
                    Scrivi(c.sotto, m.open ? $"Porti tuoi: {mondo.ports.Count(p => p.sea == m.Number && p.owner == Owner.Player)} di {mondo.ports.Count(p => p.sea == m.Number)}" : "ancora chiuso");
                    // Sotto la scritta del varco chiuso serve un po' di posto.
                    var su = Sul(new Pt(o.x, affollata ? o.z : o.z - Chart.Pitch * (m.Number == poi?.Number ? .36 : .44)));
                    // Il nome può stare ovunque nel suo mare.
                    float cima = Sul(new Pt(o.x, o.z - Chart.Pitch * .47)).y + 48, fondo = Sul(new Pt(o.x, o.z + Chart.Pitch * .47)).y, lato = (float)Chart.Pitch * .3f * Lungo / vista.Campo;
                    Posa(c, su, m.info.name.Length * 6.4f, 48, Enumerable.Range(-10, 21).SelectMany(k => new[] { 0f, -.5f, .5f, -1, 1 }.Select(x => new Vector2(x * lato, k * 24))).Where(k => su.y + k.y >= cima && su.y + k.y <= fondo || k == Vector2.zero));
                }
                if (gioco.world.ShipBy(m.bossId) is Ship boss)
                {
                    var b = Prendi("b" + m.Number, "porto nemico");
                    Icona(b, "crown");
                    Scrivi(b.nome, Pezzi.Grande(m.info.admiral));
                    Scrivi(b.sotto, "");
                    Metti(b, Sul(boss.home));
                }
            }
            if (tappe == null) Varchi(true);
            if (sotto.Count > navi) sotto.RemoveRange(navi, sotto.Count - navi);
            if (!affollata && !vicina && tappe == null)
                foreach (var i in mondo.islands)
                {
                    var qui = mondo.ports.Where(p => p.islandId == i.id).ToList();
                    if (!qui.Any(p => gioco.vision.Knows(p.dock))) continue;
                    var miei = qui.Count(p => p.owner == Owner.Player);
                    var c = Prendi("i" + i.id, miei == qui.Count ? "isola tua" : "isola");
                    Scrivi(c.nome, i.name);
                    Scrivi(c.sotto, qui.Count == 1 ? miei > 0 ? "tua" : "nemica" : $"Porti tuoi: {miei} di {qui.Count}");
                    var su = Sul(new Pt(i.center.x, i.center.z - i.radius));
                    var giu = Sul(new Pt(i.center.x, i.center.z + i.radius)).y - su.y + 42;
                    Posa(c, su, Mathf.Max(i.name.Length * 5, c.sotto.text.Length * 3.5f), 40, new[] { 0, -14, giu, giu + 14, -28 }.SelectMany(y => new[] { 0, -24, 24, -48, 48 }.Select(x => new Vector2(x, y))));
                }
            if (vicina || tappe != null || sessione.ricerca?.merce != null)
                foreach (var (p, parte) in mondo.ports.Select(p => (p, Parte(p))).OrderBy(x => x.Item2?.adatto == true || tappe != null && tappe.Exists(t => t.portId == x.p.id) ? 0 : x.p.owner == Owner.Player ? 1 : 2))
                {
                    var dove = Sul(p.dock);
                    if (!Vicino(dove)) continue;
                    var noto = gioco.vision.Knows(p.dock);
                    var posto = tappe?.FindIndex(t => t.portId == p.id) ?? -1;
                    var titolo = !noto ? "Porto ignoto" : posto >= 0 ? $"{posto + 1}. {p.name}" : p.owner == Owner.Player ? $"{p.name} · Liv {Production.PortLevel(p)}" : p.name;
                    var sotto = !noto ? "da esplorare" : parte is var (adatto, testo) && adatto ? testo + (p.owner == Owner.Player ? "" : ", nemico") : p.owner == Owner.Player ? p.specialty : $"{p.specialty} · nemico, difesa {p.defence.level}";
                    var segni = noto ? Insegna(p) : new[] { "port" };
                    // Con la mappa lontana, o mentre si guarda una rotta, i cartellini si toccherebbero: resta la scritta semplice.
                    var targa = vicina && tappe == null;
                    if (targa && p.owner == Owner.Player && noto) { titolo = p.name; sotto = $"Liv {Production.PortLevel(p)} · {sotto}"; }
                    var mezzo = targa ? 12 + Mathf.Max(titolo.Length * 4.9f, sotto.Length * 3.2f + segni.Length * 11) : 8 + Mathf.Max(titolo.Length * 4, sotto.Length * 3.2f);
                    var spazio = new Rect(dove.x - mezzo, dove.y - 56, mezzo * 2, 56);
                    // Se manca posto resta solo l'icona.
                    var stretto = scritti.Exists(r => r.Overlaps(spazio)) || tappe == null && (spazio.xMin < 0 || spazio.xMax > Largo);
                    scritti.Add(stretto ? new Rect(dove.x - 14 * segni.Length, dove.y - 26, 28 * segni.Length, 26) : spazio);
                    var c = Prendi("p" + p.id, $"porto {(p.owner == Owner.Player ? "mio" : "nemico")}{(posto >= 0 ? " tappa" : "")}{(parte is var (si, _) ? si ? " adatto" : " fioco" : "")}{(targa && !stretto ? " targa" : "")}");
                    Icona(c, segni);
                    Scrivi(c.nome, stretto ? "" : titolo);
                    Scrivi(c.sotto, stretto ? "" : sotto);
                    Metti(c, dove);
                }
            foreach (var f in sessione.Segnati())
            {
                var c = Prendi("f" + f.key, f.key == sessione.ricerca?.toccato ? "trovato preso" : "trovato");
                Scrivi(c.nome, f.level.ToString());
                Scrivi(c.sotto, "");
                Metti(c, Sul(f.at));
            }
        }

        void Covi(bool mappa)
        {
            if (mappa && (vista.Campo > MappaVicina || sessione.InModifica != null)) return;
            foreach (var l in gioco.world.lairs)
            {
                if (!gioco.vision.Knows(l.At)) continue;
                var bestia = gioco.world.ShipBy(l.shipId);
                // Un mostro che si vede ha già la sua scritta addosso.
                if (!mappa && bestia != null && gioco.Sees(bestia)) continue;
                var dove = Sul(l.At);
                if (!Vicino(dove)) continue;
                var chi = gioco.lairs.ResidentOf(l);
                var vuoto = l.shipId == null && l.left > 0;
                var c = Prendi("l" + l.id, vuoto ? "porto covo fioco" : "porto covo");
                Icona(c, chi != null ? Pezzi.Ic(chi.category) : "danger");
                Scrivi(c.nome, chi != null ? $"{Data.Of(chi.category).name} Liv {chi.level}" : $"Mostro Liv {l.next?.level ?? l.level}");
                Scrivi(c.sotto, vuoto ? Pezzi.Orologio(l.left) : "");
                Metti(c, dove);
                if (!mappa) continue;
                float mezza = c.nome.text.Length * 3.7f, alta = vuoto ? 62 : 46;
                var tutta = new Rect(dove.x - mezza, dove.y - alta, mezza * 2, alta);
                if (!scritti.Exists(r => r.Overlaps(tutta))) { scritti.Add(tutta); continue; }
                Scrivi(c.nome, "");
                Scrivi(c.sotto, "");
                tutta = new Rect(dove.x - 16, dove.y - 30, 32, 30);
                if (scritti.Exists(r => r.Overlaps(tutta))) Metti(c, dove, 0); else scritti.Add(tutta);
            }
        }

        /// <summary>I posti intorno a un segno, dal più vicino.</summary>
        static readonly List<Vector2> Scarti = new[] { 0f, 30, 50, 75, 100, 130, 170, 220, 280, 350 }.SelectMany(r => Enumerable.Range(0, r > 0 ? 16 : 1).Select(k => new Vector2(Mathf.Sin(k * Mathf.PI / 8), Mathf.Cos(k * Mathf.PI / 8)) * r)).ToList();

        /// <summary>Quanto manca prima che i barili vadano a fondo. Sulla mappa solo quelli persi dal giocatore.</summary>
        readonly List<Rect> relittiScritti = new List<Rect>();
        void Relitti(bool mappa)
        {
            relittiScritti.Clear();
            foreach (var r in partita.navi.relitti)
            {
                if (!r.mio && (mappa || !gioco.vision.Sees(r.dove))) continue;
                var dove = Sul(r.dove);
                if (!Vicino(dove)) continue;
                // In mare la scritta sta sull'orlo alto del cerchio, così non copre i barili.
                if (!mappa) for (var i = 0; i < 12; i++) dove.y = Mathf.Min(dove.y, Sul(new Pt(r.dove.x + Math.Sin(i * .5236) * r.raggio, r.dove.z + Math.Cos(i * .5236) * r.raggio)).y);
                // Mentre si impara a ripartire i propri barili aspettano, e non c'è niente da contare.
                var aspetta = r.mio && gioco.missions.Teaching;
                var c = Prendi("r" + r.id, "relitto" + (r.mio ? " mio" : "") + (!aspetta && r.resta < (r.mio ? 60 : 15) ? " scade" : ""));
                if (mappa) Icona(c, "barrels");
                else Icona(c);
                Scrivi(c.nome, r.mio ? "Carico da recuperare" : "");
                Scrivi(c.sotto, aspetta ? "ti aspetta" : Pezzi.Orologio(r.resta));
                if (mappa)
                {
                    // Il segno sta sul suo carico. Se lì c'è un riquadro, un altro carico o un porto, va nel posto libero più vicino.
                    var mezza = c.nome.text.Length * 3.9f;
                    Rect Segno(Vector2 q, bool nome) => nome ? new Rect(q.x - mezza, q.y - 66, mezza * 2, 66) : new Rect(q.x - 24, q.y - 47, 48, 47);
                    bool Sta(Rect q) => q.xMin >= 2 && q.yMin >= 2 && q.xMax <= Largo - 2 && q.yMax <= Lungo - 2 && !scritti.Exists(o => o.Overlaps(q));
                    var porti = vista.Campo < MappaVicina ? gioco.world.ports.Select(p => Sul(p.dock)).Where(p => Vector2.Distance(p, dove) < 130).Select(p => new Rect(p.x - 60, p.y - 56, 120, 56)).ToList() : new List<Rect>();
                    var dritto = dove + new Vector2(0, -6);
                    foreach (var libero in new[] { true, false })
                    {
                        var trovato = Scarti.FindIndex(k => Sta(Segno(dritto + k, false)) && !(libero && porti.Exists(o => o.Overlaps(Segno(dritto + k, false)))));
                        if (trovato < 0) continue;
                        dove = dritto + Scarti[trovato];
                        break;
                    }
                    // Il nome solo se ci sta tutto: il tempo c'è sempre.
                    var intero = Sta(Segno(dove, true)) && !porti.Exists(o => o.Overlaps(Segno(dove, true)));
                    if (!intero) Scrivi(c.nome, "");
                    scritti.Add(Segno(dove, intero));
                }
                else
                {
                    dove.y -= 4;
                    // Carichi vicini: le scritte si impilano invece di coprirsi.
                    Rect Scritta() => new Rect(dove.x - 80, dove.y - 40, 160, 40);
                    for (var i = 0; i < 4 && relittiScritti.Find(o => o.Overlaps(Scritta())) is var sopra && sopra.width > 0; i++) dove.y = sopra.yMin - 1;
                    relittiScritti.Add(Scritta());
                }
                Metti(c, dove);
            }
        }

        /// <summary>Navigando, il nome dei porti che si vedono.</summary>
        void Insegne()
        {
            foreach (var p in gioco.world.ports)
            {
                if (!gioco.vision.Knows(p.dock)) continue;
                var dove = Sul(p.dock, 7);
                if (!Vicino(dove)) continue;
                // Con una nave al molo il nome del porto sta sopra quello della nave, non in mezzo.
                foreach (var n in gioco.world.ships)
                {
                    if (n.category == Category.Tower || n.IsBeast || M.Distance(n.At, p.dock) > 60 || !gioco.Sees(n)) continue;
                    var sua = Sul(n.At, (float)Data.ShipLength(n.level) * .95f);
                    if (Mathf.Abs(sua.x - dove.x) < 130 && Mathf.Abs(sua.y - dove.y) < 46) dove.y = sua.y - 46;
                }
                var c = Prendi("p" + p.id, p.owner == Owner.Player ? "porto mio insegna" : "porto nemico insegna");
                Icona(c, Insegna(p));
                Scrivi(c.nome, p.name);
                Scrivi(c.sotto, p.owner == Owner.Player ? $"Liv {Production.PortLevel(p)}" : $"nemico, difesa {p.defence.level}");
                Metti(c, dove);
            }
        }

        // --- Danni in numeri ---

        /// <summary>I danni che fa o riceve la propria nave. Le palle della stessa bordata si sommano in un numero solo.</summary>
        void Colpita(GameEvent e)
        {
            var mio = e.fromId == gioco.world.playerId;
            if (!partita.scelte.danni || vista.Mappa > .5f || !mio && e.shipId != gioco.world.playerId || gioco.world.ShipBy(e.shipId) == null) return;
            var d = danni.Find(x => x.nave == e.shipId && x.mio == mio && x.critico == e.critical && x.eta < .45f);
            if (d == null)
            {
                var l = new Label { pickingMode = PickingMode.Ignore };
                l.AddToClassList("danno");
                if (!mio) l.AddToClassList("preso");
                if (e.critical) l.AddToClassList(e.super ? "enorme" : "critico");
                strato.Add(l);
                // I numeri di prima salgono per fargli posto: uno sopra l'altro non si leggerebbero.
                foreach (var x in danni) if (x.nave == e.shipId) x.spinta += e.super ? 50 : e.critical ? 38 : 28;
                danni.Add(d = new Danno { scritta = l, nave = e.shipId, mio = mio, dove = gioco.world.ShipBy(e.shipId).At, critico = e.critical, enorme = e.super, lato = UnityEngine.Random.Range(-10f, 10) });
            }
            d.quanto += e.damage;
            d.scritta.text = d.quanto < .5 ? "" : $"−{Math.Round(d.quanto)}{(d.critico ? "!" : "")}";
        }

        void Danni()
        {
            for (var i = danni.Count - 1; i >= 0; i--)
            {
                var d = danni[i];
                d.eta += Time.unscaledDeltaTime;
                d.su = Mathf.Lerp(d.su, d.spinta, Posto.Passo(Time.unscaledDeltaTime, 18));
                var n = gioco.world.ShipBy(d.nave);
                if (d.eta > 1.4f) { d.scritta.RemoveFromHierarchy(); danni.RemoveAt(i); continue; }
                // Il colpo che affonda si legge anche dopo che la nave è sparita.
                if (n != null) d.dove = n.At;
                var p = Sul(d.dove, 4);
                d.scritta.style.translate = new Translate(p.x + d.lato, p.y - 50 * Mathf.Sqrt(d.eta) - d.su);
                // Un critico arriva di colpo più grande, poi si assesta.
                if (d.critico) d.scritta.style.scale = new Scale(Vector3.one * (1 + .5f * Mathf.Clamp01(1 - d.eta / .18f)));
                d.scritta.style.opacity = Mathf.Clamp01((1.4f - d.eta) * 3);
            }
        }

        // --- Punti della rotta da trascinare ---

        /// <summary>Il tratto -1 è la rotta della nave del giocatore.</summary>
        struct Maniglia { public int tratto, posto; public Pt dove; public bool nuova; }
        readonly List<VisualElement> tasti = new List<VisualElement>();
        List<Maniglia> maniglie = new List<Maniglia>();
        (int tratto, int posto, Vector2 da, bool mossa, bool nuova)? presa;
        /// <summary>La rotta del giocatore si modifica sulla mappa mentre la nave naviga, con gli stessi gesti di quelle dei mercantili.</summary>
        bool LaMia => sessione.InModifica == null && sessione.InMostra == null && sessione.ricerca == null && sessione.affare == null && vista.Mappa >= .5f && gioco.CanBend;
        /// <summary>I punti ancora da raggiungere dopo quello tenuto col dito: la nave intanto va avanti e quelli prima spariscono.</summary>
        int dopo;

        /// <summary>Con due tappe il ritorno ripercorre l'andata, quindi c'è una sola linea da modificare.</summary>
        static List<Stop> Devia(List<Stop> tappe, int tratto, List<Pt> per)
        {
            var nuove = tappe.Select(t => t.Copy()).ToList();
            nuove[tratto].via = per;
            if (nuove.Count == 2) nuove[1 - tratto].via = Enumerable.Reverse(per).ToList();
            return nuove;
        }

        /// <summary>I "+" tra un punto e l'altro: a metà della strada vera, che gira attorno alle isole e passa dai varchi, non della linea d'aria.</summary>
        void Aggiunte(List<Maniglia> a, int tratto, List<Pt> punti, List<Pt> strada)
        {
            var lunghe = new double[strada.Count];
            for (var i = 1; i < strada.Count; i++) lunghe[i] = lunghe[i - 1] + M.Distance(strada[i - 1], strada[i]);
            // A che distanza lungo la strada passa vicino a un punto, da un certo posto in poi.
            double Dove(Pt p, double da)
            {
                double meglio = double.PositiveInfinity, qui = da;
                for (var i = 1; i < strada.Count; i++)
                {
                    var lungo = lunghe[i] - lunghe[i - 1];
                    if (lunghe[i] < da || lungo <= 0) continue;
                    Pt u = strada[i - 1], v = strada[i];
                    var t = Math.Max((da - lunghe[i - 1]) / lungo, Math.Max(0, Math.Min(1, ((p.x - u.x) * (v.x - u.x) + (p.z - u.z) * (v.z - u.z)) / (lungo * lungo))));
                    var d = M.Distance(p, new Pt(u.x + (v.x - u.x) * t, u.z + (v.z - u.z) * t));
                    if (d < meglio - .01) (meglio, qui) = (d, lunghe[i - 1] + lungo * t);
                }
                return qui;
            }
            Pt Lungo(double quanto)
            {
                var i = 1;
                while (i < strada.Count - 1 && lunghe[i] < quanto) i++;
                var t = lunghe[i] > lunghe[i - 1] ? Math.Max(0, Math.Min(1, (quanto - lunghe[i - 1]) / (lunghe[i] - lunghe[i - 1]))) : 0;
                return new Pt(strada[i - 1].x + (strada[i].x - strada[i - 1].x) * t, strada[i - 1].z + (strada[i].z - strada[i - 1].z) * t);
            }
            if (strada.Count < 2) return;
            var prima = 0.0;
            for (var i = 0; i < punti.Count - 1; i++)
            {
                var poi = i == punti.Count - 2 ? lunghe[strada.Count - 1] : Dove(punti[i + 1], prima);
                var mezzo = Lungo((prima + poi) / 2);
                // Su un tratto cortissimo il + coprirebbe i porti: prima si ingrandisce la mappa.
                if (Vector2.Distance(Sul(punti[i]), Sul(mezzo)) + Vector2.Distance(Sul(mezzo), Sul(punti[i + 1])) >= TrattoCorto)
                    a.Add(new Maniglia { tratto = tratto, posto = i, nuova = true, dove = mezzo });
                prima = poi;
            }
        }

        void Maniglie()
        {
            // Il percorso si devia dopo aver confermato.
            var r = sessione.affare != null ? null : sessione.InModifica;
            maniglie.Clear();
            if (LaMia)
            {
                var via = gioco.Waypoints;
                for (var i = 0; i < via.Count; i++) maniglie.Add(new Maniglia { tratto = -1, posto = i, dove = via[i] });
                var punti = new List<Pt> { gioco.Player.At };
                punti.AddRange(via);
                punti.Add(gioco.Player.path[gioco.Player.path.Count - 1]);
                var strada = new List<Pt> { gioco.Player.At };
                strada.AddRange(gioco.Player.path);
                if (presa == null) Aggiunte(maniglie, -1, punti, strada);
            }
            else if (r == null || r.stops.Count < 2 || vista.Mappa < .5f) presa = null;
            else
            {
                var tratti = gioco.fleet.Plan(r).legs;
                var nuove = new List<Maniglia>();
                for (var t = 0; t < (r.stops.Count == 2 ? 1 : r.stops.Count); t++)
                {
                    var via = r.stops[t].via;
                    for (var i = 0; i < via.Count; i++) maniglie.Add(new Maniglia { tratto = t, posto = i, dove = via[i] });
                    if (presa != null) continue;
                    var punti = new List<Pt> { tratti[(t + tratti.Count - 1) % tratti.Count].Last() };
                    punti.AddRange(via);
                    punti.Add(tratti[t].Last());
                    var strada = new List<Pt> { punti[0] };
                    strada.AddRange(tratti[t]);
                    Aggiunte(nuove, t, punti, strada);
                }
                maniglie.AddRange(nuove);
            }
            while (tasti.Count < maniglie.Count) tasti.Add(Tasto(tasti.Count));
            // Mai togliere un tasto: se il dito lo sta tenendo, il trascinamento si interromperebbe.
            for (var i = 0; i < tasti.Count; i++)
            {
                var c = i < maniglie.Count;
                tasti[i].style.display = c ? DisplayStyle.Flex : DisplayStyle.None;
                if (!c) continue;
                tasti[i].EnableInClassList("nuova", maniglie[i].nuova);
                var p = Sul(maniglie[i].dove);
                tasti[i].style.translate = new Translate(p.x, p.y);
            }
        }

        VisualElement Tasto(int i)
        {
            var e = new VisualElement();
            e.AddToClassList("maniglia");
            var tondo = new VisualElement { pickingMode = PickingMode.Ignore };
            tondo.Add(new Label("+") { pickingMode = PickingMode.Ignore });
            e.Add(tondo);
            strato.Add(e);
            e.RegisterCallback<PointerDownEvent>(v =>
            {
                if (i >= maniglie.Count) return;
                presa = (maniglie[i].tratto, maniglie[i].posto, v.position, false, maniglie[i].nuova);
                e.CapturePointer(v.pointerId);
            });
            e.RegisterCallback<PointerMoveEvent>(v =>
            {
                var r = sessione.InModifica;
                if (!(presa is var (tratto, posto, da, mossa, nuova)) || !e.HasPointerCapture(v.pointerId)) return;
                if (!mossa && Vector2.Distance(v.position, da) < Trascina) return;
                if (tratto < 0)
                {
                    if (!LaMia) return;
                    var miei = gioco.Waypoints;
                    if (!mossa) { dopo = miei.Count - posto - (nuova ? 0 : 1); if (nuova) miei.Insert(posto, default); }
                    // Il punto che si sta spostando è già stato raggiunto: il gesto finisce lì.
                    var mio = miei.Count - 1 - dopo;
                    if (mio < 0) return;
                    miei[mio] = vista.SulMare(new Vector2(v.position.x / punto, Screen.height - v.position.y / punto));
                    presa = (tratto, posto, da, true, nuova);
                    gioco.SetWaypoints(miei);
                    return;
                }
                if (r == null) return;
                var via = r.stops[tratto].via.ToList();
                if (nuova && !mossa) via.Insert(posto, default); else if (posto >= via.Count) return;
                via[posto] = vista.SulMare(new Vector2(v.position.x / punto, Screen.height - v.position.y / punto));
                presa = (tratto, posto, da, true, nuova);
                gioco.SetStops(r.id, Devia(r.stops, tratto, via));
            });
            void Lascia(int id)
            {
                var r = sessione.InModifica;
                if (e.HasPointerCapture(id)) e.ReleasePointer(id);
                // Un tocco senza trascinare toglie il punto.
                if (presa is var (quale, n, _, spostata, aggiunta) && quale < 0)
                {
                    var miei = gioco.Waypoints;
                    if (!spostata && !aggiunta && n < miei.Count) { miei.RemoveAt(n); gioco.SetWaypoints(miei); }
                    partita.SalvaPresto();
                }
                else if (r != null && presa is var (tratto, posto, _, mossa, nuova))
                {
                    if (!mossa && !nuova && posto < r.stops[tratto].via.Count) { var via = r.stops[tratto].via.ToList(); via.RemoveAt(posto); sessione.Tappe(r.id, Devia(r.stops, tratto, via)); }
                    else if (mossa) partita.Salva();
                }
                presa = null;
            }
            e.RegisterCallback<PointerUpEvent>(v => Lascia(v.pointerId));
            e.RegisterCallback<PointerCancelEvent>(v => Lascia(v.pointerId));
            return e;
        }
    }
}
