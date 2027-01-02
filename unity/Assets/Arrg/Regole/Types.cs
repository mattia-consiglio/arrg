using System;
using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    /// <summary>`Tower` è un fortino in mare: segue le stesse regole delle navi, ma sta fermo. Da `Crab` in poi sono mostri.</summary>
    public enum Category { Boss, Flagship, Cargo, Bomb, Ward, Tower, Crab, Shark, Octopus, Jelly, Angler, Serpent, Kraken }
    public enum Faction { Navy, Bucs }
    /// <summary>L'ordine conta: è quello in cui le merci si scaricano e si mostrano. Aggiungerne una non rovina le partite salvate, che le chiamano per nome.</summary>
    public enum Good
    {
        Food, Water, Rum, Cane, Wood, Iron,
        Grain, Flour, Biscuit, Plank, Ingot, Cannon, Ration, Cotton, Cloth, Nugget, Bullion, Jewel,
        /// <summary>Ciò che sparano i cannoni: palle di fortuna, rinforzate e di cannone.</summary>
        Scrap, Bound, Ball,
        Claw, Tooth, Ink, Glow, Lamp, Scale, Heart, Moon, Salt, Bone,
    }
    public enum GearId { Hull, Guns, Sails, Armour }
    public enum Owner { Player, Enemy }
    public enum PostKind { Follow, Guard, Escort }
    /// <summary>Come attacca un mostro: schiaffo di tentacoli, chela a rampino, scosse, acido, testata o morso.</summary>
    public enum Style { Slap, Claw, Shock, Spit, Ram, Bite }
    /// <summary>Che cosa ha colpito.</summary>
    public enum HitLook { Ball, Venom, Slap, Claw, Shock, Spit, Ram, Bite }
    public enum Phase { Strike, Approach, Away, Aim, Charge, Hold, Recoil }
    public enum Biome { Farm, Forest, Mountain, Rock }
    /// <summary>Ciò che si può potenziare in un porto, ognuno con il suo livello.</summary>
    public enum WorksId { Store, Work, Step, Tower }
    /// <summary>`Auto` lascia ciò che il porto lavora e vende ciò che non serve più avanti.</summary>
    public enum Deliver { Auto, Store, Sell, Keep }
    /// <summary>Le palle di fortuna si fanno con quello che c'è.</summary>
    public enum WorkshopId { Wood, Iron, Both }
    public enum AbilityId { Salvage, Dash, Arms, Freight, Course }
    /// <summary>`Night` è sempre notte, `Dry` non ha quasi acqua dolce, `Beasts` è pieno di mostri.</summary>
    public enum SeaRule { Night, Dry, Beasts }

    public struct StatPoints
    {
        public int life, attack, hold;
        public StatPoints(int life, int attack, int hold) { this.life = life; this.attack = attack; this.hold = hold; }
        public int Spent => life + attack + hold;
        public int this[int stat]
        {
            get => stat == 0 ? life : stat == 1 ? attack : hold;
            set { if (stat == 0) life = value; else if (stat == 1) attack = value; else hold = value; }
        }
    }

    /// <summary>Quantità di ogni merce, a bordo o in magazzino.</summary>
    public sealed class Goods
    {
        public readonly double[] v = new double[Data.GoodCount];
        public double this[Good id] { get => v[(int)id]; set => v[(int)id] = value; }
        public Goods Copy() { var next = new Goods(); Array.Copy(v, next.v, v.Length); return next; }
    }

    public struct ShipStats
    {
        public double maxHp;
        /// <summary>Danno di una singola palla di cannone.</summary>
        public double damage;
        /// <summary>Colpi per bordata.</summary>
        public int cannons;
        public double hold, speed;
        /// <summary>Raggio di tiro.</summary>
        public double range;
        /// <summary>Raggio di ingombro, usato per collisioni e colpi a segno.</summary>
        public double radius;
        public double reload;
    }

    /// <summary>Seguire il giocatore, difendere un porto o scortare il mercantile di una rotta. `id` è 0 per chi segue.</summary>
    public sealed class Post
    {
        public readonly PostKind kind;
        public readonly int id;
        public Post(PostKind kind, int id) { this.kind = kind; this.id = id; }
        public bool Same(Post other) => other != null && other.kind == kind && other.id == id;
    }

    /// <summary>L'attacco in corso di un mostro.</summary>
    public sealed class Assault
    {
        /// <summary>`Strike` colpisce da fermo, le altre sono le fasi di chi si lancia contro la nave.</summary>
        public Phase phase;
        /// <summary>Secondi dall'inizio della fase, e quanto dura se è un attacco da fermo.</summary>
        public double age, length;
        public int targetId;
        /// <summary>Colpi già arrivati.</summary>
        public int dealt;
        /// <summary>Da che parte comincia, -1 o 1.</summary>
        public int side = 1;
        /// <summary>Punto della fiancata a cui mira ogni colpo.</summary>
        public List<Pt> aims = new List<Pt>();
    }

    public sealed class Ship
    {
        public int id;
        public Owner owner;
        public Category category;
        public int level;
        public double xp;
        public StatPoints points;
        /// <summary>Livello di ogni equipaggiamento, 0 se non c'è.</summary>
        public int[] gear = new int[4];
        public Goods cargo;
        /// <summary>Umore dell'equipaggio da 0 a 100. A 50 non cambia nulla.</summary>
        public double mood;
        /// <summary>Dopo una sconfitta la prossima ridistribuzione dei punti è gratuita.</summary>
        public bool freeRespec;
        public double hp, x, z;
        /// <summary>0 guarda verso +z, cresce verso +x.</summary>
        public double heading;
        public double speed;
        /// <summary>Punti ancora da raggiungere, il primo è il prossimo.</summary>
        public List<Pt> path = new List<Pt>();
        public int? targetId;
        /// <summary>true: insegue il bersaglio. false: spara se è a tiro ma segue la rotta.</summary>
        public bool chasing;
        public double reloadLeft;
        /// <summary>Isola a cui sta andando ad attraccare, oppure dove è già in porto.</summary>
        public int? dockPort;
        public bool docked;
        /// <summary>Zona di movimento dei nemici.</summary>
        public Pt home;
        public double roam;
        /// <summary>Porto che difende, null per chi gira in mare aperto.</summary>
        public int? guards;
        /// <summary>Porto del giocatore che sta assaltando.</summary>
        public int? raids;
        /// <summary>Ordine di una nave da guerra del giocatore, null per tutte le altre.</summary>
        public Post post;
        /// <summary>Secondi prima di poter usare di nuovo lo scatto, 0 se è pronto.</summary>
        public double dash;
        /// <summary>Ciò che le ricerche danno a questa nave: null per i nemici.</summary>
        public Boon boon;
        /// <summary>Secondi che restano a una nave risorta dal fondo, 0 per tutte le altre.</summary>
        public double risen;
        /// <summary>Durante lo Scatto diventa trasparente.</summary>
        public bool ghost => boon?.ghost == true;
        /// <summary>Livello più basso con cui può tornare in mare.</summary>
        public int baseLevel;
        /// <summary>Attacca per primo chi entra nella sua zona.</summary>
        public bool fierce;
        /// <summary>Bandiera di una nave nemica in mare aperto.</summary>
        public Faction? faction;
        /// <summary>Sta combattendo una battaglia tra fazioni: non torna in mare se affonda.</summary>
        public bool brawler;
        /// <summary>Secondi di inseguimento rimasti prima di perdere interesse.</summary>
        public double aggro;
        public double wait, gold, repathLeft;
        /// <summary>Velocità con cui sta virando, usata dai mostri che curvano con calma.</summary>
        public double spin;
        /// <summary>Velocità di lato, mentre tiene il fianco verso il nemico.</summary>
        public double slide;
        /// <summary>Lo scontro in corso, per i nemici.</summary>
        public Duel duel;
        /// <summary>Il fianco rivolto al bersaglio: 1 il destro, -1 il sinistro.</summary>
        public int side;
        /// <summary>Da che parte sta girando attorno al bersaglio, 0 se non serve.</summary>
        public int around;
        /// <summary>Dove sta andando mentre combatte, e dov'era il bersaglio quando lo ha deciso.</summary>
        public Pt? spot;
        public Pt seen;
        /// <summary>La meta verso cui si sta spostando, e da quanti secondi.</summary>
        public Pt bound;
        public double under;
        /// <summary>Tiene il fianco verso il bersaglio; insegue chi scappa; la meta l'ha scelta il giocatore; meta appena data; sta cambiando fianco.</summary>
        public bool latched, pursuit, chosen, fresh, swinging;
        public Assault assault;
        /// <summary>Per le prove: la stiva non finisce mai.</summary>
        public bool boundless;
        /// <summary>Le palle con cui sparerebbe adesso: contano per danno e gittata. Null per i nemici e per chi non ne ha.</summary>
        public Good? ammo;
        /// <summary>Le palle da usare per prime, finché ce ne sono. Con null si usano le migliori.</summary>
        public Good? prefers;
        /// <summary>Bordate da avere a bordo uscendo da un porto. Con null vale `Ammo.Quota`.</summary>
        public double? quota;
        /// <summary>Finite le palle si sparano pezzi del proprio scafo.</summary>
        public bool stripping;

        public Pt At { get => new Pt(x, z); set { x = value.x; z = value.z; } }
        public static implicit operator Pt(Ship s) => new Pt(s.x, s.z);
        public bool IsBeast => category >= Category.Crab;
        public bool IsWarship => (category == Category.Ward || category == Category.Bomb) && risen <= 0;
    }

    /// <summary>Aiuti per provare il gioco, spenti in una partita normale.</summary>
    public struct Trials
    {
        /// <summary>Tutta la vita torna ogni secondo, e la nave non può affondare.</summary>
        public bool heal;
        /// <summary>Stiva senza limiti.</summary>
        public bool hold;
        /// <summary>Provviste e palle di cannone non calano.</summary>
        public bool supplies;
        /// <summary>L'ora del giorno resta ferma.</summary>
        public bool clock;
        /// <summary>La vita resta com'è, qualunque cosa succeda: per guardare con calma una nave rovinata.</summary>
        public bool still;
        /// <summary>Oro e merci non calano.</summary>
        public bool goods;
        /// <summary>La vita non scende sotto questa parte di quella intera, da 0 a 1.</summary>
        public double least;
        /// <summary>Posti in più da cui si vede il mare.</summary>
        public List<Circle> lookouts;
    }

    public sealed class Shot
    {
        public HitLook look;
        public int id, fromId, targetId;
        /// <summary>Posto del cannone lungo la fiancata, da -1 a 1.</summary>
        public double along;
        public Pt start, end;
        /// <summary>Secondi prima che il cannone spari davvero.</summary>
        public double delay;
        public double time, flight, damage;
        /// <summary>Di una bordata critica, o super critica.</summary>
        public bool critical, super;
    }

    public sealed class Barrel
    {
        public int id;
        public double x, z, gold;
        /// <summary>Bottino di un mostro, se c'è.</summary>
        public Good? good;
        public double amount;
        public double life;
        /// <summary>Va da solo verso il giocatore.</summary>
        public bool drawn;
        /// <summary>L'ha perso il giocatore affondando: aspetta molto più degli altri, e resta salvato.</summary>
        public bool own;
        /// <summary>Perso nella sconfitta voluta: non scade, e la missione chiede di riprenderlo.</summary>
        public bool lesson;
        /// <summary>La stiva era piena quando il giocatore ci è passato.</summary>
        public bool refused;
        public Pt At { get => new Pt(x, z); set { x = value.x; z = value.z; } }
    }

    /// <summary>Un tratto di mare abitato da un mostro.</summary>
    public sealed class Lair
    {
        public int id, sea, level;
        public double x, z, r;
        /// <summary>Il mostro presente, null mentre il covo è vuoto.</summary>
        public int? shipId;
        /// <summary>Secondi prima del prossimo, e attesa intera.</summary>
        public double left, rest;
        public Resident next;
        /// <summary>Per le prove: il mostro è stato chiamato a mano, e resta a qualunque ora.</summary>
        public bool called;
        public Pt At => new Pt(x, z);
    }
    public sealed class Resident
    {
        public readonly Category category;
        public readonly int level;
        public Resident(Category category, int level) { this.category = category; this.level = level; }
    }

    /// <summary>La terra. Chi la governa si decide porto per porto.</summary>
    public sealed class Island
    {
        public int id, sea;
        /// <summary>Nome proprio, diverso a ogni partita.</summary>
        public string name;
        public Biome biome;
        public Pt center;
        /// <summary>Distanza dal centro oltre cui è di sicuro mare.</summary>
        public double radius;
        /// <summary>Terra emersa: unione di cerchi.</summary>
        public Circle[] land;
        /// <summary>Solo per le isole di prova: quanto contano rilievi e alberi, quanta roccia in più o in meno sulla costa e quanta gente in più per porto.</summary>
        /// <summary>Con quale versione delle regole si dispone ciò che sta sull'isola. Una partita tiene quella con cui è nata, così le sue isole non cambiano mai.</summary>
        public int rules = 1;
        public const int NewestRules = 6;
        public double relief = 1, woods = 1, rocks;
        public int crowd;
    }

    public sealed class Makes { public Good good; public double perMinute; public Makes(Good good, double perMinute) { this.good = good; this.perMinute = perMinute; } }
    /// <summary>Lavorazione: `ratio` unità di `from` diventano una di `to`.</summary>
    public sealed class Turns
    {
        public Good from, to;
        public double ratio, perMinute;
        public Turns(Good from, Good to, double ratio, double perMinute) { this.from = from; this.to = to; this.ratio = ratio; this.perMinute = perMinute; }
    }
    public sealed class Step
    {
        /// <summary>Quanto serve di ogni ingrediente per una unità.</summary>
        public (Good good, double ratio)[] from;
        public Good to;
        public double perMinute;
        public Step(Good to, double perMinute, params (Good good, double ratio)[] from) { this.to = to; this.perMinute = perMinute; this.from = from; }
    }

    /// <summary>Le navi da guerra che un porto deve avere: quelle che mancano le costruisce il cantiere.</summary>
    public sealed class Garrison
    {
        public int ward, bomb, level = 1;
        /// <summary>Navi perse di fila senza aver respinto un assalto.</summary>
        public int losses;
        public int Of(Category category) => category == Category.Ward ? ward : bomb;
        public Garrison Copy() => (Garrison)MemberwiseClone();
    }

    /// <summary>Chi difende un porto finché è nemico.</summary>
    public struct Defence
    {
        public int level, towers;
        public Category[] ships;
        public Defence(int level, int towers, params Category[] ships) { this.level = level; this.towers = towers; this.ships = ships; }
    }

    /// <summary>Prezzi migliori di quelli normali.</summary>
    public sealed class Discounts
    {
        public readonly Dictionary<Good, double> goods = new Dictionary<Good, double>();
        /// <summary>Oro per ogni punto vita.</summary>
        public double? repair;
        /// <summary>Moltiplicatore sugli equipaggiamenti.</summary>
        public double? gear;
        public Discounts Copy()
        {
            var next = new Discounts { repair = repair, gear = gear };
            foreach (var pair in goods) next.goods[pair.Key] = pair.Value;
            return next;
        }
    }

    /// <summary>Un porto con il suo magazzino, le sue lavorazioni e la sua difesa.</summary>
    public sealed class Port
    {
        public int id, islandId;
        /// <summary>Il numero del mare in cui si trova.</summary>
        public int sea;
        public string name;
        public Owner owner;
        public Pt dock;
        /// <summary>Direzione dal molo verso il mare.</summary>
        public double dockHeading;
        /// <summary>Fin dove si vede dal porto, attraverso la nebbia.</summary>
        public double vision = 80;
        /// <summary>Attorno al molo, se il porto è del giocatore, nessuno combatte.</summary>
        public double safeRadius = Data.SafeRadius;
        public Defence defence;
        public string specialty, effect;
        public Discounts prices = new Discounts();
        /// <summary>Prodotti che la gente del porto compra, oltre a ciò che qui si lavora.</summary>
        public Good[] demand;
        /// <summary>Dal secondo mare in poi: qui ci sono anche tela e oro.</summary>
        public bool far;
        /// <summary>Tutto ciò che il porto compra, e ciò che vende a chi attracca.</summary>
        public bool[] buys, sells;
        /// <summary>Oro guadagnato ogni minuto dalle tasse, fino a riempire la cassa.</summary>
        public double income, chestSize, chest;
        /// <summary>Ha un cantiere che costruisce navi mercantili.</summary>
        public bool shipyard;
        /// <summary>Materia prima che il porto produce da sola.</summary>
        public Makes makes;
        public Turns turns;
        /// <summary>Passaggio successivo della filiera, più lento: si costruisce a parte e lavora sul posto.</summary>
        public Step step;
        /// <summary>Il passaggio successivo con cui il porto nasce, null se nasce senza.</summary>
        public Step native;
        /// <summary>Tutto ciò che si può scegliere come passaggio successivo, per primo quello con cui il porto nasce.</summary>
        public Step[] crafts;
        /// <summary>Secondi prima che la lavorazione appena scelta cominci, 0 se è pronta.</summary>
        public double refit;
        /// <summary>Secondi prima che il porto torni a produrre dopo un saccheggio, 0 se lavora.</summary>
        public double halted;
        /// <summary>Palle di cannone in vendita: le portano altri mercanti, e tornano piano piano.</summary>
        public double shelf;
        /// <summary>Palle da tenere sempre in magazzino: i mercantili riempiono fin qui e caricano solo ciò che avanza.</summary>
        public double goal = Ammo.Goal;
        /// <summary>Con cosa si fanno qui le palle di fortuna, null se non se ne fanno.</summary>
        public WorkshopId? workshop;
        /// <summary>Quanto lavora il passaggio successivo: 0 fermo, 1 al massimo.</summary>
        public double share = 1;
        /// <summary>Ritmo di lavoro in questo momento: 1 di giorno, meno di notte.</summary>
        public double pace = 1;
        /// <summary>Quanto rende ogni merce del giocatore grazie alla qualità, uguale in tutti i porti.</summary>
        public double[] quality;
        /// <summary>Quanto rincarano le merci, e quanta parte delle tasse si raccoglie, con le ricerche del giocatore.</summary>
        public double dear = 1, tithe = 1;
        /// <summary>Ciò che il porto ha prodotto dall'ultimo "Carico raddoppiato".</summary>
        public Goods made = new Goods();
        /// <summary>Spazio del magazzino al livello 1, condiviso da tutte le merci.</summary>
        public double storeSize;
        public Goods stock = new Goods();
        /// <summary>Le torri partono da 0: vanno costruite.</summary>
        public int[] levels = { 1, 1, 0, 0 };
        /// <summary>Il lato del molo con più acqua, 0 finché nessuno lo ha chiesto.</summary>
        internal int openSide;
        /// <summary>Ora vera fino a cui nessuno può attaccarlo.</summary>
        public double truceUntil;
        public Garrison garrison = new Garrison();
        /// <summary>I rapporti di contrabbando, finché il porto è nemico.</summary>
        public Contact contact = new Contact();
        /// <summary>Ciò che il giocatore ha trattato qui di persona.</summary>
        public Stall stall = new Stall();
        /// <summary>Quanto rende in più un porto conquistato dove il giocatore era già conosciuto: 1 è normale.</summary>
        public double welcome = 1;
        /// <summary>Quanto producono in più, e quanto sono più grandi i magazzini, grazie alle ricerche.</summary>
        public double skill = 1, room = 1;

        public int Level(WorksId id) => levels[(int)id];
        public bool Buys(Good id) => buys[(int)id];
        public bool Sells(Good id) => sells[(int)id];
        /// <summary>Una copia con magazzino, livelli e difese suoi.</summary>
        public Port Copy()
        {
            var next = (Port)MemberwiseClone();
            next.stock = stock.Copy();
            next.levels = (int[])levels.Clone();
            next.garrison = garrison.Copy();
            next.prices = prices.Copy();
            next.contact = contact.Copy();
            next.stall = stall.Copy();
            return next;
        }
    }

    /// <summary>Come va il contrabbando con un porto nemico.</summary>
    public sealed class Contact
    {
        /// <summary>Consegne riuscite, meno quelle finite male.</summary>
        public double trust;
        /// <summary>Spazio di merce comprata e venduta da poco: cala con il tempo.</summary>
        public double bought, sold;
        /// <summary>Il giocatore è stato Socio: la gente se ne ricorda anche dopo un attacco.</summary>
        public bool friend;
        public Contact Copy() => (Contact)MemberwiseClone();
    }

    public sealed class Stop
    {
        public int portId;
        public Deliver deliver;
        public Good? load;
        /// <summary>Quanta merce deve avere a bordo prima di ripartire. Con 0 riparte dopo una breve sosta.</summary>
        public double least;
        /// <summary>Svuota la cassa del porto. L'oro diventa del giocatore arrivando alla prima tappa.</summary>
        public bool collect;
        /// <summary>In un porto nemico: quanta parte della sua quantità usare, 0 se la solita, e se arrivarci solo col buio.</summary>
        public double dose;
        public bool dark;
        /// <summary>Punti di navigazione verso la tappa successiva.</summary>
        public List<Pt> via = new List<Pt>();
        public Stop() { }
        public Stop(int portId, Good? load = null) { this.portId = portId; this.load = load; }
        /// <summary>`via` a mano si perde quando cambiano le tappe.</summary>
        public Stop Copy(bool keepVia = true)
        {
            var next = (Stop)MemberwiseClone();
            next.via = keepVia ? new List<Pt>(via) : new List<Pt>();
            return next;
        }
    }

    /// <summary>Un giro che una nave ripete da sola. Con una sola tappa non c'è rotta: la nave aspetta in quel porto.</summary>
    public sealed class Route
    {
        public int id, shipId;
        public List<Stop> stops;
        /// <summary>Tappa verso cui sta andando, o dove è ferma.</summary>
        public int next;
        /// <summary>Secondi passati alla tappa, null se sta navigando.</summary>
        public double? waiting;
        public bool fleeing;
        /// <summary>Oro guadagnato finora.</summary>
        public double earned;
        /// <summary>Se la nave affonda il cantiere ne costruisce un'altra, dello stesso livello.</summary>
        public bool renew;
        /// <summary>Navi perse di fila, senza un giro intero in mezzo.</summary>
        public int losses;
        /// <summary>Livello dell'ultima nave.</summary>
        public int level = 1;
        /// <summary>La nave va in porto per essere venduta.</summary>
        public bool selling;

        /// <summary>Da dove la nave non si sposta più, da quanti secondi, e quante volte si è già provato a liberarla.</summary>
        internal Pt mark, stuck;
        /// <summary>La merce a bordo caricata nel porto che la produce: solo questa può raddoppiare.</summary>
        public Goods fresh = new Goods();
        internal double idle;
        internal int tries;
        internal string planKey;
        internal RoutePlan plan;
        /// <summary>La stessa rotta con altre tappe, per provare un giro prima di sceglierlo.</summary>
        public Route With(List<Stop> other) => new Route { id = id, shipId = shipId, stops = other, next = next, waiting = waiting, level = level };
    }

    public enum EventType
    {
        Fire, Hit, Assault, Splash, Sunk, Pickup, Collected, Conquered, Docked, Respawn, Dash, Xp, LevelUp, SafeWater, Raided, Built,
        /// <summary>Il cantiere ha smesso di rimpiazzare le navi di una rotta, o di una guarnigione.</summary>
        SuspendedRoute, SuspendedGarrison,
        /// <summary>Ricerche: la nave è sparita, ha resistito all'ultimo colpo, un nemico è risorto, le onde hanno riportato merce, un carico è raddoppiato.</summary>
        Hid, Stood, Risen, Washed, Doubled,
        Sold, ShipSold, RanOut, LostInterest,
        /// <summary>Un nemico con poca vita scappa, e poi si è salvato.</summary>
        Flees, Escaped,
        /// <summary>Chi si andava a cercare è in vista: l'attacco è cominciato, a meno che si volesse solo raggiungerlo.</summary>
        Spotted,
        /// <summary>Chi si andava a cercare non c'è più.</summary>
        Vanished,
        Lair, Raid, Repelled, Lost, Plundered, Emerge, Dive, Brawl, United, Boss, BossBeaten, Opened, Loot,
        /// <summary>Uno scambio di contrabbando riuscito, o scoperto.</summary>
        Smuggled, Caught,
        /// <summary>Una nave della squadra, abbattuta in battaglia, è riemersa accanto al giocatore.</summary>
        Resurfaced,
        /// <summary>Il giocatore ha provato a sparare senza palle.</summary>
        Dry,
        /// <summary>Palle caricate da sole entrando in un proprio porto.</summary>
        Restocked,
        /// <summary>Una missione appena compiuta.</summary>
        Mission,
        /// <summary>La nave della lezione è in arrivo. Con `flag` ha già affondato il giocatore.</summary>
        Lesson,
    }

    /// <summary>Qualcosa che è successo. Ogni tipo usa solo i campi che gli servono.</summary>
    public sealed class GameEvent
    {
        public EventType type;
        public int shipId, fromId, portId, lairId, sea, level;
        public Pt at;
        public double damage, gold, amount;
        public HitLook look;
        public Style style;
        public Category category;
        public Good good;
        /// <summary>`Sold`: è soprattutto oro raccolto dalle casse. `Spotted`: ci si voleva solo avvicinare. `SafeWater`: si è entrati. `Loot`: la stiva è piena. `Caught`: le navi di guardia inseguono il mercantile.</summary>
        public bool flag;
        /// <summary>`Hit`: il colpo era critico, o super critico.</summary>
        public bool critical, super;
        /// <summary>`Smuggled`: oro speso, e merce comprata in `good` e `amount`. `Caught`: oro e spazio di merce perduti.</summary>
        public double paid, lost;
        /// <summary>`Smuggled`: il gradino di fiducia appena raggiunto, o null. `Mission`: quale.</summary>
        public string text;
        public Ship ship;
        public Port port;
        public Shot shot;
        public GameEvent(EventType type) { this.type = type; }
    }

    public sealed class SeaInfo
    {
        public int number;
        public string name;
        /// <summary>Quanti livelli in più hanno nemici, difese e mostri rispetto al primo mare.</summary>
        public int rise;
        public SeaRule? rule;
        /// <summary>Cosa si trova di diverso, a parole.</summary>
        public string about;
        /// <summary>Merce che lasciano i mostri solo in questo mare.</summary>
        public Good? rare;
        /// <summary>Chi comanda. Batterlo apre il mare successivo.</summary>
        public string admiral;
    }

    /// <summary>Un mare del mondo, con ciò che ci è successo.</summary>
    public sealed class Sea
    {
        public SeaInfo info;
        /// <summary>Seme della sua mappa, fisso per tutta la partita.</summary>
        public long map;
        /// <summary>Falso per le partite cominciate sulla prima mappa, che era uguale per tutti.</summary>
        public bool generated;
        /// <summary>Regole con cui sono nate le sue isole. Un mare ancora chiuso segue le più recenti: nessuno c'è mai stato.</summary>
        public int rules;
        /// <summary>Come si sono corrette le sue isole alla nascita.</summary>
        public string plan;
        /// <summary>Vero se i varchi nelle sue mura si possono passare.</summary>
        public bool open;
        /// <summary>Il suo ammiraglio è affondato.</summary>
        public bool beaten;
        /// <summary>L'ammiraglio, null finché non arriva o dopo che è affondato.</summary>
        public int? bossId;
        public int Number => info.number;
        public SeaRule? Rule => info.rule;
    }

    /// <summary>Quello che il giocatore ha fatto in tutti i mari.</summary>
    public sealed class Tally
    {
        public double seconds;
        public int sunk, beasts, conquered, lost;
        public Tally Copy() => (Tally)MemberwiseClone();
    }

    /// <summary>Assalto in corso a un porto del giocatore.</summary>
    public sealed class Siege { public int portId; public bool arrived; public double time, seizing; }

    public sealed class Respawn { public EnemySpawn spawn; public double left; }

    public sealed class World
    {
        public double time;
        public long seed;
        public int nextId = 1;
        /// <summary>Il rettangolo che contiene tutti i mari.</summary>
        public Bounds bounds;
        /// <summary>I mari in ordine: quelli aperti e almeno il prossimo, ancora chiuso.</summary>
        public List<Sea> seas = new List<Sea>();
        public List<Island> islands = new List<Island>();
        public List<Port> ports = new List<Port>();
        public List<Ship> ships = new List<Ship>();
        /// <summary>Le navi della flotta abbattute, da riparare.</summary>
        public List<Laid> laid = new List<Laid>();
        public Ledger ledger = new Ledger();
        public List<Shot> shots = new List<Shot>();
        public List<Barrel> barrels = new List<Barrel>();
        public List<Route> routes = new List<Route>();
        public List<Lair> lairs = new List<Lair>();
        public int playerId;
        public Tally tally = new Tally();
        /// <summary>Nemici affondati che torneranno in mare.</summary>
        public List<Respawn> respawns = new List<Respawn>();
        /// <summary>Secondi prima che il giocatore torni in porto, null se è vivo.</summary>
        public double? playerRespawn;
        public Siege siege;
        public List<GameEvent> events = new List<GameEvent>();

        public Ship ShipBy(int? id)
        {
            if (id == null) return null;
            var wanted = id.Value;
            for (var i = 0; i < ships.Count; i++) if (ships[i].id == wanted) return ships[i];
            return null;
        }
        public Port PortBy(int? id)
        {
            if (id == null) return null;
            for (var i = 0; i < ports.Count; i++) if (ports[i].id == id.Value) return ports[i];
            return null;
        }
        public Route RouteBy(int id) => routes.Find(r => r.id == id);
        public Route RouteOf(int shipId) => routes.Find(r => r.shipId == shipId);
        /// <summary>Toglie una nave facendo un elenco nuovo, così chi sta scorrendo quello vecchio non se ne accorge.</summary>
        public void Remove(Func<Ship, bool> gone) => ships = ships.Where(s => !gone(s)).ToList();
    }

    public sealed class EnemySpawn
    {
        public Category category;
        public int level;
        public Pt home;
        public double roam;
        public int? guards;
        public bool fierce;
        public EnemySpawn() { }
        public EnemySpawn(Category category, int level, double x, double z, double roam) { this.category = category; this.level = level; home = new Pt(x, z); this.roam = roam; }
        public EnemySpawn Copy() => (EnemySpawn)MemberwiseClone();
    }
}
