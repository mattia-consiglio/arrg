using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;

/// <summary>Il combattimento guidato: la nave sta ferma di fianco, si sposta dove si tocca senza girare su sé stessa, il nemico resta nella sua zona e scappa piano.</summary>
static class DuelloProva
{
    static int male;
    const double Passo = 1 / 30.0;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }

    sealed class Scontro
    {
        public Game g; public Ship io, lui; public Pt inizio;
        public bool intero; public double girata, ferma, tempo, strappo, lontano, ultimoSpin, lungoFianco; public int colpi, suoi; public List<string> eventi = new List<string>();
        public double Via => M.Distance(io, lui);
        public void Passa(double s, Func<bool> basta = null)
        {
            for (; s > 0; s -= Passo)
            {
                double h = io.heading; bool stava = Math.Abs(io.speed) + Math.Abs(io.slide) < .5;
                if (intero) lui.hp = Data.StatsFor(lui).maxHp;
                g.Step(Passo); tempo += Passo;
                var gira = Math.Abs(M.AngleDelta(h, io.heading));
                girata += gira; if (stava) ferma += gira;
                strappo = Math.Max(strappo, Math.Abs(io.spin - ultimoSpin) / Passo); ultimoSpin = io.spin;
                if (g.world.ships.Contains(lui)) lontano = Math.Max(lontano, M.Distance(lui, inizio));
                foreach (var e in g.world.events)
                {
                    if (e.type == EventType.Fire) { if (e.shipId == io.id) colpi++; else if (e.shipId == lui.id) suoi++; }
                    if (e.type == EventType.Flees || e.type == EventType.Escaped || e.type == EventType.Sunk || e.type == EventType.LostInterest) eventi.Add(e.type + "@" + tempo.ToString("0.0"));
                }
                g.world.events.Clear();
                if (basta != null && basta()) return;
            }
        }
    }

    static Scontro Prepara(int seme, int mio, int suo, Category tipo = Category.Flagship, bool eterno = true)
    {
        var g = new Game(seme, null, () => 1e12);
        g.SetLevel(mio);
        g.missions.log.met.Add("affonda");
        var caso = new Random(seme);
        // Mare aperto: cento metri liberi tutto attorno.
        Pt at = default;
        for (var i = 0; i < 400; i++)
        {
            at = new Pt(g.Player.x + caso.Next(-500, 500), g.Player.z + caso.Next(-500, 500));
            if (Chart.SeaAt(at) == Chart.SeaAt(g.Player) && Geo.ShoreDistance(g.world.islands, at) > 110 && !g.IsSafe(at) && M.Distance(g.navigator.Inside(at), at) < .1) break;
        }
        g.world.Remove(s => s.owner == Owner.Enemy);
        g.Player.At = at;
        (g.Player.docked, g.Player.dockPort, g.Player.heading) = (false, null, caso.NextDouble() * 6.28);
        g.Player.cargo[Good.Ball] = 100000;
        g.shelter = 0;
        var via = caso.NextDouble() * 6.28;
        var lui = g.AddShip(Owner.Enemy, new EnemySpawn(tipo, suo, at.x + Math.Sin(via) * 55, at.z + Math.Cos(via) * 55, 20));
        lui.fierce = false; lui.faction = null;
        if (eterno) g.SetTrials(new Trials { heal = true, least = .9 });
        return new Scontro { g = g, io = g.Player, lui = lui, inizio = lui.At };
    }

    public static void Run(string parte = null)
    {
        bool Fai(int n) => parte == null || parte == n.ToString();
        // 1. Ferma e senza toccare nulla: spara sempre e non trema.
        if (Fai(1)) for (var seme = 1; seme <= 6; seme++)
        {
            var s = Prepara(seme, 3 * seme, 3 * seme);
            s.g.Attack(s.lui.id);
            s.Passa(30, () => s.io.latched && Math.Abs(s.io.speed) + Math.Abs(s.io.slide) < .1);
            var arrivo = s.tempo;
            s.inizio = s.lui.At; s.girata = 0; s.colpi = s.suoi = 0;
            void Cura() { s.lui.hp = Data.StatsFor(s.lui).maxHp; }
            for (var i = 0; i < 30; i++) { s.Passa(1); Cura(); }
            var attesi = (int)(30 / Data.StatsFor(s.io).reload) * Data.StatsFor(s.io).cannons;
            Dice($"fermo, livello {3 * seme}: agganciato dopo {arrivo:0.0} s, a {s.Via:0.0} m", s.io.latched && s.colpi > attesi * .8 && s.girata < 1.2, $"colpi {s.colpi}/{attesi}, suoi {s.suoi}, girata {s.girata:0.00}");
        }
        // 2. Tocchi a caso attorno al nemico.
        var mancate = 0; var mete = 0; double somma = 0, peggio = 0, giro = 0, lungo = 0, salti = 0; var colpiInMoto = 0; double inMoto = 0;
        if (Fai(2)) for (var seme = 1; seme <= 20; seme++)
        {
            var s = Prepara(seme, 1 + seme % 20, 1 + seme % 20);
            s.g.Attack(s.lui.id);
            s.Passa(40, () => s.io.latched && Math.Abs(s.io.speed) + Math.Abs(s.io.slide) < .1);
            var caso = new Random(seme); s.intero = true; s.strappo = 0; s.ultimoSpin = s.io.spin;
            for (var i = 0; i < 10; i++)
            {
                s.lui.hp = Data.StatsFor(s.lui).maxHp;
                var T = Data.StatsFor(s.io).range;
                var a = caso.NextDouble() * 6.28; var r = T * 1.38 * Math.Sqrt(caso.NextDouble());
                if (!s.g.Shift(new Pt(s.lui.x + Math.Sin(a) * r, s.lui.z + Math.Cos(a) * r))) { Dice("tocco rifiutato", false); continue; }
                mete++; s.girata = s.ferma = 0; var t0 = s.tempo; var c0 = s.colpi;
                s.Passa(25, () => s.io.spot is Pt m && M.Distance(s.io, m) < 1.2);
                var t = s.tempo - t0; somma += t; lungo = Math.Max(lungo, t);
                colpiInMoto += s.colpi - c0; inMoto += t / Data.StatsFor(s.io).reload * Data.StatsFor(s.io).cannons;
                if (!(s.io.spot is Pt q) || M.Distance(s.io, q) > 1.3) { mancate++; Console.WriteLine($"   mancata: mare {seme}, meta {i}, a {(s.io.spot is Pt w ? M.Distance(s.io, w) : -1):0.0} io {s.io.x:0},{s.io.z:0} velocità {s.io.speed:0.0}/{s.io.slide:0.0} rotta {s.io.path.Count} lui {s.lui.x:0},{s.lui.z:0} meta {s.io.spot?.x:0},{s.io.spot?.z:0} attorno {s.io.around} costa {Geo.ShoreDistance(s.g.world.islands, s.io):0} muro {s.g.navigator.WallAt(s.io):0} aggancio {s.io.latched} lui {s.lui.duel?.stance} livello {s.io.level}"); }
                s.Passa(1);
                peggio = Math.Max(peggio, s.girata); giro = Math.Max(giro, s.ferma);
            }
            salti = Math.Max(salti, s.strappo);
        }
        if (Fai(2)) Dice($"{mete} mete", mancate == 0 && giro < 3.3 && peggio < 6.2, $"mancate {mancate}, media {somma / mete:0.0} s, la più lunga {lungo:0.0} s; girata peggiore {peggio * 57.3:0}°, da ferma {giro * 57.3:0}°; accelerazione di virata {salti:0.0}; colpi in moto {colpiInMoto / inMoto:P0}");
        // 3. Il nemico resta nella sua zona anche se ci si allontana.
        if (Fai(3)) for (var seme = 1; seme <= 6; seme++)
        {
            var s = Prepara(seme, 8, 6 + seme);
            s.g.Attack(s.lui.id);
            s.Passa(40, () => s.lui.duel != null);
            s.inizio = s.lui.duel.origin; s.lontano = 0;
            s.Passa(4);
            for (var i = 0; i < 8; i++) { s.lui.hp = Data.StatsFor(s.lui).maxHp; var v = M.HeadingTo(s.lui, s.io); s.g.SailTo(new Pt(s.io.x + Math.Sin(v) * 30, s.io.z + Math.Cos(v) * 30)); s.Passa(6); }
            Dice($"zona, nemico {6 + seme}", s.lontano < 31, $"lontano al massimo {s.lontano:0.0} m");
        }
        // 4. La fuga.
        if (Fai(4)) foreach (var rincorri in new[] { true, false })
            for (var seme = 1; seme <= 8; seme++)
            {
                var s = Prepara(seme, 2 * seme, 2 * seme, seme % 3 == 0 ? Category.Cargo : Category.Flagship);
                s.g.Attack(s.lui.id);
                s.intero = true; s.Passa(40, () => s.lui.duel != null); s.Passa(6); s.intero = false;
                s.inizio = s.lui.duel?.origin ?? s.lui.At; s.lontano = 0;
                s.lui.hp = Math.Min(s.lui.hp, Data.StatsFor(s.lui).maxHp * .2);
                // Abbastanza vita da vedere tutta la fuga.
                void Tieni() { if (s.g.world.ships.Contains(s.lui)) s.lui.hp = Math.Max(s.lui.hp, Data.StatsFor(s.lui).maxHp * .22); }
                for (var i = 0; i < 30; i++) { Tieni(); s.Passa(Passo / 2); } if (rincorri) s.g.RunDown(s.lui.id);
                s.colpi = 0; var t0 = s.tempo; double preso = -1;
                for (var i = 0; i < 20 * 30; i++) { Tieni(); s.Passa(Passo / 2); if (preso < 0 && s.lui.duel?.stance == Stance.Caught) preso = s.tempo - t0; }
                var fine = s.lui.duel?.stance;
                if (rincorri) Dice($"rincorsa {seme}", preso > 0 && s.lontano < 95 && s.colpi > 0, $"raggiunto dopo {preso:0.0} s, colpi {s.colpi}, a {s.Via:0.0} m, fianco {s.io.latched} {string.Join(" ", s.eventi)}");
                else Dice($"lasciato andare {seme}", fine == Stance.Spared && s.eventi.Count(e => e.StartsWith("Escaped")) == 1, $"{fine}, lontano {s.lontano:0} m {string.Join(" ", s.eventi)}");
            }
        // 5. Uno scontro intero senza toccare nulla, contro uno più debole.
        if (Fai(5)) for (var seme = 1; seme <= 8; seme++)
        {
            var s = Prepara(seme, 4 + seme, 2 + seme, Category.Flagship, false);
            s.g.Attack(s.lui.id);
            s.Passa(240, () => !s.g.world.ships.Contains(s.lui) || s.eventi.Exists(e => e.StartsWith("Escaped")) || s.g.Player == null);
            Dice($"scontro intero {seme}", s.g.Player != null && s.eventi.Count > 0, $"{s.tempo:0} s, vita rimasta {s.io.hp / Data.StatsFor(s.io).maxHp:P0} {string.Join(" ", s.eventi)}");
        }
        // 7. "Lascia" sotto tiro: ci si allontana davvero e non si ricomincia da soli.
        if (Fai(7)) for (var seme = 1; seme <= 12; seme++)
        {
            var s = Prepara(seme, 2 + seme, 2 + seme);
            s.g.Attack(s.lui.id);
            s.Passa(40, () => s.lui.duel != null && s.io.latched); s.Passa(4);
            s.lui.hp = Data.StatsFor(s.lui).maxHp;
            s.g.Disengage(); s.suoi = 0;
            var ripreso = false; double vicino = 0;
            for (var i = 0; i < 40; i++) { s.lui.hp = Data.StatsFor(s.lui).maxHp; s.Passa(1); ripreso |= s.io.chasing; if (s.Via < Data.StatsFor(s.lui).range) vicino++; if (Environment.GetEnvironmentVariable("VEDI") != null && seme < 3) Console.WriteLine($"   {i} via {s.Via:0} rotta {s.io.path.Count} insegue {s.io.chasing} vel {s.io.speed:0.0} lui {s.lui.targetId} {s.lui.speed:0.0} {s.lui.duel?.stance}"); }
            Dice($"lascia {seme}", !ripreso && s.Via > Data.StatsFor(s.lui).range, $"ripreso {ripreso}, alla fine a {s.Via:0} m (tiro {Data.StatsFor(s.lui).range:0}), a tiro per {vicino} s, colpi presi {s.suoi}");
        }
        // 6. Due nemici e la risposta da soli.
        if (Fai(6))
        {
            var s = Prepara(3, 8, 6);
            var due = s.g.AddShip(Owner.Enemy, new EnemySpawn(Category.Flagship, 6, s.lui.x + 6, s.lui.z + 6, 20));
            s.g.Provoke(s.lui, s.io.id); s.g.Provoke(due, s.io.id);
            for (var i = 0; i < 25; i++) { s.Passa(1); s.lui.hp = due.hp = Data.StatsFor(due).maxHp; }
            var tra = Math.Abs(M.AngleDelta(M.HeadingTo(s.io, s.lui), M.HeadingTo(s.io, due))) * 57.3;
            Dice("attaccato da due mentre è fermo", s.io.chasing && s.io.latched && tra > 35, $"risponde {s.io.chasing}, {tra:0}° tra i due, a {s.Via:0} e {M.Distance(s.io, due):0} m");
        }
        // 7. Un porto nemico difeso da torri e navi, fino in fondo, con e senza squadra.
        if (Fai(7))
        for (var seme = 1; seme <= 5; seme++)
            foreach (var squadra in new[] { 0, 2 })
            {
                var g = new Game(seme, null, () => 1e12);
                g.SetLevel(12); g.missions.log.met.Add("affonda"); g.Grant(1e6);
                g.SetTrials(new Trials { heal = true, least = .5 });
                g.Player.cargo[Good.Ball] = 100000;
                for (var i = 0; i < squadra; i++) { var w = g.AddHelper(i == 0 ? Category.Ward : Category.Bomb, 12, new Pt(g.Player.x + 14 * (i + 1), g.Player.z)); w.cargo[Good.Ball] = 90000; w.post = new Post(PostKind.Follow, 0); }
                var port = g.world.ports.Where(p => p.owner == Owner.Enemy && p.sea == Chart.SeaAt(g.Player)).OrderByDescending(p => g.GuardsOf(p.id).Count).First();
                var prima = g.GuardsOf(port.id).Count; double t = 0, girata = 0, fermo = 0, h = g.Player.heading; var nan = false;
                for (; t < 300 && g.GuardsOf(port.id).Count > 0; t += Passo)
                {
                    if (!g.Player.chasing) g.Attack(g.GuardsOf(port.id).OrderBy(s => M.Distance(s, g.Player)).First().id);
                    g.Step(Passo); g.world.events.Clear();
                    girata += Math.Abs(M.AngleDelta(h, g.Player.heading)); h = g.Player.heading;
                    nan |= double.IsNaN(g.Player.x) || g.world.ships.Exists(s => double.IsNaN(s.x) || double.IsNaN(s.heading));
                }
                Dice($"porto nemico {port.name}, {prima} difese, squadra {squadra}", g.GuardsOf(port.id).Count == 0 && !nan, $"in {t:0} s, girata {girata / 6.28:0.0} giri, restano {g.GuardsOf(port.id).Count} {(nan ? "NAN" : "")}");
            }
        // 8. Un mostro, e la squadra che si dispone attorno a un nemico.
        if (Fai(8))
        for (var seme = 1; seme <= 4; seme++)
        {
            var g = new Game(seme, null, () => 1e12);
            g.SetLevel(6); g.missions.log.met.Add("affonda"); g.SetTrials(new Trials { heal = true, least = .5 }); g.Player.cargo[Good.Ball] = 100000;
            var covo = g.world.lairs.OrderBy(l => M.Distance(new Pt(l.x, l.z), g.Player)).First();
            g.Hunt(null, covo.id); double t = 0; var visto = false; var colpi = 0;
            for (; t < 400; t += Passo)
            {
                g.Step(Passo);
                colpi += g.world.events.Count(e => e.type == EventType.Fire && e.shipId == g.world.playerId); g.world.events.Clear();
                if (g.Opponent?.IsBeast == true) visto = true; else if (visto) break;
            }
            Dice($"mostro {seme}", visto && t < 400, $"agganciato {visto}, finito dopo {t:0} s, colpi {colpi}");
            var s = Prepara(seme, 10, 10); s.intero = true; s.g.Grant(1e6);
            var mie = new List<Ship> { s.g.AddHelper(Category.Ward, 10, s.io), s.g.AddHelper(Category.Bomb, 10, s.io), s.g.AddHelper(Category.Ward, 10, s.io) }.Where(x => x != null).ToList();
            foreach (var m in mie) { m.At = new Pt(s.io.x + s.g.world.ships.IndexOf(m) % 3 * 9 - 12, s.io.z - 14); m.docked = false; m.cargo[Good.Ball] = 90000; s.g.Order(m.id, new Post(PostKind.Follow, 0)); }
            s.g.Attack(s.lui.id); s.Passa(35);
            var tutte = new List<Ship>(mie) { s.io };
            var stretto = 360.0;
            foreach (var a in tutte) foreach (var b in tutte) if (a != b) stretto = Math.Min(stretto, Math.Abs(M.AngleDelta(M.HeadingTo(s.lui, a), M.HeadingTo(s.lui, b))) * 57.3);
            Dice($"squadra di {mie.Count} {seme}", mie.All(m => m.latched && s.g.Bears(m, s.lui) && Math.Abs(m.speed) + Math.Abs(m.slide) < 1), $"angolo più stretto {stretto:0}°, distanze {string.Join(" ", tutte.Select(m => $"{M.Distance(m, s.lui) / Data.StatsFor(m).range:0.00}{(m.latched ? "" : "x")}[v{m.speed:0.0}/{m.slide:0.0} meta {(m.spot is Pt q ? M.Distance(m, q) : -1):0} tiro {s.g.Bears(m, s.lui)}]"))}");
        }
        // 9. Chiudere il gioco a metà scontro e durante la fuga.
        if (Fai(9))
        for (var seme = 1; seme <= 4; seme++)
        {
            var s = Prepara(seme, 8, 8); s.intero = true;
            s.g.Attack(s.lui.id); s.Passa(40, () => s.lui.duel != null && s.io.latched); s.Passa(5); s.intero = false;
            if (seme > 2) { s.lui.hp = Data.StatsFor(s.lui).maxHp * .24; s.Passa(.2); }
            var letto = SaveText.Read(SaveText.Write(s.g.Save(), 0), out var guasto).game;
            var d = new Game(1, letto, () => 1e12); d.missions.log.met.Add("affonda");
            var lui = d.world.ShipBy(d.Player.targetId);
            var bene = guasto == null && lui?.duel != null && lui.duel.stance == s.lui.duel.stance && M.Distance(lui.duel.origin, s.lui.duel.origin) < .1 && lui.duel.fled == s.lui.duel.fled;
            for (var i = 0; i < 60; i++) d.Step(Passo);
            Dice($"salvataggio {seme}", bene && d.Player.latched, $"{s.lui.duel.stance} {lui?.duel?.stance} agganciato {d.Player.latched}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : $"{male} COSE DA GUARDARE");
    }
}
