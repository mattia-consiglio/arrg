using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>Che cosa è successo a gioco chiuso.</summary>
    public sealed class Absence
    {
        /// <summary>Secondi passati, e quanti di questi hanno lavorato porti e mercantili.</summary>
        public double seconds, worked;
        /// <summary>Oro portato dalle rotte e oro speso dal cantiere per rifare le navi perse.</summary>
        public double sold, spent;
        /// <summary>Mercantili affondati e rifatti.</summary>
        public int lost, rebuilt;
        /// <summary>Il porto in cui la nave è arrivata mentre non c'era nessuno.</summary>
        public int? reached;
        /// <summary>La nave ha viaggiato, o è rimasta in una battaglia che riprende adesso.</summary>
        public bool sailed, battle;
    }

    /// <summary>Un nemico con cui si stava combattendo quando si è chiuso il gioco.</summary>
    public sealed class SavedFoe
    {
        public Category category;
        public int level;
        public double x, z, heading, hp, speed, reload, aggro, dash, homeX, homeZ, roam;
        public int? guards;
        public bool fierce, brawler, chasing;
        /// <summary>Mirava al giocatore, o era il giocatore a mirare a lui.</summary>
        public bool hunts, hunted;
        /// <summary>La sua zona e la sua fuga.</summary>
        public Duel duel;
    }

    /// <summary>Una battaglia rimasta a metà.</summary>
    public sealed class SavedBattle
    {
        public List<SavedFoe> foes = new List<SavedFoe>();
        public double reload, dash, speed;
        public bool chasing;
    }

    public sealed partial class Game
    {
        /// <summary>Oltre questi secondi l'orologio va avanti lo stesso, ma porti e mercantili si fermano: i magazzini sono pieni da un pezzo.</summary>
        public const double LongestAbsence = 7 * 86_400;
        /// <summary>A gioco chiuso nessuno insegue nessuno.</summary>
        internal bool away;
        /// <summary>La battaglia ferma da riprendere: finché vale, chi combatte non se ne va nemmeno se è cambiata l'ora.</summary>
        bool suspended;

        /// <summary>
        /// Porta il mondo avanti del tempo passato a gioco chiuso, con le regole di sempre: orologio, porti, mercantili, cantiere, viaggio e scorte.
        /// Una sola cosa resta ferma: chi stava combattendo riprende da dove era.
        /// </summary>
        public Absence Absent(double seconds)
        {
            var report = new Absence();
            if (!(seconds > 0)) return report;
            report.seconds = seconds;
            report.battle = suspended || InBattle;
            study.restock = Math.Max(0, study.restock - seconds);
            var start = world.time;
            var player = Player;
            away = true;
            try
            {
                if (player != null && !report.battle) Sail(player, seconds, report);
                world.time = start;
                report.worked = Math.Min(seconds, LongestAbsence);
                Work(report.worked, 0, report);
            }
            finally { away = false; }
            // Una battaglia riprende con la stessa luce: l'orologio arriva fino alla stessa ora di un giorno dopo. Il lavoro conta solo il tempo vero.
            world.time = start + (report.battle ? Math.Ceiling(seconds / Monsters.Day) * Monsters.Day : seconds);
            foreach (var r in world.respawns) r.left -= seconds;
            foreach (var l in world.lairs) if (l.shipId == null) l.left -= seconds;
            foreach (var port in world.ports) port.pace = PaceOf(port, world.time);
            var lead = world.ShipBy(escorting);
            if (lead != null && player != null && !report.battle)
            {
                Shift(player, new Pt(lead.x - M.Sin(lead.heading) * EscortGap, lead.z - M.Cos(lead.heading) * EscortGap));
                player.heading = lead.heading;
            }
            if (player != null) vision.Look(Eyes(), Landfalls());
            world.events.Clear();
            return report;
        }

        /// <summary>Porti e mercantili per tanti secondi, a passi brevi. Con `sea` solo in quel mare, senza rischi.</summary>
        void Work(double seconds, int sea, Absence report)
        {
            const double dt = 5;
            var trips = new Dictionary<Route, Passage>();
            var routes = world.routes.FindAll(r => sea == 0 || world.PortBy(r.stops[0].portId) is Port p && p.owner == Owner.Player && p.sea == sea);
            var captain = Captain;
            var before = captain?.gold ?? 0;
            for (var t = 0.0; t < seconds; t += dt)
            {
                var step = Math.Min(dt, seconds - t);
                world.time += step;
                foreach (var port in world.ports)
                    if (sea != 0 && port.sea != sea) continue;
                    else
                    {
                        if (port.owner == Owner.Player) RunPort(port, step); else Smuggling.Calm(port, step);
                        Market.Calm(port, step);
                    }
                fleet.AwayStep(step, trips, routes, sea == 0, report);
                if (sea != 0) continue;
                if (captain != null)
                {
                    var had = captain.gold;
                    var ships = world.ships.Count;
                    yard.Step(step);
                    report.spent += had - captain.gold;
                    if (world.ships.Count > ships) report.rebuilt++;
                }
                if (world.routes.Exists(r => r.selling)) { SellArrived(); routes.RemoveAll(r => !world.routes.Contains(r)); }
                if (world.events.Count > 200) world.events.Clear();
            }
            fleet.Settle(trips);
            report.sold += (captain?.gold ?? 0) - before + report.spent;
        }

        /// <summary>La nave del giocatore segue la sua rotta, attracca e consuma le scorte come se il gioco fosse aperto. Nessuno la attacca.</summary>
        void Sail(Ship player, double seconds, Absence report)
        {
            const double dt = 1 / 15.0;
            var from = player.At;
            var wasDocked = player.docked;
            player.targetId = null;
            player.chasing = false;
            var length = 0.0;
            var at = player.At;
            foreach (var p in player.path) { length += M.Distance(at, p); at = p; }
            // Se qualcosa la trattiene troppo a lungo si passa oltre: chi sta via non può liberarla.
            var patience = 60 + 4 * length / Math.Max(1, Data.StatsFor(player).speed);
            var goal = at;
            var left = seconds;
            while (left > 0 && (player.path.Count > 0 || player.dockPort != null && !player.docked))
            {
                var step = Math.Min(dt, left);
                left -= step;
                Move(player, step);
                FeedCrew(step);
                if ((patience -= step) > 0) continue;
                Shift(player, goal);
                player.path = new List<Pt>();
                patience = double.PositiveInfinity;
            }
            report.sailed = M.Distance(from, player) > 5;
            if (player.docked && !wasDocked) report.reached = player.dockPort;
            // Fermi: l'umore e le scorte cambiano piano, bastano passi lunghi. Da pari in poi non cambia più niente.
            while (left > 0)
            {
                var step = Math.Min(2, left);
                left -= step;
                var (mood, hp, cargo) = (player.mood, player.hp, Data.Supplies.Sum(id => player.cargo[id]) + Progress.FoodOf(player.cargo));
                if (player.path.Count == 0) Move(player, step);
                FeedCrew(step);
                if (mood == player.mood && hp == player.hp && cargo == Data.Supplies.Sum(id => player.cargo[id]) + Progress.FoodOf(player.cargo) && player.speed == 0) break;
            }
            foreach (var mate in squadron.Mates(new Post(PostKind.Follow, 0)))
                Shift(mate, new Pt(mate.x + player.x - from.x, mate.z + player.z - from.z));
        }

        /// <summary>Mette una nave in un altro punto, in acqua e ferma.</summary>
        void Shift(Ship ship, Pt to)
        {
            ship.At = navigator.NearestSea(to);
            ship.path = new List<Pt>();
            ship.speed = 0;
        }

        SavedBattle BattleNow()
        {
            var player = Player;
            if (player == null || !(suspended || InBattle)) return null;
            var battle = new SavedBattle { reload = player.reloadLeft, dash = player.dash, speed = player.speed, chasing = player.chasing };
            foreach (var s in world.ships)
                if (s.owner == Owner.Enemy && s.category != Category.Tower && (s.targetId == player.id || s.id == player.targetId))
                    battle.foes.Add(new SavedFoe
                    {
                        category = s.category, level = s.level, x = s.x, z = s.z, heading = s.heading, hp = s.hp, speed = s.speed, reload = s.reloadLeft, aggro = s.aggro, dash = s.dash,
                        homeX = s.home.x, homeZ = s.home.z, roam = s.roam, guards = s.guards, fierce = s.fierce, brawler = s.brawler || s.raids != null, chasing = s.chasing,
                        hunts = s.targetId == player.id, hunted = s.id == player.targetId, duel = s.duel,
                    });
            return battle.foes.Count > 0 ? battle : null;
        }

        /// <summary>Rimette in mare chi combatteva, com'era: prende il posto della nave uguale nata con il mondo, o torna apposta.</summary>
        void Resume(SavedBattle battle)
        {
            var player = Player;
            if (battle == null || player == null) return;
            var taken = new HashSet<int>();
            foreach (var old in battle.foes)
            {
                var home = new Pt(old.homeX, old.homeZ);
                var foe = world.ships.Find(s => s.owner == Owner.Enemy && s.category == old.category && s.level == old.level && !taken.Contains(s.id) && M.Distance(s.home, home) < 1);
                if (foe == null && Data.Of(old.category).beast != null) foe = lairs.Recall(home, old.category, old.level);
                if (foe == null)
                {
                    foe = AddShip(Owner.Enemy, new EnemySpawn(old.category, old.level, home.x, home.z, old.roam) { guards = old.guards, fierce = old.fierce });
                    // Non era una nave del posto: affondata, non torna.
                    foe.brawler = true;
                }
                taken.Add(foe.id);
                foe.At = navigator.NearestSea(new Pt(old.x, old.z));
                (foe.heading, foe.speed, foe.reloadLeft, foe.aggro, foe.dash) = (old.heading, old.speed, old.reload, old.aggro, old.dash);
                foe.hp = Math.Max(1, Math.Min(old.hp, Data.StatsFor(foe).maxHp));
                foe.brawler |= old.brawler;
                if (Data.Gentle) foe.duel = old.duel;
                if (old.hunts) (foe.targetId, foe.chasing) = (player.id, old.chasing);
                if (old.hunted) (player.targetId, player.chasing) = (foe.id, battle.chasing);
            }
            (player.reloadLeft, player.dash, player.speed) = (battle.reload, battle.dash, battle.speed);
            suspended = true;
        }
    }
}
