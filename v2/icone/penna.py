"""La mano che disegna: le stesse sagome di motore.py, a penna e acquerello come su una vecchia mappa.

Ogni strato diventa una macchia di colore un po' fuori registro con un contorno di penna sopra.
Niente luce né rilievo: il volume è solo qualche tratteggio in basso a destra.
"""
import colorsys

import numpy as np
from scipy import ndimage

from motore import SIDE, UNIT, Icon, _resample, blur, mix, rgb

PEN = rgb(0x301a10)
PAPER = rgb(0xfff6e2)
RIM = rgb(0xf6e8c6)


def field(seed, units):
    """Rumore morbido tra -1 e 1, con macchie larghe circa `units`."""
    small = np.random.default_rng(seed).normal(size=(int(SIDE / UNIT / units) + 4,) * 2)
    big = ndimage.zoom(small, units * UNIT, order=3)[:SIDE, :SIDE]
    return np.clip(big / 1.6, -1, 1)


def signed(m):
    """Distanza dal bordo in unità: positiva dentro, negativa fuori."""
    inside = m > 0.5
    if not inside.any():
        return np.full(m.shape, -99.0)
    return (ndimage.distance_transform_edt(inside) - ndimage.distance_transform_edt(~inside)) / UNIT


def pigment(c):
    """Il colore pieno di un acquerello: più carico di quello del materiale, mai grigio."""
    h, s, v = colorsys.rgb_to_hsv(*(np.clip(c, 0, 1) ** (1 / 2.2)))
    if v < 0.2:  # buio: aperture, bocche
        return np.array(c) * 0.5 + PEN * 0.5
    if s < 0.22 and v < 0.85:  # ferro e pietra scura: grigio azzurro, come l'inchiostro annacquato
        cold = h > 0.4
        h, s, v = (0.56, 0.14 if v > 0.6 else 0.24, max(v * 1.12, 0.42)) if cold else (h, s + 0.05, max(v * 1.1, 0.4))
    else:
        s, v = min(s * 1.1, 0.8), min(max(v * 1.1, 0.34), 0.96)
        if s > 0.6 and (h < 0.05 or h > 0.5):  # rossi e azzurri: più terrosi, come nel menu
            v = min(v, 0.80)
    return np.array(colorsys.hsv_to_rgb(h, s, v)) ** 2.2


class Pen(Icon):
    def __init__(self, seed=0):
        super().__init__()
        self.seed = seed
        self.body = np.zeros((SIDE, SIDE))
        self.grain = field(seed + 1, 13)
        self.press = field(seed + 2, 8)
        self.edge = field(seed + 3, 9)

    def add(self, m, mat, h='round', w=4.0, tall=None, line=1.3, shadow=0.55, drop=1.0, paint=(), carve=(), alpha=1.0, glow=0.0, soft=0.35, tint=None, lift=0.0, hatch=True):
        if m.max() < 0.5:
            return m
        full = m
        ys, xs = np.nonzero(m > 0.02)
        pad = int(5 * UNIT)
        win = np.s_[max(ys.min() - pad, 0):min(ys.max() + pad, SIDE), max(xs.min() - pad, 0):min(xs.max() + pad, SIDE)]
        m = m[win]
        d = signed(m)
        deep = d.max()
        # Macchia: fuori registro in basso a destra, ma poco se il pezzo è piccolo.
        off = min(2.3, deep * 0.15) if line else 0
        spill = ndimage.shift(d, (off * UNIT, off * UNIT), order=1, mode='nearest') + self.edge[win] * min(0.9, deep * 0.06)
        stain = np.clip(spill * UNIT + 0.5, 0, 1)
        # Fuori dalle righe si vede solo sul foglio vuoto: mai sopra gli altri pezzi.
        stain = np.where(d < 0, stain * (1 - self.alpha[win]), stain)
        color = self._color(m, mat, self.x[win], self.y[win])
        for p in paint:
            color = mix(color, pigment(rgb(p[1])), np.clip(p[0][win], 0, 1) * (p[2] if len(p) > 2 else 1))
        rich = 1 - 0.15 * self.grain[win] - 0.24 * np.exp(-np.maximum(d, 0) / 2.2) * min(1, deep / 8)
        if glow:
            rich = 1 + 0.25 * glow - 0.08 * self.grain[win]
        color = np.clip(color * rich[..., None], 0, 1)
        if line or self.body[win].max() > 0:
            self.body[win] = np.maximum(self.body[win], m)
        self._over(m, PAPER, win)
        self._over(stain, color, win)
        if hatch and line and deep > 7:
            self._hatch(d, deep, color, win)
        for cut, depth in carve:
            self._cut(cut[win] * np.clip(d * UNIT + 0.5, 0, 1), depth, win)
        if line:
            small = np.hypot(self.matrix.getScaleX(), self.matrix.getSkewY()) / UNIT
            self._stroke(d, (0.9 + line * 1.15) * np.clip(small, 0.35, 1) ** 0.6, win)
        return full

    def _color(self, m, mat, x, y):
        c, *_ = mat(x, y, np.full_like(x, 30.0))
        m3 = m[..., None]
        mean = (c * m3).sum((0, 1)) / m.sum()
        low = np.dstack([blur(c[..., k] * m, 1.6) for k in range(3)]) / np.maximum(blur(m, 1.6), 0.02)[..., None]
        spread = np.abs(low - mean)[m > 0.5].mean() / max(mean.mean(), 0.05)
        full = pigment(mean)
        if spread < 0.16:  # una tinta sola
            return np.broadcast_to(full, c.shape)
        return np.clip(low * (full / np.maximum(mean, 0.01)), 0, 1)

    def _stroke(self, d, width, win=np.s_[:, :]):
        gy, gx = np.gradient(ndimage.gaussian_filter(d, 3))
        n = np.maximum(np.hypot(gx, gy), 1e-6)
        heavy = -(gx + gy) / n * 0.7  # 1 in basso a destra, -1 in alto a sinistra
        w = width * (1 + 0.22 * heavy + 0.30 * self.press[win])
        self._over(np.clip((w / 2 - np.abs(d)) * UNIT + 0.5, 0, 1), PEN, win)

    def _hatch(self, d, deep, color, win):
        """Tratti obliqui lungo il bordo in basso a destra."""
        reach = min(6.5, deep * 0.42)
        back = ndimage.shift(d, (-reach * UNIT, -reach * UNIT), order=1, mode='nearest')
        zone = (d > 0) & (back < self.press[win] * 1.6 + 0.4)
        yy, xx = np.mgrid[win[0], win[1]] / UNIT
        s = (xx - yy + self.edge[win] * 1.1) % 8.4
        lines = np.clip((0.95 + 0.3 * self.press[win] - np.abs(s - 4.2)) * UNIT + 0.5, 0, 1)
        self._over(lines * np.clip(blur(zone.astype(float), 0.15), 0, 1) * 0.92, PEN * 0.75 + color * 0.15, win)

    def _cut(self, cut, depth, win):
        d = signed(cut)
        if d.max() > 1.3:
            self._stroke(d, 1.7, win)
        elif depth > 0:
            self._over(np.clip(self.grow(cut, 0.25), 0, 1) * 0.85, PEN, win)

    def shade(self, m, force=0.5, color=(0, 0, 0)):
        if force < 0.6:
            force *= 0.55
        ink = np.array(color, float) if isinstance(color, tuple) else rgb(color)
        self.color = mix(self.color, ink * 0.8 + PEN * 0.2, np.clip(m, 0, 1) * force)

    def shine(self, m, force=0.6, color=(1, 1, 1), spread=0.0):
        """La luce è carta lasciata bianca."""
        d = signed(m)
        if d.max() < 0.3 or spread >= 4:
            return
        c = PAPER if isinstance(color, tuple) else rgb(color) * 0.5 + PAPER * 0.5
        self.color = mix(self.color, c, np.clip((d - 0.4 + self.edge * 0.5) * UNIT + 0.5, 0, 1) * min(1, force + 0.3))

    def finish(self, size, inner=0.975):
        solid = np.where(self.body > 0.5, 1.0, 0.0)
        self._stroke(signed(solid) + 0.9, 3.9)  # più fuori che dentro: le parti sottili tengono il colore
        body_c, body_a = self.color, np.clip(self.alpha, 0, 1)
        rim = self.grow(body_a, 1.0)
        self.color, self.alpha = np.zeros_like(body_c), np.zeros_like(body_a)
        self._over(rim * 0.9, RIM)
        self._over(body_a, body_c)
        pre = np.dstack([np.clip(self.color, 0, 1) * self.alpha[..., None], self.alpha])
        # La mano non va mai dritta: tutto il foglio ondeggia un poco, insieme.
        yy, xx = np.mgrid[0:SIDE, 0:SIDE].astype(float)
        yy += field(self.seed + 4, 15) * 0.75 * UNIT + field(self.seed + 6, 6) * 0.22 * UNIT
        xx += field(self.seed + 5, 15) * 0.75 * UNIT + field(self.seed + 7, 6) * 0.22 * UNIT
        pre = np.dstack([ndimage.map_coordinates(pre[..., k], [yy, xx], order=1) for k in range(4)]).astype(np.float32)
        ys, xs = np.nonzero(pre[..., 3] > 0.02)
        cx, cy = (xs.min() + xs.max() + 1) / 2, (ys.min() + ys.max() + 1) / 2
        side = max(xs.max() - xs.min(), ys.max() - ys.min()) + 1
        scale = min(size * inner / side, size / (92 * UNIT) * 1.3)
        out = _resample(pre, cx, cy, 1 / scale, size)
        a = np.clip(out[..., 3], 0, 1)
        c = np.clip(out[..., :3] / np.maximum(a, 1e-5)[..., None], 0, 1) ** (1 / 2.2)
        return (np.dstack([c, a]) * 255 + 0.5).astype(np.uint8)
