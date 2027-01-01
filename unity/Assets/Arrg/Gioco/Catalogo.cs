using System;
using System.Collections.Generic;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Tutti i modelli e i materiali del gioco. Lo compila l'editor (Costruisci.Prepara).</summary>
    public sealed class Catalogo : ScriptableObject
    {
        public Modello[] modelli;
        public Material solido, foglia, luce, brace, velo, persona, cotta, cottaVelo;
        public Material terreno, mare, nuvole, aria, fascio, fuoco, tratto, scie, scafi, schizzi, granelli, schegge, acido, spruzzi, colonna;
        public Texture2DArray tinte, normali, orm, personaColore, personaRilievo;
        public UnityEngine.Rendering.VolumeProfile effetti;
        public Texture2D icone, ricerche;
        public TextAsset iconeDove, ricercheDove, suoniDati;
        public AudioClip[] suoni;
        public UnityEngine.UIElements.PanelSettings pannelli;

        [NonSerialized] Dictionary<string, Modello> perNome;
        static Catalogo unico;
        public static bool Letto => unico;
        public static Catalogo Unico => unico ? unico : unico = Resources.Load<Catalogo>("Catalogo");

        /// <summary>Il modello con quel nome, o null se Blender non l'ha ancora fatto.</summary>
        public Modello Cerca(string nome)
        {
            if (perNome == null)
            {
                perNome = new Dictionary<string, Modello>();
                foreach (var m in modelli) if (m) perNome[m.nome] = m;
            }
            return perNome.TryGetValue(nome, out var trovato) ? trovato : null;
        }

        public Material Di(Materia materia)
        {
            switch (materia)
            {
                case Materia.Foglia: return foglia;
                case Materia.Luce: return luce;
                case Materia.Brace: return brace;
                case Materia.Velo: return velo;
                case Materia.Persona: return persona;
                case Materia.Cotta: return cotta;
                case Materia.CottaVelo: return cottaVelo;
                default: return solido;
            }
        }
    }
}
