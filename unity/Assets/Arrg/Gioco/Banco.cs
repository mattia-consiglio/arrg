using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Arrg.Gioco
{
    /// <summary>Le linee che si accendono sopra un'isola di prova.</summary>
    [Flags] public enum Linee { Strade = 1, Sentieri = 2, Ingombri = 4, Ingressi = 8, Percorsi = 16, Difetti = 32, Scansi = 64 }

    /// <summary>Il banco di prova: ciò che il debug tiene acceso. Ciò che cambia la partita vale solo sulla copia.</summary>
    public sealed class Banco
    {
        /// <summary>Si sta giocando su una copia: resta vero anche ricaricando la scena, non chiudendo il gioco.</summary>
        public static bool inProva;

        /// <summary>L'isola di prova aperta, se ce n'è una, e il punto da guardare appena nasce.</summary>
        public static Recipe isola;
        public static Pt? guarda;
        public static string avviso;
        /// <summary>Quella chiesta all'avvio si apre una volta sola.</summary>
        internal static bool chiesta;
        const Linee Regola = Linee.Strade | Linee.Sentieri | Linee.Ingressi | Linee.Difetti;
        /// <summary>Ciò che si sceglie guardando le isole resta passando dall'una all'altra e anche riaprendo il gioco.</summary>
        [Serializable] public sealed class Ricordo { public Linee linee = Regola; public float velocita = 1; public int quante = 200, quali; public bool gente = true, comeQuesta; }
        static readonly string Dove = Opzioni.DiProva ? "isole-prova" : "isole";
        static Ricordo ricordo;
        public static Ricordo Ricorda
        {
            get
            {
                if (ricordo != null) return ricordo;
                ricordo = new Ricordo();
                try { JsonUtility.FromJsonOverwrite(PlayerPrefs.GetString(Dove, "{}"), ricordo); } catch (ArgumentException) { }
                return ricordo;
            }
        }
        public static void Salva() => PlayerPrefs.SetString(Dove, JsonUtility.ToJson(Ricorda));
        public Linee linee { get => Ricorda.linee; set { Ricorda.linee = value; Salva(); } }
        /// <summary>I difetti dell'isola di prova, appena la ricerca finisce, e quello scelto nell'elenco.</summary>
        public System.Collections.Generic.List<Flaw> difetti;
        public Pt? scelto;

        /// <summary>Quanto corre il gioco: 0 fermo, 1 normale.</summary>
        public float velocita { get => isola != null ? Ricorda.velocita > 0 ? Ricorda.velocita : 1 : sua; set { if (isola == null) sua = value; else { Ricorda.velocita = value; Salva(); } } }
        float sua = 1;
        /// <summary>Quanto corre davvero: un difetto si rivede a velocità normale, o passerebbe in un attimo.</summary>
        bool rivede;
        public float Corre => isola != null && rivede ? Mathf.Min(1, velocita) : velocita;
        /// <summary>Il tempo dell'isola di prova è in pausa. La velocità scelta resta quella, e la prossima isola riparte da sola.</summary>
        public bool fermo;
        /// <summary>
        /// Mentre va la serie l'isola aperta sta ferma e si disegna di rado: il computer lavora per la serie. Alla fine riprende da dov'era.
        /// Se intanto si apre un'altra isola, o si preme Riprendi, quella va come al solito.
        /// </summary>
        bool sospesa;
        int ritmoDiPrima;
        public void Sospendi()
        {
            if (sospesa || isola == null || fermo || Opzioni.Ha("insieme")) return;
            fermo = sospesa = true;
            ritmoDiPrima = Application.targetFrameRate;
        }
        void Sospesa()
        {
            if (!sospesa) return;
            if (isola != null && fermo && Collaudo.ultimo is { Finito: false })
            {
                Application.targetFrameRate = 60;
                UnityEngine.Rendering.OnDemandRendering.renderFrameInterval = 3;
                return;
            }
            sospesa = fermo = false;
            UnityEngine.Rendering.OnDemandRendering.renderFrameInterval = 1;
            Application.targetFrameRate = ritmoDiPrima;
        }
        public bool Sospeso => sospesa;
        float passo;
        /// <summary>In pausa, avanti di un istante.</summary>
        public void Passo() => passo = .1f;
        /// <summary>Quanto tempo di gioco passa in questo fotogramma.</summary>
        public float Passa(float dt)
        {
            if (isola == null || !fermo) return dt * Corre;
            var p = passo;
            passo = 0;
            return p;
        }
        /// <summary>Quanto corre il giorno rispetto al resto.</summary>
        public float giorno = 1;
        /// <summary>Mostra le forme usate per gli urti.</summary>
        public bool forme;
        /// <summary>Il prossimo tocco sul mare sposta lì la nave.</summary>
        public bool salto;
        /// <summary>Pulsanti rapidi sullo schermo.</summary>
        public bool rapidi = true;
        /// <summary>Livello delle navi e dei mostri da chiamare.</summary>
        public int livello = 5;

        readonly Shake scossa = new Shake();
        public Action scosso;

        public void Avanza(Partita partita, float dt)
        {
            rivede = partita.gente.Rivista != null;
            Sospesa();
            if (inProva && giorno > 1) partita.gioco.world.time += (isola != null && fermo ? 0 : dt * Corre) * (giorno - 1);
            if (!Application.isMobilePlatform) return;
            var sente = Accelerometer.current;
            if (sente == null) return;
            if (!sente.enabled) { InputSystem.EnableDevice(sente); sente.samplingFrequency = 60; return; }
            var a = sente.acceleration.ReadValue();
            if (scossa.Feel(a.x, a.y, a.z, Time.unscaledDeltaTime)) { scosso?.Invoke(); }
        }

        public void Salta(Partita partita, Pt dove)
        {
            salto = false;
            partita.gioco.Teleport(dove);
            partita.vista.mappa = false;
            partita.vista.centro = partita.gioco.Player?.At ?? dove;
            partita.vista.Torna();
        }

        public static readonly Vector4 Strada = new Vector4(1, .62f, .05f, .8f), Sentiero = new Vector4(.9f, .88f, .7f, .5f), Porta = new Vector4(.1f, .85f, .2f, .95f), Percorso = new Vector4(.05f, .55f, 1, .85f), Scanso = new Vector4(.75f, .12f, 1, .95f), Difetto = new Vector4(1, .05f, .03f, .95f);

        static readonly int Nascosti = Shader.PropertyToID("_Nascosti"), NascostiQuanti = Shader.PropertyToID("_NascostiQuanti");
        readonly Vector4[] nascosti = new Vector4[8];
        readonly List<Prop> copre = new List<Prop>();
        Pt? scoperto;
        float girata;
        /// <summary>Ciò che sta tra chi guarda e il difetto scelto non si disegna: ne restano l'ombra e la pianta a terra, così si vede che cosa succede dietro.</summary>
        public void Scopri(Partita partita, Segni segni)
        {
            Isola qui = null;
            if (Banco.isola != null && (linee & Linee.Difetti) != 0 && scelto != null && partita.vista.Campo < 120) foreach (var m in partita.mari.mari) foreach (var i in m.isole) if (i.isola.id == 1) qui = i;
            if (qui == null) { if (scoperto != null) { scoperto = null; copre.Clear(); Shader.SetGlobalInteger(NascostiQuanti, 0); } return; }
            var terra = qui.terra;
            var verso = -partita.vista.camera.transform.forward;
            var gira = verso.x * 7 + verso.y * 3 + verso.z;
            if (scoperto is not Pt prima || M.Distance(prima, scelto.Value) > .01 || Mathf.Abs(gira - girata) > .01f)
            {
                (scoperto, girata) = (scelto, gira);
                copre.Clear();
                var punto = Posto.Di(scelto.Value, terra.Ground(scelto.Value) + .9);
                foreach (var p in terra.props.Concat(terra.crags.Values))
                {
                    if (p.small || M.Distance(p.At, scelto.Value) > 45 || copre.Count == nascosti.Length) continue;
                    var modello = partita.mari.Forma(p.kind == PropKind.House ? Arrg.Regole.Isole.Land.HouseModel(p.At, p.port?.owner ?? Owner.Player) : p.model);
                    if (modello == null) continue;
                    // Il raggio, visto dal modello: se ne incontra la scatola, lo copre.
                    var via = Matrix4x4.TRS(Posto.Di(p.x, p.y, p.z), Posto.Giro(p.yaw), Vector3.one * (float)p.scale).inverse;
                    var scatola = modello.misura; scatola.Expand(1.2f);
                    if (scatola.IntersectRay(new Ray(via.MultiplyPoint3x4(punto), via.MultiplyVector(verso)))) copre.Add(p);
                }
                for (var k = 0; k < copre.Count; k++) { var o = Posto.Di(copre[k].x, 0, copre[k].z); nascosti[k] = new Vector4(o.x, o.z); }
                Shader.SetGlobalVectorArray(Nascosti, nascosti);
                Shader.SetGlobalInteger(NascostiQuanti, copre.Count);
            }
            foreach (var p in copre)
                foreach (var (i, j) in Obstacles.Spread(p))
                {
                    var c = new Pt(i * Obstacles.Cell, j * Obstacles.Cell);
                    segni.Palla(Posto.Di(c, terra.Ground(c) + .15), .1f, Cosa);
                }
        }

        /// <summary>Strade, sentieri, ingressi, percorsi e difetti dell'isola di prova.</summary>
        public void Linee_(Partita partita, Segni segni)
        {
            Isola isola = null;
            foreach (var m in partita.mari.mari) foreach (var i in m.isole) if (i.isola.id == 1) isola = i;
            if (isola == null) return;
            var terra = isola.terra;
            var campo = partita.vista.Campo;
            var fine = Mathf.Max(.09f, campo / 900);
            float Y(Pt p) => Mathf.Max(0, (float)terra.Ground(p));
            void Tratto(Pt a, Pt b, float largo, Vector4 colore, float su)
            {
                // Spezzato a passi corti, così segue il terreno.
                var n = Mathf.Max(1, Mathf.CeilToInt((float)M.Distance(a, b) / 1.5f));
                for (var k = 0; k < n; k++)
                {
                    Pt p = new Pt(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n), q = new Pt(a.x + (b.x - a.x) * (k + 1) / n, a.z + (b.z - a.z) * (k + 1) / n);
                    segni.Riga(Posto.Di(p, Y(p) + su), Posto.Di(q, Y(q) + su), largo, colore);
                }
            }
            if ((linee & Linee.Sentieri) != 0) foreach (var (a, b, largo) in terra.Paths) Tratto(a, b, Mathf.Max(fine * 2, (float)largo * .5f), Sentiero, .12f);
            if ((linee & Linee.Strade) != 0) foreach (var s in terra.roads) for (var i = 1; i < s.path.Count; i++) Tratto(s.path[i - 1], s.path[i], fine * 3, Strada, .3f);
            if ((linee & Linee.Ingressi) != 0)
                foreach (var q in terra.quarters)
                    foreach (var c in terra.Homes(q))
                    {
                        var p = Arrg.Regole.Isole.Land.DoorOf(c, q.port.owner, 1.3);
                        var male = difetti != null && difetti.Exists(d => d.kind == Flaw.Kind.Door && M.Distance(d.at, p) < .5);
                        segni.Disco(p, Mathf.Max(.45f, campo / 160), male ? Difetto : Porta, Y(p) + .25f);
                    }
            if ((linee & Linee.Percorsi) != 0) partita.gente.Percorsi(isola, (a, b) => Tratto(a, b, fine * 1.6f, Percorso, .42f));
            if ((linee & Linee.Scansi) != 0) partita.gente.Prossimi(isola, (a, b) => Tratto(a, b, fine * 2.4f, Scanso, .5f));
            if ((linee & Linee.Ingombri) != 0 && campo < 90) partita.mari.Ostacoli(partita.vista.centro, Mathf.Min(30, campo * .8f), (p, y) => segni.Palla(Posto.Di(p, y + .15), .12f, Cosa));
            if ((linee & Linee.Difetti) != 0 && difetti != null)
                foreach (var d in difetti)
                {
                    var tinta = Tinta(d);
                    var qui = scelto is Pt x && M.Distance(x, d.at) < .1;
                    segni.Cerchio(d.at, Mathf.Max(5.5f, campo / 30) * (qui ? 1.25f + Mathf.Sin(Time.unscaledTime * 5) * .15f : 1), tinta, Y(d.at) + (qui ? 1.2f : .8f));
                    // Dei mezzi difetti ce ne sono tanti: l'asta si alza solo su quello che si guarda.
                    if (d.half && !qui) continue;
                    // Un'asta sopra ai tetti: il cerchio da solo resterebbe nascosto dagli edifici.
                    var cima = Y(d.at) + 11 + campo * .04f;
                    segni.Riga(Posto.Di(d.at, Y(d.at)), Posto.Di(d.at, cima), fine * (qui ? 5 : 3), tinta);
                    segni.Palla(Posto.Di(d.at, cima), Mathf.Max(.8f, campo / 90) * (qui ? 1.5f : 1), tinta);
                }
        }

        static readonly Vector4 Nave = new Vector4(1, .85f, .1f, .95f), Terra = new Vector4(1, .15f, .1f, .8f), Forma = new Vector4(1, .1f, .9f, .9f);
        public static readonly Vector4 Cosa = Forma;
        /// <summary>Rosso se è grave, arancione se è medio, giallo se è lieve.</summary>
        public static Vector4 Tinta(Flaw d) => Inspector.Grade(d) switch { 2 => Difetto, 1 => new Vector4(1, .32f, .02f, .9f), _ => new Vector4(1, .75f, .05f, .8f) };
        /// <summary>La stessa tinta per i pulsanti.</summary>
        public static Color Vernice(Flaw d) { var t = Tinta(d); return new Color(Mathf.LinearToGammaSpace(t.x), Mathf.LinearToGammaSpace(t.y), Mathf.LinearToGammaSpace(t.z)); }
        /// <summary>I difetti veri, senza i mezzi.</summary>
        public int Veri => difetti?.Count(d => !d.half) ?? 0;
        /// <summary>I cerchi che le regole usano per gli urti: navi in giallo, terra in rosso. A terra, in viola, ciò che la gente aggira.</summary>
        public void Forme(Partita partita, Segni segni)
        {
            var vista = partita.vista;
            var campo = vista.Campo;
            foreach (var n in partita.gioco.world.ships) if (vista.Inquadra(n.At)) segni.Cerchio(n.At, (float)Data.RadiusOf(n), Nave, .4f);
            foreach (var i in partita.gioco.world.islands)
            {
                if (M.Distance(i.center, vista.Centro) > i.radius + campo * 1.5) continue;
                foreach (var c in i.land) segni.Cerchio(new Pt(c.x, c.z), (float)c.r, Terra, .5f);
            }
            if (campo > 60) return;
            partita.mari.Ostacoli(vista.centro, Mathf.Min(24, campo * .8f), (p, y) => segni.Palla(Posto.Di(p, y + .15), .12f, Cosa));
        }
    }
}
