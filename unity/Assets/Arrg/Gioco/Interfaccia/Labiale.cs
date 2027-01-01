using System.Collections.Generic;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Quando esce ogni lettera di una battuta, e che forma prende la bocca a ogni disegno. Si calcola una volta, quando la battuta comincia.</summary>
    public sealed class Labiale
    {
        /// <summary>I disegni al secondo dei personaggi, come in un cartone: testo e gioco restano alla velocità piena. Scelto da chi gioca: si cambia solo qui.</summary>
        public const int Disegni = 12;
        /// <summary>La bocca si prepara un attimo prima che la lettera compaia, mai dopo.</summary>
        const float AlSecondo = 18, Anticipo = .07f;

        /// <summary>L'istante in cui esce ogni lettera, da quando comincia il testo.</summary>
        public readonly float[] esce;
        public readonly float dura;
        /// <summary>Gli istanti in cui cambia il disegno, e la forma della bocca da lì in poi: apertura da 0 a 1, larghezza da -1 (larga) a 1 (stretta).</summary>
        readonly List<(float quando, Vector2 forma)> disegni = new List<(float, Vector2)>();

        static Vector2? Forma(char c) => c switch
        {
            'a' or 'à' => new Vector2(1, -.1f), 'e' or 'é' => new Vector2(.6f, -.95f), 'è' => new Vector2(.64f, -.9f), 'i' or 'ì' => new Vector2(.34f, -1),
            'o' => new Vector2(.82f, .75f), 'ò' => new Vector2(.86f, .7f), 'u' or 'ù' => new Vector2(.36f, 1),
            'm' => new Vector2(0, .1f), 'b' or 'p' => Vector2.zero, 'f' or 'v' => new Vector2(.12f, -.3f), _ => null
        };
        static bool Labbra(char c) => "mbpfv".IndexOf(c) >= 0;
        static bool Pausa(char c) => ",;:.!?".IndexOf(c) >= 0;

        /// <summary>Il testo comincia all'istante "da" della conversazione.</summary>
        public Labiale(string testo, float da, bool parla)
        {
            var t = testo.ToLowerInvariant();
            esce = new float[t.Length];
            for (var i = 0; i < t.Length; i++)
            {
                esce[i] = dura;
                dura += parla ? 1 / AlSecondo + (",;:".IndexOf(t[i]) >= 0 ? .22f : ".!?".IndexOf(t[i]) >= 0 ? .34f : 0) : 1 / 75f;
            }
            if (parla && t.Length > 0) Scegli(Copione(t), da);
        }

        /// <summary>Una forma per sillaba, nell'istante in cui esce la sua lettera.</summary>
        List<(float quando, Vector2 forma, int peso)> Copione(string t)
        {
            bool Vocale(int i) => i >= 0 && i < t.Length && !Labbra(t[i]) && Forma(t[i]) != null;
            var k = new List<(float, Vector2, int)> { (-.07f, Vector2.zero, 1) };
            var parlato = false;
            for (var i = 0; i < t.Length; i++)
            {
                if (Vocale(i))
                {
                    // La i e la u accanto a un'altra vocale non fanno sillaba.
                    if (t[i] is 'i' or 'u' && (Vocale(i - 1) || Vocale(i + 1))) continue;
                    var forma = Forma(t[i]).Value;
                    k.Add((esce[i], forma, 2));
                    parlato = true;
                }
                else if (Labbra(t[i])) { k.Add((esce[i], Forma(t[i]).Value, 3)); parlato = true; }
                else if (Pausa(t[i]) && parlato)
                {
                    k.Add((esce[i] + .03f, Vector2.zero, 3));
                    parlato = false;
                    for (var j = i + 1; j < t.Length; j++) if (char.IsLetter(t[j])) { k.Add((esce[j] - .05f, Vector2.zero, 1)); break; }
                }
            }
            if (parlato) k.Add((esce[^1] + .06f, Vector2.zero, 3));
            return k;
        }

        /// <summary>
        /// Pochi disegni, scelti bene: ognuno resta fermo almeno un dodicesimo di secondo. Se le forme non ci stanno tutte si tiene l'insieme
        /// che vale di più, contando quanto sono importanti, quanto si spostano dal loro istante e quanto sono diverse da quella prima.
        /// </summary>
        void Scegli(List<(float quando, Vector2 forma, int peso)> copione, float da)
        {
            const int Margine = 3;
            var fermo = Mathf.CeilToInt(60f / Disegni - .51f);
            // Per ogni forma e spostamento, in sessantesimi: quanto vale il percorso migliore che finisce lì, e da dove viene.
            var vale = new float[copione.Count, Margine * 2 + 1];
            var viene = new (int i, int d)[copione.Count, Margine * 2 + 1];
            int Quando(int i, int d) => Mathf.RoundToInt((da + copione[i].quando - Anticipo) * 60) + d - Margine;
            (int i, int d) ultima = (0, 0);
            var meglio = float.MinValue;
            for (var i = 0; i < copione.Count; i++)
                for (var d = 0; d <= Margine * 2; d++)
                {
                    var q = copione[i];
                    var suo = (q.peso == 2 ? 2.2f : q.peso == 3 ? 2 : .6f) - Mathf.Abs(d - Margine) * .14f;
                    (vale[i, d], viene[i, d]) = (suo, (-1, 0));
                    // Molto prima non serve guardare: in un secondo e mezzo ci sono sempre altre forme da mettere in mezzo.
                    for (var j = i - 1; j >= 0 && (i - j < 6 || q.quando - copione[j].quando < 1.5f); j--)
                        for (var e = 0; e <= Margine * 2; e++)
                        {
                            if (Quando(i, d) - Quando(j, e) < fermo) continue;
                            var v = vale[j, e] + suo + .9f * Mathf.Abs(q.forma.x - copione[j].forma.x) + .35f * Mathf.Abs(q.forma.y - copione[j].forma.y);
                            if (v > vale[i, d]) (vale[i, d], viene[i, d]) = (v, (j, e));
                        }
                    var fine = vale[i, d] + (q.peso == 3 ? .5f : 0);
                    if (fine > meglio) (meglio, ultima) = (fine, (i, d));
                }
            for (var x = ultima; x.i >= 0; x = viene[x.i, x.d]) disegni.Add((Quando(x.i, x.d) / 60f, copione[x.i].forma));
            disegni.Reverse();
        }

        /// <summary>L'istante del disegno che si vede adesso: quello dell'ultima forma della bocca o, se è passato più tempo, un dodicesimo dopo l'altro.</summary>
        public float Istante(float ora)
        {
            const float passo = 1f / Disegni;
            var n = Ultimo(ora);
            var da = n < 0 ? 0 : disegni[n].quando;
            var t = da + Mathf.Floor((ora - da) / passo + 1e-3f) * passo;
            // Un disegno in più subito prima di una forma nuova durerebbe un lampo.
            if (n + 1 < disegni.Count && t > da && disegni[n + 1].quando - t < passo * .99f) t = Mathf.Max(da, t - passo);
            return t;
        }
        int Ultimo(float ora)
        {
            var n = -1;
            while (n + 1 < disegni.Count && disegni[n + 1].quando <= ora + 1e-4f) n++;
            return n;
        }
        public Vector2 Bocca(float ora) => Ultimo(ora) is int n && n >= 0 ? disegni[n].forma : Vector2.zero;
    }
}
