"""Il confronto prima e dopo: python confronto.py cartella_vecchie uscita.jpg
Le vecchie sono un PNG per icona, con lo stesso nome (i mostri come beast-crab.png)."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

here = Path(__file__).parent / 'atlante'
old, out = Path(sys.argv[1]), sys.argv[2]
atlas = json.loads((here / 'icone.json').read_text(encoding='utf8'))
sheet = Image.open(here / 'icone.png')
pairs = []
for q in atlas['icons']:
    before = old / f"{q['name'].replace('beast_', 'beast-')}.png"
    pairs.append((q, Image.open(before) if before.exists() else None))
pairs.sort(key=lambda p: p[1] is None)
def font(size):
    # Il carattere interno di Pillow non ha le lettere accentate.
    for name in ('DejaVuSans.ttf', 'arial.ttf', 'LiberationSans-Regular.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size)


COLS, W, H, S = 8, 236, 138, 104
page = Image.new('RGB', (COLS * W, -(-len(pairs) // COLS) * H), (243, 228, 193))
pen = ImageDraw.Draw(page)
for k, (q, before) in enumerate(pairs):
    x, y = k % COLS * W, k // COLS * H
    pen.rectangle([x, y, x + W - 4, y + H - 4], fill=(231, 213, 170))
    if before:
        im = before.resize((S, S), Image.NEAREST)
        page.paste(im, (x + 8, y + 6), im)
    else:
        pen.text((x + 8 + S / 2, y + 6 + S / 2), 'nuova', fill=(120, 90, 60), anchor='mm', font=font(18))
    im = sheet.crop((q['x'], q['y'], q['x'] + q['w'], q['y'] + q['h'])).resize((S, S), Image.LANCZOS)
    page.paste(im, (x + 120, y + 6), im)
    pen.text((x + (W - 4) / 2, y + 113), q['label'][:31], fill=(42, 26, 16), anchor='ma', font=font(13))
page.save(out, quality=88)
