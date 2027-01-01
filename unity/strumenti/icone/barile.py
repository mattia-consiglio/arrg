"""Aggiunge all'atlante l'icona "barrels", un barile in piedi. Come cantiere.py, e con i suoi pennelli.

    python barile.py
"""
import math

from PIL import Image, ImageChops, ImageDraw, ImageFilter
import cantiere as c

P = 2


def fianco(y):
    """Mezza larghezza del barile all'altezza y, panciuto in mezzo."""
    return 27 + 10 * math.cos((y - 50) / 40 * math.pi / 2)


def disegna():
    foglio = Image.new('RGBA', (c.GRANDE, c.GRANDE))
    ys = list(range(12, 89, P))
    giro = [(50 - fianco(y), y) for y in ys] + [(50 + fianco(y), y) for y in reversed(ys)]
    sotto = [(50 + 27 * math.cos(a / 20 * math.pi), 88 + 8 * math.sin(a / 20 * math.pi)) for a in range(21)]
    corpo = giro[:len(ys)] + sotto[::-1] + giro[len(ys):]
    m = c.maschera(corpo)
    coperchio = c.maschera([(50 + 27 * math.cos(a / 20 * math.pi), 12 + 8 * math.sin(a / 20 * math.pi)) for a in range(40)])
    tutto = ImageChops.lighter(m, coperchio)
    foglio.paste(c.INK + (255,), mask=c.largo(tutto, 3))
    tinta = c.legno((206, 134, 70), (128, 68, 30), 10, 95)
    pen = ImageDraw.Draw(tinta)
    for k in (-.66, -.33, 0, .33, .66):  # le doghe
        pen.line([c.p(50 + fianco(y) * k, y + 8 * math.sqrt(1 - k * k)) for y in ys], fill=(84, 44, 18), width=7)
    for su, giu in ((24, 33), (66, 75)):  # i cerchi di ferro
        alto = [(50 + fianco(su) * math.cos(a / 20 * math.pi), su + 7 * math.sin(a / 20 * math.pi)) for a in range(21)]
        basso = [(50 + fianco(giu) * math.cos(a / 20 * math.pi), giu + 7 * math.sin(a / 20 * math.pi)) for a in range(21)]
        pen.polygon([c.p(*q) for q in alto + basso[::-1]], fill=(92, 98, 108), outline=c.INK)
        pen.line([c.p(x, y + 1.5) for x, y in alto[6:19]], fill=(176, 184, 196), width=8)
    # Tondo: chiaro a sinistra, scuro a destra.
    ombra = Image.new('L', (c.GRANDE, 1))
    for x in range(c.GRANDE):
        t = (x - c.p(13, 0)[0]) / (c.p(87, 0)[0] - c.p(13, 0)[0])
        ombra.putpixel((x, 0), round(150 * min(1, max(0, (t - .45) / .55)) ** 1.3))
    tinta = Image.composite(Image.new('RGB', tinta.size, (46, 20, 8)), tinta, ombra.resize(tinta.size))
    foglio.paste(tinta, mask=m)
    foglio.paste(c.INK + (255,), mask=c.largo(coperchio, 2))
    foglio.paste(c.legno((232, 172, 104), (196, 128, 66), 4, 20), mask=coperchio)
    return c.filo(foglio.resize((c.LATO, c.LATO), Image.LANCZOS))


if __name__ == '__main__':
    c.aggiungi('barrels', 'luoghi', 'Barili in mare', disegna())
