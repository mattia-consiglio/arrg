using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le isole già provate, su un file di testo: una riga per prova, e vale l'ultima. Così si possono riprovare dopo una correzione.</summary>
    public static class Archivio
    {
        public sealed class Voce { public string codice, versione, difetti; public bool gente; }

        static readonly Dictionary<string, Voce> voci = new Dictionary<string, Voce>();
        static readonly StringBuilder nuove = new StringBuilder();
        static string file;

        /// <summary>L'isola senza la versione delle regole: la stessa isola resta la stessa anche quando il generatore migliora.</summary>
        static string Chiave(string codice) => codice.Substring(codice.IndexOf('-', codice.IndexOf('-') + 1) + 1);

        public static void Apri()
        {
            if (file != null) return;
            file = Path.Combine(Application.persistentDataPath, Opzioni.DiProva ? "isole-provate-prova.txt" : "isole-provate.txt");
            if (!File.Exists(file)) return;
            foreach (var riga in File.ReadLines(file))
            {
                var p = riga.Split('|');
                if (p.Length == 4 && Recipe.Read(p[0], out _) != null) voci[Chiave(p[0])] = new Voce { codice = p[0], versione = p[1], gente = p[2] == "1", difetti = p[3] };
            }
        }

        public static int Quante { get { Apri(); lock (voci) return voci.Count; } }
        public static int Difettose { get { Apri(); lock (voci) return voci.Values.Count(v => v.difetti != ""); } }
        public static bool Conosce(Recipe r) { lock (voci) return voci.ContainsKey(Chiave(r.Code)); }

        /// <summary>Le isole da riprovare, con le regole di adesso.</summary>
        public static List<Recipe> Da_capo(bool soloDifettose)
        {
            Apri();
            lock (voci) return voci.Values.Where(v => !soloDifettose || v.difetti != "").Select(v => { var r = Recipe.Read(v.codice, out _); r.rules = Recipe.Generator; return r; }).ToList();
        }

        /// <summary>Segna com'è andata e restituisce com'era andata l'ultima volta, se era già stata provata.</summary>
        public static Voce Segna(Recipe r, bool gente, string difetti, string versione)
        {
            var v = new Voce { codice = r.Code, versione = versione, gente = gente, difetti = difetti };
            lock (voci)
            {
                voci.TryGetValue(Chiave(v.codice), out var prima);
                voci[Chiave(v.codice)] = v;
                nuove.Append(v.codice).Append('|').Append(versione).Append('|').Append(gente ? '1' : '0').Append('|').Append(difetti).Append('\n');
                if (nuove.Length > 20000) Scrivi();
                return prima;
            }
        }

        public static void Scrivi()
        {
            lock (voci)
            {
                if (nuove.Length == 0 || file == null) return;
                try { File.AppendAllText(file, nuove.ToString()); nuove.Clear(); } catch (IOException e) { Debug.LogWarning("Archivio delle isole: " + e.Message); }
            }
        }
    }
}
