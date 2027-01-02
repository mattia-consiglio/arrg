using System;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Dal gioco a Unity e ritorno. Unity è sinistrorso: la x cambia segno e con lei ogni giro attorno a y e z.</summary>
    public static class Posto
    {
        public static Vector3 Di(Pt p, double y = 0) => new Vector3(-(float)p.x, (float)y, (float)p.z);
        public static Vector3 Di(double x, double y, double z) => new Vector3(-(float)x, (float)y, (float)z);
        public static Pt DaUnity(Vector3 v) => new Pt(-v.x, v.z);
        /// <summary>Il giro di una cosa: rotta, beccheggio e rollio come nel browser, in radianti.</summary>
        public static Quaternion Giro(double rotta, double beccheggio = 0, double rollio = 0) =>
            Quaternion.Euler((float)beccheggio * Mathf.Rad2Deg, -(float)rotta * Mathf.Rad2Deg, -(float)rollio * Mathf.Rad2Deg);
        public static float Liscio(float t) => t * t * (3 - 2 * t);
        /// <summary>Quanto avvicinarsi a un valore in dt secondi.</summary>
        public static float Passo(float dt, float fretta) => 1 - Mathf.Exp(-dt * fretta);
        public static Color Tinta(int hex) => new Color32((byte)(hex >> 16), (byte)(hex >> 8), (byte)hex, 255);
        /// <summary>Il colore in valori lineari, come lo vogliono gli shader che lo ricevono come numeri.</summary>
        public static Vector4 Lineare(int hex) => ((Color)Tinta(hex)).linear;
    }
}
