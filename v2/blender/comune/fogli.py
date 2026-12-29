"""Dal fuoco simulato alle fiamme leggere del gioco: ogni fuoco diventa trentadue figurine che ripartono senza stacco.  blender -b --python fogli.py -- cartella [solo=braciere]

Con FUOCO si dice dove sono i volumi di fuoco.py. Scrive un quadretto per fotogramma; `python fogli.py unisci cartella uscita.webp` li mette in fila."""
import os, sys
N, SFUMA, LATO, COLONNE = 32, 8, 128, 8
# quanto campo si vede, in larghezza e in altezza: gli stessi numeri stanno in v2/src/render/fireSheet.ts
VISTA = dict(braciere=1.30, incendio=2.70)
def scatta(cart, solo=None):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import bpy, scena, fuoco; os.makedirs(cart, exist_ok=True)
    for tipo, campo in VISTA.items():
        if solo and tipo != solo: continue
        scena.vuota(); sc = scena.scheda(24, LATO, LATO); sc.cycles.use_adaptive_sampling = False; sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; w = bpy.data.worlds.new('Buio'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0; o = fuoco.metti((0, 0, 0), fuoco.TIPI[tipo]['base'][0], 1., 0, tipo, 0, True, forza=.55 if tipo == 'braciere' else .62); o.data.materials[0].node_tree.nodes['Principled Volume'].inputs['Density'].links and [o.data.materials[0].node_tree.links.remove(l) for l in o.data.materials[0].node_tree.nodes['Principled Volume'].inputs['Density'].links]; o.data.materials[0].node_tree.nodes['Principled Volume'].inputs['Density'].default_value = 0
        cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = campo; cam.location = (0, -8, campo / 2 - .06); cam.rotation_euler = (1.5707963, 0, 0)
        for i in range(N + SFUMA): o.data.filepath = fuoco.quadro(tipo, i * 2); sc.render.filepath = os.path.abspath(os.path.join(cart, f'{tipo}_{i:02d}.png')); bpy.ops.render.render(write_still=True)
        print('fatto', tipo, flush=True)
def unisci(cart, uscita):
    import numpy as np
    from PIL import Image
    foglio = np.zeros((LATO * N // COLONNE * len(VISTA), LATO * COLONNE, 3), np.uint8)
    for t, tipo in enumerate(VISTA):
        q = [(np.asarray(Image.open(os.path.join(cart, f'{tipo}_{i:02d}.png')).convert('RGB'), float) / 255) ** 2.2 for i in range(N + SFUMA)]
        bordo = np.clip(np.minimum.reduce(np.meshgrid(np.r_[np.arange(LATO // 2), np.arange(LATO // 2)[::-1]], np.r_[np.arange(LATO // 2), np.full(LATO // 2, 9)])) / 6, 0, 1)[..., None]
        for i in range(N):
            a = q[i] if i >= SFUMA else q[i] * (i / SFUMA) + q[N + i] * (1 - i / SFUMA); y, x = (t * N // COLONNE + i // COLONNE) * LATO, i % COLONNE * LATO; foglio[y:y + LATO, x:x + LATO] = np.round((a * bordo) ** (1 / 2.2) * 255)
    Image.fromarray(foglio).save(uscita, quality=82, method=6); print(uscita, os.path.getsize(uscita) // 1024, 'KB')
if __name__ == '__main__':
    if 'unisci' in sys.argv: unisci(*sys.argv[2:4])
    else: a = sys.argv[sys.argv.index('--') + 1:]; scatta(a[0], next((q[5:] for q in a if q.startswith('solo=')), None))
