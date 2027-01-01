using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using UnityEngine;

namespace Arrg.Gioco
{
    /// <summary>Un ritratto che parla, disegnato dalla scheda grafica in una figura sola. Le sue immagini si caricano mentre la nebbia sale.</summary>
    public sealed class Personaggio
    {
        static Dictionary<string, Vector4[]> elenco;
        static Dictionary<string, Vector4[]> Elenco => elenco ??= (Resources.Load<TextAsset>("Ritratti/ritratti")?.text ?? "").Split('\n').Select(r => r.Trim().Split(' ')).Where(p => p.Length == 13).ToDictionary(p => p[0], p =>
        {
            float N(int i) => float.Parse(p[i], CultureInfo.InvariantCulture);
            return new[] { new Vector4(N(1), N(2), N(3), N(4)), new Vector4(N(5), N(6), N(7), N(8)), new Vector4(N(9), N(10), N(11), N(12)) };
        });
        public static bool Esiste(string nome) => nome != null && Elenco.ContainsKey(nome);

        static readonly string[] Parti = { "", "-parla", "-viso", "-pose", "-palpebre", "-parla-palpebre" };
        static Material disegna;
        public readonly string nome;
        public readonly RenderTexture figura;
        readonly Vector4[] misure;
        readonly ResourceRequest[] carica;
        Texture2D[] parti;
        float ultimo = float.MinValue;

        public Personaggio(string nome)
        {
            this.nome = nome;
            misure = Elenco[nome];
            carica = Parti.Select(p => Resources.LoadAsync<Texture2D>($"Ritratti/{nome}{p}")).ToArray();
            figura = new RenderTexture(768, 960, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB) { name = "Ritratto " + nome, useMipMap = true, autoGenerateMips = true, filterMode = FilterMode.Trilinear, wrapMode = TextureWrapMode.Clamp };
            Svuota();
        }

        void Svuota() { var prima = RenderTexture.active; RenderTexture.active = figura; GL.Clear(false, true, Color.clear); RenderTexture.active = prima; }

        static readonly int[] Battito = { 3, 3, 1 };
        static readonly int Figura = Shader.PropertyToID("_Figura"), Visi = Shader.PropertyToID("_Visi"), Palpebre = Shader.PropertyToID("_Palpebre"), Pezzo = Shader.PropertyToID("_Pezzo"), Viso = Shader.PropertyToID("_Viso"),
            Occhi = Shader.PropertyToID("_Occhi"), Bocca = Shader.PropertyToID("_Bocca"), Passo = Shader.PropertyToID("_Passo"), Respiro = Shader.PropertyToID("_Respiro"), Luce = Shader.PropertyToID("_Luce");

        /// <summary>Cambia solo quando tocca al disegno dopo. Attivo: da 0, a riposo, a 1, mentre parla.</summary>
        public void Disegna(float t, float attivo, Vector2 bocca)
        {
            if (parti == null)
            {
                if (!carica.All(c => c.isDone)) return;
                parti = carica.Select(c => (Texture2D)c.asset).ToArray();
            }
            if (t == ultimo && figura.IsCreated()) return;
            ultimo = t;
            if (disegna == null) disegna = new Material(Resources.Load<Shader>("Bruma/Ritratto"));
            // I due non respirano e non battono le ciglia insieme.
            var primo = nome == "capitano";
            bool passa = attivo > 0 && attivo < 1, parla = attivo >= 1;
            var ciglia = Mathf.FloorToInt(Mathf.Repeat(t + (primo ? 1.2f : .5f), primo ? 3.3f : 2.8f) * Labiale.Disegni);
            var chiuse = passa || ciglia >= Battito.Length ? 0 : Battito[ciglia];
            var posa = Mathf.RoundToInt(Mathf.Clamp01(attivo) * 15);
            float riga = Mathf.Clamp(bocca.x * 6, 0, 5.999f), colonna = Mathf.Clamp((bocca.y + 1) * 2, 0, 3.999f);
            disegna.SetTexture(Figura, parti[passa ? 3 : parla ? 1 : 0]);
            disegna.SetVector(Pezzo, passa ? new Vector4(.25f, .25f, posa % 4 * .25f, (3 - posa / 4) * .25f) : new Vector4(1, 1, 0, 0));
            disegna.SetTexture(Visi, parti[2]);
            disegna.SetVector(Viso, parla ? misure[0] : Vector4.zero);
            disegna.SetVector(Bocca, new Vector4(Mathf.Floor(riga), Mathf.Floor(colonna), riga % 1, colonna % 1));
            disegna.SetTexture(Palpebre, parti[parla ? 5 : 4]);
            disegna.SetVector(Occhi, chiuse > 0 ? misure[parla ? 2 : 1] : Vector4.zero);
            disegna.SetFloat(Passo, chiuse - 1);
            disegna.SetFloat(Respiro, 1 + .0035f * Mathf.Sin(t * 2 * Mathf.PI / 3.4f + (primo ? 0 : 1.7f)));
            disegna.SetFloat(Luce, Mathf.Pow(.5f + .5f * Mathf.Clamp01(attivo), 2.2f));
            var prima = RenderTexture.active;
            Graphics.Blit(null, figura, disegna);
            RenderTexture.active = prima;
        }

        public void Lascia()
        {
            figura.Release();
            Object.Destroy(figura);
            foreach (var c in carica) if (c.isDone && c.asset != null) Resources.UnloadAsset(c.asset);
        }
    }
}
