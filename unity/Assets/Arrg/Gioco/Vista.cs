using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.Rendering.Universal;

namespace Arrg.Gioco
{
    /// <summary>Da dove si guarda: isometrica nel gioco, dall'alto sulla mappa. Lo zoom passa da una all'altra.</summary>
    public sealed class Vista
    {
        // Nel browser ci si fermava a 26 metri: qui si arriva a vedere le persone.
        /// <summary>Un'isola di prova si guarda tutta intera, senza passare dalla mappa.</summary>
        static float Massima => Banco.isola != null ? 250 : 95;
        public const float Minima = 8;
        const float MappaMinima = 260, Insisti = 1.12f, Allarga = 2.4f, TornaDopo = 2.5f, Dentro = .7f;
        static readonly float Isometrica = Mathf.Atan(1 / Mathf.Sqrt(2)), Alto = Mathf.PI / 2 - .001f;

        readonly Arrg.Regole.Game gioco;
        public readonly Camera camera;
        public Pt centro;
        public float altezza = 46;
        public bool segue = true, trascina, mappa;
        public int? guardata;
        /// <summary>Parte dello schermo coperta da un pannello, in pixel: a destra o in basso. La mappa si centra in ciò che resta libero.</summary>
        public Vector2 coperto;
        /// <summary>In verticale, quanto ne copre in alto il riquadro della nave: `coperto` ne tiene già conto.</summary>
        public float sopra;
        /// <summary>Senza, la visuale resta dove la si è trascinata.</summary>
        public bool centra = true;
        /// <summary>Il punto su cui si è portata la visuale, finché non si torna alla nave, e i secondi in più per guardarlo.</summary>
        Pt? visita;
        const float Guarda = 8;
        Pt mappaScelta, mappaCentro;
        float mappaAltezza = 560, tira = 1, fermo, mescola, scossa, abitudine, ora;
        Vector2 scosta;

        public Vista(Arrg.Regole.Game gioco, Camera camera)
        {
            this.gioco = gioco;
            this.camera = camera;
            camera.orthographic = true;
            if (gioco.Player != null) centro = gioco.Player.At;
        }

        static float Alta => Screen.height;
        static float Larga => Screen.width;
        /// <summary>Lo zoom misura il lato corto dello schermo: girando il telefono le navi restano grandi uguali.</summary>
        static float Stira => Mathf.Max(1, Alta / Larga);
        /// <summary>0 nel gioco, 1 sulla mappa.</summary>
        public float Mappa => Posto.Liscio(mescola);
        public float Tutto { get { var b = gioco.world.bounds; return Mathf.Max((float)b.depth, (float)b.width * Alta / Larga) * 1.04f; } }
        /// <summary>Metri di mare visibili in altezza.</summary>
        public float Campo => libera ? campoLibero : Mathf.Lerp(altezza * Stira * allarga, Mathf.Min(Tutto, mappaAltezza), Mappa);
        /// <summary>Quanto si allontana la visuale perché nello scontro si veda anche il nemico.</summary>
        float allarga = 1;
        /// <summary>Il nemico scelto: se è vicino si inquadra anche lui.</summary>
        public int? anche;
        /// <summary>Navi, mostri e torri sulla mappa crescono, ma restano in proporzione con le isole.</summary>
        public float ScalaNavi => Mathf.Min(1.5f, SullaMappa(1 / 180f));
        public float SullaMappa(float parte) => Mathf.Lerp(1, mappaAltezza * parte, Mappa);
        public Pt Centro => libera ? centro : new Pt(Mathf.Lerp((float)centro.x, (float)mappaCentro.x, Mappa), Mathf.Lerp((float)centro.z, (float)mappaCentro.z, Mappa));

        public void ApriChiudi()
        {
            if (libera) return;
            mappa = !mappa;
            tira = 1;
            if (!mappa) return;
            // Ciò che si era allargato per far vedere un carico torna com'era.
            if (allargata is var (era, a) && Mathf.Abs(mappaAltezza - a) < .5f) mappaAltezza = era;
            allargata = null;
            mappaAltezza = Mathf.Min(Tutto, Mathf.Max(mappaAltezza, MappaMinima * 1.8f));
            Torna();
            if (gioco.Player != null && gioco.world.barrels.Exists(b => b.own)) MostraCarico();
        }

        /// <summary>I riquadri dell'interfaccia sopra il mare, in pixel contati dall'alto, e quanti pixel fa un punto.</summary>
        public readonly List<Rect> occupati = new List<Rect>();
        public float pixelPerPunto = 1;
        (float era, float a)? allargata;

        /// <summary>Sposta e allarga la mappa quanto basta perché la nave e il suo carico perso più vicino si vedano tutti e due, fuori dai riquadri.</summary>
        void MostraCarico()
        {
            var io = gioco.Player.At;
            var suo = gioco.world.barrels.Where(b => b.own).Select(b => new Pt(b.x, b.z)).OrderBy(b => M.Distance(b, io)).First();
            float era = mappaAltezza, orlo = 6 * pixelPerPunto;
            bool SiVede(Pt q, Pt c, float alta, float largo, float alto)
            {
                float x = Larga / 2 + (float)(q.x - c.x) / alta * Alta, y = Alta / 2 + (float)(q.z - c.z) / alta * Alta;
                var r = new Rect(x - largo / 2 * pixelPerPunto, y - alto * pixelPerPunto, largo * pixelPerPunto, (alto + 12) * pixelPerPunto);
                return r.xMin > orlo && r.yMin > orlo && r.xMax < Larga - orlo && r.yMax < Alta - orlo && !occupati.Exists(o => o.Overlaps(r));
            }
            for (var alta = mappaAltezza; ; alta = Mathf.Min(Tutto, alta * 1.05f))
            {
                for (var f = 0f; f <= 1; f += .125f)
                {
                    var scelta = new Pt(io.x + (suo.x - io.x) * f, io.z + (suo.z - io.z) * f);
                    var c = Tenuto(scelta, alta);
                    if (!SiVede(suo, c, alta, 60, 66) || !SiVede(io, c, alta, 34, 20)) continue;
                    (mappaScelta, mappaAltezza, allargata) = (scelta, alta, (era, alta));
                    return;
                }
                if (alta >= Tutto) break;
            }
            (mappaAltezza, allargata) = (Tutto, (era, Tutto));
        }

        public void Torna()
        {
            segue = true;
            visita = null;
            if (gioco.Player != null) mappaScelta = gioco.Player.At;
        }

        /// <summary>Porta la visuale del gioco su un punto, e ci resta abbastanza da poterlo toccare.</summary>
        public void Visita(Pt dove)
        {
            if (mappa) centro = mappaCentro;
            mappa = segue = false;
            guardata = null;
            visita = dove;
            fermo = -Guarda;
        }

        /// <summary>Mette la visuale su un punto e ce la lascia.</summary>
        public void Fissa(Pt dove, float quanto) { mappa = segue = centra = false; visita = null; centro = dove; altezza = quanto; }

        float primaAltezza;
        /// <summary>Per una scena: inquadra uno o due punti, lasciando posto al riquadro del dialogo. Senza punti resta dov'è.</summary>
        public void Riprendi(Pt? uno, Pt? due, bool parla, bool subito, float dt)
        {
            if (primaAltezza == 0) primaAltezza = altezza;
            mappa = segue = centra = false;
            (visita, guardata) = (null, null);
            if (!(uno is Pt p)) return;
            var q = due ?? p;
            // Quanto sono lontani sullo schermo, in metri di mare, di lato e in altezza.
            Vector3 d = Posto.Di(q) - Posto.Di(p);
            float lato = Mathf.Abs(Vector3.Dot(d, camera.transform.right)), alto = Mathf.Abs(Vector3.Dot(d, camera.transform.up));
            // Il riquadro copre la parte bassa: le navi stanno in quella libera.
            float coperta = parla ? (Alta > Larga ? .34f : .42f) : .06f, libera = 1 - coperta - .08f;
            var campo = Mathf.Max((alto + 16) / libera, (lato + 20) * Alta / Larga);
            campo = Mathf.Max(campo, primaAltezza * Stira * .6f);
            // In orizzontale le vele arrivano in alto: serve un po' di cielo sopra.
            if (Alta < Larga) campo *= 1.15f;
            var giu = camera.transform.up * (campo * (coperta - (Alta < Larga ? .1f : 0)) * .5f);
            // Sul mare uno spostamento in giù sullo schermo è più lungo: la visuale è inclinata.
            var su = new Vector3(camera.transform.up.x, 0, camera.transform.up.z);
            var mezzo = (Posto.Di(p) + Posto.Di(q)) / 2 - su.normalized * (giu.magnitude / Mathf.Max(.2f, su.magnitude));
            var meta = Posto.DaUnity(mezzo);
            var k = subito ? 1 : Posto.Passo(dt, 2.2f);
            centro = new Pt(centro.x + (meta.x - centro.x) * k, centro.z + (meta.z - centro.z) * k);
            altezza = Mathf.Lerp(altezza, campo / Stira, k);
        }

        /// <summary>Finita la scena si torna sulla propria nave, con lo zoom di prima.</summary>
        public void Libera()
        {
            (altezza, primaAltezza, centra) = (primaAltezza > 0 ? primaAltezza : altezza, 0, true);
            Torna();
        }

        /// <summary>Vero se la mappa è ancora dove l'ha messa Porta.</summary>
        public bool Ferma(Pt dove, float quanto) => M.Distance(mappaScelta, dove) < 1 && Mathf.Abs(mappaAltezza - quanto) < 1;

        public void Porta(Pt dove, float quanto)
        {
            mappaScelta = dove;
            mappaAltezza = Mathf.Min(Tutto, quanto);
        }

        /// <summary>Allontanando oltre il limite si apre la mappa, avvicinandola si torna nel gioco nel punto che si guardava.</summary>
        public void Zoom(float fattore)
        {
            if (mappa)
            {
                var v = mappaAltezza * (mappaAltezza <= MappaMinima ? tira : 1) * fattore;
                tira = Mathf.Min(1, v / MappaMinima);
                if (tira < 1 / Insisti) Tuffo();
                else mappaAltezza = Mathf.Clamp(v, MappaMinima, Tutto);
                return;
            }
            var vuole = altezza * (altezza >= Massima ? tira : 1) * fattore;
            tira = Banco.isola != null ? 1 : Mathf.Max(1, vuole / Massima);
            if (tira > Insisti) { tira = 1; mappa = true; mappaAltezza = MappaMinima * 1.2f; mappaScelta = centro; }
            else altezza = Mathf.Clamp(vuole, Minima, Massima);
        }

        void Tuffo()
        {
            tira = 1; mappa = false; guardata = null; fermo = 0;
            segue = gioco.Player != null && M.Distance(gioco.Player.At, mappaCentro) < Massima * .5f;
            if (!segue) centro = mappaCentro;
            altezza = Massima;
        }

        /// <summary>Quanto conta allargare le dita: più la mappa è lontana più avvicina.</summary>
        public float Pizzico => mappa ? Mathf.Max(1, Mathf.Log(Mathf.Min(Tutto, mappaAltezza) * Insisti / MappaMinima) / Mathf.Log(Allarga)) : 1;

        public void Sposta(Vector2 da, Vector2 a)
        {
            Pt p = SulMare(da), q = SulMare(a);
            var b = gioco.world.bounds;
            Pt Tieni(Pt c) => new Pt(M.Clamp(c.x + p.x - q.x, b.x, b.x + b.width), M.Clamp(c.z + p.z - q.z, b.z, b.z + b.depth));
            if (mappa) mappaScelta = Tieni(mappaCentro);
            else { segue = false; centro = Tieni(centro); }
            Metti(0);
        }

        /// <summary>Il punto di mare sotto un punto dello schermo, contato dal basso come fa Unity.</summary>
        public Pt SulMare(Vector2 schermo, float y = 0)
        {
            var r = camera.ScreenPointToRay(schermo);
            var t = (y - r.origin.y) / r.direction.y;
            return Posto.DaUnity(r.origin + r.direction * t);
        }

        public Vector2 SulloSchermo(Pt p, float y = 0) => camera.WorldToScreenPoint(Posto.Di(p, y));

        /// <summary>Ai colpi di fila ci si abitua: ognuno scuote meno di quello prima.</summary>
        public void Scuoti(float forza)
        {
            if (!segue) return;
            scossa = Mathf.Min(1.1f, scossa + forza * (1 - abitudine));
            abitudine = Mathf.Min(.9f, abitudine + forza * .4f);
        }

        /// <summary>Più la mappa è lontana, più il mondo sta in mezzo allo schermo invece di lasciare mezza vista al vuoto.</summary>
        void TieniIlMondo() => mappaCentro = Tenuto(mappaScelta, mappaAltezza);
        Pt Tenuto(Pt scelta, float alta)
        {
            var b = gioco.world.bounds;
            float mezzo = Mathf.Min(Tutto, alta) / 2, dentro = Mathf.Lerp(Dentro, 1, Mathf.Max(0, (mezzo * 2 - MappaMinima) / Mathf.Max(1, Tutto - MappaMinima)));
            double Fra(double v, double da, double lungo, double arriva)
            {
                var gioca = Math.Max(0, lungo / 2 - arriva * dentro);
                return M.Clamp(v, da + lungo / 2 - gioca, da + lungo / 2 + gioca);
            }
            return new Pt(Fra(scelta.x, b.x, b.width, mezzo * Larga / Alta), Fra(scelta.z, b.z, b.depth, mezzo));
        }

        // --- La telecamera libera ---

        public readonly Volo volo = new Volo();
        /// <summary>Si vola liberi, in prospettiva, invece di guardare il gioco da sopra.</summary>
        public bool libera { get; private set; }
        float campoLibero = 46;

        public void Libera(bool si)
        {
            if (si == libera) return;
            libera = si;
            camera.orthographic = !si;
            camera.GetUniversalAdditionalCameraData().requiresDepthTexture = si;
            if (!si) { mappa = false; mescola = 0; Torna(); if (gioco.Player != null) centro = gioco.Player.At; return; }
            // Si parte da dove si stava guardando.
            var verso = mescola < .5f ? camera.transform.rotation : Quaternion.LookRotation(new Vector3(1, -1, -1));
            if (mescola >= .5f) centro = gioco.Player?.At ?? mappaCentro;
            volo.apertura = 40;
            volo.perno = null;
            var via = Mathf.Min(120, altezza * Stira / (2 * Mathf.Tan(volo.Verticale * Mathf.Deg2Rad / 2)));
            volo.Parti(Posto.Di(centro) - verso * Vector3.forward * via, verso);
            (mappa, mescola, scossa) = (false, 0, 0);
        }

        void MettiLibera(float dt)
        {
            volo.Avanza(dt, gioco.world.bounds);
            camera.transform.SetPositionAndRotation(volo.dove, volo.Guarda);
            camera.fieldOfView = volo.Verticale;
            camera.nearClipPlane = .15f;
            camera.farClipPlane = 1600;
            // Ciò che conta sta attorno al punto che si guarda, o poco più avanti se si guarda lontano.
            var avanti = volo.Guarda * Vector3.forward;
            // Vicino a terra conta ciò che si ha davanti: le luci e la gente a pochi passi.
            var lontano = Mathf.Clamp(volo.dove.y * 4 + 10, 16, 60);
            var via = avanti.y < -.05f ? Mathf.Min(lontano, volo.dove.y / -avanti.y) : lontano;
            var qui = volo.dove + avanti * via;
            centro = Posto.DaUnity(qui);
            campoLibero = Mathf.Clamp(via * Due, 40, 150);
        }
        float Due => 2 * Mathf.Tan(volo.Verticale * Mathf.Deg2Rad / 2);
        /// <summary>Metri di altezza che entrano nello schermo a quella distanza dalla telecamera libera.</summary>
        public float CampoA(float distanza) => Mathf.Max(1, distanza * Due);

        public void Metti(float dt)
        {
            ora += dt;
            if (libera) { MettiLibera(dt); return; }
            scossa = Mathf.Max(0, scossa - dt * (segue ? 2.4f : 12));
            abitudine = Mathf.Max(0, abitudine - dt / 3);
            mescola = Mathf.MoveTowards(mescola, mappa ? 1 : 0, dt / .55f);
            var t = Mappa;
            var vista = gioco.world.ShipBy(guardata);
            if (vista == null) guardata = null;
            var chi = vista ?? gioco.Player;
            fermo = trascina ? 0 : fermo + dt;
            if (trascina) visita = null;
            if (Banco.isola != null) segue = false;
            else if (centra && fermo > TornaDopo) segue = true;
            if (segue) visita = null;
            if (visita is Pt li) { var k = Posto.Passo(dt, 5); centro = new Pt(centro.x + (li.x - centro.x) * k, centro.z + (li.z - centro.z) * k); }
            if (segue && chi != null)
            {
                var k = Posto.Passo(dt, 5);
                // In combattimento si inquadra anche il bersaglio, che altrimenti finirebbe fuori dallo schermo.
                var nemico = vista != null ? null : gioco.world.ShipBy(chi.targetId) ?? gioco.Assailant ?? gioco.world.ShipBy(anche);
                if (nemico != null && M.Distance(nemico.At, chi.At) > Mathf.Max(altezza, 60)) nemico = null;
                var parte = nemico != null ? .5 : 0;
                var serve = 1f;
                if (nemico != null && gioco.ambush == null)
                {
                    Vector3 d = Posto.Di(nemico.At) - Posto.Di(chi.At);
                    float lato = Mathf.Abs(Vector3.Dot(d, camera.transform.right)), alto = Mathf.Abs(Vector3.Dot(d, camera.transform.up)), lunga = (float)Data.ShipLength(Math.Max(nemico.level, chi.level));
                    // Attorno alle due navi resta un po' di mare: con lo schermo stretto finivano contro i bordi.
                    serve = Mathf.Clamp(Mathf.Max((lato + lunga * 1.7f) * Alta / Larga, (alto + lunga) / (Larga > Alta ? .5f : .6f)) / (altezza * Stira), 1, 1.9f);
                }
                allarga = Mathf.Lerp(allarga, serve, Posto.Passo(dt, 2));
                double x = chi.x + ((nemico?.x ?? chi.x) - chi.x) * parte, z = chi.z + ((nemico?.z ?? chi.z) - chi.z) * parte;
                centro = new Pt(centro.x + (x - centro.x) * k, centro.z + (z - centro.z) * k);
            }
            if (mappa) { if (coperto.sqrMagnitude > 0) mappaCentro = mappaScelta; else TieniIlMondo(); }
            float pendenza = Mathf.Lerp(Isometrica, Alto, t), giro = Mathf.Lerp(Mathf.PI / 4, 0, t), salto = scossa * (1 - t) * .5f * Mathf.Min(1, altezza / 46);
            scosta = Vector2.Lerp(scosta, coperto, Posto.Passo(dt, 8));
            float metro = Campo / Alta;
            var guarda = new Pt(
                Mathf.Lerp((float)centro.x, (float)mappaCentro.x + scosta.x / 2 * metro, t) + Mathf.Sin(ora * 33) * salto,
                Mathf.Lerp((float)centro.z, (float)mappaCentro.z + scosta.y / 2 * metro, t) + Mathf.Sin(ora * 41 + 1) * salto);
            var lontano = 60 + Campo;
            var verso = new Vector3(-Mathf.Sin(giro) * Mathf.Cos(pendenza), Mathf.Sin(pendenza), Mathf.Cos(giro) * Mathf.Cos(pendenza));
            var qui = Posto.Di(guarda);
            camera.transform.SetPositionAndRotation(qui + verso * lontano, Quaternion.LookRotation(-verso, t > .999f ? new Vector3(0, 0, -1) : Vector3.up));
            camera.orthographicSize = Campo / 2;
            camera.nearClipPlane = 1;
            camera.farClipPlane = lontano + 40 + Campo * 1.2f;
        }

        public float Lontananza => libera ? 40 : 60 + Campo;
        /// <summary>Vero se il punto è inquadrato, con un margine per la scia.</summary>
        public bool Inquadra(Pt p)
        {
            if (libera) return M.Distance(p, Posto.DaUnity(volo.dove)) < 260;
            var arriva = Campo * Mathf.Max(1, Larga / Alta) * .5f + 25;
            return mescola < 1 && M.Distance(p, centro) < arriva * 1.3;
        }
    }
}
