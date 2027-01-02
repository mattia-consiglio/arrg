using System.Collections.Generic;
using System.Text;
using Arrg.Regole;
using UnityEngine;
using UnityEngine.UIElements;
using static Arrg.Gioco.Ui;

namespace Arrg.Gioco
{
    /// <summary>Un paragrafo detto da qualcuno: il ritratto sta dal suo lato. Senza ritratto si vede una sagoma.</summary>
    public readonly struct Battuta
    {
        public readonly string nome, ritratto, testo;
        public readonly bool destra;
        public Battuta(string testo, string nome = null, string ritratto = null, bool destra = false) { (this.testo, this.nome, this.ritratto, this.destra) = (testo, nome, ritratto, destra); }
    }

    /// <summary>
    /// Una conversazione, un paragrafo alla volta. Le lettere entrano in fretta una dopo l'altra schiarendosi.
    /// Un tocco mentre entrano mostra tutto il paragrafo, il tocco dopo passa avanti.
    /// </summary>
    public sealed class Dialogo
    {
        /// <summary>Quanto ci mette una lettera a schiarirsi; quanto aspetta il testo mentre chi parla si gira.</summary>
        const float Sfuma = .12f, SiGira = .46f, Giro = .36f;
        readonly IReadOnlyList<Battuta> battute;
        int quale;
        /// <summary>Da quando la conversazione è aperta, e quando comincia il testo di adesso.</summary>
        float ora, comincia;
        bool saltata;
        Labiale labiale;
        /// <summary>Quanto sta parlando chi sta a sinistra e chi sta a destra: da quanto partiva, dove va e da quando.</summary>
        readonly (string chi, float da, float a, float quando)[] attivi = new (string, float, float, float)[2];
        readonly StringBuilder scritto = new StringBuilder();
        public Dialogo(IReadOnlyList<Battuta> battute, System.Action dopo = null) { this.battute = battute; this.dopo = dopo; Comincia(0); }
        /// <summary>Che cosa succede quando si è letto tutto.</summary>
        public readonly System.Action dopo;

        public Battuta Ora => battute[quale];
        public int Quale => quale;
        float Testo => ora - comincia;
        public bool Intero => saltata || Testo >= labiale.dura + Sfuma;
        public bool Ultima => quale == battute.Count - 1;

        void Comincia(int n)
        {
            (quale, saltata) = (n, false);
            var gira = false;
            for (var i = 0; i < 2; i++)
            {
                var chi = Da(i == 1)?.ritratto;
                var parla = Ora.destra == (i == 1) ? 1f : 0;
                if (attivi[i].chi != chi) attivi[i] = (chi, 0, 0, ora);
                if (attivi[i].a == parla) continue;
                attivi[i] = (chi, Attivo(i == 1), parla, ora);
                gira = true;
            }
            var vivo = Personaggio.Esiste(Ora.ritratto);
            comincia = ora + (!vivo ? 0 : gira ? SiGira : .1f);
            labiale = new Labiale(Ora.testo, comincia, vivo);
        }

        public void Avanza(float dt) => ora += Mathf.Min(dt, .1f);
        /// <summary>Falso quando non c'è più niente da leggere.</summary>
        public bool Tocca()
        {
            if (!Intero) { saltata = true; return true; }
            if (Ultima) return false;
            Comincia(quale + 1);
            return true;
        }

        /// <summary>L'istante del disegno di adesso: i personaggi cambiano solo quando passa al successivo.</summary>
        public float Disegno => labiale?.Istante(ora) ?? 0;
        /// <summary>Quanto sta parlando chi sta da un lato, letto ai tempi dei disegni.</summary>
        public float Attivo(bool destra)
        {
            var (_, da, a, quando) = attivi[destra ? 1 : 0];
            var u = Mathf.Clamp01((Disegno - quando) / Giro);
            return Mathf.Lerp(da, a, u * u * u * (u * (6 * u - 15) + 10));
        }
        public Vector2 Bocca(bool destra) => saltata || Ora.destra != destra || Testo < -.15f ? Vector2.zero : labiale.Bocca(ora);

        /// <summary>Chi sta da un lato adesso: l'ultimo che ha parlato da lì o, se non l'ha ancora fatto nessuno, il primo che lo farà.</summary>
        public Battuta? Da(bool destra)
        {
            for (var i = quale; i >= 0; i--) if (battute[i].destra == destra) return battute[i];
            for (var i = quale + 1; i < battute.Count; i++) if (battute[i].destra == destra) return battute[i];
            return null;
        }

        /// <summary>Il paragrafo c'è sempre tutto, con le lettere non ancora entrate trasparenti: così le righe non si spostano mentre si legge.</summary>
        public string Scritto
        {
            get
            {
                var t = Ora.testo;
                if (Intero) return t;
                scritto.Clear();
                var prima = -1;
                for (var i = 0; i < t.Length; i++)
                {
                    var a = Mathf.RoundToInt(Mathf.Clamp01((Testo - labiale.esce[i]) / Sfuma) * 255);
                    if (a != prima) scritto.Append("<color=#F6ECD2").Append(a.ToString("X2")).Append('>');
                    prima = a;
                    scritto.Append(t[i]);
                }
                return scritto.ToString();
            }
        }
    }

    public sealed partial class Schermo
    {
        static readonly Dictionary<string, Texture2D> ritratti = new Dictionary<string, Texture2D>();
        static Texture2D Ritratto(string chi)
        {
            chi ??= "sagoma";
            if (!ritratti.TryGetValue(chi, out var t))
            {
                ritratti[chi] = t = Resources.Load<Texture2D>("Ritratti/" + chi);
                // Altrimenti il bordo in basso, pieno, si rivede come una riga in cima.
                if (t != null) t.wrapMode = TextureWrapMode.Clamp;
            }
            return t != null || chi == "sagoma" ? t : Ritratto("sagoma");
        }

        /// <summary>La prima sconfitta è voluta: qui si dice che cosa succede di solito.</summary>
        public static readonly Battuta[] Lezione =
        {
            new Battuta("Affondato, ma va bene così. Contro una nave di livello 6 non potevi vincere."),
            new Battuta("Riparti dal tuo porto con la nave riparata. Livello e potenziamenti non si perdono mai."),
            new Battuta("Metà di ciò che portavi è rimasta in mare: torna là e riprenditela. Per 45 secondi nessuno può colpirti."),
            new Battuta("Le altre volte i barili vanno a fondo dopo 15 minuti: il tempo che manca è scritto lì sopra e sulla mappa."),
        };

        Label battuta;
        /// <summary>I ritratti che parlano, a sinistra e a destra.</summary>
        readonly Personaggio[] personaggi = new Personaggio[2];
        Personaggio Personaggio_(int lato, string chi)
        {
            if (personaggi[lato]?.nome == chi) return personaggi[lato];
            personaggi[lato]?.Lascia();
            return personaggi[lato] = new Personaggio(chi);
        }

        /// <summary>Le lettere entrano a ogni fotogramma, non solo quando si rifà lo schermo.</summary>
        void Racconta(float dt)
        {
            if (s.dialogo == null)
            {
                battuta = null;
                // Le figure sono grandi: si lasciano quando la nebbia se n'è andata.
                if (mostrata == null) for (var i = 0; i < 2; i++) { personaggi[i]?.Lascia(); personaggi[i] = null; }
                return;
            }
            if (!pausa) s.dialogo.Avanza(dt);
            if (battuta?.panel == null) battuta = brumaTesti.Q<Label>(className: "battuta");
            if (battuta != null) battuta.text = s.dialogo.Scritto;
            for (var i = 0; i < 2; i++) personaggi[i]?.Disegna(s.dialogo.Disegno, s.dialogo.Attivo(i == 1), s.dialogo.Bocca(i == 1));
        }

        void ToccaDialogo()
        {
            // Mentre la nebbia scende il tocco arriva ancora qui, ma il dialogo è già finito.
            if (s.dialogo == null) return;
            if (!s.dialogo.Tocca()) { var dopo = s.dialogo.dopo; s.dialogo = null; dopo?.Invoke(); }
            resta = 0;
        }

        /// <summary>La linea sotto il nome: parte dal lato di chi parla e svanisce.</summary>
        static Nodo FiloDa(bool destra) => Disegno("bruma-filo-nome", x =>
        {
            float w = x.visualElement.contentRect.width, h = x.visualElement.contentRect.height;
            if (!(w > 1) || !(h > .5f)) return;
            Color pieno = Tinte.Hex(0xffc766), vuoto = pieno;
            vuoto.a = 0;
            float a = destra ? w * .22f : 0, b = destra ? w : w * .78f;
            var m = x.Allocate(4, 6);
            void V(float p, float q, Color c) => m.SetNextVertex(new Vertex { position = new Vector3(p, q, Vertex.nearZ), tint = c });
            V(a, 0, destra ? vuoto : pieno); V(b, 0, destra ? pieno : vuoto); V(b, h, destra ? pieno : vuoto); V(a, h, destra ? vuoto : pieno);
            foreach (var i in new ushort[] { 0, 1, 2, 0, 2, 3 }) m.SetNextIndex(i);
        });

        Nodo Conversazione(Nodo lato = null)
        {
            var d = s.dialogo;
            var ora = d.Ora;
            Nodo Persona(bool destra)
            {
                if (!(d.Da(destra) is Battuta b)) return null;
                if (Personaggio.Esiste(b.ritratto))
                {
                    var vivo = Personaggio_(destra ? 1 : 0, b.ritratto);
                    return D($"ritratto vivo {(destra ? "a-destra" : "a-sinistra")}").Chiave("ritratto" + destra + b.ritratto).Stile(e =>
                    {
                        e.backgroundImage = new StyleBackground(Background.FromRenderTexture(vivo.figura));
                        e.scale = new Scale(new Vector3(destra && !b.ritratto.EndsWith("fronte") ? -1 : 1, 1, 1));
                    });
                }
                var figura = Ritratto(b.ritratto);
                // I ritratti guardano a destra: dall'altro lato si specchiano, se non c'è già quello fatto apposta.
                var apposta = destra && b.ritratto != null ? Resources.Load<Texture2D>($"Ritratti/{b.ritratto}-sinistra") : null;
                return D($"ritratto {(destra ? "a-destra" : "a-sinistra")} {(ora.destra == destra ? "parla" : "")}").Chiave("ritratto" + destra).Stile(e =>
                {
                    e.backgroundImage = new StyleBackground(apposta != null ? apposta : figura);
                    e.scale = new Scale(new Vector3(destra && apposta == null ? -1 : 1, 1, 1));
                });
            }
            // Tutto lo schermo fa andare avanti. Durante una scena il gioco dietro resta chiaro.
            var tocco = B("bruma-tocco", ToccaDialogo, Persona(false), Persona(true)).Guida("capito");
            return Bruma("dialogo", new[] { ora.nome == null ? null : T(ora.nome, ora.destra ? "bruma-nome a-destra" : "bruma-nome"), ora.nome == null ? null : FiloDa(ora.destra), T(d.Scritto, "battuta"), D("bruma-avanti").Vivo(e =>
            {
                e.style.visibility = s.dialogo != null && s.dialogo.Intero ? Visibility.Visible : Visibility.Hidden;
                e.style.scale = new Scale(Vector3.one * (1.07f - .07f * Mathf.Cos(Time.unscaledTime * 2 * Mathf.PI / 1.4f)));
            }) }, null, null, Tutti(tocco, lato), gioco.ambush == null, true);
        }
    }
}
