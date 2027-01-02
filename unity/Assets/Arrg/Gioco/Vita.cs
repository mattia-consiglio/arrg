using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;
using UnityEngine.Rendering;
using Bounds = UnityEngine.Bounds;
using Material = UnityEngine.Material;

namespace Arrg.Gioco
{
    /// <summary>Ciò che si muove da solo attorno ai paesi: camini, forni accesi, pale dei mulini, gabbiani, boe e il fascio dei fari.</summary>
    public sealed class Vita
    {
        const double Raggio = 130;
        /// <summary>Distanza tra due boe, e quanta acqua vogliono sotto.</summary>
        const double OgniBoa = 10, Galleggia = 5;
        const float Lungo = 140, Gira = .35f;

        sealed class Boa { public Port porto; public Pt dove; public float fase; }

        readonly Catalogo catalogo;
        readonly Arrg.Regole.Game gioco;
        readonly Effetti effetti;
        readonly Modello pale, gabbiano, boa;
        /// <summary>Dove si attaccano le pale, sul modello del mulino.</summary>
        readonly Vector3 perno;
        readonly List<Boa> boe = new List<Boa>();
        int porti;
        readonly Dictionary<Isola, float[]> attese = new Dictionary<Isola, float[]>();
        readonly Dictionary<Prop, float> giri = new Dictionary<Prop, float>();
        readonly Fiamme fiamme;
        readonly Mesh cono;
        readonly Light[] fasci = new Light[2];
        float ora;
        /// <summary>I fasci dei fari nell'aria, e se illuminano anche ciò che toccano.</summary>
        public Grado fari = Grado.Medio;

        public Vita(Arrg.Regole.Game gioco, Catalogo catalogo, Effetti effetti, Transform radice)
        {
            (this.gioco, this.catalogo, this.effetti) = (gioco, catalogo, effetti);
            pale = catalogo.Cerca("edifici/pale1");
            perno = catalogo.Cerca("edifici/mulino1")?.perno ?? Vector3.zero;
            gabbiano = catalogo.Cerca("natura/gabbiano1");
            boa = catalogo.Cerca("mare/boa1");
            fiamme = new Fiamme(catalogo);
            cono = Cono();
            for (var i = 0; i < 2; i++)
            {
                var l = fasci[i] = new GameObject("fascio").AddComponent<Light>();
                l.transform.SetParent(radice, false);
                (l.type, l.range, l.spotAngle, l.innerSpotAngle, l.color, l.shadows, l.enabled) = (LightType.Spot, Lungo, 11, 3, new Color(1, .86f, .6f), LightShadows.None, false);
            }
        }

        static Mesh Cono()
        {
            const int n = 24;
            var r = Lungo * .089f + .32f;
            var v = new List<Vector3>();
            var t = new List<int>();
            for (var i = 0; i < n; i++)
            {
                var a = i * Mathf.PI * 2 / n;
                v.Add(new Vector3(Mathf.Cos(a) * .32f, Mathf.Sin(a) * .32f, 0));
                v.Add(new Vector3(Mathf.Cos(a) * r, Mathf.Sin(a) * r, Lungo));
                int q = i * 2, w = (i + 1) % n * 2;
                t.AddRange(new[] { q, w, q + 1, w, w + 1, q + 1 });
            }
            var m = new Mesh { name = "cono" };
            m.SetVertices(v);
            m.SetTriangles(t, 0);
            m.RecalculateBounds();
            return m;
        }

        public void Avanza(float dt, Vista vista, Mari mari, Folla folla, Cielo cielo, Mura mura, List<Viva> luci)
        {
            ora += dt;
            var notte = cielo.Notte;
            var vicino = vista.Mappa < .5f;
            fasci[0].enabled = fasci[1].enabled = false;
            if (vicino)
            {
                foreach (var mare in mari.mari) foreach (var isola in mare.isole)
                {
                    if (M.Distance(isola.isola.center, vista.centro) > isola.isola.radius + Raggio + vista.Campo) continue;
                    Camini(isola, dt, vista, cielo, notte);
                    Mulini(isola, dt, vista, folla, notte);
                    if (cielo.FuochiAccesi) foreach (var f in isola.fuochi) Brucia(f, vista, luci, cielo.Buio);
                    if (vista.Campo < 200) Gabbiani(isola, folla);
                    foreach (var p in isola.fari) if (gioco.vision.Knows(p.At)) Faro(p, vista, cielo.Buio);
                }
                foreach (var f in mura.fuochi) if (cielo.Buio > .15f) Brucia(f, vista, luci, cielo.Buio);
                Boe(vista, folla, cielo, luci);
            }
            fiamme.Disegna(new Bounds(Posto.Di(vista.Centro), Vector3.one * (vista.Campo * 4 + 200)));
        }

        void Brucia(Fuoco f, Vista vista, List<Viva> luci, float buio)
        {
            var qui = Posto.DaUnity(f.posto);
            if (!vista.Inquadra(qui) || !gioco.vision.Knows(qui)) return;
            var fase = qui.x * 3.1 + qui.z * 1.7;
            fiamme.Metti(f, (float)(fase - Math.Floor(fase)) * 32);
            if (buio > .1f) luci.Add(new Viva { posto = f.posto + Vector3.up * (f.alto * .6f), colore = new Color(1, .48f, .16f), forza = (1.6f + Mathf.Sin(ora * 9 + (float)fase) * .2f + Mathf.Sin(ora * 23) * .12f) * buio * Mathf.Clamp(f.largo * 1.6f, .7f, 2), raggio = 7 });
        }

        void Camini(Isola isola, float dt, Vista vista, Cielo cielo, bool notte)
        {
            if (!attese.TryGetValue(isola, out var attesa)) attese[isola] = attesa = isola.camini.Select((_, i) => i * .37f % 1).ToArray();
            // In casa il fuoco è acceso la notte, e di giorno solo per cucinare.
            var cucina = notte || cielo.Ora > 11.5f && cielo.Ora < 13.5f || cielo.Ora > 18 && cielo.Ora < 20;
            for (var i = 0; i < attesa.Length; i++)
            {
                attesa[i] -= dt;
                var (posto, cosa) = isola.camini[i];
                if (attesa[i] > 0 || M.Distance(cosa.At, vista.centro) > Raggio + vista.Campo * .5 || !gioco.vision.Knows(cosa.At)) continue;
                var casa = cosa.kind == PropKind.House;
                var p = cosa.port;
                if (casa ? !cucina : notte || p == null || p.owner != Owner.Enemy && !(cosa.kind == PropKind.Annex ? Production.IsStepWorking(p) : Production.IsWorking(p))) continue;
                attesa[i] = casa ? .4f + UnityEngine.Random.value * .25f : .3f;
                effetti.Camino(posto, casa ? .8f : 1.7f, casa ? 0x98948e : 0x6d6762, casa ? .22f : .62f);
            }
        }

        void Mulini(Isola isola, float dt, Vista vista, Folla folla, bool notte)
        {
            if (pale == null) return;
            foreach (var p in isola.mulini)
            {
                // Il vento non si ferma mai. Senza grano, o di notte, le pale girano a vuoto più piano.
                var gira = !notte && p.port != null && (p.kind == PropKind.Annex ? Production.IsStepWorking(p.port) : Production.IsWorking(p.port));
                giri.TryGetValue(p, out var giro);
                giri[p] = giro -= dt * (gira ? .9f : .35f) * (1 + .18f * Mathf.Sin(ora * .55f + (float)p.x * .05f));
                if (!vista.Inquadra(p.At) || folla.Sparito(pale)) continue;
                var mulino = Matrix4x4.TRS(Posto.Di(p.x, p.y, p.z), Posto.Giro(p.yaw), Vector3.one * (float)p.scale);
                folla.Aggiungi(pale, mulino * Matrix4x4.TRS(perno, Quaternion.Euler(0, 0, -giro * Mathf.Rad2Deg), Vector3.one));
            }
        }

        /// <summary>Gabbiani in cerchio sopra la costa: battono le ali a tratti, poi planano.</summary>
        void Gabbiani(Isola isola, Folla folla)
        {
            if (gabbiano == null) return;
            var f = isola.isola.id % 7;
            for (var i = 0; i < 6; i++)
            {
                double giro = (ora * (.16 + i * .012) + i * 2.4 + f) * 3, orbita = 9 + i * 2, attorno = f * 2 + i * 1.05, r = isola.isola.radius * .85;
                var p = new Pt(isola.isola.center.x + Math.Sin(attorno) * r + Math.Sin(giro) * orbita, isola.isola.center.z + Math.Cos(attorno) * r + Math.Cos(giro) * orbita);
                if (!gioco.vision.Knows(p)) continue;
                var batte = Mathf.Sin(ora * .6f + i * 1.7f) > 0;
                folla.Anima(gabbiano, Matrix4x4.TRS(Posto.Di(p, 13 + i * .8 + Math.Sin(ora + i) * .8), Posto.Giro(giro + Math.PI / 2, 0, .22), Vector3.one * 1.3f), 1.3f, batte ? Mathf.Repeat(ora * 1.8f + i * .3f, 1) : .02f);
            }
        }

        /// <summary>Le boe con la lanterna davanti ai porti del giocatore: dentro si attracca.</summary>
        void Boe(Vista vista, Folla folla, Cielo cielo, List<Viva> luci)
        {
            if (boa == null) return;
            foreach (var p in gioco.world.ports.Skip(porti).ToList())
            {
                porti++;
                const double passo = OgniBoa / Data.Docking;
                for (var i = -Math.Floor(Math.PI / 2 / passo); i <= Math.PI / 2 / passo; i++)
                {
                    var a = p.dockHeading + i * passo;
                    var qui = new Pt(p.dock.x + Math.Sin(a) * Data.Docking, p.dock.z + Math.Cos(a) * Data.Docking);
                    if (Geo.ShoreDistance(gioco.world.islands, qui) > Galleggia) boe.Add(new Boa { porto = p, dove = qui, fase = (float)(p.id * 3 + i * 1.7) });
                }
            }
            if (folla.Sparito(boa)) return;
            foreach (var b in boe)
            {
                if (b.porto.owner != Owner.Player || !vista.Inquadra(b.dove)) continue;
                var onda = ora * 1.4f + b.fase;
                var m = Matrix4x4.TRS(Posto.Di(b.dove, Mathf.Sin(onda * 1.1f) * .12f), Posto.Giro(b.fase, Mathf.Sin(onda) * .13f, Mathf.Cos(onda * .8f) * .13f), Vector3.one);
                folla.Aggiungi(boa, m);
                if (cielo.Buio > .3f) foreach (var l in boa.luci) luci.Add(new Viva { posto = m.MultiplyPoint3x4(l.posto), colore = new Color(1, .62f, .28f), forza = 1.1f * cielo.Buio, raggio = 6 });
            }
        }

        // --- Faro ---

        readonly MaterialPropertyBlock blocco = new MaterialPropertyBlock();
        void Faro(Prop p, Vista vista, float buio)
        {
            var acceso = Mathf.InverseLerp(.4f, .85f, buio);
            if (acceso <= 0 || fari == Grado.Spento) return;
            var m = catalogo.Cerca(p.model);
            var alto = m == null || m.luci.Length == 0 ? 14.8f : m.luci.Max(l => l.posto.y);
            var lampada = Posto.Di(p.x, p.y + alto * p.scale, p.z);
            // La torre può stare fuori dallo schermo e il suo fascio no.
            if (M.Distance(p.At, vista.centro) > Lungo + vista.Campo) return;
            blocco.SetColor("_Tono", new Color(1, .82f, .55f) * (.8f * acceso));
            for (var k = 0; k < 2; k++)
            {
                var giro = Quaternion.Euler(6, -ora * Gira * Mathf.Rad2Deg + k * 180, 0);
                Graphics.RenderMesh(new RenderParams(catalogo.fascio) { matProps = blocco, worldBounds = new Bounds(lampada, Vector3.one * Lungo * 2) }, cono, 0, Matrix4x4.TRS(lampada, giro, Vector3.one));
                if (fari < Grado.Medio || fasci[k].enabled) continue;
                fasci[k].enabled = true;
                fasci[k].transform.SetPositionAndRotation(lampada + giro * Vector3.forward * 1.6f, giro);
                fasci[k].intensity = 420 * acceso;
            }
        }
    }

    /// <summary>Le fiamme vere e proprie: cartelli che guardano chi gioca e sfogliano i quadri di un fuoco filmato.</summary>
    public sealed class Fiamme
    {
        const int Blocco = 200;
        readonly Material materiale;
        readonly Mesh quadro = Resources.GetBuiltinResource<Mesh>("Quad.fbx");
        readonly List<Matrix4x4> dove = new List<Matrix4x4>();
        readonly List<Vector4> come = new List<Vector4>();
        readonly Vector4[] pezzo = new Vector4[Blocco];
        readonly MaterialPropertyBlock blocco = new MaterialPropertyBlock();
        public Fiamme(Catalogo c) { materiale = c.fuoco; }

        public void Metti(Fuoco f, float fase)
        {
            dove.Add(Matrix4x4.TRS(f.posto, Quaternion.identity, new Vector3(Mathf.Max(.2f, f.largo) * 1.5f, Mathf.Max(.25f, f.alto) * 1.6f, 1)));
            come.Add(new Vector4(fase, f.largo > .45f ? 4 : 0, 0, 0));
        }

        public void Disegna(Bounds spazio)
        {
            for (var da = 0; da < dove.Count; da += Blocco)
            {
                var n = Mathf.Min(Blocco, dove.Count - da);
                come.CopyTo(da, pezzo, 0, n);
                blocco.SetVectorArray("_Come", pezzo);
                Graphics.RenderMeshInstanced(new RenderParams(materiale) { worldBounds = spazio, matProps = blocco }, quadro, 0, dove, n, da);
            }
            dove.Clear();
            come.Clear();
        }
    }
}
