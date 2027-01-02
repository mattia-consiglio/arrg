using System.Linq;
using UnityEngine;
using static Arrg.Gioco.Ui;
using static Arrg.Gioco.Pezzi;

namespace Arrg.Gioco
{
    /// <summary>I comandi della mostra dei modelli: gruppi in alto, avanti e indietro in basso, luce e dettaglio.</summary>
    public sealed partial class Schermo
    {
        bool elenco;

        void ApriModelli()
        {
            ApriFoto(true);
            partita.nebbia.Altrove(Palco.Centro);
            partita.mostra = new Mostra(partita);
        }

        Nodo[] PannelloModelli()
        {
            var mostra = partita.mostra;
            var m = mostra.modello;
            var cielo = partita.cielo;
            var tutti = mostra.Tutti;
            var livello = mostra.Adesso;
            var g = m.misura.size;
            Nodo Luce(string nome, float ora) => B(cielo.finta == ora ? "acceso" : "", () => cielo.finta = cielo.finta == ora ? (float?)null : ora, T(nome));
            Nodo Dettaglio(string nome, int n) => n >= m.livelli.Length ? null : B(mostra.fisso == n ? "acceso" : "", () => mostra.Dettaglio(n), T(nome));
            return new[]
            {
                D("foto-su in-cima", Quadro("close", ChiudiFoto).Guida("chiudi foto"),
                    D("gruppi", Mostra.Gruppi.Select(x => B(mostra.gruppo == x.gruppo ? "acceso" : "", () => mostra.Gruppo(x.gruppo), T(x.nome))).ToArray())),
                elenco ? D("elenco-modelli", Lista("", D("gruppi", tutti.Select(x => B(x == m ? "acceso" : "", () => { mostra.Scegli(x); elenco = false; }, T(Mostra.Nome(x)))).ToArray()))) : null,
                D("modello-giu",
                    T($"{g.x:0.0} × {g.z:0.0} m, alto {g.y:0.0} m   ·   {Intero(m.livelli[livello].Triangoli)} triangoli{(m.livelli.Length > 1 ? $" ({string.Join(" / ", m.livelli.Select(l => Intero(l.Triangoli)))})" : "")}", "modello-dati"),
                    T($"{(mostra.fisso < 0 ? new[] { "Vicino", "Medio", "Lontano" }[livello] + ". " : "")}{mostra.Quando()}", "modello-dati"),
                    D("modello-righe",
                        D("modello-riga", Luce("Giorno", 12), Luce("Tramonto", 19.6f), Luce("Notte", 23)),
                        D("modello-riga", B("quadro", () => mostra.Passo(-1), T("◀")).Guida("prima"),
                            B("modello-nome", () => elenco = !elenco, T(Mostra.Nome(m)), T($"{mostra.Quale + 1} di {tutti.Count}", "piccolo")),
                            B("quadro", () => mostra.Passo(1), T("▶")).Guida("dopo")),
                        D("modello-riga", Dettaglio("Vicino", 0), Dettaglio("Medio", 1), Dettaglio("Lontano", 2),
                            B(mostra.ingrandito ? "acceso" : "", mostra.Ingrandisci, T("Ingrandisci"))))),
            };
        }
    }
}
