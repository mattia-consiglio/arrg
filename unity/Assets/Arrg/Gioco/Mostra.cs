using System;
using System.Collections.Generic;
using System.Linq;
using Arrg.Regole;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>
    /// La mostra dei modelli, uno alla volta, ognuno dove sta di solito: navi e mostri nel mare, edifici e piante dove sono cresciuti davvero.
    /// La telecamera ci gira attorno. Il gioco intanto è fermo, e la partita non cambia.
    /// </summary>
    public sealed class Mostra
    {
        public static readonly (string gruppo, string nome)[] Gruppi =
        {
            ("navi", "Navi"), ("mostri", "Mostri"), ("edifici", "Edifici"), ("persone", "Persone"), ("natura", "Natura"),
            ("terreno", "Rocce"), ("mare", "Mare"), ("merci", "Merci"), ("attrezzi", "Attrezzi"),
        };
        readonly Partita partita;
        public string gruppo { get; private set; }
        public Modello modello { get; private set; }
        /// <summary>È uno di quelli che stanno davvero nel mondo, non messo lì per la mostra.</summary>
        public bool vero { get; private set; }
        Matrix4x4 dove;

        public Mostra(Partita partita) { this.partita = partita; Gruppo("navi"); }

        public List<Modello> Tutti => Catalogo.Unico.modelli.Where(m => m && m.nome.StartsWith(gruppo + "/")).OrderBy(m => System.Text.RegularExpressions.Regex.Replace(m.nome, @"\d+", x => x.Value.PadLeft(3, '0'))).ToList();
        public int Quale => Tutti.IndexOf(modello);

        public void Gruppo(string quale) { gruppo = quale; var tutti = Tutti; if (tutti.Count > 0) Scegli(tutti[0]); }
        public void Passo(int di) { var t = Tutti; Scegli(t[((Quale + di) % t.Count + t.Count) % t.Count]); }

        public void Scegli(Modello m)
        {
            modello = m;
            gruppo = m.nome.Split('/')[0];
            var volo = partita.vista.volo;
            var largo = Mathf.Max(m.misura.size.x, m.misura.size.z);
            var trovato = Trova(m);
            vero = trovato != null;
            dove = trovato ?? (gruppo == "navi" || gruppo == "mostri" || gruppo == "mare" ? InMare(largo) : ATerra(largo));
            var grande = Mathf.Max(largo, m.misura.size.y * 1.1f) * dove.lossyScale.x;
            volo.perno = dove.MultiplyPoint3x4(m.misura.center);
            // Le navi e i mostri si guardano dal pelo dell'acqua in su.
            if (gruppo == "navi" || gruppo == "mostri") volo.perno = new Vector3(volo.perno.Value.x, Mathf.Max(volo.perno.Value.y, 1), volo.perno.Value.z);
            volo.apertura = 40;
            volo.distanza = Mathf.Max(.9f, grande / (2 * Mathf.Tan(20 * Mathf.Deg2Rad)) * 1.25f);
            volo.giro = dove.rotation.eulerAngles.y + 215;
            volo.alza = -16;
        }

        /// <summary>Quello vero più vicino a casa, se nel mondo ce n'è uno.</summary>
        Matrix4x4? Trova(Modello m)
        {
            var casa = Posto.Di(Casa.dock);
            Matrix4x4? meglio = null;
            var meno = float.MaxValue;
            foreach (var isola in partita.mari.mari.SelectMany(x => x.isole))
                foreach (var c in isola.caselle)
                    foreach (var (quale, posti) in c.cose.Concat(c.minute))
                    {
                        if (quale != m) continue;
                        foreach (var p in posti)
                        {
                            var via = Vector3.Distance(p.GetColumn(3), casa);
                            if (via < meno) (meglio, meno) = (p, via);
                        }
                    }
            return meglio;
        }

        Port Casa => partita.gioco.OwnPorts.FirstOrDefault() ?? partita.gioco.world.ports[0];

        /// <summary>Il mare aperto davanti al porto di casa, lontano da navi e boe.</summary>
        Matrix4x4 InMare(float largo)
        {
            var g = partita.gioco;
            var casa = Casa;
            var spazio = Data.Docking + 14 + largo;
            Pt meglio = casa.dock;
            var piu = double.MinValue;
            for (var via = spazio; via < spazio + 60; via += 8)
                for (var lato = -1.2; lato <= 1.2; lato += .2)
                {
                    var a = casa.dockHeading + lato;
                    var p = new Pt(casa.dock.x + M.Sin(a) * via, casa.dock.z + M.Cos(a) * via);
                    var libero = Math.Min(Geo.ShoreDistance(g.world.islands, p), g.world.ships.Count == 0 ? 99 : g.world.ships.Min(n => M.Distance(n.At, p)));
                    var voto = Math.Min(libero, largo + 14) - Math.Abs(lato) * 2 - via * .05;
                    if (voto > piu) (meglio, piu) = (p, voto);
                }
            return Matrix4x4.TRS(Posto.Di(meglio), Posto.Giro(casa.dockHeading + 1.9), Vector3.one);
        }

        /// <summary>Uno spiazzo del paese senza case, piante o gente.</summary>
        Matrix4x4 ATerra(float largo)
        {
            var casa = Casa;
            var isola = partita.mari.mari.SelectMany(x => x.isole).First(i => i.isola.id == casa.islandId);
            double s = M.Sin(casa.dockHeading), c = M.Cos(casa.dockHeading);
            Pt meglio = casa.dock;
            var piu = double.MinValue;
            for (var via = 8; via < 60; via += 2)
                for (var lato = -24; lato <= 24; lato += 2)
                {
                    var p = new Pt(casa.dock.x - s * via + c * lato, casa.dock.z - c * via - s * lato);
                    var alto = partita.mari.Suolo(p);
                    if (alto < .3f) continue;
                    double libero = 12;
                    foreach (var q in isola.terra.props)
                    {
                        var m = Catalogo.Unico.Cerca(q.model ?? "");
                        if (m != null) libero = Math.Min(libero, M.Distance(q.At, p) - Math.Max(m.misura.extents.x, m.misura.extents.z) * q.scale);
                    }
                    libero = Math.Min(libero, partita.gente.Vicino(p));
                    var storto = Mathf.Abs(partita.mari.Suolo(new Pt(p.x + 1.5, p.z)) - alto) + Mathf.Abs(partita.mari.Suolo(new Pt(p.x, p.z + 1.5)) - alto);
                    var voto = Math.Min(libero, largo / 2 + 2.5) - storto * 3 - via * .01;
                    if (voto > piu) (meglio, piu) = (p, voto);
                }
            return Matrix4x4.TRS(Posto.Di(meglio, partita.mari.Suolo(meglio)), Posto.Giro(casa.dockHeading), Vector3.one);
        }

        static readonly string[] Classi = { "flagship", "cargo", "bomb", "ward", "boss" };
        static readonly Category[] Categorie = { Category.Flagship, Category.Cargo, Category.Bomb, Category.Ward, Category.Boss };

        /// <summary>Come chiamarlo a schermo: "Mercantile, livello 6", "Casa nemica 2".</summary>
        public static string Nome(Modello m)
        {
            var corto = m.nome.Substring(m.nome.IndexOf('/') + 1);
            var numero = System.Text.RegularExpressions.Regex.Match(corto, @"\d+$").Value;
            var parola = corto.Substring(0, corto.Length - numero.Length);
            var i = Array.IndexOf(Classi, parola);
            if (m.nome.StartsWith("navi/") && i >= 0) return $"{Data.Of(Categorie[i]).name}, livello {numero}";
            parola = parola.Replace("_colpo", " che colpisce").Replace("_attacco", " che attacca").Replace('_', ' ').Trim();
            return char.ToUpper(parola[0]) + parola.Substring(1) + (numero == "" || numero == "1" ? "" : " " + numero);
        }

        public void Disegna(Folla folla, float ora)
        {
            if (vero || modello == null) return;
            var qui = dove;
            if (gruppo == "navi" || gruppo == "mostri" || modello.nome.StartsWith("mare/b") || modello.nome == "mare/cassa1")
                qui = dove * Matrix4x4.TRS(Vector3.up * (Mathf.Sin(ora * 1.1f) * .15f), Quaternion.Euler(Mathf.Sin(ora * .8f) * 1.5f, 0, Mathf.Sin(ora * .9f + 1) * 2), Vector3.one);
            // Un gesto che finisce si rifà dopo una piccola pausa.
            var momento = modello.gira ? ora / Mathf.Max(.1f, modello.secondi) % 1 : modello.Momento(Mathf.Max(0, ora % (modello.secondi + 1) - .5f));
            if (gruppo == "navi")
            {
                var i = Array.IndexOf(Classi, new string(modello.nome.Substring(5).TakeWhile(char.IsLetter).ToArray()));
                folla.Aggiungi(modello, qui, 1, Navi.ColoriDi(new Ship { category = i < 0 ? Category.Flagship : Categorie[i], owner = i == 4 ? Owner.Enemy : Owner.Player }), momento);
            }
            else if (modello.quante > 0) folla.Anima(modello, qui, 1, momento);
            else folla.Aggiungi(modello, qui);
        }
    }
}
