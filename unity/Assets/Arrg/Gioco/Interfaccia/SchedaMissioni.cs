using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>Le missioni: quella in vista, l'elenco con i premi, e la festa quando se ne compie una.</summary>
    public sealed partial class Schermo
    {
        static IEnumerable<(string icona, string nome, double quanto)> Premi(Reward r)
        {
            if (r.gold > 0) yield return ("gold", "oro", r.gold);
            foreach (var (g, n) in r.goods) yield return (Ic(g), Piccolo(g), n);
            if (r.gear is GearId id) yield return (Ic(id), Data.Gear[(int)id].name.ToLower(), 1);
        }
        static Nodo InPremio(Reward r, float grande = 22, bool nomi = false) =>
            r.perk != null ? D("riga a-capo premi", I("food", grande), T(r.perk, "piccolo")) : D("riga a-capo premi", Premi(r).Select(p => D("riga stretta", I(p.icona, grande), T($"{(p.icona == "gold" ? "" : "+")}{(p.icona == "gold" ? Soldi(p.quanto) : $"{p.quanto:0}")}{(nomi && p.icona != "gold" ? " " + p.nome : "")}", "forte"))).ToArray());

        static string A(Mission m, Arrg.Regole.Game gioco, string tra) => m.progress == null ? null : $"{m.progress(gioco).now:0}{tra}{m.progress(gioco).goal:0}";
        /// <summary>La nave sta già andando dal nemico, o lo combatte.</summary>
        bool InCaccia => gioco.quarry != null || gioco.Player?.targetId != null;

        /// <summary>Una missione sola in vista, su una riga: toccandola si apre l'elenco di tutte.</summary>
        Nodo CartaMissione()
        {
            var tutte = gioco.missions;
            var premi = tutte.Owed.Count;
            if (tutte.log.met.Count == Missions.All.Length && premi == 0) return null;
            var m = s.Seguita;
            var ora = m != null && InCaccia && (Sessione.Lunga(m) || !s.Tace(m)) ? Passi.Ora(m, gioco).intanto : null;
            var nuove = tutte.Fresh;
            void Elenco() { Apri(Pannello.Missioni); if (aperto == Pannello.Missioni) tutte.MarkSeen(); }
            return D("riga missione",
                B("traguardo", Elenco, I(m == null ? "star" : Passi.Di(m.id).icona, 24), Nome(m?.title ?? "Missioni", ora), m == null ? null : T(A(m, gioco, "/") ?? "", "forte"), nuove > 0 ? T(nuove.ToString(), "avviso") : null).Chiave(m?.id),
                premi > 0 ? B("forziere", Elenco, I("chest", 40), T(premi.ToString(), "avviso")).Guida("forziere") : null).Vivo(SottoLoStato);
        }

        /// <summary>In verticale la missione sta sotto lo stato della nave, che cresce quando i numeri vanno a capo.</summary>
        void SottoLoStato(VisualElement e)
        {
            var stato = indietro.Q(null, "stato");
            var alto = stato == null || !radice.ClassListContains("verticale") ? new StyleLength(StyleKeyword.Null) : stato.layout.yMax + 6;
            if (!float.IsNaN(alto.value.value) && e.style.top != alto) e.style.top = alto;
        }

        Nodo Riscuoti(Mission m, Action poi = null, bool nebbia = false) => B(nebbia ? "bruma-tasto" : "fuoco", () =>
        {
            if (!s.Riscuoti(m.id)) return;
            if (partita.scelte.feste) Vola(m.reward);
            poi?.Invoke();
        }, nebbia ? D("bruma-luce") : null, T("Riscuoti")).Spento(s.Impedisce(m) != null).Guida("riscuoti");

        Nodo SchedaMissioni()
        {
            var tutte = gioco.missions;
            var vista = s.Seguita;
            Nodo Riga(Mission m)
            {
                var stato = tutte.StateOf(m);
                var chiusa = stato == MissionState.Locked;
                var conto = A(m, gioco, " di ");
                return D("voce a-capo", I(chiusa ? "lock" : Passi.Di(m.id).icona, 34),
                    D("nome", T(m.title + (conto != null && !chiusa ? $"  <size=80%>{conto}</size>" : "")),
                        chiusa ? Tutti(tutte.NeedsOf(m).Select(n => D("riga stretta piccolo", I(n.ok ? "check" : "close", 14), T(n.text)))) : T(m.text(gioco), "piccolo"), InPremio(m.reward)),
                    stato == MissionState.Taken ? Bottone(null, "Portami lì", () => { Chiudi(); s.MostraMissione(m.id); }, m == vista) : null,
                    stato == MissionState.Taken && !m.Story ? Bottone(null, "Lascia", () => s.Abbandona(m.id)) : null,
                    stato == MissionState.Free ? Bottone(null, "Accetta", () => s.Accetta(m.id), true) : null).Classe("fioco", chiusa).Chiave("m" + m.id);
            }
            Nodo Gruppo(string titolo, IEnumerable<Mission> quali) { var lista = quali.ToList(); return lista.Count == 0 ? null : Tutti(T(titolo, "capo"), Tutti(lista.Select(Riga))); }
            IEnumerable<Mission> In(MissionState q) => Missions.All.Where(m => tutte.StateOf(m) == q);
            var dovute = tutte.Owed;
            return Scheda($"Missioni  <size=80%>{tutte.log.met.Count} di {Missions.All.Length}</size>", Chiudi, null, null,
                dovute.Count == 0 ? null : Tutti(T("Premi da riscuotere", "capo"), Tutti(dovute.Select(m =>
                {
                    var no = s.Impedisce(m);
                    return D("voce", I(Passi.Di(m.id).icona, 34), D("nome", T(m.title), InPremio(m.reward), no == null ? null : T(no, "piccolo male")), Riscuoti(m)).Chiave("p" + m.id);
                }))),
                Gruppo("Principale", In(MissionState.Taken).Where(m => m.Story)), Gruppo("Accettate", In(MissionState.Taken).Where(m => !m.Story)), Gruppo("Da accettare", In(MissionState.Free)), Gruppo("Bloccate", In(MissionState.Locked)),
                tutte.log.met.Count == 0 ? null : Tutti(T("Compiute", "capo"), Tutti(In(MissionState.Done).Select(m => D("riga fatto", I("check", 18), T(m.title)))))).Chiave("missioni");
        }

        // --- La festa ---

        string festa;
        float festaDa;

        /// <summary>Missione compiuta: un timbro con raggi e coriandoli, oppure solo un avviso se le feste sono spente.</summary>
        Nodo Festa(Mission m)
        {
            if (festa != m.id) (festa, festaDa) = (m.id, Time.unscaledTime);
            var grande = partita.scelte.feste;
            var no = s.Impedisce(m);
            // Raggi e coriandoli stanno sopra la nebbia, nella parte di schermo che resta libera.
            var sopra = !grande ? null : D("festa",
                Disegno("raggi", Raggi).Vivo(GiraRaggi),
                Disegno("raggi", Coriandola).Vivo(e => { if (Time.unscaledTime - festaDa < 2) e.MarkDirtyRepaint(); }),
                T("Missione compiuta", "timbro").Vivo(e => { var t = Mathf.Clamp01((Time.unscaledTime - festaDa) / .28f); e.style.scale = new Scale(Vector3.one * Mathf.Lerp(2.4f, 1, 1 - (1 - t) * (1 - t))); }));
            return Bruma("festa" + m.id, new[] { T(grande ? "La tua ricompensa" : "Missione compiuta", "bruma-riga"), T(m.title, "bruma-titolo"), Filo() },
                new[] { InPremio(m.reward, 34, true).Classe("bruma-merci"), no == null ? null : D("bruma-notizia", I("hold", 26), T(no)) },
                InFila(Piano("Più tardi", s.ChiudiFesta), Riscuoti(m, s.ChiudiFesta, true)), sopra, grande);
        }

        static readonly Color[] Coriandoli = { Tinte.Hex(0xf2c14e), Tinte.Hex(0xb93a26), Tinte.Hex(0x4f9d4b), Tinte.Hex(0x3b8bbd), Tinte.Hex(0xfff1c9) };
        /// <summary>Quante volte i raggi si sono mossi, per le misure.</summary>
        public int mosse;
        int mossi;
        /// <summary>I raggi si disegnano una volta sola: poi la scheda video gira e allarga lo stesso disegno.</summary>
        void GiraRaggi(VisualElement e)
        {
            var t = Time.unscaledTime - festaDa;
            e.style.rotate = new Rotate(Angle.Radians(t * .35f));
            e.style.scale = new Scale(Vector3.one * Mathf.Max(.001f, Mathf.SmoothStep(0, 1, t / .5f)));
            if (mossi != Time.frameCount) { mossi = Time.frameCount; mosse++; }
        }
        /// <summary>Dodici spicchi pieni al centro che si sfumano verso la punta e, appena, sui fianchi.</summary>
        void Raggi(MeshGenerationContext c)
        {
            const int quanti = 12, giri = 7, lati = 4;
            const float lungo = 330, largo = Mathf.PI / 13;
            var mezzo = c.visualElement.contentRect.center;
            var m = c.Allocate(quanti * giri * lati, quanti * (giri - 1) * (lati - 1) * 6);
            for (var i = 0; i < quanti; i++)
                for (var g = 0; g < giri; g++)
                    for (var l = 0; l < lati; l++)
                    {
                        var r = g / (giri - 1f);
                        var a = i * Mathf.PI * 2 / quanti + largo * (l == 0 ? 0 : l == 1 ? .22f : l == 2 ? .78f : 1);
                        var forza = l == 0 || l == 3 ? 0 : .5f * (1 - Mathf.SmoothStep(0, 1, (r - .3f) / .7f));
                        m.SetNextVertex(new Vertex { position = new Vector3(mezzo.x + Mathf.Cos(a) * r * lungo, mezzo.y + Mathf.Sin(a) * r * lungo, Vertex.nearZ), tint = new Color(1, .84f, .4f, forza) });
                    }
            for (var i = 0; i < quanti; i++)
                for (var g = 0; g < giri - 1; g++)
                    for (var l = 0; l < lati - 1; l++)
                    {
                        var v = (i * giri + g) * lati + l;
                        foreach (var k in new[] { v, v + lati, v + lati + 1, v, v + lati + 1, v + 1 }) m.SetNextIndex((ushort)k);
                    }
        }
        void Coriandola(MeshGenerationContext c)
        {
            var t = Time.unscaledTime - festaDa;
            var (d, mezzo) = (c.painter2D, c.visualElement.contentRect.center);
            for (var i = 0; i < 26; i++)
            {
                var v = (t - .2f - i % 5 * .03f) / 1.5f;
                if (v < 0 || v > 1) continue;
                float a = i / 26f * Mathf.PI * 2 + i % 3 * .3f, lontano = (110 + i * 37 % 90) * (1 - (1 - v) * (1 - v)), gira = i * 97 % 7 + v * (i * 97 % 5 - 2) * 6.3f;
                var p = mezzo + new Vector2(Mathf.Cos(a) * lontano, Mathf.Sin(a) * lontano * .6f - 30 * v + 130 * v * v);
                Vector2 x = new Vector2(Mathf.Cos(gira), Mathf.Sin(gira)) * 5, y = new Vector2(-Mathf.Sin(gira), Mathf.Cos(gira)) * 3;
                var colore = Coriandoli[i % 5];
                colore.a = Mathf.Clamp01((1 - v) * 3);
                d.fillColor = colore;
                d.BeginPath(); d.MoveTo(p + x + y); d.LineTo(p + x - y); d.LineTo(p - x - y); d.LineTo(p - x + y); d.ClosePath(); d.Fill();
            }
        }

        // --- I premi che volano verso il loro contatore ---

        sealed class Volante { public Image cosa; public Vector2 da, via; public string conto; public float eta; }
        readonly List<Volante> volanti = new List<Volante>();
        const float Volo = .75f;

        /// <summary>Le icone partono dal pulsante e arrivano al contatore. Di pezzi uguali ne volano al massimo otto.</summary>
        void Vola(Reward r)
        {
            var da = Trova("riscuoti")?.worldBound.center ?? new Vector2(sotto.worldBound.width / 2, sotto.worldBound.height / 2);
            foreach (var (icona, _, quanto) in Premi(r))
                for (var i = 0; i < Math.Min(8, icona == "gold" ? 8 : quanto); i++)
                {
                    var cosa = new Image { image = Icone.Foglio(icona), uv = Icone.Dove(icona), pickingMode = PickingMode.Ignore };
                    cosa.AddToClassList("volante");
                    radice.Add(cosa);
                    volanti.Add(new Volante { cosa = cosa, da = da, via = new Vector2(UnityEngine.Random.Range(-65f, 65), -30 - UnityEngine.Random.Range(0f, 50)), conto = icona == "gold" ? "conto oro" : r.gear != null && icona == Ic(r.gear.Value) ? "conto attacco" : "conto stiva", eta = -i * .045f });
                }
        }
        void FaiVolare(float dt)
        {
            for (var i = volanti.Count - 1; i >= 0; i--)
            {
                var v = volanti[i];
                v.eta += dt;
                var t = Mathf.Clamp01(v.eta / Volo);
                var a = (sotto.Q(v.conto) ?? indietro.Q(v.conto))?.worldBound.center ?? new Vector2(60, 60);
                var alto = v.da + v.via;
                var p = t < .35f ? Vector2.Lerp(v.da, alto, Mathf.Sin(t / .35f * Mathf.PI / 2)) : Vector2.Lerp(alto, a, (t - .35f) / .65f * ((t - .35f) / .65f));
                v.cosa.style.translate = new Translate(p.x - 13, p.y - 13);
                v.cosa.style.opacity = v.eta < 0 ? 0 : 1;
                if (t >= 1) { v.cosa.RemoveFromHierarchy(); volanti.RemoveAt(i); }
            }
        }
    }
}
