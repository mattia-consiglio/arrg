using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Ciò che resta di una partita tra una volta e l'altra. I campi si possono aggiungere, mai cambiare di significato.</summary>
    public sealed class SavedGame
    {
        /// <summary>Seme del mondo.</summary>
        public long map;
        /// <summary>La versione delle regole con cui sono fatte le isole. Le partite di prima non ce l'hanno: è la 1.</summary>
        public int isles = 1;
        /// <summary>I mari già visti, dal primo. Se mancano c'è solo il primo, con la mappa disegnata a mano.</summary>
        public List<SavedSea> seas;
        public SavedPlayer player;
        /// <summary>I porti del giocatore e quelli persi, che tengono i loro livelli.</summary>
        public List<SavedPort> ports = new List<SavedPort>();
        public List<SavedRoute> routes = new List<SavedRoute>();
        /// <summary>Ora del mondo.</summary>
        public double time;
        /// <summary>Navi da guerra. Per chi scorta, l'ordine porta il posto della rotta nell'elenco invece del suo numero.</summary>
        public List<SavedWarship> fleet = new List<SavedWarship>();
        public Tally tally = new Tally();
        /// <summary>Ciò che il giocatore ha perso in mare e può ancora riprendere.</summary>
        public List<Barrel> wreck = new List<Barrel>();
        /// <summary>I difensori dei porti nemici, colpiti o affondati. Chi manca dall'elenco sta bene.</summary>
        public List<SavedGuard> guards = new List<SavedGuard>();
        /// <summary>Null nelle partite di prima delle missioni.</summary>
        public MissionLog missions;
        /// <summary>Null nelle partite di prima della ricerca: si contano i livelli che la nave ha già.</summary>
        public Study study;
        /// <summary>Il contrabbando: i porti nemici con cui si è trattato, e quelli conquistati dove ci si ricorda del giocatore.</summary>
        public List<SavedContact> contacts = new List<SavedContact>();
        /// <summary>Falso nelle partite di prima delle munizioni: allora le palle non finivano mai, e si parte con una scorta.</summary>
        public bool armed;
        /// <summary>Cominciata da quando l'incontro al largo è una scena: lì succede sempre, a qualunque livello.</summary>
        public bool story;
        /// <summary>La battaglia in corso, null se non si stava combattendo.</summary>
        public SavedBattle battle;
        public List<SavedLaid> laid = new List<SavedLaid>();
        public Ledger ledger;
        /// <summary>Il posto, nell'elenco delle rotte, del mercantile a cui la nave faceva da scorta.</summary>
        public int? escorting;
    }
    public sealed class SavedContact { public int id; public Contact contact; public Stall stall = new Stall(); public double welcome = 1; }
    public sealed class SavedPlayer
    {
        public double x, z, heading, hp, gold, xp, mood;
        public int level;
        public StatPoints points;
        public int[] gear = new int[4];
        public Goods cargo = new Goods();
        public bool freeRespec;
        public int? dockPort;
        /// <summary>Dove stava andando, e se andava a un porto: riaprendo il gioco riprende la rotta.</summary>
        public Pt? goal;
        public int? goalPort;
        /// <summary>I punti da cui ha scelto di passare per arrivarci.</summary>
        public List<Pt> via = new List<Pt>();
        public Good? prefers;
        public double? quota;
    }
    public sealed class SavedPort
    {
        public int id;
        public Owner owner;
        public double chest, share = 1, truceUntil;
        public Goods stock = new Goods();
        public int[] levels = { 1, 1, 0, 0 };
        public Garrison garrison = new Garrison();
        /// <summary>La seconda lavorazione scelta. Se manca è quella con cui il porto nasce, e così per il resto.</summary>
        public Good? craft;
        public double? refit, shelf, goal;
        /// <summary>Secondi di lavoro ancora fermo dopo un saccheggio. Manca se il porto lavora.</summary>
        public double halted;
        /// <summary>Ciò che ha prodotto dall'ultimo "Carico raddoppiato". Manca senza quella ricerca.</summary>
        public Goods made;
        public WorkshopId? workshop;
    }
    public sealed class SavedRoute
    {
        public List<Stop> stops;
        public int next;
        public double earned;
        public bool renew, selling;
        public int losses, level = 1;
        /// <summary>La merce a bordo che può raddoppiare. Manca senza quella ricerca.</summary>
        public Goods fresh;
        /// <summary>null se la nave è affondata e la rotta ne aspetta un'altra.</summary>
        public SavedTrader ship;
    }
    public sealed class SavedTrader
    {
        public double x, z, heading, hp, gold;
        public int level;
        public int[] gear = new int[4];
        public Goods cargo = new Goods();
    }
    public sealed class SavedWarship
    {
        public Category category;
        public double x, z, heading, hp;
        public int level;
        public StatPoints points;
        public Post post;
        /// <summary>Null nelle partite di prima delle munizioni.</summary>
        public Goods cargo;
    }
    /// <summary>Un difensore si riconosce dal suo posto. Ha `hp` se è in piedi, `left` secondi al ritorno se è affondato.</summary>
    public sealed class SavedGuard { public int port; public double x, z; public double? hp, left; }
}
