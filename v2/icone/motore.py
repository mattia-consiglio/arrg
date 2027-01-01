"""Sagome e materiali delle icone, visti di fronte. Come si disegnano sta in penna.py.

Ogni icona è una pila di strati in un quadrato di 100 unità (x a destra, y in basso).
Uno strato è una sagoma, un profilo e un materiale; del materiale la penna usa solo il colore.
"""
import math
import re
from contextlib import contextmanager

import numpy as np
import skia
from scipy import ndimage

UNIT = 6.0  # punti per unità, prima della riduzione
MARGIN = 10  # unità attorno al quadrato, per contorni che sporgono
SIDE = int((100 + 2 * MARGIN) * UNIT)


def rgb(c):
    """Colore da 0xrrggbb a lineare: luci e ombre si sommano giuste solo così."""
    if isinstance(c, (tuple, list, np.ndarray)):
        return np.array(c, float)
    return np.array([(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]) ** 2.2


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    if t.ndim == 2:
        t = t[..., None]
    return a * (1 - t) + b * t


def blur(a, units):
    return ndimage.gaussian_filter(a, units * UNIT, mode='nearest', truncate=3)


# --- Rumore ---

def _grid(seed):
    return np.random.default_rng(seed).random((64, 64))


def noise(x, y, seed=0, octaves=3):
    """Rumore morbido da 0 a 1; una casella per unità di x e y."""
    total, weight = 0, 0
    for o in range(octaves):
        g = _grid(seed + o * 17)
        k, w = 2 ** o, 0.5 ** o
        total = total + w * ndimage.map_coordinates(g, [(y * k + 7.3 * o) % 64, (x * k + 3.1 * o) % 64], order=1, mode='grid-wrap')
        weight += w
    v = total / weight
    return np.clip((v - 0.5) * 1.5 + 0.5, 0, 1)


# --- Materiali: danno colore, rilievo fine, lucentezza (0-1), metallo (0-1) ---

def wood(color=0x9a6233, angle=0, fine=1.0, seed=1, old=0.5):
    base = rgb(color)

    def make(x, y, d):
        a = math.radians(angle)
        u, v = x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a)
        warp = noise(u * 0.035, v * 0.09, seed, 2) * 9
        rings = 0.5 + 0.5 * np.sin((v * 0.9 * fine + warp) * 1.7)
        fibre = noise(u * 0.06, v * 1.3 * fine, seed + 5, 3)
        tone = 0.72 + 0.30 * rings * 0.6 + 0.42 * fibre
        stain = noise(u * 0.05, v * 0.07, seed + 9, 2)
        c = base * tone[..., None] * mix(1.0, np.array([0.72, 0.66, 0.6]), stain * old)
        return c, (rings * 0.10 + fibre * 0.22) , 0.22, 0
    return make


def metal(color, seed=2, worn=0.5, rust=0.0, gloss=0.75):
    base = rgb(color)

    def make(x, y, d):
        n = noise(x * 0.09, y * 0.09, seed, 4)
        fine = noise(x * 0.5, y * 0.5, seed + 3, 2)
        c = base * (0.86 + 0.24 * n)[..., None]
        edge = np.exp(-d / 1.3) * worn
        c = mix(c, np.minimum(base * 1.7 + 0.06, 1), edge * 0.6)
        m = np.ones_like(x)
        if rust:
            r = smooth(1 - rust, 1.15 - rust, n * 0.7 + fine * 0.3)
            c = mix(c, rgb(0x7a3a1a) * (0.7 + 0.6 * fine)[..., None], r * 0.85)
            m = 1 - r * 0.85
        return c, n * 0.16 + fine * 0.07, gloss, m
    return make


def brass(seed=2):
    return metal(0xd79a35, seed, 0.7)


def gold(seed=2):
    return metal(0xf7b92e, seed, 0.6, gloss=0.9)


def steel(seed=3, rust=0.0):
    return metal(0xaebac2, seed, 0.6, rust, 0.8)


def iron(seed=4, rust=0.2):
    return metal(0x59616a, seed, 0.9, rust, 0.6)


def cloth(color, seed=6, weave=0.8, folds=0.0, angle=0):
    base = rgb(color)

    def make(x, y, d):
        k = 2 * math.pi / 1.7
        w = np.sin(x * k) * np.sin(y * k)
        n = noise(x * 0.06, y * 0.06, seed, 3)
        a = math.radians(angle)
        f = noise((x * math.cos(a) + y * math.sin(a)) * 0.02, (y * math.cos(a) - x * math.sin(a)) * 0.13, seed + 4, 2)
        c = base * (0.86 + 0.22 * n + 0.05 * w * weave)[..., None]
        return c, w * 0.05 * weave + f * folds, 0.05, 0
    return make


def paper(color=0xf0d9a4, seed=8):
    base = rgb(color)

    def make(x, y, d):
        n = noise(x * 0.05, y * 0.05, seed, 4)
        f = noise(x * 0.7, y * 0.7, seed + 2, 2)
        c = base * (0.82 + 0.24 * n + 0.08 * f)[..., None]
        c = mix(c, rgb(0x9a6a34), np.exp(-d / 2.2) * 0.55 * (0.4 + n))
        return c, f * 0.06, 0.06, 0
    return make


def stone(color=0xb9ad98, seed=10, rough=1.0):
    base = rgb(color)

    def make(x, y, d):
        n = noise(x * 0.07, y * 0.07, seed, 4)
        f = noise(x * 0.45, y * 0.45, seed + 2, 3)
        c = base * (0.62 + 0.42 * n + 0.28 * f)[..., None]
        return c, (n * 1.1 + f * 0.5) * rough, 0.08, 0
    return make


def plain(color, gloss=0.3, seed=12, vary=0.12, bump=0.05, grain=0.25):
    base = rgb(color)

    def make(x, y, d):
        n = noise(x * grain * 0.3, y * grain * 0.3, seed, 4)
        c = base * (1 - vary / 2 + vary * n)[..., None]
        return c, n * bump, gloss, 0
    return make


def crumb(color, seed=14, bump=1.0, toast=0x8a4a18, amount=0.5):
    """Pane, gallette, carne: più scuro ai bordi, bucherellato."""
    base = rgb(color)

    def make(x, y, d):
        n = noise(x * 0.08, y * 0.08, seed, 3)
        f = noise(x * 0.5, y * 0.5, seed + 2, 3)
        c = base * (0.75 + 0.3 * n + 0.2 * f)[..., None]
        c = mix(c, rgb(toast), np.clip(np.exp(-d / 5) * amount + smooth(0.62, 0.9, n) * amount * 0.6, 0, 1))
        return c, (f * 0.35 + n * 0.5) * bump, 0.12, 0
    return make


def skin(color, spots=None, seed=16, scale=1.0, amount=0.5, gloss=0.35, bump=0.5, belly=None, belly_from=60, belly_to=80):
    """Pelle di mostro: macchie irregolari, ventre di un altro colore se serve."""
    base = rgb(color)

    def make(x, y, d):
        n = noise(x * 0.11 * scale, y * 0.11 * scale, seed, 3)
        f = noise(x * 0.5 * scale, y * 0.5 * scale, seed + 3, 3)
        c = base * (0.72 + 0.35 * n + 0.22 * f)[..., None]
        if spots is not None:
            c = mix(c, rgb(spots) * (0.8 + 0.4 * f)[..., None], smooth(0.56, 0.68, n * 0.75 + f * 0.25) * amount)
        if belly is not None:
            c = mix(c, rgb(belly) * (0.85 + 0.3 * f)[..., None], smooth(belly_from, belly_to, y + (n - 0.5) * 8))
        return c, (f * 0.6 + n * 0.4) * bump, gloss, 0
    return make


# --- Percorsi SVG ---

def svg(d):
    """Legge un percorso SVG: M L H V C S Q A Z, maiuscoli o minuscoli."""
    p = skia.Path()
    parts = re.findall(r'[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)', d)
    i, x, y, sx, sy, last, op = 0, 0.0, 0.0, 0.0, 0.0, None, None
    ctrl = (0.0, 0.0)

    def take(n):
        nonlocal i
        v = [float(t) for t in parts[i:i + n]]
        i += n
        return v

    while i < len(parts):
        if parts[i].isalpha():
            op = parts[i]
            i += 1
        up, rel = op.upper(), op.islower()
        ox, oy = (x, y) if rel else (0.0, 0.0)
        if up == 'M':
            a = take(2)
            x, y = a[0] + ox, a[1] + oy
            sx, sy = x, y
            p.moveTo(x, y)
            op = 'l' if rel else 'L'
        elif up == 'L':
            a = take(2)
            x, y = a[0] + ox, a[1] + oy
            p.lineTo(x, y)
        elif up == 'H':
            x = take(1)[0] + ox
            p.lineTo(x, y)
        elif up == 'V':
            y = take(1)[0] + oy
            p.lineTo(x, y)
        elif up in 'CS':
            if up == 'C':
                a = take(6)
                c1 = (a[0] + ox, a[1] + oy)
                a = a[2:]
            else:
                a = take(4)
                c1 = (2 * x - ctrl[0], 2 * y - ctrl[1]) if last in ('C', 'S') else (x, y)
            ctrl = (a[0] + ox, a[1] + oy)
            x, y = a[2] + ox, a[3] + oy
            p.cubicTo(*c1, *ctrl, x, y)
        elif up == 'Q':
            a = take(4)
            x, y = a[2] + ox, a[3] + oy
            p.quadTo(a[0] + ox, a[1] + oy, x, y)
        elif up == 'A':
            a = take(7)
            x, y = a[5] + ox, a[6] + oy
            p.arcTo(a[0], a[1], a[2], skia.Path.ArcSize.kLarge_ArcSize if a[3] else skia.Path.ArcSize.kSmall_ArcSize, skia.PathDirection.kCW if a[4] else skia.PathDirection.kCCW, x, y)
        elif up == 'Z':
            p.close()
            x, y = sx, sy
        else:
            raise ValueError(f'comando {op} non previsto in {d}')
        last = up
    return p


# --- Tela ---

class Icon:
    def __init__(self, seed=0):
        self.color = np.zeros((SIDE, SIDE, 3))
        self.alpha = np.zeros((SIDE, SIDE))
        self.matrix = skia.Matrix.Translate(MARGIN * UNIT, MARGIN * UNIT).preConcat(skia.Matrix.Scale(UNIT, UNIT))
        self.angle = 0.0
        self._local()

    def _local(self):
        inv = skia.Matrix()
        assert self.matrix.invert(inv)
        px, py = np.meshgrid(np.arange(SIDE) + 0.5, np.arange(SIDE) + 0.5)
        self.x = inv.getScaleX() * px + inv.getSkewX() * py + inv.getTranslateX()
        self.y = inv.getSkewY() * px + inv.getScaleY() * py + inv.getTranslateY()

    @contextmanager
    def at(self, dx=0, dy=0, rot=0, scale=1, about=(50, 50), flip=False):
        """Sposta, gira e ingrandisce tutto ciò che si disegna dentro, attorno ad `about`."""
        saved = self.matrix, self.x, self.y
        m = skia.Matrix.Concat(self.matrix, skia.Matrix())
        m.preConcat(skia.Matrix.Translate(about[0] + dx, about[1] + dy))
        m.preConcat(skia.Matrix.RotateDeg(rot))
        m.preConcat(skia.Matrix.Scale(-scale if flip else scale, scale))
        m.preConcat(skia.Matrix.Translate(-about[0], -about[1]))
        self.matrix = m
        self._local()
        yield
        self.matrix, self.x, self.y = saved

    # --- Sagome: matrici da 0 a 1 ---

    def _raster(self, path, stroke=None, cap='round'):
        img = np.zeros((SIDE, SIDE, 4), np.uint8)
        canvas = skia.Canvas(img)
        canvas.setMatrix(self.matrix)
        paint = skia.Paint(AntiAlias=True, Color=skia.ColorWHITE)
        if stroke:
            paint.setStyle(skia.Paint.kStroke_Style)
            paint.setStrokeWidth(stroke)
            paint.setStrokeCap({'round': skia.Paint.kRound_Cap, 'butt': skia.Paint.kButt_Cap, 'square': skia.Paint.kSquare_Cap}[cap])
            paint.setStrokeJoin(skia.Paint.kRound_Join if cap == 'round' else skia.Paint.kMiter_Join)
        canvas.drawPath(path, paint)
        return img[..., 3] / 255.0

    def path(self, d, stroke=None, cap='round', evenodd=False):
        p = svg(d)
        if evenodd:
            p.setFillType(skia.PathFillType.kEvenOdd)
        return self._raster(p, stroke, cap)

    def circle(self, cx, cy, r, ry=None):
        p = skia.Path()
        ry = ry or r
        p.addOval(skia.Rect.MakeLTRB(cx - r, cy - ry, cx + r, cy + ry))
        return self._raster(p)

    def rect(self, x, y, w, h, r=0):
        p = skia.Path()
        p.addRoundRect(skia.Rect.MakeXYWH(x, y, w, h), r, r)
        return self._raster(p)

    def poly(self, *pts, r=0):
        p = skia.Path()
        p.addPoly([skia.Point(*q) for q in pts], True)
        m = self._raster(p)
        return self.rounded(m, r) if r else m

    def line(self, w, *pts, cap='round'):
        return self.path('M' + 'L'.join(f'{x} {y}' for x, y in pts), w, cap)

    def ring(self, cx, cy, r, w):
        p = skia.Path()
        p.addOval(skia.Rect.MakeLTRB(cx - r, cy - r, cx + r, cy + r))
        return self._raster(p, w)

    def taper(self, pts, widths, steps=220):
        """Un nastro curvo che cambia larghezza: tentacoli, corna, funi. Curva di Catmull-Rom tra i punti."""
        P = np.array(pts, float)
        Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
        p = skia.Path()
        W = np.interp(np.linspace(0, 1, steps + 1), np.linspace(0, 1, len(widths)), widths)
        n = len(P) - 1
        for i in range(steps + 1):
            s = min(i / steps * n, n - 1e-6)
            k, t = int(s), s - int(s)
            a, b, c, d = Q[k:k + 4]
            q = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
            p.addCircle(float(q[0]), float(q[1]), float(max(W[i], 0.05) / 2))
        # Cerchi fitti: con pochi passi si vedrebbero le gobbe.
        p.setFillType(skia.PathFillType.kWinding)
        return self._raster(p)

    @staticmethod
    def rounded(m, r):
        """Smussa gli angoli, vivi e rientranti."""
        s = blur(m, r)
        return np.clip((s - 0.5) * UNIT * r * 1.6 + 0.5, 0, 1)

    @staticmethod
    def grow(m, units):
        if units >= 0:
            dist = ndimage.distance_transform_edt(m < 0.5) / UNIT
            return np.maximum(m, np.clip((units - dist) * UNIT + 0.5, 0, 1))
        dist = ndimage.distance_transform_edt(m > 0.5) / UNIT
        return np.clip((dist + units) * UNIT + 0.5, 0, 1)

    def _over(self, a, c, win=np.s_[:, :]):
        under, below = self.color[win], self.alpha[win]
        c = np.broadcast_to(c, under.shape)
        total = a + below * (1 - a)
        self.color[win] = np.where(total[..., None] > 1e-6, (c * a[..., None] + under * (below * (1 - a))[..., None]) / np.maximum(total, 1e-6)[..., None], 0)
        self.alpha[win] = total

    def flat(self, m, color, alpha=1.0):
        """Colore piatto, senza volume né contorno."""
        self._over(np.clip(m, 0, 1) * alpha, rgb(color))


def _resample(img, cx, cy, step, size, taps=4):
    n = size * taps
    s = step / taps
    ys = cy + (np.arange(n) + 0.5 - n / 2) * s - 0.5
    xs = cx + (np.arange(n) + 0.5 - n / 2) * s - 0.5
    yy, xx = np.meshgrid(ys, xs, indexing='ij')
    out = np.dstack([ndimage.map_coordinates(img[..., i], [yy, xx], order=1, mode='constant') for i in range(4)])
    return out.reshape(size, taps, size, taps, 4).mean((1, 3))
