using System;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le scelte di prova passate all'avvio: "-nome valore" sul PC, i dati dell'avvio (am start -e nome valore) sul telefono.</summary>
    public static class Opzioni
    {
        static AndroidJavaObject intento;
        static bool vecchio;

        public static string Testo(string nome)
        {
            var a = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(a, "-" + nome);
            if (i >= 0) return i + 1 < a.Length ? a[i + 1] : "";
#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                if (intento == null)
                {
                    using var u = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
                    using var c = u.GetStatic<AndroidJavaObject>("currentActivity");
                    intento = c.Call<AndroidJavaObject>("getIntent");
                    // Android riapre il gioco con le opzioni dell'ultima prova: dopo un minuto non valgono più.
                    vecchio = !long.TryParse(intento.Call<string>("getStringExtra", "quando"), out var quando) || Math.Abs(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - quando) > 60;
                }
                return vecchio ? null : intento.Call<string>("getStringExtra", nome);
            }
            catch (Exception) { return null; }
#else
            return null;
#endif
        }
        public static bool Ha(string nome) => Testo(nome) != null;
        /// <summary>Vero se il gioco è stato avviato per una prova e non da chi gioca. "-audio 1" serve a chi prova proprio i suoni.</summary>
        public static bool DiProva => (Ha("partita") || Ha("foto") || Ha("film") || Ha("giro") || Ha("copione") || Ha("robot") || Ha("muto")) && !Ha("audio");
        public static int Numero(string nome, int altrimenti) => int.TryParse(Testo(nome), out var n) ? n : altrimenti;
    }
}
