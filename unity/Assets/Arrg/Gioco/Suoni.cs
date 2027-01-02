using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;
using EventType = Arrg.Regole.EventType;
using Random = UnityEngine.Random;

namespace Arrg.Gioco
{
    /// <summary>
    /// Mare, effetti e musica. I suoni li ha registrati il codice del browser (strumenti/suoni): qui si decide solo quale parte, quando e da che lato.
    /// Li somma `Orchestra` e li fa uscire `Uscita`: l'audio di Unity è spento, perché resta aperto verso il sistema anche quando è tutto muto.
    /// </summary>
    public sealed class Suoni : MonoBehaviour
    {
        [Serializable] sealed class Voce { public string nome; public double fine, passo; }
        [Serializable] sealed class Elenco { public Voce[] suoni; }

        const int Voci = 24;
        /// <summary>Metri oltre i quali non si sente più niente.</summary>
        const float Orecchio = 130;
        /// <summary>Rumori uguali più vicini di così si fondono in uno.</summary>
        const float Distanti = .045f;
        /// <summary>Secondi di calma prima che la musica di battaglia finisca: meno, e andrebbe avanti e indietro a ogni virata.</summary>
        const float Calma = 1.2f;
        const double Anticipo = .4;

        sealed class Brano { public bool lotta, ponte; public Orchestra.Voce voce; public double inizio, fine, passo, taglio = -1; }

        readonly Dictionary<string, List<Orchestra.Nastro>> suoni = new Dictionary<string, List<Orchestra.Nastro>>();
        readonly Dictionary<string, Voce> notizie = new Dictionary<string, Voce>();
        readonly Dictionary<string, float> sentiti = new Dictionary<string, float>();
        readonly Orchestra.Voce[] effetti = new Orchestra.Voce[Voci], mare = new Orchestra.Voce[2];
        Orchestra orchestra;
        Uscita uscita;
        bool caricati;
        readonly List<Brano> brani = new List<Brano>();
        readonly int[] ultimo = { -1, -1 };
        Brano ora;
        float lotta, musica = .5f, rumori = .7f;
        int prossima;

        public void Prepara(Catalogo c)
        {
            foreach (var v in JsonUtility.FromJson<Elenco>(c.suoniDati ? c.suoniDati.text : "{\"suoni\":[]}").suoni) notizie[v.nome] = v;
            orchestra = new Orchestra();
            uscita = new Uscita(orchestra);
            for (var i = 0; i < Voci; i++) effetti[i] = orchestra.Nuova();
            for (var i = 0; i < 2; i++) { mare[i] = orchestra.Nuova(); mare[i].gira = true; mare[i].lato = i == 0 ? -.35f : .4f; }
            if (Opzioni.Ha("registra")) orchestra.Registra(Opzioni.Numero("registra", 30));
        }

        /// <summary>Tutti i campioni stanno in un file solo, che si legge la prima volta che c'è qualcosa da sentire: chi gioca muto non lo carica mai.</summary>
        IEnumerator Carica()
        {
            caricati = true;
            var letto = Resources.LoadAsync<TextAsset>("suoni");
            yield return letto;
            if (!(letto.asset is TextAsset file)) yield break;
            var dati = file.GetData<byte>();
            var numeri = dati.Reinterpret<int>(1);
            int quanti = numeri[0], tutti = numeri[1], inizio = 8 + quanti * 4, da = 0;
            var nomi = JsonUtility.FromJson<Nomi>(System.Text.Encoding.UTF8.GetString(dati.GetSubArray(inizio + 4, numeri[inizio / 4]).ToArray())).nomi;
            inizio += 4 + (numeri[inizio / 4] + 3) / 4 * 4;
            var nastri = new short[tutti];
            dati.GetSubArray(inizio, tutti * 2).Reinterpret<short>(1).CopyTo(nastri);
            for (var i = 0; i < quanti; i++)
            {
                var n = new Orchestra.Nastro { nome = nomi[i], da = da, quanti = numeri[2 + i] };
                da += n.quanti;
                var nome = n.nome.TrimEnd('0', '1', '2', '3', '4', '5', '6', '7', '8', '9');
                if (!suoni.TryGetValue(nome, out var l)) suoni[nome] = l = new List<Orchestra.Nastro>();
                l.Add(n);
            }
            Resources.UnloadAsset(file);
            orchestra.Carica(nastri);
            if (suoni.TryGetValue("mare", out var m)) for (var i = 0; i < Math.Min(2, m.Count); i++) orchestra.Parti(mare[i], m[i]);
        }
        [Serializable] sealed class Nomi { public string[] nomi; }

        public void Volumi(Scelte v) { musica = v.musicaAccesa ? v.musica : 0; rumori = v.suoniAccesi ? v.suoni : 0; Decidi(); }

        bool via;
        bool Serve => !via && (musica > 0 || rumori > 0);
        /// <summary>Con tutto spento l'uscita si chiude: un volume a zero sarebbe ancora una riproduzione, e il sistema e le cuffie la vedono.</summary>
        void Decidi()
        {
            if (Serve && !caricati) StartCoroutine(Carica());
            // I colpi rimasti a metà non devono ricomparire quando si riaccende.
            if (!Serve) foreach (var e in effetti) orchestra.Zitta(e);
            uscita.Serve(Serve);
        }
        /// <summary>Sul telefono, quando si passa a un'altra app, il gioco tace e lascia libera l'uscita.</summary>
        void OnApplicationPause(bool x) { via = x; if (uscita != null) Decidi(); }
        void OnDestroy() => uscita?.Finisci();

        // --- Effetti ---

        /// <summary>Falso se lo stesso rumore è appena partito.</summary>
        bool Fresco(string che, float ogni = Distanti)
        {
            if (sentiti.TryGetValue(che, out var t) && Time.unscaledTime - t < ogni) return false;
            sentiti[che] = Time.unscaledTime;
            return true;
        }

        void Fai(string nome, (float forza, float lato)? dove, float forza = 1)
        {
            if (dove == null || rumori <= 0 || !Fresco(nome) || !suoni.TryGetValue(nome, out var quali)) return;
            // Se sono tutte occupate cede il posto quella partita per prima.
            var v = effetti[prossima];
            for (var i = 0; i < Voci; i++) { var altra = effetti[(prossima + i) % Voci]; if (altra.Suona) continue; v = altra; prossima += i; break; }
            prossima = (prossima + 1) % Voci;
            v.forza = dove.Value.forza * forza * rumori * .9f;
            v.lato = dove.Value.lato;
            v.passo = quali.Count > 1 ? Random.Range(.96f, 1.04f) : 1;
            orchestra.Parti(v, quali[Random.Range(0, quali.Count)]);
        }

        void Rimbomba((float, float)? dove, float forza) { if (dove != null && Fresco("coda", .35f)) Fai("rimbombo", dove, forza); }

        /// <summary>Una missione compiuta: il timbro e tre note.</summary>
        public void Compiuta() => Fai("missione", (1, 0));
        /// <summary>Un premio riscosso arriva a bordo.</summary>
        public void Premio() => Fai("premio", (1, 0));
        public void Tocco() => Fai("tocco", (1, 0));

        public void Succede(GameEvent e, Vista vista)
        {
            (float, float)? Da(Pt p)
            {
                double x = p.x - vista.centro.x, z = p.z - vista.centro.z, d = Math.Sqrt(x * x + z * z);
                if (d > Orecchio) return null;
                // La visuale è girata di 45 gradi: la destra dello schermo è verso +x e -z.
                return ((float)Math.Pow(1 - d / Orecchio, 1.5), Mathf.Clamp((float)((x - z) * .70711 / 60), -.8f, .8f));
            }
            (float, float)? qui = (1, 0);
            switch (e.type)
            {
                case EventType.Fire:
                    if (e.shot == null) return;
                    var bocca = Da(e.shot.start);
                    Fai(e.shot.look == HitLook.Ball ? "cannone" : "sputo", bocca);
                    if (e.shot.look == HitLook.Ball) Rimbomba(bocca, .3f);
                    return;
                case EventType.Hit:
                    var a = Da(e.at);
                    if (e.look == HitLook.Shock) { Fai("scossa", a); return; }
                    if (e.look == HitLook.Venom) { Fai("acido", a); return; }
                    Fai(e.look == HitLook.Ball ? "schianto" : e.look == HitLook.Claw || e.look == HitLook.Bite ? "morso" : "tonfo", a);
                    Rimbomba(a, .4f);
                    return;
                case EventType.Assault: Fai(e.style == Style.Shock ? "verso_shock" : e.style == Style.Slap ? "verso_slap" : e.style == Style.Spit ? "verso_spit" : "verso", Da(e.at)); return;
                case EventType.Splash: Fai("acqua", Da(e.at)); return;
                case EventType.Sunk: if (e.ship != null) Fai("naufragio", Da(e.ship.At)); return;
                case EventType.Emerge: case EventType.Dive: Fai("mostro", Da(e.at)); return;
                case EventType.Pickup: case EventType.Sold: case EventType.Collected: case EventType.Loot: Fai("monete", qui); return;
                case EventType.LevelUp: case EventType.Conquered: Fai("festa", qui); return;
                case EventType.Docked: Fai("campana", qui); return;
                case EventType.Raid: case EventType.Raided: Fai("allarme", qui); return;
                case EventType.Dash: Fai("scatto", qui); return;
            }
        }

        // --- Mare e musica ---

        public void Avanza(float dt, bool combatte)
        {
            // Due onde lente fuori tempo tra loro, così non si riconosce il giro.
            var t = Time.unscaledTime;
            mare[0].forza = .13f * (.6f + .4f * Mathf.Sin(t * 2 * Mathf.PI / 9.3f)) * rumori * .9f;
            mare[1].forza = .055f * (.6f + .4f * Mathf.Sin(t * 2 * Mathf.PI / 13.7f)) * rumori * .9f;

            lotta = combatte ? Calma : Mathf.Max(0, lotta - dt);
            var voluta = lotta > 0;
            var adesso = orchestra.Ora;
            if (ora == null && (ora = Tema(voluta, adesso + .1)) == null) return;
            if (!ora.ponte && ora.lotta != voluta && ora.taglio < 0)
            {
                // Si aggancia al primo battito utile, anche a metà del tema.
                var battito = ora.inizio + Math.Ceiling((adesso + .06 - ora.inizio) / ora.passo) * ora.passo;
                if (battito < ora.fine - .01) { ora.taglio = ora.fine = Math.Max(battito, adesso + .06); orchestra.Taglia(ora.voce, ora.taglio + .17); }
            }
            if (adesso >= ora.fine - Anticipo)
            {
                // Il pezzo dopo attacca esattamente dove finisce questo: nessun silenzio e nessuna dissolvenza.
                var da = Math.Max(ora.fine, adesso + .03);
                ora = (ora.ponte || ora.lotta == voluta ? Tema(ora.ponte ? ora.lotta : voluta, da) : Ponte(voluta, da)) ?? ora;
            }
            foreach (var b in brani)
            {
                // Tagliato su un battito, le code si smorzano sotto il primo colpo del ponte.
                var resta = b.taglio < 0 || adesso < b.taglio ? 1 : Mathf.Pow(.001f, Mathf.Clamp01((float)((adesso - b.taglio) / .16)));
                b.voce.forza = musica * .5f * resta;
            }
        }

        Brano Tema(bool combatte, double da)
        {
            var nome = combatte ? "battaglia" : "calma";
            if (!suoni.TryGetValue(nome, out var quali)) return null;
            ref var prima = ref ultimo[combatte ? 1 : 0];
            // Un altro tema a caso, mai quello appena suonato.
            prima = prima < 0 || quali.Count < 2 ? Random.Range(0, quali.Count) : (prima + 1 + Random.Range(0, quali.Count - 1)) % quali.Count;
            return Suona(quali[prima], combatte, false, da);
        }

        Brano Ponte(bool combatte, double da) => suoni.TryGetValue(combatte ? "ponte_su" : "ponte_giu", out var quali) ? Suona(quali[Random.Range(0, quali.Count)], combatte, true, da) : null;

        Brano Suona(Orchestra.Nastro che, bool combatte, bool ponte, double da)
        {
            // Una voce torna libera quando anche la sua coda è finita.
            var b = brani.Find(x => x != ora && da > x.inizio + x.voce.nastro.Durata + .5 || x.taglio > 0 && x != ora && da > x.taglio + 1);
            if (b == null) { b = new Brano { voce = orchestra.Nuova() }; brani.Add(b); }
            var n = notizie[che.nome];
            (b.lotta, b.ponte, b.inizio, b.fine, b.passo, b.taglio) = (combatte, ponte, da, da + n.fine, n.passo, -1);
            b.voce.forza = musica * .5f;
            orchestra.Parti(b.voce, che, da);
            passati.Add($"{da:0.000} {che.nome}");
            return b;
        }
        /// <summary>I brani partiti, per le prove.</summary>
        public readonly List<string> passati = new List<string>();

        /// <summary>Per le prove: che cosa sta suonando davvero.</summary>
        public string Stato => $"uscita {(uscita.Aperta ? "aperta" : "chiusa")}, mare {mare.Count(m => m.Suona)}, brani {brani.Count(b => b.voce.Suona)}, effetti {effetti.Count(e => e.Suona)}, orologio {orchestra.Ora:0.0}, vuoti {uscita.Vuoti}{(uscita.guaio == null ? "" : ", guaio: " + uscita.guaio)}";
        public void Salva(string dove) => orchestra.Salva(dove);
    }
}
