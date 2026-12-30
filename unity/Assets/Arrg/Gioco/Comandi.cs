using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using Tocco = UnityEngine.InputSystem.EnhancedTouch.Touch;

namespace Arrg.Gioco
{
    /// <summary>Un tocco, il trascinamento e lo zoom a due dita, uguali per dito e mouse.</summary>
    public sealed class Comandi
    {
        const float Doppio = .32f;
        readonly Partita partita;
        Vector2 inizio, prima, ultimoPosto;
        bool giu, trascina, pizzica;
        float ultimaVolta = -1, largo, forza, dato;
        bool sullaMappa;

        public Comandi(Partita partita) { this.partita = partita; if (!EnhancedTouchSupport.enabled) EnhancedTouchSupport.Enable(); }

        /// <summary>Quanto spostarsi prima che sia un trascinamento: circa un millimetro e mezzo.</summary>
        static float Scatto => Mathf.Max(10, Screen.dpi * .06f);
        /// <summary>Vero se quel punto è coperto da un pannello.</summary>
        public System.Func<Vector2, bool> occupato = _ => false;

        public void Ascolta()
        {
            if (partita.vista.libera) { giu = trascina = pizzica = false; partita.vista.trascina = false; partita.vista.volo.Ascolta(); return; }
            var dita = Tocco.activeTouches;
            if (dita.Count >= 2) { Pizzica(dita[0].screenPosition, dita[1].screenPosition); return; }
            if (dita.Count == 1)
            {
                var d = dita[0];
                Dito(d.screenPosition, d.phase == UnityEngine.InputSystem.TouchPhase.Began, d.phase == UnityEngine.InputSystem.TouchPhase.Ended, d.phase == UnityEngine.InputSystem.TouchPhase.Canceled);
                return;
            }
            var mouse = Mouse.current;
            if (mouse != null && !Application.isMobilePlatform)
            {
                var p = mouse.position.ReadValue();
                Dito(p, mouse.leftButton.wasPressedThisFrame, mouse.leftButton.wasReleasedThisFrame, false);
                var rotella = mouse.scroll.ReadValue().y;
                if (rotella != 0 && !occupato(p)) partita.vista.Zoom(Mathf.Exp(-Mathf.Clamp(rotella, -3, 3) * .12f));
            }
            var tasti = Keyboard.current;
            if (tasti == null) return;
            if (tasti.mKey.wasPressedThisFrame || tasti.tabKey.wasPressedThisFrame) partita.vista.ApriChiudi();
            if (tasti.spaceKey.wasPressedThisFrame) partita.vista.Torna();
        }

        void Dito(Vector2 p, bool comincia, bool finisce, bool annulla)
        {
            if (comincia)
            {
                giu = !occupato(p);
                (inizio, prima, trascina, pizzica) = (p, p, false, false);
            }
            if (!giu) return;
            if (!pizzica && (trascina || Vector2.Distance(p, inizio) >= Scatto))
            {
                trascina = partita.vista.trascina = true;
                partita.vista.Sposta(prima, p);
                prima = p;
            }
            if (!finisce && !annulla) return;
            giu = partita.vista.trascina = false;
            if (trascina || pizzica || annulla) return;
            var doppio = Vector2.Distance(p, ultimoPosto) < Scatto * 4 && Time.unscaledTime - ultimaVolta < Doppio;
            (ultimaVolta, ultimoPosto) = (doppio ? -1 : Time.unscaledTime, p);
            partita.Tocca(p, doppio);
        }

        void Comincia(float quanto) => (largo, forza, dato, sullaMappa) = (Mathf.Max(1, quanto), partita.vista.Pizzico, 1, partita.vista.mappa);

        void Pizzica(Vector2 a, Vector2 b)
        {
            var quanto = Vector2.Distance(a, b);
            if (!pizzica) { if (occupato(a) || occupato(b)) return; giu = pizzica = true; partita.vista.trascina = true; Comincia(quanto); return; }
            var rapporto = largo / Mathf.Max(1, quanto);
            var vuole = rapporto < 1 ? Mathf.Pow(rapporto, forza) : rapporto;
            partita.vista.Zoom(vuole / dato);
            dato = vuole;
            // Passando tra mappa e gioco lo stesso gesto continua, contato da qui.
            if (partita.vista.mappa != sullaMappa) Comincia(quanto);
        }
    }
}
