using System.Linq;
using System.Collections;
using System.Globalization;
using System.IO;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace Arrg.Gioco
{
    /// <summary>
    /// "-copione file": usa il gioco con dita finte, un gesto per riga, e scatta foto di ciò che si vede. Serve a chi lo prova senza poterlo toccare.
    /// tocca x y | tocca "scritta" | trascina x y x y secondi | pizzica da a secondi | gira gradi secondi | insieme quanto secondi | scorri quanto secondi (due dita) | scuoti | indietro | aspetta secondi | foto nome. Le posizioni vanno da 0 a 1, da sinistra e dall'alto.
    /// </summary>
    public sealed class Copione : MonoBehaviour
    {
        public Partita partita;
        Touchscreen schermo;
        string dove;
        int tocco = 1;

        void Manda(int dito, Vector2 p, TouchPhase fase) => InputSystem.QueueStateEvent(schermo, new TouchState { touchId = dito, phase = fase, position = p, pressure = 1 });
        static Vector2 Punto(float x, float y) => new Vector2(x * Screen.width, (1 - y) * Screen.height);
        static float N(string s) => float.Parse(s, CultureInfo.InvariantCulture);
        void Scrivi(string cosa) => File.AppendAllText(Path.Combine(dove, "diario.txt"), cosa + "\n");

        IEnumerator Muovi(Vector2 da, Vector2 a, Vector2? da2, Vector2? a2, float secondi)
        {
            int uno = tocco++, due = tocco++;
            Manda(uno, da, TouchPhase.Began);
            if (da2 is Vector2 b) Manda(due, b, TouchPhase.Began);
            yield return null;
            for (var t = 0f; t < secondi;)
            {
                // Due posizioni a fotogramma, come fanno i telefoni che leggono il dito più spesso di quanto disegnano.
                for (var k = 1; k <= 2; k++)
                {
                    var f = Mathf.Clamp01((t + Time.unscaledDeltaTime * k / 2) / secondi);
                    Manda(uno, Vector2.Lerp(da, a, f), TouchPhase.Moved);
                    if (da2 != null) Manda(due, Vector2.Lerp(da2.Value, a2.Value, f), TouchPhase.Moved);
                }
                t += Time.unscaledDeltaTime;
                yield return null;
            }
            Manda(uno, a, TouchPhase.Ended);
            if (a2 is Vector2 c) Manda(due, c, TouchPhase.Ended);
            yield return null;
        }

        IEnumerator Start()
        {
            var file = Opzioni.Testo("copione");
            dove = Path.GetDirectoryName(Path.GetFullPath(file));
            File.Delete(Path.Combine(dove, "diario.txt"));
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            schermo = InputSystem.AddDevice<Touchscreen>("copione");
            while (Carica.Copre || !partita.mari.mari[0].pronto) yield return null;
            yield return new WaitForSecondsRealtime(2);
            var mio = GetComponent<Schermo>();
            if (Opzioni.Ha("senzadebug")) { partita.scelte.debug = false; partita.Applica(); }
            if (Opzioni.Testo("scheda") is string scheda) { mio.PremiPerProva("salpa"); yield return null; mio.Prova(scheda); yield return new WaitForSecondsRealtime(1.5f); }
            foreach (var intera in File.ReadAllLines(file))
            {
                var riga = intera.Trim();
                if (riga == "" || riga[0] == '#') continue;
                var p = riga.Split(new[] { ' ' }, System.StringSplitOptions.RemoveEmptyEntries);
                var volo = partita.vista.volo;
                Scrivi(riga);
                if (p[0] == "avanzata") // una partita molto avanti, per misurare quanto pesa salvarla
                {
                    var g = partita.gioco;
                    g.SetLevel(20); g.Discover();
                    foreach (var q in g.world.ports) { q.owner = Arrg.Regole.Owner.Player; for (var w = 0; w < q.levels.Length; w++) q.levels[w] = 3; }
                    var porti = g.world.ports;
                    for (var i = 0; i < 40; i++) g.world.routes.Add(new Arrg.Regole.Route { id = 100000 + i, stops = new System.Collections.Generic.List<Arrg.Regole.Stop> { new Arrg.Regole.Stop(porti[i % porti.Count].id), new Arrg.Regole.Stop(porti[(i + 1) % porti.Count].id) } });
                    for (var i = 0; i < 5; i++) { partita.Salva(); yield return null; }
                    partita.Scritta();
                    Scrivi($"   {porti.Count} porti, {g.world.routes.Count} rotte, salvataggi in ms: {string.Join(", ", partita.costo.ConvertAll(c => $"{c.copia:0.00}+{c.testo:0.00}"))}");
                    break;
                }
                if (p[0] == "impagina") // apre ogni pannello e scrive le scritte coperte o tagliate; "impagina tutto" con ogni porto e ogni lavorazione del giocatore, "foto" per le immagini di quelli sbagliati
                {
                    var g = partita.gioco;
                    if (riga.Contains("tutto"))
                    {
                        g.SetLevel(12); g.Discover(); g.Grant(123456);
                        var n = 0;
                        foreach (var q in g.world.ports)
                        {
                            q.owner = Arrg.Regole.Owner.Player;
                            for (var w = 0; w < q.levels.Length; w++) q.levels[w] = (n + w) % 4;
                            if (q.crafts.Length > 0 && q.step == null) q.step = q.crafts[n % q.crafts.Length];
                            if (n++ % 2 == 0) foreach (var merce in Arrg.Regole.Data.AllGoods) q.stock[merce] = 7 * n % 130;
                        }
                    }
                    int visti = 0, male = 0;
                    foreach (var (nome, apri) in mio.DaImpaginare())
                    {
                        apri();
                        yield return new WaitForSecondsRealtime(.3f);
                        if (riga.Contains("rotto")) { if (!nome.StartsWith("porto")) continue; mio.Rovina(); yield return null; yield return null; }
                        var rotti = mio.Difetti();
                        visti++;
                        if (rotti.Count == 0 && !riga.Contains("foto tutti")) continue;
                        if (rotti.Count > 0) male++;
                        foreach (var r in rotti) Scrivi($"   {nome}: {r}");
                        if (riga.Contains("foto"))
                        {
                            yield return new WaitForEndOfFrame();
                            var t = ScreenCapture.CaptureScreenshotAsTexture();
                            File.WriteAllBytes(Path.Combine(dove, "pannello " + string.Join("", nome.Split(Path.GetInvalidFileNameChars())) + ".jpg"), t.EncodeToJPG(85));
                            Destroy(t);
                        }
                    }
                    mio.Richiudi();
                    Scrivi($"   {visti} pannelli a {Screen.width}x{Screen.height}, {male} con difetti");
                    continue;
                }
                if (p[0] == "indietro") // il tasto Esc vero, che sul telefono è Indietro
                {
                    var tasti = Keyboard.current ?? InputSystem.AddDevice<Keyboard>();
                    InputSystem.QueueStateEvent(tasti, new KeyboardState(Key.Escape));
                    yield return null; yield return null;
                    InputSystem.QueueStateEvent(tasti, new KeyboardState());
                    yield return null;
                    Scrivi($"   fermo {partita.ferma}, salvata {partita.salvata:HH:mm:ss}, salvataggi in ms: {string.Join(", ", partita.costo.ConvertAll(c => $"{c.copia:0.00}+{c.testo:0.00}"))}");
                    continue;
                }
                if (p[0] == "tocca" && riga.Contains("\""))
                {
                    var scritta = riga.Split('"')[1];
                    if (mio.PuntoDi(scritta) is Vector2 q) yield return Muovi(q, q, null, null, .08f); else Scrivi("   non c'è: " + scritta);
                }
                else if (p[0] == "tocca") { var q = Punto(N(p[1]), N(p[2])); yield return Muovi(q, q, null, null, .08f); }
                else if (p[0] == "trascina") yield return Muovi(Punto(N(p[1]), N(p[2])), Punto(N(p[3]), N(p[4])), null, null, N(p[5]));
                else if (p[0] == "pizzica")
                {
                    Vector2 mezzo = Punto(.5f, .45f), via = Vector2.right * Mathf.Min(Screen.width, Screen.height) / 2;
                    yield return Muovi(mezzo - via * N(p[1]), mezzo - via * N(p[2]), mezzo + via * N(p[1]), mezzo + via * N(p[2]), N(p[3]));
                }
                else if (p[0] == "gira" || p[0] == "insieme" || p[0] == "scorri")
                {
                    // Due dita: "gira gradi secondi", oppure insieme in su o di lato di una parte di schermo.
                    Vector2 mezzo = Punto(.5f, .45f), via = Vector2.right * Mathf.Min(Screen.width, Screen.height) * .22f, passo = p[0] == "insieme" ? new Vector2(0, N(p[1]) * Screen.height) : new Vector2(N(p[1]) * Screen.width, 0);
                    if (p[0] == "gira")
                    {
                        var pezzi = 6;
                        int uno = tocco++, due = tocco++;
                        Vector2 Q(float f) => (Vector2)(Quaternion.Euler(0, 0, N(p[1]) * f) * via);
                        Manda(uno, mezzo - Q(0), TouchPhase.Began); Manda(due, mezzo + Q(0), TouchPhase.Began);
                        yield return null;
                        for (float t = 0, tutto = N(p[2]); t < tutto; t += Time.unscaledDeltaTime) { Manda(uno, mezzo - Q(t / tutto), TouchPhase.Moved); Manda(due, mezzo + Q(t / tutto), TouchPhase.Moved); yield return null; }
                        for (; pezzi > 0; pezzi--) { Manda(uno, mezzo - Q(1), TouchPhase.Moved); Manda(due, mezzo + Q(1), TouchPhase.Moved); yield return null; }
                        Manda(uno, mezzo - Q(1), TouchPhase.Ended); Manda(due, mezzo + Q(1), TouchPhase.Ended);
                        yield return null;
                    }
                    else yield return Muovi(mezzo - via, mezzo - via + passo, mezzo + via, mezzo + via + passo, N(p[2]));
                }
                else if (p[0] == "capaci") foreach (var x in mio.CapaciPerProva()) Scrivi("   " + x);
                else if (p[0] == "merce") mio.MercePerProva((Arrg.Regole.Good)System.Enum.Parse(typeof(Arrg.Regole.Good), p[1]));
                else if (p[0] == "barili") { var w = partita.gioco.world; var io = partita.gioco.Player.At; for (var i = 0; i < 5; i++) w.barrels.Add(new Arrg.Regole.Barrel { id = w.nextId++, x = io.x + N(p[1]) + System.Math.Sin(i * 2.1) * 6, z = io.z + N(p[2]) + System.Math.Cos(i * 2.1) * 6, life = N(p[3]), own = true, gold = 12 }); }
                else if (p[0] == "quanti") Scrivi($"   {partita.gioco.world.barrels.FindAll(b => b.own).Count} barili miei, {partita.gioco.world.ships.Count} navi, scudo {partita.gioco.shelter:0.0}");
                // "sposta dx dz": la nave altrove, subito.
                else if (p[0] == "sposta") { var io = partita.gioco.Player; io.At = new Arrg.Regole.Pt(io.x + N(p[1]), io.z + N(p[2])); io.path.Clear(); }
                // "ormeggia nemico 0": al molo di quel porto, subito. "mio" per i propri.
                else if (p[0] == "ormeggia")
                {
                    var g = partita.gioco;
                    var porti = g.world.ports.FindAll(x => x.sea == 1 && x.owner == (p[1] == "mio" ? Arrg.Regole.Owner.Player : Arrg.Regole.Owner.Enemy));
                    var q = porti[(int)N(p[2])];
                    (g.Player.At, g.Player.docked, g.Player.dockPort) = (q.dock, true, q.id);
                    g.Player.path.Clear();
                    Scrivi($"   {q.name}, {porti.Count} porti così");
                }
                // "flotta ward 4": una nave che ti segue. "abbatti": tutta la flotta con la vita a zero.
                // "divisa N campo": la mappa sull'ennesima isola con porti di padroni diversi, larga quanto si chiede.
                else if (p[0] == "divisa")
                {
                    var w = partita.gioco.world;
                    var divise = w.islands.Where(i => w.ports.Where(q => q.islandId == i.id).Select(q => q.owner).Distinct().Count() > 1).ToList();
                    if (p.Length > 3) divise = w.islands.Where(i => w.ports.Count(q => q.islandId == i.id && q.sea == (int)N(p[3])) > 1).ToList();
                    if (p.Length > 3) foreach (var i in divise) w.ports.First(q => q.islandId == i.id).owner = Arrg.Regole.Owner.Player;
                    if (divise.Count == 0)
                    {
                        divise = w.islands.Where(i => w.ports.Count(q => q.islandId == i.id) > 1).Take(3).ToList();
                        foreach (var i in divise) { var due = w.ports.Where(q => q.islandId == i.id).ToList(); due[0].owner = Arrg.Regole.Owner.Player; due[1].owner = Arrg.Regole.Owner.Enemy; }
                    }
                    Scrivi($"   isole divise: {string.Join(", ", divise.Select(i => i.name))}");
                    if (divise.Count > (int)N(p[1])) { partita.vista.mappa = true; partita.vista.Porta(divise[(int)N(p[1])].center, N(p[2])); }
                }
                // "mercantile": la nave di chi gioca si porta accanto al proprio mercantile più lontano dai porti.
                else if (p[0] == "mercantile")
                {
                    var g = partita.gioco;
                    var n = g.world.ships.Where(x => x.owner == Arrg.Regole.Owner.Player && x.category == Arrg.Regole.Category.Cargo).OrderByDescending(x => g.world.ports.Min(q => Arrg.Regole.M.Distance(q.dock, x.At))).FirstOrDefault();
                    if (n != null) { g.Player.At = new Arrg.Regole.Pt(n.x + 14, n.z + 14); g.Player.path.Clear(); }
                }
                // "mari": apre il secondo mare. "naviga x z": verso quel punto, contato dal centro del mondo.
                else if (p[0] == "mari") typeof(Arrg.Regole.Game).GetMethod("OpenSea", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance).Invoke(partita.gioco, new object[] { 2 });
                else if (p[0] == "naviga") { partita.gioco.SailTo(new Arrg.Regole.Pt(N(p[1]), N(p[2]))); Scrivi($"   strada di {partita.gioco.Player.path.Count} punti"); }
                else if (p[0] == "flotta") { var g = partita.gioco; var c = p[1] == "ward" ? Arrg.Regole.Category.Ward : p[1] == "bomb" ? Arrg.Regole.Category.Bomb : Arrg.Regole.Category.Cargo; g.Enlist(c, (int)N(p[2])); }
                else if (p[0] == "abbatti") partita.gioco.Wreck();
                // "risorgi": un fluyt nemico lì vicino affonda e torna a galla dalla propria parte.
                else if (p[0] == "risorgi") Scrivi(partita.gioco.TrialRise() ? "   risorta" : "   niente da far risorgere");
                else if (p[0] == "saccheggia") partita.gioco.Plundered(partita.gioco.OwnPorts[(int)N(p[1])].id);
                // "assalta N": i nemici partono verso quel porto, ma solo se il gioco lo permetterebbe davvero.
                else if (p[0] == "assalta")
                {
                    var q = partita.gioco.OwnPorts[(int)N(p[1])];
                    var si = (p.Length > 2 || partita.gioco.sieges.Exposed(q)) && partita.gioco.world.siege == null;
                    if (si) partita.gioco.sieges.Launch(q);
                    Scrivi($"   {q.name}, livello {Arrg.Regole.Production.PortLevel(q)}, torre {q.Level(Arrg.Regole.WorksId.Tower)}: {(si ? "assalto partito" : "protetto, nessun assalto")}");
                }
                else if (p[0] == "nemico")
                {
                    // nemico livello distanza [parte di vita]: una nave nemica in mare aperto a dritta di chi gioca.
                    var g = partita.gioco;
                    var verso = g.Player.heading + 1.2;
                    double via = N(p[2]);
                    var n = g.TrialFoe((int)N(p[1]), new Arrg.Regole.Pt(g.Player.x + System.Math.Sin(verso) * via, g.Player.z + System.Math.Cos(verso) * via));
                    if (p.Length > 3) n.hp *= N(p[3]);
                    g.missions.log.met.Add("affonda");
                    partita.scelta = n.id;
                }
                else if (p[0] == "scheda") mio.Prova(p[1]);
                else if (p[0] == "dialogo") // una conversazione da un file: ogni riga "sinistra|nome|testo"
                    partita.sessione.dialogo = new Dialogo(System.Array.ConvertAll(File.ReadAllLines(p[1]), r => { var c = r.Split('|'); return new Battuta(c[2], c[1], c[1].ToLower(), c[0] == "destra"); }));
                else if (p[0] == "racconta") partita.sessione.dialogo = partita.sessione.Scena(p[1], (int)N(p[2]));
                else if (p[0] == "ora") partita.gioco.SetHour(N(p[1]));
                else if (p[0] == "agguato") // si arriva alla sconfitta voluta: tutto ciò che viene prima è fatto
                {
                    var g = partita.gioco;
                    var log = g.missions.log;
                    log.met.Clear(); log.claimed.Clear(); log.told.Clear();
                    foreach (var m in Arrg.Regole.Missions.All) { if (m.id == Arrg.Regole.Missions.Defeat) continue; log.met.Add(m.id); log.claimed.Add(m.id); }
                    g.story = true;
                }
                // "vita .2": quanta vita resta alla nave.
                else if (p[0] == "vita") partita.gioco.Player.hp = Arrg.Regole.Data.StatsFor(partita.gioco.Player).maxHp * N(p[1]);
                // "audio 1 0": musica accesa ed effetti spenti, come dai pulsanti delle impostazioni. Da solo dice che cosa suona.
                else if (p[0] == "audio")
                {
                    var prima = Time.realtimeSinceStartup;
                    if (p.Length > 2) { partita.scelte.musicaAccesa = p[1] == "1"; partita.scelte.suoniAccesi = p[2] == "1"; partita.Applica(); }
                    Scrivi($"   {(Time.realtimeSinceStartup - prima) * 1000:0} ms, {partita.suoni.Stato}");
                }
                else if (p[0] == "livello") partita.gioco.SetLevel((int)N(p[1]));
                else if (p[0] == "esperienza") partita.gioco.GainXp(partita.gioco.Player, N(p[1]));
                else if (p[0] == "vascello") { var w = partita.gioco.BuyWarship(Arrg.Regole.Category.Ward); Scrivi(w == null ? "   niente vascello" : "   vascello"); }
                else if (p[0] == "dai") { partita.gioco.Grant(N(p[1])); foreach (var g in Arrg.Regole.Data.AllGoods) foreach (var q in partita.gioco.OwnPorts) q.stock[g] = System.Math.Max(q.stock[g], p.Length > 2 ? N(p[2]) : 0); }
                // "accompagna 120 nome": tocca solo ciò che il dito indica, con una foto a ogni passo, finché la guida non finisce. "accompagna 120 nome riporta" si ferma quando indica "riporta", senza toccarlo.
                else if (p[0] == "accompagna")
                {
                    var n = 0; var prima = "";
                    for (float t = 0, via = 0; t < N(p[1]) && (via < 2 || t < 6); t += 1)
                    {
                        yield return new WaitForSecondsRealtime(1);
                        var c = mio.Consigliato();
                        via = mio.InImpresa ? 0 : via + 1;
                        if (c == null) continue;
                        if (p.Length > 3 && c.Value.cosa.StartsWith(p[3])) break;
                        if (c.Value.cosa != prima)
                        {
                            Scrivi($"   {t:0} s, passo {++n}: {c.Value.cosa} ({mio.Detto}){(c.Value.trascina ? " fuori vista" : "")}");
                            prima = c.Value.cosa;
                            yield return new WaitForSecondsRealtime(.6f);
                            yield return new WaitForEndOfFrame();
                            var t2 = ScreenCapture.CaptureScreenshotAsTexture(); File.WriteAllBytes(Path.Combine(dove, $"{p[2]}-{n}.jpg"), t2.EncodeToJPG(90)); Destroy(t2);
                            c = mio.Consigliato();
                            if (c == null) continue;
                        }
                        yield return Muovi(c.Value.dove, c.Value.dove, null, null, .08f);
                    }
                    Scrivi(mio.InImpresa ? "   NON FINITA" : $"   guida finita dopo {n} passi: {partita.sessione.messaggio}");
                }
                // "picco 1": il fotogramma più lungo nel prossimo secondo, per vedere se aprire un menu fa aspettare.
                else if (p[0] == "picco") { float lungo = 0, fine = Time.unscaledTime + N(p[1]); var n = 0; yield return null; while (Time.unscaledTime < fine) { yield return null; n++; lungo = Mathf.Max(lungo, Time.unscaledDeltaTime); } Scrivi($"   fotogramma più lungo {lungo * 1000:0.0} ms, in media {N(p[1]) * 1000 / Mathf.Max(1, n):0.0} ms"); }
                else if (p[0] == "scuoti") partita.banco.scosso?.Invoke();
                else if (p[0] == "aspetta") yield return new WaitForSecondsRealtime(N(p[1]));
                else if (p[0] == "foto")
                {
                    yield return new WaitForSecondsRealtime(.3f); if (partita.sessione?.dialogo is Dialogo prova) Scrivi("   testo: " + prova.Scritto);
                    yield return new WaitForEndOfFrame();
                    var t = ScreenCapture.CaptureScreenshotAsTexture();
                    File.WriteAllBytes(Path.Combine(dove, p[1] + ".jpg"), t.EncodeToJPG(90));
                    Destroy(t);
                }
                if (p[0] == "tocca") Scrivi($"   {(Application.isFocused ? "" : "FINESTRA NON IN PRIMO PIANO: i pulsanti non sentono i tocchi; ")}debug {(partita.scelte.debug ? "attivo" : "spento")}, tocchi sulla versione {mio.tocchi}");
                if (partita.vista.libera && partita.mostra == null) Scrivi($"   telecamera {volo.dove.x:0.0} {volo.dove.y:0.0} {volo.dove.z:0.0}, giro {Mathf.Repeat(volo.giro, 360):0}°, alzata {volo.alza:0}°");
                if (!partita.vista.libera) Scrivi($"   si vedono {partita.vista.Campo:0.0} m{(partita.vista.mappa ? ", mappa" : "")}");
                if (partita.mostra != null) Scrivi($"   giro {Mathf.Repeat(volo.giro, 360):0}°, alzata {-volo.alza:0}°, a {volo.distanza:0.0} m");
            }
            Application.Quit();
        }
    }
}
