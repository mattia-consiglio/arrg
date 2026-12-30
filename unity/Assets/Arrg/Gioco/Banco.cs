using System;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Arrg.Gioco
{
    /// <summary>Il banco di prova: ciò che il debug tiene acceso. Ciò che cambia la partita vale solo sulla copia.</summary>
    public sealed class Banco
    {
        /// <summary>Si sta giocando su una copia: resta vero anche ricaricando la scena, non chiudendo il gioco.</summary>
        public static bool inProva;

        /// <summary>Quanto corre il gioco: 0 fermo, 1 normale.</summary>
        public float velocita = 1;
        /// <summary>Quanto corre il giorno rispetto al resto.</summary>
        public float giorno = 1;
        /// <summary>Mostra le forme usate per gli urti.</summary>
        public bool forme;
        /// <summary>Il prossimo tocco sul mare sposta lì la nave.</summary>
        public bool salto;
        /// <summary>Pulsanti rapidi sullo schermo.</summary>
        public bool rapidi = true;
        /// <summary>Livello delle navi e dei mostri da chiamare.</summary>
        public int livello = 5;

        readonly Shake scossa = new Shake();
        public Action scosso;

        public void Avanza(Partita partita, float dt)
        {
            if (inProva && giorno > 1) partita.gioco.world.time += dt * velocita * (giorno - 1);
            if (!Application.isMobilePlatform) return;
            var sente = Accelerometer.current;
            if (sente == null) return;
            if (!sente.enabled) { InputSystem.EnableDevice(sente); sente.samplingFrequency = 60; return; }
            var a = sente.acceleration.ReadValue();
            if (scossa.Feel(a.x, a.y, a.z, Time.unscaledDeltaTime)) { scosso?.Invoke(); }
        }

        public void Salta(Partita partita, Pt dove)
        {
            salto = false;
            partita.gioco.Teleport(dove);
            partita.vista.mappa = false;
            partita.vista.centro = partita.gioco.Player?.At ?? dove;
            partita.vista.Torna();
        }

        static readonly Vector4 Nave = new Vector4(1, .85f, .1f, .95f), Terra = new Vector4(1, .15f, .1f, .8f), Cosa = new Vector4(1, .1f, .9f, .9f);
        /// <summary>I cerchi che le regole usano per gli urti: navi in giallo, terra in rosso. A terra, in viola, ciò che la gente aggira.</summary>
        public void Forme(Partita partita, Segni segni)
        {
            var vista = partita.vista;
            var campo = vista.Campo;
            foreach (var n in partita.gioco.world.ships) if (vista.Inquadra(n.At)) segni.Cerchio(n.At, (float)Data.RadiusOf(n), Nave, .4f);
            foreach (var i in partita.gioco.world.islands)
            {
                if (M.Distance(i.center, vista.Centro) > i.radius + campo * 1.5) continue;
                foreach (var c in i.land) segni.Cerchio(new Pt(c.x, c.z), (float)c.r, Terra, .5f);
            }
            if (campo > 60) return;
            partita.mari.Ostacoli(vista.centro, Mathf.Min(24, campo * .8f), (p, y) => segni.Palla(Posto.Di(p, y + .15), .12f, Cosa));
        }
    }
}
