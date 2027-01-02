using System;
using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Che cosa sta facendo un nemico in uno scontro: combatte, scappa, è stato raggiunto, si è salvato, torna al suo posto.</summary>
    public enum Stance { Fight, Flee, Caught, Spared, Back }

    /// <summary>Lo scontro visto da un nemico: dove è cominciato, e quanto può allontanarsene.</summary>
    public sealed class Duel
    {
        public Pt origin;
        public double leash, hp;
        public Stance stance;
        /// <summary>Si scappa una volta sola.</summary>
        public bool fled;
        public double left = Game.FleeLasts, memory = Game.Remembers;
        /// <summary>Secondi da quando è stato colpito, e da quanto lo è senza poter rispondere.</summary>
        public double stung = 99, deaf;
    }

    /// <summary>
    /// Il combattimento guidato dal giocatore: la nave resta ferma di fianco al nemico e spara, e un tocco sul mare la sposta
    /// senza farle girare la prua. Il nemico non gira attorno, non esce dalla zona dello scontro, e con poca vita scappa piano.
    /// </summary>
    public sealed partial class Game
    {
        /// <summary>Parti della propria gittata: ci si aggancia, ci si sgancia, dove ci si ferma, la meta più lontana.</summary>
        public const double LatchAt = 1.15, UnlatchAt = 1.4;
        const double StandAt = 0.85, Farthest = 0.95;
        /// <summary>Un nemico si avvicina se è oltre la prima parte della sua gittata, e si ferma alla seconda.</summary>
        const double FoeFar = 0.95, FoeStand = 0.8, FoePace = 0.6;
        const double Elbowroom = 6, Thrust = 5;
        const double Lean = 30 * M.PI / 180, Behind = 120 * M.PI / 180, Backing = 30, Crossed = 20 * M.PI / 180;
        const double MySpin = 1, MyYaw = 1.6, FoeSpin = 0.25, FoeYaw = 0.5, FleeSpin = 0.5;
        const double Leash = 30, LeashHunting = 60, LeashFleeing = 90;
        const double FleeUnder = 0.25, FreighterFleesUnder = 0.5, FleePace = 0.5, CaughtAt = 0.75, ChaseSlant = 50 * M.PI / 180;
        public const double FleeLasts = 15, Remembers = 60;
        const double DeafFor = 8, Mending = 0.03, AnswerAfter = 1;

        /// <summary>Il nemico a cui si è detto "Lascia": non gli si risponde da soli finché ci si allontana.</summary>
        int? truce;
        /// <summary>Quante volte ci si può allontanare ancora, se quel nemico viene dietro.</summary>
        int retreats;
        double answering;

        static double RoomOf(Ship a, Ship b) => Data.RadiusOf(a) + Data.RadiusOf(b) + Elbowroom;
        static Pt Off(Pt from, double heading, double far) => new Pt(from.x + M.Sin(heading) * far, from.z + M.Cos(heading) * far);

        /// <summary>Il nemico a cui la nave del giocatore tiene il fianco, se ce n'è uno.</summary>
        public Ship Opponent => Data.Gentle && Player is Ship p && p.chasing && p.latched ? world.ShipBy(p.targetId) : null;
        public bool IsFleeing(Ship ship) => ship?.duel?.stance == Stance.Flee && ship.targetId != null;

        /// <summary>Sposta la nave attorno al nemico che sta attaccando. Falso se il punto è fuori dallo scontro: allora ci si va e basta.</summary>
        public bool Shift(Pt to)
        {
            var player = Player;
            if (!Data.Gentle || player == null || !player.chasing || !(world.ShipBy(player.targetId) is Ship target)) return false;
            // A chi scappa si spara solo con "Rincorri": un tocco sul mare vuol dire andare lì, non girargli attorno.
            if (IsFleeing(target)) return false;
            var range = Data.StatsFor(player).range;
            if (M.Distance(to, target) > UnlatchAt * range) return false;
            player.pursuit = false;
            player.chosen = true;
            player.spot = Within(player, target, to, range);
            player.around = 0;
            player.fresh = true;
            player.repathLeft = 0;
            return true;
        }

        /// <summary>Insegue chi scappa finché non lo raggiunge.</summary>
        public void RunDown(int targetId)
        {
            Attack(targetId);
            var player = Player;
            if (player == null || !IsFleeing(world.ShipBy(targetId))) return;
            if (player.side == 0) player.side = NearSide(player, world.ShipBy(targetId));
            player.pursuit = true;
        }

        static int NearSide(Ship ship, Pt target) => M.AngleDelta(ship.heading, M.HeadingTo(ship, target)) >= 0 ? 1 : -1;

        bool FreeFor(Pt p) => Geo.ShoreDistance(world.islands, p) > 5 && navigator.WallAt(p) > 5 && !IsSafe(p);

        /// <summary>La meta più vicina a quella voluta che sia a tiro, non addosso al nemico e in mare aperto.</summary>
        Pt Within(Ship ship, Ship target, Pt to, double range)
        {
            var room = RoomOf(ship, target);
            var far = M.Clamp(M.Distance(target, to), room, Math.Max(room, range * Farthest));
            var way = M.Distance(target, to) < 0.5 ? M.HeadingTo(target, ship) : M.HeadingTo(target, to);
            for (var i = 0; i < 24; i++)
            {
                var turn = (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * (M.TAU / 24);
                foreach (var part in new[] { 1, 0.8, 0.6 })
                {
                    var p = Off(target, way + turn, Math.Max(room, far * part));
                    if (FreeFor(p)) return p;
                }
            }
            return ship;
        }

        /// <summary>Un posto a una certa distanza dal bersaglio, lontano da quelli degli altri che stanno dalla stessa parte.</summary>
        Pt Station(Ship ship, Ship target, double far, double apart)
        {
            var way = M.HeadingTo(target, ship);
            far = Math.Max(far, RoomOf(ship, target) + 3);
            Pt best = ship;
            for (var i = 0; i < 24; i++)
            {
                var angle = way + (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * (M.TAU / 24);
                var p = Off(target, angle, far);
                if (!FreeFor(p)) continue;
                var taken = false;
                foreach (var o in awake)
                {
                    if (o == ship || o.owner != ship.owner || o.targetId != target.id || o.category == Category.Tower || o.IsBeast) continue;
                    // Chi è già al suo posto lo tiene, e chi è più indietro ne cerca un altro.
                    if (!(o.id == world.playerId || o.spot != null || M.Distance(o, target) < M.Distance(ship, target))) continue;
                    if (Math.Abs(M.AngleDelta(angle, M.HeadingTo(target, o.spot ?? o.At))) < apart) { taken = true; break; }
                }
                if (!taken) return p;
                if (i == 0) best = p;
            }
            return best;
        }

        static void Release(Ship ship) => (ship.latched, ship.pursuit, ship.chosen, ship.spot, ship.around) = (false, false, false, null, 0);

        /// <summary>Muove una nave che combatte. Falso se deve navigare come al solito.</summary>
        bool Duelling(Ship ship, double dt)
        {
            if (!Data.Gentle || ship.IsBeast || ship.category == Category.Tower) return false;
            var moved = !ship.docked && (ship.id == world.playerId ? Mine(ship, dt) : ship.owner == Owner.Enemy ? Foe(ship, dt) : Mate(ship, dt));
            if (!moved) ship.latched = false;
            else Shove(ship, dt);
            return moved;
        }

        /// <summary>Due navi che combattono non si attraversano: chi si muove viene scostato piano.</summary>
        void Shove(Ship ship, double dt)
        {
            foreach (var o in awake)
            {
                if (o == ship || o.category == Category.Tower || o.IsBeast || o.docked) continue;
                var inside = Data.RadiusOf(ship) + Data.RadiusOf(o) - M.Distance(ship, o);
                if (inside <= 0) continue;
                var p = Off(ship, M.Distance(ship, o) < 0.1 ? ship.heading + M.PI / 2 : M.HeadingTo(o, ship), Math.Min(inside, 4 * dt));
                if (FreeFor(p)) ship.At = p;
            }
        }

        /// <summary>
        /// A chi scappa si spara solo inseguendolo, e anche lui spara solo se è inseguito: altrimenti la bordata dopo
        /// lo affonderebbe comunque, e "Rincorri" non servirebbe a niente.
        /// </summary>
        bool HoldsFire(Ship ship, Ship target)
        {
            if (!Data.Gentle) return false;
            var runner = IsFleeing(ship) ? ship : IsFleeing(target) && ship.owner == Owner.Player && ship.category != Category.Tower ? target : null;
            return runner != null && !(Player is Ship p && p.pursuit && p.targetId == runner.id);
        }

        /// <summary>Chi sta sparando alla nave del giocatore senza che lei risponda.</summary>
        public Ship Assailant => Data.Gentle && Player is Ship p && !p.chasing && !p.docked && !IsSafe(p) ? Attacker(p, Data.StatsFor(p).range * UnlatchAt, true) : null;

        /// <summary>"Lascia": se il nemico sta ancora attaccando ci si allontana da lui, fuori dalla sua portata.</summary>
        void Withdraw(Ship ship, Ship from)
        {
            if (from == null || from.targetId != ship.id || IsFleeing(from)) return;
            var far = Data.StatsFor(from).range * 1.2 + Leash;
            var away = M.HeadingTo(from, ship);
            foreach (var part in new[] { 1, 0.6 })
                for (var i = 0; i < 16; i++)
                {
                    var p = Off(from, away + (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * (M.TAU / 24), far * part);
                    if (!FreeFor(p)) continue;
                    ship.path = Course(ship, p);
                    if (ship.path.Count > 0) return;
                }
        }

        ShipStats Trim(Ship ship)
        {
            var stats = Data.StatsFor(ship);
            if (Dashing(ship)) stats.speed *= ship.boon?.dashBoost ?? Data.DashBoost;
            return stats;
        }

        bool Mine(Ship ship, double dt)
        {
            var target = world.ShipBy(ship.targetId);
            var stats = Trim(ship);
            if (target == null || !ship.chasing)
            {
                var fought = ship.latched;
                Release(ship);
                if (fought && target == null)
                {
                    ship.path = new List<Pt>();
                    if (Attacker(ship, LatchAt * stats.range) is Ship next) { Attack(next.id); return false; }
                }
                Answer(ship, stats, dt);
                return false;
            }
            answering = 0;
            if (IsSafe(ship)) { ship.latched = ship.pursuit = false; return false; }
            var d = M.Distance(ship, target);
            var fleeing = IsFleeing(target);
            if (ship.pursuit && !fleeing) { ship.pursuit = false; ship.spot = null; ship.chosen = false; }
            // Con "Inseguimento automatico" si va dietro a chi scappa senza toccare niente, se nessun altro sta attaccando.
            if (fleeing && !ship.pursuit && study.hounds && study.Level("inseguimento") > 0 && Attacker(ship, LatchAt * stats.range) == null)
            {
                if (ship.side == 0) ship.side = NearSide(ship, target);
                ship.pursuit = true;
            }
            if (ship.pursuit)
            {
                ship.latched = true;
                RunAfter(ship, target, stats, d, dt);
                return true;
            }
            if (!ship.latched)
            {
                if (d > LatchAt * stats.range) return false;
                ship.latched = true;
                ship.side = NearSide(ship, target);
                ship.fresh = false;
                ship.path = new List<Pt>();
                ship.repathLeft = 0;
            }
            if (d > UnlatchAt * stats.range)
            {
                // Chi scappa lo si insegue solo se lo si chiede. Chi si sposta per altri motivi lo si raggiunge di nuovo.
                var gone = fleeing || target.duel?.stance == Stance.Spared;
                Release(ship);
                ship.path = new List<Pt>();
                ship.repathLeft = 0;
                if (gone) ship.chasing = false;
                return gone;
            }
            // Chi scappa non spara più: se c'è qualcun altro che attacca si pensa a lui.
            if (fleeing && Attacker(ship, LatchAt * stats.range) is Ship other) { Attack(other.id); return false; }
            var room = RoomOf(ship, target);
            if (ship.spot == null) ship.spot = Within(ship, target, d > StandAt * stats.range ? Off(target, M.HeadingTo(target, ship), StandAt * stats.range) : ship.At, stats.range);
            else if (!fleeing)
            {
                // Il nemico si è spostato: si resta a tiro, senza stargli addosso.
                var far = M.Distance(ship.spot.Value, target);
                if (far > stats.range * 0.98 || far < room - 1) ship.spot = Within(ship, target, ship.spot.Value, stats.range);
            }
            Slide(ship, ship.spot.Value, target, stats, 1, Lean, MySpin, MyYaw, dt);
            return true;
        }

        /// <summary>Chi sta attaccando il giocatore ed è più vicino.</summary>
        Ship Attacker(Ship ship, double within, bool all = false)
        {
            Ship best = null;
            foreach (var o in awake)
                if (o.owner == Owner.Enemy && o.targetId == ship.id && (all || o.id != truce) && !IsFleeing(o) && M.Distance(o, ship) <= (best == null ? within : M.Distance(best, ship))) best = o;
            return best;
        }

        /// <summary>Una nave ferma attaccata da qualcuno risponde da sola, dopo un momento.</summary>
        void Answer(Ship ship, ShipStats stats, double dt)
        {
            // Arrivati con quel nemico ancora addosso ci si allontana di nuovo: "Lascia" vuol dire andarsene. Senza un posto dove andare si torna a difendersi.
            if (ship.path.Count == 0 && truce != null)
            {
                var left = world.ShipBy(truce);
                if (left != null && retreats > 0 && !ship.docked && !IsSafe(ship) && M.Distance(left, ship) < Data.StatsFor(left).range * 1.3) { retreats--; Withdraw(ship, left); }
                if (ship.path.Count == 0 && (left == null || left.targetId != ship.id || M.Distance(left, ship) < Data.StatsFor(left).range * 1.3)) truce = null;
            }
            if (ship.path.Count > 0 || ship.docked || ship.chasing || quarry != null || escorting != null || IsSafe(ship)) { answering = 0; return; }
            var foe = Attacker(ship, LatchAt * stats.range);
            if (foe == null) { answering = 0; return; }
            if ((answering += dt) >= AnswerAfter) Attack(foe.id);
        }

        /// <summary>Le navi della squadra si mettono attorno al bersaglio, ognuna alla sua distanza, e lì restano.</summary>
        bool Mate(Ship ship, double dt)
        {
            var target = world.ShipBy(ship.targetId);
            if (target == null || !ship.chasing || IsSafe(ship)) { Release(ship); return false; }
            var stats = Trim(ship);
            var d = M.Distance(ship, target);
            var letGo = IsFleeing(target) && !(Player?.pursuit == true && Player.targetId == target.id);
            if (!ship.latched)
            {
                if (d > LatchAt * stats.range) { ship.spot = null; return false; }
                ship.latched = true;
                ship.side = NearSide(ship, target);
                ship.path = new List<Pt>();
            }
            if (d > UnlatchAt * stats.range && !letGo) { Release(ship); ship.repathLeft = 0; return false; }
            if (ship.spot == null || !letGo && (M.Distance(ship.seen, target) > 8 || M.Distance(ship.spot.Value, target) > stats.range))
            {
                var far = ship.category == Category.Flagship ? 0.6 : ship.category == Category.Bomb ? Farthest : FoeStand;
                ship.spot = null;
                ship.spot = Station(ship, target, far * stats.range, M.PI / 4);
                ship.seen = target;
                ship.around = 0;
            }
            else if ((ship.repathLeft -= dt) <= 0 && M.Distance(ship, ship.spot.Value) < 2)
            {
                // Troppo vicina a una compagna: chi sta più indietro si allarga.
                ship.repathLeft = 2;
                foreach (var o in awake)
                    if (o != ship && o.owner == ship.owner && o.targetId == target.id && o.latched && (o.id == world.playerId || o.id < ship.id)
                        && Math.Abs(M.AngleDelta(M.HeadingTo(target, ship), M.HeadingTo(target, o))) < 32 * M.PI / 180) { ship.spot = null; return true; }
            }
            Slide(ship, ship.spot.Value, target, stats, 1, Lean, MySpin, MyYaw, dt);
            return true;
        }

        // --- Il nemico ---

        Duel Meet(Ship ship, int targetId)
        {
            var raided = ship.raids != null ? world.PortBy(ship.raids) : null;
            var hunted = world.ShipBy(targetId) is Ship t && t.targetId == ship.id && t.chasing;
            return new Duel
            {
                origin = raided?.dock ?? ship.At, hp = ship.hp,
                leash = raided != null ? raided.safeRadius + Leash : hunted ? Leash : LeashHunting,
            };
        }

        bool Flees(Ship ship)
        {
            if (ship.duel.fled || ship.guards != null || ship.raids != null || ship.fierce || ship.brawler || ship.category == Category.Boss) return false;
            if (!missions.log.met.Contains("affonda")) return false;
            if (BossNear(ship.home) is Ship boss && Seas.InSuite(ship, boss)) return false;
            return ship.hp < Data.StatsFor(ship).maxHp * (ship.category == Category.Cargo ? FreighterFleesUnder : FleeUnder);
        }

        bool Foe(Ship ship, double dt)
        {
            var target = world.ShipBy(ship.targetId);
            var duel = ship.duel;
            if (target == null || !ship.chasing)
            {
                Release(ship);
                if (duel != null && (duel.memory -= dt) <= 0) ship.duel = null;
                return false;
            }
            // Le battaglie tra fazioni, e chi dà la caccia a un mercantile, non hanno una zona.
            var tied = target.id == world.playerId || target.owner == Owner.Player && target.IsWarship;
            duel = ship.duel ??= Meet(ship, target.id);
            duel.memory = Remembers;
            duel.stung += dt;
            if (duel.stance == Stance.Spared) duel.stance = Stance.Fight;
            var stats = Trim(ship);
            var d = M.Distance(ship, target);
            var mine = target.id == world.playerId;
            if (mine && target.chasing && target.targetId == ship.id && d < UnlatchAt * Data.StatsFor(target).range) ship.aggro = Math.Max(ship.aggro, 4);
            if (!ship.latched) { ship.latched = true; ship.side = NearSide(ship, target); ship.spot = null; ship.path = new List<Pt>(); }
            if (duel.stance == Stance.Fight && mine && Flees(ship))
            {
                (duel.stance, duel.fled, duel.left, ship.spot) = (Stance.Flee, true, FleeLasts, null);
                world.events.Add(new GameEvent(EventType.Flees) { shipId = ship.id });
            }
            switch (duel.stance)
            {
                case Stance.Flee:
                    ship.aggro = Math.Max(ship.aggro, 4);
                    var chased = mine && target.pursuit && target.targetId == ship.id;
                    duel.left -= dt;
                    var over = duel.left <= 0 || M.Distance(ship, duel.origin) > LeashFleeing;
                    if (chased && (over || d <= Math.Max(CaughtAt * Data.StatsFor(target).range, RoomOf(ship, target) + 3))) { duel.stance = Stance.Caught; break; }
                    if (over) { Spare(ship, target); return false; }
                    RunAway(ship, target, stats, dt);
                    return true;
                case Stance.Back:
                    ship.hp = Math.Max(ship.hp, Math.Min(duel.hp, ship.hp + stats.maxHp * Mending * dt));
                    if (d < stats.range || M.Distance(target, duel.origin) < duel.leash + FoeStand * stats.range) { duel.stance = Stance.Fight; duel.deaf = 0; break; }
                    Slide(ship, duel.origin, target, stats, FoePace, M.PI / 2, FleeSpin, FoeYaw, dt);
                    return true;
            }
            if (duel.stance == Stance.Caught) { Slide(ship, ship, target, stats, 1, 0, FoeSpin, FoeYaw, dt); return true; }
            // Colpito da dove non può rispondere, dopo un po' torna al suo posto.
            if (d <= stats.range) duel.deaf = 0;
            else if (tied && ship.raids == null && duel.stung < 4 && (duel.deaf += dt) > DeafFor) { duel.stance = Stance.Back; ship.spot = null; return true; }
            if (ship.spot is Pt old && (M.Distance(ship.seen, target) > 4 || M.Distance(ship, old) < 1)) ship.spot = null;
            if (ship.spot == null && d > FoeFar * stats.range)
            {
                var to = Station(ship, target, FoeStand * stats.range, 50 * M.PI / 180);
                if (tied)
                {
                    // Fuori dalla sua zona può solo riavvicinarsi.
                    var allowed = Math.Max(duel.leash, M.Distance(ship, duel.origin));
                    var out_ = M.Distance(duel.origin, to);
                    if (out_ > allowed) to = Off(duel.origin, M.HeadingTo(duel.origin, to), allowed);
                    if (!FreeFor(to)) to = navigator.Inside(to);
                }
                (ship.spot, ship.seen, ship.around) = (to, target, 0);
            }
            else if (ship.spot == null && (ship.repathLeft -= dt) <= 0)
            {
                // Già a tiro, ma davanti o dietro a un altro: ci si allarga.
                ship.repathLeft = 1;
                foreach (var o in awake)
                    if (o != ship && o.owner == Owner.Enemy && o.targetId == target.id && o.category != Category.Tower && !o.IsBeast && M.Distance(o, target) < d
                        && Math.Abs(M.AngleDelta(M.HeadingTo(target, ship), M.HeadingTo(target, o))) < 35 * M.PI / 180)
                    {
                        var to = Station(ship, target, Math.Min(d, FoeStand * stats.range), 50 * M.PI / 180);
                        if (!tied || M.Distance(to, duel.origin) < duel.leash) (ship.spot, ship.seen, ship.around) = (to, target, 0);
                        break;
                    }
            }
            var hurry = !tied || d > stats.range * 1.3;
            Slide(ship, ship.spot ?? ship.At, target, stats, hurry ? 1 : FoePace, d > stats.range * 1.1 ? M.PI * 0.45 : Lean, hurry ? FleeSpin * 1.5 : FoeSpin, hurry ? 1 : FoeYaw, dt);
            return true;
        }

        void Spare(Ship ship, Ship target)
        {
            ship.duel.stance = Stance.Spared;
            (ship.targetId, ship.chasing) = (null, false);
            // Prosegue per la sua strada e resta al largo un po': tornare subito indietro lo porterebbe addosso a chi lo ha lasciato andare.
            var on = Off(ship, M.HeadingTo(target, ship), 45);
            ship.path = FreeFor(on) ? navigator.Find(ship, on) : new List<Pt>();
            ship.wait = 30;
            if (target.targetId == ship.id) (target.targetId, target.chasing) = (null, false);
            world.events.Add(new GameEvent(EventType.Escaped) { shipId = ship.id });
        }

        /// <summary>Verso il largo, dalla parte opposta a chi lo attacca, se non c'è terra.</summary>
        void RunAway(Ship ship, Ship from, ShipStats stats, double dt)
        {
            ship.repathLeft -= dt;
            if (ship.repathLeft <= 0 || ship.spot == null)
            {
                ship.repathLeft = 0.5;
                var away = M.HeadingTo(from, ship);
                var best = away;
                var least = double.PositiveInfinity;
                for (var i = 0; i < 24; i++)
                {
                    var turn = (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * (M.TAU / 24);
                    var way = away + turn;
                    if (!FreeFor(Off(ship, way, 10)) || !FreeFor(Off(ship, way, 20)) || !FreeFor(Off(ship, way, 32))) continue;
                    // Meglio non cambiare idea a ogni momento.
                    var cost = Math.Abs(turn) + (ship.spot is Pt was ? 0.5 * Math.Abs(M.AngleDelta(way, M.HeadingTo(ship, was))) : 0);
                    if (cost < least) (best, least) = (way, cost);
                }
                ship.spot = Off(ship, best, 200);
            }
            var pace = Math.Min(stats.speed, Data.StatsFor(from).speed) * FleePace;
            var (heading, clear) = Steer(ship, ship.spot.Value, stats);
            // Finché ha la prua verso chi lo attacca gira sul posto, così non gli passa addosso.
            if (M.Distance(ship, from) < RoomOf(ship, from) + 6 && Math.Abs(M.AngleDelta(ship.heading, M.HeadingTo(ship, from))) < 1.3) pace *= 0.1;
            Sail(ship, heading, clear ? pace : pace * 0.3, FleeSpin, 1, dt);
        }

        /// <summary>Insegue: dritto da lontano, poi di tre quarti, così intanto i cannoni sparano.</summary>
        void RunAfter(Ship ship, Ship target, ShipStats stats, double d, double dt)
        {
            var bearing = M.HeadingTo(ship, target);
            var stop = Math.Max(CaughtAt * stats.range, RoomOf(ship, target) + 3);
            double heading;
            var clear = true;
            if (d > 0.86 * stats.range || !navigator.Clear(ship, target))
            {
                ship.repathLeft -= dt;
                if (ship.repathLeft <= 0 || ship.path.Count == 0) { ship.repathLeft = 0.5; ship.path = navigator.Find(ship, target); }
                while (ship.path.Count > 1 && M.Distance(ship, ship.path[0]) < 4) ship.path.RemoveAt(0);
                (heading, clear) = Steer(ship, ship.path.Count > 0 ? ship.path[0] : target.At, stats);
                ship.side = NearSide(ship, target);
            }
            else
            {
                ship.path = new List<Pt>();
                heading = bearing - ship.side * ChaseSlant;
                if (!FreeFor(Off(ship, heading, 12))) heading = bearing + ship.side * ChaseSlant;
            }
            var wanted = Math.Min(stats.speed, target.speed + Math.Sqrt(2 * Thrust * Math.Max(0, d - stop + 3)) + 1);
            Sail(ship, heading, clear ? wanted : wanted * 0.3, MySpin * 1.2, MyYaw * 1.5, dt);
        }

        // --- Il movimento ---

        /// <summary>Vira senza scatti: la velocità di virata cresce e cala un po' alla volta, e non supera la direzione voluta.</summary>
        static void Yaw(Ship ship, double turn, double most, double gain, double dt)
        {
            var size = Math.Abs(turn);
            var wanted = Math.Sign(turn) * Math.Min(most, Math.Min(size * 5, Math.Sqrt(2 * gain * size) * 0.9));
            ship.spin += M.Clamp(wanted - ship.spin, -gain * dt, gain * dt);
            ship.heading += ship.spin * dt;
        }

        /// <summary>Naviga di prua in una direzione.</summary>
        void Sail(Ship ship, double heading, double pace, double most, double gain, double dt)
        {
            var turn = M.AngleDelta(ship.heading, heading);
            Yaw(ship, turn, most, gain, dt);
            ship.speed += M.Clamp(pace * Math.Max(0.3, M.Cos(turn)) - ship.speed, -Thrust * dt, Thrust * dt);
            Drift(ship, dt);
            ship.At = Off(ship, ship.heading, ship.speed * dt);
        }

        /// <summary>Lo spostamento di lato rimasto si spegne un po' alla volta.</summary>
        static void Drift(Ship ship, double dt)
        {
            if (ship.slide == 0) return;
            ship.slide -= M.Clamp(ship.slide, -Thrust * dt, Thrust * dt);
            ship.At = Off(ship, ship.heading + M.PI / 2, ship.slide * dt);
        }

        static double FromSegment(Pt p, Pt a, Pt b)
        {
            double dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz;
            var t = l < 1e-6 ? 0 : M.Clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l, 0, 1);
            return M.Distance(p, new Pt(a.x + dx * t, a.z + dz * t));
        }

        /// <summary>Da che parte girare attorno a un bersaglio: la più corta tra quelle senza terra né mura, 0 se sono chiuse tutte e due.</summary>
        int RoundWay(Pt target, double radius, double from, double sweep, out double far)
        {
            far = 0;
            var near = sweep >= 0 ? 1 : -1;
            foreach (var way in new[] { near, -near })
            {
                var whole = way == near ? Math.Abs(sweep) : M.TAU - Math.Abs(sweep);
                var free = true;
                for (var a = Math.Min(0.3, whole); free && a < whole; a += 0.3) free = FreeFor(Off(target, from + way * a, radius));
                if (free) return way;
                if (Math.Abs(far) < 0.01) for (var a = 0.3; a < whole && FreeFor(Off(target, from + way * a, radius)); a += 0.3) far = way * a;
            }
            return 0;
        }

        /// <summary>Va in un punto tenendo il fianco verso il bersaglio: in avanti va veloce, di lato e all'indietro più piano.</summary>
        void Slide(Ship ship, Pt goal, Ship target, ShipStats stats, double pace, double lean, double most, double gain, double dt)
        {
            var bearing = M.HeadingTo(ship, target);
            var seen = M.AngleDelta(ship.heading, bearing);
            if (ship.side == 0) ship.side = NearSide(ship, target);
            if (ship.swinging) { if (Math.Abs(M.AngleDelta(ship.heading, bearing - ship.side * M.PI / 2)) < 0.7) ship.swinging = false; }
            else if (Math.Sign(seen) != ship.side && Math.Abs(seen) > Crossed && Math.Abs(seen) < M.PI - Crossed) ship.side = -ship.side;
            // Chi non riesce ad arrivare, perché altre navi gli stanno davanti, si ferma dov'è.
            if (M.Distance(ship.bound, goal) > 3) (ship.bound, ship.under) = (goal, 0);
            else if ((ship.under += dt) > (ship.id == world.playerId ? 24 : 14) && ship.spot != null && M.Distance(ship, goal) > 2) ship.spot = goal = ship;
            var left = M.Distance(ship, goal);
            var next = goal;
            double speedCap = double.PositiveInfinity, far = 0;
            if (left > 1)
            {
                var room = RoomOf(ship, target);
                if (FromSegment(target, ship, goal) < room - 1)
                {
                    // Il bersaglio sta in mezzo: gli si gira attorno dal lato più corto.
                    var from = M.HeadingTo(target, ship);
                    var sweep = M.AngleDelta(from, M.HeadingTo(target, goal));
                    if (ship.around == 0) ship.around = RoundWay(target, room + 1, from, sweep, out far);

                    if (ship.around == 0)
                    {
                        // Chiuso da tutte e due le parti: ci si ferma dove si riesce ad arrivare.
                        goal = next = Math.Abs(far) < 0.35 ? ship.At : Off(target, from + far, room + 1);
                        if (ship.spot != null) ship.spot = goal;
                    }
                    else
                    {
                        // Dal lato lungo l'angolo che manca è quello che fa il giro.
                        var rest = Math.Sign(sweep) == ship.around ? Math.Abs(sweep) : M.TAU - Math.Abs(sweep);
                        if (rest > M.TAU - 0.5) rest = 0.15;
                        next = Off(target, from + ship.around * M.Clamp(rest, 0.15, 0.6), room + 1);
                    }
                    speedCap = Math.Sqrt(Thrust * room) * 0.9;
                }
                else if (!navigator.Clear(ship, goal))
                {
                    ship.repathLeft -= dt;
                    if (ship.repathLeft <= 0) { ship.repathLeft = 0.5; ship.path = navigator.Find(ship, goal); }
                    while (ship.path.Count > 1 && M.Distance(ship, ship.path[0]) < 3) ship.path.RemoveAt(0);
                    if (ship.path.Count > 0) next = ship.path[0];
                }
                else if (ship.path.Count > 0) ship.path = new List<Pt>();
                left = M.Distance(ship, goal);
            }
            else if (ship.path.Count > 0) ship.path = new List<Pt>();

            double wanted = 0, way_ = 0, tilt = 0;
            if (left > 0.6)
            {
                bool clear;
                (way_, clear) = Steer(ship, next, stats);
                var aside = M.AngleDelta(bearing - ship.side * M.PI / 2, way_);
                if (ship.fresh)
                {
                    // Una meta lontana alle spalle: si cambia fianco una volta sola. Vicina, si indietreggia.
                    ship.fresh = false;
                    if (Math.Abs(aside) > Behind && left > Backing)
                    {
                        (ship.side, ship.swinging) = (-ship.side, true);
                        aside = M.AngleDelta(bearing - ship.side * M.PI / 2, way_);
                    }
                }
                if (Math.Abs(aside) <= Behind) tilt = M.Clamp(aside, -lean, lean) * Math.Min(1, left / 8);
                var off = Math.Min(1, Math.Abs(M.AngleDelta(ship.heading, way_)) / (M.PI / 2));
                wanted = Math.Min(speedCap, Math.Min(stats.speed * pace * (1 - 0.5 * off), Math.Sqrt(2 * Thrust * left) * 0.8));
                if (!clear) wanted *= 0.15;
            }
            double sin = M.Sin(ship.heading), cos = M.Cos(ship.heading);
            double vx = sin * ship.speed + cos * ship.slide, vz = cos * ship.speed - sin * ship.slide;
            double ax = M.Sin(way_) * wanted - vx, az = M.Cos(way_) * wanted - vz;
            var push = M.Hypot(ax, az);
            var part = push > Thrust * dt ? Thrust * dt / push : 1;
            vx += ax * part;
            vz += az * part;
            ship.At = new Pt(ship.x + vx * dt, ship.z + vz * dt);
            Yaw(ship, M.AngleDelta(ship.heading, bearing - ship.side * M.PI / 2 + tilt), most, gain, dt);
            sin = M.Sin(ship.heading);
            cos = M.Cos(ship.heading);
            (ship.speed, ship.slide) = (vx * sin + vz * cos, vx * cos - vz * sin);
        }
    }
}
