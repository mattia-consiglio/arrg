using System;
using System.IO;

namespace Arrg.Regole
{
    /// <summary>
    /// Le partite sul disco. Un salvataggio si scrive a parte e prende il posto del precedente solo quando è intero: se il
    /// gioco si chiude a metà resta quello di prima. Una partita che non si riesce a leggere non si cancella mai.
    /// </summary>
    public sealed class Shelf
    {
        const string Current = "partita.json", Before = "partita-prima.json", Daily = "partita-ieri.json", Apart = "partita-messa-da-parte.json";
        readonly string folder;
        /// <summary>La partita trovata viene da una versione più nuova del gioco: non si tocca.</summary>
        public bool Locked { get; private set; }

        public Shelf(string folder) { this.folder = folder; Directory.CreateDirectory(folder); }
        string At(string name) => Path.Combine(folder, name);

        /// <summary>La partita più recente che si riesce a leggere, null se non ce n'è.</summary>
        public LoadedGame Load(out string problem)
        {
            problem = null;
            foreach (var name in new[] { Current, Before, Daily })
            {
                if (!File.Exists(At(name))) continue;
                var text = File.ReadAllText(At(name));
                var found = SaveText.Read(text, out var wrong);
                if (found != null) return found;
                problem ??= wrong;
                if (name != Current) continue;
                Locked = IsNewer(text);
                if (Locked) return null;
                File.Copy(At(name), At($"partita-illeggibile-{DateTime.Now:yyyyMMdd-HHmmss}.json"), true);
            }
            return null;
        }

        static bool IsNewer(string text)
        {
            try { return Json.Parse(text)["save"]["version"].Int() > SaveText.Version; }
            catch (FormatException) { return false; }
        }

        public bool Save(SavedGame game, double now) => Write(SaveText.Write(game, now));

        /// <summary>Una partita già diventata testo: può scriverla un altro filo mentre il gioco va avanti.</summary>
        public bool Write(string text)
        {
            if (Locked) return false;
            var next = At(Current + ".nuova");
            using (var file = new FileStream(next, FileMode.Create))
            using (var to = new StreamWriter(file)) { to.Write(text); to.Flush(); file.Flush(true); }
            if (File.Exists(At(Current)))
            {
                // Una copia al giorno, oltre a quella di un momento prima.
                if (!File.Exists(At(Daily)) || (DateTime.UtcNow - File.GetLastWriteTimeUtc(At(Daily))).TotalHours > 24)
                {
                    File.Copy(At(Current), At(Daily), true);
                    File.SetLastWriteTimeUtc(At(Daily), DateTime.UtcNow);
                }
                if (File.Exists(At(Before))) File.Delete(At(Before));
                File.Move(At(Current), At(Before));
            }
            File.Move(next, At(Current));
            return true;
        }

        /// <summary>La partita messa da parte quando se ne comincia un'altra, null se non c'è.</summary>
        public LoadedGame Shelved => File.Exists(At(Apart)) ? SaveText.Read(File.ReadAllText(At(Apart)), out _) : null;

        /// <summary>Mette da parte la partita in corso e riprende l'altra, oppure ne lascia cominciare una nuova.</summary>
        public void Swap(bool fresh)
        {
            var other = !fresh && File.Exists(At(Apart)) ? File.ReadAllText(At(Apart)) : null;
            if (File.Exists(At(Current))) File.Copy(At(Current), At(Apart), true);
            foreach (var name in new[] { Current, Before }) if (File.Exists(At(name))) File.Delete(At(name));
            if (other != null) File.WriteAllText(At(Current), other);
        }

        /// <summary>Una partita arrivata da un file diventa quella in corso, e quella in corso si mette da parte.</summary>
        public string Adopt(string text)
        {
            if (SaveText.Read(text, out var problem) == null) return problem;
            if (File.Exists(At(Current))) File.Copy(At(Current), At(Apart), true);
            File.WriteAllText(At(Current), text);
            return null;
        }
    }
}
