"""Le icone dell'albero della Ricerca: una per ricerca, il nome della funzione è il suo id.

Un soggetto grande e al massimo un segno accanto: si devono riconoscere a 26 punti, senza nome.
Le famiglie si leggono dal colore: arancio il fuoco, verde l'acido, scoppio rosso il colpo critico,
scoppio viola il super critico, azzurro chiaro i fantasmi, il segno dell'infinito ciò che non si consuma.
"""
import math

import disegni as D
from disegni import BLUE, CREAM, DARK_OAK, GREEN, INK, OAK, PALE, RED, cannonball, crate, eye, fang, glint, rope, skull, star_shape, sword
from motore import brass, cloth, gold, iron, plain, steel, stone, wood

RESEARCH = {}
GHOST = 0xa9dfe0
ACID = 0x7ec52c
FIRE = 0xe8591c
VIOLET = 0x7a3fa0


def research(group, label):
    def put(f):
        RESEARCH[f.__name__.rstrip('_')] = (f, group, label)
        return f
    return put


# --- Pezzi usati più volte ---

def boat(i, sail=0xf4ead2, stripe=RED, hull=0x8a5228, flag=RED, mast=DARK_OAK, mark=None, ports=3):
    """Una nave semplice: un albero, una vela quadra grande, un fiocco."""
    i.add(i.rect(45, 3, 5, 64), wood(mast, 90), 'round', 2)
    i.add(i.path('M50 1 H70 L64 7.5 L70 14 H50 Z'), cloth(flag), 'round', 2)
    i.add(i.path('M79 22 C84 36 92 48 99 54 L79 58 Z'), cloth(sail), 'round', 4)
    m = i.path('M12 18 H78 C84 32 84 46 78 59 Q45 50 12 59 C18 46 18 32 12 18 Z')
    i.add(m, cloth(sail), 'puff', paint=[(i.rect(34, 10, 23, 60), stripe)] if stripe else ())
    i.add(i.rect(8, 14, 74, 6, 2.5), wood(mast, 0), 'round', 3)
    if mark:
        mark(i)
    side = i.path('M2 60 L18 65 H80 L99 57 C97 77 88 94 77 96 H23 C11 92 4 78 2 60 Z')
    i.add(side, wood(hull, 0), 'round', 9, carve=[(i.path('M5 73 H96', 1) * side, 0.7)])
    for k in range(ports):
        i.add(i.rect(27 + k * 19, 78, 8, 8, 1), plain(0x1b0f0a, 0.1), 'flat', line=0.8)


def ghost_boat(i, mark=None):
    boat(i, 0xd3f1ee, None, 0x8fcfd2, 0xd3f1ee, 0x8fcfd2, mark)


def waves(i, y=78, color=0x2f8fc4, seed=0):
    """Due file di onde in basso, su tutta la larghezza."""
    for k, (dy, c) in enumerate(((0, color), (11, 0x1f6c9f))):
        d, x = f'M-4 {y + dy + 6}', -4 - k * 9
        d = f'M{x} {y + dy + 6}'
        while x < 102:
            d += f' Q{x + 4.5} {y + dy - 5} {x + 18} {y + dy + 6}'
            x += 18
        i.add(i.path(d + ' V102 H-13 Z') * i.rect(-2, 0, 104, 101, 4), plain(c, 0.5), 'round', 5, line=1.3)


def flame(i, x=50, y=98, s=1.0, core=0xffd34a, outer=FIRE, line=1.4):
    with i.at(x - 50, y - 98, scale=s, about=(50, 98)):
        i.add(i.path('M54 1 C58 22 84 38 84 66 C84 87 69 98 50 98 C31 98 16 87 16 66 C16 52 23 43 27 29 C33 35 37 41 39 47 C48 36 54 20 54 1 Z'), plain(outer, 0), 'round', 12, line=line)
        i.add(i.path('M53 42 C56 54 68 62 68 77 C68 89 60 94 50 94 C40 94 32 88 32 77 C32 70 35 66 38 60 C41 63 43 65 44 67 C49 60 53 52 53 42 Z'), plain(core, 0), 'flat', line=0, glow=0.5)


def burst(i, color=0xe2472a, inner=0xffc63a, n=11, cx=50, cy=50, r=50):
    """Lo scoppio a punte: il segno di ogni colpo critico."""
    def spikes(k, depth):
        pts = []
        for q in range(n * 2):
            far = r * k * ((1.0 if q % 4 else 0.86) if q % 2 == 0 else depth)
            a = q * math.pi / n + 0.1
            pts.append((cx + far * math.sin(a), cy - far * math.cos(a)))
        return i.poly(*pts, r=0.5)
    i.add(spikes(1, 0.64), plain(color, 0), 'flat', line=1.5, hatch=False)
    i.add(spikes(0.74, 0.66), plain(inner, 0), 'flat', line=0, glow=0.4)


def violet_burst(i):
    burst(i, VIOLET, 0xe3a8f0)


def up(i, x=78, y=72, s=0.5, color=0x4c9a34):
    """La freccia verde di ciò che cresce."""
    with i.at(x - 50, y - 50, scale=s):
        i.add(i.path('M50 2 L94 48 H68 V98 H32 V48 H6 Z'), plain(color, 0.4), 'round', 8, line=2.4, hatch=False)


def forever(i, x=50, y=80, s=0.8):
    """Infinito: ciò che non si consuma."""
    with i.at(x - 50, y - 50, scale=s):
        d = 'M50 50 C36 22 -2 20 -2 50 C-2 80 36 78 50 50 C64 22 102 20 102 50 C102 80 64 78 50 50'
        i.add(i.path(d, 23), plain(INK, 0), 'flat', line=0)
        i.body = i.body.clip(0, 1)
        i.add(i.path(d, 13), plain(0xffc93a, 0.2), 'flat', line=0, glow=0.3)


def cloud(i, blobs, color=0xf2efe6):
    m = sum(i.circle(*b) for b in blobs).clip(0, 1)
    i.add(i.rounded(m, 1), plain(color, 0.1), 'round', 10)


def spook(i, x=50, y=50, s=1.0):
    """Lo spirito: un lenzuolo con gli occhi."""
    with i.at(x - 50, y - 50, scale=s):
        i.add(i.path('M14 92 C18 74 16 58 18 42 C20 18 34 4 51 4 C70 4 82 20 83 42 C84 60 82 76 88 92 C80 98 74 90 68 88 C62 90 60 98 51 98 C42 98 40 90 33 88 C27 90 22 98 14 92 Z'), plain(0xd3f1ee, 0.1), 'round', 14)
        for x_ in (38, 62):
            i.add(i.circle(x_, 40, 6.5, 9), plain(0x1b1010, 0), 'flat', line=0)
        i.add(i.circle(50, 61, 6, 8), plain(0x1b1010, 0), 'flat', line=0)


def hammer(i, x, y, rot, s):
    with i.at(x - 50, y - 50, rot=rot, scale=s):
        i.add(i.path('M44 30 H56 L58 98 Q50 103 42 98 Z'), wood(0xa9692f, 90), 'round', 6, line=2)
        i.add(i.rect(18, 3, 64, 30, 4), steel(4), 'round', 7, line=2)


def twist(i, d, head, color, w=11):
    """Freccia curva: percorso e punta."""
    i.add((i.path(d, w, cap='butt') + i.poly(*head, r=1)).clip(0, 1), plain(color, 0.4), 'round', 5, line=1.5, hatch=False)


def reload_arrow(i, color, x=50, y=50, s=1.0):
    with i.at(x - 50, y - 50, scale=s):
        twist(i, 'M16 62 A36 36 0 1 1 74 77', ((92, 92), (60, 58), (50, 97)), color, 11)


def ship_gun(i, mat=None):
    """La canna sul carretto, come in Batteria navale ma più corta."""
    mat = mat or iron(4, 0)
    i.add(i.path('M10 62 H52 V70 H66 V86 H8 Z'), wood(0x8a4a26, 0), 'round', 5)
    with i.at(rot=-8, about=(40, 50)):
        i.add(i.circle(1, 48, 7), mat, 'round', 6)
        i.add(i.path('M5 31 H40 L84 36 V60 L40 65 H5 Z'), mat, 'round', 8)
        for x, h, w in ((3, 38, 8), (38, 37, 7), (80, 32, 9)):
            i.add(i.rect(x, 48 - h / 2, w, h, 2), mat, 'round', 3, line=1)
    for x in (22, 56):
        i.add(i.circle(x, 86, 13), wood(0x6a3a1c, 0), 'round', 5)
        i.add(i.circle(x, 86, 4.5), iron(3), 'round', 4, line=0.9)


def trail(i, x, y, r, rot, color=FIRE, core=0xffc63a):
    """Una palla in volo con la scia."""
    with i.at(x - 50, y - 50, rot=rot, scale=r / 24):
        i.add(i.path('M50 24 C20 24 -4 34 -30 30 C-16 38 -22 44 -44 50 C-22 56 -16 62 -30 70 C-4 66 20 76 50 76 Z'), plain(color, 0), 'round', 8, line=1.5, hatch=False)
        i.add(i.path('M46 34 C26 34 12 42 -14 50 C12 58 26 66 46 66 Z'), plain(core, 0), 'flat', line=0)
    cannonball(i, x, y, r)


def three_balls(i):
    for x, y in ((25, 76), (75, 76), (50, 73)):
        cannonball(i, x, y, 23, int(x))


def drop(i, x, y, s, color=ACID):
    with i.at(x - 50, y - 50, scale=s):
        i.add(i.path('M50 3 C60 24 83 44 83 65 C83 85 68 97 50 97 C32 97 17 85 17 65 C17 44 40 24 50 3 Z'), plain(color, 0.6), 'puff', line=2)
        i.shine(i.path('M31 62 C31 74 37 82 45 85', 8), 0.7)


def slime(i, clip, d, color=ACID):
    i.add(i.path(d) * clip, plain(color, 0.5), 'round', 6, line=1.2, hatch=False)


def cracked_heart(i):
    whole = i.path('M50 93 C20 70 6 54 6 33 C6 17 18 8 30 8 C40 8 47 14 50 21 C53 14 60 8 70 8 C82 8 94 17 94 33 C94 54 80 70 50 93 Z')
    split = i.path('M49 10 L40 32 L56 46 L42 62 L52 95', 8, cap='butt')
    i.add((whole - split).clip(0, 1), plain(0xc4201a, 0.5), 'puff', line=1.6)


def clock_face(i, x, y, s):
    with i.at(x - 50, y - 50, scale=s):
        i.add(i.circle(50, 50, 47), brass(4), 'round', 9, line=2)
        i.add(i.circle(50, 50, 34), plain(0xfbf1da, 0), 'flat', line=1.2)
        i.add(i.line(8, (50, 52), (50, 27)), plain(INK, 0), 'flat', line=0)
        i.add(i.line(8, (50, 52), (67, 60)), plain(INK, 0), 'flat', line=0)


# --- Capitano ---

@research('capitano', 'Barili che ti seguono')
def recupero(i):
    with i.at(0, 0, scale=0.9):
        with i.at(-6, -10, rot=-16, scale=0.82):
            D.barrels(i)
        waves(i, 72)
        twist(i, 'M70 20 H84', ((80, 4), (102, 20), (80, 36)), 0xf0a21e, 12)


@research('capitano', 'Inseguimento automatico')
def inseguimento(i):
    # Il timone che gira da solo.
    with i.at(0, 0, scale=0.9):
        for k in range(4):
            with i.at(rot=k * 45):
                i.add(i.rect(46, -2, 8, 104, 4), wood(OAK, 90), 'round', 4, line=1.3)
        i.add(i.ring(50, 50, 31, 11), wood(0xa9642e, 0), 'round', 5, line=1.5)
        i.add(i.circle(50, 50, 10), brass(4), 'round', 6)
        twist(i, 'M44 84 H74', ((70, 62), (102, 84), (70, 106)), RED, 17)


@research('capitano', 'Scatto')
def scatto(i):
    with i.at(4, 0, scale=0.86):
        with i.at(10, -4, rot=-10, scale=0.88):
            boat(i)
        for x, y, w in ((-16, 34, 22), (-22, 52, 28), (-16, 70, 20)):
            i.add(i.rect(x, y, w, 7, 3.5), plain(0x3f9fcb, 0.3), 'round', 3, line=1.2)
        i.add(i.path('M6 92 C20 78 28 92 40 88 C60 84 80 92 102 84 C96 100 70 102 50 102 C30 102 14 102 6 92 Z'), plain(0x3f9fcb, 0.3), 'round', 5)


@research('capitano', 'Nave fantasma')
def fantasma(i):
    def mark(i):
        skull(i, 45, 37, 0.33, plain(0x3b7f86, 0), line=0, bones=False)
    ghost_boat(i, mark)


@research('capitano', 'Ricarica veloce')
def ricarica(i):
    reload_arrow(i, 0x4c9a34, 50, 48, 1.16)
    with i.at(0, 4, scale=0.68):
        D.cannon(i)


@research('capitano', 'Scafo più robusto')
def vita(i):
    D.hull(i)


@research('capitano', 'Invisibilità')
def invisibile(i):
    i.add(i.path('M1 50 C18 22 36 14 50 14 C64 14 82 22 99 50 C82 78 64 86 50 86 C36 86 18 78 1 50 Z'), plain(0xfbf3e0, 0.2), 'round', 8, line=1.9)
    i.add(i.circle(50, 50, 24), plain(0x3f9fcb, 0.4), 'round', 8)
    i.add(i.circle(50, 50, 11), plain(0x17100c, 0), 'flat', line=0)
    i.add(i.line(13, (12, 92), (88, 8)), plain(RED, 0.3), 'round', 5, line=1.7)


@research('capitano', 'Ultima resistenza')
def ultima(i):
    # Il cuore quasi vuoto: resta un filo di vita.
    d = 'M50 93 C20 70 6 54 6 33 C6 17 18 8 30 8 C40 8 47 14 50 21 C53 14 60 8 70 8 C82 8 94 17 94 33 C94 54 80 70 50 93 Z'
    i.add(i.path(d), plain(0x5f5a5c, 0.1), 'puff', line=1.8)
    i.add(i.path(d) * i.path('M0 62 Q25 54 50 62 Q75 70 100 62 V100 H0 Z'), plain(0xe02a1e, 0.5), 'round', 6, line=1)
    i.shine(i.path('M17 35 C16 25 22 18 31 17', 6), 0.55, spread=1)


# --- Squadra ---

@research('squadra', 'Posti in squadra')
def posti(i):
    boat(i, stripe=BLUE, flag=BLUE)
    with i.at(30, 27, scale=0.5):
        i.add((i.rect(35, 2, 30, 96, 5) + i.rect(2, 35, 96, 30, 5)).clip(0, 1), plain(0x4c9a34, 0.5), 'round', 8, line=2.8, hatch=False)


@research('squadra', 'Navi che riemergono')
def ritorno(i):
    with i.at(-3, 0, scale=0.8):
        with i.at(-8, -10, rot=-12):
            boat(i)
        waves(i, 74)
        up(i, 92, 50, 0.62)


@research('squadra', 'Squadra più forte')
def seguito(i):
    for x, y, s in ((64, 32, 0.62), (36, 58, 0.74)):
        with i.at(x - 50, y - 50, scale=s):
            boat(i, stripe=BLUE, flag=BLUE, ports=0)
    up(i, 84, 68, 0.56, 0xd0301f)


@research('squadra', 'Scafo che ricresce')
def riparazione(i):
    # Assi che germogliano.
    for k, y in enumerate((48, 65, 82)):
        i.add(i.rect(4 + k % 2 * 4, y, 88, 16, 1.5), wood((0xa9692f, 0x8a5228, 0xa9692f)[k], 0, seed=k), 'round', 3)
        for x in (12, 86):
            i.add(i.circle(x + k % 2 * 3, y + 8, 2.6), iron(3), 'round', 2, line=0.5)
    i.add(i.path('M50 54 C48 40 51 30 50 20', 6), plain(0x3f8a2c, 0.3), 'round', 3)
    i.add(i.path('M50 34 C30 38 16 26 14 6 C36 4 50 14 50 34 Z'), plain(0x62b03a, 0.3), 'round', 6)
    i.add(i.path('M50 26 C52 8 68 -2 90 0 C90 20 74 32 50 26 Z'), plain(0x62b03a, 0.3), 'round', 6)


@research('squadra', 'Più navi di guardia')
def guardia(i):
    whole = i.path(D.SHIELD)
    i.add(whole, brass(5), 'round', 5, line=1.7)
    i.add(i.grow(whole, -8), plain(0x2f6f9f, 0.2), 'round', 6, hatch=False)
    with i.at(0, -6, scale=0.58):
        boat(i, stripe=None, flag=RED, ports=0)


@research('squadra', 'Sesto posto in squadra')
def sesto(i):
    def six(i):
        i.add((i.path('M56 24 C42 24 38 34 38.5 43', 8) + i.ring(46.5, 43.5, 8, 7.5)).clip(0, 1), plain(RED, 0), 'flat', line=0)
    boat(i, stripe=None, mark=six, flag=BLUE)


# --- Commercio ---

@research('commercio', 'Cannocchiale magico')
def cannocchiale(i):
    with i.at(-8, 8, scale=0.92):
        D.follow(i)
    for x, y, r in ((88, 72, 19), (62, 90, 12), (30, 18, 15)):
        i.add(star_shape(i, x, y, r, 0.42), plain(0x56c6d8, 0.2), 'flat', line=1.5)


@research('commercio', 'Mercantili più capienti')
def stiva(i):
    for x, y in ((18, 34), (49, 34), (80, 34), (33, 5), (65, 5)):
        with i.at(x - 50, y - 50 + 5, scale=0.31):
            crate(i, x, plain_=True)
    side = i.path('M-4 48 L14 52 H84 L104 46 C102 72 92 92 80 95 H20 C8 90 -2 70 -4 48 Z')
    i.add(side, wood(0x8a5228, 0), 'round', 9, carve=[(i.path('M-2 75 H100', 1) * side, 0.7)], paint=[(i.rect(-10, 59, 130, 9), 0x4c8a3a)])


@research('commercio', 'Nebbia amica')
def nebbia(i):
    with i.at(0, -8, scale=0.9):
        boat(i, 0xead3a0, 0x4c8a3a, flag=0x4c8a3a)
    cloud(i, ((10, 78, 15), (30, 70, 17), (54, 75, 18), (76, 69, 16), (93, 80, 13), (22, 86, 13), (48, 88, 13), (74, 86, 14)))
    i.shade(i.path('M20 80 C26 72 38 76 36 84', 3) + i.path('M58 82 C62 72 76 74 75 83', 3), 0.8, 0x6f7f88)


@research('commercio', 'Rifornimento dal nulla')
def rifornimento(i):
    # La cassa che esce da un vortice.
    i.add(i.circle(50, 50, 49), plain(VIOLET, 0.2), 'round', 8, line=1.7, hatch=False)
    for k in range(4):
        with i.at(rot=k * 90):
            i.add(i.path('M50 4 C72 6 84 22 80 42 C74 28 64 20 48 22 Z'), plain(0xd9a0ec, 0), 'flat', line=0)
    with i.at(rot=10, scale=0.54):
        crate(i, 3)


@research('commercio', 'Carico riportato dalle onde')
def restituisce(i):
    with i.at(-16, -23, rot=-14, scale=0.5):
        crate(i, 3)
    i.add(i.path('M-4 64 C18 60 32 72 48 66 C66 58 60 26 84 16 C100 10 108 26 100 36 C96 28 86 30 85 42 C84 58 96 64 104 64 V98 H-4 Z'), plain(0x2f8fc4, 0.5), 'round', 9, line=1.6)
    i.shade(i.path('M8 80 C24 74 36 86 54 80 C70 74 80 82 94 80', 4), 0.95, 0xe8f6f8)


# --- Mestieri ---

@research('mestieri', 'Carpentiere di bordo')
def carpentiere(i):
    # Sega e martello incrociati.
    with i.at(0, 0, scale=0.88):
        with i.at(4, 2, rot=45, scale=1.0):
            i.add(i.path('M42 4 L58 4 L66 66 H36 Z'), steel(4), 'round', 4, line=1.5)
            for k in range(7):
                i.add(i.poly((58.6 + k * 1.05, 8 + k * 8), (66 + k * 1.05, 12 + k * 8), (59.6 + k * 1.05, 16 + k * 8)), steel(4), 'flat', line=0.8)
            i.add((i.path('M34 64 H68 L70 92 Q52 104 32 92 Z') - i.rect(43, 74, 16, 12, 5)).clip(0, 1), wood(0x9a5a2c, 0), 'round', 5, line=1.5)
        hammer(i, 46, 52, -45, 1.0)


@research('mestieri', 'Porti più produttivi')
def produzione(i):
    with i.at(-8, -6, scale=0.94):
        D.settings(i)
    up(i, 80, 72, 0.6)


@research('mestieri', 'Fantasmi al lavoro di notte')
def turno(i):
    with i.at(0, 0, scale=0.86):
        spook(i, 42, 52, 0.98)
        hammer(i, 82, 58, 24, 0.66)


@research('mestieri', 'Forgia di bordo')
def forgia(i):
    flame(i, 52, 46, 0.5)
    i.add(i.path('M-2 42 H100 V56 C86 58 72 62 68 74 H78 V94 H24 V74 H36 C36 64 22 62 -2 42 Z'), iron(4, 0), 'round', 8, line=1.7)


def sack(i, x, y, s, color, tie):
    with i.at(x - 50, y - 50, scale=s):
        i.add(i.path('M38 22 L30 6 Q40 10 50 5 Q60 10 70 6 L62 22 Z'), cloth(color), 'round', 5, line=1.5)
        i.add(i.path('M38 24 H62 C88 40 98 66 90 88 Q84 98 50 98 Q16 98 10 88 C2 66 12 40 38 24 Z'), cloth(color), 'round', 16, line=1.5)
        i.add(i.rect(34, 19, 32, 8, 3), cloth(tie), 'round', 3, line=1.2)


@research('mestieri', 'Merci che si sdoppiano')
def doppia(i):
    sack(i, 68, 40, 0.76, GHOST, 0x5fb0b8)
    sack(i, 34, 60, 0.8, 0xd9b878, RED)
    glint(i, 92, 86, 14)
    glint(i, 20, 12, 12)


# --- Artiglieria ---

@research('artiglieria', 'Palle che curvano')
def correzione(i):
    for r, c in ((25, RED), (17, CREAM), (8.5, RED)):
        i.add(i.circle(74, 72, r), plain(c, 0.2), 'flat', line=1.4, hatch=False)
    i.add(i.path('M20 76 C12 30 50 2 72 40', 7, cap='butt'), plain(0xf0a21e, 0.2), 'flat', line=1.4)
    i.add(i.poly((60, 42), (84, 30), (78, 58), r=1), plain(0xf0a21e, 0.2), 'flat', line=1.4)
    cannonball(i, 20, 76, 19)


@research('artiglieria', 'Bordate più potenti')
def danno(i):
    with i.at(-8, 8, scale=0.8):
        burst(i, FIRE, 0xffe27a, 9, 104, 14, 34)
        D.cannon(i)


def die(i, x, y, s, rot=-14):
    with i.at(x - 50, y - 50, rot=rot, scale=s):
        i.add(i.rect(6, 6, 88, 88, 16), plain(0xfbf3e0, 0.3), 'round', 8, line=2.2)
        for a, b in ((28, 28), (72, 28), (50, 50), (28, 72), (72, 72)):
            i.add(i.circle(a, b, 9), plain(INK, 0), 'flat', line=0)


@research('artiglieria', 'Colpo critico: probabilità')
def critP(i):
    burst(i)
    die(i, 50, 51, 0.48)


@research('artiglieria', 'Colpo critico: danno')
def critD(i):
    burst(i)
    skull(i, 50, 52, 0.56, plain(0xfbf3e0, 0.2), bones=False, line=1.6)


# --- Palle ---

@research('palle', 'Palle pesanti')
def pesanti(i):
    # Cade e sfonda la pietra.
    for p in (((-4, 46), (6, 38), (8, 52)), ((100, 42), (90, 46), (102, 54))):
        i.add(i.poly(*p), stone(0xb7a68a), 'flat', line=1.5)
    cannonball(i, 50, 42, 38)
    i.add(i.path('M-8 66 L10 60 L20 72 L32 66 L42 78 L54 70 L64 80 L74 66 L84 72 L92 60 L108 66 V100 H-8 Z'), stone(0xb7a68a), 'round', 7, line=1.6)
    i.add(i.path('M42 78 L38 88 L46 100', 4) + i.path('M20 72 L16 84 L20 96', 4) + i.path('M74 68 L80 84 L74 96', 4), plain(INK, 0), 'flat', line=0)


@research('palle', 'Pesanti: nemico zavorrato')
def peso(i):
    # Palla al piede.
    links(i, ((28, 15, -35), (46, 29, 50), (57, 46, 50)), [iron(3, 0)] * 3, 0.24)
    i.add(i.ring(14, 14, 13, 8), steel(4), 'round', 4, line=1.5)
    cannonball(i, 66, 68, 31)


def links(i, where, mats, s):
    for (x, y, a), m in zip(where, mats):
        with i.at(x - 50, y - 50, rot=a, scale=s):
            i.add((i.rect(4, 22, 92, 56, 28) - i.rect(25, 42, 50, 16, 8)).clip(0, 1), m, 'round', 8, line=3)


@research('palle', 'Palle incendiarie')
def incendiarie(i):
    flame(i, 50, 100, 1.0)
    cannonball(i, 50, 72, 24)


@research('palle', 'Incendiarie: fuoco più caldo')
def fuoco(i):
    flame(i, 42, 98, 0.98, core=0xfff3b8)
    up(i, 86, 70, 0.5, 0xc23322)


@research('palle', 'Un po’ di fuoco in ogni palla')
def toccoF(i):
    flame(i, 50, 58, 0.58)
    three_balls(i)


@research('palle', 'Incendiarie: fuoco che salta')
def salta(i):
    flame(i, 20, 98, 0.56)
    flame(i, 80, 98, 0.56)
    twist(i, 'M18 32 C28 4 62 0 76 20', ((60, 24), (90, 10), (84, 42)), 0xf0a21e, 10)


@research('palle', 'Palle acide')
def acide(i):
    i.add(i.circle(50, 42, 38), plain(ACID, 0.5), 'round', 30, line=1.8)
    for x, y, r in ((62, 30, 8), (66, 54, 5.5), (46, 60, 6)):
        i.add(i.circle(x, y, r), plain(0xc6ee6a, 0.3), 'flat', line=1)
    i.shine(i.circle(33, 26, 8), 0.7)
    drop(i, 22, 88, 0.24)
    drop(i, 52, 95, 0.26)
    drop(i, 80, 86, 0.22)


@research('palle', 'Acide: corrosione più forte')
def soffre(i):
    # Uno scudo che si scioglie.
    whole = i.path(D.SHIELD)
    left = (whole - i.circle(84, 74, 24) - i.circle(58, 92, 12)).clip(0, 1)
    i.add(left, steel(4), 'round', 6, line=1.7)
    slime(i, left, 'M0 0 H100 V34 C96 50 90 52 86 40 C82 32 76 36 74 48 C72 66 62 68 60 52 C58 40 50 40 48 54 C46 78 34 78 32 56 C30 42 22 42 20 52 C18 60 10 58 8 40 Z')
    drop(i, 82, 78, 0.3)


@research('palle', 'Un po’ di acido in ogni palla')
def toccoA(i):
    drop(i, 50, 29, 0.56)
    three_balls(i)


@research('palle', 'Acide: cannoni sciolti')
def sciolti(i):
    i.add(i.path('M-2 92 C6 80 24 86 40 84 C60 80 84 82 102 92 C96 104 6 104 -2 92 Z'), plain(ACID, 0.4), 'round', 5, line=1.5)
    i.add(i.circle(8, 34, 7), iron(4, 0), 'round', 5)
    gun = i.path('M10 16 H44 C72 16 92 30 93 58 L95 82 C88 90 72 90 66 82 L66 62 C64 52 56 52 44 52 H10 Z')
    i.add(gun, iron(4, 0), 'round', 9, line=1.7)
    i.add(i.rect(8, 12, 9, 44, 2), iron(5, 0), 'round', 3)
    slime(i, i.grow(gun, 0.5), 'M34 0 H110 V64 C104 74 96 74 92 62 C88 54 84 60 82 70 C78 80 72 74 72 60 C72 46 64 40 58 46 C54 60 46 58 46 44 C46 34 38 38 36 30 Z')
    i.add(i.circle(32, 72, 19), wood(0x6a3a1c, 0), 'round', 5, line=1.6)
    i.add(i.circle(32, 72, 7), iron(3, 0), 'round', 4)


def bomb(i, s=1.0, x=50, y=50):
    with i.at(x - 50, y - 50, scale=s):
        i.add(i.path('M62 26 C66 8 80 8 84 16', 6), cloth(0xd9b878), 'round', 2)
        with i.at(rot=22, about=(46, 60)):
            i.add(i.rect(36, 16, 20, 14, 2), iron(6, 0), 'round', 4)
        i.add(i.circle(46, 62, 36), plain(0x3d3f48, 0.5), 'round', 30, line=1.6)
        i.shine(i.circle(32, 46, 8), 0.7)
        burst(i, FIRE, 0xffe27a, 7, 88, 16, 17)


@research('palle', 'Palle esplosive')
def esplosive(i):
    bomb(i)


@research('palle', 'Un po’ di scoppio in ogni palla')
def toccoE(i):
    burst(i, 0xd0301f, 0xfff0a0, 8, 50, 26, 40)
    three_balls(i)


def hourglass(i):
    # Di ghiaccio: il tempo è fermo.
    with i.at():
        i.add(i.path('M22 12 H78 C78 34 58 40 58 50 C58 60 78 66 78 88 H22 C22 66 42 60 42 50 C42 40 22 34 22 12 Z'), plain(0xd6edf0, 0.5), 'round', 8, line=1.7)
        i.add(i.path('M30 28 H70 C66 38 54 42 50 48 C46 42 34 38 30 28 Z') + i.path('M28 86 C30 74 44 70 50 64 C56 70 70 74 72 86 Z'), plain(0x3f9fcb, 0), 'flat', line=0.7)
        for y_ in (2, 86):
            i.add(i.rect(12, y_, 76, 13, 3), plain(0x6fc3d6, 0.3), 'round', 4, line=1.7)
        for x_, h in ((20, 13), (34, 20), (50, 12), (66, 21), (80, 14)):
            i.add(i.poly((x_ - 6, 14), (x_ + 6, 14), (x_, 14 + h)), plain(0xd3f1ee, 0), 'flat', line=1.1)


@research('palle', 'Esplosive: nemico bloccato')
def fermo(i):
    hourglass(i)


# --- Fusioni ---

@research('fusioni', 'Bordata gratis')
def gratis(i):
    with i.at(0, -6, scale=0.82):
        with i.at(-2, -10, scale=0.98):
            D.cannon(i)
        forever(i, 62, 96, 0.72)


@research('fusioni', 'Provviste eterne')
def cambusa(i):
    with i.at(0, -3, scale=0.86):
        with i.at(4, -20, scale=0.84):
            D.food(i)
        forever(i, 50, 90, 0.72)


@research('fusioni', 'Vendite più care')
def mercato(i):
    for y in (82, 68, 54):
        i.add(i.path(f'M2 {y} V{y + 8} C2 {y + 20} 62 {y + 20} 62 {y + 8} V{y} Z'), gold(3), 'round', 4, line=1.4)
        i.add(i.circle(32, y, 30, 10), gold(4), 'round', 4, line=1.4)
    up(i, 78, 42, 0.7)


@research('fusioni', 'Carico raddoppiato')
def gemello(i):
    with i.at(18, -18, scale=0.64):
        i.add(i.rect(4, 4, 92, 92, 2), plain(GHOST, 0.2), 'round', 5, line=2)
        i.add(i.rect(20, 20, 60, 60, 1), plain(0xd3f1ee, 0.2), 'flat', line=1.4)
        i.add(i.line(13, (22, 22), (78, 78), cap='butt'), plain(GHOST, 0.2), 'flat', line=1.4)
    with i.at(-16, 16, scale=0.68):
        crate(i, 3)
    glint(i, 92, 84, 14)
    glint(i, 12, 16, 13)


@research('fusioni', 'Vento di casa')
def vento(i):
    # Il vento delle vecchie mappe: una nuvola che soffia.
    with i.at(-4, 0, scale=0.84):
        cloud(i, ((26, 30, 24), (48, 24, 22), (24, 56, 23), (50, 54, 26), (64, 38, 17)))
        i.add(i.circle(38, 30, 4, 5.5), plain(INK, 0), 'flat', line=0)
        i.add(i.circle(58, 29, 4, 5.5), plain(INK, 0), 'flat', line=0)
        i.add(i.path('M26 20 L42 25', 4) + i.path('M52 24 L66 18', 4), plain(INK, 0), 'flat', line=0)
        i.add(i.circle(53, 56, 7), plain(0xefa58c, 0), 'flat', line=0)
        i.add(i.circle(69, 52, 6, 7), plain(0x3a2018, 0), 'flat', line=1.4)
        for d in ('M82 46 C96 40 108 44 108 34 C108 26 98 26 98 33', 'M80 57 H112', 'M78 67 C92 72 110 70 110 80 C110 88 99 88 99 81'):
            i.add(i.path(d, 6.5), plain(0x3f9fcb, 0.2), 'flat', line=1.3)


@research('fusioni', 'Ciurme instancabili')
def ciurme(i):
    with i.at(0, 0, scale=0.88):
        with i.at(-6, -4, scale=0.92):
            D.mood(i)
        hammer(i, 82, 66, 28, 0.62)


@research('fusioni', 'Doppio colpo')
def doppio(i):
    with i.at(0, 0, scale=0.84):
        trail(i, 74, 26, 20, -24)
        trail(i, 74, 76, 20, -24)


@research('fusioni', 'Triplo colpo')
def triplo(i):
    with i.at(0, 0, scale=0.84):
        for x, y in ((66, 14), (88, 50), (66, 86)):
            trail(i, x, y, 16, 0)


@research('fusioni', 'Ricarica furiosa')
def furia(i):
    reload_arrow(i, 0xd0301f, 50, 48, 1.16)
    flame(i, 34, 58, 0.5)
    flame(i, 58, 46, 0.44)
    with i.at(0, 8, scale=0.68):
        D.cannon(i)


@research('fusioni', 'Squadra fantasma')
def spettrale(i):
    for x, y, s in ((70, 32, 0.64), (36, 62, 0.76)):
        with i.at(x - 50, y - 50, scale=s):
            ghost_boat(i)


@research('fusioni', 'Nemici risorti')
def vinti(i):
    def mark(i):
        skull(i, 45, 37, 0.35, plain(0xd8f0a0, 0), line=0, bones=False)
    i.add(i.circle(50, 42, 50, 46), plain(0x9ad06a, 0), 'flat', line=0, glow=0.5)
    i.body = i.body * 0 + i.circle(50, 42, 50, 46)
    with i.at(0, -2, scale=0.88):
        boat(i, 0x3c3a48, None, 0x4a3a3a, 0x3c3a48, mark=mark, ports=0)
    waves(i, 72, 0x3f8f7a)


@research('fusioni', 'Squadra feroce ma fragile')
def patto(i):
    with i.at(scale=0.86):
        with i.at(rot=48, scale=1.28):
            sword(i, 3)
        with i.at(2, 0, scale=0.74):
            whole = i.path(D.SHIELD)
            gap = i.path('M58 -4 L38 28 L60 46 L38 68 L54 104', 11, cap='butt')
            i.add((whole - gap).clip(0, 1), plain(0x2f6f9f, 0.3), 'round', 6, line=2.2)


@research('fusioni', 'Colpo vampiro')
def vampiro(i):
    # Un cuore con ali di pipistrello e canini.
    with i.at(0, 0, scale=0.78):
        for flip in (False, True):
            with i.at(0, 2, flip=flip, scale=1.0):
                i.add(i.path('M40 46 C30 24 14 14 -14 12 C-8 24 -12 36 -18 50 C-8 46 0 50 2 62 C10 54 18 58 22 70 C28 62 34 62 42 66 Z'), plain(0x7a5590, 0.2), 'round', 7, line=1.6)
        with i.at(0, 6, scale=0.96):
            D.life(i)
            i.add(i.path('M26 42 Q50 52 74 42 Q70 62 50 62 Q30 62 26 42 Z'), plain(0x2a0c0c, 0), 'flat', line=1.4)
            for x in (36, 64):
                i.add(i.poly((x - 7, 46), (x + 7, 46), (x, 68)), plain(0xfbf3e0, 0), 'flat', line=1.2)


@research('fusioni', 'Critici più forti in pericolo')
def freddo(i):
    burst(i, 0xe2472a, 0xfff0b0)
    with i.at(0, 1, scale=0.64):
        cracked_heart(i)


@research('fusioni', 'Critici più forti, ricarica lenta')
def cieca(i):
    burst(i)
    clock_face(i, 50, 51, 0.56)


@research('fusioni', 'Super critico')
def super_(i):
    violet_burst(i)
    with i.at(0, 0, scale=0.82):
        i.add(i.path('M62 8 L26 56 H46 L36 94 L76 42 H54 Z'), plain(0xffd34a, 0), 'flat', line=2.1, glow=0.3)


@research('fusioni', 'Super critico: probabilità')
def fortunato(i):
    violet_burst(i)
    with i.at(0, 0, scale=0.58):
        i.add(i.path('M52 54 C56 74 62 88 74 98', 9), plain(0x3f8a2c, 0), 'flat', line=1.6)
        for k in range(4):
            with i.at(rot=k * 90 + 45):
                i.add(i.path('M50 50 C30 36 22 22 30 8 C38 -2 48 2 50 10 C52 2 62 -2 70 8 C78 22 70 36 50 50 Z'), plain(0x58a83a, 0.3), 'round', 7, line=1.9, hatch=False)


@research('fusioni', 'Super critico: danno')
def destino(i):
    violet_burst(i)
    skull(i, 50, 52, 0.56, plain(0xfbf3e0, 0.2), bones=False, line=1.6)


@research('fusioni', 'Raffica gratis')
def raffica(i):
    with i.at(0, -2, scale=0.8):
        for x, y in ((62, 8), (84, 34), (62, 60)):
            trail(i, x, y, 14, 0)
        forever(i, 46, 94, 0.74)


@research('fusioni', 'Palle divoratrici')
def divoratrici(i):
    ball = i.circle(50, 48, 46)
    i.add(ball, plain(0x5f8f2a, 0.4), 'round', 30, line=1.8)
    i.add(i.path('M6 52 Q50 64 94 52 C92 78 74 90 50 90 C26 90 8 78 6 52 Z') * i.grow(ball, -1), plain(0x2a0c12, 0), 'flat', line=1.6)
    for k in range(6):
        x = 14 + k * 14.4
        y = 55 + 5 * math.sin(k * math.pi / 5)
        i.add(i.poly((x - 7, y), (x + 7, y), (x, y + 17)), plain(0xfbf3e0, 0), 'flat', line=1)
    for x in (30, 50, 70):
        i.add(i.poly((x - 7, 89), (x + 7, 89), (x, 74)), plain(0xfbf3e0, 0), 'flat', line=1)
    evil_eyes(i, 50, 32, 1)


def evil_eyes(i, x, y, s, color=0xffd34a):
    for flip in (False, True):
        with i.at(x - 50, y - 50, scale=s, flip=flip):
            i.add(i.path('M20 38 L44 52 C42 62 24 62 20 38 Z'), plain(color, 0), 'flat', line=1.5)
            i.add(i.circle(34, 52.5, 3.4, 4), plain(INK, 0), 'flat', line=0)


@research('fusioni', 'Ruggine contagiosa')
def ruggine(i):
    # La ruggine passa da una palla all'altra.
    spots = ((20, 68, 7), (38, 58, 4), (34, 82, 6), (16, 86, 4))
    cannonball(i, 24, 74, 24)
    i.add(i.circle(24, 74, 24), plain(0xb5521e, 0), 'round', 20, line=1.6, paint=[(i.circle(*q), 0x6a2a0e) for q in spots])
    cannonball(i, 78, 74, 24)
    i.add(i.circle(78, 74, 24) * i.path('M50 40 H84 C88 52 74 56 76 64 C78 72 66 74 66 84 C66 92 60 96 50 98 Z'), plain(0xb5521e, 0), 'flat', line=1)
    twist(i, 'M18 36 C28 8 62 4 76 24', ((60, 28), (90, 14), (84, 46)), 0xb5521e, 10)


@research('fusioni', 'Divoratrici più forti')
def morso(i):
    with i.at(-8, -6, scale=0.94):
        divoratrici(i)
    up(i, 84, 72, 0.56, 0xd0301f)


@research('fusioni', 'Palle infernali')
def infernali(i):
    for x, s in ((18, 0.44), (82, 0.44), (50, 0.5)):
        flame(i, x, 46, s)
    for flip in (False, True):
        with i.at(flip=flip):
            i.add(i.path('M16 46 C2 34 2 14 10 2 C14 18 24 24 36 28 Z'), plain(0xf0e0b8, 0.2), 'round', 5, line=1.6)
    i.add(i.circle(50, 60, 38), plain(0xb8281a, 0.4), 'round', 30, line=1.8)
    evil_eyes(i, 50, 55, 1.1)
    i.add(i.path('M28 74 Q50 84 72 74 Q66 92 50 92 Q34 92 28 74 Z'), plain(0xffc63a, 0), 'flat', line=1.5)
    for x in (39, 50, 61):
        i.add(i.poly((x - 5, 78), (x + 5, 78), (x, 88)), plain(0x2a0c12, 0), 'flat', line=0)


@research('fusioni', 'Mare in fiamme')
def fiamme(i):
    with i.at(0, 0, scale=0.92):
        for x, s in ((18, 0.56), (82, 0.56), (50, 0.78)):
            flame(i, x, 76, s)
        waves(i, 68)


@research('fusioni', 'Infernali più forti')
def vulcano(i):
    for x, y, r in ((50, 14, 13), (30, 20, 10), (70, 20, 10), (22, 4, 5), (80, 2, 5)):
        i.add(i.circle(x, y, r), plain(FIRE, 0), 'round', 5, line=1.3, hatch=False)
    i.add(i.path('M36 30 H64 C70 56 84 78 102 96 H-2 C16 78 30 56 36 30 Z'), stone(0x7d6455), 'round', 12, line=1.7)
    i.add(i.path('M34 29 H66 C68 42 72 52 70 62 C66 70 62 62 60 54 C56 48 54 60 54 74 C52 86 44 84 44 72 C44 58 42 50 38 56 C32 62 30 54 32 44 Z'), plain(0xff9a1e, 0), 'flat', line=1.3, glow=0.4)
