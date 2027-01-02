using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// Chi abita le isole e tutto ciò che usa: persone, carretti, campi, fucine e miniera. Le regole di Townsfolk decidono
    /// dove sta ognuno e cosa fa; qui si sceglie il modello di Blender e lo si disegna. Si muovono solo i porti vicini.
    /// </summary>
    public sealed class Gente
    {
        /// <summary>Fin dove si muove la gente, in metri dal centro di ciò che si guarda, e fin dove ha senso disegnarla.</summary>
        const double Raggio = 110;
        public const float CampoMassimo = 230;
        /// <summary>Millesimi di secondo da spendere in un fotogramma per rimettersi in pari.</summary>
        public float pazienza = .003f;

        sealed class Paese { public Townsfolk gente; public Owner padrone; public int opere; public bool pronto; }
        sealed class Terra { public Isola isola; public Crowd folla = new Crowd(); public Paese[] paesi; public List<Wagon> carretti; public Owner[] bandiere; public Alive viva; }

        readonly Catalogo catalogo;
        readonly Dictionary<Isola, Terra> terre = new Dictionary<Isola, Terra>();
        readonly Dictionary<Good, Modello> merci = new Dictionary<Good, Modello>();
        /// <summary>Le luci che si muovono: la lanterna di chi gira di notte.</summary>
        public readonly List<(Vector3 posto, float area)> luci = new List<(Vector3, float)>();
        /// <summary>Quante persone si vedono adesso.</summary>
        public int Visibili { get; private set; }
        /// <summary>Mostra anche chi si muove lontano? Con la qualità bassa meno gente.</summary>
        public double raggio = Raggio;
        double tempo;

        public Gente(Catalogo catalogo)
        {
            this.catalogo = catalogo;
            foreach (Good g in Enum.GetValues(typeof(Good))) merci[g] = catalogo.Cerca("merci/" + Merce(g));
        }

        static string Merce(Good g)
        {
            switch (g)
            {
                case Good.Food: case Good.Cotton: return "cesto";
                case Good.Water: return "botte_acqua";
                case Good.Rum: return "botte";
                case Good.Cane: return "canne";
                case Good.Wood: return "legname";
                case Good.Iron: return "mucchio";
                case Good.Grain: return "covone";
                case Good.Flour: return "farina";
                case Good.Biscuit: return "gallette";
                case Good.Plank: return "assi";
                case Good.Ingot: return "lingotti";
                case Good.Cannon: return "cannone";
                case Good.Ration: return "razioni";
                case Good.Cloth: return "tela";
                case Good.Nugget: return "sassi_oro";
                case Good.Bullion: return "lingotti_oro";
                case Good.Jewel: return "forziere";
                case Good.Ball: case Good.Scrap: return "palla";
                case Good.Bound: return "catena_tiro";
                default: return "rare";
            }
        }

        static int Opere(Port p) { var n = p.shipyard ? 1 : 0; foreach (var l in p.levels) n = n * 5 + l; return n; }

        /// <summary>Muove e disegna. `notte` da 0 a 1 decide chi accende la lanterna.</summary>
        public void Avanza(float dt, Arrg.Regole.Game gioco, Vista vista, Mari mari, Folla folla, Plane[] piani, float notte)
        {
            luci.Clear();
            Visibili = 0;
            // Un'isola di prova vive tutta e sempre, anche quando la si guarda da lontano.
            var prova = Banco.isola != null;
            if (prova) Sorveglia(dt, gioco, mari);
            else tempo += dt;
            if (vista.Campo > CampoMassimo || vista.Mappa > .6f) return;
            var fine = Time.realtimeSinceStartup + pazienza;
            var qui = vista.Centro;
            foreach (var via in mari.tolte) terre.Remove(via);
            mari.tolte.Clear();
            foreach (var mare in mari.mari)
            {
                var buio = Seas.NightIn(gioco.world.time, mare.costa.sea.Rule);
                foreach (var isola in mare.isole)
                {
                    if (M.Distance(isola.isola.center, qui) > isola.isola.radius + raggio) continue;
                    if (!terre.TryGetValue(isola, out var t)) terre[isola] = t = new Terra { isola = isola, paesi = new Paese[isola.terra.quarters.Count] };
                    var bandiere = isola.terra.quarters.Select(q => q.port.owner).ToArray();
                    if (t.carretti == null || !t.bandiere.SequenceEqual(bandiere))
                    {
                        if (t.carretti != null) foreach (var c in t.carretti) c.Leave();
                        t.carretti = Wagon.Of(isola.terra, t.folla);
                        t.bandiere = bandiere;
                    }
                    if (t.viva != null) Mezzo(t);
                    Ante(t, folla, piani, buio, dt);
                    var vivo = false;
                    for (var i = 0; i < t.paesi.Length; i++)
                    {
                        var q = isola.terra.quarters[i];
                        if (Math.Min(M.Distance(q.port.dock, qui), M.Distance(q.site, qui)) > raggio || !gioco.vision.Knows(q.port.dock)) continue;
                        vivo = true;
                        var p = t.paesi[i];
                        if (p == null || p.padrone != q.port.owner || p.opere != Opere(q.port))
                        {
                            // Un paese per fotogramma: farlo costa qualche millesimo.
                            if (Time.realtimeSinceStartup > fine) continue;
                            p?.gente.Leave();
                            t.paesi[i] = p = new Paese { gente = new Townsfolk(q, isola.terra, t.folla), padrone = q.port.owner, opere = Opere(q.port) };
                        }
                        p.pronto = prova || p.gente.Update(tempo, dt, Ora(gioco, q.port, buio), () => Time.realtimeSinceStartup < fine);
                        for (var k = 0; k < p.gente.crops.Count; k++) isola.Cresce(i, k, p.gente.crops[k]);
                        if (p.pronto) Paesani(p.gente, folla, piani, notte);
                    }
                    if (vivo) foreach (var c in t.carretti) { if (!prova) c.Update(tempo, dt, buio, t.carretti, Monsters.UntilNight(tempo)); Carretto(c, isola.terra, folla, piani); }
                    if (t.viva != null) Rimetti(t);
                }
            }
        }

        // --- L'isola di prova ---

        /// <summary>Chi segna i difetti mentre si guarda, e quanto manca alla prossima occhiata.</summary>
        public Vigil Vigile { get; private set; }
        double avanzo, inizio = double.NaN;
        /// <summary>L'istante che si sta rivedendo, in secondi dall'inizio. Null se l'isola vive normalmente.</summary>
        public double? Rivista { get; private set; }
        public bool Cerca => rifatta != null;
        /// <summary>A che punto è il ritorno al momento di un difetto, da 0 a 1.</summary>
        public float Quanto => quanto;
        volatile float quanto;
        System.Threading.Tasks.Task<Alive> rifatta;
        double arriva;
        (Terra terra, Vigil vigile, double ora) dopo;

        /// <summary>Rifà l'isola dal suo codice fino a poco prima di un istante, in sottofondo: la stessa isola vive sempre la stessa vita, quindi si rivede proprio quella scena.</summary>
        public void Rivivi(Recipe r, double secondi)
        {
            arriva = Math.Max(0, secondi - 3);
            var passi = (int)Math.Round(arriva / Vigil.Beat);
            quanto = 0;
            rifatta = System.Threading.Tasks.Task.Run(() =>
            {
                var viva = new Alive(Collaudo.Terra(r));
                while (viva.steps < passi) { viva.Step(viva.Night); quanto = viva.steps / (float)passi; }
                return viva;
            });
        }

        Terra Nuova(Isola isola, Alive viva) => new Terra
        {
            isola = isola, viva = viva, folla = viva.crowd, carretti = viva.wagons, bandiere = isola.terra.quarters.Select(q => q.port.owner).ToArray(),
            paesi = isola.terra.quarters.Select((q, i) => new Paese { gente = viva.folks[i], padrone = q.port.owner, opere = Opere(q.port), pronto = true }).ToArray(),
        };

        /// <summary>Torna alla vita che si stava guardando prima di rivedere un difetto.</summary>
        public void Lascia(Arrg.Regole.Game gioco)
        {
            rifatta = null;
            if (Rivista == null) return;
            Rivista = null;
            terre[dopo.terra.isola] = dopo.terra;
            Vigile = dopo.vigile;
            gioco.world.time = dopo.ora;
            avanzo = 0;
        }

        /// <summary>Fa vivere l'isola a passi interi, gli stessi della prova in serie, così si vedono gli stessi difetti. Tra un passo e l'altro si disegna a metà strada.</summary>
        void Sorveglia(float dt, Arrg.Regole.Game gioco, Mari mari)
        {
            Mari.Mare mare = null;
            Isola isola = null;
            foreach (var m in mari.mari) foreach (var i in m.isole) if (i.isola.id == 1) (mare, isola) = (m, i);
            if (isola == null) return;
            if (!terre.TryGetValue(isola, out var t))
            {
                terre[isola] = t = Nuova(isola, new Alive(isola.terra));
                Vigile = new Vigil(isola.terra, t.viva.folks, t.carretti);
                inizio = gioco.world.time - dt;
            }
            if (rifatta != null && rifatta.IsCompleted)
            {
                if (rifatta.Status == System.Threading.Tasks.TaskStatus.RanToCompletion)
                {
                    if (Rivista == null) dopo = (t, Vigile, gioco.world.time);
                    terre[isola] = t = Nuova(isola, rifatta.Result);
                    Vigile = new Vigil(isola.terra, t.viva.folks, t.carretti) { dark = Monsters.DarkFor(t.viva.Seconds + Inspector.Morning) };
                    Rivista = arriva + 3;
                    gioco.world.time = inizio + t.viva.Seconds;
                    avanzo = 0; dt = 0;
                }
                else Debug.LogException(rifatta.Exception);
                rifatta = null;
            }
            avanzo += dt;
            while (avanzo >= Vigil.Beat - 1e-9)
            {
                avanzo = Math.Max(0, avanzo - Vigil.Beat);
                var buio = Seas.NightIn(gioco.world.time - avanzo, mare.costa.sea.Rule);
                prima.Clear();
                foreach (var f in t.viva.folks) foreach (var p in f.people) prima[p] = (p.x, p.y, p.z, p.heading, p.phase, p.beat, p.hidden);
                t.viva.Step(buio);
                Vigile.Look(buio);
            }
            tempo = t.viva.Seconds + avanzo;
        }

        readonly Dictionary<Person, (double x, double y, double z, double heading, double phase, double beat, bool hidden)> prima = new Dictionary<Person, (double, double, double, double, double, double, bool)>();
        readonly List<(Person p, double x, double y, double z, double heading, double phase, double beat)> vere = new List<(Person, double, double, double, double, double, double)>();

        /// <summary>Mette tutti a metà strada tra gli ultimi due passi, solo per disegnarli.</summary>
        void Mezzo(Terra t)
        {
            vere.Clear();
            var k = Math.Min(1, avanzo / Vigil.Beat);
            foreach (var w in t.carretti) w.Shown = k;
            foreach (var f in t.viva.folks)
                foreach (var p in f.people)
                {
                    if (!prima.TryGetValue(p, out var a) || a.hidden || p.hidden || M.Hypot(p.x - a.x, p.z - a.z) > 1) continue;
                    vere.Add((p, p.x, p.y, p.z, p.heading, p.phase, p.beat));
                    (p.x, p.y, p.z) = (a.x + (p.x - a.x) * k, a.y + (p.y - a.y) * k, a.z + (p.z - a.z) * k);
                    p.heading = a.heading + Math.Atan2(Math.Sin(p.heading - a.heading), Math.Cos(p.heading - a.heading)) * k;
                    p.phase = a.phase + (p.phase - a.phase) * k;
                    // Un gesto che ricomincia da capo non torna indietro.
                    if (p.beat >= a.beat && p.beat - a.beat < 1) p.beat = a.beat + (p.beat - a.beat) * k;
                }
        }
        void Rimetti(Terra t)
        {
            foreach (var (p, x, y, z, heading, phase, beat) in vere) (p.x, p.y, p.z, p.heading, p.phase, p.beat) = (x, y, z, heading, phase, beat);
            foreach (var w in t.carretti) w.Shown = 1;
        }

        static Hour Ora(Arrg.Regole.Game gioco, Port p, bool buio)
        {
            // I porti nemici si danno da fare sempre: le loro scorte non si vedono.
            bool Rifornito(Output o) => o != null && (p.owner == Owner.Enemy || Production.MissingFor(p, o) is null || Production.MissingFor(p, o) == p.makes?.good);
            var ferma = gioco.world.ships.Exists(s => s.speed < .3 && M.Distance(s.At, p.dock) < 14);
            return new Hour { rest = buio, left = buio ? 0 : Monsters.UntilNight(gioco.world.time), work = !buio && Rifornito(Production.OutputOf(p)), step = !buio && p.Level(WorksId.Step) > 0 && Rifornito(Production.StepOf(p)), ship = ferma };
        }

        // --- Persone ---

        /// <summary>Il modello giusto per ciò che sta facendo, e a che punto è il movimento.</summary>
        static (string nome, double momento) Aspetto(Person p, bool nemici, int quale, bool lanterna)
        {
            switch (p.gesture)
            {
                case Gesture.Pick: return ("minatore", p.beat);
                case Gesture.Axe: return ("boscaiolo", p.beat);
                case Gesture.Hammer: return ("fabbro", p.beat);
                case Gesture.Scythe: return ("mietitore", p.beat);
                case Gesture.Cut: return ("tagliacanna", p.beat);
                case Gesture.Saw: return ("segatore", p.beat);
                case Gesture.Broom: return ("spazzina", p.beat);
                case Gesture.Ladle: return ("fonditore", p.beat);
                case Gesture.Can: return ("annaffiatrice", p.beat);
                case Gesture.Push: return ("carrellante", p.phase);
                case Gesture.Rod: return ("pescatore", p.beat);
                case Gesture.Gather: return ("raccoglitrice", p.beat);
                case Gesture.Lift: case Gesture.Drop: if (!p.woman && !p.Child) return ("facchino", p.beat); break;
                case Gesture.Fill: if (!p.load.Any && !p.Child) return (p.woman ? "raccoglitrice" : "facchino", p.beat); break;
                case Gesture.Talk: if (!p.load.Any && !p.Child) return (p.woman ? "comare" : "chiacchierone", p.beat); break;
                case Gesture.Wait:
                    if (p.load.Any || p.Child || p.woman || lanterna) break;
                    return (!nemici ? "attesa" : quale % 7 == 3 ? "capitano" : "pirata", p.beat);
            }
            switch (p.load.hold)
            {
                case Hold.Head: return (p.woman ? "portatrice" : "cassa", p.phase);
                // Il sacco e il giogo li hanno solo i modelli degli uomini: una donna che li prendesse cambierebbe persona.
                case Hold.Shoulder: return (p.woman ? "portatrice" : "sacco", p.phase);
                case Hold.Yoke: return (p.woman ? "portatrice" : "giogo", p.phase);
                case Hold.Arms: return ("cassa", p.phase);
            }
            return (p.Child ? "bambino" : lanterna ? "lanternaio" : p.woman ? "donna" : "lavoratore", p.phase);
        }

        static bool Fuori(Plane[] piani, Vector3 dove, float r)
        {
            for (var i = 0; i < 4; i++) if (piani[i].GetDistanceToPoint(dove) < -r) return true;
            return false;
        }

        void Paesani(Townsfolk t, Folla folla, Plane[] piani, float notte)
        {
            var nemici = t.quarter.port.owner == Owner.Enemy;
            for (var i = 0; i < t.people.Count; i++)
            {
                var p = t.people[i];
                if (p.hidden) continue;
                var dove = Posto.Di(p.x, p.y, p.z);
                if (Fuori(piani, dove, 3)) continue;
                var lanterna = !p.Child && !p.load.Any && (p.trade == Trade.Watch || notte > .45f && !p.woman);
                var (nome, momento) = Aspetto(p, nemici, i, lanterna);
                var m = catalogo.Cerca("persone/" + nome);
                if (m == null) continue;
                Visibili++;
                var mat = Matrix4x4.TRS(dove, Posto.Giro(p.heading), Vector3.one * (float)p.size);
                folla.Anima(m, mat, (float)p.size, (float)(momento - Math.Floor(momento)));
                if (nome == "lanternaio" && m.luci.Length > 0) luci.Add((mat.MultiplyPoint3x4(m.LuceA((float)momento)), .35f));
            }
            Cose(t, folla, piani);
        }

        /// <summary>Per le prove: i tratti che persone e carri hanno ancora davanti.</summary>
        public void Percorsi(Isola isola, Action<Pt, Pt> tratto)
        {
            if (!terre.TryGetValue(isola, out var t)) return;
            void Fila(IEnumerable<Pt> punti) { Pt? prima = null; foreach (var p in punti) { if (prima is Pt a) tratto(a, p); prima = p; } }
            foreach (var p in t.paesi) if (p != null && p.pronto) foreach (var chi in p.gente.people) if (!chi.hidden) Fila(chi.Way);
            if (t.carretti != null) foreach (var c in t.carretti) Fila(c.Way);
        }

        /// <summary>I prossimi metri di chi cammina: come intende scansare chi ha davanti.</summary>
        public void Prossimi(Isola isola, Action<Pt, Pt> tratto)
        {
            if (!terre.TryGetValue(isola, out var t)) return;
            foreach (var p in t.paesi)
                if (p != null && p.pronto)
                    foreach (var chi in p.gente.people) { Pt? prima = null; foreach (var q in chi.Short) { if (prima is Pt a) tratto(a, q); prima = q; } }
        }

        /// <summary>Quanto è lontano il paesano più vicino.</summary>
        public double Vicino(Pt qui) => terre.Values.SelectMany(t => t.paesi).Where(t => t != null && t.pronto).SelectMany(t => t.gente.people).Where(p => !p.hidden).Select(p => M.Distance(new Pt(p.x, p.z), qui)).DefaultIfEmpty(99).Min();

        /// <summary>Dove c'è adesso chi ha quel modello, per le foto di prova.</summary>
        public Pt? Trova(string nome, float notte)
        {
            foreach (var t in terre.Values)
                foreach (var p in t.paesi)
                    if (p != null && p.pronto)
                        for (var i = 0; i < p.gente.people.Count; i++)
                        {
                            var chi = p.gente.people[i];
                            if (!chi.hidden && Aspetto(chi, p.padrone == Owner.Enemy, i, !chi.Child && !chi.load.Any && (chi.trade == Trade.Watch || notte > .45f && !chi.woman)).nome == nome) return chi.At;
                        }
            return null;
        }
        public Pt? TrovaCarretto() { foreach (var t in terre.Values) foreach (var c in t.carretti) return c.Spot(1); return null; }

        // --- Ciò che usano ---

        void Metti(Folla folla, Modello m, Pt p, double y, double yaw, float scala = 1)
        {
            if (m != null) folla.Aggiungi(m, Matrix4x4.TRS(Posto.Di(p, y), Posto.Giro(yaw), Vector3.one * scala), scala);
        }

        void Cose(Townsfolk t, Folla folla, Plane[] piani)
        {
            var terra = t.land;
            var q = t.quarter;
            if (!Fuori(piani, Posto.Di(q.site, terra.Ground(q.site)), 24))
            {
                if (t.cart != null) Carrello(t, folla);
                foreach (var b in t.benches)
                    if (b.smith.gesture != Gesture.Hammer) Metti(folla, catalogo.Cerca("attrezzi/incudine"), b.spot, terra.Ground(b.spot), b.yaw);
                foreach (var s in t.sheaves) Metti(folla, merci[t.quarter.port.makes?.good ?? Good.Grain], s.at, terra.Ground(s.at), s.yaw, 1.15f);
            }
            foreach (var h in t.houses)
                if (h.stand is Pt stand && !Fuori(piani, Posto.Di(h.pot, h.y), 2) && !t.people.Exists(p => p.gesture == Gesture.Can && M.Distance(p.At, stand) < 1))
                    Metti(folla, catalogo.Cerca("attrezzi/fiori"), h.pot, terra.Ground(h.pot), h.potYaw);
            if (t.forge != null && !Fuori(piani, Posto.Di(t.forge.spot, terra.Ground(t.forge.spot)), 9))
                for (var i = 0; i < t.forge.pile; i++)
                {
                    // Quattro per strato, un cassetto accanto all'altro.
                    var p = t.forge.Place(Forge.Pile.x + (i % 2 - .5) * .5, Forge.Pile.z + (i / 2 % 2 - .5) * .36);
                    Metti(folla, merci[Good.Ingot], p, terra.Ground(p) + i / Forge.Layer * .17, t.forge.yaw);
                }
        }

        void Carrello(Townsfolk t, Folla folla)
        {
            var (c, q) = (t.cart, t.quarter);
            var oro = q.port.makes?.good == Good.Nugget;
            Pt Di(double x, double z) => Land.Facing(q.site, q.yaw, x, z);
            if (c.pusher == null)
            {
                // Si rovescia di lato, verso il mucchio, e torna su.
                var piega = c.tipping < 0 ? 0 : (Noise.Smooth(.12, .4, c.tipping) - Noise.Smooth(.68, .95, c.tipping)) * 1.05;
                var p = Di(0, c.z);
                var m = catalogo.Cerca(oro ? "merci/carrello_oro" : "merci/carrello_ferro");
                if (m != null) folla.Aggiungi(m, Matrix4x4.TRS(Posto.Di(p, t.land.Ground(p) + Minecart.Climb(c.z) + .06), Posto.Giro(q.yaw, 0, piega), Vector3.one));
            }
            // Il mucchio a terra cresce e cala con i carichi.
            for (var i = 0; i < Math.Min(3, (c.heap + 2) / 3); i++)
            {
                var grande = Math.Min(1, (c.heap - i * 3) / 3.0) * .5 + 1.1;
                var p = Di(Minecart.Spill.x + (i - 1) * .34, Minecart.Spill.z + (i % 2) * .26);
                Metti(folla, merci[oro ? Good.Nugget : Good.Iron], p, t.land.Ground(p) - .02, i * 1.9, (float)grande);
            }
        }

        // --- Le porte dei magazzini ---

        /// <summary>Quanto sono aperte le ante dei carri e quelle della gente, da 0 a 1.</summary>
        readonly Dictionary<Depot, (float carri, float gente)> ante = new Dictionary<Depot, (float, float)>();
        /// <summary>I cardini, in metri dal centro del magazzino, e da che parte gira ogni anta aprendosi verso l'interno.</summary>
        static readonly (string nome, float x, bool carri, float gira)[] Cardini = { ("anta1", 1.67f, true, -90), ("anta2", 4.65f, true, 90), ("anta3", -4.65f, false, -90), ("anta4", -.95f, false, 90) };

        void Ante(Terra t, Folla folla, Plane[] piani, bool buio, float dt)
        {
            foreach (var q in t.isola.terra.quarters)
            {
                var d = q.depot;
                if (d == null || !d.wide || t.isola.terra.quarters.Find(o => o.depot == d) != q) continue;
                var y = t.isola.terra.Ground(d.spot);
                var coda = t.folla.At(d);
                if (!ante.TryGetValue(d, out var a)) a = (coda.open ? 1 : 0, buio ? 0 : 1);
                a.carri = Mathf.MoveTowards(a.carri, coda.open ? 1 : 0, dt / (float)Wagon.Swing);
                // La sera, quando dentro non c'è più nessuno, si chiude anche la porta della gente.
                a.gente = Mathf.MoveTowards(a.gente, !buio || coda.busy.Count > 0 ? 1 : 0, dt / (float)Wagon.Swing);
                ante[d] = a;
                if (Fuori(piani, Posto.Di(d.spot, y), 8)) continue;
                var casa = Matrix4x4.TRS(Posto.Di(d.spot, y), Posto.Giro(d.yaw), Vector3.one);
                foreach (var (nome, x, carri, gira) in Cardini)
                {
                    var m = catalogo.Cerca("edifici/" + nome);
                    if (m != null) folla.Aggiungi(m, casa * Matrix4x4.TRS(new Vector3(-x, .27f, 3.51f), Quaternion.Euler(0, Mathf.SmoothStep(0, 1, carri ? a.carri : a.gente) * gira, 0), Vector3.one));
                }
            }
        }

        // --- Carretti ---

        static readonly (float x, float z)[] Cassone = { (-.27f, -.62f), (.27f, -.62f), (-.27f, .02f), (.27f, .02f), (0, .6f) };

        void Carretto(Wagon w, Land terra, Folla folla, Plane[] piani)
        {
            // Di notte sta chiuso in magazzino.
            if (w.Hidden) return;
            Pt testa = w.Spot(0), asse = w.Spot(Wagon.Shaft * w.size);
            double y0 = terra.Ground(testa) + w.Lift(testa), y1 = terra.Ground(asse) + w.Lift(asse);
            if (Fuori(piani, Posto.Di(asse, y1), 6)) return;
            var verso = Math.Atan2(testa.x - asse.x, testa.z - asse.z);
            var pende = -Math.Atan2(y0 - y1, Math.Max(M.Distance(testa, asse), .1));
            var naso = w.Spot(-.8);
            var bestia = catalogo.Cerca(w.horse ? "natura/cavallo" + (1 + (w.seed & 1)) : "natura/asino1");
            // Un giro di zampe ogni metro e mezzo circa; ferma, la bestia tiene la posa in piedi.
            var passo = w.walked / ((w.horse ? 1.75 : 1.3) * w.size);
            if (bestia != null) folla.Anima(bestia, Matrix4x4.TRS(Posto.Di(testa, y0), Posto.Giro(Math.Atan2(naso.x - asse.x, naso.z - asse.z), pende), Vector3.one), 1, w.gait < .08 ? -1 : (float)(passo - Math.Floor(passo)));
            var carro = Matrix4x4.TRS(Posto.Di(asse, y1), Posto.Giro(verso, pende), Vector3.one * (float)w.size);
            var m = catalogo.Cerca("merci/carretto");
            if (m != null) folla.Aggiungi(m, carro);
            void Carico(Good quale, int quanti, bool dalFondo)
            {
                var merce = merci[quale];
                if (merce == null) return;
                for (var n = 0; n < quanti; n++)
                {
                    var i = dalFondo ? Wagon.Most - 1 - n : n;
                    // Ciò che è lungo si mette per il lungo.
                    var lungo = quale == Good.Plank || quale == Good.Cannon || quale == Good.Wood;
                    var steso = quale == Good.Cane || lungo;
                    var (x, z) = steso ? ((i % 3 - 1) * .32f, -.1f) : Cassone[i];
                    var alto = .8f + (steso && i > 2 ? .26f : 0);
                    folla.Aggiungi(merce, carro * Matrix4x4.TRS(new Vector3(-x, alto, z), Quaternion.Euler(0, lungo ? 90 : 0, 0), Vector3.one));
                }
            }
            Carico(w.load, w.count, w.flip);
            if (w.fresh > 0) Carico(w.Next, w.fresh, !w.flip);
            if (!w.Manned) return;
            // Chi guida sta a cassetta; alla fermata scende, va dietro, carica e scarica.
            var cassetta = catalogo.Cerca("persone/carrettiere");
            if (w.heaving == 0 && !w.Down && m != null && m.carrettiere.Length > 0 && cassetta != null)
            {
                Visibili++;
                var g = (float)w.size;
                folla.Anima(cassetta, carro * Matrix4x4.TRS(m.carrettiere[0], Quaternion.identity, Vector3.one / g), 1, (float)(tempo / 4 + w.seed * .37 - Math.Floor(tempo / 4 + w.seed * .37)));
                // Le redini partono dai suoi piedi, che salgono e scendono con il carretto, e arrivano al collare, che sta fermo: si tendono in mezzo.
                var redini = catalogo.Cerca(w.horse ? "merci/redini_cavallo1" : "merci/redini_asino1");
                if (redini != null)
                {
                    float da = redini.misura.min.z, a = redini.misura.max.z, sale = m.carrettiere[0].y * (g - 1), avanti = m.carrettiere[0].z * (g - 1);
                    var tira = Matrix4x4.identity;
                    (tira.m22, tira.m23) = ((a - da - avanti) / (a - da), avanti + da * avanti / (a - da));
                    (tira.m12, tira.m13) = (-sale / (a - da), sale + da * sale / (a - da));
                    folla.Aggiungi(redini, Matrix4x4.TRS(Posto.Di(asse, y1), Posto.Giro(verso, pende), Vector3.one) * tira);
                }
                return;
            }
            var dietro = w.Spot(Wagon.Behind * w.size);
            var guarda = w.Spot((Wagon.Behind - .6) * w.size);
            var solleva = w.heaving != 0;
            var uomo = catalogo.Cerca(solleva ? "persone/facchino" : w.gait < .08 ? "persone/attesa" : "persone/lavoratore");
            if (uomo == null) return;
            Visibili++;
            var momento = solleva ? (w.heaving > 0 ? 0 : .5) + w.heave / Wagon.Heave * .5 : w.gait < .08 ? tempo / 2.4 : w.walked / 1.152;
            folla.Anima(uomo, Matrix4x4.TRS(Posto.Di(dietro, terra.Ground(dietro) + w.Lift(dietro)), Posto.Giro(Math.Atan2(guarda.x - dietro.x, guarda.z - dietro.z)), Vector3.one), 1, (float)(momento - Math.Floor(momento)));
        }
    }
}
