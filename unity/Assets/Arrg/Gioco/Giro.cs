using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// Le prove di velocità: il giro dello stress test con il punteggio, la prova breve dei tre livelli e quella di ogni effetto.
    /// Usano un mondo loro, sempre uguale, e non toccano né la partita né le impostazioni.
    /// </summary>
    public sealed class Giro
    {
        /// <summary>Quale prova fare al prossimo avvio della scena, e com'è andata l'ultima.</summary>
        public static Voyage.Plan? chiesto;
        public static Esito finito;

        const float Assesta = .5f;
        public readonly Voyage viaggio;
        public readonly Voyage.Plan prova;
        readonly Partita partita;
        readonly List<Tratto> tratti = new List<Tratto>();
        readonly FrameTiming[] tempi = new FrameTiming[1];
        readonly Scelte mie;
        readonly List<(string nome, Scelte scelte)> regolazioni = new List<(string, Scelte)>();
        Tratto ora;
        float pronta, assesta = Assesta;
        int scena = -1, quale = -1;
        bool uscito, chiude;
        public Action<Tratto> cambiaTratto = _ => { };

        /// <summary>Una scena di giorno o di notte, o una scena con una regolazione, e i suoi fotogrammi in millisecondi.</summary>
        public sealed class Tratto
        {
            public string scena, regolazione;
            public bool notte;
            public float triangoli, cose;
            public readonly List<float> durate = new List<float>(4096), lavori = new List<float>(4096), scheda = new List<float>(4096), processore = new List<float>(4096);
        }

        /// <summary>I livelli di una voce, dal più leggero, per la prova di ogni effetto.</summary>
        public static readonly (string nome, Func<Scelte, Grado> leggi, Action<Scelte, Grado> metti, bool spegnibile)[] Voci =
        {
            ("Ombre", s => s.ombre, (s, g) => s.ombre = g, true), ("Luci di notte", s => s.luci, (s, g) => s.luci = g, true), ("Fumo e schizzi", s => s.fumo, (s, g) => s.fumo = g, true),
            ("Fasci dei fari", s => s.fari, (s, g) => s.fari = g, true), ("Bagliori", s => s.bagliori, (s, g) => s.bagliori = g, true), ("Nuvole", s => s.nuvole, (s, g) => s.nuvole = g, false),
            ("Dettagli", s => s.dettagli, (s, g) => s.dettagli = g, false), ("Mare e costa", s => s.mare, (s, g) => s.mare = g, false),
        };

        public Giro(Partita partita, Voyage.Plan prova)
        {
            (this.partita, this.prova) = (partita, prova);
            viaggio = new Voyage(prova);
            mie = partita.scelte;
            UnityEngine.Random.InitState((int)Voyage.Seed);
            if (prova == Voyage.Plan.Presets)
            {
                var tre = new[] { Insieme.Bassa, Insieme.Media, Insieme.Alta }.Select(q => { var s = mie.Copia(); s.Tutte(q); return (q.ToString(), s); }).ToList();
                // Avanti e poi indietro: ciò che cambia da solo col passare dei secondi pesa uguale su tutti.
                regolazioni.AddRange(tre); regolazioni.AddRange(Enumerable.Reverse(tre));
            }
            if (Causa) for (var i = 0; i < 2; i++) foreach (var c in Cause) regolazioni.Add((c, mie));
            if (prova == Voyage.Plan.Items)
            {
                var base_ = mie.Copia();
                if (base_.tutto == Insieme.Automatica) base_.tutto = Insieme.Miei;
                regolazioni.Add(("", base_));
                foreach (var v in Voci)
                    foreach (var g in new[] { v.spegnibile ? Grado.Spento : Grado.Basso, Grado.Alto })
                    {
                        var s = base_.Copia();
                        s.tutto = Insieme.Miei;
                        v.metti(s, g);
                        regolazioni.Add((v.nome + "|" + (int)g, s));
                    }
                regolazioni.Add(("", base_));
            }
        }

        /// <summary>I fotogrammi non hanno il limite delle impostazioni: si misura quanto si può fare davvero.</summary>
        public static int Limite => Application.isMobilePlatform ? 120 : -1;

        public string Titolo => prova == Voyage.Plan.Tour ? "Stress test" : prova == Voyage.Plan.Presets ? "Cerco la grafica giusta" : "Quanto pesa ogni effetto";
        public bool Pronto => pronta > 1;
        public float Parte => (float)(viaggio.time / viaggio.seconds);
        public string Didascalia => !Pronto ? "Preparo le isole…" : prova == Voyage.Plan.Tour
            ? $"{viaggio.scene + 1} di {viaggio.scenes.Count}: {viaggio.scenes[viaggio.scene].name}, {(viaggio.scenes[viaggio.scene].look == Voyage.Look.Map ? "da vicino e da lontano" : viaggio.Dark ? "di notte" : "di giorno")}"
            : $"Provo {viaggio.scenes[viaggio.scene].name}";
        public double Manca => viaggio.seconds - viaggio.time;

        /// <summary>A ogni fotogramma, prima di disegnare: misura quello passato, manda avanti il giro e muove la telecamera.</summary>
        public void Avanza(float vero, Action<GameEvent> succede)
        {
            if (chiude) return;
            if (!Pronto)
            {
                // Le isole si costruiscono prima di partire: durante il giro non deve arrivare niente di nuovo.
                if (partita.mari.mari[0].pronto) pronta += Mathf.Min(vero, .1f);
                Inquadra();
                return;
            }
            Misura(vero);
            Conta();
            viaggio.Advance(Causa ? vero / 4 : vero, succede);
            if (viaggio.Done) { Finisci(null); return; }
            Segui();
            Inquadra();
        }

        void Misura(float vero)
        {
            FrameTimingManager.CaptureFrameTimings();
            if (ora == null) return;
            assesta -= vero;
            // Dopo un'uscita dal gioco il primo fotogramma dura quanto l'assenza.
            if (uscito) { uscito = false; return; }
            if (assesta > 0) return;
            var ms = vero * 1000;
            ora.durate.Add(ms);
            ora.triangoli += partita.folla.Triangoli / 1000f;
            ora.cose += partita.folla.Copie;
            if (FrameTimingManager.GetLatestTimings(1, tempi) == 0) { ora.lavori.Add(ms); return; }
            var t = tempi[0];
            var cpu = (float)Math.Max(t.cpuMainThreadFrameTime - t.cpuMainThreadPresentWaitTime, t.cpuRenderThreadFrameTime);
            var gpu = (float)t.gpuFrameTime;
            ora.processore.Add(cpu);
            if (gpu > 0) ora.scheda.Add(gpu);
            // Senza il tempo della scheda video conta quanto è durato davvero il fotogramma.
            ora.lavori.Add(gpu > 0 ? Mathf.Max(cpu, gpu) : ms);
        }

        /// <summary>Cambia tratto quando cambia la scena, la luce o la regolazione in prova.</summary>
        void Segui()
        {
            var s = viaggio.scenes[viaggio.scene];
            var tocca = regolazioni.Count > 0 ? Mathf.Clamp((int)((viaggio.Into - s.lead) / (s.seconds - s.lead) * regolazioni.Count), 0, regolazioni.Count - 1) : viaggio.Dark ? 1 : 0;
            if (viaggio.scene == scena && tocca == quale) return;
            var stacco = viaggio.scene != scena;
            (scena, quale) = (viaggio.scene, tocca);
            var nome = regolazioni.Count > 0 ? regolazioni[tocca].nome : null;
            ora = nome == null ? null : tratti.Find(t => t.scena == s.name && t.regolazione == nome);
            if (ora == null) tratti.Add(ora = new Tratto { scena = s.name, regolazione = nome, notte = viaggio.Dark });
            if (Causa) Togli(nome);
            else if (regolazioni.Count > 0) { partita.scelte = regolazioni[tocca].scelte; partita.scelte.Applica(partita); }
            if (stacco || regolazioni.Count > 0) assesta = Assesta + (stacco ? (float)s.lead : 0);
            cambiaTratto(ora);
        }

        /// <summary>"-conto": a metà di ogni scena, quali modelli fanno più triangoli. Solo per le misure.</summary>
        public static readonly StringBuilder contati = new StringBuilder();
        int contata = -1;
        void Conta()
        {
            if (!Opzioni.Ha("conto")) return;
            var s = viaggio.scenes[viaggio.scene];
            if (partita.folla.conto != null)
            {
                contati.AppendLine($"{s.name}: {partita.folla.Triangoli / 1000} mila triangoli, {partita.folla.Copie} cose, {partita.regolatore.Stato}");
                foreach (var c in partita.folla.conto.OrderByDescending(c => c.copie * (long)c.triangoli).Take(16)) contati.AppendLine($"   {c.nome} livello {c.livello}: {c.copie} x {c.triangoli} = {c.copie * (long)c.triangoli / 1000} mila{(c.ombra ? ", ombra" : "")}");
                partita.folla.conto = null;
            }
            else if (contata != viaggio.scene && viaggio.Into > s.seconds * .25)
            {
                contata = viaggio.scene;
                partita.folla.conto = new List<(string nome, int livello, int copie, int triangoli, bool ombra)>();
            }
        }

        /// <summary>"-causa": in ogni scena si toglie una cosa alla volta, per sapere che cosa pesa sulla scheda video. Solo per le misure.</summary>
        static bool Causa => Opzioni.Ha("causa");
        static readonly string[] Cause = { "", "metà punti", "modelli medi", "modelli leggeri", "senza ombre", "senza modelli", "senza mare", "senza terra", "senza nuvole" };
        void Togli(string cosa)
        {
            partita.scelte.Applica(partita);
            var tubo = (UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset)UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline;
            if (cosa == "metà punti") tubo.renderScale = .5f;
            tubo.shadowDistance = cosa == "senza ombre" ? 0 : lontananza = Mathf.Max(lontananza, tubo.shadowDistance);
            partita.folla.forza = cosa == "modelli medi" ? 1 : cosa == "modelli leggeri" ? 2 : -1;
            partita.folla.nascosta = cosa == "senza modelli";
            SenzaTerra = cosa == "senza terra";
            foreach (var q in UnityEngine.Object.FindObjectsByType<MeshRenderer>(FindObjectsInactive.Exclude))
            {
                var chi = q.sharedMaterial != null ? q.sharedMaterial.shader.name : "";
                q.forceRenderingOff = cosa == "senza mare" && chi == "Arrg/Mare" || cosa == "senza nuvole" && chi == "Arrg/Nuvole";
            }
        }
        float lontananza;
        public static bool SenzaTerra;

        void Inquadra()
        {
            var vista = partita.vista;
            var s = viaggio.scenes[viaggio.scene];
            var gioca = s.look == Voyage.Look.Play || s.look == Voyage.Look.Map;
            vista.Libera(!gioca);
            if (gioca)
            {
                (vista.segue, vista.trascina) = (false, true);
                var (qui, alto) = viaggio.View;
                vista.mappa = s.look == Voyage.Look.Map && viaggio.Into < s.seconds - 1;
                if (vista.mappa) vista.Porta(qui, (float)alto); else (vista.centro, vista.altezza) = (s.look == Voyage.Look.Map ? viaggio.game.Player?.At ?? qui : qui, s.look == Voyage.Look.Map ? 60 : (float)alto);
                return;
            }
            var t = (float)(viaggio.Smooth / s.seconds);
            float Suolo(Pt p) => Mathf.Max(0, partita.mari.Suolo(p));
            Vector3 da, verso;
            if (s.look == Voyage.Look.Isle)
            {
                // Un giro largo, più basso e vicino a metà.
                var isola = viaggio.game.world.islands.Find(i => i.id == s.id);
                float giro = .6f + t * 4.4f, basso = Mathf.Sin(t * Mathf.PI), lontano = (float)isola.radius * Mathf.Lerp(1.3f, .85f, basso) + 8;
                var p = new Pt(isola.center.x + Mathf.Sin(giro) * lontano, isola.center.z + Mathf.Cos(giro) * lontano);
                da = Posto.Di(p, Mathf.Max(Mathf.Lerp(38, 17, basso), Suolo(p) + 7));
                verso = Posto.Di(isola.center, 5);
            }
            else if (s.look == Voyage.Look.Street)
            {
                // Si cammina dal molo verso i campi, ci si gira e si torna verso il mare.
                float avanti = Mathf.SmoothStep(0, 1, Mathf.Clamp01(t / .46f)), indietro = Mathf.SmoothStep(0, 1, Mathf.Clamp01((t - .54f) / .46f)), volta = Mathf.SmoothStep(0, 1, Mathf.Clamp01((t - .4f) / .2f));
                var metri = 3 + 25 * avanti - 21 * indietro;
                Pt P(float m) => viaggio.Town(s.id, m);
                var alto = Enumerable.Range(-2, 5).Average(k => Suolo(P(metri + k * 1.5f))) + 2;
                da = Posto.Di(P(metri), alto);
                var angolo = volta * Mathf.PI;
                verso = da + Quaternion.LookRotation(Posto.Di(P(metri + 1)) - Posto.Di(P(metri))) * new Vector3(Mathf.Sin(angolo), -.04f, Mathf.Cos(angolo)) * 10;
            }
            else
            {
                // Lungo la fila delle navi, e ritorno più da vicino.
                float via = 1 - Mathf.Abs(1 - 2 * t), posto = Mathf.SmoothStep(-.3f, Voyage.Ships - .7f, via);
                var fila = Voyage.Berth(posto);
                da = Posto.Di(new Pt(fila.x + Mathf.Lerp(30, 21, t), fila.z - 9 * Mathf.Cos(t * Mathf.PI)), Mathf.Lerp(9, 4.5f, t));
                verso = Posto.Di(fila, 5);
            }
            vista.volo.apertura = 42;
            vista.volo.perno = null;
            vista.volo.Parti(da, Quaternion.LookRotation(verso - da));
        }

        public void Uscito() => uscito = true;
        public void Ferma() => Finisci("fermata a mano");

        void Finisci(string perche)
        {
            chiude = true;
            finito = new Esito(prova, tratti, mie, perche);
            partita.LasciaGiro();
        }
    }

    /// <summary>Com'è andata una prova: il punteggio, ciò che lo compone, e tutti i numeri da copiare.</summary>
    [Serializable]
    public sealed class Esito
    {
        [Serializable] public struct Riga { public string nome; public bool notte; public float fps, regge, lavoro, scheda, processore, triangoli, cose; }
        [Serializable] public struct Peso { public string voce; public float senza, alto; }
        public Voyage.Plan prova;
        public string grafica, quando, interrotta;
        public int punteggio, scatti;
        /// <summary>I fotogrammi al secondo che si reggono, quelli visti, e quelli dell'uno per cento peggiore.</summary>
        public float regge, visti, uno, peggiore, persi, jitter, regolare, giorno, notte, inizio, fine;
        public List<Riga> righe = new List<Riga>();
        public List<Peso> pesi = new List<Peso>();
        /// <summary>Per la prova breve: ogni livello, quanto regge in media e nel posto peggiore. Per quella degli effetti: la proposta.</summary>
        public List<Riga> livelli = new List<Riga>();
        public Scelte proposta;
        public bool haProposta;

        /// <summary>Il valore che supera solo quella parte dei fotogrammi.</summary>
        static float Oltre(List<float> v, float parte) { if (v.Count == 0) return 0; var o = v.OrderBy(x => x).ToList(); return o[Mathf.Clamp((int)(o.Count * (1 - parte)), 0, o.Count - 1)]; }
        static float Tipico(List<float> v) => Oltre(v, .5f);
        static float Regge(List<float> lavori) => Mathf.Min(999, 1000 / Mathf.Max(.1f, Oltre(lavori, .05f)));
        static float Media(IEnumerable<float> v) { var l = v.Where(x => x > 0).ToList(); return l.Count == 0 ? 0 : Mathf.Exp(l.Average(x => Mathf.Log(x))); }

        public Esito() { }
        public Esito(Voyage.Plan prova, List<Giro.Tratto> tratti, Scelte mie, string perche)
        {
            (this.prova, interrotta, quando) = (prova, perche, DateTime.Now.ToString("d/M HH:mm"));
            grafica = mie.InBreve();
            tratti = tratti.Where(t => t.durate.Count > 5).ToList();
            foreach (var t in tratti)
                righe.Add(new Riga { nome = t.scena + (string.IsNullOrEmpty(t.regolazione) ? "" : " " + t.regolazione), notte = t.notte, fps = t.durate.Count / (t.durate.Sum() / 1000), regge = Regge(t.lavori), lavoro = Tipico(t.lavori), scheda = Tipico(t.scheda), processore = Tipico(t.processore), triangoli = t.triangoli / t.durate.Count, cose = t.cose / t.durate.Count });
            if (righe.Count == 0) { interrotta ??= "nessun fotogramma misurato"; return; }
            if (prova == Voyage.Plan.Tour) Punti(tratti, mie);
            else if (perche == null && prova == Voyage.Plan.Presets) Livelli(tratti);
            else if (perche == null) Pesi(tratti, mie);
        }

        void Punti(List<Giro.Tratto> tratti, Scelte mie)
        {
            regge = Media(righe.Select(r => r.regge));
            giorno = Media(righe.Where(r => !r.notte).Select(r => r.regge));
            notte = Media(righe.Where(r => r.notte).Select(r => r.regge));
            var tutte = tratti.SelectMany(t => t.durate).ToList();
            visti = tutte.Count / (tutte.Sum() / 1000);
            uno = 1000 / Oltre(tutte, .01f);
            peggiore = tutte.Max();
            scatti = tutte.Count(t => t > 50);
            // La regolarità si guarda al ritmo scelto nelle impostazioni: un fotogramma più svelto del necessario non si vede, uno in ritardo sì.
            float ritmo = 1000f / Mathf.Max(30, mie.Ritmo), salti = 0, dovuti = 0, prima = 0;
            var trema = 0.0;
            foreach (var t in tratti)
            {
                prima = 0;
                foreach (var d in t.durate)
                {
                    var v = Mathf.Max(d, ritmo);
                    var n = Mathf.Max(1, Mathf.Round(v / ritmo));
                    (salti, dovuti) = (salti + n - 1, dovuti + n);
                    if (prima > 0) trema += Mathf.Abs(v - prima);
                    prima = v;
                }
            }
            persi = salti / Mathf.Max(1, dovuti);
            jitter = (float)(trema / Mathf.Max(1, tutte.Count));
            var minuti = tutte.Sum() / 60000;
            regolare = 1 / (1 + 4 * persi + 2 * jitter / ritmo + .04f * scatti / Mathf.Max(.2f, minuti));
            // Il primo e l'ultimo posto sono lo stesso: se la seconda volta regge meno, il dispositivo si è scaldato.
            var casa = righe.Where(r => r.nome.Contains("porto di casa")).ToList();
            if (casa.Count == 4) (inizio, fine) = ((casa[0].regge + casa[1].regge) / 2, (casa[2].regge + casa[3].regge) / 2);
            if (interrotta == null) punteggio = Mathf.RoundToInt(regge * 10 * regolare);
        }

        /// <summary>Quanti millisecondi può durare un fotogramma pesante per restare fluidi, con un po' di margine per quando scalda.</summary>
        static float Spazio => 1000f / (Application.isMobilePlatform ? 60 : 120) * .88f;

        void Livelli(List<Giro.Tratto> tratti)
        {
            foreach (var g in tratti.GroupBy(t => t.regolazione))
                livelli.Add(new Riga { nome = g.Key, regge = Media(g.Select(t => Regge(t.lavori))), fps = g.Min(t => Regge(t.lavori)), lavoro = g.Max(t => Oltre(t.lavori, .05f)) });
            // Un livello più leggero non può costare di più di uno più ricco: se sembra così è solo rumore della misura.
            var ordine = livelli.OrderBy(l => (int)Enum.Parse(typeof(Insieme), l.nome)).ToList();
            for (var i = ordine.Count - 2; i >= 0; i--)
            {
                var (l, su) = (ordine[i], ordine[i + 1]);
                (l.regge, l.fps, l.lavoro) = (Mathf.Max(l.regge, su.regge), Mathf.Max(l.fps, su.fps), Mathf.Min(l.lavoro, su.lavoro));
                ordine[i] = l;
            }
            livelli = ordine;
        }
        /// <summary>Il più ricco dei tre livelli che resta fluido: sul telefono di solito sopra i 60, e mai sotto i 50 nemmeno nel posto peggiore.</summary>
        public Insieme Consigliato => livelli.Where(l => Application.isMobilePlatform ? l.fps >= 52 && l.regge >= 63 : l.lavoro <= Spazio).Select(l => (Insieme)Enum.Parse(typeof(Insieme), l.nome)).DefaultIfEmpty(Insieme.Bassa).Max();

        void Pesi(List<Giro.Tratto> tratti, Scelte mie)
        {
            var scene = tratti.Select(t => t.scena).Distinct().ToList();
            float Lavoro(string scena, string regolazione) { var t = tratti.Find(x => x.scena == scena && x.regolazione == regolazione); return t == null ? 0 : Tipico(t.lavori); }
            // Per ogni voce e scena: quanto costa spenta, com'è adesso e al massimo.
            var costi = new Dictionary<string, List<(float senza, float alto)>>();
            foreach (var v in Giro.Voci)
            {
                var basso = v.spegnibile ? 0 : 1;
                costi[v.nome] = scene.Select(s => (Lavoro(s, v.nome + "|" + basso) - Lavoro(s, ""), Lavoro(s, v.nome + "|3") - Lavoro(s, ""))).ToList();
                pesi.Add(new Peso { voce = v.nome, senza = costi[v.nome].Min(c => c.senza), alto = costi[v.nome].Max(c => c.alto) });
            }
            // Si parte da tutto alto e si abbassa ogni volta ciò che fa risparmiare di più, finché la scena peggiore ci sta.
            proposta = mie.Copia();
            proposta.tutto = Insieme.Miei;
            foreach (var v in Giro.Voci) v.metti(proposta, Grado.Alto);
            float Costo(string voce, int scena, Grado g, Grado ora, bool spegnibile)
            {
                var c = costi[voce][scena];
                int basso = spegnibile ? 0 : 1, qui = (int)g, mio = (int)ora;
                if (qui == mio) return 0;
                return qui < mio ? Mathf.Min(0, c.senza) * (mio - qui) / Mathf.Max(1, mio - basso) : Mathf.Max(0, c.alto) * (qui - mio) / Mathf.Max(1, 3 - mio);
            }
            float Peggio(Scelte s) => scene.Select((nome, i) =>
            {
                var di = tratti.Find(x => x.scena == nome && x.regolazione == "");
                return di == null ? 0 : Oltre(di.lavori, .05f) + Giro.Voci.Sum(v => Costo(v.nome, i, v.leggi(s), v.leggi(mie), v.spegnibile));
            }).Max();
            for (var giri = 0; giri < 30 && Peggio(proposta) > Spazio; giri++)
            {
                Scelte meglio = null;
                foreach (var v in Giro.Voci)
                {
                    // Nessuna voce si spegne del tutto da sola: quella è una scelta di chi gioca.
                    if (v.leggi(proposta) <= Grado.Basso) continue;
                    var s = proposta.Copia();
                    v.metti(s, v.leggi(s) - 1);
                    if (meglio == null || Peggio(s) < Peggio(meglio)) meglio = s;
                }
                if (meglio == null) break;
                proposta = meglio;
            }
            (haProposta, regge) = (true, 1000 / Mathf.Max(.1f, Peggio(proposta)));
        }

        /// <summary>Tutti i numeri, da copiare e mandare.</summary>
        public string Rapporto()
        {
            var t = new StringBuilder();
            t.AppendLine($"Arrg {Application.version}, {prova}, {quando}{(interrotta == null ? "" : ", " + interrotta)}");
            t.AppendLine($"{SystemInfo.deviceModel}, {SystemInfo.graphicsDeviceName} {SystemInfo.graphicsDeviceType}, {Screen.width}x{Screen.height}, schermo {Screen.currentResolution.refreshRateRatio.value:0} Hz");
            t.AppendLine("Grafica: " + grafica);
            if (prova == Voyage.Plan.Tour)
            {
                t.AppendLine($"Punteggio {punteggio}: regge {regge:0.0} fps, regolarità {regolare * 100:0}%");
                t.AppendLine($"Visti {visti:0.0} fps, 1% peggiore {uno:0.0} fps, fotogramma peggiore {peggiore:0.0} ms, persi {persi * 100:0.0}%, {scatti} scatti oltre 50 ms, irregolarità {jitter:0.00} ms");
                t.AppendLine($"Di giorno regge {giorno:0.0} fps, di notte {notte:0.0}; il porto all'inizio {inizio:0.0}, alla fine {fine:0.0}");
            }
            foreach (var l in livelli) t.AppendLine($"Livello {l.nome}: regge in media {l.regge:0.0} fps, nel posto peggiore {l.fps:0.0}");
            foreach (var p in pesi) t.AppendLine($"{p.voce}: al minimo {p.senza:+0.00;-0.00} ms, al massimo {p.alto:+0.00;-0.00} ms");
            if (haProposta) t.AppendLine($"Proposta: {proposta.InBreve()}, circa {regge:0} fps nel posto peggiore");
            foreach (var r in righe) t.AppendLine($"{r.nome}{(prova == Voyage.Plan.Tour ? r.notte ? ", notte" : ", giorno" : "")}: {r.fps:0.0} fps, regge {r.regge:0.0}; di solito {r.lavoro:0.0} ms (scheda {r.scheda:0.0}, processore {r.processore:0.0}), {r.cose:0} cose, {r.triangoli:0} mila triangoli");
            t.Append(Giro.contati);
            return t.ToString();
        }

        const string Dove = "stress-test";
        [Serializable] sealed class Memoria { public Esito ultimo, prima; }
        static Memoria Ricorda() { var s = PlayerPrefs.GetString(Dove, ""); try { return s == "" ? new Memoria() : JsonUtility.FromJson<Memoria>(s); } catch (ArgumentException) { return new Memoria(); } }
        /// <summary>L'ultimo giro finito, o null.</summary>
        public static Esito Ultimo { get { var u = Ricorda().ultimo; return u != null && u.punteggio > 0 ? u : null; } }
        /// <summary>Mette da parte un giro finito e restituisce quello di prima, per confrontarli.</summary>
        public static Esito Conserva(Esito nuovo)
        {
            var prima = Ultimo;
            if (nuovo.prova != Voyage.Plan.Tour || nuovo.punteggio == 0 || Opzioni.Ha("giro")) return prima;
            PlayerPrefs.SetString(Dove, JsonUtility.ToJson(new Memoria { ultimo = nuovo, prima = prima }));
            PlayerPrefs.Save();
            return prima;
        }
    }
}
