"""Le piante delle isole, con le stesse misure del gioco (v2/src/render/flora.ts): palma, abete, latifoglia, cespugli, erba, colture.

Ogni pianta cresce una volta sola: con `ricca=True` ha tutte le sue foglie, una per una; con `ricca=False` gli stessi rami
portano rametti disegnati, fotografati da quelli veri (rami.py)."""
import math
import numpy as np
from forme import *

RAMO, AGHI, FRONDA, RAMETTO, ERBA, SCORZA, SCORZA_PALMA, PETALO = 8, 9, 10, 11, 12, 13, 14, 44
TAGLIO = 33  # la testa di un tronco segato: tutta la figura su un disco
su = V(0, 1, 0)

def assi(lungo, fuori):
    """Tre assi per copia: lato, lungo, fuori."""
    a = unit(np.asarray(lungo, float)); n = np.asarray(fuori, float); n = unit(n - a * (n * a).sum(-1, keepdims=True)); return np.stack([np.cross(a, n), a, n], -1)

def foglia(lungo=1., largo=.45, nl=5, nw=2, piega=.18, cade=.16, punta=1.6, picciolo=.0):
    """Una foglia lungo y: `piega` la chiude a V, `cade` la incurva."""
    v = np.linspace(0, 1, nl + 1); u = np.linspace(-1, 1, nw * 2 + 1); U, W = np.meshgrid(u, v); w = largo * .5 * (np.sin(np.pi * np.clip(W, 0, 1) ** .72) ** .8 * (1 - W ** 6 * .3)); w[0] = .012; w[-1] = .004
    P = np.stack([U * w, picciolo + W * lungo, np.abs(U) * w * piega * 2 - cade * W ** 2 * lungo], -1); du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); N = unit(np.cross(du, dv)); i = np.arange(P[..., 0].size).reshape(P.shape[:2]); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return P.reshape(-1, 3), N.reshape(-1, 3), F, np.stack([U, W], -1).reshape(-1, 2)
def _viva(m, r, onda=.05, storta=.10, morsi=.06, nl=10):
    """Nessuna foglia è uguale all'altra: il bordo ondeggia, un lato è più largo, la lama si torce e qualcosa ci ha già mangiato."""
    P, N, F, uv = m; P = P.copy(); U, W = uv.T; f = r.rand(4) * TAU; b = np.abs(U) ** 1.5; w = 1 + storta * np.sign(U) * r.choice([-1, 1]) * b + morsi * b * (np.sin(W * 31 + f[0] + U) * .5 + np.sin(W * 13 + f[1] * np.sign(U + 1e-6)) * .7); P[:, 0] = P[:, 0] * w + storta * .35 * W ** 2 * r.uniform(-1, 1); P[:, 2] += onda * b * np.sin(W * r.uniform(8, 13) + f[2] + (U > 0) * 1.7) * np.sin(np.pi * W) + .05 * np.sin(W * 5 + f[3]) * W; a = r.uniform(-.55, .55) * W; x, z = P[:, 0].copy(), P[:, 2].copy(); P[:, 0], P[:, 2] = x * np.cos(a) - z * np.sin(a) * (np.abs(U) > 0), z + x * np.sin(a)
    f0 = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 0]]) + np.cross(P[F[:, 3]] - P[F[:, 2]], P[F[:, 1]] - P[F[:, 2]]); n = np.zeros_like(P); [np.add.at(n, F[:, k], f0) for k in range(4)]; return P, unit(n + 1e-12), F, uv
TAU = 2 * math.pi
def foglie_vive(r, quante=7, **k): return [_viva(foglia(1., k.get('largo', .54) * r.uniform(.82, 1.15), k.get('nl', 9), k.get('nw', 3), r.uniform(.08, .26), r.uniform(.05, .34)), r) for _ in range(quante)]
def spargi(c, forme, M, t, tinte, kind, mosso=None, r=None, dove=None):
    """Come `stampa`, ma ogni copia prende una forma a caso fra quelle date."""
    q = r.randint(len(forme), size=len(M)); tinte = np.asarray(tinte, float); mo = None if mosso is None else np.broadcast_to(np.asarray(mosso, float).reshape(-1), (len(M),))
    for i, m in enumerate(forme):
        k = q == i
        if k.any(): c.stampa(m, M[k], t[k], tinte[k], kind, mosso=None if mo is None else mo[k][:, None], dove=dove)
def petalo(r, largo=.95, nl=14, nw=5):
    """Un petalo: stretto all'unghia, largo e increspato in cima, sottile e morbido."""
    v = np.linspace(0, 1, nl + 1); u = np.linspace(-1, 1, nw * 2 + 1); U, W = np.meshgrid(u, v); f = r.rand(4) * TAU; w = largo * .5 * (.13 + .87 * np.sin(np.clip(W * .62, 0, 1) * math.pi / 1.24) ** 1.3); punta = 1 - .16 * np.abs(U) ** 2.6 - .03 * np.sin(U * 9 + f[0]) - .02 * np.sin(U * 21 + f[1]); orlo = np.maximum(np.abs(U) ** 2, W ** 3) * W
    P = np.stack([U * w * (1 - .10 * W ** 6), W * punta, .10 * U ** 2 * W + .38 * W ** 1.4 - .52 * W ** 3 + orlo * (.055 * np.sin(U * 7 + W * 5 + f[2]) + .035 * np.sin(U * 15 - W * 9 + f[3]))], -1); N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); i = np.arange(U.size).reshape(U.shape); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); return P.reshape(-1, 3), N.reshape(-1, 3), F, np.stack([U, W], -1).reshape(-1, 2)
def ago(lungo, largo): return np.array([(-largo, 0, 0), (largo, 0, 0), (largo * .7, lungo * .7, 0), (0, lungo, 0)], float), np.tile(V(0, 0, 1), (4, 1)), np.array([(0, 1, 2, 3)]), np.array([(-1, 0), (1, 0), (.7, .7), (0, 1)], float)
def carta(largo, lungo, piega=0., cade=0., n=2):
    """Un rametto disegnato: un foglio lungo y, con la figura intera sopra."""
    v = np.linspace(0, 1, n + 1); U, W = np.meshgrid([-1, 0, 1] if piega else [-1, 1], v); P = np.stack([U * largo / 2, W * lungo, np.abs(U) * largo * piega - cade * W ** 2 * lungo], -1); i = np.arange(U.size).reshape(U.shape); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    P = P.reshape(-1, 3); uv = np.stack([(U + 1) / 2, W], -1).reshape(-1, 2); return P, np.tile(V(0, 0, 1), (len(P), 1)), F, uv
def doppia(m):
    P, N, F, U = m; n = len(P); return np.r_[P, P], np.r_[N, -N], np.r_[F, F[:, ::-1] + n], np.r_[U, U]

# --- come crescono i rami ---
def colonizza(punti, tronco, passo, vista, preso, r, giri=260):
    """I rami vanno verso la luce: ogni punto del cielo tira il ramo più vicino, finché non viene raggiunto."""
    P = [np.asarray(p, float) for p in tronco]; padre = list(range(-1, len(P) - 1)); vivi = np.asarray(punti, float)
    for _ in range(giri):
        Q = np.array(P); D = np.linalg.norm(vivi[:, None] - Q[None], axis=2); i = D.argmin(1); d = D[np.arange(len(vivi)), i]; ok = d < vista
        if not ok.any(): break
        nuovi = 0
        for k in np.unique(i[ok]):
            v = vivi[ok & (i == k)] - Q[k]; g = unit(unit(v).mean(0) + r.normal(0, .12, 3) + V(0, -.02, 0)); q = Q[k] + g * passo
            if np.linalg.norm(Q - q, axis=1).min() < passo * .5: continue
            P.append(q); padre.append(int(k)); nuovi += 1
        if not nuovi: break
        Q = np.array(P[-nuovi:]); vivi = vivi[np.linalg.norm(vivi[:, None] - Q[None], axis=2).min(1) > preso]
        if len(vivi) < 3: break
    return np.array(P), np.array(padre)
def spessori(P, padre, punta, base, esp=2.3):
    a = np.zeros(len(P)); figli = np.zeros(len(P), int)
    for i in range(len(P) - 1, -1, -1):
        if a[i] == 0: a[i] = 1
        if padre[i] >= 0: a[padre[i]] += a[i]; figli[padre[i]] += 1
    r = a ** (1 / esp); return punta + (base - punta) * (r - 1) / (r.max() - 1), figli
def rami(P, padre, R):
    """Il ramo più grosso prosegue, gli altri partono da lui: linee intere da rivestire di corteccia."""
    figli = {}
    for i, p in enumerate(padre):
        if p >= 0: figli.setdefault(p, []).append(i)
    fuori = []; via = [(None, 0)]
    while via:
        da, i = via.pop(); linea = [] if da is None else [da]
        while True:
            linea.append(i); f = sorted(figli.get(i, []), key=lambda q: -R[q])
            if not f: break
            via += [(i, q) for q in f[1:]]; i = f[0]
        fuori.append(linea)
    return fuori
def liscia(Q, n=2):
    Q = Q.copy()
    for _ in range(n): Q[1:-1] = Q[1:-1] * .5 + (Q[:-2] + Q[2:]) * .25
    return Q

def sfera(n, r): v = r.normal(size=(n, 3)); return unit(v) * r.rand(n)[:, None] ** (1 / 3)

def chioma(c, A, r, blocchi, tronco, base, verdi, legno, foglie, carte, passo=.17, punti=2600, misura=.125, onda=.014, carta_l=1.02, cuore=None, kind=RAMO, minimo=.028, foglie_no=False):
    """Una chioma fatta di masse: i rami le riempiono, le foglie stanno sui rametti. Normali e ombre vengono dalla massa intera."""
    B = np.array([[*b[0], *b[1]] for b in blocchi]); vol = B[:, 3:].prod(1); quanti = (vol / vol.sum() * punti).astype(int); punti_ = np.concatenate([b[:3] + sfera(q, r) * b[3:] for b, q in zip(B, quanti)])
    P, padre = colonizza(punti_, tronco, passo, 1.6, passo * 1.25, r); R, figli = spessori(P, padre, .007, base)
    ctr = cuore if cuore is not None else B[:, :3].mean(0); mosso = lambda y: np.maximum(0, y) * onda
    for L in rami(P, padre, R):
        Q = liscia(P[L]); q = R[L].copy(); q[0] = min(q[0], q[1] * 1.15) if len(L) > 1 and L[0] != 0 else q[0]
        if not A:
            if q[:3].max() < minimo or len(L) < 3: continue
            k = np.unique(np.r_[np.arange(0, len(L), 3), len(L) - 1]); k = k[(q[k] > .012) | (k < 3)]; Q, q = Q[k], q[k]
            if len(Q) < 2: continue
        n = max(5, min(28, int(6 + q.max() * 90))) if A else (7 if q.max() > .12 else 4 if q.max() > .05 else 3); c.tubo(Q, q, rgb(legno), SCORZA, n, tappi=False, stoffa_y=onda, dove='rami')
    if foglie_no: return P, padre, R
    # dove stanno le foglie: sui rametti sottili
    fini = np.where((R < .022) & (padre >= 0))[0]; d = unit(P[fini] - P[padre[fini]])
    def profondo(p): return np.min([np.linalg.norm((p - b[:3]) / b[3:], axis=1) for b in B], 0)
    def norma(p, disordine):
        w = np.stack([np.exp(-3 * np.linalg.norm((p - b[:3]) / b[3:], axis=1) ** 2) for b in B], 1) + 1e-6; w /= w.sum(1, keepdims=True); n = unit((p[:, None] - B[None, :, :3]) / B[None, :, 3:]); return unit((n * w[..., None]).sum(1) * .75 + unit(p - ctr) * .5 + su * .25 + r.normal(0, disordine, p.shape))
    lo, hi = P[fini, 1].min(), P[fini, 1].max(); buio, sole = rgb(verdi[0]), rgb(verdi[1])
    def luce(p, d): return np.clip((d - .45) * .75 + (p[:, 1] - lo) / (hi - lo) * .5 - .05, 0, 1)
    if A:
        k = max(1, round(foglie / len(fini))); i = np.repeat(np.arange(len(fini)), k); t = np.tile((np.arange(k) + .5) / k, len(fini)); a = np.arange(len(i)) * 2.39996 + r.rand(len(i)); dd = d[i]; p = P[padre[fini[i]]] + (P[fini[i]] - P[padre[fini[i]]]) * t[:, None]
        e = unit(np.cross(dd, su + r.normal(0, .05, dd.shape))); f = np.cross(e, dd); giro = e * np.cos(a)[:, None] + f * np.sin(a)[:, None]; lungo = unit(dd * .55 + giro + su * .12 - su * .35 * r.rand(len(i))[:, None]); n = unit(su * .7 + norma(p, .3) * .8 + r.normal(0, .25, p.shape))
        s = misura * r.uniform(.65, 1.2, len(i)); li = luce(p, profondo(p)); eta = r.rand(len(i)); col = buio + (sole - buio) * (li * .8 + eta * .2)[:, None]; col = np.where((eta > .985)[:, None], rgb(0xb8933a), col) * r.uniform(.8, 1.2, len(i))[:, None]
        spargi(c, foglie_vive(r, 9, nl=10, nw=3) if foglie < 9000 else foglie_vive(r, 6, nl=5, nw=2), assi(lungo, n) * s[:, None, None], p, col, kind, mosso(p[:, 1]), r, 'foglie')
    else:
        # un rametto disegnato ogni gruppo di rametti veri, uno di traverso all'altro
        scelti = []; lib = P[fini].copy(); via = np.ones(len(fini), bool); ordine = np.argsort(-profondo(lib) - r.rand(len(fini)) * .3); giu = carta_l * .24
        for j in ordine:
            if via[j]: scelti.append(j); via &= np.linalg.norm(lib - lib[j], axis=1) > giu
        scelti = np.array(scelti); scelti = scelti[np.argsort(-profondo(lib[scelti]))][:carte]; p = lib[scelti]; n = norma(p, .0); dd = unit(d[scelti] * .5 + n * .55 + r.normal(0, .35, p.shape) - su * .12); fu = unit(np.cross(dd, r.normal(size=dd.shape)) + n * 1.7 + su * .4); s = carta_l * r.uniform(.8, 1.2, len(p)); pr = profondo(p); li = luce(p, pr); col = buio + (sole - buio) * (li * .75 + r.rand(len(p)) * .25)[:, None]
        m = carta(1., 1., .10, .16, 1); c.stampa(m, assi(dd, fu) * s[:, None, None], p - dd * s[:, None] * .38, col * 1.12, kind, ombra=(.50 + .5 * np.clip(pr, 0, 1))[:, None] * (.80 + .28 * m[3][:, 1])[None], mosso=mosso(p[:, 1]), N=n, dove='foglie')
    return P, padre, R

def radici(c, A, r, raggio, legno, n=6, fuori=.6):
    for i in range(n):
        a = i / n * 6.2832 + r.rand() * .6; d = V(math.sin(a), 0, math.cos(a)); g = V(d[2], 0, -d[0]) * r.uniform(-.15, .15); L = fuori * r.uniform(.8, 1.25)
        c.tubo([d * raggio * .35 + V(0, .34, 0), d * raggio * .95 + V(0, .11, 0), d * (raggio + L * .5) + g + V(0, .015, 0), d * (raggio + L) + g * 2 - V(0, .10, 0)], [raggio * .42, raggio * .40, raggio * .22, .015], rgb(legno), SCORZA, 14 if A else 4, tappi=False, dove='rami')

# --- la latifoglia ---
def latifoglia(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 7); tall = 2.5 + seme * .35; h = lambda *k: np.random.RandomState([seme, *k]).rand(); bl = []
    for i in range(8):
        top = i > 5; a = i / (2 if top else 6) * 6.2832 + h(i) * .7; o = .42 if top else 1.12 + h(i, 2) * .42; ra = .98 if top else .78 + h(i, 4) * .34; bl.append(((math.sin(a) * o, tall + (1.35 + h(i, 3) * .45 if top else .2 + h(i, 3) * .8), math.cos(a) * o), (ra, ra * .76, ra)))
    y = np.arange(-.3, tall * .82, .17); tr = np.stack([.10 * np.sin(y * 1.3 + seme) - .1 * math.sin(seme), y, .08 * np.sin(y * 1.7 + 2 * seme)], 1); tr[:, [0, 2]] -= tr[2, [0, 2]]
    verdi, legno = [(0x2f5226, 0x97ad4c), (0x36562a, 0xa6b254), (0x28492a, 0x7f9f4c)][seme - 1], 0x6b5442
    chioma(c, A, r, bl, tr, .25, verdi, legno, 52000, 300, cuore=V(0, tall + .3, 0)); radici(c, A, r, .27, legno); return c

# --- l'abete ---
def abete(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 11); tall = 5.4 + seme * .9; legno = 0x5d4634; y = np.linspace(-.3, tall * .985, 40 if A else 5); c.tubo(np.stack([.03 * np.sin(y * .9 + seme), y, .03 * np.cos(y * .8)], 1), .19 * (1 - (y / tall).clip(0)) ** .9 + .012 + .07 * np.exp(-(y + .3) * 3.2), rgb(legno), SCORZA, 26 if A else 6, tappi=False, dove='rami'); radici(c, A, r, .2, legno, 5, .4)
    palchi = 25 if A else 15; buio, sole = rgb(0x1d3a26), rgb(0x7c9c55); punte = []; carte = []
    for k in range(palchi):
        t = k / (palchi - 1); y0 = .85 + (tall - 1.15) * t ** 1.04; rr = (1.76 * (1 - t) ** .86 + .16) * r.uniform(.9, 1.08); m = max(4, round((10 if A else 9) - 4 * t))
        for i in range(m):
            a = (i + r.uniform(-.2, .2)) / m * 6.2832 + k * 2.4; d = V(math.sin(a), 0, math.cos(a)); L = rr * r.uniform(.78, 1.14); y1 = y0 + r.uniform(-.5, .5) * tall / palchi; q = np.linspace(0, 1, 15 if A else 4)
            # il peso fa scendere il ramo, la punta torna a cercare la luce
            alza, cade = .10 + t * .55, (.58 - t * .46) * r.uniform(.8, 1.2); Q = V(0, y1, 0) + d * (L * q)[:, None] + su * (L * (alza * q - cade * q ** 1.6 + .20 * q ** 5))[:, None]; carte.append((Q, d, L, t))
            if A: c.tubo(Q, .026 * (1 - t * .6) * (1 - q) + .004, rgb(legno), SCORZA, 7, tappi=False, dove='rami')
            for s in np.linspace(.13, .97, max(4, int(L * 9))) if A else ():
                b = np.stack([np.interp(s, q, Q[:, j]) for j in range(3)]); w = L * (.52 - .36 * s) * r.uniform(.85, 1.15) + .05
                for e in (-1, 1):
                    g = unit(d * .62 + V(d[2], 0, -d[0]) * e * .85 - su * .16); n2 = max(3, int(w * 22)); z = np.linspace(0, 1, n2); T = b + g * (w * z)[:, None] - su * (w * .22 * z ** 2)[:, None]; c.tubo(T[[0, n2 // 2, -1]], [.006, .005, .002], rgb(0x6b4c33), SCORZA, 4, tappi=False, dove='rametti'); punte.append((T, g, s, t, w))
                    # rametti di terzo ordine
                    for u in np.arange(.25, .95, .055 / max(w, .1)) if w > .2 else ():
                        for e2 in (-1, 1): g2 = unit(g * .75 + np.cross(g, su) * e2 * .75 - su * .08); b2 = b + g * w * u - su * w * .22 * u ** 2; w2 = w * .34 * (1 - u * .7) + .03; z2 = np.linspace(0, 1, max(3, int(w2 * 24))); punte.append((b2 + g2 * (w2 * z2)[:, None] - su * (w2 * .15 * z2 ** 2)[:, None], g2, s, t, w2))
    if A:
        z = np.linspace(0, 1, 6)[:, None]; punte += [(V(0, tall - .75, 0) + su * z * .85, su, .5, 1., .85)]
        B, D, U, li = [], [], [], []
        for T, g, s, t, w in punte: n = max(5, int(w / .0125)); z = np.linspace(.02, 1, n); B.append(np.stack([np.interp(z, np.linspace(0, 1, len(T)), T[:, j]) for j in range(3)], 1)); D.append(np.tile(g, (n, 1))); li.append(np.clip(s * .55 + z * .4 + t * .15 - .1, 0, 1))
        B, D, li = np.concatenate(B), np.concatenate(D), np.concatenate(li); n = len(B); a = r.rand(n) * 6.2832; e = unit(np.cross(D, su)); f = np.cross(e, D); giro = e * np.cos(a)[:, None] + f * np.abs(np.sin(a))[:, None] * .8; lungo = unit(D * .72 + giro); col = (buio + (sole - buio) * li[:, None] ** 1.3) * r.uniform(.72, 1.25, n)[:, None]
        c.stampa(ago(.066, .0042), assi(lungo, unit(np.cross(lungo, r.normal(size=lungo.shape)) + su * .8)) * r.uniform(.8, 1.15, n)[:, None, None], B, col, AGHI, mosso=.012 * np.maximum(0, B[:, 1]), dove='foglie'); print('aghi', n)
    else:
        for Q, d, L, t in carte:
            lat = V(d[2], 0, -d[0]); w = L * .40 + .07; U, W = np.meshgrid([-1, 0, 1], [0, .5, 1.]); q = np.linspace(0, 1, len(Q)); b = np.stack([np.interp(W, q, Q[:, j]) for j in range(3)], -1) + d * (W * .06 * L)[..., None]; P = b + lat * (U * w)[..., None] - su * (np.abs(U) * w * .38)[..., None]; N = unit(d * .8 + su * .75 + lat * U[..., None] * .55 + r.normal(0, .14, 3)); li = np.clip(W * .75 + t * .2 + np.abs(U) * .12, 0, 1); col = (buio + (sole - buio) * li[..., None] ** 1.2) * r.uniform(.85, 1.2) * 1.25
            for e in (1, -1): c.griglia(P if e > 0 else P[:, ::-1], (col if e > 0 else col[:, ::-1] * .6), AGHI, N=(N if e > 0 else N[:, ::-1] * V(1, .25, 1)), grana=np.stack([(U + 1) / 2, W], -1) if e > 0 else np.stack([(U + 1) / 2, W], -1)[:, ::-1], stoffa=np.stack([.012 * np.maximum(0, P[..., 1]), 0 * U], -1) if e > 0 else np.stack([.012 * np.maximum(0, P[..., 1]), 0 * U], -1)[:, ::-1], dove='foglie')
        for a in (0, 1.57): d = V(math.sin(a), 0, math.cos(a)); c.stampa(doppia(carta(.42, .8)), assi([su], [d]), [V(0, tall - .62, 0)], [sole * .9], AGHI, mosso=[.07], N=[unit(su + d * .3)], dove='foglie')
    return c

# --- il pino dei Caraibi ---
CIUFFO_AGHI = 9
def pino(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 43); h = lambda *k: np.random.RandomState([seme, *k]).rand(); tall = 6.2 + seme * .7; legno = 0x7a5238; bl = []
    for i in range(9): q = i / 8; a = i * 2.4 + seme; o = (1.45 - 1.15 * q) * (.75 + .5 * h(i)); ra = .82 - .22 * q + .14 * h(i, 2); bl.append(((math.sin(a) * o, tall * (.52 + .43 * q), math.cos(a) * o), (ra, ra * .50, ra)))
    y = np.arange(-.3, tall * .95, .17); tr = np.stack([.05 * np.sin(y * .7 + seme), y, .05 * np.cos(y * .6)], 1); P, padre, R = chioma(c, A, r, bl, tr, .20, (0x35562c, 0x86a24e), legno, 0, 0, cuore=V(0, tall * .55, 0), minimo=.03, passo=.17, punti=1500, foglie_no=True); radici(c, A, r, .21, legno, 5, .35)
    figli = np.bincount(padre[padre >= 0], minlength=len(P)); capi = np.where((R < .024) & (padre >= 0))[0]; d = unit(P[capi] - P[padre[capi]]); lo, hi = P[capi, 1].min(), P[capi, 1].max(); li = np.clip((P[capi, 1] - lo) / (hi - lo) * .6 + r.rand(len(capi)) * .5, 0, 1)[:, None]; buio, sole = rgb(0x35562c), rgb(0x90aa52)
    if A:
        n = 95; i = np.repeat(np.arange(len(capi)), n); a = r.rand(len(i)) * 6.2832; dd = d[i]; e = unit(np.cross(dd, su + r.normal(0, .05, dd.shape))); f = np.cross(e, dd); lungo = unit(dd * r.uniform(.45, 1.1, len(i))[:, None] + e * np.cos(a)[:, None] + f * np.sin(a)[:, None] + su * .18); b = P[capi[i]] - dd * (r.rand(len(i)) * .16)[:, None]
        c.stampa(foglia(1., .022, 4, 1, 0, .16, picciolo=0), assi(lungo, su + r.normal(0, .3, lungo.shape)) * r.uniform(.20, .28, len(i))[:, None, None], b, (buio + (sole - buio) * li[i]) * r.uniform(.8, 1.2, len(i))[:, None], AGHI, mosso=.014 * b[:, 1], dove='foglie'); print('aghi', len(i))
    else:
        via = np.ones(len(capi), bool); scelti = []
        for j in r.permutation(len(capi)):
            if via[j]: scelti.append(j); via &= np.linalg.norm(P[capi] - P[capi[j]], axis=1) > .24
        s = np.array(scelti)[:330]; p, g = P[capi[s]], unit(d[s] * .5 + su * .55 + r.normal(0, .3, (len(s), 3))); n = unit(unit(p - V(0, tall * .62, 0)) + su * .5)
        for k in (0, 1): c.stampa(carta(1., 1., 0, .05, 1), assi(g, np.cross(g, V(1, .2, .3)) if k else np.cross(g, V(.2, .1, 1))) * r.uniform(.46, .60, len(s))[:, None, None], p - g * .24, (buio + (sole - buio) * li[s]) * 1.2, 27, ombra=np.array([[.62, .62, 1.12, 1.12]]) * np.ones((len(s), 1)), mosso=.014 * p[:, 1], N=n, dove='foglie')
    return c

# --- la palma ---
def fronda_curva(L, alza, molle, n=40):
    """La costa è una canna elastica: sottile in punta, piegata dal suo peso. Si cerca la forma in equilibrio."""
    s = np.linspace(0, 1, n); ds = L / (n - 1); EI = (1.02 - s) ** 2.6 * 1.; w = np.interp(s, (0, .15, .5, 1), (.4, 1., 1., .35)); th = np.full(n, alza)
    for _ in range(300):
        x = np.r_[0, (np.cos(th)[:-1] * ds).cumsum()]; W = w[::-1].cumsum()[::-1]; Wx = (w * x)[::-1].cumsum()[::-1]; M = Wx - W * x; k = -molle * M / EI / n; nuova = alza + np.r_[0, (k[:-1] * ds).cumsum()]; th = th * .9 + np.maximum(nuova, -1.62) * .1
    return np.r_[0, (np.cos(th)[:-1] * ds).cumsum()], np.r_[0, (np.sin(th)[:-1] * ds).cumsum()], th
def palma(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 5); h = lambda *k: np.random.RandomState([seme, *k]).rand(); tall = 4.4 + seme * .55; lean = .5 + h(4) * .9; legno = 0xa58a68
    t = np.linspace(-.08, 1, 90 if A else 9); X = lean * np.maximum(0, t) ** 1.55; ra = .115 + .05 * np.exp(-t * 3) + .11 * np.exp(-np.maximum(0, t) * 22) - .012 * t; an = .0035 * np.sin(t * tall * 9 * 6.2832) if A else 0; c.tubo(np.stack([X, t * tall, .05 * np.sin(t * 3 + seme)], 1), ra + an, rgb(legno), SCORZA_PALMA, 36 if A else 7, tappi=False, dove='rami')
    cima = V(lean, tall, .05 * math.sin(3 + seme)); buio, sole = rgb(0x2f5a28), rgb(0x8fae4a)
    if A:
        for i in range(70): a = r.rand() * 6.2832; q = r.rand(); d = V(math.sin(a), 0, math.cos(a)); b = cima + V(0, .10 - q * .42, 0) + d * (.10 + .03 * q); c.tubo([b, b + d * .05 - su * .10, b + d * .035 - su * (.2 + .15 * r.rand())], [.012, .010, .002], rgb(0x7a5a38) * r.uniform(.6, 1.2), SCORZA, 5, dove='fibre')
        for i in range(24): c.tubo([V(.0 + r.uniform(-.2, .2), -.05, 0) + V(math.sin(i) * .2, 0, math.cos(i) * .2), V(math.sin(i) * .33, -.0, math.cos(i) * .33), V(math.sin(i) * .52, -.08, math.cos(i) * .52)], [.02, .014, .006], rgb(0x7a6046), SCORZA, 6, dove='rami')
    n = 19 if A else 15
    for i in range(n):
        q = i / (n - 1); a = i * 2.39996 + seme; alza = mix(1.32, -.28, q ** .9) + r.uniform(-.08, .08); L = mix(1.9, 2.75, math.sin(min(1, q * 1.3) * 1.57)) * r.uniform(.92, 1.08); x, y, th = fronda_curva(L, alza, mix(.75, 1.45, q)); d = V(math.sin(a), 0, math.cos(a)); lat = V(d[2], 0, -d[0]); vec = q > .93; storta = r.uniform(-.25, .25)
        Q = cima + V(0, .06, 0) + d * (x + .06)[:, None] + su * y[:, None] + lat * (storta * (x / L) ** 2 * L * .4)[:, None]; s = np.linspace(0, 1, len(Q)); T = unit(np.gradient(Q, axis=0)); Nn = unit(np.cross(T, lat)); Nn = np.where((Nn @ su)[:, None] < 0, -Nn, Nn); giro = r.uniform(-.3, .3) + s * r.uniform(-.5, .5); Lt = unit(lat * np.cos(giro)[:, None] + Nn * np.sin(giro)[:, None]); Nn = np.cross(Lt, T); Nn = np.where((Nn @ su)[:, None] * np.cos(th)[:, None] < 0, -Nn, Nn)
        verde = (buio + (sole - buio) * np.clip(1 - q * .9 + r.uniform(-.15, .15), 0, 1)) if not vec else rgb(0xa8894a); mo = lambda s_: .05 + .22 * np.asarray(s_) ** 1.5
        if A:
            c.tubo(Q, .030 * (1 - s) ** .8 + .004, rgb(0x9aa050) if not vec else rgb(0x9a7440), RAMO, 10, dove='coste'); ss = np.linspace(.13, .995, 78); f = lambda Z: np.stack([np.interp(ss, s, Z[:, j]) for j in range(3)], 1); q0, t0, l0, n0 = f(Q), f(T), f(Lt), f(Nn); w = .62 * np.sin(np.pi * np.clip(ss * .90 + .10, 0, 1)) ** .62 + .05
            for e in (-1, 1):
                j = r.uniform(-.09, .09, len(ss)); lungo = unit(l0 * e + t0 * (.55 + .5 * ss + j)[:, None] - n0 * .10 - su * (.18 + .30 * q + r.rand(len(ss)) * .12)[:, None]); M = assi(lungo, n0 + l0 * -e * .55); ww = w * r.uniform(.88, 1.08, len(ss)); M = M * np.stack([np.full(len(ss), 1.), ww, ww], -1)[:, None]; col = np.tile(verde, (len(ss), 1)) * r.uniform(.8, 1.2, len(ss))[:, None]
                c.stampa(foglia(1., .050, 7, 1, .30, .22), M, q0 + n0 * .008, col, FRONDA, mosso=mo(ss), dove='foglie')
        else:
            k = np.array([0, .16, .36, .58, .80, 1.0]); f = lambda Z: np.stack([np.interp(k, s, Z[:, j]) for j in range(3)], 1); q0, l0, n0 = f(Q), f(Lt), f(Nn); w = .66; U = np.array([-1, 0, 1.]); P = q0[:, None] + l0[:, None] * (U * w)[None, :, None] - n0[:, None] * (np.abs(U) * w * .16)[None, :, None] - su * (np.abs(U) * w * .30)[None, :, None]; G = np.stack(np.meshgrid((U + 1) / 2, k), -1); N = unit(n0[:, None] + su * .5 + l0[:, None] * U[None, :, None] * .3); om = np.clip(.45 + k * 1.1, 0, 1.12)[:, None] * np.ones(3); S = np.stack([np.repeat(mo(k)[:, None], 3, 1), 0 * om], -1)
            for e in (1, -1): z = slice(None, None, e); c.griglia(P[:, z], verde * 1.3 * (1 if e > 0 else .72), FRONDA, N=N[:, z] * (V(1, 1, 1) if e > 0 else V(1, .35, 1)), ombra=om, grana=G[:, z], stoffa=S, dove='foglie')
    for i in range(7 if A else 5): a = i * 1.7 + seme; o = cima + V(math.sin(a) * .20, -.20 - .05 * (i % 3), math.cos(a) * .20); c.palla(o, (.115, .135, .115), rgb(0x6d4a26) if i % 2 else rgb(0x6f8034), 0 if not A else SCORZA, 26 if A else 6, dove='cocchi'); (c.tubo([o + V(0, .12, 0), cima - V(0, .02, 0)], .010, rgb(0x8a8a40), RAMO, 6, dove='cocchi') if A else None)
    return c

PIANTE = dict(pino=pino, palma=palma, abete=abete, latifoglia=latifoglia)

# --- cespugli, erba, resti sulla riva, ceppo, colture ---
FIORI = [None, 0xc9587c, None]
def cespuglio(A, seme=1):
    """1 tondo e fitto, 2 fiorito, 3 sciolto."""
    c = Cantiere(seme); r = np.random.RandomState(seme * 3); h = lambda *k: np.random.RandomState([seme, *k]).rand(); bl = []
    for i in range(6): a = i * 2.4 + seme; o = .36 + h(i) * .20 if i else 0; q = (.30 if i else .44) + h(i, 2) * .13; bl.append(((math.sin(a) * o, q * (.70 if i else 1.0) + .05, math.cos(a) * o), (q, q * .9, q)))
    verdi = [(0x33542a, 0x7d9a45), (0x2f5230, 0x6a9150), (0x465d2c, 0x94a354)][seme - 1]; tr = [(0, -.05, 0), (.01, .06, 0), (0, .14, .01)]
    P, padre, R = chioma(c, A, r, bl, tr, .035, verdi, 0x6b5442, [6500, 6500, 3800][seme - 1], [150, 140, 110][seme - 1], passo=.055, punti=1300, misura=[.075, .085, .115][seme - 1], onda=.030, carta_l=[.36, .36, .44][seme - 1], cuore=V(0, .2, 0), kind=RAMO if A else RAMETTO, minimo=.0085)
    if FIORI[seme - 1]:
        fini = np.array([i for i in range(len(P)) if R[i] < .012]); B = np.array([[*b[0], *b[1]] for b in bl]); w = np.min([np.linalg.norm((P[fini] - b[:3]) / b[3:], axis=1) for b in B], 0); k = fini[np.argsort(-w)][: (60 if A else 40)][:: (2 if A else 2)]
        for i in k:
            n = unit(P[i] - V(0, .15, 0) + r.normal(0, .15, 3)); o = P[i] + n * .055; e = unit(np.cross(n, V(.3, 1, .2))); f = np.cross(n, e); col = rgb(0xc9587c) if r.rand() < .7 else rgb(0xe6b3c2); g = r.rand() * 6
            for q in range(5):
                a = g + q * 1.2566; d = e * math.cos(a) + f * math.sin(a); m = petalo(r) if A else (np.array([(0, 0, 0), (-.42, .7, .1), (0, 1.02, .22), (.42, .7, .1)], float), np.tile(V(0, 0, 1), (4, 1)), np.array([(0, 1, 2, 3)]), np.zeros((4, 2))); c.stampa(m, assi([d], [n]) * (.052 if A else .072), [o + n * .0015 * q], [col * r.uniform(.85, 1.1)], PETALO if A else 0, ombra=np.array([[.55, 1, 1.05, 1]]) if not A else None, mosso=[.03 * o[1]], N=[unit(n + su * .4)] if not A else None, dove='fiori')
            if A:
                # il calice verde sotto, e la colonna degli stami con i granelli di polline
                for q in range(5): a = g + q * 1.2566 + .6; c.stampa(foglia(1., .42, 5, 2, .1, -.3), assi([e * math.cos(a) + f * math.sin(a)], [n]) * .024, [o - n * .003], [rgb(0x5f7f3c)], RAMO, mosso=[.03 * o[1]], dove='fiori')
                gi = e * r.normal(0, .25) + f * r.normal(0, .25); st = lambda t: o + n * (.048 * t) + gi * .02 * t * t; c.tubo([st(0), st(.35), st(.7), st(1)], [.0030, .0022, .0018, .0014], rgb(0xe9c3a8), PETALO, 8, dove='fiori')
                for q in range(34): t = r.uniform(.45, 1.02); a = q * 2.4; d = e * math.cos(a) + f * math.sin(a); p = st(t); z = p + d * r.uniform(.0035, .0065) + n * .002; c.tubo([p, z], [.0004, .0004], rgb(0xf0d6b0), PETALO, 3, dove='fiori'); c.palla(z, (.0012,) * 3, rgb(0xd9a02c) * r.uniform(.8, 1.2), 0, 6, dove='fiori')
    return c

def filo_erba(c, r, base, a, lungo, largo, piega, col, n=7, nw=1, kind=ERBA, onda=.3):
    t = np.linspace(0, 1, n); d = V(math.sin(a), 0, math.cos(a)); L = V(d[2], 0, -d[0]); th = 1.45 - piega * t ** 1.3; ds = lungo / (n - 1); x = np.r_[0, (np.cos(th)[:-1] * ds).cumsum()]; y = np.r_[0, (np.sin(th)[:-1] * ds).cumsum()]; Q = base + d * x[:, None] + su * y[:, None]; w = largo * .5 * np.minimum(1, (1 - t) * 1.9) ** .7 * (.75 + .25 * np.minimum(1, t * 5)) + .0006; U = np.linspace(-1, 1, int(nw * 2 + 1)); Nn = unit(np.stack([-np.sin(th) * d[0], np.cos(th), -np.sin(th) * d[2]], 1)); P = Q[:, None] + L * (U * w[:, None])[..., None] + Nn[:, None] * (np.abs(U) * w[:, None] * .45)[..., None]
    c.griglia(P[:, ::-1], np.asarray(col)[None, None] * np.linspace(.62, 1.15, n)[:, None, None] * np.ones((1, len(U), 1)), kind, N=(unit(Nn[:, None] + L * (U * -.35)[None, :, None] + su * .3) * np.ones((1, len(U), 1)))[:, ::-1], grana=np.stack(np.meshgrid(U, t), -1)[:, ::-1], stoffa=np.stack([np.repeat((onda * lungo * t ** 2)[:, None], len(U), 1), np.zeros((n, len(U)))], -1), dove='erba'); return Q[-1]
def ciuffo(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 17); verdi = [0x7f9a3e, 0x6d8c37, 0x94a848]
    if A:
        for i in range(95): a = r.rand() * 6.2832; o = r.rand() ** .5 * .10; filo_erba(c, r, V(math.sin(a) * o, -.02, math.cos(a) * o), a + r.normal(0, .5), r.uniform(.22, .62), r.uniform(.007, .014), r.uniform(.3, 1.7), rgb(verdi[i % 3]) * r.uniform(.75, 1.2) if r.rand() > .08 else rgb(0xb8a15a), 9)
    else:
        for i in range(3): a = i * 1.047 + seme; d = V(math.sin(a), 0, math.cos(a)); c.stampa(carta(.86, .62, 0, 0, 1), assi([su], [d]), [V(0, -.03, 0)], [rgb(verdi[i]) * 1.25], ERBA, ombra=np.array([[.6, .6, 1.1, 1.1]]), mosso=np.array([[0, 0, .16, .16]]), N=[unit(su + d * .25)], dove='erba')
    if seme > 3 or seme == 2:
        col = {2: 0xf3ead0, 4: 0xf3ead0, 5: 0xe8c04a}[seme]
        for i in range(5 if A else 3):
            a = i * 2.1 + seme; o = V(math.sin(a) * .16, .38 + .05 * i, math.cos(a) * .16); n = unit(su + V(math.sin(a), 0, math.cos(a)) * .5); (c.tubo([V(0, 0, 0), o * V(.5, .6, .5), o], .004, rgb(0x6f8c3a), ERBA, 6, dove='erba') if A else None); e = unit(np.cross(n, V(1, .1, 0))); f = np.cross(n, e)
            if A:
                for q in range(13): b = q * .4833 + r.normal(0, .06); c.stampa(petalo(r, .40, 8, 2), assi([e * math.cos(b) + f * math.sin(b)], [n]) * .042 * r.uniform(.85, 1.1), [o + n * .004], [rgb(col)], PETALO, mosso=[.08], dove='fiori')
                c.palla(o + n * .006, (.014, .009, .014), rgb(0xd8a52a), 0, 12, dove='fiori')
            else: q = [o + (e * math.cos(b) + f * math.sin(b)) * .06 for b in np.arange(6) * 1.0472]; c.metti(np.array([o + n * .012, *q]), np.tile(unit(n + su), (7, 1)), np.array([(0, 1 + k, 1 + (k + 1) % 6, 1 + (k + 1) % 6) for k in range(6)]), np.r_[[rgb(0xd8a52a)], np.tile(rgb(col), (6, 1))], np.zeros((7, 2)), 0, stoffa=np.tile([.08, 0], (7, 1)), dove='fiori')
    return c

def sasso(c, o, raggi, col, A, seme, kind=17, dove='sassi', spigoli=.28, giro=0., fine=(6, 4)):
    """Un sasso vero: una palla tagliata da piani a caso, consumata sugli spigoli."""
    r = np.random.RandomState(seme); n = 40 if A else fine[0]; m = n // 2 if A else fine[1]; th = np.linspace(0, np.pi, m + 1); ph = np.linspace(0, 2 * np.pi, n + 1); T, F = np.meshgrid(th, ph, indexing='ij'); D = np.stack([np.sin(T) * np.cos(F), np.cos(T), np.sin(T) * np.sin(F)], -1); piani = unit(r.normal(size=(11, 3))); q = r.uniform(1 - spigoli, 1.02, 11); d = D @ piani.T; rr = np.where(d > .05, q / np.maximum(d, .05), 9.); rr = np.r_['-1', rr, np.full(rr.shape[:-1] + (1,), 1.12)]; rr = -np.log(np.exp(-22 * rr).sum(-1)) / 22
    if A:
        rr += .02 * np.sin(D[..., 0] * 9 + seme) * np.sin(D[..., 1] * 7) * np.sin(D[..., 2] * 8 + 1)
    rr[0] = rr[0].mean(); rr[-1] = rr[-1].mean(); rr[:, -1] = rr[:, 0]; s, k = math.sin(giro), math.cos(giro); P = D * rr[..., None] * np.asarray(raggi); P = np.stack([P[..., 0] * k + P[..., 2] * s, P[..., 1], P[..., 2] * k - P[..., 0] * s], -1) + np.asarray(o); g = np.stack([P[..., 0] + P[..., 1] * .4, P[..., 2] + P[..., 1] * .6], -1); Nn = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); w = P - np.asarray(o); Nn = np.where((Nn * w).sum(-1, keepdims=True) < 0, -Nn, Nn); Nn[0] = V(0, 1, 0); Nn[-1] = V(0, -1, 0); c.griglia(P[::-1], col, kind, N=Nn[::-1], grana=g[::-1], dove=dove, dritto=True)

def conchiglia(c, o, s, giro, A, col):
    """Una valva di capasanta, con le coste a ventaglio."""
    n, m = (49, 14) if A else ((11, 4), (7, 3), (5, 2))[LIV]; a = np.linspace(-1.15, 1.15, n); t = np.linspace(.0, 1, m); AA, T = np.meshgrid(a, t); co = np.abs(np.sin(AA * 9.5)) if A else np.arange(n)[None] % 2 * np.ones((m, 1)); R = T * (1 - .06 * AA ** 2 + .03 * co); x, z = R * np.sin(AA), R * np.cos(AA) - .5; y = .34 * np.sin(np.pi * np.clip(T * .86 + .1, 0, 1)) * (1 - .3 * AA ** 2) + co * (.035 if A else .06) * T; k, q = math.cos(giro), math.sin(giro); P = np.stack([x * k + z * q, y, z * k - x * q], -1) * s + np.asarray(o); C = rgb(col) * (.8 + .25 * np.sin(T * 17)[..., None] * .5 + .2 * co[..., None]); c.griglia(P, C, 0, verso=(0, 1, 0), dove='sassi')
def riva(A, seme=1):
    """Quattro mucchietti di resti: sassi, conchiglie, un legno portato dal mare, una noce e una cima."""
    c = Cantiere(seme); r = np.random.RandomState(seme * 23); gr = [0x9a948a, 0x7c776f, 0xb8ab98, 0x6f6a66]
    for i in range(16 if A else (11, 8, 5)[LIV]): a = r.rand() * 6.2832; o = r.rand() ** .6 * .42; q = r.uniform(.02 if A else .03, .11); sasso(c, (math.sin(a) * o, q * .28, math.cos(a) * o), (q, q * r.uniform(.5, .75), q * r.uniform(.7, 1.)), rgb(gr[i % 4]), A, seme * 50 + i, spigoli=.12, fine=((8, 5), (6, 4), (5, 3))[LIV])
    if seme in (1, 2):
        for i in range(4): a = i * 1.7 + seme; conchiglia(c, (math.sin(a) * .27, .012, math.cos(a) * .27), .075 + .02 * i, a * 3, A, [0xe9ddc8, 0xd9b79a, 0xe8c4b4, 0xd8cbb8][i])
    if seme == 2:  # una stella marina
        o = V(-.1, .022, .02)
        for k in range(5): a = k * 1.2566 + .3; d = V(math.sin(a), 0, math.cos(a)); c.tubo([o, o + d * .07 + su * .006, o + d * .15 - su * .012], [.036, .024, .006], rgb(0xc8703c), 23, 14 if A else 5 - LIV, schiaccia=None, dove='sassi')
    if seme == 3:
        t = np.linspace(-1, 1, 30 if A else 8 - LIV * 2); Q = np.stack([t * .85, .085 + .03 * np.sin(t * 3), .10 * np.sin(t * 2.2)], 1); c.tubo(Q, .085 * (1 - .55 * np.abs(t) ** 2.2) + .004 * np.sin(t * 31), rgb(0xb3a48c), SCORZA, 22 if A else 8 - LIV * 2, dove='legno'); c.tubo([(.10, .10, .06), (.30, .32, .24), (.40, .56, .33), (.52, .66, .34)], [.045, .032, .02, .006], rgb(0xb8aa92), SCORZA, 14 if A else 4, dove='legno'); c.tubo([(-.3, .09, -.02), (-.42, .20, -.20), (-.5, .24, -.36)], [.035, .02, .006], rgb(0xb0a088), SCORZA, 12 if A else 4, dove='legno')
    if seme == 4:
        c.palla((.12, .09, .05), (.10, .115, .10), rgb(0x6d4a2a), 21, 30 if A else 10 - LIV * 2, dove='cocchi'); a = np.linspace(0, 11, 60 if A else 20) if LIV < 2 else np.linspace(0, 6.6, 8); c.tubo(np.stack([-.18 + np.cos(a) * (.13 - a * .004), .02 + a * .0035, np.sin(a) * (.13 - a * .004)], 1), .013, rgb(0xb89a68), CORDA, 10 if A else 4, dove='legno')
    return c
def ceppo(A, seme=1):
    # il fusto e le radici sono una pelle sola: il piede si allarga e corre in cinque creste, così niente è infilato dentro
    c = Cantiere(seme); r = np.random.RandomState(seme * 29); n = 180 if A else 30; a = np.linspace(0, 2 * np.pi, n + 1); on = lambda k, s: np.interp(a, np.linspace(0, 2 * np.pi, k + 1), np.r_[(v := np.random.RandomState(s).uniform(-1, 1, k)), v[0]])
    y = np.r_[-.14, -.06, np.linspace(0, .16, 26), np.linspace(.18, .42, 26)] if A else np.array([-.14, -.02, .035, .085, .16, .28, .42]); fusto = np.interp(y, [-.14, 0, .08, .2, .34, .42], [.42, .355, .312, .282, .268, .262]); cime = np.arange(5) * 1.2566 + .4 + np.array([0, .16, -.12, .10, -.08]); lungo = np.array([.34, .25, .38, .28, .33]); f = np.exp(-np.maximum(y, 0) / .062)
    da = (a[:, None] - cime + np.pi) % (2 * np.pi) - np.pi; cresta = np.exp(-(da / .30) ** 2) @ lungo; R = fusto[:, None] + f[:, None] * cresta + .010 * on(18, 5) * np.clip(1 - f, .3, 1)[:, None] + (.006 * on(60, 7) * np.clip(1 - f, .4, 1)[:, None] if A else 0); storta = (np.exp(-(da / .45) ** 2) @ (np.array([1, -1, 1, 1, -1]) * .22)) * np.clip(f[:, None] - .25, 0, 1); b = a + storta; Y = y[:, None] + .010 * on(12, 4) * (y / .42)[:, None].clip(0) ** 4 - .05 * np.clip(f[:, None] - .5, 0, 1) * cresta / .34
    P = np.stack([np.cos(b) * R, Y, np.sin(b) * R], -1); corsa = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P.mean(1) * 0 + np.c_[fusto + f * cresta.mean(), y, 0 * y], axis=0), axis=1))]
    c.griglia(P[::-1], rgb(0x7a5a3c), SCORZA, grana=np.stack(np.meshgrid(corsa[::-1], a / (2 * np.pi) * 2.4, indexing='ij'), -1), ombra=np.interp(y[::-1], [-.05, .02, .12], [.55, .75, 1])[:, None] * np.ones(n + 1), dove='legno')  # i solchi della corteccia corrono in su, due giri giusti di figura: nessuna riga dove si chiude
    # la cima segata nasce dallo stesso orlo della corteccia: niente fessura. Gli anelli da vicino sono nella figura del taglio
    q = np.r_[0, np.linspace(.02, 1, 60)] if A else np.array([0, 1.]); O = P[-1]; ce = np.r_[0., O[:, 1].mean() + .001, 0.]; G = ce + (O - ce) * q[:, None, None]; G[:, :, 1] = ce[1] + (O[:, 1] - ce[1]) * q[:, None] ** 3
    if A: an = .5 + .5 * np.sin(q * 62 + np.sin(q * 9) * 2); C = rgb(0xc99a62) + (rgb(0xe4c08a) - rgb(0xc99a62)) * an[:, None]; C = np.where((q > .93)[:, None], rgb(0x6a4c30), C); c.griglia(G, C[:, None] * np.ones((1, n + 1, 1)), 0, verso=(0, 1, 0), dove='legno')
    else: c.griglia(G, rgb(0xd9b27c), TAGLIO, grana=np.stack([.5 + .5 * np.cos(a) * q[:, None], .5 + .5 * np.sin(a) * q[:, None]], -1), verso=(0, 1, 0), dove='legno')
    for i in range(9 if A else 6): q = i / (8 if A else 5); b = V(mix(-.19, -.02, q), .40, mix(-.10, -.21, q)) + r.normal(0, .008, 3) * V(1, 0, 1); hh = (.05 + .10 * math.sin(3.1 * (q * .8 + .1))) * r.uniform(.6, 1.15) * (1 if A else .7); c.tubo([b, b + V(.002, hh * .6, 0), b + V(.006, hh, .004)], [.017, .012, .002] if A else [.022, .015, .003], rgb(0xd9b27c) * r.uniform(.85, 1.1), 1, 7 if A else 4, schiaccia=.5, dove='legno')
    for i in range(18 if A else 5): b = r.rand() * 6.28; o = r.uniform(.42, .72); sasso(c, (math.sin(b) * o, .012, math.cos(b) * o), (r.uniform(.02, .05), .008, r.uniform(.012, .025)), rgb(0xd9b27c) * r.uniform(.8, 1.1), A, i, 1 if A else 0, 'schegge', giro=b * 3)
    return c

LIV = 0  # le piante dei campi si ripetono a centinaia: per media e lunga distanza si fanno apposta, il decimatore qui non sa scegliere
def canna(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 31)
    for i in range(4 if A else 3):
        a = i / 3 * 6.2832 + seme; d = V(math.sin(a), 0, math.cos(a)); alto = 2.9 * r.uniform(.86, 1.1); on = alto * .11; col = rgb([0x9aa24a, 0x8c8440, 0xa79a52][i % 3]); n = 17; y = np.linspace(-.02, 1, 150) if A else np.array([-.02, .2, .23, .45, .48, .72, .75, 1]) if not LIV else np.array([-.02, .5, 1]) if LIV == 1 else np.array([-.02, 1]); Q = d * (.10 + .30 * np.maximum(0, y) ** 1.6)[:, None] + su * (y * alto)[:, None]
        if A: f = (y * n) % 1; ra = .030 + .0045 * np.exp(-((f - .02) / .05) ** 2) + .0045 * np.exp(-((f - .98) / .05) ** 2) - .008 * y; C = col * (.86 + .3 * f)[:, None]; C = np.where(((f > .93) | (f < .04))[:, None], rgb(0x6a5638), C)
        else: ra, C = .031 - .010 * y, col[None] * np.array([.8, 1.05, .6, 1.05, .6, 1.1, .7, 1.] if not LIV else [.8, .95, 1.][:len(y)])[:, None]
        c.tubo(Q, ra, C, 0, 16 if A else 3, tappi=False, stoffa_y=on / alto, dove='erba')
        for k in range(15 if A else (10, 7, 5)[LIV]): q = .42 + .57 * k / (14 if A else (9, 6, 4)[LIV]); b = np.array([np.interp(q, y, Q[:, j]) for j in range(3)]); filo_erba(c, r, b, a + k * 2.4 + .5, r.uniform(1.0, 1.4) * (1.1 - .35 * abs(q - .8)), .055 if A else (.075, .09, .13)[LIV], r.uniform(2.0, 3.1) if q < .9 else 1.0, rgb([0x86ad3f, 0x9bbd4c, 0x739c38][k % 3]) if q > .55 or r.rand() > .5 else rgb(0xb8a860), 18 if A else (5, 4, 3)[LIV], 2 if A else .5, onda=.18, **({} if A else dict(kind=0)))
    return c
def grano(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 37); m = 9 if A else (8, 7, 5)[LIV]
    for i in range(m):
        a = i / m * 6.2832 + seme; d = V(math.sin(a), 0, math.cos(a)); alto = .84 * r.uniform(.85, 1.12); on = .11 * alto; col = rgb(0xc9a448) * r.uniform(.85, 1.1); t = np.linspace(0, 1, 20 if A else 3); Q = d * (.10 * r.uniform(.4, 1.1) + .11 * t ** 2)[:, None] + su * (t * alto)[:, None]; tip = Q[-1]
        if A: c.tubo(Q, .0055 - .002 * t, col, 0, 8, tappi=False, stoffa_y=on / alto, dove='erba')
        elif LIV == 2: l = V(d[2], 0, -d[0]) * .008; e_ = unit(su * .2 + d); c.metti(np.array([Q[0] - l, Q[0] + l, tip + l, tip - l]), np.tile(e_, (4, 1)), np.array([(0, 1, 2, 3)]), np.tile(col, (4, 1)), np.zeros((4, 2)), 0, stoffa=np.array([[0, 0], [0, 0], [on, 0], [on, 0]]), dove='erba')
        else: c.tubo(Q if not LIV else Q[[0, -1]], .006, col, 0, 3, tappi=False, stoffa_y=on / alto, dove='erba')
        # la spiga si china dal peso
        g = unit(d * .55 + su); s = np.linspace(0, 1, 11 if A else 4); S = tip + g * (.20 * s)[:, None] - su * (.035 * s ** 2)[:, None]; oro_ = rgb(0xeac468) if i % 2 else rgb(0xdcb050)
        if A:
            c.tubo(S, .004, col, 0, 6, dove='erba')
            for k, p in enumerate(S[:-1]):
                for e in range(4): b = e * 1.5708 + k * .78; l = unit(np.cross(g, V(1, 0, .2))); w = np.cross(g, l); u = l * math.cos(b) + w * math.sin(b); o = p + u * .010; ax = unit(g + u * .35); c.tubo([o, o + ax * .012, o + ax * .026], [.004, .0068, .0015], oro_ * r.uniform(.85, 1.1), 0, 7, dove='erba'); c.tubo([o + ax * .024, o + ax * .10 + g * .03], [.0009, .0003], oro_ * 1.1, 0, 3, tappi=False, dove='erba')
        else:
            # la spiga è a denti: ogni giro di chicchi sporge e rientra, e in cima si apre il ventaglio delle reste
            if LIV: f = np.linspace(0, 1, 5 - LIV); c.tubo(np.stack([np.interp(f, s, S[:, j]) for j in range(3)], 1), [.010, .021, .018, .004] if LIV == 1 else [.012, .024, .004], oro_ * np.array([.8, 1.1, .85, 1.1] if LIV == 1 else [.8, 1., 1.1])[:, None], 0, 3, dove='erba', tappi=False, stoffa_y=on / alto)
            else: f = np.linspace(0, 1, 8); c.tubo(np.stack([np.interp(f, s, S[:, j]) for j in range(3)], 1), [.006, .019, .011, .020, .011, .018, .009, .004], oro_ * np.array([.6, 1.15, .62, 1.15, .62, 1.15, .7, 1.1])[:, None], 0, 3, dove='erba', tappi=False, stoffa_y=on / alto)
            l = unit(np.cross(g, V(1, 0, .2))); w = np.cross(g, l)
            for k in range((6, 3, 1)[LIV]): b = k * 6.2832 / (6, 3, 1)[LIV]; u = l * math.cos(b) + w * math.sin(b); o = tip + g * (.05 + .025 * k) - su * .01; q = np.array([o + np.cross(g, u) * (.003 + .004 * LIV), o - np.cross(g, u) * (.003 + .004 * LIV), o + g * .17 + u * .05]); c.metti(q, np.tile(unit(su + d), (3, 1)), np.array([(0, 1, 2, 2)]), np.tile(oro_ * 1.1, (3, 1)), np.zeros((3, 2)), 0, stoffa=np.tile([on, 0], (3, 1)), dove='erba')
        if (i % 2 or A) and not LIV: filo_erba(c, r, Q[len(Q) // 2], a + 1, .30, .011 if A else .014, 2.2, rgb(0xcaa850), 10 if A else 4, 1 if A else .5, onda=.15, **({} if A else dict(kind=0)))
    return c
def cotone(A, seme=1):
    c = Cantiere(seme); r = np.random.RandomState(seme * 41); c.tubo([(0, -.02, 0), (.01, .3, 0), (0, .60, .01)], [.014, .010, .004], rgb(0x7a4f38), 0, 10 if A else 3, tappi=False, dove='erba'); punte = []
    for i in range(9): q = .12 + .48 * i / 8; a = i * 2.39996 + seme; d = V(math.sin(a), 0, math.cos(a)); L = .30 * (1.25 - q); b = su * q; e = b + d * L + su * .12; (c.metti(np.array([b - su * .008, b + su * .008, e]), np.tile(unit(su + V(d[2], 0, -d[0])), (3, 1)), np.array([(0, 1, 2, 2)]), np.tile(rgb(0x7a4f38), (3, 1)), np.zeros((3, 2)), 0, dove='erba') if LIV == 2 else c.tubo([b, b + d * L * .5 + su * .08, e] if not LIV else [b, e], [.006, .004, .002] if A else [.007, .006, .004] if not LIV else .006, rgb(0x7a4f38), 0, 6 if A else 3, tappi=A, dove='erba')); punte.append((e, d, a, b, L))
    for i, (e, d, a, b, L) in enumerate(punte):
        for k in range(3 if A else (2, 2, 1)[LIV]):  # foglie a tre punte
            h = .45 + .25 * k if A else .5 + .32 * k; p = b + (e - b) * h + (0 if A else su * (.08 - .06) * (1 - abs(2 * h - 1))); w = a + (k - 1) * .9 if A else a + (k - .5) * 1.7; g = V(math.sin(w), -.12 if A else -.28, math.cos(w)); n = unit(su + d * .25); col = rgb([0x5f8a3c, 0x6f9a44][i % 2]) * r.uniform(.8, 1.15)
            if A:
                c.tubo([p, p + g * .05], .002, rgb(0x7a5a38), 0, 4, dove='erba')
                for z, s in ((-.75, .72), (0, 1.), (.75, .72)): dd = V(math.sin(w + z), -.12, math.cos(w + z)); c.stampa(_viva(foglia(1., .55, 9, 3), r), assi([dd], [n]) * .15 * s, [p + g * .05], [col], RAMO, mosso=[.03], dove='foglie')
            else:  # tre punte piegate lungo la nervatura: due lati con luce diversa
                l = unit(np.cross(su, g)); z = (.62, .66, .78)[LIV]; q = np.array([p, p + (g * .10 + l * .17) * z - su * .02, p + (g * .17 + l * .06) * z, p + g * .33 * z - su * .02, p + (g * .17 - l * .06) * z, p + (g * .10 - l * .17) * z - su * .02, p + g * .16 * z + su * .012]); T = np.array([(0, 1, 2, 6), (6, 2, 3, 3), (6, 3, 4, 4), (0, 6, 4, 5)]); N = np.array([n, unit(n + l * .55), unit(n + l * .35), n, unit(n - l * .35), unit(n - l * .55), n]); q, N, T = (q, N, T) if LIV < 2 else (q, N, np.array([(0, 1, 3, 3), (0, 3, 5, 5)])); c.metti(q, N, T, col * np.array([.6, 1, .95, 1.15, .85, .9, .72])[:, None], np.zeros((7, 2)), 0, stoffa=np.tile([.04, 0], (7, 1)), dove='foglie')
        if i % 2 == 0:
            o = e + su * .02
            for k in range(4 if not LIV else 0): t = k * 1.5708 + a; u = V(math.sin(t), 0, math.cos(t)); c.stampa(foglia(1., .5, 5, 2, .2, -.5) if A else (np.array([(0, 0, 0), (-.25, .6, .1), (0, 1, .3), (.25, .6, .1)], float), np.tile(V(0, 0, 1), (4, 1)), np.array([(0, 1, 2, 3)]), np.zeros((4, 2))), assi([unit(u + su * .15)], [su]) * .085, [o - su * .015], [rgb(0x8a6a48)], RAMO if A else 0, mosso=[.05], dove='foglie')
            for k in range(4 if A else 1):
                t = k * 1.5708 + a + .78; p = o + (V(math.sin(t), 0, math.cos(t)) * .034 + su * .03 if A else su * .03)
                if A:
                    n = 420; D = unit(r.normal(size=(n, 3))); T = unit(D + r.normal(0, .8, D.shape)); q = p + D * .030; c.palla(p, .031, rgb(0xf6f1e4), 0, 18, dove='bioccoli')
                    for j in range(420): c.tubo([q[j], q[j] + T[j] * .006, q[j] + unit(T[j] + D[j] * .3) * .011 - su * .001], [.0012, .0009, .0003], rgb(0xfdfaf2), 0, 3, tappi=False, dove='bioccoli')
                else:  # un fiocco di quattro spicchi gonfi, non una pallina
                    u_ = np.linspace(0, TAU, (9, 6, 5)[LIV]); v_ = np.array([.0, .24, .50, .76, 1.] if not LIV else [0, .33, .72, 1.] if LIV == 1 else [0, .5, 1.]) * math.pi; U_, W_ = np.meshgrid(u_, v_); R_ = 1 + (.20, 0, 0)[LIV] * np.cos(4 * (U_ - t)) * np.sin(W_) ** .6; D_ = np.stack([np.sin(U_) * np.sin(W_), np.cos(W_), np.cos(U_) * np.sin(W_)], -1); D_[0] = [0, .8 if not LIV else 1, 0]; D_[-1] = [0, -.9, 0]; c.griglia((p + su * .004 + D_ * R_[..., None] * V(.058, .050, .058))[::-1], rgb(0xf8f4e8) * (.78 + .24 * R_ / 1.2)[::-1, :, None], 21, verso=None, N=unit(D_ + su * .15)[::-1], grana=np.stack([U_ * .3, W_ * .3], -1)[::-1], dove='bioccoli')
    return c

PIANTE.update(cespuglio=cespuglio, ciuffo=ciuffo, riva=riva, ceppo=ceppo, canna=canna, grano=grano, cotone=cotone)
