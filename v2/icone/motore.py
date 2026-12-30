"""Motore delle icone: sagome frontali con volume, luce, ombra e materiali.

Ogni icona è una pila di strati disegnati in un quadrato di 100 unità (x a destra, y in basso).
Uno strato è una sagoma, un profilo (quanto sporge) e un materiale. Dal profilo si ricavano le
normali e quindi la luce, che arriva sempre da in alto a sinistra: tutte le icone sono illuminate
allo stesso modo. Non c'è prospettiva: tutto è visto di fronte.
"""
import math
import re
from contextlib import contextmanager

import numpy as np
import skia
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve

UNIT = 6.0  # punti per unità, prima della riduzione
MARGIN = 10  # unità attorno al quadrato, per contorni che sporgono
SIDE = int((100 + 2 * MARGIN) * UNIT)

INK = (0.13, 0.075, 0.05)
HALO = (1.0, 0.95, 0.82)
SUN = np.array([-0.46, -0.62, 0.64])
SUN = SUN / np.linalg.norm(SUN)
HALF = SUN + np.array([0, 0, 1.0])
HALF = HALF / np.linalg.norm(HALF)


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
        self.light = np.zeros((SIDE, SIDE, 3))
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

    # --- Profili ---

    def _height(self, m, kind, w, tall, x, y):
        inside = m > 0.5
        d = ndimage.distance_transform_edt(np.pad(inside, 1))[1:-1, 1:-1] / UNIT
        if callable(kind):
            return kind(x, y), d
        if kind == 'flat':
            return np.zeros_like(d), d
        if kind == 'bevel':
            h = np.minimum(d, w) * (tall if tall is not None else 1)
        elif kind == 'round':
            q = np.clip(d / w, 0, 1)
            h = np.sqrt(1 - (1 - q) ** 2) * w * (tall if tall is not None else 0.8)
        elif kind == 'puff':
            h = self._puff(inside) * (tall if tall is not None else 12)
        elif kind[0] == 'lathe':
            # Solido tornito attorno a un asse: larghezza misurata sulla sagoma, sezione per sezione.
            _, axis, at = kind
            s, c = (y, x - at) if axis == 'y' else (x, y - at)
            bins = np.round(s * 4).astype(int)
            low = bins.min()
            wide = np.zeros(bins.max() - low + 1)
            np.maximum.at(wide, bins[inside] - low, np.abs(c[inside]))
            wide = ndimage.gaussian_filter1d(wide, 1.2)
            r = wide[bins - low] + 0.4
            h = np.sqrt(np.maximum(r * r - c * c, 0)) * (tall if tall is not None else 0.9)
        else:
            raise ValueError(kind)
        return h, d

    @staticmethod
    def _puff(inside):
        """Gonfia la sagoma come un cuscino: altezza da 0 a 1."""
        k = 5
        small = ndimage.zoom(inside.astype(float), 1 / k, order=1) > 0.5
        idx = -np.ones(small.shape, int)
        n = int(small.sum())
        out = np.zeros(small.shape)
        if n:
            idx[small] = np.arange(n)
            ys, xs = np.nonzero(small)
            rows, cols = [], []
            for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                near = idx[np.clip(ys + dy, 0, small.shape[0] - 1), np.clip(xs + dx, 0, small.shape[1] - 1)]
                ok = near >= 0
                rows.append(np.arange(n)[ok])
                cols.append(near[ok])
            r, c = np.concatenate(rows), np.concatenate(cols)
            A = sparse.csc_matrix((np.concatenate([np.full(n, 4.0), -np.ones(len(r))]), (np.concatenate([np.arange(n), r]), np.concatenate([np.arange(n), c]))), (n, n))
            out[small] = spsolve(A, np.ones(n))
        out = np.maximum(ndimage.zoom(out, np.array(inside.shape) / np.array(out.shape), order=1), 0)
        out = np.sqrt(ndimage.gaussian_filter(out, k * 0.8) * inside)
        return out / (out.max() or 1)

    # --- Strati ---

    def add(self, m, mat, h='round', w=4.0, tall=None, line=1.3, shadow=0.55, drop=1.0, paint=(), carve=(), alpha=1.0, glow=0.0, soft=0.35, tint=None, lift=0.0):
        """Posa uno strato. `paint`: (sagoma, colore[, forza]) tinti sulla superficie.
        `carve`: (sagoma, profondità) incisi, o in rilievo se negativi. `glow`: luce propria."""
        if m.max() < 0.5:
            return m
        full, pad = m, int(9 * UNIT)
        ys, xs = np.nonzero(m > 0.02)
        win = np.s_[max(ys.min() - pad, 0):ys.max() + pad, max(xs.min() - pad, 0):xs.max() + pad]
        m, x, y = m[win], self.x[win], self.y[win]
        height, d = self._height(m, h, w, tall, x, y)
        c, bump, gloss, met = mat(x, y, d)
        for p in paint:
            c = mix(c, rgb(p[1]) * (0.88 + 0.24 * noise(x * 0.3, y * 0.3, 77, 2))[..., None], np.clip(p[0][win], 0, 1) * (p[2] if len(p) > 2 else 1))
        height = blur(height, soft) + bump
        for cut, deep in carve:
            soft_cut = blur(cut[win], 0.35)
            height = height - soft_cut * deep
            if deep > 0:
                c = c * (1 - 0.45 * np.clip(blur(cut[win], 0.2), 0, 1))[..., None]
        gy, gx = np.gradient(height * UNIT)
        slope = np.sqrt(gx * gx + gy * gy)
        cap = 2.4 / np.maximum(slope, 2.4)
        gx, gy = gx * cap, gy * cap
        nz = 1 / np.sqrt(1 + gx * gx + gy * gy)
        nx, ny = -gx * nz, -gy * nz
        lit = np.clip(nx * SUN[0] + ny * SUN[1] + nz * SUN[2], 0, 1)
        sky = 0.5 - 0.5 * ny
        diffuse = c * (lit[..., None] * np.array([1.12, 1.05, 0.93]) + sky[..., None] * np.array([0.34, 0.40, 0.50]) + 0.10)
        # Riflesso: cielo chiaro in alto, orizzonte scuro, terra calda in basso.
        ry, rx = 2 * nz * ny, 2 * nz * nx
        up = -ry * 0.85 - rx * 0.35
        env = 0.42 + 0.95 * smooth(0.02, 0.75, up) - 0.22 * np.exp(-((up + 0.2) / 0.24) ** 2) + 0.30 * smooth(-0.35, -0.95, up)
        shine = c * (env[..., None] * np.array([1.25, 1.2, 1.12]) + lit[..., None] * 0.35)
        met = np.asarray(met) * np.ones_like(lit)
        out = mix(diffuse, shine, met)
        spec = np.clip(nx * HALF[0] + ny * HALF[1] + nz * HALF[2], 0, 1)
        out = out + ((spec ** (8 + 110 * gloss)) * gloss * (0.55 + 0.6 * met))[..., None] * mix(np.ones(3), np.minimum(c * 1.6 + 0.3, 1), met)
        # Il bordo opposto alla luce prende un filo di riflesso freddo: stacca la forma anche in piccolo.
        rim = np.clip(-(nx * SUN[0] + ny * SUN[1]), 0, 1) ** 3 * (1 - nz)
        out = out + (rim * 0.22)[..., None] * np.array([0.55, 0.7, 1.0]) * (0.3 + c)
        if glow:
            out = mix(out, c * 1.5, glow)
        out = np.maximum(out, 0)

        if shadow and self.alpha.max() > 0:
            s = ndimage.shift(m, (1.5 * drop * UNIT, 0.9 * drop * UNIT), order=0)
            s = np.maximum(blur(s, 1.3 * drop), blur(m, 0.9) * 0.8) * shadow
            self.color[win] *= (1 - s)[..., None]
        if line:
            edge = self.grow(m, line)
            mean = (c * m[..., None]).sum((0, 1)) / m.sum()
            self._over(edge * alpha ** 0.5, rgb(INK) * 0.35 + mean * 0.05, win)
        self._over(m * alpha, out, win)
        return full

    def _over(self, a, c, win=np.s_[:, :]):
        under, below = self.color[win], self.alpha[win]
        c = np.broadcast_to(c, under.shape)
        total = a + below * (1 - a)
        self.color[win] = np.where(total[..., None] > 1e-6, (c * a[..., None] + under * (below * (1 - a))[..., None]) / np.maximum(total, 1e-6)[..., None], 0)
        self.alpha[win] = total

    def flat(self, m, color, alpha=1.0):
        """Colore piatto, senza volume né contorno."""
        self._over(np.clip(m, 0, 1) * alpha, rgb(color))

    def shade(self, m, force=0.5, color=(0, 0, 0)):
        """Scurisce (o tinge) ciò che c'è già, solo dentro la sagoma."""
        self.color = mix(self.color, rgb(color), np.clip(m, 0, 1) * force)

    def shine(self, m, force=0.6, color=(1, 1, 1), spread=0.0):
        """Luce che si somma, solo su ciò che è già disegnato."""
        if spread:
            m = blur(m, spread)
        self.light += (np.clip(m, 0, 1) * force)[..., None] * rgb(color)
        self.color = self.color + self.light
        self.light[:] = 0

    # --- Fine ---

    def finish(self, size, outline=1.9, halo=1.5, fit=True, inner=0.94):
        """Contorno scuro, filo chiaro attorno, poi centrata e ridotta a `size` punti."""
        solid = np.clip(self.alpha * 1.0, 0, 1)
        body_c, body_a = self.color, solid
        dark = self.grow(np.where(solid > 0.35, 1.0, solid), outline)
        light = self.grow(np.where(solid > 0.35, 1.0, solid), outline + halo)
        self.color, self.alpha = np.zeros_like(body_c), np.zeros_like(body_a)
        self._over(light * 0.85, rgb(HALO))
        self._over(dark, rgb(INK) * 0.4)
        self._over(body_a, body_c)
        ys, xs = np.nonzero(self.alpha > 0.02)
        cx, cy = (xs.min() + xs.max() + 1) / 2, (ys.min() + ys.max() + 1) / 2
        side = max(xs.max() - xs.min(), ys.max() - ys.min()) + 1
        scale = np.clip(size * inner / side, 0, size / (92 * UNIT) * 1.3) if fit else size / (100 * UNIT)
        if not fit:
            cx = cy = SIDE / 2
        pre = np.dstack([np.clip(self.color, 0, 1) * self.alpha[..., None], self.alpha]).astype(np.float32)
        # Riduzione con media d'area, in spazio lineare e con il colore già pesato: niente aloni scuri.
        out = _resample(pre, cx, cy, 1 / scale, size)
        a = np.clip(out[..., 3], 0, 1)
        c = np.clip(out[..., :3] / np.maximum(a, 1e-5)[..., None], 0, 1) ** (1 / 2.2)
        c = np.clip(c + (c - 0.5) * 0.05, 0, 1)
        return (np.dstack([c, a]) * 255 + 0.5).astype(np.uint8)


def _resample(img, cx, cy, step, size, taps=4):
    n = size * taps
    s = step / taps
    ys = cy + (np.arange(n) + 0.5 - n / 2) * s - 0.5
    xs = cx + (np.arange(n) + 0.5 - n / 2) * s - 0.5
    yy, xx = np.meshgrid(ys, xs, indexing='ij')
    out = np.dstack([ndimage.map_coordinates(img[..., i], [yy, xx], order=1, mode='constant') for i in range(4)])
    return out.reshape(size, taps, size, taps, 4).mean((1, 3))
