"""Allunga l'illustrazione orizzontale del caricamento con altra carta sopra e sotto, per gli schermi meno larghi del telefono (16:9, 16:10, 4:3).
Uso: python carta.py orizzontale.jpg orizzontale-alta.jpg"""
import sys
import numpy as np
from PIL import Image, ImageFilter

IN_PIU, SFUMA = 384, 110
ALTA = IN_PIU + SFUMA
foto = Image.open(sys.argv[1]).convert('RGB')
w, h = foto.size
a = np.asarray(foto).astype(np.float32)


def sfoca(x, r):
    return np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)


def carta(bordo, seme):
    """Una fascia nuova: il colore viene dal bordo, che verso l'esterno si fa sempre più morbido, la grana da un pezzo di carta senza disegni."""
    caso = np.random.default_rng(seme)
    # La mediana per tratti toglie i disegni che arrivano al bordo e lascia la carta.
    passo = 320
    tinte = np.array([np.median(bordo[:, max(0, x - passo):x + passo].reshape(-1, 3), axis=0) for x in range(0, w + 1, 80)])
    riga = np.stack([np.interp(np.arange(w), np.arange(0, w + 1, 80), tinte[:, c]) for c in range(3)], axis=1)
    fascia = np.repeat(riga[None], ALTA, axis=0)
    macchie = np.zeros((ALTA, w), np.float32)
    for quanto, lato in ((5, 160), (3, 70)):
        p = caso.normal(0, 1, (ALTA // lato + 3, w // (lato * 2) + 3)).astype(np.float32)
        m = np.asarray(Image.fromarray(p).resize((w, ALTA), Image.BICUBIC))
        macchie += m * quanto
    return fascia + macchie[..., None]


# La grana: il pezzo di carta più liscio dell'illustrazione, ripetuto a specchio.
n = 200
griglia = [(a[y:y + n, x:x + n].std(axis=(0, 1)).sum(), y, x) for y in range(0, h - n, 40) for x in range(0, w - n, 40)]
_, y, x = min(griglia)
grana = a[y:y + n, x:x + n] - sfoca(a[y:y + n, x:x + n], 12)
grana = np.clip(grana, -5, 5)
grana = np.concatenate([np.concatenate([grana, grana[:, ::-1]], 1), np.concatenate([grana[::-1], grana[::-1, ::-1]], 1)], 0)
grana = np.tile(grana, (ALTA // (2 * n) + 1, w // (2 * n) + 1, 1))[:ALTA, :w]

# Le linee dell'illustrazione svaniscono nella carta nuova poco prima del suo bordo.
sopra, sotto = carta(a[:60], 1) + grana, carta(a[-60:], 2) + grana
peso = np.linspace(0, 1, SFUMA)
peso = (peso * peso * (3 - 2 * peso))[:, None, None]
a = np.concatenate([sopra[:IN_PIU], sopra[IN_PIU:] * (1 - peso) + a[:SFUMA] * peso, a[SFUMA:-SFUMA], a[-SFUMA:] * peso[::-1] + sotto[:SFUMA] * (1 - peso[::-1]), sotto[SFUMA:]])
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(sys.argv[2], quality=90)
