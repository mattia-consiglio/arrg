using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;

namespace Prove
{
    /// <summary>L'inizio più facile, giocato da solo: prima nave, molo, sconfitta voluta, recupero. Poi i limiti che tornano al livello 4.</summary>
    static class LezioneProva
    {
        static int errori;
        static void Vero(bool si, string cosa) { if (!si) { errori++; Console.WriteLine("   NO: " + cosa); } }

        static bool Fino(Game g, double secondi, Func<bool> basta, Action ogni = null)
        {
            for (var t = 0.0; t < secondi; t += 1 / 30.0)
            {
                if (basta()) return true;
                ogni?.Invoke();
                if (g.ambush?.Talks == true) { Console.WriteLine($"   {g.world.time:0} s: conversazione {g.ambush.Talk}, vita {100 * g.Player.hp / Data.StatsFor(g.Player).maxHp:0}%, distanza {M.Distance(g.Player, g.world.ShipBy(g.ambush.foe)):0.0}"); g.GoOn(); }
                g.Step(1 / 30.0);
                foreach (var e in g.world.events) if (e.type == EventType.Lesson) Console.WriteLine($"   {g.world.time:0} s: {(e.flag ? "affondato" : "arriva la nave di livello 6")}");
                g.world.events.Clear();
            }
            return basta();
        }

        public static void Run(int seme)
        {
            Console.WriteLine("seme " + seme);
            var g = new Game(seme);
            var m = g.missions;
            void Verso(Pt p) { if (g.Player != null && (g.Player.path.Count == 0 || M.Distance(g.Player.path[g.Player.path.Count - 1], p) > 8)) g.SailTo(p); }
            Vero(Fino(g, 60, () => m.log.met.Contains("salpa"), () => { if (m.Current?.aim(g) is Aim a) Verso(a.at); }), "prende il largo");
            var minima = 1.0;
            Vero(Fino(g, 120, () => m.log.met.Contains("affonda"), () =>
            {
                if (g.Player == null) { minima = 0; return; }
                minima = Math.Min(minima, g.Player.hp / Data.StatsFor(g.Player).maxHp);
                if (g.Player.targetId == null && m.Current.aim(g)?.shipId is int id) g.Attack(id); else if (g.Player.targetId == null) Verso(m.Current.aim(g).at);
            }), "affonda la prima nave");
            Console.WriteLine($"   prima nave affondata a {g.world.time:0} s, vita minima {minima * 100:0}%");
            Vero(minima > .3, "la prima nave non deve quasi affondarlo");
            Vero(Fino(g, 120, () => m.log.met.Contains("bottino"), () => { if (m.Current.aim(g) is Aim a) Verso(a.at); }), "raccoglie");
            Vero(Fino(g, 200, () => m.log.met.Contains("porto"), () => { if (g.Player != null && !g.Player.docked && g.Player.dockPort == null) g.DockAt(g.NearestPort().id); }), "si ripara al molo");
            Vero(m.Current?.id == Missions.Defeat, "tocca alla lezione, invece " + m.Current?.id);
            g.Player.gold = 101; g.Player.cargo[Good.Plank] = 5;
            var (oro, livello, prima) = (g.Player.gold, g.Player.level, g.Player.cargo.Copy());
            var inizio = g.world.time;
            var primaDellaScena = SaveText.Write(g.Save(), 0);
            Vero(Fino(g, 120, () => g.Player == null, () => { if (g.Sheltered) Verso(m.Current.aim(g).at); }), "affonda");
            // Ogni passo della scena, chiudendo e riaprendo lì: mai perdite doppie, mai un nemico rimasto in giro.
            foreach (var quando in Enum.GetValues(typeof(Ambush.Part)).Cast<Ambush.Part>())
                foreach (var salta in new[] { false, true })
                {
                    var q = new Game(seme, SaveText.Read(primaDellaScena, out _).game);
                    if (!Fino(q, 60, () => q.ambush?.part == quando && q.ambush.time > .05, () => { if (q.ambush == null && q.Sheltered && q.Player.path.Count == 0) q.SailTo(q.missions.Current.aim(q).at); })) continue;
                    Console.WriteLine($"   -- {quando} {(salta ? "salta" : "riapre")}, oro {q.Player?.gold}");
                    if (salta) { if (!q.ambush.CanSkip) continue; q.SkipAmbush(); }
                    else q = new Game(seme, SaveText.Read(SaveText.Write(q.Save(), 0), out _).game);
                    Vero(Fino(q, 90, () => q.missions.Teaching && !q.missions.AwaitsDefeat && q.Player != null && q.ambush == null), $"{quando} {(salta ? "saltando" : "riaprendo")}: la scena finisce: {q.ambush?.part} {q.missions.Current?.id} {q.Player?.hp} riparo {q.shelter} al sicuro {q.Sheltered}");
                    if (q.Player == null) continue;
                    Vero(q.Player.gold == 50 && q.world.barrels.Where(b => b.lesson).Sum(b => b.gold) == 51, $"{quando} {(salta ? "saltando" : "riaprendo")}: oro {q.Player.gold}, in mare {q.world.barrels.Where(b => b.lesson).Sum(b => b.gold)}");
                    Vero(q.InSafeWater(q.Player) && !q.world.ships.Exists(x => x.level == 6 && x.owner == Owner.Enemy && x.brawler), $"{quando}: in porto, senza avversario");
                    Vero(q.world.barrels.Where(b => b.lesson).All(b => M.Distance(b.At, q.NearestPort().dock) < q.NearestPort().safeRadius + 75), $"{quando}: barili vicini al porto");
                }
            Console.WriteLine($"   dal molo alla sconfitta {g.world.time - inizio:0} s");
            var persi = g.world.barrels.FindAll(b => b.own);
            Vero(persi.Sum(b => b.gold) == 51, "oro in mare " + persi.Sum(b => b.gold));
            // Chiudendo il gioco adesso non si perde niente.
            Vero(Fino(g, 10, () => g.Player != null), "riparte");
            var salvata = new Game(seme, SaveText.Read(SaveText.Write(g.Save(), 0), out _).game);
            Vero(salvata.world.barrels.Count(b => b.own) == persi.Count && salvata.missions.Teaching && !salvata.missions.AwaitsDefeat, "i barili restano nel salvataggio");
            Vero(g.Player.level == livello && g.Player.gold == 50, $"livello {g.Player.level}, oro {g.Player.gold}");
            // Anche se ci mette tanto.
            var resta = persi.Count;
            Fino(g, 1000, () => false);
            Vero(g.world.barrels.Count(b => b.own) == resta, "i barili aspettano");
            Vero(!g.world.ships.Exists(s => s.level == 6 && s.owner == Owner.Enemy && M.Distance(s, g.Player) < 150 && s.targetId == g.Player.id), "la nave di livello 6 se ne va");
            inizio = g.world.time;
            var affondato = false;
            Vero(Fino(g, 200, () => m.log.met.Contains(Missions.Defeat), () => { affondato |= g.Player == null; if (m.Current.aim(g) is Aim a) Verso(a.at); }), "riprende tutto, restano " + g.world.barrels.Count(b => b.own));
            Console.WriteLine($"   recupero in {g.world.time - inizio:0} s{(affondato ? ", affondando di nuovo" : "")}, oro {g.Player?.gold}, carico {Progress.CargoUsed(g.Player.cargo):0}/{Data.StatsFor(g.Player).hold:0}, poi {m.Current?.id}");
            Vero(g.Player.gold >= oro, "oro ripreso " + g.Player.gold);
            foreach (var id in Data.AllGoods) Vero(id == Good.Food || id == Good.Water || id == Good.Rum || g.Player.cargo[id] >= prima[id] - 12 && (id != Good.Plank || g.Player.cargo[id] >= 5), $"{id}: {g.Player.cargo[id]} di {prima[id]}");
            // Premi oltre la stiva fino al livello 3, non dal 4; ciò che c'è già resta.
            g.Player.cargo[Good.Plank] += 60;
            var con = m.Owed.Find(q => q.reward.goods.Length > 0);
            if (con != null)
            {
                Vero(m.Problem(con).kind == ClaimProblem.None, "premio oltre la stiva");
                g.Player.level = 4;
                Vero(m.Problem(con).kind == ClaimProblem.Hold, "dal livello 4 la stiva conta");
            }
            g.Player.level = 4; g.Player.points = new StatPoints(0, 0, 0);
            var pieno = Progress.CargoUsed(g.Player.cargo);
            Vero(g.CheckPoints(new StatPoints(1, 0, 0)) == PointsProblem.None, "punti con la stiva troppo piena");
            Fino(g, 5, () => false);
            Vero(g.Player.cargo[Good.Plank] > 59 && pieno > Data.StatsFor(g.Player).hold, "carico in più tenuto");
            // Partita già avanti: niente lezione.
            var log = new MissionLog { met = { "salpa", "affonda", "bottino", "porto", "rinforza" }, known = Missions.All.Select(q => q.id).Where(q => q != Missions.Defeat).ToList() };
            var vecchia = g.Save(); vecchia.missions = log; vecchia.player.level = 2;
            var ripresa = new Game(seme, vecchia);
            Vero(ripresa.missions.log.met.Contains(Missions.Defeat) && ripresa.missions.Owed.TrueForAll(q => q.id != Missions.Defeat), "chi è avanti non la rifà");
            Console.WriteLine(errori == 0 ? "   tutto bene" : $"   {errori} errori");
            if (errori > 0) Environment.ExitCode = 1;
            errori = 0;
        }
    }
}
