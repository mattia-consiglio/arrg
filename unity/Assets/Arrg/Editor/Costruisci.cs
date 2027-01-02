using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Arrg.Gioco;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Rendering;
using UnityEditor.SceneManagement;
using UnityEngine;
using FontAsset = UnityEngine.TextCore.Text.FontAsset;
using AtlasPopulationMode = UnityEngine.TextCore.Text.AtlasPopulationMode;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Arrg.Officina
{
    /// <summary>Prepara il progetto e compila il gioco, anche da riga di comando: Arrg.Officina.Costruisci.Prepara, PC, Android.</summary>
    public static class Costruisci
    {
        const string Fatte = "Assets/Arrg/Impostazioni/", Generati = "Assets/Generati/", Scena = Fatte + "Arrg.unity";

        [MenuItem("Arrg/Prepara")]
        public static void Prepara()
        {
            foreach (var c in new[] { "Assets/Arrg/Impostazioni", "Assets/Generati/Resources" }) Directory.CreateDirectory(c);
            AssetDatabase.Refresh();
            Catalogo();
            LaCopertina();
            Tubi();
            Impostazioni();
            if (!File.Exists(Scena)) EditorSceneManager.SaveScene(EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single), Scena);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(Scena, true) };
            AssetDatabase.SaveAssets();
            Debug.Log("PREPARATO");
        }

        static T Prendi<T>(string dove, Func<T> fai) where T : UnityEngine.Object
        {
            var c = AssetDatabase.LoadAssetAtPath<T>(dove);
            if (c) return c;
            c = fai();
            AssetDatabase.CreateAsset(c, dove);
            return c;
        }

        static Material Materiale(string nome, string shader, Action<Material> come = null)
        {
            var m = Prendi(Fatte + nome + ".mat", () => new Material(Shader.Find("Arrg/" + shader)));
            m.shader = Shader.Find("Arrg/" + shader);
            m.enableInstancing = true;
            come?.Invoke(m);
            EditorUtility.SetDirty(m);
            return m;
        }

        /// <summary>Le poche cose della schermata di caricamento, separate dal catalogo che è grande.</summary>
        static void LaCopertina()
        {
            var c = Prendi(Generati + "Resources/Copertina.asset", ScriptableObject.CreateInstance<Copertina>);
            c.figura = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Arrg/IconaApp/icona.png");
            c.carattere = AssetDatabase.LoadAssetAtPath<Font>(Generati + "Inter-SemiBold.ttf");
            EditorUtility.SetDirty(c);
        }

        static void Catalogo()
        {
            var c = Prendi(Generati + "Resources/Catalogo.asset", ScriptableObject.CreateInstance<Catalogo>);
            c.modelli = AssetDatabase.FindAssets("t:Modello", new[] { "Assets/Modelli" }).Select(AssetDatabase.GUIDToAssetPath).Distinct().Select(AssetDatabase.LoadAssetAtPath<Modello>).Where(m => m).OrderBy(m => m.nome).ToArray();
            c.solido = Materiale("Solido", "Materia");
            c.foglia = Materiale("Foglia", "Materia", m => { m.EnableKeyword("_FOGLIA"); m.SetFloat("_Lati", 0); m.SetFloat("_Copre", 1); m.renderQueue = (int)RenderQueue.AlphaTest; });
            c.luce = Materiale("Luce", "Materia", m => m.EnableKeyword("_ACCESO"));
            c.brace = Materiale("Brace", "Materia", m => m.EnableKeyword("_ACCESO"));
            c.velo = Materiale("Velo", "Materia", m => { m.EnableKeyword("_VELO"); m.SetFloat("_Lati", 0); m.SetFloat("_DaMescola", (float)BlendMode.SrcAlpha); m.SetFloat("_AMescola", (float)BlendMode.OneMinusSrcAlpha); m.SetFloat("_Scrive", 0); m.renderQueue = (int)RenderQueue.Transparent; });
            c.cotta = Materiale("Cotta", "Materia", m => m.EnableKeyword("_COTTA"));
            c.cottaVelo = Materiale("CottaVelo", "Materia", m => { m.EnableKeyword("_COTTAVELO"); m.SetFloat("_Lati", 0); m.SetFloat("_DaMescola", (float)BlendMode.SrcAlpha); m.SetFloat("_AMescola", (float)BlendMode.OneMinusSrcAlpha); m.SetFloat("_Scrive", 0); m.renderQueue = (int)RenderQueue.Transparent; });
            c.persona = Materiale("Persona", "Materia", m => { m.EnableKeyword("_PERSONA"); m.SetFloat("_Lati", 0); });
            c.terreno = Materiale("Terreno", "Terreno");
            c.mare = Materiale("Mare", "Mare");
            c.nuvole = Materiale("Nuvole", "Nuvole");
            c.aria = Materiale("Aria", "Aria");
            c.tratto = Materiale("Tratto", "Tratto");
            c.scie = Materiale("Scie", "Scie");
            c.scafi = Materiale("Scafo", "Scafo");
            c.schizzi = Materiale("Schizzi", "Schizzi");
            c.granelli = Materiale("Granelli", "Granelli");
            c.spruzzi = Materiale("Spruzzi", "Spruzzi");
            c.colonna = Materiale("Colonna", "Colonna");
            c.schegge = Materiale("Schegge", "Schegge");
            c.acido = Materiale("Acido", "Acido");
            c.fascio = Materiale("Fascio", "Fascio");
            c.fuoco = Materiale("Fuoco", "Fuoco", m => m.SetTexture("_Foglio", AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Immagini/fuoco.png")));
            c.tinte = Strati("tinta"); c.normali = Strati("normale"); c.orm = Strati("orm");
            c.personaColore = AssetDatabase.LoadAssetAtPath<Texture2DArray>("Assets/Immagini/persone_colore.png");
            c.personaRilievo = AssetDatabase.LoadAssetAtPath<Texture2DArray>("Assets/Immagini/persone_rilievo.png");
            c.effetti = Effetti();
            c.icone = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Arrg/Icone/icone.png");
            c.iconeDove = AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/Arrg/Icone/icone.json");
            c.ricerche = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Arrg/Icone/ricerche.png");
            c.ricercheDove = AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/Arrg/Icone/ricerche.json");
            var suoni = Suoni();
            c.suoniDati = AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/Suoni/suoni.json");
            Carattere();
            c.pannelli = Prendi(Fatte + "Pannelli.asset", ScriptableObject.CreateInstance<UnityEngine.UIElements.PanelSettings>);
            c.pannelli.themeStyleSheet = AssetDatabase.LoadAssetAtPath<UnityEngine.UIElements.ThemeStyleSheet>("Assets/Arrg/Gioco/Interfaccia/Tema.tss");
            c.pannelli.scaleMode = UnityEngine.UIElements.PanelScaleMode.ConstantPixelSize;
            EditorUtility.SetDirty(c.pannelli);
            EditorUtility.SetDirty(c);
            Debug.Log($"CATALOGO {c.modelli.Length} modelli, {suoni} suoni, strati {(c.tinte ? c.tinte.depth : 0)}");
        }


        /// <summary>Tutti i campioni di fila in un file solo, che il gioco legge quando serve: quanti, quanti valori in tutto, la durata di ciascuno, i nomi, e poi i valori a 16 bit.</summary>
        static int Suoni()
        {
            var file = Directory.GetFiles("Assets/Suoni", "*.wav").OrderBy(f => Path.GetFileNameWithoutExtension(f), StringComparer.Ordinal).ToArray();
            var pezzi = new List<byte[]>();
            foreach (var f in file)
            {
                var b = File.ReadAllBytes(f);
                int Intero(int dove) => BitConverter.ToInt32(b, dove);
                var k = 12;
                while (System.Text.Encoding.ASCII.GetString(b, k, 4) != "data")
                {
                    if (System.Text.Encoding.ASCII.GetString(b, k, 4) == "fmt " && (BitConverter.ToInt16(b, k + 10) != 1 || Intero(k + 12) != Arrg.Gioco.Orchestra.Ritmo || BitConverter.ToInt16(b, k + 22) != 16)) throw new Exception("manca il formato giusto (un canale, 48000, 16 bit): " + f);
                    k += 8 + Intero(k + 4);
                }
                pezzi.Add(b.Skip(k + 8).Take(Math.Min(Intero(k + 4), b.Length - k - 8) / 2 * 2).ToArray());
            }
            using var m = new MemoryStream();
            var w = new BinaryWriter(m);
            w.Write(pezzi.Count);
            w.Write(pezzi.Sum(p => p.Length / 2));
            foreach (var p in pezzi) w.Write(p.Length / 2);
            var nomi = System.Text.Encoding.UTF8.GetBytes("{\"nomi\":[" + string.Join(",", file.Select(f => "\"" + Path.GetFileNameWithoutExtension(f) + "\"")) + "]}");
            w.Write(nomi.Length);
            w.Write(nomi);
            while (m.Length % 4 != 0) w.Write((byte)0);
            foreach (var p in pezzi) w.Write(p);
            while (m.Length % 4 != 0) w.Write((byte)0);
            var dove = "Assets/Suoni/Resources/suoni.bytes";
            Directory.CreateDirectory("Assets/Suoni/Resources");
            if (!File.Exists(dove) || !File.ReadAllBytes(dove).SequenceEqual(m.ToArray())) { File.WriteAllBytes(dove, m.ToArray()); AssetDatabase.ImportAsset(dove); }
            return pezzi.Count;
        }

        /// <summary>
        /// Le lettere del gioco, disegnate una volta per tutte: Inter (licenza OFL), che arriva con Unity. Un carattere che
        /// si riempie mentre si gioca perdeva delle lettere.
        /// </summary>
        static void Carattere()
        {
            const string dove = Generati + "Carattere.asset", ultimo = Generati + "AlegreyaForte.asset";
            // Cambiando i caratteri della nebbia si rifanno anche i loro fogli.
            var fresco = File.Exists(ultimo) && File.GetLastWriteTimeUtc(ultimo) >= File.GetLastWriteTimeUtc("Assets/Arrg/Bruma/Font/AlegreyaSans-Medium.ttf");
            if (File.Exists(dove) && fresco) return;
            const string lettere = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~°·×àèéìíîòóùúÀÈÉÌÒÙ’‘“”«»–−…∞►◄▲▼\u00a0";
            FontAsset Fai(string quale, string nome, string da = null, float riga = 0)
            {
                var file = Generati + quale + ".ttf";
                File.Copy(da ?? EditorApplication.applicationContentsPath + "/Resources/Fonts/" + quale + ".ttf", file, true);
                AssetDatabase.ImportAsset(file);
                var f = FontAsset.CreateFontAsset(AssetDatabase.LoadAssetAtPath<Font>(file), 56, 6, UnityEngine.TextCore.LowLevel.GlyphRenderMode.SDFAA, 1024, 1024, AtlasPopulationMode.Dynamic, false);
                if (!f.TryAddCharacters(lettere, out var mancano)) Debug.LogWarning("Carattere: manca " + mancano);
                f.atlasPopulationMode = AtlasPopulationMode.Static;
                f.name = nome;
                if (riga > 0) { var faccia = f.faceInfo; faccia.lineHeight = faccia.pointSize * riga; f.faceInfo = faccia; }
                AssetDatabase.CreateAsset(f, Generati + nome + ".asset");
                f.atlasTexture.name = nome + "_foglio";
                f.material.name = nome + "_materiale";
                AssetDatabase.AddObjectToAsset(f.atlasTexture, f);
                AssetDatabase.AddObjectToAsset(f.material, f);
                return f;
            }
            // I caratteri delle finestre nella nebbia, con l'interlinea dello stile: Almendra e Alegreya Sans (licenza OFL).
            const string nebbia = "Assets/Arrg/Bruma/Font/";
            Fai("Almendra-Regular", "Almendra", nebbia + "Almendra-Regular.ttf", 1.06f);
            var medio = Fai("AlegreyaSans-Medium", "Alegreya", nebbia + "AlegreyaSans-Medium.ttf", 1.34f);
            medio.fontWeightTable[7].regularTypeface = Fai("AlegreyaSans-ExtraBold", "AlegreyaForte", nebbia + "AlegreyaSans-ExtraBold.ttf", 1.34f);
            EditorUtility.SetDirty(medio);
            if (File.Exists(dove)) { AssetDatabase.SaveAssets(); Foglio(); return; }
            var grosso = Fai("Inter-SemiBold", "CarattereGrosso");
            var normale = Fai("Inter-Regular", "Carattere");
            var pesi = normale.fontWeightTable;
            pesi[7].regularTypeface = grosso;
            EditorUtility.SetDirty(normale);
            AssetDatabase.SaveAssets();
            Foglio();
            // Il foglio di stile è stato letto quando i caratteri non c'erano ancora.
            static void Foglio() => AssetDatabase.ImportAsset("Assets/Arrg/Gioco/Interfaccia/Stile.uss", ImportAssetOptions.ForceUpdate);
        }

        static Texture2DArray Strati(string tipo) => AssetDatabase.LoadAssetAtPath<Texture2DArray>("Assets/Immagini/materie_" + tipo + ".png");

        static VolumeProfile Effetti()
        {
            var p = Prendi(Fatte + "Effetti.asset", ScriptableObject.CreateInstance<VolumeProfile>);
            T K<T>() where T : VolumeComponent
            {
                if (p.TryGet<T>(out var c)) return c;
                c = p.Add<T>();
                c.name = typeof(T).Name;
                AssetDatabase.AddObjectToAsset(c, p);
                return c;
            }
            var b = K<Bloom>(); b.threshold.Override(1.1f); b.intensity.Override(.45f); b.scatter.Override(.6f);
            K<Tonemapping>().mode.Override(TonemappingMode.ACES);
            var c = K<ColorAdjustments>(); c.postExposure.Override(.55f); c.saturation.Override(6);
            EditorUtility.SetDirty(p);
            return p;
        }

        // --- Due modi di disegnare: PC e telefono ---

        static void Privato(UnityEngine.Object o, params (string nome, object valore)[] campi)
        {
            var so = new SerializedObject(o);
            foreach (var (nome, valore) in campi)
            {
                var p = so.FindProperty(nome);
                if (p == null) { Debug.LogWarning("manca " + nome); continue; }
                if (valore is bool b) p.boolValue = b; else if (p.propertyType == SerializedPropertyType.Enum) p.intValue = (int)valore; else p.intValue = (int)valore;
            }
            so.ApplyModifiedPropertiesWithoutUndo();
        }

        static UniversalRenderPipelineAsset Tubo(string nome, bool pc)
        {
            var r = Prendi(Fatte + nome + "_disegno.asset", ScriptableObject.CreateInstance<UniversalRendererData>);
            r.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>("Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset");
            r.renderingMode = RenderingMode.ForwardPlus;
            // Il cielo della telecamera libera legge la profondità mentre si disegnano le cose trasparenti.
            r.copyDepthMode = CopyDepthMode.AfterOpaques;
            EditorUtility.SetDirty(r);
            var a = Prendi(Fatte + nome + ".asset", () => UniversalRenderPipelineAsset.Create(r));
            a.supportsHDR = true;
            a.msaaSampleCount = pc ? 4 : 2;
            a.renderScale = 1;
            a.shadowCascadeCount = 1;
            a.gpuResidentDrawerMode = GPUResidentDrawerMode.Disabled;
            a.useSRPBatcher = true;
            a.supportsCameraDepthTexture = false;
            a.supportsCameraOpaqueTexture = false;
            a.shadowDepthBias = .6f;
            a.shadowNormalBias = .4f;
            Privato(a, ("m_MainLightShadowmapResolution", pc ? 4096 : 2048), ("m_AdditionalLightShadowsSupported", true), ("m_AdditionalLightsShadowmapResolution", pc ? 4096 : 1024), ("m_SoftShadowsSupported", true), ("m_SoftShadowQuality", pc ? 3 : 1), ("m_HDRColorBufferPrecision", pc ? 1 : 0));
            EditorUtility.SetDirty(a);
            return a;
        }

        static void Tubi()
        {
            var pc = Tubo("PC", true);
            var tel = Tubo("Telefono", false);
            var so = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/QualitySettings.asset")[0]);
            var livelli = so.FindProperty("m_QualitySettings");
            livelli.arraySize = 2;
            for (var i = 0; i < 2; i++)
            {
                var l = livelli.GetArrayElementAtIndex(i);
                l.FindPropertyRelative("name").stringValue = i == 0 ? "PC" : "Telefono";
                l.FindPropertyRelative("customRenderPipeline").objectReferenceValue = i == 0 ? pc : tel;
                l.FindPropertyRelative("vSyncCount").intValue = 0;
                l.FindPropertyRelative("anisotropicTextures").intValue = 1;
                l.FindPropertyRelative("globalTextureMipmapLimit").intValue = 0;
            }
            var perSistema = so.FindProperty("m_PerPlatformDefaultQuality");
            for (var i = 0; i < perSistema.arraySize; i++)
            {
                var v = perSistema.GetArrayElementAtIndex(i);
                v.FindPropertyRelative("second").intValue = v.FindPropertyRelative("first").stringValue == "Android" ? 1 : 0;
            }
            so.FindProperty("m_CurrentQuality").intValue = 0;
            so.ApplyModifiedPropertiesWithoutUndo();
            GraphicsSettings.defaultRenderPipeline = pc;
        }

        /// <summary>L'icona dell'app: tre strati sul telefono, l'ultimo per chi tinge le icone di un colore solo, e una sola immagine sul computer.</summary>
        static void Icona()
        {
            Texture2D Prendi(string nome)
            {
                var dove = "Assets/Arrg/IconaApp/" + nome + ".png";
                var i = (TextureImporter)AssetImporter.GetAtPath(dove);
                if (i.textureCompression != TextureImporterCompression.Uncompressed || i.mipmapEnabled)
                {
                    (i.textureCompression, i.mipmapEnabled, i.alphaIsTransparency, i.npotScale) = (TextureImporterCompression.Uncompressed, false, true, TextureImporterNPOTScale.None);
                    i.SaveAndReimport();
                }
                return AssetDatabase.LoadAssetAtPath<Texture2D>(dove);
            }
            PlayerSettings.SetIcons(NamedBuildTarget.Unknown, new[] { Prendi("icona") }, IconKind.Any);
#if UNITY_ANDROID
            void Metti(PlatformIconKind tipo, params Texture2D[] strati)
            {
                var icone = PlayerSettings.GetPlatformIcons(NamedBuildTarget.Android, tipo);
                foreach (var i in icone) i.SetTextures(strati);
                PlayerSettings.SetPlatformIcons(NamedBuildTarget.Android, tipo, icone);
            }
            Metti(UnityEditor.Android.AndroidPlatformIconKind.Adaptive, Prendi("sfondo"), Prendi("primo-piano"), Prendi("una-tinta"));
#endif
        }

        static void Impostazioni()
        {
            PlayerSettings.productName = secondaApp ? "Arrg prova" : "Arrg";
            PlayerSettings.companyName = "Arrg";
            Icona();
            // Il numero sale da solo a ogni versione per il telefono: Android e il gioco dicono sempre lo stesso.
            var numero = Numero();
            PlayerSettings.bundleVersion = $"0.2.{numero}";
            PlayerSettings.Android.bundleVersionCode = 200 + numero;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.enableFrameTimingStats = true;
            PlayerSettings.SplashScreen.showUnityLogo = false;
            // La schermata di caricamento è la nostra: quella del motore la ritarderebbe.
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.SplashScreen.backgroundColor = new Color32(0x0c, 0x27, 0x33, 255);
            PlayerSettings.runInBackground = true;
            PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
            PlayerSettings.resizableWindow = true;
            // Alt+Invio lo gestisce il gioco, che ricorda la scelta.
            PlayerSettings.allowFullscreenSwitch = false;
            PlayerSettings.SetGraphicsAPIs(BuildTarget.StandaloneWindows64, new[] { GraphicsDeviceType.Direct3D12 });
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.Vulkan });
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, secondaApp ? "it.arrg.prova" : "it.arrg.gioco");
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.Android.optimizedFramePacing = false;
            var so = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset")[0]);
            var ingresso = so.FindProperty("activeInputHandler");
            if (ingresso != null) ingresso.intValue = 1;
            so.ApplyModifiedPropertiesWithoutUndo();
        }

        const string FileNumero = "versione.txt";
        static int Numero() => File.Exists(FileNumero) ? int.Parse(File.ReadAllText(FileNumero)) : 0;
        static void Compila(BuildTarget per, string dove, BuildOptions altro = BuildOptions.None)
        {
            if (per == BuildTarget.Android) { File.WriteAllText(FileNumero, (Numero() + 1).ToString()); Impostazioni(); }
            File.WriteAllText("Assets/Generati/Resources/compilazione.txt", DateTime.Now.ToString("d MMMM, HH:mm", new System.Globalization.CultureInfo("it-IT")));
            AssetDatabase.Refresh();
            Directory.CreateDirectory(Path.GetDirectoryName(dove));
            var r = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { Scena }, locationPathName = dove, target = per, options = BuildOptions.CompressWithLz4 | altro });
            Debug.Log($"COMPILATO {PlayerSettings.bundleVersion} {r.summary.result} {r.summary.totalSize / 1048576} MB {r.summary.totalTime}");
            if (Application.isBatchMode && r.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded) EditorApplication.Exit(3);
        }
        /// <summary>Scrive le piante dei modelli per le prove delle regole, che girano senza Unity.</summary>
        public static void Impronte()
        {
            var righe = AssetDatabase.FindAssets("t:Modello", new[] { "Assets/Modelli" }).Select(AssetDatabase.GUIDToAssetPath).Select(AssetDatabase.LoadAssetAtPath<Arrg.Gioco.Modello>).Where(m => m && m.impronta.Length > 0)
                .Select(m => m.nome + " " + string.Join(" ", m.impronta.Select(v => FormattableString.Invariant($"{v.x} {v.y}"))));
            File.WriteAllLines("Prove/impronte.txt", righe);
            File.WriteAllLines("Prove/sagome.txt", AssetDatabase.FindAssets("t:Modello", new[] { "Assets/Modelli" }).Select(AssetDatabase.GUIDToAssetPath).Select(AssetDatabase.LoadAssetAtPath<Arrg.Gioco.Modello>).Where(m => m && m.sagoma.Length > 0)
                .Select(m => $"{m.nome} {m.sx} {m.sz} {m.sw} {m.sh} {Convert.ToBase64String(m.sagoma)}"));
            Debug.Log("PREPARATO impronte");
        }
        [MenuItem("Arrg/Compila per PC")] public static void PC() { Prepara(); Compila(BuildTarget.StandaloneWindows64, "Build/PC/Arrg.exe"); }
        /// <summary>Il gioco per PC con il sistema grafico del telefono, per cercare sul PC i difetti che si vedono solo lì.</summary>
        /// <summary>In una cartella a parte, per provare mentre qualcuno usa la copia buona.</summary>
        public static void Bozza() { Prepara(); Compila(BuildTarget.StandaloneWindows64, "Build/Bozza/Arrg.exe"); }
        [MenuItem("Arrg/Compila per PC con Vulkan")] public static void Vulkan()
        {
            Prepara();
            PlayerSettings.SetGraphicsAPIs(BuildTarget.StandaloneWindows64, new[] { GraphicsDeviceType.Vulkan });
            try { Compila(BuildTarget.StandaloneWindows64, "Build/Vulkan/Arrg.exe"); }
            finally { PlayerSettings.SetGraphicsAPIs(BuildTarget.StandaloneWindows64, new[] { GraphicsDeviceType.Direct3D12 }); AssetDatabase.SaveAssets(); }
        }
        /// <summary>Il gioco da misurare: Prova.exe -profiler-enable -profiler-log-file x.raw. Poi Profilo() dice dove va il tempo dei primi fotogrammi.</summary>
        public static void Misura() { Prepara(); Compila(BuildTarget.StandaloneWindows64, "Build/Misura/Arrg.exe", BuildOptions.Development | BuildOptions.EnableDeepProfilingSupport); }
        /// <summary>Legge Logs/avvio.raw e scrive in Logs/profilo.txt le voci più lunghe dei primi fotogrammi.</summary>
        public static void Profilo()
        {
            UnityEditorInternal.ProfilerDriver.LoadProfile(Path.GetFullPath("Logs/avvio.raw"), false);
            var righe = new System.Text.StringBuilder();
            int da = UnityEditorInternal.ProfilerDriver.firstFrameIndex, a = UnityEditorInternal.ProfilerDriver.lastFrameIndex;
            Debug.Log($"PREPARATO da {da} a {a}");
            for (var f = Math.Max(0, da); f <= Math.Min(a, da + 40); f++)
                for (var filo = 0; filo < 3; filo++)
                    using (var v = UnityEditorInternal.ProfilerDriver.GetHierarchyFrameDataView(f, filo, UnityEditor.Profiling.HierarchyFrameDataView.ViewModes.MergeSamplesWithTheSameName, UnityEditor.Profiling.HierarchyFrameDataView.columnTotalTime, false))
                    {
                        if (v == null || !v.valid) break;
                        void Giu(int id, int livello)
                        {
                            var ms = v.GetItemColumnDataAsFloat(id, UnityEditor.Profiling.HierarchyFrameDataView.columnTotalTime);
                            if (ms < 25) return;
                            righe.Append(' ', livello).Append($"{ms:0} ms (suoi {v.GetItemColumnDataAsFloat(id, UnityEditor.Profiling.HierarchyFrameDataView.columnSelfTime):0}) x{v.GetItemColumnData(id, UnityEditor.Profiling.HierarchyFrameDataView.columnCalls)} {v.GetItemName(id)}\n");
                            var figli = new List<int>();
                            v.GetItemChildren(id, figli);
                            foreach (var x in figli) Giu(x, livello + 1);
                        }
                        if (v.frameTimeMs > 25) { righe.Append($"--- fotogramma {f} filo {v.threadName}: {v.frameTimeMs:0} ms\n"); Giu(v.GetRootItemID(), 0); }
                    }
            File.WriteAllText("Logs/profilo.txt", righe.ToString());
            Debug.Log("PREPARATO profilo");
        }
        /// <summary>Lo stesso gioco come seconda app, "Arrg prova": si misura sul telefono senza toccare quello installato né la sua partita.</summary>
        [MenuItem("Arrg/Compila la prova per Android")] public static void Prova()
        {
            Prepara();
            var numero = File.ReadAllText(FileNumero);
            try
            {
                File.WriteAllText(FileNumero, (int.Parse(numero) - 1).ToString());
                secondaApp = true;
                Compila(BuildTarget.Android, "Build/Prova.apk");
            }
            finally { secondaApp = false; File.WriteAllText(FileNumero, numero); Impostazioni(); AssetDatabase.SaveAssets(); }
        }
        static bool secondaApp;
        [MenuItem("Arrg/Compila per Android")] public static void Android() { Prepara(); Compila(BuildTarget.Android, "Build/Arrg.apk"); }
    }

    /// <summary>Come entrano le immagini: i fogli delle materie diventano 35 strati, compressi come vuole ogni scheda.</summary>
    sealed class Immagini : AssetPostprocessor
    {
        /// <summary>Le figure del caricamento si vedono alla loro misura e si devono leggere in un attimo: niente copie più piccole, e compresse.</summary>
        static void Caricamento(TextureImporter t)
        {
            var percorso = t.assetPath.Contains("percorso");
            (t.mipmapEnabled, t.npotScale, t.wrapMode, t.sRGBTexture, t.alphaIsTransparency) = (false, TextureImporterNPOTScale.None, TextureWrapMode.Clamp, !percorso, !percorso);
            foreach (var (dove, come) in new[] { ("Standalone", percorso ? TextureImporterFormat.R8 : TextureImporterFormat.BC7), ("Android", percorso ? TextureImporterFormat.R8 : TextureImporterFormat.ASTC_5x5) })
                t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = dove, overridden = true, maxTextureSize = 4096, format = come });
        }

        void OnPreprocessTexture()
        {
            if (assetPath.Contains("/Arrg/Bruma/"))
            {
                // Sfumature larghe e scure: compresse farebbero vedere i quadretti.
                var b = (TextureImporter)assetImporter;
                (b.mipmapEnabled, b.npotScale, b.textureCompression, b.alphaIsTransparency) = (false, TextureImporterNPOTScale.None, TextureImporterCompression.Uncompressed, true);
                (b.wrapModeU, b.wrapModeV) = (assetPath.Contains("orlo") || assetPath.Contains("nuvole") ? TextureWrapMode.Repeat : TextureWrapMode.Clamp, assetPath.Contains("nuvole") ? TextureWrapMode.Repeat : TextureWrapMode.Clamp);
                return;
            }
            if (assetPath.Contains("/Arrg/Pergamena/"))
            {
                // Il foglio e i pulsanti dei menu: la carta si ripete senza giunte, il resto è minuscolo e resta intero.
                var g = (TextureImporter)assetImporter;
                bool carta = assetPath.Contains("carta."), ripete = carta || assetPath.Contains("tratto");
                (g.mipmapEnabled, g.npotScale, g.textureCompression, g.alphaIsTransparency, g.wrapMode) = (false, TextureImporterNPOTScale.None, TextureImporterCompression.Uncompressed, !carta, ripete ? TextureWrapMode.Repeat : TextureWrapMode.Clamp);
                if (carta)
                    foreach (var (dove, come) in new[] { ("Standalone", TextureImporterFormat.BC7), ("Android", TextureImporterFormat.ASTC_4x4) })
                        g.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = dove, overridden = true, maxTextureSize = 1024, format = come });
                return;
            }
            if (assetPath.Contains("/Ritratti/"))
            {
                var r = (TextureImporter)assetImporter;
                (r.mipmapEnabled, r.npotScale, r.textureCompression, r.alphaIsTransparency, r.maxTextureSize, r.wrapMode) = (false, TextureImporterNPOTScale.None, TextureImporterCompression.CompressedHQ, true, 4096, TextureWrapMode.Clamp);
                return;
            }
            if (assetPath.Contains("/Caricamento/")) { Caricamento((TextureImporter)assetImporter); return; }
            if (!assetPath.StartsWith("Assets/Immagini/")) return;
            var t = (TextureImporter)assetImporter;
            var nome = Path.GetFileNameWithoutExtension(assetPath);
            bool persona = nome.StartsWith("persone_"), rilievo = nome.EndsWith("_normale") || nome == "persone_rilievo";
            if (rilievo) t.textureType = TextureImporterType.NormalMap;
            else if (nome.EndsWith("_orm")) t.sRGBTexture = false;
            t.mipmapEnabled = true;
            t.anisoLevel = 4;
            t.maxTextureSize = persona ? 8192 : 4096;
            // Le immagini di un mostro solo: 2048 sul PC, 1024 sui telefoni.
            var cotta = assetPath.Contains("/cotte/");
            if (persona || nome.StartsWith("materie_"))
            {
                var s = new TextureImporterSettings();
                t.ReadTextureSettings(s);
                s.textureShape = TextureImporterShape.Texture2DArray;
                s.flipbookColumns = 5;
                s.flipbookRows = 7;
                t.SetTextureSettings(s);
                t.wrapMode = TextureWrapMode.Repeat;
                t.npotScale = TextureImporterNPOTScale.None;
            }
            t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Standalone", overridden = true, maxTextureSize = persona ? 8192 : 4096, format = rilievo ? TextureImporterFormat.BC5 : TextureImporterFormat.BC7 });
            t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Android", overridden = true, maxTextureSize = persona ? 8192 : cotta ? 1024 : 4096, format = nome.EndsWith("_orm") || persona && rilievo ? TextureImporterFormat.ASTC_8x8 : TextureImporterFormat.ASTC_6x6 });
        }
    }
}
