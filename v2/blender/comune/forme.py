"""Forme costruite con numpy, nelle coordinate del gioco: x a destra, y in alto, z avanti.

Ogni forma aggiunge punti, normali, tinta e posto sulla materia a un pezzo. Gli stessi pezzi diventano
oggetti di Blender per il modello ricco, o una sola tabella per la versione leggera."""
import math
import numpy as np

LISCIO, LEGNO, TELA, FERRO, VETRO, CORDA, ORO = range(7)
lin = np.linspace
mix = lambda a, b, t: a + (b - a) * t
clamp = lambda v, a=0., b=1.: np.clip(v, a, b)
def smooth(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def unit(a):
    a = np.asarray(a, float)
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def rgb(h):
    """0xRRGGBB in luce lineare."""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
V = lambda *a: np.array(a, float)

class Cantiere:
    def __init__(s, seme=1):
        s.pezzi = {}
        s.rng = np.random.RandomState(seme)
        s.dove = 'corpo'

    def metti(s, P, N, F, tinta, grana, kind, stoffa=None, disegno=None, inchiostro=0, dove=None):
        """P punti, N normali, F quadrilateri (l'ultimo indice ripetuto fa un triangolo)."""
        n = len(P)
        col = np.broadcast_to(np.asarray(tinta, float), (n, 3))
        z2 = np.zeros((n, 2))
        q = s.pezzi.setdefault((dove or s.dove, kind), dict(P=[], N=[], F=[], C=[], G=[], S=[], D=[], I=[], n=0))
        q['P'].append(np.asarray(P, float)); q['N'].append(np.asarray(N, float)); q['F'].append(np.asarray(F, int) + q['n'])
        q['C'].append(col); q['G'].append(z2 if grana is None else grana); q['S'].append(z2 if stoffa is None else stoffa)
        q['D'].append(z2 + 9 if disegno is None else disegno); q['I'].append(np.full(n, inchiostro)); q['n'] += n

    def griglia(s, P, tinta, kind=LISCIO, N=None, grana=None, verso=None, doppia=False, ombra=None, dritto=False, tieni=None, **kw):
        """P ha forma (righe, colonne, 3). `verso` dice da che parte guarda; con `dritto` le facce seguono le normali date."""
        P = np.asarray(P, float); r, c = P.shape[:2]
        # chi dà le normali dice già da che parte si guarda: le facce le seguono sempre
        if dritto or (N is not None and np.shape(N) == P.shape and ombra is None and not doppia and all(np.ndim(v) < 2 for v in kw.values() if not isinstance(v, str))):
            q = np.cross(P[:-1, 1:] - P[:-1, :-1], P[1:, :-1] - P[:-1, :-1])
            if (q * np.asarray(N)[:-1, :-1]).sum() < 0:
                P, N = P[::-1], np.asarray(N)[::-1]; tieni = None if tieni is None else tieni[::-1]; grana = None if grana is None else np.asarray(grana)[::-1]; tinta = np.asarray(tinta)[::-1] if np.ndim(tinta) == 3 else tinta
        if N is None:
            du = np.gradient(P, axis=1) if c > 2 else np.repeat(P[:, 1:] - P[:, :1], c, 1)
            dv = np.gradient(P, axis=0) if r > 2 else np.repeat(P[1:] - P[:1], r, 0)
            N = np.cross(du, dv); L = np.linalg.norm(N, axis=-1)
            bad = L < 1e-10
            if bad.any():
                good = N[~bad].mean(0) if (~bad).any() else V(0, 1, 0)
                N = np.where(bad[..., None], good, N)
            N = unit(N)
        i = np.arange(r * c).reshape(r, c)
        F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        if tieni is not None: F = F[np.asarray(tieni).reshape(-1)]  # i vani: le caselle che non ci sono
        if verso is not None and (N.reshape(-1, 3).mean(0) @ np.asarray(verso, float)) < 0: N, F = -N, F[:, ::-1]
        if grana is None:
            du = np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0); dv = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1)
            g = np.meshgrid(np.r_[0, du.cumsum()], np.r_[0, dv.cumsum()]); grana = np.stack(g, -1)
        t = np.asarray(tinta, float)
        if ombra is not None: t = np.broadcast_to(t, (r, c, 3)) * np.asarray(ombra)[..., None]
        if t.ndim == 3: t = t.reshape(-1, 3)
        kw = {k: (np.asarray(v).reshape(-1, 2) if k in ('stoffa', 'disegno') and v is not None else v) for k, v in kw.items()}
        s.metti(P.reshape(-1, 3), N.reshape(-1, 3), F, t, np.asarray(grana, float).reshape(-1, 2), kind, **kw)
        if doppia: s.metti(P.reshape(-1, 3), -N.reshape(-1, 3), F[:, ::-1], t, np.asarray(grana, float).reshape(-1, 2), kind, **kw)

    def foglio(s, us, vs, at, tinta, kind=LISCIO, **kw):
        U, W = np.meshgrid(us, vs)
        s.griglia(at(U, W), tinta, kind, **kw)

    def loft(s, G, tinta, kind=LEGNO, grana=None, verso=None, tappi=False, **kw):
        """Un profilo a spigoli vivi portato lungo un percorso: G (profilo, lungo, 3)."""
        G = np.asarray(G, float)
        run = np.r_[0, np.linalg.norm(np.diff(G.mean(0), axis=0), axis=-1).cumsum()]
        rise = np.r_[0, np.linalg.norm(np.diff(G.mean(1), axis=0), axis=-1).cumsum()]
        o = V(0, 0) if grana is None else np.asarray(grana, float)
        ctr = G[:-1].mean(0) if np.allclose(G[0], G[-1]) else G.mean(0)
        for k in range(len(G) - 1):
            Q = G[k:k + 2]
            g = np.stack(np.meshgrid(run + o[0], rise[k:k + 2] + o[1]), -1)
            s.griglia(Q, tinta, kind, grana=g, verso=(Q.mean(0) - ctr).mean(0) if verso is None else verso[k], **kw)
        if tappi:
            for e, w in ((0, 1), (-1, -2)):
                ring = G[:-1, e] if np.allclose(G[0], G[-1]) else G[:, e]; n = unit(G[:, e].mean(0) - G[:, w].mean(0)); m = len(ring)
                q = np.cross(ring[1] - ring[0], ring[2] - ring[1]); idx = np.arange(m)
                area = sum(np.cross(ring[j] - ring[0], ring[j + 1] - ring[0]) for j in range(1, m - 1))
                if area @ n < 0: idx = idx[::-1]
                F = [(idx[0], idx[j], idx[j + 1], idx[j + 1]) for j in range(1, m - 1)]
                b = unit(np.cross(n, V(0, 1, .01))); c2 = np.cross(n, b)
                s.metti(ring, np.tile(n, (m, 1)), F, tinta, np.stack([ring @ b, ring @ c2], -1) + o, kind, **{k: v for k, v in kw.items() if k == 'dove'})

    def tubo(s, pts, r, tinta, kind=LISCIO, lati=8, tappi=True, giro=0., grana=(0, 0), schiaccia=None, stoffa_y=0, dritto=None, **kw):
        """Un palo, una cima, una canna: passa da tutti i punti. `r` è un numero o uno per punto."""
        P = np.asarray(pts, float); n = len(P); r = np.broadcast_to(np.asarray(r, float), (n,))
        T = unit(np.gradient(P, axis=0) if n > 2 else np.repeat(P[1:] - P[:1], n, 0)) if dritto is None else np.tile(dritto, (n, 1))
        A = np.zeros_like(P); ref = V(0, 1, 0) if abs(T[0][1]) < .9 else V(1, 0, 0); a = unit(np.cross(ref, T[0]))
        for i in range(n):
            a = a - T[i] * (a @ T[i]); a = unit(a) if np.linalg.norm(a) > 1e-6 else unit(np.cross(V(0, 0, 1), T[i])); A[i] = a
        B = np.cross(T, A)
        an = lin(0, 2 * math.pi, lati + 1) + giro
        run = np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=-1).cumsum()]
        ca, sa = np.cos(an), np.sin(an)
        if schiaccia: ca = ca * schiaccia
        O = A[:, None] * ca[None, :, None] + B[:, None] * sa[None, :, None]
        G = P[:, None] + O * r[:, None, None]
        # la pendenza del raggio inclina le normali: così una botte non sembra un cilindro
        ds = np.gradient(run) if n > 2 else np.full(n, run[-1] or 1); dr = np.gradient(r) if n > 2 else np.full(n, r[-1] - r[0])
        slope = np.where(ds > 1e-6, dr / np.maximum(ds, 1e-6), 0); slope = np.clip(slope, -6, 6)
        N = unit(unit(O) - T[:, None] * slope[:, None, None])
        # una corda conta i giri dei suoi trefoli, le altre materie i metri
        g = np.stack(np.meshgrid(run / max(r.mean(), 1e-4), an, indexing='ij') if kind == CORDA else np.meshgrid(run, an * max(r.mean(), 1e-4), indexing='ij'), -1) + np.asarray(grana)
        t = np.asarray(tinta, float); t = np.repeat(t[:, None], lati + 1, 1) if t.ndim == 2 else t
        i = np.arange(n * (lati + 1)).reshape(n, lati + 1)
        F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        if stoffa_y: q = G.reshape(-1, 3)[:, 1]; kw = dict(kw, stoffa=np.stack([np.maximum(0, q) * stoffa_y, 0 * q], 1))
        s.metti(G.reshape(-1, 3), N.reshape(-1, 3), F, t.reshape(-1, 3) if t.ndim == 3 else t, g.reshape(-1, 2), kind, **kw)
        if tappi:
            for e, sg in ((0, -1), (n - 1, 1)):
                if r[e] < 1e-3: continue
                ring = G[e]; nn = T[e] * sg; m = lati + 1
                F = [(0, 1 + k, 2 + k, 2 + k) if sg > 0 else (0, 2 + k, 1 + k, 1 + k) for k in range(lati)]
                te = t[e, :1] if t.ndim == 3 else t
                g2 = np.vstack([[0, 0], np.stack([ca, sa], -1) * r[e]]) + np.asarray(grana)
                s.metti(np.vstack([P[e], ring]), np.tile(nn, (m + 1, 1)), F, te if t.ndim == 1 else np.repeat(te, m + 1, 0), g2, kind, **{k: v for k, v in kw.items() if k == 'dove'})

    def tornio(s, c, asse, prof, tinta, kind=LISCIO, lati=16, spigoli=False, **kw):
        """Una forma che gira attorno a un asse: `prof` dà raggio e posto lungo l'asse."""
        c, asse = np.asarray(c, float), unit(asse)
        prof = np.asarray(prof, float)
        if not spigoli: return s.tubo(c + asse * prof[:, 1:2], prof[:, 0], tinta, kind, lati, dritto=asse * (-1 if prof[-1, 1] < prof[0, 1] else 1), **kw)  # un orlo piatto o un profilo che rientra non torce la forma
        t = np.asarray(tinta, float)
        for k in range(len(prof) - 1):
            a, b = prof[k], prof[k + 1]
            if abs(a[1] - b[1]) < 1e-7:
                # un gradino: una corona piatta
                X = unit(np.cross(asse, V(0, 1, 0) if abs(asse[1]) < .9 else V(1, 0, 0))); Y = np.cross(asse, X); an = lin(0, 2 * math.pi, lati + 1)
                ring = X * np.cos(an)[:, None] + Y * np.sin(an)[:, None]
                s.griglia(np.stack([c + asse * a[1] + ring * a[0], c + asse * a[1] + ring * b[0]]), t if t.ndim == 1 else t[k], kind, verso=asse * (1 if a[0] > b[0] else -1), **{q: v for q, v in kw.items() if q == 'dove'})
            else: s.tubo([c + asse * a[1], c + asse * b[1]], [a[0], b[0]], t if t.ndim == 1 else t[[k, k + 1]], kind, lati, tappi=False, **kw)

    def cassa(s, c, dim, tinta, kind=LEGNO, smusso=0., M=None, grana=None, lungo=None, **kw):
        """Una cassa. `M` ha per colonne i tre assi; `smusso` leviga gli spigoli; `lungo` è l'asse della venatura."""
        c, h = np.asarray(c, float), np.asarray(dim, float) / 2; M = np.eye(3) if M is None else np.asarray(M, float)
        lungo = int(np.argmax(h)) if lungo is None else lungo
        o = s.rng.uniform(0, 40, 2) if grana is None else np.asarray(grana, float)
        b = min(smusso, h.min() * .8)
        for ax in range(3):
            i, j = (ax + 1) % 3, (ax + 2) % 3
            if j == lungo: i, j = j, i
            for sg in (-1, 1):
                q = np.zeros((2, 2, 3))
                for a in (0, 1):
                    for d in (0, 1): q[d, a, ax] = h[ax] * sg; q[d, a, i] = (h[i] - b) * (2 * a - 1); q[d, a, j] = (h[j] - b) * (2 * d - 1)
                n = np.zeros(3); n[ax] = sg
                g = np.stack([q[..., i], q[..., j]], -1) + o + ax * 3.1
                s.griglia(c + q @ M.T, tinta, kind, N=np.tile(M @ n, (2, 2, 1)), grana=g, verso=None if False else M @ n, **kw) if s._giusto(c + q @ M.T, M @ n) else s.griglia((c + q @ M.T)[:, ::-1], tinta, kind, N=np.tile(M @ n, (2, 2, 1)), grana=g[:, ::-1], **kw)
        if b > 0:
            # i dodici spigoli e gli otto angoli
            for ax in range(3):
                i, j = (ax + 1) % 3, (ax + 2) % 3
                for si in (-1, 1):
                    for sj in (-1, 1):
                        q = np.zeros((2, 2, 3))
                        for a in (0, 1):
                            q[0, a, ax] = q[1, a, ax] = (h[ax] - b) * (2 * a - 1)
                            q[0, a, i] = h[i] * si; q[0, a, j] = (h[j] - b) * sj; q[1, a, i] = (h[i] - b) * si; q[1, a, j] = h[j] * sj
                        N = np.zeros((2, 2, 3)); N[0, :, i] = si; N[1, :, j] = sj
                        g = np.stack([q[..., ax], np.tile([[0], [b]], (1, 2))], -1) + o
                        P = c + q @ M.T; out = np.zeros(3); out[i] = si; out[j] = sj
                        if s._giusto(P, M @ out): s.griglia(P, tinta, kind, N=N @ M.T, grana=g, **kw)
                        else: s.griglia(P[:, ::-1], tinta, kind, N=(N @ M.T)[:, ::-1], grana=g[:, ::-1], **kw)
            for a in (-1, 1):
                for d in (-1, 1):
                    for e in (-1, 1):
                        S = V(a, d, e); q = np.array([[h[k] if m == k else h[k] - b for k in range(3)] for m in range(3)]) * S
                        F = [(0, 1, 2, 2)] if np.cross(q[1] - q[0], q[2] - q[0]) @ S > 0 else [(0, 2, 1, 1)]
                        s.metti(c + q @ M.T, np.eye(3) * S @ M.T, F, tinta, np.zeros((3, 2)) + o, kind, **kw)

    @staticmethod
    def _giusto(P, n): return np.cross(P[0, 1] - P[0, 0], P[1, 0] - P[0, 0]) @ n > 0

    def palla(s, c, r, tinta, kind=LISCIO, lati=12, **kw):
        a = lin(0, math.pi, max(4, lati // 2) + 1); r = np.broadcast_to(np.asarray(r, float), (3,))
        U, W = np.meshgrid(lin(0, 2 * math.pi, lati + 1), a)
        n = np.stack([np.cos(U) * np.sin(W), np.cos(W), np.sin(U) * np.sin(W)], -1)
        P = np.asarray(c, float) + n * r; N = unit(n / r)
        i = np.arange(P.shape[0] * P.shape[1]).reshape(P.shape[:2]); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        s.metti(P.reshape(-1, 3), N.reshape(-1, 3), F, tinta, np.stack([U * r.mean(), W * r.mean()], -1).reshape(-1, 2), kind, **kw)

    def stampa(s, modello, M, t, tinte, kind, ombra=None, mosso=None, N=None, dove=None):
        """Tante copie della stessa forma. `modello` = (P, N, F, uv); M (k,3,3) ha per colonne lato, lungo e fuori; `N` sostituisce le normali, una per copia."""
        P0, N0, F0, U0 = modello; k, n = len(M), len(P0); M = np.asarray(M, float); t = np.asarray(t, float)
        if not k: return
        P = np.einsum('kij,nj->kni', M, P0) + t[:, None]; Nn = unit(np.einsum('kij,nj->kni', M / np.linalg.norm(M, axis=1, keepdims=True), N0)) if N is None else np.repeat(np.asarray(N)[:, None], n, 1)
        F = (F0[None] + np.arange(k)[:, None, None] * n).reshape(-1, F0.shape[1]); C = np.repeat(np.asarray(tinte, float)[:, None], n, 1)
        if ombra is not None: C = C * np.asarray(ombra).reshape(k, -1, 1)
        S = None if mosso is None else np.stack([np.broadcast_to(np.asarray(mosso, float).reshape(k, -1), (k, n)), np.zeros((k, n))], -1).reshape(-1, 2)
        s.metti(P.reshape(-1, 3), Nn.reshape(-1, 3), F, C.reshape(-1, 3), np.tile(U0, (k, 1)), kind, stoffa=S, dove=dove)

    def insieme(s, scelti=None):
        """Tutti i pezzi scelti in una tabella sola, a triangoli, senza quelli sottili come un filo di niente."""
        out = {k: [] for k in 'PNCGSDIK'}; T = []; n = 0
        for (dove, kind), q in s.pezzi.items():
            if scelti and not scelti(dove, kind): continue
            for k in 'PNCGSDI': out[k].append(np.concatenate(q[k]))
            out['K'].append(np.full(q['n'], kind)); F = np.concatenate(q['F']) + n
            T += [F[:, [0, 1, 2]], F[F[:, 2] != F[:, 3]][:, [0, 2, 3]]]; n += q['n']
        if not T: return {**{k: np.zeros((0, 3 if k in 'PNC' else 2)) for k in 'PNCGSD'}, 'I': np.zeros(0), 'K': np.zeros(0), 'T': np.zeros((0, 3), int)}
        r = {k: np.concatenate(v) for k, v in out.items()}; T = np.concatenate(T); p = r['P']
        a = np.linalg.norm(np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]), axis=1)
        r['T'] = T[a > getattr(s, 'FILO', 1e-9)]
        return r

def in_blender(cant, materiali, nome='Nave', liscio=True):
    """Un oggetto per pezzo e materia. Nel mondo di Blender z è in alto e la prua guarda verso -y."""
    import bpy
    col = bpy.data.collections.new(nome); bpy.context.scene.collection.children.link(col); fatti = {}
    for (dove, kind), q in cant.pezzi.items():
        P = np.concatenate(q['P']); N = np.concatenate(q['N']); F = np.concatenate(q['F'])
        P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1); N = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)
        a = np.linalg.norm(np.cross(P[F[:, 2]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 1]]), axis=1); F = F[a > 1e-12]
        me = bpy.data.meshes.new(f'{dove}.{kind}'); tri = F[:, 2] == F[:, 3]
        cnt = np.where(tri, 3, 4); start = np.r_[0, cnt.cumsum()[:-1]]; keep = np.ones(F.shape, bool); keep[tri, 3] = False; loops = F[keep]
        me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops)
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', start); me.update(calc_edges=True)
        uv = me.uv_layers.new(name='grana'); uv.data.foreach_set('uv', np.concatenate(q['G'])[loops].astype(np.float32).ravel())
        d = me.uv_layers.new(name='disegno'); d.data.foreach_set('uv', np.concatenate(q['D'])[loops].astype(np.float32).ravel())
        c = me.color_attributes.new('tinta', 'FLOAT_COLOR', 'POINT'); C = np.c_[np.concatenate(q['C']), np.ones(len(P))]; c.data.foreach_set('color', C.astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.normals_split_custom_set_from_vertices(N.astype(np.float32))
        o = bpy.data.objects.new(f'{nome} {dove} {kind}', me); me.materials.append(materiali[(dove, kind)] if (dove, kind) in materiali else materiali[kind]); col.objects.link(o); fatti[(dove, kind)] = o
    return fatti
