using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// La mostra dei modelli, uno alla volta, ognuno sulla sua isoletta lontana da tutto: niente gli sta davanti e ci si gira attorno.
    /// Navi, mostri e scogli stanno nel mare aperto. Il gioco intanto è fermo, e la partita non cambia.
    /// </summary>
    public sealed class Mostra
    {
        public static readonly (string gruppo, string nome)[] Gruppi =
        {
            ("navi", "Navi"), ("mostri", "Mostri"), ("edifici", "Edifici"), ("persone", "Persone"), ("natura", "Natura"),
            ("terreno", "Rocce"), ("mare", "Mare"), ("merci", "Merci"), ("attrezzi", "Attrezzi"),
        };
        readonly Partita partita;
        public string gruppo { get; private set; }
        public Modello modello { get; private set; }
        Matrix4x4 dove;

        public Mostra(Partita partita) { this.partita = partita; palco = new Palco(Catalogo.Unico); Gruppo("navi"); }

        public List<Modello> Tutti => Catalogo.Unico.modelli.Where(m => m && m.nome.StartsWith(gruppo + "/")).OrderBy(m => System.Text.RegularExpressions.Regex.Replace(m.nome, @"\d+", x => x.Value.PadLeft(3, '0'))).ToList();
        public int Quale => Tutti.IndexOf(modello);

        public void Gruppo(string quale) { gruppo = quale; var tutti = Tutti; if (tutti.Count > 0) Scegli(tutti[0]); }
        public void Passo(int di) { var t = Tutti; Scegli(t[((Quale + di) % t.Count + t.Count) % t.Count]); }

        readonly Palco palco;
        /// <summary>Le lampade di ciò che si guarda.</summary>
        public readonly List<(Vector3 posto, float area)> luci = new List<(Vector3, float)>();
        public void Chiudi() { palco.Libera(); partita.mari.Mostra(true); }

        /// <summary>Quanto conta un modello per scegliere il dettaglio: la stessa misura che usa il gioco.</summary>
        float Stazza => Mathf.Max(modello.misura.size.y, Mathf.Max(modello.misura.size.x, modello.misura.size.z) * .7f);
        /// <summary>Quanti metri di mare si vedono, dall'alto in basso dello schermo, quando il gioco passa a questo dettaglio.</summary>
        public float Comincia(int livello) => livello == 0 ? 0 : Stazza * partita.folla.dettaglio / Folla.Soglia(modello, livello);
        static float Stira => Mathf.Max(1, (float)Screen.height / Screen.width);
        /// <summary>Nel gioco lo zoom va da qui a qui, poi c'è la mappa.</summary>
        static float PiuVicino => Vista.Minima * Stira;
        static float PiuLontano => 95 * Stira;
        public int Livelli => modello.livelli.Length;

        /// <summary>Il dettaglio scelto con i pulsanti, -1 se lo sceglie la distanza come nel gioco.</summary>
        public int fisso { get; private set; } = -1;
        public bool ingrandito { get; private set; }
        /// <summary>Quello che si sta vedendo adesso.</summary>
        public int Adesso => fisso >= 0 ? Mathf.Min(fisso, Livelli - 1) : partita.folla.Livello(modello, 1, partita.folla.visuale / Mathf.Max(1, partita.vista.CampoA(partita.vista.volo.distanza)));

        float Due => 2 * Mathf.Tan(partita.vista.volo.Verticale * Mathf.Deg2Rad / 2);
        float Intero
        {
            get
            {
                // Entra tutto nel lato corto dello schermo.
                var grande = Mathf.Max(modello.misura.size.x, modello.misura.size.z, modello.misura.size.y * 1.1f);
                return Mathf.Max(.9f, grande / (2 * Mathf.Tan(20 * Mathf.Deg2Rad)) * 1.25f);
            }
        }

        /// <summary>Mostra un dettaglio dalla distanza a cui il gioco comincia a usarlo: è lì che si nota di più.</summary>
        public void Dettaglio(int livello)
        {
            fisso = fisso == livello ? -1 : livello;
            ingrandito = false;
            partita.folla.forza = fisso;
            partita.vista.volo.meta = Distanza;
        }
        /// <summary>Gli stessi poligoni, da vicino.</summary>
        public void Ingrandisci() { ingrandito = !ingrandito; partita.vista.volo.meta = Distanza; }
        float Distanza => ingrandito || fisso <= 0 ? Intero : Mathf.Max(Intero * (1 + .4f * fisso), Mathf.Clamp(Comincia(Mathf.Min(fisso, Livelli - 1)), PiuVicino, 600) / Due);

        /// <summary>Quando il gioco usa il dettaglio che si sta guardando.</summary>
        public string Quando()
        {
            var qui = Adesso;
            float da = Comincia(qui), a = qui + 1 < Livelli ? Comincia(qui + 1) : 9999;
            if (a < PiuVicino) return "Nel gioco non ci si avvicina mai abbastanza da vederlo";
            if (da > PiuLontano) return "Nel gioco si vede solo sulla mappa";
            if (da <= PiuVicino) return a >= PiuLontano ? "Nel gioco si vede sempre così" : $"Nel gioco si vede fino a {a:0} m di mare inquadrati";
            return a >= PiuLontano ? $"Nel gioco si vede da {da:0} m di mare inquadrati in su" : $"Nel gioco si vede tra {da:0} e {a:0} m di mare inquadrati";
        }

        public void Scegli(Modello m)
        {
            var primo = modello == null;
            modello = m;
            gruppo = m.nome.Split('/')[0];
            var volo = partita.vista.volo;
            partita.mari.Mostra(false);
            dove = palco.Prepara(m);
            volo.apertura = 40;
            var mezzo = dove.MultiplyPoint3x4(m.misura.center - Vector3.up * m.misura.size.y * .06f);
            // Le navi e i mostri si guardano dal pelo dell'acqua in su.
            if (gruppo == "navi" || gruppo == "mostri") mezzo.y = Mathf.Max(mezzo.y, 1);
            volo.Attorno(mezzo, Distanza, true);
            if (primo) (volo.giro, volo.alza) = (dove.rotation.eulerAngles.y + 215, -16);
        }

        static readonly string[] Classi = { "flagship", "cargo", "bomb", "ward", "boss" };
        static readonly Category[] Categorie = { Category.Flagship, Category.Cargo, Category.Bomb, Category.Ward, Category.Boss };

        /// <summary>Come chiamarlo a schermo: "Mercantile, livello 6", "Casa nemica 2".</summary>
        public static string Nome(Modello m)
        {
            var corto = m.nome.Substring(m.nome.IndexOf('/') + 1);
            var numero = System.Text.RegularExpressions.Regex.Match(corto, @"\d+$").Value;
            var parola = corto.Substring(0, corto.Length - numero.Length);
            var i = Array.IndexOf(Classi, parola);
            if (m.nome.StartsWith("navi/") && i >= 0) return $"{Data.Of(Categorie[i]).name}, livello {numero}";
            parola = parola.Replace("_colpo", " che colpisce").Replace("_attacco", " che attacca").Replace('_', ' ').Trim();
            return char.ToUpper(parola[0]) + parola.Substring(1) + (numero == "" || numero == "1" ? "" : " " + numero);
        }

        public void Disegna(Folla folla, float ora)
        {
            if (modello == null) return;
            palco.Disegna(folla);
            var qui = dove;
            if (gruppo == "navi" || gruppo == "mostri" || modello.nome.StartsWith("mare/b") || modello.nome == "mare/cassa1")
                qui = dove * Matrix4x4.TRS(Vector3.up * (Mathf.Sin(ora * 1.1f) * .15f), Quaternion.Euler(Mathf.Sin(ora * .8f) * 1.5f, 0, Mathf.Sin(ora * .9f + 1) * 2), Vector3.one);
            // Un gesto che finisce si rifà dopo una piccola pausa.
            var momento = modello.gira ? ora / Mathf.Max(.1f, modello.secondi) % 1 : modello.Momento(Mathf.Max(0, ora % (modello.secondi + 1) - .5f));
            luci.Clear();
            foreach (var l in modello.luci) if (gruppo != "mostri" && (gruppo != "persone" || modello.nome == "persone/lanternaio")) luci.Add((qui.MultiplyPoint3x4(gruppo == "persone" ? modello.LuceA(momento) : l.posto), Mathf.Max(l.area, gruppo == "persone" ? .35f : 0)));
            if (gruppo == "navi")
            {
                var i = Array.IndexOf(Classi, new string(modello.nome.Substring(5).TakeWhile(char.IsLetter).ToArray()));
                folla.Aggiungi(modello, qui, 1, Navi.ColoriDi(new Ship { category = i < 0 ? Category.Flagship : Categorie[i], owner = i == 4 ? Owner.Enemy : Owner.Player }), momento);
            }
            else if (modello.quante > 0) folla.Anima(modello, qui, 1, momento);
            else folla.Aggiungi(modello, qui);
        }
    }
}
