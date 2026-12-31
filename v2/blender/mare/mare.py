"""Ciò che sta in mezzo al mare: boe, relitti che galleggiano, e le mura tra un mare e l'altro con i torrioni e gli sbarramenti.

Lo zero è il pelo dell'acqua. Le misure sono quelle del gioco (v2/src/render/walls.ts): `x` corre lungo il muro."""
import math, os, sys
import numpy as np
Q = os.path.dirname(os.path.abspath(__file__)); sys.path += [os.path.join(Q, '..', d) for d in ('terreno', 'edifici', 'natura')]
from forme import *
from opera import *
from opera import su, TAU
from terreno import Terra, massa, me, onde
from edifici import merli, impalcato, bandiera
PIETRE, CHIARA, FERRO_, RUGGINE, OTTONE, PALO = 0xa69f93, 0xbdb5a6, 0x33353a, 0x6a4030, 0xd9a53c, 0x6a4d35
VARCO, TORRIONE = 24., 5.
TRATTO = (200 - VARCO - TORRIONE) / 4  # quattro tratti vanno dal torrione a metà strada verso il varco vicino

class Mare(Terra):
    def pietra(s, p, d, c=PIETRA, kind=CONCIO, seme=None):
        if s.A: return super().pietra(p, d, c, kind, seme)
        s.cassa(V(p[0], p[1] + d[1] / 2, p[2]), d, s.tono(c, .06), CONCIO)
def bagna(s, riga=.5, alghe=.75, tranne=(FERRO, VETRO, CORDA)):
    """Il segno dell'acqua su legno e pietra: scuro e verde sotto, una riga di sale appena sopra."""
    for (d, k), q in s.pezzi.items():
        if d != 'corpo' or k in tranne: continue
        for i, P in enumerate(q['P']): C = np.array(q['C'][i]); y = P[:, 1] + (onde(P[:, 0] + P[:, 2], P[:, 2], 1.6, 3) - .5) * riga * .7; q['C'][i] = me(me(C, C * V(.34, .42, .26), smooth(riga, riga * .45, y) * alghe / .75), C * 1.18, smooth(riga * .8, riga * 1.1, y) * smooth(riga * 1.7, riga * 1.2, y) * .6)
def doghe(s, prof, n, colore, spess=.03):
    """Un corpo a doghe: `prof` (raggio, altezza), il colore dipende dall'altezza."""
    prof = np.array(prof, float); t = np.r_[0, np.linalg.norm(np.diff(prof, axis=0), axis=1).cumsum()]; q = np.unique(np.r_[t, np.linspace(0, t[-1], 34)]) if s.A else t; R, Y = np.interp(q, t, prof[:, 0]), np.interp(q, t, prof[:, 1])
    if not s.A: s.tornio((0, 0, 0), su, prof, np.array([colore(y) for y in prof[:, 1]]), LEGNO, n); return
    for i in range(n):
        a = np.linspace((i + .02) / n * TAU, (i + .98) / n * TAU, 5); b = np.array([-.006, 0, 0, 0, -.006]) + s.r.normal(0, .0025); P = np.stack([np.sin(a) * (R[:, None] + b), Y[:, None] * np.ones(5), np.cos(a) * (R[:, None] + b)], -1); C = np.array([colore(y + s.r.normal(0, .004)) for y in Y])[:, None] * np.ones((1, 5, 1)) * s.r.uniform(.86, 1.1); w = onde(P[..., 0] * 5 + i, P[..., 1] * 2.2, 2.2, i); C = me(C, rgb(0x7c6a55), smooth(.66, .82, w) * .75)  # la vernice si scrosta
        N = np.tile(np.stack([np.sin(a), 0 * a, np.cos(a)], -1), (len(Y), 1, 1)); s.griglia(P, C, LEGNO, N=N, grana=np.stack([P[..., 1], a[None] * R[:, None]], -1) + s.r.uniform(0, 9, 2), dritto=True)
    s.tornio((0, 0, 0), su, np.c_[prof[:, 0] - .012, prof[:, 1]], rgb(0x1c1510), LISCIO, 40)
def catena(s, pts, g, c=0x4a4d54, passo=2.9):
    """Anelli veri, girati uno sì e uno no; nel leggero un anello è un pezzo solo."""
    P = np.asarray(pts, float); L = np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]; n = max(2, round(L[-1] / (g * passo * (1 if s.A else 1.6)))); t = (np.arange(n) + .5) / n * L[-1]; C = np.stack([np.interp(t, L, P[:, i]) for i in range(3)], 1); T = unit(np.gradient(C, axis=0)); lu = L[-1] / n * .74
    for i in range(n):
        d = T[i]; o = unit(np.cross(d, su if abs(d[1]) < .95 else V(1, 0, 0))); v = np.cross(o, d); w = o if i % 2 else v
        if s.A: a = np.linspace(0, TAU, 25); q = C[i] + d * (np.cos(a) * lu)[:, None] + w * (np.sin(a) * g * .85)[:, None]; s.tubo(q, g * .30, rgb(c) * s.r.uniform(.8, 1.15), FERRO, 10, tappi=False)
        else: s.cassa(C[i], (g * 1.9, lu * 2.1, g * .6), rgb(c), FERRO, M=np.stack([w, d, np.cross(w, d)], 1))

def boa(A, seme=1):
    """Una boa di legno dipinto, consumata dal sale, con la gabbia e la lanterna: il lume sta a due metri."""
    s = Mare(A, seme); R, B = rgb(0xb5402e), rgb(0xece2cc); s.lontano = .4
    doghe(s, [(.02, -.52), (.46, -.50), (.80, -.05), (.83, .22), (.80, .32), (.58, .74), (.36, 1.16), (.30, 1.22)] if A else [(.44, -.5), (.82, .0), (.80, .32), (.80, .321), (.59, .74), (.59, .741), (.31, 1.22)], 22 if A else 16, lambda y: R if y <= .3201 or y > .7405 else B)
    for y, r in ((.02, .822), (.70, .60), (1.12, .385)): s.tornio((0, y, 0), su, [(r - .01, 0), (r + .012, .004), (r + (.012 if y < .1 else -.016), .052), (r - .03, .056)] if A else [(r + .010, 0), (r - .016, .06)], rgb(FERRO_), FERRO, s.lati(44, 16), tappi=False)
    if A:  # il cavo di canapa che fa da parabordo
        a = np.linspace(0, TAU, 121); s.tubo(np.stack([np.sin(a) * .845, .27 + .012 * np.sin(a * 5), np.cos(a) * .845], 1), .042, rgb(0xb99f6e), CORDA, 14, tappi=False, grana=(0, 0)); [s.tubo(np.stack([np.sin(k) * (.845 + .05 * np.cos(q)), .27 + .05 * np.sin(q), np.cos(k) * (.845 + .05 * np.cos(q))], 1), .010, rgb(0x8f7a52), CORDA, 6, tappi=False) for k in np.arange(6) / 6 * TAU for q in [np.linspace(0, TAU, 17)]]
    else: s.tornio((0, .22, 0), su, [(.82, 0), (.885, .045), (.80, .10)], rgb(0xb99f6e), CORDA, 16, tappi=False)
    s.tornio((0, 1.2, 0), su, [(.38, 0), (.38, .05), (.30, .08), (.01, .081)], rgb(FERRO_), FERRO, s.lati(40, 12)); n = 6 if A else 4; s.tornio((0, 1.27, 0), su, [(.2, 0), (.2, .26), (.26, .32), (.26, .38), (.01, .381)], rgb(RUGGINE), FERRO, s.lati(32, 7))
    for i in range(n):
        a = i * TAU / n + .26; x, z = math.sin(a), math.cos(a); s.tubo([(x * .31, 1.24, z * .31), (x * .31, 2.32, z * .31)], .018, rgb(FERRO_), FERRO, s.lati(10, 3), tappi=False)
        if A: [s.pal((x * .34 + z * e, 1.27, z * .34 - x * e), [(.024, 0), (.022, .02), (0, .024)], RUGGINE, FERRO, 6) for e in (-.05, .05)]
    for y in ((1.52, 1.98, 2.26) if A else (1.98,)): s.tornio((0, y, 0), su, [(.312, 0), (.335, .012), (.335, .028), (.312, .04)] if A else [(.335, 0), (.335, .05)], rgb(FERRO_), FERRO, s.lati(40, 8), tappi=False)
    s.tornio((0, 2.28, 0), su, [(.40, 0), (.42, .03), (.30, .15), (.15, .24), (.12, .27), (.12, .34), (.17, .36), (.05, .44), (.01, .441)] if A else [(.42, 0), (.15, .24), (.15, .34), (.02, .42)], rgb(FERRO_), FERRO, s.lati(40, 12))
    if A: q = np.linspace(-.3, math.pi + .3, 24); s.tubo(np.stack([np.cos(q) * .07, 2.74 + np.sin(q) * .08, 0 * q], 1), .013, rgb(FERRO_), FERRO, 8)
    s.tubo([(0, 1.65, 0), (0, 2.28, 0)], [.235, .235], rgb(0x9ab0ac), VETRO, s.lati(36, 7), tappi=False); s.tubo([(0, 1.66, 0), (0, 2.27, 0)], [.24, .24], rgb(0xffd27a), VETRO, s.lati(36, 7), tappi=False, dove='luci')
    if A: s.tornio((0, 1.66, 0), su, [(.1, 0), (.13, .03), (.12, .11), (.05, .14), (.045, .19), (0, .191)], rgb(0xd8a850), ORO, 24)
    s.lume((0, 2., 0), 1.6)
    catena(s, [(0, -.5, 0), (.02, -1.0, 0), (.08, -1.9, .02)] if A else [(0, -.5, 0), (.04, -1.3, 0)], .055)
    bagna(s, .13, .7, (FERRO, VETRO)); return s

def alga(s, p, giu, seme):
    """Un ciuffo d'alghe che pende."""
    r = np.random.RandomState(seme)
    for i in range(9 if s.A else 2): x, z = r.normal(0, .05, 2); l = giu * r.uniform(.5, 1.1); t = np.linspace(0, 1, 9 if s.A else 3); s.tubo(np.stack([p[0] + x + .03 * np.sin(t * 5 + i), p[1] - t * l, p[2] + z + .03 * np.cos(t * 4 + i)], 1), (.012 if s.A else .03) * (1 - t * .8), rgb([0x4a5a2a, 0x3c4a24, 0x66702f][i % 3]), LISCIO, s.lati(6, 3), schiaccia=None)
def barile(A, seme=1):
    """Un barile che galleggia coricato, zuppo, con un capo di cima e le alghe."""
    s = Mare(A, seme); s.lontano = .4; s.doghe_botte = 14
    with s.at(0, .10, -.5, .0, 0, .5, 1.22): s.botte((0, 0, 0), 1., True, 0, 0x6f4a2c)
    a = np.linspace(0, TAU * 1.0, 60 if A else 11) + (0 if A else TAU / 4); t = np.linspace(0, 1, 5)[1:]; giro, capo = np.stack([np.sin(a) * .435, .10 + np.cos(a) * .435, .05 + .02 * np.sin(a * 2)], 1), np.stack([.40 + t * .55, .10 - .09 * np.minimum(1, t * 2.2), .05 + .22 * np.sin(t * 5) * t], 1); s.tubo(giro if A else np.r_[giro, capo], .020 if A else .03, rgb(0xc2ab7c), CORDA, s.lati(10, 3), tappi=False); t = np.linspace(0, 1, 30); A and s.tubo(np.stack([.40 + t * .55, .10 - .09 * np.minimum(1, t * 2.2), .05 + .22 * np.sin(t * 5) * t], 1), .020 if A else .03, rgb(0xb09a6c), CORDA, s.lati(10, 3))
    alga(s, (-.36, .0, .2), .4, 3); alga(s, (.3, -.1, -.25), .35, 5); bagna(s, .13, .75, (VETRO, FERRO)); return s
def cassa(A, seme=1):
    """Una cassa che galleggia di sghembo, legata, metà sott'acqua."""
    s = Mare(A, seme); s.lontano = .4
    with s.at(0, -.52, 0, 0, .10, .17):
        s.cassetta((0, 0, 0), 1., 0, 0x80603c)
        for ax in (0, 1):
            with s.at(0, 0, 0, ax * math.pi / 2):
                n = 13 if A else 2; f = .525; P = [(0, y, f) for y in np.linspace(0, .97, n)] + [(0, .985, z) for z in np.linspace(f - .03, -f + .03, n)] + [(0, y, -f) for y in np.linspace(.97, 0, n)]; s.tubo(np.array(P), .022 if A else .03, rgb(0xc2ab7c), CORDA, s.lati(10, 4), tappi=False)
        if A: q = np.linspace(0, TAU, 40); s.tubo(np.stack([.05 * np.sin(q) + .06 * np.sin(q * 2), 1.02 + .02 * np.sin(q * 3), .07 * np.cos(q)], 1), .020, rgb(0xb09a6c), CORDA, 10, tappi=False)
        else: s.palla((0, 1.01, 0), (.09, .04, .07), rgb(0xb09a6c), CORDA, 6)
    alga(s, (.45, -.1, .3), .4, 4); alga(s, (-.3, -.3, .5), .4, 8); bagna(s, .11, .75, (VETRO, FERRO)); return s

# --- le mura ---
TALL = 7.4
def fianco(s, L, seme):
    """Un lato del muro, uguale visto dai due mari: piede a scarpa, parete dritta, contrafforti, feritoie, cornice e merli."""
    r = s.r; f = [(.52, .85)] * 3; a = -math.atan2(4.75 - 3.3, 5.2); lu = math.hypot(1.45, 5.2)
    with s.at(0, -3., 4.75, 0, a):
        for y0, y1 in ((0, 3.7), (3.7, lu)):
            with s.at(0, y0, 0): s.muro(L, y1 - y0, PIETRE, CONCIO, filari=f[0], piede=.62 if not y0 else .9)
    B = [L * k for k in (-.375, -.125, .125, .375)]; F = [L * k for k in (-.25, 0, .25)]; vani = [(x, 2.35, .34, 1.3) for x in F] if s.A else ()
    with s.at(0, 2.2, 3.3): s.muro(L, TALL - 2.2 - .5, PIETRE, CONCIO, vani, filari=f[1], piede=.86, spesso=.5)
    for x in F:
        with s.at(x, 4.55, 3.28 if s.A else 3.33): s.feritoia(.34, 1.3)
    for x in B:  # contrafforti a gradoni
        n = 13 if s.A else 1; h = 7.4 / n
        for i in range(n):
            pr = 2.35 if not s.A else 2.35 - .55 * i / n; y = -3 + i * h
            if s.A: [s.pietra((x + e * (.45 if (i + j) % 2 else .40), y, 3. + pr / 2 + .05), ((.80 if (i + j) % 2 else .90), h - .012, pr), PIETRE) for j, e in enumerate((-1, 1))]
            else: s.cassa(V(x, .7, 3. + pr / 2), (1.7, 7.4, pr), rgb(PIETRE) * .95, CONCIO)
        for i, (y, d) in enumerate(((4.4, 1.35), (4.8, 1.0), (5.2, .66))) if s.A else ((0, (4.4, 1.0)),): s.pietra((x, y, 3.2 + d / 2), (1.5, .40 if s.A else .8, d), CHIARA)
    for i in range(k := round(L / (1.05 if s.A else L))): s.pietra((-L / 2 + (i + .5) * L / k, TALL - .55, 3.32), (L / k - (.012 if s.A else 0), .36, .62), CHIARA, CONCIO)
    m = round(L / 2.4); q = L / m
    with s.at(0, TALL - .2, 2.95):
        if s.A: [s.pietra((-L / 2 + (i + .5) * L / (2 * m), 0, 0), (q / 2 - .012, .76, .70), PIETRE) for i in range(2 * m)]
        else: s.cassa(V(0, .38, 0), (L, .76, .7), rgb(PIETRE), CONCIO)
    return B, m, q
def merlata(s, L, m, q, rotti=()):
    for i in range(m):
        x = -L / 2 + (i + .5) * q; h = .86
        with s.at(x, TALL + .55, 2.95):
            if s.A:
                [s.pietra((e * q * .14, 0, 0), (q * .28 - .01, .44, .7), PIETRE) for e in (-1, 1)]
                if i in rotti: s.pietra((-.2, .44, .05), (.42, .22, .5), PIETRE); continue
                s.pietra((0, .445, 0), (q * .55, .40, .69), PIETRE); s.pietra((0, .85, 0), (q * .60, .13, .80), CHIARA)
            else: s.cassa(V(0, (.2 if i in rotti else h / 2), 0), (q * .56, .4 if i in rotti else h, .7), rgb(CHIARA) * .97, CONCIO)
def piede(s, xs, zs, seme, grande=1.):
    """Gli scogli su cui è fondato."""
    r = np.random.RandomState(seme)
    for i, (x, z) in enumerate(zip(xs, zs)): g = r.uniform(.75, 1.45) * grande; massa(s, [((x, -.55, z), (g * 1.25, g * 1.05, g)), ((x + .5 * g, -1.6, z + .1), (g * 1.2, g * 1.3, g * 1.1))], tinta=[0x86817a, 0x67655f, 0x77726b][i % 3], passo=.06 if s.A else .13, tri=70, buccia=(9, 7), taglia=.7 * g + .2, seme=seme * 9 + i)
def muro(A, seme=1):
    """Un tratto di mura lungo 42,75 m: quattro in fila vanno esattamente dal torrione del varco a metà strada. I capi combaciano, anche girando il pezzo."""
    s = Mare(A, seme); L = TRATTO; s.lontano = 2.; r = s.r
    for k in (0, 1):
        with s.at(0, 0, 0, k * math.pi):
            B, m, q = fianco(s, L, seme); merlata(s, L, m, q, (() if seme == 1 else (4, 11, 12) if k else (6,)))
            n = 13 if A else 8; X = (np.arange(n) + .5) / n * L - L / 2 + r.uniform(-.8, .8, n); piede(s, np.clip(X, -L / 2 + 1.6, L / 2 - 1.6), 4.75 + r.uniform(.1, .9, n), seme * 5 + k)
    # il camminamento
    if A:
        nx, nz = 46, 6
        for i in range(nx):
            for j in range(nz): s.pietra((-L / 2 + (i + .5) * L / nx, TALL - .32 + r.uniform(0, .015), -2.6 + (j + .5) * 5.2 / nz), (L / nx - .015, .22, 5.2 / nz - .015), 0x8d867b)
    else: s.griglia(np.array([[(-L / 2, TALL - .1, 2.7), (L / 2, TALL - .1, 2.7)], [(-L / 2, TALL - .1, -2.7), (L / 2, TALL - .1, -2.7)]]), rgb(0x8d867b), CONCIO, verso=su, N=np.tile(su, (2, 2, 1)), grana=np.array([[(0, 0), (L, 0)], [(0, 5.4), (L, 5.4)]]))
    y = TALL - .1
    if seme == 1:
        for x, k in ((-L * .25 + q * .0, 0), (L * .25, 1)):  # i cannoni sparano tra due merli
            j = round((x + L / 2) / q); x = -L / 2 + j * q
            with s.at(x, y, 0, k * math.pi):
                s.affusto((0, 0, 1.7), 0, 2.1, 1.05)
                for i, (a, b) in enumerate(((-.13, 0), (.13, 0), (0, .22))): s.palla((1.0 + a, .13 + b, 1.9), .13, rgb(0x2c2d31), FERRO, s.lati(20, 6))
        s.botte((2.2, y, -2.1), .9); s.cassetta((-2., y, 2.0), .7, .3)
    else:
        s.cassetta((6.2, y, -1.9), .8, .2); s.cassetta((6.3, y, -1.0), .6, .7); s.sacco((5.2, y, -1.9)); s.botte((-8, y, 2.0), .95); s.botte((-7.2, y, 2.1), .8)
        r = np.random.RandomState(8); s.sassi([(-L / 2 + 6.5 * q + r.normal(0, .5), y + .1, 2.0 + r.normal(0, .3), r.uniform(.08, .2)) for i in range(14 if A else 4)], PIETRE)
    for e in (-1, 1): s.trave((e * L * .25, y, -e * 2.3), (e * L * .25, y + 2.3, -e * 2.3), .14, .14); s.trave((e * L * .25, y + 2.2, -e * 2.35), (e * L * .25, y + 2.2, -e * 1.75), .09, .09); s.lanterna((e * L * .25, y + 1.52, -e * 1.85), 1.15)
    bagna(s, .75); return s

def torrione(s, R, h, tetto=False):
    """Il corpo tondo di una torre: `R` raggi del piede, della vita e della corona."""
    r0, r1, r2, r3 = R; n = s.lati(120, 18); s.tondo([(r0 + .35, -3), (r0, -1), (r1, 1.6), (r1 - .28, 1.85), (r2, h - 1.75), (r3, h - .75), (r3, h)], PIETRE, CONCIO, n, piede=.66, filari=(.50, .80)); s.tondo([(r3 - .55, h), (r3 - .55, h - .7)], 0x8a8378, CONCIO, n); a = np.linspace(0, TAU, n + 1); s.griglia(np.stack([np.stack([np.sin(a) * q, 0 * a + h, np.cos(a) * q], -1) for q in (r3, r3 - .55)]), rgb(0x9a9388), CONCIO, verso=su, N=np.tile(su, (2, n + 1, 1)))
    a = np.linspace(0, TAU, n + 1); s.griglia(np.stack([np.stack([np.sin(a) * q, 0 * a + h - .62, np.cos(a) * q], -1) for q in (r3 - .5, .01)]), rgb(0x8d867b), CONCIO, verso=su, N=np.tile(su, (2, n + 1, 1)), grana=np.stack([np.stack([np.sin(a) * q, np.cos(a) * q], -1) for q in (r3 - .5, .01)]))
    k = 30 if s.A else 15  # le mensole sotto la corona
    for i in range(k):
        with s.at(0, 0, 0, i / k * TAU): (s.pietra((0, h - 1.55, r2 + .22), (.34, .42, .5), CHIARA), s.pietra((0, h - 1.12, r2 + .36), (.36, .36, .78), CHIARA)) if s.A else s.pietra((0, h - 1.5, r2 + .28), (.62, .72, .74), CHIARA)
def feritoie(s, dove):
    for a, y, r in dove:
        if not s.A: r -= .13  # la torre leggera ha diciotto lati e il suo muro sta più dentro: la cornice restava staccata
        with s.at(math.sin(a) * r, y, math.cos(a) * r, a): s.feritoia(.24, 1.1)
def muro_angolo(A, seme=1):
    """La torre dove due, tre o quattro mura si incontrano: larga dieci metri, va bene anche a metà di un muro lungo."""
    s = Mare(A, seme); s.lontano = 2.; torrione(s, (4.95, 4.5, 4.05, 4.6), 9.9); merli(s, 9.88, 4.32, 12, (1.25, .95, .6)); feritoie(s, [(i * math.pi / 2 + math.pi / 4, y, 4.24) for i in range(4) for y in ((3.2, 5.9) if A else (5.6,))])
    n = 16 if A else 10; a = np.arange(n) / n * TAU + .1; piede(s, np.sin(a) * 5.2, np.cos(a) * 5.2, 5)
    y = 9.28; s.pal((0, y, 0), [(.12, 0), (.1, 1), (.06, 5.6)], TRAVE, LEGNO, s.lati(20, 6)); s.palla((0, y + 5.65, 0), .13, rgb(0xd8b25a), ORO, s.lati(20, 6)); s.lanterna((0, y + 2.1, .34), 1.5); s.trave((0, y + 3., 0), (0, y + 3., .42), .06, .06, FERRAIO, FERRO); s.affusto((1.7, y, 1.7), math.pi / 4, 2.1, 1.05); s.affusto((-1.7, y, -1.7), math.pi * 1.25, 2.1, 1.05); s.botte((-1.9, y, 1.6), .9); s.cassetta((1.8, y, -1.9), .75, .4)
    bagna(s, .75); return s
def varco(A, seme=1):
    """Il torrione che sta a un lato del varco. Il passaggio è verso +x e comincia a cinque metri dal centro; per l'altro lato si gira di mezzo giro."""
    s = Mare(A, seme); s.lontano = 2.; h = 12.4; torrione(s, (5.35, 4.9, 4.4, 5.1), h); merli(s, h - .02, 4.8, 14, (1.2, 1., .6)); feritoie(s, [(a, y, r) for a in (0, math.pi) for y, r in ((3.6, 4.72), (7.4, 4.6))]); y = h - .62
    n = 18 if A else 11; a = np.arange(n) / n * TAU + .2; piede(s, np.sin(a) * 5.7, np.cos(a) * 5.7, 9, 1.1)
    # la guardiola, con il tetto di coppi a cono
    V_ = [(k * math.pi / 2 + math.pi / 4, y + 1., .7, 1.) for k in range(4)]; s.tondo([(2.3, y), (2.2, y + 3.)], 0xe2cba0, INTONACO, s.lati(64, 16), buchi=V_, piede=.8)
    for a_, yy, w, hh in V_:
        with s.at(math.sin(a_) * 2.23, yy, math.cos(a_) * 2.23, a_): s.finestra(w, hh, 0x4c7a78)
    if A:
        righe = 17
        for i in range(righe):
            t0 = i / righe; R0, y0 = 3.05 * (1 - t0) + .1, y + 2.75 + 3.9 * t0 ** .92; k = max(6, round(TAU * R0 / .26)); pend = math.atan2(3.9, 3.05)
            for j in range(k):
                b = (j + .5 * (i % 2)) / k * TAU
                with s.at(math.sin(b) * R0, y0, math.cos(b) * R0, b, -(math.pi / 2 - pend)): q = np.linspace(-1.35, 1.35, 6); w = TAU * R0 / k * .56; X = np.stack([np.sin(q) * w, 0 * q, np.cos(q) * .07], 1); s.griglia(np.stack([X + V(0, -.05, .025), X * V(.86, 1, .9) + V(0, .33, -.01)]), s.tono(0x3c7478, .16), COTTO, N=np.tile(np.stack([np.sin(q), 0 * q, np.cos(q)], 1), (2, 1, 1)), dritto=True, doppia=False)
        s.tornio((0, y + 2.7, 0), su, [(3.0, 0), (2.9, .06), (.04, 3.85)], rgb(0x27494c), LISCIO, 64)
        for i in range(26): b = i / 26 * TAU; s.trave((math.sin(b) * 2.1, y + 2.95, math.cos(b) * 2.1), (math.sin(b) * 3.0, y + 2.68, math.cos(b) * 3.0), .09, .11)
    else: s.tornio((0, y + 2.7, 0), su, [(2.2, .0), (3.15, 0), (1.6, 1.9), (.04, 3.9)], rgb(0x3c7478), COPPI, 14)
    s.pal((0, y + 6.4, 0), [(.12, 0), (.07, 4.6)], TRAVE, LEGNO, s.lati(20, 6)); s.palla((0, y + 11.1, 0), .14, rgb(0xd8b25a), ORO, s.lati(20, 6))
    # il fanale sporge sul passaggio
    s.trave((3.6, h - 2.7, 0), (7.4, h - 2.2, 0), .34, .34); s.trave((4.3, h - 4.6, 0), (6.3, h - 2.45, 0), .22, .22); s.lanterna((7.05, h - 4.35, 0), 3.0); s.tubo([(7.05, h - 2.5, 0), (7.05, h - 2.75, 0)], .05, rgb(FERRO_), FERRO, s.lati(10, 4)); s.lumi[-1] = (s.lumi[-1][0], 9., s.lumi[-1][2])
    # la finestra dell'argano: da lì escono le catene dello sbarramento
    with s.at(4.62, 3.9, 0, math.pi / 2):
        for e in (-1, 1): [s.pietra((e * 1.0, i * .45, .12), (.62 if i % 2 else .5, .44, .6), CHIARA) for i in range(4)] if A else s.pietra((e * 1.0, 0, .12), (.56, 1.76, .6), CHIARA)
        s.pietra((0, 1.75, .14), (2.7, .42, .66), CHIARA); s.pietra((0, -.36, .16), (2.7, .36, .7), CHIARA); s.box((0, 0, -.05), (1.6, 1.75, .3), 0x0c0b0b, LISCIO, smusso=0); s.tubo([(-.8, .9, .22), (.8, .9, .22)], .2, rgb(0x5a4030), LEGNO, s.lati(20, 8)); [s.tornio((e * .5, .9, .22), (1, 0, 0), [(.21, -.05), (.24, -.05), (.24, .05), (.21, .05)], rgb(FERRO_), FERRO, s.lati(24, 8), tappi=False) for e in (-1, 1)]
    # il braciere in cima: si vede da lontano, da tutti e due i mari
    with s.at(3.35, y, 0):
        for k in range(4 if A else 3): b = k / (4 if A else 3) * TAU + .4; s.tubo([(math.sin(b) * .75, 0, math.cos(b) * .75), (math.sin(b) * .42, 1.75, math.cos(b) * .42)], .05, rgb(FERRO_), FERRO, s.lati(10, 4))
        s.tornio((0, 1.55, 0), su, [(.35, 0), (.62, .15), (.86, .62), (.9, .64), (.86, .60), (.60, .30), (.01, .28)] if A else [(.3, 0), (.62, .15), (.88, .62), (.7, .42), (.01, .40)], rgb(FERRO_), FERRO, s.lati(44, 9)); s.braci((0, 2.05, 0), 1.35, 1.35, 5.); s.fuochi[-1] = (*s.fuochi[-1][:6], 2.6)
        if A:
            for i in range(7): b = i * 2.4; s.tronco((math.sin(b) * .5, 2.02, math.cos(b) * .5), (-math.sin(b) * .25, 2.38, -math.cos(b) * .25), .07, 0x3a2a20)
    s.catasta((3.2, y, 2.1), 1.2, 4, .9, .11) if A else s.box((3.2, y, 2.1), (.9, .5, .9), 0x7d5e40); s.lanterna((1.72, y + 1.55, 2.0), 1.1)
    bagna(s, .8); return s
def varco_chiuso(A, seme=1):
    """Lo sbarramento: pali appuntiti, bande di ferro, catene e un lucchetto grande come una barca. Va calato di nove metri per aprire."""
    s = Mare(A, seme); s.lontano = 1.5; r = s.r; n = 40; w = 2 * VARCO / n
    for i in range(n):
        x, tip, z = (i + .5 - n / 2) * w, 4.6 + r.rand() * .7, r.normal(0, .08); c = [0x6a4d35, 0x5c422d, 0x77593e][i % 3]; p = [(w * .50, -3), (w * .52, 0), (w * .49, 2.4), (w * .47, tip), (w * .30, tip + .62), (.05, tip + 1.25), (0, tip + 1.28)] if A else [(w * .52, -3), (w * .48, tip), (.04, tip + 1.25)]
        if A: q = np.linspace(-3, tip, 40); pr = np.r_[np.c_[w * (.51 - .006 * q) + .02 * np.sin(q * 2.1 + i) + .012 * np.sin(q * 5 + i * 2), q], np.array(p[4:])]
        else: pr = np.array(p)
        C = np.array([(rgb(c) if y < tip - .05 or not A else rgb(0xb08a5c)) for y in pr[:, 1]]); s.tornio((x, 0, z), su, pr, C, SCORZA if not A else LEGNO, s.lati(30, 6), tappi=False)
    for e in (-1, 1):
        for y in (1.5, 3.7):
            for i in range(8 if A else 1): l = 2 * VARCO / (8 if A else 1); s.box((-VARCO + (i + .5) * l, y, e * .72), (l - (.02 if A else 0), .46, .12), 0x3e4148, FERRO)
            if A: [s.pal(((i + .5 - n / 2) * w, y + .23, e * .78), [(.10, 0), (.09, .05), (.0, .08)], 0x55585f, FERRO, 12, asse=(0, 0, e)) for i in range(n)]
        for k in (-1, 1): u = np.linspace(0, 1, 60 if A else 13); catena(s, np.stack([k * (VARCO + .6 - (VARCO - 1.) * u), 5.0 - np.sin(u * math.pi * .5) * 1.7 - np.sin(u * math.pi) * .9, e * (1.05 + 0 * u)], 1), .34, 0x4a4d54)
        with s.at(0, 0, e * 1.35, 0 if e > 0 else math.pi):
            s.box((0, 1.0, 0), (2.9, 2.5, .72), OTTONE, ORO, smusso=.10); [s.box((0, y, 0), (3.06, .24, .86), FERRO_, FERRO) for y in (1.0, 3.26)]; a = np.linspace(0, math.pi, 30 if A else 7); s.tubo(np.r_[[(.95, 3.4, 0)], np.stack([.95 * np.cos(a), 4.3 + .95 * np.sin(a), 0 * a], 1), [(-.95, 3.4, 0)]], .21, rgb(FERRO_), FERRO, s.lati(20, 6)); s.pal((0, 2.45, .36), [(.44, 0), (.44, .05), (.0, .051)], 0xb58432, ORO, s.lati(36, 10), asse=(0, 0, 1)); s.pal((0, 2.55, .40), [(.20, 0), (.20, .02), (.0, .021)], 0x0c0b0b, LISCIO, s.lati(24, 7), asse=(0, 0, 1)); s.box((0, 1.95, .41), (.2, .55, .02), 0x0c0b0b, LISCIO, smusso=0)
            if A: [s.pal((x, y, .36), [(.09, 0), (.08, .05), (0, .07)], 0x8a6426, ORO, 14, asse=(0, 0, 1)) for x in (-1.25, 1.25) for y in (1.5, 2.25, 3.0)]
    bagna(s, .6, .75, (FERRO, VETRO, ORO)); return s
# --- la nave spezzata ---
def relitto(A, meta, seme=1):
    """Metà di uno scafo spezzato (livello 5), nelle coordinate della nave intera: prua e poppa messe nello stesso posto combaciano.

    Le due metà le muove il gioco. Dentro si vedono le ordinate, i bagli del ponte e le tavole rotte."""
    sys.path.append(os.path.join(Q, '..', 'navi')); import nave
    n = nave.Nave('flagship', 5, 'player', A); s = Mare(A, seme); s.lontano = .9; e = 1 if meta == 'prua' else -1; r = np.random.RandomState(5); z0 = .5; dente = r.uniform(-.42, .42, (2, 60)); alto = n.ponte + 2.0
    def taglio(x, y): return z0 + dente[(x > 0).astype(int), np.clip((y + 2) / .17, 0, 59).astype(int)] + .10 * np.sin(y * 9 + x * 4)
    via = ('cime', 'bandiere', 'vele', 'boccaporti', 'argano', 'luci', 'accesi', 'fanali')
    for (d, k), q in n.c.pezzi.items():
        if d in via or k == 5: continue
        P, N, F, C, G, S = [np.concatenate(q[i]) for i in 'PNFCGS']; P = P.copy(); c = taglio(P[:, 0], P[:, 1]); fuori = (P[:, 2] - c) * e < 0
        if d == 'alberi': tr = alto + .25 * np.sin(P[:, 0] * 40 + P[:, 2] * 31); su_ = P[:, 1] > tr; F = F[~su_[F].all(1)]; F = F[(P[F][..., 0].max(1) < .5) & (P[F][..., 0].min(1) > -.5) & (P[F][..., 2].max(1) < 5.8)]; P[:, 1] = np.where(su_, tr, P[:, 1]); fuori = (P[:, 2] - z0) * e < 0; F = F[~fuori[F].any(1)]
        else: F = F[~fuori[F].all(1)]; P[:, 2] = np.where(fuori, c, P[:, 2])
        F = F[P[F][..., 1].mean(1) < 4.2]  # la coffa e i cerchi degli alberi sono andati a fondo con loro
        if d == 'cannoni' or d == 'portelli': F = F[np.abs(P[F][..., 2].mean(1) - z0) > .9]
        if not len(F): continue
        u, inv = np.unique(F, return_inverse=True); arso = smooth(1.3, .1, np.abs(P[u, 2] - z0)) * onde(P[u, 1] * 2, P[u, 2] * 2 + P[u, 0], 1.5, 6); s.metti(P[u], N[u], inv.reshape(-1, 4), me(C[u], C[u] * .28, arso * .9) / (1.45 if not A and k == LEGNO else 1), G[u], k, stoffa=S[u])
    # il fasciame visto da dentro
    lungo = 2.6; t0 = z0 / n.L + .5; T = np.linspace(t0 + e * .025, t0 + e * lungo / n.L, 30 if A else 5); Y = np.linspace(-.74, n.ponte - .04, 26 if A else 5); buio = lambda z: np.clip(1 - np.abs(z - z0) / lungo, .06, 1)
    for l in (-1, 1):
        t, y = np.meshgrid(T, Y); P = n.scafo(t, y, l); P[..., 0] -= l * .07; P[..., 0] = np.where(P[..., 0] * l < .01, l * .01, P[..., 0]); s.griglia(P, rgb(0x5a432e)[None, None] * buio(P[..., 2])[..., None], LEGNO, verso=V(-l, .1, 0), grana=np.stack([P[..., 2], P[..., 1]], -1))
        for i in range(6 if A else 4):
            q = t0 + e * (.05 + i * (.42 if A else .6)) / n.L; yy = np.linspace(-.72, n.ponte - .02 + (.35 * r.rand() if i == 0 else 0), 14 if A else 4); P = n.scafo(np.full(len(yy), q), yy, l); P[:, 0] = l * np.maximum(P[:, 0] * l - .10, .02); s.tubo(P, .055, rgb(0x7a5b3c) * buio(P[0, 2]), LEGNO, s.lati(8, 4), giro=math.pi / 4)
    for i in range(5 if A else 3): z = z0 + e * (.12 + i * (.46 if A else .8)); w = float(n.largo(V(z / n.L + .5), V(n.ponte))[0]) - .1; s.trave((-w, n.ponte - .12, z), (w, n.ponte - .12, z), .13, .13, rgb(0x6b4f34) * float(buio(z)))
    z = z0 + e * lungo; yy = np.linspace(-.74, n.ponte, 9 if A else 5); W = np.maximum(.01, n.largo(np.full(len(yy), z / n.L + .5), yy) - .05); s.griglia(np.stack([np.stack([k * W, yy, 0 * yy + z], -1) for k in (-1, 1)], 1), rgb(0x0a0807), LISCIO, verso=V(0, 0, -e))
    # tavole spezzate e schegge chiare lungo la rottura
    for i in range(46 if A else 13):
        l = 1 if i % 2 else -1; ponte = i % 3 == 0; y = n.ponte + .01 if ponte else r.uniform(-.6, n.ponte + .3); x = r.uniform(-1.4, 1.4) if ponte else l * (float(n.largo(V(t0), V(y))[0]) - .03); p = V(x, y, z0 + e * .25); d = unit(V(r.normal(0, .14), r.normal(0, .20), -e)); lu = r.uniform(.35, 1.0); c = s.tono(0xa9825a, .2) * r.uniform(.6, 1.)
        s.trave(p, p + d * lu, .13 if ponte else .035, .035 if ponte else .13, c); q = p + d * lu; [s.tubo([q - d * .02 + V(0, w, 0) * .03, q + d * r.uniform(.10, .28) + V(0, w, 0) * .02], [.02, .002], rgb(0xd8b98a), LEGNO, 5 if A else 3) for w in ((-1, 0, 1) if A else (0,))]
    if meta == 'prua': s.botte((.5, -.35, z0 + .8), .55, True, .7); s.cassetta((-.5, -.45, z0 + 1.), .5, .4)
    else: s.cassetta((.45, -.45, z0 - .9), .55, .3); s.botte((-.5, -.4, z0 - .8), .55)
    for x, y0 in ((-1.2, n.ponte + .3), (.9, n.ponte + .1)): t = np.linspace(0, 1, 20 if A else 5); s.tubo(np.stack([x + .1 * np.sin(t * 6), y0 - t * 1.5, z0 - e * (.05 + .25 * np.sin(t * 3))], 1), .022, rgb(0xb39d72), CORDA, s.lati(8, 3))
    return s
def relitto_prua(A, seme=1): return relitto(A, 'prua', seme)
def relitto_poppa(A, seme=1): return relitto(A, 'poppa', seme)
# --- munizioni e contrabbando ---
def palla_ferro(s, c, r, seme=1, verso=None):
    """Ghisa colata in due stampi: ammaccature, pori e la cucitura. Con `verso` è una mezza palla."""
    A = s.A; th, a = np.linspace(0, math.pi * (.5 if verso is not None else 1), s.l(90, 7)), np.linspace(0, TAU, s.l(180, 12) + 1); y = unit(V(0, 1, 0) if verso is None else V(*verso)); x = unit(np.cross(y, V(.2, .1, 1))); z = np.cross(x, y); T, F = np.meshgrid(th, a, indexing='ij'); N = (x * np.cos(F)[..., None] + z * np.sin(F)[..., None]) * np.sin(T)[..., None] + y * np.cos(T)[..., None]; w = onde(F * 0 + N[..., 0] * 3 + 7, N[..., 1] * 3 + N[..., 2] * 4, 1.7, seme); R = r * (1 + (.012 * (w - .5) + .004 * np.exp(-(N @ x / .012) ** 2) if A else 0 * w)); C = me(rgb(0x2c2d30), rgb(0x5a3a26), np.clip(smooth(.55, .85, onde(N[..., 0] * 5, N[..., 1] * 5 + N[..., 2] * 3, 2.2, seme + 4)) * .55, 0, 1)); s.griglia(V(*c) + N * R[..., None], C, FERRO, N=N, dritto=True, grana=np.stack([F * r, T * r], -1))
    if verso is not None: s.tornio(tuple(V(*c)), tuple(-y), [(r, 0), (r * .97, r * .02), (0, r * .02)], rgb(0x4a4b50), FERRO, s.lati(64, 12))
def palla(A, seme=1):
    """Palla di cannone da venti centimetri, col centro nello zero: in volo gira su sé stessa."""
    s = Mare(A, seme); palla_ferro(s, (0, 0, 0), .10, 3); return s
def catena_tiro(A, seme=1):
    """Palla incatenata: due mezze palle e una catena, per tagliare gli alberi. Tesa come in volo, lunga un metro e mezzo, il centro nello zero."""
    s = Mare(A, seme)
    for e in (-1, 1): palla_ferro(s, (e * .66, 0, 0), .10, 5 + e, (e, 0, 0)); a = np.linspace(0, TAU, 25 if A else 7); s.tubo(np.stack([e * .625 + .035 * np.cos(a), .035 * np.sin(a), 0 * a], 1), .010, rgb(0x3a3b3f), FERRO, s.lati(12, 3), tappi=False)
    n = 17 if A else 9; L = 1.20 / n
    for i in range(n):  # maglie una di piatto e una di taglio, che si tengono
        x = -.60 + (i + .5) * L; a = np.linspace(0, TAU, 33 if A else 7); lu, la = L * .5 + .009, .019 if A else .024; X = x + np.sign(np.cos(a)) * (lu - la) + la * np.cos(a); Z = la * np.sin(a); y = .012 * math.sin(x * 5); q = np.stack([X, y + (Z if i % 2 else 0 * a), 0 * a if i % 2 else Z], 1); s.tubo(q, .0065 if A else .009, s.tono(0x3a3b3f, .15), FERRO, s.lati(12, 3), tappi=False)
    return s
def contrabbando(A, seme=1):
    """La cassa dei contrabbandieri: un telo scuro tirato sopra per metà, legato, e sul davanti un gufo dipinto: in quegli anni in Inghilterra i contrabbandieri di lana li chiamavano «owlers», quelli del gufo."""
    s = Mare(A, seme); g = .74; h = g * .94; s.cassetta((0, 0, 0), g, 0, 0x8a6440)
    if A: gia = h + .022
    else: gia = h
    def segno(bordo, c, strato, centro=(0., 0.)):  # vernice nera e gesso sull'asse del davanti
        B = np.array(bordo, float); C = np.tile(np.array(centro, float), (len(B), 1)); P = np.stack([B, C]) + V(-.10, h * .47); P = np.concatenate([P, np.full((2, len(B), 1), g / 2 + (.0052 if A else 0.) + .0012 * strato * (1 if A else 3))], -1); s.griglia(P, rgb(c), LISCIO, N=np.broadcast_to(V(0, 0, 1), P.shape), dritto=True)
    with s.at(0, 0, 0):
        if A: s.box((-.10, h * .10, g / 2 - .004), (.46, h * .74, .016), 0x7b5836, lungo=0)
        else: s.box((-.10, h * .10, g / 2 - .010), (.46, h * .74, .018), 0x7b5836, lungo=0)
        a = np.linspace(0, TAU, 73) if A else np.unique(np.round([*np.arange(0, 19, 2) / 18 * TAU, .42, .62, .84, TAU - .42, TAU - .62, TAU - .84], 5)); f = np.abs((a + math.pi) % TAU - math.pi); R = .150 + .012 * np.cos(2 * a) + .062 * np.exp(-((f - .62) / .13) ** 2) - .020 * np.exp(-(f / .30) ** 2); segno(np.stack([np.sin(a) * R * 1.10, np.cos(a) * R], 1), 0x0d0c0e, 1)
        b = np.linspace(0, TAU, 33 if A else 9); o = lambda x, y, r: np.stack([x + np.sin(b) * r, y + np.cos(b) * r], 1)
        for e in (-1, 1): segno(o(e * .066, .030, .056), 0xcfc4a4, 2, (e * .066, .030)); segno(o(e * .060, .030, .024), 0x0d0c0e, 3, (e * .060, .030))
        segno([(-.022, -.018), (.022, -.018), (0, -.078), (-.022, -.018)], 0xcfc4a4, 3, (0, -.035))
    # il telo: cade sul dietro e sul fianco destro, con le pieghe
    nx, nz = (150, 130) if A else (10, 9); u, v = np.meshgrid(np.linspace(-.18, 1.42, nx), np.linspace(-.42, 1.06, nz)); G = g / 2 + .028
    def telo(u, v):
        x = -.10 + u * (G + .10); x_ = np.minimum(x, G); giu = np.maximum(x - G, 0); z = G - .12 - v * (2 * G - .12) * .86; z = np.where(v < 0, G - .12 - v * .30, z); zf = np.clip(z, -G, G); giu2 = np.maximum(np.abs(z) - G, 0); q = np.maximum(giu, giu2); pie = .5 + .5 * np.sin((np.where(giu > giu2, z, x)) * 21 + np.sin(z * 9) * 1.5); y = gia + .012 + .006 * np.sin(x * 14 + z * 8) - q; b = smooth(0, .22, q) * (.012 + .034 * pie); return np.stack([x_ + np.where(giu > 0, b, 0) + .004 * np.sin(z * 18), np.maximum(y, .015), zf + np.where(giu2 > 0, np.sign(z) * b, 0)], -1)
    P = telo(u, v); s.griglia(P, me(rgb(0x2d3230), rgb(0x1c201f), onde(u * 3, v * 3, 1.8, 5)), 2, doppia=True, grana=np.stack([u, v], -1))
    # due giri di corda, con il nodo sopra
    for z in (-.17, .10):
        H = gia + .034; e = g / 2 + .045; q = np.array([(-e + .010, .02, z), (-e, h * .5, z), (-e + .005, H - .03, z), (-e + .06, H - .004, z), (0, H + .004, z), (e - .05, H, z), (e + .02, H - .05, z), (e + .030, h * .62, z), (e - .012, h * .36, z), (e - .024, .02, z)]); liscia = lambda p: np.stack([np.convolve(np.pad(p[:, j], 4, 'edge'), np.ones(9) / 9, 'valid') for j in range(3)], 1); s.tubo(liscia(np.stack([np.interp(np.linspace(0, 9, 82), np.arange(10), q[:, j]) for j in range(3)], 1)) if A else q, .011 if A else .014, rgb(0xb39d72), CORDA, s.lati(12, 3))
        s.palla((.02, H + .012, z), (.030, .020, .026), rgb(0xa88f62), CORDA, 20) if A else s.tubo([(-.11, H + .006, z + .06), (.0, H + .018, z + .01), (.04, H + .018, z + .01), (.15, H + .006, z + .06)], [.009, .026, .026, .009], rgb(0xb39d72), CORDA, 4); [s.tubo([(.02, H + .015, z), (.07 * k + .02, H + .02, z + .03), (.13 * k + .02, H + .006, z + .06)], .009, rgb(0xb39d72), CORDA, 10) for k in ((1, -1) if A else ())]
    return s
from redini import redini
MARE = dict(boa=boa, barile=barile, cassa=cassa, muro=muro, muro_angolo=muro_angolo, varco=varco, varco_chiuso=varco_chiuso, relitto_prua=relitto_prua, relitto_poppa=relitto_poppa, palla=palla, catena_tiro=catena_tiro, contrabbando=contrabbando, redini_cavallo=lambda A, seme=1: redini(A, 'cavallo'), redini_asino=lambda A, seme=1: redini(A, 'asino'))
