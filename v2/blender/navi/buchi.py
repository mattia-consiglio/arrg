"""Cerca i buchi da cui, guardando dentro la nave, si vedrebbe il mare.  blender -b --python buchi.py -- cartella_dei_glb|leggera|dettagliata categoria:livello …

Da ogni punto dell'apertura, fra un capo di banda e l'altro, partono raggi verso il basso e di sbieco, come li vede chi guarda da sopra o con la nave inclinata.
Ognuno deve finire sul lato buono di una tavola: se non tocca niente, o tocca solo il rovescio (che il gioco non disegna), lì c'è un buco."""
import json, os, struct, sys; QUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [QUI, os.path.join(QUI, '..', 'comune')]
import numpy as np, nave
from nave import PIANO
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; TIPI = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}

def livelli(f):
    """I triangoli di ogni livello di dettaglio di un .glb."""
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; h = json.loads(d[20:20 + n]); B = d[28 + n:]
    def leggi(i):
        q = h['accessors'][i]; v = h['bufferViews'][q['bufferView']]; k = 3 if q['type'] == 'VEC3' else 1; t = np.dtype(TIPI[q['componentType']]); p = v.get('byteOffset', 0) + q.get('byteOffset', 0); passo = v.get('byteStride', t.itemsize * k) // t.itemsize
        return np.frombuffer(B, t, (q['count'] - 1) * passo + k, p)[np.arange(q['count'])[:, None] * passo + np.arange(k)]
    for o in h['nodes']:
        if 'mesh' not in o: continue
        P, T, m = [], [], 0
        for p in h['meshes'][o['mesh']]['primitives']:
            if h['materials'][p['material']].get('alphaMode') == 'MASK': continue
            v = leggi(p['attributes']['POSITION']); P.append(v); T.append(leggi(p['indices']).reshape(-1, 3) + m); m += len(v)
        yield o['name'], np.concatenate(P), np.concatenate(T)

def cerca(n, P, T, passo=.05):
    b = BVHTree.FromPolygons(P.tolist(), T.tolist()); X = P[T]; N = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); fuori = []; tanti = 0
    D = [(0, -1, 0)] + [(np.sin(r) * np.sin(i), -np.cos(i), np.cos(r) * np.sin(i)) for i in np.radians([20, 40, 55]) for r in np.radians(np.arange(0, 360, 45))]
    def dentro(o):
        """Il punto è dentro un sacco o una cassa: non è un posto da cui si guarda."""
        i = b.ray_cast(o, Vector((.02, 1, .03)))[2]; return i is not None and N[i][1] > 0
    def scavalca(o, d):
        """Dal gradino di un castello lo sguardo può passare sopra la sponda più bassa: quello è il mare di fuori."""
        P = np.array(o) + np.array(d) * np.arange(.01, 6, .01)[:, None]; t = np.clip((P[:, 2] - .1) / n.L + .5, 0, 1); alto = n.ponte_a(t) + n.rail
        via = (np.abs(P[:, 0]) > n.largo(t, alto)) | (np.abs(P[:, 2]) > n.L * .5 + .6); return via.any() and P[via.argmax(), 1] > min(alto[via.argmax()], *n.ponte_a(np.clip(t[via.argmax()] + V_, 0, 1)) + n.rail) - .1
    V_ = np.array([-.012, .012])
    for t in np.r_[np.arange(.012 if n.liv == 1 else .004, .96, passo / n.L), np.arange(.96, .9995, .012 / n.L), *[q + np.arange(-.012, .0121, .0022) for q in n.passi]]:
        if any(abs(t - q) < .0015 for q in n.passi) or any(q - (float(n.slancio(q, n.ponte + 3 * PIANO)) + .02) / n.L < t < q for q in n.passi if q > .5): continue  # sotto il castello di prua non si guarda
        y = float(n.ponte_a(t)) + n.rail; w = float(n.largo(t, y)) - .13
        for x in np.linspace(-w, w, max(3, int(2 * w / passo) | 1)) if w > .01 else [0.]:
            o = Vector((x, y - .02, float(n.z(t) + n.slancio(t, y))))
            for d in D:
                tanti += 1; p = o.copy(); rovescio = False; d = Vector(d); primo = None
                while True:
                    c, _, i, _ = b.ray_cast(p, d)
                    if c is None and scavalca(o, d): break
                    if c is None: fuori.append((t, x, rovescio, tuple(round(v, 2) for v in d), primo)); break
                    if N[i] @ np.array(d) < 0 or any(N[h[2]] @ np.array(d) < 0 for h in b.find_nearest_range(c, 2e-4)): break  # il lato buono, anche di una tavola a due facce
                    if not rovescio and dentro(o): break
                    rovescio = True; primo = primo or tuple(round(v, 2) for v in c); p = c + d * 1e-4
    for q in [q for q in n.passi if q < .5]:  # il filo fra la parete di un castello di poppa e il ponte che le sta sopra, guardato dal ponte di sotto
        su = float(n.ponte_a(q - .004)); giu = float(n.ponte_a(q + .004)); Z = float(n.z(q)); w = float(n.largo(q, su)) - .06
        for x in np.linspace(-w, w, 61):
            for y in [*np.linspace(giu + .02, su, 14), *np.linspace(su, su + .045 * (1 - (x / n.B) ** 2), 5)]:
                for e in (-.5, 0, .5):
                    o = Vector((np.clip(x + e, -w, w), giu + n.rail + .35, Z + 1.)); d = Vector((x, y, Z)) - o; L_ = d.length; tanti += 1
                    if b.ray_cast(o, d.normalized(), L_ + .12)[0] is None: fuori.append((q, x, False, ('parete', round(y - giu, 2)), None))
    return fuori, tanti
tutto = 0
for q in a[1:]:
    c, l = q.split(':'); n = nave.Nave(c, int(l), 'player', a[0] == 'dettagliata')
    if a[0] == 'dettagliata': k = n.c.insieme(lambda dove, kind: dove not in ('vele', 'luci')); L = [(q, k['P'], k['T'])]
    elif a[0] == 'leggera': k = n.c.insieme(lambda dove, kind: dove not in ('vele', 'luci')); L = [(q, k['P'], k['T'])]
    else: L = list(livelli(os.path.join(a[0], f'{c}{l}.glb')))
    for nome, P, T in L:
        f, m = cerca(n, P, T); tutto += len(f); t = np.array([v[0] for v in f]) if f else np.zeros(0); vuoti = sum(not v[2] for v in f)
        print(f'{nome:16s} raggi {m:6d} persi {len(f):5d} (niente {vuoti}, rovescio {len(f) - vuoti})', 'per tratto', {f'{i / 10:.1f}': int(((t >= i / 10) & (t < (i + 1) / 10)).sum()) for i in range(10) if ((t >= i / 10) & (t < (i + 1) / 10)).any()}, flush=True)
        if os.environ.get('PUNTI'): [print('  t %.3f x %.2f' % v[:2], *v[3:]) for v in f[::max(1, len(f) // int(os.environ['PUNTI']))]]
print('totale', tutto)
