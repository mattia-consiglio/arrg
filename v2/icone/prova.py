"""Disegna alcune icone e le mostra grandi e alla misura vera, sugli sfondi del gioco."""
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw

BACKS = [(243, 228, 193), (219, 198, 146), (242, 193, 78), (185, 58, 38), (18, 30, 48)]


def one(name):
    from disegni import ICONS
    from motore import Icon
    i = Icon()
    try:
        ICONS[name][0](i)
    except Exception as e:
        print(name, repr(e), flush=True)
    return name, i.finish(256)


def main():
    from disegni import ICONS
    names = sys.argv[2:] or list(ICONS)
    out = sys.argv[1]
    with ProcessPoolExecutor(4) as pool:
        done = dict(pool.map(one, names))
    cols = min(6, len(names))
    cw, ch = 264, 262 + 46
    sheet = Image.new('RGB', (cols * cw, -(-len(names) // cols) * ch), BACKS[0])
    draw = ImageDraw.Draw(sheet)
    for k, n in enumerate(names):
        x, y = k % cols * cw, k // cols * ch
        im = Image.fromarray(done[n])
        back = BACKS[0] if (k % cols + k // cols) % 2 == 0 else BACKS[1]
        draw.rectangle([x, y, x + cw, y + ch], fill=back)
        sheet.paste(im, (x + 4, y + 2), im)
        for j, b in enumerate(BACKS):
            draw.rectangle([x + 4 + j * 52, y + 260, x + 54 + j * 52, y + 304], fill=b)
            small = im.resize((40, 40) if j != 1 else (22, 22), Image.LANCZOS)
            sheet.paste(small, (x + 9 + j * 52, y + 262) if j != 1 else (x + 18 + j * 52, y + 271), small)
        draw.text((x + 6, y + 4), n, fill=(0, 0, 0))
    sheet.save(out)


if __name__ == '__main__':
    main()
