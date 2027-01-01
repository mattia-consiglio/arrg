// Da mettere in una cartella Editor del progetto Unity. Serve il pacchetto "2D Sprite".
// Uso: icone.png e icone.json nella stessa cartella sotto Assets, poi menu Arrg > Taglia le icone.
// Rifarlo dopo un aggiornamento non rompe i riferimenti: ogni icona conserva il suo identificativo, legato al nome.
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.U2D.Sprites;
using UnityEngine;

public static class IconeArrg
{
    [Serializable] class Atlas { public int width; public int height; public Entry[] icons; }
    [Serializable] class Entry { public string name; public int x; public int yBottom; public int w; public int h; }

    [MenuItem("Arrg/Taglia le icone")]
    static void Slice()
    {
        var json = AssetDatabase.FindAssets("icone t:TextAsset").Select(AssetDatabase.GUIDToAssetPath)
            .FirstOrDefault(p => Path.GetFileName(p) == "icone.json");
        if (json == null) { Debug.LogError("icone.json non trovato sotto Assets"); return; }
        var atlas = JsonUtility.FromJson<Atlas>(File.ReadAllText(json));
        var importer = AssetImporter.GetAtPath(Path.ChangeExtension(json, ".png")) as TextureImporter;
        if (importer == null) { Debug.LogError("icone.png non trovato accanto a " + json); return; }

        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Multiple;
        importer.sRGBTexture = true;
        importer.alphaIsTransparency = true;
        importer.mipmapEnabled = true; // Si disegnano anche a 14 punti: senza, sfarfallano.
        importer.filterMode = FilterMode.Trilinear;
        importer.wrapMode = TextureWrapMode.Clamp;
        importer.maxTextureSize = atlas.width;
        importer.textureCompression = TextureImporterCompression.CompressedHQ;

        var factories = new SpriteDataProviderFactories();
        factories.Init();
        var data = factories.GetSpriteEditorDataProviderFromObject(importer);
        data.InitSpriteEditorDataProvider();
        var known = data.GetSpriteRects().GroupBy(r => r.name).ToDictionary(g => g.Key, g => g.First().spriteID);
        var rects = atlas.icons.Select(i => new SpriteRect
        {
            name = i.name,
            spriteID = known.TryGetValue(i.name, out var id) ? id : GUID.Generate(),
            rect = new Rect(i.x, i.yBottom, i.w, i.h),
            alignment = SpriteAlignment.Center,
            pivot = new Vector2(0.5f, 0.5f),
        }).ToArray();
        data.SetSpriteRects(rects);
        var names = data.GetDataProvider<ISpriteNameFileIdDataProvider>();
        if (names != null) names.SetNameFileIdPairs(rects.Select(r => new SpriteNameFileIdPair(r.name, r.spriteID)));
        data.Apply();
        importer.SaveAndReimport();
        Debug.Log(rects.Length + " icone tagliate");
    }
}
