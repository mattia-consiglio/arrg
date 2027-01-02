using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;
using EventType = Arrg.Regole.EventType;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using Bounds = UnityEngine.Bounds;

namespace Arrg.Gioco
{
    /// <summary>Tiene insieme il gioco: fa avanzare le regole, le disegna, ascolta le dita e salva.</summary>
    public sealed partial class Partita : MonoBehaviour
    {
        const float Fotogramma = .1f, Passo = 1 / 30f, OgniQuanto = 5;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Avvia()
        {
            Avvio.Segna("scena");
            var o = new GameObject("Arrg");
            DontDestroyOnLoad(o);
            o.AddComponent<Carica>();
        }

        public Arrg.Regole.Game gioco;
        public Vista vista;
        public Mari mari;
        public Navi navi;
        public Cielo cielo;
        public Folla folla;
        public int? scelta;
        /// <summary>Chi attacca, se il giocatore ha chiuso la sua scheda: non si riapre da sola.</summary>
        public int? zitto;
        /// <summary>Ferma le regole ma non il disegno: serve alle foto.</summary>
        public bool ferma;
        public Gente gente;
        public Effetti effetti;
        public Vita vita;
        public Mura mura;
        public Nebbia nebbia;
        Segni segni;
        internal Acqua acqua;
        public Comandi comandi;
        public Sessione sessione;
        public Scelte scelte;
        public Volume volume;
        Shelf scaffale;
        const string DiProva = "-debug";
        string cartella;
        public readonly Banco banco = new Banco();
        GameObject nuvole;
        Camera camera_;
        float salva = OgniQuanto, ora;
        readonly Plane[] piani = new Plane[6];

        static double Adesso() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        void Awake()
        {
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            var catalogo = Catalogo.Unico;
            Avvio.Segna("catalogo");
            Obstacles.Outline = nome => catalogo.Cerca(nome) is Modello m && m.sagoma.Length > 0 ? new Shape(Modello.Fine, m.sx, m.sz, m.sw, m.sh, m.sagoma) : null;
            Obstacles.Footprint = nome => catalogo.Cerca(nome)?.impronta.Select(v => new Pt(v.x, v.y)).ToArray() ?? new Pt[0];
            catalogo.Cerca("");
            if (Opzioni.Ha("uguali"))
            {
                // Solo per prova: le stesse isole su PC e telefono? Si confrontano i due file. Lontano dal gioco, che intanto parte.
                var (seme, secondi, file) = (Opzioni.Numero("uguali", 1), Opzioni.Numero("secondi", 480), System.IO.Path.Combine(Application.persistentDataPath, "uguali.txt"));
                System.Threading.Tasks.Task.Run(() => { try { var da = System.Diagnostics.Stopwatch.StartNew(); var testo = Fingerprint.Of(seme, 3, secondi); System.IO.File.WriteAllText(file, testo + "secondi impiegati " + da.Elapsed.TotalSeconds.ToString("0") + "\n"); } catch (Exception e) { System.IO.File.WriteAllText(file, e.ToString()); } });
            }
            Avvio.Segna("elenco");
            regolatore = new Regolatore();
            sessione = new Sessione(this);
            scelte = Scelte.Leggi();
            var prova = Opzioni.Testo("partita");
            cartella = System.IO.Path.Combine(Application.persistentDataPath, string.IsNullOrEmpty(prova) ? "partite" : "partite-" + prova);
            scaffale = new Shelf(cartella + (Banco.inProva ? DiProva : ""));
            if (Opzioni.Testo("giro") is string subito && Giro.finito == null && Enum.TryParse<Voyage.Plan>(subito, true, out var quale)) Giro.chiesto = quale;
            if (Giro.chiesto != null) giro = new Giro(this, Giro.chiesto.Value);
            Giro.chiesto = null;
            string problema = null;
            var salvata = giro != null ? null : scaffale.Load(out problema);
            if (problema != null) Debug.LogWarning("Salvataggio: " + problema);
            if (giro == null && Opzioni.Testo("isola") is string codice && !Banco.chiesta) { Banco.chiesta = true; Banco.isola = Recipe.Read(codice, out _) ?? Recipe.Any(() => UnityEngine.Random.value * .999999); }
            if (Banco.isola != null) salvata = null;
            gioco = giro?.viaggio.game ?? (Banco.isola != null ? new Arrg.Regole.Game(1, null, Adesso, Banco.isola) : null) ?? new Arrg.Regole.Game(salvata?.game == null ? Opzioni.Numero("seme", (int)Worlds.Pick(UnityEngine.Random.Range(1, int.MaxValue))) : 1, salvata?.game, Adesso);
            // Durante una prova di velocità la partita è rimasta ferma: non si è stati via.
            if (salvata != null && Giro.finito == null) { var via = ((ripartito > 0 ? ripartito : Adesso()) - salvata.at) / 1000; if (via > 30) Assente(via); }
            ripartito = 0;
            if (Banco.isola != null) { gioco.Discover(); gioco.SetHour(10); gioco.SetTrials(new Trials { heal = true, supplies = true }); }
            if (Opzioni.Ha("ora")) gioco.SetHour(Opzioni.Numero("ora", 12));

            Avvio.Segna("partita");
            camera_ = new GameObject("Camera").AddComponent<Camera>();
            camera_.transform.SetParent(transform, false);
            // "-verso dritto" o "-verso sdraiato": per provare i due orientamenti senza toccare il telefono.
            if (Opzioni.Testo("verso") is string verso) Screen.orientation = verso == "sdraiato" ? ScreenOrientation.LandscapeLeft : ScreenOrientation.Portrait;
            camera_.clearFlags = CameraClearFlags.SolidColor;
            camera_.backgroundColor = new Color(.02f, .07f, .1f);
            var dati = camera_.gameObject.AddComponent<UniversalAdditionalCameraData>();
            dati.renderPostProcessing = true;
            camera_.gameObject.AddComponent<AudioListener>();
            if (Opzioni.DiProva) AudioListener.volume = 0; // le prove sono sempre senza audio, e i volumi scelti dal giocatore non cambiano
            suoni = camera_.gameObject.AddComponent<Suoni>();
            suoni.Prepara(catalogo);
            Avvio.Segna("suoni");
            volume = new GameObject("Effetti").AddComponent<Volume>();
            volume.transform.SetParent(transform, false);
            volume.isGlobal = true;
            volume.sharedProfile = catalogo.effetti;

            folla = new Folla(catalogo);
            segni = new Segni(catalogo);
            acqua = new Acqua(catalogo);
            gente = new Gente(catalogo);
            vista = new Vista(gioco, camera_);
            Avvio.Segna("disegno");
            if (Banco.isola != null)
            {
                vista.Fissa(Banco.guarda ?? new Pt(0, 0), Banco.guarda != null ? 40 : (float)Recipe.Sizes[Banco.isola.size] * 1.9f);
                banco.scelto = Banco.guarda;
                // La giornata comincia a metà mattina, come nella prova in serie: così si vedono gli stessi difetti.
                gioco.world.time = Arrg.Regole.Isole.Inspector.Morning;
                Banco.guarda = null;
                if (Banco.avviso != null) sessione.Dici(Banco.avviso, 7);
                Banco.avviso = null;
            }
            vista.volo.suolo = p => mari.Suolo(p);
            if (Opzioni.Ha("campo")) vista.altezza = Opzioni.Numero("campo", 46);
            mari = new Mari(catalogo, transform);
            Avvio.Segna("mari");
            mari.Stendi(gioco, vista.centro);
            Avvio.Segna("stesi");
            nebbia = new Nebbia(gioco.vision, Sagome(), gioco.shores.Count);
            Avvio.Segna("nebbia");
            effetti = new Effetti(catalogo, acqua);
            navi = new Navi(gioco, catalogo, effetti);
            vista.volo.scafi = navi.Fuori;
            cielo = new Cielo(gioco, transform);
            mura = new Mura(gioco, catalogo, effetti);
            vita = new Vita(gioco, catalogo, effetti, transform);
            cielo.mura = mura.luci;
            comandi = new Comandi(this);
            nuvole = new GameObject("nuvole");
            nuvole.transform.SetParent(transform, false);
            nuvole.AddComponent<MeshFilter>().sharedMesh = Resources.GetBuiltinResource<Mesh>("Quad.fbx");
            nuvole.AddComponent<MeshRenderer>().sharedMaterial = catalogo.nuvole;
            if (Banco.isola == null && giro == null) SaveText.Later(gioco.Save(), Adesso()); // la prima volta è più lenta: si fa qui, mentre si carica
            Avvio.Segna("altro");
            Applica();
            Avvio.Segna("scelte");
            gameObject.AddComponent<Etichetta>().partita = this;
            gameObject.AddComponent<Schermo>().partita = this;
            if (Opzioni.Ha("foto")) gameObject.AddComponent<Foto>().partita = this;
            if (Opzioni.Ha("copione")) gameObject.AddComponent<Copione>().partita = this;
            if (Opzioni.Ha("provaisola")) gameObject.AddComponent<ProvaIsola>().partita = this;
            if (Opzioni.Ha("provadebug")) gameObject.AddComponent<ProvaDebug>().partita = this;
            if (Opzioni.Ha("sfarfalla")) gameObject.AddComponent<ProvaSfarfallii>().partita = this;
            if (Opzioni.Ha("girofoto")) gameObject.AddComponent<ProvaGiro>().partita = this;
            if (Opzioni.Ha("ritmo")) gameObject.AddComponent<Ritmo>().partita = this;
            if (Opzioni.Ha("robot")) gameObject.AddComponent<Robot>().partita = this;
        }

        List<Circle> Sagome() => gioco.shores.SelectMany(s => s.islands.Select(i => new Circle(i.center.x, i.center.z, i.radius))).ToList();

        public Suoni suoni;
        public Regolatore regolatore;
        /// <summary>La mostra dei modelli, quando è aperta.</summary>
        public Mostra mostra;
        /// <summary>La prova di velocità in corso, se ce n'è una: allora il mondo è il suo e non si salva niente.</summary>
        public Giro giro;

        int fotogrammi;
        /// <summary>Per filmare: ogni fotogramma vale questi secondi, anche se salvarlo ne prende di più.</summary>
        public float passoFisso;

        void Update()
        {
            if (fotogrammi < 4) Avvio.Segna("fotogramma " + fotogrammi);
            fotogrammi++;
            var dt = passoFisso > 0 ? passoFisso : Mathf.Min(Fotogramma, Time.unscaledDeltaTime);
            ora += dt;
            if (!ProvaSfarfallii.senzaVento) Shader.SetGlobalFloat("_Ora", ora);
            if (gioco.ambush != null) comandi.Ignora();
            else if (giro == null && !Carica.Copre) comandi.Ascolta();
            Regia(dt);
            banco.Avanza(this, dt);
            // Sulle isole di prova niente nemici né mostri: si guarda solo la terra.
            if (Banco.isola != null) { gioco.world.lairs.Clear(); gioco.world.ships.RemoveAll(n => n.owner == Owner.Enemy); }
            var passa = ferma || Carica.Copre || sessione?.dialogo != null ? 0 : banco.Passa(dt);
            if (giro != null) { giro.Avanza(Time.unscaledDeltaTime, Succede); if (!giro.Pronto) passa = 0; giro.viaggio.Between(); }
            else if (!ferma)
                for (var resta = passa; resta > 0; resta -= Passo)
                {
                    gioco.Step(Mathf.Min(resta, Passo));
                    foreach (var e in gioco.world.events) Succede(e);
                    gioco.world.events.Clear();
                }
            if (giro == null && !Carica.Copre) sessione.Avanza(dt);
            // Durante una prova niente si regola da solo: falserebbe le misure.
            if (!Carica.Copre && (giro == null || Opzioni.Ha("regolato"))) regolatore.Avanza(Time.unscaledDeltaTime, scelte, this);
            if (fotogrammi == 1) Avvio.Segna("regole");
            suoni.Avanza(Time.unscaledDeltaTime, gioco.InBattle);
            vista.Metti(dt);
            Shader.SetGlobalFloat("_Mappa", vista.Mappa);
            if (vista.Mappa > 0) mari.Padroni();
            mari.Avanza(vista.centro, Carica.Copre ? 30 : Time.timeSinceLevelLoad < 20 ? 12 : 4);
            if (fotogrammi == 1) Avvio.Segna("isole avanza");
            nebbia.Avanza(dt);
            folla.visuale = vista.Campo;
            folla.Assesta(dt, vista.Centro);
            folla.da = camera_.transform.position;
            folla.campoA = vista.libera ? vista.CampoA : null;
            folla.occhio = camera_.projectionMatrix * camera_.worldToCameraMatrix;
            Bordi();
            cielo.Avanza(dt, vista, folla, mari);
            effetti.Avanza(passa);
            if (mostra == null)
            {
                navi.Disegna(passa, vista, folla, segni, acqua, cielo);
                Isole();
                mura.Disegna(dt, vista, folla, piani);
                vita.Avanza(passa, vista, mari, folla, cielo, mura, cielo.vive);
            }
            if (fotogrammi == 1) Avvio.Segna("navi e vita");
            effetti.Lampi(cielo.vive);
            cielo.Accendi(vista);
            if (mostra == null) gente.Avanza(passa, gioco, vista, mari, folla, piani, cielo.Buio);
            if (fotogrammi == 1) Avvio.Segna("gente");
            cielo.mobili = mostra?.luci ?? gente.luci;
            mostra?.Disegna(folla, ora);
            if (!vista.libera && Banco.isola == null) SegniSulMare();
            giro?.viaggio.Settle();
            if (banco.forme) banco.Forme(this, segni);
            if (Banco.isola != null && giro == null) banco.Linee_(this, segni);
            banco.Scopri(this, segni);
            var spazio = new Bounds(Posto.Di(vista.Centro), Vector3.one * (vista.Campo * 4 + 200));
            acqua.Disegna(spazio, 1 - vista.Mappa);
            if (vista.Mappa < .5f) acqua.Spruzzi(spazio, vista.Centro, vista.Campo, mari);
            if (vista.Mappa < .5f) effetti.Disegna(spazio);
            segni.Disegna(spazio);
            folla.Disegna(spazio, vista.Mappa < .6f, cielo.FuochiAccesi);
            Stendi();
            var tubo = (UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline;
            // L'ombra copre giusto ciò che si vede: più vicino si guarda, più è nitida.
            tubo.shadowDistance = mostra != null ? Mathf.Clamp(vista.volo.distanza * 1.4f + 12, 14, 420) : vista.libera ? Mathf.Clamp(vista.Campo * 1.6f, 60, 170) : vista.Lontananza + Mathf.Min(vista.Campo, 160) * .8f + 12;
            if (fotogrammi == 1) Avvio.Segna("disegnato");
            salva -= dt;
            if (salva <= 0) Salva();
        }

        bool inScena;
        /// <summary>Durante una scena la visuale inquadra da sola tutte e due le navi, poi torna come prima.</summary>
        void Regia(float dt)
        {
            // La direzione più lunga dello schermo, come la vede il mondo.
            Pt a = vista.SulMare(new Vector2(Screen.width, Screen.height) / 2), b = vista.SulMare(Screen.height > Screen.width ? new Vector2(Screen.width / 2f, Screen.height) : new Vector2(Screen.width, Screen.height / 2f));
            if (vista.Mappa <= 0) gioco.stageAxis = M.HeadingTo(a, b);
            gioco.stageSpread = Screen.height > Screen.width ? 1.35 : 1;
            var scena = gioco.ambush;
            if (scena == null) { if (inScena) { inScena = false; vista.Libera(); } return; }
            if (!inScena && !Opzioni.DiProva && scena.part == Ambush.Part.Sight) PlayerPrefs.SetInt("incontro", 1);
            inScena = true;
            var io = gioco.Player;
            var lui = gioco.world.ShipBy(scena.foe);
            if (io == null && lui == null) return;
            // Quando si affonda lo sguardo resta lì; in porto si guarda la nave riparata.
            var insieme = io != null && lui != null && scena.part < Ambush.Part.Sinking;
            vista.Riprendi(insieme ? io.At : scena.part == Ambush.Part.Sinking ? (Pt?)null : io?.At, insieme ? lui.At : (Pt?)null, scena.Talks || sessione.dialogo != null, scena.Shade > .98, dt);
        }

        /// <summary>Le nuvole stanno su un piano solo, largo quanto si vede.</summary>
        void Stendi()
        {
            nuvole.SetActive(!vista.libera);
            if (vista.libera) { Graphics.RenderMesh(new RenderParams(Catalogo.Unico.aria) { worldBounds = new Bounds(camera_.transform.position, Vector3.one * 3000) }, Resources.GetBuiltinResource<Mesh>("Quad.fbx"), 0, Matrix4x4.identity); return; }
            nuvole.transform.position = Posto.Di(vista.Centro, 13);
            nuvole.transform.rotation = Quaternion.Euler(90, 0, 0);
            nuvole.transform.localScale = Vector3.one * (vista.Campo * Mathf.Max(1, (float)Screen.width / Screen.height) * 2.6f + 60);
        }

        void Bordi()
        {
            GeometryUtility.CalculateFrustumPlanes(camera_, piani);
            piani.CopyTo(folla.bordi, 0);
            // Chi sta appena fuori può ancora fare ombra dentro.
            var margine = Mathf.Min(14, vista.Campo * .25f);
            for (var i = 0; i < 4; i++) { piani[i].distance += margine; folla.bordi[i].distance += 1; }
        }

        void Isole()
        {
            var campo = vista.Campo;
            var occhio = camera_.transform.position;
            var mezzo = Posto.Di(vista.Centro);
            foreach (var mare in mari.mari)
                foreach (var isola in mare.isole)
                    foreach (var c in isola.caselle)
                    {
                        if (!GeometryUtility.TestPlanesAABB(piani, c.spazio)) continue;
                        if (vista.libera) campo = vista.CampoA(Vector3.Distance(occhio, c.spazio.ClosestPoint(occhio)));
                        // Erba e sassolini si diradano a poco a poco: sparendo tutti insieme si noterebbe.
                        var fitte = Mathf.Clamp01((225 * folla.dettaglio - campo) / (70 * folla.dettaglio));
                        var maglia = campo < 150 ? c.magliaVicina : c.magliaLontana;
                        if (maglia && !Giro.SenzaTerra) Graphics.RenderMesh(new RenderParams(Catalogo.Unico.terreno) { receiveShadows = true, shadowCastingMode = campo < 190 ? ShadowCastingMode.On : ShadowCastingMode.Off }, maglia, 0, Matrix4x4.identity);
                        // Un riquadro conta per il suo punto più vicino al centro: si alleggerisce solo se sta tutto verso il bordo.
                        var punto = c.spazio.ClosestPoint(vista.libera ? occhio : mezzo);
                        float resta = folla.Resta(punto), vicino = folla.Vicino(punto);
                        foreach (var (modello, dove) in c.cose) if (!folla.Sparito(modello, 1, vicino)) folla.Aggiungi(modello, folla.Livello(modello, 1, resta), dove);
                        if (fitte > 0) foreach (var (modello, dove) in c.minute) if (!folla.Sparito(modello, 1, vicino)) folla.Aggiungi(modello, folla.Livello(modello, 1, resta), dove, Mathf.CeilToInt(dove.Length * fitte));
                        // I campi invece restano finché si distinguono: un contadino che miete un prato vuoto non ha senso.
                        if (campo < 420) foreach (var (modello, dove) in c.campi) folla.Aggiungi(modello, folla.Livello(modello, 1, resta), dove);
                    }
        }

        // --- Rotta, bersaglio e cerchi ---

        static readonly Vector4 Rotta = Con(0xfff3cf, .85f), Attacco = Con(0xff7a55, .9f), Oro = Con(0xffc94a, .9f), Rosso = Con(0xff5a3c, .95f), Verde = Con(0x8be0a0, .9f), Tela = Con(0xf8e6b8, .35f), Confine = Con(0xff9a75, .18f), Riparo = Con(0x9fe8ff, .75f), Covo = Con(0xb26bff, .2f), OrloCovo = Con(0xb26bff, .5f), Tiro = Con(0xfff3cf, .45f);
        static Vector4 Con(int hex, float a) { var c = Posto.Lineare(hex); c.w = a; return c; }

        void SegniSulMare()
        {
            var io = gioco.Player;
            var altra = gioco.world.ShipBy(scelta);
            // La propria nave è affondata: lo scontro è finito, e la scheda del nemico non serve più.
            if (io == null && altra?.owner == Owner.Enemy) (scelta, altra) = (null, null);
            if (altra == null)
            {
                var chi = gioco.Opponent ?? gioco.Assailant;
                scelta = chi?.id == zitto && gioco.Opponent == null ? null : chi?.id;
                if (chi == null) zitto = null;
            }
            else
            {
                var r = Data.ShipLength(altra.level) * (.78 + Math.Sin(ora * 5) * .03) * Mathf.Max(vista.ScalaNavi, vista.SullaMappa(1 / 420f));
                segni.Cerchio(altra.At, (float)r, altra.owner == Owner.Player ? Verde : io?.targetId == altra.id ? Rosso : Oro, .25f);
            }
            vista.anche = altra?.owner == Owner.Enemy ? scelta : null;
            RotteSulMare();
            foreach (var c in gioco.world.lairs)
            {
                if (!gioco.vision.Knows(c.At)) continue;
                if (vista.Mappa > .3f) segni.Disco(c.At, (float)c.r, Covo, .16f);
                segni.Cerchio(c.At, (float)c.r, OrloCovo, .18f);
            }
            if (io == null) return;
            // Fin dove arrivano i cannoni: due spicchi ai lati, perché da prua e da poppa non si spara.
            if (altra?.owner == Owner.Enemy) segni.Gittata(io.At, io.heading, (float)Data.StatsFor(io).range, Tiro);
            if (gioco.shelter > 0 && (gioco.shelter > 8 || ora % .5f < .32f)) segni.Cerchio(io.At, (float)Data.ShipLength(io.level) * (.85f + Mathf.Sin(ora * 3) * .04f), Riparo, .24f);
            foreach (var p in gioco.world.ports)
                if (p.owner == Owner.Player || gioco.IsPrize(p) && gioco.vision.Knows(p.dock)) segni.Cerchio(p.dock, (float)p.safeRadius, Tela);
            var preda = io.chasing ? gioco.world.ShipBy(io.targetId) : null;
            var aTiro = preda != null && M.Distance(io.At, preda.At) <= Data.StatsFor(io).range;
            if (preda != null)
            {
                // Il confine dello scontro: dentro, un tocco sposta la nave. Fuori, la fa andare via.
                if (io.latched || aTiro) segni.Cerchio(preda.At, (float)(Data.StatsFor(io).range * Game.UnlatchAt), Confine, .18f);
                if (io.spot is Pt meta && !io.pursuit && M.Distance(io.At, meta) > 1.5)
                {
                    var largo = .8f + Mathf.Sin(ora * 5) * .08f;
                    segni.Disco(meta, largo, Rotta, .24f);
                    segni.Cerchio(meta, largo * 1.9f, Rotta, .24f);
                }
            }
            if (io.path.Count == 0 || aTiro || io.latched) return;
            // La rotta è una fila di trattini che scorre verso la meta.
            double ogni = Mathf.Lerp(1.9f, vista.Campo / 54, vista.Mappa), resto = ogni - ora * 2.5 % ogni;
            var grande = vista.SullaMappa(1 / 84f);
            var colore = preda != null ? Attacco : Rotta;
            var da = io.At;
            var porto = gioco.world.PortBy(io.dockPort);
            var tappe = porto == null ? io.path : io.path.Append(Quay.BerthAt(gioco.world.islands, porto, io)).ToList();
            var n = 0;
            // Sulla mappa ogni trattino ha un bordo scuro, come nelle rotte dei mercantili: sulle nuvole chiare il bianco da solo sparisce.
            void Punto(Pt p)
            {
                if (vista.Mappa > .4f) segni.Trattino(p, grande * 1.55f, Ombra, .19f);
                segni.Trattino(p, grande, colore, .24f);
            }
            foreach (var a in tappe)
            {
                var lungo = M.Distance(da, a);
                for (; resto < lungo && n++ < 400; resto += ogni) Punto(new Pt(da.x + (a.x - da.x) * resto / lungo, da.z + (a.z - da.z) * resto / lungo));
                resto -= lungo;
                da = a;
            }
            if (preda == null) for (var i = 0; i < 5; i++) segni.Trattino(new Pt(da.x + (i == 0 ? 0 : i < 3 ? 1 : -1) * .5 * grande, da.z + (i == 0 ? 0 : i % 2 == 0 ? 1 : -1) * .5 * grande), grande, colore, .2f);
        }

        // --- Tocchi ---

        /// <summary>Un tocco sullo schermo: una nave si sceglie, due tocchi la attaccano, il mare è una rotta, un'isola il suo porto.</summary>
        public void Tocca(Vector2 dove, bool doppio)
        {
            if (Banco.isola != null) return;
            if (banco.salto) { banco.Salta(this, vista.SulMare(dove)); return; }
            var dopo = primaDelTocco();
            Esegui(dove, doppio);
            dopo?.Invoke();
        }
        /// <summary>Chi osserva i tocchi sul mare vede com'era prima e, con l'azione che restituisce, com'è dopo.</summary>
        public Func<Action> primaDelTocco = () => null;

        void Esegui(Vector2 dove, bool doppio)
        {
            var qui = vista.SulMare(dove);
            // Mentre si modifica una rotta un tocco sbagliato non deve far partire la nave.
            if (sessione.InModifica != null)
            {
                var tappa = PortoVicino(dove);
                if (tappa == null) return;
                if (sessione.presa != null) sessione.ScegliPorto(tappa.id); else sessione.scelto = tappa.id;
                return;
            }
            if (sessione.ricerca != null)
            {
                var preda = sessione.Segnati().Where(f => Vector2.Distance(vista.SulloSchermo(f.at), dove) < Comodo).OrderBy(f => Vector2.Distance(vista.SulloSchermo(f.at), dove)).FirstOrDefault();
                if (preda != null) { sessione.ricerca.toccato = preda.key; sessione.scelto = null; return; }
                var luogo = PortoVicino(dove);
                sessione.ricerca.toccato = null;
                sessione.scelto = luogo?.id;
                if (luogo == null) sessione.VaiQui(qui);
                return;
            }
            var mucchio = RelittoSotto(dove);
            var nave = NaveSotto(dove);
            // Le proprie cose vincono su una nave che passa lì accanto, se il dito è più vicino a loro.
            if (nave != null && mucchio?.mio == true && (vista.Mappa > .5f || Vector2.Distance(vista.SulloSchermo(mucchio.Value.dove), dove) < Vector2.Distance(vista.SulloSchermo(nave.At), dove))) nave = null;
            if (nave != null)
            {
                var gia = scelta == nave.id;
                scelta = nave.id;
                if (doppio && nave.owner == Owner.Player) gioco.Escort(nave.id);
                else if (doppio) gioco.Attack(nave.id);
                else if (gia) scelta = null;
                return;
            }
            var p = vista.SulMare(dove);
            // Toccando i barili, o il loro conto alla rovescia, si va proprio lì sopra.
            if (mucchio is Relitto cose)
            {
                // Un tocco solo li raccoglie tutti: si passa da uno all'altro, ogni volta dal più vicino.
                var da = gioco.Player?.At ?? p;
                var restano = gioco.world.barrels.Where(b => b.own == cose.mio && M.Distance(b.At, cose.dove) <= cose.raggio).Select(b => b.At).ToList();
                var giro = new List<Pt>();
                while (restano.Count > 0)
                {
                    da = restano.OrderBy(b => M.Distance(b, da)).First();
                    restano.Remove(da);
                    giro.Add(da);
                }
                if (giro.Count > 0 && gioco.Shift(giro[0])) return;
                if (giro.Count > 0)
                {
                    gioco.SailTo(giro[giro.Count - 1]);
                    giro.RemoveAt(giro.Count - 1);
                    if (giro.Count > 0) gioco.SetWaypoints(giro);
                    return;
                }
            }
            var porto = PortoSotto(p) ?? gioco.BerthNear(p);
            // Già al molo un tocco lì vicino non sposterebbe la nave: si dice perché, invece di non rispondere.
            if (porto != null && gioco.Player is Ship ferma && ferma.docked && ferma.dockPort == porto.id) sessione.Dici("Sei già al molo. Per salpare tocca più al largo");
            else if (porto != null) gioco.DockAt(porto.id);
            // Vicino al nemico che si sta attaccando il tocco sposta la nave, e l'attacco continua.
            else if (!gioco.Shift(p)) { if (gioco.Opponent != null) sessione.Dici("Lasci lo scontro"); gioco.SailTo(p); sessione.AvvisaMura(p); }
            sessione.SpiegaPunti();
        }

        /// <summary>Chi scrive i danni sopra le navi.</summary>
        internal System.Action<GameEvent> colpita;
        /// <summary>Se il dito tocca il segno di un mucchio di barili: lo sa chi disegna le scritte.</summary>
        public Func<int, Vector2, bool> sulSegno;

        /// <summary>I barili sotto il dito: il mucchio, tutto il suo cerchio o la scritta che ci sta sopra.</summary>
        Relitto? RelittoSotto(Vector2 dove)
        {
            var mappa = vista.Mappa > .5f;
            var p = vista.SulMare(dove);
            Relitto? meglio = null;
            var meno = float.MaxValue;
            foreach (var r in navi.relitti)
            {
                if (mappa && !r.mio) continue;
                var centro = vista.SulloSchermo(r.dove);
                var d = Vector2.Distance(centro, dove);
                var orlo = centro.y;
                if (!mappa) for (var i = 0; i < 12; i++) orlo = Mathf.Max(orlo, vista.SulloSchermo(new Pt(r.dove.x + Math.Sin(i * .5236) * r.raggio, r.dove.z + Math.Cos(i * .5236) * r.raggio)).y);
                // L'icona e il conto alla rovescia, dove sono davvero sullo schermo.
                if (sulSegno?.Invoke(r.id, dove) == true) return r;
                // La scritta sta sopra l'orlo alto del cerchio, larga più o meno come un pollice e mezzo.
                var scritta = Mathf.Abs(dove.x - centro.x) < Comodo * 1.5f && dove.y > orlo - Comodo * .3f && dove.y < orlo + Comodo * 1.6f;
                if (d >= Comodo * 1.4f && !scritta && (mappa || M.Distance(p, r.dove) > r.raggio) || d >= meno) continue;
                (meglio, meno) = (r, d);
            }
            return meglio;
        }

        /// <summary>Il porto sotto il dito sulla mappa: la sua scritta è larga, quindi si tocca comodo.</summary>
        Port PortoVicino(Vector2 dove)
        {
            var v = gioco.world.ports.Select(p => (p, d: Vector2.Distance(vista.SulloSchermo(p.dock), dove))).OrderBy(x => x.d).First();
            return v.d < Comodo ? v.p : PortoSotto(vista.SulMare(dove));
        }
        static float Comodo => Mathf.Max(30, Screen.dpi * .22f);

        Ship NaveSotto(Vector2 dove)
        {
            var metro = Screen.height / vista.Campo;
            Ship meglio = null;
            var meno = float.MaxValue;
            foreach (var nave in gioco.world.ships)
            {
                if (nave.id == gioco.world.playerId || !gioco.Sees(nave)) continue;
                var d = Vector2.Distance(vista.SulloSchermo(nave.At, vista.Mappa > .5f ? 0 : 2.5f), dove);
                if (d < Mathf.Max(Comodo, (float)Data.ShipLength(nave.level) * .62f * metro) && d < meno) (meglio, meno) = (nave, d);
            }
            return meglio;
        }

        /// <summary>Toccando un'isola si sceglie il suo porto più vicino al dito.</summary>
        Port PortoSotto(Pt p)
        {
            if (!gioco.vision.Knows(p)) return null;
            foreach (var isola in gioco.world.islands)
            {
                if (Geo.ShoreDistance(new List<Island> { isola }, p) > 0) continue;
                var porti = gioco.world.ports.Where(q => q.islandId == isola.id).ToList();
                return porti.Count == 0 ? null : porti.OrderBy(q => M.Distance(q.dock, p)).First();
            }
            return null;
        }

        void Succede(GameEvent e)
        {
            navi.Succede(e, vista);
            suoni.Succede(e, vista);
            if (giro == null) { sessione.Succede(e); if (e.type == EventType.Hit) colpita?.Invoke(e); }
            if (e.type == EventType.Splash) { acqua.Colpo(e.at, .45f); effetti.Tonfo((float)e.at.x, (float)e.at.z); }
            if (e.type == EventType.Emerge || e.type == EventType.Dive) effetti.Emerge(e.at);
            if (e.type == EventType.Opened)
            {
                nebbia.Allarga(Sagome(), gioco.shores.Count);
                mari.Stendi(gioco, vista.centro);
            }
            if (e.type == EventType.Respawn) vista.segue = true;
            // Ciò che conta si salva subito, il resto entro pochi secondi.
            if (e.type == EventType.Conquered || e.type == EventType.Lost || e.type == EventType.Plundered || e.type == EventType.Opened) salva = 0;
            else if (e.type == EventType.LevelUp || e.type == EventType.Built || e.type == EventType.ShipSold || e.type == EventType.BossBeaten || e.type == EventType.Loot || e.type == EventType.Collected || e.type == EventType.Respawn) SalvaPresto();
        }

        // --- Salvataggio ---

        /// <summary>Un ordine appena dato si salva quasi subito, ma una volta sola se ne arrivano tanti.</summary>
        public void SalvaPresto() => salva = Mathf.Min(salva, .4f);

        public void Salva()
        {
            salva = OgniQuanto;
            if (Opzioni.Ha("foto") || cambia || giro != null || Banco.isola != null) return;
            // Il testo si prepara qui, dove la partita è ferma; sul disco lo scrive un altro filo, così lo schermo non si blocca.
            var da = Time.realtimeSinceStartupAsDouble;
            var foto = gioco.Save();
            var mezzo = Time.realtimeSinceStartupAsDouble;
            var testo = SaveText.Later(foto, Adesso());
            costo.Add(((float)(mezzo - da) * 1000, (float)(Time.realtimeSinceStartupAsDouble - mezzo) * 1000));
            scrive = scrive.ContinueWith(_ =>
            {
                try { if (scaffale.Write(testo())) (salvata, errore) = (DateTime.Now, null); else errore = "questa partita viene da una versione più nuova del gioco"; }
                catch (Exception e) { errore = e.Message.TrimEnd('.'); }
            });
        }

        System.Threading.Tasks.Task scrive = System.Threading.Tasks.Task.CompletedTask;
        /// <summary>Quando è stata scritta l'ultima volta, e perché non ci si è riusciti.</summary>
        public DateTime? salvata { get; private set; }
        public string errore { get; private set; }
        /// <summary>I millisecondi spesi a preparare ogni salvataggio, prima la copia della partita e poi il testo.</summary>
        internal readonly System.Collections.Generic.List<(float copia, float testo)> costo = new System.Collections.Generic.List<(float, float)>();
        /// <summary>Aspetta che l'ultimo salvataggio sia sul disco, e dice se è andato bene.</summary>
        public bool Scritta() { scrive.Wait(5000); return scrive.IsCompleted && errore == null; }

        double lasciata;
        void OnApplicationPause(bool via)
        {
            if (gioco == null) return;
            if (giro != null) { giro.Uscito(); return; }
            if (Banco.isola != null) return;
            if (via) { Salva(); Scritta(); lasciata = Adesso(); return; }
            if (lasciata <= 0) return;
            var secondi = (Adesso() - lasciata) / 1000;
            lasciata = 0;
            if (secondi > 30) Assente(secondi);
        }

        /// <summary>Recupera il tempo passato a gioco chiuso, e lo racconta se è stato abbastanza lungo.</summary>
        void Assente(double secondi)
        {
            var via = gioco.Absent(secondi);
            if (via.seconds < 120 && !via.battle || gioco.ambush != null) return;
            sessione.lontano = (via, gioco.OwnPorts.Sum(p => p.chest));
            // Chi stava combattendo guarda prima dov'è: il gioco riparte dopo un conto alla rovescia.
            if (via.battle) ferma = true;
        }

        public void Applica() { scelte.Applica(this); if (giro == null) scelte.Salva(); }

        public bool CeUnAltra => scaffale.Shelved != null;
        /// <summary>Mette da parte la partita in corso e ne comincia una nuova, o riprende quella messa da parte.</summary>
        public void CambiaPartita(bool nuova)
        {
            Salva();
            Scritta();
            scaffale.Swap(nuova);
            if (nuova) Sessione.DimenticaIgnorate();
            Riavvia();
        }

        /// <summary>Passa a una copia della partita, su cui il debug può fare di tutto. Quella vera resta salvata com'è adesso.</summary>
        public void ApriCopia()
        {
            if (Banco.inProva) return;
            Salva();
            new Shelf(cartella + DiProva).Save(gioco.Save(), Adesso());
            Banco.inProva = true;
            Riavvia();
        }
        /// <summary>Ricomincia la copia di prova in un mondo nuovo, con le missioni già fatte. La partita vera non si tocca: qui lo scaffale è quello della copia.</summary>
        public void RicominciaCopia()
        {
            if (!Banco.inProva || Banco.isola != null) return;
            Scritta();
            new Shelf(cartella + DiProva).Save(gioco.Afresh(Worlds.Pick(UnityEngine.Random.Range(1, int.MaxValue))), Adesso());
            Riavvia();
        }
        /// <summary>Comincia una prova di velocità: la partita si salva e resta ferma dov'è.</summary>
        public void ApriGiro(Voyage.Plan prova) { Salva(); Giro.chiesto = prova; Riavvia(); }
        public void LasciaGiro() => Riavvia();
        /// <summary>Lascia la copia e riprende la partita vera. Se il gioco si chiude, alla riapertura c'è sempre quella vera.</summary>
        public void LasciaCopia()
        {
            if (!Banco.inProva) return;
            Banco.inProva = false;
            Riavvia();
        }

        /// <summary>Apre un'isola di prova su una partita a parte, che non si salva mai.</summary>
        public void ApriIsola(Recipe r, Pt? guarda = null)
        {
            if (Banco.isola == null) Salva();
            Banco.isola = r.Copy();
            Banco.guarda = guarda;
            Riavvia();
        }
        public void LasciaIsola()
        {
            Collaudo.ultimo?.Ferma();
            Banco.isola = null;
            Riavvia();
        }

        /// <summary>Quando è ripartita la scena, in millisecondi: il tempo che ci mette a caricarsi non è un'assenza.</summary>
        static double ripartito;
        void Riavvia()
        {
            ripartito = Adesso();
            cambia = true;
            Scritta(); // la scena nuova legge da qui
            var scena = UnityEngine.SceneManagement.SceneManager.GetActiveScene().name;
            Destroy(gameObject);
            UnityEngine.SceneManagement.SceneManager.LoadScene(scena);
            UnityEngine.SceneManagement.SceneManager.sceneLoaded += Riparti;
        }
        bool cambia;
        static void Riparti(UnityEngine.SceneManagement.Scene s, UnityEngine.SceneManagement.LoadSceneMode m) { UnityEngine.SceneManagement.SceneManager.sceneLoaded -= Riparti; Avvia(); }
        void OnDestroy() { effetti?.Libera(); acqua?.Libera(); }
        void OnApplicationQuit() { if (gioco != null) { Salva(); Scritta(); } }
    }
}
