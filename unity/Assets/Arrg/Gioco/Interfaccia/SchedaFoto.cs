using System;
using System.Collections;
using System.IO;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>La modalità foto: il gioco si ferma, la telecamera vola libera, e lo scatto finisce nella galleria senza pulsanti sopra.</summary>
    public sealed partial class Schermo
    {
        bool scattando, luceScelta;
        float lampo;

        void ApriFoto(bool fermo)
        {
            Chiudi();
            partita.ferma = fermo;
            partita.scelta = null;
            s.vista.Libera(true);
        }

        void ChiudiFoto()
        {
            (partita.ferma, partita.cielo.finta, luceScelta, partita.mostra, partita.folla.forza, elenco) = (false, null, false, null, -1, false);
            partita.nebbia.alzata = false;
            s.vista.Libera(false);
        }

        /// <summary>Una macchina fotografica disegnata, in attesa di un'icona come le altre.</summary>
        static Nodo Macchina(float grande) => Disegno("macchina", x =>
        {
            var p = x.painter2D;
            float w = x.visualElement.contentRect.width, u = w / 24;
            void Scatola(float a, float b, float c, float d, float r)
            {
                p.BeginPath();
                p.MoveTo(new Vector2(a + r, b) * u);
                p.ArcTo(new Vector2(c, b) * u, new Vector2(c, d) * u, r * u); p.ArcTo(new Vector2(c, d) * u, new Vector2(a, d) * u, r * u);
                p.ArcTo(new Vector2(a, d) * u, new Vector2(a, b) * u, r * u); p.ArcTo(new Vector2(a, b) * u, new Vector2(c, b) * u, r * u);
                p.ClosePath(); p.Fill();
            }
            p.fillColor = new Color32(74, 42, 20, 255); Scatola(7, 3.5f, 17, 9, 2); Scatola(1, 6, 23, 21, 3);
            p.fillColor = new Color32(158, 92, 44, 255); Scatola(2.4f, 7.4f, 21.6f, 19.6f, 2);
            p.fillColor = new Color32(232, 178, 62, 255); p.BeginPath(); p.Arc(new Vector2(12, 13.5f) * u, 5.4f * u, 0, 360); p.Fill();
            p.fillColor = new Color32(38, 72, 98, 255); p.BeginPath(); p.Arc(new Vector2(12, 13.5f) * u, 3.9f * u, 0, 360); p.Fill();
            p.fillColor = new Color32(190, 226, 240, 255); p.BeginPath(); p.Arc(new Vector2(10.7f, 12.2f) * u, 1.2f * u, 0, 360); p.Fill();
        }).Stile(x => { x.width = grande; x.height = grande; });

        Nodo TastoFoto() => D("tasto-foto", B("quadro", () => ApriFoto(true), Macchina(28)).Guida("foto"));

        Nodo[] PannelloFoto()
        {
            if (scattando) return new Nodo[0];
            if (partita.mostra != null) return PannelloModelli();
            var volo = s.vista.volo;
            var cielo = partita.cielo;
            var mobile = Application.isMobilePlatform;
            return new[]
            {
                D("foto-su", Quadro("close", ChiudiFoto).Guida("chiudi foto"),
                    B(partita.ferma ? "acceso" : "", () => partita.ferma = !partita.ferma, T(partita.ferma ? "Tempo fermo" : "Tempo in moto")),
                    B(luceScelta ? "acceso" : "", () => { luceScelta = !luceScelta; cielo.finta = luceScelta ? cielo.Ora : (float?)null; }, T("Luce")),
                    Banco.inProva ? Quadro("cannon", () => { partita.ferma = false; gioco.Broadside(0); }) : null),
                D("foto-regola", T("Zoom", "chiara"), Cursore(Mathf.InverseLerp(75, 18, volo.apertura), x => volo.apertura = Mathf.Lerp(75, 18, x)).Chiave("zoom")),
                luceScelta ? D("foto-regola", T("Ora", "chiara"), Cursore((cielo.finta ?? 12) / 24, x => cielo.finta = Mathf.Min(23.98f, x * 24)).Chiave("ora")) : null,
                mobile || Opzioni.Ha("foto") ? D("leva", D("pomo").Vivo(e =>
                {
                    var l = Vector2.ClampMagnitude(volo.leva, 1) * 34;
                    e.style.translate = new Translate(l.x, -l.y);
                })) : T("WASD muove, Q ed E abbassano e alzano, il mouse gira", "aiuto-volo"),
                D("foto-giu", B("quadro", () => { }, T("▲")).Guida("volo su"), B("quadro", () => { }, T("▼")).Guida("volo giu")),
                D("foto-scatta", B("scatto-foto", () => StartCoroutine(Scatta()), Macchina(40)).Guida("scatta foto")),
                s.messaggio != null ? D("messaggi", T(s.messaggio, "messaggio")) : null,
                lampo > 0 ? D("lampo").Vivo(e => { lampo -= Time.unscaledDeltaTime; e.style.opacity = Mathf.Clamp01(lampo * 3); }) : null,
            };
        }

        /// <summary>+1 se quel punto è sul pulsante che alza la telecamera, -1 su quello che la abbassa.</summary>
        float Verticale(Vector2 p)
        {
            if (!s.vista.libera) return 0;
            var q = RuntimePanelUtils.ScreenToPanel(radice.panel, new Vector2(p.x, Screen.height - p.y));
            return Trova("volo su")?.worldBound.Contains(q) == true ? 1 : Trova("volo giu")?.worldBound.Contains(q) == true ? -1 : 0;
        }

        /// <summary>Per un attimo toglie tutto dallo schermo, lo fotografa e salva l'immagine.</summary>
        IEnumerator Scatta()
        {
            if (scattando) yield break;
            scattando = true;
            radice.style.visibility = Visibility.Hidden;
            Etichetta.nascosta = true;
            yield return null;
            yield return new WaitForEndOfFrame();
            var foto = ScreenCapture.CaptureScreenshotAsTexture();
            radice.style.visibility = Visibility.Visible;
            Etichetta.nascosta = scattando = false;
            (lampo, resta) = (.45f, 0);
            var dati = foto.EncodeToJPG(95);
            Destroy(foto);
            try { s.Dici(Conserva($"Arrg {DateTime.Now:yyyy-MM-dd HH.mm.ss}.jpg", dati), 4); }
            catch (Exception e) { Debug.LogException(e); s.Dici("Non riesco a salvare la foto", 4); }
        }

        static string Conserva(string nome, byte[] dati)
        {
            if (Opzioni.Testo("foto") is string prova) { File.WriteAllBytes(Path.Combine(prova, "scattata.jpg"), dati); return "Foto salvata"; }
#if UNITY_ANDROID && !UNITY_EDITOR
            using var gioca = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
            using var schermata = gioca.GetStatic<AndroidJavaObject>("currentActivity");
            using var archivio = schermata.Call<AndroidJavaObject>("getContentResolver");
            using var voci = new AndroidJavaObject("android.content.ContentValues");
            voci.Call("put", "_display_name", nome);
            voci.Call("put", "mime_type", "image/jpeg");
            voci.Call("put", "relative_path", "Pictures/Arrg");
            using var immagini = new AndroidJavaClass("android.provider.MediaStore$Images$Media");
            using var dove = immagini.GetStatic<AndroidJavaObject>("EXTERNAL_CONTENT_URI");
            using var posto = archivio.Call<AndroidJavaObject>("insert", dove, voci);
            using var scrive = archivio.Call<AndroidJavaObject>("openOutputStream", posto);
            var segnati = new sbyte[dati.Length];
            Buffer.BlockCopy(dati, 0, segnati, 0, dati.Length);
            scrive.Call("write", segnati);
            scrive.Call("close");
            return "Foto salvata nella galleria";
#else
            var cartella = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), "Arrg");
            Directory.CreateDirectory(cartella);
            File.WriteAllBytes(Path.Combine(cartella, nome), dati);
            return "Foto salvata in Immagini, cartella Arrg";
#endif
        }
    }
}
