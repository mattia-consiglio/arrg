using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Arrg.Regole;
using static Arrg.Gioco.Ui;

namespace Arrg.Gioco
{
    /// <summary>I pezzi che si ripetono in ogni scheda, e come si scrivono i numeri.</summary>
    public static class Pezzi
    {
        static readonly CultureInfo Italiano = CultureInfo.GetCultureInfo("it-IT");
        public static string Decimale(double n) => Math.Round(n, 1).ToString("#,0.#", Italiano);
        /// <summary>Sempre con un decimale: un numero che cambia di continuo non balla.</summary>
        public static string Fisso(double n) => n.ToString("#,0.0", Italiano);
        /// <summary>Un valore e, accanto, di quanto cambia col miglioramento: "6 <verde>+1,8</verde>". La somma torna sempre con le cifre che si leggono.</summary>
        public static string Cresce(double ora, double poi, int cifre = 1)
        {
            // Un passo troppo piccolo per le cifre scelte ne chiede una in più, e così i valori sotto l'uno.
            if (cifre == 1 && ora < 1 && Math.Abs(Math.Round(poi, 1) - poi) > .01 || Math.Round(ora, cifre) == Math.Round(poi, cifre) && Math.Abs(poi - ora) > 1e-6) cifre++;
            var (a, b) = (Math.Round(ora, cifre), Math.Round(poi, cifre));
            string Scritto(double n) => n.ToString(cifre == 0 ? "#,0" : "#,0." + new string('#', cifre), Italiano);
            return Scritto(a) + (a == b ? "" : " " + Piu((b > a ? "+" : "−") + Scritto(Math.Abs(b - a))));
        }
        /// <summary>Ciò che si guadagna migliorando, in verde e in grassetto.</summary>
        public static string Piu(string testo) => $"<color=#2a7a26><b>{testo}</b></color>";
        public static string Intero(double n) => Math.Floor(n).ToString("0", Italiano);
        /// <summary>L'oro che si ha o si riceve: da mille in su in migliaia, 1327 è 1,3K. Per difetto, così non sembra mai di averne di più. I conti usano sempre il numero esatto.</summary>
        public static string Soldi(double n) => Breve(Math.Floor(n + 1e-6), Math.Floor);
        /// <summary>L'oro che si paga: arrotondato per eccesso, così non sembra mai di potersi permettere ciò che non si può.</summary>
        public static string Prezzo(double n) => Breve(Math.Ceiling(n - 1e-6), Math.Ceiling);
        static string Breve(double n, Func<double, double> taglia)
        {
            if (n < 1000) return n.ToString("0", Italiano);
            var migliaia = taglia(n / 100) / 10;
            return migliaia < 1000 ? migliaia.ToString("0.#", Italiano) + "K" : (taglia(n / 100000) / 10).ToString("#,0.#", Italiano) + "M";
        }
        /// <summary>Quanto sta in una stiva, che nelle prove può non finire mai.</summary>
        /// <summary>Quanto c'è in stiva: finché ci sta, l'arrotondamento non deve mai mostrare più della capienza.</summary>
        public static string Carico(double usato, double stiva) => $"{(usato <= stiva + 1e-6 ? Math.Min(Math.Round(usato), Math.Floor(stiva + 1e-6)) : Math.Round(usato)):0}";
        public static string Capienza(double stiva) => stiva >= Data.EndlessHold ? "∞" : Intero(stiva);
        public static string Orologio(double secondi) { var s = (int)Math.Round(secondi); return $"{s / 60}:{s % 60:00}"; }
        public static string Elencati(IReadOnlyList<string> p) => p.Count < 2 ? string.Concat(p) : string.Join(", ", p.Take(p.Count - 1)) + " e " + p[p.Count - 1];
        public static string Grande(string t) => char.ToUpper(t[0]) + t.Substring(1);
        public static string Piccolo(Good id) => Data.Of(id).name.ToLower();
        /// <summary>Quanta merce, con il nome al singolare quando è una: "1 galletta", "4 lingotti".</summary>
        public static string Quanti(double n, Good id) => $"{Decimale(n)} {(n == 1 ? Uno(id) : Piccolo(id).Replace("canna da", "canne da"))}";
        static string Uno(Good id) => id switch
        {
            Good.Biscuit => "galletta", Good.Plank => "asse", Good.Ingot => "lingotto", Good.Cannon => "cannone", Good.Ration => "razione da viaggio",
            _ => Piccolo(id).StartsWith("palle") ? "palla" + Piccolo(id).Substring(5).Replace("rinforzate", "rinforzata") : Piccolo(id),
        };
        public static string Nome(Good id) => Data.Of(id).name;
        public static string Ic(Good id) => id.ToString().ToLowerInvariant();
        public static string Ic(GearId id) => id.ToString().ToLowerInvariant();
        public static string Ic(Category id) => id == Category.Cargo ? "trader" : id == Category.Boss ? "crown" : id >= Category.Crab ? "beast_" + id.ToString().ToLowerInvariant() : id == Category.Flagship ? "ship" : id.ToString().ToLowerInvariant();

        public static Nodo Oro(double quanto) => Oro(Soldi(quanto));
        public static Nodo Costa(double quanto) => Oro(Prezzo(quanto));
        public static Nodo Oro(string quanto) => D("riga stretta", I("gold", 20), T(quanto));
        /// <summary>Un'icona con accanto un valore.</summary>
        public static Nodo Dato(string icona, string valore, string classi = "", float grande = 20) => D("riga stretta " + classi, I(icona, grande), T(valore));
        public static Nodo Bottone(string icona, string scritta, Action act, bool fuoco = false, bool spento = false, bool acceso = false) =>
            B(fuoco ? "fuoco" : acceso ? "acceso" : "", act, icona == null ? null : I(icona), scritta == null ? null : T(scritta)).Spento(spento);
        public static Nodo Quadro(string icona, Action act, bool acceso = false, bool avviso = false, bool spento = false, int grande = 30) =>
            B(acceso ? "quadro acceso" : "quadro", act, I(icona, grande), avviso ? T("!", "avviso") : null).Spento(spento);

        public static Nodo Barra(double parte, string testo, string classi = "", string icona = null) =>
            D("barra " + classi, D("piena").Stile(s => s.width = UnityEngine.UIElements.Length.Percent((float)Math.Max(0, Math.Min(1, parte)) * 100)), D("sopra riga stretta", icona == null ? null : I(icona, 16), T(testo)));

        /// <summary>Un titolo con una riga più piccola sotto.</summary>
        public static Nodo Nome(string titolo, string sotto = null) => D("nome", T(titolo), sotto == null ? null : T(sotto, "piccolo"));

        /// <summary>La stiva intera: ogni merce ha il suo colore, più chiaro ciò che si sta comprando.</summary>
        public static Nodo Stiva(Goods carico, double posto, Goods scambio = null)
        {
            // Una stiva senza fine si mostra piena a metà: resta leggibile che cosa contiene.
            var piena = posto < Data.EndlessHold ? posto : Math.Max(50, Data.AllGoods.Sum(id => (carico[id] + Math.Max(0, scambio?[id] ?? 0)) * Data.Of(id).size) * 2);
            Nodo Pezzo(Good id, double quanto, bool nuovo) => quanto <= 0 ? null : D("merce").Chiave(id + (nuovo ? "+" : "")).Stile(s =>
            {
                s.width = UnityEngine.UIElements.Length.Percent((float)(quanto * Data.Of(id).size / piena * 100));
                s.backgroundColor = nuovo ? UnityEngine.Color.Lerp(Tinte.Di(id), UnityEngine.Color.white, .45f) : Tinte.Di(id);
            });
            return D("stiva", Tutti(Data.AllGoods.SelectMany(id => new[] { Pezzo(id, Progress.UnitsOf(carico, id) + Math.Min(0, scambio?[id] ?? 0), false), Pezzo(id, scambio?[id] ?? 0, true) })));
        }

        /// <summary>Pulsante − o +: un tocco vale 1, tenendolo premuto accelera.</summary>
        public static Nodo Passo(string segno, bool spento, Action<int> act, bool largo = false) =>
            new Nodo { tipo = Nodo.Tipo.Pulsante, classi = largo ? "" : "quadro segno", ripete = true, spento = spento, cambia = n => act((int)n), figli = new[] { largo ? T(segno) : T(segno, "punta") } };

        public static Nodo Linguette<K>(K quale, Action<K> cambia, params (K id, string nome, string icona)[] voci) =>
            new Nodo { tipo = Nodo.Tipo.Lista, fila = true, classi = "linguette", figli = voci.Select(v => B(Equals(v.id, quale) ? "acceso" : "", () => cambia(v.id), I(v.icona), T(v.nome)).Guida($"{typeof(K).Name}.{v.id}", !Equals(v.id, quale))).ToArray() };

        /// <summary>Una casella da spuntare, con tutta la riga da toccare.</summary>
        public static Nodo Casella(string nome, string sotto, bool si, Action<bool> cambia) =>
            B("voce", () => cambia(!si), Nome(nome, sotto), D(si ? "casella spunta" : "casella", si ? I("check", 24) : null));

        /// <summary>Una scelta tra poche voci: quella attuale in mezzo a due frecce, e un puntino per ognuna.</summary>
        public static Nodo Scelta<V>(V quale, Action<V> cambia, params (V valore, string nome)[] voci)
        {
            var ora = Array.FindIndex(voci, v => Equals(v.valore, quale));
            // Un valore che non è tra le voci sta prima della prima: la freccia avanti porta lì.
            Nodo Freccia(string segno, int dove) => B("quadro segno", () => cambia(voci[dove].valore), T(segno, "punta")).Spento(dove < 0 || dove >= voci.Length);
            return D("scelta", Freccia("‹", ora - 1),
                D("scelta-voce", T(ora < 0 ? "–" : voci[ora].nome, "scelta-nome"), D("puntini", voci.Length > 12 ? new[] { T($"{ora + 1} di {voci.Length}", "piccolo") } : voci.Select((_, i) => D(i == ora ? "puntino pieno" : "puntino")).ToArray())),
                Freccia("›", ora + 1));
        }

        /// <summary>Un numero da scrivere.</summary>
        public static Nodo Campo(string testo, Action<string> scrive) => new Nodo { tipo = Nodo.Tipo.Campo, classi = "campo", testo = testo, scrive = scrive };

        public static Nodo Scheda(string titolo, Action chiudi, Nodo lato, Nodo linguette, params Nodo[] dentro) =>
            D("scheda pergamena blocca", Pergamena.Testata(titolo, B("quadro chiudi", chiudi, I("close", 24)).Guida("chiudi"), lato == null ? null : D("lato", lato), linguette), Pergamena.Pagina(titolo.Split(new[] { "  " }, StringSplitOptions.None)[0], dentro));
        /// <summary>Ciò che resta fermo sotto il foglio, sulla nebbia.</summary>
        public static Nodo Piede(this Nodo scheda, Nodo piede) { if (piede != null) scheda.figli = scheda.figli.Append(D("piede", piede)).ToArray(); return scheda; }
    }

    /// <summary>I colori delle merci, uguali nella stiva, nel negozio e nelle rotte.</summary>
    public static class Tinte
    {
        static readonly Dictionary<Good, UnityEngine.Color> tutte = new Dictionary<Good, UnityEngine.Color>();
        static Tinte()
        {
            foreach (var (id, hex) in new (string, int)[] { ("Food", 0xc98338), ("Water", 0x3b8bbd), ("Rum", 0x8a4424), ("Cane", 0x7fae45), ("Wood", 0xc79a5b), ("Iron", 0x8d9aa6), ("Grain", 0xe0b440), ("Flour", 0xefe4cb), ("Biscuit", 0xe0a45a), ("Plank", 0xdcae72), ("Ingot", 0xcdd6dc), ("Cannon", 0x4a4f58), ("Ration", 0xb5763f), ("Claw", 0xd9553a), ("Tooth", 0xf1ead8), ("Ink", 0x7d3779), ("Glow", 0x67d8e6), ("Lamp", 0xf5d95a), ("Scale", 0x37a076), ("Heart", 0xff5a2a), ("Cotton", 0xf4f1e6), ("Cloth", 0xc65a7a), ("Nugget", 0xd8a93a), ("Bullion", 0xf5c945), ("Jewel", 0x4fc3a8), ("Moon", 0xdfe6f5), ("Salt", 0xf7f7fa), ("Bone", 0xe8dfc6), ("Ball", 0x33363d), ("Bound", 0x7a6a58), ("Scrap", 0x9a7350) })
                if (Enum.TryParse<Good>(id, out var g)) tutte[g] = Hex(hex);
        }
        public static UnityEngine.Color Hex(int h) => new UnityEngine.Color32((byte)(h >> 16), (byte)(h >> 8), (byte)h, 255);
        public static UnityEngine.Color Di(Good id) => tutte.TryGetValue(id, out var c) ? c : UnityEngine.Color.gray;
    }
}
