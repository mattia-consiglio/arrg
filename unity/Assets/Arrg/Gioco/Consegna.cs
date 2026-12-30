using System;
using System.IO;
using System.Text;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Mette un file dove chi gioca lo trova: in Documenti sul computer, tra i Download e nel foglio "Condividi" sul telefono.</summary>
    public static class Consegna
    {
        /// <summary>Dove finiscono sul computer. Le prove automatiche non toccano i Documenti di nessuno.</summary>
        public static string Cartella => Opzioni.DiProva ? Path.Combine(Application.persistentDataPath, "Difetti") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Arrg", "Difetti");

        /// <summary>Salva e mostra il file. Restituisce che cosa dire a chi gioca.</summary>
        public static string File(string nome, string testo, string tipo)
        {
            // Il primo carattere del CSV dice già che è UTF-8: qui non se ne aggiunge un altro.
            var dati = new UTF8Encoding(false).GetBytes(testo);
#if UNITY_ANDROID && !UNITY_EDITOR
            using var gioca = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
            using var schermata = gioca.GetStatic<AndroidJavaObject>("currentActivity");
            using var archivio = schermata.Call<AndroidJavaObject>("getContentResolver");
            using var voci = new AndroidJavaObject("android.content.ContentValues");
            voci.Call("put", "_display_name", nome);
            voci.Call("put", "mime_type", tipo);
            voci.Call("put", "relative_path", "Download/Arrg");
            using var scaricati = new AndroidJavaClass("android.provider.MediaStore$Downloads");
            using var dove = scaricati.GetStatic<AndroidJavaObject>("EXTERNAL_CONTENT_URI");
            using var posto = archivio.Call<AndroidJavaObject>("insert", dove, voci);
            using (var scrive = archivio.Call<AndroidJavaObject>("openOutputStream", posto))
            {
                var segnati = new sbyte[dati.Length];
                Buffer.BlockCopy(dati, 0, segnati, 0, dati.Length);
                scrive.Call("write", segnati);
                scrive.Call("close");
            }
            using var intento = new AndroidJavaObject("android.content.Intent", "android.intent.action.SEND");
            using var a = intento.Call<AndroidJavaObject>("setType", tipo);
            using var b = intento.Call<AndroidJavaObject>("putExtra", "android.intent.extra.STREAM", posto);
            using var c = intento.Call<AndroidJavaObject>("addFlags", 1); // chi lo riceve può leggerlo
            using var classe = new AndroidJavaClass("android.content.Intent");
            using var scelta = classe.CallStatic<AndroidJavaObject>("createChooser", intento, "Condividi l'elenco dei difetti");
            schermata.Call("startActivity", scelta);
            return "Salvato nei Download, cartella Arrg";
#else
            Directory.CreateDirectory(Cartella);
            var qui = Path.Combine(Cartella, nome);
            System.IO.File.WriteAllBytes(qui, dati);
            if (!Opzioni.DiProva) Mostra(qui);
            return Opzioni.DiProva ? "Salvato: " + qui : "Salvato in Documenti, cartella Arrg, Difetti";
#endif
        }

        static void Mostra(string file)
        {
#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
            // La cartella si apre con il file già scelto.
            try { System.Diagnostics.Process.Start("explorer.exe", "/select,\"" + file + "\""); } catch (Exception e) { Debug.LogWarning("Esplora file: " + e.Message); }
#endif
        }
    }
}
