using System;
using System.Linq;
using System.Reflection;
using Arrg.Regole;

/// <summary>Chi affonda tiene livello, punti e potenziamenti; metà di oro e merci resta a bordo, l'altra metà resta in mare per 15 minuti.</summary>
static class AffondaProva
{
    static int male;
    static void Dice(string cosa, bool bene, string nota = "") { if (!bene) male++; Console.WriteLine($"{(bene ? "bene " : "MALE ")} {cosa} {nota}"); }
    static void Passa(Game g, double s) { for (; s > 0; s -= 1 / 30.0) { g.Step(1 / 30.0); g.world.events.Clear(); } }

    public static void Run()
    {
        foreach (var livello in new[] { 2, 4, 9, 20 })
        {
            var g = new Game(livello, null, () => 0);
            g.missions.log.met.AddRange(new[] { "salpa", "affonda", "bottino", "porto", "sconfitta" });
            g.SetLevel(livello);
            var io = g.Player;
            foreach (var id in Data.AllGoods) io.cargo[id] = 0;
            io.freeRespec = false; io.gold = 1001; io.xp = 7; io.gear[0] = 2; io.cargo[Good.Plank] = 9; io.cargo[Good.Rum] = 4;
            var punti = io.points;
            typeof(Game).GetMethod("Sink", BindingFlags.NonPublic | BindingFlags.Instance).Invoke(g, new object[] { io, false });
            var miei = g.world.barrels.Where(b => b.own).ToList();
            Dice($"livello {livello}: metà dell'oro in mare", miei.Sum(b => b.gold) == 501 && miei.All(b => b.life == 900), $"{miei.Sum(b => b.gold)}");
            Dice("   metà delle merci in mare", miei.Where(b => b.good == Good.Plank).Sum(b => b.amount) == 4 && miei.Where(b => b.good == Good.Rum).Sum(b => b.amount) == 2);
            // Qui la nave affonda davanti al porto dove rinasce: i barili si spostano al largo, se no li riprende subito.
            foreach (var b in g.world.barrels) b.x += 400;
            for (var t = 0; t < 30 && g.Player == null; t++) Passa(g, 1);
            io = g.Player;
            Dice("   livello, esperienza, punti e cannoni restano", io.level == livello && io.xp == 7 && io.points.Equals(punti) && io.gear[0] == 2 && !io.freeRespec, $"livello {io.level}");
            Dice("   metà a bordo", io.gold == 500 && io.cargo[Good.Plank] >= 5, $"oro {io.gold}, assi {io.cargo[Good.Plank]}");
            var salvata = new Game(1, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game, () => 0);
            Dice("   i barili restano nel salvataggio con il loro tempo", salvata.world.barrels.Count(b => b.own) == miei.Count && salvata.world.barrels.Where(b => b.own).All(b => b.life > 850 && b.life < 900));
            Passa(g, 850 - g.world.time % 1);
            Dice("   dopo 14 minuti ci sono ancora", g.world.barrels.Count(b => b.own) == miei.Count);
            Passa(g, 60);
            Dice("   dopo 15 minuti sono a fondo", !g.world.barrels.Exists(b => b.own));
        }
        Console.WriteLine(male == 0 ? "TUTTO BENE" : male + " COSE NON VANNO");
    }
}
