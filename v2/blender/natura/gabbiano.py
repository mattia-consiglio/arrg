"""Il gabbiano dei Caraibi: testa nera, dorso grigio scuro, becco rosso. Quaranta centimetri di corpo e un metro e quattro di ali.

Le ali si costruiscono distese, penna per penna, e poi si piegano: alla spalla, al polso, e all'indietro quando risalgono."""
import math
import numpy as np
from forme import *
from opera import Opera, su, TAU
from scultura import Creta
PENNA = 21
GRIGIO, SCURO, NERO, BIANCO, ROSSO = 0x5d656f, 0x434a53, 0x15161a, 0xf4f3ee, 0x7a1d1a
SPALLA, GOMITO, POLSO, MANO = V(.026, 0, .058), V(.118, 0, .030), V(.236, 0, .092), V(.322, 0, .074)

class Gabbiano:
    def __init__(s, A, seme=1): s.A, s.seme = A, seme; s._corpo()
    def _corpo(s):
        k = Creta(); k.uovo((0, 0, .005), (.052, .050, .118), .03); k.osso((0, -.004, .05), (0, .012, .118), .043, .031, k=.03); k.uovo((0, .024, .150), (.027, .0275, .033), .018); k.osso((0, .024, .165), (0, .020, .184), .017, .009, k=.012); k.osso((0, .002, -.07), (0, .010, -.160), .034, .012, (1.25, .75, 1), .03); s.creta = k
        if s.A: s.P, s.N, s.F = k.pelle(.0030)
        else:  # nella versione leggera il corpo è un fuso
            z = V(-.165, -.12, -.05, .02, .08, .122, .15, .178, .187); y = V(.010, .006, -.002, -.002, .004, .016, .024, .022, .019); rx = V(.010, .034, .054, .055, .045, .031, .028, .018, .008); ry = V(.006, .022, .046, .051, .043, .032, .028, .017, .007); a = np.linspace(0, TAU, 8); P = np.stack([np.sin(a) * rx[:, None], y[:, None] + np.cos(a) * ry[:, None], z[:, None] * np.ones(8)], -1); s.P = P.reshape(-1, 3); s.N = unit(np.stack([np.sin(a) / 1 * np.ones((9, 1)), np.cos(a) * np.ones((9, 1)), np.zeros((9, 8))], -1)).reshape(-1, 3); i = np.arange(72).reshape(9, 8); s.F = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            f = np.cross(s.P[s.F[:, 1]] - s.P[s.F[:, 0]], s.P[s.F[:, 2]] - s.P[s.F[:, 0]]); g = (f * s.N[s.F[:, 0]]).sum(1) < 0; s.F[g] = s.F[g][:, ::-1]
    def tinte(s):
        P = s.P; C = np.tile(rgb(BIANCO), (len(P), 1)); m = lambda c, w: C + (rgb(c) - C) * np.clip(w, 0, 1)[:, None]; e = .0015 * np.sin(P[:, 0] * 900) if s.A else 0
        dorso = smooth(.012, .026, P[:, 1] + e) * smooth(-.085, -.06, P[:, 2]) * smooth(.088, .070, P[:, 2]); C = m(GRIGIO, dorso); C = m(NERO, smooth(.119, .125, P[:, 2] + (P[:, 1] - .02) * -.25 + e)); return C
    # --- le ali ---
    @staticmethod
    def piega(P, t1, t2, sw):
        """Dal piano disteso alla posa: `t1` alza dalla spalla, `t2` piega la mano, `sw` la porta indietro."""
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; w = smooth(.205, .275, x); a = sw * w; dx, dz = x - POLSO[0], z - POLSO[2]; c, q = np.cos(a), np.sin(a); x1 = np.where(w > 0, POLSO[0] + dx * c + dz * q, x); z1 = np.where(w > 0, POLSO[2] - dx * q + dz * c, z); x1 = SPALLA[0] + (x1 - SPALLA[0]) * (1 - .12 * sw)
        X = np.linspace(0, .62, 249); an = t1 * smooth(.010, .055, X) + t2 * smooth(.19, .30, X) + .10 * t2 * smooth(.3, .55, X); dX = X[1]; U = np.r_[0, np.cumsum(np.cos(an[:-1]) * dX)]; H = np.r_[0, np.cumsum(np.sin(an[:-1]) * dX)]; g = np.interp(x1, X, an); return np.stack([np.interp(x1, X, U) - np.sin(g) * y, np.interp(x1, X, H) + np.cos(g) * y + .012, z1], -1)
    def _foglio(s, W, col, G):
        N = unit(np.cross(np.gradient(W, axis=0), np.gradient(W, axis=1)) + 1e-15); N = N * np.sign(np.median(N[..., 1]) or 1) * (1 if s._su else -1); s.c.griglia(W, col, PENNA, N=N, grana=G, dritto=True)
    def ala(s, e, posa):
        A = s.A; r = np.random.RandomState(s.seme + 7); orlo = lambda c, k=.93: (lambda t: rgb(BIANCO) if t > k else rgb(c))
        if A:
            def P(*q, **k):
                for s._su in (True, False): s._una(e, *q, **k)
            s.posa_ = posa
            for i in range(10):  # primarie, la più lunga fuori
                t = i / 9; rad = POLSO * (1 - t) + MANO * t; an = 1.50 - t * 1.36; L = .148 + .062 * t ** .8 - .012 * max(0, t - .85) * 6; pun = rad + V(math.cos(an), 0, -math.sin(an)) * L; P(rad, pun, .0135 - .003 * t, lambda q, t=t: rgb(NERO) if q > .42 - t * .25 else rgb(SCURO), 0x3a3d43, .0035 - i * .0004, .0025 - i * .0005, curva=.006, tondo=.62, punta=BIANCO if i < 6 else None)
            for i in range(13):  # secondarie, con l'orlo bianco che si vede da lontano
                t = i / 12; rad = GOMITO * (1 - t) + POLSO * t; pun = rad + V(.004 + .020 * t, 0, -.118 - .012 * (1 - t) - .026 * t); P(rad, pun, .0135, orlo(GRIGIO, .80), BIANCO, .004 - i * .0002, .001 - i * .0002, tondo=.86)
            for i in range(6): t = i / 5; rad = SPALLA * (1 - t) + GOMITO * t; P(rad, rad + V(.0, 0, -.135 + .012 * t), .0165, orlo(GRIGIO, .88), BIANCO, .006, .003 - i * .0003, tondo=.80)
            for riga, (n, L, y) in enumerate(((26, .062, .0065), (28, .044, .0085), (30, .030, .0100), (32, .020, .0108))):  # copritrici, a tegole
                for i in range(n):
                    t = (i + .5 * (riga % 2)) / n * 3; j = min(2, int(t)); B = (SPALLA, GOMITO, POLSO, MANO); rad = B[j] * (1 - t + j) + B[j + 1] * (t - j); an = 1.62 - max(0, t - 2) * .9; P(rad + V(0, 0, .004), rad + V(math.cos(an) * L, 0, -math.sin(an) * L), .0085, rgb(GRIGIO) * r.uniform(.88, 1.1) * (1 if t < 2.4 else .8), BIANCO, y, y - .004, tondo=.6)
            B = np.array([SPALLA, GOMITO, POLSO, MANO, MANO + V(.05, 0, -.012)]); t = np.linspace(0, 4, 40); Q = np.stack([np.interp(t, np.arange(5), B[:, k]) for k in range(3)], 1); Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4; R = np.interp(t, [0, 1, 2, 3, 4], [.013, .0095, .0075, .005, .001]); a = np.linspace(0, TAU, 17); G = np.stack([Q[:, :1] * np.ones(17), .004 + np.sin(a) * R[:, None] * .8, Q[:, 2:] + np.cos(a) * R[:, None]], -1); W = s.piega(G, *posa) * V(e, 1, 1); C = np.where((np.sin(a) > -.2)[None, :, None], rgb(GRIGIO), rgb(BIANCO)) * np.ones((40, 1, 1)); C[:3] = rgb(GRIGIO); s.c.griglia(W, C, PENNA, verso=None, N=unit(W - W[:, :-1].mean(1, keepdims=True)), dritto=True, grana=np.stack([a * .01 * np.ones((40, 1)), G[..., 0]], -1))
        else:
            x = V(.022, .07, .118, .175, .236, .285, .335, .40, .465, .530); av = V(.066, .050, .040, .068, .101, .096, .084, .056, .012, -.052); die = V(-.080, -.094, -.098, -.084, -.062, -.052, -.048, -.044, -.048, -.062); x_ = np.r_[x[:7], np.linspace(.352, .53, 11)]; av, die = np.interp(x_, x, av), np.interp(x_, x, die); die[7:-1:2] += .030; die[8:-1:2] -= .012; x = x_; k = len(x); t = V(0, .30, .84, 1.); G = np.stack([np.repeat(x[:, None], 4, 1), .0045 * np.sin(np.minimum(1, t * 1.4) * 2.6) * np.linspace(1.3, .1, k)[:, None] + .001, av[:, None] + (die - av)[:, None] * t], -1); ti = np.empty((k, 4, 3)); ti[:] = rgb(GRIGIO); ti[:, 3] = rgb(BIANCO); ti[6:] = rgb(NERO); ti[5, 1:3] = rgb(SCURO); bi = np.empty((k, 4, 3)); bi[:] = rgb(BIANCO) * .9; bi[6:] = rgb(0x3a3d43)
            for s._su, col, dy in ((True, ti, .0025), (False, bi, -.0025)): W = s.piega(G + V(0, dy, 0), *posa) * V(e, 1, 1); s._foglio(W, col, G[..., [2, 0]])
    def _una(s, e, rad, pun, largo, tinta, sotto, y0, y1, curva=0., tondo=.75, punta=None):
        n, m = 13, 5; t = np.linspace(0, 1, n); u = np.linspace(-1, 1, m); a = V(*rad); b = V(*pun); d = unit(b - a); l = V(d[2], 0, -d[0]); Q = a + (b - a) * t[:, None] + l * (curva * np.sin(t * math.pi))[:, None]; lw = largo * np.minimum(1, .55 + t * 2.2) * np.where(t > tondo, np.sqrt(np.maximum(0, 1 - ((t - tondo) / (1 - tondo)) ** 2)), 1); lw[-1] = largo * .12; P = Q[:, None] + l * (u * lw[:, None])[..., None]; P[..., 1] = (y0 + (y1 - y0) * t)[:, None] - .0012 * u ** 2 + .0012 * u + (.0003 if s._su else -.0003)
        T = np.array([tinta(q) for q in t]) if callable(tinta) else np.tile(tinta, (n, 1)); T = T.copy()
        if punta is not None: T[-2:] = rgb(punta)
        if not s._su and sotto is not None: T = T * .25 + rgb(sotto) * .75
        T = T[:, None] * (1 - .14 * (np.abs(u) < .1) + .05 * np.sin(t * 40)[:, None] * np.abs(u))[..., None]; G = np.stack([u * largo * np.ones((n, 1)), t[:, None] * np.linalg.norm(b - a) * np.ones(m)], -1); s._foglio(s.piega(P, *s.posa_) * V(e, 1, 1), T, G)
    def posa(s, p, vola=1):
        s.c = c = Opera(s.A, s.seme); A = s.A; q = p * TAU; sale = max(0., -math.sin(q))
        ala = (.12 + .62 * math.cos(q), -.14 + .42 * math.sin(q), .10 + .42 * sale) if vola else (.13, -.20, .10); bob = .014 * math.sin(q - .5) * vola
        with c.at(0, bob, 0, 0, -.06):
            c.metti(s.P, s.N, s.F, s.tinte(), s.P[:, [0, 2]], PENNA)
            for e in (-1, 1): s.ala(e, ala)
            # la coda, bianca, a ventaglio
            n = 11 if A else 1
            if A:
                s.posa_ = (0, 0, 0)
                for i in range(n):
                    a = (i / (n - 1) - .5) * .62; rad = V(math.sin(a) * .012, 0, -.125); pun = rad + V(math.sin(a), 0, -math.cos(a)) * .115
                    for s._su in (True, False): t = np.linspace(0, 1, 10); u = np.linspace(-1, 1, 5); d = unit(pun - rad); l = V(d[2], 0, -d[0]); lw = .0125 * np.minimum(1, .5 + t * 2) * np.where(t > .88, np.sqrt(np.maximum(.02, 1 - ((t - .88) / .12) ** 2)), 1); W = (rad + (pun - rad) * t[:, None])[:, None] + l * (u * lw[:, None])[..., None]; W[..., 1] = .012 - abs(i - 5) * .0011 - .0012 * u ** 2 + (.0003 if s._su else -.0003); s._foglio(W, rgb(BIANCO) * (1 - .1 * (np.abs(u) < .1))[None, :, None] * np.ones((10, 1, 1)), np.stack([u * .012 * np.ones((10, 1)), t[:, None] * .11 * np.ones(5)], -1))
            else:
                a = np.linspace(-.34, .34, 5)
                for s._su in (True, False): W = np.stack([np.stack([np.sin(a) * R, .011 - np.abs(a) * .012 + (.002 if s._su else -.002), -.115 - np.cos(a) * R + .0 * a], -1) for R in (.012, .125)]); s._foglio(W, rgb(BIANCO), W[..., [0, 2]])
            # becco, occhi con il cerchio bianco, zampe raccolte sotto la coda
            c.tubo([(0, .0215, .178), (0, .0205, .198), (0, .017, .212), (0, .009, .219)] if A else [(0, .021, .178), (0, .010, .220)], [.0082, .0068, .0048, .0006] if A else [.0085, .001], rgb(ROSSO), 0, 18 if A else 5, tappi=False)
            if A: c.tubo([(0, .0145, .176), (0, .0125, .196), (0, .0105, .211)], [.0062, .0045, .0008], rgb(ROSSO) * .8, 0, 14, tappi=False)
            for e in (-1, 1):
                if A:
                    c.palla((e * .0232, .0305, .161), .0048, rgb(0x0a0706), 4, 20)
                    for y0, y1 in ((.6, 2.5), (3.7, 5.6)): a = np.linspace(y0, y1, 10); c.tubo(np.stack([e * (.0238 + 0 * a), .0305 + np.sin(a) * .0066, .161 + np.cos(a) * .0072], 1), np.sin(np.linspace(.1, 3.04, 10)) * .0014, rgb(BIANCO), 0, 6, tappi=False)
                c.tubo([(e * .017, -.036, -.055), (e * .014, -.022, -.115), (e * .013, -.012, -.150)] if A else [(e * .017, -.030, -.05), (e * .013, -.012, -.150)], [.0032, .0026, .0036] if A else [.004, .005], rgb(0x6e2a22), 0, 10 if A else 3)
                if A: a = np.linspace(-.3, .3, 6); P = np.stack([np.stack([e * .013 + np.sin(a) * R, -.013 + 0 * a, -.148 - np.cos(a) * R], -1) for R in (.002, .030)]); c.griglia(P, rgb(0x6e2a22), 0, verso=-su, doppia=False)
        return c
