"""Una nave, dai suoi dati: le stesse misure e gli stessi aspetti del gioco (v2/src/render/shipLooks.ts, shipModel.ts).

`Nave(categoria, livello, padrone, ricca=True)` costruisce il modello ad altissima definizione, tavola per tavola;
con `ricca=False` la versione leggera, che ha le stesse forme con molti meno triangoli."""
import json, math, os, sys
import numpy as np
from forme import *
from vela import simula

QUI = os.path.dirname(os.path.abspath(__file__))
DATI = json.load(open(os.path.join(QUI, 'aspetti.json'), encoding='utf8'))
BOZZA = {}  # vele già simulate in questa sessione

OSCURO, PONTE, ALBERO, FERRAME, CANAPA, CATRAME, DORATO, LUME, PANE = 0x4a2c1a, 0xb8905e, 0x8a5c34, 0x24262b, 0x9a7a4c, 0x2e241b, 0xe8b440, 0xffd56b, 0x4a6470
PIANO, PARAPETTO, PESCAGGIO, PASSO = .64, .27, .75, .17
# lunghezza vera, in metri, di una nave di quel tipo: dà la misura di tavole, cime e bozzelli
VERA = [8, 16, 20, 25, 29, 27, 38, 42, 52, 58]
pt = lambda x, y, z: np.stack(np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float)), -1)

class Nave:
    def __init__(s, categoria='flagship', livello=5, padrone='player', ricca=True, seme=7):
        s.cat, s.liv, s.pad, s.A = categoria, livello, padrone, ricca
        s.c = c = Cantiere(seme); s.rng = np.random.RandomState(seme + livello)
        s.look = L = DATI['aspetti'][livello - 1]; s.col = DATI['colori'][padrone][categoria]
        s.L = 7 + livello * .9; s.B = (s.L * DATI['larghezza'][categoria] + PASSO) / 2
        s.ponte = (L['depth'] - 3) * PASSO; s.U = VERA[livello - 1] / s.L; s.m = 1 / s.U
        s.grande = livello >= 5; s.rail = .14 if livello == 1 else .2 if livello < 4 else PARAPETTO
        s.pieno = .7 if categoria == 'cargo' else .58
        s.poppa, s.prua = L['stern'], L['bow']
        s.sul_bordo = s.ponte < .8
        s.legno, s.tavola, s.filo = [rgb(L['hull'][k]) for k in ('wood', 'plank', 'trim')]
        s.fascia = rgb(L['hull']['band'] or s.col['stripe']); s.riga = rgb(s.col['stripe'])
        s.fondo = rgb(0x6b2c24 if livello >= 8 else 0x5e3620)
        s.KF = ORO if livello >= 7 else LEGNO
        s.bocche = []; s.finestre = []; s.vele = {}; s.funi = []
        s.alberi = s._alberi(); s.passo_tavole = max(.075, .26 * s.m) if livello > 1 else .17
        s.gs = .15 / max(.1, s.passo_tavole)
        s.tutto()

    def _alberi(s):
        M = s.look['masts']
        if s.cat != 'bomb' or len(M) < 3: return M
        a, b = sorted(M, key=lambda m: -m['height'])[:2]
        return [{**b, 'at': .2}, {**a, 'at': .5}]

    # --- forma dello scafo: t va da 0 a poppa a 1 a prua ---
    def insell(s, t): return s.L * .02 * (2 * np.asarray(t, float) - .92) ** 2
    fine_poppa = staticmethod(lambda k: .34 - k * .045)
    inizio_prua = staticmethod(lambda k: .8 + k * .05)
    def piani(s, t):
        t = np.asarray(t, float); n = np.zeros(t.shape, int)
        for k in range(s.poppa): n = np.where((t < s.fine_poppa(k)) & (n == k), k + 1, n)
        for k in range(s.prua): n = np.where((t > s.inizio_prua(k)) & (n == k) & (t > .5), k + 1, n)
        return n
    def ponte_a(s, t): return s.ponte + s.insell(t) + s.piani(t) * PIANO
    def Y(s, t, y): return y + s.insell(t) * smooth(0, s.ponte, y)
    def largo(s, t, y):
        t, y = np.asarray(t, float), np.asarray(y, float); h = (y + PESCAGGIO) / (s.ponte + PESCAGGIO)
        st = s.pieno - .14 * (1 - clamp(h)); u = clamp((t - st) / (1 - st), 0, 1)
        prua = np.where(t > st, np.maximum(0, 1 - u ** 2.1) ** (.58 if s.cat == 'cargo' else .72), 1)
        poppa = mix(.8 - .25 * (1 - clamp(h * 1.6)), 1, smooth(0, .2, t))
        ventre = np.where(h < .6, .42 + .58 * np.sin(clamp(h) / .6 * np.pi * .5).clip(0) ** .7, 1 - (.11 if s.grande else -.03) * smooth(.55, 1.25, h) - np.maximum(0, h - 1.25) * .045)
        return s.B * prua * poppa * ventre
    def slancio(s, t, y): return (np.asarray(y) * .2 + .1) * smooth(.78, 1, t) - (np.maximum(0, y) * .13 + .05) * smooth(.12, 0, t)
    def scafo(s, t, y, lato): return pt(lato * s.largo(t, y), y, (np.asarray(t) - .5) * s.L + s.slancio(t, y))
    def fuori(s, t, y, lato):
        t = np.asarray(t, float); y = np.asarray(y, float)
        lungo = s.scafo(np.minimum(.999, t + .004), y, lato) - s.scafo(np.maximum(0, np.minimum(.995, t) - .004), y, lato)
        su = s.scafo(t, y + .02, lato) - s.scafo(t, y - .02, lato); n = unit(np.cross(lungo, su))
        n = np.where(n[..., :1] * lato < 0, -n, n)
        return n, unit(lungo), unit(su)
    def z(s, t): return (t - .5) * s.L

    def spingi(s, P, l, off):
        """Porta fuori dal fasciame i punti che ci finirebbero dentro."""
        P = np.array(P, float); t = clamp(P[:, 2] / s.L + .5, 0, 1)
        for _ in range(8): t = clamp((P[:, 2] - s.slancio(t, P[:, 1])) / s.L + .5, 0, 1)
        P[:, 0] = l * np.maximum(P[:, 0] * l, s.largo(t, P[:, 1]) + off); return P

    # --- pezzi comuni ---
    def cima(s, a, b, r, cala=0., tinta=None, kind=CORDA, dove='cime', lati=None):
        a, b = np.asarray(a, float), np.asarray(b, float); s.funi.append((a, b, cala, sys._getframe(1).f_lineno))
        n = (max(3, int(np.linalg.norm(b - a) / .25)) if cala else 2) if s.A else (4 if cala > .06 else 2)
        t = lin(0, 1, n)[:, None]; P = a + (b - a) * t; P[:, 1] -= (cala * 4 * t * (1 - t))[:, 0]
        s.c.tubo(P, r if s.A else max(r, .013), rgb(CATRAME) if tinta is None else tinta, kind, lati or (8 if s.A else 3), tappi=False, dove=dove)
    def bozzello(s, p, r, asse=(0, 1, 0)):
        if not s.A: return
        a = unit(V(*asse)); s.c.tornio(p, a, [(r * .25, -r * 1.25), (r * .72, -r * .9), (r * .95, 0), (r * .72, r * .9), (r * .25, r * 1.25)], rgb(0x6b4a2c), LEGNO, 10, schiaccia=.6, dove='bozzelli')
        s.c.tubo([p - a * r * 1.35, p + a * r * 1.35], r * 1.02, rgb(CATRAME), CORDA, 8, schiaccia=.25, dove='bozzelli')
    def rotolo(s, p, r):
        if not s.A: return
        a = lin(0, 5 * 2 * math.pi, 100); q = lin(1, .35, 100)
        s.c.tubo(np.stack([p[0] + np.cos(a) * r * q, p[1] + .012 + .014 * np.sin(a * .2), p[2] + np.sin(a) * r * q], 1), .013, rgb(CANAPA), CORDA, 6, dove='cime')

    # --- tavole ---
    def corsi(s, y0, y1):
        n = max(1, round((y1 - y0) / s.passo_tavole)); return list(zip(lin(y0, y1, n + 1)[:-1], lin(y0, y1, n + 1)[1:]))
    def corso(s, lato, y0, y1, t0, t1, tinta, k, buchi=(), spesso=.011, dove='fasciame', kind=LEGNO):
        """Un corso di fasciame: tavole lunghe sette metri, con le giunzioni sfalsate, interrotte dove si apre un portello."""
        long = 7 * s.m / s.L; a = t0 - ((k * .37) % 1) * long; tagli = []
        while a < t1: tagli.append((max(a, t0), min(a + long, t1))); a += long
        for bt, bw, by0, by1 in buchi:
            if y1 <= by0 + 1e-4 or y0 >= by1 - 1e-4: continue
            tagli = [q for a, b in tagli for q in (((a, min(b, bt - bw)), (max(a, bt + bw), b)) if a < bt + bw and b > bt - bw else ((a, b),)) if q[1] - q[0] > 2e-3]
        ch = min(.006, (y1 - y0) * .1); gap = .0022
        for a, b in tagli:
            if b - a < .004: continue
            ts = lin(a + gap / s.L, b - gap / s.L, max(2, int((b - a) / (.006 if b > .85 else .014)) + 1)); y = np.array([y0 + gap * .6, y0 + gap * .6, y0 + gap * .6 + ch, y1 - gap * .6 - ch, y1 - gap * .6, y1 - gap * .6])
            off = np.array([-.02, spesso - ch, spesso, spesso, spesso - ch, -.02]); T, W = np.meshgrid(ts, y); YY = s.Y(T, W); n, _, _ = s.fuori(np.minimum(T, .985), YY, lato)
            G = s.scafo(T, YY, lato) + n * off[:, None, None]; G[..., 0] = np.maximum(G[..., 0] * lato, 0) * lato
            s.c.loft(G, tinta * s.rng.uniform(.82, 1.12) * (1 + s.rng.uniform(-.04, .04, 3)), kind, s.rng.uniform(0, 60, 2), verso=[n[i].mean(0) + V(0, dy, 0) for i, dy in enumerate((-9, -.4, 0, .4, 9))], dove=dove)

    def fila(s, r): return s.ponte + s.rail + .02 if s.sul_bordo else s.ponte - .42 - r * .54

    def fianchi(s):
        A, c = s.A, s.c; P = s.ponte
        s.nf = 1 if s.sul_bordo else s.look['gunRows']; s.file = min(1, s.nf) if s.cat == 'cargo' else s.nf
        s.cannoni_posti()
        # aperture nel fianco: portelli e finestre
        s.fori = {1: [], -1: []}
        for t, r in s.pezzi_a_bordo:
            if not s.sul_bordo:
                for l in (1, -1): s.fori[l].append((t, .165 / s.L, s.fila(r) - .155, s.fila(r) + .155))
        s.vetri = []
        if s.liv >= 3:
            for k in range(s.poppa):
                for t in np.arange(.06, s.fine_poppa(k) - .03, .62 / s.L):
                    y = P + (k + .5) * PIANO
                    # niente finestre dietro le bigotte delle sartie
                    if any(m['at'] - 1.9 / s.L < t < m['at'] + .16 / s.L and -.3 < y - (P + float(s.piani(m['at'] - .02)) * PIANO + s.rail) < .5 for m in s.alberi): continue
                    s.vetri.append((t, y, .24, .26))
        tagli = {-PESCAGGIO, -.3, .02, .16, P - .1, P}
        if not s.sul_bordo:
            for r in range(s.nf): tagli |= {s.fila(r) - .21, s.fila(r) + .21}
        alt = sorted(y for y in tagli if y <= P)
        def vernice(y):
            if y < .09: return s.fondo
            if not s.sul_bordo:
                for r in range(s.nf):
                    if abs(y - s.fila(r)) < .2: return s.fascia if s.liv >= 7 else s.tavola if r else s.legno
            if y > P - .1 and not s.grande: return s.riga
            return s.legno if s.liv >= 7 and y > .2 else s.tavola
        s.vernice, s.alt = vernice, alt
        passi = [s.fine_poppa(k) for k in range(s.poppa)] + [s.inizio_prua(k) for k in range(s.prua)]
        n1, n2, n3 = (30, 40, 60) if A else (5, 6, 12)
        st = np.r_[lin(0, .2, n1), lin(.2, s.pieno, n2), s.pieno + (1 - s.pieno) * (1 - (1 - lin(0, 1, n3)) ** 1.7), [t + e for t in passi for e in (-.003, .003)]]
        s.st = st = np.unique(np.round(st, 6)); s.passi = passi
        if s.liv >= 3:
            for t, y, w, h in s.vetri:
                for l in (1, -1): s.fori[l].append((t, (w / 2 + .012) / s.L, y - h / 2 - .012, y + h / 2 + .012))
        for l in (1, -1):
            if A:
                s.c.dove = 'fasciame'; k = 0
                for y0, y1 in zip(alt[:-1], alt[1:]):
                    # i bordi dei portelli cadono sul confine tra due tavole
                    q = sorted({y0, y1} | {y for _, _, a, b in s.fori[l] for y in (a, b) if y0 < y < y1})
                    for a, b in zip(q[:-1], q[1:]):
                        for ya, yb in s.corsi(a, b): s.corso(l, ya, yb, 0, 1, vernice((ya + yb) / 2), k, s.fori[l]); k += 1
                # sopra il ponte: castelli e parapetto
                P0 = P
                for q in range(max(s.poppa, s.prua) + 1):
                    for a, b, need in ((q * PIANO, q * PIANO + s.rail, q), (q * PIANO + s.rail, (q + 1) * PIANO, q + 1)):
                        ys = sorted({a, b} | {y - P0 for _, _, u, w in s.fori[l] for y in (u, w) if a < y - P0 < b})
                        for a2, b2 in zip(ys[:-1], ys[1:]):
                            for ya, yb in s.corsi(a2, b2):
                                for t0, t1 in s.tratti(need): s.corso(l, P0 + ya, P0 + yb, t0, t1, s.legno if ya > .28 or s.liv < 5 and ya > .1 else s.tavola, k, s.fori[l]); k += 1
                # il buio dietro le tavole
                T, W = np.meshgrid(st, lin(0, 1, 14)); YY = mix(-PESCAGGIO, s.ponte_a(T) + s.rail - .01, W); n, _, _ = s.fuori(np.minimum(T, .985), YY, l); G = s.scafo(T, YY, l) - n * .022
                G[..., 0] = np.maximum(G[..., 0] * l, 0) * l
            else:
                for y0, y1 in zip(alt[:-1], alt[1:]):
                    v = lin(0, 1, 3 if y1 - y0 > .5 else 2); T, W = np.meshgrid(st, mix(y0, y1, v)); g = np.stack([T * s.L, W], -1) * s.gs
                    c.griglia(s.scafo(T, s.Y(T, W), l), vernice((y0 + y1) / 2), LEGNO, grana=g, verso=(l, 0, 0))
                T, W = np.meshgrid(st, [0, .999]); YY = mix(P + s.insell(T), s.ponte_a(T) + s.rail, W)
                c.griglia(s.scafo(T, YY, l), s.legno, LEGNO, grana=np.stack([T * s.L, YY], -1) * s.gs, verso=(l, 0, 0))
            # dentro il parapetto
            T, W = np.meshgrid(st, [0, 1.]); YY = mix(np.minimum(s.ponte_a(T), np.minimum(s.ponte_a(clamp(T - .03, 0, 1)), s.ponte_a(clamp(T + .03, 0, 1)))) - .04, s.ponte_a(T) + s.rail, W); G = s.scafo(T, YY, l); G[..., 0] = l * np.maximum(0, np.abs(G[..., 0]) - .07)
            c.griglia(G, s.tavola * .9, LEGNO, grana=np.stack([T * s.L, YY], -1) * s.gs, verso=(-l, 0, 0), dove='murata')
            s.capo_di_banda(l)
            # cinte
            cinte = [P - .06] if s.sul_bordo else [P - .03] + [s.fila(r) - .26 for r in range(s.nf)]
            for y in cinte: s.cinta(l, y, 0, 1, .05 if y > P - .1 else .062, .04 if y > P - .1 else .034, s.filo if y > P - .1 else rgb(0x2a1a11), s.KF if y > P - .1 else LEGNO)
            for k in range(1, s.poppa + 1): s.cinta(l, P + k * PIANO, 0, s.fine_poppa(k - 1), .042, .036, s.filo, s.KF)
            for k in range(1, s.prua + 1): s.cinta(l, P + k * PIANO, s.inizio_prua(k - 1), 1, .036, .03, s.filo, s.KF)
        if s.cat == 'ward': s.corazza()

    def tratti(s, need):
        """Dove la nave ha almeno `need` piani."""
        if need == 0: return [(0, 1)]
        return ([(0, s.fine_poppa(need - 1))] if need <= s.poppa else []) + ([(s.inizio_prua(need - 1), 1)] if need <= s.prua else [])

    def cinta(s, l, y, t0, t1, alto, spesso, tinta, kind=LEGNO, dove='cinte'):
        """Una tavola più spessa che corre lungo lo scafo; sui bordi una modanatura."""
        ts = lin(t0, t1, max(8, int((t1 - t0) * (170 if s.A else 26)))) if t1 < 1 else np.r_[lin(t0, max(t0, .8), 60 if s.A else 9)[:-1] if t0 < .8 else [], max(t0, .8) + (1 - max(t0, .8)) * (1 - (1 - lin(0, 1, 60 if s.A else 9)) ** 1.7)]
        prof = [(-.5, -.01), (-.5, .55), (-.32, 1), (.32, 1), (.5, .55), (.5, -.01)] if s.A else [(-.5, 0), (-.4, 1), (.4, 1), (.5, 0)]
        T, K = np.meshgrid(ts, [p[0] for p in prof]); YY = s.Y(T, y) + K * alto; n, _, _ = s.fuori(np.minimum(T, .985), YY, l); G = s.scafo(T, YY, l) + n * (np.array([p[1] for p in prof])[:, None, None] * spesso)
        G[..., 0] = np.maximum(G[..., 0] * l, 0) * l
        nm = n.mean((0, 1)); s.c.loft(G, tinta, kind, s.rng.uniform(0, 30, 2), verso=[nm * V(1, 0, 1) + V(0, (prof[i][0] + prof[i + 1][0]) * 3, 0) for i in range(len(prof) - 1)], tappi=False, dove=dove)

    def capo_di_banda(s, l):
        ts = s.st; b = s.passi
        prof = [(.052, -.05), (.052, -.022), (.066, -.012), (.066, .02), (.05, .034), (-.10, .034), (-.114, .02), (-.114, -.05)] if s.A else [(.05, -.045), (.055, .035), (-.115, .035), (-.115, -.045)]
        ed = [0, *sorted(b), 1]
        for a, e in zip(ed[:-1], ed[1:]):
            q = np.unique(np.r_[a, ts[(ts > a + .004) & (ts < e - .004)], e]); tm = clamp(q, a + 1e-4, e - 1e-4); top = s.ponte + s.insell(q) + s.piani((a + e) / 2) * PIANO + s.rail
            G = np.stack([pt(l * np.maximum(0, s.largo(q, top) + o), top + h, s.z(q) + s.slancio(q, top)) for o, h in prof])
            s.c.loft(G, s.filo, s.KF, s.rng.uniform(0, 30, 2), verso=[V(l * (1 if i < (3 if s.A else 1) else -1 if i > (4 if s.A else 1) else 0), 1 if i in ((2, 3, 4, 5) if s.A else (1,)) else 0, 0) for i in range(len(prof) - 1)], tappi=True, dove='capo')
            if s.A and s.liv > 1:
                # scalmotti dentro la murata, uno al metro
                for t in np.arange(a + .3 / s.L, e - .15 / s.L, 1.15 * s.m / s.L):
                    y = float(s.ponte + s.insell(t) + s.piani(t) * PIANO)
                    if t > .97: continue
                    s.c.cassa((l * (s.largo(t, y + .1) - .088), y + s.rail / 2 - .02, s.z(t) + s.slancio(t, y)), (.04, s.rail - .03, .075), s.tavola * .8, LEGNO, .006, dove='murata')

    def corazza(s):
        """Il vascello da difesa ha il fianco coperto di piastre di ferro, chiodate."""
        n = round(s.L * .9); w = .66; f = rgb(0x6d757d)
        ys = (.30, .56) if s.ponte > 1 else (.40,); hh = .25 if len(ys) > 1 else .36
        for l in (1, -1):
            for r, y0 in enumerate(ys):
                for i in range(n):
                    t = .14 + (i + (r % 2) * .5) / n * .68
                    if any(abs(t - q[0]) < w / 2 / s.L + q[1] and y0 + hh / 2 > q[2] and y0 - hh / 2 < q[3] for q in s.fori[l]): continue
                    ts = lin(t - w / 2 / s.L, t + w / 2 / s.L, 6 if s.A else 2) ; T, K = np.meshgrid(ts, [-.5, -.49, -.46, .46, .49, .5]) if s.A else np.meshgrid(ts, [-.5, -.46, .46, .5])
                    off = [0, .012, .02, .02, .012, 0] if s.A else [.012, .032, .032, .012]; YY = s.Y(T, y0) + K * hh; nn, u, v = s.fuori(T, YY, l)
                    s.c.loft(s.scafo(T, YY, l) + nn * (np.array(off)[:, None, None] + (.012 if s.A else 0)), f * s.rng.uniform(.8, 1.15), FERRO, s.rng.uniform(0, 30, 2), verso=[nn.mean((0, 1)) + V(0, d, 0) for d in ((-9, -.5, 0, .5, 9) if s.A else (-3, 0, 3))], dove='piastre')
                    if s.A:
                        for a in lin(-.45, .45, 6):
                            for b in (-.4, .4):
                                tt = t + a * w / s.L; yy = float(s.Y(tt, y0) + b * hh); N, _, _ = s.fuori(tt, yy, l); s.c.palla(s.scafo(tt, yy, l) + N * .031, .013, f * 1.1, FERRO, 8, dove='piastre')

    def riquadro(s, C, n, u, v, w, h, off, tinta, kind=LISCIO, dove=None):
        C = np.asarray(C, float) + np.asarray(n) * off
        s.c.griglia(np.stack([np.stack([C + u * a * w / 2 + v * b * h / 2 for a in (-1, 1)]) for b in (-1, 1)]), tinta, kind, verso=n, dove=dove, N=np.tile(unit(n), (2, 2, 1)))

    def finestra(s, C, n, u, v, w, h, listelli=(2, 2), bordo=.03, tinta=None, incasso=.03):
        """Vetri veri nel loro telaio: di giorno scuri, di notte accesi."""
        t = s.filo if tinta is None else tinta; C = np.asarray(C, float); n, u, v = unit(n), unit(u), unit(v); M = np.stack([u, v, n], 1)
        if s.A:
            s.riquadro(C, n, u, v, w, h, -incasso, rgb(PANE), VETRO, 'vetri')
            for a in (-1, 1):
                s.c.cassa(C + u * a * (w / 2 + bordo / 2) + n * .006, (bordo, h + bordo * 2, .034 + incasso), t, s.KF, .005, M, dove='telai')
                s.c.cassa(C + v * a * (h / 2 + bordo / 2) + n * .010, (w, bordo, .042 + incasso), t, s.KF, .005, M, dove='telai')
            for i in range(1, listelli[0]): s.c.cassa(C + u * (i / listelli[0] - .5) * w - n * (incasso - .008), (.010, h, .016), t, LEGNO, .002, M, dove='telai')
            for i in range(1, listelli[1]): s.c.cassa(C + v * (i / listelli[1] - .5) * h - n * (incasso - .008), (w, .010, .016), t, LEGNO, .002, M, dove='telai')
        else:
            s.riquadro(C, n, u, v, w + bordo * 2, h + bordo * 2, .02, t, s.KF)
            s.riquadro(C, n, u, v, w, h, .03, rgb(PANE), VETRO)
            s.riquadro(C, n, u, v, .02, h, .037, t); s.riquadro(C, n, u, v, w, .02, .037, t)
        s.riquadro(C, n, u, v, w, h, -incasso + .002 if s.A else .032, rgb(PANE), VETRO, 'luci')

    def cornicione_vetri(s):
        for t, y, w, h in s.vetri:
            for l in (1, -1):
                yy = float(s.Y(t, y)); n, u, v = s.fuori(t, yy, l); s.finestra(s.scafo(t, yy, l), n, u, v, w, h, (2, 2))
        if s.look.get('portholes'):
            for t in np.arange(.4, .8, .8 / s.L):
                for l in (1, -1):
                    y = float(s.Y(t, s.ponte - .15)); n, u, v = s.fuori(t, y, l); C = s.scafo(t, y, l); a = lin(0, 2 * math.pi, 25 if s.A else 9)
                    disco = lambda r, off, tin, k, d=None: s.c.griglia(np.stack([np.tile(C + n * off, (len(a), 1)), C + n * off + np.cos(a)[:, None] * u * r + np.sin(a)[:, None] * v * r]), tin, k, verso=n, N=np.tile(n, (2, len(a), 1)), dove=d)
                    if s.A:
                        s.c.tubo(C + n * .014 + np.cos(a)[:, None] * u * .078 + np.sin(a)[:, None] * v * .078, .02, rgb(DORATO), ORO, 8, dove='telai'); disco(.075, .016, rgb(PANE), VETRO, 'vetri'); disco(.07, .018, rgb(PANE), VETRO, 'luci')
                        for q in range(8): s.c.palla(C + n * .032 + math.cos(q * .785) * u * .078 + math.sin(q * .785) * v * .078, .0055, rgb(DORATO), ORO, 6, dove='telai')
                    else: disco(.1, .02, rgb(DORATO), ORO); disco(.068, .03, rgb(PANE), VETRO); disco(.068, .032, rgb(PANE), VETRO, 'luci')

    # --- ponti ---
    def tavolato(s, a, b, piano, dove='ponti', muro=None):
        f = lambda t, x: s.ponte + piano * PIANO + s.insell(t) + (1 - (x / s.B) ** 2) * .05
        stretto = lambda w, t: w if muro is None else np.where(np.asarray(t) < muro, np.minimum(w, s.largo(muro, s.ponte + piano * PIANO + s.insell(muro)) - .03), w)  # dove il ponte raggiunge la parete non esce dal fianco
        if not s.A:
            q = np.r_[a, s.st[(s.st > a + .004) & (s.st < b - .004)], b]; T, U = np.meshgrid(q, lin(-1, 1, 5)); w = stretto(np.maximum(0, s.largo(T, s.ponte + piano * PIANO + s.insell(T)) - .045), T); X = U * w
            y = f(T, X); s.c.griglia(pt(X, y, s.z(T) + s.slancio(T, y)), rgb(PONTE), LEGNO, grana=np.stack([T * s.L, X], -1) * s.gs, verso=(0, 1, 0)); return
        w = max(.05, .2 * s.m) if s.liv > 1 else .14; n = int(s.B / w) + 1; long = 6 * s.m / s.L; gap = .003
        for i in range(-n, n):
            x0, x1 = i * w + gap, (i + 1) * w - gap; k = a - ((i * .41) % 1) * long; tono = rgb(PONTE) * s.rng.uniform(.8, 1.12)
            while k < b:
                t0, t1 = max(a, k) + gap / s.L, min(b, k + long) - gap / s.L; k += long
                if t1 - t0 < .004: continue
                ts = lin(t0, t1, max(3, int((t1 - t0) / .012))); w2 = stretto(s.largo(ts, s.ponte + piano * PIANO + s.insell(ts)) - .065, ts)
                xa, xb = clamp(x0, -w2, w2), clamp(x1, -w2, w2)
                ok = xb - xa > .004
                if not ok.any(): continue
                i0, i1 = np.argmax(ok), len(ok) - np.argmax(ok[::-1])
                if i1 - i0 < 2: continue
                ts, xa, xb = ts[i0:i1], xa[i0:i1], xb[i0:i1]; ch = .004
                G = [pt(x, f(ts, x) + d, s.z(ts) + s.slancio(ts, s.ponte + piano * PIANO)) for x, d in ((xa, -.02), (xa, -ch), (xa + ch, 0), (xb - ch, 0), (xb, -ch), (xb, -.02))]
                s.c.loft(np.stack(G), tono * s.rng.uniform(.9, 1.08) * (1 + s.rng.uniform(-.03, .03, 3)), LEGNO, s.rng.uniform(0, 60, 2), verso=[V(-9, 0, 0), V(-1, 1, 0), V(0, 1, 0), V(1, 1, 0), V(9, 0, 0)], dove=dove)
        # la stoppa incatramata tra una tavola e l'altra
        ts = np.r_[a, s.st[(s.st > a + 1e-4) & (s.st < b - 1e-4)], b]; T, U = np.meshgrid(ts, lin(-1, 1, 9)); Q = s.ponte + piano * PIANO + s.insell(T); X = U * stretto(np.maximum(0, s.largo(T, Q) - .045), T); s.c.griglia(pt(X, f(T, X) - .009, s.z(T) + s.slancio(T, Q)), rgb(0x1c140e), LISCIO, verso=(0, 1, 0), dove='stoppa')

    def paratia(s, t, k, verso):
        """La parete di un castello: porta, finestre e la balaustra del ponte sopra."""
        lo, hi = float(s.ponte + s.insell(t) + (k - 1) * PIANO), float(s.ponte + s.insell(t) + k * PIANO); Z = float(s.z(t)); n = V(0, 0, verso); u = V(verso, 0, 0); v = V(0, 1, 0); c = s.c
        half = lambda y: float(s.largo(t, y)) - .055; pieno = lambda y: float(s.largo(t, y)) - .010; Ys = lin(lo - .05, hi, 9); larga = pieno(hi) - .025; sopra = lin(-larga, larga, 5); colmo = lambda y, q: y + (np.interp(q, sopra, (1 - (sopra / s.B) ** 2) * .05) + .006) * (y == Ys[-1]); fascia = lambda y, z: pt(lin(-pieno(y), pieno(y), 9), colmo(y, lin(-pieno(y), pieno(y), 9)), z); mid = (lo + hi) / 2; H = half(mid)
        porte = [0.] if H < 1.35 else [-H * .42, H * .42] if s.liv >= 9 else [0.]
        fin = [x for x in ([d * e for d in np.arange(.52, H - .3, .44) for e in (-1, 1)] if len(porte) == 1 else [0., *[e * d for d in (.36, H * .42 + .42, H * .42 + .84) for e in (-1, 1)]]) if abs(x) < H - .2 and all(abs(x - p) > .33 for p in porte)]
        if s.A:
            w = max(.06, .22 * s.m); m = int(H / w) + 1; fori = [(p, .16, lo - .05, mid + .2) for p in porte] + [(x, .115, mid + .04 - .125, mid + .04 + .125) for x in fin]
            for i in range(-m, m):
                x0, x1 = max(i * w, -H) + .002, min((i + 1) * w, H) - .002
                if x1 - x0 < .01: continue
                pezzi = [(lo - .05, hi - .03)]
                for fx, fw, a, b in fori:
                    if x1 > fx - fw and x0 < fx + fw: pezzi = [q for p0, p1 in pezzi for q in ((p0, min(p1, a)), (max(p0, b), p1)) if q[1] - q[0] > .01]
                for a, b in pezzi: c.cassa(((x0 + x1) / 2, (a + b) / 2, Z), (x1 - x0, b - a, .03), s.legno * s.rng.uniform(.85, 1.12), LEGNO, .004, lungo=1, dove='paratie')
            c.griglia(np.stack([fascia(y, Z - verso * .02) for y in Ys]), rgb(0x0d0806), LISCIO, verso=n, dove='buio')
        else: c.griglia(np.stack([fascia(y, Z) for y in Ys]), s.legno, LEGNO, verso=n, grana=np.array([[[y, x] for x in lin(-H, H, 9)] for y in Ys]) * s.gs)
        for p in porte:
            C = V(p, mid - .055, Z)
            if s.A:
                for i in range(4): c.cassa(C + V(-.113 + i * .075, 0, verso * .012), (.072, .47, .02), rgb(0x4a2a18) * s.rng.uniform(.9, 1.2), LEGNO, .004, lungo=1, dove='porte')
                for e in (-1, 1): c.cassa(C + V(e * .175, .01, verso * .02), (.045, .53, .05), s.filo, s.KF, .006, dove='telai')
                c.cassa(C + V(0, .265, verso * .024), (.43, .05, .06), s.filo, s.KF, .008, dove='telai')
                for y in (-.14, .14): c.cassa(C + V(-.03, y, verso * .026), (.23, .026, .008), rgb(FERRAME), FERRO, .002, dove='ferri'); c.palla(C + V(.09, y, verso * .032), .006, rgb(FERRAME), FERRO, 6, dove='ferri')
                a = lin(0, 2 * math.pi, 17); c.tubo(np.stack([C[0] + .09 + np.cos(a) * .018, C[1] - .02 + np.sin(a) * .018, np.full(17, Z + verso * .038)], 1), .004, rgb(FERRAME), FERRO, 6, dove='ferri')
            else: s.riquadro(C + V(0, .015, 0), n, u, v, .4, .54, .015, s.filo, s.KF); s.riquadro(C, n, u, v, .3, .48, .025, rgb(0x3b2113), LEGNO)
        for x in fin: s.finestra(V(x, mid + .04, Z), n, u, v, .21, .23, (2, 2), .03, incasso=.004)
        # cornicione e balaustra
        yb = lambda x: hi + (1 - (x / s.B) ** 2) * .05; xs = lin(-half(hi), half(hi), 21 if s.A else 5)
        def trave(dy, a, sp, z0):
            G = [pt(xs, yb(xs) + dy + b, Z + verso * (z0 + o)) for o, b in ((0, -a / 2), (sp, -a / 2), (sp, a / 2), (0, a / 2), (0, -a / 2))]; c.loft(np.stack(G), s.filo, s.KF, s.rng.uniform(0, 30, 2), dove='balaustre')
        trave(-.035, .07, .05, -.015); trave(s.rail, .04, .055, -.02)
        varco = [] if verso < 0 else [q for q in s.varchi.get(k, [])]
        q = max(4, round(H * 2 / (.105 if s.A else .3)))
        for i in range(1, q):
            x = -H + 2 * H * i / q
            if any(abs(x - g) < .15 for g in varco): continue
            y0 = float(yb(x)) - .005; r = s.rail - .015
            if s.A: c.tornio((x, y0, Z + verso * .006), (0, 1, 0), [(.017, 0), (.017, r * .12), (.009, r * .2), (.02, r * .42), (.0085, r * .72), (.016, r * .86), (.016, r)], s.filo, s.KF, 10, dove='balaustre')
            else: c.tubo([(x, y0, Z + verso * .006), (x, y0 + r, Z + verso * .006)], .02, s.filo, s.KF, 3, tappi=False)

    def scala(s, t, k, x):
        """Una scala da un ponte a quello sopra."""
        lo, hi = float(s.ponte + s.insell(t) + (k - 1) * PIANO + (1 - (x / s.B) ** 2) * .05), float(s.ponte + s.insell(t) + k * PIANO + (1 - (x / s.B) ** 2) * .05); Z = float(s.z(t)); n = 7 if s.A else 4; run = .34; w = .24
        a = V(x, lo, Z + run + .03); b = V(x, hi - .02, Z + .03)
        for e in (-1, 1):
            d = unit(b - a); M = np.stack([V(1, 0, 0), np.cross(d, V(1, 0, 0)), d], 1); s.c.cassa((a + b) / 2 + V(e * w / 2, 0, 0), (.025, .07, np.linalg.norm(b - a)), s.tavola, LEGNO, .004 if s.A else 0, M, lungo=2, dove='scale')
            if s.A: s.cima(a + V(e * (w / 2 + .01), .24, -.03), b + V(e * (w / 2 + .01), .22, .0), .009, .015, rgb(CANAPA)); s.c.tubo([a + V(e * (w / 2 + .01), .02, -.03), a + V(e * (w / 2 + .01), .25, -.03)], .011, s.filo, LEGNO, 8, dove='scale')
        for i in range(1, n): p = a + (b - a) * i / n; s.c.cassa(p, (w - .02, .018, .085), rgb(PONTE), LEGNO, .003 if s.A else 0, dove='scale')

    # --- poppa ---
    def specchio(s):
        A, c = s.A, s.c; tetto = float(s.ponte_a(0) + s.rail); s.tetto = tetto; P = s.ponte; ins = float(s.insell(0))
        gobba = lambda x: .10 * (1 - (x / s.B) ** 2) if s.liv >= 4 else .03 * (1 - (x / s.B) ** 2)
        def dietro(x, y, off=0.): return pt(x, y, s.z(0) + s.slancio(0, y) - gobba(np.asarray(x, float)) - off)
        W = lambda y: s.largo(0, y); s.dietro, s.corona = dietro, .62 if s.liv >= 7 else .2 if s.liv >= 4 else .05
        fin = []
        def vetrata(y, h):
            H = float(W(y)); n = max(1, round((H * 2 - .3) / .46)); fin.extend((( i - (n - 1) / 2) * .46, y, .28, h) for i in range(n))
        for k in range(s.poppa):
            if s.liv >= 2: vetrata(P + ins + (k + .5) * PIANO, .34)
        if s.liv >= 7: vetrata(P - .36, .3)
        s.fin_poppa = fin
        alt = sorted({*s.alt, *lin(P, tetto, max(1, s.poppa) + 1)})
        for y0, y1 in zip(alt[:-1], alt[1:]):
            tin = s.legno if (y0 + y1) / 2 > P else s.vernice((y0 + y1) / 2)
            if not A:
                X, Yy = np.meshgrid(lin(-1, 1, 5), [y0, y1]); X = X * W(Yy); c.griglia(dietro(X, Yy), tin, LEGNO, grana=np.stack([X, Yy], -1) * s.gs, verso=(0, 0, -1), doppia=y0 > P - .01); continue
            q = sorted({y0, y1} | {v for _, fy, _, fh in fin for v in (fy - fh / 2 - .012, fy + fh / 2 + .012) if y0 < v < y1})
            for a, b in zip(q[:-1], q[1:]):
                for ya, yb in s.corsi(a, b):
                    ym = (ya + yb) / 2; H = float(W(ym)); pezzi = [(-H, H)]
                    for fx, fy, fw, fh in fin:
                        if ya < fy + fh / 2 and yb > fy - fh / 2: pezzi = [r for p0, p1 in pezzi for r in ((p0, min(p1, fx - fw / 2 - .012)), (max(p0, fx + fw / 2 + .012), p1)) if r[1] - r[0] > .01]
                    for a2, b2 in pezzi:
                        xs = lin(a2 + .001, b2 - .001, max(2, int((b2 - a2) / .1) + 1)); g = .0014; ch = .005
                        sc = lambda y: np.where((np.abs(a2 + H) < 1e-6) & (xs < 0) | (np.abs(b2 - H) < 1e-6) & (xs > 0), xs + (float(W(y)) - H) * np.sign(xs) * clamp((np.abs(xs) - (H - .25)) / .25), xs); G = [dietro(sc(y), y, o) for y, o in ((ya + g, -.02), (ya + g, .007), (ya + g + ch, .012), (yb - g - ch, .012), (yb - g, .007), (yb - g, -.02))]
                        c.loft(np.stack(G), tin * s.rng.uniform(.84, 1.12), LEGNO, s.rng.uniform(0, 60, 2), verso=[V(0, -9, 0), V(0, -.4, -1), V(0, 0, -1), V(0, .4, -1), V(0, 9, 0)], dove='specchio')
        if A:
            X, Yy = np.meshgrid(lin(-1, 1, 9), lin(-PESCAGGIO, tetto, 24)); c.griglia(dietro(X * W(Yy) * .995, Yy, -.02), rgb(0x0d0806), LISCIO, verso=(0, 0, -1), dove='buio')
            # dentro, verso il ponte più alto, si vede la murata di poppa
            y0 = float(s.ponte_a(0)) - .03; X, Yy = np.meshgrid(lin(-1, 1, 9), [y0, tetto]); c.griglia(dietro(X * W(Yy) * .97, Yy, -.045), s.tavola, LEGNO, verso=(0, 0, 1), dove='murata')
        # lo specchio è curvo e il ponte finisce dritto: la mezzaluna fra i due si chiude con una tavola. Nella barca aperta sta in cima
        y0 = tetto - .012 if s.liv == 1 else float(s.ponte_a(0)); X, K = np.meshgrid(lin(-1, 1, 9), [0, 1]); Yy = y0 + (0 if s.liv == 1 else (1 - X * X) * .05); X = X * (W(y0) - .02); G = dietro(X, Yy); G[0, :, 2] = s.z(0) + s.slancio(0, y0) + .06
        c.griglia(G, s.filo if s.liv == 1 else rgb(PONTE), LEGNO, verso=(0, 1, 0), grana=np.stack([X, K * .15], -1) * s.gs, dove='ponti')
        ys = lin(-PESCAGGIO, tetto + .02, 40 if A else 8)
        for l in (1, -1): c.tubo(dietro(l * (W(ys) - .012), ys, -.004), .034 if A else .04, s.filo * .9 if s.liv >= 4 else s.tavola, LEGNO, 8 if A else 4, dove='specchio')
        # il coronamento, intagliato e dorato
        H = float(W(tetto)); xs = lin(-1, 1, 41 if A else 9); arco = lambda x: tetto + .05 + s.corona * np.maximum(0, 1 - x * x) ** .8
        X, K = np.meshgrid(xs, lin(0, 1, 4 if A else 2)); Yy = mix(tetto - .02, arco(X), K)
        for off, vs in ((.012, -1), (-.03, 1)): c.griglia(dietro(X * H, Yy, off), s.fascia if s.liv >= 7 else s.filo, LEGNO, verso=(0, 0, vs), dove='specchio', grana=np.stack([X * H, Yy], -1) * s.gs)
        q = dietro(xs * H, arco(xs), -.009); c.tubo(q, .042 if A else .05, s.filo, s.KF, 10 if A else 5, dove='intagli')
        n, u, v = V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0)
        for fx, fy, fw, fh in fin: s.finestra(dietro(fx, fy), n + V(-fx * .2 / s.B ** 2 if s.liv >= 4 else 0, -.13, 0), u, v - V(0, 0, .13), fw, fh, (3, 4), .035, incasso=.012)
        for k in range(s.poppa + 1):
            y = P + ins + k * PIANO; H = float(W(y)); xs2 = lin(-1.02, 1.02, 21 if A else 5)
            prof = [(-.045, 0), (-.045, .03), (-.015, .06), (.02, .06), (.045, .035), (.045, 0)] if A else [(-.045, 0), (0, .06), (.045, 0)]
            c.loft(np.stack([dietro(xs2 * H, y + a, o) for a, o in prof]), s.filo, s.KF, (k, 0), verso=[V(0, (prof[i][0] + prof[i + 1][0]) * 9, -.2 - .5 * (i in (1, 2, 3))) for i in range(len(prof) - 1)], tappi=True, dove='cinte')
        if A and s.liv >= 4: s.intagli_poppa(dietro, W, arco, P + ins)
        # timone, con i ferri
        y1 = float(P - .05) if s.poppa else P + .55; z0 = s.z(0)
        prof = [(y, z0 + float(s.slancio(0, y)) - .1 if y > 0 else z0 - .13) for y in lin(-PESCAGGIO, min(y1, .9), 8)]
        G = [np.array([(sx * .035, y, zz - (0 if a else mix(.42, .2, clamp((y + .75) / 1.6)))) for y, zz in prof]) for sx, a in ((-1, 1), (-1, 0), (1, 0), (1, 1), (-1, 1))]
        c.loft(np.stack(G), s.fondo * .9, LEGNO, (3, 3), tappi=True, dove='timone')
        for y in (-.4, .1, .5):
            if y < y1 - .1: c.cassa((0, y, z0 - .16), (.084, .045, .3), rgb(FERRAME), FERRO, .004 if A else 0, dove='ferri')
        if not s.poppa: c.tubo([(0, y1, prof[-1][1] - .06), (0, y1 + .03, prof[-1][1] + .5), (0, y1 - .0, prof[-1][1] + 1.1)], .025, rgb(0xa87a4a), LEGNO, 8 if A else 4, dove='timone')
        s.fanali()
        if s.look.get('galleries'): s.gallerie()

    def intagli_poppa(s, dietro, W, arco, base):
        """Mensole tra le finestre, volute sul coronamento e uno scudo al centro."""
        c = s.c; G = s.filo
        for fx in sorted({round(f[0] + e * .23, 3) for f in s.fin_poppa for e in (-1, 1)}):
            for k in range(s.poppa):
                y = base + (k + .5) * PIANO
                if abs(fx) > float(W(y)) - .03: continue
                p = dietro(fx, y); c.tornio(p + V(0, -.2, -.022), (0, 1, 0), [(.012, 0), (.03, .02), (.034, .06), (.02, .1), (.024, .2), (.02, .29), (.034, .34), (.036, .38), (.016, .4)], G, s.KF, 12, dove='intagli')
        if s.corona < .5:
            return
        ctr = dietro(0, s.tetto + s.corona * .5, .03); R = s.corona * .30
        a = lin(0, 2 * math.pi, 49); c.tubo(np.stack([ctr[0] + np.cos(a) * R * .8, ctr[1] + np.sin(a) * R, np.full(49, ctr[2])], 1), .022, G, ORO, 10, dove='intagli')
        c.palla(ctr + V(0, 0, .01), (R * .74, R * .92, .03), s.riga, LEGNO, 24, dove='intagli')
        # un sole inciso nello scudo
        for i in range(16): q = i / 16 * 2 * math.pi; d = V(math.cos(q), math.sin(q), 0); r1 = R * (.66 if i % 2 else .5); c.tubo([ctr + d * R * .2 + V(0, 0, -.022), ctr + d * r1 + V(0, 0, -.018)], [.016, .002], G, ORO, 6, dove='intagli')
        c.palla(ctr + V(0, 0, -.018), (R * .24, R * .24, .025), G, ORO, 16, dove='intagli')
        for e in (-1, 1):
            # volute d'acanto che scendono dallo scudo verso gli angoli
            for j, (r0, x0) in enumerate(((.17, .36), (.13, .56), (.09, .72))):
                r0 *= s.corona / .62; H = float(W(s.tetto)); cx = x0 * H; cy = float(arco(x0)) - .1 - r0 * .9; an = lin(0, 2.6 * math.pi, 60); rr = r0 * (1 - .8 * an / an[-1])
                P = np.stack([e * (cx - np.cos(an) * rr), cy + np.sin(an) * rr, np.zeros(60)], 1); P[:, 2] = dietro(P[:, 0], P[:, 1], .026)[:, 2]; c.tubo(P, .017 * (1.2 - an / an[-1] * .5), G, ORO, 8, dove='intagli')
                for q in range(5): i = 6 + q * 8; d = unit(P[i] - V(e * cx, cy, P[i][2])); c.tubo([P[i], P[i] + d * r0 * .3 + V(0, .02, 0), P[i] + d * r0 * .42 + V(e * .02, .055, 0)], [.018, .015, .003], G, ORO, 6, dove='intagli')

    def fanali(s):
        n = s.look['lanterns']; c = s.c; g = 1. if s.liv >= 6 else .72; G = s.filo
        for i in range(n):
            x = (i - (n - 1) / 2) * s.B * .62; alto = s.tetto + s.corona + (.42 if i == (n - 1) / 2 else .22); p0 = s.dietro(x, s.tetto - .1, .02); z = float(p0[2]) - .13
            c.tubo([p0, (x, alto - .2 * g, z + .03), (x, alto, z)], .022 if s.A else .03, rgb(FERRAME), FERRO, 10 if s.A else 4, dove='ferri')
            if s.A:
                # sei vetri a tronco di piramide, montanti dorati, cupola con il camino
                for k in range(6):
                    a0, a1 = k / 6 * 2 * math.pi, (k + 1) / 6 * 2 * math.pi; b = lambda a, r, y: V(x + math.cos(a) * r * g, alto + y * g, z + math.sin(a) * r * g); Q = np.stack([np.stack([b(a0, .1, .05), b(a1, .1, .05)]), np.stack([b(a0, .135, .27), b(a1, .135, .27)])]); m = V(math.cos((a0 + a1) / 2), 0, math.sin((a0 + a1) / 2))
                    c.griglia(Q, rgb(LUME), VETRO, verso=m, dove='fanali', N=np.tile(m, (2, 2, 1))); c.griglia(Q + m * .002, rgb(LUME), VETRO, verso=m, dove='accesi' if s.A else 'luci', N=np.tile(m, (2, 2, 1)))
                    c.tubo([b(a0, .102, .04), b(a0, .138, .28)], .009, G, ORO, 6, dove='intagli')
                c.tornio((x, alto, z), (0, 1, 0), np.array([(.02, -.05), (.05, -.03), (.115, .02), (.12, .045), (.1, .055)]) * g, G, ORO, 24, dove='intagli')
                c.tornio((x, alto, z), (0, 1, 0), np.array([(.15, .27), (.158, .285), (.15, .3), (.12, .34), (.07, .385), (.045, .4), (.045, .43), (.058, .44), (.03, .47), (.012, .5), (.02, .52), (.002, .55)]) * g, G, ORO, 24, dove='intagli')
            else:
                y = V(0, 1, 0); c.tornio((x, alto, z), y, [(.09 * g, 0), (.13 * g, .05 * g)], G, ORO, 6)
                for d, r in ((None, .11), ('luci', .113)): c.tubo([(x, alto + .06 * g, z), (x, alto + .27 * g, z)], [r * g, (r + .03) * g], rgb(LUME), VETRO, 6, tappi=False, dove=d)
                c.tornio((x, alto + .28 * g, z), y, [(.155 * g, 0), (.07 * g, .1 * g), (.01, .2 * g)], G, ORO, 6)

    def gallerie(s):
        """Le torrette vetrate ai lati della poppa."""
        c = s.c; N = min(3, s.poppa); n = 10; G = s.filo
        for l in (1, -1):
            base = V(l * (float(s.largo(.05, s.ponte)) + .02), s.ponte - .5, -s.L * .45); tall = N * PIANO; q = 24 if s.A else 8
            c.tornio(base, (0, 1, 0), [(.02, -.25), (.07, -.18), (.09, -.12), (.24, .15), (.33, .4)], s.legno, LEGNO, q, dove='gallerie')
            c.tubo([base + V(0, .4, 0), base + V(0, tall + .4, 0)], .32, s.legno, LEGNO, q, tappi=False, dove='gallerie')
            c.tornio(base + V(0, tall + .38, 0), (0, 1, 0), [(.37, 0), (.38, .03), (.33, .08), (.22, .22), (.17, .27), (.18, .3), (.07, .4), (.03, .47), (.045, .5), (.004, .55)], G, s.KF, q, dove='gallerie')
            for k in range(N + 1):
                y = .4 + k * PIANO - .02; c.tornio(base + V(0, y, 0), (0, 1, 0), [(.33, -.05), (.37, -.025), (.375, .015), (.34, .045)] if s.A else [(.33, -.05), (.375, 0), (.33, .05)], G, s.KF, q, dove='gallerie')
            for k in range(N):
                y = .4 + (k + .5) * PIANO
                for a in (-1.15, -.38, .38, 1.15) if s.A else (-.9, 0, .9):
                    nn = V(math.cos(a) * l, 0, math.sin(a)); s.finestra(base + V(0, y, 0) + nn * .325, nn, np.cross(V(0, 1, 0), nn), V(0, 1, 0), .17, .34, (2, 4), .022, incasso=.002)
                    if s.A: b = a + .383; m = V(math.cos(b) * l, 0, math.sin(b)); c.tornio(base + m * .33 + V(0, y - .25, 0), (0, 1, 0), [(.012, 0), (.022, .03), (.013, .1), (.015, .38), (.024, .46), (.012, .5)], G, s.KF, 10, dove='intagli')

    # --- cannoni ---
    def cannoni_posti(s):
        mort = 1 + s.liv // 4 if s.cat == 'bomb' else 0; most = DATI['bordate'][s.liv - 1]; most = math.ceil(most / 2) if s.cat == 'cargo' else most
        s.mortai = mort; tot = most - mort; a, run = (.15, .66) if s.liv >= 7 else (.2, .56); s.pezzi_a_bordo = []
        for r in range(s.file):
            g = (tot + r) // s.file; s.pezzi_a_bordo += [(a + run * (i + .5 + (r % 2) * .35) / g, r) for i in range(g)]

    def canna(s, da, dir, lung, r, dove='cannoni'):
        """Una canna di ferro: culatta, astragali, tromba e anima scura."""
        d = unit(dir); c = s.c; F = rgb(FERRAME)
        prof = [(.0, -.06), (.28, -.055), (.42, -.03), (.30, -.012), (.62, 0), (1.12, .012), (1.12, .035), (1, .045), (.97, .22), (1.04, .23), (1.04, .25), (.92, .26), (.84, .46), (.92, .47), (.92, .49), (.8, .5), (.68, .86), (.76, .87), (.76, .885), (.70, .9), (.92, .965), (.96, .985), (.90, 1), (.50, 1.0), (.46, .97), (.46, .8)] if s.A else [(1.1, 0), (.9, .25), (.68, .84), (.94, .97), (.9, 1), (.5, 1)]
        P = np.array(prof) * [r, lung]
        if s.A: c.tornio(da, d, P, F, FERRO, 28, dove=dove)
        else: c.tornio(da, d, P, F, FERRO, 7, tappi=False, dove=dove); s.riquadro(np.asarray(da) + d * lung * 1.001, d, unit(np.cross(d, V(0, 1, 0))), V(0, 1, 0), r * .75, r * .75, 0, rgb(0x050505))
        if s.A: s.c.griglia(np.stack([np.tile(np.asarray(da) + d * lung * .82, (13, 1)), np.asarray(da) + d * lung * .82 + r * .46 * (np.cos(lin(0, 6.2832, 13))[:, None] * unit(np.cross(d, V(0, 1, 0))) + np.sin(lin(0, 6.2832, 13))[:, None] * V(0, 1, 0))]), rgb(0x030303), LISCIO, verso=d, dove='buio')

    def cannoni(s):
        c = s.c
        for t, r in s.pezzi_a_bordo:
            for l in (1, -1):
                y = float(s.Y(t, s.fila(r))) if not s.sul_bordo else float(s.ponte_a(t)) + s.rail + .02
                if s.sul_bordo:
                    # sulle barche: petriere girevoli su una forcella piantata nel capo di banda
                    n, _, _ = s.fuori(t, s.ponte, l); n = unit(n * V(1, 0, 1)); Pq = s.scafo(t, y, l) - V(l * .03, 0, 0); top = Pq + V(0, .1, 0)
                    c.tubo([Pq + V(0, -.02, 0), top - V(0, .04, 0)], .016, rgb(FERRAME), FERRO, 8 if s.A else 4, dove='ferri')
                    for e in (-1, 1): c.tubo([top - V(0, .04, 0), top + V(0, -.02, e * .05), top + V(0, .02, e * .05)], .009, rgb(FERRAME), FERRO, 6 if s.A else 3, tappi=False, dove='ferri')
                    d = unit(n + V(0, .04, 0)); s.canna(top - d * .13 + V(0, .012, 0), d, .42, .042); tip = top + d * .29
                    if s.A: c.tubo([top - d * .14, top - d * .34 + V(0, .03, 0)], [.012, .009], rgb(0x6b4a2c), LEGNO, 8, dove='ferri')
                else:
                    n, u, v = s.fuori(t, y, l); C = s.scafo(t, y, l); d = unit(n * V(1, 0, 1) + V(0, .03, 0)); M = np.stack([u, v, n], 1); W = .33; Hh = .31
                    if s.A:
                        for e in (-1, 1):
                            c.cassa(C + u * e * (W / 2 + .014) - n * .035, (.03, Hh + .055, .13), s.filo, LEGNO, .004, M, dove='telai'); c.cassa(C + v * e * (Hh / 2 + .014) - n * .035, (W, .03, .13), s.filo, LEGNO, .004, M, dove='telai')
                        s.riquadro(C, n, u, v, W, Hh, -.10, rgb(0x070403), LISCIO, 'buio')
                    else: s.riquadro(C, n, u, v, .42, .4, .012, s.filo); s.riquadro(C, n, u, v, .33, .31, .022, rgb(0x120b07))
                    # il portello aperto, con cerniere e la cima che lo tiene
                    h = C + v * (Hh / 2 + .03) + n * .03; dv = unit(V(n[0], .42, n[2])); w2 = np.cross(dv, u); w2 = w2 if w2[1] > 0 else -w2; M2 = np.stack([u, w2, dv], 1)
                    c.cassa(h + dv * .14, (W, .028, .27), s.riga, LEGNO, .004 if s.A else 0, M2, lungo=0, dove='portelli')
                    if s.A:
                        for e in (-.1, .1): c.cassa(h + dv * .12 + u * e + w2 * .017, (.022, .006, .24), rgb(FERRAME), FERRO, .001, M2, dove='ferri')
                        for e in (-.1, .1): s.cima(h + dv * .25 + u * e, C + v * (Hh / 2 + .2) + n * .012 + u * e * .6, .005)
                    s.canna(C - d * .16, d, .62, .078); tip = C + d * .46
                s.bocche.append(dict(side=l, x=tip[0], y=tip[1], z=tip[2]))

    # --- prua ---
    def ruota(s):
        c, A = s.c, s.A; naso = s.ponte + float(s.insell(1)); big = s.grande; st = lambda y: V(0, y, s.L / 2 + float(s.slancio(1, y)))
        ys = lin(-PESCAGGIO, naso + s.rail * .6, 24 if A else 7); av = np.array([(.05 + .34 * float(smooth(.1, naso, y)) ** 2) if big else .03 for y in ys]) + .06
        G = [np.array([st(y) + V(sx * w, 0, a if f else -.10) for y, a in zip(ys, av)]) for sx, w, f in ((-1, .055, 0), (-1, .035, 1), (1, .035, 1), (1, .055, 0), (-1, .055, 0))]; c.loft(np.stack(G), s.tavola * .85, LEGNO, (2, 2), tappi=True, dove='prua')
        # la chiglia
        c.cassa((0, -PESCAGGIO - .03, -.05), (.1, .1, s.L + .05), s.fondo * .8, LEGNO, .006 if A else 0, dove='prua')
        sprit = s.L * (.06 if s.liv == 1 else .22); s.calcio = V(0, naso + .08, s.L / 2 - .5); s.punta = V(0, naso + .12 + sprit * .42, s.L / 2 + sprit); s.su_bompresso = lambda t: mix(s.calcio, s.punta, t); g = 1.15 if big else .85
        r = mix(.095, .042, lin(0, 1, 9)) * g; s.r_bompresso = lambda t: mix(.095, .042, t) * g
        c.tubo([s.su_bompresso(t) for t in lin(0, 1, 9)], r, rgb(ALBERO), LEGNO, 16 if A else 6, dove='alberi')
        if A and s.liv > 1:
            for t in (.3, .42, .62, .8): s.legatura(s.su_bompresso(t), unit(s.punta - s.calcio), s.r_bompresso(t), 5)
            # trinca del bompresso e briglie
            s.legatura(s.su_bompresso(.42), unit(s.punta - s.calcio), s.r_bompresso(.42) * 1.05, 9); s.cima(s.su_bompresso(.54 if s.look.get('spritsail') else .93) - V(0, .05, 0), st(.25) + V(0, 0, .1), .014)
            if s.liv > 3: s.cima(s.su_bompresso(.48 if s.look.get('spritsail') else .7) - V(0, .05, 0), st(.4) + V(0, 0, .12), .012)
        elif s.liv > 1: s.cima(s.su_bompresso(.54 if s.look.get('spritsail') else .93), st(.25) + V(0, 0, .1), .014)
        if big:
            # le serpe: due corsi di tavole curve che reggono la polena
            for l in (1, -1):
                for dy, zz in ((-.25, 0), (-.48, -.06)) if A else ((-.25, 0),):
                    a = s.scafo(.94, naso + dy, l); b = V(l * .17, naso + dy * .55, s.L / 2 + .36 + zz); e = V(l * .03, naso + dy * .3, s.L / 2 + .68 + zz); t = lin(0, 1, 25 if A else 6)[:, None]; c.tubo(s.spingi((1 - t) ** 2 * a + 2 * t * (1 - t) * (b * 2 - (a + e) / 2) + t ** 2 * e, l, .02), (.034 if A else .04) * np.sqrt(np.clip(t[:, 0] * 5 + .04, 0, 1)), s.filo, s.KF, 8 if A else 4, dove='prua', schiaccia=.7)
        if big and A and not s.look.get('figurehead'):
            # al posto della polena un ricciolo intagliato
            p = V(0, ys[-1] + .02, s.L / 2 + float(s.slancio(1, ys[-1])) + av[-1] - .10); an = lin(-.4, 3.4 * math.pi, 70); rr = .11 * (1 - .82 * (an + .4) / (an[-1] + .4)); c.tubo(np.stack([0 * an, p[1] + np.sin(an) * rr, p[2] + np.cos(an) * rr], 1), .045 * (1.1 - .5 * (an + .4) / (an[-1] + .4)), s.filo, s.KF, 12, dove='prua')
        if s.look.get('figurehead'): s.polena(V(0, naso - .16, s.L / 2 + .60))
        if s.liv >= 3: s.ancore(naso)

    def polena(s, p):
        """Una figura alata dorata. Nel modello ricco il corpo viene da polena.py, qui le forme semplici."""
        c = s.c; s.posto_polena = p
        if s.A: return
        c.tubo([p + V(0, -.1, -.1), p + V(0, .14, .02), p + V(0, .3, .1), p + V(0, .42, .16)], [.05, .12, .13, .06], rgb(DORATO), ORO, 7); c.palla(p + V(0, .53, .21), (.075, .095, .08), rgb(0xf6cf6a), ORO, 7)
        for l in (1, -1):
            U, K = np.meshgrid(lin(0, 1, 4), [0, 1.]); c.griglia(np.stack([l * (.09 + U * .2), p[1] + .36 + U * .2 - K * (.3 - U * .12), p[2] + .04 - U * .5], -1), rgb(DORATO), ORO, verso=(l, 0, 0), doppia=True)

    def ancore(s, naso):
        c = s.c; g = .5 + .05 * s.liv
        for l in (1, -1):
            t = .87; y = float(s.ponte_a(t)); C = s.scafo(t, y - .02, l); tip = C + V(l * .3, .06, .06); c.tubo([C - V(l * .15, 0, .03), tip], .045 * g + .01, s.tavola, LEGNO, 4, giro=math.pi / 4, dove='prua')
            A0 = tip + V(l * .02, -.06, 0); F = rgb(0x1f2023); a1 = A0 + V(-l * .015, -.8 * g, -.05); n = 8 if s.A else 4
            c.tubo([A0, a1], [.02 * g, .032 * g], F, FERRO, n, dove='ancore'); q = lin(-1.05, 1.05, 13 if s.A else 5); arc = np.stack([np.full(len(q), a1[0]), a1[1] + .36 * g * (1 - np.cos(q)), a1[2] + .36 * g * np.sin(q)], 1); c.tubo(arc, .034 * g * (1.15 - .55 * np.abs(q) / 1.05), F, FERRO, n, dove='ancore')
            for e in (0, -1): dd = unit(arc[e] - V(a1[0], a1[1] + .36 * g, a1[2])); c.cassa(arc[e] - dd * .02, (.11 * g, .015, .13 * g), F, FERRO, .002 if s.A else 0, np.stack([V(1, 0, 0), dd, np.cross(V(1, 0, 0), dd)], 1), dove='ancore')
            # il ceppo di legno, di traverso alle marre
            c.tubo([A0 + V(-.36 * g, -.05, 0), A0 + V(0, -.05, 0), A0 + V(.36 * g, -.05, 0)], [.022 * g, .042 * g, .022 * g], rgb(0x5a3a22), LEGNO, 4, giro=math.pi / 4, dove='ancore') if False else c.tubo([A0 + V(0, -.05, -.36 * g), A0 + V(0, -.05, 0), A0 + V(0, -.05, .36 * g)], [.022 * g, .042 * g, .022 * g], rgb(0x5a3a22), LEGNO, 4, giro=math.pi / 4, dove='ancore')
            if s.A:
                a = lin(0, 6.2832, 21); c.tubo(np.stack([np.full(21, A0[0]), A0[1] + .03 + np.cos(a) * .035 * g, A0[2] + np.sin(a) * .035 * g], 1), .008 * g, F, FERRO, 6, dove='ancore')
                s.cima(A0 + V(0, .06, 0), tip, .012); b = s.scafo(.93, s.ponte - .12, l); q = lin(0, 1, 24)[:, None]; g0 = A0 + V(0, .03, 0); K = g0 + (b - g0) * q; K[:, 1] -= (1.0 * q * (1 - q))[:, 0]; c.tubo(s.spingi(K, l, .035 - .05 * (0)), .024 * g, rgb(CANAPA), CORDA, 8, dove='cime')

    def legatura(s, p, asse, r, giri):
        if not s.A: return
        w = .011; a = unit(asse); s.c.tubo([np.asarray(p) + a * w * (i - giri / 2) for i in lin(0, giri, giri * 6 + 1)], r + .006 + .005 * np.abs(np.sin(lin(0, giri, giri * 6 + 1) * math.pi)), rgb(CANAPA) * .7, CORDA, 16, tappi=False, dove='legature')
    def cerchio(s, p, asse, r):
        if s.A: s.c.tornio(p, asse, [(r, -.018), (r + .007, -.016), (r + .007, .016), (r, .018)], rgb(FERRAME), FERRO, 18, tappi=False, dove='ferri')

    # --- sul ponte ---
    def coperta(s):
        c, A = s.c, s.A; base = lambda t: V(0, float(s.ponte + s.insell(t)) + .05, float(s.z(t))); ch = .006 if A else 0
        if s.liv == 1: return s.barca()
        s.varchi = {}
        if s.liv >= 3:
            at = base(.4 if s.cat == 'bomb' else .6); w, h = .86, 1.02
            if s.cat == 'cargo': at = base(.33 if s.poppa < 1 else .36); w, h = .7, .4
            for e in (-1, 1): c.cassa(at + V(e * w / 2, .04, 0), (.07, .12, h + .07), rgb(OSCURO) * 1.6, LEGNO, ch, dove='boccaporti'); c.cassa(at + V(0, .04, e * h / 2), (w, .12, .07), rgb(OSCURO) * 1.6, LEGNO, ch, dove='boccaporti')
            s.riquadro(at, V(0, 1, 0), V(1, 0, 0), V(0, 0, -1), w, h, .008, rgb(0x0a0604), LISCIO, 'buio' if A else None); g = .085 if A else .17
            for x in np.arange(-w / 2 + g / 2 + .03, w / 2 - .03, g): c.cassa(at + V(x, .062, 0), (.034, .045, h - .06), rgb(0x9a6a40), LEGNO, .003 if A else 0, dove='boccaporti')
            for z in np.arange(-h / 2 + g / 2 + .03, h / 2 - .03, g): c.cassa(at + V(0, .070, z), (w - .06, .036, .034), rgb(0x9a6a40), LEGNO, .003 if A else 0, dove='boccaporti')
            s.argano(base(s.fine_poppa(0) + .07 if s.poppa else .4))
        if s.liv >= 5: s.campana_e_ruota(base)
        if s.look.get('boat') and s.cat not in ('cargo', 'bomb'): s.lancia(base(.7) + V(0, .0, 0))
        if s.cat == 'cargo': s.carico(base)
        for i in range(s.mortai): s.mortaio(base(.76 - i * .13))
        if A:
            for i in range(3 + s.liv // 3):
                t = s.rng.uniform(.38, .74); l = 1 if i % 2 else -1; s.rotolo(V(l * (float(s.largo(t, s.ponte)) - .24), float(s.ponte + s.insell(t)) + .02, float(s.z(t))), .1)
        # scale tra i ponti
        for k in range(1, s.poppa + 1):
            t = s.fine_poppa(k - 1); H = float(s.largo(t, s.ponte + (k - .5) * PIANO)) - .055
            room = (s.fine_poppa(k - 2) - t) * s.L if k > 1 else 9
            if room > .5: s.varchi[k] = [H - .22, -(H - .22)] if H > .9 else [H - .2]; [s.scala(t, k, x) for x in s.varchi[k]]
            else: s.varchi[k] = [H - .22]; s.scala(t, k, H - .22)

    def argano(s, p):
        c, n = s.c, 24 if s.A else 7
        c.tornio(p, (0, 1, 0), [(.2, 0), (.2, .03), (.15, .05), (.11, .08), (.1, .22), (.13, .25), (.19, .27), (.2, .29), (.2, .36), (.18, .38), (.02, .385)] if s.A else [(.19, 0), (.11, .08), (.11, .24), (.19, .28), (.19, .37), (.02, .38)], rgb(ALBERO), LEGNO, n, dove='argano')
        for i in range(6 if s.A else 0): a = i / 6 * 2 * math.pi; q = V(math.cos(a), 0, math.sin(a)); c.cassa(p + q * .125 + V(0, .15, 0), (.035, .16, .05), rgb(ALBERO) * .8, LEGNO, .006, np.stack([q, V(0, 1, 0), np.cross(q, V(0, 1, 0))], 1), dove='argano')
        for a in (.3, 1.35, 2.4): q = V(math.cos(a) * .42, .325, math.sin(a) * .42); c.tubo([p + q, p + q * V(-1, 1, -1)], .016, rgb(0xa87a4a), LEGNO, 8 if s.A else 3, dove='argano')

    def campana_e_ruota(s, base):
        c = s.c; A = s.A; k = 1 if s.poppa else 0; t = s.fine_poppa(0) - .06 if s.poppa > 1 else s.fine_poppa(0) * .6
        t2 = s.fine_poppa(1) if s.poppa > 1 else 0; t = s.fine_poppa(0) - (s.fine_poppa(0) - t2) * .42 if s.poppa > 1 else t
        p = V(0, float(s.ponte + s.insell(t)) + PIANO * k + .05, float(s.z(t))); r = .2; G = rgb(0x9a6636); n = 25 if A else 9; C = p + V(0, .27, 0)
        if (s.fine_poppa(0) - t2) * s.L > .45:
            for z in (-.05, .06): c.cassa(p + V(0, .14, z), (.07, .28, .03), s.tavola, LEGNO, .005 if A else 0, dove='ruota')
            a = lin(0, 6.2832, n)
            for q, w in ((r, .016), (r * .52, .012)) if A else ((r, .016),): c.tubo(np.stack([C[0] + np.cos(a) * q, C[1] + np.sin(a) * q, np.full(n, C[2] + .1)], 1), w, G, LEGNO, 8 if A else 3, tappi=False, dove='ruota')
            for i in range(8): q = i / 8 * 6.2832; d = V(math.cos(q), math.sin(q), 0); o = C + V(0, 0, .1); (c.tornio(o, d, [(.012, 0), (.008, .06), (.013, .1), (.008, r), (.013, r + .03), (.015, r + .06), (.005, r + .085)], G, LEGNO, 8, dove='ruota') if A else c.tubo([o, o + d * (r + .08)], .011, G, LEGNO, 3, tappi=False, dove='ruota'))
            c.tubo([C + V(0, 0, -.08), C + V(0, 0, .13)], .035, G, LEGNO, 12 if A else 5, dove='ruota')
        # la campana, sul bordo del castello di prua
        if s.prua:
            t = s.inizio_prua(0) + .008; p = V(0, float(s.ponte + s.insell(t)) + PIANO + .05, float(s.z(t)))
            for e in (-1, 1): c.tubo([p + V(e * .11, 0, 0), p + V(e * .11, .38, 0)], .014, s.filo, s.KF, 8 if A else 3, dove='campana')
            c.tubo([p + V(-.15, .38, 0), p + V(0, .42, 0), p + V(.15, .38, 0)], .018, s.filo, s.KF, 8 if A else 4, dove='campana')
            c.tornio(p + V(0, .2, 0), (0, 1, 0), [(.075, 0), (.078, .01), (.055, .05), (.045, .11), (.03, .135), (.008, .14), (.008, .2)], rgb(0xb08a3c), ORO, 24 if A else 7, dove='campana')

    def lancia(s, at):
        """La lancia sulle sue selle: ordinate, banchi e remi."""
        c, A = s.c, s.A; at = at + V(0, .13, 0); L = 1.9; f = lambda t: .34 * np.sqrt(np.maximum(0, 1 - np.abs(2 * t - 1) ** (3.4)))
        for z in (-.5, .5): c.cassa(at + V(0, -.08, z), (.62, .14, .09), rgb(OSCURO) * 1.5, LEGNO, .006 if A else 0, dove='lancia')
        yv = lambda t, v: at[1] - .04 + v * .32 + .06 * (2 * t - 1) ** 2 * v; xv = lambda t, v: f(t) * (.12 + .88 * v ** .55)
        T, K = np.meshgrid(lin(.012, .988, 40 if A else 9), lin(0, 1, 13 if A else 4)); tin = np.where(K[..., None] > .72, s.riga, rgb(0xc9a06a))
        for l in (1, -1):
            for off, vs in ((0, l), (-.018, -l)): X = l * np.maximum(0, xv(T, K) + off); c.griglia(pt(X, yv(T, K) + (.012 if off else 0), at[2] + (T - .5) * L), tin, LEGNO, verso=(vs, 0, 0), grana=np.stack([T * L, K * .42], -1) * s.gs, dove='lancia')
            q = lin(.01, .99, 40 if A else 9); c.tubo(pt(l * f(q), yv(q, 1), at[2] + (q - .5) * L), .02, rgb(0x8a5a34), LEGNO, 8 if A else 3, dove='lancia')
        T, K = np.meshgrid(lin(.03, .97, 20 if A else 7), lin(-1, 1, 5 if A else 3)); c.griglia(pt(K * xv(T, .25) * .95, yv(T, .2), at[2] + (T - .5) * L), rgb(PONTE) * .8, LEGNO, verso=(0, 1, 0), dove='lancia')
        for z in (-.55, -.1, .35, .66): t = z / L + .5; c.cassa(at + V(0, .2, z), (2 * float(xv(t, .75)) - .03, .025, .13), rgb(PONTE), LEGNO, .004 if A else 0, dove='lancia')
        if A:
            for t in np.arange(.1, .92, .07):
                v = lin(0, .97, 12); [c.tubo(pt(l * np.maximum(0, xv(t, v) - .022), yv(t, v) + .012, at[2] + (t - .5) * L), .009, rgb(0xa87a4a), LEGNO, 6, dove='lancia') for l in (1, -1)]
        for i, x in enumerate((-.12, -.05, .06, .13) if A else (-.1, .1)): z0 = at[2] + (.05 if i % 2 else -.05); c.tubo([(x, at[1] + .235, z0 - .72), (x, at[1] + .235, z0 + .42)], .011, rgb(0xc0945c), LEGNO, 8 if A else 3, dove='lancia'); c.cassa((x, at[1] + .235, z0 + .56), (.05, .012, .3), rgb(0xc0945c), LEGNO, .003 if A else 0, dove='lancia')

    def botte(s, p, r=.21, h=.44, asse=None, tinta=0x8a5a34):
        c, A = s.c, s.A; a = V(0, 1, 0) if asse is None else unit(asse); n = 14; R = lambda q: r * (1 + .17 * (1 - (2 * q - 1) ** 2)); y = lin(0, 1, 9 if A else 4); X = unit(np.cross(a, V(0, 0, 1) if abs(a[2]) < .9 else V(1, 0, 0))); Z = np.cross(X, a)
        if A:
            for i in range(n):
                a0, a1 = (i + .015) / n * 6.2832, (i + .985) / n * 6.2832; q = lin(a0, a1, 4); T, K = np.meshgrid(q, y); D = np.cos(T)[..., None] * X + np.sin(T)[..., None] * Z; c.griglia(p + a * (K * h)[..., None] + D * R(K)[..., None], rgb(tinta) * s.rng.uniform(.82, 1.12), LEGNO, verso=np.cos((a0 + a1) / 2) * X + np.sin((a0 + a1) / 2) * Z, grana=np.stack([K * h, T * r], -1) + s.rng.uniform(0, 40, 2), dove='carico')
            c.tubo([p + a * q * h for q in y], R(y) * .985, rgb(0x140c07), LISCIO, 28, tappi=False, dove='carico')
            for q, w in ((.05, .035), (.2, .03), (.36, .028), (.64, .028), (.8, .03), (.95, .035)): c.tubo([p + a * (q * h - w / 2), p + a * (q * h + w / 2)], [R(q) + .006] * 2, rgb(FERRAME), FERRO, 32, tappi=False, dove='ferri')
            for e in (0, 1): c.tornio(p + a * h * e, a * (1 if e else -1), [(R(0) * .99, 0), (R(0) * .92, .002), (R(0) * .92, -.025), (.001, -.025)], rgb(tinta) * .95, LEGNO, 28, spigoli=True, dove='carico')
        else: c.tubo([p + a * q * h for q in y], R(y), rgb(tinta), LEGNO, 8, dove='carico'); [c.tubo([p + a * (q * h - .02), p + a * (q * h + .02)], R(q) + .008, rgb(FERRAME), FERRO, 8, tappi=False, dove='carico') for q in (.2, .8)]

    def cassetta(s, p, d=(.48, .46, .5), yaw=0., tinta=0xa8743c):
        c, A = s.c, s.A; co, si = math.cos(yaw), math.sin(yaw); M = np.array([[co, 0, si], [0, 1, 0], [-si, 0, co]]); p = np.asarray(p, float) + V(0, d[1] / 2, 0); w, h, z = d
        if A:
            for ax, e in ((0, 1), (0, -1), (2, 1), (2, -1), (1, 1)):
                n = 4; wid = h if ax != 1 else z
                for i in range(n):
                    o = np.zeros(3); dim = np.zeros(3); o[ax] = e * (d[ax] / 2 - .012); dim[ax] = .02; q = 1 if ax != 1 else 2; o[q] = (i + .5) / n * wid - wid / 2; dim[q] = wid / n - .004; r = 3 - ax - q; dim[r] = d[r] - .01; c.cassa(p + M @ o, dim, rgb(tinta) * s.rng.uniform(.82, 1.12), LEGNO, .003, M, lungo=r, dove='carico')
            for a in (-1, 1):
                for b in (-1, 1):
                    c.cassa(p + M @ V(a * (w / 2 - .02), 0, b * (z / 2 + .008)), (.055, h + .006, .02), rgb(tinta) * .7, LEGNO, .003, M, dove='carico'); c.cassa(p + M @ V(a * (w / 2 + .008), 0, b * (z / 2 - .03)), (.02, h + .006, .055), rgb(tinta) * .7, LEGNO, .003, M, dove='carico')
            c.cassa(p, (w - .04, h - .04, z - .04), rgb(0x140c07), LISCIO, 0, M, dove='carico')
        else:
            c.cassa(p, d, rgb(tinta), LEGNO, 0, M, dove='carico'); [c.cassa(p + M @ V(e * w * .42, .004, 0), (.06, h + .01, z + .03), rgb(tinta) * .6, LEGNO, 0, M, dove='carico') for e in (-1, 1)]

    def sacco(s, p, g=1.):
        n = 20 if s.A else 7; a = lin(0, 6.2832, n + 1); y = np.array([0, .01, .06, .14, .24, .32, .36, .39, .43, .46]) if s.A else np.array([0, .08, .24, .37, .45]); r = np.interp(y, [0, .01, .06, .14, .24, .32, .36, .39, .43, .46], [.17, .2, .235, .25, .235, .17, .07, .045, .07, .085]); T, K = np.meshgrid(a, y); f = s.rng.uniform(0, 6)
        R = np.interp(K, y, r) * (1 + (.05 * np.sin(T * 3 + f) + .03 * np.sin(T * 7 + K * 20)) * (K < .34)) * g; s.c.griglia(np.asarray(p, float) + pt(np.cos(T) * R, K * g, np.sin(T) * R * .86), rgb(0xbfa477), TELA, verso=None, N=unit(pt(np.cos(T), (.24 - K) * -3 * (K < .2) + (K - .2) * 3.5 * (K >= .2) * (K < .36), np.sin(T))), grana=np.stack([T * .1, K], -1) * 1.0, dove='carico')
        if s.A: q = lin(0, 6.2832, 17); s.c.tubo(np.asarray(p, float) + pt(np.cos(q) * .052 * g, .39 * g, np.sin(q) * .048 * g), .010, rgb(CANAPA), CORDA, 6, dove='carico')

    def carico(s, base):
        st = 1 + s.liv // 4; a, b = .38, .76; n = int((b - a) * s.L / .62); alt = {}
        for i in range(n):
            for k in range(-2, 3):
                t = a + (i + .5) / n * (b - a); x = k * .56
                if abs(x) > float(s.largo(t, s.ponte)) - .42 or any(abs((m['at'] - t) * s.L) < .42 and abs(x) < .4 for m in s.alberi): continue
                p = base(t) + V(x, -.004 - .05 * (x / s.B) ** 2, 0); hh = (i * 7 + (k + 2) * 5) % (st + 1); y = 0
                for h in range(hh):
                    w = (i * 3 + k + 2 + h) % 4; q = p + V(0, y, 0)
                    if w == 1 and h == hh - 1 or w == 1: s.botte(q); y += .44
                    elif w == 2:
                        s.sacco(q); y += .44
                        if h < hh - 1: break
                    else: s.cassetta(q, yaw=s.rng.uniform(-.06, .06), tinta=0x8f6b3e if w else 0xa8743c); y += .462

    def mortaio(s, at):
        """Un mortaio sul suo affusto girevole."""
        c, A = s.c, s.A; up = unit(V(0, .8, .6)); n = 40 if A else 12; q = at + V(0, .26, -.12)
        c.tornio(at, (0, 1, 0), [(.6, 0), (.6, .1), (.58, .12), (.52, .125), (.52, .15), (.02, .155)] if A else [(.58, 0), (.58, .12), (.5, .15), (.02, .155)], rgb(OSCURO) * 1.5, LEGNO, n, dove='mortai')
        if A:
            c.tornio(at, (0, 1, 0), [(.605, .02), (.612, .025), (.612, .06), (.605, .065)], rgb(FERRAME), FERRO, n, tappi=False, dove='ferri')
            for i in range(12): a = i / 12 * 6.2832; c.palla(at + V(math.cos(a) * .55, .125, math.sin(a) * .55), .014, rgb(FERRAME), FERRO, 8, dove='ferri')
        for e in (-1, 1):
            G = [at + V(e * .29 + o, y, z) for o in (-.05, .05) for y, z in ((.15, -.34), (.15, .34), (.32, .30), (.42, .08), (.42, -.2), (.3, -.32))]; G = np.array(G).reshape(2, 6, 3); c.loft(np.concatenate([G, G[:, :1]], 1).transpose(1, 0, 2), rgb(0x5a3822), LEGNO, (e, 0), tappi=True, dove='mortai')
            c.tubo([q + V(e * .2, .02, .0), q + V(e * .36, .02, .0)], .055, rgb(FERRAME), FERRO, 14 if A else 6, dove='mortai')
        P = [(.02, -.2), (.13, -.18), (.2, -.1), (.215, 0), (.2, .1), (.235, .12), (.235, .15), (.21, .17), (.215, .42), (.245, .44), (.25, .5), (.235, .52), (.18, .52), (.17, .5), (.165, .25)] if A else [(.12, -.18), (.21, -.05), (.2, .12), (.215, .4), (.25, .5), (.18, .52)]
        c.tornio(q, up, P, rgb(FERRAME), FERRO, n, tappi=False, dove='mortai'); m = q + up * (.26 if A else .515); a = lin(0, 6.2832, 17); X = V(1, 0, 0); Zq = np.cross(up, X); c.griglia(np.stack([np.tile(m, (17, 1)), m + .17 * (np.cos(a)[:, None] * X + np.sin(a)[:, None] * Zq)]), rgb(0x050505), LISCIO, verso=up, dove='mortai', N=np.tile(up, (2, 17, 1)))
        if A:
            for e in (-.06, .06): b = q + up * .3 + Zq * -.0; c.tubo([b + X * e + unit(V(0, .6, -.8)) * .2, b + X * e + unit(V(0, .6, -.8)) * .27, b + X * e * .4 + unit(V(0, .6, -.8)) * .28], .016, rgb(FERRAME), FERRO, 8, dove='mortai')
            for i, (dx, dz) in enumerate(((.68, .1), (.72, -.12), (.62, -.32))): c.palla(at + V(dx, .06, dz), .085, rgb(0x1d1e21), FERRO, 20, dove='mortai')
        tip = q + up * .52; s.bocche.append(dict(side=0, x=tip[0], y=tip[1], z=tip[2]))

    def barca(s):
        """La barca più piccola è aperta: fondo, ordinate, banchi, remi. Il fondo sta sopra il pelo dell'acqua."""
        c, A = s.c, s.A; P = s.ponte; ts = s.st
        T, U = np.meshgrid(ts, lin(-1, 1, 25 if A else 9)); y = mix(.36 + .2 * (2 * T - 1) ** 2, P + s.insell(T), np.abs(U) ** 2.6); W = np.maximum(0, s.largo(T, y) - .055)
        c.griglia(pt(U * W, y, s.z(T) + s.slancio(T, y)), rgb(PONTE) * .85, LEGNO, verso=(0, 1, 0), grana=np.stack([T * s.L, U * s.B], -1) * s.gs, dove='fondo')
        f = lambda t, u: (lambda y: pt(u * (np.maximum(.01, s.largo(t, y) - .07) - .012), y + .014, s.z(t) + s.slancio(t, y)))(mix(.36 + .2 * (2 * t - 1) ** 2, P + s.insell(t), np.abs(u) ** 2.6))
        for t in np.arange(.08, .95, .045 if A else .11): c.tubo(f(t, lin(-1, 1, 31 if A else 7)), .024, rgb(0x9a6a3e), LEGNO, 6 if A else 3, dove='ordinate')
        for x in (-.32, -.16, 0, .16, .32) if A else (): q = lin(.1, .86, 30); c.loft(np.stack([pt(x + o, mix(.36 + .2 * (2 * q - 1) ** 2, P, np.abs(x / s.B) ** 2.6) + h, s.z(q)) for o, h in ((-.065, .035), (-.065, .055), (.065, .055), (.065, .035))]), rgb(PONTE) * s.rng.uniform(.8, 1.1), LEGNO, s.rng.uniform(0, 30, 2), verso=[V(-1, 0, 0), V(0, 1, 0), V(1, 0, 0)], dove='fondo')
        for t in (.16, .34, .72):
            yb = P - .02; w = float(s.largo(t, yb)) * 2 - .16; c.cassa((0, yb, s.z(t)), (w, .05, .3), rgb(0xb98a55), LEGNO, .008 if A else 0, dove='banchi')
            for l in (-1, 1): c.cassa((l * (w / 2 - .1), yb - .09, s.z(t)), (.05, .14, .06), rgb(0x9a6a3e), LEGNO, .006 if A else 0, dove='banchi')
        for i, l in enumerate((1, -1)):
            z0 = -.55; x = l * .42; c.tubo([(x, P + .03, z0 - 1.5), (x, P + .03, z0 + 1.2)], .022, rgb(0xc0945c), LEGNO, 10 if A else 4, dove='remi'); c.cassa((x, P + .03, z0 + 1.55), (.12, .018, .75), rgb(0xc0945c), LEGNO, .006 if A else 0, dove='remi')
            for t in (.27, .45):
                q = s.scafo(t, float(s.ponte_a(t)) + s.rail, l) - V(l * .03, 0, 0)
                for e in (-.05, .05): c.tubo([q + V(0, 0, e), q + V(0, .12, e)], [.014, .01], rgb(0x7a5230), LEGNO, 8 if A else 3, dove='remi')
        s.botte(V(.0, .40, -s.L * .1 - .1), .13, .3)
        if A: s.rotolo(V(-.2, .47, s.L * .3), .13); s.secchio(V(.26, .44, .55))
        # lo specchio visto da dentro
        U, Yy = np.meshgrid(lin(-1, 1, 9), [.3, float(P + s.insell(0) + s.rail)]); c.griglia(pt(U * (s.largo(0, Yy) - .02), Yy, s.z(0) + s.slancio(0, Yy) + .05), s.tavola, LEGNO, verso=(0, 0, 1), dove='murata')

    def secchio(s, p):
        s.c.tornio(p, (0, 1, 0), [(.075, 0), (.095, .16), (.085, .16), (.07, .02), (.001, .02)], rgb(0x9a6a3e), LEGNO, 20, spigoli=True, dove='carico'); [s.c.tubo([p + V(0, y, 0), p + V(0, y + .02, 0)], .075 + .125 * y + .005, rgb(FERRAME), FERRO, 20, tappi=False, dove='ferri') for y in (.03, .12)]
        a = lin(0, math.pi, 13); s.c.tubo(p + pt(np.cos(a) * .092, .155 + np.sin(a) * .08, 0 * a), .006, rgb(CANAPA), CORDA, 6, dove='carico')

    # --- alberi, vele e manovre ---
    @staticmethod
    def toppe(laterale):
        """Toppe di tela diversa: da sinistra a destra, dal basso in alto."""
        return [(-.62, -.1, .20, .31), (.05, .72, .50, .59)] if laterale else [(.2, .55, .3, .55), (-.7, -.35, .6, .8)]
    def tinta_vela(s, x, y, n, laterale=False):
        L, C = s.look['pattern'], s.col; x, y = np.asarray(x), np.asarray(y); base = np.broadcast_to(rgb(C['sail']), x.shape + (3,)).copy()
        if L == 'bordered': base[(np.abs(x) > .84) | (y < .1)] = rgb(0xd9a63f) if s.liv == 10 else s.riga
        elif L == 'striped': base[np.floor((x + 1) / 2 * n).astype(int) % 2 == 1] = s.riga
        elif L == 'patched': 
            for a, b, c, d in s.toppe(laterale): base[(x > a) & (x < b) & (y > c) & (y < d)] = rgb(0xb99a68)
        return base

    def vela(s, nome, posto, legata, vento, agio, n, alto, pancia, disegno=None, laterale=False, forza=.0003, punti=True):
        """Simula la tela una volta sola, poi la cuce a ferzi. La versione leggera prende la stessa forma con meno punti."""
        chiave = (s.cat, s.liv, nome); fine = (49, 61)
        if chiave not in BOZZA: BOZZA[chiave] = simula(posto, legata, vento, agio, forza=forza, fitta=fine)
        P = BOZZA[chiave]; ny, nx = P.shape[:2]
        X, Y = np.meshgrid(lin(-1, 1, nx), lin(0, 1, ny)); s.vele[nome] = P; c = s.c; fac = unit(np.asarray(vento, float))
        cuci = sorted({round(float(q), 4) for q in [*lin(-1, 1, n + 1), *([-.84, .84] if s.look['pattern'] == 'bordered' else []), *([x for q in s.toppe(laterale) for x in q[:2]] if s.look['pattern'] == 'patched' else [])]})
        liv = sorted({0, .1, .3, .55, .8, 1, *([y for q in s.toppe(laterale) for y in q[2:]] if s.look['pattern'] == 'patched' else [])})
        def forma(x, y):
            a, b = np.asarray(y) * (ny - 1), (np.asarray(x) + 1) / 2 * (nx - 1); i, j = np.minimum(a.astype(int), ny - 2), np.minimum(b.astype(int), nx - 2); u, v = (a - i)[..., None], (b - j)[..., None]
            return (P[i, j] * (1 - u) + P[i + 1, j] * u) * (1 - v) + (P[i, j + 1] * (1 - u) + P[i + 1, j + 1] * u) * v
        e = .02
        def norm(x, y):
            q = np.cross(forma(np.minimum(1, x + e), y) - forma(np.maximum(-1, x - e), y), forma(x, np.minimum(1, y + e)) - forma(x, np.maximum(0, y - e))); q = unit(q); return np.where((q @ fac)[..., None] < 0, -q, q)
        way = -1 if laterale else 1
        for a, b in zip(cuci[:-1], cuci[1:]):
            if b - a < 1e-3: continue
            for lo, hi in zip(liv[:-1], liv[1:]):
                kx, ky = (max(2, round((b - a) / 2 * 110) + 1), max(2, round((hi - lo) * 90) + 1)) if s.A else (2, 2 if hi - lo < .15 else 3)
                XX, YY = np.meshgrid(lin(a, b, kx), lin(lo, hi, ky)); t = s.tinta_vela(np.full(XX.shape, (a + b) / 2), np.full(XX.shape, (lo + hi) / 2), n, laterale)
                om = 1 - .16 * smooth(.86, 1, YY) - .1 * smooth(.86, 1, np.abs(XX)) if not s.A else None
                N = norm(XX, YY); G = forma(XX, YY); d = None if disegno is None else np.stack(disegno[0](XX, YY), -1)
                for sg, off in ((1, .0015), (-1, -.0015)) if s.A else ((1, 0), (-1, 0)):
                    c.griglia(G + N * off if s.A else G, t, TELA, N=N * sg, ombra=om, grana=np.stack([(XX + 1) * n * .5, YY * alto], -1), stoffa=np.stack([pancia(XX, YY) * way, 0 * XX], -1), disegno=d, inchiostro=0 if disegno is None else disegno[1], dove='vele') if sg > 0 and s.c._giusto(G, N[0, 0]) or sg < 0 and not s.c._giusto(G, N[0, 0]) else c.griglia((G + N * off if s.A else G)[:, ::-1], t[:, ::-1], TELA, N=N[:, ::-1] * sg, ombra=None if om is None else om[:, ::-1], grana=np.stack([(XX + 1) * n * .5, YY * alto], -1)[:, ::-1], stoffa=np.stack([pancia(XX, YY) * way, 0 * XX], -1)[:, ::-1], disegno=None if d is None else d[:, ::-1], inchiostro=0 if disegno is None else disegno[1], dove='vele')
        if s.A:
            # ralinga cucita sul bordo, e due file di matafioni per i terzaroli
            for bordo in (forma(lin(-1, 1, 90), np.zeros(90)), forma(np.full(70, -1.), lin(0, 1, 70)), forma(np.full(70, 1.), lin(0, 1, 70))): c.tubo(bordo, .009, rgb(CANAPA), CORDA, 6, dove='ralinghe')
            if s.look['pattern'] == 'patched':
                # la toppa è cucita a sopraggitto, punto per punto
                for a, b, lo, hi in s.toppe(laterale):
                    for (x0, y0), (x1, y1) in (((a, lo), (b, lo)), ((b, lo), (b, hi)), ((b, hi), (a, hi)), ((a, hi), (a, lo))):
                        k = max(4, int(np.linalg.norm(forma(np.array(x1), np.array(y1)) - forma(np.array(x0), np.array(y0))) / .045)); q = lin(0, 1, k); E = forma(mix(x0, x1, q), mix(y0, y1, q)); Nn = norm(mix(x0, x1, q), mix(y0, y1, q)); dd = unit(E[-1] - E[0])
                        for p, m in zip(E, Nn):
                            tr = unit(np.cross(m, dd))
                            for g in (1, -1): c.tubo([p - tr * .013 + m * g * .002, p + m * g * .006 + dd * .004, p + tr * .013 + m * g * .002 + dd * .008], .0028, rgb(0x4a3420), CORDA, 4, dove='ralinghe')
            if punti:
                for yy in ((.78, .6) if alto > 1.2 else (.74,)):
                    q = lin(-.94, .94, n * 2); Q = forma(q, np.full(len(q), yy)); Nn = norm(q, np.full(len(q), yy))
                    for p, m in zip(Q, Nn): c.tubo([p + m * .006, p + m * .012 + V(0, -.05, 0), p + m * .008 + V(s.rng.uniform(-.01, .01), -.11, 0)], .0035, rgb(CANAPA), CORDA, 5, dove='ralinghe'); c.tubo([p - m * .006, p - m * .012 + V(0, -.05, 0), p - m * .008 + V(s.rng.uniform(-.01, .01), -.1, 0)], .0035, rgb(CANAPA), CORDA, 5, dove='ralinghe')
        return forma

    def pennone(s, a, b, r0, r1, dove='alberi'):
        t = lin(0, 1, 13 if s.A else 3); s.c.tubo(np.asarray(a) + (np.asarray(b) - a) * t[:, None], mix(r0, r1, np.abs(t - .5) * 2), rgb(ALBERO), LEGNO, 14 if s.A else 5, dove=dove)

    def attrezza(s):
        c, A = s.c, s.A; ms = s.alberi; main = max(ms, key=lambda m: m['height']); s.cime_albero = []; s.sartie_piedi = []
        for im, m in enumerate(ms):
            z = float(s.z(m['at'])); foot = float(s.ponte_a(m['at'])) + .04; tip = s.ponte + s.L * m['height']; isM = m is main; r0 = .075 + s.liv * .009; H = tip - foot
            asse = lambda y, z=z, foot=foot: V(0, y, z - (y - foot) * .025)
            quadra = m['rig'] == 'square'; tre = quadra and s.liv >= 4 and m['sails'] >= 3
            # fusto maggiore, albero di gabbia e alberetto, che si accavallano davanti alle coffe
            if tre and A:
                tr = [(foot - .15, foot + H * .64, r0, r0 * .82, 0), (foot + H * .53, foot + H * .87, r0 * .66, r0 * .5, r0 * 1.55), (foot + H * .80, tip + .12, r0 * .42, r0 * .26, r0 * 2.55)]
            else: tr = [(foot - .15, tip + .12, r0, r0 * .42, 0)]
            def fronte(y, tr=tr, asse=asse): return max(asse(y)[2] + o + mix(a, b, clamp((y - y0) / (y1 - y0))) for y0, y1, a, b, o in tr if y0 - .01 <= y <= y1 + .01)
            for y0, y1, a, b, o in tr:
                q = lin(y0, y1, 12 if A else 3); c.tubo([asse(y) + V(0, 0, o) for y in q], mix(a, b, lin(0, 1, len(q))), rgb(ALBERO) * (1 if o == 0 else 1.1), LEGNO, 20 if A else 7, dove='alberi')
                if A:
                    for y in np.arange(y0 + .5, y1 - .15, .42 if o == 0 else .8): (s.legatura if o == 0 and quadra else s.cerchio)(asse(y) + V(0, 0, o), V(0, 1, 0), mix(a, b, (y - y0) / (y1 - y0)), *([5] if o == 0 and quadra else []))
            if A:
                c.tornio(asse(foot - .0), (0, 1, 0), [(r0 + .05, -.01), (r0 + .05, .03), (r0 + .02, .05), (r0, .055)], s.tavola, LEGNO, 20, dove='alberi'); c.palla(asse(tip + .14) + V(0, 0, tr[-1][4]), (.035, .02, .035), s.filo, s.KF, 12, dove='alberi')
                if tre: 
                    for yy, o0, o1, w in ((foot + H * .635, 0, r0 * 1.55, r0), (foot + H * .865, r0 * 1.55, r0 * 2.55, r0 * .62)): c.cassa(asse(yy) + V(0, 0, (o0 + o1) / 2), (w * 1.9, .055, (o1 - o0) + w * 2.1), rgb(OSCURO) * 1.5, LEGNO, .006, dove='alberi')
            s.m = 1 / s.U
            cap = asse(tip) + V(0, 0, tr[-1][4]); s.cime_albero.append(cap); draglia = asse(foot + H * .62)
            coffa_y = foot + H * .6
            if s.look.get('nest') and quadra: s.coffa(asse(coffa_y), .24 + s.liv * .018, r0, tr)
            swq = lambda x, y: np.cos(x * 1.4) * np.sin(clamp(y * .86 + .14) * np.pi).clip(0) ** .8
            if quadra:
                base = foot + .75; room = tip - .4 - base; wt = [1.5 - .8 * i / max(1, m['sails'] - 1) for i in range(m['sails'])]; tot = sum(wt); half = lambda q: s.B * 2 * (.78 - .4 * q / max(2, m['sails'])) * (1 if isM else .85); y0 = base; varee = []
                for q, w in enumerate(wt):
                    tall = room * w / tot; lo, hi = y0 + .06, y0 + tall - .09; giu, su = half(max(0, q - .55)), half(q); rp = (.052 if s.grande else .042) * (1 - .12 * q); yp = hi + .07
                    zf = fronte(yp) + rp + .012; ahead = zf + rp * .75
                    s.pennone((-su - .16, yp, zf), (su + .16, yp, zf), rp, rp * .5); varee.append((yp, zf, su, rp))
                    pos = lambda x, y, lo=lo, hi=hi, giu=giu, su=su, ahead=ahead, tall=tall: pt(x * mix(giu, su, y), mix(lo, hi + .035, y) + (1 - x * x) * .1 * tall * (1 - y) ** 2, ahead + (1 - y) * .05 * tall)
                    leg = lambda x, y: (y > .999) | ((y < .001) & (np.abs(x) > .999)); ag = lambda x, y: 1 + .032 * np.minimum(1, (1 - y) * 2.5)
                    teschio = isM and q == min(1, m['sails'] - 1) and su > .8; size = min(.46, .5 * su / tall); dis = ((lambda x, y, su=su, size=size, tall=tall: (x * su / (size * tall), (y - .56) / size)), s.col['flag']) if teschio else None
                    F = s.vela(f'{im}q{q}', pos, leg, (0, 0, 1), ag, max(6, round(su / .28)), tall, swq, dis)
                    if A:
                        # inferitura: la testa della vela legata al pennone, giro dopo giro
                        for x in lin(-1, 1, 2 * max(6, round(su / .28)) + 1): a = lin(0, 6.2832, 13); rr = rp * mix(1, .55, abs(x) * su / (su + .16)) + .01; c.tubo(np.stack([np.full(13, x * su) + a * .0015, yp + np.cos(a) * rr - .008, zf + np.sin(a) * rr], 1), .0042, rgb(CANAPA), CORDA, 5, tappi=False, dove='ralinghe')
                        # marciapiedi sotto il pennone
                        for e in (-1, 1): s.cima((e * (su + .1), yp - .02, zf - .01), (e * .08, yp - .03, zf - rp - .02), .006, .16, dove='cime'); [c.tubo([(e * u, yp - .02, zf - rp * .8), (e * u, yp - .02 - .16 * 4 * .25 * (1 - ((u - su / 2) / (su / 2)) ** 2) - .0, zf - rp - .015)], .004, rgb(CATRAME), CORDA, 5, dove='cime') for u in lin(su * .25, su * .8, 3)]
                    for e in (-1, 1):
                        lift = asse(min(tip, hi + .55)); lift = V(0, lift[1], fronte(min(tip, hi + .55))); s.cima((e * su, yp + rp * .6, zf), lift, .010); s.bozzello(V(e * (su + .05), yp - .055, zf - .01), .022)
                        clew = F(np.array(float(e)), np.array(0.))
                        if q == 0: b = s.scafo(max(.03, m['at'] - .10), float(s.ponte_a(max(.03, m['at'] - .10))) + s.rail, e); s.cima(clew, b - V(e * .04, 0, 0), .013); s.bozzello(clew - V(0, .03, 0), .026)
                        else: py, pz, ps, pr = varee[q - 1]; s.cima(clew, (e * min(ps + .1, abs(clew[0]) + .02), py + pr * .5, pz), .009)
                        # bracci: dalle varee verso poppa
                        if s.liv >= 4 and (A or q == 0):
                            if im > 0: am = ms[im - 1]; yb = min(yp - .1, s.ponte + s.L * am['height'] * .62); z2 = float(s.z(am['at'])); zq = max([float(P[..., 2].max()) for k, P in s.vele.items() if k.startswith(f'{im - 1}q')] or [z2]) + .10; s.cima((e * (su + .12), yp, zf - .02), (e * .02 - (.14 if am['rig'] == 'lateen' else 0), s.ponte + s.L * am['height'] * .8, zq), .008, .05); s.gole = getattr(s, 'gole', []) + [V(0, s.ponte + s.L * am['height'] * .8, zq)]
                            else: tt = .06; b = s.scafo(tt, float(s.ponte_a(tt)) + s.rail, e); s.cima((e * (su + .12), yp, zf - .02), b - V(e * .04, 0, 0), .008, .06)
                    y0 += tall
            s.im = im
            reach = min(z + s.L / 2 - .2, s.L * (.3 if len(ms) > 1 else .5))
            if m['rig'] == 'gaff':
                lo, hi = foot + .62, tip - H * .16; picco = reach * .26; rb = .05 + s.liv * .003; za = lambda y: asse(y)[2] - mix(r0, r0 * .42, (y - foot) / H)
                boma = lambda u: V(0, lo - .08, za(lo) - .05 - u * (reach + .15)); s.pennone(boma(0), boma(1), rb, rb * .62); gaff = lambda u: V(0, hi + u * picco * .72 / 1. + .02, za(hi) - .04 - u * reach * .74); s.pennone(gaff(0), gaff(1.02), rb * .85, rb * .5)
                pos = lambda x, y: (lambda u: pt(0 * x + .0, mix(lo + .02, hi - .045, y) + u * picco * .72 * y * .97, mix(za(lo), za(hi), y) - .075 - u * mix(reach, reach * .70, y)))((1 - x) / 2)
                leg = lambda x, y: (y > .999) | (x > .999) | ((y < .001) & (x < -.999)); sw = lambda x, y: np.cos(x * 1.4) * np.sin(clamp(y * .9 + .08) * np.pi).clip(0) ** .8
                F = s.vela(f'{im}g', pos, leg, (1, 0, .0), lambda x, y: 1 + .018 * np.minimum(1, (1 - y) * 3) * np.minimum(1, (1 - x) * 2), 7, hi - lo, sw, laterale=True, punti=False)
                s.cima(gaff(.92), cap, .012); s.cima(gaff(.5), asse(tip - .1), .012); s.cima(boma(.97), asse(tip) if False else gaff(.96), .009)
                b0 = boma(.85); s.cima(b0 - V(0, .04, 0), (0, float(s.ponte_a(max(0, (b0[2]) / s.L + .5))) + .05, b0[2] + .05), .014); s.bozzello(b0 - V(0, .1, 0), .035)
                if A:
                    for y in lin(lo + .06, hi - .1, 9): a = lin(0, 6.2832, 21); r = mix(r0, r0 * .42, (y - foot) / H) + .02; q = asse(y); c.tubo(np.stack([q[0] + np.sin(a) * r, np.full(21, y), q[2] - .012 + np.cos(a) * (r + .012)], 1), .009, rgb(0x8a6238), LEGNO, 6, tappi=False, dove='ralinghe')
                    for u in lin(.03, .97, 14): q = gaff(u); a = lin(0, 6.2832, 13); rr = mix(rb * .85, rb * .5, abs(u - .5) * 2) + .012; c.tubo(np.stack([np.cos(a) * rr, q[1] - .012 + np.sin(a) * (rr + .006), np.full(13, q[2])], 1), .004, rgb(CANAPA), CORDA, 5, tappi=False, dove='ralinghe')
            if m['rig'] == 'lateen':
                rl = H * .62; lo, hi = foot + .45, tip + .3; X0 = r0 + .055; ant = lambda y: V(X0, y, z + rl * .55 - (y - lo) / (hi - lo) * rl * 1.05); A1, A2 = ant(lo - .2), ant(hi + .15); t = lin(0, 1, 13 if A else 3); c.tubo(A1 + (A2 - A1) * t[:, None], mix(.03, .055, np.sin(t * np.pi)) * (1 + .03 * s.liv), rgb(ALBERO), LEGNO, 12 if A else 5, dove='alberi')
                back = max(-s.L / 2 + .12, z - rl * .78); ro = .05 * (1 + .03 * s.liv)
                pos = lambda x, y: (lambda yy: (lambda fr: pt(X0 + 0 * x, yy + (1 - y) * (1 - x) * .06 - ro - .01, mix(np.minimum(mix(back, fr - .10, y ** 1.0), fr - .02), fr - .02, (x + 1) / 2)))(z + rl * .55 - (yy - lo) / (hi - lo) * rl * 1.05))(mix(lo, hi - .1, y))
                leg = lambda x, y: (x > .999) | (y > .999) | ((y < .001) & (x < -.999)); sw = lambda x, y: np.cos(x * 1.4) * np.sin(clamp(y * .8 + .15) * np.pi).clip(0) ** .8 * (1 - y * .6)
                F = s.vela(f'{im}l', pos, leg, (1, 0, 0), lambda x, y: 1 + .018 * np.minimum(1, (1 - x) * 2) * np.minimum(1, (1 - y) * 3), 7, hi - lo, sw, laterale=True, punti=False)
                cl = F(np.array(-1.), np.array(0.)); tt = max(.015, cl[2] / s.L + .5 - .03); s.cima(cl, (.05, float(s.ponte_a(tt)) + .05, s.z(tt)), .012); s.cima(ant(mix(lo, hi, .55)) + V(0, .03, 0), asse(tip), .014); s.bozzello(ant(mix(lo, hi, .55)) + V(0, .09, 0), .035)
                if A:
                    for u in lin(.05, .97, 16): q = ant(mix(lo, hi - .1, u)); d = unit(A2 - A1); a = lin(0, 6.2832, 13); X = V(1, 0, 0); Zq = np.cross(d, X); c.tubo(q - V(0, .01, 0) + (np.cos(a)[:, None] * X + np.sin(a)[:, None] * Zq) * (ro + .012), .004, rgb(CANAPA), CORDA, 5, tappi=False, dove='ralinghe')
                    a = lin(0, 6.2832, 25); yy = mix(lo, hi, .52); q = asse(yy); [c.tubo(np.stack([X0 / 2 + np.cos(a) * (X0 / 2 + r0 + .03), np.full(25, yy + d), q[2] + np.sin(a) * (r0 + .03)], 1), .009, rgb(CANAPA), CORDA, 6, tappi=False, dove='legature') for d in (-.02, 0, .02)]
            if s.liv >= 2: s.sartie(m, asse, foot, H, tre and A, r0)
            # bandiera
            long = (1.5 if isM else 1) * (2 if s.liv >= 8 and isM else 1); deep = .3 if s.liv >= 8 and isM else .44; over = max(0, reach * .19 - H * .16) + .1 if m['rig'] == 'gaff' else .45 if m['rig'] == 'lateen' else -.2; top = tip + over + deep; zp = cap[2]
            c.tubo([(0, tip + .05, zp), (0, top + .08, zp)], .02 if A else .025, rgb(ALBERO), LEGNO, 10 if A else 4, dove='alberi'); s.bandiere = getattr(s, 'bandiere', []) + [dict(z=zp - .025, top=top, lunga=long, alta=deep, punta=s.liv >= 8 and isM)]
            if A: s.bandiera(s.bandiere[-1])
            else:
                U, K = np.meshgrid(lin(0, 1, 9), [0, 1.]); G = pt(0 * U, top - K * deep * (1 - U * .75 if s.liv >= 8 and isM else 1), zp - .03 - U * long); c.griglia(G, rgb(s.col['flag']), TELA, stoffa=np.stack([0 * U, U * long], -1), doppia=True, dove='bandiere')
        s.stragli()

    def bandiera(s, b, giro=0):
        """La stoffa viene da bandiera.py, simulata al vento: qui si mette sulla sua asta, dalla parte dove il vento spinge le vele."""
        F = np.load(os.path.join(QUI, 'fiamma.npy' if b['punta'] else 'bandiera.npy')).astype(float); P = F[(giro + 11 * len(s.bandiere)) % len(F)]
        ny, nx = P.shape[:2]; X, Y = np.meshgrid(lin(0, 1, nx), lin(0, 1, ny)); d = unit(V(.45, 0, .9)); lato = np.cross(V(0, 1, 0), d)
        G = V(0, b['top'], b['z'] + .025) + (P[..., :1] * b['lunga']) * d + P[..., 1:2] * b['lunga'] * lato + (P[..., 2:] * b['lunga']) * V(0, 1, 0) + d * .02
        for sg in (1, -1): s.c.griglia(G[:, ::sg], rgb(s.col['flag']), TELA, N=None, grana=np.stack([X * .4 + .3, Y], -1)[:, ::sg], dove='bandiere')
        for y in (0, -b['alta']): s.c.tubo([(0, b['top'] + y, b['z'] + .025), V(0, b['top'] + y, b['z'] + .025) + d * .03], .006, rgb(CANAPA), CORDA, 5, dove='ralinghe')

    def coffa(s, p, r, r0, tr):
        c, A = s.c, s.A; p = p + V(0, 0, r0 * .8 if A else 0); T = s.filo
        if A:
            w = .045; n = int(r / w) + 1
            for i in range(-n, n):
                x0, x1 = i * w + .002, (i + 1) * w - .002; xm = max(abs(x0), abs(x1))
                if xm >= r: continue
                L = math.sqrt(r * r - xm * xm); segs = [(-L, L)] if xm > r0 * 1.2 else [(-L, -r0 * 2), (r0 * 2, L)]
                for a, b in segs:
                    if b - a > .03: c.cassa(p + V((x0 + x1) / 2, 0, (a + b) / 2), (x1 - x0, .025, b - a), rgb(PONTE) * s.rng.uniform(.6, .85), LEGNO, .003, dove='coffe')
            c.tornio(p, (0, 1, 0), [(r - .015, -.025), (r + .015, -.022), (r + .02, .012), (r + .005, .03), (r - .015, .028)], T, s.KF, 48, tappi=False, dove='coffe'); a = lin(0, 6.2832, 49); c.tubo(p + pt(np.cos(a) * r, .24, np.sin(a) * r), .014, T, s.KF, 8, dove='coffe')
            for i in range(18): q = i / 18 * 6.2832; c.tornio(p + V(math.cos(q) * r, .02, math.sin(q) * r), (0, 1, 0), [(.012, 0), (.007, .03), (.013, .1), (.007, .17), (.011, .22)], T, s.KF, 8, dove='coffe')
            for i in range(8): q = i / 8 * 6.2832 + .2; d = V(math.cos(q), 0, math.sin(q)); c.tubo([p + d * r * .92 - V(0, .02, 0), p + d * r0 * 1.1 - V(0, .24, 0)], .012, s.tavola, LEGNO, 6, dove='coffe')
        else:
            c.tornio(p, (0, 1, 0), [(r0, -.16), (r, 0), (r, .04), (.02, .05)], rgb(OSCURO) * 1.4, LEGNO, 10); c.tornio(p, (0, 1, 0), [(r, .19), (r + .02, .215), (r, .24)], T, s.KF, 10, tappi=False)
            for i in range(5): q = i * 1.2566; c.tubo([p + V(math.cos(q) * r, .04, math.sin(q) * r), p + V(math.cos(q) * r, .22, math.sin(q) * r)], .015, T, s.KF, 3, tappi=False)

    def sartie(s, m, asse, foot, H, tre, r0):
        """Sartie con le griselle, tese da bigotte sul parasartie; più su, quelle dell'albero di gabbia."""
        c, A = s.c, s.A; n = (5 if s.liv >= 7 else 4 if s.look.get('rigging') else 2) + (2 if A and s.liv >= 7 else 1 if A and s.liv >= 4 else 0); hi = asse(foot + H * .615); passo = .26 * (5 / 7 if A and s.liv >= 7 else 1)
        # la vela latina sta tutta da un lato: di là le sartie le passerebbero in mezzo
        for l in ((-1,) if m['rig'] == 'lateen' else (1, -1)):
            piedi = []
            for i in range(n): t = m['at'] - .012 - i * passo / s.L; y = float(s.ponte_a(t)) + s.rail; piedi.append((t, V(l * (float(s.largo(t, y)) + .115), y - .03, float(s.z(t)))))
            t0, t1 = piedi[-1][0] - .06 / s.L, piedi[0][0] + .06 / s.L; ts = lin(t0, t1, 12 if A else 3); yy = piedi[0][1][1] - .02
            fl = lambda t, o, d: np.stack([pt(l * (s.largo(q, yy) + o), min(yy, float(s.ponte_a(q)) + s.rail) + d if False else yy + d, s.z(q)) for q in t])
            c.loft(np.stack([fl(ts, .03, -.018), fl(ts, .15, -.018), fl(ts, .15, .018), fl(ts, .03, .018), fl(ts, .03, -.018)]), rgb(OSCURO) * 1.5, LEGNO, (0, 1), tappi=True, dove='parasartie')
            corde = []
            for t, f in piedi:
                f = V(l * (float(s.largo(t, yy)) + .115), yy + .02, f[2]); d = unit(hi - f)
                if A:
                    r = .03; b1, b2 = f + d * .04, f + d * .2
                    for b in (b1, b2):
                        ax = unit(np.cross(d, V(0, 0, 1))); c.tornio(b, ax, [(r * .7, -.014), (r, -.008), (r, .008), (r * .7, .014)], rgb(0x2a1c12), LEGNO, 14, dove='bigotte')
                        c.tubo([b - ax * .0001 + unit(np.cross(ax, d)) * (math.cos(q) * (r + .003)) + d * math.sin(q) * (r + .003) for q in lin(0, 6.2832, 17)], .005, rgb(CATRAME), CORDA, 5, tappi=False, dove='bigotte')
                    sd = unit(np.cross(d, V(1, 0, 0))); [s.cima(b1 + sd * o, b2 + sd * o, .0035, 0, rgb(CANAPA), lati=5) for o in (-.014, 0, .014)]
                    s.cima(b2 + d * .03, hi + V(l * r0 * .7, 0, 0), .010); corde.append((b2 + d * .06, hi + V(l * r0 * .7, 0, 0)))
                    yl = yy - .33; q = s.scafo(t, yl, l); N, _, _ = s.fuori(t, yl, l); s.cima(f - V(0, .0, 0), q + N * .02, .007, 0, rgb(FERRAME), FERRO, dove='ferri'); c.palla(q + N * .022, .014, rgb(FERRAME), FERRO, 8, dove='ferri')
                else: s.cima(f, hi, .016); corde.append((f, hi))
            if s.look.get('rigging'):
                g = 24 if A else 7
                for k in range(1, g):
                    u = k / (g + 1.5); P = [a + (b - a) * u for a, b in corde]
                    if A: c.tubo([p + V(l * .012, 0, 0) for p in P], .0055, rgb(CATRAME) * 1.4, CORDA, 5, dove='cime'); [c.tubo([p + V(l * .004, -.009, 0), p + V(l * .004, .009, 0)], .0165, rgb(CATRAME) * 1.4, CORDA, 7, dove='legature') for p in P]
                    else: s.cima(P[0], P[-1], .01)
            if tre:
                # sartie di gabbia, dalla coffa
                r = .24 + s.liv * .018; cy = foot + H * .6; top = asse(foot + H * .855) + V(0, 0, r0 * 1.55); cs = []
                for i in range(4): a = -.15 - i * .24; b = asse(cy) + V(l * r * math.cos(a), .06, r0 * .8 + r * math.sin(a)); s.cima(b, top + V(l * r0 * .4, 0, 0), .009); cs.append((b, top + V(l * r0 * .4, 0, 0)))
                for k in range(1, 15): u = k / 16; c.tubo([a + (b - a) * u for a, b in cs], .0045, rgb(CATRAME) * 1.4, CORDA, 5, dove='cime')

    def stragli(s):
        c, A = s.c, s.A; ms = sorted(zip(s.alberi, s.cime_albero), key=lambda q: -q[0]['at']); fm, ft = ms[0]; foot = float(s.ponte_a(fm['at']))
        if s.liv == 1: return
        if s.liv > 1: s.cima(s.punta, ft, .015)
        for (m0, t0), (m1, t1) in zip(ms[:-1], ms[1:]):
            y = mix(float(s.ponte_a(m0['at'])), t0[1], 1 if m0['rig'] == 'gaff' else .8)
            # lo straglio passa davanti alle vele dell'albero dietro, e poi risale alla sua testa
            s.cima((0, y, t0[2] - .05), t1 + V(0, .10, .02), .015)
        # paterazzi
        for m, t in ms:
            tt = max(.02, m['at'] - (.13 if s.liv > 3 else .2)); y = float(s.ponte_a(tt)) + s.rail
            for l in ((-1,) if m['rig'] == 'lateen' else (1, -1)): s.cima(s.scafo(tt, y, l) + V(l * .05, .02, 0), t - V(0, .15, 0), .011) if A or s.liv < 7 else None
        # fiocchi
        pf = max([float(P[..., 2].max()) for k, P in s.vele.items() if k.startswith(f"{s.alberi.index(fm)}q")] or [float(s.z(fm['at'])) + .3])
        for i in range(s.look['jibs']):
            tack = s.su_bompresso(1 - i * .3) + V(0, s.r_bompresso(1 - i * .3) + .01, 0); head = V(0, mix(foot, ft[1], .92 - i * .14), ft[2] + .14); clew = V(0, tack[1] + .3, max(pf + .12, tack[2] - s.L * .26)); X = .0
            if clew[2] > tack[2] - .5: clew[2] = tack[2] - .5
            # la penna si ferma sullo straglio, davanti alle vele quadre
            if any(k.startswith(f"{s.alberi.index(fm)}q") for k in s.vele): u = .84; head = tack + (head - tack) * u; head[2] = max(head[2], pf - .1 * 0)
            pos = lambda x, y, tack=tack, head=head, clew=clew: (lambda k: pt(X + 0 * x, mix(mix(clew[1], head[1], y), mix(tack[1] + .1, head[1], y), k), mix(mix(clew[2], head[2], y), mix(tack[2] - .06, head[2], y), k)))((x + 1) / 2)
            sw = lambda x, y: np.cos(x * 1.4) * (1 - y) * np.sin(clamp(y * .8 + .2) * np.pi).clip(0)
            F = s.vela(f'f{i}', pos, lambda x, y: (x > .999) | (y > .999) | ((y < .001) & (x < -.999)), (1, 0, 0), lambda x, y: 1 + .018 * np.minimum(1, (1 - x) * 2) * np.minimum(1, (1 - y) * 3), 5, float(head[1] - tack[1]), sw, laterale=True, punti=False)
            s.cima(tack, head + V(0, .1, .0) if False else head, .010); None if any(k.startswith(f"{s.alberi.index(fm)}q") for k in s.vele) else s.cima(head, (0, mix(foot, ft[1], min(.96, .92 - i * .14 + .03)), ft[2] + .03), .010); cl = F(np.array(-1.), np.array(0.)); t = .87; b = s.scafo(t, float(s.ponte_a(t)) + s.rail, -1); s.cima(cl, b + V(.05, .03, 0), .010)
        if s.look.get('spritsail'):
            q = s.su_bompresso(.62); half = s.B * .72; r = .04; yv = q[1] - s.r_bompresso(.62) - r - .01; s.pennone((-half - .1, yv, q[2]), (half + .1, yv, q[2]), r, r * .55)
            pos = lambda x, y: pt(x * half * mix(.9, 1, y), yv - .05 - (1 - y) * .92, q[2] + .035 + (1 - y) * .03); s.vela('civada', pos, lambda x, y: (y > .999) | ((y < .001) & (np.abs(x) > .999)), (0, 0, 1), lambda x, y: 1 + .03 * np.minimum(1, (1 - y) * 2.5), 6, 1.0, lambda x, y: np.cos(x * 1.4) * np.sin(clamp(y * .9 + .1) * np.pi).clip(0), punti=False)
            for e in (-1, 1): s.cima((e * half, yv, q[2]), s.su_bompresso(.9), .008); s.cima(s.vele['civada'][0, 0 if e < 0 else -1], s.scafo(.93, s.ponte, e), .008)
        if s.liv >= 6:
            b = s.dietro(0, s.tetto, .03); e = b + V(0, 1.5, -.3); c.tubo([b - V(0, .2, 0), e], [.035, .02], rgb(ALBERO), LEGNO, 12 if A else 4, dove='alberi')

    def tutto(s):
        # l'ordine conta: i pezzi più bassi per primi
        s.varchi = {}; s.fianchi(); s.cornicione_vetri()
        if s.liv > 1:
            s.tavolato(s.fine_poppa(0) if s.poppa else 0, s.inizio_prua(0) if s.prua else 1, 0); s.coperta()
            for k in range(1, s.poppa + 1): s.tavolato(0, s.fine_poppa(k - 1) + .02 / s.L, k); s.paratia(s.fine_poppa(k - 1), k, 1)
            for k in range(1, s.prua + 1): a = s.inizio_prua(k - 1); s.tavolato(a - (float(s.slancio(a, s.ponte + k * PIANO)) + .03) / s.L, 1, k, muro=a); s.paratia(s.inizio_prua(k - 1), k, -1)
        else: s.coperta()
        s.specchio(); s.cannoni(); s.ruota(); s.attrezza()
