"""Le icone del menu in basso, disegnate a mano come su una vecchia mappa.

Qui non c'è rilievo né luce: una penna di spessore irregolare sopra macchie di acquerello
un po' fuori registro, con qualche tratteggio. Le misure vanno da 0 a 100, come in disegni.py.
"""
import math

import numpy as np
import skia
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

from motore import svg

S = 640
K = S / 100
INK = '#301a10'
PAPER = '#fff6e2'
RED, DARK_RED, BLUE, GREEN = '#c93426', '#c4241a', '#3b82a8', '#579440'
WOOD, OCHRE, ROPE, WATER = '#a35a24', '#e6991f', '#eeb04a', '#2477a8'


def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def paint(c):
    return skia.Paint(AntiAlias=True, Color=skia.Color(*rgb(c)))


def shape(d):
    return svg(d) if isinstance(d, str) else d


def circle(x, y, r):
    p = skia.Path()
    p.addCircle(x, y, r)
    return p


def rounded(x, y, w, h, r):
    p = skia.Path()
    p.addRoundRect(skia.Rect.MakeXYWH(x, y, w, h), r, r)
    return p


def union(first, *others):
    out = shape(first)
    for d in others:
        out = skia.Op(out, shape(d), skia.PathOp.kUnion_PathOp)
    return out


def minus(a, b):
    return skia.Op(a, b, skia.PathOp.kDifference_PathOp)


def moved(d, x, y, k):
    m = skia.Matrix()
    m.setScale(k, k)
    m.postTranslate(x, y)
    out = skia.Path()
    shape(d).transform(m, out)
    return out


def polygon(points):
    return 'M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in points) + 'Z'


def contours(path):
    m = skia.PathMeasure(path, False)
    while True:
        if m.getLength() > 0:
            yield m
        if not m.nextContour():
            return


class Wobble:
    """Rumore morbido lungo il tratto: la mano che non va mai del tutto dritta."""

    def __init__(self, rng, step):
        self.v = rng.uniform(-1, 1, 400)
        self.step = step

    def __call__(self, t):
        t /= self.step
        i = int(t)
        f = t - i
        f = f * f * (3 - 2 * f)
        return self.v[i % 400] * (1 - f) + self.v[(i + 1) % 400] * f


class Sheet:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.surface = skia.Surface(S, S)
        self.c = self.surface.getCanvas()
        self.c.clear(0)
        self.c.scale(K, K)
        self.c.translate(3, 3)
        self.c.scale(0.94, 0.94)

    def line(self, d, width=4.6, wobble=0.65, taper=True, color=INK):
        """Un tratto di penna: preme di più in basso a destra e si assottiglia alle punte."""
        width *= 0.75
        pen = paint(color)
        for m in contours(shape(d)):
            length, closed = m.getLength(), m.isClosed()
            nx, ny, nw = Wobble(self.rng, 9), Wobble(self.rng, 9), Wobble(self.rng, 14)
            t = 0
            while t <= length:
                pos, tan = m.getPosTan(t)
                press = 1 + 0.34 * nw(t)
                if closed:
                    press += 0.30 * max(-1, min(1, -0.6 * (tan.fY + tan.fX)))
                end = 1 if closed or not taper else min(1, 0.35 + t / 6, 0.35 + (length - t) / 6)
                still = min(1, t / 5, (length - t) / 5) if closed else 1
                self.c.drawCircle(pos.fX + wobble * nx(t) * still, pos.fY + wobble * ny(t) * still,
                                  max(0.5, width * press * end / 2), pen)
                t += 0.35

    def paper(self, d, color=PAPER):
        self.c.drawPath(shape(d), paint(color))

    def wash(self, d, color):
        """Una macchia di acquerello: esce un po' dalle righe ed è più carica sul bordo."""
        mask = skia.Surface(S, S)
        c = mask.getCanvas()
        c.clear(0)
        c.scale(K, K)
        c.translate(0.9, 0.9)
        c.drawPath(shape(d), paint('#ffffff'))
        m = mask.toarray()[..., 3] / 255
        n = gaussian_filter(self.rng.normal(size=(S, S)), 22)
        n /= abs(n).max()
        soft = gaussian_filter(m, 9)
        m = ((gaussian_filter(m + n * 0.25 * (soft * 4 * (1 - soft)), 2.2) - 0.42) * 6).clip(0, 1)
        edge = (1 - gaussian_filter(m, 13)) * m
        pale = sum(rgb(color)) > 560
        tone = 1 - (0.16 if pale else 0.30) * edge - (0.04 if pale else 0.20) * n
        img = np.zeros((S, S, 4), np.uint8)
        img[..., :3] = (np.array(rgb(color)) * tone[..., None]).clip(0, 255)
        img[..., 3] = (m * (1 + 0.16 * n + 0.3 * edge)).clip(0, 1) * 255
        self.c.save()
        self.c.resetMatrix()
        self.c.drawImage(skia.Image.fromarray(img, colorType=skia.kRGBA_8888_ColorType), 0, 0)
        self.c.restore()

    def hatch(self, inside, where, angle=45, gap=4.2):
        self.c.save()
        self.c.clipPath(shape(inside), True)
        self.c.clipPath(shape(where), True)
        a = math.radians(angle)
        ux, uy = math.cos(a), math.sin(a)
        for i in range(-40, 40):
            x, y = 50 - uy * i * gap * 1.75, 50 + ux * i * gap * 1.75
            self.line(f'M{x - ux * 80} {y - uy * 80}L{x + ux * 80} {y + uy * 80}', 2.5, 0.3, False)
        self.c.restore()

    def dashes(self, d, color, width, on, off):
        for m in contours(shape(d)):
            t, length = 0, m.getLength()
            while t < length:
                q = skia.Path()
                m.getSegment(t, min(length, t + on), q, True)
                self.line(q, width, 0.2, False, color)
                t += on + off

    def thing(self, d, color, width=4.6, hatch=None, angle=45, gap=4.2):
        self.paper(d)
        self.wash(d, color)
        if hatch:
            self.hatch(d, hatch, angle, gap)
        self.line(d, width)

    def finish(self, size, gray=False):
        # skia dà i colori già moltiplicati per la trasparenza: si rimpicciolisce così, poi si dividono.
        a = self.surface.toarray(colorType=skia.kRGBA_8888_ColorType, alphaType=skia.kPremul_AlphaType)
        a = np.asarray(Image.fromarray(a, 'RGBa').resize((size, size), Image.LANCZOS).convert('RGBA')).copy()
        if gray:
            a[..., :3] = (a[..., :3] @ np.array([0.2126, 0.7152, 0.0722]))[..., None].round()
            a[..., 3] = (a[..., 3] * 0.5).round()
        return a


def chart(s):
    d = 'M5 25L35 14L65 25L95 14L95 77L65 88L35 77L5 88Z'
    s.paper(d, '#fff3d6')
    s.wash(d, '#fae3ae')
    s.wash('M35 14L65 25L65 88L35 77Z', '#e0a345')
    island = 'M10 53C12 46 19 47 22 44C28 41 34 44 39 43C46 42 55 45 54 52C53 58 46 57 42 60C36 65 28 61 23 62C15 63 9 59 10 53Z'
    s.paper(island, '#f2cf86')
    s.wash(island, GREEN)
    s.line(island, 3.6)
    for peak in ('M17 51L28 29L39 52', 'M31 51L41 35L49 51'):
        s.paper(peak + 'Z', '#b07a4a')
        s.line(peak, 3.4)
    s.dashes('M44 68C54 74 62 70 66 60C68 54 71 50 75 47', DARK_RED, 6.5, 5.2, 4.2)
    s.line('M71 31L87 47', 9.5, 0.3, True, DARK_RED)
    s.line('M88 30L70 48', 9.5, 0.3, True, DARK_RED)
    s.line(d, 5)
    s.line('M35 14L35 77', 3.2)
    s.line('M65 25L65 88', 3.2)


def ship(s):
    s.line('M33 66L33 10')
    s.line('M62 66L62 15')
    s.line('M84 62L98 47')
    s.thing('M34 5C41 2 46 9 54 6L51 12L54 17C46 19 41 13 34 16Z', DARK_RED, 3.2)
    for x0, x1, y0, y1 in ((15, 43, 31, 57), (54, 77, 25, 57)):
        h, b = y1 - y0, 9
        d = f'M{x0} {y0}L{x1} {y0}C{x1 + b} {y0 + h * .35} {x1 + b} {y0 + h * .7} {x1 + 1} {y1}L{x0 - 1} {y1}C{x0 + b * .7} {y0 + h * .7} {x0 + b * .7} {y0 + h * .35} {x0} {y0}Z'
        s.paper(d, '#fff3d6')
        w = (x1 - x0) / 5
        s.c.save()
        s.c.clipPath(shape(d), True)
        for i in (1, 3):
            a = x0 + w * i
            s.wash(f'M{a} {y0}L{a + w} {y0}C{a + w + b} {y0 + h * .35} {a + w + b} {y0 + h * .7} {a + w + .5} {y1}L{a - .5} {y1}C{a + b} {y0 + h * .7} {a + b} {y0 + h * .35} {a} {y0}Z', RED)
        s.c.restore()
        s.line(d, 3.8)
    hull = 'M5 51L24 54L27 64L70 64L92 57C90 73 83 84 73 87L25 87C13 84 7 70 5 51Z'
    s.thing(hull, WOOD, 4.6, 'M0 76L100 76L100 100L0 100Z', 20, 4)
    s.c.save()
    s.c.clipPath(shape(hull), True)
    s.line('M10 72L90 70', 3, 0.3, False, '#4a2c1a')
    s.c.restore()
    s.line(hull, 4.8)
    for x in (34, 49, 64):
        s.paper(rounded(x, 74, 6.5, 6.5, 1), INK)
    s.line('M2 92C8 86 14 86 20 92C26 97 32 97 38 92C44 87 50 87 56 92C62 97 68 97 74 92C80 87 88 87 97 92', 5, 0.3, True, WATER)


def pin(s, x, y, r, color):
    cy = y - r * 2.05
    d = f'M{x} {y}C{x - r * .35} {y - r * .8} {x - r} {y - r * 1.25} {x - r} {cy}A{r} {r} 0 0 1 {x + r} {cy}C{x + r} {y - r * 1.25} {x + r * .35} {y - r * .8} {x} {y}Z'
    side = f'M{x + r * .45} {cy - r * 2}L{x + r * 2} {cy - r * 2}L{x + r * 2} {y + 5}L{x - r * .1} {y + 5}C{x + r * .5} {y - r} {x + r * .75} {cy} {x + r * .45} {cy - r * 2}Z'
    s.thing(d, color, 4.6, side, 60, 3.6)
    hole = circle(x, cy, r * 0.4)
    s.paper(hole)
    s.line(hole, 3.4)


def routes(s):
    s.dashes('M25 89C38 99 50 92 50 81C50 70 62 66 71 64', INK, 7, 5.6, 4.6)
    pin(s, 72, 62, 18.5, RED)
    pin(s, 24, 88, 16, '#2c78b0')


def port(s):
    stock = rounded(25, 27, 50, 9.5, 4)
    body = union('M44.5 22L55.5 22L56.5 86L43.5 86Z',
                 'M50 96C29 95 14 82 12 65L4 67L13 45L28 62L21.5 63C25 74 34 81 45 83L55 83C66 81 75 74 78.5 63L72 62L87 45L96 67L88 65C86 82 71 95 50 96Z')
    s.thing(minus(circle(50, 13, 10.5), circle(50, 13, 4.8)), BLUE, 3.8)
    s.thing(body, BLUE, 4.6, 'M50 20L60 20L60 86C76 84 84 70 86 40L100 40L100 100L40 100C60 92 52 80 50 20Z', 45, 4)
    s.thing(stock, BLUE, 4, 'M20 32L80 32L80 40L20 40Z')
    rope = 'M57 11C72 6 82 16 74 27C67 37 40 42 41 51C42 59 63 56 62 66C61 73 50 74 40 72'
    s.line(rope, 15.5, 0.2, False)
    s.line(rope, 8.6, 0.2, False, ROPE)


def research(s):
    branches = ['M50 92L50 30', 'M50 82C36 80 22 76 19 62', 'M50 82C64 80 78 76 81 62',
                'M50 60C40 58 27 52 24 36', 'M50 60C60 58 73 52 76 36']
    for b in branches:
        s.line(b, 16, 0.2, False)
    s.line('M30 95C40 91 60 91 70 95', 6)
    for b in branches:
        s.line(b, 10, 0.2, False, WOOD)
    for x, y, r in ((18, 62, 12.76), (82, 62, 12.76), (22, 33, 13.92), (78, 33, 13.92)):
        turns = [k * math.pi * 2 / 5 - 1.57 for k in range(5)]
        s.thing(union(*[circle(x + r * .52 * math.cos(a), y + r * .52 * math.sin(a), r * .58) for a in turns],
                      circle(x, y, r * .6)), GREEN, 4)
    s.thing(circle(50, 19, 16.5), '#f6bb32')
    star = polygon([(50 + r * math.sin(k * math.pi / 5), 19 - r * math.cos(k * math.pi / 5))
                    for k in range(10) for r in [(10, 4.4)[k % 2]]])
    s.paper(star)
    s.line(star, 2.4, 0.1)


def settings(s):
    teeth = [(50 + r * math.cos(k * math.pi / 4 - math.pi / 2 + a), 50 + r * math.sin(k * math.pi / 4 - math.pi / 2 + a))
             for k in range(8) for a, r in ((-.25, 33), (-.17, 46), (.17, 46), (.25, 33))]
    gear = minus(union(polygon(teeth), circle(50, 50, 34)), circle(50, 50, 13))
    s.thing(gear, OCHRE, 4.6, 'M72 50A22 22 0 0 1 50 72L50 84A34 34 0 0 0 84 50Z', 45, 3)
    s.line(circle(50, 50, 23), 2.6)


def center(s):
    """Torna alla nave: la nave tra quattro angoli di inquadratura."""
    for turn in range(4):
        corner = [(4, 4), (29, 4), (29, 12), (12, 12), (12, 29), (4, 29)]
        for _ in range(turn):
            corner = [(100 - y, x) for x, y in corner]
        d = polygon(corner)
        s.paper(d)
        s.wash(d, RED)
        s.line(d, 4)
    at = (17.5, 15, 0.65)
    s.line(moved('M50 68L50 4', *at), 4)
    main = moved('M55 12C84 22 93 42 90 60L55 60Z', *at)
    jib = moved('M45 18C26 30 13 44 9 60L45 60Z', *at)
    s.paper(main)
    s.c.save()
    s.c.clipPath(main, True)
    s.wash(moved('M55 28L92 28L92 44L55 44Z', *at), RED)
    s.c.restore()
    s.line(main, 3.6)
    s.thing(jib, RED, 3.6)
    s.thing(moved('M2 69L98 69C95 86 86 96 75 97L25 97C14 95 5 86 2 69Z', *at), WOOD, 4.2)


def lock(s):
    """Il lucchetto dell'etichetta «Liv 3»: una tinta sola, chiara, per uno sfondo scuro."""
    s.line('M29 48L29 32C29 4 71 4 71 32L71 48', 17, 0.3, False, PAPER)
    s.paper(minus(rounded(14, 44, 72, 50, 9), union(circle(50, 64, 7), rounded(46.5, 64, 7, 17, 3))))


# nome: disegno, seme della mano, grigia, a che cosa serve
MENU = {
    'menu_map': (chart, 9, False, 'Menu: mappa'),
    'menu_ship': (ship, 16, False, 'Menu: nave'),
    'menu_route': (routes, 23, False, 'Menu: rotte'),
    'menu_port': (port, 30, False, 'Menu: porto'),
    'menu_research': (research, 37, False, 'Menu: albero delle abilità'),
    'menu_settings': (settings, 44, False, 'Menu: impostazioni'),
    'menu_center': (center, 51, False, 'Torna alla nave'),
    'menu_research_off': (research, 37, True, 'Menu: albero delle abilità, non ancora sbloccato'),
    'menu_lock': (lock, 58, False, "Lucchetto per l'etichetta del livello"),
}


def draw_menu(name, size, rim=False):
    """`rim`: un filo chiaro attorno, per le stesse icone usate fuori dalla barra, anche sul blu e sul rosso."""
    draw, seed, gray, _ = MENU[name]
    s = Sheet(seed)
    draw(s)
    if not rim:
        return s.finish(size, gray)
    big = s.finish(S).astype(float)
    a = big[..., 3:] / 255
    reach = distance_transform_edt(a[..., 0] < 0.5) / K
    halo = np.clip((1.1 - reach) * K + 0.5, 0, 1)[..., None] * 0.9
    total = a + halo * (1 - a)
    flat = big[..., :3] * a + np.array(rgb('#f6e8c6')) * halo * (1 - a)
    flat = np.dstack([flat, total * 255]).round().astype(np.uint8)
    return np.asarray(Image.fromarray(flat, 'RGBa').resize((size, size), Image.LANCZOS).convert('RGBA')).copy()
