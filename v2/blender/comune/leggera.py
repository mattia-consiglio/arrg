"""Da un Cantiere al file che legge il gioco (v2/src/render/fine.ts): punti compatti, e l'ombra dei posti chiusi già dentro il colore."""
import json, math, os, struct
import numpy as np

def ombre(P, N, T, raggi=40, lontano=1.4, scuro=.0, sotto=None, seme=2):
    """Quanto cielo vede ogni punto, da 0 a 1. `sotto` è l'altezza di un pavimento che chiude da sotto."""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    tr = BVHTree.FromPolygons([Vector(p) for p in P.tolist()], T.tolist(), all_triangles=True); r = np.random.RandomState(seme)
    # gli stessi punti con la stessa normale si contano una volta sola
    key = np.round(np.c_[P * 400, N * 8]).astype(int); _, primo, chi = np.unique(key, axis=0, return_index=True, return_inverse=True); chi = chi.ravel()
    i = np.arange(raggi) + .5; z = np.sqrt(1 - i / raggi); a = i * 2.399963; D = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1); ris = np.zeros(len(primo)); cast = tr.ray_cast
    for q, k in enumerate(primo.tolist()):
        n = N[k]; t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-12; b = np.cross(n, t); W = D @ np.stack([t, b, n]); o = Vector(P[k] + n * .012); s = 0.
        for d in W.tolist():
            h = cast(o, Vector(d), lontano)
            if h[0] is not None: s += 1 - (h[3] / lontano) ** 1.5
            elif sotto is not None and d[1] < 0 and (P[k, 1] - sotto) / -d[1] < lontano: s += .6
        ris[q] = 1 - s / raggi
    return ris[chi]

def scrivi(file, parti, dati=None):
    """`parti`: nome → dizionario con P N C G K T, e se servono S (vento) D (disegno) O (ombra) Q (che colore del padrone)."""
    testa = dict(parti={}, **(dati or {})); corpo = b''
    def metti(a):
        nonlocal corpo
        corpo += a.tobytes(); corpo += b'\0' * (-len(corpo) % 4)
    for nome, d in parti.items():
        P = d['P']; n = len(P)
        if not n: continue
        usati = np.unique(d['T']); nuovo = np.full(n, -1); nuovo[usati] = np.arange(len(usati)); T = nuovo[d['T']]; g = lambda k, z=2: d[k][usati] if k in d else np.zeros((len(usati), z)); P = P[usati]; n = len(P)
        G = g('G'); 
        # la grana si ripete: ogni pezzo può tornare vicino allo zero di giri interi
        lo, hi = P.min(0), P.max(0); Gs = max(1e-3, np.abs(G).max()); K = d['K'][usati]; dis = bool('D' in d and (np.abs(d['D'][usati]) < 5).any()); O = d['O'][usati] if 'O' in d else np.ones(n); Q = d['Q'][usati] if 'Q' in d else np.zeros(n)
        S = g('S'); Ss = [max(1e-3, float(np.abs(S[:, i]).max())) for i in (0, 1)]; ven = bool(np.abs(S).max() > 1e-3)
        testa['parti'][nome] = dict(vertici=n, indici=int(T.size), lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), grana=round(float(Gs), 5), vento=[round(q, 5) for q in Ss] if ven else None, disegno=dis)
        metti(np.round((P - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')); metti(np.concatenate([np.round(d['N'][usati] * 127), K[:, None]], 1).astype(np.int8)); metti(np.concatenate([np.round(np.sqrt(np.clip(d['C'][usati], 0, 1)) * 255), np.round(O * 255)[:, None]], 1).astype(np.uint8)); metti(np.round(G / Gs * 32767).astype('<i2')); metti(Q.astype(np.uint8))
        if ven: metti(np.round(S / Ss * 127).astype(np.int8))
        if dis: metti(np.round(np.clip(d['D'][usati], -9, 9) / 9 * 32767).astype('<i2'))
        metti(T.astype('<u2' if n < 65536 else '<u4'))
        if 'pose' in d:
            # tante copie dei punti, una per ogni momento del movimento: il gioco passa dall'una all'altra
            Q = np.stack([p[usati] for p, _ in d['pose']]); R = np.stack([m[usati] for _, m in d['pose']]); a, b = Q.min((0, 1)), Q.max((0, 1)); testa['parti'][nome]['pose'] = dict(quadri=len(Q), lo=a.round(5).tolist(), hi=b.round(5).tolist()); metti(np.round((Q - a) / np.maximum(b - a, 1e-9) * 65535).astype('<u2')); metti(np.round(R * 127).astype(np.int8))
    h = json.dumps(testa, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); os.makedirs(os.path.dirname(os.path.abspath(file)), exist_ok=True)
    with open(file, 'wb') as f: f.write(struct.pack('<I', len(h)) + h + corpo)
    print(os.path.basename(file), {k: v['indici'] // 3 for k, v in testa['parti'].items()}, 'triangoli', os.path.getsize(file) // 1024, 'KB', flush=True)
