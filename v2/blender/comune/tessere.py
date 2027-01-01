"""Le materie dei modelli leggeri: piccole immagini che si ripetono senza giunte, tutte in un'unica striscia.

python tessere.py cartella   → materie.webp (la tinta: 128 non cambia il colore del punto) e rilievi.webp
(rosso e verde la pendenza, blu quanto riflette, oppure la sagoma per le foglie)."""
import math, os, sys
import numpy as np

N = int(os.environ.get('TESSERA', 512))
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
    # ghisa opaca con la ruggine a chiazze: lì il colore si scalda e la luce non rimbalza più
    m = frattale(21, 5, 6, .62); g = rumore(22, 120); pori = smooth(1.2, 2.4, rumore(23, 70)); rug = smooth(.35, 1.25, m + g * .12); t = 1. + g * .08 + frattale(24, 9, 4) * .06 - pori * .25; return np.stack([t * mix(1., 1.95, rug), t * mix(1., 1.10, rug), t * mix(1., .72, rug)], -1), m * .14 + g * .07 - pori * .3 + rug * .12, 1.5, clamp(.34 - rug * .30 + g * .03, .02, .5)

@tessera(4)
def vetro(): m = frattale(31, 3, 3); return np.repeat((1 + m * .12)[..., None], 3, 2), m * .16, 1., np.full((N, N), 1.)

@tessera(5)
def corda():
    """u gira attorno alla corda, quattro trefoli per giro; v corre lungo la corda."""
    q = ((xx * 1. + yy * 4) % 1); q = (xx * 3 + yy * 8) % 1; s = np.sin(q * math.pi); f = rumore(41, 60, 60) * .5 + np.sin((xx * 30 - yy * 40) * 2 * math.pi) * .3; t = .55 + .55 * s + f * .06; return np.repeat(t[..., None], 3, 2), s * .8 + f * .05, 1., np.full((N, N), .05)

@tessera(6)
def oro():
    m = frattale(51, 4, 6, .6); lisa = smooth(1.1, 2.2, m); t = 1.02 + rumore(52, 60) * .035; return np.stack([t * (1 - lisa * .45), t * (1 - lisa * .62), t * (1 - lisa * .72)], -1), m * .07, 1., clamp(.85 - lisa * .7 + rumore(53, 20) * .05)

def teschio(px=N, liso=True):
    """Il teschio con le tibie incrociate, dipinto a mano sulla tela: copertura e chiaro dei buchi."""
    y, x = np.mgrid[0:px, 0:px]; x = (x + .5) / px * 2.6 - 1.3; y = (y + .5) / px * 2.6 - 1.3
    def el(cx, cy, rx, ry, a=0., ex=2.): c, s = math.cos(a), math.sin(a); u, v = x - cx, y - cy; p, q = (u * c + v * s) / rx, (v * c - u * s) / ry; return ((np.abs(p) ** ex + np.abs(q) ** ex) ** (1 / ex) - 1) * min(rx, ry)
    rng = np.random.RandomState(4); k = np.fft.rfft2(rng.normal(size=(px, px))); fy, fx = np.fft.fftfreq(px)[:, None] * px, np.fft.rfftfreq(px)[None] * px; r = np.hypot(fx, fy); nz = np.fft.irfft2(k * np.exp(-((r - 40) / 40) ** 2), (px, px)); nz /= nz.std()
    ossa = np.minimum.reduce([el(0, -.36, .98, .085, a, 4) for a in (.46, -.46)] + [el(sx * math.cos(.46) * .95 + ox, -.36 + sy * math.sin(.46) * .95 + oy, .135, .115, 0) for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)) for ox, oy in ((.05 * sx, .09 * sy), (.07 * sx, -.07 * sy))])
    cranio = np.minimum.reduce([el(0, .24, .56, .52), el(0, -.02, .43, .3, 0, 2.6), el(0, -.30, .30, .23, 0, 3)])
    X = np.abs(x); fuori = lambda d: np.maximum(d, -(cranio - .035)); ossa = fuori(ossa)
    occhi = np.minimum(el(.225, .12, .155, .15, .25), el(-.225, .12, .155, .15, -.25)); naso = np.minimum(el(.045, -.10, .05, .095, .35), el(-.045, -.10, .05, .095, -.35))
    denti = np.minimum.reduce([el(q * .095, -.335, .012, .085) for q in (-2, -1, 0, 1, 2)] + [el(0, -.325, .235, .013)])
    grumi = nz if liso else nz * 0
    ink = np.minimum(cranio, ossa) + grumi * .003; buchi = np.minimum.reduce([occhi, naso, denti]) + grumi * .002; s = max(.006, 2 / px)
    cop = lambda d: np.clip(.5 - d / s, 0, 1); usura = np.clip(1. - np.maximum(0, nz - 1.3) * .35, .6, 1) if liso else 1.
    return cop(ink) * usura, cop(buchi) * cop(ink)

@tessera(7)
def emblema():
    """Il teschio: rosso è l'inchiostro, verde i buchi. Non è una tinta e non si ripete."""
    a, b = teschio(); return np.stack([a, b, 0 * a], -1) * 1.99, np.zeros((N, N)), 0., np.zeros((N, N))

# --- la natura: rametti fotografati dai modelli veri (natura/rami.py), poi scorze, pietre, terra e pelo ---
RAMI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'natura', 'rami')
def foto(k):
    """Un rametto: la tinta senza sfondo, la pendenza delle foglie, e la sagoma al posto del riflesso."""
    from PIL import Image
    c, v = (np.asarray(Image.open(os.path.join(RAMI, f'{k}_{q}.png')).convert('RGBA'), float)[::-1] / 255 for q in ('colore', 'verso')); a = c[..., 3]; lin = np.where(c[..., :3] < .04045, c[..., :3] / 12.92, ((c[..., :3] + .055) / 1.055) ** 2.4); pieno = a > .5; lin = lin / lin[pieno].mean(0)
    # il colore si allarga oltre il bordo, così da lontano non resta un alone
    w = (a > .6).astype(float); t = lin * w[..., None]; ris = lin.copy(); fatto = w > 0
    for r in (2, 5, 14, 60, 200):
        f = np.exp(-.5 * (np.fft.fftfreq(N)[:, None] ** 2 + np.fft.rfftfreq(N)[None] ** 2) * (2 * math.pi * r) ** 2); sf = lambda q: np.fft.irfft2(np.fft.rfft2(q) * f, (N, N)); d = sf(w); ok = ~fatto & (d > .02); ris[ok] = np.stack([sf(t[..., j]) for j in range(3)], -1)[ok] / d[ok][:, None]; fatto |= ok
    n = v[..., :3] * 2 - 1; sx, sy = np.where(pieno, -n[..., 0], 0), np.where(pieno, -n[..., 2], 0); return clamp(ris, .12, 1.98), (sx * .5, sy * .5), 1., a
for k_ in (8, 9, 10, 11, 12, 27): TESSERE[k_] = lambda k=k_: foto(k)
grigio = lambda t, r=0., b=0.: np.stack([t * (1 + r), t, t * (1 + b)], -1)

@tessera(13)
def scorza():
    w = rumore(131, 9, 3, .55) + rumore(132, 20, 6, .6) * .5; s = 1 - np.abs(w) * .9; so = smooth(.25, .85, s); f = rumore(133, 90, 22, .6); li = smooth(.9, 1.7, frattale(134, 4, 5)); t = 1.12 - so * .62 + f * .07; c = grigio(t, so * -.05, so * -.12); return c * (1 - li[..., None] * .35) + li[..., None] * .35 * np.array([1.5, 1.75, 1.5]), -so * .9 + f * .12, 1.3, .06 * (1 - so)
@tessera(14)
def scorza_palma():
    y = yy * 6 + rumore(141, 2, 2) * .07; f = y % 1; a = smooth(0, .12, f) * (1 - smooth(.82, 1, f) * .8); fi = rumore(142, 60, 7, .6); return grigio(.62 + a * .5 + fi * .07 + rumore(143, 4) * .05, 0, -.03), a * .9 + fi * .12, 1.2, np.full((N, N), .06)
def pietre(seme, righe, minimo, malta, angolo, storto):
    """Corsi di pietra che si ripetono: distanza dal bordo di ogni pezzo e i suoi numeri a caso."""
    r = np.random.RandomState(seme); dx, dy = rumore(seme + 1, 4) * storto, rumore(seme + 2, 4) * storto; y = ((yy + dy) % 1) * righe; k = y.astype(int) % righe; fy = y - np.floor(y); x = (xx + dx) % 1; d = np.zeros((N, N)); num = np.zeros((N, N), int); cont = 0
    for q in range(righe):
        n = r.randint(*minimo); tagli = np.sort((np.arange(n) + r.uniform(-.28, .28, n)) / n + r.rand()) % 1; tagli = np.sort(tagli); m = k == q; i = np.searchsorted(tagli, x[m]) - 1; a = tagli[i] - (i < 0); b = tagli[(i + 1) % n] + (i == n - 1); X = x[m]; l, rr = (X - a) * righe, (b - X) * righe; e = np.stack([np.minimum(l, rr), np.minimum(fy[m], 1 - fy[m])], -1); v = np.maximum(0, angolo - e); d[m] = angolo - np.hypot(v[:, 0], v[:, 1]) - malta; num[m] = cont + i % n; cont += n
    return d, r.rand(cont + 1, 4)[num]
@tessera(15)
def muro():
    d, c = pietre(151, 8, (5, 8), .035, .32, .012); d = d + rumore(152, 24) * .012; p = smooth(0, .05, d); g, m = frattale(153, 14, 5, .7), frattale(154, 3, 4); pori = smooth(1.4, 2.4, rumore(155, 60)); li = smooth(1.0, 1.7, m) * p
    t = mix(.60 + g * .06, .82 + c[..., 0] * .40 + g * .10 - pori * .18, p); col = grigio(t, (c[..., 1] - .4) * .14 * p, -(c[..., 1] - .3) * .20 * p); return mix(col, np.array([1.25, 1.30, .92]) * t[..., None], li[..., None] * .5), p * (.8 + (xx * 0 + c[..., 2]) * .3) + clamp(d, 0, .25) * 1.2 + g * .11 - pori * .15, 1.6, .05 * p
@tessera(16)
def concio():
    d, c = pietre(161, 4, (3, 4), .012, .06, .0); p = smooth(0, .03, d); g, sc = frattale(162, 18, 5, .75), rumore(163, 70, 25, .6); m = frattale(164, 2, 5); t = mix(.55, .92 + c[..., 0] * .20 + g * .06 + sc * .04 + m * .05, p); col = smooth(.4, 2., rumore(165, 14, 1.2, .5)) * .16; return grigio(t * (1 - col), (c[..., 1] - .5) * .08, -(c[..., 1] - .5) * .1), p * 1.1 + g * .12 + sc * .10, 1.4, .06 * p
@tessera(17)
def roccia():
    a, b, _ = celle(171, 5); a2, b2, k2 = celle(172, 13); g = frattale(173, 5, 6, .66); cr = smooth(.10, .0, b + g * .03) * .6 + smooth(.07, 0, b2 + g * .03) * .55; st = rumore(174, 2, 16, .6); r = np.random.RandomState(9).rand(169)[k2]; li = smooth(.9, 1.5, frattale(175, 6, 5)); h = -a * .5 - a2 * .22 + g * .30 + st * .08 - cr * .8; t = 1.0 + g * .13 + st * .05 + (r - .5) * .16 - cr * .45; col = grigio(t, .03 * st, -.05 * st); return mix(col, np.array([1.35, 1.38, .98]) * t[..., None], li[..., None] * .4), h, 2., .05 + 0 * g
@tessera(18)
def intonaco():
    g, m = frattale(181, 12, 5, .7), frattale(182, 2, 5, .6); on = rumore(183, 9, 14, .8); a, b, _ = celle(184, 4); cr = smooth(.022, .004, b + rumore(185, 12) * .012) * smooth(.2, 1., m); col = smooth(.6, 2.2, rumore(186, 16, 1.3, .5)); t = 1. + m * .045 + g * .025 - cr * .38 - col * .10; return grigio(t, .012 * m, -.035 * m - col * .04), g * .10 + on * .10 - cr * .5, 1.2, np.full((N, N), .05)
@tessera(19)
def coppi():
    """Otto coppi per fila e sei file: u di lato, v verso il colmo."""
    n, q = 8, 6; r = np.random.RandomState(19); c = r.rand(q, n, 4); v = yy * q; k = v.astype(int); fv = v - k; X = xx * n; i = X.astype(int); fx = (X - i - .5) * 2; ca = c[k, i]; ondul = np.sqrt(clamp(1 - (fx / .94) ** 2)); bordo = smooth(0, .10, fv - (ca[..., 0] - .5) * .08); g, li = frattale(191, 14, 5, .7), smooth(.8, 1.6, frattale(192, 5, 5)); vuoto = smooth(.90, 1.0, np.abs(fx)); t = (.80 + ca[..., 1] * .36 + g * .07) * mix(.42, 1, bordo) * mix(1, .35, vuoto) * (.58 + .46 * ondul) * (1 - .18 * smooth(.75, 1, fv)); col = grigio(t, (ca[..., 2] - .5) * .16, -(ca[..., 2] - .5) * .2); return mix(col, np.array([1.1, 1.35, .95]) * t[..., None], li[..., None] * .45), ondul * 2.2 + (1 - fv) * .8 * bordo + g * .1, 1.5, .08 * (1 - vuoto)
@tessera(20)
def paglia():
    f = rumore(201, 70, 5, .5) + rumore(202, 130, 9, .5) * .6; l = (yy * 5 + rumore(203, 30, 2) * .06) % 1; return grigio(.92 + f * .17 - smooth(.88, 1., l) * .4 + l * .12, .02 * f, -.06 * f), f * .4 - l * .8, 1.3, np.full((N, N), .10)
@tessera(21)
def pelo():
    """Pelo corto: v corre nel verso del pelo."""
    f = rumore(211, 80, 14, .5) * .7 + rumore(212, 150, 30, .5) * .6; m = frattale(213, 3, 4); return grigio(1. + f * .10 + m * .05, .01 * m, -.02 * m), f * .30, 1., clamp(.22 + f * .04)
@tessera(22)
def terra():
    g, m = frattale(221, 6, 6, .72), frattale(222, 2, 4); a, b, k = celle(223, 22, 1.1); c = np.random.RandomState(3).rand(484, 2)[k]; sa = smooth(.30, .20, a) * (c[..., 0] > .80); t = .95 + g * .15 + m * .08; col = grigio(t, .03, -.05); return mix(col, np.array([1.5, 1.6, 1.75]) * (.7 + c[..., 1] * .5)[..., None], sa[..., None] * .8), g * .4 + sa * .9 * (1 - a * 2), 1.6, .05 + sa * .05
@tessera(23)
def sabbia():
    on = np.sin((yy * 9 + rumore(231, 2, 2) * .16 + xx * 2) * 2 * math.pi); g, m = rumore(232, 170), frattale(233, 3, 5); sp = smooth(2.2, 3., rumore(234, 110)); t = 1. + on * .045 + g * .045 + m * .05 + sp * .3; return grigio(t, 0, -.03 * m), on * .5 + g * .07 + m * .2, 1.2, .06 + sp * .5
@tessera(24)
def prato():
    """Erba vista dall'alto: migliaia di fili, i più alti coprono gli altri."""
    from PIL import Image, ImageDraw
    S = 2; r = np.random.RandomState(24); im = Image.new('F', (N * S, N * S), .30); d = ImageDraw.Draw(im); fol = frattale(241, 3, 3)
    for i in range(9000):
        x, y = r.rand(2) * N; a = r.normal(1.57, .9); L = r.uniform(12, 34); w = r.uniform(1.6, 3.4); t0 = i / 9000; tono = .42 + t0 * .75 + r.uniform(-.12, .12) + fol[int(y), int(x)] * .05; px, py = -math.sin(a) * w / 2, math.cos(a) * w / 2; ex, ey = x + math.cos(a) * L, y + math.sin(a) * L; mx, my = (x + ex) / 2 + r.uniform(-3, 3), (y + ey) / 2
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -40 < x + ox < N + 40 and -40 < y + oy < N + 40: q = lambda u, v: ((u + ox) * S, (v + oy) * S); d.polygon([q(x + px, y + py), q(mx + px * .8, my + py * .8), q(ex, ey), q(mx - px * .8, my - py * .8), q(x - px, y - py)], fill=tono); d.line([q(x, y), q(mx, my), q(ex, ey)], fill=tono * 1.12)
    t = np.asarray(im.resize((N, N), Image.BOX)); t = t / t.mean(); m = frattale(242, 2, 4); return np.stack([t * (1 + m * .06), t, t * (.96 - m * .05)], -1), t * .9, 1., .10 * clamp(t)
@tessera(25)
def squame():
    """Pelle di bestia marina: scaglie a file sfalsate, v verso la coda."""
    n = 14; y = yy * n; k = np.floor(y); best = np.full((N, N), -9.); num = np.zeros((N, N), int)
    for o in (0, 1): q = k + o; X = xx * n + (q % 2) * .5; i = np.floor(X); fx = X - i - .5; fy = q + .9 - y; e = 1 - np.hypot(fx / .56, fy / 1.05); m = (e > 0) & (best < -5); best = np.where(m, e, best); num = np.where(m, (i % n + (q % n) * n).astype(int), num)
    e = clamp(best, 0, 1); c = np.random.RandomState(25).rand(n * n + 1)[num % (n * n)]; g = frattale(251, 8, 5); t = .55 + smooth(0, .25, e) * .42 + c * .20 + g * .06; return grigio(t, -.02 * g, .04 * g), smooth(0, .35, e) * .9 + g * .08, 1.4, .30 + .35 * smooth(.05, .3, e)
@tessera(26)
def crine():
    """Ciocche di crine: v dall'attaccatura alla punta, la sagoma si sfrangia."""
    f = rumore(261, 60, 1.4, .45) * .7 + rumore(262, 130, 2.5, .45) * .6; r = np.random.RandomState(26); a = np.zeros((N, N))
    for i in range(46): x0 = r.uniform(.06, .94); L = r.uniform(.62, .99) * (1 - .5 * abs(x0 - .5)); w = r.uniform(.016, .042); st = r.uniform(-.05, .05); cx = x0 + st * np.sin(yy * 4 + i) + (x0 - .5) * -.25 * yy; a = np.maximum(a, smooth(1, .7, np.abs(xx - cx) / (w * np.sqrt(clamp(1 - yy / L)) + 1e-4)) * (yy < L))
    return grigio(1. + f * .18, .02 * f, -.03 * f), f * .5, 1., a

@tessera(28)
def mattoni():
    """Otto mattoni per fila e ventiquattro file, sfalsate di mezzo: 21,5 per 6,5 centimetri più la malta."""
    n, q = 8, 24; Y = (yy + rumore(281, 5) * .0009) * q; k = np.floor(Y).astype(int) % q; fy = Y - np.floor(Y); X = (xx + rumore(282, 6) * .0008) * n + (k % 2) * .5; i = np.floor(X).astype(int) % n; fx = X - np.floor(X); c = np.random.RandomState(28).rand(q, n, 4)[k, i]; e = np.minimum(np.minimum(fx, 1 - fx) * .225, np.minimum(fy, 1 - fy) * .075); p = smooth(.0035, .0085, e + rumore(283, 50) * .0009); g, m = frattale(284, 20, 5, .7), frattale(285, 3, 4); t = mix(1.05 + g * .06, .72 + c[..., 0] * .42 + g * .09 + m * .05, p); br = (c[..., 1] > .86) * p * .35; col = grigio(t * (1 - br), (c[..., 2] - .5) * .16 * p, -(c[..., 2] - .5) * .2 * p); return mix(col, np.array([.95, 1.25, 1.45]) * t[..., None] * .92, (1 - p)[..., None] * .75), p * (.9 + c[..., 3] * .25) + g * .10, 1.4, .05 * p

@tessera(29)
def viscida():
    """Pelle bagnata: pori, vene chiare e macchie, lucida dove sporge."""
    # la lucidità è una mappa: opaca quasi ovunque, bagnata solo a chiazze e sul colmo delle grinze
    d1, d2, _ = celle(291, 26)[:3]; po = smooth(.02, .30, d2 - d1); g, m = frattale(292, 24, 5, .6), frattale(293, 4, 5, .6); v = smooth(.10, .02, np.abs(frattale(294, 5, 4, .5))); solco = smooth(.16, .02, np.abs(frattale(295, 7, 5, .6, 15))); bagna = smooth(.25, 1.3, frattale(296, 3, 5, .6)); t = .98 + m * .11 + g * .06 - (1 - po) * .14 + v * .08 - solco * .16 - bagna * .05; return grigio(t, 0, 0), po * .40 + g * .20 + v * .10 - solco * .45, 3.1, clamp(.035 + bagna * (.17 + po * .08) + g * .015 - solco * .06, .01, .5)

# sui tronchi la grana corre lungo u: i solchi seguono il legno, gli anelli della palma lo girano
def coricata(f):
    def g(): c, h, k, l = f(); return c.transpose(1, 0, 2), h.T, k, np.broadcast_to(l, (N, N)).T
    return g
for k_ in (13, 14): TESSERE[k_] = coricata(TESSERE[k_])

def scrivi(cartella):
    from PIL import Image
    n = max(TESSERE) + 1; T, R = np.zeros((n * N, N, 3), np.uint8), np.zeros((n * N, N, 3), np.uint8); T[:] = 128; R[:] = (128, 128, 12)
    for i, f in sorted(TESSERE.items()):
        c, h, forza, lustro = f(); s = slice(i * N, (i + 1) * N); T[s] = np.clip(c * 128, 0, 255).round(); a, b = h if isinstance(h, tuple) else pendenza(h, forza); R[s] = np.stack([clamp(.5 + a * .5), clamp(.5 + b * .5), clamp(np.broadcast_to(lustro, (N, N)))], -1) * 255
    os.makedirs(cartella, exist_ok=True); Image.fromarray(T).save(os.path.join(cartella, 'materie.webp'), quality=80, method=6); Image.fromarray(R).save(os.path.join(cartella, 'rilievi.webp'), quality=80, method=6)
    for f in ('materie.webp', 'rilievi.webp'): print(f, n, 'tessere', os.path.getsize(os.path.join(cartella, f)) // 1024, 'KB')
def grande(k, cartella):
    """Una tessera in grande per i modelli ricchi: tinta e altezza in due immagini."""
    from PIL import Image
    c, h, forza, lustro = TESSERE[k](); h = (h - h.min()) / (h.max() - h.min() + 1e-9); Image.fromarray((np.clip(c, 0, 2) * 127.5).astype(np.uint8)[::-1]).save(os.path.join(cartella, f'{k}_tinta.png')); Image.fromarray((h * 65535).astype(np.uint16)[::-1]).save(os.path.join(cartella, f'{k}_altezza.png'))
if __name__ == '__main__':
    if sys.argv[1] == 'grande': os.makedirs(sys.argv[2], exist_ok=True); [grande(int(k), sys.argv[2]) for k in sys.argv[3:]]
    else: scrivi(sys.argv[1])
