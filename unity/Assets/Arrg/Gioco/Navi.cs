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
            public float colpo, slancio, piega, prua, fase, rotta, bracciata, visibile = 1;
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
        readonly Modello fortino, barile;
        float ora;

        public Navi(Arrg.Regole.Game gioco, Catalogo catalogo)
        {
            this.gioco = gioco;
            this.catalogo = catalogo;
            foreach (var (tipo, nome) in new[] { (Category.Flagship, "flagship"), (Category.Cargo, "cargo"), (Category.Bomb, "bomb"), (Category.Ward, "ward"), (Category.Boss, "boss") })
                scafi[tipo] = Enumerable.Range(1, 12).Select(l => (l, catalogo.Cerca($"navi/{nome}{l}"))).Where(s => s.Item2 != null).ToArray();
            fortino = catalogo.Cerca("edifici/fortino1");
            barile = catalogo.Cerca("mare/barile1");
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
            return (nave.owner == Owner.Player ? Mie : Loro)[nave.category];
        }

        public void Disegna(float dt, Vista vista, Folla folla, Segni segni, Acqua acqua)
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
                    folla.Aggiungi(modello, m.dove, scala, ColoriDi(nave));
                    continue;
                }
                m.slancio += (-m.colpo * 60 - m.slancio * 5) * Mathf.Min(dt, .05f);
                m.colpo += m.slancio * Mathf.Min(dt, .05f);
                var svolta = dt > 0 ? Mathf.Sin((float)nave.heading - m.rotta) / dt : 0;
                m.rotta = (float)nave.heading;
                var (lungo, largo) = Ingombro(nave, modello, scala);
                acqua.Scafo(nave.At, nave.heading, lungo, largo, (float)nave.speed / 8, m.fase % 20, m.visibile * sulMare);
                acqua.Segui(nave.id, nave.At, nave.heading, Mathf.Max(0, (float)nave.speed), lungo, largo, m.visibile);
                if (nave.IsBeast) { Nuota(nave, modello, m, scala, dt, svolta, folla); continue; }
                m.piega += (Mathf.Clamp(svolta * (float)nave.speed * .022f, -.11f, .11f) - m.piega) * Posto.Passo(dt, 2.5f);
                m.prua += (Mathf.Min(1, (float)nave.speed / 9) * .045f - m.prua) * Posto.Passo(dt, 2.5f);
                var onda = ora * 1.3f + m.fase;
                m.dove = Matrix4x4.TRS(Posto.Di(nave.At, Mathf.Sin(onda) * .13f), Posto.Giro(nave.heading, Mathf.Sin(onda * .8f) * .035f - m.prua, Mathf.Sin(onda * .9f + 1) * .045f + m.colpo + m.piega), Vector3.one * scala);
                folla.Aggiungi(modello, m.dove, scala, ColoriDi(nave));
            }
            foreach (var id in moti.Keys.Where(id => !vivi.Contains(id)).ToList()) moti.Remove(id);
            Barili(vista, folla, acqua);
            Colpi(segni);
            Affondano(dt, folla);
        }

        void Nuota(Ship nave, Modello modello, Moto m, float scala, float dt, float svolta, Folla folla)
        {
            var t = ora + m.fase;
            // Le bracciate si sommano un po' alla volta: più è veloce più sono fitte, senza mai saltare.
            m.bracciata += dt * (1.4f + (float)nave.speed * .45f) / 2 / Mathf.PI;
            m.piega += (Mathf.Clamp(svolta * .9f, -.5f, .5f) - m.piega) * Posto.Passo(dt, 2);
            var carica = nave.assault?.phase == Phase.Charge;
            var scuote = nave.assault?.phase == Phase.Hold ? Mathf.Sin(ora * 26) * .08f : 0;
            m.prua += ((carica ? .07f : nave.assault?.phase == Phase.Aim ? -.09f : 0) - m.prua) * Posto.Passo(dt, 7);
            m.dove = Matrix4x4.TRS(Posto.Di(nave.At, Mathf.Sin(t * 1.1f) * .35f),
                Posto.Giro(nave.heading + (carica ? 0 : Mathf.Sin(t * .7f) * .05f) + scuote, Mathf.Sin(t * .8f) * .04f + m.prua + m.colpo, Mathf.Sin(t * .9f + 1) * .05f + scuote), Vector3.one * scala);
            folla.Anima(modello, m.dove, scala, m.bracciata);
        }

        /// <summary>Quanto mare occupa: un mostro è tondo, una nave è lunga come il suo modello.</summary>
        static (float lungo, float largo) Ingombro(Ship nave, Modello modello, float scala)
        {
            if (!nave.IsBeast) return ((float)Data.ShipLength(nave.level), modello.misura.extents.x * .8f * scala);
            var r = (float)Data.StatsFor(nave).radius;
            return (r * 1.5f, r * .5f);
        }

        void Barili(Vista vista, Folla folla, Acqua acqua)
        {
            if (barile == null) return;
            foreach (var b in gioco.world.barrels)
            {
                if (vista.Mappa < .5f && !vista.Inquadra(b.At)) continue;
                // Negli ultimi secondi il barile va lentamente a fondo.
                var giu = Mathf.Max(0, 1 - (float)b.life / 8) * 1.8f;
                var scala = Mathf.Min(3, vista.SullaMappa(1 / 150f));
                folla.Aggiungi(barile, Matrix4x4.TRS(Posto.Di(b.At, Mathf.Sin(ora * 2 + b.id) * .12f - giu), Posto.Giro(b.id, Mathf.Sin(ora * 1.4f + b.id) * .2f), Vector3.one * scala), scala);
                acqua.Scafo(b.At, 0, 1.2f, .6f, 0, b.id % 20, (1 - giu / 1.8f) * (1 - vista.Mappa));
            }
        }

        // --- Colpi ---

        static readonly Vector4 Ferro = Posto.Lineare(0x1b1c20), Veleno = Posto.Lineare(0xa4e04a);

        void Colpi(Segni segni)
        {
            foreach (var colpo in gioco.world.shots)
            {
                if (colpo.delay > 0) continue;
                var t = Mathf.Min(1, (float)(colpo.time / colpo.flight));
                var da = bocche.TryGetValue(colpo, out var b) ? (Vector3)b : Posto.Di(colpo.start, 1.4);
                var a = Posto.Di(colpo.end);
                var veleno = colpo.look == HitLook.Venom;
                var y = da.y * (1 - t) + Mathf.Sin(t * Mathf.PI) * (veleno ? (float)colpo.flight * .7f : 1.5f + (float)colpo.flight * 3.2f) + .4f * t;
                segni.Palla(new Vector3(Mathf.Lerp(da.x, a.x, t), y, Mathf.Lerp(da.z, a.z, t)), veleno ? 1.4f : .5f, veleno ? Veleno : Ferro);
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
                    bocca = m.dove.MultiplyPoint3x4(new Vector3(-lato * modello.misura.extents.x * .85f, 1.15f, (float)e.shot.along * modello.misura.size.z * .7f));
                    m.slancio += lato * .5f * Peso(nave);
                }
                bocche.Remove(e.shot);
                bocche.Add(e.shot, bocca);
            }
            if (e.type == EventType.Hit)
            {
                var forza = Forza(e.look) * (e.look == HitLook.Ball ? Peso(gioco.world.ShipBy(e.fromId)) : 1);
                if (moti.TryGetValue(e.shipId, out var m)) m.slancio += (UnityEngine.Random.value - .5f) * 1.6f * forza;
                if (e.shipId == gioco.world.playerId) vista.Scuoti(.35f * forza);
            }
            if (e.type == EventType.Sunk && e.ship != null && moti.TryGetValue(e.ship.id, out var giu))
            {
                affondano.Add(new Affonda { nave = e.ship, posto = giu.dove.GetPosition(), giro = giu.dove.rotation, scala = giu.scala });
                moti.Remove(e.ship.id);
                if (M.Distance(e.ship.At, vista.centro) < vista.Campo) vista.Scuoti(.6f);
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

        void Affondano(float dt, Folla folla)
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
                if (a.eta > 6) affondano.RemoveAt(i);
            }
        }
    }
}
