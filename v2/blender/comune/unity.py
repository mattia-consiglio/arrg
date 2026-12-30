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
def in_vista(P, T):
    """I triangoli che da fuori si vedono: da ognuno parte un raggio in tante direzioni, e almeno uno esce."""
    from mathutils.bvhtree import BVHTree
    b = BVHTree.FromPolygons(P.tolist(), T.tolist()); k = np.arange(26) + .5; y = 1 - 1.3 * k / 26; a = k * 2.39996; D = np.stack([np.sqrt(1 - y * y) * np.cos(a), y, np.sqrt(1 - y * y) * np.sin(a)], 1); X = P[T]; c = X.mean(1); n = unit(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0])); r = np.zeros(len(T), bool)
    for i in range(len(T)):
        for q in [c[i], X[i, 0] * .8 + c[i] * .2, X[i, 1] * .8 + c[i] * .2]:
            for d in D:
                if b.ray_cast(tuple(q + n[i] * (.004 if d @ n[i] > 0 else -.004)), tuple(d))[0] is None: r[i] = True; break
            if r[i]: break
    return r
def sfoltisci(p, quota, guscio=None):
    """Meno triangoli con la stessa pelle: Blender toglie, poi ogni triangolo nuovo riprende grana, colore e movimento da quello vecchio più vicino."""
    import bpy
    from mathutils.bvhtree import BVHTree
    P, T = p['P'], p['T']; U, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); F = w.reshape(-1)[T]; buoni = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[buoni]; T = T[buoni]
    if guscio is None:
        me = bpy.data.meshes.new('q'); me.from_pydata(U.tolist(), [], F.tolist()); me.validate(); o = bpy.data.objects.new('q', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = quota; m.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = e.to_mesh(); R = np.zeros(len(r.vertices) * 3, np.float32); r.vertices.foreach_get('co', R); R = R.reshape(-1, 3).astype(float); r.calc_loop_triangles(); Z = np.zeros(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get('vertices', Z); Z = Z.reshape(-1, 3); e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    else: R, Z = guscio
    b = BVHTree.FromPolygons(P.tolist(), T.tolist()); X = R[Z]; g = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); ok = np.linalg.norm(g, axis=1) > 1e-9; Z, X, g = Z[ok], X[ok], unit(g[ok]); c = X.mean(1); gs = unit(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])); src = np.zeros(len(Z), int); lar = np.linalg.norm(X - c[:, None], axis=2).max(1)
    for i in range(len(Z)):
        q = b.find_nearest(tuple(c[i])); best = q[2]; L = b.find_nearest_range(tuple(c[i]), q[3] + lar[i] * .25)
        if len(L) > 1: best = max(L[:60], key=lambda h: abs(float(gs[h[2]] @ g[i])) - 1.5 * h[3] / (lar[i] + 1e-6))[2]
        src[i] = best
    def bari(Y, t):
        A, B, C = P[T[t, 0]], P[T[t, 1]], P[T[t, 2]]; u, v, s = B - A, C - A, Y - A; uu, vv, uv, su, sv = (u * u).sum(-1), (v * v).sum(-1), (u * v).sum(-1), (s * u).sum(-1), (s * v).sum(-1); de = np.maximum(uu * vv - uv * uv, 1e-14); b1 = (vv * su - uv * sv) / de; b2 = (uu * sv - uv * su) / de; return np.stack([1 - b1 - b2, b1, b2], -1)
    stretto = lambda W: (lambda q: q / np.maximum(q.sum(-1, keepdims=True), 1e-9))(np.clip(W, 0, 1)); mix = lambda a, t, W: (a[T[t]] * W[..., None]).sum(-2)
    t = np.repeat(src, 3); Y = X.reshape(-1, 3); W = np.clip(bari(Y, t), -8, 8); W = W / W.sum(-1, keepdims=True); S = stretto(W); N = unit(mix(p['N'], t, S)); gg = np.repeat(g, 3, 0); gg = np.where((gg * N).sum(1, keepdims=True) < 0, -gg, gg); N = np.where((gg * N).sum(1, keepdims=True) < .35, gg, N); A = mix(p['A'], t, S); A[:, 4:6] = mix(p['A'][:, 4:6], t, W); A[:, 8] = np.round(p['A'][T[t, 0], 8]); pose = None
    if p['pose'] is not None:
        h = [b.find_nearest(tuple(q)) for q in R]; ht = np.array([q[2] for q in h]); hw = stretto(bari(np.array([q[0][:] for q in h]), ht)); rest = R - mix(P, ht, hw); PP = np.stack([mix(q, ht, hw) + rest for q in p['pose'][0]]); pose = (PP[:, Z.reshape(-1)], np.stack([unit(mix(q, t, S)) for q in p['pose'][1]]))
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
def roccia(p, T, quale):
    """Scogli e scogliere: il decimatore apre i massi, quindi da lontano ognuno diventa la sua buccia. Si toglie un masso solo se non si vede affatto; il prato in cima, le pareti e i ciuffi restano com'erano, così l'erba finisce dove finisce la pietra."""
    P = p['P']; k = pezzi(P, T); visto = np.bincount(k, in_vista(P, T)) > 0; fuori = []
    for c in np.nonzero(visto)[0]:
        T1 = T[k == c]; _, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); F = w.reshape(-1)[T1]; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); chiuso = (np.unique(e, axis=0, return_counts=True)[1] > 1).mean() > .99; giri, fette = ((16, 14) if quale == 1 else (8, 9)) if len(T1) > 400 else ((6, 8) if quale == 1 else (4, 6))
        if not chiuso or len(T1) <= 2 * fette * (giri - 1): fuori.append(dict(p, T=T1)); continue
        q = sfoltisci(dict(p, T=T1), 1, guscio(P, T1, giri, fette)); Y = q['P']; X = Y[q['T']]; g = np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]); m = X.mean(1) - (Y.min(0) + Y.max(0)) / 2; g = np.where((g * m).sum(1)[:, None] < 0, -g, g); _, w = np.unique(np.round(Y, 4), axis=0, return_inverse=True); w = w.reshape(-1); n = np.zeros((w.max() + 1, 3)); [np.add.at(n, w[q['T'][:, i]], g) for i in range(3)]; A = q['A'].copy(); co = np.zeros((len(n), 4)); np.add.at(co, w, A[:, :4]); A[:, :4] = (co / np.bincount(w)[:, None])[w]; fuori.append(dict(q, N=unit(n)[w], A=A))  # luce e colori morbidi, come da vicino
    return unisci(fuori)
def livello(p, quale, seme=3, intero=None, nave=False, fanali=(), casa=False):
    """1 da media distanza, 2 da lontano."""
    P, T = p['P'], p['T']; fo = np.isin(p['K'][T[:, 0]], FOGLIE); misura = np.linalg.norm(P[T].reshape(-1, 3).max(0) - P[T].reshape(-1, 3).min(0)); esce = []; S = T[~fo]
    if intero is not None: esce.append(dict(p, T=T[intero])); S = T[~fo & ~intero]
    if nave:
        te = p['K'][S[:, 0]] == 2; R, fatti = vele(p, S[te], quale); esce.append(dict(p, T=R)); stemma, resto = posa(p, S[te][~fatti], R, .02 if quale == 1 else .05); esce.append(stemma); S = np.concatenate([S[~te], resto])
    if len(S):
        if nave and quale == 2:  # da lontano la grata del boccaporto è un foglio bruno dentro la sua cornice: il buio di sotto, senza grata, taglia le assi del ponte e sembra accartocciato
            buio = S[(p['A'][S[:, 0], :3].max(1) < .1) & (p['N'][S[:, 0], 1] > .95) & (p['K'][S[:, 0]] == 0)]; u = np.unique(buio)
            if len(u): P = P.copy(); A = p['A'].copy(); P[u, 1] += .055; A[u, :3] = (.27, .17, .11); p = dict(p, P=P, A=A)
        S = S[in_vista(P, S)] if len(S) < 60000 and p['pose'] is None else S
        k = pezzi(P, S); X = P[S].reshape(-1, 3); kk = np.repeat(k, 3); lo, hi = np.full((k.max() + 1, 3), 1e9), np.full((k.max() + 1, 3), -1e9); np.minimum.at(lo, kk, X); np.maximum.at(hi, kk, X); gr = np.linalg.norm(hi - lo, axis=1); tieni = gr[k] > (min(misura * .018, .30) if quale == 1 else min(misura * .065, .7 if nave else 1.1) if misura > 5.5 else misura * .15)
        for q in fanali: tieni |= (np.maximum(np.maximum(lo - q, q - hi), 0).max(1) < .30)[k] & (gr[k] < 2)  # l'asta e la cupola restano: senza, la lanterna è sospesa in aria
        if nave and quale == 2 and len(u): b0, b1 = P[u].min(0), P[u].max(0); tieni |= ((np.maximum(np.maximum(lo - b1, b0 - hi), 0).max(1) < .1) & (lo > b0 - .2).all(1) & (hi < b1 + .2).all(1) & (gr > (b1 - b0).max() * .6) & (np.bincount(k) >= 2) & (np.ptp(np.stack([lo, hi]), 0)[:, 1] > .1))[k]
        if nave and quale == 2: tieni |= (gr[k] > .6) & (p['K'][S[:, 0]] == 3)  # i cannoni: senza, la murata è un muro
        if tieni.sum() > 40: S = S[tieni]
        k = pezzi(P, S, np.where(p['K'][:, None] == 2, np.sign(p['N'] @ np.array([.31, .17, .93]))[:, None], 0)); n = np.bincount(k);  # le due facce di una vela sono due pezzi: saldate insieme non si semplificano
        quota = .40 if quale == 1 else .13; esce.append(dict(p, T=S[n[k] <= 24]))  # scatole e assi hanno già il minimo: togliendo ancora si rompono
        area = lambda P, T: np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1).sum()
        for c in np.nonzero(n > 24)[0]:  # ogni pezzo per conto suo: se perde ingombro o superficie, si toglie di meno
            T1 = S[k == c]; X = P[T1].reshape(-1, 3); d = np.linalg.norm(np.ptp(X, 0)); scafo = (nave or casa) and d > misura * .3; r = max((.40 if scafo else quota) * (1.5 if d > misura * .5 else 1), (14 if misura > 5.5 or quale == 1 else 10) / len(T1)); buono = None; tela = (p['K'][T1[:, 0]] == 2).all(); sasso = tela or (p['K'][T1[:, 0]] == 17).all(); lasco = sasso or (misura < 5.5 and quale == 2)  # sulle rocce e sulle cose piccole da lontano si può sbagliare di più
            while r < .95 and buono is None:
                q = sfoltisci(dict(p, T=T1), r); X2 = q['P']; ok = len(X2) and np.abs(np.r_[X2.min(0) - X.min(0), X2.max(0) - X.max(0)]).max() < d * (.05 if tela else .12 if sasso else .04 if lasco else .06) and (.94 if tela else .70 if sasso else .88 if lasco else .90) < area(X2, q['T']) / area(P, T1) < 1.12 and fedele(p, T1, q, d * (.02 if quale == 1 or scafo else .04) * (2.5 if lasco else 1) * (.2 if scafo else 1), sasso, .008 if scafo else .025 if nave else .10); buono = q if ok else None; r *= 1.7
            esce.append(buono or dict(p, T=T1))
    if fo.any():  # le fronde: se ne tengono meno, più grandi, così la chioma non si svuota
        F = T[fo]; k = pezzi(P, F); n = k.max() + 1; r = np.random.RandomState(seme).permutation(n); quota, cresce = ((.55, 1.25) if quale == 1 else (.28, 1.6)) if n > 45 else ((.75, 1.12) if quale == 1 else (.5, 1.4)) if n > 6 else (1, 1); F = F[r[k] < max(1, n * quota)]; k = pezzi(P, F); v = np.zeros(len(P), int); v[F.reshape(-1)] = np.repeat(k, 3); u = np.unique(F); c = np.zeros((k.max() + 1, 3)); m = np.bincount(v[u], minlength=len(c))[:, None]; np.add.at(c, v[u], P[u]); c /= np.maximum(m, 1); P2 = P.copy(); P2[u] = c[v[u]] + (P[u] - c[v[u]]) * cresce; esce.append(dict(p, P=P2, T=F))
    return unisci(esce)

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
        P, N = p['P'], p['N']; g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); T = np.where(((g * N[T].sum(1)).sum(1) < 0)[:, None], T[:, ::-1], T); A = p['A']; uv = np.clip(A[:, 4:6], .002, .998) if m in FOGLIE else A[:, 4:6] / np.array(SPANS[m] if m >= 0 else [1, 1])
        if m not in FOGLIE and m >= 0: uv = uv - np.floor(uv[T].reshape(-1, 2).min(0))
        riga = [P, N, uv, A[:, 6:8], A[:, :4], A[:, 8:]] + ([p['D'] / 2.6 + .5] if p['D'] is not None else []); u0 = np.unique(T); H = np.round(np.concatenate([a[u0] for a in riga] + ([p['pose'][0][5 % len(p['pose'][0])][u0]] if p['pose'] is not None else []), 1), 4); _, primo, inv = np.unique(H, axis=0, return_index=True, return_inverse=True); u = u0[primo]; nuovo = np.zeros(len(P), int); nuovo[u0] = inv.reshape(-1); T = nuovo[T]; f = lambda a: a[u].astype('<f4')
        at = dict(POSITION=s.acc(f(P), 'VEC3', 5126, True, target=34962), NORMAL=s.acc(f(N), 'VEC3', 5126, target=34962), TEXCOORD_0=s.acc(f(uv), 'VEC2', 5126, target=34962), TEXCOORD_1=s.acc(f(A[:, 6:8]), 'VEC2', 5126, target=34962), TEXCOORD_2=s.acc(f(np.c_[A[:, 8], brilla(A) if s.luce else A[:, 8] * 0]), 'VEC2', 5126, target=34962), COLOR_0=s.acc((np.clip(A[u, :4], 0, 1) * 255).round().astype('u1'), 'VEC4', 5121, norm=True, target=34962))
        if p['D'] is not None: at['TEXCOORD_3'] = s.acc(f(p['D'] / 2.6 + .5), 'VEC2', 5126, target=34962)
        if nome not in s.m: s.m.append(nome)
        r = dict(attributes=at, indices=s.acc(T.reshape(-1).astype('<u4'), 'SCALAR', 5125, target=34963), material=s.m.index(nome))
        if p['pose'] is not None: r['targets'] = [dict(POSITION=s.acc((a[u] - P[u]).astype('<f4'), 'VEC3', 5126, True), NORMAL=s.acc((b[u] - N[u]).astype('<f4'), 'VEC3', 5126)) for a, b in zip(*p['pose'])]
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
    chiuso = pozzo(parti['corpo']) if gruppo == 'navi' and not nome.startswith('relitto') else None
    for q in (0, 1, 2):
        L = {k: (p if q == 0 or k in ('luci', 'brace') else None if k == 'dentro' else roccia(p, p['T'], q) if gruppo == 'terreno' and nome.startswith('scogli') else livello(p, q, intero=chiuso if k == 'corpo' else None, nave=k == 'corpo' and gruppo == 'navi' and not nome.startswith('relitto'), fanali=[q['posto'] for q in lampade(parti['luci']) if q['verso'] == [0, 0, 0]] if gruppo in ('navi', 'edifici') and 'luci' in parti else (), casa=nome == 'magazzino1')) for k, p in parti.items()}; tri.append(g.nodo(f'{nome}_LOD{q}', L, du, not att, tempi))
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
