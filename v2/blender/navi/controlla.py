"""Cerca le cime che attraversano una vela o lo scafo.  blender -b --python controlla.py -- categoria:livello …"""
import sys, os; QUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [QUI, os.path.join(QUI, '..', 'comune')]
import numpy as np, nave
from collections import Counter
from mathutils import Vector
from mathutils.bvhtree import BVHTree
tutto = 0
for q in sys.argv[sys.argv.index('--') + 1:]:
    c, l = q.split(':'); n = nave.Nave(c, int(l), 'player', False); f = {}
    for k, P in n.vele.items():
        i = np.arange(P.shape[0] * P.shape[1]).reshape(P.shape[:2]); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); f[k] = BVHTree.FromPolygons(P.reshape(-1, 3).tolist(), F.tolist())
    guai = Counter()
    for a, b, cala, riga in n.funi:
        t = np.linspace(0, 1, 9)[:, None]; P = a + (b - a) * t; P[:, 1] -= (cala * 4 * t * (1 - t))[:, 0]; L = np.linalg.norm(b - a)
        for k, tr in f.items():
            for p, r in zip(P[:-1], P[1:]):
                d = r - p; h = tr.ray_cast(Vector(p), Vector(d), float(np.linalg.norm(d)))
                if h[0] is not None and min((h[0] - Vector(a)).length, (h[0] - Vector(b)).length) > .09: guai[(riga, k)] += 1
    print(q, 'cime', len(n.funi), 'attraversano:', sorted(guai.items())); tutto += sum(guai.values())
print('totale', tutto)
