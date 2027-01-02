using System.Collections.Generic;
using System.Linq;

namespace Arrg.Regole
{
    public static class Names
    {
        /// <summary>Servono almeno tanti nomi quante sono le isole.</summary>
        static readonly string[] islands =
        {
            "Cala Teschio", "Punta Gabbiano", "Terra Bruciata", "Isola del Guercio", "Baia Smeralda", "Scoglio Nero", "Porto Malanno",
            "Isola Tartaruga", "Cala Perduta", "Capo Tempesta", "Isola dei Corvi", "Baia del Rum", "Punta Forca", "Isola Sirena", "Cala Moneta",
            "Dente di Squalo", "Isola Senza Luna", "Porto Sciacallo", "Baia Quieta", "Isola del Naufrago", "Capo Coltello", "Cala Corallo",
            "Isola Vedova", "Punta Ancora", "Isola delle Spezie", "Baia Nebbiosa", "Porto Fortuna", "Isola Tamarindo", "Capo Spettro",
            "Cala dei Sette", "Isola Bandiera", "Punta Bussola",
        };
        static readonly string[] ports =
        {
            "Porto Vecchio", "Molo Storto", "Approdo Rosso", "Darsena del Boia", "Porto Barile", "Molo dei Gatti", "Ancoraggio Salato",
            "Porto Polena", "Darsena Verde", "Molo Spezzato", "Porto Bombarda", "Approdo dei Folli", "Porto Conchiglia", "Molo Benedetto",
            "Darsena Muta", "Porto Randagio", "Approdo del Nostromo", "Porto Civetta", "Molo Lungo", "Porto Sestante",
        };
        /// <summary>Oltre il primo mare i nomi si compongono: ne servono sempre di nuovi.</summary>
        static readonly string[] lands =
        {
            "Isola", "Cala", "Baia", "Capo", "Punta", "Scoglio", "Rada",
        };
        static readonly string[] landEnds =
        {
            "del Corsaro", "del Vento", "della Lanterna", "del Pellicano", "della Balena", "dei Relitti", "del Timone", "della Bonaccia",
            "del Mezzomarinaio", "dei Granchi", "della Mezzaluna", "del Forziere", "dei Giuramenti", "del Cannone", "della Marea", "del Pappagallo",
            "dei Fuochi", "del Silenzio",
        };
        static readonly string[] harbours =
        {
            "Porto", "Molo", "Approdo", "Darsena", "Ancoraggio", "Banchina", "Scalo",
        };
        static readonly string[] harbourEnds =
        {
            "del Nocchiero", "della Gomena", "dei Contrabbandieri", "del Mozzo", "della Vela Nera", "del Gancio", "dei Tre Barili", "della Vedetta",
            "del Calafato", "del Riscatto", "della Rete", "dei Disertori", "del Doblone", "della Prua", "dei Bucanieri", "del Sartiame",
            "della Campana", "del Vecchio Lupo",
        };

        /// <summary>I nomi di un mare lontano: tutti i mari pescano dallo stesso mazzo, così nel mondo non ce ne sono due uguali.</summary>
        static List<string> Far(string[] starts, string[] ends, long seed, int sea, int count)
        {
            var deck = M.Shuffled(starts.SelectMany(start => ends.Select(end => $"{start} {end}")), seed);
            return Enumerable.Range(0, count).Select(i =>
            {
                var at = (sea - 2) * count + i;
                var lap = at / deck.Count;
                return deck[at % deck.Count] + (lap > 0 ? $" {lap + 1}" : "");
            }).ToList();
        }
        public static List<string> FarIslands(long seed, int sea, int count) => Far(lands, landEnds, seed, sea, count);
        public static List<string> FarPorts(long seed, int sea, int count) => Far(harbours, harbourEnds, seed + 1, sea, count);

        /// <summary>Gli stessi nomi per lo stesso seme, mai due uguali.</summary>
        public static List<string> Islands(long seed, int count) => M.Shuffled(islands, seed).Take(count).ToList();
        public static List<string> Ports(long seed, int count) => M.Shuffled(ports, seed).Take(count).ToList();
    }
}
