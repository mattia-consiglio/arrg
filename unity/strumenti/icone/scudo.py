"""Aggiunge all'atlante l'icona "shield", lo scudo dei porti che nessuno può assaltare. Come cantiere.py, e con i suoi pennelli.

    python scudo.py
"""
from PIL import Image
import cantiere as c


def bordo(r):
    """Lo scudo con la punta in basso, rimpicciolito di r attorno al centro."""
    def curva(a, b, d, e, n=14):
        return [tuple((1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * d[i] + t ** 3 * e[i] for i in (0, 1)) for t in (k / n for k in range(n + 1))]
    mezzo = curva((50, 6), (62, 15), (74, 18), (88, 18)) + curva((88, 18), (90, 56), (76, 82), (50, 96))
    giro = mezzo + [(100 - x, y) for x, y in reversed(mezzo)]
    return [(50 + (x - 50) * r, 50 + (y - 50) * r) for x, y in giro]


def disegna():
    foglio = Image.new('RGBA', (c.GRANDE, c.GRANDE))
    c.pezzo(foglio, bordo(1), c.legno((236, 240, 246), (128, 140, 158), 6, 96))
    c.pezzo(foglio, bordo(.76), c.legno((74, 150, 214), (26, 74, 138), 14, 88))
    c.pezzo(foglio, [(29, 47), (37, 39), (47, 49), (65, 29), (73, 37), (47, 65)], c.legno((255, 250, 232), (240, 214, 150), 28, 66))
    return c.filo(foglio.resize((c.LATO, c.LATO), Image.LANCZOS))


if __name__ == '__main__':
    c.aggiungi('shield', 'luoghi', 'Porto protetto', disegna())
