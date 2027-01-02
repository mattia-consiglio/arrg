using System;
using System.Collections.Generic;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Arrg.Gioco
{
    /// <summary>Sole, luna, colore del cielo e lampade di notte.</summary>
    public sealed class Cielo
    {
        readonly Arrg.Regole.Game gioco;
        readonly Light sole;
        readonly List<Light> lampade = new List<Light>();
        readonly Transform radice;
        /// <summary>Quanto è buio adesso, da 0 a 1. Passando in un mare di notte cambia piano.</summary>
        public float Buio { get; private set; }
        /// <summary>Ora del giorno, da 0 a 24.</summary>
        public float Ora { get; private set; }
        /// <summary>Si dorme.</summary>
        public bool Notte { get; private set; }
        public int maxLampade = 24, maxVive = 6;
        /// <summary>Luci che si muovono o durano poco: lampi, incendi, forni, lanterne delle navi. Si riempie a ogni fotogramma.</summary>
        public readonly List<Viva> vive = new List<Viva>();
        /// <summary>Le meduse che di notte fanno brillare l'acqua: dove, fin dove e quanto.</summary>
        public readonly List<Vector4> meduse = new List<Vector4>();
        readonly Vector4[] posti = new Vector4[4];
        readonly List<Light> mosse = new List<Light>();
        /// <summary>Le lanterne delle mura.</summary>
        public List<(Vector3 posto, Vector3 verso, float area)> mura;
        public Grado ombre = Grado.Medio;
        /// <summary>Quanto è sfumato il bordo delle ombre del sole e della luna.</summary>
        public UnityEngine.Rendering.Universal.SoftShadowQuality Morbide { set => sole.GetUniversalAdditionalLightData().softShadowQuality = value; }
        static readonly int IdBuio = Shader.PropertyToID("_Buio"), IdLuce = Shader.PropertyToID("_Luce");

        public Cielo(Arrg.Regole.Game gioco, Transform radice)
        {
            this.gioco = gioco;
            this.radice = radice;
            sole = new GameObject("sole").AddComponent<Light>();
            sole.transform.SetParent(radice, false);
            sole.type = LightType.Directional;
            sole.shadows = LightShadows.Soft;
            RenderSettings.sun = sole;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.skybox = null;
            RenderSettings.fog = false;
            Buio = Adesso(gioco.Player?.At ?? new Pt(0, 0));
        }

        float Adesso(Pt dove)
        {
            var mare = Seas.In(gioco.world, dove);
            var t = Seas.SkyTime(gioco.world.time, mare.Rule);
            if (finta is float voluta) t = Monsters.AtHour(t, voluta);
            Ora = (float)((t % Monsters.Day / Monsters.Day * 24 + Monsters.DawnHour) % 24);
            Notte = Monsters.IsNight(t);
            return (float)Monsters.Darkness(t);
        }

        static Color L(float r, float g, float b) => new Color(r, g, b);

        /// <summary>L'ora scelta per una foto: cambia solo la luce, non la partita.</summary>
        public float? finta;

        public void Avanza(float dt, Vista vista, Folla folla, Mari mari)
        {
            Buio += (Adesso(vista.Centro) - Buio) * Posto.Passo(dt, finta != null ? 6 : .6f);
            // Sulla mappa la notte è più leggera, per leggerla bene.
            var notte = Buio * (1 - .6f * vista.Mappa);
            Shader.SetGlobalFloat(IdBuio, notte);
            // Il sole gira da est a ovest e a mezzogiorno sta più in alto. Di notte il suo posto lo prende la luna.
            var giorno = Mathf.Clamp01((Ora - (float)Monsters.DawnHour) / (float)(Monsters.DuskHour - Monsters.DawnHour));
            var luna = notte > .5f;
            // La luna sta di lato e un po' dietro: schiarisce i bordi di ciò che si guarda.
            var alzo = luna ? 44 : Mathf.Lerp(24, 60, Mathf.Sin(giorno * Mathf.PI));
            // Con il sole basso le ombre si allungano, e possono entrare nello schermo da più lontano.
            folla.ombra = Mathf.Max(1, 1 / Mathf.Tan(alzo * Mathf.Deg2Rad));
            var giro = luna ? 48 : Mathf.Lerp(-55, 80, giorno);
            // Verso della luce visto dalla camera: di fianco, così ogni cosa ha un lato chiaro e uno scuro.
            sole.transform.rotation = Quaternion.Euler(alzo, 135 + giro, 0);
            var basso = 1 - Mathf.Sin(giorno * Mathf.PI);
            sole.color = luna ? L(.55f, .68f, 1) : Color.Lerp(L(1, .95f, .84f), L(1, .66f, .36f), basso * basso);
            sole.intensity = luna ? 1.05f * Mathf.InverseLerp(.5f, .9f, notte) : 2.1f * Mathf.InverseLerp(.5f, .1f, notte) * Mathf.Lerp(1, .75f, basso);
            sole.shadows = ombre == Grado.Spento || vista.Mappa > .6f || sole.intensity <= .02f ? LightShadows.None : ombre == Grado.Basso ? LightShadows.Hard : LightShadows.Soft;
            sole.shadowStrength = 1 - vista.Mappa;
            RenderSettings.ambientSkyColor = Color.Lerp(L(.52f, .64f, .80f), L(.1f, .138f, .245f), notte);
            Shader.SetGlobalColor("_LuceCielo", RenderSettings.ambientSkyColor.linear);
            RenderSettings.ambientEquatorColor = Color.Lerp(L(.42f, .46f, .48f), L(.07f, .092f, .165f), notte);
            RenderSettings.ambientGroundColor = Color.Lerp(L(.26f, .23f, .19f), L(.038f, .043f, .066f), notte);
            // Vetri e finestre: di giorno vetro scuro, di notte accesi.
            var accese = Mathf.InverseLerp(.35f, .8f, Buio);
            folla.Tinta(Materia.Luce, IdLuce, Color.Lerp(L(.05f, .06f, .07f), L(2.6f, 1.45f, .55f), accese));
            folla.Tinta(Materia.Brace, IdLuce, L(3.2f, .9f, .16f));
            Lampade(vista, mari, accese);
        }

        /// <summary>Accende le luci che si muovono: prima quelle che contano di più per chi guarda.</summary>
        public void Accendi(Vista vista)
        {
            var qui = Posto.Di(vista.centro);
            var campo = vista.Campo * Mathf.Max(1, (float)Screen.width / Screen.height);
            float Peso(Viva v) => v.forza * v.raggio / (1 + (v.posto - qui).sqrMagnitude / (campo * campo) * 6);
            if (vista.Mappa > .5f) { vive.Clear(); meduse.Clear(); }
            // Le più vicine a chi guarda fanno brillare l'acqua.
            float Lontana(Vector4 m) => new Vector2(m.x - (float)vista.centro.x, m.y - (float)vista.centro.z).sqrMagnitude;
            meduse.Sort((a, b) => Lontana(a).CompareTo(Lontana(b)));
            var quante = Mathf.Min(meduse.Count, posti.Length);
            for (var i = 0; i < quante; i++) posti[i] = meduse[i];
            Shader.SetGlobalVectorArray("_Meduse", posti);
            Shader.SetGlobalInteger("_QuanteMeduse", quante);
            meduse.Clear();
            vive.Sort((a, b) => Peso(b).CompareTo(Peso(a)));
            for (var i = 0; i < Mathf.Max(mosse.Count, Mathf.Min(vive.Count, maxVive)); i++)
            {
                if (i >= mosse.Count)
                {
                    var l = new GameObject("viva").AddComponent<Light>();
                    l.transform.SetParent(radice, false);
                    l.type = LightType.Point;
                    l.shadows = LightShadows.None;
                    mosse.Add(l);
                }
                mosse[i].enabled = i < vive.Count && i < maxVive;
                if (!mosse[i].enabled) continue;
                mosse[i].transform.position = vive[i].posto;
                (mosse[i].color, mosse[i].intensity, mosse[i].range) = (vive[i].colore, vive[i].forza, vive[i].raggio);
            }
            vive.Clear();
        }

        /// <summary>Forge e camini si accendono a mattina prestissimo e di notte sono spenti.</summary>
        public bool FuochiAccesi => Ora >= 6 && Ora < 21;

        /// <summary>Le luci che si muovono con la gente.</summary>
        public List<(Vector3 posto, float area)> mobili;
        readonly List<(float via, Vector3 posto, Vector3 verso, float area)> vicine = new List<(float, Vector3, Vector3, float)>();

        /// <summary>Poche luci vere, quelle più vicine a ciò che si guarda. Da lontano bastano i vetri accesi.</summary>
        void Lampade(Vista vista, Mari mari, float accese)
        {
            vicine.Clear();
            var campo = vista.Campo;
            if (accese > .01f && campo < 190)
            {
                var qui = Posto.Di(vista.centro);
                var arriva = campo * Mathf.Max(1, (float)Screen.width / Screen.height) * .75f + 8;
                foreach (var m in mari.mari) foreach (var i in m.isole) foreach (var (posto, verso, area) in i.luci)
                {
                    var via = (posto - qui).sqrMagnitude;
                    if (via < arriva * arriva) vicine.Add((via, posto, verso, area));
                }
                if (mura != null) foreach (var (posto, verso, area) in mura)
                {
                    var via = (posto - qui).sqrMagnitude;
                    if (via < arriva * arriva) vicine.Add((via, posto, verso, area));
                }
                // Una lanterna portata a mano illumina i passi di chi la porta.
                if (mobili != null) foreach (var (posto, area) in mobili) vicine.Add(((posto - qui).sqrMagnitude, posto, Vector3.zero, area));
                vicine.Sort((a, b) => a.via.CompareTo(b.via));
            }
            for (var i = 0; i < Mathf.Max(lampade.Count, Mathf.Min(vicine.Count, maxLampade)); i++)
            {
                if (i >= lampade.Count)
                {
                    var l = new GameObject("lampada").AddComponent<Light>();
                    l.transform.SetParent(radice, false);
                    l.type = LightType.Point;
                    l.color = L(1, .62f, .28f);
                    l.shadows = LightShadows.None;
                    lampade.Add(l);
                }
                var acceso = i < vicine.Count && i < maxLampade;
                lampade[i].enabled = acceso;
                if (!acceso) continue;
                var (_, posto, verso, area) = vicine[i];
                lampade[i].transform.position = posto + verso * .35f;
                lampade[i].range = 5 + 3 * Mathf.Sqrt(area);
                // Ai bordi dell'elenco una luce si spegne piano invece di sparire.
                var ultimo = vicine.Count > maxLampade ? Mathf.Clamp01((maxLampade - i) / 4f) : 1;
                lampade[i].intensity = 1.6f * Mathf.Clamp(area, .3f, 1.6f) * accese * ultimo;
            }
        }
    }
}
