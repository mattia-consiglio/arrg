"""Disegna la mappa provvisoria della schermata di caricamento, nei due orientamenti. Uso: python mappa_provvisoria.py cartella"""
import math, random, sys
from PIL import Image, ImageDraw, ImageFilter
def mappa(w, h, isole, seme):
    random.seed(seme); k = 2; W, H = w * k, h * k; im = Image.new('RGB', (W, H), (222, 200, 160)); d = ImageDraw.Draw(im)
    macchie = Image.effect_noise((W // 40, H // 40), 60).filter(ImageFilter.GaussianBlur(2)).resize((W, H), Image.BICUBIC)
    im = Image.composite(Image.new('RGB', (W, H), (232, 213, 176)), im, macchie); d = ImageDraw.Draw(im)
    passo = min(W, H) // 7
    for x in range(-H, W + H, passo): d.line([(x, 0), (x + H * .16, H)], fill=(203, 180, 140), width=3)
    for y in range(-W, H + W, passo): d.line([(0, y), (W, y - W * .1)], fill=(203, 180, 140), width=3)
    def isola(cx, cy, r, s):
        random.seed(s); f = [(random.uniform(.05, .16), n, random.uniform(0, 6.28)) for n in (2, 3, 4, 5)]
        def orlo(z): return [(cx + math.cos(a) * r * z * 1.15 * (1 + sum(q * math.sin(n * a + p) for q, n, p in f)), cy + math.sin(a) * r * z * .8 * (1 + sum(q * math.sin(n * a + p) for q, n, p in f))) for a in [i * math.tau / 160 for i in range(160)]]
        for z, c in ((1.34, (160, 200, 214)), (1.24, (222, 205, 168)), (1.17, (120, 176, 200)), (1.05, (82, 50, 32)), (1.01, (222, 200, 160)), (.84, (134, 156, 92))): d.polygon(orlo(z), fill=c)
        for _ in range(9):
            a, q = random.uniform(0, 6.28), random.uniform(0, .5) * r; x, y, m = cx + math.cos(a) * q * 1.1, cy + math.sin(a) * q * .8, r * .1
            d.polygon([(x - m, y + m * .7), (x, y - m), (x + m, y + m * .7)], fill=(112, 70, 44))
    for i, (x, y, r) in enumerate(isole): isola(x * W, y * H, r * min(W, H), seme * 50 + i)
    im = im.resize((w, h), Image.LANCZOS)
    ombra = Image.new('L', (w, h), 0); ImageDraw.Draw(ombra).rectangle([w * .06, h * .06, w * .94, h * .94], fill=255); ombra = ombra.filter(ImageFilter.GaussianBlur(min(w, h) * .09))
    return Image.composite(im, Image.blend(im, Image.new('RGB', (w, h), (120, 78, 40)), .42), ombra)
mappa(1080, 2400, [(.24, .1, .1), (.74, .22, .17), (.2, .36, .15), (.7, .52, .12), (.16, .62, .07), (.86, .68, .06), (.1, .8, .06), (.92, .9, .05)], 3).save(sys.argv[1] + '/verticale.png')
mappa(2400, 1080, [(.12, .2, .12), (.36, .36, .17), (.62, .18, .12), (.84, .4, .16), (.1, .62, .08), (.95, .72, .05), (.3, .94, .05)], 5).save(sys.argv[1] + '/orizzontale.png')
def nave():
    """La navicella che percorre la rotta, di profilo verso destra."""
    k = 4; im = Image.new('RGBA', (256 * k, 256 * k)); d = ImageDraw.Draw(im); s = (74, 44, 23, 255); l = 5 * k
    def f(p, c): q = [(x * k, y * k) for x, y in p]; d.polygon(q, fill=c); d.line(q + q[:2], fill=s, width=l, joint='curve')
    for x, y in ((92, 40), (150, 26)): d.line([(x * k, y * k), (x * k, 180 * k)], fill=s, width=l + 4)
    d.line([(196 * k, 166 * k), (246 * k, 142 * k)], fill=s, width=l + 2)
    f([(60, 58), (112, 58), (126, 100), (114, 148), (56, 148), (72, 100)], (243, 234, 214, 255))
    f([(112, 44), (176, 44), (196, 92), (182, 148), (114, 148), (130, 92)], (250, 243, 226, 255))
    f([(150, 12), (188, 20), (150, 32)], (201, 48, 42, 255))
    f([(22, 140), (52, 146), (60, 166), (212, 166), (190, 214), (58, 214), (34, 184)], (160, 92, 46, 255))
    d.line([(40 * k, 186 * k), (203 * k, 186 * k)], fill=(226, 178, 84, 255), width=l)
    im.resize((256, 256), Image.LANCZOS).save(sys.argv[1] + '/barra-nave.png')
nave()
