using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Arrg.Regole
{
    /// <summary>
    /// Un valore JSON: oggetto, elenco, testo, numero, vero o falso, niente. Chiedere ciò che non c'è non dà errore ma un
    /// valore vuoto, così una partita vecchia a cui manca un campo si legge lo stesso.
    /// </summary>
    public sealed class Json
    {
        public static readonly Json Null = new Json();
        public Dictionary<string, Json> fields;
        public List<Json> items;
        public string text;
        public double? number;
        public bool? flag;

        public bool IsNull => fields == null && items == null && text == null && number == null && flag == null;
        public Json this[string key] => fields != null && fields.TryGetValue(key, out var v) ? v : Null;
        public List<Json> Items => items ?? new List<Json>();
        public double Number(double fallback = 0) => number ?? fallback;
        public int Int(int fallback = 0) => number == null ? fallback : (int)number.Value;
        public bool Flag => flag == true;

        public static Json Of(double v) => double.IsNaN(v) || double.IsInfinity(v) ? Null : new Json { number = v };
        public static Json Maybe(double? v) => v == null ? Null : Of(v.Value);
        public static Json Of(bool v) => new Json { flag = v };
        public static Json Of(string v) => v == null ? Null : new Json { text = v };
        public static Json List(IEnumerable<Json> items) => new Json { items = new List<Json>(items) };
        public static Json Map(params (string key, Json value)[] pairs)
        {
            var json = new Json { fields = new Dictionary<string, Json>() };
            foreach (var (key, value) in pairs) json.fields[key] = value;
            return json;
        }

        public override string ToString() { var to = new StringBuilder(); Write(to); return to.ToString(); }

        void Write(StringBuilder to)
        {
            if (fields != null)
            {
                to.Append('{');
                var first = true;
                foreach (var pair in fields)
                {
                    if (!first) to.Append(',');
                    first = false;
                    Quote(to, pair.Key);
                    to.Append(':');
                    pair.Value.Write(to);
                }
                to.Append('}');
            }
            else if (items != null)
            {
                to.Append('[');
                for (var i = 0; i < items.Count; i++) { if (i > 0) to.Append(','); items[i].Write(to); }
                to.Append(']');
            }
            else if (text != null) Quote(to, text);
            else if (number != null) to.Append(number.Value.ToString("R", CultureInfo.InvariantCulture));
            else to.Append(flag == null ? "null" : flag.Value ? "true" : "false");
        }

        static void Quote(StringBuilder to, string text)
        {
            to.Append('"');
            foreach (var c in text)
                if (c == '"' || c == '\\') to.Append('\\').Append(c);
                else if (c < ' ') to.Append("\\u").Append(((int)c).ToString("x4"));
                else to.Append(c);
            to.Append('"');
        }

        /// <summary>Legge un testo JSON. Se è rovinato dà FormatException.</summary>
        public static Json Parse(string text)
        {
            var at = 0;
            var value = Read(text, ref at, 0);
            Skip(text, ref at);
            if (at != text.Length) throw new FormatException("testo in più dopo il JSON");
            return value;
        }

        static void Skip(string s, ref int at) { while (at < s.Length && (s[at] == ' ' || s[at] == '\n' || s[at] == '\r' || s[at] == '\t')) at++; }
        static char Next(string s, ref int at) { Skip(s, ref at); return at < s.Length ? s[at] : throw new FormatException("JSON troncato"); }
        static void Expect(string s, ref int at, string word)
        {
            if (string.CompareOrdinal(s, at, word, 0, word.Length) != 0) throw new FormatException("JSON rovinato");
            at += word.Length;
        }

        static Json Read(string s, ref int at, int depth)
        {
            if (depth > 60) throw new FormatException("JSON troppo annidato");
            var c = Next(s, ref at);
            if (c == '{')
            {
                var json = new Json { fields = new Dictionary<string, Json>() };
                at++;
                if (Next(s, ref at) == '}') { at++; return json; }
                while (true)
                {
                    if (Next(s, ref at) != '"') throw new FormatException("JSON rovinato");
                    var key = Text(s, ref at);
                    if (Next(s, ref at) != ':') throw new FormatException("JSON rovinato");
                    at++;
                    json.fields[key] = Read(s, ref at, depth + 1);
                    var end = Next(s, ref at);
                    at++;
                    if (end == '}') return json;
                    if (end != ',') throw new FormatException("JSON rovinato");
                }
            }
            if (c == '[')
            {
                var json = new Json { items = new List<Json>() };
                at++;
                if (Next(s, ref at) == ']') { at++; return json; }
                while (true)
                {
                    json.items.Add(Read(s, ref at, depth + 1));
                    var end = Next(s, ref at);
                    at++;
                    if (end == ']') return json;
                    if (end != ',') throw new FormatException("JSON rovinato");
                }
            }
            if (c == '"') return Of(Text(s, ref at));
            if (c == 't') { Expect(s, ref at, "true"); return Of(true); }
            if (c == 'f') { Expect(s, ref at, "false"); return Of(false); }
            if (c == 'n') { Expect(s, ref at, "null"); return Null; }
            var from = at;
            while (at < s.Length && "+-.eE0123456789".IndexOf(s[at]) >= 0) at++;
            if (!double.TryParse(s.Substring(from, at - from), NumberStyles.Float, CultureInfo.InvariantCulture, out var number)) throw new FormatException("JSON rovinato");
            return new Json { number = number };
        }

        static string Text(string s, ref int at)
        {
            var to = new StringBuilder();
            for (at++; at < s.Length; at++)
            {
                var c = s[at];
                if (c == '"') { at++; return to.ToString(); }
                if (c != '\\') { to.Append(c); continue; }
                if (++at >= s.Length) break;
                c = s[at];
                if (c == 'u')
                {
                    if (at + 4 >= s.Length || !int.TryParse(s.Substring(at + 1, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var code)) throw new FormatException("JSON rovinato");
                    to.Append((char)code);
                    at += 4;
                }
                else to.Append(c == 'n' ? '\n' : c == 't' ? '\t' : c == 'r' ? '\r' : c == 'b' ? '\b' : c == 'f' ? '\f' : c);
            }
            throw new FormatException("JSON troncato");
        }
    }
}
