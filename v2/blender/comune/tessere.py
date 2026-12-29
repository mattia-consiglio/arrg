"""Le materie dei modelli leggeri: piccole immagini che si ripetono senza giunte, tutte in un'unica striscia.

python tessere.py cartella   → materie.webp (la tinta: 128 non cambia il colore del punto) e rilievi.webp
(rosso e verde la pendenza, blu quanto riflette, oppure la sagoma per le foglie)."""
import math, os, sys
import numpy as np

N = 512
yy, xx = np.mgrid[0:N, 0:N] / N
clamp = lambda v, a=0., b=1.: np.clip(v, a, b)
def smooth(a, b, v): t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t)
mix = lambda a, b, t: a + (b - a) * t

def rumore(seme, fx, fy=None, larga=.7, n=N):
    """Rumore che si ripete: attorno a `fx` onde per lato in orizzontale e `fy` in verticale. Media 0, scarto 1."""
    fy = fy or fx; k = np.fft.rfft2(np.random.RandomState(seme).normal(size=(n, n))); v, u = np.fft.fftfreq(n)[:, None] * n / fy, np.fft.rfftfreq(n)[None] * n / fx; r = np.hypot(u, v)
    q = np.fft.irfft2(k * np.exp(-((r - 1) / larga) ** 2) * (r > 0), (n, n)); return (q - q.mean()) / q.std()
def frattale(seme, f, ottave=5, cala=.55, fy=None):
    s = sum(cala ** i * rumore(seme + i * 13, f * 2 ** i, (fy or f) * 2 ** i) for i in range(ottave) if max(f, fy or f) * 2 ** i < N / 2); return s / s.std()
def pendenza(h, forza): return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * forza, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * forza
def celle(seme, n, giro=1.):
    """Voronoi che si ripete: distanza dal centro, dal bordo, e il numero della cella."""
    r = np.random.RandomState(seme); c = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + .5 + (r.rand(n * n, 2) - .5) * .85 * giro) / n; d1 = np.full((N, N), 9.); d2 = d1.copy(); chi = np.zeros((N, N), int)
    for i, (cx, cy) in enumerate(c):
        dx = np.abs(xx - cx); dx = np.minimum(dx, 1 - dx); dy = np.abs(yy - cy); dy = np.minimum(dy, 1 - dy); d = np.hypot(dx, dy) * n
        m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); chi = np.where(m, i, chi); d1 = np.where(m, d, d1)
    return d1, d2 - d1, chi

TESSERE = {}
def tessera(i): return lambda f: TESSERE.setdefault(i, f)

@tessera(0)
def liscio(): return np.ones((N, N, 3)), np.zeros((N, N)), 0., np.full((N, N), .05)

@tessera(1)
def assi():
    """Sedici tavole in un giro: 4,8 unità per il lungo e 0,15 per tavola, come i disegni del gioco."""
    n = 16; r = np.random.RandomState(5); riga = (yy * n).astype(int); a = yy * n - riga; st, t0, t1, c0, c1 = r.rand(5, n)[:, riga]; lungo = (xx + st) % 1; due = lungo > .55
    vena = rumore(1, 3, 90, 1.) * .6 + rumore(2, 7, 170, .8) * .5; onda = rumore(3, 5, 40, .6); fess = smooth(1.5, 2.6, rumore(4, 4, 200, .6)); nodi = np.zeros((N, N))
    for k in range(11): cx, cy = r.rand(), (r.randint(n) + r.uniform(.3, .7)) / n; dx = np.abs(xx - cx); dx = np.minimum(dx, 1 - dx); d = np.hypot(dx * 4.8, (yy - cy) * 2.4); nodi = np.maximum(nodi, smooth(.035, .012, d) + .35 * smooth(.07, .03, d) * (.5 + .5 * np.sin(d * 420)))
    bordo = np.minimum(a, 1 - a); testa = np.minimum(np.minimum(lungo, 1 - lungo), np.abs(lungo - .55)); giunto = np.minimum(smooth(.03, .10, bordo), smooth(.0015, .0045, testa)); chiodo = np.zeros((N, N))
    for q in (.018, .982, .532, .568): chiodo = np.maximum(chiodo, smooth(.0055, .003, np.hypot(lungo - q, (np.abs(a - .5) - .24) * .031)))
    tono = .93 + (np.where(due, t1, t0) - .5) * .34 + vena * .075 + onda * .05 - fess * .30 - nodi * .34; tono *= mix(.36, 1, giunto) * (1 - chiodo * .45) * (.94 + .06 * smooth(0, .25, bordo)); caldo = (np.where(due, c1, c0) - .4) * .06 + onda * .012
    h = giunto * (.75 + .25 * np.sin(clamp(a) * math.pi) ** .5) + vena * .035 - fess * .2 - chiodo * .25; return np.stack([tono * (1 + caldo), tono, tono * (1 - caldo * 1.4)], -1), h, 1.5, clamp(.13 + vena * .02 - fess * .08) * giunto

@tessera(2)
def tela():
    """Un ferzo per lato in orizzontale: la doppia cucitura al bordo, la trama, le grinze."""
    f = np.minimum(xx, 1 - xx); cuc = smooth(.030, .022, f); filo = smooth(.004, .0015, np.abs(f - .024)) * (np.sin(yy * 2 * math.pi * 64) > -.2); tr = np.sin(xx * 2 * math.pi * 128) * np.sin(yy * 2 * math.pi * 128); m = frattale(11, 2, 6, .62); gr = frattale(12, 5, 4, .5, 2); salso = smooth(.6, 2.2, frattale(14, 3, 5, .6))
    t = .985 + m * .035 + rumore(13, 150) * .018 + tr * .02 - cuc * .075 - filo * .20 - salso * .09; return np.stack([t, t * (1 - .012 * m - salso * .02), t * (1 - .03 * m - salso * .06)], -1), cuc * .5 + gr * .10 + tr * .04 + filo * -.2, 1., np.full((N, N), .04)

@tessera(3)
def ferro():
    m = frattale(21, 6, 6, .6); g = rumore(22, 120); rug = smooth(.3, 1.6, m); t = 1.0 + g * .07 - rug * .12; return np.stack([t * (1 + rug * .55), t * (1 + rug * .10), t * (1 - rug * .20)], -1), m * .12 + g * .05, 1., .75 - rug * .5

@tessera(4)
def vetro(): m = frattale(31, 3, 3); return np.repeat((1 + m * .12)[..., None], 3, 2), m * .16, 1., np.full((N, N), 1.)

@tessera(5)
def corda():
    """u gira attorno alla corda, quattro trefoli per giro; v corre lungo la corda."""
    q = ((xx * 1. + yy * 4) % 1); q = (xx * 3 + yy * 8) % 1; s = np.sin(q * math.pi); f = rumore(41, 60, 60) * .5 + np.sin((xx * 30 - yy * 40) * 2 * math.pi) * .3; t = .55 + .55 * s + f * .06; return np.repeat(t[..., None], 3, 2), s * .8 + f * .05, 1., np.full((N, N), .05)

@tessera(6)
def oro():
    m = frattale(51, 4, 6, .6); lisa = smooth(1.1, 2.2, m); t = 1.02 + rumore(52, 60) * .035; return np.stack([t * (1 - lisa * .45), t * (1 - lisa * .62), t * (1 - lisa * .72)], -1), m * .07, 1., clamp(.85 - lisa * .7 + rumore(53, 20) * .05)

def teschio(px=N):
    """Il teschio con le tibie incrociate, dipinto a mano sulla tela: copertura e chiaro dei buchi."""
    y, x = np.mgrid[0:px, 0:px]; x = (x + .5) / px * 2.6 - 1.3; y = (y + .5) / px * 2.6 - 1.3
    def el(cx, cy, rx, ry, a=0., ex=2.): c, s = math.cos(a), math.sin(a); u, v = x - cx, y - cy; p, q = (u * c + v * s) / rx, (v * c - u * s) / ry; return ((np.abs(p) ** ex + np.abs(q) ** ex) ** (1 / ex) - 1) * min(rx, ry)
    rng = np.random.RandomState(4); k = np.fft.rfft2(rng.normal(size=(px, px))); fy, fx = np.fft.fftfreq(px)[:, None] * px, np.fft.rfftfreq(px)[None] * px; r = np.hypot(fx, fy); nz = np.fft.irfft2(k * np.exp(-((r - 40) / 40) ** 2), (px, px)); nz /= nz.std()
    ossa = np.minimum.reduce([el(0, -.36, .98, .085, a, 4) for a in (.46, -.46)] + [el(sx * math.cos(.46) * .95 + ox, -.36 + sy * math.sin(.46) * .95 + oy, .135, .115, 0) for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)) for ox, oy in ((.05 * sx, .09 * sy), (.07 * sx, -.07 * sy))])
    cranio = np.minimum.reduce([el(0, .24, .56, .52), el(0, -.02, .43, .3, 0, 2.6), el(0, -.30, .30, .23, 0, 3)])
    X = np.abs(x); fuori = lambda d: np.maximum(d, -(cranio - .035)); ossa = fuori(ossa)
    occhi = np.minimum(el(.225, .12, .155, .15, .25), el(-.225, .12, .155, .15, -.25)); naso = np.minimum(el(.045, -.10, .05, .095, .35), el(-.045, -.10, .05, .095, -.35))
    denti = np.minimum.reduce([el(q * .095, -.335, .012, .085) for q in (-2, -1, 0, 1, 2)] + [el(0, -.325, .235, .013)]); cresta = el(0, .37, .012, .1, .5)
    ink = np.minimum(cranio, ossa) + nz * .003; buchi = np.minimum.reduce([occhi, naso, denti, cresta]) + nz * .002; s = max(.006, 2 / px)
    cop = lambda d: np.clip(.5 - d / s, 0, 1); liso = np.clip(1. - np.maximum(0, nz - 1.3) * .35, .6, 1)
    return cop(ink) * liso, cop(buchi) * cop(ink)

@tessera(7)
def emblema():
    """Il teschio: rosso è l'inchiostro, verde i buchi. Non è una tinta e non si ripete."""
    a, b = teschio(); return np.stack([a, b, 0 * a], -1) * 1.99, np.zeros((N, N)), 0., np.zeros((N, N))

def scrivi(cartella):
    from PIL import Image
    n = max(TESSERE) + 1; T, R = np.zeros((n * N, N, 3), np.uint8), np.zeros((n * N, N, 3), np.uint8); T[:] = 128; R[:] = (128, 128, 12)
    for i, f in sorted(TESSERE.items()):
        c, h, forza, lustro = f(); s = slice(i * N, (i + 1) * N); T[s] = np.clip(c * 128, 0, 255).round(); a, b = pendenza(h, forza); R[s] = np.stack([clamp(.5 + a * .5), clamp(.5 + b * .5), clamp(lustro)], -1) * 255
    os.makedirs(cartella, exist_ok=True); Image.fromarray(T).save(os.path.join(cartella, 'materie.webp'), quality=88, method=6); Image.fromarray(R).save(os.path.join(cartella, 'rilievi.webp'), quality=88, method=6)
    for f in ('materie.webp', 'rilievi.webp'): print(f, n, 'tessere', os.path.getsize(os.path.join(cartella, f)) // 1024, 'KB')
if __name__ == '__main__': scrivi(sys.argv[1])
