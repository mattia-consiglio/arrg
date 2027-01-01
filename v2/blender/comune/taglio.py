"""La testa di un tronco segato, una figura sola per ceppi, tronchi, cataste e ciocchi: python taglio.py cartella [lato]

Il disco sta tutto nella figura (centro .5 .5, raggio .5). Tinta come le altre piastrelle: vale metà, si moltiplica per due e per il colore del punto."""
import sys, os
import numpy as np
from PIL import Image
def rumore(r, n, giri, a, k=.75):
    """Un rumore che si richiude dopo un giro intero."""
    v = 0
    for i in giri: v = v + r.normal() * np.cos(a * i + r.uniform(0, 6.28)) / i ** k
    return v / n
def figura(L, seme=4):
    r = np.random.RandomState(seme); S = L * 2; y, x = np.mgrid[0:S, 0:S]; x, y = (x + .5) / S * 2 - 1, 1 - (y + .5) / S * 2; cx, cy = .07, -.05; R0 = np.hypot(x, y); d = np.clip(1 - R0, 0, 1); X, Y = x - cx * d, y - cy * d; q = np.hypot(X, Y); a = np.arctan2(Y, X)
    onda = rumore(r, 1, range(1, 7), a) * .020 + rumore(r, 1, range(7, 26), a, .5) * .0035; q = q * (1 + onda * np.clip(q * 1.4, 0, 1) * np.clip((1 - q) * 6, 0, 1))
    # gli anni: larghi vicino al midollo, stretti verso la corteccia, mai uguali. Chiaro il legno di primavera, una riga scura quello d'estate
    passi = np.interp(np.linspace(0, 1, 34), [0, .25, 1], [1.5, 1.25, .62]) * r.uniform(.6, 1.45, 34); b = np.r_[0, np.cumsum(passi)]; b = b / b[-1] * .925; i = np.clip(np.searchsorted(b, q, 'right') - 1, 0, 33); f = np.clip((q - b[i]) / (b[i + 1] - b[i]), 0, 1); tarda = np.where(f < .93, f ** 3.2, (1 - f) / .07); forza = r.uniform(.55, 1.15, 34)[i]
    cuore = 1 / (1 + np.exp((q - .56 - .02 * np.cos(a * 3 + 1)) * 38)); tono = 1.10 - .13 * cuore - .40 * tarda * forza * (.8 + .2 * cuore); alto = -.35 * tarda * forza
    # i raggi: fili chiari dal centro in fuori
    n = 260; g = (a + np.pi) / (2 * np.pi) * n; k = g.astype(int) % n; w = r.rand(n)[k]; da = r.uniform(.1, .7, n)[k]; raggio = np.exp(-((g % 1 - .5) / .13) ** 2) * (w > .35) * np.clip((q - da) * 12, 0, 1) * np.clip((.92 - q) * 30, 0, 1); tono += .075 * raggio; alto += .12 * raggio
    # le crepe del legno che asciuga: partono dal midollo e si stringono, una arriva alla corteccia
    crepa = np.zeros_like(q)
    for a0, lun, lar in ((.5, .97, .022), (2.45, .52, .012), (3.55, .74, .014), (5.35, .43, .010), (1.35, .30, .008), (4.3, .25, .007)):
        via = a0 + .06 * np.sin(q * 9 + a0 * 7) + .025 * np.sin(q * 31 + a0 * 3) + .010 * np.sin(q * 77 + a0); di = np.abs((a - via + np.pi) % (2 * np.pi) - np.pi) * q; la = lar * np.clip(1 - q / lun, 0, 1) ** .7 * np.clip(q * 14, .25, 1) if lun < .9 else lar * (.30 + .45 * q) * (q < 1); crepa = np.maximum(crepa, np.clip(1.4 - di / np.maximum(la, 1e-5) * 1.1, 0, 1) * (la > 1e-4))
    # i denti della sega: righe quasi dritte, leggere, un poco curve
    t = x * .35 + y * .94 + .06 * x * x; sega = sum(np.sin(t * w_ + p) for w_, p in ((95, 0), (147, 1), (233, 2))) / 3 * (.6 + .4 * np.sin(t * 13 + x * 5)); tono += .022 * sega; alto += .16 * sega
    pori = r.normal(0, 1, q.shape); pori = (pori + np.roll(pori, 1, 0) + np.roll(pori, 1, 1) + np.roll(pori, -1, 0)) / 2; tono += .022 * pori; alto += .06 * pori; midollo = np.exp(-(q / .022) ** 2); tono -= .45 * midollo; alto -= .5 * midollo
    macchia = sum(np.sin(x * p + y * s + v) for p, s, v in ((3, 5, 1), (-6, 4, 2), (9, 7, 4))) / 3; tono *= 1 + .05 * macchia
    C = tono[..., None] * (np.array([1, .985, .95]) * (1 - cuore[..., None]) + np.array([1.03, .92, .80]) * cuore[..., None]); C = C * (1 - .12 * (tarda * forza)[..., None] * np.array([0, .5, 1])); C *= 1 - .86 * np.clip(crepa, 0, 1)[..., None]; alto -= 3.2 * np.clip(crepa, 0, 1)
    # la corteccia: il libro, bruno rosso, poi la scorza a scaglie
    bordo = .935 + .0028 * rumore(r, 1, range(5, 30), a, .3); s = np.clip((q - bordo) / .008, 0, 1); sc = np.clip(.5 + .22 * np.sin(a * 71 + 2 * np.sin(q * 40)) + .15 * np.sin(a * 113 + 1) + .15 * np.sin(q * 190 + 2 * np.sin(a * 9)), 0, 1); B = np.array([.42, .33, .27]) * (.75 + .5 * sc)[..., None]; B = np.where((q < bordo + .018)[..., None], np.array([.60, .37, .25]), B); C = C * (1 - s[..., None]) + B * s[..., None]; alto = alto * (1 - s) + (.4 * sc - .3) * s
    ru = np.clip(.80 + .08 * tarda + .12 * crepa + .1 * s, 0, 1); oc = np.clip(1 - .75 * crepa - .25 * s * (1 - sc), 0, 1); m = lambda Z: Z.reshape(L, 2, L, 2, *Z.shape[2:]).mean((1, 3)); C, alto, ru, oc = map(m, (C, alto, ru, oc)); gy, gx = np.gradient(alto * 1.15 * L / 1024); N = np.stack([-gx, gy, np.ones_like(gx)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); return C, N, np.stack([oc, ru, 0 * ru], -1)
if __name__ == '__main__':
    fuori, L = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024; os.makedirs(fuori, exist_ok=True); C, N, O = figura(L)
    for n, I in (('tinta', C * .5), ('normale', N * .5 + .5), ('orm', O)): Image.fromarray((np.clip(I, 0, 1) * 255).round().astype('u1')).save(f'{fuori}/33_taglio_{n}.png')
