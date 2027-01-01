"""Cavallo, asino e gabbiano. Il corpo è scolpito muscolo per muscolo attorno allo scheletro, e lo scheletro cammina.

Misure: cavallo da tiro 1,56 m al garrese, asino 1,15 m, gabbiano sghignazzante 1,05 m di apertura."""
import math
import numpy as np
from forme import *
from scultura import Creta, dirada, vicini

PELO, CRINE = 21, 26
su = V(0, 1, 0)
S_ = lambda x: x * V(-1, 1, 1)

class Ossa:
    """Le giunture a riposo (lato sinistro, x > 0) e come si muovono in un passo."""
    def __init__(s, asino):
        s.asino = asino
        # tutto nelle misure del cavallo; l'asino si rimpicciolisce alla fine
        s.g = dict(spalla=V(.15, 1.13, .60), gomito=V(.165, .93, .43), carpo=V(.165, .505, .47), nodo=V(.16, .165, .47), zoccolo=V(.16, .0, .545), anca=V(.13, 1.27, -.50), grassella=V(.205, .97, -.36), garretto=V(.17, .565, -.74), nodo2=V(.16, .175, -.715), zoccolo2=V(.16, .0, -.635), collo=V(0, 1.30, .50), nuca=V(0, 1.93, 1.10) if not asino else V(0, 1.86, 1.08), muso=V(0, 1.47, 1.46) if not asino else V(0, 1.38, 1.42), coda=V(0, 1.47, -.80))
    passo = 1.34
    def zampa(s, p, dietro):
        """Dove stanno le giunture della zampa sinistra nel momento `p` del passo."""
        g = s.g; p %= 1; duty = .62; L = s.passo * duty; z0 = g['zoccolo2' if dietro else 'zoccolo'][2] + (.02 if dietro else -.03)
        if p < duty: t = p / duty; z = L * (.5 - t); y = 0.; piega = -.10 + .45 * smooth(.80, 1, t); y = .06 * smooth(.88, 1, t) * 0
        else: t = (p - duty) / (1 - duty); e = t - math.sin(2 * math.pi * t) / (2 * math.pi) * .75; z = L * (e - .5); y = (.095 if dietro else .125) * math.sin(math.pi * t ** .85) ** 1.3; piega = .35 + .75 * math.sin(math.pi * min(1, t * 1.25)) if t < .8 else .35 + .75 * math.sin(math.pi) * 0; piega = (.35 * (1 - t) - .10 * t) + .85 * math.sin(math.pi * t) ** 1.2 * (1 - t * .5)
        zoc = V(.16, y, z0 + z); a, b = (g['nodo2'], g['zoccolo2']) if dietro else (g['nodo'], g['zoccolo']); v = a - b; c, q = math.cos(-piega), math.sin(-piega); v = V(v[0], v[1] * c - v[2] * q, v[1] * q + v[2] * c)
        # quando lo zoccolo si inclina la punta resta a terra
        nodo = zoc + v + V(0, .05 * max(0, piega), 0); sw = z / L * 2
        if dietro:
            an = g['anca'] + V(0, 0, 0); f = g['grassella'] - g['anca']; w = sw * .30 + y * 1.3; c, q = math.cos(w), math.sin(w); gr = an + V(f[0], f[1] * c + abs(f[1]) * 0 - f[2] * q * -0 + (-f[2] * q) * 0, 0) if False else an + V(f[0], f[1] * c + f[2] * q * -1 * 0 + f[2] * q, f[2] * c - f[1] * q); m = gr; l1 = np.linalg.norm(g['garretto'] - g['grassella']); l2 = np.linalg.norm(g['nodo2'] - g['garretto']); verso = -1; prima = [an, gr]
        else:
            sp = g['spalla'] + V(0, .015 * sw, .05 * sw); f = g['gomito'] - g['spalla']; w = sw * .20 + y * 1.4; c, q = math.cos(w), math.sin(w); m = sp + V(f[0], f[1] * c + f[2] * q, f[2] * c - f[1] * q); l1 = np.linalg.norm(g['carpo'] - g['gomito']); l2 = np.linalg.norm(g['nodo'] - g['carpo']); verso = 1; prima = [sp, m]
        d = nodo - m; D = np.linalg.norm(d); mas = (l1 + l2) * .9995
        if D > mas: nodo = m + d / D * mas; zoc = nodo - v - V(0, .05 * max(0, piega), 0); d = nodo - m; D = mas
        cosA = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D); h = l1 * math.sqrt(max(0, 1 - cosA ** 2)); k = m + d / D * l1 * cosA; perp = unit(V(0, d[2], -d[1])); perp = perp if perp[2] * verso > 0 else -perp; mezzo = k + perp * h
        return prima + [mezzo, nodo, zoc]
    def riposo(s):
        g = s.g; return [g['spalla'], g['gomito'], g['carpo'], g['nodo'], g['zoccolo']], [g['anca'], g['grassella'], g['garretto'], g['nodo2'], g['zoccolo2']]

def telaio(a, b, lato=V(1, 0, 0)): y = unit(b - a); z = unit(np.cross(lato, y)); return np.stack([np.cross(y, z), y, z], 1)
def moto(a0, b0, a1, b1): R = telaio(a1, b1) @ telaio(a0, b0).T; return R, a1 - R @ a0
def gira(R, c): return R, c - R @ c
def rotx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def roty(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

class Bestia:
    def __init__(s, A, asino=False, manto='baio', finimenti=True, seme=1):
        s.A, s.asino, s.manto = A, asino, manto; s.o = Ossa(asino); s.c = c = Cantiere(seme); s.r = np.random.RandomState(seme); s.cr = s.creta(); s.scala = .735 if asino else 1.
        fitto = .0085 if A else .016; P, N, F = s.cr.pelle(fitto, s.dettagli if A else None)
        if not A: Q, T = dirada(P, F, 1500 if not asino else 1500); N = N[vicini(Q, P)]; P = Q; F = np.c_[T, T[:, 2]]
        gambe = P[:, 1] < .92; G = np.where(gambe[:, None], np.stack([P[:, 0] + P[:, 2], P[:, 1]], 1), np.stack([P[:, 1] - np.abs(P[:, 0]), -P[:, 2]], 1)); c.metti(P, N, F, s.colore(P, N), G, PELO, dove='corpo'); s.P, s.N = P, N
        s.zoccoli(); s.occhi(); s.crini(); (s.pelo() if A else None)
        if finimenti: s.finimenti()
        s.pesi()
    # --- la forma ---
    def creta(s):
        c = Creta(); g = s.o.g; as_ = s.asino; o = c.osso; u = c.uovo
        # tronco: torace profondo, ventre che risale, groppa
        gar, gro = (.0, .0) if not as_ else (-.035, -.005)
        u((0, 1.20, .30), (.255, .325, .36), .08); u((0, 1.18, .0), (.285, .285, .44), .10); u((0, 1.20, -.28), (.262, .262, .36), .10); u((0, 1.27, -.55), (.245, .26, .32), .10)
        o((0, 1.40, .50), (0, 1.475 + gar, .26), .06, .075, (.8, 1, 1), .10); o((0, 1.475 + gar, .26), (0, 1.41, -.10), .072, .085, (1, 1, 1), .10); o((0, 1.41, -.10), (0, 1.455 + gro, -.50), .085, .09, (1.2, 1, 1), .10); o((0, 1.44, -.5), (0, 1.40, -.78), .09, .05, (1.1, 1, 1), .09)
        u((0, 1.06, .60), (.17, .19, .17), .08)  # petto
        n = len(c.f)
        # spalla, braccio, avambraccio
        o((.10, 1.42, .34), (.165, 1.13, .60), .075, .095, (.62, 1, 1), .07); u((.175, 1.02, .47), (.085, .16, .13), .07); u((.115, 1.05, .66), (.075, .11, .085), .06)
        a, b, k, z = g['gomito'], g['carpo'], g['nodo'], g['zoccolo']
        o(a + V(0, .02, .0), a * .45 + b * .55, .092, .062, (.82, 1, 1), .06); o(a * .7 + b * .3 + V(.012, 0, .035), b + V(0, .08, .012), .055, .038, (.9, 1, 1), .04); o(a * .5 + b * .5, b + V(0, .03, 0), .058, .046, (.88, 1, 1), .04); u(b + V(0, 0, .006), (.046, .062, .050), .03); u(b + V(0, -.01, -.045), (.026, .035, .022), .03)
        o(b, k + V(0, .03, .008), .036, .031, (.84, 1, 1), .03); o(b + V(0, -.05, -.034), k + V(0, .03, -.032), .017, .019, (1, 1, 1), .022); u(k, (.041, .044, .047), .03); u(k + V(0, -.02, -.04), (.026, .034, .024), .03); o(k, z + V(0, .075, -.02), .037, .040, (1, 1, 1), .03); o(z + V(0, .085, -.012), z + V(0, .078, -.018), .050, .052, (1.05, .5, 1.1), .02)
        # groppa, coscia, gamba
        a, b, h, k, z = g['anca'], g['grassella'], g['garretto'], g['nodo2'], g['zoccolo2']
        u((.12, 1.33, -.42), (.09, .10, .16), .08); u((.135, 1.18, -.55), (.115, .22, .22), .08); o((.13, 1.25, -.70), (.155, .86, -.62), .105, .062, (.85, 1, 1), .07); o((.135, 1.16, -.45), b + V(-.01, .02, 0), .125, .085, (.80, 1, 1), .07); u(b + V(-.01, 0, .02), (.055, .075, .06), .05)
        o(b + V(-.02, -.02, -.05), h + V(0, .14, .06), .098, .052, (.72, 1, 1), .06); o(b * .5 + h * .5 + V(0, .06, -.08), h + V(0, .07, -.045), .040, .018, (.7, 1, 1), .04); o(h + V(0, .15, .065), h + V(0, .0, .012), .042, .046, (.84, 1, 1), .035); u(h + V(0, .035, -.045), (.026, .040, .028), .035); u(h + V(0, -.01, .0), (.043, .058, .052), .03)
        o(h + V(0, -.03, .0), k + V(0, .03, .006), .042, .033, (.80, 1, 1), .03); o(h + V(0, -.03, -.044), k + V(0, .03, -.034), .020, .019, (1, 1, 1), .022); u(k, (.042, .046, .048), .03); u(k + V(0, -.02, -.04), (.026, .034, .024), .03); o(k, z + V(0, .075, -.02), .038, .041, (1, 1, 1), .03); o(z + V(0, .085, -.012), z + V(0, .078, -.018), .050, .052, (1.05, .5, 1.1), .02)
        c.specchio(n)
        # collo: alto e stretto, con la gola e la cresta
        nu, mu = g['nuca'], g['muso']; sp = .82 if as_ else 1.; o((0, 1.22, .50), (0, 1.52, .80), .175, .135, (.66, 1, 1), .10); o((0, 1.50, .78), nu + V(0, -.10, -.03), .135, .088, (.62, 1, 1), .07); o((0, 1.44, .42), (0, 1.76, .82), .055, .055, (.6, 1, 1), .10); o((0, 1.74, .80), nu + V(0, -.02, -.05), .055, .045, (.7, 1, 1), .07); o((0, 1.10, .68), (0, 1.55, .98), .075, .055, (.8, 1, 1), .08)
        # testa: fronte larga, canna del naso, ganasce, labbra
        d = unit(mu - nu); q = V(0, d[2], -d[1]); q = q if q[1] > 0 else -q; pt = lambda t, h=0., x=0.: nu + (mu - nu) * t + q * h + V(x, 0, 0); s.testa = (nu, mu, d, q, pt); gr = 1.0 if not as_ else 1.06
        o(pt(.02, -.03), pt(.24, .0), .078, .088 * gr, (.92, 1, 1), .05); o(pt(.22, .015), pt(.62, .020), .074 * gr, .050, (.90, 1, 1), .05); o(pt(.60, .012), pt(.92, .0), .053, .050, (.92, 1, 1), .04); u(pt(.93, -.012), (.052, .050, .058), .035); u(pt(.96, -.035), (.040, .030, .045), .025); u(pt(.90, -.065), (.034, .026, .045), .022); o(pt(.36, -.095), pt(.82, -.052), .038, .026, (.9, 1, 1), .045)
        n = len(c.f); u(pt(.20, -.075, .040), (.034, .072, .078), .04); o(pt(.23, .035, .062), pt(.33, .040, .060), .024, .020, (1, 1, 1), .025); o(pt(.36, -.015, .062), pt(.60, -.010, .046), .015, .010, (1, 1, 1), .03)
        o(pt(.925, .005, .040), pt(.955, -.008, .040), .021, .017, (1, 1, 1), .02); o(pt(.945, .004, .064), pt(.965, -.012, .060), .012, .009, (1, 1, 1), .010, togli=True); u(pt(.262, .018, .082), (.022, .021, .024), .012, togli=True)
        # orecchie: corte e puntute, o lunghe
        L = .155 if not as_ else .33; e0 = pt(-.02, .055, .045); an = V(.30 if not as_ else .42, 1, .10 if not as_ else -.02); e1 = e0 + unit(an) * L; em = e0 + unit(an) * L * .42 + V(.010, 0, 0); s.orecchio = (e0, em, e1); w = 1. if not as_ else 1.35
        o(e0, em, .024 * w, .031 * w, (1, 1, .62), .025); o(em, e1, .031 * w, .006, (1, 1, .55), .015); o(e0 + V(.004, .02, .022 * w), em * .5 + e1 * .5 + V(0, 0, .024 * w), .014 * w, .006, (1, 1, 1), .012, togli=True)
        c.specchio(n); o(pt(1.05, -.052, -.03), pt(1.05, -.052, .03), .005, .005, (1, 1, 1), .006, togli=True); o(pt(1.02, -.050, .034), pt(.86, -.046, .046), .005, .003, (1, 1, 1), .006, togli=True); o(pt(1.02, -.050, -.034), pt(.86, -.046, -.046), .005, .003, (1, 1, 1), .006, togli=True)
        o((0, 1.42, -.80), (0, 1.33, -.91), .045, .034, (1, 1, 1), .04); return c
    def dettagli(s, P):
        """Vene, tendini e fasci di muscoli: millimetri che da vicino si vedono."""
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; m = np.sin(z * 31 + y * 9 + x * 14) * np.sin(y * 17 - z * 6) * .0016; cost = np.sin(z * 58) * np.exp(-((z + .02) / .20) ** 2) * np.exp(-((y - 1.17) / .13) ** 2) * .0020; return m + cost
    # --- i colori ---
    def colore(s, P, N):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; nu, mu, d, q, pt = s.testa; t = ((P - nu) @ d) / np.linalg.norm(mu - nu); testa = (z > .95) & (y > 1.2); n = np.sin(z * 5.1 + y * 3) * .5 + np.sin(y * 7.7 - z * 4 + x * 6) * .5
        base, scuro, chiaro = {'baio': (0x7a4426, 0x1a120d, 0x9a6238), 'grigio': (0xcfc8bc, 0x55534f, 0xe6e1d6), 'asino': (0x8c8279, 0x3a332d, 0xd8cfc0)}[s.manto]; base, scuro, chiaro = map(rgb, (base, scuro, chiaro)); C = np.tile(base, (len(P), 1)); mesc = lambda k, a: C + (a - C) * np.clip(k, 0, 1)[:, None]
        C = mesc(.35 * smooth(.2, 1., n), chiaro) if s.manto != 'asino' else C; C = mesc(.45 * smooth(1.12, .92, y) * smooth(.12, .05, x) * (y > .8), chiaro); C = mesc(.35 * smooth(1.40, 1.50, y) * (z < .6), scuro)
        if s.manto == 'baio': C = mesc(smooth(.72, .52, y + n * .03), scuro)
        if s.manto == 'grigio':  # le mele del mantello
            r = np.random.RandomState(4); K = np.stack([r.uniform(-.3, .3, 260), r.uniform(.85, 1.5, 260), r.uniform(-.9, .75, 260)], 1); e = np.full(len(P), 9.)
            for k in K: e = np.minimum(e, np.linalg.norm(P - k, axis=1))
            C = mesc(.55 * smooth(.035, .075, e) * smooth(.9, 1.1, y) * (z < .8), rgb(0x8f8a84)); C = mesc(.75 * smooth(.75, .5, y), scuro)
        if s.manto == 'asino':
            C = mesc(smooth(1.05, .93, y) * smooth(.24, .10, x) * (y > .80), chiaro); C = mesc(.8 * smooth(.022, .012, x) * (y > 1.38) * (z < .5), scuro); C = mesc(.8 * smooth(.028, .016, np.abs(z - .36 - (1.4 - y) * .18)) * (y > 1.12) * (z > .2), scuro); C = mesc(.5 * smooth(.40, .2, y), chiaro)
        C = mesc(testa * smooth(.70, .92, t + n * .03) * (1. if s.manto != 'asino' else 0), rgb(0x2a211c) if s.manto == 'baio' else rgb(0x5a5450)); 
        if s.manto == 'asino': C = mesc(testa * smooth(.62, .74, t), rgb(0xe4dccd)); C = mesc(testa * smooth(.95, 1.0, t), rgb(0x4a423c)); oc = np.linalg.norm(P * V(1, 1, 1) - V(0, 0, 0) - np.where(P[:, :1] > 0, 1, -1) * V(.082, 0, 0) - pt(.262, .018), axis=1); C = mesc(testa * smooth(.055, .030, oc), rgb(0xe4dccd))
        if s.manto == 'baio': st = np.abs(((P - pt(.30, .09)) @ q)); C = mesc(testa * smooth(.030, .016, np.hypot(P[:, 0], (t - .27) * .45)) * (((P - nu) @ q) > .03), rgb(0xf0e8da)); C = mesc(smooth(.30, .22, y + n * .012) * (P[:, 0] > 0) * (z < 0), rgb(0xe8dfcf))
        e0, em, e1 = s.orecchio; C = mesc(testa * smooth(e1[1] - (.05 if not s.asino else .10), e1[1], y), scuro); nar = np.linalg.norm(P * V(1, 1, 1) - np.where(P[:, :1] > 0, 1, -1) * V(.062, 0, 0) - pt(.955, -.004), axis=1); C = mesc(smooth(.024, .010, nar), rgb(0x120c0a)); return C
    # --- ciò che si aggiunge ---
    def specchiato(s, f): f(1); f(-1)
    def zoccoli(s):
        for z in (s.o.g['zoccolo'], s.o.g['zoccolo2']):
            for e in (1, -1):
                n = 28 if s.A else 8; a = np.linspace(0, 2 * np.pi, n + 1); st = .80 if s.asino else 1.; prof = [(.0, 1.0), (.012, 1.0), (.072, .82), (.090, .78)]; o = z * V(e, 1, 1); G = np.stack([np.stack([o[0] + np.sin(a) * .066 * st * k, 0 * a + y, o[2] - .012 - (y / .09) * .035 + np.where(np.cos(a) > 0, np.cos(a) * .078, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7 * .055) * k], -1) for y, k in prof]); righe = (.85 + .15 * np.sin(np.linspace(0, 40, 4)))[:, None, None]; s.c.griglia(G, rgb(0x3a3029) * np.array([.6, .9, 1.1, .7])[:, None, None] * np.ones((4, n + 1, 1)), 0, N=unit(np.stack([np.sin(a), .25 + 0 * a, np.cos(a)], -1))[None] * np.ones((4, 1, 1)), dove='zoccoli'); s.c.metti(np.r_[[V(o[0], .002, o[2])], G[0]], np.tile(-su, (n + 2, 1)), np.array([(0, 2 + k, 1 + k, 1 + k) for k in range(n)]), rgb(0x2a221c), np.zeros((n + 2, 2)), 0, dove='zoccoli')
    def occhi(s):
        nu, mu, d, q, pt = s.testa
        for e in (1, -1): s.c.palla(pt(.262, .016, .070 * e), (.0262, .0245, .027), rgb(0x140b07), 4 if s.A else 0, 26 if s.A else 6, dove='occhi'); (s.c.tubo([pt(.225, .012, .083 * e), pt(.262, .042, .094 * e), pt(.300, .014, .080 * e)], [.004, .0065, .004], rgb(0x2a1c14), 0, 8, dove='occhi') if s.A else None)
    def cresta(s, n):
        """La linea della criniera, dal garrese alla fronte."""
        t = np.linspace(0, 1, n); nu, mu, d, q, pt = s.testa; K = np.array([(0, 1.50, .36), (0, 1.62, .56), (0, 1.81, .80), nu + V(0, .055, -.05), pt(.10, .095)]); k = np.linspace(0, 1, 5); C = np.stack([np.interp(t, k, K[:, j]) for j in range(3)], 1)
        for _ in range(3): C[1:-1] = C[1:-1] * .5 + (C[:-2] + C[2:]) * .25
        # appoggiata sulla pelle
        for i in range(n): h = np.linspace(-.12, .12, 97); f = s.cr.campo(C[i] + su * h[:, None]); j = np.where(f < 0)[0]; C[i, 1] += h[j[-1]] if len(j) else 0
        return C
    def cade(s, p, v, L, n, r):
        """Una ciocca che parte e ricade appoggiandosi al corpo."""
        Q = [p]; q = p.copy(); w = v.copy(); ds = L / (n - 1)
        for _ in range(n - 1):
            w = unit(w + V(0, -.55, 0) * ds * 12); q = q + w * ds; f = s.cr.campo(q[None])[0]
            if f < .010: g = np.array([s.cr.campo((q + e)[None])[0] - f for e in np.eye(3) * .004]); q = q + unit(g) * (.010 - f); w = unit(q - Q[-1])
            Q.append(q.copy())
        return np.array(Q)
    def ciocca(s, Q, largo, tinta, fuori, dove):
        T = unit(np.gradient(Q, axis=0)); n = len(Q); t = np.linspace(0, 1, n); L = unit(np.cross(T, fuori)); 
        if s.A:
            for _ in range(int(26 * largo / .05)): o = s.r.uniform(-1, 1) * largo * .5; h = s.r.uniform(-.004, .008); K = Q + L * (o * (1 - t * .35) + .006 * np.sin(t * 5 + s.r.rand() * 6))[:, None] + fuori * h; K = K[: max(4, int(n * s.r.uniform(.72, 1)))]; w = .0021 * np.ones(len(K)); w[-2:] = .0008; s.c.tubo(K, w, tinta * s.r.uniform(.6, 1.5), CRINE, 3, tappi=False, dove=dove)
        else: P = np.stack([Q - L * largo * .5, Q + L * largo * .5], 1); s.c.griglia(P, tinta * 1.25 * np.linspace(.8, 1.1, n)[:, None, None] * np.ones((1, 2, 1)), CRINE, N=np.repeat(unit(np.zeros((n, 3)) + fuori + su * .3)[:, None], 2, 1), grana=np.stack(np.meshgrid([.02, .98], .03 + t * .93), -1), dove=dove)
    def crini(s):
        r = s.r; nero = {'baio': rgb(0x17100c), 'grigio': rgb(0x77726b), 'asino': rgb(0x3a322b)}[s.manto]; n = (150 if s.A else 20); C = s.cresta(n)
        if not s.asino:
            for i in range(n):
                q = i / (n - 1)
                if q > .93: continue
                L = (.30 + .10 * math.sin(q * 3.1)) * r.uniform(.8, 1.15); Q = s.cade(C[i] + V(0, .004, 0), unit(V(.9, .12 if s.A else .55, r.uniform(-.25, .1))), L, 14 if s.A else 5, r); s.ciocca(Q, .03 if s.A else .085, nero, V(1, 0, 0), 'crini')
                if s.A and i % 2: s.ciocca(s.cade(C[i], unit(V(.75, .38, r.uniform(-.2, .1))), L * .8, 20, r), .03, nero, V(1, 0, 0), 'crini')
            pt = s.testa[4]
            for i in range(9 if s.A else 2): s.ciocca(s.cade(pt(.03, .09, r.uniform(-.02, .02) if s.A else 0), unit(s.testa[2] * .8 + su * .3 + V(r.uniform(-.2, .2), 0, 0)), r.uniform(.15, .22), 10 if s.A else 4, r), .022 if s.A else .06, nero, unit(s.testa[3]), 'crini')
        else:  # criniera dritta e ruvida
            if s.A:
                for i in range(5200): q = r.rand() ** .9 * .97; p = np.array([np.interp(q, np.linspace(0, 1, n), C[:, j]) for j in range(3)]) + V(r.normal(0, .009), -.004, 0); v = unit(V(r.normal(0, .16), 1, r.normal(-.35, .12))); L = .072 * math.sin(3.1 * min(1, q * .85 + .12)) * r.uniform(.8, 1.1); s.c.tubo([p, p + v * L * .5, p + v * L + V(0, -.002, -.006)], [.0017, .0014, .0005], nero * r.uniform(.6, 1.7), CRINE, 3, tappi=False, dove='crini')
            else:
                k = np.linspace(0, n - 1, 8).astype(int); H = V(0, .075, -.03) * np.sin(3.1 * np.clip(np.linspace(0, 1, 8) * .85 + .1, 0, 1))[:, None]
                for e in (1, -1): s.c.griglia(np.stack([C[k] + V(.014 * e, -.01, 0), C[k] + H], 1), np.stack([nero, nero * 1.7])[None] * np.ones((8, 1, 1)), PELO, N=np.repeat(unit(V(e, .4, 0))[None, None], 8, 0) * np.ones((1, 2, 1)), dove='crini')
        co = s.o.g['coda'] + V(0, -.12, -.095)
        if not s.asino:
            for i in range(46 if s.A else 5): a = i * 2.4 if s.A else i * 1.2566; o = V(math.cos(a), 0, math.sin(a)) * .018; L = r.uniform(.70, .88); t = np.linspace(0, 1, 18 if s.A else 6); Q = co + o + np.stack([o[0] * 2.4 * np.sin(t * 2.6), -L * t ** 1.15 + .03 * np.sin(t * 3), -.085 * np.sin(np.minimum(1, t * 2.2) * 1.57) + o[2] * 2.4 * np.sin(t * 2.6)], 1); s.ciocca(Q, .055 if s.A else .15, nero, unit(o + V(0, 0, -.004)), 'coda')
        else:
            t = np.linspace(0, 1, 20 if s.A else 4); Q = co + np.stack([0 * t, -.48 * t, -.035 * np.sin(t * 1.6)], 1); s.c.tubo(Q, .024 - .012 * t, rgb(0x8c8279), PELO, 14 if s.A else 5, dove='coda')
            for i in range(26 if s.A else 3): a = i * 2.4 if s.A else i * 1.05; o = V(math.cos(a), 0, math.sin(a)) * .010; L = r.uniform(.22, .30); t = np.linspace(0, 1, 12 if s.A else 3); s.ciocca(Q[-1] + V(0, .05, 0) + o + np.stack([o[0] * 2 * np.sin(t * 2.6), -L * t, o[2] * 2 * np.sin(t * 2.6)], 1), .035 if s.A else .085, nero, unit(o), 'coda')
    def pelo(s):
        """Il pelo corto, steso nel suo verso."""
        r = s.r; n = 190000; i = r.randint(len(s.P), size=n); P, N = s.P[i], s.N[i]; giu = np.where((P[:, 1] < .95)[:, None], V(0, -1, -.1), np.where((P[:, 2] > .95)[:, None], s.testa[2], V(0, -.45, -1))); T = giu - N * (giu * N).sum(1, keepdims=True); T = unit(unit(T) + r.normal(0, .16, P.shape) + N * .22); C = s.colore(P, N) * r.uniform(.72, 1.30, n)[:, None]; sotto = P + r.normal(0, .003, P.shape); lung = .011 * r.uniform(.7, 1.2, n) * (1.4 if s.asino else 1)
        lung = lung * np.where(np.linalg.norm(P * V(0, 1, 1) - s.testa[4](.95), axis=1) < .10, .3, 1); m = np.array([(-.075, 0, 0), (.075, 0, 0), (.05, .6, .03), (0, 1, .10)]), np.tile(V(0, 0, 1), (4, 1)), np.array([(0, 1, 2, 3)]), np.zeros((4, 2)); L = unit(np.cross(T, N)); s.c.stampa(m, np.stack([L, T, N], -1) * lung[:, None, None], sotto, C, PELO, N=N, dove='pelo')
    # --- i finimenti: collare imbottito, sottopancia, reggi-tiro, briglia ---
    def giro(s, o, n, u, m=40, fuori=.0, arco=(0, 6.2832), massimo=9.):
        """Una cinghia: da `o`, nel piano perpendicolare a `n`, la pelle in ogni direzione."""
        n = unit(n); u = unit(u - n * (u @ n)); w = np.cross(n, u); a = np.linspace(*arco, m + 1); D = u * np.cos(a)[:, None] + w * np.sin(a)[:, None]; q = np.linspace(.0, .62, 156); f = s.cr.campo(o + D[:, None] * q[None, :, None]); k = np.where(f > 0, np.arange(156)[None], 999).min(1); k = np.clip(k, 1, 155); f1, f0 = f[np.arange(m + 1), k], f[np.arange(m + 1), k - 1]; R = q[k - 1] + (q[k] - q[k - 1]) * (-f0 / np.where(np.abs(f1 - f0) < 1e-9, 1, f1 - f0)).clip(0, 1); R = np.minimum(R, massimo); return o + D * (R + fuori)[:, None], D
    def cinghia(s, Q, D, largo, asse, tinta=0x4a2c18, spesso=.006, dove='finimenti'):
        asse = unit(asse); e = asse * largo * .5; P = np.stack([Q - e - D * .006, Q - e + D * spesso, Q + D * spesso * 1.3, Q + e + D * spesso, Q + e - D * .006], 1) if s.A else np.stack([Q - e + D * .002, Q + D * (spesso + .006), Q + e + D * .002], 1); run = np.r_[0, np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()]; m = P.shape[1]; s.c.griglia(P, rgb(tinta) * (np.array([.5, .85, 1, .85, .5]) if s.A else np.array([.8, 1, .8]))[None, :, None] * np.ones((len(P), 1, 1)), 0, N=np.repeat(D[:, None], m, 1) + np.linspace(-.5, .5, m)[None, :, None] * asse, dritto=True, dove=dove)
        if s.A:
            for k in range(0, int(run[-1] / .012)): t = k * .012; j = np.array([np.interp(t, run, Q[:, i]) for i in range(3)]); d = np.array([np.interp(t, run, D[:, i]) for i in range(3)]); g = np.array([np.interp(t + .007, run, Q[:, i]) for i in range(3)]); [s.c.tubo([j + asse * x * largo * .38 + d * (spesso + .001), g + asse * x * largo * .38 + d * (spesso + .001)], .0011, rgb(0xc8b48c), 0, 4, dove=dove) for x in (-1, 1)]
    def finimenti(s):
        A = s.A; m = 56 if A else 12; K = 0x4a2c18
        # il collare: un cuscino di cuoio attorno alla base del collo, con le staffe di legno e ferro
        o, n = V(0, 1.33, .60), unit(V(0, .62, 1)); Q, D = s.giro(o, n, su, m, .030); s.c.tubo(Q, .046, rgb(0x5a3620), 0, 16 if A else 5, tappi=False, dove='finimenti'); Q2, D2 = s.giro(o + n * .035, n, su, m, .058); s.c.tubo(Q2, .015, rgb(0x8a5a30), LEGNO, 12 if A else 4, tappi=False, dove='finimenti')
        for e in (1, -1):
            if A:
                for h in (.16, -.05): p = min(Q2, key=lambda q: abs(q[1] - (1.30 + h)) + (0 if q[0] * e > 0 else 9)); s.c.palla(p + V(e * .012, 0, 0), .017, rgb(0xb08a3a), ORO, 14, dove='finimenti')
        # sella, sottopancia, imbraca
        Q, D = s.giro(V(0, 1.20, .16), V(0, 0, 1), su, m); s.cinghia(Q, D, .070, (0, 0, 1)); q = np.abs(np.arctan2(D[:, 0], D[:, 1])) < .75; Qs, Ds = s.giro(V(0, 1.20, .16), V(0, 0, 1), su, 24 if A else 6, .010, (-.75, .75)); s.cinghia(Qs, Ds, .15, (0, 0, 1), 0x6a4226, .022)
        Q, D = s.giro(V(0, 1.14, -.55), V(0, 1, .0), V(1, 0, .0), 40 if A else 10, 0., (-2.55, 2.55) if False else (-.25, 3.39)); f = Q[:, 2] < .4; s.cinghia(Q, D, .055, (0, 1, 0)); 
        Q, D = s.giro(V(0, 1.20, -.52), V(0, 0, 1), su, 30 if A else 8, 0., (-1.62, 1.62)); s.cinghia(Q, D, .035, (0, 0, 1))
        # la schiena, dal collare alla coda
        z = np.linspace(.40, -.72, 50 if A else 8); Q = np.array([s.giro(V(0, 1.2, k), V(0, 0, 1), su, 2, 0, (0, .001))[0][0] for k in z]); s.cinghia(Q, np.tile(su, (len(z), 1)), .035, (1, 0, 0))
        for e in (1, -1):  # le tirelle
            a = min(Q2, key=lambda q: abs(q[1] - 1.17) + (0 if q[0] * e > 0 else 9)); zz = np.linspace(a[2], -.98, 40 if A else 6); y = np.linspace(a[1], 1.02, len(zz)); x = []
            for k, h in zip(zz, y):
                q, d = s.giro(V(0, h, k), V(0, 1, 0), V(e, 0, 0), 2, .012, (0, .001)); x.append(max(.18, abs(q[0][0])) if k > -.82 else x[-1])
            x = np.maximum.accumulate(np.array(x)[::-1])[::-1] if False else np.array(x)
            for _ in range(6): x[1:-1] = np.maximum(x[1:-1], (x[:-2] + x[2:]) * .5)
            T = np.stack([e * x, y, zz], 1); s.cinghia(T, np.tile(V(e, 0, 0), (len(zz), 1)), .034, (0, 1, 0), 0x3f2614)
        # briglia: capezza, frontalino, morso, paraocchi
        nu, mu, d, q, pt = s.testa; an = 28 if A else 8
        for t, w in ((.70, .020), (.13, .022)): Q, D = s.giro(pt(t, -.02), d, q, an, .002, massimo=.15); s.cinghia(Q, D, w, d, K, .004, 'briglia')
        for e in (1, -1):
            k = np.linspace(.13, .84, 24 if A else 5); Q = np.array([s.giro(pt(t, -.022), d, V(e, 0, 0), 2, .003, (0, .001))[0][0] for t in k]); s.cinghia(Q, np.tile(V(e, 0, 0), (len(k), 1)), .018, q, K, .004, 'briglia'); an_ = np.linspace(0, 6.2832, 24 if A else 7); c0 = Q[-1] + V(e * .008, 0, 0); s.c.tubo(c0 + d * (np.cos(an_) * .026)[:, None] + q * (np.sin(an_) * .026)[:, None], .0045, rgb(0x8d8f94), FERRO, 10 if A else 3, tappi=False, dove='briglia')
    # --- lo scheletro muove tutto ---
    def pesi(s):
        g = s.o.g; dav, die = s.o.riposo(); S = [(V(0, 1.2, .35), V(0, 1.25, -.6), .30), (g['collo'], g['nuca'] + V(0, -.07, -.05), .15), (g['nuca'], g['muso'], .095), (g['coda'], g['coda'] + V(0, -.95, -.12), .09)]; s.lato = [0, 0, 0, 0]
        for e in (1, -1):
            for J, rr in ((dav, (.10, .085, .045, .04)), (die, (.16, .10, .05, .04))):
                for i in range(4): S.append((J[i] * V(e, 1, 1), J[i + 1] * V(e, 1, 1), rr[i])); s.lato.append(e)
        s.segm = S; s.W = {}
        for k, q in s.c.pezzi.items():
            P = np.concatenate(q['P']); W = np.zeros((len(P), len(S)))
            for i, (a, b, r) in enumerate(S):
                ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); d = np.linalg.norm(P - a - t[:, None] * ab, axis=1) / r; W[:, i] = 1 / (d + .15) ** 7
                if s.lato[i]: W[:, i] *= smooth(-.03, .03, P[:, 0] * s.lato[i])
                if i == 3: W[:, i] *= smooth(-.86, -.93, P[:, 2])
                if i == 2: W[:, i] *= smooth(.86, .98, P[:, 2])
            if k[0] == 'coda': W[:] = 0; W[:, 3] = 1
            if k[0] in ('occhi', 'briglia'): W[:] = 0; W[:, 2] = 1
            s.W[k] = W / W.sum(1, keepdims=True)
        s.fermo = {k: (np.concatenate(q['P']), np.concatenate(q['N'])) for k, q in s.c.pezzi.items()}
    def posa(s, p, cammina=1.):
        """Mette la bestia nel momento `p` del passo."""
        o = s.o; g = o.g; tau = 2 * math.pi; bob = -.012 * math.cos(p * tau * 2 + .6) * cammina; M = [None] * len(s.segm); tr = gira(roty(.012 * math.sin(p * tau)), V(0, 1.2, 0)); M[0] = (tr[0], tr[1] + V(0, bob, 0)); a = .055 * math.sin(p * tau * 2 + 1.2) * cammina; R, t = gira(rotx(a), g['collo']); M[1] = (R, t + V(0, bob, 0)); n1 = M[1][0] @ g['nuca'] + M[1][1]; R2 = rotx(a * .2); M[2] = (R2, n1 - R2 @ g['nuca']); R3 = roty(0) @ np.array([[1, -.10 * math.sin(p * tau), 0], [.10 * math.sin(p * tau), 1, 0], [0, 0, 1]]); M[3] = (R3, g['coda'] - R3 @ g['coda'] + V(0, bob, 0)); dav, die = o.riposo(); i = 4; s.giunti = {}
        for e, fase in ((1, 0.), (-1, .5)):
            for J, q, dietro in ((dav, .25, False), (die, .0, True)):
                K = o.zampa(p + fase - q, dietro) if cammina else J; s.giunti[(e, dietro)] = K
                for j in range(4): M[i] = moto(J[j] * V(e, 1, 1), J[j + 1] * V(e, 1, 1), K[j] * V(e, 1, 1), K[j + 1] * V(e, 1, 1)); i += 1
        R = np.stack([m[0] for m in M]); T = np.stack([m[1] for m in M])
        for k, q in s.c.pezzi.items():
            P, N = s.fermo[k]; W = s.W[k]; A_ = np.einsum('vb,bij->vij', W, R); q['P'] = [(np.einsum('vij,vj->vi', A_, P) + W @ T) * s.scala]; q['N'] = [unit(np.einsum('vij,vj->vi', A_, N))]
            q['F'] = [np.concatenate(q['F'])]; [q.__setitem__(x, [np.concatenate(q[x])]) for x in 'CGSDI']
        return s.c
def cavallo(A, seme=1): return Bestia(A, False, 'baio' if seme == 1 else 'grigio', True, seme)
def asino(A, seme=1): return Bestia(A, True, 'asino', True, seme)
