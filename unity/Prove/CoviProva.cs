using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Arrg.Regole;

/// <summary>I covi del primo mare: due, deboli, e lontani da ogni rotta diretta tra i porti e verso i varchi. Le rotte sono quelle che il gioco fa navigare davvero.</summary>
static class CoviProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; if (!bene || nota != "") Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }

    /// <summary>Le rotte vere: tra tutti i posti barca di ogni coppia di porti, e fino ai varchi, chieste al navigatore della partita.</summary>
    static List<(Pt from, Pt to)> Rotte(Game g, int posti)
    {
        var porti = g.world.ports.Where(p => p.sea == 1).ToList();
        var tratti = new List<(Pt, Pt)>();
        void Segna(Pt da, Pt a) { foreach (var p in g.navigator.Find(da, a)) { tratti.Add((da, p)); da = p; } }
        Pt Molo(Port p, int k) => g.navigator.NearestSea(Quay.TraderBerth(g.world.islands, p, k));
        for (var k = 0; k < posti; k++)
            foreach (var a in porti)
            {
                foreach (var b in porti) if (a != b) Segna(Molo(a, k), Molo(b, k));
                // Dove una nave passa un varco: la bocca da cui esce e quella da cui entra, ognuna sulla sua mano.
                foreach (var s in Chart.SidesOf(1).Where(s => s.beyond == 2)) foreach (var v in Chart.Gates) foreach (var mano in new[] { 9, -9 })
                {
                    var bocca = new Pt(s.dx * 585 + Math.Abs(s.dz) * v - s.dz * mano, s.dz * 585 + Math.Abs(s.dx) * v + s.dx * mano);
                    if (mano > 0) Segna(Molo(a, k), bocca); else Segna(bocca, Molo(a, k));
                }
            }
        return tratti;
    }

    public static void Run(string[] file)
    {
        var semi = Environment.GetEnvironmentVariable("SOLO") is string solo ? solo.Split(',').Select(long.Parse).ToList() : new List<long> { 0, 942599123 };
        if (semi.Count == 2) for (var k = 1; k <= 12; k++) semi.Add(k);
        for (var k = 0; semi.Count > 3 && k < 400 && semi.Count < 40; k++) { var s = Worlds.Pick(k * 7919); if (!semi.Contains(s)) semi.Add(s); }
        double minimo = 1e9, piu = 0; int stretti = 0; long lento = 0;
        foreach (var seme in semi)
        {
            var orologio = Stopwatch.StartNew();
            var g = new Game(seme, null, () => 0); orologio.Restart(); Monsters.PlaceHomeLairs(Atlas.First); lento = Math.Max(lento, orologio.ElapsedMilliseconds);
            var covi = g.world.lairs.Where(l => l.sea == 1).ToList();
            var tratti = Rotte(g, 10);
            Dice($"{seme}: due covi di livello 1 e 2", covi.Count == 2 && covi[0].level == 1 && covi[1].level == 2, covi.Count == 2 ? "" : $"sono {covi.Count}");
            foreach (var c in covi)
            {
                var vicina = tratti.Min(t => Geo.FromLine(c.At, t.from, t.to)) - c.r;
                minimo = Math.Min(minimo, vicina); piu = Math.Max(piu, M.Distance(c.At, g.world.ports[0].dock)); if (c.r < 34) stretti++;
                if (vicina < 28) { var t = tratti.OrderBy(t => Geo.FromLine(c.At, t.from, t.to)).First(); Console.WriteLine($"   covo {c.x:0} {c.z:0} r {c.r}, tratto {t.from.x:0.0} {t.from.z:0.0} -> {t.to.x:0.0} {t.to.z:0.0}, nascita {seme} mari {g.world.seas.Count}"); foreach (var q in g.world.ports.Where(p => p.sea == 1)) Console.Write($"{q.dock.x:0} {q.dock.z:0}; "); Console.WriteLine(); }
                Dice($"{seme}: covo {c.id} fuori da ogni rotta", vicina >= 28, vicina >= 28 ? "" : $"a {vicina:0.0} m dalla rotta");
            }
        }
        Console.WriteLine($"{semi.Count} mari: la rotta più vicina passa a {minimo:0.0} m dall'orlo del covo, il covo più lontano è a {piu:0} m dal porto di partenza, {stretti} covi ristretti, posarli costa al massimo {lento} ms");
        // Cinque giorni interi: chi emerge nel primo mare, di giorno e di notte, e quanto disturba un mercantile.
        var h = new Game(942599123, null, () => 0);
        var visti = new SortedSet<string>(); var forte = 0;
        h.Discover(); h.SetLevel(3); h.FillSupplies(); h.Grant(100000);
        foreach (var q in h.world.ports.Where(q => q.sea == 1)) { q.owner = Owner.Player; foreach (var m in Data.AllGoods) if (m != Good.Scale) q.stock[m] = 90; }
        var yard = h.world.ports.First(q => q.sea == 1 && q.shipyard); h.DockAt(yard.id);
        for (var t = 0; t < 15 * 300 && !h.Player.docked; t++) { h.Step(1 / 15.0); h.world.events.Clear(); }
        var rotta = h.BuyTrader(); var merce = h.fleet.ShipOf(h.world.routes[0]);
        var covo = h.world.lairs.First(l => l.sea == 1); var toccato = false;
        for (var t = 0; t < 15 * 480 * 5; t++)
        {
            if (merce != null && h.world.ShipBy(merce.id) != null && t % 150 == 0) { merce.x = covo.x + 6; merce.z = covo.z; }
            h.Step(1 / 15.0); h.world.events.Clear();
            foreach (var s in h.world.ships) if (s.IsBeast && Chart.SeaAt(s.At) == 1) { visti.Add($"{s.category} {s.level} {(Monsters.IsNight(h.world.time) ? "notte" : "giorno")}"); forte = Math.Max(forte, s.level); toccato |= s.targetId == merce?.id; }
        }
        Dice("in cinque giorni solo mostri di livello 1 e 2", forte <= 2 && visti.Count > 2, string.Join(", ", visti));
        Dice("nessun mostro attacca un mercantile messo in mezzo al covo", merce != null && !toccato, merce == null ? "mercantile non comprato" : "");
        Dice("la corazza di scaglie aspetta il secondo mare", h.GearLocked(GearId.Armour) && !h.BuyGear(GearId.Armour));
        foreach (var f in file)
        {
            var save = SaveText.Read(SaveText.Write(new Game(5, null, () => 0).Save(), 0), out _).game;
            var testo = File.ReadAllText(f); var prima = SaveText.Read(testo, out _).game; var g = new Game(1, prima, () => 0);
            var h2 = new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0);
            Dice("   riaperta, i covi sono gli stessi", h2.world.lairs.Where(l => l.sea == 1).Select(l => (l.x, l.z, l.r, l.level)).SequenceEqual(g.world.lairs.Where(l => l.sea == 1).Select(l => (l.x, l.z, l.r, l.level))), "sì");
            Dice($"partita già iniziata {Path.GetFileName(f)}: due covi", g.world.lairs.Count(l => l.sea == 1) == 2, $"{g.world.ports.Count(p => p.owner == Owner.Player)} porti, livello {g.Player.level}, mostri battuti {g.world.tally.beasts}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }

    /// <summary>La mappa del primo mare in un testo per disegnarla: terre, porti, rotte e covi, i nuovi e quelli di prima.</summary>
    public static void Mappa(long seme, string file, string salvata = null)
    {
        var g = salvata == null ? new Game(seme, null, () => 0) : new Game(1, SaveText.Read(File.ReadAllText(salvata), out _).game, () => 0);
        using var w = new StreamWriter(file);
        string N(double v) => v.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture);
        foreach (var i in g.world.islands.Where(i => i.sea == 1)) foreach (var c in i.land) w.WriteLine($"terra {N(c.x)} {N(c.z)} {N(c.r)}");
        foreach (var (a, b) in Rotte(g, 1)) w.WriteLine($"rotta {N(a.x)} {N(a.z)} {N(b.x)} {N(b.z)}");
        foreach (var p in g.world.ports.Where(p => p.sea == 1)) w.WriteLine($"porto {N(p.dock.x)} {N(p.dock.z)} {p.name}");
        foreach (var l in g.world.lairs.Where(l => l.sea == 1)) w.WriteLine($"covo {N(l.x)} {N(l.z)} {N(l.r)} {l.level}");
        var mare = g.world.seas[0];
        foreach (var l in Monsters.PlaceLairs(mare.map, mare.generated ? Atlas.Generate(mare.map, mare.rules, 1, mare.plan) : Atlas.First)) w.WriteLine($"prima {N(l.x)} {N(l.z)} {N(l.r)} {l.level}");
    }
}
