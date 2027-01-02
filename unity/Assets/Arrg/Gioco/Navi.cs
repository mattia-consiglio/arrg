using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using Arrg.Regole;
using UnityEngine;
using EventType = Arrg.Regole.EventType;

namespace Arrg.Gioco
{
    /// <summary>Navi, mostri, torri, barili e colpi: li mette al loro posto e li fa ondeggiare.</summary>
    public sealed class Navi
    {
        /// <summary>Come sta muovendosi una nave adesso.</summary>
        public sealed class Moto
        {
            public float colpo, slancio, piega, prua, fase, rotta, bracciata, sotto, avanti, volge, secondi = -1, sparo = -9, scarica, spruzzo, visibile = 1;
            public bool guardia;
            public Matrix4x4 dove = Matrix4x4.identity;
            public float scala = 1;
        }
        sealed class Affonda { public Ship nave; public Vector3 posto; public Quaternion giro; public float eta, scala; }

        static readonly string[] Mostri = { "granchio", "squalo", "polpo", "medusa", "pescatrice", "serpente", "kraken" };
        static readonly Dictionary<string, string> Gruppi = new Dictionary<string, string>();

        readonly Arrg.Regole.Game gioco;
        readonly Catalogo catalogo;
        readonly Dictionary<int, Moto> moti = new Dictionary<int, Moto>();
        readonly List<Affonda> affondano = new List<Affonda>();
        readonly ConditionalWeakTable<Shot, object> bocche = new ConditionalWeakTable<Shot, object>();
        /// <summary>I livelli di nave che Blender ha già fatto, per ogni tipo.</summary>
        readonly Dictionary<Category, (int livello, Modello modello)[]> scafi = new Dictionary<Category, (int, Modello)[]>();
        readonly Modello fortino, barile, lanterna;
        const float CimaBarile = .5f;
        static readonly Vector4 Fiammella = Forte(Posto.Lineare(0xffb54a), 14);
        static Vector4 Forte(Vector4 c, float quanto) => new Vector4(c.x * quanto, c.y * quanto, c.z * quanto, 1);
        readonly Effetti effetti;
        float ora;

        public Navi(Arrg.Regole.Game gioco, Catalogo catalogo, Effetti effetti)
        {
            this.gioco = gioco;
            this.catalogo = catalogo;
            this.effetti = effetti;
            foreach (var (tipo, nome) in new[] { (Category.Flagship, "flagship"), (Category.Cargo, "cargo"), (Category.Bomb, "bomb"), (Category.Ward, "ward"), (Category.Boss, "boss") })
                scafi[tipo] = Enumerable.Range(1, 12).Select(l => (l, catalogo.Cerca($"navi/{nome}{l}"))).Where(s => s.Item2 != null).ToArray();
            fortino = catalogo.Cerca("edifici/fortino1");
            barile = catalogo.Cerca("mare/barile1");
            lanterna = catalogo.Cerca("attrezzi/lanterna");
        }

        /// <summary>La telecamera libera non entra negli scafi: arrivando di lato si ferma fuori dal fasciame, scendendo dall'alto si ferma sopra la murata.</summary>
        public Vector3 Fuori(Vector3 da, Vector3 a)
        {
            foreach (var nave in gioco.world.ships)
            {
                if (nave.IsBeast || nave.category == Category.Tower || !moti.TryGetValue(nave.id, out var m) || m.visibile < .1f) continue;
                var modello = Scafo(nave).modello;
                if (modello == null || modello.scafo.y <= modello.scafo.x) continue;
                if ((a - (Vector3)m.dove.GetColumn(3)).sqrMagnitude > 1600) continue;
                var torna = m.dove.inverse;
                Vector3 p = torna.MultiplyPoint3x4(a), era = torna.MultiplyPoint3x4(da);
                float aria = .5f / m.scala, murata = modello.ponte + 1.1f / m.scala;
                float poppa = modello.scafo.x - aria, prua = modello.scafo.y + aria;
                var largo = modello.Fianco(Mathf.InverseLerp(modello.scafo.x, modello.scafo.y, p.z)) + aria;
                if (p.y >= murata || p.z <= poppa || p.z >= prua || Mathf.Abs(p.x) >= largo) continue;
                if (era.y >= murata - .02f) p.y = murata;
                else
                {
                    float lato = largo - Mathf.Abs(p.x), dietro = p.z - poppa, davanti = prua - p.z;
                    if (lato <= dietro && lato <= davanti) p.x = p.x < 0 ? -largo : largo;
                    else p.z = dietro < davanti ? poppa : prua;
                }
                a = m.dove.MultiplyPoint3x4(p);
            }
            return a;
        }
        public Moto Di(int id) => moti.TryGetValue(id, out var m) ? m : null;

        /// <summary>Il modello più vicino a quel livello, e quanto ingrandirlo perché la nave sia lunga giusta.</summary>
        public (Modello modello, float scala) Scafo(Ship nave)
        {
            if (nave.category == Category.Tower) return (fortino, 1);
            if (nave.IsBeast) return (catalogo.Cerca("mostri/" + Mostri[nave.category - Category.Crab] + "1"), (float)(Data.ShipLength(nave.level) / Data.ShipLength(1)));
            var lunga = Data.ShipLength(nave.level);
            var (livello, modello) = scafi[nave.category].OrderBy(s => Math.Abs(Data.ShipLength(s.livello) - lunga)).First();
            return (modello, (float)(lunga / Data.ShipLength(livello)));
        }

        static Colori C(int vele, int fascia, int bandiera) => new Colori { vele = Posto.Lineare(vele), fascia = Posto.Lineare(fascia), bandiera = Posto.Lineare(bandiera) };
        static readonly Dictionary<Category, Colori> Mie = new Dictionary<Category, Colori>
        {
            [Category.Flagship] = C(0xf4ead2, 0xc8452f, 0x1c1d22), [Category.Cargo] = C(0xcfe6c4, 0x3f8f6b, 0x2f7d4a), [Category.Bomb] = C(0xf4ead2, 0x3a3c44, 0x2f7d4a), [Category.Ward] = C(0xf4ead2, 0x2f5fa8, 0x2f7d4a),
        };
        static readonly Dictionary<Category, Colori> Loro = new Dictionary<Category, Colori>
        {
            [Category.Flagship] = C(0xb7473c, 0xe2c48b, 0xe8dcc0), [Category.Cargo] = C(0xd8b26a, 0x4d7f5c, 0xe8dcc0), [Category.Bomb] = C(0x55586a, 0xd06a2c, 0xe8dcc0), [Category.Ward] = C(0x4b78a8, 0xe2c48b, 0xe8dcc0),
        };
        static readonly Colori Ammiraglio = C(0x26242c, 0xd9a63f, 0xa3262f);
        /// <summary>Di chi è una nave si capisce dai colori: marina, bucanieri, mie, nemiche.</summary>
        public static Colori ColoriDi(Ship nave)
        {
            if (nave.category == Category.Boss) return Ammiraglio;
            if (nave.faction == Faction.Navy) return C(0xe8eef4, nave.category == Category.Bomb ? 0x46505e : nave.category == Category.Ward ? 0xd9a63f : 0x2f5fa8, 0x2f5fa8);
            if (nave.faction == Faction.Bucs) return C(0x8a3a5a, nave.category == Category.Bomb ? 0xd06a2c : nave.category == Category.Ward ? 0x4d7f5c : 0xe2c48b, 0x1c1d22);
            if (nave.category == Category.Tower) return nave.owner == Owner.Player ? Mie[Category.Flagship] : Loro[Category.Flagship];
            var suoi = (nave.owner == Owner.Player ? Mie : Loro)[nave.category];
            suoi.spettro = nave.risen > 0;
            return suoi;
        }

        /// <summary>I colori di una nave in questo momento: trasparente nello Scatto fantasma, da invisibile, o se è risorta dal fondo.</summary>
        Colori Tinte(Ship nave)
        {
            var suoi = ColoriDi(nave);
            suoi.spettro |= gioco.Ghostly(nave) || gioco.Hidden && nave.id == gioco.world.playerId;
            return suoi;
        }

        public void Disegna(float dt, Vista vista, Folla folla, Segni segni, Acqua acqua, Cielo cielo)
        {
            ora += dt;
            acqua.Comincia(ora);
            var sulMare = 1 - vista.Mappa;
            var vivi = new HashSet<int>();
            var mappa = vista.ScalaNavi;
            foreach (var nave in gioco.world.ships)
            {
                vivi.Add(nave.id);
                var vede = gioco.Sees(nave);
                if (!vede && !(nave.category == Category.Tower && gioco.vision.Knows(nave.At))) continue;
                if (!moti.TryGetValue(nave.id, out var m)) moti[nave.id] = m = new Moto { fase = nave.id * 1.7f, rotta = (float)nave.heading };
                var (modello, scala) = Scafo(nave);
                if (modello == null) continue;
                scala *= mappa;
                m.scala = scala;
                var chiaro = nave.owner == Owner.Player ? 1 : Mathf.Max(.12f, (float)gioco.vision.Clarity(nave.At));
                m.visibile += (chiaro - m.visibile) * Posto.Passo(dt, 5);
                if (nave.category == Category.Tower)
                {
                    m.dove = Matrix4x4.TRS(Posto.Di(nave.At), Posto.Giro(gioco.world.PortBy(nave.guards)?.dockHeading ?? 0), Vector3.one * scala);
                    folla.Aggiungi(modello, m.dove, scala, Tinte(nave));
                    continue;
                }
                m.slancio += (-m.colpo * 60 - m.slancio * 5) * Mathf.Min(dt, .05f);
                m.colpo += m.slancio * Mathf.Min(dt, .05f);
                var svolta = dt > 0 ? Mathf.Sin((float)nave.heading - m.rotta) / dt : 0;
                m.rotta = (float)nave.heading;
                var (lungo, largo) = Ingombro(nave, modello, scala);
                // Un mostro che attacca si sposta dal suo punto e smuove molta più acqua: la schiuma sta attorno al corpo.
                if (nave.IsBeast)
                {
                    var lotta = m.secondi > 0;
                    double gira = nave.heading + m.volge;
                    var (lunga, mezza, dietro) = Pelo(nave, scala, lungo, largo, lotta);
                    acqua.Scafo(new Pt(nave.x + Math.Sin(gira) * (m.avanti - dietro), nave.z + Math.Cos(gira) * (m.avanti - dietro)), gira, lunga, mezza, Mathf.Max((float)nave.speed / 8, lotta ? .32f : .2f), m.fase % 20 - 100, m.visibile * sulMare);
                }
                else acqua.Scafo(nave.At, nave.heading, lungo, largo, (float)nave.speed / 8, m.fase % 20, m.visibile * sulMare, Mathf.Max(0, (float)nave.speed));
                acqua.Segui(nave.id, nave.At, nave.heading, Mathf.Max(0, (float)nave.speed), lungo, largo, m.visibile);
                var vicino = vista.Mappa < .5f && vista.Inquadra(nave.At);
                if (nave.IsBeast) { Nuota(nave, modello, m, scala, dt, svolta, folla, acqua, cielo, vicino); continue; }
                m.piega += (Mathf.Clamp(svolta * (float)nave.speed * .022f, -.11f, .11f) - m.piega) * Posto.Passo(dt, 2.5f);
                m.prua += (Mathf.Min(1, (float)nave.speed / 9) * .045f - m.prua) * Posto.Passo(dt, 2.5f);
                var onda = ora * 1.3f + m.fase;
                m.dove = Matrix4x4.TRS(Posto.Di(nave.At, Mathf.Sin(onda) * .13f), Posto.Giro(nave.heading, Mathf.Sin(onda * .8f) * .035f - m.prua, Mathf.Sin(onda * .9f + 1) * .045f + m.colpo + m.piega), Vector3.one * scala);
                folla.Aggiungi(modello, m.dove, scala, Tinte(nave));
                if (!vicino) continue;
                if (vista.Campo < Gente.CampoMassimo) Equipaggio(nave, modello, m, scala, folla);
                Rovina(nave, modello, m, scala, dt, cielo);
                if (nave.category == Category.Cargo && nave.owner == Owner.Player && vista.Mappa < .5f && gioco.study.Level("nebbia") > 0 && vista.Inquadra(nave.At)) effetti.Foschia(nave.At, nave.heading, lungo, largo, dt);
                if (!acqua.Ricca) Prua(nave, m, lungo, largo * 2, dt); // con il mare ricco gli spruzzi li fa la scheda grafica
                Lanterne(nave, modello, m, cielo);
            }
            Guaste(dt, vista, folla, acqua, cielo, vivi);
            foreach (var id in moti.Keys.Where(id => !vivi.Contains(id)).ToList()) moti.Remove(id);
            Barili(vista, folla, segni, acqua, cielo);
            Colpi(segni, dt, vista.Mappa < .5f, vista.Campo);
            DisegnaAcidi();
            Affondano(dt, folla, acqua, cielo, vista.Mappa < .5f);
        }

        /// <summary>Le navi da riparare: ferme al porto, piegate su un fianco, con le vele sporche e un filo di fumo.</summary>
        void Guaste(float dt, Vista vista, Folla folla, Acqua acqua, Cielo cielo, HashSet<int> vivi)
        {
            foreach (var l in gioco.world.laid)
            {
                var nave = l.ship;
                vivi.Add(nave.id);
                if (!moti.TryGetValue(nave.id, out var m)) moti[nave.id] = m = new Moto { fase = nave.id * 1.7f, rotta = (float)nave.heading, visibile = 1 };
                var (modello, scala) = Scafo(nave);
                if (modello == null) continue;
                m.scala = scala *= vista.ScalaNavi;
                var (lungo, largo) = Ingombro(nave, modello, scala);
                acqua.Scafo(nave.At, nave.heading, lungo, largo, 0, m.fase % 20, 1 - vista.Mappa, 0);
                var onda = ora * .9f + m.fase;
                m.dove = Matrix4x4.TRS(Posto.Di(nave.At, Mathf.Sin(onda) * .08f - .15f), Posto.Giro(nave.heading, .05f + Mathf.Sin(onda * .8f) * .015f, .13f + Mathf.Sin(onda * .9f) * .02f), Vector3.one * scala);
                var colori = Tinte(nave);
                colori.vele = Posto.Lineare(0x6f6250);
                folla.Aggiungi(modello, m.dove, scala, colori);
                if (vista.Mappa > .5f || !vista.Inquadra(nave.At) || UnityEngine.Random.value >= dt * 2) continue;
                effetti.Fumiga(m.dove.MultiplyPoint3x4(new Vector3(0, modello.ponte + .3f, 0)), .8f, false);
            }
        }

        /// <summary>Chi si lancia contro la nave invece di restarle accanto.</summary>
        static bool Corre(Style s) => s == Style.Ram || s == Style.Bite;

        /// <summary>Quanto sta sott'acqua un mostro che nuota: dello squalo si vedono le pinne, il dorso e la testa. Per mordere viene su.</summary>
        public static float Sotto(Modello m) => Prova.TryGetValue(m.nome, out var prova) ? prova : m.nome == "mostri/squalo1" ? 1.7f : m.nome == "mostri/squalo_colpo" ? 3f : m.nome == "mostri/pescatrice1" ? 3.6f : m.nome.StartsWith("mostri/pescatrice") ? 5f : m.nome.StartsWith("mostri/granchio") ? 1.7f : m.nome.StartsWith("mostri/medusa") ? 1.8f : m.nome.StartsWith("mostri/polpo") ? 1.5f : m.nome.StartsWith("mostri/kraken") ? 3f : 0;
        static readonly Dictionary<string, float> Prova = Prove();
        static Dictionary<string, float> Prove()
        {
            var d = new Dictionary<string, float>();
            foreach (var v in (Opzioni.Testo("sotto") ?? "").Split(',')) if (v.Contains(":")) d["mostri/" + v.Split(':')[0]] = float.Parse(v.Split(':')[1], System.Globalization.CultureInfo.InvariantCulture);
            return d;
        }
        /// <summary>Quanto è lungo e largo un corpo a pelo d'acqua, e quanto sta indietro rispetto al suo punto. I tentacoli non contano.</summary>
        static (float lungo, float mezzo, float dietro) Pelo(Ship nave, float scala, float lungo, float largo, bool lotta) => nave.category == Category.Shark ? (scala * (lotta ? 11 : 15), scala * 1.9f, scala * (lotta ? 5 : 2.5f)) : nave.category == Category.Angler ? (scala * 14.5f, scala * 4.1f, scala * 1.2f) : nave.category == Category.Crab ? (scala * 8.4f, scala * 5f, 0) : nave.category == Category.Jelly ? (scala * 9.6f, scala * 4.8f, 0) : nave.category == Category.Octopus ? (scala * 17, scala * 5, scala * 3) : nave.category == Category.Kraken ? (scala * 15, scala * 7.2f, 0) : nave.category == Category.Serpent ? (scala * 24, scala * 3.2f, scala * 8) : (lungo * 1.15f, largo * 1.2f, 0);
        void Nuota(Ship nave, Modello modello, Moto m, float scala, float dt, float svolta, Folla folla, Acqua acqua, Cielo cielo, bool vicino)
        {
            var t = ora + m.fase;
            // Le bracciate si sommano un po' alla volta: più è veloce più sono fitte, senza mai saltare.
            m.bracciata += dt * (1.4f + (float)nave.speed * .45f) / 2 / Mathf.PI;
            m.piega += (Mathf.Clamp(svolta * .9f, -.5f, .5f) - m.piega) * Posto.Passo(dt, 2);
            var fase = nave.assault?.phase;
            var carica = fase == Phase.Charge;
            var scuote = fase == Phase.Hold ? Mathf.Sin(ora * 26) * .05f : 0;
            var attacco = catalogo.Cerca(modello.nome.Substring(0, modello.nome.Length - 1) + "_colpo");
            var preda = gioco.world.ShipBy(nave.targetId);
            var secondi = attacco == null || preda == null || preda.IsBeast ? -1 : Istante(nave, preda, attacco, m);
            // Di quanto spostarlo e girarlo perché il colpo cada proprio sulla fiancata, senza entrarci.
            float avanti = 0, volge = 0;
            if (secondi >= 0 && attacco.colpi.Length > 0)
            {
                var quale = Mathf.Clamp(nave.assault?.dealt ?? 0, 0, Mathf.Max(0, (nave.assault?.aims?.Count ?? 1) - 1));
                var mira = nave.assault != null && nave.assault.aims != null && nave.assault.aims.Count > quale && !carica ? nave.assault.aims[quale] : Assaults.Flank(preda, nave.At);
                var stile = Data.Of(nave.category).beast.style;
                if (stile != Style.Spit)
                {
                    var peso = carica ? Mathf.Clamp01(secondi / attacco.colpi[0].t) : fase == Phase.Recoil ? Mathf.Clamp01(1 - (float)nave.assault.age / .5f) : 1;
                    avanti = Mathf.Clamp((float)M.Distance(nave.At, mira) - attacco.colpi[0].posto.z * scala, -4 * scala, 4 * scala) * peso;
                    volge = Mathf.Clamp((float)M.AngleDelta(nave.heading, M.HeadingTo(nave.At, mira)), -.5f, .5f) * peso;
                }
            }
            m.avanti += (avanti - m.avanti) * Posto.Passo(dt, 7);
            m.volge += (volge - m.volge) * Posto.Passo(dt, 6);
            m.prua += ((secondi >= 0 ? 0 : fase == Phase.Aim ? -.09f : 0) - m.prua) * Posto.Passo(dt, 7);
            // Anche quando morde la pancia resta nell'acqua.
            m.sotto += (Sotto(secondi >= 0 ? attacco : modello) - m.sotto) * Posto.Passo(dt, 4);
            var calmo = secondi >= 0 ? .35f : 1;
            var rotta = nave.heading + m.volge + (carica ? 0 : Mathf.Sin(t * .7f) * .05f * calmo) + scuote;
            var qui = new Pt(nave.x + Math.Sin(rotta) * m.avanti, nave.z + Math.Cos(rotta) * m.avanti);
            m.dove = Matrix4x4.TRS(Posto.Di(qui, Mathf.Sin(t * 1.1f) * .35f * calmo - m.sotto * scala), Posto.Giro(rotta, Mathf.Sin(t * .8f) * .04f * calmo + m.prua + m.colpo, Mathf.Sin(t * .9f + 1) * .05f * calmo + scuote), Vector3.one * scala);
            if (secondi >= 0) folla.Anima(attacco, m.dove, scala, attacco.Momento(secondi)); else folla.Anima(modello, m.dove, scala, m.bracciata);
            if (vicino)
            {
                if (secondi >= 0) Colpisce(nave, preda, attacco, m, scala, dt, secondi, acqua);
                if (carica) foreach (var k in new[] { -1, 1 })
                {
                    float s = Mathf.Sin((float)rotta), c = Mathf.Cos((float)rotta), arriva = 5 * scala;
                    effetti.Prua((float)qui.x + s * arriva + c * k, (float)qui.z + c * arriva - s * k, c * k * 1.6f, -s * k * 1.6f, 1.2f);
                }
                Smuove(nave, m, scala, dt, secondi, rotta, qui);
                if (cielo.Buio > .3f) Brilla(nave, secondi >= 0 ? attacco : modello, m, scala, cielo);
            }
            m.secondi = secondi;
        }

        /// <summary>L'acqua che un corpo grosso smuove tutto attorno: un colpo quando si lancia, e spruzzi lungo i fianchi finché attacca.</summary>
        void Smuove(Ship nave, Moto m, float scala, float dt, float secondi, double rotta, Pt qui)
        {
            var attacca = secondi > 0;
            var mezzo = (float)Data.ShipLength(nave.level) * .5f;
            float s = Mathf.Sin((float)rotta), c = Mathf.Cos((float)rotta);
            if (attacca && m.secondi <= 0 && Corre(Data.Of(nave.category).beast.style))
                effetti.Schiaffo((float)qui.x + s * mezzo * .5f, (float)qui.z + c * mezzo * .5f, Mathf.Min(1.4f, .7f * scala));
            m.spruzzo -= dt;
            if (m.spruzzo > 0 || !attacca && nave.speed < 1.5) return;
            m.spruzzo = attacca ? .07f : .2f;
            var lato = UnityEngine.Random.value < .5f ? -1 : 1;
            float lungo = (UnityEngine.Random.value * 1.5f - .6f) * mezzo, largo = lato * mezzo * .28f * Mathf.Sqrt(Mathf.Max(.1f, 1 - lungo * lungo / (mezzo * mezzo)));
            effetti.Prua((float)qui.x + s * lungo + c * largo, (float)qui.z + c * lungo - s * largo, c * lato * .5f, -s * lato * .5f, attacca ? .7f : .35f);
        }

        /// <summary>A che secondo del suo attacco è un mostro. Negativo se nuota e basta, zero se aspetta in guardia accanto alla nave.</summary>
        float Istante(Ship nave, Ship preda, Modello attacco, Moto m)
        {
            var stile = Data.Of(nave.category).beast.style;
            var a = nave.assault;
            var arriva = attacco.colpi.Length > 0 ? attacco.colpi[0].t : .3f;
            if (Corre(stile))
            {
                if (a == null) return -1;
                if (a.phase == Phase.Charge)
                {
                    var manca = Mathf.Max(0, (float)Assaults.GapTo(nave, preda).gap) / Mathf.Max(3, (float)nave.speed);
                    return manca < arriva ? arriva - manca : -1;
                }
                if (a.phase == Phase.Hold) return arriva + (float)a.age;
                if (a.phase != Phase.Recoil) return -1;
                var dopo = arriva + (stile == Style.Bite ? .9f : 0) + (float)a.age;
                return dopo < attacco.secondi ? dopo : -1;
            }
            if (a != null && a.phase == Phase.Strike) { m.guardia = true; return (float)a.age; }
            // Tra un attacco e l'altro resta in guardia; se la nave si allontana torna a nuotare.
            var tiro = Data.StatsFor(nave).range;
            var via = M.Distance(nave.At, preda.At);
            m.guardia = nave.chasing && via < tiro * (m.guardia ? 1.35 : 1);
            return m.guardia ? 0 : -1;
        }

        /// <summary>Schiaffi sull'acqua, scariche e acido, al momento giusto dell'animazione.</summary>
        void Colpisce(Ship nave, Ship preda, Modello attacco, Moto m, float scala, float dt, float secondi, Acqua acqua)
        {
            var stile = Data.Of(nave.category).beast.style;
            if (secondi > m.secondi && m.secondi >= 0)
                foreach (var c in attacco.colpi)
                    if (c.acqua && c.t > m.secondi && c.t <= secondi)
                    {
                        var p = Posto.DaUnity(m.dove.MultiplyPoint3x4(c.posto));
                        effetti.Schiaffo((float)p.x, (float)p.z, Mathf.Min(1.6f, .8f * scala));
                    }
            if (nave.assault?.phase != Phase.Strike) return;
            var tempo = Assaults.TempoOf(stile);
            if (stile == Style.Shock && secondi > tempo.first - .5f && secondi < tempo.first + tempo.apart * 5)
            {
                // Prima solo qualche scintilla, poi una scarica per ogni colpo.
                var da = secondi - (float)tempo.first;
                var forza = da < 0 ? .25f : 1 - .7f * (da / (float)tempo.apart % 1);
                double s = Math.Sin(preda.heading), k = Math.Cos(preda.heading);
                m.scarica -= dt;
                if (m.scarica <= 0)
                {
                    m.scarica = .035f;
                    var cuore = m.dove.MultiplyPoint3x4(new Vector3(0, 1.6f, 0));
                    for (var i = 0; i < attacco.colpi.Length; i++)
                    {
                        var punta = m.dove.MultiplyPoint3x4(attacco.colpi[i].posto);
                        if (UnityEngine.Random.value < forza * .6f) effetti.Fulmine(Vector3.Lerp(cuore, punta, .35f), punta, forza * .8f);
                        if (UnityEngine.Random.value < forza)
                        {
                            var lungo = (UnityEngine.Random.value - .5f) * Data.ShipLength(preda.level) * .7;
                            var meta = Posto.Di(preda.x + s * lungo, 1.2f + UnityEngine.Random.value * (da < 0 ? .5f : 3), preda.z + k * lungo);
                            effetti.Fulmine(punta, meta, forza);
                            if (da >= 0 && UnityEngine.Random.value < .12f) { var p = Posto.DaUnity(meta); effetti.Scossa((float)p.x, meta.y, (float)p.z); }
                        }
                        if (UnityEngine.Random.value < forza * .5f) effetti.Fulmine(punta, m.dove.MultiplyPoint3x4(attacco.colpi[(i + 1) % attacco.colpi.Length].posto), forza * .7f);
                    }
                    effetti.LuceFulmine(m.dove.MultiplyPoint3x4(new Vector3(0, 2.5f, 5)), forza);
                }
            }
            if (stile == Style.Spit)
                for (var i = 0; i < attacco.colpi.Length; i++)
                {
                    var manca = attacco.colpi[i].t - secondi;
                    if (manca <= 0 || manca > .7f) continue;
                    // Prima ribolle piccola, poi si gonfia e trema finché non parte.
                    var pronta = 1 - manca / .7f;
                    // Si forma in gola, tra le mascelle, e viene spinta fuori solo alla fine.
                    var bocca = m.dove.MultiplyPoint3x4(attacco.colpi[i].posto + new Vector3(0, -.9f, -3.7f) * (1 - Mathf.Pow(pronta, 5)));
                    var grande = .72f * Mathf.Sqrt(scala) * (.12f + .88f * Mathf.Pow(pronta, 1.5f)) * (1 + .06f * Mathf.Sin(ora * 37) * pronta);
                    Palla(bocca, m.dove.rotation, grande);
                    if (pronta < .92f) effetti.Raccoglie(bocca, grande, dt);
                    break;
                }
        }

        /// <summary>Di notte chi fa luce da sé si vede da lontano: l'esca della rana, la campana della medusa.</summary>
        void Brilla(Ship nave, Modello modello, Moto m, float scala, Cielo cielo)
        {
            var esca = nave.category == Category.Angler;
            if (!esca && nave.category != Category.Jelly) return;
            var esce = cielo.Buio * m.visibile;
            if (esce < .01f) return;
            if (!esca) { var qui = Posto.DaUnity(m.dove.GetColumn(3)); cielo.meduse.Add(new Vector4((float)qui.x, (float)qui.z, 11 * scala, esce)); }
            var posto = esca && modello.luci.Length > 0 ? modello.luci.OrderByDescending(l => l.posto.y).First().posto : new Vector3(0, 2.2f, 0);
            cielo.vive.Add(new Viva { posto = m.dove.MultiplyPoint3x4(posto), colore = esca ? new Color(.45f, 1, .75f) : new Color(.31f, .67f, 1), forza = (2.6f + Mathf.Sin(ora * 3 + m.fase) * .4f) * esce, raggio = (esca ? 11 : 14) * scala });
        }

        // --- Navi rovinate, spruzzi e lanterne ---

        /// <summary>I focolai stanno sempre negli stessi punti della nave: quanto avanti, quanto di lato.</summary>
        static readonly (float lungo, float lato)[] Focolai = { (.06f, .35f), (-.26f, -.2f), (.27f, -.25f) };

        void Rovina(Ship nave, Modello modello, Moto m, float scala, float dt, Cielo cielo, bool affonda = false)
        {
            var parte = affonda ? 0 : (float)(nave.hp / Data.StatsFor(nave).maxHp);
            if (parte > .66f || m.visibile < .4f) return;
            var brucia = parte <= .33f;
            var lungo = (float)Data.ShipLength(nave.level);
            var grande = Mathf.Clamp(lungo / 14, .6f, 1.25f);
            float largo = modello.Fianco(.5f), ponte = modello.ponte;
            float vx = Mathf.Sin((float)nave.heading) * (float)nave.speed * .9f, vz = Mathf.Cos((float)nave.heading) * (float)nave.speed * .9f;
            for (var i = 0; i < (brucia ? Focolai.Length : 1); i++)
            {
                var (l, k) = Focolai[i];
                var p = m.dove.MultiplyPoint3x4(new Vector3(-k * largo * 2 * .8f, ponte + (l < -.16f ? largo * .9f : 0), l * lungo / scala));
                if (p.y < 0) continue;
                if (brucia && UnityEngine.Random.value < dt * 17) effetti.Fiamme(p, grande, vx, vz);
                if (UnityEngine.Random.value < dt * (brucia ? 3.4f : 2)) effetti.Fumiga(p + Vector3.up * ((brucia ? 1.1f : .2f) * grande), grande, brucia);
            }
            if (brucia) cielo.vive.Add(new Viva { posto = m.dove.MultiplyPoint3x4(new Vector3(0, ponte + 2.2f / scala, 0)), colore = new Color(1, .46f, .15f), forza = (3 + Mathf.Sin(ora * 9 + m.fase) * .4f + Mathf.Sin(ora * 23) * .25f) * (.35f + .65f * cielo.Buio), raggio = lungo * 1.1f });
        }

        /// <summary>Il timoniere alla ruota, i cannonieri accanto alle culatte e la vedetta sulla coffa, sempre a misura vera.</summary>
        void Equipaggio(Ship nave, Modello modello, Moto m, float scala, Folla folla)
        {
            void Uno(string chi, Vector4 p, double momento)
            {
                var uomo = catalogo.Cerca("persone/" + chi);
                if (uomo != null) folla.Anima(uomo, m.dove * Matrix4x4.TRS(p, Posto.Giro(p.w), Vector3.one / scala), 1, (float)(momento - Math.Floor(momento)));
            }
            foreach (var p in modello.timone) Uno("timoniere", p, (ora + m.fase) / 4);
            foreach (var p in modello.vedetta) Uno("vedetta", p, (ora + m.fase) / 6);
            // Il buttafuoco si abbassa a metà del movimento: lì parte il colpo. Senza nemici resta alzato.
            var gesto = Mathf.Clamp01((ora - m.sparo) / 1.2f) * .5f + .5f;
            if (nave.targetId != null && nave.reloadLeft < 1.2) gesto = Mathf.Max(0, .5f - (float)nave.reloadLeft / 2.4f);
            foreach (var p in modello.cannonieri) Uno("cannoniere", p, gesto);
        }

        void Prua(Ship nave, Moto m, float lungo, float largo, float dt)
        {
            m.spruzzo -= dt * (float)nave.speed;
            if (m.spruzzo > 0 || nave.speed < 3.6) return;
            // Quando la prua cade nell'onda ne alza di più.
            var cade = Mathf.Max(0, Mathf.Sin((ora * 1.3f + m.fase) * .8f + .6f));
            m.spruzzo = .75f - cade * .4f;
            var forza = Mathf.Min(1.8f, (float)nave.speed / 8 * (.6f + largo * .18f) * (.6f + cade));
            float s = Mathf.Sin((float)nave.heading), c = Mathf.Cos((float)nave.heading);
            foreach (var k in new[] { -1, 1 }) effetti.Prua((float)nave.x + s * lungo * .42f + c * k * largo * .5f, (float)nave.z + c * lungo * .42f - s * k * largo * .5f, c * k, -s * k, forza);
        }

        /// <summary>Le lanterne di bordo rischiarano il ponte e l'acqua attorno.</summary>
        void Lanterne(Ship nave, Modello modello, Moto m, Cielo cielo)
        {
            if (cielo.Buio < .3f || m.visibile < .4f) return;
            if (modello.luci.Length == 0) { cielo.vive.Add(new Viva { posto = m.dove.MultiplyPoint3x4(new Vector3(0, modello.ponte + 1.6f, modello.scafo.x * .7f)), colore = new Color(1, .62f, .28f), forza = 1.2f * cielo.Buio, raggio = 7 }); return; }
            var poppa = modello.luci.OrderByDescending(l => l.area).First();
            cielo.vive.Add(new Viva { posto = m.dove.MultiplyPoint3x4(poppa.posto + poppa.verso * .5f), colore = new Color(1, .62f, .28f), forza = 1.8f * cielo.Buio * m.visibile, raggio = 9 });
        }

        // --- Palle d'acido ---

        readonly List<Matrix4x4> acidi = new List<Matrix4x4>();
        Mesh sfera;
        /// <summary>Il grumo e le gocce che gli si staccano intorno: ognuna si allontana, rimpicciolisce e ricomincia. In volo restano indietro.</summary>
        void Palla(Vector3 dove, Quaternion verso, float grande, bool vola = false)
        {
            acidi.Add(Matrix4x4.TRS(dove, verso, Vector3.one * grande));
            for (var i = 0; i < 5; i++)
            {
                var giro = ora * (1.1f + i * .13f) + i * .37f;
                var (volta, via) = (Mathf.Floor(giro), giro - Mathf.Floor(giro));
                var lato = (volta * 2.4f + i * 1.9f) % (Mathf.PI * 2);
                var raggio = grande * (.7f + .6f * via);
                var scarto = new Vector3(Mathf.Cos(lato) * raggio, Mathf.Sin(lato) * raggio - (vola ? .5f * via * via : 0), vola ? -grande * 2.4f * via : 0);
                acidi.Add(Matrix4x4.TRS(dove + verso * scarto, verso, Vector3.one * (grande * (.14f + .05f * (i % 3)) * (1 - via * .8f))));
            }
        }

        /// <summary>Una sfera fitta quanto basta per le gobbe: quella di Unity ha troppo pochi punti.</summary>
        static Mesh Fitta()
        {
            const int n = 18;
            var (p, t) = (new List<Vector3>(), new List<int>());
            foreach (var su in new[] { Vector3.up, Vector3.down, Vector3.left, Vector3.right, Vector3.forward, Vector3.back })
            {
                var a = new Vector3(su.y, su.z, su.x);
                var b = Vector3.Cross(su, a);
                var da = p.Count;
                for (var y = 0; y <= n; y++) for (var x = 0; x <= n; x++) p.Add((su + a * (2f * x / n - 1) + b * (2f * y / n - 1)).normalized * .5f);
                for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { var i = da + y * (n + 1) + x; t.AddRange(new[] { i, i + 1, i + n + 2, i, i + n + 2, i + n + 1 }); }
            }
            var m = new Mesh { name = "grumo" };
            m.SetVertices(p);
            m.SetTriangles(t, 0);
            return m;
        }
        void DisegnaAcidi()
        {
            if (acidi.Count == 0) return;
            if (!sfera) sfera = Fitta();
            Graphics.RenderMeshInstanced(new RenderParams(catalogo.acido) { worldBounds = new UnityEngine.Bounds(acidi[0].GetPosition(), Vector3.one * 400) }, sfera, 0, acidi);
            acidi.Clear();
        }

        /// <summary>Quanto mare occupa: un mostro è tondo, una nave è lunga come il suo modello.</summary>
        static (float lungo, float largo) Ingombro(Ship nave, Modello modello, float scala)
        {
            if (!nave.IsBeast) return ((float)Data.ShipLength(nave.level), modello.Fianco(.5f) * scala);
            var r = (float)Data.StatsFor(nave).radius;
            return (r * 1.5f, r * .5f);
        }

        static readonly Vector4 Mio = Posto.Lineare(0xffd45e), Altrui = Posto.Lineare(0xfff6dc);
        /// <summary>I gruppi di barili di questo momento: li usano anche le scritte e i tocchi.</summary>
        public readonly List<Relitto> relitti = new List<Relitto>();

        void Barili(Vista vista, Folla folla, Segni segni, Acqua acqua, Cielo cielo)
        {
            if (barile == null) return;
            Relitto.Trova(gioco.world.barrels, relitti);
            foreach (var r in relitti)
            {
                if (!vista.Inquadra(r.dove) || !r.mio && (vista.Mappa > .5f || !gioco.vision.Sees(r.dove))) continue;
                // Un cerchio che respira sull'acqua: si nota con la coda dell'occhio, di giorno e di notte.
                var respiro = .5f + .5f * Mathf.Sin(ora * 2.6f + r.id);
                var tinta = r.mio ? Mio : Altrui;
                tinta.w = (r.mio ? .6f : .4f) + .3f * respiro;
                segni.Cerchio(r.dove, Mathf.Max(r.raggio, vista.SullaMappa(1 / 55f)) * (1 + .07f * respiro), tinta, .22f);
                if (vista.Mappa > .3f || cielo.Buio < .25f) continue;
                cielo.vive.Add(new Viva { posto = Posto.Di(r.dove, 3.4f), colore = new Color(1, .68f, .32f), forza = (2.4f + respiro * .4f) * cielo.Buio, raggio = r.raggio * 1.1f + 6 });
                // Il segno meno dice al mare che qui la luce viene dal plancton, non da una medusa.
                cielo.meduse.Add(new Vector4((float)r.dove.x, (float)r.dove.z, r.raggio * 1.25f + 5, -(.8f + .2f * respiro) * cielo.Buio));
            }
            foreach (var b in gioco.world.barrels)
            {
                if (vista.Mappa < .5f && !vista.Inquadra(b.At)) continue;
                // Negli ultimi secondi il barile va lentamente a fondo.
                var giu = Mathf.Max(0, 1 - (float)b.life / 8) * 1.8f;
                var scala = Mathf.Max(1.7f, Mathf.Min(6, vista.SullaMappa(1 / 75f)));
                var posa = Matrix4x4.TRS(Posto.Di(b.At, Mathf.Sin(ora * 2 + b.id) * .12f - giu * scala), Posto.Giro(b.id, Mathf.Sin(ora * 1.4f + b.id) * .2f), Vector3.one * scala);
                folla.Aggiungi(barile, posa, scala);
                // Col buio ogni barile ha la sua lanterna accesa.
                if (cielo.Buio > .25f && vista.Mappa < .3f && lanterna != null)
                {
                    folla.Aggiungi(lanterna, posa * Matrix4x4.Translate(new Vector3(0, CimaBarile, 0)), scala);
                    segni.Palla(posa.MultiplyPoint3x4(new Vector3(0, CimaBarile + .16f, 0)), .17f * scala, Fiammella);
                }
                acqua.Scafo(b.At, 0, 1.2f * scala, .6f * scala, 0, b.id % 20, (1 - giu / 1.8f) * (1 - vista.Mappa));
            }
        }

        // --- Colpi ---

        static readonly Vector4 Ferro = Posto.Lineare(0x1b1c20), Veleno = Posto.Lineare(0xa4e04a);

        void Colpi(Segni segni, float dt, bool vicino, float campo)
        {
            // Da lontano le palle si ingrandiscono per vederle, da vicino tornano quasi vere.
            var palla = Mathf.Lerp(.16f, .5f, Mathf.InverseLerp(12, 50, campo));
            foreach (var colpo in gioco.world.shots)
            {
                if (colpo.delay > 0) continue;
                var t = Mathf.Min(1, (float)(colpo.time / colpo.flight));
                var da = bocche.TryGetValue(colpo, out var b) ? (Vector3)b : Posto.Di(colpo.start, 1.4);
                var a = Posto.Di(colpo.end);
                var veleno = colpo.look == HitLook.Venom;
                var y = da.y * (1 - t) + Mathf.Sin(t * Mathf.PI) * (veleno ? (float)colpo.flight * .7f : 1.5f + (float)colpo.flight * 3.2f) + .4f * t;
                var qui = new Vector3(Mathf.Lerp(da.x, a.x, t), y, Mathf.Lerp(da.z, a.z, t));
                if (!veleno) { segni.Palla(qui, palla, Ferro); if (vicino) effetti.Scia(qui, dt); continue; }
                if (!vicino) { segni.Palla(qui, 1.4f, Veleno); continue; }
                var chi = gioco.world.ShipBy(colpo.fromId);
                var grande = .72f * Mathf.Sqrt((float)(Data.ShipLength(chi?.level ?? 8) / Data.ShipLength(1)));
                Palla(qui, Quaternion.LookRotation(new Vector3(a.x - da.x, 0, a.z - da.z) + Vector3.forward * 1e-4f), grande, true);
                effetti.Cola(qui, grande, dt);
            }
        }

        /// <summary>Quanto pesa un colpo solo nella sua bordata: con venti cannoni ognuno scuote meno che con cinque.</summary>
        static float Peso(Ship nave) => nave == null ? 1 : Mathf.Min(1, 6f / Mathf.Max(1, Data.StatsFor(nave).cannons));

        public void Succede(GameEvent e, Vista vista)
        {
            if (e.type == EventType.Fire)
            {
                var nave = gioco.world.ShipBy(e.shipId);
                if (nave == null || !moti.TryGetValue(nave.id, out var m) || e.shot == null) return;
                double dx = e.shot.end.x - e.shot.start.x, dz = e.shot.end.z - e.shot.start.z, lungo = Math.Max(.001, M.Hypot(dx, dz));
                (dx, dz) = (dx / lungo, dz / lungo);
                var lato = dx * Math.Cos(nave.heading) - dz * Math.Sin(nave.heading) > 0 ? 1 : -1;
                var bocca = Posto.Di(e.shot.start, 1.4);
                if (nave.category == Category.Tower) bocca = Posto.Di(nave.x + dx * 3.9, 4.14, nave.z + dz * 3.9);
                else if (!nave.IsBeast)
                {
                    // La palla parte dal fianco vero, dovunque stia mentre la nave ondeggia.
                    var (modello, _) = Scafo(nave);
                    // I cannoni stanno da un sesto della nave, verso poppa, a quattro quinti.
                    var lungoNave = .17f + .64f * ((float)e.shot.along + 1) / 2;
                    var qui = new Vector3(-lato * (modello.Fianco(lungoNave) + .3f), Mathf.Max(.8f, modello.ponte * .62f), Mathf.Lerp(modello.scafo.x, modello.scafo.y, lungoNave));
                    // Dove il modello dice dov'è ogni bocca, si prende la più vicina su quel fianco.
                    var vicina = modello.cannoni.Where(b => b.x * lato < 0).OrderBy(b => Mathf.Abs(b.z - qui.z)).ToList();
                    bocca = m.dove.MultiplyPoint3x4(vicina.Count > 0 ? vicina[0] : qui);
                    m.sparo = ora;
                    m.slancio += lato * .5f * Peso(nave);
                }
                if (nave.IsBeast)
                {
                    // Il serpente sputa dalla bocca, dove l'animazione la porta in quel momento.
                    var attacco = catalogo.Cerca("mostri/" + Mostri[nave.category - Category.Crab] + "_colpo");
                    if (attacco != null && attacco.colpi.Length > 0) bocca = m.dove.MultiplyPoint3x4(attacco.colpi.OrderBy(c => Mathf.Abs(c.t - (float)(nave.assault?.age ?? 0))).First().posto);
                }
                bocche.Remove(e.shot);
                bocche.Add(e.shot, bocca);
                if (!Vicino(nave.At, vista)) return;
                if (e.shot.look == HitLook.Ball) effetti.Cannonata(bocca, (float)dx, (float)dz, nave.category == Category.Tower ? 1.1f : Mathf.Min(1.2f, .7f + nave.level * .05f), Peso(nave));
                else effetti.Sputo(bocca, (float)dx, (float)dz);
            }
            if (e.type == EventType.Hit)
            {
                var forza = Forza(e.look) * (e.look == HitLook.Ball ? Peso(gioco.world.ShipBy(e.fromId)) : 1);
                var colpita = gioco.world.ShipBy(e.shipId);
                // Un mostro spinge la nave dalla parte opposta, una palla la scuote e basta.
                var spinta = colpita != null && e.look != HitLook.Ball ? Math.Sign((e.at.x - colpita.x) * Math.Cos(colpita.heading) - (e.at.z - colpita.z) * Math.Sin(colpita.heading)) * (e.look == HitLook.Claw ? -1 : 1) : UnityEngine.Random.value - .5f;
                if (moti.TryGetValue(e.shipId, out var m)) m.slancio += spinta * 1.6f * forza;
                if (e.look == HitLook.Ram && moti.TryGetValue(e.fromId, out var testa)) testa.slancio += 2.2f;
                if (Vicino(e.at, vista)) Urta(e, colpita, forza);
                if (e.critical && Vicino(e.at, vista)) effetti.Critico((float)e.at.x, 1.8f, (float)e.at.z, Peso(gioco.world.ShipBy(e.fromId)), e.super);
                if (e.shipId == gioco.world.playerId) vista.Scuoti(.35f * forza);
            }
            if (e.type == EventType.Sunk && e.ship != null && moti.TryGetValue(e.ship.id, out var giu))
            {
                affondano.Add(new Affonda { nave = e.ship, posto = giu.dove.GetPosition(), giro = giu.dove.rotation, scala = giu.scala });
                moti.Remove(e.ship.id);
                if (Vicino(e.ship.At, vista)) { if (e.ship.IsBeast) effetti.Emerge(e.ship.At); else effetti.Naufragio(e.ship.At, e.ship.heading, (float)Data.ShipLength(e.ship.level)); }
                if (M.Distance(e.ship.At, vista.centro) < vista.Campo) vista.Scuoti(.6f);
            }
        }

        static bool Vicino(Pt p, Vista vista) => vista.Mappa < .5f && M.Distance(p, vista.centro) < vista.Campo * 1.8 + 30;

        void Urta(GameEvent e, Ship nave, float forza)
        {
            float x = (float)e.at.x, z = (float)e.at.z;
            if (e.look == HitLook.Venom) effetti.Corrode(x, 1.8f, z);
            else if (e.look == HitLook.Shock) effetti.Scossa(x, 2, z);
            else if (e.look != HitLook.Ball) effetti.Botta(x, 1.3f, z, forza);
            else
            {
                var da = gioco.world.ShipBy(e.fromId);
                if (nave != null && nave.IsBeast)
                {
                    // Il mostro è disegnato più avanti di dove sta per le regole: il colpo lo segue.
                    var sposta = moti.TryGetValue(nave.id, out var suo) ? suo.avanti : 0;
                    double verso = M.Distance(e.at, nave.At) > 3 ? .5 : 1;
                    effetti.Carne((float)(nave.x + (x - nave.x) * verso + Math.Sin(nave.heading) * sposta), 1.9f, (float)(nave.z + (z - nave.z) * verso + Math.Cos(nave.heading) * sposta), Peso(da));
                    return;
                }
                if (nave == null || da == null || nave.category == Category.Tower) { effetti.Urto(x, 1.6f, z, 0, 0, Peso(da)); return; }
                // La palla entra dal fianco rivolto a chi ha sparato, e il legno salta da quella parte.
                double s = Math.Sin(nave.heading), c = Math.Cos(nave.heading), lungo = Data.ShipLength(nave.level);
                var lato = (da.x - nave.x) * c - (da.z - nave.z) * s > 0 ? 1 : -1;
                var via = M.Clamp(((x - nave.x) * s + (z - nave.z) * c) / lungo, -.4, .4) * lungo;
                var (modello, scala) = Scafo(nave);
                var largo = modello.Fianco((float)(via / lungo) + .5f) * scala * lato;
                effetti.Urto((float)(nave.x + s * via + c * largo), .4f + UnityEngine.Random.value * modello.ponte * scala, (float)(nave.z + c * via - s * largo), (float)c * lato, (float)-s * lato, Peso(da));
            }
        }

        static float Forza(HitLook come)
        {
            switch (come)
            {
                case HitLook.Venom: case HitLook.Spit: return .7f;
                case HitLook.Shock: return .5f;
                case HitLook.Claw: return 1.1f;
                case HitLook.Ram: return 1.6f;
                case HitLook.Slap: return 1.7f;
                default: return 1;
            }
        }

        void Affondano(float dt, Folla folla, Acqua acqua, Cielo cielo, bool vicino)
        {
            for (var i = affondano.Count - 1; i >= 0; i--)
            {
                var a = affondano[i];
                a.eta += dt;
                a.posto.y -= dt * (.4f + a.eta * .75f);
                var (modello, _) = Scafo(a.nave);
                var giro = a.giro * Quaternion.Euler(-Mathf.Min(.75f, a.eta * .2f) * Mathf.Rad2Deg, 0, Mathf.Min(.5f, a.eta * .13f) * Mathf.Rad2Deg);
                var dove = Matrix4x4.TRS(a.posto, giro, Vector3.one * a.scala);
                if (modello != null) { if (a.nave.IsBeast) folla.Anima(modello, dove, a.scala, -1); else folla.Aggiungi(modello, dove, a.scala, ColoriDi(a.nave)); }
                acqua.Scafo(a.nave.At, a.nave.heading, (float)Data.ShipLength(a.nave.level), (float)Data.ShipLength(a.nave.level) * .2f, 0, 0, Mathf.Max(0, 1 - a.eta / 4));
                if (vicino)
                {
                    if (UnityEngine.Random.value < dt * 14) effetti.Tonfo(-a.posto.x + (UnityEngine.Random.value - .5f) * 6, a.posto.z + (UnityEngine.Random.value - .5f) * 6);
                    if (!a.nave.IsBeast && modello != null && a.eta < 2.5f) Rovina(a.nave, modello, new Moto { dove = dove, scala = a.scala }, a.scala, dt, cielo, true);
                }
                if (a.eta > 6) affondano.RemoveAt(i);
            }
        }
    }
}
