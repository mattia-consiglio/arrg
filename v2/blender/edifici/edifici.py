"""Gli edifici delle isole. Le misure e gli ingombri sono quelli del gioco; la facciata guarda verso z."""
import math
import numpy as np
from forme import *
from opera import *

def misure(k):
    h = lambda *a: abs(math.sin(k * 12.9898 + a[0] * 78.233) * 43758.5453) % 1
    return 3.9 + h(1) * .7, 3.3 + h(2) * .5, 2.35 + h(3) * .75, -.8 if k % 2 else .8
def quattro(s, w, d, fare):
    """Le quattro pareti: `fare(lato)` riceve 0 davanti, 1 a destra, 2 dietro, 3 a sinistra."""
    for i, (x, z, a) in enumerate(((0, d / 2, 0), (w / 2, 0, math.pi / 2), (0, -d / 2, math.pi), (-w / 2, 0, -math.pi / 2))):
        with s.at(x, 0, z, a): fare(i, d if i % 2 else w)
def cantonali(s, w, d, y0, y1, c=PIETRA, g=.34):
    """Pietre squadrate agli angoli, lunghe e corte a turno."""
    n = max(1, round((y1 - y0) / .34)); h = (y1 - y0) / n
    for ex in (-1, 1):
        for ez in (-1, 1):
            for i in range(n): a, b = (g * 1.35, g * .8) if i % 2 else (g * .8, g * 1.35); s.pietra((ex * (w / 2 + .03 - a / 2), y0 + i * h, ez * (d / 2 + .03 - b / 2)), (a, h - (.012 if s.A else 0), b), c)
def zoccolo(s, w, d, h, giu=-.3):
    with s.at(0, giu, 0):
        quattro(s, w, d, lambda i, l: s.muro(l, h - giu, PIETRA, MURO, piede=.5))
    s.box((0, h - .01, 0), (w + .01, .03, d + .01), 0x8f887d, LISCIO, smusso=0)

def casa(A, seme=3, tetto=0x3c7478):
    s = Opera(A, seme); w, d, tall, off = misure(seme); m = [0xeadcbd, 0xe2cba0, 0xd9b48c, 0xe6e0d0][seme % 4]; sc = [0x4c7a78, 0x8a4a38, 0x5c7048, 0x4a6488][(seme >> 1) % 4]; b0 = .38; co = d * .44
    zoccolo(s, w + .12, d + .12, b0); P, F, S = (off, 0, .86, 1.5), (-off * 1.15, .66, .7, .8), (0, tall - b0 + .22, .42, .46)
    def lato(i, l):
        bu = [P, F] if i == 0 else [(-1.1, .66, .66, .78), (1.1, .66, .66, .78)] if i == 2 else [(.1 if i == 1 else -.1, .66, .66, .78)]
        s.muro(l, tall - b0, m, INTONACO, bu, co if i % 2 else 0)
        for b in bu:
            with s.at(b[0], b[1], 0): s.porta(b[2], b[3], gradino=False) if b is P else s.finestra(b[2], b[3], sc)
        # le travi a vista
        for e in (-1, 1): s.box((e * (l / 2 - .08), 0, .0), (.2, tall - b0, .09), TRAVE, lungo=1)
        s.box((0, tall - b0 - .17, 0), (l, .17, .10), TRAVE); s.box((0, 0, .0), (l, .12, .08), TRAVE)
        if i % 2:
            with s.at(*S[:2], .13): s.finestra(.42, .46)
            for e in (-1, 1): s.trave((e * .5, tall - b0, .03), (e * .5, tall - b0 + co * (1 - .55 / (d / 2)), .03), .08, .12)
        if i == 2:
            for e in (-1, 1): s.trave((e * (l / 2 - .2), .1, .02), (e * (l / 2 - .62), tall - b0 - .15, .02), .07, .12)
    with s.at(0, b0, 0): quattro(s, w, d, lato)
    s.capanna(w, d, tall, co, tetto, m)
    for k, (y, z, l) in enumerate(((.19, .36, .5), (0, .72, .5))): [s.pietra((off + e * .34, y - .02, d / 2 + z), (.67, .20, l), PIETRA) for e in (-1, 1)]
    # il comignolo di pietre incrociate, con la canna vuota
    fx, fy, fz = -off * 1.5, tall + d * .54 + .6, -d * .22; y0 = tall + .35; n = round((fy - .14 - y0) / .22); h = (fy - .14 - y0) / n; s.box((fx, y0, fz), (.5, fy - y0 - .3, .5), 0x4a443c, LISCIO, smusso=0)
    for i in range(n):
        for e in (-1, 1): s.pietra((fx, y0 + i * h, fz + e * .145), (.58, h - .008, .285), 0x9d8d7c) if i % 2 else s.pietra((fx + e * .145, y0 + i * h, fz), (.285, h - .008, .58), 0x9d8d7c)
    for e in (-1, 1): s.pietra((fx + e * .28, fy - .14, fz), (.18, .26, .74), PIETRA); s.pietra((fx, fy - .14, fz + e * .28), (.4, .25, .18), PIETRA)
    s.box((fx, fy - .16, fz), (.4, .03, .4), 0x080707, LISCIO, smusso=0)
    lato = -math.copysign(w / 2 - .2, off)
    if seme % 3 == 0: s.botte((lato, 0, d / 2 + .5)); s.botte((lato - math.copysign(.75, lato), 0, d / 2 + .45), .85)
    elif seme % 3 == 1: s.cassetta((lato, 0, d / 2 + .55), .7, .2); s.cassetta((lato - .05, .68, d / 2 + .5), .45, .7)
    else:
        with s.at(-off * 1.15, .78, d / 2 + .18):
            s.box((0, 0, 0), (.95, .2, .24), ASSE2); r = s.r
            for i in range(26 if A else 9): x, z, h = r.uniform(-.42, .42), r.uniform(-.08, .08), r.uniform(.2, .32); s.tubo([(x, .15, z), (x, h, z)], .006, rgb(0x5f8a3a), 0, s.lati(5, 3), tappi=False); s.palla((x, h, z), (.045, .03, .045) if A else (.075, .05, .075), rgb([0xc8506a, 0xe8c25a, 0xf0e8dc][i % 3]), 0, s.lati(10, 6))
    s.lanterna((off + (.72 if off < 0 else -.72), 1.62, d / 2 + .20), .8); s.trave((off + (.72 if off < 0 else -.72), 2.08, d / 2), (off + (.72 if off < 0 else -.72), 2.08, d / 2 + .26), .03, .03, FERRAIO, FERRO); return s
def casa_nemica(A, seme=5): return casa(A, seme, 0x9a4a38)

def bottega(s, w, d, tall, m, tetto, kind=INTONACO, davanti=(), tinte=None, luce=True):
    """Il corpo di ogni lavorazione: zoccolo, muri, cantonali, finestre dietro e di fianco, coppi. `davanti`: vani con che cosa ci va."""
    b0 = .5; zoccolo(s, w + .2, d + .2, b0); co = d * .36
    def lato(i, l):
        cose = [(b, f) for b, f in davanti] if i == 0 else [((x, 1., .8, 1.), 'f') for x in (-2.4, 0, 2.4) if abs(x) < w / 2 - .6] if i == 2 else [((z, 1., .75, 1.), 'f') for z in (-1.1, 1.1)] + [((0, tall - b0 + .3, .7, .7), 'f')]
        s.muro(l, tall - b0, m, kind, [b for b, _ in cose if b[1] + b[3] < tall - b0], co if i % 2 else 0, tinte=tinte)
        for b, f in cose:
            alto = b[1] + b[3] > tall - b0
            with s.at(b[0], b[1], .12 if alto else 0): s.porta(b[2], b[3], gradino=False) if f == 'p' else s.finestra(b[2], b[3], None if f == 'f' else f) if f else None
            if kind != INTONACO and f and not alto and f != 'p': s.pietra((b[0], b[1] + b[3] + .10, .0), (b[2] + .5, .2, .14), 0xb0a89a); 
            if f == 'p':
                with s.at(b[0], 0, 0): [s.pietra((e * (b[2] + .5) / 4 * (1 + k * .2), y - b0, z), ((b[2] + .5) / 2 * (1 + k * .2), .26, .5), PIETRA) for k, (y, z) in enumerate(((.24, .34), (-.0, .76))) for e in (-1, 1)]
        if i % 2 == 0: s.box((0, tall - b0 - .14, .0), (l, .16, .08), TRAVE)
    with s.at(0, b0, 0): quattro(s, w, d, lato)
    cantonali(s, w, d, b0, tall - .16); s.capanna(w, d, tall, co, tetto, m, .5, kind=kind)
def ciminiera(s, x, z, y, tinta, tinte=None, kind=MATTONI):
    c = rgb(tinta)
    with s.at(x, -.3, z): quattro(s, 1.7, 1.7, lambda i, l: s.muro(l, 3.9, c, kind, tinte=tinte))
    s.box((x, 3.58, z), (1.84, .16, 1.84), PIETRA, CONCIO); s.tondo([(.86, 3.7), (.62, y - .62), (.80, y - .44), (.80, y)], c, kind, s.lati(48, 12), (x, z), .9, tinte=tinte); s.bocca((x, y, z), .8, .56)
    if not s.A: s.pal((x, y - 1.2, z), [(.70, 0), (.70, .1)], FERRAIO, FERRO, 12, tappi=False)
    else: [s.pal((x, q, z), [(.86 - (q - 3.7) * .045 + .02, 0), (.86 - (q - 3.7) * .045 + .035, .01), (.86 - (q - 3.7) * .045 + .03, .09), (.86 - (q - 3.7) * .045 + .015, .1)], FERRAIO, FERRO, 48, tappi=False) for q in (5.2, 7., 8.6)]
ROSSI = [0xa8644c, 0x96543e, 0xb87458, 0x8a4c3a, 0xc08464, 0x74443a]

# magazzino2: due porte sulla stessa facciata, quella delle persone a sinistra e quella dei carri a destra. x del centro, mezza larghezza del vano, altezza
GENTE, CARRI = (-2.8, 1.86, 2.8), (3.16, 1.5, 3.05)
def anta(A, seme=1, s=None):
    """Un battente col perno nello zero, chiuso: 1 e 2 sono sinistro e destro della porta dei carri, 3 e 4 della porta delle persone. Si aprono verso l'interno."""
    s = s or Opera(A, seme); _, g, h = CARRI if seme < 3 else GENTE; e = 1 if seme % 2 else -1; b = g - .07; h -= .07; n = 8; x = e * b / 2
    if A: [s.box((x + (k - (n - 1) / 2) * b / n, 0, 0), (b / n - .006, h, .04), s.tono(0x7d4a30, .12), lungo=1) for k in range(n)]
    else: s.box((x, 0, 0), (b, h, .05), 0x7d4a30, lungo=1)
    for f in (1, -1):
        for y in (.18, h - .3): s.box((x, y, f * .04), (b, .14, .05), TRAVE); s.box((x - e * .12, y + .035, f * .07), (b - .24, .07, .014), FERRAIO, FERRO)
        s.trave((x - e * (b / 2 - .1), .3, f * .042), (x + e * (b / 2 - .1), h - .27, f * .042), .05, .14, TRAVE, sopra=V(1, 0, 0))
    for y in (.12, h - .36): s.pal((0, y, 0), [(.03, 0), (.03, .26)], FERRAIO, FERRO, s.lati(14, 6))
    return s
def rampa(s, x, z, largo, alto, lungo):
    """Tavole su un letto di pietra, dal pavimento fino a terra."""
    L = math.hypot(alto, lungo); n = round(L / .2) if s.A else 1
    with s.at(x, alto, z, 0, math.atan2(alto, lungo)):
        s.box((0, -.34, L / 2), (largo - .06, .29, L), PIETRA, CONCIO)
        for i in range(n): s.box((0, -.05, (i + .5) * L / n), (largo, .05, L / n - (.008 if s.A else 0)), s.tono(0x6b5038, .12), lungo=0)
        for e in (-1, 1): s.box((e * (largo / 2 + .05), -.10, L / 2), (.12, .16, L), TRAVE, lungo=2)
def magazzino2(A, seme=2):
    s = Opera(A, seme); w, d, t, co = 10.4, 7.2, 3.7, 2.75; m = 0x9a6b45; FIN = d / 2; TRAMEZZO = 1.35; ANTE = __import__('os').environ.get('ANTE')
    zoccolo(s, w + .3, d + .3, .22)
    def lato(i, l):
        s.assito(l, t - .2, m, [(x, 0, g * 2, h) for x, g, h in (GENTE, CARRI)] if i == 0 else [], co if i % 2 else 0)
        if i % 2:
            with s.at(0, t + .3, .15): s.finestra(.8, .8)
            for y in (0, 1.6, t - .4): s.box((0, y, .03), (l - .47, .16, .06), TRAVE)
        for e in (-1, 1): s.box((e * (l / 2 - (.16 if i == 0 else .1)), 0, .0), (.40 if i == 0 else .28, t - .2, .12), TRAVE, lungo=1)
        if i == 0:
            for x, g, h in (GENTE, CARRI):
                for e in (-1, 1): s.box((x + e * (g + .06), 0, .03), (.24, h + .15, .2), TRAVE, lungo=1)
                s.box((x, h, .04), (g * 2 + .7, .32, .28), TRAVE)
            c = (GENTE[0] + GENTE[1] + CARRI[0] - CARRI[1]) / 2
            for y in (1.35,): s.box((c, y, .03), (CARRI[0] - CARRI[1] - GENTE[0] - GENTE[1] - .37, .16, .06), TRAVE)
    with s.at(0, .2, 0): quattro(s, w, d, lato)
    k = 36 if A else 1; [s.box(((i + .5) * (w - .1) / k - w / 2 + .05, .215, 0), ((w - .1) / k - (.01 if A else 0), .04, d - .1), s.tono(0x5a4230, .12), lungo=2) for i in range(k)]
    with s.at(0, .2, 0):
        for x, z, a, l in ((TRAMEZZO / 2 - w / 4 - .03, -d / 2 + .06, 0, TRAMEZZO + w / 2 - .06), (-w / 2 + .06, 0, math.pi / 2, d), (TRAMEZZO - .06, 0, -math.pi / 2, d - .1)):
            with s.at(x, 0, z, a): s.muro(l, t - .2, 0x4a3424, LEGNO, piede=.8)
        # la corsia dei carri si spegne verso il fondo: il carretto entra e nel buio sparisce
        q = (d - .1) / 4
        for i, tinta in enumerate((0x4a3424, 0x2c2017, 0x15100b, 0x080605)):
            z = d / 2 - .05 - (i + .5) * q
            for x, a in ((TRAMEZZO + .06, math.pi / 2), (w / 2 - .06, -math.pi / 2)):
                with s.at(x, 0, z, a): s.muro(q, t - .2, tinta, LEGNO, piede=.8)
            if i: s.box(((TRAMEZZO + w / 2) / 2, .056, z), (w / 2 - TRAMEZZO - .14, .012, q), (0, 0x3a2b20, 0x1c1510, 0x0a0806)[i], lungo=2, smusso=0)
        with s.at((TRAMEZZO + w / 2) / 2, 0, -d / 2 + .06): s.muro(w / 2 - TRAMEZZO - .1, t - .2, 0x080605, LEGNO, piede=1.)
        s.box((TRAMEZZO, 0, d / 2 - .16), (.2, t - .2, .2), TRAVE, lungo=1)
    s.capanna(w, d, t, co, 0x7a5a48, m, .5)
    for x, _, h in (GENTE, CARRI): rampa(s, x, FIN + .16, (GENTE if x < 0 else CARRI)[1] * 2 + .1, .255, 1.75)
    # la merce sta tutta nella stanza delle persone, in fondo: i primi quattro metri restano liberi
    for x, y, z, g in ((-3.6, .255, -2.4, .95), (-2.5, .255, -2.7, 1.), (-1.4, .255, -2.4, .9), (-3.0, 1.18, -2.6, .7)): s.cassetta((x, y, z), g, x)
    for x, z in ((.3, -2.8), (.75, -2.1), (-.3, -2.9)): s.botte((x, .255, z), 1.1)
    for x, z in ((-4.6, -2.6), (-4.65, -1.9)): s.sacco((x, .255, z), g=1.)
    s.lanterna((GENTE[0], 2.95, .9)); s.corda_((GENTE[0], 3.45, .9), (GENTE[0], 5.6, .9), .012)
    c = (GENTE[0] + GENTE[1] + CARRI[0] - CARRI[1]) / 2; s.lanterna((c, 2.05, FIN + .32)); s.trave((c, 2.62, FIN), (c, 2.62, FIN + .38), .04, .04, FERRAIO, FERRO)
    s.botte((c - .42, 0, FIN + .60), 1.1); s.cassetta((c + .42, 0, FIN + .56), .62, .06)
    if ANTE:  # solo per le immagini: nel gioco i battenti sono pezzi a parte
        for n, (x, y, z) in PERNI.items():
            with s.at(x, y, z, 0 if ANTE == 'chiuse' else math.pi / 2 if n % 2 else -math.pi / 2): anta(A, n, s)
    return s
PERNI = {n: (x + e * (g - .01), .27, 3.6 - .09) for n, e, (x, g, _) in ((1, -1, CARRI), (2, 1, CARRI), (3, -1, GENTE), (4, 1, GENTE))}

def magazzino(A, seme=1):
    if seme == 2: return magazzino2(A)
    s = Opera(A, seme); w, d, t = 8.4, 5.6, 3.6; gate = 1.86; ba = 1.78  # fra gli stipiti restano 3,6 metri: ci passano tre persone cariche, e ogni battente ne chiude metà
    m = 0x9a6b45
    with s.at(0, 0, -.4):
        zoccolo(s, w + .3, d + .3, .22)
        def lato(i, l):
            bu = [(0, 0, gate * 2, 2.8)] if i == 0 else []; s.assito(l, t - .2, m, bu, 2.3 if i % 2 else 0)
            if i % 2:
                with s.at(0, t + .1, .15): s.finestra(.8, .8)
                for y in (0, 1.6, t - .4): s.box((0, y, .03), (l - .47, .16, .06), TRAVE)  # fra i montanti: sovrapposte farebbero macchie nere
            for e in (-1, 1): s.box((e * (l / 2 - (.16 if i == 0 else .1)), 0, .0), (.40 if i == 0 else .28, t - .2, .12), TRAVE, lungo=1)
            if i == 0:
                for e in (-1, 1): s.box((e * (gate + .06), 0, .03), (.24, 2.95, .2), TRAVE, lungo=1)
                s.box((0, 2.8, .04), (gate * 2 + .7, .32, .28), TRAVE)
                for e in (-1, 1):  # i battenti spalancati contro la facciata
                    with s.at(e * (gate + .22 + ba / 2), .06, .13, .0): 
                        if A: [s.box(((k - 4) * ba / 9, 0, 0), (ba / 9 - .006, 2.7, .04), s.tono(0x7d4a30, .12), lungo=1) for k in range(9)]
                        else: s.box((0, 0, 0), (ba, 2.7, .05), 0x7d4a30, lungo=1)
                        for y in (.18, 2.4): s.box((0, y, .04), (ba, .14, .05), TRAVE); s.box((-e * .39, y + .035, .07), (1.24, .07, .014), FERRAIO, FERRO); s.pal((-e * (ba / 2 + .10), y - .03, .10), [(.028, 0), (.028, .20)], FERRAIO, FERRO, s.lati(14, 6))  # la bandella arriva al cardine, piantato nello stipite
                        s.trave((-e * .72, .27, .042), (e * .72, 2.45, .042), .05, .14, TRAVE, sopra=V(1, 0, 0))
        with s.at(0, .2, 0): quattro(s, w, d, lato)
        # dentro: pavimento, pareti scure e la merce
        [s.box(((i + .5) * (w - .1) / k - w / 2 + .05, .215, 0), ((w - .1) / k - (.01 if A else 0), .04, d - .1), s.tono(0x5a4230, .12), lungo=2) for k in (30 if A else 1,) for i in range(k)]
        with s.at(0, .2, 0):
            for x, z, a, l in ((0, -d / 2 + .06, 0, w), (-w / 2 + .06, 0, math.pi / 2, d), (w / 2 - .06, 0, -math.pi / 2, d)):
                with s.at(x, 0, z, a): s.muro(l, t - .2, 0x4a3424, LEGNO, piede=.8)
        s.capanna(w, d, t, 2.3, 0x7a5a48, m, .6)
        for x, y, z, g in ((-1.1, .23, -1., .9), (-.1, .23, -1.3, 1.), (1., .23, -.9, .85), (-.6, 1.17, -1.2, .7)): s.cassetta((x, y, z), g, x)
        for x, z in ((2.4, -1.4), (3.1, -1.2), (2.7, -.6)): s.botte((x, .23, z), 1.1)
        s.lanterna((0, 2.42, 1.2)); s.corda_((0, 2.92, 1.2), (0, 3.92, 1.2), .012)  # alta: sotto passa la corsia di mezzo
    s.lanterna((gate + .16, 2.05, 2.72)); s.trave((gate + .16, 2.62, 2.42), (gate + .16, 2.62, 2.78), .04, .04, FERRAIO, FERRO)
    for x, z, g, a in ((-3.75, 3.70, .95, .06), (-2.88, 4.02, .72, -.10), (3.25, 3.6, 1., .96)): s.cassetta((x, 0, z), g, a)  # tutto oltre 2,4 metri dall'asse: davanti alla porta si passa
    s.cassetta((-3.72, .915, 3.72), .7, .35); [s.sacco((x, .40 if i > 1 else 0, z), g=1.) for i, (x, z) in enumerate(((4.1, 3.4), (4.6, 3.95), (4.33, 3.68)))]; s.botte((-4.75, 0, 3.3), 1.1); s.botte((-4.85, 0, 2.4), 1.1); return s

def merli(s, y, r, n, d):
    for i in range(n):
        a = i / n * TAU
        with s.at(math.sin(a) * r, y, math.cos(a) * r, a): [s.pietra((e * d[0] / 4, 0, 0), (d[0] / 2, d[1] * .52, d[2]), 0xa69f93) for e in (-1, 1)]; s.pietra((0, d[1] * .52, 0), (d[0] * .96, d[1] * .48, d[2] * .96), 0xb3ab9d)
def impalcato(s, r, y, c=ASSE2):
    """Un pavimento tondo di tavole."""
    if not s.A: a = np.linspace(0, TAU, 15); P = np.stack([np.stack([np.sin(a) * q, 0 * a + y, np.cos(a) * q], -1) for q in (r, .01)]); s.griglia(P, rgb(c), LEGNO, verso=su, N=np.tile(su, (2, 15, 1)), grana=P[..., [2, 0]]); return
    n = round(2 * r / .22)
    for i in range(n): x = -r + (i + .5) * 2 * r / n; l = math.sqrt(max(.02, r * r - x * x)); s.box((x, y - .06, 0), (2 * r / n - .008, .06, 2 * l), s.tono(c, .14), lungo=2)
    s.pal((0, y - .1, 0), [(r, 0), (r, .03), (0, .031)], 0x2a2018, LISCIO, 48)
def interno(s, r, y0, y1, buchi, lume, forza, fondo=None):
    """La stanza tonda dentro una torre: il muro visto da dentro con gli stessi vani, le loro spalle, il soffitto e il lume al centro."""
    a = np.unique(np.r_[np.linspace(0, TAU, s.lati(72, 14) + 1), [(b[0] + e * b[2] / 2 / r) % TAU for b in buchi for e in (-1, 1)]]); y = np.unique(np.r_[np.linspace(y0, y1, s.lati(14, 3)), [v for b in buchi for v in (b[1], b[1] + b[3])]]); am, ym = (a[:-1] + a[1:]) / 2, (y[:-1] + y[1:]) / 2
    tieni = ~np.any([(np.abs((am - b[0] + math.pi) % TAU - math.pi) < b[2] / 2 / r)[None] & ((ym > b[1]) & (ym < b[1] + b[3]))[:, None] for b in buchi], 0); S, Y = np.sin(a)[None] * np.ones((len(y), 1)), y[:, None] * np.ones(len(a)); K = np.cos(a)[None] * np.ones((len(y), 1)); N = np.stack([-S, 0 * S, -K], -1); G = np.stack([a[None] * r * np.ones((len(y), 1)), Y], -1)
    s.griglia(np.stack([S * r, Y, K * r], -1), rgb(0x9c9282), MURO, N=N, grana=G, dritto=True, tieni=tieni)
    giro = lambda q, h: np.stack([np.sin(a) * q, 0 * a + h, np.cos(a) * q], -1); s.griglia(np.stack([giro(r, y1), giro(.01, y1)]), rgb(0x5a422c), LEGNO, N=np.tile(-su, (2, len(a), 1)), dritto=True)
    if not s.A:  # di notte la stanza è chiara vicino al lume e scura lontano: i cannoni ci si stagliano davanti
        caldo = lambda P: (lambda t: rgb(0xffcf84) * (1 - t) + rgb(0x7a3a14) * t)(np.clip((np.linalg.norm(P - V(*lume), axis=-1, keepdims=True) - r * .75) / (r * .8), 0, 1))
        P = np.stack([S * (r - .02), Y, K * (r - .02)], -1); s.griglia(P, caldo(P) * .85, LISCIO, N=N, dritto=True, tieni=tieni, dove='dentro')
        if fondo is not None: P = np.stack([giro(r - .02, fondo), giro(r * .5, fondo), giro(.01, fondo)]); s.griglia(P, caldo(P) * .6, LISCIO, N=np.tile(su, (3, len(a), 1)), dritto=True, dove='dentro')
    s.lume(lume, forza, (1., .50, .17))
def spalle(s, w, h, z0, z1, c=0x9a9082):
    """Le quattro facce dentro lo spessore di un vano."""
    for P, n in (([(-w / 2, 0), (-w / 2, h)], (1, 0, 0)), ([(w / 2, 0), (w / 2, h)], (-1, 0, 0)), ([(-w / 2, h), (w / 2, h)], (0, -1, 0)), ([(-w / 2, 0), (w / 2, 0)], (0, 1, 0))): s.griglia(np.array([[(p[0], p[1], q) for q in (z0, z1)] for p in P]), rgb(c), CONCIO, N=np.tile(V(*n), (2, 2, 1)), dritto=True)
def torre(A, seme=1):
    s = Opera(A, seme); FER = ((.8, 2.6), (2.4, 3.4), (-.6, 3.8), (1.6, 4.), (3.6, 2.2)); VANI = [(a, y, .17, .8) for a, y in FER]; interno(s, 1.14, .9, 4.95, VANI, (0, 3.2, 0), 1.6); s.tondo([(1.80, -.3), (1.75, .5), (1.60, .6), (1.42, 4.6), (1.78, 5.1), (1.78, 5.45)], 0xa69f93, MURO, s.lati(80, 16), buchi=VANI); s.tondo([(1.44, 5.45), (1.44, 5.2)], 0x8a8378, MURO, s.lati(80, 16), giro=(0, TAU)); a = np.linspace(0, TAU, s.lati(80, 16) + 1); s.griglia(np.stack([np.stack([np.sin(a) * r, 0 * a + 5.45, np.cos(a) * r], -1) for r in (1.78, 1.40)]), rgb(0x9a9388), CONCIO, verso=su, N=np.tile(su, (2, len(a), 1))); merli(s, 5.44, 1.60, 9, (.62, .62, .36)); impalcato(s, 1.44, 5.36)
    with s.at(0, .06, 1.90):
        for e in (-1, 1): [s.pietra((e * .60, i * .3, -.14), (.36 if i % 2 else .28, .29, .50), PIETRA) for i in range(5)]
        s.box((0, 0, -.24), (.9, 1.56, .36), 0x141210, LISCIO, smusso=0); s.pietra((0, 1.5, -.12), (1.5, .3, .52), 0xb0a89a)
        with s.at(0, 0, .10): s.porta(.78, 1.44, gradino=False)
        [s.pietra((e * .4, -.24, .42), (.78, .22, .5), PIETRA) for e in (-1, 1)]
    for a, y in FER:
        r = 1.6 - (y + .4 - .6) / 4 * .18
        with s.at(math.sin(a) * r, y, math.cos(a) * r, a): s.feritoia(aperta=True); spalle(s, .17, .8, .03, 1.13 - r)
    s.pal((0, 5.3, 0), [(.1, 0), (.09, .4), (.055, 4.6)], TRAVE, LEGNO, s.lati(20, 7)); s.palla((0, 9.95, 0), .13, rgb(0xd8b25a), ORO, s.lati(24, 8)); s.lanterna((.85, 5.42, .5), 1.1); s.lanterna((.95, 1.55, 1.72), .8); s.trave((.95, 2.02, 1.0), (.95, 2.02, 1.8), .035, .035, FERRAIO, FERRO); return s

def bandiera(s, p, L, H, seme=1):
    """Nera, con il teschio dipinto, tesa dal vento."""
    import os; os.environ.setdefault('TESSERA', '512'); import tessere
    a, b = tessere.teschio(256); n, m = (150, 96) if s.A else (27, 17); U, W = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m)); X = (U - .5) * L / H * 1.15; i = np.clip(((X + .5) * 256).astype(int), 0, 255); j = np.clip((W * 256).astype(int), 0, 255); den = (np.abs(X) < .5); ink, bu = a[j, i] * den, b[j, i] * den; C = rgb(0x16171b) * (1 - ink)[..., None] + rgb(0xeee4cc) * (ink * (1 - bu))[..., None]; on = .16 * np.sin(U * 9 - W * 1.5) * U ** .7 + .05 * np.sin(U * 19 + W * 4) * U; P = np.stack([p[0] + on, p[1] + W * H - U ** 2 * .22 - .02 * np.sin(U * 9), p[2] + U * L * .96], -1); N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N = unit(N)
    G, O = np.stack([U * L, W * H], -1), np.zeros((*U.shape, 2)); j = np.nonzero(ink.max(1) > .02)[0]; i = np.nonzero(ink.max(0) > .02)[0]; r0, r1, c0, c1 = max(j[0] - 1, 0), min(j[-1] + 1, m - 1), max(i[0] - 2, 0), min(i[-1] + 2, n - 1); E = [0, m - 1]
    # nella versione leggera i riquadri fitti stanno solo sotto il disegno: il nero attorno ne chiede pochi
    Z = [(np.arange(m), np.arange(n))] if s.A else [(E, np.arange(c0 + 2)), (np.unique(np.r_[0, np.arange(r0, r1 + 1), m - 1]), np.arange(c0, c1 + 1)), (E, np.arange(c1 - 1, n))]  # si sovrappongono di una colonna: accostati, dalla curva passerebbe luce
    for e in (1, -1):
        for r_, c_ in Z:
            if len(c_) > 1: w = np.ix_(r_, c_); s.griglia((P + N * e * .004)[w], C[w], TELA, N=(N * e)[w], grana=G[w], stoffa=O[w], dritto=True)
def fortino(A, seme=1):
    s = Opera(A, seme); r = np.random.RandomState(3); k = Creta(); k.uovo((0, -.5, 0), (4.0, 1.5, 4.0), .5)
    for i in range(13): a = i / 13 * TAU + r.rand() * .3; g = .75 + r.rand() * .65; k.uovo((math.sin(a) * 3.5, r.rand() * .45 - .2, math.cos(a) * 3.5), (g * 1.1, g * .85, g), .18)
    s.roccia(k, 0x7d7871, .07 if A else .10, 1500, .8, 5, morbida=True)
    # dentro c'è una stanza vera: pavimento, affusti e un lume appeso; fuori si vede solo la canna che esce dal vano
    CANNONI = [(i / 8 * TAU, 3.62, .94, 1.) for i in range(8)]; FER = [(i / 4 * TAU + .39, 5., .2, .66) for i in range(4)]; interno(s, 2.25, 3.44, 5.75, CANNONI + FER, (0, 5.05, 0), 20., 3.52); impalcato(s, 2.25, 3.5)
    if A: s.lanterna((0, 4.95, 0), 1.3); s.tubo([(0, 5.62, 0), (0, 5.75, 0)], .012, rgb(FERRAIO), FERRO, 8); [s.trave((-2.2, 5.66, z), (2.2, 5.66, z), .16, .16) for z in (-1.3, -.45, .45, 1.3)]
    if A:  # palle, polvere, calcatoi: quello che serve a chi carica
        s.pal((.12, 4.08, -.2), [(.05, 0), (.05, .02), (.035, .03), (.033, .14), (.004, .16)], 0xe9dcc0, LISCIO, 12); s.palla((.12, 4.265, -.2), (.014, .035, .014), rgb(0xffb040), LISCIO, 10, dove='fiamma'); s.lume((.12, 4.32, -.2), 8., (1., .50, .17))
        s.botte((.12, 3.5, -.2), .62); s.botte((-.42, 3.5, .22), .55)
        for i in range(8):
            with s.at(0, 3.5, 0, (i + .5) / 8 * TAU):
                for j, (x, y) in enumerate(((-.13, .1), (.13, .1), (0, .3))): s.palla((x, y, 1.98), .125, rgb(0x2c2d31), FERRO, 20)
                s.tubo([(.30, .02, 1.9), (.34, 1.9, 2.17)], .022, rgb(0x8a6444), LEGNO, 8); s.pal((.34, 1.86, 2.16), [(.07, 0), (.075, .03), (.075, .2), (.06, .23)], 0x5a4030, LEGNO, 16)
    s.tondo([(3.15, .5), (2.95, 1.6), (2.72, 1.7), (2.64, 3.15), (2.74, 3.2), (2.74, 3.36), (2.62, 3.4), (2.55, 5.8), (3.1, 6.5), (3.1, 7.)], 0xa69f93, MURO, s.lati(110, 20), piede=.6, buchi=CANNONI + FER); s.tondo([(2.6, 7.), (2.6, 6.8)], 0x8a8378, MURO, s.lati(90, 20)); a = np.linspace(0, TAU, s.lati(90, 20) + 1); s.griglia(np.stack([np.stack([np.sin(a) * q, 0 * a + 7., np.cos(a) * q], -1) for q in (3.1, 2.56)]), rgb(0x9a9388), CONCIO, verso=su, N=np.tile(su, (2, len(a), 1))); merli(s, 7., 2.84, 12, (.86, .85, .48)); impalcato(s, 2.6, 6.94)
    for i in range(8):
        with s.at(0, 0, 0, i / 8 * TAU):
            with s.at(0, 3.62, 2.60):
                for e in (-1, 1): s.pietra((e * .60, -.02, 0), (.26, .54, .34), PIETRA); s.pietra((e * .62, .52, 0), (.30, .5, .34), PIETRA)
                s.pietra((0, 1., .01), (1.5, .26, .36), 0xb0a89a); s.pietra((0, -.2, .02), (1.3, .2, .4), 0xb0a89a); spalle(s, .94, 1., .14, -.36)
            s.affusto((0, 3.5, 1.62), 0, 2.95, 1.02)
    for i in range(4):
        a = i / 4 * TAU + .39
        with s.at(math.sin(a) * 2.58, 5., math.cos(a) * 2.58, a): s.feritoia(.2, .66, True); spalle(s, .2, .66, .03, -.34)
    with s.at(0, 1.5, 2.80):
        for e in (-1, 1): [s.pietra((e * .72, i * .34, -.02), (.40 if i % 2 else .3, .33, .36), PIETRA) for i in range(5)]
        s.box((0, 0, -.16), (1.1, 1.72, .2), 0x0b0b0d, LISCIO, smusso=0); s.pietra((0, 1.68, .02), (1.9, .32, .4), 0xb0a89a)
        with s.at(0, 0, .1): s.porta(1., 1.6, gradino=False)
        for q in range(5): s.pietra((0, -.26 - q * .26, .42 + q * .30), (1.5, .26, .36), PIETRA)
    s.lanterna((.98, 2.7, 3.02)); s.trave((.98, 3.28, 2.6), (.98, 3.28, 3.08), .04, .04, FERRAIO, FERRO); s.lanterna((1.4, 7., .9), 1.1)
    s.pal((0, 6.9, 0), [(.13, 0), (.12, .5), (.08, 6.2)], TRAVE, LEGNO, s.lati(20, 8)); s.palla((0, 13.15, 0), .13, rgb(0xd8b25a), ORO, s.lati(24, 8)); bandiera(s, (0, 11, .05), 3.4, 2.); return s

def molo(A, seme=1, y=1.4):
    s = Opera(A, seme); L, m = 17.8, 1.62; r = s.r
    for e in (-1, 1): s.trave((e * m * .62, y - .24, 0), (e * m * .62, y - .24, L), .24, .24, 0x5c4630, sopra=su)
    n = int(L / .30) if A else int(L / .44); st = L / n
    for i in range(n):
        with s.at(r.normal(0, .025), y - .1, (i + .5) * st, r.normal(0, .010)): s.box((0, r.uniform(0, .012), 0), (m * 2 + r.uniform(-.15, .15), .09, st - r.uniform(.01, .03)), s.tono([0xa98256, 0x9c764c, 0xb68f62, 0x8f6f4c][r.randint(4)], .1), lungo=0); [s.pal((x + r.normal(0, .02), .092, z), [(.012, 0), (.011, .004), (0, .006)], 0x3a2e28, FERRO, 6) for x in (-m * .62, m * .62) for z in (-.06, .06)] if A else None
    pali = []
    for i in range(6):
        z = .5 + i * 3.1; s.trave((-m - .22, y - .46, z), (m + .22, y - .46, z), .2, .2, 0x5c4630)
        for e in (-1, 1):
            h = y + .62 + r.rand() * .16; x = e * (m - .02); s.tubo([(x, -1.6, z), (x, .1, z), (x, h - .08, z), (x, h, z)], [.21, .20, .185, .12], np.array([rgb(0x2e3322), rgb(0x3c3a28), rgb(0x6a5039), rgb(0x7a6048)]), SCORZA, s.lati(24, 8)); pali.append((x, h, z)); q = np.linspace(0, TAU * 4, 90 if A else 9); s.tubo(np.stack([x + np.sin(q if A else q / 4) * .215, y + .30 + np.linspace(0, .15 if A else .0, len(q)), z + np.cos(q if A else q / 4) * .215], 1), .022 if A else .06, rgb(0xcbb68c), CORDA, s.lati(8, 4), tappi=False)
            s.trave((e * m * .9, -.2, z), (-e * m * .3, y - .5, z), .10, .12, 0x4c3a28)
    for i in range(2, len(pali)): a, b = pali[i - 2], pali[i]; s.corda_((a[0], y + .42, a[2]), (b[0], y + .42, b[2]), .028, .30)
    for e in (-1, 1): x, z = e * (m - .02), L - .35; s.tubo([(x, y - .3, z), (x, y + 1.95, z)], [.07, .05], rgb(TRAVE), LEGNO, s.lati(16, 6)); s.trave((x, y + 1.9, z), (x, y + 1.9, z + .34), .05, .05); s.lanterna((x, y + 1.30, z + .30))
    s.botte((-m + .55, y, 2.4), .9); s.cassetta((m - .6, y, 3.4), .62, .3)
    for k in range(5 if A else 2): q = np.linspace(0, TAU, 40 if A else 9); s.tubo(np.stack([m - .6 + np.sin(q) * (.30 - k * .03), y + .03 + 0 * q + k * (.045 if A else .08), 8.2 + np.cos(q) * (.30 - k * .03)], 1), .025 if A else .045, rgb(0xc2ab7c), CORDA, s.lati(8, 4), tappi=False)
    return s

def scalo(A, seme=1):
    """Una nave sullo scalo: taccate, chiglia, ordinate doppie, corbe, fasciame a metà e puntelli."""
    s = Opera(A, seme); H = 5.4; r = s.r; B = lambda z: 2.15 * np.sqrt(np.maximum(0, 1 - (np.asarray(z, float) / (H + .3)) ** 2)); pende = lambda z: -.035 * z
    with s.at(0, .20, 0, 0, .035):
        for z in np.arange(-5, 5.1, 1.25): s.box((0, -.42, z), (5.6, .30, .36), TRAVE); s.box((0, -.12, z), (.7, .22, .34), 0x7a5c3e); s.box((0, .10, z), (.5, .10, .30), 0x8d6d4a)
        for e in (-1, 1): s.trave((e * 1.25, -.05, -6.4), (e * 1.25, -.05, 6.), .3, .16, 0x6d5138)
        s.trave((0, .42, -H), (0, .42, H), .28, .42, 0xa07848); s.trave((0, .72, -H + .2), (0, .72, H - .2), .22, .16, 0x9a7042)
        for P in ([(0, .40, H - .1), (0, .7, H + .25), (0, 1.4, H + .52), (0, 2.3, H + .76), (0, 3.4, H + .95)], [(0, .4, -H + .1), (0, 1.6, -H - .1), (0, 3.2, -H - .3)]): 
            Q = V(*P); [s.trave(Q[i], Q[i + 1] + unit(Q[i + 1] - Q[i]) * .05, .26, .32, 0xa07848, sopra=V(0, 0, 1)) for i in range(len(Q) - 1)]
        def ordinata(z, e): t = np.linspace(0, 1, 16 if A else 5); b = float(B(z)); k = np.array([(0, .62), (.40, .70), (.74, .90), (.96, 1.35), (1.03, 1.85), (1.01, 2.4), (.97, 3.0)]); q = np.linspace(0, 1, 7); return np.stack([e * (np.interp(t, q, k[:, 0]) * b), np.interp(t, q, k[:, 1]) + .10 * (z / H) ** 2 * t * 3, 0 * t + z], 1)
        def lisca(P, w, h, c):
            T = unit(np.gradient(P, axis=0)); Z = V(0, 0, 1); O = np.cross(T, Z); G = np.stack([P + Z * w / 2 * a + O * h / 2 * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]); s.loft(G, c, LEGNO, tappi=True)
        for z in np.arange(-4.6, 4.8, .46 if A else .92):
            for e in (-1, 1):
                P = ordinata(z, e); lisca(P[: int(len(P) * .72)] + V(0, 0, .065), .12, .15, s.tono(ASSE, .1)); lisca(P[int(len(P) * .3):] - V(0, 0, .065), .12, .14, s.tono(0xa97e50, .1))
        for z in np.arange(-3.7, 3.8, 1.84): s.trave((-float(B(z)) * .98, 2.25, z), (float(B(z)) * .98, 2.25, z), .16, .18, 0x9a7042)
        # il fasciame arriva a metà
        for e in (-1, 1):
            for y, z0, z1 in ((.78, -5., 5.), (.98, -5, 4.9), (1.22, -5, 4.6), (1.48, -5, 3.8), (1.74, -5, 2.6), (2., -5, 1.4), (2.26, -5, .2), (2.52, -5, -1.2)):
                n = 26 if A else 8; Z = np.linspace(z0, z1, n); X = []
                for z in Z: P = ordinata(z, 1); X.append(np.interp(y, P[:, 1], P[:, 0]) + .10)
                X = np.array(X); y2 = np.minimum(y + .25, 2.95); X2 = np.array([np.interp(y2, ordinata(z, 1)[:, 1], ordinata(z, 1)[:, 0]) + .10 for z in Z]); f = lambda X, y, o: np.stack([e * (X + o), 0 * Z + y, Z], 1); G = np.stack([f(X, y, 0), f(X, y, .05), f(X2, y2 - .012, .05), f(X2, y2 - .012, 0), f(X, y, 0)]); s.loft(G, s.tono(0xb98f5e, .12), LEGNO, tappi=True)
            for z in (-3.4, -1.2, 1.2, 3.4): b = float(B(z)); s.trave((e * 3.7, -.2, z), (e * b * 1.06, 2.0, z), .15, .15); s.box((e * 3.7, -.22, z), (.5, .16, .4), TRAVE)
    s.catasta((4.9, 0, -2.6), .4, 3, 3.2); s.assi((-4.9, 0, 2.6), (.9, .07, 3.2), 5); s.botte((-4.7, 0, -.4), 1.); s.lanterna((4.2, .06, 1.6), 1.2)
    # l'asse per salire
    s.trave((-3.9, .1, -4.6), (-1.9, 2.9, -4.2), .07, .5, ASSE, sopra=V(1, .6, 0)); return s

def mulino(A, seme=1):
    s = Opera(A, seme)
    if A:
        with s.at(0, 6.6, 2.35, 0, 0, .35): pale(A, seme, s)
    s.tondo([(2.32, -.3), (2.26, .9)], PIETRA, MURO, s.lati(90, 16)); a = np.linspace(0, TAU, s.lati(90, 16) + 1); s.griglia(np.stack([np.stack([np.sin(a) * q, 0 * a + .9, np.cos(a) * q], -1) for q in (2.27, 2.1)]), rgb(0xa09888), CONCIO, verso=su, N=np.tile(su, (2, len(a), 1))); s.tondo([(2.18, .9), (1.6, 6.)], 0xe8dfca, INTONACO, s.lati(90, 16), piede=.72)
    # il tetto a cono di coppi, su una corona di travi
    s.pal((0, 5.86, 0), [(1.62, 0), (1.80, .02), (1.80, .16), (1.62, .18)], TRAVE, LEGNO, s.lati(72, 16), tappi=False); c = rgb(0x86503a); prof = [(1.98, 5.92), (1.62, 6.62), (.95, 7.35), (.05, 8.)]
    if A:
        q = s.coppo(); lu = np.r_[0, np.linalg.norm(np.diff(prof, axis=0), axis=1).cumsum()]; f = lambda t: (np.interp(t, lu, [p[0] for p in prof]), np.interp(t, lu, [p[1] for p in prof])); s.tondo([(p[0] - .06, p[1] - .02) for p in prof], 0x3a2a20, LISCIO, 60, piede=1.); righe = int(lu[-1] / .30)
        for i in range(righe):
            t = i * .30 - .04; R, y = f(max(0, t)); R2, y2 = f(min(lu[-1], t + .4)); n = max(5, int(TAU * R / .235)); an = (np.arange(n) + (i % 2) * .5) / n * TAU; giu = unit(V(R - R2, y - y2)); W = TAU * R / n
            for sotto in (True, False): b = an + (math.pi / n if sotto else 0); sg = -1 if sotto else 1; ta = np.stack([np.cos(b), 0 * b, -np.sin(b)], -1); up = np.stack([-np.sin(b) * giu[0], 0 * b - giu[1], -np.cos(b) * giu[0]], -1); no = np.stack([np.sin(b) * -giu[1], 0 * b + giu[0], np.cos(b) * -giu[1]], -1); M = np.stack([ta * W * .56 * sg, up * .40 - no * .04, no * W * .5 * sg], -1); s.stampa(q, M, np.stack([np.sin(b) * R, 0 * b + y, np.cos(b) * R], -1) + no * (.05 if not sotto else .055), c * s.r.uniform(.72, 1.25, n)[:, None], 33)
        s.palla((0, 8.02, 0), (.16, .12, .16), c, 33, 20)
    else: s.tondo(prof, c * 1.12, COPPI, 16, piede=1.)
    s.pal((0, 8., 0), [(.05, 0), (.03, .5), (.06, .55), (0, .66)], FERRAIO, FERRO, s.lati(16, 5))
    with s.at(0, .1, 2.34):
        for e in (-1, 1): [s.pietra((e * .66, i * .32, -.16), (.36 if i % 2 else .28, .31, .50), PIETRA) for i in range(5)]
        s.box((0, 0, -.22), (1.02, 1.62, .32), 0x100e0c, LISCIO, smusso=0); s.pietra((0, 1.60, -.10), (1.7, .28, .40), 0xb0a89a)
        with s.at(0, 0, .10): s.porta(.92, 1.54, gradino=False)
        [s.pietra((e * .46, -.26, .42), (.9, .24, .5), PIETRA) for e in (-1, 1)]
    for a, y in ((1.4, 2.4), (-1.3, 3.6), (.45, 4.0), (3.1, 2.8)):
        R = 2.18 - (y + .3 - .9) / 5.1 * .58
        with s.at(math.sin(a) * (R + .13), y, math.cos(a) * (R + .13), a, -.10): s.box((0, 0, -.16), (.5, .65, .05), 0x0c0a0a, LISCIO, smusso=0); s.finestra(.5, .65, None)
    s.trave((0, 6.6, .3), (0, 6.6, 2.35), .34, .34); s.box((0, 6.32, 1.7), (.7, .2, .3), TRAVE)
    for x, y, z in ((2.55, 0, 1.), (3.15, 0, .5), (2.7, 0, .05), (2.85, .5, .55)): s.sacco((x, y, z), 0xd8c59a)
    s.pietra((-2.9, 0, .9), (.2, .2, .2), PIETRA)
    with s.at(-2.72, .72, .75, -1.2, math.pi / 2 - .22): s.pal((0, -.12, 0), [(.74, 0), (.76, .02), (.76, .20), (.72, .22), (.14, .222), (.13, .10)], 0xb8b0a0, CONCIO, s.lati(48, 14))
    return s
def pale(A, seme=1, s=None):
    """Le pale: girano, quindi stanno in un pezzo a parte con il perno nello zero."""
    s = s or Opera(A, seme)
    for i in range(4):
        with s.at(0, 0, 0, 0, 0, i * math.pi / 2):
            s.trave((0, .0, 0), (0, 4.7, 0), .14, .17, TRAVE)
            with s.at(0, 0, 0, .16):
                for k in range(13 if A else 7): s.trave((-.05, .95 + k * (.295 if A else .58), 0), (1.05, .95 + k * (.295 if A else .58), 0), .04, .05, ASSE2)
                for x in (.52, 1.03) if A else (1.03,): s.trave((x, .9, 0), (x, 4.6, 0), .045, .05, ASSE2)
                n, m = (12, 40) if A else (3, 5); U, W = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m)); P = np.stack([.07 + U * .93, 1. + W * 3.5, .045 + .05 * np.sin(U * math.pi) * (1 + (.4 * np.sin(W * 13 * math.pi) if A else 0))], -1); s.griglia(P, rgb(0xefe5cc), TELA, verso=V(0, 0, 1), doppia=True, grana=np.stack([U * .93, W * 3.5], -1))
    s.tornio((0, 0, 0), (0, 0, 1), [(.05, -.22), (.30, -.12), (.30, .12), (.14, .16), (.10, .26), (0, .27)], rgb(ASSE2), LEGNO, s.lati(32, 8)); s.tornio((0, 0, 0), (0, 0, 1), [(.305, -.10), (.315, -.09), (.315, -.04), (.305, -.03)], rgb(FERRAIO), FERRO, s.lati(32, 8), tappi=False); return s

def alambicco(s, x, z):
    A = s.A; c = rgb(RAME); R = lambda *p: s.pal((0, 0, 0), p, c, ORO, s.lati(64, 14), tappi=False)
    with s.at(x, 0, z):
        s.tondo([(1., -.2), (.95, .4)], 0x9a9284, MURO, s.lati(48, 14), piede=.6); s.pal((0, .38, 0), [(.96, 0), (.5, .02)], 0x3a332c, CONCIO, s.lati(48, 14), tappi=False)
        with s.at(0, .0, .93): s.box((0, .02, -.02), (.5, .32, .08), 0x0c0909, LISCIO, smusso=0); s.braci((0, .06, .0), .4, .16, .35); [s.pietra((e * .33, 0, .02), (.18, .36, .16), 0x8f887d) for e in (-1, 1)]; s.pietra((0, .33, .02), (.84, .12, .18), 0x8f887d)
        with s.at(0, .4, 0):
            T = np.array([.16, .3, .75, 1, 1, 1, 1, 1, 1, 1, 1, 1]); P = [(.80, 0), (.92, .10), (.985, .32), (.965, .60), (.90, .86), (.79, 1.05), (.62, 1.24), (.45, 1.42), (.31, 1.60), (.235, 1.78), (.21, 1.98), (.205, 2.2)]; 
            if A:
                # il rame battuto: piccoli colpi di martello
                y = np.linspace(0, 2.2, 150); rr = np.interp(y, [p[1] for p in P], [p[0] for p in P]); [rr.__setitem__(slice(1, -1), (rr[:-2] + 2 * rr[1:-1] + rr[2:]) / 4) for _ in range(12)]; a = np.linspace(0, TAU, 193); Y = y[:, None] * np.ones(193); col = np.floor(Y / .075); b = a[None] + col * .37; k = .0035 * (np.cos(b * 48) * np.cos((Y / .075 % 1 - .5) * math.pi) ** 2); k[:, -1] = k[:, 0]; Q = np.stack([np.sin(a) * (rr[:, None] + k), Y, np.cos(a) * (rr[:, None] + k)], -1); s.griglia(Q, c * (np.interp(y, [p[1] for p in P], T)[:, None, None] * np.ones((1, 193, 1))), ORO, verso=None)
            else: s.tubo(np.array([(0, p[1], 0) for p in P]), [p[0] for p in P], c * T[:, None], ORO, 14, tappi=False)
            s.pal((0, 0, 0), [(.225, 1.92), (.29, 2.02), (.31, 2.16), (.26, 2.30), (.17, 2.40), (0, 2.45)], c, ORO, s.lati(40, 10))
            for y, r in ((.86, .905), (1.76, .245)):
                s.pal((0, y, 0), [(r + .01, -.045), (r + .03, -.03), (r + .02, .03), (r, .045)], 0xa85c30, ORO, s.lati(64, 14), tappi=False)
                if A: [s.palla((math.sin(q) * (r + .028), y, math.cos(q) * (r + .028)), .017, rgb(0xe09a60), ORO, 8) for q in np.arange(24 if r > .5 else 9) / (24 if r > .5 else 9) * TAU]
            with s.at(0, .52, .94, 0, math.pi / 2): s.pal((0, 0, 0), [(.2, -.03), (.2, .05), (.14, .075), (0, .08)], 0xb0622f, ORO, s.lati(32, 10))
            s.trave((-.68, .18, .62), (-.86, .18, .78), .05, .05, 0xd8a850, ORO)
        n = 40 if A else 8; k = V((0, 2.75, 0), (.06, 3., .03), (.3, 3.16, .12), (.62, 3.0, .24), (.9, 2.55, .36), (1.07, 2., .48), (1.15, 1.5, .56), (1.15, .95, .60)); t = np.linspace(0, 7, n); s.tubo(np.stack([np.interp(t, np.arange(8), k[:, j]) for j in range(3)], 1), .165 - np.linspace(0, 1, n) * .10, c, ORO, s.lati(24, 6), tappi=False); s.botte((1.15, 0, .6), 1.1)
def distilleria(A, seme=1):
    s = Opera(A, seme); bottega(s, 8.4, 5.2, 3.9, 0xb8765a, 0x6b4a3c, MATTONI, [((-1.7, 0, 1.5, 2.2), 'p'), ((-3.3, 1., .7, 1.), 'f'), ((1.2, 1.4, .8, 1.), 'f'), ((3., 1.4, .8, 1.), 'f')], ROSSI); ciminiera(s, -3, -1.5, 9.6, 0xa8644c, ROSSI); alambicco(s, 1, 4); alambicco(s, 3.3, 4); s.lanterna((-.62, 2.1, 2.92)); s.trave((-.62, 2.66, 2.6), (-.62, 2.66, 3.), .04, .04, FERRAIO, FERRO); s.botte((-3.6, 0, 3.6), 1.05); s.botte((-2.9, 0, 3.9), 1.05); return s

def segheria(A, seme=1):
    s = Opera(A, seme); r = s.r
    for x in (-3.8, 0, 3.8):
        for z in (-2.3, 2.3): s.box((x, -.3, z), (.32, 3.7, .32), TRAVE, lungo=1); s.pietra((x, -.3, z), (.6, .42, .6), PIETRA)
        s.trave((x, 3.30, -2.38), (x, 3.30, 2.38), .20, .24); s.trave((x, 3.5, 0), (x, 5., 0), .18, .18)
    for z in (-2.3, 2.3):
        s.trave((-4.2, 3.33, z), (4.2, 3.33, z), .24, .26)
        for x in (-3.8, 0, 3.8): [s.trave((x, 2.5, z), (x + e * .8, 3.35, z), .12, .14, sopra=V(0, 0, 1)) for e in (-1, 1) if abs(x + e * .9) < 4]
    s.capanna(8.2, 4.8, 3.55, 1.7, 0x9a7c48, None, .6, 'scandole'); n = 24 if A else 10
    for i in range(n): s.box((-4.1 + (i + .5) * 8.2 / n, -.05, 0), (8.2 / n - .012, .15, 5.), s.tono(ASSE2, .14), lungo=2)
    s.catasta((-1.9, .1, -.6), math.pi / 2, 4, 3.4); s.assi((3.2, 0, 4.7), (3., .1, 1.1), 7); s.lanterna((0, 2.35, 2.62)); s.trave((0, 2.93, 2.4), (0, 2.93, 2.72), .04, .04, FERRAIO, FERRO)
    with s.at(-1.35, 0, 4.25, .06):  # il tronco sui cavalletti e la sega a telaio
        for x in (-1.9, 1.9):
            for e in (-1, 1): s.trave((x, .0, e * .74), (x, 1.44, e * .14), .14, .14, sopra=V(1, 0, 0))
            s.trave((x, 1.34, -.48), (x, 1.34, .48), .16, .13); s.trave((x, .55, -.52), (x, .55, .52), .08, .1, ASSE2)
        s.tronco((-2.35, 1.70, 0), (.35, 1.70, 0), .3)
        for e in (-1, 1):  # le due metà già segate
            a = np.linspace(0, math.pi, 16 if A else 6); pr = np.stack([np.cos(a) * .3, np.sin(a) * .3 * e + e * .028], -1); G = np.stack([np.stack([0 * pr[:, 0] + x, 1.70 + pr[:, 0], pr[:, 1]], -1) for x in (.35, 2.35)], 1); s.griglia(G, s.tono(0x7d5e40), SCORZA, N=np.stack([np.stack([0 * a, np.cos(a), np.sin(a) * e], -1)] * 2, 1), grana=np.stack([G[..., 0], a[:, None] * .3 * np.ones(2)], -1), dritto=True); s.griglia(np.array([[(.35, 1.40, e * .028), (2.35, 1.40, e * .028)], [(.35, 2., e * .028), (2.35, 2., e * .028)]]), rgb(0xdcb684), LEGNO, verso=V(0, 0, -e), N=np.tile(V(0, 0, -e), (2, 2, 1))); R = G[:, 1]; s.metti(np.r_[[R.mean(0)], R], np.tile(V(1, 0, 0), (len(R) + 1, 1)), [(0, i, i + 1, i + 1) if e < 0 else (0, i + 1, i, i) for i in range(1, len(R))], rgb(0xd9b27c), np.zeros((len(R) + 1, 2)), LISCIO)
        s.box((1.7, 1.86, 0), (.12, .24, .06), 0xc8a068); s.box((.32, .78, 0), (.11, 1.94, .008), 0xa4aab0, FERRO, smusso=0, lungo=1); m = 60 if A else 20
        for i in range(m): y = .84 + i * 1.8 / m; [s.metti([(.265, y, e * .004), (.265, y + 1.8 / m * .95, e * .004), (.225, y + .02, e * .003)], np.tile(V(0, 0, e), (3, 1)), [(0, 2, 1, 1)] if e > 0 else [(0, 1, 2, 2)], rgb(0xb8bec4), np.zeros((3, 2)), FERRO) for e in (-1, 1)]
        for e in (-1, 1): s.box((.32, .78, e * .46), (.075, 1.94, .06), ASSE, lungo=1)
        for y in (.72, 2.67): s.box((.32, y, 0), (.1, .1, 1.2), 0x9a7146, lungo=2); [s.tubo([(.07, y + .05, e * .55), (.57, y + .05, e * .55)], .022, rgb(ASSE2), LEGNO, s.lati(12, 5)) for e in (-1, 1)]
        n = 34; a = np.linspace(0, TAU, n + 1); R = np.linspace(1, 0, 14 if A else 4); s.griglia(np.stack([np.stack([.35 + np.sin(a) * k * (.8 + .06 * np.sin(5 * a)), .24 * (1 - k) ** 1.2 * np.ones(n + 1) - .01, np.cos(a) * k * .6], -1) for k in R]), rgb(0xe0bd88), TERRA, verso=su)
    for e in (0,):
        with s.at(3.86, .75, 2.49, 0, 0, -math.pi / 2): s.box((-.75, .1, 0), (1.5, .15, .008), 0xa4aab0, FERRO, smusso=0); [s.tubo([(x, .1, 0), (x, .44, 0)], .024, rgb(ASSE), LEGNO, s.lati(12, 5)) for x in (-1.47, -.03)]
    return s

def riva_fonte(a): a = np.asarray(a, float); return 4.3 + .5 * np.sin(a * 2 + .6) + .32 * np.sin(a * 3 + 2.1) + .14 * np.sin(a * 5 + .4)
def pozzo(s):
    s.tondo([(1.12, -.3), (1.08, .9)], PIETRA, MURO, s.lati(64, 14), piede=.6); a = np.linspace(0, TAU, s.lati(64, 14) + 1)
    if s.A: n = 13; [s.__class__.pietra(s, (0, 0, 0), (1e-4, 1e-4, 1e-4)) if False else None for _ in ()]
    if not s.A: s.tondo([(1.14, .86), (1.13, 1.03), (.76, 1.03), (.76, .86)], 0xb0a89a, CONCIO, 14)  # da vicino sono dodici pietre: qui un anello solo, perché sovrapposte lasciavano triangoli neri
    for i in range(12 if s.A else 0):
        with s.at(0, 0, 0, i / 12 * TAU): s.pietra((0, .86, .94), (.50, .16, .36), 0xb0a89a)
    s.tondo([(.78, .95), (.76, .2)], 0x6a645a, MURO, s.lati(64, 14)); s.pal((0, .3, 0), [(.78, 0), (0, .001)], 0x143a44, VETRO, s.lati(48, 14))
    for e in (-1, 1): s.box((e * 1.05, .3, 0), (.17, 2.55, .17), TRAVE, lungo=1); s.trave((e * 1.05, 2.2, 0), (e * 1.05, 2.8, .52), .09, .1, sopra=V(1, 0, 0)); s.trave((e * 1.05, 2.2, 0), (e * 1.05, 2.8, -.52), .09, .1, sopra=V(1, 0, 0))
    s.capanna(2.1, 1.5, 2.8, .75, 0x86503a, None, .3); s.trave((-1.25, 2.2, 0), (1.25, 2.2, 0), .15, .15); s.tubo([(1.25, 2.2, 0), (1.42, 2.2, 0), (1.42, 1.9, 0), (1.62, 1.9, 0)], .02, rgb(FERRAIO), FERRO, s.lati(10, 4)); q = np.linspace(0, TAU * 6, 120 if s.A else 7); s.tubo(np.stack([np.linspace(-.25, .25, len(q)), 2.2 + np.cos(q if s.A else q / 6) * .1, np.sin(q if s.A else q / 6) * .1], 1), .018 if s.A else .06, rgb(0xc2ab7c), CORDA, s.lati(8, 3), tappi=False); s.corda_((0, 2.1, .1), (0, 1.62, .1), .016)
    with s.at(0, 1.2, .1): s.pal((0, 0, 0), [(.16, 0), (.21, .32), (.19, .32), (.15, .05), (0, .05)], 0x96663a, LEGNO, s.lati(32, 9)); [s.pal((0, y, 0), [(.165 + y * .155, 0), (.17 + y * .155, .035)], FERRAIO, FERRO, s.lati(32, 9), tappi=False) for y in (.05, .24)]; q = np.linspace(0, math.pi, 14 if s.A else 4); s.tubo(np.stack([np.cos(q) * .21, .31 + np.sin(q) * .16, 0 * q], 1), .009, rgb(FERRAIO), FERRO, s.lati(8, 3), tappi=False)
def fonte(A, seme=1):
    """Lo specchio d'acqua fra i sassi, il pozzo e le botti. L'acqua che si muove la mette il gioco."""
    s = Opera(A, seme); r = np.random.RandomState(4); W = 1.15; P = lambda a, k: (math.sin(a) * float(riva_fonte(a)) * k * W, math.cos(a) * float(riva_fonte(a)) * k); a = np.linspace(0, TAU, s.lati(120, 28) + 1); R = riva_fonte(a); C = [(1.04, .02, 0x6a6248), (.98, -.02 if A else .10, 0x5f7f68), (.80, -.10 if A else .13, 0x37848c), (.42, -.22 if A else .15, 0x246674), (0.001, -.25 if A else .16, 0x1c5564)]; s.griglia(np.stack([np.stack([np.sin(a) * R * k * W, 0 * a + y, np.cos(a) * R * k], -1) for k, y, _ in C]), np.stack([rgb(c) * np.ones((len(a), 1)) for *_, c in C]), TERRA if A else LISCIO, verso=su, N=np.tile(su, (5, len(a), 1)))
    if A: s.griglia(np.stack([np.stack([np.sin(a) * R * k * W, 0 * a + .12, np.cos(a) * R * k], -1) for k in (1.0, .001)]), rgb(0x2a6a70), 34, verso=su, N=np.tile(su, (2, len(a), 1)))
    for i in range(64 if A else 40):
        b = (i + r.rand() * .7) / (64 if A else 40) * TAU; g = .15 + r.rand() ** 2 * .36; x, z = P(b, 1.03 + r.rand() * .05 + g * .06)
        if math.hypot(x - 6, z - 2.6) > 1.6: s.sassi([(x, g * .35, z, g)], [0x99948a, 0x7f8276, 0x8a8068][i % 3])
    for i in range(170 if A else 24): g = .035 + r.rand() * .06; b, k = r.rand() * TAU, .93 + r.rand() * .22; x, z = P(b, k); s.sassi([(x, .10 if k < 1.02 else g * .3, z, g * (1 if A else 1.6))], 0xa39c8c if i % 2 else 0x77736a)
    for i in range(15):  # ninfee
        b = (4.4 if i < 9 else .9) + (r.rand() - .5) * 1.3; x, z = P(b, .52 + r.rand() * .32); g = .22 + r.rand() * .18; t = r.rand() * 6 + np.linspace(.25, TAU - .25, 30 if A else 9); y = .15 if A else .23; c = rgb([0x5d8f3c, 0x4b7d38, 0x7a9a42][i % 3]); k = [0, .5, .92, 1.] if A else [0, 1.]; s.griglia(np.stack([np.stack([x + np.sin(t) * g * q, y + 0 * t + (.02 if q > .95 else 0) + .004 * np.sin(t * 9), z + np.cos(t) * g * q], -1) for q in k][::-1]), c, 0, verso=su, N=np.tile(su, (len(k), len(t), 1)))
        if i % 4 == 1:
            for q in range(22 if A else 9): e = q * 2.4; o, u = (.19 - q * .006, .05 + q * .007) if A else ((.17, .1) if q < 5 else (.09, .17)); d = V(math.sin(e), 0, math.cos(e)); l = V(d[2], 0, -d[0]); p = V(x, y + .02, z); G = np.array([[p, p + d * .01], [p + d * o * .55 + su * u * .5 - l * .035, p + d * o * .55 + su * u * .5 + l * .035], [p + d * o + su * u, p + d * o * .99 + su * u]]); s.griglia(G, rgb(0xf4b8c8 if i % 8 == 1 else 0xfaf3ea) * np.array([.8, 1, 1.1])[:, None, None] * np.ones((3, 2, 1)), 0, verso=su + d * .2, doppia=True)
    for i in range(46 if A else 16):  # canne sull'acqua
        b = 2.6 + r.rand() * 2.2; x, z = P(b, .88 + r.rand() * .1); h = .8 + r.rand() * .8; l = r.normal(0, .15, 2); t = np.linspace(0, 1, 8 if A else 3); Q = np.stack([x + l[0] * t ** 2, h * t, z + l[1] * t ** 2], 1); d = unit(V(l[1] + .01, 0, -l[0])); s.griglia(np.stack([Q - d * (.022 * (1 - t ** 3))[:, None], Q + d * (.022 * (1 - t ** 3))[:, None]], 1), rgb(0x7c9a44) * np.linspace(.6, 1.1, len(t))[:, None, None] * np.ones((1, 2, 1)), 0, doppia=True)
        if i % 3 == 0: s.pal(Q[-2], [(.004, -.1), (.03, 0), (.034, .16), (.02, .21), (.004, .22), (.003, .30)], 0x6b4426, 0, s.lati(12, 4))
    with s.at(6, 0, 2.6): pozzo(s)
    s.botte((4.6, 0, 4.9)); s.botte((5.4, 0, 5.1)); s.lanterna((7.2, .95, 2.6), 1.) if False else None; s.lanterna((6., 1.0, 3.62), .9); return s

GALL = dict(m=1.5, h=3.1, da=1.7, a=-4.6)
sale = lambda z: max(0, GALL['da'] + .6 - z) * .09
def miniera(A, seme=1, oro=False):
    """Un'altura di roccia vera da ogni lato, con la galleria puntellata, i binari e il minerale."""
    s = Opera(A, seme); m, h = GALL['m'], GALL['h']; k = Creta(); r = np.random.RandomState(6)
    for c, g in (((0, .8, -5.4), (6.6, 5.6, 4.4)), ((-5.2, .2, -3.4), (3.8, 4.2, 3.6)), ((5.4, 0, -3.6), (3.9, 3.6, 3.6)), ((-2.3, 4, -3.2), (2.9, 2.2, 2.4)), ((2.4, 3.9, -3.1), (2.7, 2.1, 2.4)), ((-8.6, -.4, -4.4), (2.5, 2.2, 2.3)), ((8.6, -.5, -5), (2.7, 2.1, 2.5)), ((2.5, -.4, -9), (4.2, 2.9, 2.7)), ((-3.4, -.2, -8.4), (3., 3.1, 2.6)), ((-3.1, .4, .1), (1.9, 3.2, 2.2)), ((3.2, .3, 0), (2., 2.9, 2.1)), ((.2, 4.3, -.3), (2.8, 1.5, 1.9)), ((-4.6, -.3, 1.7), (1.4, 1.4, 1.2)), ((4.8, -.3, 1.5), (1.3, 1.1, 1.2))): k.uovo(c, g, .30)
    def vuota(P): return 0 * P[:, 0]
    k.osso((0, 1.2, 6), (0, 1.3, -4.4), 1.62, 1.6, (1, 1, 1), .12, togli=True); k.osso((-1.1, .3, 6), (-1.1, .5, -4.4), .75, .75, (1, 1, 1), .1, togli=True); k.osso((1.1, .3, 6), (1.1, .5, -4.4), .75, .75, (1, 1, 1), .1, togli=True); k.osso((0, 2.4, 6), (0, 2.5, -4.4), 1.0, 1.0, (1.5, 1, 1), .1, togli=True)
    s.roccia(k, 0x7f7a73, .11 if A else .17, 3400, 1.5, 3, morbida=True); n = 7
    for i in range(6):  # dentro: roccia scura, terra battuta e puntelli
        z0, z1 = (GALL['da'] + (GALL['a'] - GALL['da']) * q / 6 for q in (i, i + 1)); lu = max(.03, 1 - i / 4) ** 2; T = lambda c: rgb(c) * lu; y0, y1 = sale(z0), sale(z1); w = m + .35
        for e in (-1, 1): s.griglia(np.array([[(e * w, -.3, z0), (e * w, -.3, z1)], [(e * w, h + .3, z0), (e * w, h + .3, z1)]]), T(0x77706a), ROCCIA, verso=V(-e, 0, 0), N=np.tile(V(-e, 0, 0), (2, 2, 1)))
        s.griglia(np.array([[(-w, .02 + y0, z0), (w, .02 + y0, z0)], [(-w, .02 + y1, z1), (w, .02 + y1, z1)]]), T(0x7a5c40), TERRA, verso=su, N=np.tile(su, (2, 2, 1))); s.griglia(np.array([[(-w, h + .25, z0), (w, h + .25, z0)], [(-w, h + .25, z1), (w, h + .25, z1)]]), T(0x4a3826), LEGNO, verso=-su, N=np.tile(-su, (2, 2, 1)))
        if i % 2 or i > 4: continue
        for e in (-1, 1): s.trave((e * (m + .06), -.3, z0 - .2), (e * (m - .10), h - .1, z0 - .2), .32, .32, T(0x6a4c34)); s.trave((e * (m - .05), h - .95, z0 - .2), (e * (m - .8), h - .15, z0 - .2), .16, .18, T(0x6a4c34), sopra=V(0, 0, 1))
        s.trave((-m - .38, h, z0 - .2), (m + .38, h, z0 - .2), .34, .36, T(0x6a4c34))
    s.griglia(np.array([[(-m - .4, 0, GALL['a']), (m + .4, 0, GALL['a'])], [(-m - .4, h + .3, GALL['a']), (m + .4, h + .3, GALL['a'])]]), rgb(0x020202), LISCIO, verso=V(0, 0, 1))
    s.sassi([(e * (m + .5 + r.rand() * 2.6), .12, GALL['da'] + .2 + r.rand() * 1.7, .12 + r.rand() ** 2 * .3) for e in (-1, 1) for _ in range(16 if A else 8)])
    s.lanterna((m - .42, h - .95, GALL['da'] + .10)); s.trave((m - .42, h - .45, GALL['da'] + .1), (m - .42, h + .12, GALL['da'] + .1), .03, .03, FERRAIO, FERRO); s.lume((0, 2.2, -.8), 1.4)
    z = GALL['a'] + .6
    while z < 8.4: s.box((s.r.normal(0, .03), sale(z) - .06, z + .002), (1.7, .12, .24), s.tono(ASSE2, .12) * (1 if z > .5 else .25)); z += .72
    for e in (-1, 1): s.trave((e * .52, .12, 2.3), (e * .52, .12, 8.3), .07, .11, 0x8b8f94, FERRO); s.trave((e * .52, .12 + sale(GALL['a']), GALL['a']), (e * .52, .12, 2.3), .07, .11, 0x55585e, FERRO); s.trave((e * .52, 0, 8.75) if A else (e * .52, -.55, 8.98), (e * .52, .72, 8.45), .15, .15)
    s.trave((-.75, .62, 8.42), (.75, .62, 8.42), .2, .22)
    for x, z, g in ((6.4, 7, 1.), (-7, 6.8, .85)):  # l'orlo dei mucchi non si sposta: l'ingombro decide dove stanno le cose sulle isole già nate
        for i in range(34 if A else 12): a = i * 2.4; q = math.sqrt(i) * (.24 if A else .40) * g; s.sassi([(x + math.sin(a) * q, max(.05, (.55 - q * .32) * g), z + math.cos(a) * q, r.uniform(.16, .30) * g * (.8 if A else 1.15))], (0xe6b840 if i % 3 == 0 else 0x8a7a5a) if oro else (0xb07a4e if i % 3 == 0 else 0x6f7a84))
    return s
def miniera_oro(A, seme=1): return miniera(A, seme, True)

def tettoia(s, w, d, tall, tetto, tipo='coppi'):
    for x in (-1, 1):
        for z in (-1, 1): s.box((x * w / 2, -.3, z * d / 2), (.24, .3 + tall, .24), TRAVE, lungo=1); s.trave((x * w / 2, tall - .75, z * d / 2), (x * (w / 2 - .6), tall - .1, z * d / 2), .1, .12, sopra=V(0, 0, 1)); s.pietra((x * w / 2, -.3, z * d / 2), (.5, .4, .5), PIETRA)
    for z in (-1, 1): s.trave((-w / 2 - .1, tall - .22, z * d / 2), (w / 2 + .1, tall - .22, z * d / 2), .20, .22)
    for x in (-1, 1): s.trave((x * w / 2, tall - .20, -d / 2), (x * w / 2, tall - .20, d / 2), .18, .2); s.trave((x * w / 2, tall - .1, 0), (x * w / 2, tall + d * .32 - .08, 0), .16, .16)
    s.capanna(w, d, tall, d * .32, tetto, None, .45, tipo)
def fonderia(A, seme=1):
    s = Opera(A, seme); T = [0x94705c, 0x80604e, 0xa67e66, 0x6e5244, 0x8a6a58]
    s.tondo([(2.66, -.3), (2.6, .8), (2.35, 1.), (1.35, 6.0), (1.6, 6.5), (1.6, 7.3)], 0x94705c, MATTONI, s.lati(96, 18), (-2, -.4), .6, tinte=T); s.bocca((-2, 7.3, -.4), 1.6, 1.15); [s.pal((-2, y, -.4), [(2.55 - y * .2 + .02, 0), (2.55 - y * .2 + .04, .02), (2.51 - y * .2 + .04, .2), (2.51 - y * .2 + .02, .22)], FERRAIO, FERRO, s.lati(96, 18), tappi=False) for y in (2.4, 4.4)]
    with s.at(-2, .1, 2.0): s.focolare(1.3, 1.3)
    c = 0x6d665e
    # la colata, come negli altiforni veri: un solo letto di ferro che scende dal forno, si apre nella barra ed entra negli stampi dai varchi
    vivo, tiepido, nero = s.rovente(0xff8a2a, 0x3d3937), s.rovente(0x6a1406, 0x7f848b), 0x2a2422; FUSO = 48 if A and not s.spento else LISCIO; ferro = lambda c, m, w: s.box(c, m, kind=FUSO, smusso=0, **w)
    for e in (-1, 1): s.trave((-2 + e * .27, .60, 2.2), (-2 + e * .27, .15, 4.26), .14, .28, c, CONCIO)
    s.trave((-2, .47, 2.0), (-2, .05, 4.30), .44, .10, nero, CONCIO); s.trave((-2, .545, 1.9), (-2, .108, 4.34), .40, .05, kind=FUSO, **vivo); s.spento or s.lume((-2, .8, 3.6), 1.6, (1., .40, .10)); s.spento or s.lume((-2.7, .55, 4.7), .9, (1., .36, .08))
    for z in (2.9, 3.7): s.box((-2, -.3, z), (.9, .55 if z < 3 else .42, .3), c, MURO)
    s.box((-2, 0, 4.44), (3.3, .08, .56), nero, CONCIO); ferro((-2, .08, 4.44), (2.96, .05, .34), vivo)
    for x, w in ((-2.94, 1.34), (-1.06, 1.34)): s.box((x, 0, 4.22), (w, .24, .12), c, CONCIO, lungo=2)  # la sponda dietro si apre dove arriva il canale
    for x in (-3.55, -.45): s.box((x, 0, 4.44), (.14, .24, .56), c, CONCIO)
    for i in range(5): x, w = -3.28 + i * .64, .44; x, w = (x - .06, .32) if i == 0 else (x + .06, .32) if i == 4 else (x, w); s.box((x, 0, 4.68), (w, .24, .14), c, CONCIO)
    s.box((-2, -.08, 5.45), (3.3, .12, 1.4), 0x8a7458, TERRA)
    for x in (-3.28, -2.64, -2., -1.36, -.72): s.box((x, 0, 5.45), (.1, .24, 1.4), c, CONCIO, lungo=2)
    for i in range(4):
        x0 = -2.96 + i * .64; s.box((x0, 0, 4.68), (.22, .075, .16), nero, CONCIO)
        if i == 0: ferro((x0, .06, 4.70), (.20, .066, .30), vivo); ferro((x0, .03, 5.44), (.54, .088, 1.32), vivo); continue  # si sta riempiendo
        if i == 1: ferro((x0, .06, 4.76), (.20, .058, .14), tiepido); ferro((x0, .03, 5.44), (.50, .055, 1.28), tiepido)  # pieno, si raffredda
        s.box((x0, .06, 4.655), (.27, .30, .025), 0x4a4542, FERRO, smusso=.005); s.box((x0, .34, 4.655), (.09, .05, .05), 0x4a4542, FERRO, smusso=.01)  # la paratoia chiude il varco
        for k in range(3):
            for j in range(3): x, z = x0 + (k - 1) * .142, 5.45 + (j - 1) * .37; caldo = i == 1; s.box((x, .04, z), (.125, .10, .34), kind=LISCIO if caldo and not s.spento else FERRO, smusso=.02, lungo=2, **(tiepido if caldo else dict(c=0x8a8f96)))
    with s.at(3.1, 0, -.2): tettoia(s, 4.6, 4.2, 2.9, 0x51535a); s.tronco((-.6, 0, .8), (-.6, .55, .8), .33, 0x6a5039); s.incudine((-.6, .55, .8)); s.lanterna((0, 2.05, 2.1)); s.corda_((0, 2.6, 2.1), (0, 2.8, 2.1), .012); [s.box((1.2 + (k % 3) * .2, .02 + (k // 6) * .11, -.9 + (k // 3 % 2) * .42), (.16, .10, .38), 0x7d828a, FERRO, smusso=.02, lungo=2) for k in range(18)]
    r = np.random.RandomState(2); [s.sassi([(-5.0 + r.normal(0, .45), .07 + r.rand() * .4 * (i > 9), 2.8 + r.normal(0, .5), r.uniform(.14, .30))], 0x6f7a84 if i % 3 else 0xb07a4e) for i in range(34 if A else 12)]; return s

def arsenale(A, seme=1):
    s = Opera(A, seme); bottega(s, 8.4, 5.2, 3.7, 0x9f988c, 0x51535a, MURO, [((-2, 0, 1.2, 2.1), 'p'), ((-3.5, 1., .7, 1.), 'f'), ((3.3, 1., .8, 1.), 'f')]); ciminiera(s, -3, -1.5, 9.6, 0x857f77, kind=MURO)
    with s.at(1.2, 0, 2.6): s.focolare(1.7, 1.55)
    s.tronco((1.2, 0, 4.4), (1.2, .55, 4.4), .34, 0x6a5039); s.incudine((1.2, .55, 4.4)); [s.affusto((x, 0, 5.4)) for x in (-5.4, -3.2, 3.6, 5.8)]
    for x, y, z in ((0, 0, 0), (.32, 0, 0), (.64, 0, 0), (.16, 0, .28), (.48, 0, .28), (.32, 0, .56), (.16, .26, .10), (.48, .26, .10), (.32, .26, .38), (.32, .52, .19)): s.palla((-.9 + x, y + .16, 5.5 + z), .16, rgb(0x3a3c40), FERRO, s.lati(24, 7))
    s.lanterna((-1.0, 2.1, 2.92)); s.trave((-1.0, 2.66, 2.6), (-1.0, 2.66, 3.), .04, .04, FERRAIO, FERRO); return s

def pane(s, p, d, yaw):
    with s.at(*p, yaw):
        n, m = (26, 18) if s.A else (7, 4); U, W = np.meshgrid(np.linspace(0, TAU, n + 1), np.linspace(0, math.pi, m)); r = 1 + (.03 * np.sin(U * 3 + W * 5) if s.A else 0); tag = smooth(.12, .02, np.abs(((W / math.pi * 5) % 1) - .5)) * (np.cos(U) > .3) if s.A else 0 * U; P = np.stack([np.sin(U) * np.sin(W) * d[0] / 2 * r, np.maximum(-.1, np.cos(U) * np.sin(W)) * d[1] * .9 * (1 - tag * .07) + d[1] * .1, -np.cos(W) * d[2] / 2], -1); C = rgb(0xc88a48) * (1 - tag)[..., None] + rgb(0xe8cfa0) * tag[..., None]; s.griglia(P, C * (.7 + .4 * (np.cos(U) > 0))[..., None], TERRA, N=unit(P / (V(*d) ** 2)), dritto=True)
def forno(A, seme=1):
    s = Opera(A, seme)
    with s.at(-1.8, 0, -.6): bottega(s, 5.6, 4.4, 2.9, 0xf0dcb0, 0xb8763a, davanti=[((0, 0, 1.1, 1.8), 'p'), ((-1.7, .8, .75, .85), 0x5c7048)])
    T = [0xc07a58, 0xa8664a, 0xcf8e6c, 0x96583f, 0xb87050]; s.tondo([(2.14, -.3), (2.1, .9)], PIETRA, MURO, s.lati(80, 16), (3, 0)); s.tondo([(2.1, .9), (1.94, .92)], 0x9a9284, CONCIO, s.lati(80, 16), (3, 0), 1.); s.tondo([(1.95, .9), (1.92, 1.3), (1.80, 1.75), (1.55, 2.15), (1.15, 2.5), (.7, 2.74), (.3, 2.86), (.01, 2.88)], 0xc07a58, MATTONI, s.lati(80, 16), (3, 0), .8, tinte=T); s.tondo([(.5, 2.2), (.42, 4.6), (.56, 4.7), (.56, 4.95)], 0xa8644c, MATTONI, s.lati(40, 10), (3, -.7), 1., tinte=T); s.bocca((3, 4.95, -.7), .56, .38)
    with s.at(3, .85, 1.72): s.focolare(1, .75)
    with s.at(.7, 0, 4.0):
        s.banco(3.6, 1.1, .92); r = s.r; s.box((0, .945, 0), (3.3, .008, .96), 0xe8dcc0, TELA, smusso=0); [pane(s, (-1.42 + i * .3, .955, r.normal(0, .02)), (.25, .2, .72), r.normal(0, .06)) for i in range(5)]; [pane(s, (.22 + (i % 4) * .4 + (.2 if i > 3 else 0), .955, .24 if i > 3 else -.22), (.36, .2, .38), r.rand() * 3) for i in range(7)]
    for x, y, z in ((-4.2, 0, 2.7), (-3.5, 0, 2.9), (-3.9, .52, 2.8), (-4.6, 0, 3.35)): s.sacco((x, y, z), 0xf3ead6)
    s.lanterna((-1.05, 1.75, 1.92), .9); s.trave((-1.05, 2.27, 1.6), (-1.05, 2.27, 2.), .035, .035, FERRAIO, FERRO)
    with s.at(1.05, 0, 1.95, 0, -.14): s.tubo([(0, 0, 0), (0, 1.9, 0)], .022, rgb(ASSE), LEGNO, s.lati(12, 5)); s.box((0, 1.8, 0), (.34, .46, .025), ASSE, lungo=1)
    return s

def pesce(s, L):
    """Un pesce aperto e affumicato, appeso per la coda: la testa sta in basso."""
    n, m = (24, 22) if s.A else (6, 6); t = np.linspace(0, 1, m); w = np.interp(t, [0, .06, .2, .42, .7, .86, .93, 1], [.01, .09, .16, .19, .11, .045, .045, .12]) * L; h = np.interp(t, [0, .06, .2, .42, .7, .86, 1], [.01, .05, .075, .08, .05, .02, .006]) * L; a = np.linspace(0, TAU, n + 1); P = np.stack([np.cos(a) * w[:, None], t[:, None] * L * np.ones(n + 1), np.sin(a) * h[:, None]], -1); C = np.stack([rgb(0xa87840) * (.75 + .35 * np.sin(q * 3)) for q in t])[:, None] * np.ones((1, n + 1, 1)); s.griglia(P, C, 25, verso=None, grana=np.stack([a * .1 * np.ones((m, 1)), P[..., 1]], -1), N=unit(np.stack([np.cos(a) * np.ones((m, 1)), 0 * P[..., 1], np.sin(a) * 2 * np.ones((m, 1))], -1)), dritto=True)
def affumicatoio(A, seme=1):
    s = Opera(A, seme); m = 0x6d4c34
    with s.at(0, 0, -.8):
        zoccolo(s, 6.8, 4.6, .4)
        def lato(i, l):
            s.assito(l, 3., m, [(0, 0, 1.5, 2.1)] if i == 0 else [], 2.1 if i % 2 else 0); [s.box((e * (l / 2 - .1), 0, 0), (.24, 3., .10), TRAVE, lungo=1) for e in (-1, 1)]
            if i == 0: s.porta(1.5, 2.1, 0x5a3e28, gradino=False); [s.pietra((e * .5, -.42 - 0, .42), (.98, .26, .5), PIETRA) for e in (-1, 1)]
            else: s.box((0, 1.4, .03), (l, .14, .05), TRAVE)
        with s.at(0, .4, 0): quattro(s, 6.6, 4.4, lato)
        s.capanna(6.6, 4.4, 3.4, 2.1, 0x9a7c48, m, .45, 'scandole')
        with s.at(0, 4.9, 0): quattro(s, 2.6, 1., lambda i, l: ([s.box((x, .25 + j * .17, .02), (l, .12, .03), 0x4a3626) for j in range(4) for x in (0,)] if i % 2 == 0 else None, s.muro(l, 1., 0x2a1e16, LEGNO, colmo=.6 * .77 if i % 2 else 0)))
        s.capanna(2.8, 1.3, 5.9, .6, 0x9a7c48, None, .25, 'scandole')
        s.lanterna((1.05, 2.1, 2.42)); s.trave((1.05, 2.66, 2.2), (1.05, 2.66, 2.5), .04, .04, FERRAIO, FERRO)
    for e in (-1, 1):
        with s.at(e * 3.9, 0, 3.6, e * .25):
            for x in (-1.5, 1.5): s.box((x, -.3, 0), (.15, 2.5, .15), TRAVE, lungo=1)
            for y in (2., 1.2):
                s.tubo([(-1.68, y, 0), (1.68, y, 0)], .045, rgb(TRAVE), LEGNO, s.lati(14, 5)); 
                for i in range(7):
                    L = .60 + s.r.rand() * .1; x = -1.29 + i * .43; q = np.linspace(0, TAU, 13 if A else 4); s.tubo(np.stack([0 * q + x, y + np.cos(q) * .055, np.sin(q) * .055], 1), .008, rgb(0xc2ab7c), CORDA, s.lati(6, 3), tappi=False); s.corda_((x, y - .05, 0), (x, y - .14, 0), .007)
                    with s.at(x, y - .12 - L, 0, .25 + s.r.normal(0, .3)): pesce(s, L)
    s.cassetta((-1.2, 0, 4.2), .85, .2); s.cassetta((-.2, 0, 4.45), .85, -.1); s.cassetta((-.7, .82, 4.3), .7, .4); s.botte((1., 0, 4.2), 1.1); s.catasta((5.2, 0, -.6), 0, 3, 2.2, .16); return s

def telo(s, p, w, L, c, seme):
    """Una tela tinta stesa sulla corda, a cavallo, con le pieghe che si allargano verso l'orlo."""
    n, m = (90, 60) if s.A else (12, 7); cala = lambda u: .05 * np.sin(u * math.pi * 3) ** 2
    for e, giu in ((1, L), (-1, L * .16)): U, W = np.meshgrid(np.linspace(0, 1, n), np.linspace(1, 0, m)); f = np.sin(U * TAU * 3 + seme + W * .7) * .055 + np.sin(U * TAU * 5.3 + seme * 2.1) * .022; st = 1 - .07 * np.sin(math.pi * np.minimum(1, W * 1.4)) * (1 - W * .4); P = np.stack([p[0] + w * (.5 + (U - .5) * st), p[1] + .03 - cala(U) * (1 - W) - W * giu - np.sin(U * TAU * 1.5 + seme) * .03 * W, p[2] + e * (.028 + .05 * np.sqrt(W)) + f * np.minimum(1, .25 + W * 1.1) + .05 * W], -1); k = np.stack([U * .9 + .05, W * giu], -1); s.griglia(P, rgb(c) * (.86 + .14 * (1 - W))[..., None] * (1 + .10 * np.sin(W * 9 + seme) * W)[..., None], TELA, verso=V(0, 0, e), grana=k, doppia=True, stoffa=np.stack([W * giu * .13, 0 * W], -1))
    for u in (.02, .34, .67, .98): s.box((p[0] + w * u, p[1] - .05, p[2]), (.03, .13, .09), 0xc8a468)
def tessitoria(A, seme=1):
    s = Opera(A, seme); D = [0xb93f4a, 0x3f6fa8, 0xd8a53c]
    with s.at(0, 0, -1.2): bottega(s, 7.6, 4.6, 3.3, 0xe2d6c4, 0x4a6488, davanti=[((0, 0, 1.4, 2.1), 'p'), ((-2.4, .9, .8, .95), 0x4a6488), ((2.4, .9, .8, .95), 0x4a6488)])
    for i, c in enumerate(D):
        with s.at(-3.3 + i * 1.5, 0, 2.6): 
            n = 18 if A else 10; s.pal((0, -.05, 0), [(.6, 0), (.66, .85), (.59, .85), (.56, .5)], ASSE2, LEGNO, s.lati(54, n), tappi=False); [s.pal((0, y, 0), [(.607 + y * .07, 0), (.62 + y * .07, .01), (.622 + y * .07, .06), (.61 + y * .07, .07)], FERRAIO, FERRO, s.lati(54, n), tappi=False) for y in (.1, .6)]; s.pal((0, .64, 0), [(.575, 0), (0, .001)], c, VETRO if A else LISCIO, s.lati(40, n)); s.tubo([(.1, .5, .1), (.42, 1.35, .2)], .022, rgb(ASSE), LEGNO, s.lati(10, 4))
    for j, z in enumerate((4., 5.6)):
        for x in (-3.6, 0, 3.6): s.box((x, -.3, z), (.13, 2.8, .13), TRAVE, lungo=1)
        s.corda_((-3.7, 2.4, z), (3.7, 2.4, z), .02, 0.); [telo(s, (-3.4 + i * 1.8, 2.4, z), 1.5, 1.6 + s.r.rand() * .2, [0xf0e8d6, *D][(i + j * 2) % 4], i + j * 4) for i in range(4)]
    s.lanterna((1.05, 2.05, 1.42)); s.trave((1.05, 2.62, 1.1), (1.05, 2.62, 1.5), .04, .04, FERRAIO, FERRO); return s

def lingotti(s, p, n):
    for y in range(n):
        for i in range(n - y):
            for j in range(2):
                with s.at(p[0] + (i - (n - y - 1) / 2) * .19, p[1] + y * .115, p[2] + (j - .5) * .42): G = np.array([[(-.085, 0, z), (-.065, .11, z), (.065, .11, z), (.085, 0, z), (-.085, 0, z)] for z in (-.19, .19)]).transpose(1, 0, 2); s.loft(G, rgb(0xe6b440), ORO, tappi=True)
def zecca(A, seme=1):
    s = Opera(A, seme); p = 0xd8cfba
    with s.at(0, 0, -.8): bottega(s, 7, 4.8, 3.9, p, 0x3f5f50, CONCIO, [((.4, 0, 1.3, 2.), 'p'), ((-2.4, 1., .8, 1.), 'f'), ((3., 1., .6, 1.), 'f')])
    ciminiera(s, -3, -1.5, 9.6, 0xb0a58e, kind=CONCIO); 
    with s.at(.4, 0, 2.6):
        with s.at(0, -.3, 0): quattro(s, 4.6, 2.2, lambda i, l: s.muro(l, .65, 0xb8b0a0, CONCIO))
        s.box((0, .33, 0), (4.6, .05, 2.2), 0xb8b0a0, CONCIO)
        for k in range(2): s.box((0, .17 - k * .17, 1.25 + k * .3), (2., .17, .32), 0xb8b0a0, CONCIO)
        for x in (-1.9, 1.9, -.95, .95) if False else (-1.9, 0 - .95, .95, 1.9):
            pr = [(.30, 0), (.30, .08), (.26, .10), (.27, .16), (.23, .20)]; s.pal((x, .38, .7), [(.32, -.02), (.32, .06)], p, CONCIO, s.lati(48, 10)); s.pal((x, .44, .7), pr, p, CONCIO, s.lati(48, 10), tappi=False)
            if A: y = np.linspace(.6, 3.0, 30); a = np.linspace(0, TAU, 121); R = (.225 - .035 * ((y - .6) / 2.4) ** 1.6)[:, None] * (1 - .07 * np.abs(np.sin(a * 9))); s.griglia(np.stack([x + np.sin(a) * R, y[:, None] * np.ones(121), .7 + np.cos(a) * R], -1), rgb(p), CONCIO)
            else: s.tubo([(x, .6, .7), (x, 3., .7)], [.225, .19], rgb(p), CONCIO, 10, tappi=False)
            s.pal((x, 2.98, .7), [(.20, 0), (.24, .03), (.22, .06), (.30, .14)], p, CONCIO, s.lati(48, 10), tappi=False); s.box((x, 3.10, .7), (.62, .08, .62), p, CONCIO)
        s.box((0, 3.17, .1), (4.7, .34, 1.9), p, CONCIO); s.box((0, 3.5, .1), (4.9, .10, 2.05), 0xc8bfa8, CONCIO)
        for e in (-1, 1): s.trave((e * 2.45, 3.6, 1.06), (0, 4.42, 1.06), .22, .12, 0xc8bfa8, CONCIO, sopra=V(0, 1, 0))
        P = V((-2.4, 3.6, 1.0), (2.4, 3.6, 1.0), (0, 4.4, 1.0)); s.metti(P, np.tile(V(0, 0, 1), (3, 1)), [(0, 1, 2, 2)], rgb(p), P[:, :2], CONCIO); s.metti(P * V(1, 1, 0) + V(0, 0, -.75), np.tile(V(0, 0, -1), (3, 1)), [(0, 2, 1, 1)], rgb(p), P[:, :2], CONCIO)
        for e in (-1, 1): L = math.hypot(2.55, .87); Q = np.array([[(e * 2.55, 3.58, -.8), (0, 4.46, -.8)], [(e * 2.55, 3.58, 1.12), (0, 4.46, 1.12)]]); s.griglia(Q, rgb(0x3f5f50), COPPI, verso=su, grana=np.array([[(0, 0), (0, L)], [(1.92, 0), (1.92, L)]]))
        s.tornio((0, 3.92, 1.0), (0, 0, 1), [(.36, 0), (.36, .06), (.31, .07), (.31, .055), (.0, .056)], rgb(0xe8bd48), ORO, s.lati(48, 14)); (s.tornio((0, 3.92, 1.0), (0, 0, 1), [(.12, .055), (.14, .08), (.10, .085), (0, .09)], rgb(0xe8bd48), ORO, 6))
        s.lanterna((0, 2.35, .4), 1.1); s.corda_((0, 2.95, .4), (0, 3.2, .4), .012)
    lingotti(s, (4.6, 0, 3.4), 5); lingotti(s, (-2.8, 0, 4.4), 3); return s

def gemma(s, p, g, c, yaw=0., pitch=0., lati=8):
    with s.at(*p, yaw, pitch):
        a = np.linspace(0, TAU, lati + 1); C = lambda r, y, o=0.: np.stack([np.sin(a + o) * r, 0 * a + y, np.cos(a + o) * r], -1) * g; h = math.pi / lati
        for R0, R1 in ((C(.01, -.75), C(.98, 0)), (C(.98, 0), C(1., .07)), (C(1., .07), C(.60, .38, 0))):
            for i in range(lati): Q = np.stack([R0[i:i + 2], R1[i:i + 2]]); o = Q.mean((0, 1)) * V(1, .3, 1); n = np.cross(Q[0, 1] - Q[0, 0], Q[1].mean(0) - Q[0].mean(0)); n = unit(n) * (1 if n @ o >= 0 else -1); s.griglia(Q, rgb(c) * s.r.uniform(.6, 1.5), 35 if s.A else VETRO, N=np.tile(n, (2, 2, 1)), dritto=True)
        T = C(.60, .38); s.metti(np.r_[[V(0, .38 * g, 0)], T], np.tile(su, (lati + 2, 1)), [(0, i, i + 1, i + 1) for i in range(1, lati + 1)], rgb(c) * 1.4, np.zeros((lati + 2, 2)), 35 if s.A else VETRO)
def posata(s, p, g, c, yaw, lati):
    """Una gemma sdraiata su una faccia: in piedi sulla punta non ci sta."""
    r = .98 * math.cos(math.pi / lati); q = math.atan2(.75, r)
    with s.at(p[0], p[1] + .75 * math.cos(q) * g, p[2], yaw, q): gemma(s, (0, 0, 0), g, c, -math.pi / lati, 0., lati)
def gioielleria(A, seme=1):
    s = Opera(A, seme); V_ = 0x5a4a78
    with s.at(0, 0, -.8):
        bottega(s, 6.4, 4.6, 4.2, 0xe9dfe6, V_, davanti=[((-1.7, 0, 1.2, 2.1), 'p'), ((1.3, .45, 2.5, 1.55), 'v')] if False else [((-1.7, 0, 1.2, 2.1), 'p'), ((-1.7, 2.65, .7, .65), 'f')])
    with s.at(1.3, .2, 1.95):  # la vetrina sporgente
        s.box((0, 0, 0), (2.9, .68, .96), 0x6a4a34); [s.box((x, .1, .485), (.84, .48, .03), 0x7d5a40) for x in (-.95, 0, .95)]; s.box((0, .68, .02), (3.0, .07, 1.06), 0x8a6444); s.box((0, .76, .0), (2.7, .03, .86), 0x3a2c50, TELA, smusso=0)
        g = s.r
        for i in range(9 if A else 5): x = -1.1 + i * 2.2 / (8 if A else 4); s.pal((x, .78, .1 + (i % 2) * .16), [(.07, 0), (.06, .05), (.03, .10 + (i % 3) * .06)], 0xe8bd48, ORO, s.lati(16, 6)); gemma(s, (x, .925 + (i % 3) * .06, .1 + (i % 2) * .16), .08, [0xc8203a, 0x2a6ad0, 0x1f9a58, 0xe0a820, 0x8a3ac8, 0xd8e4f0][i % 6], i, .3)
        for e in (-1, 1):
            for z in (-.4, .46): s.box((e * 1.38, .75, z), (.10, 1.55, .10), 0x8a6444, lungo=1)
        for z in (.46,): s.box((0, 2.24, z), (2.86, .10, .10), 0x8a6444); [s.box((x, .75, z), (.05, 1.5, .06), 0x8a6444, lungo=1) for x in np.linspace(-1.38, 1.38, 7 if A else 4)[1:-1]]; [s.box((0, .75 + y, z), (2.7, .035, .05), 0x8a6444) for y in ((.5, 1.) if A else (.75,))]
        (None if A else s.chiarore((0, 1.52, .44), 2.7, 1.48, .8, (0, .3))); s.griglia(np.array([[(-1.35, .78, -.42), (1.35, .78, -.42)], [(-1.35, 2.26, -.42), (1.35, 2.26, -.42)]]), rgb(0x6a5a80), INTONACO, N=np.tile(V(0, 0, 1), (2, 2, 1))); s.lume((0, 1.9, .1), 1.6); s.lume((0, 1.6, .9), 1.)
        s.box((0, 2.34, .02), (3.0, .08, 1.12), 0x6a4a34)
        with s.at(0, 2.42, .62, 0, .50 - math.pi / 2): s.falda(3.1, 1.15, V_)
    s.box((-3.8, -.3, 3.4), (.18, 4., .18), TRAVE, lungo=1); s.trave((-3.9, 3.4, 3.4), (-2.2, 3.4, 3.4), .12, .12); s.trave((-3.75, 2.8, 3.4), (-3.15, 3.38, 3.4), .08, .1, sopra=V(0, 0, 1)); [s.tubo([(x, 3.36, 3.4), (x * .5 - 1.3, 2.885, 3.4)], .012, rgb(FERRAIO), FERRO, s.lati(8, 3)) for x in (-2.95, -2.25)]
    gemma(s, (-2.6, 2.74, 3.4), .42, 0xc8203a, .2); s.lanterna((-3.45, 2.6, 3.4), .9)
    with s.at(1.4, 0, 4.2):
        s.banco(2.6, .9, .92); s.box((0, .925, .02), (2.3, .05, .72), 0x5a3a26); s.box((0, .975, .02), (2.16, .012, .6), 0x2c2438, TELA, smusso=0); [posata(s, (-.87 + i * .35, .987, (i % 2) * .26 - .1), .10, [0xc8203a, 0x2a6ad0, 0x1f9a58, 0xe0a820, 0x8a3ac8, 0xd8e4f0][i], i * .7 + .4, [8, 4, 6, 10, 8, 4][i]) for i in range(6)]
    return s
def legname(A, seme=1):
    s = Opera(A, seme); s.catasta((-3.4, 0, .4), math.pi / 2, 5, 4.4); s.catasta((2.4, 0, 2.6), math.pi / 2 + .15, 4, 4.)
    with s.at(3, 0, -3): tettoia(s, 3.8, 3, 2.5, 0x9a7c48, 'scandole'); s.assi((.2, .0, -.4), (2.6, .08, .9), 5); s.lanterna((-1.2, 1.75, 1.5)); s.corda_((-1.2, 2.3, 1.5), (-1.2, 2.44, 1.5), .012)
    for x in (-.9, .9): [s.trave((x - 3, -.1, 4.6 + e * .5), (x - 3, 1.25, 4.6 - e * .4), .12, .12, sopra=V(1, 0, 0)) for e in (-1, 1)]
    s.tronco((-4.6, 1.12, 4.6), (-1.4, 1.12, 4.6), .23); s.tronco((-.2, 0, 5.2), (-.2, .5, 5.2), .32)
    with s.at(-.2, .5, 5.2, .7, 0, .62): s.tubo([(0, -.02, 0), (.02, .4, 0), (0, .82, 0)], [.02, .017, .022], rgb(ASSE), LEGNO, s.lati(12, 5)); s.cassa((-.08, .03, 0), (.24, .10, .035), rgb(0x8a8f96), FERRO, .008 if A else 0)
    return s

FASCIO = unit(V(-.93, -.03, .36))
def lenti(s, c, d):
    """Due lenti a gradini, davanti e dietro la lampada: raccolgono la luce e la mandano in due fasci. Dietro ne esce molta meno."""
    x = unit(np.cross(su, d)); y = np.cross(d, x); a = np.linspace(0, TAU, 65); s.fasci = [(c, d, 1.), (c, -d, .30)]
    for e in (1, -1):
        o = c + d * e * .46; R = [0, .16, .16, .24, .24, .31, .31, .37, .37, .42, .42, .46]; Z = [.12, .055, .10, .045, .10, .045, .10, .045, .10, .045, .10, .045]
        P = np.stack([o + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * r + d * e * z for r, z in zip(R, Z)]); s.griglia(P, rgb(0xcfe0d8), 42, verso=d * e)
        for r in (.475,): s.tubo(o + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * r + d * e * .05, .022, rgb(0xb08a3a), ORO, 12, tappi=False)
        for q in (-1, 1): s.trave(o + x * q * .33 - su * .33 + d * e * .04, o + x * q * .36 - su * 1.10 + d * e * .04, .035, .035, 0xb08a3a, ORO)
def faro(A, seme=1, epoca=False):
    """Il faro a strisce del gioco. Con `epoca` è di pietra a vista, con la lanterna a olio e i vetri piccoli."""
    s = Opera(A, seme); W, R_ = 0xf0ebdf, 0xb93a2c; R = lambda y: 2.05 - y / 13.4 * .8; L = s.lati(110, 20); s.tondo([(2.62, -.3), (2.5, .8)], PIETRA, MURO, L); a = np.linspace(0, TAU, L + 1); s.griglia(np.stack([np.stack([np.sin(a) * q, 0 * a + .8, np.cos(a) * q], -1) for q in (2.5, 1.95)]), rgb(0xa09888), CONCIO, verso=su, N=np.tile(su, (2, len(a), 1)))
    if epoca: s.tondo([(R(.8), .8), (R(13.4), 13.4)], 0xb8ae9a, MURO, L)
    else: [s.tondo([(R(y), y), (R(y + 2.1), y + 2.1)], R_ if i % 2 else W, INTONACO, L, piede=1. if i else .72) for i, y in enumerate(.8 + np.arange(6) * 2.1)]
    s.tondo([(1.25, 13.3), (1.35, 13.42), (1.75, 13.65), (1.78, 13.7), (1.78, 13.85)], 0xa69f93, CONCIO, L, piede=1.); s.griglia(np.stack([np.stack([np.sin(a) * q, 0 * a + 13.85, np.cos(a) * q], -1) for q in (1.78, .01)]), rgb(0x9a9388), CONCIO, verso=su, N=np.tile(su, (2, len(a), 1)))
    for i in range(16 if A else 12): q = i / (16 if A else 12) * TAU; s.pal((math.sin(q) * 1.66, 13.85, math.cos(q) * 1.66), [(.045, 0), (.02, .06), (.02, .36), (.034, .40), (.02, .44), (.02, .74)] if A else [(.028, 0), (.028, .74)], 0x2c2e33, FERRO, s.lati(12, 3), tappi=False); s.trave((math.sin(q) * 1.4, 13.55, math.cos(q) * 1.4), (math.sin(q) * 1.7, 13.68, math.cos(q) * 1.7), .12, .12, 0x8a8378, CONCIO) if A else None
    for y, g in ((14.6, .032), (14.25, .016)): s.tubo(np.stack([np.sin(a) * 1.66, 0 * a + y, np.cos(a) * 1.66], 1), g, rgb(0x2c2e33), FERRO, s.lati(12, 3), tappi=False)
    s.pal((0, 13.85, 0), [(.92, 0), (.92, .14), (.84, .16)], 0x2c2e33, FERRO, s.lati(60, 10), tappi=False); n = 10; q = np.linspace(0, TAU, n + 1) + TAU / 20; r0 = .84
    for i in range(n):
        p0, p1 = (V(math.sin(b) * r0, 0, math.cos(b) * r0) for b in q[i:i + 2]); m = unit(p0 + p1); G = np.stack([np.stack([p0, p1]) + su * 14.0, np.stack([p0, p1]) + su * 15.62]); s.griglia(G, rgb(0x5a727a), LIMPIDO if A else VETRO, N=np.tile(m, (2, 2, 1))); (None if A else s.griglia(G + m * .004, rgb(0xffd98c), VETRO, verso=m, N=np.tile(m, (2, 2, 1)), dove='luci')); s.box((p0[0] * 1.02, 13.95, p0[2] * 1.02), (.06, 1.7, .06), 0x2c2e33, FERRO, lungo=1); [s.trave(p0 * 1.01 + su * y, p1 * 1.01 + su * y, .03, .03, 0x2c2e33, FERRO) for y in ((14.4, 14.8, 15.2) if A else (14.8,))]
    # dentro, la lampada a olio con il suo riflettore
    s.pal((0, 13.85, 0), [(.30, 0), (.30, .05), (.10, .15), (.07, .5), (.26, .6), (.28, .74), (.12, .8)], 0xb08a3a, ORO, s.lati(32, 6)); s.palla((0, 14.95, 0), (.10, .22, .10), rgb(0xffb040), LISCIO, s.lati(16, 6), dove='fiamma'); s.lume((0, 15., 0), 9.)
    if A: lenti(s, V(0, 14.95, 0), FASCIO)
    s.pal((0, 15.6, 0), [(.84, .0), (1.15, .02), (1.12, .10), (.98, .3), (.55, .82), (.20, 1.0), (.12, 1.05), (.12, 1.2), (.17, 1.26), (.10, 1.34), (.03, 1.4), (.02, 1.8)], (0x4a4c50 if epoca else R_), FERRO if A else LISCIO, s.lati(72, 14))
    with s.at(0, .1, 2.58):
        for e in (-1, 1): [s.pietra((e * .72, i * .33, -.24), (.40 if i % 2 else .3, .32, .86), PIETRA) for i in range(6)]
        s.box((0, 0, -.34), (1.12, 1.92, .68), 0x100e0c, LISCIO, smusso=0); s.pietra((0, 1.92, -.22), (1.9, .32, .90), 0xb0a89a)
        with s.at(0, 0, .16): s.porta(1., 1.8, gradino=False)
        [s.pietra((e * .5, -.24, .66), (1., .24, .6), PIETRA) for e in (-1, 1)]
    for b, y in ((.75, 4.2), (.3, 7.6), (1.1, 10.6), (3.2, 5.8), (3.5, 9.4)):
        with s.at(math.sin(b) * (R(y + .4) + .13), y, math.cos(b) * (R(y + .4) + .13), b, -.06): s.box((0, 0, -.16), (.5, .8, .06), 0x0c0a0a, LISCIO, smusso=0); s.finestra(.5, .8)
    with s.at(-3.4, 0, .2):  # la casa del guardiano
        zoccolo(s, 3.1, 2.7, .3)
        def lato(i, l):
            bu = [(.4, .45, .6, .7)] if i == 0 else [(-.2, .45, .6, .7)] if i == 3 else [(.0, .45, .6, .7)] if i == 2 else []; s.muro(l, 1.7, 0xb8ae9a if epoca else W, MURO if epoca else INTONACO, bu, 1. if i % 2 else 0)
            for b in bu:
                with s.at(*b[:2], 0): s.finestra(.6, .7, 0x8a4a38)
        with s.at(0, .3, 0): quattro(s, 3, 2.6, lato)
        s.capanna(3, 2.6, 2., 1., 0x86503a, W, .3)
    s.lanterna((1.12, 1.55, 2.36)); s.trave((1.12, 2.13, 1.6), (1.12, 2.13, 2.42), .04, .04, FERRAIO, FERRO); return s
def faro_epoca(A, seme=1): return faro(A, seme, True)
def staccionata(A, seme=1):
    """Due metri di steccato, da un palo al successivo (il secondo palo è il primo del pezzo dopo). Al centro sta la metà del tratto."""
    s = Opera(A, seme); r = s.r; c = 0x8d7456
    s.tubo([(-1, -.35, 0), (-1, .5, .004), (-1, 1.0, 0), (-1, 1.04, 0)], [.062, .058, .055, .03], np.array([rgb(0x4e3e2c), rgb(c) * .9, rgb(c) * 1.05, rgb(0xb09a78)]), SCORZA, s.lati(18, 6))
    for k, (y, d) in enumerate(((.34, .02), (.60, -.015), (.86, .02))):
        n = 9 if A else 3; t = np.linspace(0, 1, n); P = np.stack([-1.12 + t * 2.24, y + d * (t - .5) - .012 * np.sin(t * math.pi) + (.006 * np.sin(t * 9 + k) if A else 0), .072 + (.006 * np.sin(t * 7 + k * 2) if A else 0) + 0 * t], 1); s.tubo(P, np.linspace(.040, .034, n), s.tono(c, .10), SCORZA, s.lati(14, 5), schiaccia=None)
        if A:
            for e in (-1,): q = np.linspace(0, TAU * 2.5, 50); s.tubo(np.stack([e + .070 * np.sin(q) * 1.0, y - .025 + q / TAU * .02, .035 + .088 * np.cos(q)], 1), .008, rgb(0xb39d72), CORDA, 6, tappi=False)
    s.sassi([(-1 + math.sin(a) * .11, .015, math.cos(a) * .11, g) for a, g in ((.5, .035), (2.3, .045), (3.9, .03), (5.2, .04))][:4 if A else 0])
    return s
def steccato_palo(A, seme=1):
    """Il palo che chiude una fila di steccati."""
    s = Opera(A, seme); s.tubo([(0, -.35, 0), (0, .5, .004), (0, 1.0, 0), (0, 1.04, 0)], [.062, .058, .055, .03], np.array([rgb(0x4e3e2c), rgb(0x8d7456) * .9, rgb(0x8d7456) * 1.05, rgb(0xb09a78)]), SCORZA, s.lati(18, 6)); s.sassi([(math.sin(a) * .11, .015, math.cos(a) * .11, g) for a, g in ((.5, .035), (2.3, .045), (3.9, .03))][:3 if A else 0]); return s
def lampione(A, seme=1):
    """Un palo squadrato con il braccio e la lanterna: il lume sta a 2,3 metri, davanti al palo."""
    s = Opera(A, seme); s.trave((0, -.4, 0), (0, 2.62, 0), .13, .13, TRAVE); s.box((0, 2.60, 0), (.19, .05, .19), 0x4a3826); s.pal((0, 2.65, 0), [(.095, 0), (.0, .10)], 0x4a3826, LEGNO, 4)
    s.trave((0, 2.46, -.10), (0, 2.46, .52), .075, .085, TRAVE); s.trave((0, 2.05, .05), (0, 2.42, .36), .055, .06, TRAVE, sopra=V(1, 0, 0)); s.lanterna((0, 1.93, .42), .95)
    if A:
        q = np.linspace(0, TAU, 25); s.tubo(np.stack([np.sin(q) * .03, 2.40 + np.cos(q) * .035, .42 + 0 * q], 1), .006, rgb(FERRAIO), FERRO, 8, tappi=False); [s.pal((e * .068, y, .0), [(.014, 0), (.012, .006), (0, .008)], FERRAIO, FERRO, 8, asse=(e, 0, 0)) for e in (-1, 1) for y in (2.44, 2.50)]; [s.box((0, y, 0), (.142, .035, .142), FERRAIO, FERRO, .004) for y in (.18, 1.9)]
    s.sassi([(math.sin(a) * .16, .03, math.cos(a) * .16, .055 + .02 * math.sin(a * 3) + (0 if A else .02)) for a in (np.arange(9) * TAU / 9 if A else np.arange(5) * TAU / 5)]); return s
def pozzo_solo(A, seme=1):
    """Il pozzo del villaggio, con il tetto, il verricello e il secchio."""
    s = Opera(A, seme); pozzo(s); r = np.random.RandomState(3); s.sassi([(math.sin(a) * 1.22, .03, math.cos(a) * 1.22, r.uniform(.05, .12)) for a in r.rand(26 if A else 9) * TAU], 0x9a9488); return s
def rotaie(s, P, D):
    """Due rotaie di ferro lungo la linea `P`, con il verso laterale `D`."""
    for e in (-1, 1):
        Q = P + D * e * .52; T = np.gradient(Q, axis=0); T = unit(T); n = len(Q); G = []
        for u, h in ((-.035, .06), (-.035, .075), (-.016, .085), (-.016, .135), (-.03, .145), (-.03, .172), (.03, .172), (.03, .145), (.016, .135), (.016, .085), (.035, .075), (.035, .06)): G.append(Q + D * u + su * h)
        G = np.stack(G); C = rgb(0x6a5a50)[None, None] * np.ones((*G.shape[:2], 1)); C[5:7] = rgb(0xa9adb2); s.griglia(G, C, FERRO, verso=None, grana=np.stack([np.arange(n)[None] * .2 * np.ones((len(G), 1)), np.arange(len(G))[:, None] * .03 * np.ones(n)], -1))
def teste(s, P, D):
    """Chiude le teste delle rotaie, che altrimenti si vedono vuote."""
    for e in (-1, 1):
        for k, v in ((0, -1), (-1, 1)):
            q = P[k] + D[k] * e * .52; d = np.cross(D[k], su) * -v; U = [(-.035, .06), (-.035, .075), (-.016, .085), (-.016, .135), (-.03, .145), (-.03, .172)]; G = np.array([[q + D[k] * u * w + su * h for w in (1, -1)] for u, h in U]); s.griglia(G, rgb(0x6a5a50), FERRO, verso=d, N=np.tile(d, (6, 2, 1)))
def binario(A, seme=1):
    """Un tratto di binari di due metri; il seme 2 è la curva: un ottavo di giro con raggio 2,55 metri, sempre lungo due metri."""
    s = Opera(A, seme); r = s.r; n = 3
    if seme == 2: R = 2 / (math.pi / 4); f = lambda t: (np.stack([R - R * np.cos(t * math.pi / 4), 0 * t, R * np.sin(t * math.pi / 4) - 1], -1), np.stack([np.cos(t * math.pi / 4), 0 * t, -np.sin(t * math.pi / 4)], -1))
    else: f = lambda t: (np.stack([0 * t, 0 * t, t * 2 - 1], -1), np.stack([1 + 0 * t, 0 * t, 0 * t], -1))
    t = np.linspace(0, 1, (25 if A else 5) if seme == 2 else 2 if not A else 9); rotaie(s, *f(t)); teste(s, *f(t))
    for i in range(n):
        q = (i + .5) / n; p, d = f(V(q)); p, d = p[0], d[0]; a = math.atan2(-d[2], d[0])
        with s.at(*p, a + r.normal(0, .015)):
            s.box((0, -.05, 0), (1.62 + r.uniform(-.05, .05), .115, .23), s.tono(ASSE2, .12), lungo=0)
            if A: [s.box((e * .52 + k * .055, .062, z), (.03, .025, .03), 0x4a3a34, FERRO, .004) for e in (-1, 1) for k in (-1, 1) for z in (-.05, .05)]
    m = 70 if A else 5
    for i in range(m): q = r.rand(); p, d = f(V(q)); g = r.uniform(.025, .06) * (1 if A else 1.3); x = r.uniform(-.92, .92); p = p[0] + d[0] * x; s.sassi([(p[0], .01, p[2], g)], 0x8a8176)
    return s
def rete(A, seme=1):
    """Una rete da pesca stesa ad asciugare fra due pali, con i sugheri in cima e i piombi in fondo: 3 x 1,8 metri."""
    s = Opera(A, seme); r = s.r
    for e in (-1, 1): s.tubo([(e * 1.62, -.35, 0), (e * 1.58, 1.0, 0), (e * 1.60, 2.02, 0)], [.055, .05, .04], rgb(0x8a7355), SCORZA, s.lati(16, 6)); s.trave((e * 1.6, 1.3, 0), (e * 1.95, -.05, -.55), .04, .04, 0x8a7355)
    s.tubo([(-1.72, 1.90, 0), (0, 1.87, .01), (1.72, 1.90, 0)], .035, rgb(0x927b5b), SCORZA, s.lati(14, 5))
    def p(u, v): return np.stack([(u - .5) * 3.0 * (1 - .06 * np.sin(v * 3)), 1.86 - v * (1.66 - .20 * np.sin(u * math.pi * 3) ** 2 * v), .05 + .10 * np.sin(u * 13) * v + .06 * np.sin(u * 5 + 2) * v], -1)
    nu, nv = (46, 26) if A else (18, 10); c = rgb(0x6d6248); f = .0035 if A else .007
    if A:  # maglie a rombo: ogni filo scende in diagonale
        for k in range(-nv, nu + 1):
            for d in (1, -1):
                j = np.arange(nv + 1); i = (k + j) if d > 0 else (nu - k - j); m = (i >= 0) & (i <= nu)
                if m.sum() > 1: s.tubo(p(i[m] / nu, j[m] / nv), f, c * r.uniform(.85, 1.15), CORDA, 5, tappi=False)
    else:
        for u in (0, 1): s.tubo(p(np.full(4, u), np.linspace(0, 1, 4)), f * 1.6, c, CORDA, 3, tappi=False)  # la cima che orla i lati
        for k in range(-nv, nu + 1, 2):  # le stesse maglie a rombo, più larghe
            for d in (1, -1):
                j = np.arange(nv + 1); i = (k + j) if d > 0 else (nu - k - j); m = np.where((i >= 0) & (i <= nu))[0]
                if len(m) > 1: m = np.unique(np.r_[m[::4], m[-1]]); s.tubo(p(i[m] / nu, j[m] / nv), f, c, CORDA, 3, tappi=False)
    for v, g in ((0, .010), (1, .013)): s.tubo(p(np.linspace(0, 1, 60 if A else 8), np.full(60 if A else 8, float(v))), g if A else g * 1.5, rgb(0xb39d72), CORDA, s.lati(8, 3), tappi=False)
    n = 13 if A else 7
    for i in range(n):
        q = p(V((i + .5) / n), V(0.))[0]; s.tubo([q + V(-.05, -.02, .02), q + V(.05, -.02, .02)], .038, s.tono(0xb98a56, .12), LISCIO, s.lati(16, 5)); q = p(V((i + .5) / n), V(1.))[0]; s.tubo([q + V(-.025, 0, 0), q + V(.025, 0, 0)], .02, rgb(0x5b5e64), FERRO, s.lati(12, 4))
        if A: q = p(V((i + .3) / n), V(0.))[0]; a = np.linspace(0, TAU, 17); s.tubo(np.stack([q[0] + 0 * a, 1.875 + .05 * np.cos(a), .012 + .055 * np.sin(a)], 1), .005, rgb(0xb39d72), CORDA, 6, tappi=False)
    return s
EDIFICI = dict(magazzino=magazzino, anta=anta, casa=casa, casa_nemica=casa_nemica, torre=torre, fortino=fortino, molo=molo, scalo=scalo, mulino=mulino, pale=pale, distilleria=distilleria, segheria=segheria, fonte=fonte, miniera=miniera, miniera_oro=miniera_oro, fonderia=fonderia, arsenale=arsenale, forno=forno, affumicatoio=affumicatoio, tessitoria=tessitoria, zecca=zecca, gioielleria=gioielleria, legname=legname, faro=faro, faro_epoca=faro_epoca, staccionata=staccionata, steccato_palo=steccato_palo, lampione=lampione, pozzo=pozzo_solo, binario=binario, rete=rete)
SEMI = dict(casa={1: 3, 2: 2, 3: 1}, casa_nemica={1: 5, 2: 7})  # la prima casa resta quella di sempre
