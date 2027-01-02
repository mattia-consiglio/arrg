using System;

namespace Arrg.Regole
{
    /// <summary>Ciò che le ricerche danno a una nave. Le navi nemiche non ne hanno.</summary>
    public sealed class Boon
    {
        public double life = 1, speed = 1, damage = 1, rate = 1, range = 1, hold = 1;
        public double dashBoost = Data.DashBoost, dashRest = Data.DashRest;
        public bool ghost;
        /// <summary>Quanto più veloce va un mercantile vuoto, e quanta parte dei pasti consuma provviste.</summary>
        public double wind = 1, meals = 1;
        public static readonly Boon None = new Boon();
    }

    public sealed partial class Study
    {
        /// <summary>Le ricerche che hanno già il loro effetto nel gioco. Le altre si vedono, ma non si possono ancora studiare.</summary>
        static readonly string[] working =
        {
            "recupero", "inseguimento", "scatto", "fantasma", "ricarica", "vita", "posti", "ritorno", "seguito", "riparazione", "guardia", "sesto",
            "cannocchiale", "stiva", "carpentiere", "produzione", "turno", "correzione", "danno",
            "invisibile", "ultima", "restituisce", "cambusa", "mercato", "gemello", "vento", "ciurme", "spettrale", "vinti", "patto",
            "critP", "critD", "forgia", "nebbia", "rifornimento",
            "gratis", "doppio", "triplo", "furia", "vampiro", "freddo", "cieca", "super", "fortunato", "destino", "raffica",
        };
        public static bool Works(string id) => Array.IndexOf(working, id) >= 0;

        /// <summary>Le abilità che prima si sbloccavano da sole sono già state date a chi le aveva.</summary>
        public bool granted;
        /// <summary>Con la ricerca "Inseguimento automatico": acceso o spento, lo sceglie il giocatore.</summary>
        public bool hounds = true;
        /// <summary>Con la ricerca "Forgia di bordo": accesa o spenta.</summary>
        public bool forging = true;
        /// <summary>Secondi prima di poter usare di nuovo il "Rifornimento dal nulla".</summary>
        public double restock;
        /// <summary>Secondi prima di poter sparire di nuovo, e secondi da invisibile che restano.</summary>
        public double vanish, hidden;
        /// <summary>"Ultima resistenza": secondi di calma che mancano prima che torni pronta, e secondi senza danni che restano.</summary>
        public double stand, spared;

        /// <summary>Il valore di una ricerca in percento, da sommare a uno: 0 se non è ancora fatta.</summary>
        public double Share(string id) => (Research.Of(id).ValueAt(Level(id)) ?? 0) / 100;
        /// <summary>Quanti livelli speciali, uno ogni cinque.</summary>
        int Fives(string id) => Level(id) / 5;

        /// <summary>L'albero si apre a un certo livello della nave, o a chi ci ha già studiato qualcosa.</summary>
        public bool OpenFor(int ship)
        {
            if (ship >= Research.OpensAt) return true;
            foreach (var l in levels) if (l.Key != "carpentiere" && l.Value > 0) return true;
            return false;
        }

        /// <summary>Chi giocava prima dell'albero tiene ciò che la sua nave sapeva già fare.</summary>
        public void Grant(int ship)
        {
            if (granted) return;
            granted = true;
            void Least(string id, int level) { if (level > Level(id)) levels[id] = level; }
            Least("carpentiere", 1);
            if (ship >= 3) Least("recupero", 1);
            if (ship >= 4) Least("scatto", 1);
            Least("cannocchiale", ship >= 9 ? 3 : ship >= 7 ? 2 : ship >= 5 ? 1 : 0);
            Least("posti", Data.FollowLimit(ship) - 1);
        }

        /// <summary>Ciò che una ricerca toglie, in parti di uno: gli svantaggi si fermano al 20%.</summary>
        double Less(string id) => Math.Min(.2, Level(id) * Research.Of(id).drawback / 100);

        /// <summary>Quanto rincarano le merci, e quanta parte delle tasse resta, con "Vendite più care".</summary>
        public double Dear => 1 + Share("mercato");
        public double Tithe => 1 - Less("mercato");

        public Boon Captain() => new Boon
        {
            ghost = Level("fantasma") > 0, meals = 1 - Share("cambusa"),
            life = 1 + Share("vita") - Less("furia"), speed = 1 + Fives("vita") * .01, damage = 1 + Share("danno"), range = 1 + Fives("danno") * .01, rate = 1 + Share("ricarica") + Share("furia") + Fives("critD") * .01 - Less("cieca"),
            dashBoost = Level("scatto") > 0 ? 1 + Share("scatto") : Data.DashBoost, dashRest = Level("scatto") >= Research.Of("scatto").most ? 50 : Data.DashRest,
        };
        public Boon Mate() => new Boon { ghost = Level("spettrale") > 0, life = 1 - Less("patto"), damage = (1 + Share("danno")) * (1 + Share("seguito") + Share("patto")), range = 1 + Fives("danno") * .01 };
        /// <summary>Più carico, ma più lenti: gli svantaggi si fermano al 20%.</summary>
        public Boon Trader() => new Boon { hold = 1 + Share("stiva"), speed = 1 - Less("stiva"), life = 1 - Less("ciurme"), wind = 1 + Share("vento") };
    }

    public sealed partial class Game
    {
        /// <summary>Dà alle navi e ai porti del giocatore ciò che ha studiato. Una nave intera resta intera anche se la sua vita cresce.</summary>
        internal void Empower()
        {
            if (!Data.Gentle) return;
            foreach (var ship in world.ships) Empower(ship);
            foreach (var laid in world.laid) Empower(laid.ship);
            foreach (var port in world.ports)
            {
                var mine = port.owner == Owner.Player;
                port.skill = mine ? 1 + study.Share("produzione") + study.Share("ciurme") : 1;
                port.dear = study.Dear;
                port.tithe = mine ? study.Tithe : 1;
                port.room = mine ? 1 + study.Level("produzione") / 5 * .05 : 1;
            }
        }
        Boon captain, mate, trader;
        double empowering;
        /// <summary>Un porto preso o una nave comprata ricevono la loro parte entro un secondo.</summary>
        void KeepEmpowered(double dt) { if ((empowering -= dt) <= 0) { empowering = 1; Empower(); } }
        void Empower(Ship ship)
        {
            if (!Data.Gentle || ship.owner != Owner.Player || ship.category == Category.Tower) return;
            captain ??= study.Captain(); mate ??= study.Mate(); trader ??= study.Trader();
            var boon = ship.category == Category.Cargo ? trader : ship.IsWarship || ship.risen > 0 ? mate : captain;
            if (ship.boon == boon) return;
            var before = ship.hp > 0 && ship.boon?.life != boon.life ? Data.StatsFor(ship).maxHp : 0;
            ship.boon = boon;
            if (before > 0) ship.hp = ship.hp >= before - .5 ? Data.StatsFor(ship).maxHp : Math.Min(ship.hp, Data.StatsFor(ship).maxHp);
        }

        /// <summary>Il ritmo di un porto a quest'ora. Di notte, nei propri, lavorano anche gli spiriti di "Fantasmi al lavoro di notte".</summary>
        internal double PaceOf(Port port, double time)
        {
            var pace = Seas.PaceIn(time, world.seas[port.sea - 1].Rule);
            return pace < 1 && Data.Gentle && port.owner == Owner.Player && study.Level("turno") > 0 ? Math.Max(pace, study.Share("turno")) : pace;
        }

        /// <summary>Il giocatore sa fare una cosa? Nel browser dipende dal livello della nave, qui dalle ricerche.</summary>
        public bool Knows(AbilityId id)
        {
            var ship = Captain;
            if (!Data.Gentle) return ship != null && Data.KnowsHow(ship, id);
            return id == AbilityId.Salvage ? study.Level("recupero") > 0 : id == AbilityId.Dash ? study.Level("scatto") > 0 : study.Level("cannocchiale") > (id == AbilityId.Arms ? 0 : id == AbilityId.Freight ? 1 : 2);
        }

        /// <summary>Navi da guerra che possono seguire il giocatore, e difendere un porto.</summary>
        public int FollowLimit => Data.Gentle ? 1 + study.Level("posti") + study.Level("sesto") : Data.FollowLimit(Player?.level ?? 1);
        public int GuardLimit => Squadron.GuardLimit + study.Level("guardia");

        /// <summary>In mare ripara il carpentiere di bordo: prima di quella ricerca bisogna tornare in porto.</summary>
        public bool RepairsHere => !Data.Gentle || Port != null || study.Level("carpentiere") > 0;

        /// <summary>Quanto manca al prossimo scatto, e se è in corso.</summary>
        public static bool Dashing(Ship ship) => ship.dash > RestOf(ship) - Data.DashLasts;
        static double RestOf(Ship ship) => ship.boon?.dashRest ?? Data.DashRest;

        /// <summary>Lo scafo che ricresce da solo. In battaglia va a metà.</summary>
        void Regrow(double dt)
        {
            var player = Player;
            if (!Data.Gentle || player == null || study.Level("riparazione") == 0) return;
            var full = Data.StatsFor(player).maxHp;
            if (player.hp < full) player.hp = Math.Min(full, player.hp + full * study.Share("riparazione") * dt * (InBattle ? .5 : 1));
        }

        /// <summary>Una palla che attraversa la nave fantasma: solo durante lo Scatto.</summary>
        bool Through(Ship target) => Data.Gentle && Ghostly(target) && Random() < study.Share(target.id == world.playerId ? "fantasma" : "spettrale");
        /// <summary>Trasparente in questo momento: la nave del giocatore nel suo Scatto, e con "Squadra fantasma" anche chi la segue.</summary>
        public bool Ghostly(Ship ship) => ship.ghost && ship.owner == Owner.Player
            && (ship.id == world.playerId ? Dashing(ship) : ship.post?.kind == PostKind.Follow && Player != null && Dashing(Player));

        /// <summary>Le palle del giocatore e della sua squadra curvano in volo verso il bersaglio, fino ai metri della ricerca.</summary>
        void Bend(Shot shot, double dt)
        {
            if (!Data.Gentle || shot.look != HitLook.Ball || study.Level("correzione") == 0) return;
            var from = world.ShipBy(shot.fromId);
            var target = world.ShipBy(shot.targetId);
            if (from == null || target == null || from.owner != Owner.Player || from.category == Category.Tower) return;
            var left = Math.Max(0, shot.flight - shot.time);
            double sin = M.Sin(target.heading), cos = M.Cos(target.heading);
            var there = new Pt(target.x + (sin * target.speed + cos * target.slide) * left, target.z + (cos * target.speed - sin * target.slide) * left);
            var far = M.Distance(shot.end, there);
            if (far < .01) return;
            var step = Math.Min(far, study.Share("correzione") * 100 * dt / shot.flight);
            shot.end = new Pt(shot.end.x + (there.x - shot.end.x) / far * step, shot.end.z + (there.z - shot.end.z) / far * step);
        }

        /// <summary>Le navi della squadra che a fine battaglia riemergono accanto al giocatore, invece di aspettare in porto.</summary>
        void Resurface()
        {
            if (Player == null || InBattle) return;
            foreach (var laid in world.laid.FindAll(l => l.rises))
            {
                laid.rises = false;
                var ship = laid.ship;
                var player = Player;
                var side = player.heading + M.PI / 2;
                Relaunch(laid);
                ship.At = navigator.NearestSea(new Pt(player.x + M.Sin(side) * 16, player.z + M.Cos(side) * 16));
                ship.heading = player.heading;
                ship.hp = Math.Max(1, Data.StatsFor(ship).maxHp * .1);
                world.events.Add(new GameEvent(EventType.Resurfaced) { ship = ship, shipId = ship.id, at = ship.At });
            }
        }
    }
}
