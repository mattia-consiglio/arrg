using System;
using System.Collections.Generic;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using Fase = UnityEngine.InputSystem.TouchPhase;
using Tocco = UnityEngine.InputSystem.EnhancedTouch.Touch;

namespace Arrg.Gioco
{
    /// <summary>
    /// La telecamera libera: vola come un drone. A sinistra in basso il pollice la sposta, altrove il dito la gira, due dita stringono l'inquadratura.
    /// Sul computer: WASD, Q ed E per scendere e salire, maiuscole per andare forte, il mouse trascinato per girare e la rotella per stringere.
    /// </summary>
    public sealed class Volo
    {
        const float Vicina = 18, Larga = 75, Soffitto = 160;
        public Vector3 dove;
        /// <summary>Verso dove guarda e quanto in su, in gradi.</summary>
        public float giro, alza;
        /// <summary>Quanto si vede sul lato corto dello schermo, in gradi.</summary>
        public float apertura = 40;
        public Vector2 leva;
        public Vector2 levaInizio;
        public bool levaPresa;
        public float su;
        /// <summary>L'altezza della terra sotto un punto, 0 sul mare.</summary>
        public Func<Pt, float> suolo = _ => 0;
        /// <summary>Vero se quel punto dello schermo è di un pulsante, e quale dei due che alzano e abbassano si sta tenendo premuto.</summary>
        public Func<Vector2, bool> occupato = _ => false;
        public Func<Vector2, float> verticale = _ => 0;
        /// <summary>Quando c'è, la telecamera gli gira attorno a quella distanza invece di volare.</summary>
        public Vector3? perno;
        public float distanza = 10;
        /// <summary>La distanza a cui si sta andando: ci si arriva in un attimo, senza salti.</summary>
        public float meta = 10;
        /// <summary>Gradi al secondo: lasciando il dito il modello gira ancora un poco e poi si ferma.</summary>
        Vector2 spinta;
        bool preso;
        /// <summary>Spostamento del punto che si guarda, con due dita o con il tasto destro.</summary>
        public Vector3 scosta;
        readonly Dictionary<int, Vector2> erano = new Dictionary<int, Vector2>();
        Vector3 corre;
        int ditoLeva = -1;
        readonly HashSet<int> liberi = new HashSet<int>();
        Vector2 prima;
        bool mouse;

        public float Verticale => Screen.width >= Screen.height ? apertura : Mathf.Min(110, 2 * Mathf.Atan(Mathf.Tan(apertura * Mathf.Deg2Rad / 2) * Screen.height / Screen.width) * Mathf.Rad2Deg);
        Quaternion sguardo = Quaternion.identity;
        public Quaternion Guarda => perno != null ? sguardo : Verso;
        public Quaternion Verso => Quaternion.Euler(-alza, giro, 0);
        /// <summary>Raggio della leva sullo schermo.</summary>
        public static float Raggio => Mathf.Min(Screen.width, Screen.height) * .13f;

        public void Parti(Vector3 da, Quaternion verso)
        {
            (dove, giro, alza) = (da, verso.eulerAngles.y, -Mathf.DeltaAngle(0, verso.eulerAngles.x));
            (corre, leva, su, levaPresa, ditoLeva, mouse) = (Vector3.zero, Vector2.zero, 0, false, -1, false);
            liberi.Clear();
        }

        /// <summary>Attorno a un modello il dito porta con sé ciò che tocca: mezzo schermo è mezzo giro.</summary>
        void Attorno(Vector2 pixel)
        {
            var gradi = 360f / Mathf.Min(Screen.width, Screen.height);
            var passo = pixel * gradi;
            giro += passo.x;
            alza = Mathf.Clamp(alza + passo.y * .35f, -86, 60);
            spinta = Vector2.Lerp(spinta, new Vector2(passo.x, passo.y * .35f) / Mathf.Max(.004f, Time.unscaledDeltaTime), .35f);
            preso = true;
        }

        void Trascina(Vector2 pixel)
        {
            var metri = 2 * distanza * Mathf.Tan(Verticale * Mathf.Deg2Rad / 2) / Screen.height;
            scosta -= (sguardo * Vector3.right * pixel.x + sguardo * Vector3.up * pixel.y) * metri;
            scosta = Vector3.ClampMagnitude(scosta, distanza);
        }

        /// <summary>Si comincia a girare attorno a un punto, da quella distanza.</summary>
        public void Attorno(Vector3 mezzo, float lontano, bool subito)
        {
            perno = mezzo;
            meta = lontano;
            if (subito) distanza = lontano;
            (scosta, spinta) = (Vector3.zero, Vector2.zero);
        }

        public void Gira(Vector2 pixel)
        {
            if (perno != null) { Attorno(pixel); return; }
            var gradi = Verticale / Screen.height;
            giro -= pixel.x * gradi;
            alza = Mathf.Clamp(alza - pixel.y * gradi, -89, 80);
        }
        public void Stringi(float fattore)
        {
            if (perno != null) meta = Mathf.Clamp(meta * fattore, .5f, 700);
            else apertura = Mathf.Clamp(apertura * fattore, Vicina, Larga);
        }

        public void Ascolta()
        {
            leva = Vector2.zero;
            su = 0;
            var dita = Tocco.activeTouches;
            var gira = new List<Tocco>();
            foreach (var d in dita)
            {
                var p = d.screenPosition;
                su += verticale(p);
                if (d.phase == Fase.Began && !occupato(p))
                {
                    if (perno == null && ditoLeva < 0 && p.x < Screen.width * .45f && p.y < Screen.height * .4f) (ditoLeva, levaInizio) = (d.touchId, p);
                    else liberi.Add(d.touchId);
                }
                var via = d.phase == Fase.Ended || d.phase == Fase.Canceled;
                if (d.touchId == ditoLeva) { if (via) ditoLeva = -1; else leva = Vector2.ClampMagnitude((p - levaInizio) / Raggio, 1); }
                else if (liberi.Contains(d.touchId)) { if (via) liberi.Remove(d.touchId); else gira.Add(d); }
            }
            // Il telefono manda più posizioni a fotogramma: si conta da dove il dito era al fotogramma prima, senza perderne.
            Vector2 Mosso(Tocco d) => erano.TryGetValue(d.touchId, out var era) ? d.screenPosition - era : Vector2.zero;
            if (dita.Count == 0) { ditoLeva = -1; liberi.Clear(); }
            levaPresa = ditoLeva >= 0;
            if (gira.Count == 1) { var m = Mosso(gira[0]); if (perno != null || m != Vector2.zero) Gira(m); }
            else if (gira.Count >= 2)
            {
                Vector2 a = gira[0].screenPosition, b = gira[1].screenPosition;
                var era = Vector2.Distance(a - Mosso(gira[0]), b - Mosso(gira[1]));
                if (era > 1) Stringi(era / Mathf.Max(1, Vector2.Distance(a, b)));
                var insieme = (Mosso(gira[0]) + Mosso(gira[1])) / 2;
                if (perno != null) Trascina(insieme); else Gira(insieme);
            }
            erano.Clear();
            foreach (var d in dita) erano[d.touchId] = d.screenPosition;
            if (!Application.isMobilePlatform) Computer();
        }

        void Computer()
        {
            if (Mouse.current is Mouse m)
            {
                var p = m.position.ReadValue();
                if (m.leftButton.wasPressedThisFrame || m.rightButton.wasPressedThisFrame) mouse = !occupato(p);
                var giu = m.leftButton.isPressed || m.rightButton.isPressed;
                if (giu) su += verticale(p);
                if (giu && mouse) { if (perno != null && m.rightButton.isPressed) Trascina(p - prima); else Gira(p - prima); } else mouse = false;
                prima = p;
                var rotella = m.scroll.ReadValue().y;
                if (rotella != 0 && !occupato(p)) Stringi(Mathf.Exp(-Mathf.Clamp(rotella, -3, 3) * .1f));
            }
            if (!(Keyboard.current is Keyboard t)) return;
            float Tasti(bool piu, bool meno) => (piu ? 1 : 0) - (meno ? 1 : 0);
            leva += new Vector2(Tasti(t.dKey.isPressed || t.rightArrowKey.isPressed, t.aKey.isPressed || t.leftArrowKey.isPressed), Tasti(t.wKey.isPressed || t.upArrowKey.isPressed, t.sKey.isPressed || t.downArrowKey.isPressed)) * (t.shiftKey.isPressed ? 3 : 1);
            su += Tasti(t.eKey.isPressed, t.qKey.isPressed) * (t.shiftKey.isPressed ? 3 : 1);
        }

        public void Avanza(float dt, Arrg.Regole.Bounds mondo)
        {
            if (perno is Vector3 centro)
            {
                if (!preso)
                {
                    giro += spinta.x * dt;
                    alza = Mathf.Clamp(alza + spinta.y * dt, -86, 60);
                    spinta *= Mathf.Exp(-dt * 5);
                }
                preso = false;
                distanza = Mathf.Exp(Mathf.Lerp(Mathf.Log(distanza), Mathf.Log(meta), Posto.Passo(dt, 7)));
                var mezzo = centro + scosta;
                dove = mezzo - Verso * Vector3.forward * distanza;
                dove.y = Mathf.Max(dove.y, Mathf.Max(0, suolo(Posto.DaUnity(dove))) + .25f);
                // Se la terra ha alzato la telecamera, si continua a guardare il modello.
                var guarda = Quaternion.LookRotation(mezzo - dove).eulerAngles;
                sguardo = Quaternion.Euler(guarda.x, guarda.y, 0);
                return;
            }
            var terra = suolo(Posto.DaUnity(dove));
            // Più si è in alto più si va veloci: vicino alle persone si va a passo d'uomo.
            var veloce = Mathf.Clamp(2.5f + (dove.y - terra) * .9f, 3, 70);
            var vuole = (Verso * new Vector3(leva.x, 0, leva.y) + Vector3.up * su * .7f) * veloce;
            corre = Vector3.Lerp(corre, vuole, Posto.Passo(dt, 7));
            dove += corre * dt;
            var p = Posto.DaUnity(dove);
            p = new Pt(M.Clamp(p.x, mondo.x, mondo.x + mondo.width), M.Clamp(p.z, mondo.z, mondo.z + mondo.depth));
            dove = Posto.Di(p, Mathf.Clamp(dove.y, Mathf.Max(0, suolo(p)) + .7f, Soffitto));
        }
    }
}
