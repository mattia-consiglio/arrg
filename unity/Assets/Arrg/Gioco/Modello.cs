using System;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Con che materiale si disegna un pezzo di un modello.</summary>
    public enum Materia { Solido, Foglia, Luce, Brace, Velo, Persona }

    /// <summary>Un punto da cui un modello fa luce.</summary>
    [Serializable] public struct Lume { public Vector3 posto, verso; public float area; }

    /// <summary>Una fiamma: dove sta, quanto è larga e quanto è alta.</summary>
    [Serializable] public struct Fuoco { public Vector3 posto; public float largo, alto; }

    /// <summary>Un livello di dettaglio: la maglia e la materia di ogni suo pezzo.</summary>
    [Serializable] public struct Livello { public Mesh maglia; public Materia[] materie; }

    /// <summary>Un modello di Blender, con tutto ciò che serve per disegnarlo.</summary>
    public sealed class Modello : ScriptableObject
    {
        /// <summary>Gruppo e nome, come "edifici/casa1".</summary>
        public string nome;
        /// <summary>Da vicino, da media distanza, da lontano.</summary>
        public Livello[] livelli;
        public Bounds misura;
        public Lume[] luci = new Lume[0];
        public Fuoco[] fuochi = new Fuoco[0];
        /// <summary>Spostamento e verso di ogni punto in ogni posa. Vuoti se il modello sta fermo.</summary>
        public Texture2D pose, versi;
        /// <summary>Per le persone le pose sono posti interi, da 0 a 65535 tra `basso` e `basso + ampio`.</summary>
        public Vector3 basso, ampio;
        public int quante, righe;
        public float secondi;
        public bool gira;
        /// <summary>Come si inclina la nave a ogni posa di un attacco: posizione, e poi giro, rollio e beccheggio.</summary>
        public Vector3[] naveSposta = new Vector3[0], naveGira = new Vector3[0];
        /// <summary>Le caselle da 25 cm occupate ad altezza d'uomo, nelle coordinate del gioco.</summary>
        public Vector2[] impronta = new Vector2[0];

        public float Alto => misura.size.y;
    }
}
