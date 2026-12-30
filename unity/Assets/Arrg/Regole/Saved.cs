using System.Collections.Generic;

namespace Arrg.Regole
{
    /// <summary>Ciò che resta di una partita tra una volta e l'altra. I campi si possono aggiungere, mai cambiare di significato.</summary>
    public sealed class SavedGame
    {
        /// <summary>Seme del mondo.</summary>
        public long map;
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
        /// <summary>I difensori dei porti nemici, colpiti o affondati. Chi manca dall'elenco sta bene.</summary>
        public List<SavedGuard> guards = new List<SavedGuard>();
    }
    public sealed class SavedPlayer
    {
        public double x, z, heading, hp, gold, xp, mood;
        public int level;
        public StatPoints points;
        public int[] gear = new int[4];
        public Goods cargo = new Goods();
        public bool freeRespec;
        public int? dockPort;
    }
    public sealed class SavedPort
    {
        public int id;
        public Owner owner;
        public double chest, share = 1, truceUntil;
        public Goods stock = new Goods();
        public int[] levels = { 1, 1, 0, 0 };
        public Garrison garrison = new Garrison();
    }
    public sealed class SavedRoute
    {
        public List<Stop> stops;
        public int next;
        public double earned;
        public bool renew, selling;
        public int losses, level = 1;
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
    }
    /// <summary>Un difensore si riconosce dal suo posto. Ha `hp` se è in piedi, `left` secondi al ritorno se è affondato.</summary>
    public sealed class SavedGuard { public int port; public double x, z; public double? hp, left; }
}
