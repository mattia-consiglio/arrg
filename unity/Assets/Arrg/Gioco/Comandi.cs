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
        int primo, secondo;
        float ultimaVolta = -1, largo, forza, dato;
        bool sullaMappa;

        public Comandi(Partita partita) { this.partita = partita; if (!EnhancedTouchSupport.enabled) EnhancedTouchSupport.Enable(); }

        /// <summary>Quanto spostarsi prima che sia un trascinamento: circa un millimetro e mezzo.</summary>
        static float Scatto => Mathf.Max(10, Screen.dpi * .06f);
        /// <summary>Vero se quel punto è coperto da un pannello.</summary>
        public System.Func<Vector2, bool> occupato = _ => false;

        /// <summary>Per un po' i tocchi non contano: un dito già appoggiato non deve diventare un trascinamento quando si ricomincia.</summary>
        public void Ignora() => giu = trascina = pizzica = partita.vista.trascina = false;

        public void Ascolta()
        {
            if (partita.vista.libera) { giu = trascina = pizzica = false; partita.vista.trascina = false; partita.vista.volo.Ascolta(); return; }
            var dita = Tocco.activeTouches;
            if (dita.Count >= 2) { Pizzica(dita[0], dita[1]); return; }
            (primo, secondo) = (0, 0);
            if (dita.Count == 0 && pizzica) giu = pizzica = partita.vista.trascina = false; // le due dita si sono alzate insieme: il gesto è finito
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
            if (tasti.spaceKey.wasPressedThisFrame && Banco.isola == null) partita.vista.Torna();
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

        void Pizzica(Tocco uno, Tocco due)
        {
            Vector2 a = uno.screenPosition, b = due.screenPosition;
            var quanto = Vector2.Distance(a, b);
            if (!pizzica) { if (occupato(a) || occupato(b)) return; giu = pizzica = true; partita.vista.trascina = true; }
            // Ogni coppia di dita comincia da sé: conta quanto si allarga da quando si è appoggiata, mai quanto era larga quella di prima.
            var stesse = primo == uno.touchId && secondo == due.touchId || primo == due.touchId && secondo == uno.touchId;
            (primo, secondo) = (uno.touchId, due.touchId);
            if (!stesse) { Comincia(quanto); return; }
            var rapporto = largo / Mathf.Max(1, quanto);
            var vuole = rapporto < 1 ? Mathf.Pow(rapporto, forza) : rapporto;
            partita.vista.Zoom(vuole / dato);
            dato = vuole;
            // Passando tra mappa e gioco lo stesso gesto continua, contato da qui.
            if (partita.vista.mappa != sullaMappa) Comincia(quanto);
        }
    }
}
