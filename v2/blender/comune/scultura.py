"""Scolpire senza mani: masse morbide che si fondono tra loro, e la pelle che le avvolge.

Una `Creta` raccoglie forme (coni arrotondati, uova) con quanto si fondono; `pelle()` ne ricava una rete di quadrilateri
con le normali vere del volume. Serve per le bestie, i mostri, le rocce e le figure intagliate."""
import math
import numpy as np
from forme import unit, V

class Creta:
    def __init__(s): s.f = []
    def osso(s, a, b, ra, rb=None, schiaccia=(1, 1, 1), k=.05, togli=False, gruppo=0):
        """Un cono arrotondato da `a` a `b`; `schiaccia` allarga (>1) o stringe lungo x, y, z."""
        s.f.append((V(*a), V(*b), ra, ra if rb is None else rb, np.asarray(schiaccia, float), k, togli, gruppo)); return s
    def uovo(s, c, r, k=.05, giro=None, togli=False, gruppo=0):
        r = np.asarray(r, float); m = r.min(); s.f.append((V(*c), None, m, m, r / m, k, togli, gruppo, giro)); return s
    def specchio(s, da=0):
        """Raddoppia ciò che è stato messo da `da` in poi, dall'altra parte."""
        for q in s.f[da:]: a, b = q[0] * V(-1, 1, 1), None if q[1] is None else q[1] * V(-1, 1, 1); g = q[8] if len(q) > 8 else None; s.f.append((a, b, *q[2:8], None if g is None else g * np.array([[1, -1, -1], [-1, 1, 1], [-1, 1, 1]])))
        return s
    def _d(s, q, P):
        a, b, ra, rb, sc = q[:5]
        if b is None:
            v = P - a
            if len(q) > 8 and q[8] is not None: v = v @ q[8]
            R = sc * ra; k0 = np.linalg.norm(v / R, axis=-1); k1 = np.linalg.norm(v / R ** 2, axis=-1) + 1e-9; return k0 * (k0 - 1) / k1
        ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab + 1e-12), 0, 1); v = (P - a - t[..., None] * ab) / sc; return np.linalg.norm(v, axis=-1) - (ra + (rb - ra) * t)
    def scatola(s, q):
        a, b, ra, rb, sc = q[:5]; r = max(ra, rb) * (sc if b is not None else sc.max() * np.ones(3)) + q[5] * 1.5 + .02; b = a if b is None else b; return np.minimum(a, b) - r, np.maximum(a, b) + r
    def campo(s, P):
        """La distanza da tutta la figura nei punti dati."""
        d = np.full(P.shape[:-1], 9.)
        for q in s.f:
            lo, hi = s.scatola(q); m = np.all((P > lo) & (P < hi), -1)
            if not m.any(): continue
            e = s._d(q, P[m]); k = q[5]; o = d[m]
            if q[6]: h = np.maximum(k - np.abs(o + e), 0) / k; d[m] = np.maximum(o, -e) + h * h * k * .25
            else: h = np.maximum(k - np.abs(o - e), 0) / k; d[m] = np.minimum(o, e) - h * h * k * .25
        return d
    def pelle(s, passo, extra=None):
        """Reti di superficie: un punto per cubetto attraversato. Torna P, N, F."""
        B = [s.scatola(q) for q in s.f if not q[6]]; lo = np.min([b[0] for b in B], 0) - passo * 2; hi = np.max([b[1] for b in B], 0) + passo * 2; n = np.ceil((hi - lo) / passo).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * passo for i in range(3)]; D = np.full(n, 9., np.float32)
        for q in s.f:
            a, b = s.scatola(q); i0 = np.clip(((a - lo) / passo).astype(int), 0, n - 1); i1 = np.clip(((b - lo) / passo).astype(int) + 2, 1, n); sl = tuple(slice(x, y) for x, y in zip(i0, i1))
            if any(x >= y for x, y in zip(i0, i1)): continue
            G = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing='ij'), -1); e = s._d(q, G); o = D[sl]; k = q[5]
            if q[6]: h = np.maximum(k - np.abs(o + e), 0) / k; D[sl] = np.maximum(o, -e) + h * h * k * .25
            else: h = np.maximum(k - np.abs(o - e), 0) / k; D[sl] = np.minimum(o, e) - h * h * k * .25
        if extra is not None:
            vic = np.abs(D) < .3; ix = np.argwhere(vic); D[vic] += extra(lo + ix * passo)
        return rete(D, lo, passo)
def rete(D, lo, passo):
    S = D < 0; n = np.array(D.shape); c = np.zeros(n - 1, np.int8)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): c += S[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k]
    vivi = (c > 0) & (c < 8); idx = np.full(n - 1, -1); C = np.argwhere(vivi); idx[vivi] = np.arange(len(C)); som = np.zeros((len(C), 3)); cnt = np.zeros(len(C))
    ang = np.array([(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    for e in range(3):
        for a in ang[ang[:, e] == 0]:
            b = a.copy(); b[e] = 1; da, db = D[tuple((C + a).T)], D[tuple((C + b).T)]; m = (da < 0) != (db < 0); t = np.where(m, da / np.where(m, da - db, 1), 0); som += np.where(m[:, None], a + t[:, None] * (b - a), 0); cnt += m
    P = lo + (C + som / cnt[:, None]) * passo; F = []
    for e in range(3):
        u, v = [(1, 2), (2, 0), (0, 1)][e]; sl0 = [slice(None)] * 3; sl1 = list(sl0); sl0[e] = slice(0, -1); sl1[e] = slice(1, None); m = S[tuple(sl0)] != S[tuple(sl1)]; Q = np.argwhere(m); Q = Q[(Q[:, u] > 0) & (Q[:, v] > 0) & (Q[:, u] < n[u] - 1) & (Q[:, v] < n[v] - 1)]; du, dv = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]; f = np.stack([idx[tuple((Q - du - dv).T)], idx[tuple((Q - dv).T)], idx[tuple(Q.T)], idx[tuple((Q - du).T)]], 1); gira = ~S[tuple(Q.T)]; f[gira] = f[gira][:, ::-1]; F.append(f)
    F = np.concatenate(F); F = F[(F >= 0).all(1)]
    # la normale è la salita del volume
    g = np.gradient(D, passo); q = (P - lo) / passo; i = np.clip(q.astype(int), 0, n - 2); t = q - i; N = np.zeros_like(P)
    for a in ang: w = np.prod(np.where(a, t, 1 - t), 1); N += w[:, None] * np.stack([g[j][tuple((i + a).T)] for j in range(3)], 1)
    return P, unit(N), F

def dirada(P, F, quanti):
    """Meno triangoli, dove la forma è piatta: li toglie Blender."""
    import bpy
    me = bpy.data.meshes.new('q'); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new('q', me); bpy.context.scene.collection.objects.link(o); t = o.modifiers.new('t', 'TRIANGULATE'); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, quanti / (2 * len(F))); m.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); r = e.to_mesh(); n = len(r.vertices); Q = np.zeros(n * 3, np.float32); r.vertices.foreach_get('co', Q); r.calc_loop_triangles(); T = np.zeros(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get('vertices', T); e.to_mesh_clear(); bpy.data.objects.remove(o); return Q.reshape(-1, 3).astype(float), T.reshape(-1, 3)
def vicini(P, Q, quanti=1):
    """Per ogni punto di P il più vicino di Q."""
    from mathutils.kdtree import KDTree
    k = KDTree(len(Q)); [k.insert(q, i) for i, q in enumerate(Q.tolist())]; k.balance(); return np.array([k.find(p)[1] for p in P.tolist()])
