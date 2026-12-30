using UnityEditor;
using UnityEngine;

namespace Arrg.Officina
{
    /// <summary>Le musiche restano compresse in memoria, gli effetti sono pronti a partire subito.</summary>
    public sealed class SuoniImporter : AssetPostprocessor
    {
        void OnPreprocessAudio()
        {
            if (!assetPath.StartsWith("Assets/Suoni/")) return;
            var a = (AudioImporter)assetImporter;
            var nome = System.IO.Path.GetFileName(assetPath);
            var musica = nome.StartsWith("calma") || nome.StartsWith("battaglia");
            a.forceToMono = false;
            a.loadInBackground = false;
            var s = a.defaultSampleSettings;
            s.loadType = musica ? AudioClipLoadType.CompressedInMemory : AudioClipLoadType.DecompressOnLoad;
            s.compressionFormat = musica ? AudioCompressionFormat.Vorbis : AudioCompressionFormat.ADPCM;
            s.quality = .6f;
            s.preloadAudioData = true;
            a.defaultSampleSettings = s;
        }
    }
}
