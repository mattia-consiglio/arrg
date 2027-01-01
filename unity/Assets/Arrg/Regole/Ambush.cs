using System;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>
    /// L'incontro che non si può vincere: una scena già decisa, passo per passo. Il resto del mondo aspetta.
    /// I danni li sceglie la scena, non i cannoni. Nei passi in cui si parla il tempo non passa: si va avanti con `GoOn`.
    /// </summary>
    public sealed class Ambush
    {
        public enum Part
        {
            /// <summary>Solo se serve spostarsi: lo schermo si scurisce e la scena comincia davanti al porto.</summary>
            Curtain,
            Sight, Approach, TalkMeet, Battle, TalkRudder, Last, TalkEnd, Sinking,
            /// <summary>Lo schermo si riapre in porto.</summary>
            Back,
        }

        public Part part;
        public double time;
        public int foe;
        /// <summary>Dove comincia ognuno, e dove si ferma l'avversario.</summary>
        internal Pt mine, from, to;
        internal double myHeading, myTurn, foeTurn, ruined;
        internal int volleys;
        internal bool sunk;

        public bool Talks => part == Part.TalkMeet || part == Part.TalkRudder || part == Part.TalkEnd;
        /// <summary>Quale conversazione, nell'ordine in cui arrivano.</summary>
        public int Talk => part == Part.TalkMeet ? 1 : part == Part.TalkRudder ? 2 : 3;
        /// <summary>Il timone è spezzato.</summary>
        public bool Ruined => ruined > 0;
        /// <summary>Quanto è scuro lo schermo, da 0 a 1.</summary>
        public double Shade => part == Part.Curtain ? M.Clamp(time / .5, 0, 1) : part == Part.Sight ? shaded * M.Clamp(1 - time / .6, 0, 1) : part == Part.Sinking ? M.Clamp((time - Game.CurtainAt) / .6, 0, 1) : part == Part.Back ? M.Clamp(1 - (time - .2) / .6, 0, 1) : 0;
        internal double shaded;
        /// <summary>Si può saltare fino all'ultima bordata.</summary>
        public bool CanSkip => part < Part.Sinking;
    }

    public sealed partial class Game
    {
        /// <summary>La scena in corso, se c'è.</summary>
        public Ambush ambush;
        /// <summary>La direzione del mondo che sullo schermo è la più lunga: le due navi si mettono così, per vedersi bene tutte e due.</summary>
        public double stageAxis;
        /// <summary>Quanto stanno più lontane le navi della scena: in verticale una sta sopra l'altra, e le vele di quella davanti coprirebbero l'altra.</summary>
        public double stageSpread = 1;

        const double StageFar = 62, StageNear = 24, StageStrip = 75, StageSide = 13, StageHome = 60, StageOut = 40;
        const double SightLasts = 2, ApproachLasts = 6, BattleLasts = 6, LastLasts = 3, SinkingLasts = 5.4;
        internal const double CurtainAt = 4.4;
        /// <summary>Prima della scena nessun altro può affondare chi sta per viverla.</summary>
        const double SparedLife = .1;

        /// <summary>Una partita cominciata quando la scena c'era già la vede sempre, a qualunque livello.</summary>
        public bool story;

        bool Wet(Pt at) => M.Distance(navigator.NearestSea(at), at) < .5 && Geo.ShoreDistance(world.islands, at) > 4;

        /// <summary>Il verso in cui c'è abbastanza mare libero per le due navi, partendo da qui. Tra quelli buoni, il più vicino a come è fatto lo schermo.</summary>
        double? Strip(Pt me)
        {
            double? best = null;
            var off = double.PositiveInfinity;
            for (var i = 0; i < 24; i++)
            {
                var a = i * M.TAU / 24;
                var tilt = Math.Abs(M.Sin(a - stageAxis));
                if (tilt >= off) continue;
                double sin = M.Sin(a), cos = M.Cos(a);
                var good = true;
                for (var d = -8.0; d <= StageStrip && good; d += 6)
                    for (var side = -StageSide; side <= StageSide && good; side += StageSide)
                    {
                        var at = new Pt(me.x + sin * d + cos * side, me.z + cos * d - sin * side);
                        good = Wet(at) && Chart.SeaAt(at) == Chart.SeaAt(me) && (d < 8 || !IsSafe(at));
                    }
                if (good) (best, off) = (a, tilt);
            }
            return best;
        }

        /// <summary>Comincia la scena: qui, o davanti al porto se qui non c'è posto. Falso se non c'è posto da nessuna parte.</summary>
        bool Stage(Ship player)
        {
            var port = NearestPort(player);
            var me = player.At;
            var way = M.Distance(me, port.dock) < port.safeRadius + StageHome ? Strip(me) : null;
            var moved = way == null;
            for (var i = 0; i < 48 && way == null; i++)
            {
                var a = M.HeadingTo(port.dock, player) + (i % 2 != 0 ? 1 : -1) * ((i + 1) / 2) * M.TAU / 48;
                me = new Pt(port.dock.x + M.Sin(a) * (port.safeRadius + StageOut), port.dock.z + M.Cos(a) * (port.safeRadius + StageOut));
                if (Wet(me) && !IsSafe(me)) way = Strip(me);
            }
            if (way == null) return false;
            // Chi combatteva smette, e chi gli dava la caccia lo perde.
            Disengage();
            Halt(player);
            foreach (var s in world.ships) if (s.targetId == player.id) (s.targetId, s.chasing, s.duel) = (null, false, null);
            world.shots.Clear();
            (player.hp, player.duel, player.spot, player.latched, player.slide, player.dash) = (Data.StatsFor(player).maxHp, null, null, false, 0, 0);
            quarry = null;
            double sin = M.Sin(way.Value), cos = M.Cos(way.Value);
            ambush = new Ambush
            {
                part = moved ? Ambush.Part.Curtain : Ambush.Part.Sight, mine = me, shaded = moved ? 1 : 0,
                from = new Pt(me.x + sin * StageFar, me.z + cos * StageFar), to = new Pt(me.x + sin * (StageNear * stageSpread), me.z + cos * (StageNear * stageSpread)),
            };
            if (!moved) Enter(player);
            return true;
        }

        /// <summary>L'avversario compare di fronte.</summary>
        void Enter(Ship player)
        {
            var a = ambush;
            if (a.shaded > 0) { player.At = a.mine; player.heading = M.HeadingTo(a.mine, a.from) + .9; player.speed = 0; }
            var foe = AddShip(Owner.Enemy, new EnemySpawn(Category.Flagship, TeacherLevel, a.from.x, a.from.z, 8));
            foe.At = a.from;
            foe.brawler = true;
            foe.heading = M.HeadingTo(a.from, a.mine);
            (a.foe, a.part, a.time) = (foe.id, Ambush.Part.Sight, 0);
            world.events.Add(new GameEvent(EventType.Lesson) { shipId = foe.id });
        }

        /// <summary>Finita una conversazione, la scena riprende.</summary>
        public void GoOn() { if (ambush != null && ambush.Talks) Turn(ambush.part + 1); }

        void Turn(Ambush.Part part)
        {
            (ambush.part, ambush.time, ambush.volleys) = (part, 0, 0);
            var player = Player;
            var foe = world.ShipBy(ambush.foe);
            if (player == null || foe == null) return;
            ambush.myHeading = player.heading;
            if (part != Ambush.Part.Approach) return;
            // Tutte e due di fianco, girando dalla parte più corta.
            var line = M.HeadingTo(ambush.mine, ambush.to);
            double left = M.AngleDelta(player.heading, line - M.TAU / 4), right = M.AngleDelta(player.heading, line + M.TAU / 4);
            ambush.myTurn = Math.Abs(left) < Math.Abs(right) ? left : right;
            ambush.foeTurn = line + (Math.Abs(left) < Math.Abs(right) ? -1 : 1) * M.TAU / 4;
        }

        /// <summary>Salta ciò che manca: si perde quello che si sarebbe perso comunque.</summary>
        public void SkipAmbush()
        {
            if (ambush == null || !ambush.CanSkip) return;
            var player = Player;
            if (ambush.part == Ambush.Part.Curtain) player.At = ambush.mine;
            Turn(Ambush.Part.Sinking);
            ambush.time = CurtainAt;
            world.shots.Clear();
            player.hp = 0;
            Sink(player, false);
            world.playerRespawn = .7;
        }

        void Perform(double dt)
        {
            var a = ambush;
            if (a.Talks) return;
            world.time += trials.clock ? 0 : dt;
            a.time += dt;
            var player = Player;
            var foe = world.ShipBy(a.foe);
            KeepClear(a, dt);
            switch (a.part)
            {
                case Ambush.Part.Curtain:
                    if (a.time >= .7) Enter(player);
                    break;
                case Ambush.Part.Sight:
                    Glide(player, dt);
                    Glide(foe, dt, 3);
                    if (a.time < SightLasts) break;
                    a.from = foe;
                    Turn(Ambush.Part.Approach);
                    break;
                case Ambush.Part.Approach:
                {
                    Glide(player, dt);
                    var u = M.Clamp(a.time / ApproachLasts, 0, 1);
                    player.heading = a.myHeading + a.myTurn * Smooth(M.Clamp(a.time / (ApproachLasts - 1), 0, 1));
                    // Una curva sola: parte dritto verso di noi e finisce di fianco.
                    double t = 1 - Math.Pow(1 - u, 1.8), reach = 16;
                    var far = M.HeadingTo(a.from, a.mine);
                    var p1 = new Pt(a.from.x + M.Sin(far) * 20, a.from.z + M.Cos(far) * 20);
                    var p2 = new Pt(a.to.x - M.Sin(a.foeTurn) * reach, a.to.z - M.Cos(a.foeTurn) * reach);
                    double k0 = (1 - t) * (1 - t) * (1 - t), k1 = 3 * (1 - t) * (1 - t) * t, k2 = 3 * (1 - t) * t * t, k3 = t * t * t;
                    var at = new Pt(a.from.x * k0 + p1.x * k1 + p2.x * k2 + a.to.x * k3, a.from.z * k0 + p1.z * k1 + p2.z * k2 + a.to.z * k3);
                    var went = M.Distance(foe, at);
                    if (went > 1e-4) foe.heading = M.HeadingTo(foe, at);
                    if (u >= 1) foe.heading = a.foeTurn;
                    foe.speed = dt > 0 ? went / dt : 0;
                    foe.At = at;
                    if (u >= 1) { foe.speed = 0; Turn(Ambush.Part.TalkMeet); }
                    break;
                }
                case Ambush.Part.Battle:
                    if (a.volleys == 0 && a.time > .5) Barrage(a, foe, player, .7);
                    if (a.volleys == 1 && a.time > 2.3) Barrage(a, player, foe, .95);
                    if (a.volleys == 2 && a.time > 3.8) Barrage(a, foe, player, .45);
                    if (a.volleys == 3 && !a.Ruined && player.hp < Data.StatsFor(player).maxHp * .62) a.ruined = 1;
                    Wander(a, player, dt);
                    if (a.time >= BattleLasts) { player.hp = Data.StatsFor(player).maxHp * .45; a.ruined = 1; Turn(Ambush.Part.TalkRudder); }
                    break;
                case Ambush.Part.Last:
                    if (a.volleys == 0 && a.time > .5) Barrage(a, foe, player, .1);
                    Wander(a, player, dt);
                    if (a.time >= LastLasts) { player.hp = Data.StatsFor(player).maxHp * .1; Turn(Ambush.Part.TalkEnd); }
                    break;
                case Ambush.Part.Sinking:
                    if (a.volleys == 0 && !a.sunk && player != null && a.time > .3) Barrage(a, foe, player, -.2);
                    if (player != null && !a.sunk) { Wander(a, player, dt); if (a.time > 1.9) { player.hp = 0; Sink(player, false); } }
                    if (!a.sunk && Player == null) { a.sunk = true; world.playerRespawn = Math.Max(.1, CurtainAt + .7 - a.time); }
                    // Vira e se ne va.
                    if (foe != null && a.time > 2)
                    {
                        foe.speed = Math.Min(9, foe.speed + 3.5 * dt);
                        var away = M.AngleDelta(foe.heading, M.HeadingTo(a.mine, foe));
                        foe.heading += M.Clamp(away, -.45 * dt, .45 * dt);
                        foe.At = new Pt(foe.x + M.Sin(foe.heading) * foe.speed * dt, foe.z + M.Cos(foe.heading) * foe.speed * dt);
                    }
                    if (a.time < SinkingLasts || Player == null) break;
                    world.Remove(s => s.id == a.foe);
                    Turn(Ambush.Part.Back);
                    break;
                case Ambush.Part.Back:
                    if (a.time < .9) break;
                    ambush = null;
                    world.events.Add(new GameEvent(EventType.Lesson) { flag = true });
                    break;
            }
            UpdateShots(dt);
            if (a.part == Ambush.Part.Sinking) UpdateRespawns(dt);
        }

        static double Smooth(double t) => t * t * (3 - 2 * t);

        /// <summary>Perde velocità e si ferma.</summary>
        void Glide(Ship ship, double dt, double least = 0)
        {
            ship.speed = Math.Max(least, ship.speed - Math.Max(2, ship.speed) * 1.3 * dt);
            var at = new Pt(ship.x + M.Sin(ship.heading) * ship.speed * dt, ship.z + M.Cos(ship.heading) * ship.speed * dt);
            if (Wet(at)) ship.At = at; else ship.speed = 0;
        }

        /// <summary>Senza timone la nave gira piano, storta.</summary>
        void Wander(Ambush a, Ship player, double dt)
        {
            if (!a.Ruined || player == null) return;
            a.ruined = Math.Min(3, a.ruined + dt);
            player.heading += .05 * (a.ruined - 1) * dt;
            player.speed = .5;
            var at = new Pt(player.x + M.Sin(player.heading) * player.speed * dt, player.z + M.Cos(player.heading) * player.speed * dt);
            if (Wet(at)) player.At = at;
        }

        /// <summary>Una bordata intera, che porta il bersaglio a questa parte della sua vita. Le palle del giocatore non si consumano.</summary>
        void Barrage(Ambush a, Ship ship, Ship target, double life)
        {
            a.volleys++;
            var stats = Data.StatsFor(ship);
            var damage = Math.Max(0, target.hp - Data.StatsFor(target).maxHp * life) / stats.cannons;
            double sin = M.Sin(target.heading), cos = M.Cos(target.heading), length = Data.ShipLength(target.level);
            for (var i = 0; i < stats.cannons; i++)
            {
                Launch(ship, target, HitLook.Ball, (i + .2) * Volley / Math.Max(5, stats.cannons), (i + .5) / stats.cannons * 2 - 1);
                var shot = world.shots[world.shots.Count - 1];
                // Arrivano tutte a segno, sparse lungo lo scafo.
                var along = ((i + .5) / stats.cannons - .5) * length * .6;
                (shot.damage, shot.end) = (damage, new Pt(target.x + sin * along, target.z + cos * along));
            }
        }

        /// <summary>Le altre navi stanno ferme. Chi è troppo vicino si allontana piano.</summary>
        void KeepClear(Ambush a, double dt)
        {
            var middle = new Pt((a.mine.x + a.to.x) / 2, (a.mine.z + a.to.z) / 2);
            foreach (var s in world.ships)
            {
                if (s.id == a.foe || s.id == world.playerId || s.category == Category.Tower) continue;
                s.speed = 0;
                if (s.docked || M.Distance(s, middle) > StageHome + 10) continue;
                var h = M.HeadingTo(middle, s);
                var at = new Pt(s.x + M.Sin(h) * 9 * dt, s.z + M.Cos(h) * 9 * dt);
                if (!Wet(at)) continue;
                s.speed = 9;
                s.heading += M.Clamp(M.AngleDelta(s.heading, h), -1.5 * dt, 1.5 * dt);
                s.At = at;
            }
        }
    }
}
