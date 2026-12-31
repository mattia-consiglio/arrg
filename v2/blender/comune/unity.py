"""Porta i modelli leggeri nel motore di gioco: da .bin a .glb, con tre livelli per la distanza.

blender -b --python unity.py -- cartella modelli.bin|cartella … [scheda=modelli.json]
Più processi insieme: a ognuno la sua scheda, poi `python unity.py unisci cartella` ne fa una sola.
Metri, Y in alto, prua e muso verso +Z, origine dove il modello tocca terra o il pelo dell'acqua. Ogni file ha un nodo per livello, `nome_LOD0/1/2`.
LOD1 perde ciò che da fuori non si vede e i pezzetti; LOD2 resta la sagoma. Le luci non spariscono mai."""
import json, os, struct, sys, glob
import numpy as np
SPANS = [[1, 1], [4.8, 2.4], [1, 1], [1.6, 1.6], [2, 2], [12.566, 6.2832], [2, 2], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1.2, 1.2], [1, 1], [2.4, 2.4], [2.4, 2.4], [3.2, 3.2], [3.6, 3.6], [1.7, 1.9], [1.6, 1.6], [.5, .5], [2.2, 2.2], [3.2, 3.2], [1.6, 1.6], [2, 2], [1, 1], [1, 1], [1.8, 1.8], [1.6, 1.6], [1.6, 1.6], [2, 2], [1.6, 1.6]]
FOGLIE = (8, 9, 10, 11, 12, 26, 27); NOMI = {30: 'Velo', 31: 'Iride', 32: 'Osso'}; DURATE = dict(granchio=4, squalo=2.4, polpo=6, medusa=4, pescatrice=4, serpente=4, kraken=7, cavallo=1, asino=1.1, gabbiano=1.2)
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)

CURA = dict(contrabbando=.3, gabbiano=.15)  # chi si riconosce da un pezzetto (il gufo dipinto, il becco rosso) da lontano lo tiene
def leggi(f):
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[:4])[0]; h = json.loads(d[4:4 + n]); at = 4 + n; parti = {}
    def prendi(tipo, n):
        nonlocal at
        a = np.frombuffer(d, tipo, n, at); at += (a.nbytes + 3) // 4 * 4; return a
    for k, p in h['parti'].items():
        n = p['vertici']; lo, hi = np.array(p['lo']), np.array(p['hi']); P = lo + prendi('<u2', n * 3).reshape(-1, 3) / 65535 * (hi - lo); S = prendi('i1', n * 4).reshape(-1, 4); C = prendi('u1', n * 4).reshape(-1, 4) / 255; G = prendi('<i2', n * 2).reshape(-1, 2) / 32767 * p['grana']; Q = prendi('u1', n).astype(float)
        W = prendi('i1', n * 2).reshape(-1, 2) / 127 * np.array(p['vento']) if p['vento'] else np.zeros((n, 2)); D = prendi('<i2', n * 2).reshape(-1, 2) / 32767 * 9 if p['disegno'] else None; T = prendi('<u2' if n < 65536 else '<u4', p['indici']).reshape(-1, 3).astype(int); pose = None
        if p.get('pose'): q = p['pose']; m = q['quadri']; a, b = np.array(q['lo']), np.array(q['hi']); pose = (a + prendi('<u2', n * 3 * m).reshape(m, n, 3) / 65535 * (b - a), unit(prendi('i1', n * 3 * m).reshape(m, n, 3) / 127))
        parti[k] = dict(P=P, N=unit(S[:, :3] / 127), K=S[:, 3].astype(int), A=np.c_[C[:, :3], .34 + .66 * C[:, 3], G, W, Q], D=D, T=T, pose=pose)
    assert at == len(d), f; return h, parti

def pezzi(P, T, tela=None):
    """A quale pezzo staccato appartiene ogni triangolo."""
    _, w = np.unique(np.round(P, 4) if tela is None else np.c_[np.round(P, 4), tela], axis=0, return_inverse=True); w = w.reshape(-1); F = w[T]; e = np.arange(w.max() + 1)
    while True:
        m = e[F].min(1); v = e.copy(); [np.minimum.at(v, F[:, i], m) for i in range(3)]; v = v[v]
        if (v == e).all(): return np.unique(e[F[:, 0]], return_inverse=True)[1]
        e = v
def in_vista(P, T, fino=False):
    """I triangoli che da fuori si vedono: da ognuno parte un raggio in tante direzioni, e almeno uno esce."""
    from mathutils.bvhtree import BVHTree
    b = BVHTree.FromPolygons(P.tolist(), T.tolist()); k = np.arange(26) + .5; y = 1 - 1.3 * k / 26; a = k * 2.39996; D = np.stack([np.sqrt(1 - y * y) * np.cos(a), y, np.sqrt(1 - y * y) * np.sin(a)], 1); X = P[T]; c = X.mean(1); n = unit(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0])); r = np.zeros(len(T), bool)
    for i in range(len(T)):
        for q in [c[i], X[i, 0] * .8 + c[i] * .2, X[i, 1] * .8 + c[i] * .2, X[i, 2] * .8 + c[i] * .2, *[(X[i, j] + X[i, j - 1]) * .47 + c[i] * .06 for j in range(3)]][:None if fino else 3]:  # anche i lati: una faccia coperta quasi tutta può sporgere da un angolo
            for d in D:
                if b.ray_cast(tuple(q + n[i] * (.004 if d @ n[i] > 0 else -.004)), tuple(d))[0] is None: r[i] = True; break
            if r[i]: break
    return r
def orlo(F):
    """I lati che appartengono a un triangolo solo."""
    e, n = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0, return_counts=True); return e[n == 1]
def saldati(P, T): U, w = np.unique(np.round(P, 3), axis=0, return_inverse=True); F = w.reshape(-1)[T]; return U, F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
def strappi(P, T, Y, Z):
    """Quanto bordo aperto c'è in (Y, Z) lontano dai bordi che (P, T) aveva già."""
    U, F = saldati(P, T); V, G = saldati(Y, Z); a, b = orlo(F), orlo(G)
    if not len(b): return 0.
    X = V[b]; m = X.mean(1); d = np.full(len(m), 9e9)
    if len(a):
        t = np.linspace(0, 1, 7)[None, :, None]; Q = (U[a][:, :1] * (1 - t) + U[a][:, 1:] * t).reshape(-1, 3)
        for i in range(0, len(m), 400): d[i:i + 400] = np.sqrt(((m[i:i + 400, None] - Q[None]) ** 2).sum(-1).min(1))
    return np.linalg.norm(X[:, 1] - X[:, 0], axis=1)[d > .02 * np.linalg.norm(np.ptp(U, 0))].sum()
VISTE = unit(np.array([(1, .25, 0), (.5, .25, .87), (-.5, .25, .87), (0, .3, 1), (.7, 1.2, .7), (0, 1, .01)], float))
def sagoma(P, T, lo, d, n=56):
    """La forma nera del pezzo vista da sei lati, su una griglia di n quadretti."""
    R = np.zeros((len(VISTE), n, n), bool); X = (P[T] - lo) / d - .5
    for v, D in enumerate(VISTE):
        r = unit(np.cross((0, 1, 0), D)); s_ = np.cross(D, r); Y = np.stack([X @ r, X @ s_], -1) * .98 * n + n / 2; a, b, c = Y[:, 0], Y[:, 1], Y[:, 2]; ar = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); l0, l1 = np.clip(np.floor(Y.min(1)).astype(int), 0, n), np.clip(np.ceil(Y.max(1)).astype(int) + 1, 0, n)
        for i in np.nonzero(np.abs(ar) > 1e-6)[0]:
            x0, y0 = l0[i]; x1, y1 = l1[i]; q = np.stack(np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5), -1); w = lambda p_, q_: ((q_[0] - p_[0]) * (q[..., 1] - p_[1]) - (q_[1] - p_[1]) * (q[..., 0] - p_[0])) / ar[i]
            R[v, y0:y1, x0:x1] |= (w(a[i], b[i]) >= 0) & (w(b[i], c[i]) >= 0) & (w(c[i], a[i]) >= 0)
    return R
def somiglia(P, T, Y, Z):
    """1 se le due forme fanno la stessa sagoma dal lato peggiore."""
    X = P[T].reshape(-1, 3); lo, d = X.min(0), max(np.linalg.norm(np.ptp(X, 0)), 1e-6); lo = lo + np.ptp(X, 0) / 2 - d / 2; a, b = sagoma(P, T, lo, d), sagoma(Y, Z, lo, d); return float(((a & b).sum((1, 2)) / np.maximum((a | b).sum((1, 2)), 1)).min())
def tondo(P, T):
    """Se il pezzo gira attorno a un asse (botte, secchio, torre, cerchio, vaso) rende centro, asse e i suoi anelli: posto lungo l'asse, raggio, quanti punti."""
    X = np.unique(np.round(P[T].reshape(-1, 3), 4), axis=0)
    if len(X) < 10: return None
    ce = X.mean(0); d = np.linalg.norm(np.ptp(X, 0)); A = [*np.linalg.svd(X - ce, full_matrices=False)[2], np.array([0., 1, 0])]
    for a in A:
        h = (X - ce) @ a; o = np.argsort(h); g = np.r_[0, np.cumsum(np.diff(h[o]) > d * .006)]; an = []
        for i in range(g[-1] + 1):
            Q = X[o[g == i]]; c = ce + a * ((Q - ce) @ a).mean(); r = np.linalg.norm(Q - c - np.outer((Q - c) @ a, a), axis=1); giri = np.split(np.sort(r), np.nonzero(np.diff(np.sort(r)) > d * .012)[0] + 1)  # un orlo ha due raggi alla stessa altezza
            for q in giri:
                if q.mean() > d * .02 and len(q) < 5: an = None; break
                an.append((float((c - ce) @ a), float(q.mean()), len(q)))
            if an is None: break
        if an and len(an) > 1 and max(q[1] for q in an) > d * .03: return ce, a, an
    return None
def coppa(an, d):
    """Un vaso aperto ha due pareti alla stessa altezza: rifatto con il solo profilo di fuori diventa un coperchio."""
    return any(abs(a[0] - b[0]) < d * .09 and abs(a[1] - b[1]) > d * .08 and min(a[0], b[0]) > min(q[0] for q in an) + d * .12 for a in an for b in an if min(a[2], b[2]) > 4)
def botte(p, T1, anelli, lati, cerchi):
    """Un pezzo tondo rifatto con pochi lati ma la sua pancia. I cerchi che lo stringono diventano fasce di colore."""
    ce, a, an = anelli; P = p['P']; U, F = saldati(P, T1); capi = U[np.unique(orlo(F))] if len(orlo(F)) else np.zeros((0, 3)); suoi = max(q[2] for q in an); lati = suoi if len(capi) else min(lati, suoi)  # se dal bordo parte un altro pezzo i lati restano quelli, sennò si apre una fessura
    h = np.array([q[0] for q in an]); r = np.array([q[1] for q in an]); H = np.unique(np.round(h, 5)); prof = np.array([r[np.abs(h - x) < 1e-4].max() for x in H]); d = max(np.ptp(H), prof.max() * 2)
    if len(H) < 2: return None
    tieni = [0, len(H) - 1]
    while len(tieni) < 5:  # gli anelli che contano: quelli dove il profilo si scosta di più
        t = sorted(tieni); e = np.abs(prof - np.interp(H, H[t], prof[t])); i = int(e.argmax())
        if e[i] < d * .012: break
        tieni.append(i)
    tieni = sorted(tieni); H2 = [*H[tieni]]; fa = []
    for x0, x1, q in cerchi:
        x0, x1 = max(x0, H[0]), min(x1, H[-1]); m, g = (x0 + x1) / 2, max(x1 - x0, d * .045) / 2; fa.append((m - g, m + g, q)); H2 += [m - g, m + g]
    H2 = np.unique(np.round(np.clip(H2, H[0], H[-1]), 4)); R2 = np.interp(H2, H, prof); x = unit(np.cross(a, (0, 1, 0) if abs(a[1]) < .9 else (1, 0, 0))); y = np.cross(a, x); X = P[T1].reshape(-1, 3) - ce; X = X - np.outer(X @ a, a); giro = np.arctan2(X[np.linalg.norm(X, axis=1).argmax()] @ y, X[np.linalg.norm(X, axis=1).argmax()] @ x); t = np.arange(lati) / lati * 2 * np.pi + giro; O = np.cos(t)[:, None] * x + np.sin(t)[:, None] * y; k = 1 if lati == suoi else 1 / np.cos(np.pi / lati) ** .5  # la stessa larghezza di prima, in media
    V = np.concatenate([ce + a * u + O * v * k for u, v in zip(H2, R2)]); Z, quale = [], []
    for i in range(len(H2) - 1):
        m = (H2[i] + H2[i + 1]) / 2; f = next((q for a0, a1, q in fa if a0 - 1e-6 < m < a1 + 1e-6), None)
        for j in range(lati): b0, b1, c0, c1 = i * lati + j, i * lati + (j + 1) % lati, (i + 1) * lati + j, (i + 1) * lati + (j + 1) % lati; Z += [(b0, b1, c1), (b0, c1, c0)]; quale += [f, f]
    for i, s_ in ((0, -1), (len(H2) - 1, 1)):  # il fondo si chiude solo se era chiuso
        if len(capi) and (np.abs((capi - ce) @ a - H2[i]) < d * .02).any(): continue
        Z += [(i * lati, i * lati + j, i * lati + j + 1) if s_ > 0 else (i * lati, i * lati + j + 1, i * lati + j) for j in range(1, lati - 1)]; quale += [None] * (lati - 2)
    if len(Z) >= len(T1) and not fa: return dict(p, T=T1)
    q = sfoltisci(dict(p, T=T1), 1, (V, np.array(Z)))
    if len(q['T']) != len(Z): return None
    Y = q['P']; x_ = (Y - ce) @ a; ra = Y - ce - np.outer(x_, a); pe = np.gradient(R2, H2); N = unit(unit(ra) - a * np.interp(x_, H2, pe)[:, None]); piatte = np.repeat(np.arange(len(Z)) >= 2 * lati * (len(H2) - 1), 3); N[piatte] = np.where(x_[piatte, None] > (H2[0] + H2[-1]) / 2, a, -a)  # la luce di una cosa tonda
    if (N * q['N']).sum(1)[~piatte].mean() < 0: N = np.where(piatte[:, None], N, -N)
    q = dict(q, N=N)
    A, K = q['A'].copy(), q['K'].copy()
    for i, f in enumerate(quale):
        if f is not None: A[i * 3:i * 3 + 3, :3] = p['A'][f[0], :3].mean(0); K[i * 3:i * 3 + 3] = p['K'][f[0][0]]
    return dict(q, A=A, K=K)
def meta(p, T1, anelli):
    """Una torre con metà lati: si tiene una colonna di punti sì e una no, così cornici, aggetti e pavimenti restano al loro posto e saldati."""
    ce, a, an = anelli; n = max(q[2] for q in an); P, N, G = p['P'], p['N'], p['A'][:, 4:6]
    if n < 12 or n % 2 or any(q[2] not in (n, 1) for q in an): return None
    x = unit(np.cross(a, (0, 1, 0) if abs(a[1]) < .9 else (1, 0, 0))); y = np.cross(a, x); u = np.unique(T1); X = P[u] - ce; h = X @ a; X = X - np.outer(h, a); r = np.linalg.norm(X, axis=1); fuori = r > max(q[1] for q in an) * .02; g = np.arctan2(X @ y, X @ x) / (2 * np.pi) * n; g0 = g[r.argmax()]; k = np.round(g - g0); passo = np.linalg.norm(np.ptp(P[u], 0))
    if np.abs(g - g0 - k)[fuori].max() > .12: return None
    # dove la pietra finisce il giro e ricomincia la colonna ha due grane: deve restare, sennò un lato intero si stira
    w = np.unique(np.round(P[u], 3), axis=0, return_inverse=True)[1].reshape(-1); lo, hi = np.full(w.max() + 1, 9e9), np.full(w.max() + 1, -9e9); np.minimum.at(lo, w, G[u, 0]); np.maximum.at(hi, w, G[u, 0]); giunta = fuori & ((hi - lo)[w] > max(q[1] for q in an) * 3)
    if giunta.any() and (k.astype(int)[giunta] % 2 != 0).mean() > .5: k = k + 1
    vai = np.arange(len(P))
    for i in np.nonzero(fuori & (k.astype(int) % 2 != 0))[0]:
        t = -2 * np.pi / n; R = lambda v: v * np.cos(t) + np.cross(a, v) * np.sin(t) + a * (a @ v) * (1 - np.cos(t)); d = np.linalg.norm(P[u] - ce - R(P[u[i]] - ce), axis=1); m = np.nonzero(d < passo * .01)[0]
        if not len(m): return None
        vai[u[i]] = u[m[np.argmin(np.linalg.norm(N[u[m]] - R(N[u[i]]), axis=1) + .01 * np.linalg.norm(G[u[m]] - G[u[i]], axis=1))]]
    F = vai[T1]; V = P[F]; F = F[np.linalg.norm(np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]), axis=1) > 1e-7]; return dict(p, T=F)
def sfoltisci(p, quota, guscio=None):
    """Meno triangoli con la stessa pelle: Blender toglie, poi ogni triangolo nuovo riprende grana, colore e movimento da quello vecchio più vicino."""
    import bpy
    from mathutils.bvhtree import BVHTree
    P, T = p['P'], p['T']; U, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); F = w.reshape(-1)[T]; buoni = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[buoni]; T = T[buoni]
    if guscio is None:
        me = bpy.data.meshes.new('q'); me.from_pydata(U.tolist(), [], F.tolist()); me.validate(); o = bpy.data.objects.new('q', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = quota; m.use_collapse_triangulate = True; b_ = orlo(F)
        if len(b_): v_ = o.vertex_groups.new(name='fermi'); v_.add(np.setdiff1d(np.arange(len(U)), np.unique(b_)).tolist(), 1., 'REPLACE'); m.vertex_group = 'fermi'  # i bordi aperti non si toccano: di là c'è un altro pezzo
        if 1: e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = e.to_mesh(); R = np.zeros(len(r.vertices) * 3, np.float32); r.vertices.foreach_get('co', R); R = R.reshape(-1, 3).astype(float); r.calc_loop_triangles(); Z = np.zeros(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get('vertices', Z); Z = Z.reshape(-1, 3); e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    else: R, Z = guscio
    b = BVHTree.FromPolygons(P.tolist(), T.tolist()); X = R[Z]; g = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); ok = np.linalg.norm(g, axis=1) > 1e-9; Z, X, g = Z[ok], X[ok], unit(g[ok]); c = X.mean(1); gs = unit(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])); src = np.zeros(len(Z), int); lar = np.linalg.norm(X - c[:, None], axis=2).max(1); mis = lambda Q: np.linalg.norm(np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]), axis=1); aS, aS_ = mis(P[T]), mis(X) + 1e-12
    for i in range(len(Z)):
        q = b.find_nearest(tuple(c[i])); best = q[2]; L = b.find_nearest_range(tuple(c[i]), q[3] + lar[i] * .25)
        if len(L) > 1: best = max(L[:60], key=lambda h: abs(float(gs[h[2]] @ g[i])) - 1.5 * h[3] / (lar[i] + 1e-6) + .3 * min(1., aS[h[2]] / aS_[i]))[2]  # meglio una faccia grande: da una scheggia la grana si stira
        src[i] = best
    def bari(Y, t):
        A, B, C = P[T[t, 0]], P[T[t, 1]], P[T[t, 2]]; u, v, s = B - A, C - A, Y - A; uu, vv, uv, su, sv = (u * u).sum(-1), (v * v).sum(-1), (u * v).sum(-1), (s * u).sum(-1), (s * v).sum(-1); de = np.maximum(uu * vv - uv * uv, 1e-14); b1 = (vv * su - uv * sv) / de; b2 = (uu * sv - uv * su) / de; return np.stack([1 - b1 - b2, b1, b2], -1)
    stretto = lambda W: (lambda q: q / np.maximum(q.sum(-1, keepdims=True), 1e-9))(np.clip(W, 0, 1)); mix = lambda a, t, W: (a[T[t]] * W[..., None]).sum(-2)
    t = np.repeat(src, 3); Y = X.reshape(-1, 3); W = np.clip(bari(Y, t), -60, 60); W = W / W.sum(-1, keepdims=True); S = stretto(W); N = unit(mix(p['N'], t, S)); gg = np.repeat(g, 3, 0); gg = np.where((gg * N).sum(1, keepdims=True) < 0, -gg, gg); N = np.where((gg * N).sum(1, keepdims=True) < .35, gg, N); A = mix(p['A'], t, S); A[:, 4:6] = mix(p['A'][:, 4:6], t, W); A[:, 8] = np.round(p['A'][T[t, 0], 8]); pose = None
    if p['pose'] is not None:
        # lo scarto dalla pelle di prima gira insieme al triangolo che lo porta
        h = [b.find_nearest(tuple(q)) for q in R]; ht = np.array([q[2] for q in h]); hw = stretto(bari(np.array([q[0][:] for q in h]), ht)); rest = R - mix(P, ht, hw); assi = lambda X: (lambda e, n: np.stack([e, n, np.cross(e, n)], 1))(unit(X[T[ht, 1]] - X[T[ht, 0]]), unit(np.cross(X[T[ht, 1]] - X[T[ht, 0]], X[T[ht, 2]] - X[T[ht, 0]]))); loc = (assi(P) @ rest[..., None])[..., 0]; PP = np.stack([mix(q, ht, hw) + (loc[:, None] @ assi(q))[:, 0] for q in p['pose'][0]]); pose = (PP[:, Z.reshape(-1)], np.stack([unit(mix(q, t, S)) for q in p['pose'][1]]))
    return dict(P=Y, N=N, K=p['K'][T[t, 0]], A=A, D=mix(p['D'], t, W) if p['D'] is not None else None, T=np.arange(len(Y)).reshape(-1, 3), pose=pose)
def fedele(p, T, q, soglia, sasso=False, stinge=.10):
    """Niente buchi e niente disegni persi: ogni triangolo di prima ha ancora vicino una superficie, e dello stesso colore."""
    from mathutils.bvhtree import BVHTree
    b = BVHTree.FromPolygons(q['P'].tolist(), q['T'].tolist()); X = p['P'][T]; c = X.mean(1); a = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1); a = a / max(a.sum(), 1e-12); h = [b.find_nearest(tuple(x)) for x in c]; d = np.array([x[3] for x in h]); v = np.abs(p['A'][T, :3].mean(1) - q['A'][q['T'][[x[2] for x in h]], :3].mean(1)).max(1); return a[d > soglia].sum() < .02 and (sasso or a[v > .16].sum() < stinge)
def unisci(L):
    L = [p for p in L if len(p['T'])]; n = np.r_[0, np.cumsum([len(p['P']) for p in L])]
    if not L: return None
    dis = any(p['D'] is not None for p in L); return dict(P=np.concatenate([p['P'] for p in L]), N=np.concatenate([p['N'] for p in L]), K=np.concatenate([p['K'] for p in L]), A=np.concatenate([p['A'] for p in L]), T=np.concatenate([p['T'] + a for p, a in zip(L, n)]), D=np.concatenate([p['D'] if p['D'] is not None else np.full((len(p['P']), 2), 9.) for p in L]) if dis else None, pose=tuple(np.concatenate([p['pose'][i] for p in L], 1) for i in (0, 1)) if L[0]['pose'] is not None else None)
def pozzo(p):
    """In una nave i ponti, la sponda vista da dentro, il capo di banda, lo specchio di poppa, le pareti dei castelli e il fondo della barca: chiudono il mare fuori, quindi non si semplificano mai. Una fessura lì sembra acqua a bordo."""
    P, T = p['P'], p['T']; k = pezzi(P, T); X = P[T]; g = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); a = np.linalg.norm(g, axis=1); N = p['N'][T].mean(1); m = k.max() + 1; q = lambda v: np.bincount(k, v * a, m) / np.maximum(np.bincount(k, a, m), 1e-9)
    kk = np.repeat(k, 3); Y = X.reshape(-1, 3); lo, hi = np.full((m, 3), 1e9), np.full((m, 3), -1e9); np.minimum.at(lo, kk, Y); np.maximum.at(hi, kk, Y); grande = np.linalg.norm(hi - lo, axis=1) > .1 * np.linalg.norm(np.ptp(P[T].reshape(-1, 3), 0))
    return (((q(N[:, 1]) > .35) | (q(-N[:, 0] * np.sign(X[:, :, 0].mean(1))) > .5) | (q(np.abs(N[:, 2])) > .5) & ((q(X[:, :, 2].mean(1)) < X[:, :, 2].min() + 1.4) | (q(np.abs(N[:, 2])) > .95))) & grande & (q(np.isin(p['K'][T[:, 0]], (1, 6)) * 1.) > .5))[k]
def vele(p, T, quale):
    """Le vele non passano dal decimatore, che spezza strisce e bordi in triangoli a caso. Sono già colonne di riquadri: si tengono le colonne dove cambia il colore e si tolgono righe. Il colore vero lo dà la zona (A[8]: 1 tela, 2 striscia, 3 emblema), che il gioco dipinge: un triangolo non ne ha mai due. Rende i triangoli rifatti e quali di quelli dati ha usato."""
    P, A = p['P'], p['A']; e = np.arange(T.max() + 1)
    while True:
        m = e[T].min(1); v = e.copy(); [np.minimum.at(v, T[:, i], m) for i in range(3)]; v = v[v]
        if (v == e).all(): break
        e = v
    di = e[T[:, 0]]; fatti = np.zeros(len(T), bool); Q = []
    for u in np.unique(di):
        q = np.unique(T[di == u])
        for f in dict(((4, [(2, 2)]), (6, [(2, 2, 2)]), (3, [(1, 2), (2, 1)]), (5, [(1, 2, 2), (2, 2, 1)]))).get(len(q), []):  # in punta a una vela a triangolo una riga è un punto solo
            z = np.r_[0, np.cumsum(f)]; R = [q[a:b] for a, b in zip(z[:-1], z[1:])]
            if [int(np.isin(T[di == u], np.r_[a, b]).all(1).sum()) for a, b in zip(R[:-1], R[1:])] == [len(a) + len(b) - 2 for a, b in zip(R[:-1], R[1:])]: Q.append([(a[0], a[-1]) for a in R]); fatti |= di == u; break
    k = lambda v: tuple(np.round(P[v], 3)) ; pari = lambda a, b: k(a) == k(b) and np.abs(A[a, :3] - A[b, :3]).max() < .06 and A[a, 8] == A[b, 8]
    giu = {}; [giu.setdefault((k(q[0][0]), k(q[0][1])), []).append(i) for i, q in enumerate(Q)]; su = {(k(q[-1][0]), k(q[-1][1])) for q in Q}; colonne = []
    for i, q in enumerate(Q):
        if (k(q[0][0]), k(q[0][1])) in su and k(q[0][0]) != k(q[0][1]): continue
        righe, tagli, j = [*q], [], i; visti = {i}
        while True:
            c = next((h for h in giu.get((k(Q[j][-1][0]), k(Q[j][-1][1])), []) if h not in visti), None)
            if c is None: break
            n = Q[c]; uguale = pari(righe[-1][0], n[0][0]) and pari(righe[-1][1], n[0][1])
            if not uguale: tagli.append(len(righe) - 1); righe.append(n[0])  # lì cambia il colore: due righe allo stesso posto
            righe += n[1:]; visti.add(c); j = c
        colonne.append((righe, tagli))
    usate = sum(len(c[0]) - 1 - len(c[1]) for c in colonne); assert usate == sum(len(q) - 1 for q in Q), ('riquadri persi', usate)
    # ogni vela sceglie le righe una volta sola per tutte le sue colonne: se due vicine piegano in punti diversi si apre uno strappo
    passi = 4 if quale == 1 else 3; scelte = []; base = []; lati = {}; vela_ = list(range(len(colonne)))
    def capo(i):
        while vela_[i] != i: i = vela_[i]
        return i
    for i, (righe, tagli) in enumerate(colonne):
        base.append([n for n in range(len(righe)) if n - 1 not in tagli])
        for l in (0, 1): lati.setdefault((k(righe[base[-1][len(base[-1]) // 2]][l]), len(base[-1])), []).append(i)
    for L in lati.values():
        for i in L[1:]: vela_[capo(i)] = capo(L[0])
    tutti = {}; [tutti.setdefault(capo(i), set()).update(base[i].index(t) for t in c[1]) for i, c in enumerate(colonne)]
    for i, (righe, tagli) in enumerate(colonne):
        m = len(base[i]) - 1; vuole = {0, m, *tutti[capo(i)], *[round(j * m / passi) for j in range(passi + 1)]}; L = sorted({n for q in vuole for n in ([base[i][q], base[i][q] + 1] if base[i][q] in tagli else [base[i][q]])}); scelte.append([[righe[n] for n in L], {n for n, j in enumerate(L[:-1]) if j in tagli}])
    # le colonne vicine dello stesso colore si uniscono: resta un confine ogni due da media distanza, ogni tre da lontano
    sinistra = {}; [sinistra.setdefault((k(c[0][0][0]), k(c[0][-1][0])), []).append(i) for i, c in enumerate(scelte)]; presa = set(); nuovi = []
    segue = lambda i: next((j for j in sinistra.get((k(scelte[i][0][0][1]), k(scelte[i][0][-1][1])), []) if j != i and j not in presa and len(scelte[j][0]) == len(scelte[i][0]) and scelte[j][1] == scelte[i][1] and all(pari(a[1], b[0]) and p['N'][a[1]] @ p['N'][b[0]] > 0 for a, b in zip(scelte[i][0], scelte[j][0]))), None); arriva = {segue(i) for i in range(len(scelte))}
    for i in [i for i in range(len(scelte)) if i not in arriva] + list(range(len(scelte))):
        while i is not None and i not in presa:
            presa.add(i); j = i; fino = segue(j); n = 1
            while fino is not None and n < (2 if quale == 1 else 3): presa.add(fino); j = fino; fino = segue(j); n += 1
            a, b = scelte[i][0], scelte[j][0]
            for t in range(len(a) - 1):
                if t not in scelte[i][1]: nuovi += [(a[t][0], b[t][1], b[t + 1][1]), (a[t][0], b[t + 1][1], a[t + 1][0])]
            i = fino
    R = np.array(nuovi, int); X = P[R]; return R[np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) > 1e-8], fatti
def guscio(P, T, giri, fette):
    """La buccia di un masso: una palla a fette e giri che si stringe finché tocca la pietra da fuori. Sempre chiusa, senza pieghe."""
    from mathutils.bvhtree import BVHTree
    X = P[T].reshape(-1, 3); lo, hi = X.min(0), X.max(0); c, h = (lo + hi) / 2, np.maximum((hi - lo) / 2, 1e-4); b = BVHTree.FromPolygons(((P - c) / h).tolist(), T.tolist()); D = [(0, 1, 0)]
    for i in range(1, giri):
        for k in range(fette): a, t = (k + (i % 2) / 2) / fette * 2 * np.pi, i / giri * np.pi; D.append((np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)))
    D = np.array([*D, (0, -1, 0)]); q = [b.ray_cast(tuple(d * 3), tuple(-d)) for d in D]; g = np.array([3 - x[3] if x[0] is not None and x[3] < 3 else np.nan for x in q]); g = np.where(np.isnan(g), np.nanmedian(g), g); n = len(D) - 1; v = lambda i, k: 1 + (i - 1) * fette + k % fette; Z = []
    for k in range(fette):
        Z += [(0, v(1, k + 1), v(1, k)), (n, v(giri - 1, k), v(giri - 1, k + 1))]
        for i in range(1, giri - 1): u = i % 2; Z += [(v(i, k), v(i, k + 1), v(i + 1, k + u)), (v(i + 1, k + u), v(i, k + 1), v(i + 1, k + 1 + u))] if u else [(v(i, k), v(i, k + 1), v(i + 1, k)), (v(i + 1, k), v(i, k + 1), v(i + 1, k + 1))]
    return c + D * g[:, None] * h, np.array(Z)
def posa(p, T, tela, alto):
    """Lo stemma è una pezza appoggiata alla vela: se la vela cambia forma deve seguirla, sennò ci finisce dietro e da lontano sparisce. Rende la pezza posata e ciò che sulle vele non sta (le bandiere)."""
    from mathutils.bvhtree import BVHTree
    P, N = p['P'].copy(), p['N']; u = np.unique(T)
    if not len(T) or not len(tela): return dict(p, T=T[:0]), T
    b = BVHTree.FromPolygons(P.tolist(), tela.tolist()); q = [b.find_nearest(tuple(P[i])) for i in u]; d = np.full(len(P), 9.); d[u] = [x[3] for x in q]; k = pezzi(P, T, np.sign(N @ np.array([.31, .17, .93]))[:, None]); lontano = np.zeros(k.max() + 1); np.maximum.at(lontano, k, d[T].max(1)); su = lontano[k] < .45
    for i, x in zip(u, q): n = np.array(x[1]); n = n if n @ N[i] > 0 else -n; P[i] = np.array(x[0]) + n * alto
    return dict(p, P=P, T=T[su]), T[~su]
def punte(p):
    """In punta a una vela a triangolo la tela è larga zero e la luce del vertice è a caso: da lontano annerisce tutta la punta. La prende dagli altri due."""
    P, N, T = p['P'], p['N'].copy(), p['T'][p['K'][p['T'][:, 0]] == 2]
    for t in T:
        for i in range(3):
            a, b, c = t[i], t[i - 1], t[i - 2]
            if N[a] @ N[b] < .3 and N[a] @ N[c] < .3 and N[b] @ N[c] > .5: N[a] = unit(N[b] + N[c])
    return dict(p, N=N)
def scorza(p, T1, giri, fette):
    """Un masso rifatto con la sua buccia."""
    P = p['P']; q = sfoltisci(dict(p, T=T1), 1, guscio(P, T1, giri, fette)); Y = q['P']; X = Y[q['T']]; g = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); m = X.mean(1) - (Y.min(0) + Y.max(0)) / 2; g = np.where((g * m).sum(1)[:, None] < 0, -g, g); _, w = np.unique(np.round(Y, 4), axis=0, return_inverse=True); w = w.reshape(-1); n = np.zeros((w.max() + 1, 3)); [np.add.at(n, w[q['T'][:, i]], g) for i in range(3)]; A = q['A'].copy(); co = np.zeros((len(n), 4)); np.add.at(co, w, A[:, :4]); A[:, :4] = (co / np.bincount(w)[:, None])[w]; return dict(q, N=unit(n)[w], A=A)  # luce e colori morbidi, come da vicino
def roccia(p, T, quale):
    """Scogli e scogliere: il decimatore apre i massi, quindi da lontano ognuno diventa la sua buccia. Si toglie un masso solo se non si vede affatto; il prato in cima, le pareti e i ciuffi restano com'erano, così l'erba finisce dove finisce la pietra."""
    P = p['P']; k = pezzi(P, T); visto = np.bincount(k, in_vista(P, T)) > 0; fuori = []
    for c in np.nonzero(visto)[0]:
        T1 = T[k == c]; _, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); F = w.reshape(-1)[T1]; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); chiuso = (np.unique(e, axis=0, return_counts=True)[1] > 1).mean() > .99; giri, fette = ((18, 17) if quale == 1 else (11, 11)) if len(T1) > 400 else ((9, 10) if quale == 1 else (7, 7)) if len(T1) > 200 else ((6, 8) if quale == 1 else (4, 6))
        if not chiuso or len(T1) <= 2 * fette * (giri - 1): fuori.append(dict(p, T=T1)); continue
        fuori.append(scorza(p, T1, giri, fette))
    return unisci(fuori)
def tinge(p, S, tolti):
    """Le scandole tolte da un tetto lasciano nudo il tavolato: chi resta sotto prende il colore e la grana di ciò che lo copriva."""
    from mathutils.bvhtree import BVHTree
    P, K, A = p['P'], p['K'], p['A']; X = P[S]; g = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); a = np.linalg.norm(g, axis=1); g = g / np.maximum(a, 1e-9)[:, None]; g = np.where((g * p['N'][S].sum(1)).sum(1)[:, None] < 0, -g, g); grandi = np.nonzero(a > .25)[0]
    if len(tolti) < 24 or not len(grandi): return p
    b = BVHTree.FromPolygons(P.tolist(), tolti.tolist()); q = np.array([(i, j) for i in (.08, .25, .42, .6, .78) for j in (.08, .25, .42, .6, .78) if i + j < .95]); K, A = K.copy(), A.copy()
    k_ = pezzi(P, S); falde = np.unique(np.c_[k_, np.round(g * 8)], axis=0, return_inverse=True)[1].reshape(-1); larga = np.bincount(falde, a / 2)
    # il colmo murato è una striscia lunga e stretta di faccette: si guarda tutta insieme, come una falda
    Y = np.repeat(k_, 3); lo, hi = np.full((k_.max() + 1, 3), 1e9), np.full((k_.max() + 1, 3), -1e9); np.minimum.at(lo, Y, X.reshape(-1, 3)); np.maximum.at(hi, Y, X.reshape(-1, 3)); e = np.sort(hi - lo, 1); colmi = np.nonzero((e[:, 2] > 2) & (e[:, 1] < .9) & (e[:, 0] > .08) & (np.bincount(k_) > 24))[0]; base = falde.max() + 1
    for i, q_ in enumerate(colmi): falde[k_ == q_] = base + i
    larga = np.bincount(falde, a / 2)
    for f in np.unique(np.r_[falde[grandi], base + np.arange(len(colmi))]).astype(int):  # si decide per falda intera, mai per un triangolo solo: qualche tegola smossa non deve macchiare il tetto
        L = np.nonzero(falde == f)[0]; pesi, presi, C, ks = 0., 0., np.zeros(3), []
        if larga[f] < .7: continue
        for t in L:
            Y = X[t, 0] + q[:, :1] * (X[t, 1] - X[t, 0]) + q[:, 1:] * (X[t, 2] - X[t, 0]); h = [r[2] for y in Y for r in [b.ray_cast(tuple(y + g[t] * .45), tuple(-g[t]), .47)] if r[0] is not None]; pesi += a[t]; presi += a[t] * len(h) / len(q)
            if h: C += A[tolti[h], :3].mean((0, 1)) * a[t] * len(h) / len(q); ks += K[tolti[h][:, 0]].tolist()
        if presi < pesi * .45: continue
        C /= presi; k = np.bincount(ks).argmax(); v = S[L]; A[v, :3] = C
        if k not in FOGLIE: K[v] = k
    return dict(p, K=K, A=A)
def livello(p, quale, seme=3, intero=None, nave=False, fanali=(), casa=False, piccoli=1., nascosti=False, cura=1., interi=False):
    """1 da media distanza, 2 da lontano."""
    from mathutils.bvhtree import BVHTree
    if interi and quale == 2 and len(p['T']) < 400 and np.linalg.norm(np.ptp(p['P'][p['T']].reshape(-1, 3), 0)) < 3.5: return p  # un barile da solo pesa già poco e la sua forma è tutto
    P, T = p['P'], p['T']; fo = np.isin(p['K'][T[:, 0]], FOGLIE); misura = np.linalg.norm(P[T].reshape(-1, 3).max(0) - P[T].reshape(-1, 3).min(0)); esce = []; S = T[~fo]
    if intero is not None: esce.append(dict(p, T=T[intero])); S = T[~fo & ~intero]
    if nave:
        te = p['K'][S[:, 0]] == 2; R, fatti = vele(p, S[te], quale); esce.append(dict(p, T=R)); stemma, resto = posa(p, S[te][~fatti], R, .02 if quale == 1 else .05); esce.append(stemma); S = np.concatenate([S[~te], resto])
    fiori = None
    if fo.mean() > .3 and quale == 2:
        c = p['A'][S, :3].mean(1); m = (p['K'][S[:, 0]] == 0) & (c[:, 0] > c[:, 1] * 1.6) & (c[:, 2] > c[:, 1] * 1.1); fiori = S[m] if m.sum() > 20 else None; S = S[~m] if fiori is not None else S
    ta = p['K'][S[:, 0]] == 33; esce.append(dict(p, T=S[ta])); S = S[~ta]
    pe = p['K'][S[:, 0]] == 25
    if interi and quale == 2 and pe.any():  # i pesci stesi: restano tutti, ognuno con le sue sei punte
        F = S[pe]; S = S[~pe]; k = pezzi(P, F); R = []
        for c in range(k.max() + 1):
            u = np.unique(F[k == c]); X = P[u] - P[u].mean(0); X = X @ np.linalg.svd(X, full_matrices=False)[2].T; e = [(u[X[:, j].argmin()], u[X[:, j].argmax()]) for j in range(3)]; m = P[u].mean(0)
            for t in ((e[0][a], e[1][b], e[2][d_]) for a in (0, 1) for b in (0, 1) for d_ in (0, 1)):
                Q = P[list(t)]; R.append(t if np.cross(Q[1] - Q[0], Q[2] - Q[0]) @ (Q.mean(0) - m) > 0 else t[::-1])
        esce.append(dict(p, T=np.array(R, F.dtype)))  # la testa di un tronco segato porta una figura intera: non si tocca
    if len(S):
        if nave and quale == 2:  # da lontano la grata del boccaporto è un foglio bruno dentro la sua cornice: il buio di sotto, senza grata, taglia le assi del ponte e sembra accartocciato
            buio = S[(p['A'][S[:, 0], :3].max(1) < .1) & (p['N'][S[:, 0], 1] > .95) & (p['K'][S[:, 0]] == 0)]; u = np.unique(buio)
            if len(u): P = P.copy(); A = p['A'].copy(); P[u, 1] += .055; A[u, :3] = (.27, .17, .11); p = dict(p, P=P, A=A)
        if len(S) < 60000 and p['pose'] is None and not nascosti and nave:
            v_, k = in_vista(P, S), pezzi(P, S); intero_ = np.bincount(k, p['K'][S[:, 0]] == 17) == np.bincount(k)  # un masso resta tutto o sparisce: tolte le facce nascoste non è più chiuso e il decimatore lo strappa
            S = S[v_ | (not nave) & intero_[k] & (np.bincount(k, v_) > 0)[k]]
        k = pezzi(P, S); X = P[S].reshape(-1, 3); kk = np.repeat(k, 3); lo, hi = np.full((k.max() + 1, 3), 1e9), np.full((k.max() + 1, 3), -1e9); np.minimum.at(lo, kk, X); np.maximum.at(hi, kk, X); gr = np.linalg.norm(hi - lo, axis=1); tieni = gr[k] > piccoli * (cura if quale == 2 else 1) * (min(misura * .018, .30) if quale == 1 else np.where(interi & (p['K'][S[:, 0]] != 22), min(misura * .045, .75), min(misura * .065, .7 if nave else 1.1)) if misura > 5.5 else misura * .15)
        for q in fanali: tieni |= ((np.maximum(np.maximum(lo - q, q - hi), 0).max(1) < (.50 if interi else .30)) & (nave | (((lo + hi) / 2 - q)[:, 1] < .60)))[k] & (gr[k] < 2)  # l'asta e la cupola restano: senza, la lanterna è sospesa in aria
        if nave and quale == 2 and len(u): b0, b1 = P[u].min(0), P[u].max(0); tieni |= ((np.maximum(np.maximum(lo - b1, b0 - hi), 0).max(1) < .1) & (lo > b0 - .2).all(1) & (hi < b1 + .2).all(1) & (gr > (b1 - b0).max() * .6) & (np.bincount(k) >= 2) & (np.ptp(np.stack([lo, hi]), 0)[:, 1] > .1))[k]
        if nave and quale == 2: tieni |= (gr[k] > .6) & (p['K'][S[:, 0]] == 3)  # i cannoni: senza, la murata è un muro
        if not nave and quale == 2:  # una canna senza affusto resta sospesa in aria: ciò che le sta sotto e di fianco resta con lei
            ferro = np.bincount(k, p['K'][S[:, 0]] == 3) == np.bincount(k); e_ = np.sort(hi - lo, 1)
            for c in np.nonzero((np.bincount(k, tieni) > 0) & ferro & (gr > 1.6) & (gr < 4) & ((hi - lo)[:, 1] < .8) & (e_[:, 0] > .35))[0]:
                m = (lo + hi) / 2; tieni |= ((m > lo[c] - (.1, .75, .1)) & (m < hi[c] + .1)).all(1)[k] & (gr > .45)[k] & (gr < 2)[k] & (p['K'][S[:, 0]] != 3)
        if interi and quale == 2: tieni |= ((np.bincount(k, p['K'][S[:, 0]] == 3) == np.bincount(k)) & (gr > .45) & ((hi - lo)[:, 1] > .95 * gr))[k]  # i montanti di una ringhiera: senza, l'anello è sospeso
        if interi and quale == 2 and p['pose'] is None:  # una cosa non resta a metà: la finestrella con il suo davanzale, l'insegna con i tiranti, la fila di scandole tutta
            r_ = np.bincount(k, tieni) > 0; G = np.nonzero(r_ & (gr < 1.4))[0]; al = min(misura * .045, .75)
            m_ = np.bincount(k); K_ = np.zeros(len(m_), int); K_[k] = p['K'][S[:, 0]]
            for giro in range(6):  # dal secondo giro si allarga solo ai pezzi uguali: le altre scandole della fila
                nuovi = [e_ for e_ in np.nonzero(~r_ & (gr > max(al * .55, .42)))[0] if len(G) and (((lo[G] - .04 < hi[e_]) & (hi[G] + .04 > lo[e_])).all(1) & ((giro == 0) | (K_[G] == K_[e_]) & (m_[G] == m_[e_]) & (m_[e_] < 12))).any()]
                if not nuovi: break
                r_[nuovi] = True; G = np.array(nuovi)
            tieni = tieni | r_[k]
        if not nave and p['pose'] is None:  # ciò che riempie un telaio che resta, resta anche lui: una cassa senza le sue tavole è uno scheletro
            r_ = np.bincount(k, tieni) > 0; G = np.nonzero(r_ & (gr < 3))[0]
            for e_ in np.nonzero(~r_ & (gr > .3))[0]:
                if len(G) and ((lo[G] - .04 < lo[e_]) & (hi[G] + .04 > hi[e_])).all(1)[gr[G] < gr[e_] * 1.4].any(): r_[e_] = True
            tieni = r_[k]
        if tieni.sum() > 40: tolti = S[~tieni]; S = S[tieni]; p = tinge(p, S, tolti) if not nave and p['pose'] is None else p; P = p['P']
        if len(S) < 60000 and p['pose'] is None and not nascosti and not nave:
            # dopo aver tolto i pezzetti: ciò che le scandole coprivano adesso si vede
            v_, k = in_vista(P, S, interi), pezzi(P, S); intero_ = np.bincount(k, p['K'][S[:, 0]] == 17) == np.bincount(k)  # un masso resta tutto o sparisce: tolte le facce nascoste non è più chiuso e il decimatore lo strappa
            ar = np.linalg.norm(np.cross(P[S[:, 1]] - P[S[:, 0]], P[S[:, 2]] - P[S[:, 0]]), axis=1); quasi = interi & (np.bincount(k, ar * v_) > .7 * np.bincount(k, ar))  # un muro resta intero anche dietro a ciò che gli si appoggia: ritagliato, da lontano si buca
            n_ = np.bincount(k); intero_ |= interi & (n_ > 24) | (np.bincount(k, p['K'][S[:, 0]] == 3) == n_) & (n_ > 24)  # cupole, cantonali e cerchi di ferro: ritagliati fanno denti e si interrompono
            if misura < 1 and quale == 1: intero_ |= (n_ > 500) & (np.bincount(k, p['K'][S[:, 0]] == 1) == n_) & (np.bincount(k, v_) > .8 * n_)  # le doghe di un secchio: tolte quelle sotto il pelo dell'acqua, sopra restano fessure
            S = S[v_ | quasi[k] | intero_[k] & (np.bincount(k, v_) > 0)[k]]
        k = pezzi(P, S, np.where(p['K'][:, None] == 2, np.sign(p['N'] @ np.array([.31, .17, .93]))[:, None], 0)); n = np.bincount(k);  # le due facce di una vela sono due pezzi: saldate insieme non si semplificano
        if misura < 1 and quale == 2 and not nave and p['pose'] is None:  # il secchio di lontano ha pochi lati e i suoi spigoli bucherebbero il cerchio di ferro: il cerchio si allarga un poco
            P = P.copy()
            for c in np.nonzero((n > 60) & (np.bincount(k, p['K'][S[:, 0]] == 3) == n))[0]:
                q = tondo(P, S[k == c]); u = np.unique(S[k == c])
                if q and np.ptp([x[0] for x in q[2]]) < .3 * max(x[1] for x in q[2]): X = P[u] - q[0]; X = X - np.outer(X @ q[1], q[1]); P[u] += X * .05
            p = dict(p, P=P)
        quota = .40 if quale == 1 else .13; minimo = 24; esce.append(dict(p, T=S[n[k] <= minimo]))  # scatole e assi hanno già il minimo: togliendo ancora si rompono
        area = lambda P, T: np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1).sum()
        via, giri, fasce = set(), {}, {}
        if not nave and p['pose'] is None and len(n) < 900:
            giri = {c: q for c in np.nonzero(n >= 16)[0] for q in [tondo(P, S[k == c])] if q}
            if quale == 2:  # i cerchi attorno a una pancia non sono più pezzi: se ne dipingono al massimo due, gli altri spariscono interi
                punti = {e: np.unique(np.round(P[S[k == e]].reshape(-1, 3), 4), axis=0) for e in range(len(n))}
                for c, (ce, a, an) in giri.items():
                    if c in via or len(orlo(saldati(P, S[k == c])[1])): continue
                    h = np.unique(np.round([q[0] for q in an], 4)); r = np.array([max(q[1] for q in an if abs(q[0] - x) < 2e-4) for x in h]); stretti = []
                    for e, X in punti.items():
                        if e == c or e in via or len(X) < 10: continue
                        x = (X - ce) @ a; ra = np.linalg.norm(X - ce - np.outer(x, a), axis=1) / np.maximum(np.interp(x, h, r), 1e-6); m = np.linalg.norm(X.mean(0) - ce - a * ((X.mean(0) - ce) @ a))
                        if m < r.max() * .15 and x.min() > h[0] - .02 * r.max() and x.max() < h[-1] + .02 * r.max() and np.ptp(x) < np.ptp(h) * .3 and ra.min() > .84 and ra.max() < 1.22: stretti.append((x.min(), x.max(), e))
                    if stretti and c not in via:
                        via |= {e for _, _, e in stretti}; m = (h.min() + h.max()) / 2; ferri = [q for q in stretti if (p['K'][S[k == q[2]][:, 0]] == 3).all()] or stretti; scelti = [min(L, key=lambda q: abs(q[0] - m)) for L in ([q for q in ferri if (q[0] + q[1]) / 2 < m], [q for q in ferri if (q[0] + q[1]) / 2 >= m]) if L]; fasce[c] = [(x0, x1, (np.unique(S[k == e]),)) for x0, x1, e in scelti]
        if via: n = n.copy(); esce[-1] = dict(p, T=S[(n[k] <= minimo) & ~np.isin(k, list(via))])
        for c in np.nonzero(n > minimo)[0]:  # ogni pezzo per conto suo: se perde ingombro o superficie, si toglie di meno
            if c in via: continue
            T1 = S[k == c]; X = P[T1].reshape(-1, 3); d = np.linalg.norm(np.ptp(X, 0)); scafo = (nave or casa) and d > misura * .3; r = max((.40 if scafo else quota) * (1.5 if d > misura * .5 else 1), (14 if misura > 5.5 or quale == 1 else 10) / len(T1)); buono = None; pietra = (p['K'][T1[:, 0]] == 17).all() and len(T1) > 40 and p['pose'] is None and not nave; tela = (p['K'][T1[:, 0]] == 2).all(); sasso = tela or (p['K'][T1[:, 0]] == 17).all(); lasco = sasso or (misura < 5.5 and quale == 2)  # sulle rocce e sulle cose piccole da lontano si può sbagliare di più
            z_ = np.ptp(X, 0)
            if interi and pietra and len(T1) <= 200 and z_[1] > 2 * max(z_[0], z_[2]): esce.append(dict(p, T=T1)); continue  # le pietre d'angolo e le colonne: diradate diventano schegge
            if pietra and not len(orlo(saldati(P, T1)[1])): buono = scorza(p, T1, *((9, 9) if len(T1) > 300 else (5, 7) if len(T1) > 130 else (4, 5)) if quale == 2 else (26, 22) if len(T1) > 1000 and interi else (16, 14) if len(T1) > 300 else (6, 8)) if len(T1) > (40 if quale == 2 else 80) else dict(p, T=T1); r = 1 if buono else r
            if c in giri: buono = botte(p, T1, giri[c], 10 if misura < 2 else 8 if d > misura * .25 else 6, fasce.get(c, [])) if quale == 2 and (max(q[2] for q in giri[c][2]) < 14 or c in fasce) and not coppa(giri[c][2], d) else (dict(p, T=T1) if quale == 2 and d > misura * .3 and len(T1) < (560 if interi else 500) else meta(p, T1, giri[c]) if quale == 2 else None) or (dict(p, T=T1) if quale == 1 and (len(T1) < (400 if interi else 150) or misura < 1 and len(T1) < 700 and any(abs(a[0] - b[0]) < d * .03 and abs(a[1] - b[1]) > d * .02 for a in giri[c][2] for b in giri[c][2] if min(a[2], b[2]) > 15) or d > misura * .25 and len(T1) < 700) else None); buono = buono if buono is None or c in fasce or somiglia(P, T1, buono['P'], buono['T']) > .86 else None; buono = dict(p, T=T1) if interi and buono is None and quale == 2 and len(T1) <= (130 if coppa(giri[c][2], d) else 80) else buono; r = 1 if buono else r
            if interi and c in giri and len(T1) < 200 and abs(giri[c][1][1]) > .9 and min(q[1] for q in giri[c][2]) > .1 and d > 2: buono = dict(p, T=T1)  # la bocca di una ciminiera: diradata diventa una stella
            if interi and buono is None and not sasso and c not in giri and len(T1) <= 130 and d > 2: buono = dict(p, T=T1)  # un muro con le sue finestre: diradato, chiude i vani
            if interi and tela and np.ptp(p['A'][T1, :3].mean(-1)) > .4: buono = dict(p, T=T1)  # la bandiera porta un disegno: diradata, il teschio diventa una macchia
            while r < .95 and buono is None:
                q = sfoltisci(dict(p, T=T1), r); X2 = q['P']; ok = len(X2) and np.abs(np.r_[X2.min(0) - X.min(0), X2.max(0) - X.max(0)]).max() < d * (.05 if tela else .12 if sasso else .04 if lasco else .06) and ((.80 if interi and quale == 2 else .94) if tela else .70 if sasso else .88 if lasco else .90) < area(X2, q['T']) / area(P, T1) < 1.12 and fedele(p, T1, q, d * (.02 if quale == 1 or scafo else .04) * (2.5 if lasco else 1) * (.2 if scafo else 1), sasso, .008 if scafo else .025 if nave else .10); buono = q if ok and strappi(P, T1, X2, q['T']) < d * (.08 if interi and tela and quale == 2 else .04) and (tela or somiglia(P, T1, X2, q['T']) > (.93 if quale == 1 else .92 if d > misura * .8 else .84)) else None; r *= 1.7
            esce.append(buono or dict(p, T=T1))
    T_ = None
    if fo.any():  # le fronde: se ne tengono meno, più grandi, così la chioma non si svuota
        F = T[fo]; k = pezzi(P, F); n = k.max() + 1; r = np.random.RandomState(seme).permutation(n); quota, cresce = ((.55, 1.25) if quale == 1 else (.38, 1.5) if misura < 3.5 else (.28, 1.6)) if n > 45 else ((.75, 1.12) if quale == 1 else (.5, 1.4)) if n > 6 else (1, 1); quota, cresce = 1 - (1 - quota) * piccoli, 1 + (cresce - 1) * piccoli; F = F[r[k] < max(1, n * quota)]; k = pezzi(P, F); v = np.zeros(len(P), int); v[F.reshape(-1)] = np.repeat(k, 3); u = np.unique(F); c = np.zeros((k.max() + 1, 3)); m = np.bincount(v[u], minlength=len(c))[:, None]; np.add.at(c, v[u], P[u]); c /= np.maximum(m, 1); P2 = P.copy(); P2[u] = c[v[u]] + (P[u] - c[v[u]]) * cresce; esce.append(dict(p, P=P2, T=F)); T_ = F
    if fiori is not None and len(fiori):  # solo dove è rimasto un rametto: da lontano di ogni fiore restano due petali, più grandi: è il colore che fa riconoscere la pianta
        F = fiori; k = pezzi(P, F); F = F[np.isin(k % 5, (0, 2))]; k = pezzi(P, F); b_ = BVHTree.FromPolygons(P.tolist(), T_.tolist()) if T_ is not None else None; q = np.zeros(k.max() + 1, bool); q[k] = [b_ is None or b_.find_nearest(tuple(x))[3] < .07 for x in P[F].mean(1)]; F = F[q[k]]; k = pezzi(P, F); P2 = P.copy(); u = np.unique(F); v = np.zeros(len(P), int); v[F.reshape(-1)] = np.repeat(k, 3); c = np.zeros((k.max() + 1, 3)); np.add.at(c, v[u], P[u]); c /= np.bincount(v[u])[:, None]; P2[u] = c[v[u]] + (P[u] - c[v[u]]) * 2.2; esce.append(dict(p, P=P2, T=F))
    return unisci(esce)

def senza_doppie(p):
    """Due facce nello stesso posto sfarfallano: ne resta una, tanto si vede dai due lati."""
    T = p['T']; w = np.unique(np.round(p['P'], 3), axis=0, return_inverse=True)[1].reshape(-1); F = np.sort(w[T], 1); vive = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]); T, F = T[vive], F[vive]; return dict(p, T=T[np.sort(np.unique(F, axis=0, return_index=True)[1])])
DA = np.array([(np.sin(g) * np.cos(h), np.sin(h), np.cos(g) * np.cos(h)) for h, n in ((-.25, 4), (.12, 8), (.6, 6), (1.2, 3)) for g in np.arange(n) / n * 2 * np.pi + h])
def confronta(L, n=44):
    """Guarda i livelli da 21 direzioni, a raggi. Per ogni livello lontano: quanta parte del modello è bucata (il raggio che da vicino lo toccava passa oltre) e quanto la sagoma coincide, dal lato peggiore."""
    from mathutils.bvhtree import BVHTree
    X = L[0][0][L[0][1]].reshape(-1, 3); c, m = (X.min(0) + X.max(0)) / 2, np.linalg.norm(np.ptp(X, 0)); V = [BVHTree.FromPolygons(P.tolist(), T.tolist()) for P, T in L]; fuori = [[] for _ in L]; q = (np.arange(n) + .5) / n - .5
    for D in DA:
        r = unit(np.cross((0, 1, 0), D)); s = np.cross(D, r); o = c + D * m + (q[:, None, None] * r + q[None, :, None] * s).reshape(-1, 3) * m
        for v, x in zip(V, fuori): x.append([(lambda h: h[3] if h[0] is not None else 9e9)(v.ray_cast(tuple(p), tuple(-D))) for p in o])
    A = np.array(fuori) / m; su = A[0] < 9; buco, sagoma = [], []
    for B in A[1:]:
        g = (su & (B > A[0] + .06)).reshape(len(DA), n, n); g = g & np.roll(g, 1, 1) & np.roll(g, 1, 2) & np.roll(np.roll(g, 1, 1), 1, 2); buco.append(float(max(g.sum((1, 2)) / np.maximum(su.sum(1), 1)))); b = B < 9; sagoma.append(float(((b & su).sum(1) / np.maximum((b | su).sum(1), 1)).min()))
    return buco, sagoma
def leggero(p, q, **k):
    """Il livello q. Se si apre un buco o la sagoma non è più quella, si toglie di meno: prima restano i pezzetti, poi anche ciò che sembrava nascosto."""
    prove = []; foglie = np.isin(p['K'][p['T'][:, 0]], FOGLIE).mean() > .3; giusta = ((.72, .55) if foglie else (.93, .86))[q - 1]; largo = 1. if foglie else (.012, .03)[q - 1]
    for f, n in ((1., False), (1., True), (.5, True), (.25, True), (0., True)):
        r = livello(p, q, piccoli=f, nascosti=n, **k)
        if r is None: continue
        if k.get('nave') or p['pose'] is not None and len(p['T']) > 12000: return r
        (b,), (s_,) = confronta([(p['P'], p['T']), (r['P'], r['T'])]); prove.append((max(b / largo - 1, 0) + max(giusta - s_, 0) * 8, len(prove), r))
        if prove[-1][0] <= 0: break
    if prove and prove[-1][0] > .15 and len(p['T']) < 600: return p  # redini, attrezzi sottili: sono già leggeri, togliere ancora li fa sparire
    return min(prove, key=lambda x: x[:2])[2] if prove else None
def brilla(A):
    """Quanta luce manda di notte ogni punto della medusa: tutta nelle strisce lilla, un terzo nei tentacoli chiari, quasi niente altrove."""
    g = A[:, 1] ** 2; return np.clip((g - .02) / .09, .05, 1) * np.interp(g, [.15, .25], [1, .34])
class Glb:
    def __init__(s, luce=False): s.luce = luce; s.b = []; s.n = 0; s.v = []; s.a = []; s.m = []; s.nodi = []; s.me = []; s.an = []
    def acc(s, a, tipo, comp, meta=False, norm=False, target=None):
        g = a.tobytes(); g += b'\0' * (-len(g) % 4); d = dict(buffer=0, byteOffset=s.n, byteLength=a.nbytes); d.update(dict(target=target) if target else {}); s.v.append(d); s.b.append(g); s.n += len(g); r = dict(bufferView=len(s.v) - 1, componentType=comp, count=len(a), type=tipo); r.update(dict(min=np.atleast_1d(a.min(0)).tolist(), max=np.atleast_1d(a.max(0)).tolist()) if meta else {}); r.update(dict(normalized=True) if norm else {}); s.a.append(r); return len(s.a) - 1
    def nodo(s, nome, parti, durata=None, gira=True, tempi=None):
        prim = []; quadri = 0; tri = 0
        for dove, p in parti.items():
            if p is None or not len(p['T']): continue
            KT = p['K'][p['T'][:, 0]]; fatte = [('Luce' if dove == 'luci' else 'Brace', p['T'], -1)] if dove in ('luci', 'brace') else [(NOMI.get(int(m), f'T{m:02d}'), p['T'][KT == m], int(m)) for m in np.unique(KT)]
            for mat, T, m in fatte: tri += len(T); prim.append(s.pezzo(p, mat, T, m)); quadri = len(p['pose'][0]) if p['pose'] is not None else quadri
        me = dict(primitives=prim, name=nome)
        if quadri: me['weights'] = [0.] * quadri; me['extras'] = dict(targetNames=[f'posa{i:02d}' for i in range(quadri)])
        s.me.append(me); s.nodi.append(dict(mesh=len(s.me) - 1, name=nome))
        if quadri:
            passi = quadri - 1 if gira else quadri; ch = np.arange(passi + (1 if gira else 0)); t = np.array(tempi, '<f4') if tempi else (ch / (passi if gira else passi - 1) * durata).astype('<f4'); w = np.zeros((len(ch), quadri), '<f4'); w[np.arange(len(ch)), ch % passi] = 1; s.an.append((s.acc(t, 'SCALAR', 5126, True), s.acc(w.reshape(-1), 'SCALAR', 5126), len(s.nodi) - 1))
        return tri
    def pezzo(s, p, nome, T, m):
        P, N = p['P'], p['N']; g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); T = np.where(((g * N[T].sum(1)).sum(1) < 0)[:, None], T[:, ::-1], T); A = p['A']; uv = np.clip(A[:, 4:6], .002, .998) if m in FOGLIE else A[:, 4:6] / np.array(SPANS[m] if 0 <= m < len(SPANS) else [1, 1])
        if m not in FOGLIE and m >= 0: uv = uv - np.floor(uv[T].reshape(-1, 2).min(0))
        riga = [P, N, uv, A[:, 6:8], A[:, :4], A[:, 8:]] + ([p['D'] / 2.6 + .5] if p['D'] is not None else []) + ([p['U'], p['Tg']] if 'U' in p else []); u0 = np.unique(T); H = np.round(np.concatenate([a[u0] for a in riga] + ([p['pose'][0][5 % len(p['pose'][0])][u0]] if p['pose'] is not None else []), 1), 4); _, primo, inv = np.unique(H, axis=0, return_index=True, return_inverse=True); u = u0[primo]; nuovo = np.zeros(len(P), int); nuovo[u0] = inv.reshape(-1); T = nuovo[T]; f = lambda a: a[u].astype('<f4')
        at = dict(POSITION=s.acc(f(P), 'VEC3', 5126, True, target=34962), NORMAL=s.acc(f(N), 'VEC3', 5126, target=34962), TEXCOORD_0=s.acc(f(uv), 'VEC2', 5126, target=34962), TEXCOORD_1=s.acc(f(A[:, 6:8]), 'VEC2', 5126, target=34962), TEXCOORD_2=s.acc(f(np.c_[A[:, 8], brilla(A) if s.luce else A[:, 8] * 0]), 'VEC2', 5126, target=34962), COLOR_0=s.acc((np.clip(A[u, :4], 0, 1) * 255).round().astype('u1'), 'VEC4', 5121, norm=True, target=34962))
        if p['D'] is not None: at['TEXCOORD_3'] = s.acc(f(p['D'] / 2.6 + .5), 'VEC2', 5126, target=34962)
        if 'U' in p: at.update(TEXCOORD_3=s.acc(f(p['U']), 'VEC2', 5126, target=34962), TANGENT=s.acc(f(p['Tg']), 'VEC4', 5126, target=34962))  # la pelle unica delle immagini cotte, e le tangenti calcolate su quella
        if nome not in s.m: s.m.append(nome)
        r = dict(attributes=at, indices=s.acc(T.reshape(-1).astype('<u4'), 'SCALAR', 5125, target=34963), material=s.m.index(nome))
        if p['pose'] is not None: r['targets'] = [dict(POSITION=s.acc((a[u] - P[u]).astype('<f4'), 'VEC3', 5126, True), NORMAL=s.acc((b[u] - N[u]).astype('<f4'), 'VEC3', 5126), **(dict(TANGENT=s.acc((p['poseT'][i][u] - p['Tg'][u, :3]).astype('<f4'), 'VEC3', 5126)) if 'poseT' in p else {})) for i, (a, b) in enumerate(zip(*p['pose']))]
        return r
    def scrivi(s, f, anima='passo'):
        g = dict(asset=dict(version='2.0', generator='unity.py'), scene=0, scenes=[dict(nodes=list(range(len(s.nodi))))], nodes=s.nodi, meshes=s.me, materials=[dict(name=m, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.8)) for m in s.m], accessors=s.a, bufferViews=s.v, buffers=[dict(byteLength=s.n)])
        if s.an: g['animations'] = [dict(name=anima, samplers=[dict(input=a, output=b, interpolation='LINEAR') for a, b, _ in s.an], channels=[dict(sampler=i, target=dict(node=n, path='weights')) for i, (_, _, n) in enumerate(s.an)])]
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + s.n) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', s.n, b'BIN\0') + b''.join(s.b))

def lampade(p):
    """Dove mettere le luci vere: i vetri accesi vicini ne fanno una sola. Posto, verso (zero se fa luce attorno), area."""
    P, N, gr = p['P'], p['N'], []
    for t in p['T']:
        a, b, c = P[t]; m = (a + b + c) / 3; n = np.cross(b - a, c - a); n = n if n @ N[t].sum(0) >= 0 else -n; ar = np.linalg.norm(n) / 2
        if ar < 1e-6: continue
        for g in gr:
            d = np.linalg.norm(g[0] / g[2] - m)
            if d < .7 or (d < 2.4 and g[1] @ n > .8 * np.linalg.norm(g[1]) * ar * 2): break
        else: g = [np.zeros(3), np.zeros(3), 0.]; gr.append(g)
        g[0] += m * ar; g[1] += n; g[2] += ar
    return [dict(posto=(p / a).round(3).tolist(), verso=((n / np.linalg.norm(n)).round(3).tolist() if np.linalg.norm(n) / 2 / a > .6 else [0, 0, 0]), area=round(float(a), 4)) for p, n, a in gr]
def senza(p, lo, hi):
    """Toglie i pezzi che stanno tutti dentro una scatola: la ruota piccola delle navi, perché il timoniere porta la sua."""
    P, T = p['P'], p['T']; k = pezzi(P, T); fuori = ((P[T] < lo) | (P[T] > hi)).any((1, 2)); return dict(p, T=T[np.bincount(k, fuori)[k] > 0])
POSTI = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'posti.json')
def fai(f, fuori):
    gruppo, nome = os.path.basename(os.path.dirname(f)), os.path.basename(f)[:-4]; h, parti = leggi(f); po = dict(json.load(open(POSTI, encoding='utf8')).get(f'{gruppo}/{nome}', {})); ru = po.pop('ruota', None); parti = {k: senza(p, *np.array(ru)) if ru and k == 'corpo' else p for k, p in parti.items()}; g = Glb(nome.startswith('medusa')); att = nome.endswith(('_attacco', '_colpo')); base = nome.rstrip('0123456789').replace('_attacco', ''); tempi = h.get('tempi'); du = tempi[-1] if tempi else 3. if att else DURATE.get(base, 2.); tri = []
    if gruppo == 'navi': parti['corpo'] = punte(parti['corpo'])
    else: parti = {k: senza_doppie(p) for k, p in parti.items()}
    chiuso = pozzo(parti['corpo']) if gruppo == 'navi' and not nome.startswith('relitto') else None
    fatti = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', gruppo, 'lontani', f'{nome}.{q}.bin') for q in (1, 2)]  # chi ha i livelli fatti a mano usa quelli
    for q in (0, 1, 2):
        L = {k: (p if q == 0 or k in ('luci', 'brace') else None if k == 'dentro' else roccia(p, p['T'], q) if gruppo == 'terreno' and nome.startswith(('scogli', 'masso')) else leggero(p, q, intero=chiuso if k == 'corpo' else None, nave=k == 'corpo' and gruppo == 'navi' and not nome.startswith('relitto'), interi=gruppo in ('mare', 'edifici'), cura=CURA.get(nome.rstrip('0123456789'), 1.), fanali=[q['posto'] for q in lampade(parti['luci']) if q['verso'] == [0, 0, 0]] if gruppo in ('navi', 'edifici', 'mare') and 'luci' in parti else (), casa=nome.startswith('magazzino'))) for k, p in parti.items()}; L = {k: senza_doppie(p) for k, p in leggi(fatti[q - 1])[1].items()} if q and os.path.exists(fatti[q - 1]) else L; tri.append(g.nodo(f'{nome}_LOD{q}', L, du, not att, tempi))
    gruppo = 'mostri' if att else gruppo; g.scrivi(os.path.join(fuori, gruppo, nome + '.glb'), 'attacco' if att else 'passo'); lo = np.min([p['P'].min(0) for p in parti.values()], 0); hi = np.max([p['P'].max(0) for p in parti.values()], 0); r = dict(file=f'{gruppo}/{nome}.glb', triangoli=tri, da=lo.round(3).tolist(), a=hi.round(3).tolist(), materie=g.m, luci=lampade(parti['luci']) if 'luci' in parti else [])
    if po: r['posti'] = po
    if g.luce: r['notte'] = dict(emissione=dict(dove='UV2.y', fondo=[.008, .10, .60], vivo=[.11, .56, 1.], forza=1.35, minimo=.022), acqua=dict(colore=[.012, .20, .62], raggio=7.5, forza=.11), lume=dict(posto=[0, 2.2, 0], colore=[.08, .40, 1.], raggio=14))
    if h.get('fuochi'): r['fuochi'] = h['fuochi']
    if g.an: r['animazione'] = dict(nome='attacco' if att else 'passo', secondi=du, pose=len(tempi) if tempi else 16 if att else 17, gira=not att)
    if h.get('colpi'): r['colpi'] = h['colpi']; r['animazione']['tempi'] = tempi
    if h.get('nave'): r['nave'] = h['nave']
    print(nome, tri, os.path.getsize(os.path.join(fuori, gruppo, nome + '.glb')) // 1024, 'KB', flush=True); return f'{gruppo}/{nome}', r
if __name__ == '__main__':
    
    if 'unisci' in sys.argv:
        c = sys.argv[-1]; D = {}
        for f in sorted(glob.glob(os.path.join(c, 'scheda_*.json'))): D.update(json.load(open(f, encoding='utf8'))); os.remove(f)
        json.dump(dict(sorted(D.items())), open(os.path.join(c, 'modelli.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False); print(len(D), 'modelli'); sys.exit()
    a = sys.argv[sys.argv.index('--') + 1:]; scheda = next((q[7:] for q in a if q.startswith('scheda=')), 'modelli.json'); a = [q for q in a if not q.startswith('scheda=')]; fuori = a[0]; L = [f for q in a[1:] for f in (sorted(glob.glob(os.path.join(q, '**', '*.bin'), recursive=True)) if os.path.isdir(q) else [q])]; e = os.path.join(fuori, scheda); D = json.load(open(e, encoding='utf8')) if os.path.exists(e) else {}
    for f in L:
        k, r = fai(f, fuori); D[k] = r; json.dump(dict(sorted(D.items())), open(e, 'w', encoding='utf8'), indent=1, ensure_ascii=False)
