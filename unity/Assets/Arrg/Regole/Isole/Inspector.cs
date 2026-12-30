using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole.Isole
{
    /// <summary>Un difetto di un'isola: cosa non va e dove.</summary>
    public sealed class Flaw
    {
        public enum Kind { Overlap, Hanging, Wet, Door, Road, Depot, Tree, Field, Stuck, Merged, Crossed, Buried, Crammed, Late, Idle, Cart, Clash, Rough, Pond }
        public Kind kind;
        public string text;
        public Pt at;
    }

    /// <summary>Guarda un'isola appena nata e cerca ciò che non dovrebbe mai succedere: edifici uno nell'altro o nell'acqua, porte chiuse, strade che mancano, gente bloccata.</summary>
    public static class Inspector
    {
        /// <summary>Quanto può scendere il terreno sotto un edificio: le fondamenta arrivano fin lì.</summary>
        const double Footing = 0.95;

        public static string NameOf(Flaw.Kind kind) => kind switch
        {
            Flaw.Kind.Overlap => "Edifici uno nell'altro", Flaw.Kind.Hanging => "Edifici sospesi", Flaw.Kind.Wet => "Edifici nell'acqua", Flaw.Kind.Door => "Porte bloccate",
            Flaw.Kind.Road => "Strade che mancano", Flaw.Kind.Depot => "Magazzini isolati", Flaw.Kind.Tree => "Alberi sui sentieri", Flaw.Kind.Field => "Campi che mancano",
            Flaw.Kind.Stuck => "Gente bloccata", Flaw.Kind.Crammed => "Gente ammassata all'inizio", Flaw.Kind.Late => "Gente fuori la notte", Flaw.Kind.Idle => "Giornate incomplete", Flaw.Kind.Pond => "Gente o piante nella fonte", Flaw.Kind.Cart => "Carretti fermi senza motivo", Flaw.Kind.Clash => "Carretti uno nell'altro", Flaw.Kind.Rough => "Strade dei carri sconnesse", Flaw.Kind.Buried => "Sentieri sotto gli edifici", Flaw.Kind.Merged => "Gente che si attraversa", _ => "Gente dentro le cose",
        };

        static bool Built(Prop p) => p.kind is PropKind.House or PropKind.Tower or PropKind.Slip or PropKind.Depot or PropKind.Work or PropKind.Annex or PropKind.Mill;
        static string Called(Prop p) => p.kind switch
        {
            PropKind.House => "una casa", PropKind.Tower => "la torre", PropKind.Slip => "lo scalo", PropKind.Depot => "un magazzino", PropKind.Mill => "il mulino", PropKind.Annex => "la seconda bottega", _ => "la bottega",
        };

        /// <summary>I difetti di ciò che sta fermo.</summary>
        public static List<Flaw> Look(Land land)
        {
            var flaws = new List<Flaw>();
            void Say(Flaw.Kind kind, Pt at, string text) => flaws.Add(new Flaw { kind = kind, at = at, text = text });
            var built = land.props.Where(Built).ToList();
            var plans = built.ToDictionary(p => p, p => new HashSet<(int, int)>(Obstacles.Spread(p)));
            for (var i = 0; i < built.Count; i++)
                for (var j = i + 1; j < built.Count; j++)
                {
                    Prop a = built[i], b = built[j];
                    if (M.Distance(a.At, b.At) > 26) continue;
                    var shared = plans[a].Count(plans[b].Contains);
                    // Una o due caselle sono il bordo che si arrotonda, non un muro dentro l'altro.
                    if (shared > 3) Say(Flaw.Kind.Overlap, a.At, $"{Called(a)} e {Called(b)}{(a.port != null && a.port == b.port ? " di " + a.port.name : "")} si toccano");
                }
            foreach (var p in built)
            {
                var plan = plans[p];
                if (plan.Count == 0) continue;
                double least = double.PositiveInfinity, wet = 0;
                foreach (var (i, j) in plan)
                {
                    var q = new Pt(i * Obstacles.Cell, j * Obstacles.Cell);
                    var y = land.Ground(q);
                    least = Math.Min(least, y);
                    if (y < 0) wet++;
                }
                if (p.kind == PropKind.Slip) continue;
                if (wet / plan.Count > 0.02) Say(Flaw.Kind.Wet, p.At, $"{Called(p)} sta per il {wet / plan.Count * 100:0}% nell'acqua");
                else if (p.y - least > Footing) Say(Flaw.Kind.Hanging, p.At, $"sotto {Called(p)} il terreno scende di {p.y - least:0.0} metri");
            }
            foreach (var q in land.quarters)
            {
                var gate = q.At(18.6, 1);
                var homes = land.Homes(q).ToList();
                foreach (var h in homes)
                {
                    if (!land.props.Exists(p => p.kind == PropKind.House && M.Distance(p.At, h.at) < 0.1)) { Say(Flaw.Kind.Wet, h.at, $"una casa di {q.port.name} non c'è: il suo posto è nell'acqua"); continue; }
                    var door = Land.DoorOf(h, q.port.owner, 1.3);
                    if (land.obstacles.Hit(door.x, door.z, Land.Elbows)) Say(Flaw.Kind.Door, door, $"davanti alla porta di una casa di {q.port.name} c'è qualcosa");
                    else if (!Walkable(land, door, gate)) Say(Flaw.Kind.Door, door, $"da una casa di {q.port.name} non si arriva alla strada");
                }
                var works = land.props.Where(p => p.port == q.port).ToList();
                if (!Land.IsField(q.work) && !works.Exists(p => p.kind == PropKind.Work)) Say(Flaw.Kind.Wet, q.site, $"la bottega di {q.port.name} non c'è: il suo posto è nell'acqua");
                if (q.annex != null && !works.Exists(p => p.kind == PropKind.Annex)) Say(Flaw.Kind.Wet, q.annex.spot, $"la seconda bottega di {q.port.name} non c'è: il suo posto è nell'acqua");
                if (!works.Exists(p => p.kind == PropKind.Tower)) Say(Flaw.Kind.Wet, q.Tower, $"la torre di {q.port.name} non c'è: il suo posto è nell'acqua");
                if (Land.IsField(q.work) && land.Plots(q).Count == 0) Say(Flaw.Kind.Field, q.site, $"{q.port.name} vive dei campi ma non ne ha nessuno");
                if (!Walkable(land, q.At(6, 0), gate)) Say(Flaw.Kind.Road, q.At(6, 0), $"dal molo di {q.port.name} non si arriva al paese");
                if (q.depot == null) Say(Flaw.Kind.Depot, q.site, $"{q.port.name} non ha un magazzino");
                else if (!Walkable(land, q.depot.yard, gate)) Say(Flaw.Kind.Depot, q.depot.yard, $"dal magazzino non si arriva a {q.port.name}");
            }
            // Un sentiero può arrivare a un edificio, non passarci sotto e uscire dall'altra parte.
            foreach (var (path, wide) in land.Ways)
                foreach (var p in built)
                {
                    if (p.kind == PropKind.Slip) continue;
                    var plan = plans[p];
                    var hits = new List<(Pt at, bool inside)>();
                    for (var i = 1; i < path.Count; i++)
                    {
                        Pt a = path[i - 1], b = path[i];
                        var far = M.Distance(a, b);
                        if (far < 0.01) continue;
                        double nx = (b.z - a.z) / far * wide * 0.5, nz = (a.x - b.x) / far * wide * 0.5;
                        bool In(double x, double z) => plan.Contains((M.RoundInt(x / Obstacles.Cell), M.RoundInt(z / Obstacles.Cell)));
                        for (var d = 0.0; d < far; d += 0.2) { double x = a.x + (b.x - a.x) * d / far, z = a.z + (b.z - a.z) * d / far; hits.Add((new Pt(x, z), In(x, z) || In(x + nx, z + nz) || In(x - nx, z - nz))); }
                    }
                    int from = hits.FindIndex(h => h.inside), to = hits.FindLastIndex(h => h.inside);
                    // Chi comincia o finisce davanti all'edificio ci arriva soltanto.
                    if (from < 0 || (to - from) * 0.2 < 0.8 || M.Distance(path[0], p.At) < 4 || M.Distance(path[path.Count - 1], p.At) < 4) continue;
                    Say(Flaw.Kind.Buried, hits[(from + to) / 2].at, $"un sentiero passa per {(to - from) * 0.2:0.0} metri sotto {Called(p)}" + (System.Environment.GetEnvironmentVariable("DOVE") == null ? "" : $" [largo {wide}, {path.Count} punti, lungo {hits.Count * .2:0.0}, da {from * .2:0.0} a {to * .2:0.0}, lontano dal centro {hits.Skip(from).Take(to - from + 1).Min(h => M.Distance(h.at, p.At)):0.0}, capi {M.Distance(path[0], p.At):0.0} {M.Distance(path[path.Count - 1], p.At):0.0} {p.model}]"));
                }
            // Senza una strada si è uniti solo se si passa per un altro paese.
            var joined = new HashSet<Quarter>(land.quarters.Take(1));
            for (var grown = true; grown;) { grown = false; foreach (var r in land.roads) if (joined.Contains(r.a) != joined.Contains(r.b)) { joined.Add(r.a); joined.Add(r.b); grown = true; } }
            foreach (var q in land.quarters) if (!joined.Contains(q)) Say(Flaw.Kind.Road, q.At(18.6, 1), $"{q.port.name} non ha una strada verso gli altri porti");
            foreach (var p in land.props) if (p.kind == PropKind.Plant && land.InPond(p.At)) Say(Flaw.Kind.Pond, p.At, "una pianta di terra cresce nell'acqua della fonte");
            foreach (var (at, text) in Wagon.Bumps(land)) Say(Flaw.Kind.Rough, at, text);
            foreach (var p in land.props)
                if (p.kind is PropKind.Plant or PropKind.Rock && land.OnPath(p.At, p.kind == PropKind.Plant && p.small ? 0.3 : p.trunk * p.scale)) Say(Flaw.Kind.Tree, p.At, $"{(p.kind == PropKind.Rock ? "un masso" : p.small ? "un cespuglio" : "un albero")} in mezzo a un sentiero");
            return flaws;
        }

        static bool Walkable(Land land, Pt a, Pt b)
        {
            var path = land.walks.Path(land.obstacles.Free(a, Land.Elbows), land.obstacles.Free(b, Land.Elbows));
            for (var i = 1; i < path.Count; i++)
            {
                if (!land.obstacles.Clear(path[i - 1], path[i], 0.15)) return false;
                var n = (int)Math.Ceiling(M.Distance(path[i - 1], path[i]) / 1.5);
                for (var k = 0; k <= n; k++) if (land.Ground(new Pt(path[i - 1].x + (path[i].x - path[i - 1].x) * k / Math.Max(1, n), path[i - 1].z + (path[i].z - path[i - 1].z) * k / Math.Max(1, n))) < -0.1) return false;
            }
            return true;
        }

        internal static double Width(Person p) => (p.trade == Trade.Child ? 0.26 : p.woman ? 0.35 : 0.31) * p.size;

        /// <summary>Una giornata intera e la mattina dopo, in secondi di gioco.</summary>
        public const double WholeDay = Monsters.Day * 1.15;
        public const double Morning = Monsters.Day * 0.1, Bedtime = 120;

        /// <summary>Fa vivere l'isola per un po' e segna chi resta bloccato, chi si attraversa e chi passa dentro le cose. Ogni difetto si dice una volta sola.</summary>
        public static List<Flaw> Live(Land land, double seconds, Func<bool> stop = null)
        {
            var crowd = new Crowd();
            var folks = land.quarters.Select(q => new Townsfolk(q, land, crowd)).ToList();
            var wagons = Wagon.Of(land, crowd);
            var vigil = new Vigil(land, folks, wagons);
            var steps = (int)(seconds * 10);
            for (var i = 0; i < steps && stop?.Invoke() != true; i++)
            {
                // Con una giornata intera l'alba e il tramonto sono quelli veri: si comincia a metà mattina e si finisce la mattina dopo.
                var whole = seconds >= Monsters.Day;
                var night = whole ? Monsters.IsNight(i * 0.1 + Morning) : i > steps * 0.65 && i < steps * 0.8;
                var hour = new Hour { rest = night, work = !night, step = !night, ship = i % 900 > 300 };
                foreach (var f in folks) f.Update(i * 0.1, 0.1, hour);
                foreach (var w in wagons) w.Update(i * 0.1, 0.1, hour.rest, wagons);
                vigil.Look(whole && night);
            }
            if (seconds >= Monsters.Day && stop?.Invoke() != true) vigil.Close();
            foreach (var f in folks) f.Leave();
            return vigil.flaws;
        }
    }

    /// <summary>Chi sorveglia un'isola viva: ogni decimo di secondo guarda persone e carretti e segna ciò che non dovrebbe succedere. Lo usano la prova in serie e l'isola che si sta guardando.</summary>
    public sealed class Vigil
    {
        /// <summary>Ogni quanti secondi si guarda.</summary>
        public const double Beat = 0.1;
        public readonly List<Flaw> flaws = new List<Flaw>();
        readonly Land land;
        readonly List<Townsfolk> folks;
        readonly List<Wagon> wagons;
        readonly HashSet<(Flaw.Kind, int, int)> said = new HashSet<(Flaw.Kind, int, int)>();
        readonly Dictionary<Person, int> inside = new Dictionary<Person, int>();
        int i;
        double dark;
        bool abed;
        /// <summary>Da quanti secondi sorveglia.</summary>
        public double Seconds => i * Beat;

        public Vigil(Land land, List<Townsfolk> folks, List<Wagon> wagons) { this.land = land; this.folks = folks; this.wagons = wagons; }

        void Say(Flaw.Kind kind, Pt at, string text) { if (said.Add((kind, (int)Math.Floor(at.x / 4), (int)Math.Floor(at.z / 4)))) flaws.Add(new Flaw { kind = kind, at = at, text = text }); }

        /// <summary>Un'occhiata, dopo ogni passo. `night`: è buio e la gente dovrebbe rientrare.</summary>
        public void Look(bool night)
        {
            if (night) dark += Beat; else { dark = 0; abed = false; }
            // Dopo due minuti di buio sono tutti a casa, tranne il guardiano.
            if (night && dark >= Inspector.Bedtime && !abed)
            {
                abed = true;
                foreach (var f in folks) foreach (var p in f.people) if (!p.hidden && p.trade != Trade.Watch) Say(Flaw.Kind.Late, p.At, $"una persona è ancora fuori dopo {Inspector.Bedtime:0} secondi di buio");
            }
            if (i == 0)
                foreach (var f in folks)
                {
                    var there = f.people.Where(p => !p.hidden).ToList();
                    var worst = there.OrderByDescending(p => there.Count(o => M.Distance(o.At, p.At) < 3)).FirstOrDefault();
                    var many = worst == null ? 0 : there.Count(o => M.Distance(o.At, worst.At) < 3);
                    if (many > 6 && many * 2 > there.Count) Say(Flaw.Kind.Crammed, worst.At, $"{many} persone su {there.Count} cominciano nello stesso punto");
                }
            if (i++ >= 20) Bodies((i - 1) / 10); // appena nati si sistemano
        }

        void Bodies(int secs)
        {
            for (var k = 0; k < wagons.Count; k++)
            {
                var w = wagons[k];
                if (w.Idle > 25) Say(Flaw.Kind.Cart, new Pt(w.x, w.z), $"un carretto è fermo da {w.Idle:0} secondi senza motivo, dopo {secs} secondi");
                for (var j = k + 1; j < wagons.Count; j++)
                    if (w.discs.Any(d => wagons[j].discs.Any(e => M.Hypot(d.x - e.x, d.z - e.z) < d.core + e.core - 0.12))) Say(Flaw.Kind.Clash, new Pt(w.x, w.z), $"due carretti si toccano, dopo {secs} secondi");
            }
            var seen = folks.SelectMany(f => f.people).Where(p => !p.hidden).ToList();
            for (var k = 0; k < seen.Count; k++)
            {
                var p = seen[k];
                if (land.InPond(p.At, -0.3)) Say(Flaw.Kind.Pond, p.At, $"una persona è nell'acqua della fonte, dopo {secs} secondi");
                if (p.stuck > 12) Say(Flaw.Kind.Stuck, p.At, $"una persona resta ferma e non riesce a passare, dopo {secs} secondi");
                var hit = p.Going && land.obstacles.Inside(p.x, p.z);
                inside[p] = hit ? (inside.TryGetValue(p, out var n) ? n : 0) + 1 : 0;
                // Sfiorare un angolo capita; restarci mezzo secondo no.
                if (inside[p] > 5) Say(Flaw.Kind.Crossed, p.At, $"una persona cammina dentro qualcosa, dopo {secs} secondi");
                for (var j = k + 1; j < seen.Count; j++) if (M.Hypot(seen[j].x - p.x, seen[j].z - p.z) < Inspector.Width(p) + Inspector.Width(seen[j]) - 0.03) Say(Flaw.Kind.Merged, p.At, $"due persone si attraversano, dopo {secs} secondi");
                foreach (var w in wagons) if (w.discs.Any(d => M.Hypot(d.x - p.x, d.z - p.z) < d.r + Inspector.Width(p) - 0.25)) Say(Flaw.Kind.Merged, p.At, $"un carretto passa addosso a una persona, dopo {secs} secondi");
            }
        }

        /// <summary>A giornata finita: ognuno deve aver fatto almeno un giro del suo mestiere, essere tornato a casa ed esserne uscito di nuovo.</summary>
        public void Close()
        {
            foreach (var f in folks)
            {
                foreach (var p in f.people)
                    if (p.rounds == 0 || p.backs == 0 || p.outs == 0) Say(Flaw.Kind.Idle, p.At, $"una persona di {f.quarter.port.name} in un giorno intero ha finito {p.rounds} giri di lavoro, è uscita {p.outs} volte e rientrata {p.backs}");
                foreach (var h in f.houses) if (!h.used && f.people.Count >= f.houses.Count) Say(Flaw.Kind.Idle, h.door, $"in un giorno intero nessuno è uscito da una casa di {f.quarter.port.name}");
                if (f.quarter.depot != null && f.people.Sum(p => p.carried) == 0) Say(Flaw.Kind.Idle, f.quarter.depot.yard, $"in un giorno intero nessuno ha portato niente al magazzino di {f.quarter.port.name}");
            }
        }
    }
}
