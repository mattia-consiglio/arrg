using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Arrg.Regole;
using Arrg.Regole.Isole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Le isole già provate, su un file di testo: una riga per prova, e vale l'ultima. Così si possono riprovare dopo una correzione.</summary>
    public static class Archivio
    {
        public sealed class Voce { public string codice, versione, difetti, tutto; public bool gente; }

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
                if (p.Length >= 4 && Recipe.Read(p[0], out _) != null) voci[Chiave(p[0])] = new Voce { codice = p[0], versione = p[1], gente = p[2] == "1", difetti = p[3], tutto = p.Length > 4 ? p[4] : null };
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
        public static Voce Segna(Report.Trial prova)
        {
            var difetti = string.Join(",", prova.flaws.Where(d => !d.half).Select(d => d.kind).Distinct());
            var v = new Voce { codice = prova.code, versione = prova.version, gente = prova.whole, difetti = difetti, tutto = Report.Pack(prova) };
            lock (voci)
            {
                voci.TryGetValue(Chiave(v.codice), out var prima);
                voci[Chiave(v.codice)] = v;
                nuove.Append(v.codice).Append('|').Append(v.versione).Append('|').Append(v.gente ? '1' : '0').Append('|').Append(difetti).Append('|').Append(v.tutto).Append('\n');
                if (nuove.Length > 20000) Scrivi();
                return prima;
            }
        }

        /// <summary>Le isole con difetti, con l'ultima prova di ognuna. Di quelle provate prima che si segnasse tutto si sa solo il tipo dei difetti.</summary>
        public static List<Report.Trial> Prove()
        {
            Apri();
            lock (voci) return voci.Values.Where(v => v.difetti != "").Select(v =>
            {
                var t = v.tutto != null ? Report.Unpack(v.tutto) : new Report.Trial();
                if (t.flaws.Count == 0) foreach (var nome in v.difetti.Split(',')) if (System.Enum.TryParse(nome, out Flaw.Kind k)) t.flaws.Add(new Flaw { kind = k, text = "" });
                (t.code, t.version, t.whole) = (v.codice, v.versione, v.gente);
                Giudica(t.code, t.flaws);
                return t;
            }).ToList();
        }

        // --- Che cosa ne pensa chi guarda ---

        static Dictionary<string, string> giudizi;
        static string FileGiudizi => Path.Combine(Application.persistentDataPath, Opzioni.DiProva ? "giudizi-prova.txt" : "giudizi.txt");
        static string Quale(string codice, Flaw f) => $"{Chiave(codice)}|{f.kind}|{(f.half ? 'm' : 'v')}|{System.Math.Round(f.at.x)}|{System.Math.Round(f.at.z)}";
        static void ApriGiudizi()
        {
            if (giudizi != null) return;
            giudizi = new Dictionary<string, string>();
            if (File.Exists(FileGiudizi)) foreach (var riga in File.ReadLines(FileGiudizi)) { var k = riga.LastIndexOf('|'); if (k > 0) giudizi[riga.Substring(0, k)] = riga.Substring(k + 1); }
        }
        /// <summary>Scrive su ogni difetto il giudizio già dato, se c'è.</summary>
        public static void Giudica(string codice, List<Flaw> difetti) { ApriGiudizi(); foreach (var f in difetti) f.verdict = giudizi.TryGetValue(Quale(codice, f), out var g) && g != "" ? g : null; }
        public static void Giudizio(string codice, Flaw f, string quale)
        {
            ApriGiudizi();
            f.verdict = quale;
            giudizi[Quale(codice, f)] = quale ?? "";
            try { File.AppendAllText(FileGiudizi, Quale(codice, f) + "|" + (quale ?? "") + "\n"); } catch (IOException e) { Debug.LogWarning("Giudizi: " + e.Message); }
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
