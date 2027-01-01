"""I disegni: una funzione per icona. Quadrato di 100 unità, x a destra, y in basso."""
import math

import numpy as np
from scipy import ndimage

from motore import (UNIT, Icon, blur, brass, cloth, crumb, gold, iron, metal, mix, noise, paper, plain, rgb, skin, smooth, steel, stone, wood)

ICONS = {}


def icon(group, label):
    """Registra un disegno con il suo gruppo e a che cosa serve nel gioco."""
    def put(f):
        ICONS[f.__name__.rstrip('_')] = (f, group, label)
        return f
    return put


RED = 0xc23322
CREAM = 0xf4e6c6
BLUE = 0x2f78a8
GREEN = 0x4f9a3a
INK = 0x24160e
OAK = 0x9a6233
DARK_OAK = 0x6a3f20
PALE = 0xd2a468


# --- Comandi ---

@icon('comandi', 'Centra la vista')
def center(i):
    for r in (0, 90, 180, 270):
        with i.at(rot=r):
            i.add(i.rect(45, 2, 10, 30, 2), brass(), 'round', 4)
    i.add(i.ring(50, 50, 33, 9.5), brass(), 'round', 4.7, carve=[(i.ring(50, 50, 33, 1.2), 0.8)])
    i.add(i.circle(50, 50, 9.5), plain(0xd42a1c, 0.8), 'round', 9.5)


@icon('comandi', 'Porto')
def port(i):
    m = iron(4, 0.22)
    i.add(i.path('M8 56 C10 80 28 95 50 97 C72 95 90 80 92 56 L76 66 L82 68 C77 78 66 85 57 86 L50 80 L43 86 C34 85 23 78 18 68 L24 66 Z'), m, 'round', 7)
    i.add(i.poly((45, 26), (55, 26), (57.5, 90), (42.5, 90), r=1), m, 'round', 6)
    i.add(i.rect(24, 30, 52, 10, 4), wood(OAK, 0), 'round', 5)
    for x in (33, 63):
        i.add(i.rect(x, 29, 4, 12, 1), m, 'round', 2, line=0.8)
    i.add(i.ring(50, 15, 9.5, 6.5), m, 'round', 3.2)


@icon('valori', 'Vita')
def life(i):
    i.add(i.path('M50 93 C20 70 6 54 6 33 C6 17 18 8 30 8 C40 8 47 14 50 21 C53 14 60 8 70 8 C82 8 94 17 94 33 C94 54 80 70 50 93 Z'), plain(0xc4201a, 0.6, vary=0.35, bump=0.3), 'puff', tall=17)
    i.shine(i.path('M17 35 C16 25 22 18 31 17', 6), 0.55, spread=1)


@icon('merci', 'Oro')
def gold_(i):
    i.add(i.circle(50, 50, 45), gold(), 'round', 5, carve=[(i.circle(50, 50, 36), 1.6)])
    teeth = 0
    for k in range(44):
        with i.at(rot=k * 360 / 44):
            teeth = teeth + i.rect(49, 6.5, 2, 4.5, 1)
    i.shade(teeth, 0.35, 0x5a2c08)
    skull(i, 50, 49, 0.58, gold(5), line=0.9)


def skull(i, cx, cy, s, mat=None, line=1.2, bones=True):
    mat = mat or plain(0xeee2c4, 0.3, vary=0.25, bump=0.2)
    with i.at(cx - 50, cy - 50, scale=s):
        if bones:
            for r in (17, -17):
                with i.at(rot=r, about=(50, 84)):
                    ends = sum(i.circle(x, y, 7.5) for x in (1, 99) for y in (77.5, 90.5))
                    i.add((i.line(10, (3, 84), (97, 84)) + ends).clip(0, 1), mat, 'round', 6, line=line / s)
        head = i.path('M50 6 C74 6 86 22 86 42 C86 54 80 60 72 63 L70 78 C62 83 38 83 30 78 L28 63 C20 60 14 54 14 42 C14 22 26 6 50 6 Z')
        i.add(head, mat, 'round', 16, 0.6, line=line / s)
        eyes = i.circle(35, 44, 10.5, 11.5) + i.circle(65, 44, 10.5, 11.5)
        nose = i.poly((50, 53), (55, 63), (45, 63), r=1)
        gaps = sum(i.rect(x - 1.1, 69, 2.2, 12) for x in (40, 50, 60))
        i.shade(eyes + nose + gaps, 0.88, 0x2a1206)


def skull_mark(i, cx, cy, s):
    """Il teschio stampato: solo la sagoma, con i vuoti."""
    with i.at(cx - 50, cy - 50, scale=s):
        head = i.path('M50 2 C76 2 88 20 88 40 C88 54 80 60 72 63 L70 78 H30 L28 63 C20 60 12 54 12 40 C12 20 24 2 50 2 Z')
        holes = i.circle(34, 42, 12) + i.circle(66, 42, 12) + i.poly((50, 52), (57, 64), (43, 64))
        bones = 0
        for r in (17, -17):
            with i.at(rot=r, about=(50, 92)):
                bones = bones + i.line(11, (-4, 92), (104, 92)) + sum(i.circle(x, y, 8) for x in (-6, 106) for y in (85, 99))
        return np.maximum((head - holes).clip(0, 1), np.clip(bones, 0, 1) * (1 - i.grow(head, 0.8)))


def sword(i, seed=3):
    """Una sciabola d'abbordaggio in diagonale, punta in alto a destra."""
    blade = i.path('M44 60 C46 40 47 20 57 2 C62 22 60 42 55 62 Z')
    i.add(blade, steel(seed), 'bevel', 5, 0.7, carve=[(i.path('M50 58 C51 42 52 28 56 14', 1.4), 1)])
    i.add(i.rect(45.5, 66, 9, 25, 3), wood(DARK_OAK, 0, seed=seed), 'round', 4.5, carve=[(i.rect(44, y, 12, 1.4), 0.8) for y in (70, 75, 80, 85)])
    i.add(i.circle(50, 92, 6.5), brass(seed), 'round', 6)
    i.add(i.path('M52 64 C68 64 70 88 53 91', 5), brass(seed), 'round', 2.6)
    i.add(i.path('M34 62 C42 57 58 57 66 62 L65 68 C56 65 44 65 35 68 Z'), brass(seed), 'round', 3)


@icon('valori', 'Attacco')
def attack(i):
    with i.at(4, 2, rot=-45, scale=1.08, flip=True):
        sword(i, 7)
    with i.at(-4, 2, rot=45, scale=1.08):
        sword(i, 3)


@icon('merci', 'Rum')
def rum(i):
    glass = plain(0x5a2410, 0.95, vary=0.15, bump=0.1)
    body = i.path('M41 16 H59 V32 C59 39 80 40 80 53 V89 C80 95 76 97 72 97 H28 C24 97 20 95 20 89 V53 C20 40 41 39 41 32 Z')
    i.add(i.rect(43, 2, 14, 18, 2), crumb(0xc99a5c, 5, 0.6), ('lathe', 'y', 50))
    i.add(body, glass, ('lathe', 'y', 50), tall=0.75)
    i.add(i.rect(38.5, 15, 23, 7, 3), glass, 'round', 3)
    i.shine(i.path('M27 56 V90', 4.5), 0.35, 0xffb070, 1)
    i.shine(i.rect(70, 50, 5, 42, 2), 0.25, 0xd06020, 1.5)
    i.add(i.rect(19.5, 57, 61, 27) * body, paper(0xf0dcae), ('lathe', 'y', 50), tall=0.4, line=0.9,
          paint=[(i.rect(18, 59.5, 64, 2.4) + i.rect(18, 79, 64, 2.4), RED)])
    i.shade(skull_mark(i, 50, 67.5, 0.19), 0.92, 0x24120a)


@icon('comandi', 'Mappa')
def map_(i):
    sheet = i.path('M5 20 L34 9 L66 20 L95 9 V80 L66 91 L34 80 L5 91 Z')
    fold = lambda x, y: -abs((x - 34 + 32 * 10) % 64 - 32) * 0.33 + 11
    sea = i.path('M5 20 L34 9 L66 20 L95 9 V80 L66 91 L34 80 L5 91 Z')
    land = i.path('M12 30 C20 22 33 24 36 33 C40 42 30 45 28 52 C24 60 12 56 11 46 Z')
    isle = i.path('M66 34 C74 26 88 28 88 38 C87 47 76 48 70 46 C64 44 61 39 66 34 Z')
    dots = sum(i.line(4.4, a, b) for a, b in [((27, 60), (30, 66)), ((36, 71), (42, 73)), ((49, 72), (54, 69)), ((59, 65), (63, 62))])
    i.add(sheet, paper(0xf2dba6), fold, soft=0.6, paint=[(blur(land, 0.4), 0x7fa045, 0.95), (blur(isle, 0.4), 0x7fa045, 0.95), (dots, 0x5a3318)])
    i.add(i.line(7, (70, 58), (86, 74)) + i.line(7, (86, 58), (70, 74)) > 0.5, plain(RED, 0.2), 'round', 3, line=0.8)


@icon('comandi', 'Impostazioni')
def settings(i):
    teeth = 0
    for k in range(8):
        with i.at(rot=k * 45):
            teeth = teeth + i.poly((41.5, 20), (44, 3), (56, 3), (58.5, 20))
    gear = i.rounded((teeth + i.circle(50, 50, 36)).clip(0, 1) * (1 - i.circle(50, 50, 13)), 1.2)
    i.add(gear, brass(3), 'round', 4, carve=[(i.ring(50, 50, 24, 7), 1.6)])
    for k in range(4):
        with i.at(rot=k * 90 + 45):
            i.add(i.circle(50, 26, 2.6), iron(), 'round', 2.6, line=0.6)


@icon('merci', 'Legname')
def wood_(i):
    for n, (x, y) in enumerate([(27, 70), (73, 70), (50, 31)]):
        log_end(i, x, y, 23.5, n + 3)


@icon('merci', 'Acqua')
def water(i):
    i.add(i.path('M50 3 C60 24 83 44 83 65 C83 85 68 97 50 97 C32 97 17 85 17 65 C17 44 40 24 50 3 Z'), plain(0x1f7fc0, 0.95, vary=0.1), 'puff', tall=20)
    i.shine(i.path('M66 84 C74 78 76 70 75 62', 6), 0.5, 0x7fe0ff, 2)
    i.shine(i.path('M29 66 C29 55 35 47 41 39', 6.5), 0.75, spread=0.8)


@icon('navi', 'La tua nave')
def ship(i):
    vessel(i, 0xf4ead2, stripe=RED, flag=INK)


def vessel(i, sail, stripe=None, flag=RED, ports=3, decks=1, masts=3, band=0xd9a441, cargo=False):
    """Un veliero di fianco: scafo, vele quadre gonfie, bandiera."""
    mid = 50 if masts == 3 else 34
    i.add(i.rect(mid - 2, 6, 4, 66), wood(DARK_OAK, 90), 'round', 2)
    if masts == 3:
        for x in (26.5, 72.5):
            i.add(i.rect(x, 21, 3, 50), wood(DARK_OAK, 90), 'round', 1.5)
    i.add(i.path(f'M{mid + 2} 3 H{mid + 20} L{mid + 15} 8 L{mid + 20} 13 H{mid + 2} Z'), cloth(flag), 'round', 2, line=1)

    def sheet(x, y, w, h):
        m = i.path(f'M{x} {y} H{x + w} C{x + w + 4} {y + h * .45} {x + w + 2} {y + h * .8} {x + w} {y + h} Q{x + w / 2} {y + h - 6} {x} {y + h} C{x + 2} {y + h * .8} {x + 4} {y + h * .45} {x} {y} Z')
        i.add(m, cloth(sail, folds=0.5, angle=90), 'puff', tall=6, paint=[(i.rect(x + w * .36, y - 2, w * .28, h + 4), stripe)] if stripe else ())
        i.add(i.rect(x - 2, y - 2, w + 4, 3.4, 1.5), wood(DARK_OAK, 0), 'round', 1.6, line=0.8)
    if masts == 3:
        for q in ((15, 26, 22, 14), (12, 43, 26, 20), (64, 27, 20, 13), (62, 43, 25, 20)):
            sheet(*q)
    sheet(mid - 13, 17, 26, 17)
    sheet(mid - 17, 37, 34, 26)
    if cargo:
        for x, y in ((62, 54), (83, 54), (72.5, 33)):
            with i.at(x - 50, y - 50, scale=0.215):
                crate(i, int(x), plain_=True)
    side = i.path('M4 58 L20 60 L22 68 H76 L84 62 L98 57 C96 74 88 90 78 95 H22 C12 90 6 76 4 58 Z')
    bands = [(i.rect(0, 70 + k * 11, 100, 7), band, 0.9) for k in range(decks)]
    i.add(side, wood(0x8a5228, 0), 'round', 9, 0.7, carve=[(i.path(f'M4 {y} H98', 0.8), 0.7) for y in (80, 88.5)], paint=bands)
    for row in range(decks):
        for k in range(ports):
            x = 50 + (k - (ports - 1) / 2) * (17 if ports < 4 else 15)
            i.add(i.rect(x - 4, 69.5 + row * 11, 8, 8, 1), plain(0x1b0f0a, 0.1), 'flat', line=0.8, shadow=0)


def cross(i, r=1.0):
    with i.at(rot=45, scale=r):
        return (i.rect(39, 4, 22, 92, 5) + i.rect(4, 39, 92, 22, 5)).clip(0, 1)


@icon('comandi', 'Chiudi, rinuncia')
def close(i):
    i.add(i.rounded(cross(i, 0.98), 1.5), plain(0xb92a1c, 0.5, vary=0.3, bump=0.3), 'round', 8)


@icon('comandi', 'Conferma, fatto')
def check(i):
    i.add(i.path('M8 54 L22 40 L40 58 L80 12 L94 25 L42 86 Z'), plain(0x4c9a34, 0.5, vary=0.3, bump=0.3), 'round', 8)


@icon('comandi', 'Aggiungi')
def plus(i):
    i.add((i.rect(37, 7, 26, 86, 5) + i.rect(7, 37, 86, 26, 5)).clip(0, 1), plain(0x4c9a34, 0.5, vary=0.3, bump=0.3), 'round', 8)


@icon('comandi', 'Togli')
def minus(i):
    i.add(i.rect(7, 36, 86, 28, 5), plain(0xb0672a, 0.5, vary=0.3, bump=0.3), 'round', 8)


def horn(i):
    """Il portavoce d'ottone con cui il capitano grida gli ordini."""
    i.add(i.path('M8 40 H16 L48 16 V84 L16 60 H8 Z'), brass(5), ('lathe', 'x', 50), tall=0.8)
    i.add(i.rect(3, 34, 8, 32, 3), brass(6), 'round', 4)
    i.add(i.path('M44 9 C52 9 55 30 55 50 C55 70 52 91 44 91 C49 74 49 26 44 9 Z'), brass(7), 'round', 4)
    i.add(i.path('M23 34.5 L29 30 V70 L23 65.5 Z'), wood(DARK_OAK, 90), ('lathe', 'x', 50), tall=0.8, line=0.9)


@icon('comandi', 'Suoni accesi')
def sound(i):
    horn(i)
    for r in (17, 32):
        w = i.path(f'M{58 + r * .55 - 4} {50 - r} A{r * 1.15} {r * 1.15} 0 0 1 {58 + r * .55 - 4} {50 + r}', 7.5)
        i.add(w, plain(0x2f86b8, 0.5, vary=0.2), 'round', 3.7)


@icon('comandi', 'Suoni spenti')
def mute(i):
    horn(i)
    with i.at(26, 0, scale=0.5):
        i.add(cross(i), plain(0xc22a1c, 0.5, vary=0.3), 'round', 9, line=2.6)


@icon('comandi', 'Cerca')
def search(i):
    with i.at(rot=-45, about=(50, 50)):
        i.add(i.rect(42, 62, 16, 44, 6), wood(0x8a4f26, 90), 'round', 8)
        i.add(i.rect(41, 60, 18, 9, 2), brass(4), 'round', 4)
        i.add(i.rect(41.5, 97, 17, 7, 3), brass(4), 'round', 3)
    i.add(i.circle(39, 39, 28), plain(0xa9d6e2, 0.95, vary=0.05), 'round', 26, 0.35)
    i.shine(i.path('M20 38 C21 28 28 21 37 20', 6), 0.7, spread=0.8)
    i.shine(i.path('M53 54 C56 50 58 46 58 41', 4), 0.35, spread=0.8)
    i.add(i.ring(39, 39, 31, 9.5), brass(3), 'round', 4.7)


@icon('comandi', 'Prove e strumenti')
def bench(i):
    flask = i.path('M38 8 H62 V36 L88 82 C92 90 88 96 80 96 H20 C12 96 8 90 12 82 L38 36 Z')
    i.add(flask, plain(0xc4dfe0, 0.95, vary=0.05), 'round', 12, 0.7)
    juice = i.path('M27 60 Q38 55 50 60 Q62 65 73 60 L85 83 C88 89 85 92 79 92 H21 C15 92 12 89 15 83 Z')
    i.add(juice, plain(0x3fae4c, 0.8, vary=0.3), 'round', 12, 0.6, line=0.5, shadow=0)
    for x, y, r in ((36, 78, 5), (56, 70, 4), (66, 82, 6), (47, 86, 3)):
        i.add(i.circle(x, y, r), plain(0xb7f0a0, 0.9), 'round', r, line=0, shadow=0)
    i.shine(i.path('M43 14 V38 L25 72', 4.5), 0.7, spread=0.6)
    i.add(i.rect(34, 14, 32, 7, 3), plain(0xc4dfe0, 0.95, vary=0.05), 'round', 3.5)
    i.add(i.rect(39, 2, 22, 13, 2), crumb(0xb5824a, 6, 0.6), 'round', 4)


@icon('comandi', 'Annulla, torna indietro')
def undo(i):
    m = steel(4)
    arc = i.path('M31 35 A32 32 0 1 1 22 70', 15, cap='butt')
    i.add((arc + i.poly((3, 40), (39, 8), (46, 53), r=1)).clip(0, 1), m, 'round', 6)


@icon('comandi', 'Ritirata')
def retreat(i):
    # Un'inversione di rotta: si gira e si scappa.
    shape = i.path('M78 94 V44 A21 21 0 0 0 36 44 V60', 17, cap='butt') + i.poly((8, 58), (64, 58), (36, 95), r=1.2)
    i.add(shape.clip(0, 1), plain(0xf0a21e, 0.6, vary=0.3, bump=0.3), 'round', 7)


@icon('comandi', 'Segui con la vista')
def follow(i):
    with i.at(rot=-35):
        i.add(i.path('M-2 43 H26 V57 H-2 Z'), brass(3), ('lathe', 'x', 50))
        i.add(i.path('M22 39 H54 V61 H22 Z'), brass(4), ('lathe', 'x', 50))
        i.add(i.path('M50 34 L94 30 V70 L50 66 Z'), wood(0x7a3f1e, 0), ('lathe', 'x', 50))
        for x, w, h in ((19, 7, 26), (48, 8, 36), (90, 11, 45), (-5, 6, 21)):
            i.add(i.rect(x, 50 - h / 2, w, h, 2), brass(6), ('lathe', 'x', 50))


@icon('comandi', 'Rotte e flotta')
def route(i):
    for x, y in ((40, 92), (55, 86), (63, 73)):
        i.add(i.circle(x, y, 5), plain(CREAM, 0.2), 'round', 4, line=2)
    pin(i, 24, 92, 0.86, 0x2f86b8)
    pin(i, 76, 62, 0.86, RED)


def pin(i, x, y, s, color):
    with i.at(x - 50, y - 96, scale=s, about=(50, 96)):
        i.add(i.path('M50 98 C46 82 27 70 27 50 C27 36 37 27 50 27 C63 27 73 36 73 50 C73 70 54 82 50 98 Z'), plain(color, 0.6, vary=0.25), 'round', 9)
        i.add(i.circle(50, 50, 9.5), plain(0xfbf0d8, 0.3), 'round', 4)


@icon('comandi', 'Risorse e lavorazioni')
def flow(i):
    # Dal tronco alle assi: la materia prima diventa merce.
    log_end(i, 26, 27, 23, 3)
    for k, y in enumerate((60, 74, 88)):
        i.add(i.rect(42 + (k % 2) * 3, y - 1, 52, 11.5, 1), wood(PALE, 0, seed=k + 4), 'round', 2.5)
    i.add((i.path('M57 21 C72 21 78 28 78 38', 10, cap='butt') + i.poly((64, 35), (92, 35), (78, 54), r=1)).clip(0, 1), plain(0x4c9a34, 0.5, vary=0.3), 'round', 4.5)


def log_end(i, x, y, r, seed):
    k = r / 23.5
    i.add(i.rounded(i.circle(x, y, r), 2), wood(0x6b4527, 90, seed=seed), 'round', 5 * k, tall=0.8)
    i.add(i.circle(x, y, r * .79), plain(0xdcaa68, 0.12, seed, 0.3, 0.3), 'round', 2, 0.5, line=0.7,
          paint=[(sum(i.ring(x + 1, y + .5, q * k, 1.1) for q in (5, 9.5, 14)), 0x9a6530, 0.9), (i.circle(x + 1, y + .5, 2), 0x8a5426)],
          carve=[(i.line(1, (x + 1, y), (x + 13 * k, y - 11 * k + seed)), 1)])


def star_shape(i, cx=50, cy=53, r=49, inner=0.44):
    return i.poly(*[(cx + (r if k % 2 == 0 else r * inner) * math.sin(k * math.pi / 5), cy - (r if k % 2 == 0 else r * inner) * math.cos(k * math.pi / 5)) for k in range(10)], r=1)


@icon('valori', 'Punti, esperienza')
def star(i):
    i.add(star_shape(i), gold(3), 'bevel', 30, 0.55)


@icon('comandi', 'Assegna i punti da solo')
def auto(i):
    m = steel(5)
    for r in (0, 180):
        with i.at(rot=r):
            i.add((i.path('M12 58 A39 39 0 0 1 70 16.5', 11, cap='butt') + i.poly((63, 1), (90, 26), (58, 34), r=1)).clip(0, 1), m, 'round', 5)
    i.add(star_shape(i, 50, 51.5, 25), gold(3), 'bevel', 16, 0.6)


@icon('comandi', 'Pericolo, mostri')
def danger(i):
    tri = i.poly((50, 6), (97, 91), (3, 91), r=3)
    i.add(tri, plain(0x2c2320, 0.3, vary=0.3), 'round', 5)
    i.add(i.poly((50, 23), (83, 82), (17, 82), r=2), plain(0xf3b01f, 0.4, vary=0.3, bump=0.3), 'round', 3, 0.6, line=0.6)
    i.add(i.path('M43.5 38 Q50 34 56.5 38 L53.5 63 Q50 65 46.5 63 Z'), plain(0x241812, 0.4), 'round', 4, line=0)
    i.add(i.circle(50, 72.5, 5), plain(0x241812, 0.4), 'round', 4, line=0)


@icon('comandi', 'Chiuso, da sbloccare')
def lock(i):
    i.add(i.path('M26 52 V32 A24 24 0 0 1 74 32 V52', 12, cap='butt'), iron(5, 0.15), 'round', 6)
    i.add(i.rect(11, 43, 78, 53, 8), brass(8), 'round', 6)
    for x in (20, 80):
        for y in (52, 87):
            i.add(i.circle(x, y, 3.4), brass(3), 'round', 3, line=0.7)
    i.add(i.circle(50, 69, 17), brass(4), 'round', 3, line=0.8)
    i.shade((i.circle(50, 64, 6.5) + i.poly((46.5, 66), (53.5, 66), (56, 80), (44, 80))).clip(0, 1), 0.93, 0x1a0d06)


@icon('comandi', 'Tempo')
def clock(i):
    i.add(i.circle(50, 50, 46), brass(4), 'round', 9)
    marks = 0
    for k in range(12):
        with i.at(rot=k * 30):
            marks = marks + i.rect(48, 18, 4, 9 if k % 3 == 0 else 5, 0.5)
    i.add(i.circle(50, 50, 35), paper(0xfbf1da), 'round', 2, 0.3, line=0.9, paint=[(marks, 0x2a1a10)])
    i.shade((i.circle(50, 50, 35) - i.circle(52.5, 54, 35)).clip(0, 1), 0.35)
    steel_ = plain(0x20242c, 0.6)
    i.add(i.poly((46.5, 54), (48.5, 24), (51.5, 24), (53.5, 54)), steel_, 'round', 2, line=0)
    with i.at(rot=118):
        i.add(i.poly((46, 53), (48, 32), (52, 32), (54, 53)), steel_, 'round', 2, line=0)
    i.add(i.circle(50, 50, 5), brass(3), 'round', 4, line=0.6)


@icon('valori', "Umore dell'equipaggio")
def mood(i):
    face = plain(0xd98f5c, 0.25, vary=0.3, bump=0.2)
    for x in (10, 90):
        i.add(i.circle(x, 56, 8, 10), face, 'round', 6)
    i.add(i.path('M50 10 C76 10 88 28 88 52 C88 80 70 96 50 96 C30 96 12 80 12 52 C12 28 24 10 50 10 Z'), face, 'round', 22, 0.55)
    i.shade(blur(i.path('M14 60 C22 74 34 66 50 66 C66 66 78 74 86 60 C88 84 70 97 50 97 C30 97 12 84 14 60 Z'), 1.6), 0.32, 0x3a2418)
    i.add(i.path('M25 66 Q50 74 75 66 C74 84 62 91 50 91 C38 91 26 84 25 66 Z'), plain(0x5a130e, 0.2), 'flat', line=1.2, shadow=0)
    i.add(i.path('M29 68.5 Q50 75.5 71 68.5 L69 76 Q50 82 31 76 Z'), plain(0xfbf3e0, 0.6), 'round', 3, line=0, shadow=0)
    for x in (33, 67):
        i.add(i.circle(x, 51, 6, 7.5), plain(0x21130c, 0.9), 'round', 5, line=0, shadow=0)
        i.flat(i.circle(x - 2, 48, 2), 0xffffff)
    i.add(i.path('M43 60 Q50 66 57 60 Q55 50 50 49 Q45 50 43 60 Z'), face, 'round', 6, line=0, shadow=0.35)
    red = cloth(RED, folds=0.8, angle=0)
    i.add(i.path('M86 30 C96 34 100 46 94 56 L88 48 L83 52 Z'), red, 'round', 4)
    i.add(i.path('M8 40 C8 14 28 3 50 3 C72 3 92 14 92 40 Q50 27 8 40 Z'), red, 'round', 14, 0.7,
          paint=[(sum(i.circle(x, y, 3.4) for x, y in ((24, 22), (42, 14), (60, 15), (77, 24), (33, 28), (51, 26), (68, 29))), 0xf7ead0)])


@icon('valori', 'Stiva')
def hold(i):
    crate(i)


def crate(i, seed=1, plain_=False):
    for k in range(4):
        i.add(i.rect(10, 11 + k * 20, 80, 19.5, 1), wood(0xa9713a, 0, seed=seed + k), 'round', 1.8, line=0.8)
    if plain_:
        i.add(i.rect(4, 4, 92, 92, 2) - i.rect(20, 20, 60, 60), wood(0x9a6431, 0, seed=seed), 'round', 1.5)
        i.add(i.line(15, (18, 18), (82, 82)), wood(0x8d5a2b, 45, seed=seed), 'round', 1, line=0.8)
        return
    with i.at(rot=45):
        i.add(i.rect(-3, 43, 106, 14), wood(0x8d5a2b, 0, seed=seed + 6), 'round', 2)
    for x, y, w, h, a in ((4, 4, 14, 92, 90), (82, 4, 14, 92, 90), (4, 4, 92, 14, 0), (4, 82, 92, 14, 0)):
        i.add(i.rect(x, y, w, h, 1.5), wood(0x9a6431, a, seed=seed + x + y), 'round', 3)
    for x in (11, 89):
        for y in (11, 89):
            i.add(i.circle(x, y, 3), iron(3), 'round', 2.6, line=0.6)


@icon('valori', 'Raggio di tiro')
def range_(i):
    # Il cerchio tratteggiato che nel gioco segna fin dove arrivano i cannoni.
    for k in range(8):
        with i.at(rot=k * 45 + 22.5):
            i.add(i.path('M39 8.4 A43 43 0 0 1 61 8.4', 10, cap='butt'), plain(RED, 0.3, vary=0.3, bump=0.3), 'bevel', 2, 0.8)
    i.add((i.rect(50, 45, 22, 10) + i.poly((66, 34), (66, 66), (84, 50), r=1)).clip(0, 1), plain(CREAM, 0.2, vary=0.25), 'round', 4, line=1.8)
    cannonball(i, 40, 50, 18)


def cannonball(i, x, y, r, seed=4):
    i.add(i.circle(x, y, r), iron(seed, 0.12), 'round', r, 0.95)
    i.shine(i.circle(x - r * .38, y - r * .42, r * .22), 0.55, spread=r * .09)


@icon('valori', 'Velocità, salpa')
def sails(i):
    i.add(i.rect(46.5, 1, 7, 98, 3), wood(DARK_OAK, 90), 'round', 3.5)
    canvas = cloth(0xf6ecd6, folds=1.0, angle=90)
    for x, y, top, low, h, a in ((50, 9, 25, 31, 25, 5), (50, 43, 37, 45, 45, 8)):
        m = i.path(f'M{x - top} {y} H{x + top} C{x + low + 2} {y + h * .3} {x + low + 3} {y + h * .75} {x + low} {y + h} Q{x} {y + h - a * 1.7} {x - low} {y + h} C{x - low - 3} {y + h * .75} {x - low - 2} {y + h * .3} {x - top} {y} Z')
        i.add(m, canvas, 'puff', tall=a * 1.7, paint=[(i.path(f'M{x - 9} {y - 3} H{x + 9} L{x + 11} {y + h} H{x - 11} Z'), RED)])
        i.add(i.rect(x - top - 5, y - 5, top * 2 + 10, 7.5, 3.5), wood(OAK, 0), 'round', 3.7)
        for k in (-0.72, -0.36, 0.36, 0.72):
            i.add(i.rect(x + k * top - 1.7, y - 6, 3.4, 10, 1.5), cloth(0xd9c08a), 'round', 1.7, line=0.7)

# --- Luoghi e lavori ---

@icon('luoghi', 'Cantiere, ripara')
def repair(i):
    with i.at(-3, 3, rot=40):
        i.add(i.path('M44 30 H56 L58 98 Q50 103 42 98 Z'), wood(0xa9692f, 90), 'round', 6)
        i.add(i.path('M22 10 L30 6 H66 C78 6 88 14 93 27 C84 22 76 23 68 29 L64 33 H30 L22 29 Z'), steel(4, 0.12), 'round', 7)
        i.add(i.rect(13, 6, 12, 27, 3), steel(5, 0.1), 'round', 4)
        i.add(i.rect(41, 4, 18, 31, 2), steel(6), 'round', 4, line=0.8)


@icon('luoghi', 'Negozio')
def shop(i):
    i.add(i.rect(12, 40, 76, 55, 1), wood(0x5a3319, 90), 'flat')
    i.shade(i.rect(12, 40, 76, 24), 0.5)
    for x in (10, 82):
        i.add(i.rect(x, 34, 8, 62, 1), wood(OAK, 90), 'round', 3)
    # Merce sul banco.
    for x, y, r, c in ((29, 61, 7, 0xd98a2a), (39, 62, 6, 0xd98a2a), (34, 54, 6, 0xe0992f)):
        i.add(i.circle(x, y, r), plain(c, 0.4, vary=0.3), 'round', r, line=0.9)
    i.add(i.rect(52, 52, 9, 17, 2), plain(0x2f7a4a, 0.9), ('lathe', 'y', 56.5), line=0.9)
    i.add(i.rect(54.5, 45, 4, 9, 1), plain(0x2f7a4a, 0.9), 'round', 2, line=0.9)
    i.add(i.path('M66 69 C64 60 67 55 71 54 L69 50 H77 L75 54 C80 56 82 61 80 69 Z'), cloth(0xd9c08a), 'round', 6, line=0.9)
    for k, y in enumerate((68, 81)):
        i.add(i.rect(6, y, 88, 13.5, 1.5), wood(PALE if k == 0 else 0xb67c42, 0, seed=k + 2), 'round', 3)
    # Tenda a righe con il bordo a onde.
    w = 92 / 6
    for k in range(6):
        x = 4 + k * w
        t = 10 + k * 80 / 6
        m = i.path(f'M{t} 8 H{t + 80 / 6} L{x + w} 34 V38 A{w / 2} 8 0 0 1 {x} 38 V34 Z')
        i.add(m, cloth(RED if k % 2 == 0 else 0xf8eed8, seed=k), 'round', 5, 0.7, line=0.8)
    i.add(i.rect(8, 4, 84, 7, 3), wood(OAK, 0), 'round', 3.5)


@icon('luoghi', 'Magazzino')
def store(i):
    for k in range(8):
        i.add(i.rect(12 + k * 9.5, 47, 9.6, 48), wood(0x9c3a28, 90, seed=k), 'round', 1.6, line=0.6)
    i.add(i.poly((50, 8), (89, 46), (11, 46)), wood(0x9c3a28, 90, seed=9), 'flat', line=0)
    i.add(i.path('M50 1 L98 45 L91 53 L50 16 L9 53 L2 45 Z'), wood(0x5b3a22, 0), 'round', 4)
    i.add(i.rect(41, 26, 18, 15, 1), plain(0x1b100a, 0.1), 'flat', line=2.2)
    i.add(i.rect(23, 50, 54, 45), wood(0x3a2213, 90), 'flat', line=2)
    for x in (24, 51):
        i.add(i.rect(x, 51, 25, 44, 1), wood(PALE, 90, seed=x), 'round', 1.5, line=0.9)
        a, b = ((x + 3, 90), (x + 22, 56)) if x == 24 else ((x + 3, 56), (x + 22, 90))
        i.add(i.line(5, a, b, cap='butt') * i.rect(x, 51, 25, 44), wood(OAK, 0), 'round', 2, line=0.7)
        for y in (52, 88):
            i.add(i.rect(x, y, 25, 6), wood(OAK, 0, seed=y), 'round', 2, line=0.7)
    i.add(i.rect(45, 70, 3.6, 9, 1.5), iron(), 'round', 1.8, line=0.6)
    i.add(i.rect(52, 70, 3.6, 9, 1.5), iron(), 'round', 1.8, line=0.6)


@icon('luoghi', 'Sbarca e conquista')
def land(i):
    i.add(i.path('M3 84 Q14 76 26 80 Q38 74 50 78 Q64 73 76 79 Q88 76 97 84 Q92 97 50 97 Q8 97 3 84 Z'), plain(0x2f8fc4, 0.8, vary=0.4), 'round', 7)
    i.add(i.path('M14 84 C18 68 34 62 50 62 C68 62 82 69 87 84 C74 91 28 91 14 84 Z'), stone(0xe3c583, 5, 0.6), 'round', 12, 0.7)
    i.add(i.path('M24 72 C28 60 40 58 47 58 C60 58 70 62 75 72 Q50 80 24 72 Z'), skin(0x5f9a3a, 0x3f7428, 5, 2, 0.8, 0.1, 1.2), 'round', 8)
    i.add(i.rect(33, 4, 6.5, 66, 3), wood(OAK, 90), 'round', 3)
    i.add(i.path('M39 9 C52 3 62 16 92 8 C86 19 86 30 92 42 C66 50 54 36 39 44 Z'), cloth(0xc8301f, folds=2.2, angle=80), 'round', 8, 0.6)
    skull(i, 64, 25, 0.25, plain(0xf6ecd4, 0.1, bump=0.05), line=0)
    i.add(i.circle(36, 5, 5), gold(), 'round', 5)


@icon('luoghi', 'Torre')
def tower(i):
    i.add(i.path('M22 96 L28 38 H72 L78 96 Z'), masonry(i, 0xb7a68a), ('lathe', 'y', 50), tall=0.55)
    i.add(i.path('M14 98 L20 85 H80 L86 98 Z'), masonry(i, 0xa09078), ('lathe', 'y', 50), tall=0.5)
    i.add(i.path('M14 18 H28 V26 H36 V18 H46 V26 H54 V18 H64 V26 H72 V18 H86 V41 L80 47 H20 L14 41 Z'), masonry(i, 0xc4b496, 3), ('lathe', 'y', 50), tall=0.5)
    stones = ['M20 36 H36 M28 36 V46', 'M58 32 H80 M69 32 V42', 'M30 56 H38 M34 56 V65', 'M63 62 H74 M68 53 V62', 'M27 74 H36 M31 74 V83', 'M64 78 H75 M69 78 V85', 'M46 40 H56']
    for d in stones:
        i.shade(i.path(d, 1.7), 0.8, 0x4a3826)
    i.add(i.path('M39 98 V82 A11 11 0 0 1 61 82 V98 Z'), wood(0x5a3319, 90), 'round', 2, line=2)
    for x in (50,):
        i.add(i.circle(x, 58, 9), stone(0x8d7d66), 'round', 3)
        i.add(i.circle(x, 58, 6), plain(0x17100c, 0.2), 'flat', line=0.6)


def masonry(i, color, rows=6):
    base = stone(color, 9)

    def make(x, y, d):
        c, h, g, m = base(x, y, d)
        row = np.floor(y / 9)
        fx = (x + (row % 2) * 7) % 14
        fy = y % 9
        gap = np.minimum(np.minimum(fx, 14 - fx), np.minimum(fy, 9 - fy))
        joint = 1 - smooth(0.2, 1.2, gap)
        tone = noise(np.floor((x + (row % 2) * 7) / 14) * 3.7, row * 5.3, 21, 1)
        c = c * (0.82 + 0.36 * tone)[..., None] * (1 - 0.5 * joint)[..., None]
        return c, h * 0.8 - joint * 1.4, g, m
    return make


@icon('luoghi', 'Mari')
def sea(i):
    i.add(i.circle(50, 50, 46), plain(0x9fd4ea, 0.2, vary=0.1), 'round', 3)
    i.add(i.circle(68, 28, 11), plain(0xffe08a, 0.3, vary=0.05), 'flat', line=0, shadow=0, glow=0.7)
    disc_ = i.circle(50, 50, 46)
    for k, (y, c, off) in enumerate(((44, 0x3f9fcb, 0), (59, 0x2a7fb2, 13), (75, 0x1b5f92, 4))):
        d = f'M-30 {y}'
        for n in range(6):
            x = -30 + off + n * 26
            d += f' C{x + 8} {y + 1} {x + 12} {y - 13} {x + 20} {y - 11} C{x + 14} {y - 7} {x + 17} {y + 2} {x + 26} {y}'
        m = i.path(d + ' V120 H-30 Z') * disc_
        i.add(m, plain(c, 0.8, vary=0.4, bump=0.5), 'round', 6, line=0.9)
        foam = (m - ndimage_shift(m, 3.2)).clip(0, 1) * disc_
        i.add(foam, plain(0xf4fbfb, 0.4), 'round', 2, line=0, shadow=0)
    i.add(i.ring(50, 50, 45, 6), brass(5), 'round', 3)


def ndimage_shift(m, dy):
    return ndimage.shift(m, (dy * UNIT, 0), order=0)


# --- Navi ---

@icon('navi', 'Vascello, navi da guerra')
def ward(i):
    vessel(i, 0xf4ead2, stripe=BLUE, flag=BLUE, ports=3, decks=2, band=0x2f6f9f)


@icon('navi', 'Bombarda')
def bomb(i):
    vessel(i, 0xe9dcc0, flag=INK, ports=0, masts=1, band=0x3a2a20)
    cannonball(i, 71, 45, 21, 5)
    i.add(i.rect(74, 19, 11, 10, 2), iron(6), 'round', 4)
    i.add(i.path('M80 19 C82 10 88 13 91 8', 3.6), cloth(0xd9b878), 'round', 1.8)
    spark(i, 92, 7, 9)


def spark(i, x, y, r):
    i.add(star_shape(i, x, y, r, 0.45), plain(0xff9a1e, 0.1), 'flat', line=0.8, glow=0.8)
    i.add(star_shape(i, x, y, r * .55, 0.5), plain(0xffee9a, 0.1), 'flat', line=0, shadow=0, glow=0.9)


@icon('navi', 'Fluyt, mercantile')
def trader(i):
    vessel(i, 0xead3a0, stripe=0x4c8a3a, flag=0x4c8a3a, ports=0, masts=1, band=0x4c8a3a, cargo=True)


# --- Dotazioni ---

@icon('valori', 'Batteria navale')
def guns(i):
    i.add(i.path('M14 60 H52 V68 H64 V76 H78 V86 H10 Z'), wood(0x8a4a26, 0), 'round', 5)
    with i.at(rot=-8, about=(40, 50)):
        i.add(i.path('M4 47 H10 V36 H40 L94 40 V60 L40 66 H10 V55 H4 Z'), iron(4, 0.18), ('lathe', 'x', 51), tall=0.85)
        i.add(i.circle(4, 51, 6), iron(5, 0.1), 'round', 6)
        for x, h, w in ((12, 36, 6), (38, 34, 6), (90, 28, 8)):
            i.add(i.rect(x, 51 - h / 2, w, h, 2), iron(6, 0.1), ('lathe', 'x', 51), tall=0.85, line=0.8)
    for x, r in ((25, 14), (66, 12)):
        i.add(i.circle(x, 84, r), wood(0x6a3a1c, 0, seed=x), 'round', 5)
        i.add(i.circle(x, 84, r * .36), iron(3), 'round', 4)
    i.add(i.rect(33, 58, 18, 5, 2), iron(7), 'round', 2.4, line=0.8)


SHIELD = 'M50 3 C64 10 80 13 91 12 C93 50 84 80 50 98 C16 80 7 50 9 12 C20 13 36 10 50 3 Z'


@icon('valori', 'Scafo rinforzato')
def hull(i):
    whole = i.path(SHIELD)
    for k in range(7):
        i.add(whole * i.rect(8 + k * 12, 0, 12.1, 100), wood(0x9a6233 if k % 2 else 0x8a5428, 90, seed=k + 2), 'round', 1.6, line=0.7)
    for y in (31, 60):
        i.add(whole * i.rect(0, y, 100, 13), iron(4, 0.2), 'round', 3)
        for x in (22, 40, 60, 78):
            i.add(i.circle(x, y + 6.5, 3.6) * i.grow(whole, -4), steel(3), 'round', 3.6, line=0.7)
    rim = (whole - i.grow(whole, -8)).clip(0, 1)
    i.add(rim, steel(5, 0.08), 'round', 4)


@icon('valori', 'Corazza di scaglie')
def armour(i):
    whole = i.path(SHIELD)
    i.add(whole, plain(0x123f33, 0.5), 'flat')
    for row in range(7, -1, -1):
        y = 10 + row * 12
        for k in range(-1, 8):
            x = k * 15 + (row % 2) * 7.5 + 2
            m = i.path(f'M{x - 8} {y - 4} H{x + 8} V{y + 4} C{x + 8} {y + 11} {x + 3} {y + 14} {x} {y + 16} C{x - 3} {y + 14} {x - 8} {y + 11} {x - 8} {y + 4} Z') * whole
            if m.max() > 0.5:
                i.add(m, serpent_scale(x + row * 3), 'round', 5, 0.7, line=0.8, shadow=0.4, drop=0.6)
    i.add((whole - i.grow(whole, -7.5)).clip(0, 1), brass(5), 'round', 3.7)


def serpent_scale(seed=0):
    """Verde cangiante, come le penne del collo di un piccione."""
    def make(x, y, d):
        n = noise(x * 0.05 + seed * 0.13, y * 0.05, 31, 3)
        c = mix(mix(rgb(0x1f8a5a), rgb(0x57c06a), smooth(0.35, 0.7, n)), rgb(0x3f7fb0), smooth(0.62, 0.9, noise(x * 0.04 + 9, y * 0.07 + seed, 33, 2)) * 0.8)
        c = mix(c, rgb(0x7a4f9a), smooth(0.7, 0.95, noise(x * 0.05 + 3, y * 0.05, 35, 2)) * 0.5)
        lines = np.sin(x * 2.2) * 0.12
        return c, lines + n * 0.2, 0.55, 0.25
    return make


# --- Merci ---

@icon('merci', 'Cibo')
def food(i):
    # Un cosciotto arrosto: la galletta è un'altra merce.
    with i.at(rot=45, about=(50, 50)):
        bone = plain(0xf0e6cc, 0.4, vary=0.3, bump=0.3)
        i.add((i.rect(43, 66, 14, 34, 5) + i.circle(42, 101, 8.5) + i.circle(58, 101, 8.5)).clip(0, 1), bone, 'round', 7)
        i.add(i.path('M50 -8 C76 -8 84 14 81 34 C78 54 64 74 57 80 H43 C36 74 22 54 19 34 C16 14 24 -8 50 -8 Z'), crumb(0xb5591f, 5, 0.8, 0x5e240a, 0.7), 'puff', tall=20)
    i.shine(i.path('M46 22 C52 14 62 12 70 16', 6), 0.45, 0xffd0a0, 1.6)


def leaf(i, x, y, rot, long, wide, color=0x4c8f33):
    with i.at(x - 50, y - 50, rot=rot):
        m = i.path(f'M50 50 C{50 + long * .3} {50 - wide} {50 + long * .75} {50 - wide * .7} {50 + long} 50 C{50 + long * .75} {50 + wide * .7} {50 + long * .3} {50 + wide} 50 50 Z')
        i.add(m, plain(color, 0.25, vary=0.4, bump=0.4), 'round', 3, line=1.0, carve=[(i.line(0.9, (50, 50), (50 + long, 50)), 0.8)])


@icon('merci', 'Canna da zucchero')
def cane(i):
    # Un fascio appena tagliato: canne lunghe, nodi fitti, tagli obliqui e foglie come nastri.
    def blade(pts, w, c):
        i.add(i.taper(pts, [w * .7, w, w * .7, 0.5]), plain(c, 0.25, vary=0.45, bump=0.4), 'round', 3, line=1.1)
    for pts, w, c in (([(27, 34), (15, 20), (2, 27), (-2, 44)], 9, 0x4f9434), ([(73, 34), (85, 20), (98, 27), (102, 44)], 9, 0x4f9434),
                      ([(38, 26), (32, 8), (18, 3)], 9, 0x67ab45), ([(62, 26), (68, 8), (82, 3)], 9, 0x67ab45)):
        blade(pts, w, c)
    for x, top, c, a in ((24, 22, 0x8a5a4a, -9), (76, 24, 0x7f5046, 9), (41, 9, 0x9a6b4a, -3), (59, 13, 0x94644c, 3)):
        with i.at(rot=a, about=(50, 92)):
            def stalk(px, py, d, c=c, top=top, x=x):
                n = noise(px * 0.12, py * 0.05, x, 3)
                base = mix(rgb(0x9cbc46), rgb(c), np.clip(smooth(top + 25, 118, py) + (n - 0.5) * 0.7, 0, 1))
                return base * (0.85 + 0.3 * n)[..., None], n * 0.3, 0.35, 0
            i.add(i.poly((x - 9, top + 9), (x + 9, top), (x + 9, 98), (x - 9, 98), r=0.6), stalk, ('lathe', 'y', x), tall=0.9)
            i.add(i.poly((x - 9, top + 9), (x + 9, top), (x + 9, top + 6), (x - 9, top + 15), r=1), plain(0xfaf3cc, 0.2, vary=0.3), 'round', 1.5, line=0.7)
            for y in range(top + 26, 96, 15):
                i.add(i.rect(x - 9.8, y, 19.6, 3, 1.5), plain(0xe6dba0, 0.3), ('lathe', 'y', x), line=0.5)
    rope(i, [(11, 70), (50, 75), (89, 70)], 9)


@icon('merci', 'Ferro')
def iron_(i):
    # Minerale appena scavato: metallo grigio con la ruggine.
    rocks(i, 0x8f979c, 0xa0522a, (['M4 82 L8 62 L20 66 L18 78 L30 84 L26 98 Z', 'M50 56 L66 62 L60 74 L48 70 Z'], ['M80 78 L98 72 L98 90 L82 97 L74 90 Z'], ['M34 14 L50 8 L46 22 L32 30 Z', 'M60 44 L78 36 L72 54 L58 58 Z']))


def rocks(i, rock, vein, parts, lumps=False):
    """Tre sassi a facce, con macchie o pepite dal bordo netto."""
    shapes = ['M30 48 L46 40 L62 50 L68 74 L58 94 L22 96 L4 82 L8 60 Z', 'M60 52 L78 46 L94 60 L97 82 L84 95 L56 96 L46 78 Z', 'M36 16 L56 6 L74 18 L78 40 L64 58 L40 60 L26 44 Z']
    edges = ['M34 66 L30 50 M34 66 L10 80 M34 66 L64 74', 'M76 68 L78 48 M76 68 L54 88 M76 68 L95 80', 'M50 30 L56 8 M50 30 L28 44 M50 30 L76 38']
    for d, e, own in zip(shapes, edges, parts):
        whole = i.rounded(i.path(d), 1.2)
        spots = [i.rounded(i.path(q), 0.8) * whole for q in own]
        i.add(whole, plain(rock, 0.1, vary=0), 'round', 5, paint=[] if lumps else [(q, vein) for q in spots])
        i.shade(i.path(e, 1.7) * i.grow(whole, -2), 0.85, 0x301a10)
        if lumps:
            for q in spots:
                i.add(q, plain(vein, 0.1, vary=0), 'round', 3, line=1.0)


@icon('merci', 'Grano')
def grain(i):
    straw = plain(0xd9a63a, 0.25, vary=0.4, bump=0.3)
    for a in (-34, -22, -11, 0, 11, 22, 34):
        with i.at(rot=a * 0.72, about=(50, 66)):
            i.add(i.rect(48, 40, 4, 58, 1.5), straw, 'round', 2, line=0.8)
    for a in (-34, 34, -22, 22, -11, 11, 0):
        with i.at(rot=a, about=(50, 74)):
            for k in range(4):
                y = 40 - k * 8.6
                for s in (-1, 1):
                    with i.at(s * 3.6, y - 50, rot=s * 24):
                        i.add(i.circle(50, 50, 3.9, 6.8), plain(0xe9b63c, 0.35, vary=0.3), 'round', 4, line=0.8)
            i.add(i.circle(50, 6, 3.6, 7), plain(0xf2c650, 0.35, vary=0.3), 'round', 4, line=0.8)
    i.add(i.path('M32 62 Q50 69 68 62 L70 72 Q50 79 30 72 Z'), cloth(RED), 'round', 5)


@icon('merci', 'Farina')
def flour(i):
    sack = cloth(0xe9dcbe, folds=1.2, angle=90, weave=1.3)
    i.add(i.path('M34 6 Q42 12 50 7 Q58 12 66 5 C70 14 64 20 63 25 H37 C36 20 30 14 34 6 Z'), sack, 'round', 6)
    i.add(i.path('M37 24 H63 C78 32 90 50 90 72 C90 90 82 96 72 96 H28 C18 96 10 90 10 72 C10 50 22 32 37 24 Z'), sack, 'puff', tall=20)
    i.add(i.rect(34, 20, 32, 7.5, 3.5), cloth(0xa9773a), 'round', 3.5)
    ear = 0
    for s in (-1, 1):
        for k in range(4):
            with i.at(s * 6.5, 6 + k * 9, rot=s * 32):
                ear = ear + i.circle(50, 50, 4, 7)
    ear = (ear + i.circle(50, 46, 4, 7) + i.rect(48.5, 50, 3, 38)).clip(0, 1)
    i.shade(ear, 0.85, 0xb97a1c)


@icon('merci', 'Gallette')
def biscuit(i):
    for x, y, r in ((32, 34, 27), (68, 40, 27), (49, 67, 29)):
        i.add(i.circle(x, y, r), crumb(0xdda55a, x, 0.7), 'round', 7, 0.7)
        holes = 0
        for a in range(6):
            holes = holes + i.circle(x + r * .52 * math.cos(a * math.pi / 3), y + r * .52 * math.sin(a * math.pi / 3), 2.5)
        i.shade(holes + i.circle(x, y, 2.5), 0.85, 0x4a2208)


@icon('merci', 'Assi')
def plank(i):
    for k, (x, y, w) in enumerate(((4, 75, 92), (9, 52, 86), (3, 29, 90), (12, 6, 78))):
        i.add(i.rect(x, y, w, 21, 1.5), wood(PALE if k % 2 else 0xc18c50, 0, seed=k * 3 + 2, old=0.3), 'round', 3)
        for q in (x + 7, x + w - 7):
            i.add(i.circle(q, y + 10.5, 2.6), iron(3), 'round', 2.4, line=0.5)


def bar(i, x, y, w, h, mat):
    i.add(i.poly((x + w * .13, y), (x + w * .87, y), (x + w, y + h), (x, y + h), r=1), mat, 'bevel', 5, 0.8, carve=[(i.poly((x + w * .3, y + h * .32), (x + w * .7, y + h * .32), (x + w * .76, y + h * .7), (x + w * .24, y + h * .7), r=1), 1.0)])


def bars(i, make):
    for k, (x, y) in enumerate(((3, 66), (51, 66), (27, 38), )):
        bar(i, x, y, 46, 28, make(k))


@icon('merci', 'Lingotti')
def ingot(i):
    bars(i, lambda k: steel(k + 3))


@icon('merci', "Lingotti d'oro")
def bullion(i):
    bars(i, lambda k: gold(k + 3))
    for x, y, r in ((50, 16, 15), (16, 44, 11), (86, 46, 11)):
        glint(i, x, y, r)


def glint(i, x, y, r):
    m = i.path(f'M{x} {y - r} Q{x + r * .14} {y - r * .14} {x + r} {y} Q{x + r * .14} {y + r * .14} {x} {y + r} Q{x - r * .14} {y + r * .14} {x - r} {y} Q{x - r * .14} {y - r * .14} {x} {y - r} Z')
    i.add(m, plain(0xfff6d0, 0.1), 'flat', line=0.3, glow=0.9, shadow=0.2)


@icon('merci', 'Cannoni')
def cannon(i):
    # Di bronzo e con la ruota a raggi: la batteria navale è di ferro, sul suo carretto basso.
    i.add(i.path('M50 54 L60 66 L20 95 Q8 101 3 93 Q0 86 10 82 Z'), wood(0x8a4a26, -35), 'round', 5, line=1.6)
    with i.at(rot=-27, about=(44, 46)):
        i.add(i.circle(-3, 46, 6.5), brass(5), 'round', 6, line=1.6)
        i.add(i.path('M4 31 H40 L90 35 V57 L40 61 H4 Q0 46 4 31 Z'), brass(4), ('lathe', 'x', 46), tall=0.85, line=1.8)
        for x, h, w in ((2, 35, 8), (37, 33, 7)):
            i.add(i.rect(x, 46 - h / 2, w, h, 2.5), brass(6), ('lathe', 'x', 46), tall=0.85, line=1.2)
        i.add(i.path('M84 31 Q92 28 97 29 V63 Q92 64 84 61 Z'), brass(6), ('lathe', 'x', 46), tall=0.85, line=1.5)
        i.add(i.circle(97, 46, 8, 17), brass(7), 'round', 3, line=1.5)
        i.add(i.circle(97.5, 46, 5, 11.5), plain(0x17120f, 0), 'flat', line=0)
    for k in range(3):
        with i.at(rot=k * 60 + 5, about=(44, 71)):
            i.add(i.rect(41.5, 48, 5, 46), wood(OAK, 90), 'round', 2.5, line=1.1)
    i.add(i.ring(44, 71, 23.5, 7.5), wood(0xa9642e, 0), 'round', 3.7, line=1.7)
    i.add(i.circle(44, 71, 7), iron(3), 'round', 5, line=1.4)


@icon('merci', 'Razioni da viaggio')
def ration(i):
    i.add(i.rect(14, 45, 68, 14), wood(0x4a2a15, 0), 'flat')
    i.add(i.path('M65 6 H75 V20 C75 26 85 28 85 38 V70 H55 V38 C55 28 65 26 65 20 Z'), plain(0x5a2410, 0.95, vary=0.15), ('lathe', 'y', 70), tall=0.75)
    i.add(i.rect(66, 1, 8, 8, 1), crumb(0xc99a5c, 5, 0.6), 'round', 3)
    i.add(i.rect(56, 42, 28, 14), paper(0xf0dcae), ('lathe', 'y', 70), tall=0.4, line=0.7)
    for x, y, a in ((22, 33, -14), (38, 30, 10)):
        with i.at(x - 50, y - 50, rot=a):
            i.add(i.circle(50, 50, 17), crumb(0xdda55a, x, 0.6), 'round', 6, 0.7)
            i.shade(sum(i.circle(50 + 8 * math.cos(q), 50 + 8 * math.sin(q), 1.9) for q in (0.5, 1.6, 2.6, 3.7, 4.7, 5.8)), 0.85, 0x4a2208)
    for k, y in enumerate((54, 74)):
        i.add(i.rect(5, y, 90, 21, 1.5), wood(0xa9713a, 0, seed=k + 3), 'round', 3)
    for x in (10, 79):
        i.add(i.rect(x, 52, 11, 45, 1.5), wood(0x8d5a2b, 90, seed=x), 'round', 3)
        for y in (62, 86):
            i.add(i.circle(x + 5.5, y, 2.6), iron(3), 'round', 2.4, line=0.5)


@icon('merci', 'Cotone')
def cotton(i):
    i.add(i.taper([(50, 100), (48, 84), (50, 66)], [8, 7, 9]), wood(0x6f4a28, 90), 'round', 4)
    for a in (-62, -22, 22, 62, 180):
        leaf(i, 50, 72, a - 90 if a != 180 else 90, 1, 1) if False else None
    for a, long in ((-128, 40), (-52, 40), (-160, 36), (-20, 36), (-90, 46)):
        leaf(i, 50, 76, a, long, 9, 0x7a5a30)
    wool = plain(0xfaf6ec, 0.05, 5, 0.14, 1.6, 1.2)
    for x, y, r in ((27, 50, 20), (73, 50, 20), (36, 27, 20), (64, 27, 20), (50, 46, 23)):
        i.add(i.rounded(i.circle(x, y, r), 2), wool, 'round', r, 0.75, line=0.9, shadow=0.4)
    for a in (-140, -40, -90):
        leaf(i, 50, 82, a, 24, 7, 0x8a6a3a)


@icon('merci', 'Tela')
def cloth_(i):
    canvas = cloth(0xefe3c6, weave=1.3)
    i.add(i.path('M14 40 H86 V90 Q74 96 62 90 T38 90 T14 90 Z'.replace('T38 90', 'Q50 84 38 90').replace('T14 90', 'Q26 96 14 90')), cloth(0xf4ead0, weave=1.3, folds=1.5, angle=90), 'round', 4, paint=[(i.rect(10, 74, 80, 5), BLUE), (i.rect(10, 66, 80, 2.4), BLUE)])
    i.add(i.rect(4, 14, 92, 36, 5), canvas, ('lathe', 'x', 32), tall=0.95)
    i.shade(i.rect(4, 44.5, 92, 1.3), 0.5)
    for x in (24, 70):
        i.add(i.rect(x, 12.5, 6.5, 39, 2), cloth(0xa9773a), ('lathe', 'x', 32), line=0.9)


@icon('merci', 'Oro grezzo')
def nugget(i):
    rocks(i, 0x8d7c6a, 0xf9bd2c, (['M12 62 L26 54 L34 62 L28 76 L14 74 Z', 'M42 76 L56 72 L58 86 L44 90 Z'], ['M68 74 L82 66 L90 76 L84 88 L70 88 Z', 'M62 56 L72 53 L72 62 L64 65 Z'], ['M42 20 L56 14 L66 24 L60 38 L44 36 Z', 'M36 46 L48 44 L50 54 L40 56 Z']), lumps=True)


@icon('merci', 'Gioielli')
def jewel(i):
    i.add(i.ring(50, 66, 25, 10), gold(4), 'round', 5)
    i.add(i.path('M28 44 L36 34 H64 L72 44 L60 52 H40 Z'), gold(5), 'round', 4)
    gem(i, 50, 25, 25, 0xc81e4a)
    glint(i, 27, 12, 9)


def gem(i, cx, cy, r, color):
    pts = [(cx + r * math.sin(k * math.pi / 4 + math.pi / 8), cy + r * .92 * math.cos(k * math.pi / 4 + math.pi / 8)) for k in range(8)]
    whole = i.poly(*pts)
    n, inner = 8, [(cx + (x - cx) * .52, cy + (y - cy) * .52) for x, y in pts]
    base = rgb(color)
    i.add(whole, plain(color, 0.6), 'flat')
    for k in range(n):
        a, b, c, d = pts[k], pts[(k + 1) % n], inner[(k + 1) % n], inner[k]
        ang = math.atan2((a[1] + b[1]) / 2 - cy, (a[0] + b[0]) / 2 - cx)
        lit = 0.5 + 0.5 * math.cos(ang + 2.2)
        i.flat(i.poly(a, b, c, d), tuple(np.clip(base * (0.45 + 1.5 * lit) + 0.25 * lit ** 3, 0, 1)))
    i.flat(i.poly(*inner), tuple(np.clip(base * 1.25 + 0.05, 0, 1)))
    i.shine(i.poly(inner[4], inner[5], (cx, cy), inner[3]), 0.45, 0xffc0d0)
    for k in range(n):
        i.shade(i.line(0.7, pts[k], inner[k]) + i.line(0.7, inner[k], inner[(k + 1) % n]), 0.35, 0xffe0e8)


# --- Merci rare: resti dei mostri e tesori dei mari ignoti ---

@icon('rare', 'Chela gigante')
def claw(i):
    shell = skin(0xc4401f, 0x7a1e10, 8, 0.8, 0.7, 0.4, 0.9)
    with i.at(rot=8):
        i.add(i.path('M30 98 L26 78 L48 70 L58 84 L52 99 Z'), shell, 'round', 8)
        # Il dito mobile, poi la parte grande.
        thumb = i.path('M58 76 C78 72 95 54 93 22 C92 12 88 6 84 3 C84 26 74 42 54 52 Z')
        i.add(thumb, shell, 'round', 10)
        big = i.path('M26 82 C6 70 0 44 12 24 C22 8 42 0 58 4 C64 6 66 10 66 14 C54 14 46 22 47 34 C48 44 58 48 62 58 C66 70 54 86 40 86 C34 86 30 84 26 82 Z')
        i.add(big, shell, 'puff', tall=17)
        teeth = plain(0xf0dcc0, 0.4, vary=0.3)
        for x, y, r in ((50, 24, 4.4), (48, 34, 4.8), (54, 45, 4.4)):
            i.add(i.circle(x, y, r), teeth, 'round', 4, line=0.8)
        for x, y, r in ((80, 29, 3.8), (73, 40, 4.2)):
            i.add(i.circle(x, y, r), teeth, 'round', 4, line=0.8)
        for x, y in ((20, 36), (16, 52), (26, 64), (30, 24)):
            i.add(i.circle(x, y, 3), skin(0xe06a35, None, 3), 'round', 3, line=0, shadow=0.3)


@icon('rare', 'Dente di squalo')
def tooth(i):
    d = 'M50 98 L46 90'
    n = 9
    left = [(46 - (k * 4.0) + (-2.4 if k % 1 == 0 else 0), 90 - k * 6.6) for k in range(n)]
    saw = ''.join(f'L{x} {y} L{x + 1.6} {y - 3.6}' for x, y in left)
    right = [(100 - x, y) for x, y in left][::-1]
    saw_r = ''.join(f'L{x - 1.6} {y - 3.6} L{x} {y}' for x, y in right)
    crown_ = i.path(d + saw + 'L10 30 Q50 14 90 30' + saw_r + 'Z')
    i.add(crown_, plain(0xf5efe0, 0.75, vary=0.2, bump=0.3), 'round', 22, 0.6)
    i.add(i.path('M6 34 C2 20 6 6 18 4 C32 2 40 14 50 14 C60 14 68 2 82 4 C94 6 98 20 94 34 C80 28 66 36 50 36 C34 36 20 28 6 34 Z'), stone(0xa38c68, 7, 1.2), 'round', 9)


def jar(i, juice, seed=1, cork=True, glow_=0.0, spots=()):
    glass = plain(0xbfe0e4, 0.95, vary=0.05)
    body = i.path('M32 18 H68 V26 C84 30 90 40 90 54 V82 C90 92 84 97 74 97 H26 C16 97 10 92 10 82 V54 C10 40 16 30 32 26 Z')
    i.add(body, glass, ('lathe', 'y', 50), tall=0.6)
    fill = i.path('M17 50 Q34 44 50 49 Q66 54 83 48 V82 C83 88 80 91 73 91 H27 C20 91 17 88 17 82 Z')
    i.add(fill, juice, ('lathe', 'y', 50), tall=0.6, line=0.6, shadow=0, glow=glow_)
    return body


@icon('rare', 'Inchiostro nero')
def ink(i):
    jar(i, plain(0x120c1e, 0.95, vary=0.4))
    i.shine(i.path('M24 56 V80', 5), 0.4, 0x8f7fd0, 1)
    i.add(i.path('M30 4 H70 L67 22 H33 Z'), crumb(0xb98950, 5, 0.6), ('lathe', 'y', 50))
    i.add(i.rect(29, 18, 42, 8, 3), plain(0xbfe0e4, 0.95), 'round', 4)
    # Sull'etichetta, il polpo da cui viene.
    i.add(i.rect(27, 55, 46, 32, 2), paper(0xf0dcae), ('lathe', 'y', 50), tall=0.3, line=0.9)
    mark = i.circle(50, 65, 7.5, 7)
    for s in (-1, 1):
        for a, b, c in ((3, 78, 5), (8, 78, 12), (12, 72, 17)):
            mark = mark + i.path(f'M{50 + s * a * .6} 68 Q{50 + s * a} {b + 4} {50 + s * c} {b + 2}', 2.8)
    i.shade(mark.clip(0, 1), 0.92, 0x1a1024)
    i.shade(i.circle(47, 66, 1.5) + i.circle(53, 66, 1.5), 1, 0xf0dcae)


@icon('rare', 'Gelatina lucente')
def glow(i):
    def jelly(x, y, d):
        t = smooth(50, 92, y)
        n = noise(x * 0.09, y * 0.09, 5, 3)
        return mix(rgb(0x4fe6f0), rgb(0xd86ae0), np.clip(t + (n - 0.5) * 0.8, 0, 1)) * (0.8 + 0.5 * n)[..., None], n * 0.8, 0.9, 0
    jar(i, jelly, glow_=0.55)
    for x, y, r in ((34, 66, 5), (60, 60, 4), (68, 76, 6), (45, 80, 4), (27, 80, 3)):
        i.shine(i.circle(x, y, r), 0.8, 0xd0ffff, 1.2)
    i.shine(i.path('M23 42 V76', 5), 0.5, spread=0.8)
    i.add(i.path('M27 6 Q50 -2 73 6 L77 26 Q70 30 64 26 Q57 31 50 27 Q43 31 36 26 Q30 30 23 26 Z'), cloth(0xe6d3a4, folds=1.5, angle=90), 'round', 6)
    i.add(i.rect(28, 16, 44, 6, 3), cloth(0xa9773a), 'round', 3, line=0.9)


@icon('rare', 'Lanterna abissale')
def lamp(i):
    # L'esca della rana pescatrice: carne semitrasparente che fa luce verde azzurra.
    flesh = skin(0x4a3550, 0x2a1a34, 6, 1, 0.7, 0.35, 0.8)
    i.add(i.taper([(18, 100), (14, 70), (22, 36), (46, 12), (62, 24)], [15, 11, 8, 6.5, 8]), flesh, 'round', 5)

    def light(x, y, d):
        r = np.hypot(x - 64, y - 54)
        n = noise(x * 0.12, y * 0.12, 4, 3)
        c = mix(rgb(0xd8fff4), rgb(0x1fb8b0), smooth(3, 25, r + (n - 0.5) * 9))
        return c * (0.8 + 0.4 * n)[..., None], n * 0.7, 0.7, 0
    for a, pts in enumerate(([(52, 74), (46, 86), (50, 97)], [(64, 78), (66, 90), (60, 101)], [(76, 74), (84, 84), (80, 96)])):
        i.add(i.taper(pts, [8, 5, 3]), plain(0x58c8bc, 0.5, vary=0.3), 'round', 3, glow=0.3)
    i.add(i.path('M64 24 C82 26 92 40 91 56 C90 72 78 82 64 82 C50 82 38 72 37 56 C36 40 46 26 64 24 Z'), light, 'round', 20, 0.6, glow=0.45)
    for q in ([(64, 26), (54, 40), (48, 60)], [(64, 26), (76, 42), (80, 62)], [(64, 26), (66, 44), (62, 74)]):
        i.shade(i.taper(q, [3, 1.6, 0.6]), 0.4, 0x0e5a60)
    i.shine(i.circle(64, 54, 13), 0.7, 0xd0fff0, 5)


@icon('rare', 'Scaglia di serpente')
def scale(i):
    # Una squama: attaccata in basso, aperta a ventaglio, con gli anelli di crescita.
    with i.at(rot=18):
        m = i.path('M50 99 C40 92 12 72 7 44 C4 26 18 20 26 14 C34 8 42 8 50 1 C58 8 66 8 74 14 C82 20 96 26 93 44 C88 72 60 92 50 99 Z')
        grown = [i.circle(50, 96, r) for r in (28, 48, 68)]
        i.add(m, plain(0x35a45a, 0.3, vary=0), 'round', 20, 0.45,
              paint=[(grown[2], 0x1f8f7a), (grown[1], 0x2f7fb0), (grown[0], 0x8250a8)],
              carve=[(i.ring(50, 96, r, 1.6) * i.grow(m, -3), 0.6) for r in (28, 48, 68, 82)])
        ribs = sum(i.line(1.5, (50 + (x - 50) * 0.16, 96 + (y - 96) * 0.16), (x, y)) for x, y in ((14, 40), (27, 24), (73, 24), (86, 40)))
        i.shade(ribs * i.grow(m, -4), 0.8, 0x123a34)
        i.add(i.taper([(50, 6), (50, 50), (50, 92)], [5.5, 4, 2]), plain(0x8fe08a, 0.3, vary=0), 'round', 3, line=0.7)


@icon('rare', 'Cuore del Kraken')
def heart(i):
    meat = skin(0x8f1d1a, 0x4a0a10, 9, 0.8, 0.7, 0.5, 1.0)
    for pts, w in (([(38, 36), (30, 18), (12, 12)], [15, 13, 13]), ([(50, 34), (50, 14), (52, 1)], [17, 14, 14]), ([(64, 36), (74, 18), (90, 16)], [15, 12, 12])):
        i.add(i.taper(pts, w), skin(0xb04a45, 0x7a2426, 4, 1, 0.6, 0.5, 0.6), 'round', 6)
        x, y = pts[-1]
        i.add(i.circle(x, y, w[-1] * .36), plain(0x2a0508, 0.2), 'flat', line=0, shadow=0)
    i.add(i.path('M48 98 C20 86 4 66 10 46 C14 32 32 26 46 34 C60 24 84 28 90 46 C96 66 74 90 48 98 Z'), meat, 'puff', tall=22)
    for pts, w in (([(44, 34), (40, 52), (28, 62), (24, 76)], [5, 4, 3, 1]), ([(40, 52), (50, 66), (46, 86)], [3.5, 3, 1]), ([(66, 32), (68, 50), (80, 62)], [5, 3.5, 1]), ([(68, 50), (62, 64), (68, 78)], [3, 2.4, 1])):
        v = i.taper(pts, w)
        i.shine(v, 0.9, 0xff5a10, 1.8)
        i.add(v, plain(0xffa030, 0.3), 'round', 2, line=0, shadow=0, glow=0.7)
    i.shine(i.path('M20 46 C22 40 28 37 34 37', 5), 0.4, 0xffc0b0, 1.2)


@icon('rare', 'Perla di luna')
def moon(i):
    shell = lambda x, y, d: (rgb(0x8a78a8) * (0.75 + 0.25 * np.sin(np.arctan2(x - 50, 104 - y) * 26) + 0.25 * noise(x * 0.06, y * 0.06, 3, 3))[..., None], np.sin(np.arctan2(x - 50, 104 - y) * 26) * 0.7, 0.4, 0)
    i.add(i.path('M50 98 L12 74 C2 60 0 44 6 32 C10 24 17 26 20 22 C24 12 32 14 37 10 C43 3 57 3 63 10 C68 14 76 12 80 22 C83 26 90 24 94 32 C100 44 98 60 88 74 Z'), shell, 'round', 9)
    for x, y in ((9, 40), (20, 25), (36, 14), (50, 9), (64, 14), (80, 25), (91, 40)):
        i.shade(i.line(1.7, (50 + (x - 50) * 0.5, 74 + (y - 74) * 0.5), (x, y)), 0.8, 0x3a2848)

    def pearl(x, y, d):
        n = noise(x * 0.05, y * 0.05, 12, 3)
        c = mix(rgb(0xf4f3ff), rgb(0xb9cdf6), smooth(0.35, 0.8, n))
        c = mix(c, rgb(0xf3d5ec), smooth(0.55, 0.9, noise(x * 0.04, y * 0.06, 15, 2)) * 0.6)
        return c, 0 * n, 0.9, 0
    i.add(i.circle(50, 55, 28), pearl, 'round', 28, 0.9, glow=0.2)
    i.shine(i.circle(40, 44, 6), 0.8, spread=2)
    i.shade(i.circle(58, 48, 4) + i.circle(46, 66, 3.4) + i.circle(63, 63, 5), 0.13, 0x3a4a90)
    i.add(i.path('M8 74 C16 66 24 78 32 72 C38 80 44 78 50 82 C56 78 62 80 68 72 C76 78 84 66 92 74 C88 88 70 98 50 98 C30 98 12 88 8 74 Z'), shell, 'round', 7)


@icon('rare', 'Sale rosa')
def salt(i):
    for cx, top, w, a, c in ((26, 38, 20, -14, 0xe88fa0), (75, 42, 20, 15, 0xe58a9c), (50, 6, 27, 0, 0xf4a9b6), (38, 58, 17, -8, 0xf7bcc6), (63, 62, 17, 9, 0xf2a4b2)):
        with i.at(cx - 50, 0, rot=a, about=(50, 96)):
            t, b, h = top, 91, w / 2
            whole = i.poly((50 - h, t + w * .5), (50 - h * .2, t), (50 + h, t + w * .4), (50 + h, b), (50 - h, b))
            base = rgb(c)
            i.add(whole, plain(c, 0.5), 'flat', shadow=0.5)
            i.flat(i.poly((50 - h, t + w * .5), (50 - h * .2, t), (50 - h * .3, t + w * .62), (50 - h * .3, b), (50 - h, b)), tuple(np.clip(base * 1.35 + 0.1, 0, 1)))
            i.flat(i.poly((50 + h * .55, t + w * .5), (50 + h, t + w * .4), (50 + h, b), (50 + h * .55, b)), tuple(base * 0.55))
            i.flat(i.poly((50 - h * .2, t), (50 + h, t + w * .4), (50 + h * .55, t + w * .5), (50 - h * .3, t + w * .62)), tuple(np.clip(base * 1.7 + 0.15, 0, 1)))
            i.shine(i.line(1.6, (50 - h * .3, t + w * .7), (50 - h * .3, b - 8)), 0.5, spread=0.5)
            i.shade(blur(i.rect(-20, 82, 140, 40), 5) * whole, 0.4, 0x8a2440)
    i.add(i.path('M6 97 Q10 84 24 88 Q36 80 50 88 Q66 80 78 88 Q92 84 95 97 Z'), stone(0xf3cfd4, 3, 1.4), 'round', 6)


@icon('rare', 'Osso di leviatano')
def bone(i):
    m = crumb(0xefe5cb, 9, 0.7, 0x8f7446, 0.5)
    with i.at(rot=45, scale=1.12):
        shaft = i.path('M38 16 C44 34 44 66 38 84 H62 C56 66 56 34 62 16 Z')
        ends = i.circle(37, 10, 13) + i.circle(63, 10, 13) + i.circle(37, 90, 13) + i.circle(63, 90, 13)
        i.add(i.rounded((shaft + ends).clip(0, 1), 1.5), m, 'round', 13, 0.8,
              carve=[(i.path('M46 30 L52 38 L47 44 L53 52', 1.6), 1.2), (i.path('M56 60 L50 67 L54 73', 1.4), 1.0)])
        for x, y, r in ((36, 88, 3.2), (66, 13, 2.8), (60, 92, 2.2)):
            i.shade(i.circle(x, y, r), 0.6, 0x3a2412)


# --- Tesori ---

@icon('valori', 'Mare conquistato')
def crown(i):
    inner = i.path('M14 48 Q50 34 86 48 V70 H14 Z')
    i.add(inner, cloth(0x8f1d2a), 'round', 4)
    i.add(i.path('M9 86 L4 28 L27 52 L50 12 L73 52 L96 28 L91 86 Q50 97 9 86 Z'), gold(3), 'round', 4.5)
    i.add(i.path('M8 74 Q50 85 92 74 L91 90 Q50 101 9 90 Z'), gold(6), 'round', 4)
    for x, y, r in ((4, 26, 6), (50, 10, 7.5), (96, 26, 6)):
        i.add(i.circle(x, y, r), plain(0xf6f0ff, 0.9), 'round', r)
    for x, y, c, r in ((50, 87, 0xc81e3a, 6), (28, 85, 0x2f7ac0, 4.5), (72, 85, 0x2f7ac0, 4.5), (50, 58, 0x2f9a4a, 7)):
        i.add(i.circle(x, y, r), plain(c, 0.95), 'round', r, line=1.1)


@icon('valori', 'Ricompensa')
def chest(i):
    dark = wood(0x7a4522, 0, seed=4)
    i.add(i.path('M6 50 V34 C6 14 20 6 34 6 H66 C80 6 94 14 94 34 V50 Z'), dark, ('lathe', 'x', 52), tall=0.4, carve=[(i.rect(4, y, 92, 1), 0.8) for y in (20, 34)])
    i.add(i.rect(6, 52, 88, 43, 2), wood(0x8d5429, 0, seed=7), 'round', 4, carve=[(i.rect(4, y, 92, 1), 0.8) for y in (66, 80)])
    for x in (12, 76):
        i.add(i.path(f'M{x} 50 V{10 if x == 12 else 9} H{x + 12} V50 Z') * i.path('M6 50 V34 C6 14 20 6 34 6 H66 C80 6 94 14 94 34 V50 Z'), brass(4), 'round', 3)
        i.add(i.rect(x, 52, 12, 43), brass(5), 'round', 3)
        for y in (24, 40, 64, 86):
            i.add(i.circle(x + 6, y, 2.5), brass(8), 'round', 2.4, line=0.6)
    i.add(i.rect(3, 45, 94, 11, 2), brass(6), 'round', 4)
    i.add(i.path('M37 42 H63 V64 C63 72 56 76 50 78 C44 76 37 72 37 64 Z'), brass(7), 'round', 4)
    i.shade((i.circle(50, 56, 4.6) + i.poly((47.6, 57), (52.4, 57), (54, 68), (46, 68))).clip(0, 1), 0.93, 0x1a0d06)


# --- Munizioni ---

@icon('munizioni', 'Palle di cannone')
def ball(i):
    for n, (x, y) in enumerate(((26, 71), (74, 71), (50, 30))):
        cannonball(i, x, y, 23.5, n + 3)


@icon('munizioni', 'Palla di legno e ferro')
def bound(i):
    # Con una palla di ferro accanto: così si legge come munizione e non come un barile.
    with i.at(-21, 1):
        bound_ball(i)
    cannonball(i, 77, 75, 21, 7)


def bound_ball(i):
    ball = i.circle(60, 40, 37)
    i.add(ball, wood(0x8f5a30, -40), 'round', 37, 0.95, line=1.9, carve=[(sum(i.path(d, 1.4) for d in ('M28 22 Q52 40 62 76', 'M52 4 Q80 22 92 56')) * i.grow(ball, -2), 0.7)])
    for d in ('M20 52 Q62 54 86 10', 'M36 8 Q74 24 78 74'):
        i.add(i.path(d, 15, cap='butt') * i.grow(ball, 0.3), iron(4, 0), 'round', 5, line=1.3, hatch=False)
    for x, y in ((34, 51), (82, 21), (46, 14), (78, 62)):
        i.add(i.circle(x, y, 3) * ball, steel(5), 'round', 3, line=0.7)
    i.add(i.circle(67, 36, 8), iron(6, 0), 'round', 6, line=1.3)
    i.shine(i.circle(45, 26, 5), 0.6, spread=4)


def rope(i, pts, w, clip=1):
    def hemp(x, y, d):
        horizontal = abs(pts[-1][0] - pts[0][0]) > abs(pts[-1][1] - pts[0][1])
        s = (x - y * 0.8) if horizontal else (y - x * 0.8)
        twist = np.sin(s * 1.25)
        return rgb(0xd9bd80) * (0.8 + 0.22 * twist + 0.1 * noise(x * 0.4, y * 0.4, 3, 2))[..., None], twist * 0.8, 0.08, 0
    i.add(i.taper(pts, [w, w]) * clip, hemp, 'round', w / 2)


def nail(i, x, y, rot, long=46, fat=1.0):
    long /= fat
    with i.at(x - 50, y - 50, rot=rot, scale=fat):
        i.add(i.path(f'M45.5 {50 - long / 2} H54.5 L52.5 {50 + long / 2 - 6} L50 {50 + long / 2} L47.5 {50 + long / 2 - 6} Z'), plain(0xd6dde0, 0.5), 'round', 3)
        i.add(i.rect(42, 47 - long / 2, 16, 6, 2.5), plain(0xd6dde0, 0.5), 'round', 3)


def splinter(i, x, y, rot, long=60, w=11, seed=3):
    with i.at(x - 50, y - 50, rot=rot):
        t, b = 50 - long / 2, 50 + long / 2
        i.add(i.path(f'M{50 - w / 2} {t + 9} L{50 - w * .15} {t} L{50 + w * .1} {t + 7} L{50 + w / 2} {t + 2} V{b - 6} L{50 + w * .2} {b} L{50 - w * .1} {b - 8} L{50 - w / 2} {b - 2} Z'), wood(PALE, 90, seed=seed, old=0.3), 'round', 3)


@icon('munizioni', 'Mitraglia di schegge di legno')
def scrap_wood(i):
    for x, r, long, w in ((28, -24, 86, 14), (72, 24, 86, 14), (40, -9, 94, 15), (61, 10, 94, 15), (50, 0, 98, 14)):
        splinter(i, x, 50, r * 0.8, long, w, x)
    for q in (-5, 3):
        rope(i, [(17, 56 + q), (50, 60 + q), (83, 56 + q)], 8.5)


@icon('munizioni', 'Mitraglia di ferro')
def scrap_iron(i):
    for x, y, r in ((50, 24, 16), (28, 44, 18), (72, 44, 18), (20, 76, 17), (80, 76, 17), (50, 78, 20), (50, 52, 17)):
        i.add(i.rounded(i.poly(*[(x + r * (1.08 if k % 2 else 0.9) * math.cos(k * 0.9 + x), y + r * (1.08 if k % 2 else 0.9) * math.sin(k * 0.9 + x)) for k in range(7)]), 1.5), iron(x + y, 0.35), 'round', r * .8, 0.8)
    nail(i, 38, 60, 48, 84, 1.9)
    nail(i, 62, 54, -42, 84, 1.9)


@icon('munizioni', 'Schegge, legno e ferro')
def scrap(i):
    # Schegge e chiodi a ventaglio dietro le palle: incrociati davanti sembravano un omino con l'elmo.
    splinter(i, 20, 36, -24, 74, 17, 3)
    splinter(i, 80, 36, 24, 74, 17, 5)
    nail(i, 50, 34, 0, 66, 1.9)
    for x, y in ((24, 77), (76, 77), (50, 74)):
        cannonball(i, x, y, 21, x)


# --- Mostri: di fronte e cattivi. Colori come nei modelli nuovi ---

def tentacle(i, pts, widths, mat, side=1, cup=0xe8c8b0, every=0.055, start=0.12, end=0.94, cups=True):
    """Un braccio che si assottiglia, con le ventose lungo un lato."""
    i.add(i.taper(pts, widths), mat, 'round', max(widths) * .5)
    if not cups:
        return
    P = np.array(pts, float)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])

    def point(t):
        s = min(t * (len(P) - 1), len(P) - 1 - 1e-6)
        k, u = int(s), s - int(s)
        a, b, c, d = Q[k:k + 4]
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)
    t = start
    while t < end:
        w = float(np.interp(t, np.linspace(0, 1, len(widths)), widths))
        p, q = point(t), point(min(t + 0.01, 1))
        n = q - p
        n = np.array([-n[1], n[0]]) / (np.hypot(*n) + 1e-9) * side
        c = p + n * w * .24
        r = w * .2
        i.add(i.circle(c[0], c[1], r), plain(cup, 0.4, vary=0.2), 'round', r, line=0.55, shadow=0.3)
        i.shade(i.circle(c[0], c[1], r * .45), 0.6, 0x4a1a14)
        t += every * (0.35 + 0.65 * w / max(widths)) * 1.25


def eye(i, x, y, r, iris, pupil='slit', rot=0, lid=None, lid_cut=0.35, flip=False, glow_=0.25):
    """Un occhio dentro la sua palpebra, che scende verso il centro: sguardo cattivo."""
    with i.at(x - 50, y - 50, rot=-rot if flip else rot, scale=r / 10, flip=flip):
        if lid:
            i.add(i.circle(50, 50, 13.5, 12), lid, 'round', 6, line=1.0)
        i.add(i.circle(50, 50, 10, 9), plain(iris, 0.9, vary=0.5, grain=1.2), 'round', 8, 0.6, line=1.1, glow=glow_)
        i.shade(i.ring(50, 50, 9.3, 2.4), 0.55)
        if pupil == 'slit':
            i.flat(i.path('M50 41.5 Q54 50 50 58.5 Q46 50 50 41.5 Z'), 0x0a0505)
        elif pupil == 'bar':
            i.flat(i.path('M42.5 50 Q50 45.6 57.5 50 Q50 54.4 42.5 50 Z'), 0x0a0505)
        else:
            i.flat(i.circle(50, 50, 4.2), 0x0a0505)
        i.flat(i.circle(46.5, 46, 1.9), 0xffffff, 0.9)
        if lid:
            i.add(i.path(f'M35 {45 - 8} C40 34 60 34 66 {50 + 20 * lid_cut} C58 {47 + 8 * lid_cut} 46 {42 + 6 * lid_cut} 35 {45} Z'), lid, 'round', 4, line=1.0)


def fang(i, x, y, long, w, rot=0, color=0xf3ead2, line=0.9):
    with i.at(x - 50, y - 50, rot=rot):
        i.add(i.path(f'M{50 - w / 2} 48 Q{50 - w * .42} {50 + long * .5} {50 + w * .12} {50 + long} Q{50 + w * .5} {50 + long * .45} {50 + w / 2} 48 Z'), plain(color, 0.6, vary=0.3), 'round', w * .5, line=line, shadow=0.4, drop=0.6)


@icon('mostri', 'Granchio gigante')
def beast_crab(i):
    shell = skin(0xb8371a, 0x5e140c, 8, 0.9, 0.8, 0.35, 1.0)
    for f in (False, True):
        with i.at(flip=f):
            for pts in ([(28, 70), (12, 66), (5, 86)], [(30, 76), (16, 78), (13, 96)], [(34, 80), (26, 88), (27, 99)]):
                i.add(i.taper(pts, [9, 8, 2]), shell, 'round', 4)
            i.add(i.taper([(28, 62), (12, 56), (12, 42)], [11, 11, 12]), shell, 'round', 6)
            with i.at(-31, -23, scale=0.47, rot=-6):
                claw(i)
            i.add(i.taper([(42, 50), (39, 36)], [7, 6]), shell, 'round', 3)
    i.add(i.path('M50 42 C62 40 72 44 78 48 L86 46 L84 54 L92 58 L85 63 C84 78 68 90 50 90 C32 90 16 78 15 63 L8 58 L16 54 L14 46 L22 48 C28 44 38 40 50 42 Z'), shell, 'puff', tall=15)
    for f in (False, True):
        with i.at(flip=f):
            eye(i, 38, 35, 7.5, 0xffc21e, rot=14, lid=shell, lid_cut=0.5)
    # Bocca a lame.
    i.add(i.path('M30 66 Q50 60 70 66 Q68 84 50 86 Q32 84 30 66 Z'), plain(0x1c0806, 0.3), 'flat', line=1.4)
    for x, r, l in ((34, -8, 11), (41, -3, 14), (48, 0, 13), (55, 2, 14), (62, 7, 12), (67, 10, 9)):
        fang(i, x, 65, l, 6, r)
    for x, r, l in ((40, 188, 8), (47, 182, 9), (54, 178, 9), (61, 172, 8)):
        fang(i, x, 86, l, 5, r)


@icon('mostri', 'Squalo martello')
def beast_shark(i):
    hide = skin(0x55707f, 0x34495a, 6, 0.7, 0.5, 0.35, 0.6)
    pale = skin(0xcfd6d2, 0x9aa8a8, 6, 0.8, 0.4, 0.3, 0.5)
    i.add(i.path('M50 2 C56 8 62 22 64 36 H37 C40 22 44 10 50 2 Z'), hide, 'round', 6)
    for f in (False, True):
        with i.at(flip=f):
            i.add(i.path('M30 62 C16 66 6 78 1 96 C14 88 26 86 36 84 Z'), hide, 'round', 6)
    i.add(i.path('M22 44 H78 C84 62 78 90 66 98 H34 C22 90 16 62 22 44 Z'), pale, 'puff', tall=14)
    # Bocca spalancata sotto la testa.
    mouth = i.path('M27 56 Q50 46 73 56 C76 72 66 90 50 90 C34 90 24 72 27 56 Z')
    i.add(mouth, plain(0x7a1f22, 0.4, vary=0.4), 'flat', line=2.0)
    i.shade(i.circle(50, 74, 14, 11), 0.85, 0x14040a)
    for k in range(9):
        t = (k - 4) / 4
        fang(i, 50 + t * 20, 54 + abs(t) * 3, 12 - abs(t) * 3, 6.4, -t * 12, line=0.8)
    for k in range(7):
        t = (k - 3) / 3
        fang(i, 50 + t * 15, 89 - abs(t) * 9, 9.5, 5.6, 180 + t * 24, line=0.8)
    # Il martello.
    i.add(i.path('M50 28 C62 28 78 24 92 25 C99 26 100 32 99 42 C98 52 93 54 86 52 C74 50 62 58 50 58 C38 58 26 50 14 52 C7 54 2 52 1 42 C0 32 1 26 8 25 C22 24 38 28 50 28 Z'), hide, 'puff', tall=12)
    for f in (False, True):
        with i.at(flip=f):
            eye(i, 10, 38, 6.4, 0xf2b01c, rot=8, lid=hide, lid_cut=0.6)
            i.shade(i.circle(37, 47, 2.6, 1.6), 0.85, 0x101820)
    for x, y, r in ((62, 34, -30), (66, 38, -30)):
        with i.at(x - 50, y - 50, rot=r):
            i.shade(i.path('M42 50 Q50 47 58 50', 1.3), 0.55, 0xd8e0e0)


@icon('mostri', 'Polpo gigante')
def beast_octopus(i):
    base = skin(0xb08a5e, 0x8a5f38, 11, 1.0, 0.5, 0.3, 0.9)

    def hide(x, y, d):
        c, h, g, m = base(x, y, d)
        # La rete di macchie scure della pelle vera, e un'ombra di viola.
        cell = np.abs(np.sin(x * 0.55 + noise(x * .1, y * .1, 5, 2) * 6) * np.sin(y * 0.55 + noise(x * .1 + 9, y * .1, 7, 2) * 6))
        c = mix(c, rgb(0x4a2a1c), (1 - smooth(0.03, 0.22, cell)) * 0.5)
        c = mix(c, rgb(0x7a4a7a), smooth(0.6, 0.85, noise(x * 0.06, y * 0.06, 44, 2)) * 0.35)
        return c, h + cell * 0.6, g, m
    for f in (False, True):
        with i.at(flip=f):
            tentacle(i, [(38, 62), (18, 58), (4, 40), (12, 22), (22, 30)], [17, 14, 10, 7, 3], hide, -1)
            tentacle(i, [(40, 68), (20, 76), (4, 70), (1, 84), (11, 88)], [16, 13, 9, 6, 2.5], hide, -1)
    i.add(i.path('M50 2 C68 2 80 14 79 32 C78 44 70 48 70 58 H30 C30 48 22 44 21 32 C20 14 32 2 50 2 Z'), hide, 'puff', tall=20)
    for f in (False, True):
        with i.at(flip=f):
            tentacle(i, [(44, 66), (34, 84), (20, 96), (10, 97), (8, 99)], [17, 13, 9, 5, 3], hide, 1)
    tentacle(i, [(54, 64), (60, 82), (48, 94), (36, 91), (39, 82)], [18, 14, 10, 7, 3], hide, 1)
    tentacle(i, [(46, 64), (52, 80), (66, 92), (80, 88), (76, 78)], [16, 13, 10, 7, 3], hide, -1)
    i.add(i.path('M26 48 C28 38 72 38 74 48 C76 62 64 72 50 72 C36 72 24 62 26 48 Z'), hide, 'puff', tall=12, line=0, shadow=0)
    for f in (False, True):
        with i.at(flip=f):
            eye(i, 34, 47, 9, 0xe8b23a, 'bar', rot=12, lid=hide, lid_cut=0.55)


@icon('mostri', 'Medusa luminosa')
def beast_jelly(i):
    def bell(x, y, d):
        n = noise(x * 0.07, y * 0.07, 5, 3)
        c = mix(rgb(0x8ff4ff), rgb(0x1f7fd0), smooth(0, 40, np.hypot(x - 50, y - 30) + (n - 0.5) * 12))
        c = mix(c, rgb(0x9a4fd8), smooth(38, 58, y))
        ribs = np.sin(np.arctan2(x - 50, y + 12) * 34)
        return c * (0.85 + 0.12 * ribs + 0.2 * n)[..., None], ribs * 0.35, 0.8, 0
    thread = plain(0x59c8f0, 0.7, vary=0.3)
    for pts in ([(16, 48), (8, 66), (16, 82), (6, 99)], [(84, 48), (92, 66), (84, 82), (95, 99)], [(27, 52), (22, 70), (30, 84), (22, 99)], [(73, 52), (78, 70), (70, 84), (79, 99)]):
        i.add(i.taper(pts, [5, 4, 3, 1.2]), thread, 'round', 2, line=1.0, glow=0.35)
    frill = plain(0xd070e0, 0.6, vary=0.4, bump=0.6)
    for pts, w in (([(40, 50), (36, 66), (44, 80), (37, 98)], [13, 12, 9, 2]), ([(60, 50), (64, 66), (56, 80), (64, 98)], [13, 12, 9, 2]), ([(50, 50), (53, 66), (47, 80), (51, 95)], [13, 12, 8, 2])):
        i.add(i.taper(pts, w), frill, 'round', 5, line=1.1, glow=0.3)
    i.add(i.path('M50 2 C78 2 95 24 95 48 Q88 58 80 50 Q72 60 65 51 Q57 61 50 52 Q43 61 35 51 Q28 60 20 50 Q12 58 5 48 C5 24 22 2 50 2 Z'), bell, 'puff', tall=22, glow=0.3)
    # Il disegno dentro la campana ricorda un teschio.
    dark = (i.path('M24 29 C28 22 40 24 43 33 C42 41 30 42 26 38 Z') + i.path('M76 29 C72 22 60 24 57 33 C58 41 70 42 74 38 Z') + i.path('M50 37 L54 44 H46 Z')).clip(0, 1)
    i.shade(blur(dark, 0.35), 0.86, 0x0a1244)
    for f in (False, True):
        with i.at(flip=f):
            i.flat(i.path('M28 31 L42 37 C40 41 32 40 28 31 Z'), 0xfff27a)
            i.shade(i.path('M22 23 L44 32', 3.4), 1, 0x0a1244)
    i.shine(i.path('M18 28 C22 17 30 11 40 9', 4), 0.6, spread=1)


@icon('mostri', 'Rana pescatrice')
def beast_angler(i):
    hide = skin(0x3b2850, 0x170d26, 13, 1.1, 0.75, 0.3, 1.3)
    for f in (False, True):
        with i.at(flip=f):
            i.add(i.path('M22 50 C10 40 2 42 0 34 C-1 50 0 66 6 76 C14 74 20 70 24 66 Z'), plain(0x4a3462, 0.3, vary=0.5), 'round', 4, carve=[(i.line(1, (22, 58), (3, y)), 0.8) for y in (44, 55, 66)])
    for x, r in ((34, -20), (66, 20)):
        with i.at(rot=r, about=(50, 60)):
            i.add(i.poly((44, 30), (50, 8), (56, 30), r=1), hide, 'round', 4)
    # Muso, poi la bocca enorme e la mandibola che sporge.
    i.add(i.path('M50 18 C74 18 90 34 91 54 C92 80 74 99 50 99 C26 99 8 80 9 54 C10 34 26 18 50 18 Z'), hide, 'puff', tall=22)
    i.add(i.path('M14 60 C22 46 38 50 50 50 C62 50 78 46 86 60 C86 80 70 92 50 92 C30 92 14 80 14 60 Z'), plain(0x16040c, 0.5), 'flat', line=1.4)
    i.shade(i.circle(50, 74, 22, 12), 0.7, 0x000000)
    i.flat(blur(i.path('M14 62 C22 48 38 52 50 52 C62 52 78 48 86 62', 5), 0.6), 0x8a3048, 0.8)
    for x, l, w, r in ((21, 14, 5, 10), (29, 22, 5.4, 5), (37, 14, 4.6, -3), (44, 25, 5.6, 2), (52, 16, 4.6, -2), (59, 24, 5.6, -3), (67, 15, 4.6, 3), (74, 21, 5.4, -6), (81, 13, 5, -10)):
        fang(i, x, 52.5 + abs(x - 50) * .06, l, w, r, 0xe9e0c4, 0.8)
    lower = i.path('M8 62 C14 74 30 80 50 80 C70 80 86 74 92 62 C96 84 76 100 50 100 C24 100 4 84 8 62 Z')
    for x, l, w, r in ((17, 17, 5, -10), (26, 25, 5.4, -5), (34, 16, 4.6, 4), (41, 27, 5.6, -2), (49, 17, 4.6, 3), (56, 26, 5.6, 2), (64, 17, 4.6, -4), (72, 25, 5.4, 6), (82, 17, 5, 11)):
        fang(i, x, 79 - abs(x - 50) * .26, l, w, 180 + r, 0xf3ead0, 0.8)
    i.add(lower, hide, 'round', 9, 0.8)
    for f in (False, True):
        with i.at(flip=f):
            eye(i, 28, 38, 7, 0x9fb06a, 'dot', rot=16, lid=hide, lid_cut=0.7, glow_=0.1)
    # L'esca, verde azzurra.
    i.add(i.taper([(50, 26), (46, 10), (56, -3), (69, 3)], [7, 5, 4, 4]), hide, 'round', 3)
    i.add(i.path('M69 2 C78 4 81 12 78 19 C75 25 67 25 64 19 C61 12 63 5 69 2 Z'), plain(0x6ff0de, 0.6, vary=0.3), 'round', 7, glow=0.6)
    i.shine(i.circle(71, 14, 4), 0.9, 0xe0fff8, 1.4)
    i.shine(i.circle(66, 26, 16, 12) * i.path('M50 18 C74 18 90 34 91 54 L50 60 Z'), 0.35, 0x30d8c8, 5)


@icon('mostri', 'Serpente marino')
def beast_serpent(i):
    base = serpent_scale(4)

    def hide(x, y, d):
        c, h, g, m = base(x, y, d)
        row = np.floor(y / 4.2)
        fx = ((x + (row % 2) * 2.4) % 4.8) - 2.4
        fy = y % 4.2
        r = np.hypot(fx, fy - 0.6)
        edge = smooth(1.7, 2.5, r)
        return c * 0.75 * (1 - 0.45 * edge)[..., None], h + (1 - edge) * 0.7, 0.45, 0.15
    horn_ = plain(0x8fae86, 0.4, vary=0.5, bump=0.5)
    web = plain(0x4fc09a, 0.4, vary=0.4)
    # Collo e pinna a raggi dietro la testa.
    fin = i.path('M58 34 L78 1 L80 20 L99 16 L90 34 L100 46 L88 54 L98 72 L82 72 L84 92 L62 78 Z')
    i.add(fin, web, 'round', 3)
    for x, y in ((78, 3), (98, 17), (98, 46), (96, 71), (83, 90)):
        i.add(i.taper([(60, 50), ((60 + x) / 2, (50 + y) / 2), (x, y)], [6, 4, 1]), horn_, 'round', 2.5, line=0.8)
    i.add(i.path('M46 60 C56 66 62 84 56 100 H88 C92 78 86 52 70 38 Z'), hide, 'round', 14, 0.7)
    i.add(i.path('M46 66 C54 72 58 86 54 100 H66 C70 84 66 70 56 60 Z'), plain(0xbfd8a0, 0.3, vary=0.2), 'round', 4, carve=[(i.line(1.2, (44, y), (72, y - 5)), 1) for y in (72, 79, 86, 93)])
    # Bocca aperta.
    i.add(i.path('M60 44 L8 46 L6 60 L22 82 L48 74 L64 58 Z'), plain(0x6a1420, 0.4, vary=0.4), 'flat', line=1)
    i.shade(i.path('M62 46 L30 52 L36 70 L60 62 Z'), 0.8, 0x14030a)
    i.add(i.taper([(50, 62), (36, 63), (22, 66), (11, 60)], [8, 6, 5, 1]), plain(0x9ad07a, 0.6, vary=0.2), 'round', 3)
    jaw = i.path('M66 54 C62 66 50 74 38 80 L20 88 C12 90 8 84 12 78 L32 72 C44 68 52 62 56 54 Z')
    for x, y, r in ((14, 80, 188), (20, 78, 184), (26, 76, 186), (32, 74, 182), (38, 71.5, 180), (44, 68, 176)):
        fang(i, x, y, 11, 5, r, line=0.8)
    i.add(jaw, hide, 'round', 6)
    for x, r in ((7, 6), (13, 2), (19, 0), (25, -2), (31, -2), (37, -4), (43, -6)):
        fang(i, x, 44, 12, 5, r, line=0.8)
    skull_ = i.path('M74 44 C76 28 64 18 50 18 C42 18 36 26 26 28 C16 28 8 28 3 36 C0 42 3 48 10 48 C24 48 40 50 52 54 C60 58 70 56 74 44 Z')
    i.add(skull_, hide, 'puff', tall=14)
    i.shade(i.circle(9, 36, 3, 2), 0.9, 0x06140e)
    # Corna che nascono dal sopracciglio.
    i.add(i.taper([(44, 24), (56, 16), (70, 12), (88, 1)], [9, 8, 6, 1]), horn_, 'round', 4)
    i.add(i.taper([(38, 24), (44, 14), (56, 4)], [6, 4, 1]), horn_, 'round', 3)
    eye(i, 46, 31, 6.4, 0xffb01e, 'slit', rot=-16, lid=hide, lid_cut=0.5, flip=True)


@icon('mostri', 'Kraken')
def beast_kraken(i):
    hide = skin(0xc8362a, 0x8a1a1c, 17, 0.9, 0.5, 0.35, 0.9)
    # Dietro, le braccia che si alzano dal mare.
    for f in (False, True):
        with i.at(flip=f):
            tentacle(i, [(40, 60), (20, 62), (3, 46), (6, 20), (20, 12), (22, 24)], [17, 15, 12, 9, 6, 3], hide, -1, every=0.085)
            i.add(i.path('M42 2 C26 2 14 11 12 29 C24 32 34 30 42 24 Z'), hide, 'round', 5)
    i.add(i.path('M50 -9 C62 4 76 24 75 45 C74 58 64 66 50 66 C36 66 26 58 25 45 C24 24 38 4 50 -9 Z'), hide, 'puff', tall=20)
    for f in (False, True):
        with i.at(flip=f):
            eye(i, 36, 43, 11, 0xffc62a, 'bar', rot=20, lid=hide, lid_cut=0.5, glow_=0.4)
    # La nave stritolata.
    i.add(i.rect(47, 60, 4, 16), wood(DARK_OAK, 90), 'round', 2)
    i.add(i.path('M51 60 C60 61 62 66 60 73 L51 72 Z'), cloth(0xf0e4c8), 'round', 3)
    i.add(i.path('M16 72 L30 75 H70 L85 71 C84 84 78 92 72 97 H28 C22 92 17 84 16 72 Z'), wood(0xc08a4c, 0), 'round', 7, carve=[(i.path('M10 84 H90', 0.8), 0.7)])
    for f in (False, True):
        with i.at(flip=f):
            tentacle(i, [(34, 58), (20, 66), (22, 84), (36, 92), (44, 82)] if not f else [(32, 58), (16, 68), (20, 90), (38, 97), (46, 90)], [15, 14, 11, 8, 3], hide, -1, every=0.085)


# --- Segni della guida ---

@icon('guida', "Indica che cosa toccare")
def hand(i):
    glove = plain(0xf4e8d0, 0.2, vary=0.25, bump=0.3)
    i.add(i.path('M42 4 C49 4 52 9 52 15 V44 L58 45 C63 42 69 44 71 48 C76 46 82 48 83 53 C88 52 92 56 92 61 V74 C92 82 88 88 86 92 H44 C38 84 28 72 20 60 C16 54 20 47 27 49 L32 54 V15 C32 9 35 4 42 4 Z'), glove, 'round', 8,
          carve=[(i.path('M57 48 V62', 1.4), 1.2), (i.path('M70.5 51 V63', 1.4), 1.2), (i.path('M82 56 V65', 1.4), 1.2)])
    i.add(i.path('M40 84 H88 L90 99 H38 Z'), cloth(RED), 'round', 4)
    for x in (48, 64, 80):
        i.add(i.circle(x, 92, 2.8), brass(3), 'round', 2.6, line=0.6)


@icon('guida', 'Da quella parte')
def pointer(i):
    i.add(i.rounded(i.path('M50 3 L95 50 H68 V97 H32 V50 H5 Z'), 1.5), gold(4), 'round', 7)


@icon('valori', 'Notte')
def night(i):
    i.add(i.path('M62 4 C36 2 10 22 10 52 C10 80 34 98 60 96 C76 95 88 86 94 74 C72 82 48 72 44 50 C41 32 48 14 62 4 Z'), skin(0xf0dfa2, 0xc9ae68, 23, 0.9, 0.7, 0.3, 0.7), 'puff', tall=16)
    i.add(star_shape(i, 74, 38, 15, 0.45), gold(4), 'bevel', 9, 0.6)


@icon('comandi', 'Modalità foto')
def camera(i):
    # Una macchina a cassetta, di legno e ottone: nel 1715 non esisteva, ma deve capirsi subito.
    i.add(i.path('M31 30 L37 14 H63 L69 30 Z'), brass(5), 'round', 4)
    i.add(i.rect(12, 18, 15, 13, 3), brass(7), 'round', 4)
    i.add(i.rect(4, 26, 92, 62, 8), wood(0x8a4f26, 0, seed=6), 'round', 6)
    for y in (26, 77):
        i.add(i.rect(4, y, 92, 11, 4), brass(4 + y), 'round', 3.5)
    i.add(i.rect(76, 41, 13, 9, 2), plain(0xcfeaf2, 0.95, vary=0.1), 'round', 3, line=1.4)
    i.add(i.circle(50, 57, 27), brass(3), 'round', 5)
    i.add(i.circle(50, 57, 20), iron(4, 0.05), 'round', 4)
    i.add(i.circle(50, 57, 14.5), plain(0x1d4f78, 0.95, vary=0.3), 'round', 14, 0.6)
    i.shade(i.circle(50, 57, 6), 0.6, 0x05101c)
    i.shine(i.path('M40.5 55 C41 50 45 47 49 46.5', 4), 0.85, spread=0.6)
    i.shine(i.circle(57, 63, 2.4), 0.5, 0x9fdcff, 0.6)


# --- Aggiunte dalla versione Unity: nell'atlante stanno dopo quelle del menu (LAST in atlante.py) ---

@icon('luoghi', 'Cantiere navale: qui si costruiscono navi')
def yard(i):
    for x in (17, 70):
        i.add(i.poly((x + 2, 84), (x + 15, 84), (x + 20, 98), (x - 3, 98), r=0.6), wood(OAK, 0), 'round', 3)
    # Le ordinate ancora scoperte, poi il fasciame.
    for x in (17, 38, 59):
        i.add(i.rect(x, 34, 12, 30, 1), wood(PALE, 90), 'round', 3, line=1.1)
    i.add(i.line(6, (82, 50), (97, 32)), wood(OAK, 0), 'round', 3)
    side = i.path('M0 42 L16 44 L20 57 H74 L85 51 L100 43 C95 64 87 80 76 87 H20 C8 78 1 62 0 42 Z')
    i.add(side, wood(0x8a5228, 0), 'round', 9, carve=[(i.path(f'M0 {y} H100', 1.5) * i.grow(side, -1), 0.7) for y in (67, 77)])
    with i.at(0, -14, rot=40, scale=0.74):
        i.add(i.path('M44 30 H56 L58 98 Q50 103 42 98 Z'), wood(0xc98a45, 90), 'round', 6, line=2)
        i.add(i.path('M22 10 L30 6 H66 C78 6 88 14 93 27 C84 22 76 23 68 29 L64 33 H30 L22 29 Z'), steel(4), 'round', 7, line=2)
        i.add(i.rect(13, 6, 12, 27, 3), steel(5), 'round', 4, line=2)


@icon('luoghi', 'Barili in mare')
def barrels(i):
    body = i.path('M24 11 C14 32 12 70 24 91 Q50 102 76 91 C88 70 86 32 76 11 Z')
    staves = sum(i.path(d, 1.5) for d in ('M37 20 C31 42 31 66 37 96', 'M50 21 V98', 'M63 20 C69 42 69 66 63 96'))
    i.add(body, wood(0x9a5a2c, 90), 'round', 20, carve=[(staves * i.grow(body, -1), 0.7)])
    for d in ('M19 27 Q50 39 81 27 L84 39 Q50 51 16 39 Z', 'M16 65 Q50 77 84 65 L81 77 Q50 89 19 77 Z'):
        i.add(i.path(d) * i.grow(body, 0.6), iron(4, 0), 'round', 4, hatch=False)
    i.add(i.circle(50, 11, 26.5, 8.5), wood(PALE, 0), 'round', 3)


@icon('luoghi', 'Porto protetto')
def shield(i):
    whole = i.path(SHIELD)
    i.add(whole, steel(5), 'round', 5)
    i.add(i.grow(whole, -10), plain(0x2f6f9f, 0.3, vary=0), 'round', 6)
    with i.at(0, -2, scale=0.56):
        i.add(i.path('M8 54 L22 40 L40 58 L80 12 L94 25 L42 86 Z'), plain(CREAM, 0.3), 'round', 8, line=2.4, hatch=False)
