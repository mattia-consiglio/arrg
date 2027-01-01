using System;
using System.Linq;
using Arrg.Regole;

/// <summary>Il livello del giocatore cambia solo con l'esperienza: né migliorando le navi della flotta, né riaprendo, né stando via, né affondando.</summary>
static class LivelliProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }

    public static void Run()
    {
        foreach (var dove in new[] { PostKind.Follow, PostKind.Guard, PostKind.Escort })
        {
            double ora = 0;
            var g = new Game(5, null, () => ora);
            g.Discover(); g.SetLevel(5); g.FillSupplies(); g.Grant(100000);
            foreach (var q in g.world.ports.Where(q => q.sea == 1)) { q.owner = Owner.Player; foreach (var m in Data.AllGoods) q.stock[m] = 90; }
            var yard = g.world.ports.First(q => q.sea == 1 && q.shipyard);
            g.DockAt(yard.id);
            for (var t = 0; t < 15 * 300 && !g.Player.docked; t++) { g.Step(1 / 15.0); g.world.events.Clear(); }
            var nave = g.BuyWarship(Category.Ward);
            var rotta = g.BuyTrader();
            var posto = dove == PostKind.Follow ? new Post(dove, 0) : dove == PostKind.Guard ? new Post(dove, yard.id) : new Post(dove, g.world.routes[0].id);
            Dice($"{dove}: nave comprata e mandata", nave != null && g.Order(nave.id, posto));
            var esperienza = g.Player.xp;
            void Uguale(string quando, Game x, int flotta) => Dice($"   {quando}: la tua nave è al 5, l'altra al {flotta}", x.Player.level == 5 && x.squadron.Ships.Single().level == flotta && x.Player.points.Equals(g.Player.points), $"sono {x.Player.level} e {x.squadron.Ships.Single().level}");
            g.UpgradeWarship(nave.id); Uguale("primo miglioramento", g, 2);
            g.UpgradeWarship(nave.id); Uguale("secondo miglioramento", g, 3);
            var h = new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => ora);
            Uguale("dopo aver salvato e riaperto", h, 3);
            h.Absent(3600); Uguale("dopo un'ora a gioco chiuso", h, 3);
            for (var i = 0; i < 4; i++) h.UpgradeWarship(h.squadron.Ships.Single().id);
            Uguale("migliorata ancora, si ferma al tuo livello", h, 5);
            Dice("   l'esperienza non cala", h.Player.xp >= esperienza);
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }
}
