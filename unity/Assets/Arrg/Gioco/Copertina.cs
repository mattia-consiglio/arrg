using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Il poco che serve alla schermata di caricamento: sta a parte perché si legge in un attimo, prima di tutto il resto.</summary>
    public sealed class Copertina : ScriptableObject
    {
        public Texture2D figura;
        public Font carattere;
    }
}
