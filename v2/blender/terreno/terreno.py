"""Il terreno delle isole: scogli battuti dal mare, massi, una parete di scogliera e un'isoletta intera."""
import math, os, sys
import numpy as np
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'natura'))
from forme import *
from opera import *
from opera import su, TAU
PRATO, SABBIA, SUOLO, FILO = 24, 23, 39, 12
VERDE, VERDE2, SECCO, RENA, RENA2, BAGNATA, TERRA_, FANGO = map(rgb, (0x5f7a2c, 0x7d9440, 0x9c9a52, 0xe3c995, 0xcfae78, 0x9a7b50, 0x6e5a45, 0x54402c))
def me(a, b, w): w = np.asarray(w, float)[..., None]; return a + (b - a) * w
def onde(x, z, f=1., seme=0):
    """Un rumore morbido da 0 a 1."""
    r = np.random.RandomState(seme + 77); s = 0; t = 0
    for i in range(7): a = r.rand() * TAU; k = f * 1.75 ** (i * .6); p = .75 ** i; s = s + p * np.sin((x * math.cos(a) + z * math.sin(a)) * k + r.rand() * 9 + 1.3 * np.sin((z * math.cos(a) - x * math.sin(a)) * k * .7 + r.rand() * 9)); t += p
    return np.clip(.5 + s / t * .8, 0, 1)

class Terra(Opera):
    def innesta(s, c, x, y, z, yaw=0., scala=1.):
        """Mette qui un modello già fatto: una palma, un ciuffo, un cespuglio."""
        with s.at(x, y, z, yaw, scala=scala):
            for (dove, k), q in c.pezzi.items(): s.metti(np.concatenate(q['P']), np.concatenate(q['N']), np.concatenate(q['F']), np.concatenate(q['C']), np.concatenate(q['G']), k, stoffa=np.concatenate(q['S']), dove=dove)
    def bagna(s, riga=.55, verde=1.6):
        """Il segno del mare sulla roccia: alghe scure in basso, una riga chiara di balani, e muschio dove arriva la pioggia."""
        for (d, k), q in s.pezzi.items():
            if k != ROCCIA: continue
            for i, P in enumerate(q['P']):
                C = np.array(q['C'][i]); w = (onde(P[:, 0], P[:, 2], 1.7, 3) - .5) * .5; y = P[:, 1] + w * .5; N = q['N'][i]; C = me(me(C, C * V(.26, .33, .20), smooth(riga * .75, riga * .35, y)), C * 1.35 + .03, smooth(riga * .7, riga * .95, y) * smooth(riga * 1.4, riga * 1.1, y) * .7) if riga > 0 else C; C = me(C, rgb(0x66753a), smooth(.72, .95, N[:, 1]) * smooth(verde, verde + .6, y + w) * .65); q['C'][i] = C
    def fili(s, x, y, z, alto=.16, seme=3):
        """Erba vera, un filo alla volta."""
        r = np.random.RandomState(seme); n = len(x); a = r.rand(n) * TAU; h = alto * r.uniform(.5, 1.35, n); w = r.uniform(.0025, .0055, n); d = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); l = np.stack([-d[:, 2], 0 * a, d[:, 0]], 1); b = np.stack([x, y - .01, z], 1); pg = r.uniform(.15, .75, n); c = me(me(VERDE, VERDE2, r.rand(n)), SECCO, (r.rand(n) > .80) * .8) * V(.86, .80, .84) * r.uniform(.70, 1.2, n)[:, None]; P, C, N = [], [], []
        for t in (0, .4, .75, 1.): m = b + su * (h * t * (1 - .25 * pg * t))[:, None] + d * (h * pg * t * t)[:, None]; ww = (w * (1 - t) ** .6)[:, None]; P += [m - l * ww, m + l * ww]; C += [c * (.45 + .7 * t)] * 2; N += [unit(su + d * -.4)] * 2
        P, C, N = [np.stack(q, 1).reshape(-1, 3) for q in (P, C, N)]; o = np.arange(n)[:, None, None] * 8; F = (np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]])[None] + o).reshape(-1, 4); s.metti(P, N, F, C, np.tile(V(.5, .5), (len(P), 1)), FILO)
    def ciottoli(s, h, dove_, n, seme=5, taglia=(.02, .07), c=(0xa39c8c, 0x8b857b, 0xc9bda6, 0x6f6a64)):
        r = np.random.RandomState(seme)
        for i in range(n): x, z = dove_(r); g = r.uniform(*taglia) * (1 if s.A else 1.7); s.sassi([(x, float(h(V(x), V(z))[0]) + g * .25, z, g)], c[i % len(c)])
    def schiuma(s, giro, n, seme=8):
        """La schiuma: bolle basse, fitte, sulla riga dell'acqua."""
        if not s.A: return
        r = np.random.RandomState(seme); q = scatolina(4, .95, 3, .02)
        a = r.rand(n) * TAU; R = giro(a) + np.abs(r.normal(0, .26, n)) * np.sign(r.rand(n) - .25) + .05; m = onde(np.sin(a) * 9, np.cos(a) * 9, 1.3, 4) > r.rand(n) * .8; a, R = a[m], R[m]; g = r.uniform(.005, .02, len(a)); d = np.zeros((len(a), 3, 3)); d[:, 0, 0] = d[:, 2, 2] = g * 2; d[:, 1, 1] = g * .7; s.stampa(q[:3] + (q[0][:, [0, 2]],), d, np.stack([np.sin(a) * R, .035 + 0 * a, np.cos(a) * R], 1), np.tile(rgb(0xf4f7f5), (len(a), 1)), 0)

def massa(s, uova, k=.3, **kw):
    c = Creta(); [c.uovo(p, r, k) for p, r in uova]; s.roccia(c, **kw)

def scoglio(A, seme=1):
    """Scogli in mare: spuntano a gruppi, neri d'alghe alla base."""
    s = Terra(A, seme); r = s.r
    for i in range(5):
        a = i * 2.4 + seme; d = 0 if not i else .9 + i * .33; g = 1. if not i else r.uniform(.35, .65); x, z = math.sin(a) * d, math.cos(a) * d; massa(s, [((x, .15 * g, z), (1.0 * g, 1.25 * g, .85 * g)), ((x + .35 * g, -.1, z - .3 * g), (.9 * g, .8 * g, .9 * g)), ((x - .4 * g, -.2, z + .35 * g), (.7 * g, .7 * g, .8 * g))], tinta=[0x77726b, 0x827b71, 0x6d6a66][i % 3], passo=.035 if A else .06, tri=620 if not i else 200, buccia=(24, 22) if not i else (12, 12), taglia=.8 * (g + .3), seme=seme * 7 + i)
    s.bagna(.55, 1.0); s.schiuma(lambda a: 1.95 + .3 * np.sin(a * 3 + seme), 14000 if A else 0); return s
def masso(A, seme=1):
    """Un masso nel prato, mezzo affondato, con il muschio in cima."""
    s = Terra(A, seme); g = [.9, .62, 1.15][(seme - 1) % 3]; massa(s, [((0, .25 * g, 0), (.95 * g, .75 * g, .75 * g)), ((.4 * g, .05, .25 * g), (.6 * g, .5 * g, .6 * g)), ((-.45 * g, .5 * g, -.1), (.42 * g, .42 * g, .45 * g))], tinta=[0x8a8479, 0x7b776f, 0x938a7a][(seme - 1) % 3], passo=.022 * g if A else .04 * g, tri=520, buccia=(24, 22), taglia=.42 * g, seme=seme * 3 + 1); s.bagna(-9, .55 * g); h = lambda x, z: 0 * x
    s.ciottoli(h, lambda r: (lambda a, d: (math.sin(a) * d, math.cos(a) * d))(r.rand() * TAU, g * r.uniform(1., 1.35)), 26 if A else 7, seme + 4)
    if A: r = np.random.RandomState(seme); a = r.rand(5200) * TAU; d = g * (.82 + np.abs(r.normal(0, .22, 5200))); s.fili(np.sin(a) * d, 0 * a, np.cos(a) * d, .17, seme)
    return s

def parete(s, x0, x1, alto, prof, z=0., n=6, seme=2, tri=700, curva=lambda x: 0 * x):
    """Una fila di speroni che fanno la scogliera: alti uguali in cima, con cenge e rientri."""
    r = np.random.RandomState(seme)
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n + r.normal(0, .1); w = (x1 - x0) / n * .82; av = r.uniform(-.25, .45); zz = z + float(curva(x)); massa(s, [((x, alto * .30, zz + av), (w, alto * .56, prof)), ((x + r.normal(0, .2), alto * .62, zz + av * .4 - .2), (w * .95, alto * .36, prof * .85)), ((x + r.normal(0, .3), .1, zz + av + prof * .45), (w * .8, alto * .30, prof * .7))], k=.35, tinta=[0x857e73, 0x787269, 0x8e8475][i % 3], passo=.05 if s.A else .10, tri=tri, taglia=1.15, seme=seme * 11 + i)

def scogliera(A, seme=1):
    """Un tratto di scogliera: la roccia a picco, il prato che deborda in cima e i massi caduti ai piedi."""
    s = Terra(A, seme); k = seme - 1; H = 4.2; curva = [lambda x: 0 * x, lambda x: -1.15 * np.cos(np.clip(np.asarray(x, float) / 8, -.5, .5) * math.pi) ** 1.4, lambda x: .85 * np.exp(-((np.asarray(x, float) - 1.1) / 1.1) ** 2) - .55 * np.exp(-((np.asarray(x, float) + 1.7) / .9) ** 2)][k % 3]; bordo = lambda x: curva(x) + .55 + .35 * np.sin(x * 1.3 + 1 + k * 2.1) + .18 * np.sin(x * 3.1 + k); parete(s, -4, 4, H, 1.15, 0, [7, 7, 8][k % 3], 3 + k * 5, 620, curva)
    h = lambda x, z: H * .955 + .22 * onde(x, z, .9, 6 + k) - .35 * smooth(-.35, .1, z - bordo(x) + .55)
    x, t = np.meshgrid(np.linspace(-4.1, 4.1, 420 if A else 19), np.linspace(0, 1, 260 if A else 9)); zz = mix(-3.6, 1, 0) + t * (bordo(x) + 3.6) ; y = h(x, zz) - .28 * smooth(.95, 1, t); C = me(me(VERDE, VERDE2, onde(x, zz, 1.4, 2)), TERRA_, np.clip(smooth(.93, .995, t) * .9 + smooth(.68, .85, onde(x, zz, 1.1, 9 + k)) * .5, 0, .9)); s.griglia(np.stack([x, y, zz], -1), C, SUOLO if A else PRATO, verso=su, grana=np.stack([x, zz], -1))
    # i fianchi e il dietro, tagliati come una zolla: si vede la terra sopra e la roccia sotto
    for P in (np.stack([np.stack([x[:, 0], y[:, 0] * k - .02, zz[:, 0]], -1) for k in np.linspace(1, 0, s.l(60, 5))]), np.stack([np.stack([x[:, -1], y[:, -1] * k - .02, zz[:, -1]], -1) for k in np.linspace(1, 0, s.l(60, 5))]), np.stack([np.stack([x[0], y[0] * k - .02, zz[0]], -1) for k in np.linspace(1, 0, s.l(60, 5))])): q = P.mean((0, 1)); v = V(q[0], 0, 0) if abs(q[0]) > 1 else V(0, 0, -1); g = P[..., [2, 1]] if abs(q[0]) > 1 else P[..., [0, 1]]; s.griglia(P, me(TERRA_, rgb(0x7f786d), smooth(H - .5, H - 1.0, P[..., 1] + .3 * onde(P[..., 0] + P[..., 2], P[..., 1], 2.2, 5))), SUOLO if A else ROCCIA, verso=v, grana=g)
    r = s.r
    for i in range(9 if A else 6): X = -3.6 + i * (.9 if A else 1.4) + r.normal(0, .15); g = r.uniform(.28, .62); massa(s, [((X, g * .3, 1.75 + r.uniform(0, .9) + float(curva(X))), (g, g * .8, g * .85))], tinta=0x7f7a71, passo=.03 if A else .07, tri=130, taglia=.7 * g + .2, seme=40 + i + k * 20)
    s.bagna(.6, 2.2)
    if A:
        r = np.random.RandomState(4); n = 60000; X, T = r.uniform(-4.05, 4.05, n), r.rand(n) ** .75; Z = -3.6 + T * (bordo(X) + 3.55); m = onde(X, Z, 1.1, 9 + k) < .72 + r.rand(n) * .2; X, Z, T = X[m], Z[m], T[m]; s.fili(X, h(X, Z) - .28 * smooth(.95, 1, T), Z, .17)
    else:
        import piante; [s.innesta(piante.ciuffo(False, i % 5 + 1), X, float(h(V(X), V(Z))[0]), Z, i * 1.7, 1.1) for i, (X, Z) in enumerate([(-3.2, -.2), (-1.6, .3), (.4, .1), (2.2, .4), (3.3, -.6), (-2.4, -2.2), (1.2, -1.9), (3., -2.6), (-.6, -1.)])]
    return s

class _Isola:
    """La forma dell'isoletta: davanti la spiaggia scende piano, dietro la roccia cade nel mare."""
    @staticmethod
    def riva(a): return 6.6 + .55 * np.sin(a * 2 + .6) + .42 * np.sin(a * 3 + 2) + .22 * np.sin(a * 5 + 1) + .10 * np.sin(a * 9)
    @staticmethod
    def h(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); a = np.arctan2(x, z); R = np.hypot(x, z); dentro = _Isola.riva(a) - R; picco = smooth(.15, -.45, z / np.maximum(R, 2.5) + .12 * np.sin(x * .8)) * smooth(.8, 2.4, R); fine = smooth(4.6, 5.4, R) ; sp = .16 * np.maximum(dentro, 0) ** 1.0 + np.minimum(dentro, 0) * .28 + .75 * smooth(1.9, 3.4, dentro + .5 * onde(x, z, .8, 1)); al = 2.25 + .35 * onde(x, z, .6, 5) - 5 * smooth(.95, .35, dentro); gobbe = .035 * np.sin(x * 2.1 + z) * np.sin(z * 1.7) * smooth(0, 1, dentro)
        se = np.exp(-(((x - .5 - .55 * np.sin(z * .7)) / .42) ** 2)) * smooth(-1.4, .5, z) * smooth(2.6, 3.4, dentro + 1.2); return sp * (1 - picco) + al * picco + gobbe - .05 * se, dentro, picco, se
def isoletta(A, seme=1):
    """Un'isoletta intera: spiaggia, prato, sentiero, la scogliera dietro, due palme e i cespugli."""
    import piante
    s = Terra(A, seme); I = _Isola; h = lambda x, z: I.h(x, z)[0]; na, nr = (1100, 420) if A else (72, 20); a = np.linspace(0, TAU, na + 1); t = np.linspace(0, 1, nr) ** (.75 if A else .62); Q, T = np.meshgrid(a, t); R = T * (I.riva(Q) + 1.0); x, z = np.sin(Q) * R, np.cos(Q) * R; y, d, pi, se = I.h(x, z); n1 = onde(x, z, 1.1, 2); n2 = onde(x, z, 3.2, 7)
    verde = smooth(1.75, 2.5, d + (n1 - .5) * 1.4 + (n2 - .5) * .5) * (1 - pi) + pi * smooth(.9, 1.3, d); C = me(me(RENA, RENA2, n1), BAGNATA, smooth(.55, .15, d + (n2 - .5) * .25) * (1 - pi)); prato = me(me(VERDE, VERDE2, n1), SECCO, smooth(.62, .9, n2) * .5); C = me(C, prato, verde); C = me(C, me(TERRA_, RENA2, n2 * .5), np.clip(se * 1.5, 0, 1) * verde); C = me(C, rgb(0x7a7368), smooth(1.3, .7, d) * pi)
    if A: s.griglia(np.stack([x, y + (n2 - .5) * .03, z], -1), C, SUOLO, verso=su, grana=np.stack([x, z], -1))
    else:
        N = np.cross(np.gradient(np.stack([x, y, z], -1), axis=0), np.gradient(np.stack([x, y, z], -1), axis=1)); N[0] = su; N = unit(N); N = np.where(N[..., 1:2] < 0, -N, N); N[:, -1] = N[:, 0]; P = np.stack([x, y, z], -1).reshape(-1, 3); i = np.arange(P.shape[0]).reshape(x.shape); F = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 1]; F = np.where((f < 0)[:, None], F[:, ::-1], F); v = verde.ravel()[F].mean(1); se_ = (np.clip(se * 1.5, 0, 1) * verde).ravel()[F].mean(1); G = np.stack([x, z], -1).reshape(-1, 2)
        for k, m in ((SABBIA, (v < .5)), (PRATO, (v >= .5) & (se_ < .5)), (TERRA, (v >= .5) & (se_ >= .5))): us, inv = np.unique(F[m], return_inverse=True); s.metti(P[us], N.reshape(-1, 3)[us], inv.reshape(-1, 4), C.reshape(-1, 3)[us], G[us], k)
    # la scogliera gira dietro, sperone dopo sperone, con i faraglioni al largo
    r = np.random.RandomState(9)
    for i in range(11):
        q = math.pi + (i - 5) * .27 + r.normal(0, .03); R0 = float(I.riva(np.array(q))) - .62; X, Z = math.sin(q) * R0, math.cos(q) * R0; g = 1 - .42 * abs(i - 5) / 5; u = V(math.sin(q), 0, math.cos(q)); w = 1.05; H = float(h(V(X * .86), V(Z * .86))[0]); massa(s, [((X, H * .30, Z), (w, H * .60 + .1, w * .95)), ((X - u[0] * .25, H * .66, Z - u[2] * .25), (w * .95, H * .33, w * .9)), ((X + u[0] * .55, 0, Z + u[2] * .55), (w * .8, H * .32 * g + .2, w * .75))], k=.35, tinta=[0x857e73, 0x787269, 0x8e8475][i % 3], passo=.045 if A else .10, tri=330, taglia=1.05, seme=60 + i)
    for i, (q, R0, g) in enumerate([(2.55, 8.0, .75), (3.5, 8.5, 1.05), (3.95, 7.7, .6), (1.55, 7.5, .5), (4.85, 7.4, .55)]): X, Z = math.sin(q) * R0, math.cos(q) * R0; massa(s, [((X, .1, Z), (g * .75, g * 1.3, g * .7)), ((X + .3 * g, -.1, Z + .2 * g), (g * .8, g * .7, g * .7))], tinta=0x77716a, passo=.035 if A else .08, tri=170, taglia=.8 * g, seme=80 + i)
    for i, (X, Z, g) in enumerate([(-3.7, 1.9, .5), (-3.1, 2.4, .28), (3.9, 1.0, .42), (2.2, -1.6, .55)]): Y = float(h(V(X), V(Z))[0]); massa(s, [((X, Y + g * .25, Z), (g, g * .75, g * .8))], tinta=0x8b8479, passo=.025 if A else .06, tri=130, taglia=.75 * g, seme=90 + i)
    s.bagna(.6, 1.7)
    def spiaggia(r):
        while True:
            q, k = r.uniform(-1.5, 1.7), r.uniform(.2, 2.2); R = float(I.riva(np.array(q))) - k
            if r.rand() < .45 + .55 * (k < .8): return math.sin(q) * R, math.cos(q) * R
    s.ciottoli(h, spiaggia, 420 if A else 30, 6, (.012, .05))
    for i, (X, Z, sc, yw) in enumerate([(-1.9, 2.0, 1., .4), (2.6, 1.5, .86, 2.6)]): s.innesta(piante.PIANTE['palma'](A, i + 1), X, float(h(V(X), V(Z))[0]) - .05, Z, yw, sc)
    for i, (X, Z, k) in enumerate([(-2.9, -.7, 1), (3.3, -.5, 2), (-1.2, -2.2, 3), (1.0, -3.2, 1)]): s.innesta(piante.PIANTE['cespuglio'](A, k), X, float(h(V(X), V(Z))[0]) - .03, Z, i * 1.9, .9)
    r = np.random.RandomState(12); k = 0
    while k < (46 if A else 20):
        X, Z = r.uniform(-5, 5, 2); Y, D, pc, sn = I.h(X, Z)
        if (D > 2.3 if pc < .5 else D > 1.4) and sn < .2: s.innesta(piante.ciuffo(A, k % 5 + 1), X, float(Y) - .02, Z, r.rand() * 6, r.uniform(.6, 1.)); k += 1
    if A:
        n = 170000; X, Z = r.uniform(-6.6, 6.6, (2, n)); Y, D, pc, sn = I.h(X, Z); g1, g2 = onde(X, Z, 1.1, 2), onde(X, Z, 3.2, 7); m = (smooth(1.75, 2.5, D + (g1 - .5) * 1.4 + (g2 - .5) * .5) * (1 - pc) + pc * smooth(.9, 1.3, D)) * (1 - np.clip(sn * 1.5, 0, 1)) > r.rand(n) * .9 + .1; s.fili(X[m], Y[m], Z[m], .13)
    s.innesta(piante.PIANTE['riva'](A, 3), 1.6, float(h(V(1.6), V(5.2))[0]) - .02, 5.2, .5, 1.); s.schiuma(I.riva, 70000); return s
TERRENI = dict(scoglio=scoglio, masso=masso, scogliera=scogliera, isoletta=isoletta)
