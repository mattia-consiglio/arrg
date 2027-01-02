"""Aggiunge all'atlante l'icona "yard", il cantiere navale: uno scafo in costruzione sullo scalo e il martello che c'è già.

    python cantiere.py     # riscrive Assets/Arrg/Icone/icone.png e icone.json, senza spostare le altre icone

Serve solo Pillow. Si può rifare: l'icona torna sempre nello stesso posto.
"""
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

DOVE = Path(__file__).resolve().parents[2] / 'Assets/Arrg/Icone'
LATO, VOLTE = 192, 4
GRANDE = LATO * VOLTE
INK = (42, 26, 16)


def p(x, y):
    """Da 0..100 ai punti del disegno grande, con il margine delle altre icone."""
    return (9 + x * 1.74) * VOLTE, (13 + y * 1.74) * VOLTE


def maschera(punti):
    m = Image.new('L', (GRANDE, GRANDE))
    ImageDraw.Draw(m).polygon([p(*q) for q in punti], fill=255)
    return m


def largo(m, n):
    """La sagoma allargata di n punti dell'icona."""
    for _ in range(n * VOLTE // 4):
        m = m.filter(ImageFilter.MaxFilter(9))
    return m


def legno(chiaro, scuro, da, a):
    """Legno illuminato dall'alto: sfuma dal chiaro allo scuro."""
    img = Image.new('RGB', (1, GRANDE))
    for y in range(GRANDE):
        t = min(1, max(0, (y - p(0, da)[1]) / (p(0, a)[1] - p(0, da)[1])))
        img.putpixel((0, y), tuple(round(c + (s - c) * t) for c, s in zip(chiaro, scuro)))
    return img.resize((GRANDE, GRANDE))


def pezzo(foglio, punti, colore, righe=()):
    m = maschera(punti)
    foglio.paste(INK, mask=largo(m, 3))
    tinta = colore.copy()
    pen = ImageDraw.Draw(tinta)
    for a, b in righe:
        pen.line([p(*a), p(*b)], fill=(74, 40, 18), width=6)
        pen.line([p(a[0], a[1] + 1.6), p(b[0], b[1] + 1.6)], fill=(214, 150, 88), width=3)
    # Un filo di luce sul bordo in alto a sinistra, d'ombra su quello opposto.
    luce = ImageChops.subtract(m, ImageChops.offset(m, 10, 10))
    ombra = ImageChops.subtract(m, ImageChops.offset(m, -10, -10))
    tinta = Image.composite(Image.blend(tinta, Image.new('RGB', tinta.size, (255, 226, 170)), .5), tinta, luce.filter(ImageFilter.GaussianBlur(3)))
    tinta = Image.composite(Image.blend(tinta, Image.new('RGB', tinta.size, (40, 18, 6)), .5), tinta, ombra.filter(ImageFilter.GaussianBlur(3)))
    foglio.paste(tinta, mask=m)


def disegna(martello):
    foglio = Image.new('RGBA', (GRANDE, GRANDE))
    chiaro, scuro = legno((233, 180, 112), (176, 112, 58), 30, 66), legno((178, 108, 56), (104, 56, 26), 54, 90)
    # Le costole ancora scoperte, dietro al fasciame.
    for x in (13, 29, 45, 61, 77):
        pezzo(foglio, [(x, 36), (x + 8, 36), (x + 8, 66), (x, 66)], chiaro)
    pezzo(foglio, [(0, 50), (9, 48), (14, 56), (86, 56), (92, 47), (100, 44), (97, 62), (88, 80), (78, 87), (22, 87), (10, 78), (3, 64)], scuro,
          [((3, 66), (96, 66)), ((9, 76), (90, 76))])
    # I due ceppi dello scalo.
    for x in (20, 64):
        pezzo(foglio, [(x, 88), (x + 16, 88), (x + 19, 99), (x - 3, 99)], chiaro)
    foglio = foglio.resize((LATO, LATO), Image.LANCZOS)
    m = martello.resize((138, 138), Image.LANCZOS)
    foglio.alpha_composite(m, (LATO - 138 - 4, 3))
    return filo(foglio)


def aggiungi(nome, gruppo, scritta, nuova):
    """Mette un'icona nel primo posto libero, o al suo se c'è già, e riscrive atlante ed elenco."""
    dati = json.loads((DOVE / 'icone.json').read_text(encoding='utf8'))
    foglio = Image.open(DOVE / 'icone.png').convert('RGBA')
    icone = dati['icons']
    passo = LATO + dati['padding']
    k = next((n for n, i in enumerate(icone) if i['name'] == nome), len(icone))
    x, y = icone[0]['x'] + k % 10 * passo, icone[0]['y'] + k // 10 * passo
    assert y + LATO <= dati['height'], 'atlante pieno'
    # Anche i punti trasparenti hanno un colore: rimpicciolendo non nascono aloni neri.
    casella = Image.new('RGBA', (passo, passo), (255, 246, 220, 0))
    casella.paste(nuova, (6, 6))
    casella.paste((255, 246, 220, 0), mask=casella.getchannel('A').point(lambda v: 255 if v == 0 else 0))
    foglio.paste(casella, (x - 6, y - 6))
    foglio.save(DOVE / 'icone.png', optimize=True)
    icone[k:k + 1] = [{'name': nome, 'group': gruppo, 'label': scritta, 'x': x, 'y': y, 'yBottom': dati['height'] - y - LATO, 'w': LATO, 'h': LATO}]
    (DOVE / 'icone.json').write_text(json.dumps(dati, ensure_ascii=False, indent='\t') + '\n', encoding='utf8', newline='\n')


def filo(foglio):
    """Il filo chiaro attorno, come nelle altre icone."""
    tutto = Image.new('RGBA', foglio.size, (255, 246, 220, 255))
    tutto.putalpha(foglio.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(.6)))
    tutto.alpha_composite(foglio)
    return tutto


def main():
    dati = json.loads((DOVE / 'icone.json').read_text(encoding='utf8'))
    rip = next(i for i in dati['icons'] if i['name'] == 'repair')
    with Image.open(DOVE / 'icone.png') as foglio:
        martello = foglio.convert('RGBA').crop((rip['x'], rip['y'], rip['x'] + LATO, rip['y'] + LATO))
    aggiungi('yard', 'luoghi', 'Cantiere navale: qui si costruiscono navi', disegna(martello))


if __name__ == '__main__':
    main()
