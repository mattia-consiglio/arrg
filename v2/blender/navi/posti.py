"""Dove stanno le persone a bordo, a misura vera.  blender -b --python posti.py -- posti.json categoria:livello …
Il timoniere (con la sua ruota), i cannonieri e la vedetta vengono provati sulla nave leggera in tutte le loro pose: un posto è buono se nulla di loro
arriva a meno di 8 cm da legno, vele e cime, e se sotto i piedi il ponte è piano. Dove non ci stanno, il posto non c'è.
Giro in radianti attorno a Y: zero guarda verso prua (+Z), pi/2 verso +X."""
import json, math, os, struct, sys; QUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [QUI, os.path.join(QUI, '..', 'comune')]
import numpy as np, nave
from mathutils.bvhtree import BVHTree
GENTE = os.path.join(QUI, '..', '..', 'src', 'render', 'people'); LIBERO, CELLA = .08, .10

def persona(nome):
    """Le celle che una persona tocca in tutto il suo giro, e dove poggia a terra."""
    d = open(os.path.join(GENTE, nome, 'passo.bin'), 'rb').read(); n = struct.unpack('<I', d[:4])[0]; h = json.loads(d[4:4 + n]); at = 4 + n + h['vertici'] * 6 + h['indici'] * 2; m, k = h['pose'], h['punti']
    lo, hi = np.array(h['lo']), np.array(h['hi']); P = (lo + np.frombuffer(d, '<u2', m * k * 3, at).reshape(-1, 3) / 65535 * (hi - lo))
    q = np.round(P / CELLA).astype(int); _, i = np.unique(q, axis=0, return_index=True); C = P[i]; giu = C[C[:, 1] < .12]; return C[C[:, 1] > .2], giu[np.unique(np.round(giu[:, [0, 2]] / .08).astype(int), axis=0, return_index=True)[1]]

class Bordo(nave.Nave):
    def coffa(s, p, r, r0, tr): s.coffe = getattr(s, 'coffe', []) + [(np.array(p, float), r, r0)]; super().coffa(p, r, r0, tr)

def gira(P, a): c, q = math.cos(a), math.sin(a); return np.stack([P[:, 0] * c + P[:, 2] * q, P[:, 1], -P[:, 0] * q + P[:, 2] * c], 1)
class Prova:
    def __init__(s, n): d = n.c.insieme(lambda dove, k: dove not in ('ruota', 'luci')); s.b = BVHTree.FromPolygons(d['P'].tolist(), d['T'].tolist()); s.presi = []
    def sotto(s, x, y, z): h = s.b.ray_cast((x, y, z), (0, -1, 0), 1.2)[0]; return None if h is None else h[1]
    def sta(s, gente, x, z, y0, a, gradino=.07):
        """L'altezza dei piedi se ci sta, altrimenti None."""
        corpo, piedi = gente; F = gira(piedi, a) + [x, 0, z]; Y = [s.sotto(p[0], y0 + .3, p[2]) for p in F]
        if any(y is None for y in Y) or max(Y) - min(Y) > gradino: return None
        y = float(np.median(Y)); C = gira(corpo, a) + [x, y, z]
        if any(np.linalg.norm(C[:, None, [0, 2]] - q[None, :, [0, 2]], axis=2).min() < .12 for q in s.presi): return None
        return None if any(s.b.find_nearest(tuple(p), LIBERO)[0] is not None for p in C) else y
    def prendi(s, gente, x, y, z, a): s.presi.append(gira(gente[0], a) + [x, y, z])

def fai(cat, liv, G):
    n = Bordo(cat, liv, 'player', False); p = Prova(n); out = dict(cannoni=[[round(float(b[k]), 3) for k in 'xyz'] for b in n.bocche if b['side']])
    if any(b['side'] == 0 for b in n.bocche): out['mortai'] = [[round(float(b[k]), 3) for k in 'xyz'] for b in n.bocche if not b['side']]
    r = n.c.insieme(lambda dove, k: dove == 'ruota')['P']
    if len(r): out['ruota'] = [(r.min(0) - .004).round(4).tolist(), (r.max(0) + .004).round(4).tolist()]
    piano = lambda t: float(n.ponte_a(t)) if liv > 1 else n.ponte * .45
    # il timoniere: dove la nave aveva la sua ruota piccola, o il più vicino possibile; sulle navi senza ruota, il più a poppa possibile
    vecchia = (r[:, 2].min() + r[:, 2].max()) / 2 - .475 if len(r) else -9; prove = []
    for x in (0, .1, -.1, .2, -.2, .35, -.35):
        for t in np.arange(.02, .62, .06 / n.L): z = float(n.z(t)); prove.append((abs(z - vecchia) + 40 * abs(x), x, z, t))
    for _, x, z, t in sorted(prove):
        y = p.sta(G['timoniere'], x, z, piano(t), 0)
        if y is not None: out['timone'] = [x, round(y, 3), round(z, 3)]; p.prendi(G['timoniere'], x, y, z, 0); break
    # i cannonieri: dietro la murata, accanto ai pezzi, a turno sui due lati e lontani tra loro
    posti = []; quanti = 2 if liv < 4 else 4 if liv < 7 else 6; B = sorted([b for b in n.bocche if b['side']], key=lambda b: abs(b['z'])); fatti = []
    for giro in range(quanti):
        l = 1 if giro % 2 == 0 else -1; trovato = None
        for b in sorted([b for b in B if b['side'] == l], key=lambda b: -min([abs(b['z'] - q[2]) for q in posti if q[0] * l > 0] or [9 - abs(b['z'])])):
            for dz in (0, -.2, .2, -.4, .4, -.6, .6):
                z = b['z'] + dz; t = z / n.L + .5
                for dentro in np.arange(.34, .95, .08):
                    x = l * (float(n.largo(t, piano(t))) - dentro)
                    if x * l < .2: break
                    for da in (0, .35, -.35, .7, -.7):
                        a = l * math.pi / 2 + da; y = p.sta(G['cannoniere'], x, z, piano(t), a)
                        if y is not None and all(math.hypot(x - q[0], z - q[2]) > .9 for q in posti): trovato = [round(x, 3), round(y, 3), round(z, 3), round(a, 3)]; break
                    if trovato: break
                if trovato: break
            if trovato: break
        if trovato: posti.append(trovato); p.prendi(G['cannoniere'], trovato[0], trovato[1], trovato[2], trovato[3])
    if posti: out['cannonieri'] = posti
    for q, r, r0 in getattr(n, 'coffe', []):
        for a in np.arange(0, 2 * math.pi, math.pi / 12):
            for d in np.arange(0, r, .04):
                for g in np.arange(0, 2 * math.pi, math.pi / 6):
                    x, z = q[0] + math.sin(a) * d, q[2] + math.cos(a) * d; y = p.sta(G['vedetta'], x, z, q[1], g)
                    if y is not None: out.setdefault('vedetta', [round(float(v), 3) for v in (x, y, z, g)])
                    if 'vedetta' in out or d == 0 and False: break
                if 'vedetta' in out: break
            if 'vedetta' in out: break
    print(cat, liv, {k: len(v) if k in ('cannoni', 'cannonieri') else v for k, v in out.items()}, flush=True); return out
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; G = {k: persona(k) for k in ('timoniere', 'cannoniere', 'vedetta')}; D = json.load(open(a[0], encoding='utf8')) if os.path.exists(a[0]) else {}
    for q in a[1:]: c, l = q.split(':'); D[f'navi/{c}{l}'] = fai(c, int(l), G)
    json.dump(dict(sorted(D.items())), open(a[0], 'w', encoding='utf8'), indent=1); open(a[0], 'a').write('\n')
