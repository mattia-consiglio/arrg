using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le rotte dei mercantili e le zone di mare da tenere d'occhio.</summary>
    public sealed partial class Partita
    {
        static readonly Vector4 Sicura = Con(0xa8f0c0, .9f), Rischiosa = Con(0xff7a55, .95f), Spiata = Con(0xffb9a6, .8f), Nascosto = Con(0xe0402a, .2f), Bordo = Con(0xe0402a, .9f), Pericolo = Con(0xff5a3c, .13f), Ombra = Con(0x0c2a3c, .7f);
        const int MassimoTrattini = 1600;

        void RotteSulMare()
        {
            var mappa = vista.Mappa > .4f;
            var mostra = sessione.InMostra;
            if (mostra != null && mappa)
                foreach (var d in gioco.fleet.dangers)
                    if (gioco.vision.Knows(new Pt(d.zone.x, d.zone.z))) segni.Disco(new Pt(d.zone.x, d.zone.z), (float)d.zone.r, Pericolo);
            foreach (var z in sessione.Zone())
            {
                segni.Disco(new Pt(z.x, z.z), (float)z.r, Nascosto, .18f);
                segni.Cerchio(new Pt(z.x, z.z), (float)z.r, Bordo, .22f);
            }
            float grande = mappa ? vista.SullaMappa(1 / 130f) : .26f, ogni = mappa ? grande * 2.4f : 1.7f, y = mappa ? .3f : .1f;
            var n = 0;
            void Fila(Pt da, System.Collections.Generic.IEnumerable<Pt> punti, Vector4? colore)
            {
                var resto = 0.0;
                foreach (var a in punti)
                {
                    var lungo = M.Distance(da, a);
                    for (; resto < lungo && n < MassimoTrattini; resto += ogni)
                    {
                        var p = new Pt(da.x + (a.x - da.x) * resto / lungo, da.z + (a.z - da.z) * resto / lungo);
                        if (!mappa && !vista.Inquadra(p)) continue;
                        n++;
                        // Un bordo scuro sotto: sull'acqua bassa il chiaro da solo si perde.
                        if (mappa) segni.Trattino(p, grande * 3, Ombra, y - .05f);
                        segni.Trattino(p, grande * 2, colore ?? (gioco.fleet.Risky(p) ? Rischiosa : Sicura), y);
                    }
                    resto -= lungo;
                    da = a;
                }
            }
            foreach (var vera in gioco.world.routes)
            {
                var r = mostra?.id == vera.id ? mostra : vera;
                if (r.stops.Count < 2 || mostra != null && mostra != r) continue;
                var tratti = gioco.fleet.Plan(r).legs;
                // Con due tappe andata e ritorno coincidono.
                Fila(tratti[tratti.Count - 1].Last(), tratti.Take(tratti.Count == 2 ? 1 : tratti.Count).SelectMany(t => t), null);
            }
            // Chi è abbastanza esperto indovina la rotta del nemico che ha toccato.
            var spiato = gioco.world.ShipBy(scelta);
            if (spiato?.owner == Owner.Enemy && gioco.Player != null && Data.KnowsHow(gioco.Player, AbilityId.Course)) Fila(spiato.At, spiato.path, Spiata);
        }
    }
}
