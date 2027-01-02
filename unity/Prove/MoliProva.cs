using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;

namespace Prove
{
    /// <summary>Partite a caso: quante volte uno scafo sta sopra un pontile, e se la nave riesce ancora ad attraccare ovunque.</summary>
    static class MoliProva
    {
        public static void Run(int seed, double seconds, bool solid)
        {
            Quay.Solid = solid;
            var game = new Game(seed, null, () => 1.8e12);
            Traccia.Seed(seed);
            long seen = 0, over = 0;
            double worst = 0;
            void Look()
            {
                foreach (var s in game.world.ships)
                {
                    if (s.category == Category.Tower || s.IsBeast) continue;
                    seen++;
                    foreach (var p in game.world.ports)
                    {
                        var deep = Quay.PierOverlap(p, s, out _, 0);
                        if (deep < 0.05) continue;
                        over++;
                        worst = Math.Max(worst, deep);
                    }
                }
            }
            for (var i = 1; i <= seconds * 30; i++)
            {
                game.Step(1 / 30.0);
                Look();
                // I comandi a caso spostano anche le navi di colpo: si guarda prima.
                if (i % 45 == 0) Traccia.Command(game);
                game.world.events.Clear();
            }
            // Attracchi: da otto direzioni attorno a ogni porto proprio, con navi piccole e grandi.
            var tries = 0;
            var slow = new List<string>();
            var longest = 0.0;
            foreach (var level in new[] { 1, 8, 20 })
            {
                var g = new Game(seed, null, () => 1.8e12);
                foreach (var port in g.world.ports.Where(p => g.world.seas[Chart.SeaAt(p.dock) - 1].open).Take(8).ToList())
                {
                    port.owner = Owner.Player;
                    g.world.ships.RemoveAll(s => s.owner == Owner.Enemy);
                    for (var k = 0; k < 8; k++)
                    {
                        g.SetLevel(level);
                        var me = g.Player;
                        me.docked = false; me.dockPort = null; me.path.Clear();
                        me.hp = Data.StatsFor(me).maxHp;
                        var a = k * Math.PI / 4;
                        me.At = g.navigator.NearestSea(new Pt(port.dock.x + 30 * Math.Sin(a), port.dock.z + 30 * Math.Cos(a)));
                        me.heading = k * 2.1;
                        g.DockAt(port.id);
                        tries++;
                        var t = 0;
                        for (; t < 90 * 30; t++)
                        {
                            g.Step(1 / 30.0);
                            g.world.events.Clear();
                            foreach (var p in g.world.ports) { var deep = Quay.PierOverlap(p, me, out _, 0); if (deep >= 0.05) { over++; worst = Math.Max(worst, deep); } }
                            if (me.docked && M.Distance(me, Quay.BerthAt(g.world.islands, port, me)) < 0.5 && Math.Abs(M.AngleDelta(me.heading, port.dockHeading)) < 0.1) break;
                        }
                        longest = Math.Max(longest, t / 30.0);
                        if (t == 90 * 30) slow.Add($"porto {port.id} livello {level} da {k} in {Quay.FromPier(port, me)} attraccata {me.docked}");
                    }
                }
            }
            Console.WriteLine($"seme {seed} moli {(solid ? "solidi" : "come nel browser")}: {over} volte su un molo su {seen}, al massimo {worst:0.00} m; attracchi {tries - slow.Count}/{tries}, il piu lento {longest:0} s");
            foreach (var s in slow.Take(6)) Console.WriteLine("  non arrivata: " + s);
        }
    }
}
