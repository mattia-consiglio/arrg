"""I sette mostri: granchio, squalo martello, polpo, medusa, rana pescatrice, serpente e kraken.

Le misure sono in unità del gioco: una vale 20 centimetri. Il corpo è scolpito una volta sola; ogni posa lo piega e rifà le braccia."""
import math
import numpy as np
from forme import *
from opera import su, TAU, scatolina
from scultura import Creta, dirada, vicini
PELLE, SCAGLIE, GUSCIO, GELO, ESCA, MOLLE, PESCE, GENGIVA = 29, 25, 38, 36, 43, 45, 46, 47
def morso():
    """I denti della pescatrice: due file sfalsate per mascella, di misure diverse, piegati verso la gola. Base, verso, lunghezza, grossezza."""
    D = []
    for giu in (1, 0):
        for fila, n in ((0, 15), (1, 12)):
            for i in range(n):
                a = ((i + (.5 if fila else 0)) / (n - (0 if fila else 1)) - .5) * 2.5 + (caso(i, fila, giu) - .5) * .09; z = abs(a) / 1.25; big = (1.35 if not fila and i in (4, 10) else 1.) * (1 - .35 * z); lu = (3.0 + caso(i, 5 + fila, giu) * 2.5 if not fila else 1.7 + caso(i, 5, giu) * 1.5) * big; r = .34 + lu * .060; ra = 1. - .10 * fila
                if giu: b = V(math.sin(a) * 9.9 * ra, -1.8 + .7 * z ** 2, 4.4 + math.cos(a) * 13.3 * ra); d = V(-math.sin(a) * .22, 1, -.10 - .22 * fila)
                else: b = V(math.sin(a) * 8.6 * ra, 5.2 - .9 * z ** 2, 2.6 + math.cos(a) * 11.9 * ra); d = V(-math.sin(a) * .18, -1, -.04 - .22 * fila)
                D.append((b, unit(d + V(caso(i, 8, giu) - .5, 0, caso(i, 9, giu) - .5) * .34), lu, r, giu, fila))
    return D
OSSO, INCH = rgb(0xf3ead0), rgb(0x0b0a0d)
UNITA = .2; LATI = (1, -1)
def me(a, b, w): w = np.asarray(w, float)[..., None]; return a + (b - a) * w
def caso(*k): h = math.sin(sum((v + 1) * c for v, c in zip(k, (12.9898, 78.233, 37.719)))) * 43758.5453; return h - math.floor(h)
def nube(P, f, seme=0):
    r = np.random.RandomState(seme); K = r.normal(0, 1, (9, 3)); K = unit(K) * (np.array([1, 1.3, 1.7, 2.2, 2.9, 3.7, 4.8, 6.2, 8]) * f)[:, None]; a = np.array([1, .9, .8, .62, .5, .4, .3, .24, .18]); return np.clip(.5 + (np.sin(P @ K.T + r.rand(9) * 9) @ a) / 5.2, 0, 1)
def via(*p):
    """Una curva morbida che passa da tutti i punti."""
    Q = np.array(p, float); n = len(Q); E = np.vstack([2 * Q[0] - Q[1], Q, 2 * Q[-1] - Q[-2]])
    def f(t): s = np.clip(np.asarray(t, float), 0, 1) * (n - 1); i = np.minimum(s.astype(int), n - 2); u = (s - i)[..., None]; a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]; return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)
    return f
def pelt(a, b, ventre, riga, g=6):
    a, b, ventre = map(rgb, (a, b, ventre)); return lambda P: me(ventre, me(a, b, smooth(.35, .65, nube(P, 1.6 / g, 3))), smooth(riga - 1.5, riga + 1.5, P[:, 1] + (nube(P, .6, 5) - .5) * 3))

class Massa(Creta):
    """Creta che si ricorda il colore di ogni pezzo."""
    def __init__(s): super().__init__(); s.t = []; s.occhi = []
    def u(s, c, r, t, k=.6, togli=False): s.uovo(c, r, k, togli=togli); s.t.append((len(s.f) - 1, len(s.f), t, togli)); return s
    def via(s, f, R, t, k=.6, n=10, togli=False):
        a = len(s.f); q = np.linspace(0, 1, n + 1); Q = f(q); R = np.array([R(v) for v in q]) if callable(R) else np.full(n + 1, R)
        for i in range(n): s.osso(Q[i], Q[i + 1], max(.05, R[i]), max(.05, R[i + 1]), k=k, togli=togli)
        s.t.append((a, len(s.f), t, togli)); return s
    def orbita(s, c, r, verso, t, apre=(.82, .52), gonfio=1.20, sopra=.24, sotto=.15, piega=0., orlo=0x2a1218, k=.55):
        """L'occhio dentro la carne: una gobba che si fonde con la testa, la palpebra di sopra che pesa, quella di sotto più sottile, e il taglio da cui si affaccia il bulbo."""
        c, d = V(*c), unit(V(*verso)); x = unit(np.cross(su, d)); y = np.cross(d, x); ca, sa = math.cos(piega), math.sin(piega); lato = 1 if c[0] >= 0 else -1; x, y = x * ca + y * sa * lato, y * ca - x * sa * lato; a = len(s.f); s.uovo(c - d * r * .12, (r * gonfio,) * 3, r * k); s.occhi.append((c + d * r * .6, r))
        def arco(da, a_, h, R, n=8):
            for i in range(n):
                q = []
                for e in (i / n, (i + 1) / n): an = da + (a_ - da) * e; w = math.sin(e * math.pi) ** .6; q.append((c + unit(x * math.cos(an) * apre[0] * 1.02 + y * math.sin(an) * h + d * (.62 + .16 * w)) * r * 1.17, r * R * (.45 + .55 * w)))
                s.osso(q[0][0], q[1][0], q[0][1], q[1][1], k=r * .16)
        arco(-.12, math.pi + .12, apre[1] * 1.28, sopra); arco(math.pi - .05, TAU + .05, apre[1] * 1.22, sotto); arco(.12, math.pi - .12, apre[1] * 2.15, sopra * .55); arco(math.pi + .2, TAU - .2, apre[1] * 2.0, sotto * .7); s.t.append((a, len(s.f), t, False))
        s.uovo(c + d * r * .98, (r * apre[0], r * apre[1], r * .62), r * .07, giro=np.stack([x, y, d], 1), togli=True); s.t.append((len(s.f) - 1, len(s.f), rgb(orlo), True)); return s
    def molle(s, c, r, verso, t, apre=(.66, .40), largo=1.5, piega=0., orlo=0x2a1218, bordo=None, k=1.1):
        """L'occhio di chi ha la pelle molle: un rilievo largo che è già testa, il bulbo quasi a filo e una palpebra sottile, senza anello."""
        c, d = V(*c), unit(V(*verso)); x = unit(np.cross(su, d)); y = np.cross(d, x); ca, sa = math.cos(piega), math.sin(piega); lato = 1 if c[0] >= 0 else -1; x, y = x * ca + y * sa * lato, y * ca - x * sa * lato; G = np.stack([x, y, d], 1); a = len(s.f); s.uovo(c - d * r * .42, (r * largo, r * largo * .92, r * 1.50), r * k, giro=G); s.occhi.append((c + d * r * .6, r * .8)); s.t.append((a, len(s.f), t, False)); a = len(s.f); n = 14
        for i in range(n):  # l'orlo della palpebra: un filo di pelle, più pieno sopra
            q = []
            for e in (i / n, (i + 1) / n): an = e * TAU; u = x * math.cos(an) * apre[0] * 1.06 + y * math.sin(an) * apre[1] * 1.10; q.append((c + (u + d * math.sqrt(max(.1, 1.03 - u @ u))) * r, r * (.075 + .045 * max(0, math.sin(an)))))
            s.osso(q[0][0], q[1][0], q[0][1], q[1][1], k=r * .20)
        s.t.append((a, len(s.f), t if bordo is None else bordo, False)); s.uovo(c + d * r * 1.02, (r * apre[0], r * apre[1], r * .60), r * .05, giro=G, togli=True); s.t.append((len(s.f) - 1, len(s.f), rgb(orlo), True)); return s
    def colori(s, P, base):
        som = np.zeros((len(P), 3)); peso = np.zeros(len(P))
        for a, b, t, togli in s.t:
            d = np.full(len(P), 9.)
            for q in s.f[a:b]:
                lo, hi = s.scatola(q); m = np.all((P > lo - 1) & (P < hi + 1), -1)
                if m.any(): d[m] = np.minimum(d[m], s._d(q, P[m]))
            w = np.exp(-np.abs(d) / .16) * 2.5 if togli else np.exp(-np.maximum(0, d) / .35); w[w < 1e-4] = 0; C = t(P) if callable(t) else np.tile(t, (len(P), 1)); som += C * w[:, None]; peso += w
        return np.where((peso > 1e-3)[:, None], som / np.maximum(peso, 1e-3)[:, None], base(P) if callable(base) else base)

class Mostro(Cantiere):
    ALZA = 0.
    def __init__(s, A, seme=1): super().__init__(seme); s.A = A; s.masse = []; s.lumi = []; s.corpo()
    def l(s, a, b): return a if s.A else b
    def metti(s, P, N, F, tinta, grana, kind, *a, **k): super().metti(P, N, F, tinta, grana, PELLE if kind in (GUSCIO, MOLLE, PESCE, GENGIVA) and not s.A else kind, *a, **k)
    def corpo(s): pass
    def sposta(s, P, q): return P
    def massa(s, m, base, passo, tri, extra=None, kind=PELLE):
        """Scolpisce e tiene da parte: P, N, F, colori, posto sulla materia."""
        liscia = extra if not (extra and m.occhi) else lambda P: extra(P) * np.prod([smooth(1.05, 1.9, np.linalg.norm(P - c, axis=-1) / r) for c, r in m.occhi], 0)  # le grinze si fermano al bordo delle palpebre
        P, N, F = m.pelle(passo * (1 if s.A else 2.2), liscia)
        if not s.A: Q, T = dirada(P, F, tri); N = N[vicini(Q, P)]; P = Q; F = np.c_[T, T[:, 2]]
        C = m.colori(P, base); ax = np.abs(N).argmax(1); f = F; fx = np.abs(N[F].sum(1)).argmax(1)
        for k in range(3):  # la materia si stende da tre lati
            g = f[fx == k]
            if len(g): us, inv = np.unique(g, return_inverse=True); s.masse.append((P[us], N[us], inv.reshape(-1, 4), C[us], P[us][:, [(2, 1), (0, 2), (0, 1)][k]] * UNITA, kind))
    # --- pezzi rifatti a ogni posa ---
    def arto(s, f, R, tinta, lato=(1, 0, 0), lati=10, passi=20, kind=PELLE, dove=None, punta=True, t=None):
        """`R(t, dorso)` e `tinta(t, dorso)`: `dorso` va da 1 (schiena) a -1 (ventre)."""
        t = np.linspace(0, 1, passi + 1) if t is None else t; Q = f(t) if callable(f) else f; T = unit(np.gradient(Q, axis=0)); L = np.broadcast_to(np.asarray(lato, float), Q.shape); L = unit(L - T * (L * T).sum(1, keepdims=True) + 1e-9); D = np.cross(T, L); a = np.linspace(0, TAU, lati + 1); d = np.cos(a); TT, DD = np.meshgrid(t, d, indexing='ij'); r = np.broadcast_to(np.asarray(R(TT, DD) if callable(R) else R, float), TT.shape); O = D[:, None] * d[None, :, None] + L[:, None] * np.sin(a)[None, :, None]; P = Q[:, None] + O * r[..., None]; ds = np.maximum(1e-4, np.gradient(np.r_[0, np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()])); pend = np.clip(np.gradient(r, axis=0) / ds[:, None], -3, 3); N = unit(O - T[:, None] * pend[..., None]); C = tinta(TT, DD) if callable(tinta) else np.tile(tinta, (*TT.shape, 1)); run = np.r_[0, np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()]
        s.griglia(P, C, kind, N=N, dritto=True, grana=np.stack([a * r.mean() * np.ones_like(TT), run[:, None] * np.ones(lati + 1)], -1) * UNITA, dove=dove)
        if punta: s.metti(np.r_[[Q[-1] + T[-1] * r[-1].mean() * .7], P[-1]], np.r_[[T[-1]], N[-1]], [(0, i, i + 1, i + 1) for i in range(1, lati + 1)] + [(0, i + 1, i, i) for i in range(1, lati + 1)][:0], C[-1].mean(0), np.zeros((lati + 2, 2)), kind, dove=dove)
        return Q, T, L, D, t
    def spina(s, a, b, r, c, punta=None, piega=(0, 0, 0), kind=GUSCIO):
        a, b, g = V(*a), V(*b), V(*piega); c = np.asarray(c); p = c if punta is None else punta; n = s.l(9, 2); t = np.linspace(0, 1, n + 1); Q = a + (b - a) * t[:, None] + g * (4 * t * (1 - t))[:, None]; s.arto(Q, lambda T, D: r * (1 - T) ** .8 + .03, lambda T, D: me(c, p, T), (1, .01, .02) if abs(unit(b - a)[0]) < .9 else (0, 0, 1), s.l(12, 4), kind=kind, t=t, punta=False)
    def pinna(s, base, orlo, spess, tinta, passi=24, raggi=0, onda=0., kind=PELLE, dove=None):
        """Una membrana fra due curve, con i raggi che la tendono. `tinta(t, fuori)`."""
        n, m = (passi * 4, 14) if s.A else (max(5, passi // 2), 3); t = np.linspace(0, 1, n); o = np.linspace(0, 1, m); a, b = base(t), orlo(t); P = a[:, None] + (b - a)[:, None] * o[None, :, None]; T, OO = np.meshgrid(t, o, indexing='ij'); N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) + 1e-12); med = unit(N.mean((0, 1))); N = np.where((N @ med)[..., None] < 0, -N, N); sp = spess * .5 * (1 - .82 * OO)
        if s.A and raggi: sp = sp * (.45 + .9 * np.abs(np.cos(T * math.pi * raggi)) ** 12)
        if onda: P = P + N * (np.sin(T * 26) * onda * OO)[..., None]
        C = tinta(T, OO); C = C * (1 - .3 * (np.abs(np.cos(T * math.pi * raggi)) ** 14))[..., None] if raggi else C
        for e in (1, -1):
            W = P + N * (e * np.maximum(sp, .02 if s.A else .06))[..., None]; M = np.cross(np.gradient(W, axis=0), np.gradient(W, axis=1)); M = unit(M + 1e-12); M = np.where((M * N * e).sum(-1, keepdims=True) < 0, -M, M); s.griglia(W, C, kind, N=M, dritto=True, grana=np.stack([T * np.linalg.norm(np.diff(a, axis=0), axis=1).sum(), OO * np.linalg.norm(b - a, axis=1).mean()], -1) * UNITA, dove=dove)
        if s.A: W = np.stack([P[:, -1] + N[:, -1] * sp[:, -1:], P[:, -1] - N[:, -1] * sp[:, -1:]], 1); s.griglia(W, np.repeat(C[:, -1:], 2, 1), kind, verso=(b - a).mean(0), dove=dove)
    def palla_(s, c, r, tinta, res=8, kind=LISCIO, dove=None): s.palla(c, r, tinta, kind, s.l(max(12, res * 3), max(5, res)), dove=dove)
    def occhio(s, c, r, verso, iride, bianco=0xe8e0d0, fessura=0., luce=0.):
        """Il bulbo guarda lungo `verso`: pupilla, iride a raggi e cornea bagnata."""
        ov = lambda A: 1 / np.sqrt((np.cos(A) / (1 - fessura * .72)) ** 2 + (np.sin(A) / (1 + fessura * .95)) ** 2); d = unit(V(*verso)); x = unit(np.cross(su, d)); y = np.cross(d, x); n = s.l(72, 12); th = np.r_[np.linspace(0, .30, 8), np.linspace(.32, .72, 22), np.linspace(.74, 2.2, 14)] if s.A else V(0, .26, .29, .68, .74, 1.3, 2.1); a = np.linspace(0, TAU, n + 1); TH, AA = np.meshgrid(th, a, indexing='ij'); f = ov(AA); st = np.where(TH <= .30, TH * f, .30 * f + (TH - .30) * (.72 - .30 * f) / .42); st = np.where(TH >= .70, TH, st); O = x * np.cos(AA)[..., None] + y * np.sin(AA)[..., None]; N = O * np.sin(st)[..., None] + d * np.cos(st)[..., None]; I, B = rgb(iride), rgb(bianco); rag = 1 + .30 * np.sin(AA * 23 + np.sin(AA * 7) * 2) * smooth(.3, .5, TH) if s.A else 1 + 0 * TH; C = me(I * .55, I * 1.35, smooth(.30, .52, TH)) * rag[..., None]; C = me(C, I * .20, smooth(.60, .71, TH)); C = np.where((TH > .73)[..., None], B, C); C = np.where((TH <= .285)[..., None], rgb(0x050406), C); s.griglia(V(*c) + N * r, C, 37 if s.A else 4, N=N, dritto=True, grana=np.stack([AA, TH], -1) * .1)
        if luce: m = (TH > .29) & (TH < .72); q = np.linspace(.34, .66, 5 if s.A else 2); T2, A2 = np.meshgrid(q, a, indexing='ij'); f2 = ov(A2); s2 = .30 * f2 + (T2 - .30) * (.72 - .30 * f2) / .42; O = x * np.cos(A2)[..., None] + y * np.sin(A2)[..., None]; N = O * np.sin(s2)[..., None] + d * np.cos(s2)[..., None]; s.griglia(V(*c) + N * r * 1.012, I * (1 + .35 * np.sin(A2 * 23 + np.sin(A2 * 7) * 2))[..., None] if s.A else I, LISCIO, N=N, dritto=True, dove='luci')
    def ventosa(s, P, N, R, c, scuro):
        """Tante ventose in un colpo solo: anelli con la coppa."""
        if s.A: pr = [(.55, -.5), (.95, -.1), (1., .25), (.82, .42), (.62, .30), (.35, .05), (0, -.05)]; q = 18; cc = np.array([.8, 1, 1.15, 1.2, .8, .45, .4])
        else: pr = [(1., .16), (0, .02)]; q = 5; cc = np.array([1.15, .45])
        a = np.linspace(0, TAU, q + 1); pr = np.array(pr); L = unit(np.cross(N, su + V(.013, .02, .3))); D = np.cross(L, N); G = P[:, None, None] + (L[:, None, None] * (np.cos(a)[None, None, :, None] * pr[None, :, None, :1]) + D[:, None, None] * (np.sin(a)[None, None, :, None] * pr[None, :, None, :1]) + N[:, None, None] * pr[None, :, None, 1:]) * R[:, None, None, None]; m = np.gradient(pr, axis=0); no = unit(np.stack([m[:, 1], -m[:, 0]], 1)); M = L[:, None, None] * (np.cos(a)[None, None, :, None] * no[None, :, None, :1]) + D[:, None, None] * (np.sin(a)[None, None, :, None] * no[None, :, None, :1]) + N[:, None, None] * no[None, :, None, 1:]; k = len(pr); i = np.arange(k * (q + 1)).reshape(k, q + 1); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        f0 = np.cross(G[0].reshape(-1, 3)[F[:, 1]] - G[0].reshape(-1, 3)[F[:, 0]], G[0].reshape(-1, 3)[F[:, 3]] - G[0].reshape(-1, 3)[F[:, 0]])
        if (f0 * M[0].reshape(-1, 3)[F[:, 0]]).sum() < 0: F = F[:, ::-1]
        n = len(P); FF = (F[None] + (np.arange(n) * k * (q + 1))[:, None, None]).reshape(-1, 4); C = (c[:, None, None] * cc[None, :, None, None] * np.ones((1, 1, q + 1, 1))).reshape(-1, 3); s.metti(G.reshape(-1, 3), unit(M).reshape(-1, 3), FF, C, np.zeros((len(C), 2)), PELLE)
    def cerca(s, p, verso=None):
        """Il punto della pelle più vicino, e la sua normale: quello che ci cresce sopra resta attaccato."""
        P = np.concatenate([m[0] for m in s.masse]); N = np.concatenate([m[1] for m in s.masse]); i = np.argmin(((P - V(*p)) ** 2).sum(1)); return P[i], N[i]
    def segno(s, *punti, r=.22, c=0xb9c7cb):
        """Una cicatrice: segue la pelle e ne sporge appena."""
        Q = via(*punti)(np.linspace(0, 1, s.l(16, 7))); K = [s.cerca(q) for q in Q]; P = np.array([a for a, _ in K]); N = np.array([b for _, b in K]); T = unit(np.gradient(P, axis=0)); L = unit(np.cross(N, T)); s.arto(P - N * r * .55, lambda T, D: r * np.sin(np.clip(T, .02, .98) * math.pi) + .02, rgb(c), L, s.l(14, 4), t=np.linspace(0, 1, len(P)), punta=False)
    def posa(s, p=0., vivo=1):
        q = p * TAU; s.pezzi = {}; s.lumi = []; s.v = vivo
        for P, N, F, C, G, k in s.masse: s.metti(P, N, F, C, G, k)
        s.resto(q)
        for d in s.pezzi.values():
            for i, P in enumerate(d['P']):
                h = .02; W = s.sposta(P, q); N = d['N'][i]; b = unit(np.cross(N, V(.31, .9, .2))); c = np.cross(N, b); M = np.cross(s.sposta(P + b * h, q) - W, s.sposta(P + c * h, q) - W); M = unit(M); d['N'][i] = np.where((M * N).sum(1, keepdims=True) < 0, -M, M); d['P'][i] = W * UNITA + V(0, s.ALZA, 0)
        s.lumi = [((s.sposta(V(*p)[None], q)[0] * UNITA + V(0, s.ALZA, 0)), w, c) for p, w, c in s.lumi]; return s
    def resto(s, q): pass

# --- le braccia di polpo, kraken e medusa ---
PUNTI = 14; ULT = PUNTI - 1
SOLIDI = dict(polpo=[((0, 8, 1), (10.5, 9.5, 10)), ((0, 14.5, 6.5), (12.2, 5.6, 5.8)), ((0, 16, -5), (11, 10, 9)), ((0, 23.5, -11), (12.8, 11.5, 13))], kraken=[((0, 11, 1), (18, 12, 15)), ((0, 20, 9), (18, 7.5, 9.5)), ((0, 22, -4), (18, 12, 17)), ((0, 34, -10), (19.5, 12, 18)), ((0, 45, -20), (17, 12, 16)), ((0, 52, -31), (18, 9, 12))])
def braccio(ang, da, lungo, grosso, verso, fase, q, vivo, scia=False, solidi=()):
    """Un braccio a riposo: si alza, si stende, si arriccia. Il giro del tempo si chiude su sé stesso."""
    alto = .5 + .5 * math.sin(q * vivo + fase); t = np.arange(PUNTI) / ULT; onda = np.sin(q * vivo * 2 + fase - t * 4.6) * t; yaw = ang + verso * (.5 * math.sin(q * vivo + fase * 1.3) * t + 1.5 * smooth(.45, 1, t) * (1 - alto)) + onda * .5; basso = .62 * np.cos(t * 3.1) - .1; su_ = .1 + 1.05 * smooth(.02, .4, t) + 3.4 * smooth(.5, 1.05, t) ** 1.4; pit = -.55 * np.cos(t * 2.7) + onda * .35 if scia else basso + (su_ - basso) * alto + onda * .5
    P = [V(math.sin(ang) * da, 1 if scia else -.5, math.cos(ang) * da)]; st = lungo / ULT
    for i in range(ULT): P.append(P[-1] + V(math.sin(yaw[i]) * math.cos(pit[i]), math.sin(pit[i]), math.cos(yaw[i]) * math.cos(pit[i])) * st)
    P = np.array(P); sol = [(V(*c), V(*g)) for c, g in solidi]
    def spingi(i):
        ar = (grosso * (1 - i / ULT) ** .8 + 1.4) * float(smooth(.5, 3.6, i)); ok = True
        for c, g in sol:
            k = (P[i] - c) / (g + ar)
            if np.linalg.norm(k) >= 1: continue
            ok = False; o = V(k[0], max(k[1], -.05), k[2]); P[i] = c + o / (np.linalg.norm(o) or 1) * (g + ar)
        return ok
    def lega(i): d = P[i] - P[i - 1]; P[i] = P[i - 1] + d / (np.linalg.norm(d) or 1) * st
    if sol:
        for _ in range(6): [spingi(i) for i in range(2, PUNTI)]; [lega(i) for i in range(1, PUNTI)]
        for i in range(2, PUNTI):
            for _ in range(10):
                ok = spingi(i); lega(i)
                if ok: break
    return P, np.stack([np.cos(yaw), 0 * yaw, -np.sin(yaw)], 1)
def tentacoli(s, chi, elenco, ventose, tinta, chiaro, q):
    A = s.A
    for i, (ang, da, lungo, grosso, mazza) in enumerate(elenco):
        P, L = braccio(ang, da, lungo, grosso, 1 if i % 2 else -1, i * 2.4, q, s.v, solidi=SOLIDI[chi]); n = s.l(170, 20); t = np.linspace(0, 1, n + 1); f = via(*P); Q = f(t); L = np.stack([np.interp(t * ULT, np.arange(PUNTI), L[:, k]) for k in range(3)], 1); R = lambda T: grosso * (1 - T) ** .8 + min(.35, grosso * .3) + mazza * np.exp(-(((T - .88) / .07) ** 2)); rug = (lambda T, D: 1 + .018 * np.sin(T * lungo * 5.2) * (D > -.3) + .012 * np.sin(T * lungo * 2.1 + D * 4)) if A else (lambda T, D: 1)
        Q, T, LL, D, _ = s.arto(Q, lambda T, D: R(T) * np.where(D < 0, 1 - .16 * D * D, 1) * rug(T, D), lambda T, D: me(chiaro, tinta(T, D), smooth(-.55, -.15, D)), L, s.l(32, 7), kind=MOLLE, t=t)
        m = s.l(ventose * 2, max(6, ventose // 3)); u = .08 + .88 * (np.arange(m) / m) ** .9; j = u * n; g = lambda X: np.stack([np.interp(j, np.arange(n + 1), X[:, k]) for k in range(3)], 1); q0, l0, d0 = g(Q), unit(g(LL)), unit(g(D)); r = R(u); PP, NN, RR = [], [], []
        for k in LATI: nn = unit(l0 * .52 * k - d0 * .85); PP.append(q0 + (l0 * .52 * k - d0 * .85) * (r * .88)[:, None]); NN.append(nn); RR.append(r * (.30 if A else .42))
        PP, NN, RR = map(np.concatenate, (PP, NN, RR)); s.ventosa(PP, NN, RR, np.tile(chiaro * 1.05, (len(PP), 1)), None)
def cirripedi(s, posti):
    """Balani attaccati alla pelle: conetti a placche con la bocca buia."""
    for i, (p, _) in enumerate(posti):
        r = .22 + caso(i, 5) ** 2 * .42; p, o = s.cerca(p); u = unit(o + V(caso(i, 6) - .5, .2, caso(i, 7) - .5) * .4); pr = [(1.45, -.35), (1.38, .02), (1.05, .30), (.62, .62), (.44, .68), (.34, .64), (.20, .74), (0, .80)] if s.A else [(1.4, -.2), (.5, .65), (0, .8)]; n = s.l(48, 6); a = np.linspace(0, TAU, n + 1); x = unit(np.cross(u, V(.3, .2, 1))); y = np.cross(u, x); pl = 1 + (.10 * np.abs(np.sin(a * 3)) ** .5 - .05 if s.A else 0 * a); pr = np.array(pr); G = p + ((x * np.cos(a)[:, None] + y * np.sin(a)[:, None])[None] * (pr[:, :1] * pl)[..., None] + u * pr[:, None, 1:]) * r; ch, sc = rgb(0xa39a86), rgb(0x6f6656); k = len(pr); C = np.array([sc, sc, ch * .8, ch, ch, sc * .9, ch * .9, ch] if s.A else [sc, ch, ch])[:, None] * (.8 + .3 * np.abs(np.sin(a * 9)))[None, :, None]; s.griglia(G, C, GUSCIO, verso=None, dritto=True, N=np.broadcast_to(unit((x * np.cos(a)[:, None] + y * np.sin(a)[:, None]) + u * .5), G.shape))

class Granchio(Mostro):
    def corpo(s):
        R, S, CR = 0xc23a22, rgb(0x8e2415), rgb(0xe9b98c); s.g = g = pelt(R, 0xdb5a30, 0xe9b98c, .5); m = Massa(); m.u((0, 2.6, -2), (16.5, 7.4, 12), g).u((0, 6.5, -3), (10, 5, 8), g, 4)
        for k in LATI: m.u((k * 9.5, 5.2, -1), (5.4, 4.4, 6.5), g, 1.2).u((k * 5, 7.4, 4), (3.4, 3, 4), g, 1).u((k * 6, 6.6, -9), (4.6, 3.4, 4), g, 1.2)
        m.u((0, 2.4, 9.6), (6.2, 2.8, 2.2), CR, 1.5)
        for k in LATI: m.via(via((k * 2.2, 7.2, 9.6), (k * 4.6, 9.0, 8.4), (k * 7.2, 6.6, 9.0)), lambda t: .95 - abs(t - .5) * .5, g, 1.).u((k * 4.6, 6.4, 10.2), (2.1, 2.1, 2.3), S, .5, True)
        def grani(P): return -.13 * np.maximum(0, np.sin(P[:, 0] * 4.3) * np.sin(P[:, 2] * 4.1 + 1) * np.sin(P[:, 1] * 3.7)) ** .7 * smooth(1, 4, P[:, 1]) + .30 * np.exp(-((np.abs(P[:, 0]) - 4.8 + ((P[:, 2] + 3) / 5) ** 2 * 2) / .45) ** 2) * smooth(7, 9, P[:, 1]) * smooth(3, 1, P[:, 2]) * smooth(-10, -8, P[:, 2])
        s.massa(m, g, .17, 1300, grani if s.A else None, GUSCIO)
        s.chele = {}
        for k in LATI:
            G = 1.18 if k > 0 else .92; gg = pelt(R, 0xe0602f, 0xe9b98c, -2.6, 4); f = lambda P: me(gg(P), INCH, smooth(12 * G, 16 * G, P[:, 2]) * .85); pal = Massa(); pal.u((0, 0, 3.6), (4.3 * G, 4.7 * G, 6 * G), gg); su_ = Massa(); su_.via(via((0, 1.8, 5), (-k * .6, 5.4 * G, 10 * G), (-k * 1.8, 2.6 * G, 17 * G)), lambda t: mix(3 * G, .45, t), f, 1, 18); giu = Massa(); giu.via(via((0, -1.8, 5), (-k * .4, -3.2 * G, 10 * G), (-k * 1.6, .4 * G, 16 * G)), lambda t: mix(2.5 * G, .45, t), f, 1, 18); s.chele[k] = []
            for M, q in ((pal, 0), (su_, 1), (giu, -1)): a = len(s.masse); s.massa(M, gg, .14, 260, grani if s.A else None, GUSCIO); s.chele[k] += [(q, x) for x in s.masse[a:]]; del s.masse[a:]
    def peduncolo(s, k, w, R, S, CR):
        """L'occhio dei granchi veri: un gambo di guscio che esce dalla sua fossetta e si allarga a calice; la cornea scura è la punta del gambo, non una palla appoggiata."""
        A = s.A; a0, c = V(k * 4.5, 5.6, 8.9), V(k * 5.3 + w, 11.3, 10.6); asse = unit(c - a0 + V(k * .5, 2, .6)); fr = V(k * .30, 0, 1); fr = unit(fr - asse * (fr @ asse)); la = np.cross(asse, fr); n = s.l(64, 9); a = np.linspace(0, TAU, n + 1); O = fr * np.cos(a)[:, None] + la * np.sin(a)[:, None]; r, al = 1.62, 1.95
        # la cornea: un uovo fitto di faccette, più chiaro in basso, con la falsa pupilla che guarda avanti
        th = np.linspace(.0, math.pi, s.l(60, 9)); T, AA = np.meshgrid(th, a, indexing='ij'); N = O[None] * np.sin(T)[..., None] + asse * np.cos(T)[..., None]; P = c + O[None] * (np.sin(T) * r)[..., None] + asse * (np.cos(T) * al)[..., None]; gu = unit(fr + V(k * .25, .25, 0)); pu = smooth(.955, .985, N @ gu); C = me(rgb(0x4a1d16), rgb(0x140d10), smooth(-.5, .45, N @ asse)); C = me(C, rgb(0x050406), pu); C = C * (1 + .16 * np.sin(AA * 40) * np.sin(T * 40))[..., None] if A else C; s.griglia(P, C, 37 if A else 4, N=N, dritto=True, grana=np.stack([AA, T], -1) * .1)
        # il gambo e il calice: l'orlo sta basso davanti e sale dietro
        m = s.l(26, 5); t = np.linspace(0, 1, m); G = a0 + (c - a0) * t[:, None] + V(k * .25, 0, .3) * np.sin(t * math.pi)[:, None]; col = np.interp(t, [0, .12, .30, .36, .42, .62, .80], [1.55, 1.15, .95, 1.10, .92, .98, 1.25]); g = []
        for i in range(m):
            if t[i] < .80: g.append((G[i] + O * col[i], np.full(n + 1, .15 * t[i])))
        su_ = 1.62 - .42 * np.cos(a) + (.05 * np.sin(a * 7) if A else 0 * a)
        for e in np.linspace(.12, 1, s.l(18, 4)): q = math.pi - (.75 + (math.pi - su_ - .75) * e) if False else (math.pi - .82) + (su_ - (math.pi - .82)) * e; g.append((c + O * (np.sin(q) * r * 1.09)[:, None] + asse * (np.cos(q) * al * 1.09)[:, None], .2 + .8 * e + 0 * a))
        if A: g += [(c + O * (np.sin(su_ - h) * r * z)[:, None] + asse * (np.cos(su_ - h) * al * z)[:, None], 1 + 0 * a) for h, z in ((.05, 1.075), (.08, 1.03), (.07, .98))]
        P = np.array([p for p, _ in g]); u = np.array([v for _, v in g]); C = me(me(S, R, smooth(.1, .5, u)), CR, smooth(.80, 1, u) * .75); s.griglia(P, C, GUSCIO, verso=None, N=unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)) + 1e-12) if False else s.fuori(P), dritto=True, grana=np.stack([np.broadcast_to(a * .2, u.shape), u], -1))
        if A:
            for i in range(26): an, tt = caso(i, 3, k + 2) * TAU, .2 + caso(i, 4, k + 2) * .55; p = a0 + (c - a0) * tt; o = fr * math.cos(an) + la * math.sin(an); s.arto(np.array([p + o * .9, p + o * 1.35 + asse * .15, p + o * 1.6 + asse * .4]), lambda T, D: .035 * (1 - T) + .008, rgb(0x6a3a22), asse, 4, t=V(0, .5, 1), punta=False)
    def fuori(s, P):
        c = P.mean(1, keepdims=True); N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) + 1e-12); N[:, -1] = N[:, 0]; return np.where(((N * (P - c)).sum(-1, keepdims=True)) < 0, -N, N)
    def resto(s, q):
        A = s.A; R, S, CR = rgb(0xc23a22), rgb(0x8e2415), rgb(0xe9b98c)
        for i in range(9):
            for k in LATI: a = .42 + i * .17; x, z = math.sin(a) * 16 * k, math.cos(a) * 11.6 - 2; s.spina((x, 3.2, z), (x * 1.17, 4.2, z + math.cos(a) * 2.2), 1.15, R, OSSO)
        for k in LATI:
            for i in range(4):
                z, ap = 5 - i * 5.2, (1.3 - i) * 5; w = math.sin(q * 2 + i * 1.6 + k) * .55 * s.v; f = via((k * 12, 2, z * .8), (k * 18, 7.5 - i * .4 + w * .5, z + ap * .35), (k * 24, 6.5 + w, z + ap * .8 + w * .4), (k * 28, -.5 + w * .3, z + ap * 1.1), (k * 29.5, -6, z + ap * 1.2)); s.arto(f, lambda T, D: (2 - T * 1.6) * (1 + .28 * np.sin(T * TAU * 1.9 - .6)) + .12, lambda T, D: me(me(CR, R, smooth(-.7, 0, D)), INCH, smooth(.78, .95, T) * .8) * (1 - .22 * (np.abs(np.sin(T * TAU * .95 - 1.1)) < .12))[..., None], (0, 0, -k), s.l(26, 7), s.l(90, 14), GUSCIO)
                P = f(np.linspace(.3, .66, s.l(6, 3))); [s.spina(p + V(0, .8, 0), p + V(k * .7, 1.9 + caso(j, i) * 1.0, 0), .42, R, OSSO) for j, p in enumerate(P)]
                if A:
                    for t in np.linspace(.08, .72, 60): p = f(t); o = unit(V(k * (caso(t * 9, i) - .5), 1, caso(t * 7, i, 2) - .5)); r = (2 - t * 1.6) * (1 + .28 * math.sin(t * TAU * 1.9 - .6)); s.arto(np.array([p + o * r * .9, p + o * (r + .5), p + o * (r + .9) + V(k * .3, 0, 0)]), lambda T, D: .05 * (1 - T) + .01, rgb(0x6a3a22), (0, .1, 1), 4, t=V(0, .5, 1), punta=False)
            b = math.sin(q + k) * s.v; J = [(k * 10, 3, 4), (k * 17.5, 6.4, 5), (k * 19.6, 8 + b * .5, 9), (k * (19 + b * .3), 8.6 + b * .9, 13.5)]; pl = lambda T: np.abs(np.sin(T * math.pi * 7)); s.arto(via(*J), lambda T, D: 1.75 + 1.05 * pl(T) ** .6, lambda T, D: me(S, me(CR, R, smooth(-.8, -.1, D)), smooth(.15, .5, pl(T))), (0, 0, -k), s.l(36, 9), s.l(130, 21), GUSCIO)
            # la chela sta in fondo al braccio e guarda in avanti, un poco in dentro
            o = V(*J[3]); an = -k * .30; c, z_ = math.cos(an), math.sin(an); M = np.array([[c, 0, z_], [0, 1, 0], [-z_, 0, c]]); ap = (.10 + .10 * math.sin(q * 2 + k)) * s.v + .04; G = 1.18 if k > 0 else .92
            def giro(P, u): a = ap * u * -1.; Y, Z = P[:, 1], P[:, 2] - 4; return np.stack([P[:, 0], Y * math.cos(a) - Z * math.sin(a), Y * math.sin(a) + Z * math.cos(a) + 4], 1)
            for u, (P, N, F, C, Gr, kd) in s.chele[k]: P2 = giro(P, u); N2 = giro(N + V(0, 0, 4), u) - V(0, 0, 4); s.metti(P2 @ M.T + o, N2 @ M.T, F, C, Gr, kd)
            for u, pt, r0 in ((1, via((0, 1.8, 5), (-k * .6, 5.4 * G, 10 * G), (-k * 1.8, 2.6 * G, 17 * G)), 3), (-1, via((0, -1.8, 5), (-k * .4, -3.2 * G, 10 * G), (-k * 1.6, .4 * G, 16 * G)), 2.5)):
                for i in range(6): p = pt(.34 + i * .1); r = mix(r0 * G, .45, .34 + i * .1); p = giro((p - V(0, u * r * .95, 0))[None], u)[0] @ M.T + o; s.palla(p, (.62, .8, .62), OSSO, GUSCIO, s.l(16, 5))
            for i in range(5): s.spina(V(k * 2.4, 3.2, i * 2) @ M.T + o, V(k * 4, 5.2, i * 2.1) @ M.T + o, .75, S, rgb(0xd98a5c))
            w = math.sin(q * 2 + k) * .35 * s.v; s.peduncolo(k, w, R, S, CR)
            s.arto(via((k * 2, 5.5, 10.5), (k * 3.5, 9, 14.5 + w), (k * 7 + w * 3, 10, 19)), lambda T, D: .32 - T * .24, S, (1, 0, 0), s.l(10, 3), s.l(24, 6)); s.arto(via((k * 3.4, .8, 10.5), (k * 2, 2.6, 12.4), (k * .7, .2 + w, 12.2)), lambda T, D: 1.1 - T * .6, CR * .7, (1, 0, 0), s.l(18, 5), s.l(16, 4))
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]
        cirripedi(s, [((math.sin(a) * r, 11.3 - r * r * .055, math.cos(a) * r - 4), (math.sin(a) * .2, 1, math.cos(a) * .2)) for i in range(9) for a, r in [(caso(i, 1) * TAU, 2 + caso(i, 2) * 6)]])

class Squalo(Mostro):
    ALZA = .15
    def corpo(s):
        g = s.g = pelt(0x3f5a6c, 0x55788c, 0xe4e9e6, -1.6, 9); m = Massa(); m.u((0, 0, 1), (6.6, 6.2, 19), g).via(via((0, .4, -8), (0, .8, -20), (0, 1.6, -32)), lambda t: mix(5, 1.1, t), g, 4).u((0, .8, 18), (6, 4.4, 9), g, 4).via(via((0, 6.1, 10), (0, 5.9, -6), (0, 3.6, -24)), .7, g, 2)
        for k in LATI:
            m.u((k * 5, 1.7, 26.6), (1.1, .6, 1), INCH, .4, True)
            for i in range(5): m.u((k * 6.3, .9, 11.6 - i * 1.7), (1.1, 3.1 - i * .2, .3), rgb(0x16232c), .35, True)
        [m.u((x, 1.5, 26.0 - (x / 16) ** 2 * 5.2), (3.6, 1.75 + .5 * math.cos(x / 11), 3.5), g, 1.6) for x in np.linspace(-14, 14, 11)]
        for k in LATI: m.orbita((k * 16.4, 1.7, 21.4), 1.7, (k, .12, .5), g, (.80, .56), 1.20, .20, .15, 0., 0x16232c)
        m.via(via((-5, -2.2, 21.6), (0, -2.9, 23.6), (5, -2.2, 21.6)), .55, rgb(0x3a1218), .4, 10, True); s.massa(m, g, .17, 1500)
    def sposta(s, P, q): z = P[:, 2]; a = np.clip((26 - z) / 64, 0, 1); return P + np.stack([(np.sin(q - z * .085) * (.35 + 4.6 * a ** 1.7) - .4 * math.sin(q)) * s.v, 0 * z, 0 * z], 1)
    def resto(s, q):
        T_, B, W = rgb(0x3f5a6c), rgb(0x55788c), rgb(0xe4e9e6); sk = lambda T, O: me(B, T_, .4 + O * .6); ln = lambda f: (lambda t: np.stack(np.broadcast_arrays(*f(np.asarray(t, float))), -1).astype(float))
        s.pinna(ln(lambda t: (0, 5.0 - t * .6, 5 - t * 11)), via((0, 7, 3.4), (0, 15, -3.4), (0, 19, -7.6), (0, 13, -7.6), (0, 6.4, -8)), 1.3, lambda T, O: me(sk(T, O), INCH, smooth(.75, 1, O) * smooth(.2, .5, T) * .6)); s.pinna(ln(lambda t: (0, 2.6, -19 - t * 4)), via((0, 4, -20), (0, 7, -23.6), (0, 3.4, -24.6)), .7, sk, 12); s.pinna(ln(lambda t: (0, 3 - t * 3.4, -30.6)), via((0, 5, -32), (0, 11, -38), (0, 16.5, -43), (0, 8, -39), (0, 1.4, -35.4), (0, -4, -38), (0, -8, -40), (0, -3, -34), (0, -.6, -31.4)), .9, sk, 40)
        for k in LATI:
            w = math.sin(q + k) * .8 * s.v; s.pinna(ln(lambda t: (k * 5.0, -1.8 - t * .4, 7 - t * 7.5)), via((k * 7, -2.4, 6), (k * 15, -4.4 + w * .6, -1), (k * 20, -5.6 + w, -7), (k * 13, -4 + w * .5, -6), (k * 6, -2.6, -2)), 1., lambda T, O: me(B, W, O * .3)); s.pinna(ln(lambda t: (k * 3.2, -1.6, -12 - t * 4)), via((k * 4, -2, -12.6), (k * 9, -3.6, -17), (k * 4, -2, -17)), .6, lambda T, O: np.broadcast_to(B, (*T.shape, 3)), 12); s.occhio((k * 16.4, 1.7, 21.4), 1.7, (k, .12, .5), 0xd8c23a, 0x1c262c, .75)
            for i in range(3): s.segno((k * (4.4 + i * .2), 4.9 - i * .7, 6 - i * 1.3), (k * (5.2 + i * .2), 4 - i * .7, 3.4 - i * 1.3), (k * (5 + i * .1), 4 - i * .7, .4 - i * 1.3))
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]
        for i in range(-6, 7):
            for riga in range(s.l(3, 1)): x = i * .78 + (riga % 2) * .35; z = 23.0 - abs(i) * .28 - riga * .5; s.spina((x, -1.6, z), (x * 1.03, -3.0 + riga * .35, z + .2), .42, OSSO, rgb(0xfffdf2))

class Polpo(Mostro):
    def corpo(s):
        vi, g, sc = rgb(0x8c3f84), pelt(0x8c3f84, 0xa8558f, 0xc987ab, -1, 7), rgb(0x5b2563); m = Massa(); m.u((0, 1, 0), (13, 5, 12.5), g).u((0, 8, 1), (9.6, 8.4, 9), g, 4).via(via((0, 12, -2), (0, 22, -7), (0, 24, -15), (0, 20, -19)), lambda t: 9 + math.sin(t * 2.6) * 3.6 - t * 3, g, 4).u((0, 11.5, 4), (8.6, 6.2, 7), g, 4)
        for k in LATI:
            O = V(k * 7.6, 15.2, 7.4); m.molle(O, 3.1, (k * .80, .18, 1), lambda P, O=O: me(g(P), sc, np.exp(-((np.linalg.norm(P - O, axis=1) - 2.4) / 1.5) ** 2) * .7), (.72, .46), 1.55, -.20, 0x2a1024, rgb(0xd8a8b4), 1.3)
            # le papille sopra l'occhio: due cornini di pelle, come quando un polpo si arrabbia
            for (x, y, z), lu, r in (((6.6, 18.4, 7.0), 3.4, 1.15), ((8.8, 17.8, 4.6), 2.2, .9), ((4.6, 18.6, 5.2), 1.7, .8)): m.via(via((k * x, y - 1.2, z), (k * (x + .5), y + lu * .5, z - .5), (k * (x + 1.1), y + lu, z - 1.6)), lambda t, r=r: r * (1 - t) ** .8 + .14, lambda P: me(g(P), sc, .45), 1.5, 6)
        f = via((6.5, 6, 6), (10.2, 7, 9.2), (12.6, 9.2, 11.4)); m.via(f, lambda t: 2.5 - t * .9, lambda P: me(g(P), rgb(0xe0a0a8), smooth(7, 12, P[:, 2]) * .6), 1.6).via(via(f(.5), f(.8), f(1.) + (f(1.) - f(.9)) * 5), lambda t: .8 + t * .55, rgb(0x2a0f22), .25, 6, True)
        def grinze(P): return .10 * (nube(P, .9, 8) - .5) + .05 * smooth(.55, .8, nube(P, 2.6, 4))
        s.massa(m, g, .20, 1700, grinze if s.A else None, MOLLE)
    def sposta(s, P, q): w = smooth(9, 26, P[:, 1]); b = .035 * math.sin(q * 2) * s.v; return P + np.stack([P[:, 0] * b * w + math.sin(q) * .8 * w * s.v, 0 * w, (P[:, 2] + 9) * b * w], 1) * smooth(29, 21, np.linalg.norm(P[:, [0, 2]] + V(0, 9), axis=1))[:, None]
    def resto(s, q):
        vi, sc, ro = rgb(0x8c3f84), rgb(0x5b2563), rgb(0xf0b3c4); [s.occhio((k * 7.6, 15.2, 7.4), 3.1, (k * .80, .18, 1), 0xe0a02c, 0x6a3a1c, -.72) for k in LATI]
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]
        tentacoli(s, 'polpo', [((i + .5) / 8 * TAU, 9.5, 38 + i % 3 * 4, 4, 0) for i in range(8)], 24, lambda T, D: me(me(vi, sc, smooth(.2, .9, T) * .7), rgb(0xc27ab0), smooth(.75, 1, D) * .25), ro, q)

class Kraken(Mostro):
    def corpo(s):
        g, sc, ne, sa = pelt(0x8c2528, 0xa8402f, 0xb86a55, -1, 10), rgb(0x8c2528), rgb(0x3f0d14), rgb(0xe8b48c); m = Massa(); m.u((0, 2, 0), (20, 7, 19), g).u((0, 12, 2), (14.5, 12, 13), g, 6).via(via((0, 18, -2), (0, 33, -9), (0, 45, -20), (0, 52, -33)), lambda t: 15.5 + math.sin(t * 2.9) * 3 - t * 13, g, 6, 12).via(via((0, 32, 6), (0, 48, -4), (0, 56, -19)), lambda t: 2.4 - t, ne, 3)
        for k in LATI: m.u((k * 10.5, 18, 10), (6.4, 6.4, 6), g, 3).via(via((k * 13, 28, -2), (k * 13.5, 39, -11), (k * 7, 49, -24)), lambda t: 2.6 - t * 1.4, lambda P: me(sc, ne, .5 + .3 * np.sin(P[:, 1])), 2.4).u((k * 15, 9, -2), (4, 5, 6), g, 3)
        for k in LATI:
            O = V(k * 11.6, 18.6, 12.6); m.molle(O, 4.7, (k * .70, .10, 1), lambda P, O=O: me(g(P), ne, np.exp(-((np.linalg.norm(P - O, axis=1) - 3.9) / 2.4) ** 2) * .85), (.72, .46), 1.50, -.30, 0x1c0508, rgb(0xb8623e), 1.3)
            for (x, y, z), lu, r in (((9.6, 23.6, 13.2), 6.2, 1.9), ((14.0, 22.8, 10.4), 4.4, 1.5), ((6.6, 24.0, 11.4), 3.0, 1.3)): m.via(via((k * x, y - 1.6, z), (k * (x + 1.0), y + lu * .5, z - .8), (k * (x + 2.2), y + lu, z - 2.8)), lambda t, r=r: r * (1 - t) ** .8 + .18, lambda P: me(g(P), ne, .7), 2.2, 6)
        for i in range(18): a, h = caso(i, 7) * TAU, caso(i, 8); r = 15.5 - h * 7; z = -5 - h * 20 + math.cos(a) * r; m.u((math.sin(a) * r * 1.08, 22 + h * 24, z), (1.1 + caso(i, 6) * 1.5,) * 3, rgb(0xb4523c), 1.6)
        def grinze(P): return .16 * (nube(P, .6, 8) - .5) + .08 * smooth(.55, .8, nube(P, 1.8, 4))
        s.massa(m, g, .28, 2100, grinze if s.A else None, MOLLE)
    def sposta(s, P, q): w = smooth(16, 50, P[:, 1]) * smooth(38, 28, np.linalg.norm(P[:, [0, 2]] + V(0, 14), axis=1)); b = .03 * math.sin(q * 2) * s.v; return P + np.stack([P[:, 0] * b * w + math.sin(q) * 1.6 * w * s.v, 0 * w, (P[:, 2] + 14) * b * w], 1)
    def resto(s, q):
        sc, ne, sa = rgb(0x8c2528), rgb(0x3f0d14), rgb(0xe8b48c)
        for k in LATI:
            s.occhio(V(k * 11.6, 18.6, 12.6) + unit(V(k * .70, .10, 1)) * .32, 4.72, (k * .70, .10, 1), 0xff9a1f, 0x6d1a12, -.78, .45); w = math.sin(q * 2 + k) * 1.8 * s.v; ln = lambda t: np.stack([k * (7.5 - t * 5), 38 + t * 14, -14 - t * 18], -1); s.pinna(ln, via((k * 13, 36, -14), (k * 24, 43 + w, -23), (k * 25, 51 + w, -32), (k * 14, 55 + w * .5, -38), (k * 3, 54, -36)), 1.5, lambda T, O: me(sc, ne, O * .8), 60, 8, .5)
            for i in range(4): s.spina((k * (13 - i * 1.6), 29 + i * 6.2, -3.5 - i * 5), (k * (18 - i * 1.6), 34.5 + i * 6, -4 - i * 5.4), 1.7, ne, sa, (k * 1.4, -.4, 0))
        s.segno((15.5, 34, -2), (14, 38, .4), (10, 41, 1.4), r=.34, c=0xcf8a68); s.segno((16.5, 31, -4), (15.4, 35, -.6), (12, 38.6, 1.6), r=.28, c=0xcf8a68)
        cirripedi(s, [((math.sin(a) * 15.6, 28 + h * 12, -5 - h * 9 + math.cos(a) * 14.6), (math.sin(a), .35, math.cos(a))) for i in range(42) for a, h in [((caso(i % 6, 1) - .5) * 2.6 + (caso(i, 3) - .5) * .30, caso(i % 6, 2) + (caso(i, 4) - .5) * .32)]])
        s.lumi += [((0, 7, 34), 85, (1., .16, .06))] + [((k * 14, 17, 22), 14, (1., .5, .1)) for k in LATI]
        tentacoli(s, 'kraken', [((i + .5) / 10 * TAU, 14, *((72, 4.6, 2) if i in (1, 8) else (52 + i % 4 * 4, 6, 0))) for i in range(10)], 30, lambda T, D: me(me(sc, ne, smooth(.15, .95, T) * .75), rgb(0xc25a40), smooth(.75, 1, D) * .3), sa, q)

class Medusa(Mostro):
    ALZA = .3
    def resto(s, q):
        A = s.A; aq, ve, ro, ch = map(rgb, (0x2fa9c4, 0x8fe6f0, 0xf084c4, 0xe2fbff)); po = .055 * math.sin(q * 2) * s.v; n, m = (256, 80) if A else (48, 12); a = np.linspace(0, TAU, n + 1); v = np.linspace(.004, 1, m); AA, W = np.meshgrid(a, v); orl = 1 + .045 * np.cos(AA * 16) + .03 * np.cos(AA * 8)
        def campana(AA, W, k=1.): r = 16.5 * k * np.sin(np.minimum(1, W * 1.04) * math.pi * .56) * (1 + (orl - 1) * smooth(.6, 1, W)) * (1 + po * W); y = 1.5 + 14 * k * np.cos(W * math.pi * .54) * (1 - po) + .25 * np.cos(AA * 32) * smooth(.3, .8, W) * (1 if A else 0); return np.stack([np.sin(AA) * r, y - smooth(.9, 1, W) * (1 + (.8 if A else .25) * np.cos(AA * 16)), np.cos(AA) * r], -1)
        P = campana(AA, W); N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) + 1e-12); N[0] = su; N = np.where((N * (P - V(0, -4, 0))).sum(-1, keepdims=True) < 0, -N, N); N[:, -1] = N[:, 0]; costa = smooth(.55, 1, np.cos(AA * 32)) * smooth(.25, .6, W); pet = np.abs(np.hypot((((AA / TAU) * 4 + .5) % 1 - .5) * 2.2, (W - .31) * 6.4) - .62); C = me(me(ve, aq, smooth(.1, .85, W)), ch, costa * .55); C = me(me(C, ro, 1 - smooth(.1, .24, pet)), ch, smooth(.93, 1, W) * .6); s.griglia(P, C, GELO if A else PELLE, N=N, dritto=True, grana=np.stack([AA * 3, W * 4], -1) * .3)
        if A: Pi = campana(AA, W, .94) - V(0, .5, 0); s.griglia(Pi, C, GELO, N=-N, dritto=True)
        b, w = np.meshgrid(np.linspace(0, TAU, s.l(96, 24) + 1), np.linspace(0, 1, s.l(16, 4))); s.griglia(np.stack([np.sin(b) * 15.2 * (1.004 - w), 2.0 + 7.4 * np.sin(w * 1.5), np.cos(b) * 15.2 * (1.004 - w)], -1), me(rgb(0x1b7f9c), ro, w), GELO if A else PELLE, verso=-su)
        if A:  # i quattro anelli rosa, dentro
            for i in range(4): t = np.linspace(.5, TAU - .5, 60); c = (i + .5) / 4 * TAU; ce = V(math.sin(c), 0, math.cos(c)) * 6.2 + V(0, 11, 0); x = V(math.cos(c), 0, -math.sin(c)); y = V(math.sin(c) * .8, -.45, math.cos(c) * .8); s.tubo(ce + x * np.cos(t)[:, None] * 2.6 + y * np.sin(t)[:, None] * 2.6, .55 + .12 * np.sin(t * 14), ro, LISCIO, 12)
        for i in range(6):
            a0 = i / 6 * TAU; f = lambda k: (lambda t: (lambda r, g: np.stack([np.sin(g) * r, 3 - t * 9, np.cos(g) * r], -1))(3 + t * 15 + k * np.sin(t * 23 + i) * .7, a0 + np.sin(t * 4 + i + math.sin(q + i) * .5 * s.v) * .35 + k * .5 / (1 + t * 3))); s.pinna(f(-1), f(1), .4, lambda T, O: me(ro, ch, np.clip(np.abs(O - .5) * 1.3 + T * .2, 0, 1)), 40, 0, .7, GELO if A else PELLE)
        for i in range(8): P, L = braccio((i + .5) / 8 * TAU, 13, 38 + i % 3 * 5, .95, 1 if i % 2 else -1, i * 2.4, q, s.v, True); P[3:, 1] = np.minimum(P[3:, 1], -2.4) if A else P[3:, 1]; f = via(*P); an = lambda T: np.maximum(0, np.sin(T * 75)) ** 3; s.arto(f, lambda T, D: .95 * (1 - T * .62) * (1 + .42 * an(T) * (1 if A else 0)), lambda T, D: me(me(aq, ro, smooth(.2, 1, T)), ch, an(T) * .8), (0, 1, .01), s.l(20, 4), s.l(260, 26), GELO if A else PELLE)
        for i in range(36 if A else 18):
            i2 = i * (1 if A else 2); a0, far = i2 / 36 * TAU, 24 + caso(i2, 4) * 12; f = lambda t: (lambda g, r: np.stack([np.sin(g) * r, 1.6 - 7 * np.sin(t * 1.7) - t * 1.5 + np.sin(q + i2) * t * 1.2 * s.v, np.cos(g) * r], -1))(a0 + np.sin(t * 5 + i2) * .13 + t * .06 * math.sin(q + i2 * .7) * s.v, 16 + (far - 16) * t ** .9); s.arto(f, lambda T, D: .36 * (1 - T * .7) * (1 + .5 * np.maximum(0, np.sin(T * 80)) * (1 if A else 0)), lambda T, D: me(ch, ve if i2 % 3 else ro, T), (0, 1, .01), s.l(8, 3), s.l(110, 10), GELO if A else PELLE, punta=False)
        s.lumi += [((0, 7, 0), 26, (.25, .85, 1.)), ((0, -1.5, 0), 16, (.9, .35, .8))]

class Pescatrice(Mostro):
    ALZA = .75
    def corpo(s):
        no, pr = rgb(0x2c2440), rgb(0x4a3a5e); g = pelt(0x2c2440, 0x4a3a5e, 0x6d5d78, -3, 6); ge, go = rgb(0x7d1f33), rgb(0x1f0710); m = Massa(); m.u((0, 4, -3), (13.5, 12, 15), g).via(via((0, 4, -10), (0, 4, -18), (0, 4.4, -25)), lambda t: mix(9, 1.6, t), g, 4, 8).u((0, 9, 8), (11, 5.6, 9), g, 3).via(via((-12, 0, 3), (-10, -2.6, 13), (0, -3.4, 19.6), (10, -2.6, 13), (12, 0, 3)), 2.1, g, 2.5, 18).u((0, -3.5, 9), (10, 3.5, 9), g, 3).via(via((-11.4, 3.6, 4), (-9.6, 6.2, 11.4), (0, 6.6, 16.8), (9.6, 6.2, 11.4), (11.4, 3.6, 4)), 1.75, g, 2.2, 18)
        for k in LATI:
            O = V(k * 8.2, 13.0, 9.2); m.molle(O, 2.7, (k * .62, .25, 1), lambda P, O=O: me(g(P), no * .6, np.exp(-((np.linalg.norm(P - O, axis=1) - 2.3) / 1.2) ** 2) * .8), (.76, .56), 1.5, -.18, 0x120a18, pr, 1.2)
        for i in range(26): a, z = (caso(i, 3) - .5) * 2.6, -14 + caso(i, 4) * 18; r = 12 * math.sqrt(max(.1, 1 - ((z + 3) / 15) ** 2)); m.u((math.sin(a) * r * 1.1, 4 + math.cos(a) * r, z), (1.2,) * 3, pr, 1.2)
        m.u((0, 3, 15), (9.4, 4.8, 11), lambda P: me(go, ge, smooth(6, 16, P[:, 2])), 1, True)
        for k in LATI:
            for i in range(3): m.via(via((k * (12.6 - i), 8 - i, -1 - i * 2.4), (k * (13.3 - i), 3, -2 - i * 2.4), (k * (11.6 - i), -1, -1.4 - i * 2.4)), .45, go, .5, 6, True)
        s.massa(m, g, .19, 2100, (lambda P: .14 * (nube(P, .8, 8) - .5) + .10 * smooth(.56, .8, nube(P, 2.2, 4))) if s.A else None, PESCE)
        # le gengive: un cordone di carne lungo le mascelle, che sale attorno a ogni dente come una guaina
        w = Massa(); ro, sc = rgb(0x9a4a62), rgb(0x4e1a34); carne = lambda P: me(sc, ro, nube(P, 1.1, 6)); s.denti = morso()
        for giu in (1, 0):
            a = np.linspace(-1.36, 1.36, 21); z = np.abs(a) / 1.25; L = np.stack([np.sin(a) * 9.4, -2.3 + .7 * z ** 2, 4.4 + np.cos(a) * 12.6], 1) if giu else np.stack([np.sin(a) * 8.2, 6.0 - .9 * z ** 2, 2.6 + np.cos(a) * 11.4], 1); w.via(via(*L), lambda t: 1.15 - .5 * abs(2 * t - 1) ** 3, carne, .5, 30)
        for b, d, lu, r, giu, fila in s.denti: w.via(via(b - d * .8, b + d * .1, b + d * (.35 + lu * .16)), lambda t, r=r: r * (2.3 - 1.0 * t), lambda P: me(ro, rgb(0xc88a96), .3 * nube(P, 2, 3)), .55, 4)
        s.massa(w, carne, .13, 900, None, GENGIVA)
    def sposta(s, P, q):
        x, y, z = P.T; a = .11 * (.5 - .5 * math.cos(q)) * s.v; w = smooth(2.2, -.6, y) * smooth(3, 11, z) + (1 - smooth(2.2, -.6, y)) * 0; Y, Z = y - 1, z - 3; an = a * w; y2 = 1 + Y * np.cos(an) - Z * np.sin(an); z2 = 3 + Y * np.sin(an) + Z * np.cos(an); c = np.clip((-z - 10) / 24, 0, 1); r = smooth(15.5, 26, y) * smooth(1, 4, z); return np.stack([x + math.sin(q - 1) * 3.2 * c ** 1.5 * s.v + 1.1 * r * math.sin(q + .4) * s.v, y2 + .5 * r * math.sin(q * 2) * s.v, z2], 1)
    def esca(s, q):
        """La lanterna: la punta dell'asta che si gonfia in un bulbo di carne velata, con la pelle scura che le scende sopra a lembi, le vene, il poro da cui entrano i batteri e le frange."""
        A = s.A; sc, ve, ca, vivo = rgb(0x3a2a46), rgb(0x8a5a72), rgb(0xd99a72), rgb(0xffc98a); m = Massa(); C0 = V(.1, 19.9, 23.5)
        def carne(P):
            v = P - C0; h = v[:, 1] + (nube(P, 1.5, 4) - .5) * 1.9; an = np.arctan2(v[:, 0], v[:, 2]); dentro = np.exp(-(np.linalg.norm((v - V(.1, -.7, .3)) / V(1.7, 1.9, 1.7), axis=1) ** 2) * .55); c = me(ca, vivo, np.clip(dentro * 1.5, 0, 1)); ven = smooth(.86, .985, np.abs(np.sin(an * 3.5 + v[:, 1] * .9 + (nube(P, 2.2, 9) - .5) * 5))) * smooth(-2.2, .4, v[:, 1]); c = me(c, ve * .55, ven * .7); return me(c, sc, smooth(.55, 1.5, h))
        m.via(via((0, 23.4, 21.9), (0, 22.4, 22.9), (.05, 21.2, 23.4)), lambda t: .62 + t * .75, carne, .5, 5).u(C0, (1.95, 2.15, 1.85), carne, .9).u(C0 + V(-.75, -.9, .35), (1.25, 1.2, 1.3), carne, .8).u(C0 + V(.85, .35, -.3), (1.15, 1.35, 1.2), carne, .8).u(C0 + V(.35, -1.75, .3), (1.05, 1.15, 1.0), carne, .8)
        for i in range(13): a = i / 13 * TAU + caso(i, 2) * .4; h = .75 - caso(i, 3) * 1.5; m.via(via(C0 + V(math.sin(a) * 1.25, 1.5, math.cos(a) * 1.2), C0 + V(math.sin(a) * 1.93, .9, math.cos(a) * 1.85), C0 + V(math.sin(a) * 2.02, h - .3, math.cos(a) * 1.92)), lambda t: .30 - t * .16, carne, .35, 4)
        m.u(C0 + V(-.25, -1.0, 2.05), (.62, .52, .3), carne, .3).u(C0 + V(-.25, -1.0, 2.2), (.27, .2, .5), rgb(0x5a2430), .16, True)
        def grinze(P): return -.10 * np.maximum(0, nube(P, 2.6, 8) - .5) * 3 + .012 * np.sin(P[:, 1] * 9 + np.sin(P[:, 0] * 4) * 1.5) * smooth(-1.2, .8, (P - C0)[:, 1])
        P, N, F = m.pelle(.07 if A else .42, grinze if A else None)
        if not A: Q, T = dirada(P, F, 300); N = N[vicini(Q, P)]; P = Q; F = np.c_[T, T[:, 2]]
        C = m.colori(P, carne); G = P[:, [0, 1]] * UNITA; s.metti(P, N, F, C, G, ESCA if A else LISCIO)
        if not A: L = smooth(1.3, -.4, (P - C0)[:, 1])[:, None]; s.metti(P + N * .03, N, F, C * (.05 + .95 * L) * V(1., .82, .62), G, LISCIO, dove='luci')
        # le frange: nascono grosse dal bulbo e finiscono in un bottoncino acceso
        for i in range(9 if A else 6):
            a = i / (9 if A else 6) * TAU + .3 + caso(i, 5) * .4; lu = 3.2 + caso(i, 6) * 3.4; w = math.sin(q * 2 + a) * .55 * s.v; w2 = math.cos(q * 2 + a * 1.7) * .4 * s.v; o = V(math.sin(a), 0, math.cos(a)); f = via(C0 + o * .75 - su * 1.5, C0 + o * 1.35 - su * (2.3 + lu * .15), C0 + o * (1.25 + caso(i, 7)) - su * (2.2 + lu * .6) + V(w * .5, 0, w2 * .5), C0 + o * (.8 + caso(i, 8) * 1.5) - su * (2.2 + lu) + V(w, 0, w2)); ra = lambda T, D: (.44 * (1 - T) ** 1.5 + .11) * (1 + (.10 * np.sin(T * 40 + i) if A else 0)) + .15 * np.exp(-((T - .95) / .045) ** 2); co = lambda T, D: me(me(ca, ve, smooth(0, .6, T)), vivo, smooth(.86, .96, T)); s.arto(f, ra, co, (1, 0, .1), s.l(16, 4), s.l(60, 6), ESCA if A else LISCIO)
            if not A: s.arto(f, lambda T, D: ra(T, D) + .03, lambda T, D: co(T, D) * (.10 + .9 * smooth(.8, .97, T) + .5 * smooth(.35, 0, T))[..., None] * V(1., .82, .62), (1, 0, .1), 4, 6, LISCIO, dove='luci')
    def resto(s, q):
        no, pr = rgb(0x2c2440), rgb(0x4a3a5e)
        # i denti nascono larghi dentro la guaina, si piegano verso la gola e finiscono a punta: ambrati alla radice, bianchi in cima
        for b, d, lu, r, giu, fila in s.denti:
            f = via(b - d * .5, b + d * lu * .35 + V(0, 0, .10 * lu), b + d * lu * .72 + V(0, 0, .06 * lu), b + d * lu - V(0, 0, .10 * lu)); s.arto(f, lambda T, D: r * ((1 - T) ** .72 * .94 + .06 * (1 - T)) + .018, lambda T, D: me(me(rgb(0x7a5a3c), rgb(0xe6d9b4), smooth(.08, .55, T)), rgb(0xfffaf0), smooth(.6, 1, T)), (1, .02, .03), s.l(18, 4), s.l(22, 2), kind=GUSCIO, punta=False)
        L6 = rgb(0x8ff6ff); vi = rgb(0x9a6f9c); v2 = rgb(0x8a5f8c)
        for k in LATI:
            s.occhio(V(k * 8.2, 13.0, 9.2) + unit(V(k * .62, .25, 1)) * .14, 2.7, (k * .62, .25, 1), 0xb6f04a, 0x2c3a26, .1, .35); w = math.sin(q * 2 + k) * 1.3 * s.v; s.pinna(lambda t: np.stack([k * (11.8 + 0 * t), 3 + t * 2.4, -4 - t * 5], -1), via((k * 15, 1, -3), (k * 21, 2 + w, -7), (k * 22, 6 + w, -12), (k * 17, 8 + w * .5, -12)), .6, lambda T, O: me(pr, vi, O), 28, 7)
            for i in range(9): c = (k * (13 - abs(i - 3) * .5 - max(0, i - 5) * 1.6), 3.4 + math.sin(i) * .7, 3 - i * 2.8); s.palla(c, (.42,) * 3, L6, LISCIO, s.l(14, 4)); s.palla(c, (.45,) * 3, L6, LISCIO, s.l(14, 4), dove='luci')
        s.pinna(lambda t: np.stack([0 * t, 15 - t * 6 - t * t * 2, -3 - t * 17], -1), lambda t: np.stack([0 * t + math.sin(q) * .5 * s.v, 21 - t * 9 + np.abs(np.sin(t * 22)) * 2, -6 - t * 18], -1), .7, lambda T, O: me(no, v2, O), 60, 7, .3); s.pinna(lambda t: np.stack([0 * t, 6 - t * 3.4, 0 * t - 23.6], -1), via((0, 9, -25), (0, 15, -32), (0, 9, -34.5), (0, 2, -34.5), (0, -5, -31), (0, 1, -25)), .7, lambda T, O: me(no, v2, O), 60, 9, .3)
        s.arto(via((0, 14.6, 3), (0, 23, 4), (0, 28.5, 12), (0, 26, 20), (0, 22, 23)), lambda T, D: .95 - T * .55, lambda T, D: me(pr, rgb(0xa58bb0), T), (1, 0, 0), s.l(20, 6), s.l(60, 14))
        s.esca(q)
        s.lumi += [((0, 18.6, 26.2), 60, (1., .55, .20))] + [((k * 17, 3.4, 2), 1, (.3, .9, 1.)) for k in LATI]

class Serpente(Mostro):
    SP = [(0, 27, 17), (0, 25, 12.5), (.6, 19, 10), (1.6, 11, 11.5), (2, 3, 13), (.6, -5, 9.5), (-2, -3, 4), (-3, 7, -1), (-1.6, 9.6, -5.5), (.8, 4, -10), (2.4, -5, -14.5), (2, -2, -19), (.4, 5.4, -23.5), (-1.6, 3.8, -28), (-2.2, -4, -32), (-1.4, -3, -36.5), (0, 1.8, -40.5), (1.2, 0, -45), (1.6, -3, -49)]
    def corpo(s):
        gi, pr, oro = rgb(0x1f8a68), rgb(0x0f4f49), rgb(0xe3d08a); g = pelt(0x1f8a68, 0x0f4f49, 0xe3d08a, 25.4, 5); m = Massa(); m.u((0, 28.5, 17), (5.4, 4.8, 6.4), g).via(via((0, 29, 19), (0, 28.8, 25), (0, 27.6, 31)), lambda t: mix(4.4, 2.6, t), g, 2.5, 8).via(via((0, 24.4, 17), (0, 22.4, 23), (0, 21.8, 28.6)), lambda t: mix(3.6, 1.7, t), lambda P: me(oro, gi, smooth(24, 26, P[:, 1])), 2, 8)
        for k in LATI: m.via(via((k * 3.6, 31.8, 14), (k * 4.2, 32.6, 19.5), (k * 2.6, 30.8, 25)), lambda t: 1.5 - abs(t - .5), pr, 1.2, 8).u((k * 1.4, 29.8, 32), (1.1, 1, 1.4), g, .8).u((k * 4.6, 27, 15), (1.8, 2.6, 3), g, 1.4)
        for k in LATI: m.orbita((k * 4, 30.4, 21), 1.55, (k, .25, .55), lambda P: me(g(P), pr, smooth(30.4, 31.8, P[:, 1]) * .8), (.90, .56), 1.22, .28, .17, -.14)
        m.u((0, 25, 26), (2.7, 1.7, 7), rgb(0x7f1c26), .8, True); [m.u((k * 1.7, 30.2, 33), (.45, .45, .6), INCH, .3, True) for k in LATI]; s.massa(m, g, .13, 1300, kind=SCAGLIE)
    def sposta(s, P, q):
        x, y, z = P.T; h = smooth(5, 25, y) * smooth(-2, 5, z + (y - 5) * .3); a = .10 * (.5 - .5 * math.cos(q * 2)) * s.v; w = smooth(25.8, 24.8, y) * smooth(14, 19, z) * (y > 17); Y, Z = y - 25, z - 15; y1 = y + (-Z * a) * w; c = 1 - h; return np.stack([x + (math.sin(q) * 1.7 * h + np.sin(q - z * .16) * 1.1 * c * smooth(8, -2, z)) * s.v, y1 + (math.sin(q * 2) * .5 * h + np.sin(q - z * .13) * .9 * c * smooth(4, -4, z)) * s.v, z + math.cos(q) * .8 * h * s.v], 1)
    def resto(s, q):
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]; A = s.A; gi, pr, oro, fi = map(rgb, (0x1f8a68, 0x0f4f49, 0xe3d08a, 0xe8893a)); sp = via(*s.SP); gr = lambda t: mix(3.9, 5.4, smooth(0, .3, t)) * (1 - smooth(.38, 1, t) * .86)
        def tinta(T, D): b = smooth(.55, .9, np.sin(T * 96)); c = me(me(gi, pr, b * .75), rgb(0x9bcf62), smooth(.35, .1, np.abs(D)) * .35); return me(oro * (1 - .3 * (np.sin(T * 320) > .8))[..., None], me(c, pr, smooth(.6, 1, D) * .6), smooth(-.62, -.38, D))
        s.arto(sp, lambda T, D: gr(T) * np.where(D < -.45, 1 + .045 * np.sin(T * 320) * (1 if A else 0), 1), tinta, (-1, 0, 0), s.l(56, 10), s.l(640, 76), SCAGLIE); t0 = np.linspace(0, 1, 800); Q0 = sp(t0); T0 = unit(np.gradient(Q0, axis=0)); D0 = unit(np.cross(T0, V(-1, 0, 0) - T0 * -T0[:, :1])); dor = lambda k: np.stack([np.interp(k, t0, D0[:, j]) for j in range(3)], -1)
        for a, b, h in ((.05, .26, 4.4), (.33, .55, 4), (.6, .8, 3), (.84, .98, 2.2)): kk = lambda t: a + (b - a) * t; de = lambda t: .55 + .45 * np.abs(np.sin(t * (b - a) * 130)); s.pinna(lambda t: sp(kk(t)) + dor(kk(t)) * (gr(kk(t)) * .9)[:, None], lambda t: sp(kk(t)) + dor(kk(t)) * (gr(kk(t)) + h * de(t) * np.sin(np.clip(t * 1.02, .02, .98) * math.pi) ** .4)[:, None], .5, lambda T, O: me(pr, fi, smooth(.05, .8, O)), 60, round((b - a) * 130 / math.pi))
        for k in LATI:
            s.occhio((k * 4, 30.4, 21), 1.55, (k, .25, .55), 0xffc21f, 0xc44a1c, .8, .25); s.arto(via((k * 3.4, 31.6, 14), (k * 5.6, 37, 9), (k * 6.4, 39.6, 2.6), (k * 5, 43, -2)), lambda T, D: (1.5 - T * 1.4) * (1 + .08 * np.sin(T * 90) * (1 if A else 0)) + .05, lambda T, D: me(rgb(0x9a8a62), OSSO, T), (0, 1, .4), s.l(24, 6), s.l(120, 12), GUSCIO, punta=False)
            w = math.sin(q * 2 + k) * .45 * s.v; s.pinna(lambda t: np.stack([k * (4.0 - t * .6), 31 - t * 9, 13 - t * 1.4], -1), via((k * 7, 38, 8), (k * (12.5 + w), 36, 5.6), (k * (14 + w), 29, 5), (k * (12 + w), 22, 6), (k * 6, 18.6, 9.4)), .5, lambda T, O: me(me(pr, fi, smooth(.1, .65, O)), oro, smooth(.8, 1, O)), 54, 6, .25)
            for i in range(6):
                z = 20.5 + i * 1.9; x = mix(3.4, 1.7, i / 5); f = 1.8 if i == 4 else 1; s.spina((k * x, 26.6, z), (k * x * .95, 26.4 - 1.9 * f, z + .3), .42 * math.sqrt(f), OSSO)
                if i < 5: s.spina((k * x * .72, 23.2, z - .6), (k * x * .75, 24.9, z - .5), .38, OSSO)
            s.arto(via((k * 2, 28, 31), (k * 6, 26, 33), (k * (9 + w), 21, 30), (k * (13 + w * 3), 19 + w, 25)), lambda T, D: .42 - T * .34, fi, (0, 1, 0), s.l(12, 4), s.l(50, 10))
        w = math.sin(q * 2) * .9 * s.v; s.arto(via((0, 23.4, 22), (0, 24, 29), (.6 + w * .5, 23, 34), (1.6 + w, 24.4, 37)), lambda T, D: .8 - T * .62, rgb(0xd1384a), (1, 0, 0), s.l(20, 6), s.l(30, 8))
MOSTRI = dict(granchio=Granchio, squalo=Squalo, polpo=Polpo, medusa=Medusa, pescatrice=Pescatrice, serpente=Serpente, kraken=Kraken)
