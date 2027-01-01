"""Il cantiere degli edifici: muri con i loro vani, filari di pietra, coppi, travi, porte, finestre e la roba che ci sta accanto.

Con `A` ogni pietra, ogni mattone e ogni coppo è un pezzo vero; nella versione leggera gli stessi muri sono superfici dipinte.
Si lavora sempre in un riquadro locale (`at`): x di lato, y in alto, z verso chi guarda."""
import math
from contextlib import contextmanager
import numpy as np
from forme import *
from scultura import Creta, dirada, vicini

SCORZA, MURO, CONCIO, ROCCIA, INTONACO, COPPI, PAGLIA, TERRA, MATTONI = 13, 15, 16, 17, 18, 19, 20, 22, 28
COTTO, STANZA, LIMPIDO = 33, 40, 41  # solo nel ricco: un vetro di notte con la stanza dietro, e uno pulito
TRAVE, ASSE, ASSE2, PIETRA, FERRAIO, RAME, PORTA = 0x5f4530, 0xb58a5a, 0x8d6d4a, 0xaaa397, 0x45474c, 0xc8733f, 0x6b4a2e
TAU = 2 * math.pi
su = V(0, 1, 0)
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

def scatolina(n, tondo, seme, rugoso=.05):
    """Un blocco unitario con gli spigoli consumati: serve da stampo per pietre e mattoni."""
    g = np.linspace(-1, 1, n + 1); P, F, k = [], [], 0; U, W = np.meshgrid(g, g)
    for ax in range(3):
        for sg in (-1, 1):
            q = np.zeros((n + 1, n + 1, 3)); q[..., ax] = sg; q[..., (ax + 1) % 3] = U; q[..., (ax + 2) % 3] = W; i = np.arange((n + 1) ** 2).reshape(n + 1, n + 1) + k; f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); F.append(f if sg > 0 else f[:, ::-1]); P.append(q.reshape(-1, 3)); k += (n + 1) ** 2
    P = np.concatenate(P); F = np.concatenate(F); a = np.clip(np.abs(P) - (1 - tondo), 0, None); N = unit(np.sign(P) * a + np.where(a.sum(1, keepdims=True) < 1e-9, P, 0) + 1e-9 * P); Q = np.sign(P) * np.minimum(np.abs(P), 1 - tondo) + N * tondo; piatto = np.abs(P).max(1) > .999
    r = np.random.RandomState(seme); K = r.normal(0, 2.2, (5, 3)); f = r.rand(5) * 6; Q = Q * (1 + rugoso * np.sin(Q @ K.T + f).sum(1) / 3)[:, None]
    return Q / 2, N, F, np.zeros((len(P), 2))

def intero(P, N, F):
    """Tiene solo il pezzo più grande: le schegge staccate resterebbero a mezz'aria."""
    c = np.arange(len(P))
    while True:
        m = c[F].min(1); d = c.copy(); np.minimum.at(d, F.ravel(), np.repeat(m, F.shape[1])); d = d[d]; d = d[d]
        if (d == c).all(): break
        c = d
    k = np.bincount(c).argmax(); ok = c == k; n = np.cumsum(ok) - 1; return P[ok], N[ok], n[F[ok[F[:, 0]]]]
def blocchi(P, lato, seme):
    """Roccia spaccata: ogni blocco sporge a modo suo, con una faccia inclinata, e tra un blocco e l'altro corre una crepa."""
    Q = P / lato * V(1, 1.35, 1); I = np.floor(Q).astype(int); d1 = np.full(len(P), 9.); d2 = d1.copy(); v = np.zeros(len(P))
    def caso(c, k): h = np.sin(c @ V(127.1, 311.7, 74.7) + k * 57.3 + seme) * 43758.5453; return h - np.floor(h)
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2): c = I + V(i, j, k); s = c + np.stack([caso(c, 1), caso(c, 2), caso(c, 3)], 1); w = Q - s; d = np.linalg.norm(w, axis=1); n = unit(np.stack([caso(c, 4), caso(c, 5), caso(c, 6)], 1) - .5); e = (caso(c, 7) - .5) * .5 + (w * n).sum(1) * .55; m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); v = np.where(m, e, v); d1 = np.where(m, d, d1)
    return (v + .28 * smooth(.10, 0, d2 - d1)) * lato

class Opera(Cantiere):
    def __init__(s, A, seme=1): super().__init__(seme); s.A, s.r, s.M, s.t, s.lumi = A, np.random.RandomState(seme), np.eye(3), np.zeros(3), []; s.fuochi = []; s.stampi = {}
    # --- il riquadro ---
    @contextmanager
    def at(s, x=0, y=0, z=0, yaw=0., pitch=0., roll=0., scala=1.):
        m, t = s.M, s.t; s.t = t + m @ V(x, y, z); s.M = m @ ry(yaw) @ rx(pitch) @ rz(roll) * scala
        try: yield s
        finally: s.M, s.t = m, t
    def griglia(s, P, tinta, kind=0, doppia=False, **kw):
        # un foglio a due facce ha uno spessore: due facce nello stesso posto si mangiano a vicenda
        if not doppia: return super().griglia(P, tinta, kind, **kw)
        P = np.asarray(P, float); N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N = unit(N + 1e-12); kw.pop('verso', None); kw.pop('N', None)
        for e in (1, -1): super().griglia(P + N * e * (.005 if s.A else .014), tinta, kind, N=N * e, dritto=True, **kw)
    def metti(s, P, N, F, tinta, grana, kind, **kw):
        # le figure ripetute sono un poco più scure dei pezzi veri: qui si riprende la luce
        if not s.A and kind in (LEGNO, INTONACO, MURO, CONCIO, MATTONI, SCORZA): tinta = np.minimum(1., np.asarray(tinta, float) * (1.45 if kind == LEGNO else 1.3))
        super().metti(np.asarray(P) @ s.M.T + s.t, unit(np.asarray(N) @ s.M.T), F, tinta, grana, kind, **kw)
    def l(s, a, b): return a if s.A else b
    spento = False  # le botteghe di notte lasciano morire il fuoco e lo riaccendono di primissima mattina
    def rovente(s, caldo, freddo): return dict(c=freddo) if s.spento else dict(c=caldo, dove='fuoco')
    def lume(s, p, forza=1., colore=(1., .52, .18)): s.lumi.append((s.M @ V(*p) + s.t, forza, colore))
    def fuoco(s, p, largo, profondo, alto=1.): q = s.M @ V(0, 0, 1); s.fuochi.append((*(s.M @ V(*p) + s.t), math.atan2(q[0], q[2]), largo, profondo, alto))
    def tono(s, c, k=.16): return (rgb(c) if isinstance(c, int) else np.asarray(c)) * (1 + s.r.uniform(-k, k)) * (1 + s.r.uniform(-k, k, 3) * .18)
    # --- pezzi semplici ---
    def box(s, p, d, c, kind=LEGNO, smusso=.012, lungo=None, **kw):
        """Come nel gioco: `p` è il centro della faccia di sotto."""
        s.cassa(V(p[0], p[1] + d[1] / 2, p[2]), d, rgb(c) if isinstance(c, int) else c, kind, smusso if s.A else 0, lungo=lungo, **kw)
    def trave(s, a, b, w, h, c=TRAVE, kind=LEGNO, sopra=su, **kw):
        a, b = V(*a), V(*b); y = unit(b - a); z = np.cross(y, sopra); z = unit(z) if np.linalg.norm(z) > 1e-6 else V(0, 0, 1); x = np.cross(y, z)
        s.cassa((a + b) / 2, (h, np.linalg.norm(b - a), w), s.tono(c, .06), kind, min(w, h) * .10 if s.A else 0, M=np.stack([x, y, z], 1), lungo=1, **kw)
    def lati(s, a, l): return a if s.A else l
    def pal(s, p, prof, c, kind=LEGNO, lati=None, asse=su, **kw): s.tornio(p, asse, prof, rgb(c) if isinstance(c, int) else c, kind, lati or s.lati(28, 8), **kw)
    # --- muri ---
    def celle(s, w, h, buchi):
        xs = sorted({-w / 2, w / 2, *[np.clip(b[0] + k * b[2] / 2, -w / 2, w / 2) for b in buchi for k in (-1, 1)]}); ys = sorted({0, h, *[np.clip(b[1] + k * b[3], 0, h) for b in buchi for k in (0, 1)]})
        for y0, y1 in zip(ys[:-1], ys[1:]):
            for x0, x1 in zip(xs[:-1], xs[1:]):
                if not any(abs((x0 + x1) / 2 - b[0]) < b[2] / 2 and b[1] < (y0 + y1) / 2 < b[1] + b[3] for b in buchi): yield x0, x1, y0, y1
    def muro(s, w, h, tinta, kind=INTONACO, buchi=(), colmo=0., spesso=.24, piede=.72, filari=None, tinte=None):
        """Una parete larga `w` con i suoi vani (centro, basso, larghezza, altezza); con `colmo` finisce a punta."""
        c = rgb(tinta) if isinstance(tinta, int) else tinta; o = s.r.uniform(0, 7, 2); pietra = kind in (MURO, CONCIO, MATTONI); fine = s.A and not pietra
        def ombra(x, y): 
            q = piede + (1 - piede) * smooth(0, 1.1, y + (.18 * np.sin(x * 5.1 + o[0]) if s.A else 0))
            for b in buchi: q = q * (1 - .16 * (np.abs(x - b[0]) < b[2] / 2 + .05) * smooth(.9, 0, b[1] - y) * (y < b[1]))
            return q
        g = (lambda x, y: np.stack([y, x], -1)) if kind == LEGNO else (lambda x, y: np.stack([x, y], -1))
        for x0, x1, y0, y1 in s.celle(w, h, buchi):
            n, m = (max(2, int((x1 - x0) / .11) + 1), max(2, int((y1 - y0) / .11) + 1)) if fine else (2, max(2, int((y1 - y0) / .9) + 1)); X, Y = np.meshgrid(np.linspace(x0, x1, n), np.linspace(y0, y1, m)); Z = .008 * np.sin(X * 3.3 + o[0]) * np.sin(Y * 2.7 + o[1]) + .004 * np.sin(X * 11 + Y * 7) if fine else 0 * X
            s.griglia(np.stack([X, Y, Z - (.05 if s.A and pietra else 0)], -1), c * (.55 if s.A and pietra else 1), kind, N=None if fine else np.tile(V(0, 0, 1), (m, n, 1)), grana=g(X, Y) + o, ombra=ombra(X, Y))
        if colmo:
            n = 14 if s.A else 2; t = np.linspace(0, 1, n); X = np.linspace(-1, 1, 2 * n + 1 if s.A else 3)[None] * (w / 2) * (1 - t)[:, None]; Y = h + t[:, None] * colmo * np.ones_like(X); s.griglia(np.stack([X, Y, 0 * X - (.05 if s.A and pietra else 0)], -1), c * (.55 if s.A and pietra else 1), kind, N=np.tile(V(0, 0, 1), (*X.shape, 1)), grana=g(X, Y) + o)
        for b in buchi:  # le spalle dei vani
            x0, x1, y0, y1 = b[0] - b[2] / 2, b[0] + b[2] / 2, b[1], b[1] + b[3]; z = V(0, -spesso)
            for P, n in (([(x0, y0), (x0, y1)], (1, 0, 0)), ([(x1, y0), (x1, y1)], (-1, 0, 0)), ([(x0, y1), (x1, y1)], (0, -1, 0)), ([(x0, y0), (x1, y0)], (0, 1, 0))): Q = np.array([[(p[0], p[1], q) for q in z] for p in P]); s.griglia(Q, c * .8, kind, verso=V(*n), N=np.tile(V(*n), (2, 2, 1)))
        if s.A and pietra:
            alto, medio = filari or {MURO: (.27, .46), CONCIO: (.50, .80), MATTONI: (.075, .225)}[kind]; ys = sorted({0, h, *[np.clip(b[1] + k * b[3], 0, h) for b in buchi for k in (0, 1)]}); per = []
            for y0, y1 in zip(ys[:-1], ys[1:]):
                n = max(1, round((y1 - y0) / alto)); per += [(y0 + (y1 - y0) * i / n, (y1 - y0) / n) for i in range(n)]
            if colmo: n = max(1, round(colmo / alto)); per += [(h + colmo * i / n, colmo / n) for i in range(n)]
            pz = []
            for j, (y, a) in enumerate(per):
                e = w / 2 * (1 if y < h - 1e-6 else max(0, 1 - (y + a * .8 - h) / colmo)); tr = [(-e, e)]
                for b in buchi:
                    if b[1] - 1e-6 < y + a / 2 < b[1] + b[3]: tr = [q for x0, x1 in tr for q in ((x0, min(x1, b[0] - b[2] / 2)), (max(x0, b[0] + b[2] / 2), x1)) if q[1] - q[0] > .03]
                pz += [(x0, x1, y, a, j) for x0, x1 in tr]
            s.filari(pz, medio, kind, c, tinte, lambda x, y: (np.stack([x, y, 0 * x], -1), np.tile(V(1, 0, 0), (len(x), 1)), np.tile(V(0, 0, 1), (len(x), 1))))
    def filari(s, tratti, medio, kind, c, tinte, dove, prof=None):
        """Pietre o mattoni veri, uno per uno. `tratti`: da, a, basso, alto, numero del corso."""
        r = s.r; matt = kind == MATTONI; X, Y, W, H = [], [], [], []
        for x0, x1, y, a, j in tratti:
            L = x1 - x0; n = max(1, round(L / medio)); t = np.linspace(0, 1, n + 1); t[1:-1] += (r.uniform(-.27, .27, n - 1) + (.0 if j % 2 else .4) - .2) / n if not matt else ((.25 if j % 2 else -.25) / n); X += list(x0 + (t[:-1] + t[1:]) / 2 * L); W += list(np.diff(t) * L); Y += [y + a / 2] * n; H += [a] * n
        X, Y, W, H = map(np.array, (X, Y, W, H)); n = len(X); malta = .010 if matt else .022 if kind == MURO else .010; d = prof or (.11 if matt else .20); P, T, N = dove(X, Y); U = np.cross(N, T); out = r.normal(0, .004 if matt else .012, n) if kind != CONCIO else r.normal(0, .003, n); P = P + N * (out - d / 2 + (.004 if matt else .015))[:, None]; pal = [rgb(q) for q in tinte] if tinte else [c * k for k in (.78, .9, 1., 1.1, 1.22)]; C = np.array([pal[i] for i in r.randint(len(pal), size=n)]) * r.uniform(.85, 1.15, n)[:, None] * (1 + r.uniform(-.05, .05, (n, 3)))
        chi = r.randint(6, size=n); an = r.normal(0, .004 if matt else .016, n) if kind != CONCIO else np.zeros(n)
        for k in range(6):
            m = chi == k
            if not m.any(): continue
            q = s.stampi.setdefault((kind, k), scatolina(3 if matt else 6, .10 if matt else (.34 if kind == MURO else .09), k + 3, .012 if matt else (.045 if kind == MURO else .008))); ca, sa = np.cos(an[m])[:, None], np.sin(an[m])[:, None]; t, u = T[m] * ca + U[m] * sa, U[m] * ca - T[m] * sa
            u0 = q[0][:, :2] * (.4 if not matt else .2); q = (q[0], q[1], q[2], u0); s.stampa(q, np.stack([t * (W[m] - malta)[:, None], u * (H[m] - malta)[:, None], N[m] * d], -1), P[m], C[m], 32)
    def tondo(s, prof, tinta, kind=MURO, lati=None, c=(0, 0), piede=.7, filari=None, tinte=None, giro=(0, TAU), tappo=False, buchi=()):
        """Un muro che gira: `prof` è una lista (raggio, altezza). `buchi`: (angolo, basso, larghezza, altezza) dei vani veri."""
        col = rgb(tinta) if isinstance(tinta, int) else tinta; prof = np.asarray(prof, float); n = lati or s.lati(72, 16); a = np.linspace(*giro, n + 1); mezzo = lambda b, r: b[2] / 2 / r; buchi = [(b[0] % TAU, *b[1:]) for b in buchi]; rm = float(np.mean([p[0] for p in prof])); a = np.unique(np.r_[a, [q for b in buchi for e in (-1, 1) for q in [(b[0] + e * mezzo(b, rm)) % TAU]]]); n = len(a) - 1; pietra = s.A and kind in (MURO, CONCIO, MATTONI); m = len(prof); per = max(1, round(prof[:, 0].max() * (giro[1] - giro[0]) / (1.8 if kind == MATTONI else 3.6 if kind == INTONACO else 1.7 if kind == COPPI else 2.4))) * (1.8 if kind == MATTONI else 3.6 if kind == INTONACO else 1.7 if kind == COPPI else 2.4); lung = np.r_[0, np.linalg.norm(np.diff(prof, axis=0), axis=1).cumsum()]
        for k in range(m - 1):
            (r0, y0), (r1, y1) = prof[k], prof[k + 1]; q = max(1, int(np.hypot(r1 - r0, y1 - y0) / (.25 if s.A else 1.3))); t = np.linspace(0, 1, q + 1); t = np.unique(np.r_[t, [(v - y0) / (y1 - y0) for b in buchi for v in (b[1], b[1] + b[3]) if min(y0, y1) < v < max(y0, y1)]]) if abs(y1 - y0) > 1e-6 else t; q = len(t) - 1; R, Y = r0 + (r1 - r0) * t - (.05 if pietra else 0), y0 + (y1 - y0) * t; nn = unit(V(y1 - y0, r0 - r1)); N = np.stack([np.sin(a) * nn[0], 0 * a + nn[1], np.cos(a) * nn[0]], -1)[None] * np.ones((q + 1, 1, 1)); P = np.stack([c[0] + np.sin(a) * R[:, None], Y[:, None] * np.ones(n + 1), c[1] + np.cos(a) * R[:, None]], -1); g = np.stack([a[None] / (giro[1] - giro[0]) * per * np.ones((q + 1, 1)), (lung[k] + (lung[k + 1] - lung[k]) * t)[:, None] * np.ones(n + 1)], -1); om = piede + (1 - piede) * smooth(prof[:, 1].min(), prof[:, 1].min() + 1.4, Y)[:, None] * np.ones(n + 1); am, ym = (a[:-1] + a[1:]) / 2, (Y[:-1] + Y[1:]) / 2; tieni = ~np.any([(np.abs((am - b[0] + math.pi) % TAU - math.pi) < mezzo(b, rm))[None] & ((ym > b[1]) & (ym < b[1] + b[3]))[:, None] for b in buchi], 0) if buchi else None
            s.griglia(P, col * (.5 if pietra else 1), kind, N=N, grana=g, ombra=om, dritto=True, tieni=tieni)
            if pietra and abs(y1 - y0) > .1:
                alto, medio = filari or {MURO: (.27, .46), CONCIO: (.42, .62), MATTONI: (.075, .225)}[kind]; e = max(1, round(np.hypot(r1 - r0, y1 - y0) / alto)); f = lambda y, r0=r0, r1=r1, y0=y0, y1=y1: r0 + (r1 - r0) * (y - y0) / (y1 - y0)
                for i in range(e):
                    ya = y0 + (y1 - y0) * i / e; h = (y1 - y0) / e; rr = f(ya + h / 2); medio = min(medio, rr * (.42 if kind == MURO else .40)) if kind != MATTONI else medio; L = rr * (giro[1] - giro[0]); of = s.r.rand() * medio
                    tr = [(of, L + of)]; yb = min(ya, ya + h); hb = abs(h)
                    for b in buchi:
                        if min(yb + hb, b[1] + b[3]) - max(yb, b[1]) > .3 * hb:
                            for j in (-1, 0, 1): x_ = b[0] * rr + j * TAU * rr; tr = [w_ for x0, x1 in tr for w_ in ((x0, min(x1, x_ - b[2] / 2 - .03)), (max(x0, x_ + b[2] / 2 + .03), x1)) if w_[1] - w_[0] > .05]
                    s.filari([(x0, x1, yb, hb, i) for x0, x1 in tr], medio, kind, col, tinte, lambda x, y, rr=rr, nn=nn: (np.stack([c[0] + np.sin(giro[0] + x / rr) * rr, y, c[1] + np.cos(giro[0] + x / rr) * rr], -1), np.stack([np.cos(giro[0] + x / rr), 0 * x, -np.sin(giro[0] + x / rr)], -1), np.stack([np.sin(giro[0] + x / rr) * nn[0], 0 * x + nn[1], np.cos(giro[0] + x / rr) * nn[0]], -1)))
        if tappo: r, y = prof[-1]; P = np.stack([np.stack([c[0] + np.sin(a) * q, 0 * a + y, c[1] + np.cos(a) * q], -1) for q in (r, .001)]); s.griglia(P, col, kind, N=np.tile(su, (2, n + 1, 1)), grana=P[..., [0, 2]], dritto=True)
    def pietra(s, p, d, c=PIETRA, kind=MURO, seme=None):
        """Una pietra squadrata a mano, con `p` al centro della base."""
        k = s.r.randint(6) if seme is None else seme % 6; col = s.tono(c, .10)
        if s.A: q = s.stampi.setdefault(('p', k), scatolina(7, .22, k + 20, .03)); s.stampa(q[:3] + (q[0][:, :2] * .5,), (np.eye(3) * V(*d))[None], V(p[0], p[1] + d[1] / 2, p[2])[None], col[None], 32)
        else: s.cassa(V(p[0], p[1] + d[1] / 2, p[2]), d, col * 1.05, ROCCIA)
    def assito(s, w, h, tinta, buchi=(), colmo=0., largo=.2, tavola=.028, piede=.6):
        """Una parete di tavole in piedi."""
        c = rgb(tinta) if isinstance(tinta, int) else tinta
        if not s.A: s.muro(w, h, c, LEGNO, buchi, colmo, .12, piede); return
        s.muro(w - .02, h, c * .25, LISCIO, buchi, colmo - .02 if colmo else 0, .12, piede=1.); n = round(w / largo); l = w / n
        for i in range(n):
            x = -w / 2 + (i + .5) * l; tr = [(0, h + (colmo * (1 - (abs(x) + l * .5) / (w / 2)) if colmo else 0))]
            for b in buchi:
                if abs(x - b[0]) < b[2] / 2 - .02: tr = [q for a, e in tr for q in ((a, min(e, b[1])), (max(a, b[1] + b[3]), e)) if q[1] - q[0] > .04]
            t = s.tono(c, .16)
            for a, e in tr:
                m = max(2, int((e - a) / .3)); Y = np.linspace(a - (0 if a else s.r.uniform(0, .02)), e, m); z = s.r.uniform(0, .008); hw = l / 2 - s.r.uniform(.002, .007); pr = V(-hw, -hw + .005, hw - .005, hw); pz = V(0, tavola, tavola, 0) + z; P = np.stack([np.tile(x + pr, (m, 1)), np.repeat(Y[:, None], 4, 1), np.tile(pz, (m, 1))], -1); o = s.r.uniform(0, 30, 2)
                N = np.tile(unit(V([-.7, 0, .7], [-.15, 0, 1], [.15, 0, 1], [.7, 0, .7])), (m, 1, 1)); s.griglia(P, t, LEGNO, N=N, grana=np.stack([P[..., 1], P[..., 0]], -1) + o, ombra=(piede + (1 - piede) * smooth(0, 1., Y + s.r.uniform(-.1, .1)))[:, None] * np.ones(4), dritto=True)
                for yy in (a + .18, (a + e) / 2, e - .18):
                    if e - a > .6: s.pal((x, yy, tavola + z), [(.008, 0), (.007, .003), (0, .004)], 0x1c1a19, FERRO, 6, asse=(0, 0, 1))
    # --- tetti ---
    def coppo(s): 
        if 'coppo' in s.stampi: return s.stampi['coppo']
        n, m = 11, 5; a = np.linspace(-1.35, 1.35, n); L = np.linspace(0, 1, m); R = 1 - .16 * L; f = lambda r: np.stack([np.stack([np.sin(a) * r * k, 0 * a + l, np.cos(a) * r * k - .2], -1) for k, l in zip(R, L)]); P1, P2 = f(1.), f(.86); N1 = np.tile(np.stack([np.sin(a), 0 * a, np.cos(a)], -1), (m, 1, 1)); i = np.arange(n * m).reshape(m, n); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); k = n * m; b = np.stack([P2[0], P1[0]]); e = np.stack([np.arange(n - 1), np.arange(1, n), np.arange(1, n) + n, np.arange(n - 1) + n], -1) + 2 * k; P = np.concatenate([P1.reshape(-1, 3), P2.reshape(-1, 3), b.reshape(-1, 3)]); N = np.concatenate([N1.reshape(-1, 3), -N1.reshape(-1, 3), np.tile(V(0, -1, 0), (2 * n, 1))]); F = np.concatenate([q[:, ::-1], q, e]); 
        f0 = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); g = (f0 * N[F[:, 0]]).sum(1) < 0; F[g] = F[g][:, ::-1]; s.stampi['coppo'] = (P, N, F, P[:, :2] * .2); return s.stampi['coppo']
    def falda(s, w, L, tinta, tipo='coppi', sbieco=None):
        """Una falda nel suo piano: x di lato, y dal bordo della gronda verso il colmo, z fuori. `sbieco(y)` stringe la larghezza."""
        r = s.r; c = rgb(tinta) if isinstance(tinta, int) else tinta
        if tipo == 'coppi':
            if s.A:
                nx = max(2, round(w / .21)); px = w / nx; passo = .34; ny = int(math.ceil(L / passo)); lung = .43
                X, Y = np.meshgrid(-w / 2 + (np.arange(nx) + .5) * px, np.arange(ny) * passo - .05); X, Y = X.ravel(), Y.ravel(); m = np.ones(len(X), bool) if sbieco is None else np.abs(X) < sbieco(Y); X, Y = X[m], Y[m]; k = len(X); lu = np.minimum(lung, L - Y + .04); rag = px * .56; pal = [c, c * .8, c * 1.18, c * V(1.18, 1.0, .88), c * V(.88, .92, .95)]
                for sotto in (True, False):
                    x = X + (px / 2 if sotto else 0); q = x < w / 2 - px * .4 if sotto else np.ones(k, bool); T = np.array([pal[i] for i in r.randint(5, size=k)]) * r.uniform(.8, 1.2, k)[:, None]; vec = r.rand(k) < .03; T[vec] = rgb(0xb06a4c); an = r.normal(0, .025, k); ca, sa = np.cos(an), np.sin(an); O = np.zeros(k); sg = -1 if sotto else 1; M = np.stack([np.stack([ca * rag * sg, sa * rag * sg, O], -1), np.stack([-sa * lu, ca * lu, O - .055], -1), np.stack([O, O + .012, O + rag * .92 * sg], -1)], -1); t = np.stack([x, Y + r.normal(0, .010, k), O + (.055 if sotto else .062) + r.uniform(0, .008, k) + .055], -1); s.stampa(s.coppo(), M[q], t[q], T[q], 33)
            else:
                # qualche coppo cambiato da poco, di un altro colore
                a = np.linspace(-1.2, 1.2, 4)
                for _ in range(max(2, round(w * L / 3.2))):
                    i, j = r.randint(1, max(2, round(w / .2125) - 1)), r.randint(1, max(2, int(L / .38) - 1)); x, y = -w / 2 + (i + .5) * .2125, j * .38
                    if sbieco is None: s.griglia(np.stack([np.stack([x + np.sin(a) * q, 0 * a + v, z + np.cos(a) * q], -1) for q, v, z in ((.125, y, .05), (.115, y + .42, .02))]), (rgb(0xb06a4c) if r.rand() < .5 else c * r.choice([.6, 1.6])), TERRA, N=np.tile(np.stack([np.sin(a), 0 * a, np.cos(a)], -1), (2, 1, 1)), dritto=True)
                P = np.array([[(-w / 2, 0, .06), (w / 2, 0, .06)], [(-w / 2, L, .06), (w / 2, L, .06)]]); g = P[..., :2].copy()
                if sbieco is not None: P[1, :, 0] = V(-1, 1) * max(.01, sbieco(np.array([L]))[0]); g = P[..., :2]
                m, k = max(4, round(w / .9)), max(3, round(L / .8)); U, W = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(0, 1, k + 1)); G = (P[0, 0] * (1 - U)[..., None] + P[0, 1] * U[..., None]) * (1 - W)[..., None] + (P[1, 0] * (1 - U)[..., None] + P[1, 1] * U[..., None]) * W[..., None]; s.griglia(G, c * 1.18 * r.uniform(.78, 1.28, U.shape)[..., None] * (1 + r.uniform(-.06, .06, (*U.shape, 3))), COPPI, N=np.tile(V(0, 0, 1), (*U.shape, 1)), grana=G[..., :2]); n = max(2, round(w / .2125)); px = w / n; a = np.linspace(-1.35, 1.35, 5); pr = np.stack([np.sin(a), np.cos(a) - .15], -1) * px * .54
                for i in range(n): x = -w / 2 + (i + .5) * px; t = s.tono(c * 1.05, .2); P = np.stack([np.stack([x + pr[:, 0], 0 * a - .07, .03 + pr[:, 1]], -1), np.stack([x + pr[:, 0] * .9, 0 * a + .26, .035 + pr[:, 1] * .8], -1)]); s.griglia(P, t, TERRA, N=np.tile(np.stack([np.sin(a), 0 * a, np.cos(a)], -1), (2, 1, 1)), dritto=True); s.metti(np.r_[P[0], [[x, -.07, .02]]], np.tile(V(0, -1, 0), (6, 1)), [(5, j + 1, j, j) for j in range(4)], t * .35, np.zeros((6, 2)), LISCIO)
        elif tipo == 'scandole':
            pal = [c, rgb(0x8a6e42), rgb(0xa88a56), rgb(0x7a6444), rgb(0x948058), rgb(0x84764e)]; righe = max(3, round(L / (.24 if s.A else .46))); st = L / righe
            for j in range(righe):
                x = -w / 2 - r.rand() * .2
                while x < w / 2:
                    l = r.uniform(.10, .22) if s.A else r.uniform(.30, .50); a, b = max(-w / 2, x) + .004, min(w / 2, x + l) - .004; x += l
                    if b - a < .03: continue
                    y0 = j * st - .05 + r.uniform(-.02, .02); y1 = min(L, y0 + st * (2.1 if s.A else 1.35)); sp = r.uniform(.014, .024) if s.A else .05; t = pal[r.randint(6)] * r.uniform(.8, 1.15); al = r.uniform(0, .012) + r.rand() ** 6 * .04; z0 = .02 + al + sp * (1.6 if s.A else 1); z1 = .012; o = r.uniform(0, 20, 2); sk = r.normal(0, .010)
                    P = np.array([[(a, y0 + sk, z0 - sp), (b, y0 - sk, z0 - sp)], [(a, y0 + sk, z0), (b, y0 - sk, z0)], [(a, y1, z1 + .006), (b, y1, z1 + .006)]]); s.griglia(P[1:], t, LEGNO, N=np.tile(unit(V(0, .06, 1)), (2, 2, 1)), grana=P[1:][..., [1, 0]] + o, dritto=True); s.griglia(P[:2], t * .55, LEGNO, N=np.tile(V(0, -1, 0), (2, 2, 1)), dritto=True)
                    if s.A: [s.metti([(q, y0, z0 - sp), (q, y0, z0), (q, y1, z1)], np.tile(V(k, 0, 0), (3, 1)), [(0, 1, 2, 2)] if k < 0 else [(0, 2, 1, 1)], t * .6, np.zeros((3, 2)), LEGNO) for q, k in ((a, -1), (b, 1))]
    def capanna(s, w, d, y, colmo, tetto, muro=None, sporto=.38, tipo='coppi', kind=INTONACO, buco=None, chiuso=True):
        """Il tetto a due falde con il colmo lungo x: travetti, tavole, coppi e i timpani."""
        pend = colmo / (d / 2); lu = math.hypot(1, pend); X = w + 2 * sporto * .8; L = (d / 2 + sporto) * lu; an = math.atan(pend); c = rgb(tetto) if isinstance(tetto, int) else tetto
        for e in (1, -1):
            with s.at(0, 0, 0, 0 if e > 0 else math.pi):
                # il piano della falda: y sale verso il colmo
                with s.at(0, y - sporto * pend, d / 2 + sporto, 0, an - math.pi / 2):
                    s.box((0, 0, .0), (X, L, .05), 0x4a3827 if not s.A else 0x6a5238, lungo=0); s.falda(X, L, c, tipo)
                    if s.A:
                        for x in np.linspace(-X / 2 + .12, X / 2 - .12, max(3, round(X / .62))): s.box((x, .02, -.07), (.085, L - .06, .10), 0x5a4330, lungo=1)
                    for k in (-1, 1): s.box((k * (X / 2 + .005), -.02, .01), (.05, L, .17), ASSE2, lungo=1)
        yc = y + colmo + .03 * lu; n = max(2, round(X / .36))
        if tipo == 'coppi':
            s.colmo_(X, y + colmo, pend, lu, c, n)
        else:
            for e in (1, -1):
                with s.at(0, yc + .10, 0, 0 if e > 0 else math.pi):
                    m = max(2, round(X / 1.2))
                    for i in range(m): s.trave((-X / 2 + i * X / m + .004, -.11 * pend, .11), (-X / 2 + (i + 1) * X / m - .004, -.11 * pend, .11), .26, .03, 0x8a6e42, sopra=V(0, 1, pend))
        if s.A and muro is not None:
            for x in np.linspace(-w / 2 + .3, w / 2 - .3, max(2, round(w / 1.6))): s.trave((x, y - .06, -d / 2 - .25), (x, y - .06, d / 2 + .25), .14, .16)
        if chiuso and muro is not None: pass
    def colmo_(s, X, cima, pend, lu, c, n):
        """Il colmo: coppi grandi a cavallo delle due falde, che coprono l'ultimo corso, murati nella calce. La calce riempie i canali fra un coppo e l'altro e chiude i due capi."""
        A, r = s.A, s.r; la = .205; px = X / max(2, round(X / .21)); sopra = (.055 + .062 + px * .56 * .86) if A else .135; H = cima + sopra * lu; giu = H - la * pend + .004; alto = max(H + .05, giu + la * .62); CALCE = rgb(0x8f8069) if A else rgb(0x94806a)
        # il letto di calce è un pezzo solo, pieno: riempie il coppo di colmo, scende fin sulle tavole e affoga la testa dell'ultimo corso, qualunque sia la pendenza
        m = max(40, round(X / .03)) if A else max(2, round(X / 1.4)); x = np.linspace(-X / 2 + .002, X / 2 - .002, m + 1); t = np.linspace(-1, 1, 41 if A else 9)
        oro = (np.sin(x * 9.1) * .5 + np.sin(x * 23.7 + 2) * .3 + np.sin(x * 57.) * .2) if A else 0 * x; D = la + (.052 + .012 * oro if A else .022 + 0 * x); z = D[:, None] * t[None]; az = np.abs(z); fuga = np.clip((az - (D[:, None] - .035)) / .035, 0, 1) if A else np.abs(t[None]) ** 30 * np.ones(z.shape)
        y = H - az * pend - ((-.014 + .042 * smooth(la - .01, la + .03, az) + .11 * fuga ** 1.6 + .005 * np.sin(x[:, None] * 41 + z * 60)) if A else .02 + .10 * fuga) * lu; y = np.maximum(y, giu + np.sqrt(np.maximum(0, 1 - (az / (la * .78)) ** 2)) * (alto - giu) * .78 * (az < la * .78) - 9 * (az >= la * .78)); fondo = cima - az * pend
        P = np.stack([np.broadcast_to(x[:, None], z.shape), y, z], -1); s.griglia(P, CALCE * (r.uniform(.90, 1.07, z.shape) if A else np.ones(z.shape))[..., None], INTONACO if A else LISCIO, verso=V(0, 1, 0), grana=P[..., [0, 2]])
        for e, q in ((-1, 0), (1, -1)): C_ = np.stack([P[q], np.stack([P[q][:, 0], fondo[q], P[q][:, 2]], -1)]); s.griglia(C_, CALCE * .86, INTONACO if A else LISCIO, verso=V(e, 0, 0), N=np.tile(V(e, 0, 0), C_.shape[:2] + (1,)), grana=C_[..., [2, 1]])
        # i coppi grandi, uno dentro l'altro
        n = max(2, round(X / .40)); p = X / n
        for i in range(n):
            t = c * (r.uniform(.55, .95) if A else r.uniform(.8, 1.1)); x0 = -X / 2 + i * p - .035; lu_ = p * 1.18 if i < n - 1 else p + .07; st = r.normal(0, .008) if A else 0; al = r.normal(0, .004) if A else 0; b = np.linspace(-1.5, 1.5, 17 if A else 5); L = np.linspace(0, 1, 5 if A else 2); g = lambda k_: np.stack([np.stack([0 * b + x0 + l * lu_, giu + al - .016 * (1 - l) * 0 + np.cos(b) * (alto - giu) * k_ * (1 - .10 * l) + (.018 * (1 - l)), np.sin(b) * la * k_ * (1 - .10 * l) + st * (1 - 2 * l)], -1) for l in L]); N = np.tile(np.stack([0 * b, np.cos(b) * la, np.sin(b) * (alto - giu)], -1), (len(L), 1, 1)); N = unit(N); P = g(1.); s.griglia(P, t, COTTO if A else TERRA, N=N, dritto=True, grana=P[..., [0, 2]])
            if A: P2 = g(.90); s.griglia(P2, t * .7, COTTO, N=-N, dritto=True); s.griglia(np.stack([P[0], P2[0]]), t * .8, COTTO, verso=V(-1, 0, 0)); [s.griglia(np.stack([P[:, k_], P2[:, k_]]), t * .7, COTTO, verso=V(0, -1, 0)) for k_ in (0, -1)]
    # --- porte e finestre ---
    def finestra(s, w, h, scuri=None, ferri=False, legno=TRAVE, luce=1., aperti=True):
        """La finestra sta nel suo vano (0..h), con vetri piccoli, davanzale e scuri aperti contro il muro."""
        A = s.A; z = -.10; col = legno
        s.box((0, -.09, .03), (w + .24, .09, .24), col); s.box((0, h, .0), (w + .2, .10, .16), col)
        for e in (-1, 1): s.box((e * (w / 2 + .035), 0, -.01), (.07, h, .14), col, lungo=1)
        nx, ny = (3, 4) if A else (2, 2); X, Y = np.linspace(-w / 2, w / 2, nx * 2 + 1 if A else 3), np.linspace(0, h, ny + 1)
        s.griglia(np.array([[(-w / 2, 0, z), (w / 2, 0, z)], [(-w / 2, h, z), (w / 2, h, z)]]), rgb(0x24404c), VETRO, N=np.tile(V(0, 0, 1), (2, 2, 1))); s.griglia(np.array([[(-w / 2, 0, z + .004), (w / 2, 0, z + .004)], [(-w / 2, h, z + .004), (w / 2, h, z + .004)]]), rgb(0xffd58a), STANZA, N=np.tile(V(0, 0, 1), (2, 2, 1)), dove='luci') if A else s.chiarore((0, h / 2, z + .004), w, h)
        for x in X[1:-1]: s.box((x, 0, z + .02), (.05 if abs(x) < 1e-6 else .018, h, .035), col, lungo=1)
        for y in Y[1:-1]: s.box((0, y - .01, z + .018), (w, .02 if A else .04, .03), col)
        for e in (-1, 1): s.box((e * (w / 2 - .02), 0, z + .02), (.045, h, .04), col, lungo=1) if A else None
        s.lume((0, h / 2, .25), .35 * luce * w * h)
        if scuri is not None:
            sw = w / 2 + .02; an = .16
            for e in (-1, 1):
                with s.at(e * (w / 2 + .06), 0, .03, -an * e if e > 0 else -an * e):
                    n = 3
                    if A:
                        for i in range(n): s.box((e * (i + .5) * sw / n, -.01, .025), (sw / n - .006, h + .04, .026), s.tono(scuri, .08), lungo=1)
                    else: s.box((e * sw / 2, -.01, .025), (sw, h + .04, .03), rgb(scuri), lungo=1)
                    for q in (.14, .80): s.box((e * sw / 2, h * q, .045), (sw - .03, .07, .022), s.tono(scuri, .04) * .85); (s.box((e * sw * .4, h * q + .02, .058), (sw * .8, .028, .006), FERRAIO, FERRO) if A else None)
        if ferri:
            for x in np.linspace(-w / 2 + .08, w / 2 - .08, 4 if A else 3): s.tubo([(x, 0, .0), (x, h, .0)], .013, rgb(FERRAIO), FERRO, s.lati(10, 4), tappi=False)
    def porta(s, w, h, c=PORTA, gradino=True, chiodi=True):
        """La porta sta nel suo vano: tavole, cartelle di ferro, anello e i gradini di pietra."""
        A = s.A; z = -.10
        for e in (-1, 1): s.box((e * (w / 2 + .06), 0, .0), (.13, h + .05, .18), TRAVE, lungo=1)
        s.box((0, h, .02), (w + .36, .15, .22), TRAVE)
        if A:
            n = max(3, round(w / .19))
            for i in range(n): s.box((-w / 2 + (i + .5) * w / n, .01, z), (w / n - .005, h - .02, .05), s.tono(c, .12), lungo=1)
        else: s.box((0, .01, z), (w, h - .02, .05), c, lungo=1)
        for q in (.16, .74):
            s.box((-.03, h * q, z + .029), (w * .86, .06, .012), FERRAIO, FERRO)
            if A and chiodi: [s.palla((x, h * q + .03, z + .037), (.013, .013, .008), rgb(0x2e3034), FERRO, 8) for x in np.linspace(-w * .42, w * .34, 6)]
        a = np.linspace(0, TAU, 21 if A else 6); s.tubo(np.stack([w * .34 + .05 * np.sin(a), h * .47 - .05 + .05 * np.cos(a), z + .045 + 0 * a], 1), .009, rgb(0x2e3034), FERRO, s.lati(8, 3), tappi=False)
        if gradino:
            for k, (y, zz, l) in enumerate(((-.17, .30, .60), (-.36, .62, .9))): [s.pietra((e * (w + .4) * .25 * (1 + k * .15), y, zz), ((w + .4) / 2 * (1 + k * .15), .17, .5), PIETRA) for e in (-1, 1)]
    def chiarore(s, p, w, h, k=1., fuoco=(.12, -.12)):
        """Il vetro di notte, nel leggero: chiaro davanti al lume e più scuro verso gli angoli, così la luce sta dentro."""
        x, y = np.meshgrid(np.array([-.5, .12, .5]), np.array([-.5, -.12, .5])); d = np.hypot(x - fuoco[0], y - fuoco[1]); t = np.clip(d / .72, 0, 1)[..., None]; s.griglia(np.stack([p[0] + x * w, p[1] + y * h, p[2] + 0 * x], -1), (rgb(0xffe2a0) * (1 - t) + rgb(0xa8541c) * t) * k, VETRO, N=np.tile(V(0, 0, 1), (3, 3, 1)), dove='luci')
    def feritoia(s, w=.16, h=.8, aperta=False):
        if not aperta: s.box((0, -.02, -.02), (w, h, .05), 0x0e0e10, LISCIO); s.griglia(np.array([[(-w / 2, 0, .012), (w / 2, 0, .012)], [(-w / 2, h, .012), (w / 2, h, .012)]]), rgb(0xffd58a), VETRO, N=np.tile(V(0, 0, 1), (2, 2, 1)), dove='luci'); s.lume((0, h / 2, .2), .10)
        for e in (-1, 1):
            if not s.A: s.pietra((e * (w / 2 + .11), -.04, .01), (.22, h * 1.05, .16), PIETRA); continue  # una pietra sola per lato: resta anche da lontano, e il buio non sporge nudo dal muro
            s.pietra((e * (w / 2 + .10), -.04, .01), (.20, h * .52, .16), PIETRA); s.pietra((e * (w / 2 + .12), -.04 + h * .53, .01), (.24, h * .52, .16), PIETRA)
        s.pietra((0, h, .02), (w + .5, .2, .18), PIETRA); s.pietra((0, -.18, .02), (w + .44, .15, .2), PIETRA)
    def lanterna(s, p, g=1.):
        """Lanterna di ferro: `p` è il fondo della gabbia."""
        with s.at(*p, scala=g):
            n = 6 if s.A else 4; F = rgb(0x24262a); a = np.arange(n) / n * TAU
            s.tornio((0, -.05, 0), su, [(.02, -.02), (.09, 0), (.13, .03), (.13, .05)], F, FERRO, s.lati(24, 6)); s.tubo([(0, .0, 0), (0, .30, 0)], [.105, .115], rgb(0x9ab0ac), VETRO, s.lati(12, 5), tappi=False); s.tubo([(0, .0, 0), (0, .30, 0)], [.107, .117], rgb(0xffd27a), VETRO, s.lati(12, 5), tappi=False, dove='luci')
            for k in a: s.tubo([(math.sin(k) * .118, 0, math.cos(k) * .118), (math.sin(k) * .128, .30, math.cos(k) * .128)], .009, F, FERRO, s.lati(8, 3), tappi=False)
            s.tornio((0, .29, 0), su, [(.155, 0), (.16, .015), (.13, .05), (.06, .11), (.045, .12), (.045, .15), (.06, .16), (.015, .20)], F, FERRO, s.lati(24, 6))
            if s.A: q = np.linspace(0, TAU, 21); s.tubo(np.stack([np.sin(q) * .035, .52 + np.cos(q) * .035, 0 * q], 1), .006, F, FERRO, 8, tappi=False)
            else: s.tubo([(0, .46, 0), (0, .60, 0)], .012, F, FERRO, 3, tappi=False)  # il gancio
            s.lume((0, .15, 0), .9)
    # --- la roba intorno ---
    def botte(s, p, g=1., corica=False, yaw=0., c=0x9a693c):
        with s.at(*p, yaw, math.pi / 2 if corica else 0, scala=g):
            H, r = .82, .34; pan = lambda t: r * (.80 + .22 * np.sin(math.pi * (.06 + np.asarray(t) * .88))); n = 18 if s.A else getattr(s, 'doghe_botte', 9); y = np.linspace(0, 1, 11 if s.A else 4)
            if s.A:
                for i in range(n):
                    a0, a1 = (i + .02) / n * TAU, (i + .98) / n * TAU; a = np.linspace(a0, a1, 4); R = pan(y)[:, None]; P = np.stack([np.sin(a) * R, y[:, None] * H * np.ones(4), np.cos(a) * R], -1); N = np.tile(np.stack([np.sin(a), 0 * a, np.cos(a)], -1), (len(y), 1, 1)); s.griglia(P, s.tono(c, .14), LEGNO, N=N, grana=np.stack([P[..., 1], a * r * np.ones_like(R)], -1) + s.r.uniform(0, 20, 2), dritto=True); Q = P * V(.9, 1, .9); s.griglia(np.stack([Q[-1], P[-1]]), rgb(c) * .8, LEGNO, verso=su)
                for yy, e in ((H * .94, 1), (H * .06, -1)): s.tornio((0, yy, 0), (0, e, 0), [(float(pan(.95)) * .97, 0), (0, .001)], rgb(c) * .75, LEGNO, 32)
                for q in range(5): s.box((-.24 + q * .12, H * .941, 0), (.115, .012, math.sqrt(max(.01, .27 ** 2 - (abs(-.24 + q * .12)) ** 2)) * 2), s.tono(c, .12), lungo=2)
            else: s.tornio((0, 0, 0), su, np.c_[pan(y), y * H], rgb(c), LEGNO, n)
            for t in (.05, .24, .72, .90): a, b = float(pan(t)), float(pan(t + .07)); s.tornio((0, t * H, 0), su, [(a - .004, 0), (a + .008, .002), (b + .008, .055), (b - .004, .057)] if s.A else [(a + .006, 0), (b + .006, .06)], rgb(0x4a4c50), FERRO, s.lati(36, n), tappi=False)
            if s.A: s.pal((0, H * .5, float(pan(.5))), [(.035, -.01), (.03, .02), (0, .022)], 0xc9a064, LEGNO, 12, asse=(0, 0, 1))
    def cassetta(s, p, g=.7, yaw=0., c=0xa9804f):
        with s.at(*p, yaw):
            h = g * .94; t = g * .10
            if s.A:
                for ax in range(4):
                    with s.at(0, 0, 0, ax * math.pi / 2):
                        for i in range(4): s.box((0, .015 + i * h / 4, g / 2 - .03), (g - .03, h / 4 - .008, .022), s.tono(c, .13), lungo=0)
                        for e in (-1, 1): s.box((e * (g / 2 - t / 2), 0, g / 2 - .012), (t, h, .024), s.tono(c, .08) * .85, lungo=1); [s.palla((e * (g / 2 - t / 2), h * (i + .5) / 4, g / 2 + .001), (.008, .008, .004), rgb(0x2a2a2c), FERRO, 6) for i in range(4)]
                        for y in (0, h - t): s.box((0, y, g / 2 - .010), (g - 2 * t, t, .022), s.tono(c, .08) * .85, lungo=0)
                        s.trave((-g / 2 + t, t, g / 2 - .010), (g / 2 - t, h - t, g / 2 - .010), .020, t * .9, c, sopra=V(-1, 1, 0))
                for i in range(5): s.box((-g / 2 + (i + .5) * g / 5, h, 0), (g / 5 - .006, .022, g), s.tono(c, .12), lungo=2)
            else:
                s.box((0, .012, 0), (g - .05, h - .026, g - .05), rgb(c) * .85, lungo=0)  # più bassa del telaio: alla stessa quota le due facce si contendono il coperchio
                for e in (-1, 1):
                    for z in (-1, 1): s.box((e * (g - t) / 2, 0, z * (g - t) / 2), (t, h, t), c, lungo=1)
                    for y in (0, h - t): s.box((0, y, e * (g - t * .8) / 2), (g - 2 * t, t, t * .8), c); s.box((e * (g - t * .8) / 2, y, 0), (t * .8, t, g - 2 * t), c, lungo=2)
    def sacco(s, p, c=0xb89a68, g=1.):
        r = s.r; n, m = (56, 40) if s.A else (12, 8); y = np.linspace(0, 1, m); a = np.linspace(0, TAU, n + 1); f = r.rand(4) * 6; lean = r.normal(0, .07, 2); prof = np.interp(y, [0, .03, .12, .3, .5, .66, .76, .81, .86, .93, 1], [.02, .24, .315, .325, .30, .23, .12, .072, .09, .15, .17]); pieghe = smooth(.45, .8, y); R = prof[:, None] * (1 + .05 * np.sin(2 * a + f[0]) * (1 - pieghe[:, None]) + pieghe[:, None] * (.16 * np.sin(9 * a + f[1]) if s.A else 0) + (.02 * np.sin(5 * a + y[:, None] * 9 + f[2]) if s.A else 0)); P = np.stack([np.sin(a) * R + (lean[0] * y ** 2)[:, None], (y * .74)[:, None] - .035 * np.cos(2 * a + f[3]) * (y * (1 - y))[:, None], np.cos(a) * R * .84 + (lean[1] * y ** 2)[:, None]], -1) * g
        with s.at(*p, r.rand() * 6):
            s.griglia(P, s.tono(c, .08), TELA, verso=None, ombra=(.55 + .45 * smooth(0, .2, y))[:, None] * np.ones(n + 1)) if np.cross(P[2, 1] - P[2, 0], P[3, 0] - P[2, 0]) @ V(np.sin(a[0]), 0, np.cos(a[0])) > 0 else s.griglia(P[::-1], s.tono(c, .08), TELA, ombra=(.55 + .45 * smooth(0, .2, y))[::-1, None] * np.ones(n + 1))
            q = np.linspace(0, TAU * (3 if s.A else 1), 60 if s.A else 7); s.tubo(np.stack([np.sin(q) * .080 * g + lean[0] * .66 * g, .60 * g + q * .0016, np.cos(q) * .072 * g + lean[1] * .66 * g], 1), .007 if s.A else .012, rgb(0xd0b27a), CORDA, s.lati(8, 3), tappi=False)
    def tronco(s, a, b, r, c=0x7d5e40):
        """Un tronco tagliato, con gli anelli alle due teste."""
        a, b = V(*a), V(*b); d = unit(b - a); n = 14 if s.A else 2; t = np.linspace(0, 1, n); f = s.r.rand(3) * 6; R = r * (1 + .05 * np.sin(t * 7 + f[0]) + .02 * np.sin(t * 23 + f[1])) if s.A else np.array([r, r * .96]); P = a + (b - a) * t[:, None]; s.tubo(P, R, s.tono(c, .12), SCORZA, s.lati(26, 8), tappi=False, giro=s.r.rand() * 6)
        for p, e, k in ((a, -1, 0), (b, 1, -1)):
            m = 22 if s.A else 1; q = np.linspace(1, 0, m + 1)[:-1] if s.A else np.array([1.]); an = np.linspace(0, TAU, s.lati(26, 8) + 1); u = unit(np.cross(d, su if abs(d[1]) < .9 else V(1, 0, 0))); w = np.cross(d, u); G = np.array([p + (u * np.cos(an)[:, None] + w * np.sin(an)[:, None]) * R[k] * x for x in np.r_[q, .02]]); base = rgb(0xd9b27c); T = base * np.where(np.r_[q, 0] > .93, .30, .82 + .22 * np.sin(np.r_[q, 0] * 60 + f[2]))[:, None, None] * np.ones((1, len(an), 1)) if s.A else base * np.array([.75, 1.05])[:, None, None] * np.ones((1, len(an), 1)); s.griglia(G, T if s.A else base, LISCIO if s.A else 33, N=np.tile(d * e, (*G.shape[:2], 1)), dritto=True, **({} if s.A else dict(grana=np.stack([.5 + .5 * np.outer(np.r_[q, .02], np.cos(an)), .5 + .5 * np.outer(np.r_[q, .02], np.sin(an))], -1))))
            if s.A and s.r.rand() < .7: an_ = s.r.rand() * 6; s.metti([p + d * e * .003, p + d * e * .003 + (u * math.cos(an_) + w * math.sin(an_)) * r * .85, p + d * e * .003 + (u * math.cos(an_ + .05) + w * math.sin(an_ + .05)) * r * .8], np.tile(d * e, (3, 1)), [(0, 1, 2, 2), (0, 2, 1, 1)], rgb(0x2a1a0e), np.zeros((3, 2)), LISCIO)
    def catasta(s, p, yaw, larga, lunga, r=.27):
        with s.at(*p, yaw):
            for riga in range(larga):
                for i in range(larga - riga): k = r + s.r.uniform(-.012, .012); z = s.r.normal(0, .12); s.tronco(((i - (larga - riga - 1) / 2) * r * 2.06, r + riga * r * 1.76, z - lunga / 2), ((i - (larga - riga - 1) / 2) * r * 2.06, r + riga * r * 1.76, z + lunga / 2), k, [0x7d5e40, 0x6e5238, 0x876a4c][s.r.randint(3)])
            for e in (-1, 1):
                for z in (-lunga * .3, lunga * .3): s.trave((e * (larga * r + .09), -.2, z), (e * (larga * r + .16), .62, z), .09, .09)
    def assi(s, p, d, n, yaw=0.):
        with s.at(*p, yaw):
            for i in range(n):
                k = max(1, round(d[2] / .28))
                for j in range(k): s.box((s.r.normal(0, .03), i * d[1] * 1.15, (j - (k - 1) / 2) * d[2] / k), (d[0], d[1], d[2] / k - .012), s.tono(0xcda66e, .12), lungo=0)
                if s.A and i < n - 1: [s.box((x, i * d[1] * 1.15 + d[1], 0), (.05, d[1] * .15, d[2]), 0x9a7a4e, lungo=2) for x in (-d[0] * .35, d[0] * .35)]
    def banco(s, w, d, h=.86):
        for x in (-1, 1):
            for z in (-1, 1): s.box((x * (w / 2 - .12), -.05, z * (d / 2 - .1)), (.11, h - .02, .11), TRAVE, lungo=1)
            s.box((x * (w / 2 - .12), .22, 0), (.07, .09, d - .2), TRAVE, lungo=2)
        n = 4 if s.A else 1
        for i in range(n): s.box((0, h - .04, (i - (n - 1) / 2) * d / n), (w, .06, d / n - .006), s.tono(ASSE, .1), lungo=0)
    def cannone(s, p, dir, L, g=1.):
        """Una canna colata: bottone, rinforzi, orecchioni e l'anima buia."""
        d = unit(V(*dir)); k = L * g; prof = [(.02, -.12), (.07, -.105), (.085, -.075), (.06, -.05), (.06, -.035), (.2, -.015), (.265, 0), (.275, .02), (.25, .035), (.246, .2), (.27, .21), (.27, .235), (.228, .25), (.208, .44), (.232, .45), (.232, .475), (.196, .49), (.162, .86), (.18, .87), (.18, .885), (.168, .895), (.212, .955), (.214, .985), (.19, .997), (.105, 1)] if s.A else [(.09, -.1), (.265, 0), (.245, .2), (.2, .45), (.162, .86), (.212, .96), (.19, .995), (.105, 1)]; F = rgb(0x3c3e43); s.tornio(p, d, np.array(prof) * [g, L], F, FERRO, s.lati(36, 9), tappi=False); s.tornio(p, d, np.array([(.105, 1.), (.10, .985), (.095, .7), (.002, .695)] if s.A else [(.105, 1.), (.09, .9), (.002, .895)]) * [g, L], rgb(0x060505), LISCIO, s.lati(36, 9), tappi=False); u = unit(np.cross(d, su)); q = V(*p) + d * L * .42; s.tubo([q - u * .36 * g, q + u * .36 * g], .055 * g, F, FERRO, s.lati(16, 5))
    def affusto(s, p, yaw=0., canna=2.1, g=.92):
        with s.at(*p, yaw):
            if not s.A and canna != 2.1:  # quello che sta dentro una torre si intravede appena
                for e in (-1, 1): s.box((e * .25, .05, .06), (.12, .54, .96), 0x7a4a34, lungo=2)
                s.box((0, .22, -.3), (.44, .14, .3), 0x7a4a34); s.cannone((0, .66, -.75), (0, .02, 1), canna, g); return
            for e in (-1, 1):
                for z0, l, h in ((-.72, .42, .22), (-.36, .4, .32), (.18, .72, .42)): s.box((e * .25, .17, z0 + l / 2 - .02), (.12, h, l), 0x7a4a34, lungo=2)
                for z in (-.5, .38): s.pal((e * .31, .16, z), [(.17, 0), (.17, .10), (.04, .101)], TRAVE, LEGNO, s.lati(24, 8), asse=(e, 0, 0)); (s.pal((e * .415, .16, z), [(.045, 0), (.04, .03), (0, .031)], FERRAIO, FERRO, 12, asse=(e, 0, 0)) if s.A else None)
                s.box((e * .25, .565, .09), (.13, .05, .22), FERRAIO, FERRO)
            for z in (-.5, .38): s.trave((-.36, .16, z), (.36, .16, z), .11, .11)
            s.box((0, .30, -.45), (.38, .10, .36), 0x7a4a34); s.cannone((0, .66, -.75), (0, .02, 1), canna, g)
    def incudine(s, p):
        with s.at(*p):
            I = rgb(0x5a5d63); s.tubo([(0, 0, 0), (0, .05, 0), (0, .10, 0), (0, .16, 0), (0, .22, 0)], [.20, .20, .115, .105, .2], I, FERRO, s.lati(20, 6)); s.cassa((.04, .265, 0), (.62, .13, .24), I, FERRO, .018 if s.A else 0); s.tubo([(-.26, .265, 0), (-.42, .275, 0), (-.60, .31, 0)], [.095, .065, .006], I, FERRO, s.lati(16, 5))
    def braci(s, p, w, d, luce=1.):
        """Un letto di carboni accesi ; le fiamme sono simulate (fuoco.py) e qui se ne segna solo il posto."""
        r = s.r
        with s.at(*p):
            s.palla((0, 0, 0), (w * .48, .07, d * .46), rgb(0x6f6860 if s.spento else 0xff5a14), LISCIO, s.lati(20, 8), dove=None if s.spento else 'fuoco'); n = 90 if s.A else 9; X = np.stack([r.uniform(-.47, .47, n) * w, 0 * np.arange(n) + .05, r.uniform(-.45, .45, n) * d], 1); ce = np.hypot(X[:, 0] / w, X[:, 2] / d); X[:, 1] += .07 * (1 - np.minimum(1, ce * 2)); caldo = r.rand(n) < np.where(ce < .3, .55, .15); g = r.uniform(.035, .075, n) * (1 if s.A else 1.7); q = scatolina(3 if s.A else 1, .4 if s.A else .0, 5, .15)
            M = np.stack([ry(a) @ rx(a * 3) * k for a, k in zip(r.rand(n) * 6, g)]); [s.stampa(q, M[m], X[m], np.tile(rgb(c), (m.sum(), 1)) * r.uniform(.6, 1.3, m.sum())[:, None], LISCIO, dove=dv) for m, c, dv in ((caldo, 0x8a837a if s.spento else 0xff7a22, None if s.spento else 'fuoco'), (~caldo, 0x2a2523, None)) if m.any()]
            if s.spento: return
            s.fuoco((0, .03, -d * .04), w * .80, d * .66, min(1.35, .75 + w * .55))
            s.lume((0, .35, d * .25), 3. * luce, (1., .38, .08))
    def focolare(s, w, h, acceso=True, c=0x9f988c):
        """Un focolare che sporge dal muro: spalle, arco di conci, cappa e la brace."""
        d, l = .62, .34; piano = min(.5, h * .36); imp = h * .62
        s.box((0, 0, .05), (w, h * 1.14, .14), 0x15100d, LISCIO, smusso=0); s.box((0, 0, d / 2), (w, piano - .04, d), 0x6d665e, MURO); s.box((0, piano - .05, d / 2 + .03), (w + .08, .08, d + .08), 0x6d665e, CONCIO)
        for e in (-1, 1):
            for i in range(5): s.pietra((e * (w / 2 + l / 2), i * imp / 5, d / 2), (l + (i % 2) * .05, imp / 5, d + (i % 2) * .04), 0x8f887d if i % 2 else c)
        n = 9; salita = h - imp
        for i in range(n):
            a = -math.pi / 2 + (i + .5) / n * math.pi; x, y = math.sin(a) * (w / 2 + l / 2), imp + math.cos(a) * (salita + l / 2); lu = math.pi * (w / 2 + salita + l) / 2 / n
            with s.at(x, y, d / 2, 0, 0, -math.atan2(math.sin(a) * salita, math.cos(a) * w / 2)): s.pietra((0, -l / 2, 0), (lu + .02, l, d + (.10 if i == 4 else (i % 2) * .04)), 0x7d766c if i % 2 else 0x8d867b)
        s.pietra((0, h + l * .75, .2), (w + l * 1.6, .3, .42), 0x857d72)
        if acceso: s.braci((0, piano + .06, d * .52), w * .86, d * .8)
    def bocca(s, p, fuori, dentro):
        x, y, z = p; a = np.linspace(0, TAU, s.lati(48, 12) + 1); C = lambda r, h: np.stack([x + np.sin(a) * r, 0 * a + h, z + np.cos(a) * r], -1); s.griglia(np.stack([C(fuori, y), C(dentro, y + .03)]), rgb(0x6f645b), CONCIO, verso=su, N=np.tile(su, (2, len(a), 1))); inn = -np.stack([np.sin(a), 0 * a, np.cos(a)], -1); s.griglia(np.stack([C(dentro, y + .03), C(dentro * .95, y - .6)]), np.array([rgb(0x3a3230), rgb(0x080707)])[:, None] * np.ones((1, len(a), 1)), LISCIO, N=np.tile(inn, (2, 1, 1)), dritto=True); s.griglia(np.stack([C(dentro, y - .6), C(.001, y - .6)]), rgb(0x040404), LISCIO, verso=su, N=np.tile(su, (2, len(a), 1)))
    def corda_(s, a, b, r=.018, cala=.0, c=0xc2ab7c):
        n = s.lati(18, 4 if cala else 2); t = np.linspace(0, 1, n); P = V(*a) + (V(*b) - V(*a)) * t[:, None]; P[:, 1] -= cala * 4 * t * (1 - t); s.tubo(P, r, rgb(c), CORDA, s.lati(10, 3), tappi=False)
    # --- rocce ---
    def roccia(s, creta, tinta=0x7f7a73, passo=.12, tri=1500, taglia=1., seme=1, extra=None, buccia=None, morbida=False):
        """Un ammasso scolpito, spaccato a facce. La materia si stende da tre lati, così non si stira mai."""
        r = np.random.RandomState(seme); K = r.normal(0, 1, (7, 3)); K = unit(K) * np.array([.8, 1.1, 1.6, 2.3, 3.3, 5, 7.5])[:, None] / taglia; f = r.rand(7) * 9; am = np.array([.20, .17, .13, .10, .07, .04, .025]) * taglia
        def rugoso(P):
            if morbida and not s.A: q = P @ K[:4].T + f[:4]; return (np.sin(q) @ am[:4]) * .55 + blocchi(P + .12 * taglia * np.sin(P[:, [1, 2, 0]] * 2.1 / taglia), 1.15 * taglia, seme) * .22 + (extra(P) if extra else 0)  # un'altura intera: i gradini fini, diradati, si accavallano e la bucano
            q = P @ K.T + f; v = (np.abs(((q / np.pi) % 2) - 1) * 2 - 1) @ am; st = np.sin(P @ V(.3, 5.5, .8) / taglia + np.sin(P[:, 0] / taglia)) * .03 * taglia; return v * .45 + st + blocchi(P + .12 * taglia * np.sin(P[:, [1, 2, 0]] * 2.1 / taglia), 1.15 * taglia, seme) * .50 + (blocchi(P, .42 * taglia, seme + 5) * .40 if s.A else 0) + (extra(P) if extra else 0)
        P, N, F = intero(*creta.pelle(passo * (1 if s.A else 1.7), rugoso))
        if not s.A and buccia:  # un masso da solo: la buccia, a giri e fette, che non si piega mai su se stessa. I solchi seguono la forma vera
            from unity import guscio
            Q, T = guscio(P, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]), *buccia); g_ = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); m_ = Q[T].mean(1) - Q.mean(0); T = np.where((g_ * m_).sum(1)[:, None] < 0, T[:, ::-1], T); g_ = np.where((g_ * m_).sum(1)[:, None] < 0, -g_, g_); N = np.zeros_like(Q); [np.add.at(N, T[:, i], g_) for i in range(3)]; P, N, F = Q, unit(N), np.c_[T, T[:, 2]]
        elif not s.A: Q, T = dirada(P, F, tri); g_ = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); N = np.zeros_like(Q); [np.add.at(N, T[:, i], g_) for i in range(3)]; P, N, F = Q, unit(N), np.c_[T, T[:, 2]]  # la normale è quella della forma dirada: copiata dal punto vicino, nelle pieghe guardava dall'altra parte e faceva triangoli neri
        n0 = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); ax = np.abs(n0 * V(1, .9, 1)).argmax(1); c = rgb(tinta) if isinstance(tinta, int) else tinta; giu = P[:, 1]; T = c * (.72 + .28 * smooth(-.3, 1.2, giu - giu.min()))[:, None] * (1 + .10 * np.sin(P @ K[0] * 1.3 + 2))[:, None] * (1 + smooth(.5, .95, N[:, 1]) * .16)[:, None]
        for k in range(3):
            f_ = F[ax == k]
            if not len(f_): continue
            us, inv = np.unique(f_, return_inverse=True); G = P[us][:, [(2, 1), (0, 2), (0, 1)][k]] + k * 1.7; s.metti(P[us], N[us], inv.reshape(-1, 4), T[us], G, ROCCIA)
    def sassi(s, punti, c=0x8a857c):
        """Sassi sciolti: (x, y, z, raggio)."""
        for x, y, z, g in punti:
            q = s.stampi.setdefault(('s', k := s.r.randint(6)), scatolina(7 if s.A else 2, .62 if s.A else .5, k + 40, .10)); R = ry(s.r.rand() * 6) @ rx(s.r.normal(0, .25)); d = V(1.15, .74, .95) * s.r.uniform(.8, 1.2, 3) * g * 2; s.stampa(q[:3] + (q[0][:, [0, 2]] * g * 2,), (R * d)[None], V(x, y, z)[None], s.tono(c, .15)[None], ROCCIA)
