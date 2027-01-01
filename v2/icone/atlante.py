"""Disegna tutte le icone e scrive l'atlante, le coordinate e il foglio per guardarle.

    pip install -r requirements.txt
    python atlante.py                  # tutto, in atlante/
    python atlante.py --ricerche       # l'atlante dell'albero della Ricerca, ricerche.png e .json
    python atlante.py --singole 512 cartella   # un PNG per icona, alla misura voluta
"""
import json
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SIDE = 2048
CELL = 204
FIRST = 8  # l'icona comincia sempre a un multiplo di 4: serve alle texture compresse a blocchi
SIZE = 192
COLS = 10
# Gli stessi soggetti del menu in basso: un disegno solo per tutti e due.
SAME = {'center': 'menu_center', 'port': 'menu_port', 'map': 'menu_map', 'settings': 'menu_settings', 'route': 'menu_route', 'ship': 'menu_ship'}
# In coda a tutte, nell'ordine in cui Unity le ha aggiunte.
LAST = ('yard', 'barrels', 'shield')


def listing():
    """Tutte le icone in ordine di posto: quelle del menu, disegnate a mano, stanno in coda."""
    from disegni import ICONS
    from menu import MENU
    drawn = [(n, g, l) for n, (_, g, l) in ICONS.items()]
    return ([q for q in drawn if q[0] not in LAST] + [(n, 'menu', l) for n, (_, _, _, l) in MENU.items()]
            + [q for q in drawn if q[0] in LAST])


def draw(job):
    from disegni import ICONS
    from menu import MENU, draw_menu
    from penna import Pen
    name, sizes = job
    if name in SAME:
        return name, draw_menu(SAME[name], sizes, rim=True)
    if name in MENU:
        return name, draw_menu(name, sizes)
    i = Pen(zlib.crc32(name.encode()) % 9999)  # ogni icona ha la sua mano, sempre la stessa
    ICONS[name][0](i)
    return name, i.finish(sizes)


def research_listing():
    from ricerche import RESEARCH
    return [(n, g, l) for n, (_, g, l) in RESEARCH.items()]


def draw_research(job):
    from penna import Pen
    from ricerche import RESEARCH
    name, size = job
    i = Pen(zlib.crc32(name.encode()) % 9999)
    RESEARCH[name][0](i)
    return name, i.finish(size)


def draw_all(size, names=None, hand=draw):
    with ProcessPoolExecutor() as pool:
        return dict(pool.map(hand, [(n, size) for n, _, _ in names or listing()]))


def bleed(img):
    """Dà ai punti trasparenti il colore del bordo più vicino: così rimpicciolendo non nascono aloni neri."""
    empty = img[..., 3] == 0
    near = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True)
    out = img.copy()
    out[..., :3] = img[near[0], near[1], :3]
    return out


def main():
    here = Path(__file__).parent
    if len(sys.argv) > 1 and sys.argv[1] == '--singole':
        out = Path(sys.argv[3])
        out.mkdir(parents=True, exist_ok=True)
        for name, img in draw_all(int(sys.argv[2])).items():
            Image.fromarray(bleed(img)).save(out / f'{name}.png', optimize=True)
        return
    out = here / 'atlante'
    out.mkdir(exist_ok=True)
    if '--ricerche' in sys.argv:
        write(out, 'ricerche', research_listing(), draw_research)
    else:
        write(out, 'icone', listing(), draw)


def write(out, title, names, hand):
    assert len(names) <= COLS * COLS, "l'atlante è pieno"
    done = draw_all(SIZE, names, hand)
    sheet = np.zeros((SIDE, SIDE, 4), np.uint8)
    icons = []
    for k, (name, group, label) in enumerate(names):
        x, y = FIRST + k % COLS * CELL, FIRST + k // COLS * CELL
        sheet[y:y + SIZE, x:x + SIZE] = done[name]
        icons.append({'name': name, 'group': group, 'label': label, 'x': x, 'y': y, 'yBottom': SIDE - y - SIZE, 'w': SIZE, 'h': SIZE})
    Image.fromarray(bleed(sheet)).save(out / f'{title}.png', optimize=True)
    data = {'image': f'{title}.png', 'width': SIDE, 'height': SIDE, 'iconSize': SIZE, 'padding': CELL - SIZE, 'icons': icons}
    (out / f'{title}.json').write_text(json.dumps(data, ensure_ascii=False, indent='\t') + '\n', encoding='utf8')

    # Il foglio con i nomi, per chi deve scegliere.
    cw, ch = 150, 158
    page = Image.new('RGB', (COLS * cw, -(-len(icons) // COLS) * ch), (243, 228, 193))
    pen = ImageDraw.Draw(page)
    for k, q in enumerate(icons):
        im = Image.fromarray(done[q['name']]).resize((128, 128), Image.LANCZOS)
        page.paste(im, (k % COLS * cw + 11, k // COLS * ch + 6), im)
        pen.text((k % COLS * cw + cw / 2, k // COLS * ch + 138), q['name'], fill=(42, 26, 16), anchor='ma', font_size=15)
    page.save(out / ('nomi.jpg' if title == 'icone' else f'{title}-nomi.jpg'), quality=88)
    print(len(icons), 'icone')


if __name__ == '__main__':
    main()
