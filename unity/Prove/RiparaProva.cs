using System;
using System.Linq;
using System.Reflection;
using Arrg.Regole;

/// <summary>Le navi della flotta abbattute non si perdono: aspettano in porto, si riparano, e riprendono il loro compito.</summary>
static class RiparaProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static void Passa(Game g, double s) { for (; s > 0; s -= 1 / 30.0) { g.Step(1 / 30.0); g.world.events.Clear(); } }
    static Game Nuova()
    {
        var g = new Game(6, null, () => 0.5);
        g.missions.log.met.AddRange(new[] { "salpa", "affonda", "bottino", "porto", "sconfitta" });
        g.SetLevel(6);
        foreach (var p in g.world.ports.Where(p => p.sea == 1).Take(3)) { p.owner = Owner.Player; p.levels[(int)WorksId.Store] = 5; foreach (var b in new[] { Good.Plank, Good.Ingot, Good.Cannon, Good.Cloth }) p.stock[b] = 40; }
        g.world.ships.RemoveAll(s => s.owner == Owner.Enemy);
        g.world.respawns.Clear();
        g.Player.gold = 20000;
        return g;
    }
    static void Ormeggia(Game g, Port p) { g.Player.At = p.dock; g.Player.docked = true; g.Player.dockPort = p.id; g.Player.path.Clear(); }
    static Game Riapri(Game g) => new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0.5);

    public static void Run()
    {
        // I prezzi della tabella.
        {
            var g = Nuova();
            string Costo(Category c, int l) { var (o, m) = ((double, System.Collections.Generic.List<Material>))typeof(Game).GetMethod("MendCost", BindingFlags.NonPublic | BindingFlags.Instance).Invoke(g, new object[] { new Ship { category = c, level = l } }); return $"{o}: " + string.Join(", ", m.Select(x => $"{x.amount} {x.good}")); }
            foreach (var (c, l, atteso) in new[] { (Category.Cargo, 1, "73: 2 Plank"), (Category.Ward, 1, "87: 3 Plank"), (Category.Bomb, 3, "197: 3 Plank"), (Category.Ward, 6, "470: 8 Plank, 2 Ingot"), (Category.Bomb, 8, "747: 12 Plank, 2 Cannon") }) Dice($"costo {c} {l}", Costo(c, l) == atteso, Costo(c, l));
        }
        // La squadra.
        {
            var g = Nuova();
            var porti = g.OwnPorts;
            var nave = g.Enlist(Category.Ward, 6);
            nave.At = new Pt(g.Player.x + 120, g.Player.z); nave.cargo[Good.Rum] = 5;
            g.Wreck();
            var l = g.LaidBy(nave.id);
            Dice("abbattuta: è in porto, non in mare", l != null && !g.world.ships.Contains(nave) && g.squadron.Ships.Count == 0 && g.Warships == 1);
            Dice("   nel porto più vicino, in acqua, lontana dal molo", M.Distance(l.ship, g.world.PortBy(l.portId).dock) is var d && d > 17 && d < 75 && Geo.ShoreDistance(g.world.islands, l.ship.At) >= 9, $"{d:0} m");
            Dice("   metà del rum nei barili", g.world.barrels.Where(b => b.own && b.good == Good.Rum).Sum(b => b.amount) == 2);
            g.Player.docked = false;
            Dice("   in mare non si ripara", !g.Mend(nave.id) && g.CanMend(nave) == MendProblem.Far);
            var altra = Riapri(g);
            Dice("   chiudendo e riaprendo c'è ancora", altra.world.laid.Count == 1 && altra.world.laid[0].ship.level == 6 && altra.world.laid[0].ship.category == Category.Ward && altra.world.laid[0].ship.post.kind == PostKind.Follow && altra.world.laid[0].portId == l.portId);
            Ormeggia(g, porti.First(p => p.id != l.portId));
            var oro = g.Player.gold; var conto = g.MendQuote(nave);
            Dice("   si ripara da un altro porto", g.Mend(nave.id) && g.world.ships.Contains(nave) && nave.hp == Data.StatsFor(nave).maxHp && g.Player.gold == oro - conto.cost);
            Dice("   e torna a seguire, armata", nave.post?.kind == PostKind.Follow && nave.cargo[Good.Ball] > 0 && g.world.laid.Count == 0);
            // Posto preso nel frattempo.
            g.Wreck();
            for (var i = 0; i < Data.FollowLimit(6); i++) g.Enlist(Category.Bomb, 1);
            Dice("   se il posto è preso difende il porto", g.Mend(nave.id) && nave.post.kind == PostKind.Guard && nave.post.id == l.portId, nave.post.kind.ToString());
            g.Wreck();
            Dice("   tutte insieme", g.world.laid.Count == 1 + Data.FollowLimit(6) && g.MendAll() == 1 + Data.FollowLimit(6) && g.world.laid.Count == 0);
            g.Wreck();
            oro = g.Player.gold;
            Dice("   si vende a metà", g.SellLaid(nave.id) && g.Player.gold - oro == Math.Round(Progress.ShipWorth(Category.Ward, 6) / 2, MidpointRounding.AwayFromZero), $"{g.Player.gold - oro}");
            foreach (var p in g.OwnPorts) foreach (var b in Data.AllGoods) p.stock[b] = 0;
            foreach (var b in Data.AllGoods) g.Player.cargo[b] = 0;
            Dice("   senza assi non si ripara", !g.Mend(g.world.laid[0].ship.id));
        }
        // Un mercantile.
        {
            var g = Nuova();
            var porti = g.OwnPorts;
            Ormeggia(g, porti[0]);
            var nave = g.Enlist(Category.Cargo, 4);
            var r = g.world.RouteOf(nave.id);
            r.stops = new System.Collections.Generic.List<Stop> { new Stop(porti[0].id, Good.Plank), new Stop(porti[1].id) };
            g.Wreck();
            Passa(g, 60);
            Dice("mercantile: senza riparazione automatica aspetta", g.LaidBy(nave.id) != null && g.Traders == 1 && g.world.routes.Contains(r));
            var altra = Riapri(g);
            Dice("   riaprendo la rotta è ancora sua", altra.world.laid.Count == 1 && altra.world.RouteOf(altra.world.laid[0].ship.id)?.stops.Count == 2);
            Dice("   riparato riprende la rotta", g.Mend(nave.id) && g.fleet.ShipOf(r) == nave);
            Passa(g, 30);
            Dice("   e si muove", nave.path.Count > 0 || r.waiting != null || nave.speed > 0);
            r.renew = true; r.losses = 0;
            g.Wreck();
            Passa(g, 30); var prima = g.LaidBy(nave.id) != null;
            Passa(g, 15);
            Dice("   con la riparazione automatica, dopo 40 secondi", prima && g.LaidBy(nave.id) == null && g.fleet.ShipOf(r) == nave);
            g.Wreck();
            Passa(g, 60);
            Dice("   due volte di fila: si ferma", g.LaidBy(nave.id) != null && r.losses == 2);
            Dice("   a mano riparte il conto", g.Mend(nave.id) && r.losses == 0);
            g.Wreck();
            g.Absent(300);
            Dice("   anche a gioco chiuso", g.LaidBy(nave.id) == null && g.fleet.ShipOf(r) == nave);
        }
        // Una guardia, a flotta piena e sotto assalto.
        {
            var g = Nuova();
            var porto = g.OwnPorts[1];
            Ormeggia(g, g.OwnPorts[0]);
            var nave = g.Enlist(Category.Ward, 3);
            nave.post = new Post(PostKind.Guard, porto.id);
            porto.garrison.ward = 1; porto.garrison.level = 3;
            while (g.Warships < g.WarshipLimit) { var altra = g.Enlist(Category.Bomb, 1); altra.post = new Post(PostKind.Guard, g.OwnPorts[2].id); }
            typeof(Game).GetMethod("Sink", BindingFlags.NonPublic | BindingFlags.Instance).Invoke(g, new object[] { nave, false });
            g.sieges.Launch(porto);
            Dice("guardia: durante un assalto non si ripara", g.world.siege != null && g.CanMend(nave) == MendProblem.Siege && !g.Mend(nave.id));
            Passa(g, 50);
            Dice("   nemmeno da sola", g.world.siege == null || g.LaidBy(nave.id) != null);
            g.world.siege = null; g.world.Remove(s => s.raids != null); porto.garrison.losses = 0;
            var quante = g.Warships;
            Passa(g, 50);
            Dice("   poi si ripara da sola, a flotta piena", g.LaidBy(nave.id) == null && nave.post.id == porto.id && g.Warships == quante, $"{g.Warships} su {g.WarshipLimit}");
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }
}
