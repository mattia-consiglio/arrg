using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;

namespace Arrg.Gioco
{
    /// <summary>
    /// I bordi dello schermo si colorano quando c'è un pericolo: rosso se la nave sta per affondare, giallo se dei nemici puntano un porto, arancione mentre lo attaccano.
    /// Stanno sotto scritte e pulsanti, arrivano fino al margine vero dello schermo e non prendono i tocchi.
    /// </summary>
    public sealed class Bordi : VisualElement
    {
        const float PocaVita = .25f, VitaRipresa = .32f, Battiti = .7f, Annuncio = 7;
        const int Giri = 9;
        static readonly Color Rosso = new Color(.82f, .07f, .05f), Giallo = new Color(1, .84f, .22f), Arancione = new Color(1, .5f, 0);

        Color colore;
        float quanto, da;
        int quale;

        public Bordi()
        {
            pickingMode = PickingMode.Ignore;
            AddToClassList("strato");
            style.opacity = 0;
            generateVisualContent += Disegna;
        }

        public void Aggiorna(Game gioco, bool nascosti, float dt)
        {
            var io = gioco.Player;
            var vita = io == null ? 1 : (float)(io.hp / Data.StatsFor(io).maxHp);
            var assedio = gioco.world.siege;
            var ora = nascosti ? 0 : vita < (quale == 3 ? VitaRipresa : PocaVita) ? 3 : assedio == null ? 0 : assedio.arrived ? 2 : 1;
            if (ora != quale) (quale, da) = (ora, 0);
            da += dt;
            var onda = .5f - .5f * Mathf.Cos(da * Battiti * 2 * Mathf.PI);
            // Il rosso respira finché dura. Gli altri respirano all'annuncio, poi restano fermi e tenui.
            var annuncio = Mathf.Clamp01((Annuncio - da) / 1.5f);
            var meta = quale == 3 ? Mathf.Lerp(.35f, .8f, onda) : quale == 2 ? Mathf.Lerp(.5f, Mathf.Lerp(.45f, .85f, onda), annuncio) : quale == 1 ? Mathf.Lerp(.3f, Mathf.Lerp(.25f, .6f, onda), annuncio) : 0;
            quanto = Mathf.MoveTowards(quanto, meta, dt * 2.5f);
            if (quale > 0)
            {
                var c = quale == 3 ? Rosso : quale == 2 ? Arancione : Giallo;
                if (c != colore) { colore = c; MarkDirtyRepaint(); }
            }
            style.opacity = quanto;
            style.display = quanto > .002f ? DisplayStyle.Flex : DisplayStyle.None;
        }

        void Disegna(MeshGenerationContext x)
        {
            float w = contentRect.width, h = contentRect.height, largo = Mathf.Min(w, h) * (colore == Rosso ? .17f : .13f);
            if (!(w > 1) || !(h > 1)) return;
            // Giallo e arancione, trasparenti sul blu, diventano grigi e marroni: stanno più pieni ma solo sul bordo.
            // Cornici una dentro l'altra, sempre più trasparenti: solo il bordo si ridisegna, il centro dello schermo non costa niente.
            var m = x.Allocate((Giri + 1) * 4, Giri * 24);
            for (var g = 0; g <= Giri; g++)
            {
                float t = g / (float)Giri, d = largo * t, a = colore == Rosso ? (1 - t) * (1 - t) * .6f : (1 - t) * (1 - t) * (1 - t) * .95f;
                var c = new Color(colore.r, colore.g, colore.b, a);
                m.SetNextVertex(new Vertex { position = new Vector3(d, d, Vertex.nearZ), tint = c });
                m.SetNextVertex(new Vertex { position = new Vector3(w - d, d, Vertex.nearZ), tint = c });
                m.SetNextVertex(new Vertex { position = new Vector3(w - d, h - d, Vertex.nearZ), tint = c });
                m.SetNextVertex(new Vertex { position = new Vector3(d, h - d, Vertex.nearZ), tint = c });
            }
            for (var g = 0; g < Giri; g++)
                for (var l = 0; l < 4; l++)
                {
                    int a = g * 4 + l, b = g * 4 + (l + 1) % 4, c = a + 4, e = b + 4;
                    foreach (var i in new[] { a, b, e, a, e, c }) m.SetNextIndex((ushort)i);
                }
        }
    }
}
