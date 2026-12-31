using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Con che materiale si disegna un pezzo di un modello.</summary>
    public enum Materia { Solido, Foglia, Luce, Brace, Velo, Persona, Cotta, CottaVelo }

    /// <summary>Un punto da cui un modello fa luce.</summary>
    [Serializable] public struct Lume { public Vector3 posto, verso; public float area; }

    /// <summary>Una fiamma: dove sta, quanto è larga e quanto è alta.</summary>
    [Serializable] public struct Fuoco { public Vector3 posto; public float largo, alto; }

    /// <summary>Un colpo di un attacco: dopo quanti secondi arriva, dove, e se cade in acqua.</summary>
    [Serializable] public struct Bersaglio { public float t; public Vector3 posto; public bool acqua; }

    /// <summary>Un livello di dettaglio: la maglia e la materia di ogni suo pezzo.</summary>
    [Serializable] public struct Livello
    {
        public Mesh maglia;
        public Materia[] materie;
        public int Triangoli { get { long n = 0; for (var k = 0; k < maglia.subMeshCount; k++) n += maglia.GetIndexCount(k); return (int)(n / 3); } }
    }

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
        /// <summary>Colore, rilievo e finitura già cotti per questo modello solo. Vuoti se usa le materie comuni.</summary>
        public Texture2D colore, rilievo, orm;
        /// <summary>Per le persone le pose sono posti interi, da 0 a 65535 tra `basso` e `basso + ampio`.</summary>
        public Vector3 basso, ampio;
        public int quante, righe;
        public float secondi;
        public bool gira;
        /// <summary>Come si inclina la nave a ogni posa di un attacco: posizione, e poi giro, rollio e beccheggio.</summary>
        public Vector3[] naveSposta = new Vector3[0], naveGira = new Vector3[0];
        /// <summary>Le caselle da 25 cm occupate ad altezza d'uomo, nelle coordinate del gioco.</summary>
        public Vector2[] impronta = new Vector2[0];
        /// <summary>La stessa pianta, precisa a 10 cm: serve a misurare di quanto si entra in una cosa. Un angolo, quante caselle per lato, e una lettera per casella.</summary>
        public const float Fine = 0.1f;
        public int sx, sz, sw, sh;
        public byte[] sagoma = new byte[0];
        public void Sagoma(HashSet<Vector2Int> piene)
        {
            if (piene.Count == 0) return;
            (sx, sz) = (piene.Min(q => q.x), piene.Min(q => q.y));
            (sw, sh) = (piene.Max(q => q.x) - sx + 1, piene.Max(q => q.y) - sz + 1);
            sagoma = new byte[(sw * sh + 7) / 8];
            foreach (var q in piene) { var k = (q.y - sz) * sw + q.x - sx; sagoma[k >> 3] |= (byte)(1 << (k & 7)); }
        }

        /// <summary>Per gli scogli: quanto sono larghi in 32 direzioni attorno al centro, a fette alte mezzo metro da 0 in su. L'angolo gira da z verso x nelle coordinate del gioco.</summary>
        public float[] fette = new float[0];
        /// <summary>La pianta alla quota `y` del modello. Vuota dove la roccia è già finita.</summary>
        public float[] Fetta(float y)
        {
            var piani = fette.Length / 32;
            if (piani == 0 || y > (piani - 1) * .5f) return null;
            float a = Mathf.Max(0, y) * 2;
            int k = Mathf.Min((int)a, piani - 1), su = Mathf.Min(k + 1, piani - 1);
            var r = new float[32];
            for (var i = 0; i < 32; i++) r[i] = Mathf.Lerp(fette[k * 32 + i], fette[su * 32 + i], a - k);
            return r.Max() < .3f ? null : r;
        }

        /// <summary>I secondi di ogni posa di un attacco: non sono a distanza uguale.</summary>
        public float[] tempi = new float[0];
        public Bersaglio[] colpi = new Bersaglio[0];
        /// <summary>Per le navi: mezza larghezza dello scafo in sedici punti da poppa a prua, dove comincia e finisce, e l'altezza del ponte.</summary>
        public float[] fianchi;
        public Vector2 scafo;
        public float ponte;
        /// <summary>Mezza larghezza dello scafo a `lungo` da 0, poppa, a 1, prua.</summary>
        public float Fianco(float lungo) => fianchi == null || fianchi.Length == 0 ? misura.extents.x : fianchi[Mathf.Clamp((int)(lungo * fianchi.Length), 0, fianchi.Length - 1)];
        /// <summary>Per le navi: la punta di ogni cannone, e dove stanno le persone (con il loro giro in `w`). `perno` è il centro delle pale di un mulino.</summary>
        public Vector3[] cannoni = new Vector3[0];
        public Vector4[] cannonieri = new Vector4[0], timone = new Vector4[0], vedetta = new Vector4[0], carrettiere = new Vector4[0];
        public Vector3 perno;
        /// <summary>La cima del camino, zero se non c'è.</summary>
        public Vector3 camino;

        /// <summary>Dove sta la luce che una persona porta in mano, a ogni posa.</summary>
        public Vector3[] luceMossa = new Vector3[0];
        public Vector3 LuceA(float momento)
        {
            if (luceMossa.Length == 0) return luci[0].posto;
            var t = Mathf.Repeat(momento, 1) * luceMossa.Length;
            var k = (int)t % luceMossa.Length;
            return Vector3.Lerp(luceMossa[k], luceMossa[(k + 1) % luceMossa.Length], t - (int)t);
        }

        /// <summary>Il punto dell'animazione, da 0 a 1, dopo tanti secondi.</summary>
        public float Momento(float t)
        {
            if (tempi.Length < 2) return Mathf.Clamp01(t / Mathf.Max(.01f, secondi));
            var k = 0;
            while (k < tempi.Length - 2 && tempi[k + 1] <= t) k++;
            return (k + Mathf.Clamp01((t - tempi[k]) / Mathf.Max(.001f, tempi[k + 1] - tempi[k]))) / (tempi.Length - 1);
        }

        public float Alto => misura.size.y;
    }
}
