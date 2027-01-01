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
        const float AlSecondo = 75, Sfuma = 9;
        readonly IReadOnlyList<Battuta> battute;
        int quale;
        float lettere;
        readonly StringBuilder scritto = new StringBuilder();
        public Dialogo(IReadOnlyList<Battuta> battute, System.Action dopo = null) { this.battute = battute; this.dopo = dopo; }
        /// <summary>Che cosa succede quando si è letto tutto.</summary>
        public readonly System.Action dopo;

        public Battuta Ora => battute[quale];
        public int Quale => quale;
        public bool Intero => lettere >= Ora.testo.Length + Sfuma;
        public bool Ultima => quale == battute.Count - 1;

        public void Avanza(float dt) { if (!Intero) lettere += AlSecondo * Mathf.Min(dt, .1f); }
        /// <summary>Falso quando non c'è più niente da leggere.</summary>
        public bool Tocca()
        {
            if (!Intero) { lettere = 1e6f; return true; }
            if (Ultima) return false;
            (quale, lettere) = (quale + 1, 0);
            return true;
        }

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
                    var a = Mathf.RoundToInt(Mathf.Clamp01((lettere - i) / Sfuma) * 255);
                    if (a != prima) scritto.Append("<alpha=#").Append(a.ToString("X2")).Append('>');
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
            if (!ritratti.TryGetValue(chi, out var t)) ritratti[chi] = t = Resources.Load<Texture2D>("Ritratti/" + chi);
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

        /// <summary>Le lettere entrano a ogni fotogramma, non solo quando si rifà lo schermo.</summary>
        void Racconta(float dt)
        {
            if (s.dialogo == null) { battuta = null; return; }
            if (!pausa) s.dialogo.Avanza(dt);
            if (battuta?.panel == null) battuta = sotto.Q<Label>(className: "battuta");
            if (battuta != null) battuta.text = s.dialogo.Scritto;
        }

        void ToccaDialogo()
        {
            if (!s.dialogo.Tocca()) { var dopo = s.dialogo.dopo; s.dialogo = null; dopo?.Invoke(); }
            resta = 0;
        }

        Nodo Conversazione()
        {
            var d = s.dialogo;
            var ora = d.Ora;
            Nodo Persona(bool destra)
            {
                if (!(d.Da(destra) is Battuta b)) return null;
                var figura = Ritratto(b.ritratto);
                // I ritratti guardano a destra: dall'altro lato si specchiano, se non c'è già quello fatto apposta.
                var apposta = destra && b.ritratto != null ? Resources.Load<Texture2D>($"Ritratti/{b.ritratto}-sinistra") : null;
                return D($"ritratto {(destra ? "a-destra" : "a-sinistra")} {(ora.destra == destra ? "parla" : "")}").Chiave("ritratto" + destra).Stile(e =>
                {
                    e.backgroundImage = new StyleBackground(apposta != null ? apposta : figura);
                    e.scale = new Scale(new Vector3(destra && apposta == null ? -1 : 1, 1, 1));
                });
            }
            return B(gioco.ambush != null ? "dialogo scena" : "dialogo", ToccaDialogo, Persona(false), Persona(true),
                D("parole foglio", ora.nome == null ? null : T(ora.nome, ora.destra ? "chi-parla a-destra" : "chi-parla"), T(d.Scritto, "battuta"),
                    T(!d.Intero ? " " : d.Ultima ? "Tocca per chiudere" : "Tocca per continuare", "avanti"))).Guida("capito");
        }
    }
}
