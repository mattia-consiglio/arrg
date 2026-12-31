using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

namespace Arrg.Regole.Isole
{
    /// <summary>I difetti di tante isole in un file: una riga per difetto, da aprire con un foglio di calcolo o da leggere con un programma.</summary>
    public static class Report
    {
        /// <summary>Com'è andata un'isola in una prova.</summary>
        public sealed class Trial
        {
            public string code, version;
            /// <summary>Provata per una giornata intera, con la gente.</summary>
            public bool whole;
            /// <summary>Com'è nata: giusta subito, corretta o ridisegnata. Null se non si sa.</summary>
            public string born;
            public List<Flaw> flaws = new List<Flaw>();
        }

        public static string Born(Atlas.Mend m) => m == Atlas.Mend.Turned ? "moli girati" : m == Atlas.Mend.Redrawn ? "ridisegnata" : m == Atlas.Mend.Larger ? "un po' più grande" : "giusta subito";

        // --- Una riga sola, per l'archivio ---

        static string Num(double v) => v.ToString("0.#", CultureInfo.InvariantCulture);
        static string Clean(string s) => (s ?? "").Replace('|', ' ').Replace('~', ' ').Replace('^', ' ').Replace('\n', ' ').Replace('\r', ' ');

        public static string Pack(Trial t) => Clean(t.born) + "~" + string.Join("~", t.flaws.Select(f => $"{f.kind}^{Num(f.at.x)}^{Num(f.at.z)}^{(f.after is double a ? Num(a) : "")}^{Clean(f.text)}{(f.half ? "^m" : "")}"));

        /// <summary>Il contrario di Pack. Un pezzo che non si capisce si salta.</summary>
        public static Trial Unpack(string line)
        {
            var t = new Trial();
            var parts = line.Split('~');
            t.born = parts[0] == "" ? null : parts[0];
            foreach (var part in parts.Skip(1))
            {
                var p = part.Split('^');
                if (p.Length < 5 || !Enum.TryParse(p[0], out Flaw.Kind kind) || !Read(p[1], out var x) || !Read(p[2], out var z)) continue;
                t.flaws.Add(new Flaw { kind = kind, at = new Pt(x, z), after = Read(p[3], out var a) ? a : (double?)null, text = p[4], half = p.Length > 5 && p[5] == "m" });
            }
            return t;
        }
        static bool Read(string s, out double v) => double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v);

        // --- I due file ---

        /// <summary>L'ora dell'isola dopo tanti secondi di prova, che comincia al mattino.</summary>
        static string Hour(double after)
        {
            var minutes = (int)((Inspector.Morning + after) / Monsters.Day * 1440) % 1440;
            return $"{minutes / 60}:{minutes % 60:00}";
        }

        static readonly string[] sizes = { "piccola", "media", "grande", "enorme" }, shapes = { "tonda", "frastagliata", "allungata" }, coasts = { "spiagge", "miste", "scogliere" };
        static string Of(string[] names, int i) => i >= 0 && i < names.Length ? names[i] : "";
        static string Land(Biome b) => b switch { Biome.Farm => "campagna", Biome.Forest => "bosco", Biome.Mountain => "montagna", _ => "roccia" };

        /// <summary>Punto e virgola e virgola decimale, come vuole un foglio di calcolo in italiano. Il segno iniziale gli dice che ci sono lettere accentate.</summary>
        public static string Csv(IEnumerable<Trial> trials)
        {
            var it = CultureInfo.GetCultureInfo("it-IT");
            string Cell(object v)
            {
                var s = v switch { null => "", double d => d.ToString("0.#", it), _ => v.ToString() };
                return s.IndexOfAny(new[] { ';', '"', '\n' }) >= 0 ? "\"" + s.Replace("\"", "\"\"") + "\"" : s;
            }
            var b = new StringBuilder("\uFEFFisola;tipo;gravità;giudizio;descrizione;x;z;secondi;ora;versione;prova;nascita;porti chiesti;grandezza;forma;coste;terra\r\n");
            foreach (var t in trials)
            {
                var r = Recipe.Read(t.code, out _);
                foreach (var f in t.flaws)
                    b.Append(string.Join(";", new object[] { t.code, Inspector.NameOf(f), f.half ? "mezzo difetto" : Inspector.GradeName(Inspector.Grade(f)).ToLower(), Said(f), f.text, f.at.x, f.at.z, f.after, f.after is double a ? Hour(a) : "", t.version, t.whole ? "giornata intera" : "isola ferma", t.born,
                        r?.ports, r == null ? "" : Of(sizes, r.size), r == null ? "" : Of(shapes, r.shape), r == null ? "" : Of(coasts, r.coast), r == null ? "" : Land(r.biome) }.Select(Cell))).Append("\r\n");
            }
            return b.ToString();
        }

        static string Said(Flaw f) => f.verdict == "vero" ? "è vero" : f.verdict == "falso" ? "falso allarme" : "";

        static string Quote(string s)
        {
            if (s == null) return "null";
            var b = new StringBuilder("\"");
            foreach (var c in s) b.Append(c == '"' || c == '\\' ? "\\" + c : c < ' ' ? " " : c.ToString());
            return b.Append('"').ToString();
        }

        /// <summary>`tried` e `failed` sono le isole provate e quelle non riuscite: chi non ha difetti qui non c'è.</summary>
        public static string Json(IReadOnlyCollection<Trial> trials, string what, int tried, int failed, string version)
        {
            var b = new StringBuilder("{\n");
            b.Append($"  \"prova\": {Quote(what)},\n  \"versione\": {Quote(version)},\n  \"regole\": {Recipe.Generator},\n  \"isoleProvate\": {tried},\n  \"isoleConDifetti\": {trials.Count(t => t.flaws.Exists(f => !f.half))},\n  \"isoleNonRiuscite\": {failed},\n");
            b.Append("  \"isolePerTipo\": {").Append(string.Join(", ", trials.SelectMany(t => t.flaws.Where(f => !f.half).Select(f => f.kind).Distinct()).GroupBy(k => k).OrderByDescending(g => g.Count()).Select(g => $"{Quote(Inspector.NameOf(g.Key))}: {g.Count()}"))).Append("},\n");
            b.Append("  \"isole\": [\n").Append(string.Join(",\n", trials.Select(t =>
                $"    {{\"codice\": {Quote(t.code)}, \"versione\": {Quote(t.version)}, \"giornataIntera\": {(t.whole ? "true" : "false")}, \"nascita\": {Quote(t.born)}, \"difetti\": [" + string.Join(", ", t.flaws.Select(f =>
                    $"{{\"tipo\": {Quote(f.kind.ToString())}, \"nome\": {Quote(Inspector.NameOf(f))}, \"gravità\": {Quote(f.half ? "mezzo difetto" : Inspector.GradeName(Inspector.Grade(f)).ToLower())}, \"giudizio\": {Quote(Said(f))}, \"descrizione\": {Quote(f.text)}, \"x\": {Num(f.at.x)}, \"z\": {Num(f.at.z)}, \"secondi\": {(f.after is double a ? Num(a) : "null")}, \"ora\": {(f.after is double h ? Quote(Hour(h)) : "null")}}}")) + "]}"))).Append("\n  ]\n}\n");
            return b.ToString();
        }
    }
}
