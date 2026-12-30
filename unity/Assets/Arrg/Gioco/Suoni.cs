using System;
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
    /// Sta sulla camera, accanto a chi ascolta, così l'ultimo passaggio può tenere a bada i colpi più forti.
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

        sealed class Brano { public bool lotta, ponte; public AudioSource voce; public double inizio, fine, passo, taglio = -1; }

        readonly Dictionary<string, List<AudioClip>> suoni = new Dictionary<string, List<AudioClip>>();
        readonly Dictionary<string, Voce> notizie = new Dictionary<string, Voce>();
        readonly Dictionary<string, float> sentiti = new Dictionary<string, float>();
        readonly AudioSource[] effetti = new AudioSource[Voci], mare = new AudioSource[2];
        readonly List<Brano> brani = new List<Brano>();
        readonly int[] ultimo = { -1, -1 };
        Brano ora;
        float lotta, musica = .5f, rumori = .7f;
        int prossima;
        /// <summary>Durante le prove il gioco lavora lo stesso, ma non fa rumore in casa.</summary>
        bool muto;

        public void Prepara(Catalogo c)
        {
            muto = Opzioni.Ha("foto");
            foreach (var v in JsonUtility.FromJson<Elenco>(c.suoniDati ? c.suoniDati.text : "{\"suoni\":[]}").suoni) notizie[v.nome] = v;
            foreach (var s in c.suoni.Where(s => s).OrderBy(s => s.name))
            {
                var nome = s.name.TrimEnd('0', '1', '2', '3', '4', '5', '6', '7', '8', '9');
                if (!suoni.TryGetValue(nome, out var l)) suoni[nome] = l = new List<AudioClip>();
                l.Add(s);
            }
            for (var i = 0; i < Voci; i++) effetti[i] = Fonte();
            for (var i = 0; i < 2; i++)
            {
                mare[i] = Fonte();
                mare[i].loop = true;
                mare[i].priority = 0;
                mare[i].panStereo = i == 0 ? -.35f : .4f;
                if (suoni.TryGetValue("mare", out var m) && m.Count > i) { mare[i].clip = m[i]; mare[i].volume = 0; mare[i].Play(); }
            }
            if (Opzioni.Ha("registra")) registro = new float[AudioSettings.outputSampleRate * 2 * Opzioni.Numero("registra", 30)];
            uscita = AudioSettings.outputSampleRate;
            pronto = true;
        }

        GameObject casse;

        /// <summary>Le voci stanno su un oggetto a parte: accanto a chi ascolta, Unity non sa più a chi applicare l'ultimo passaggio.</summary>
        AudioSource Fonte()
        {
            if (casse == null) { casse = new GameObject("Casse"); casse.transform.SetParent(transform, false); }
            var a = casse.AddComponent<AudioSource>();
            a.playOnAwake = false;
            a.spatialBlend = 0;
            a.bypassReverbZones = true;
            return a;
        }

        public void Volumi(Scelte v) { musica = v.musicaAccesa ? v.musica : 0; rumori = v.suoniAccesi ? v.suoni : 0; }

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
            for (var i = 0; i < Voci; i++) { var altra = effetti[(prossima + i) % Voci]; if (altra.isPlaying) continue; v = altra; prossima += i; break; }
            prossima = (prossima + 1) % Voci;
            v.clip = quali[Random.Range(0, quali.Count)];
            v.volume = dove.Value.forza * forza * rumori * .9f;
            v.panStereo = dove.Value.lato;
            v.pitch = quali.Count > 1 ? Random.Range(.96f, 1.04f) : 1;
            v.Play();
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
            mare[0].volume = .13f * (.6f + .4f * Mathf.Sin(t * 2 * Mathf.PI / 9.3f)) * rumori * .9f;
            mare[1].volume = .055f * (.6f + .4f * Mathf.Sin(t * 2 * Mathf.PI / 13.7f)) * rumori * .9f;

            lotta = combatte ? Calma : Mathf.Max(0, lotta - dt);
            var voluta = lotta > 0;
            var adesso = AudioSettings.dspTime;
            if (ora == null && (ora = Tema(voluta, adesso + .1)) == null) return;
            if (!ora.ponte && ora.lotta != voluta && ora.taglio < 0)
            {
                // Si aggancia al primo battito utile, anche a metà del tema.
                var battito = ora.inizio + Math.Ceiling((adesso + .06 - ora.inizio) / ora.passo) * ora.passo;
                if (battito < ora.fine - .01) { ora.taglio = ora.fine = Math.Max(battito, adesso + .06); ora.voce.SetScheduledEndTime(ora.taglio + .17); }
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
                b.voce.volume = musica * .5f * resta;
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

        Brano Suona(AudioClip che, bool combatte, bool ponte, double da)
        {
            // Una voce torna libera quando anche la sua coda è finita.
            var b = brani.Find(x => x != ora && da > x.inizio + x.voce.clip.length + .5 || x.taglio > 0 && x != ora && da > x.taglio + 1);
            if (b == null) { b = new Brano { voce = Fonte() }; b.voce.priority = 0; brani.Add(b); }
            var n = notizie[che.name];
            (b.lotta, b.ponte, b.inizio, b.fine, b.passo, b.taglio) = (combatte, ponte, da, da + n.fine, n.passo, -1);
            b.voce.Stop();
            b.voce.clip = che;
            b.voce.volume = musica * .5f;
            b.voce.PlayScheduled(da);
            b.voce.SetScheduledEndTime(da + che.length);
            passati.Add($"{da:0.000} {che.name}");
            return b;
        }
        /// <summary>I brani partiti, per le prove.</summary>
        public readonly List<string> passati = new List<string>();

        // --- Ultimo passaggio ---

        volatile bool pronto;
        float uscita = 48000, livello;
        float[] registro;
        int scritti;

        /// <summary>Tiene a bada le bordate: oltre una certa forza stringe, e le punte che scappano si arrotondano invece di gracchiare.</summary>
        void OnAudioFilterRead(float[] d, int canali)
        {
            if (!pronto) return;
            const int pezzo = 16;
            float sale = 1 - Mathf.Exp(-pezzo / (uscita * .004f)), scende = 1 - Mathf.Exp(-pezzo / (uscita * .2f));
            for (var i = 0; i < d.Length; i += pezzo * canali)
            {
                var fine = Math.Min(d.Length, i + pezzo * canali);
                var punta = 0f;
                // I file sono registrati a un quarto della forza, per non tagliare le punte.
                for (var k = i; k < fine; k++) { d[k] *= 4 * 1.9f; punta = Math.Max(punta, Math.Abs(d[k])); }
                livello += (punta - livello) * (punta > livello ? sale : scende);
                var guadagno = .5f * 1.207f;
                if (livello > .2f)
                {
                    var oltre = 20 * Mathf.Log10(livello) + 14;
                    var via = oltre < 30 ? oltre * oltre / 60 : oltre - 15;
                    guadagno *= Mathf.Pow(10, -via * .8333f / 20);
                }
                for (var k = i; k < fine; k++)
                {
                    var x = d[k] * guadagno;
                    var forte = Math.Abs(x);
                    d[k] = forte < .6f ? x : Math.Sign(x) * (.6f + .36f * (float)Math.Tanh((forte - .6f) / .36f));
                }
            }
            if (registro != null && scritti < registro.Length && canali == 2) { var n = Math.Min(d.Length, registro.Length - scritti); Array.Copy(d, 0, registro, scritti, n); scritti += n; }
            if (muto) Array.Clear(d, 0, d.Length);
        }

        /// <summary>Per le prove: ciò che si sarebbe sentito, come file.</summary>
        public void Salva(string dove)
        {
            if (registro == null) return;
            using var f = new System.IO.BinaryWriter(System.IO.File.Create(dove));
            void S(string s) => f.Write(System.Text.Encoding.ASCII.GetBytes(s));
            S("RIFF"); f.Write(36 + scritti * 2); S("WAVEfmt "); f.Write(16); f.Write((short)1); f.Write((short)2); f.Write((int)uscita); f.Write((int)uscita * 4); f.Write((short)4); f.Write((short)16); S("data"); f.Write(scritti * 2);
            for (var i = 0; i < scritti; i++) f.Write((short)(Mathf.Clamp(registro[i], -1, 1) * 32767));
        }
    }
}
