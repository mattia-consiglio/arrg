using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;

namespace Arrg.Gioco
{
    /// <summary>Cerca da solo scritte e icone che si coprono, che escono dal loro riquadro o che sono tagliate. Si usa dalle prove, con "impagina" in un copione.</summary>
    public sealed partial class Schermo
    {
        const float Tolleranza = 2;

        /// <summary>I pannelli da guardare con la partita di adesso.</summary>
        public IEnumerable<(string nome, Action apri)> DaImpaginare()
        {
            foreach (var n in new[] { "nave", "flotta.mercantili", "flotta.guerra", "flotta.porti", "flotta.mari", "porti", "missioni", "munizioni", "spese", "impostazioni", "impostazioni.avanzate", "rotta", "rotta.legno", "affare", "cerca", "cerca.navi", "ricerca.capitano", "ricerca.squadra", "ricerca.commercio", "ricerca.mestieri", "ricerca.artiglieria", "ricerca.palle", "ricerca.fusioni", "lezione" })
                yield return (n, () => { Richiudi(); Prova(n); });
            foreach (var r in Research.All) yield return ("ricerca " + r.id, () => { Richiudi(); Prova("ricerca." + r.id); });
            foreach (var g in Data.AllGoods) yield return ("risorse " + g, () => { Richiudi(); Prova("flotta.risorse"); merce = g; });
            foreach (var p in mondo.ports.Where(p => p.owner == Owner.Player).ToList())
                foreach (Sezione parte in Enum.GetValues(typeof(Sezione)))
                    yield return ($"porto {p.name}, {parte}", () => { Richiudi(); (aperto, luogo, sezione) = (Pannello.Porto, p.id, parte); });
            for (var i = 0; i < Missions.All.Count(); i++) { var quale = i; yield return ("festa " + i, () => Prova("festa." + quale)); }
            foreach (var (id, quale) in Trama.Tutte())
                for (var b = 0; b < Trama.Scena(id, quale).Length; b++)
                {
                    var battuta = b;
                    yield return ($"{id} {quale}, battuta {b}", () => { Richiudi(); s.ChiudiFesta(); var d = s.Scena(id, quale); for (var k = 0; k < battuta; k++) { d.Tocca(); d.Tocca(); } d.Tocca(); s.dialogo = d; });
                }
        }
        /// <summary>Stringe apposta una ricetta: il controllo deve accorgersene, altrimenti non controlla niente.</summary>
        public void Rovina() { foreach (var fila in sotto.Query(className: "ricetta-fila").ToList()) foreach (var dose in fila.Children()) { dose.style.flexBasis = 44; dose.style.flexGrow = 0; dose.style.flexShrink = 0; } }
        public void Richiudi() { Chiudi(); spese = false; s.Riponi(); s.dialogo = null; s.lontano = null; }

        static bool SiVede(VisualElement e)
        {
            for (var x = e; x != null; x = x.parent) if (x.resolvedStyle.display == DisplayStyle.None || x.resolvedStyle.visibility == Visibility.Hidden || x.resolvedStyle.opacity < .05f) return false;
            return true;
        }
        /// <summary>Il pannello a cui appartiene: quelli appoggiati sopra gli altri possono coprirli.</summary>
        static VisualElement Piano(VisualElement e)
        {
            for (var x = e; x != null; x = x.parent) if (x.resolvedStyle.position == Position.Absolute) return x;
            return null;
        }

        public List<string> Difetti()
        {
            var trovati = new List<string>();
            var cose = new List<(VisualElement chi, Rect dove, string nome, VisualElement piano)>();
            foreach (var e in (mostrata != null && !esce ? bruma : sotto).Query<VisualElement>().ToList())
            {
                if (e is ScrollView || e.GetFirstAncestorOfType<Scroller>() != null || !SiVede(e)) continue;
                var r = e.worldBound;
                string nome;
                if (e is Label l && !string.IsNullOrWhiteSpace(l.text))
                {
                    nome = "\"" + System.Text.RegularExpressions.Regex.Replace(l.text, "<.*?>", "").Replace("\n", " ") + "\"";
                    var dentro = l.contentRect;
                    var aCapo = l.resolvedStyle.whiteSpace == WhiteSpace.Normal;
                    var vera = l.MeasureTextSize(l.text, aCapo ? dentro.width + 1 : 0, aCapo ? VisualElement.MeasureMode.AtMost : VisualElement.MeasureMode.Undefined, 0, VisualElement.MeasureMode.Undefined);
                    if (vera.x > dentro.width + Tolleranza || vera.y > dentro.height + Tolleranza) trovati.Add($"non ci sta: {nome} vuole {vera.x:0}x{vera.y:0}, ha {dentro.width:0}x{dentro.height:0}");
                    // Una parola più lunga della riga viene spezzata a metà.
                    if (aCapo) foreach (var parola in System.Text.RegularExpressions.Regex.Replace(l.text, "<.*?>", "").Split(' ', '\n'))
                        if (parola.Length > 1 && l.MeasureTextSize(parola, 0, VisualElement.MeasureMode.Undefined, 0, VisualElement.MeasureMode.Undefined).x is var lunga && lunga > dentro.width + Tolleranza) trovati.Add($"parola spezzata: {parola} in {nome}, vuole {lunga:0}, ha {dentro.width:0}");
                    var c = l.LocalToWorld(dentro);
                    // Conta lo spazio delle lettere, non quello vuoto attorno.
                    var a = l.resolvedStyle.unityTextAlign.ToString();
                    var x = a.EndsWith("Center") ? c.center.x - vera.x / 2 : a.EndsWith("Right") ? c.xMax - vera.x : c.x;
                    var y = a.StartsWith("Middle") ? c.center.y - vera.y / 2 : a.StartsWith("Lower") ? c.yMax - vera.y : c.y;
                    r = new Rect(x, y, vera.x, vera.y);
                }
                else if (e is Image && e.ClassListContains("icona")) { nome = "icona di " + (e.parent?.Q<Label>()?.text ?? "?"); if (r.width < 8 || r.height < 8) trovati.Add($"schiacciata: {nome} {r.width:0}x{r.height:0}"); }
                else if (e.ClassListContains("pulsante") || e.ClassListContains("dose")) { nome = null; }
                else continue;
                if (nome == "\"!\"") continue; // il bollino sta apposta a cavallo del bordo
                // Fuori dal riquadro che la contiene, o tagliata ai lati da un pannello che scorre.
                for (var p = e.parent; p != null && p != sotto && p != bruma; p = p.parent)
                {
                    var scorre = p.ClassListContains("unity-scroll-view__content-viewport");
                    // Le linguette che non ci stanno tutte scorrono di lato: quelle fuori vista non sono un difetto.
                    if (p is ScrollView && p.ClassListContains("linguette")) break;
                    var riquadro = p.ClassListContains("pulsante") || p.ClassListContains("voce") || p.ClassListContains("riquadro") || p.ClassListContains("ricetta") || p.ClassListContains("dose") || p.ClassListContains("scheda") || p.ClassListContains("testata");
                    if (!scorre && !riquadro) continue;
                    var b = p.worldBound;
                    if (r.xMin < b.xMin - Tolleranza || r.xMax > b.xMax + Tolleranza || !scorre && !p.ClassListContains("scheda") && e.GetFirstAncestorOfType<ScrollView>() == p.GetFirstAncestorOfType<ScrollView>() && (r.yMin < b.yMin - Tolleranza || r.yMax > b.yMax + Tolleranza))
                    { trovati.Add($"esce da {string.Join(".", p.GetClasses().Take(3))}: {nome ?? "pulsante " + e.Q<Label>()?.text}"); break; }
                }
                if (nome != null) cose.Add((e, r, nome, Piano(e)));
            }
            for (var i = 0; i < cose.Count; i++)
                for (var j = i + 1; j < cose.Count; j++)
                {
                    var (a, b) = (cose[i], cose[j]);
                    if (a.nome == "\"!\"" || b.nome == "\"!\"" || a.piano != b.piano || a.chi.Contains(b.chi) || a.chi.GetFirstAncestorOfType<ScrollView>() != b.chi.GetFirstAncestorOfType<ScrollView>()) continue;
                    var largo = Mathf.Min(a.dove.xMax, b.dove.xMax) - Mathf.Max(a.dove.xMin, b.dove.xMin);
                    var alto = Mathf.Min(a.dove.yMax, b.dove.yMax) - Mathf.Max(a.dove.yMin, b.dove.yMin);
                    if (largo > Tolleranza && alto > Tolleranza + 2) trovati.Add($"si coprono: {a.nome} e {b.nome}, {largo:0}x{alto:0}");
                }
            return trovati;
        }
    }
}
