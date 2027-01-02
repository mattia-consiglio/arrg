using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Un'immagine negli appunti: sul computer si incolla con Ctrl+V, sul telefono si apre anche il pannello per condividerla.</summary>
    public static class Appunti
    {
        static string diProva = "";
        /// <summary>Il testo negli appunti. Le prove ne usano di finti, per non toccare quelli di chi sta usando il computer.</summary>
        public static string Testo { get => Opzioni.DiProva ? diProva : GUIUtility.systemCopyBuffer; set { if (Opzioni.DiProva) diProva = value; else GUIUtility.systemCopyBuffer = value; } }

        /// <summary>Mette l'immagine negli appunti e dice com'è andata. Va chiamata dal filo principale.</summary>
        public static string Immagine(Texture2D foto, string testo)
        {
#if UNITY_ANDROID && !UNITY_EDITOR
            return Condividi(foto.EncodeToPNG(), testo);
#elif UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
            return Copia(foto.GetPixels32(), foto.width, foto.height) ? "Foto copiata: incollala con Ctrl+V" : "Gli appunti sono occupati da un altro programma: riprova";
#else
            return "Qui non si possono copiare le immagini";
#endif
        }

#if UNITY_ANDROID && !UNITY_EDITOR
        static string Condividi(byte[] dati, string testo)
        {
            using var gioca = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
            using var schermata = gioca.GetStatic<AndroidJavaObject>("currentActivity");
            using var archivio = schermata.Call<AndroidJavaObject>("getContentResolver");
            using var voci = new AndroidJavaObject("android.content.ContentValues");
            voci.Call("put", "_display_name", $"Arrg isola {DateTime.Now:yyyy-MM-dd HH.mm.ss}.png");
            voci.Call("put", "mime_type", "image/png");
            voci.Call("put", "relative_path", "Pictures/Arrg");
            using var immagini = new AndroidJavaClass("android.provider.MediaStore$Images$Media");
            using var dove = immagini.GetStatic<AndroidJavaObject>("EXTERNAL_CONTENT_URI");
            using var posto = archivio.Call<AndroidJavaObject>("insert", dove, voci);
            using (var scrive = archivio.Call<AndroidJavaObject>("openOutputStream", posto))
            {
                var segnati = new sbyte[dati.Length];
                Buffer.BlockCopy(dati, 0, segnati, 0, dati.Length);
                scrive.Call("write", segnati);
                scrive.Call("close");
            }
            using var pezzo = new AndroidJavaClass("android.content.ClipData");
            using var ritaglio = pezzo.CallStatic<AndroidJavaObject>("newUri", archivio, "Arrg", posto);
            using var appunti = schermata.Call<AndroidJavaObject>("getSystemService", "clipboard");
            appunti.Call("setPrimaryClip", ritaglio);
            using var intento = new AndroidJavaObject("android.content.Intent", "android.intent.action.SEND");
            using var a = intento.Call<AndroidJavaObject>("setType", "image/png");
            using var b = intento.Call<AndroidJavaObject>("putExtra", "android.intent.extra.STREAM", posto);
            using var c = intento.Call<AndroidJavaObject>("putExtra", "android.intent.extra.TEXT", testo);
            using var d = intento.Call<AndroidJavaObject>("addFlags", 1); // chi la riceve può leggerla
            using var classe = new AndroidJavaClass("android.content.Intent");
            using var scelta = classe.CallStatic<AndroidJavaObject>("createChooser", intento, "Condividi la foto dell'isola");
            schermata.Call("startActivity", scelta);
            return "Foto copiata e salvata nella galleria";
        }
#endif

#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
        [DllImport("user32.dll", SetLastError = true)] static extern bool OpenClipboard(IntPtr finestra);
        [DllImport("user32.dll")] static extern bool EmptyClipboard();
        [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint formato, IntPtr dati);
        [DllImport("user32.dll")] static extern bool CloseClipboard();
        [DllImport("user32.dll")] static extern IntPtr GetActiveWindow();
        [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint come, UIntPtr quanto);
        [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr dove);
        [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr dove);
        [DllImport("kernel32.dll")] static extern IntPtr GlobalFree(IntPtr dove);
        const uint Mobile = 2, Bitmap = 8;

        static bool Copia(Color32[] punti, int largo, int alto)
        {
            // Una bitmap di Windows: 40 byte di testata, poi le righe dal basso, ognuna allungata a un multiplo di 4 byte. Anche le nostre partono dal basso.
            var riga = (largo * 3 + 3) / 4 * 4;
            var dati = new byte[40 + riga * alto];
            void Numero(int dove, int n) => BitConverter.GetBytes(n).CopyTo(dati, dove);
            Numero(0, 40); Numero(4, largo); Numero(8, alto); Numero(12, 1 | 24 << 16); Numero(20, riga * alto);
            for (var y = 0; y < alto; y++)
                for (int x = 0, k = 40 + y * riga, i = y * largo; x < largo; x++, i++) { var c = punti[i]; dati[k++] = c.b; dati[k++] = c.g; dati[k++] = c.r; }
            if (!OpenClipboard(GetActiveWindow())) return false;
            try
            {
                var posto = GlobalAlloc(Mobile, (UIntPtr)dati.Length);
                if (posto == IntPtr.Zero) return false;
                var dove = GlobalLock(posto);
                if (dove == IntPtr.Zero) { GlobalFree(posto); return false; }
                Marshal.Copy(dati, 0, dove, dati.Length);
                GlobalUnlock(posto);
                EmptyClipboard();
                // Da qui la memoria è di Windows; se non la prende, è ancora nostra.
                if (SetClipboardData(Bitmap, posto) != IntPtr.Zero) return true;
                GlobalFree(posto);
                return false;
            }
            finally { CloseClipboard(); }
        }
#endif
    }
}
