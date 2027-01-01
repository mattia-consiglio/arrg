"""I sette mostri: granchio, squalo martello, polpo, medusa, rana pescatrice, serpente e kraken.

Le misure sono in unità del gioco: una vale 20 centimetri. Il corpo è scolpito una volta sola; ogni posa lo piega e rifà le braccia."""
import math, os
import numpy as np
from forme import *
from opera import su, TAU, scatolina
from scultura import Creta, dirada, vicini
GIOCO = 'GIOCO' in os.environ or float(os.environ.get('FITTO', 1)) > 1  # le versioni per le immagini cotte, anche quelle da lontano: ventose e tentacoli negli stessi posti del modello definito
FITTO = float(os.environ.get('FITTO', 1))  # quanto è più fitta la versione leggera: 1 per il sito, di più per il livello da vicino che riceve le immagini cotte (cotto.py)
PELLE, SCAGLIE, GUSCIO, GELO, ESCA, MOLLE, PESCE, GENGIVA, IRIDE, VELO, RETE, TESTA, DENTE, PLACCA, OSSA = 29, 25, 38, 36, 43, 45, 46, 47, 49, 50, 51, 52, 53, 55, 56
def bocca():
    """Il filo delle due mascelle, da un angolo all'altro: quella di sotto sporge e risale, come nelle pescatrici vere."""
    return via((-10.8, 4, 4.5), (-9.4, 8.6, 9.6), (-5, 11.2, 13), (0, 11.9, 14.2), (5, 11.2, 13), (9.4, 8.6, 9.6), (10.8, 4, 4.5)), via((-10.8, 2.4, 4.5), (-11, -1.2, 11), (-7, -2.2, 19), (0, -1.2, 22.5), (7, -2.2, 19), (11, -1.2, 11), (10.8, 2.4, 4.5))
def morso():
    """I denti della pescatrice nascono sul filo della mascella: aghi di misure molto diverse, storti, che si aprono in fuori. Base, verso, lunghezza, grossezza, sotto."""
    D = []; su_, giu_ = bocca()
    for giu, f, n in ((0, su_, 31), (1, giu_, 33)):
        for i in range(n):
            t = .07 + .86 * (i + .5 + (caso(i, 1, giu) - .5) * .5) / n; c = 1 - abs(2 * t - 1); b = f(np.array([t]))[0]; h = caso(i, 5, giu); lu = (1.5 + 5.6 * h ** 1.7) * (.55 + .6 * c) * (1.25 if giu else 1.05); fu = unit(V(b[0], 0, b[2] - 6)); d = V(0, 1 if giu else -1, 0) + fu * ((.30 if giu else .12) * (caso(i, 6, giu) * 1.5 - .15)) + V(caso(i, 8, giu) - .5, 0, caso(i, 9, giu) - .5) * .30; D.append((b, unit(d), lu, min(.55, .19 + lu * .048), giu))
    return D
OSSO, INCH = rgb(0xf3ead0), rgb(0x0b0a0d)
AZZURRA = os.environ.get('MEMBRANA') == 'azzurra'; UNITA = .2; LATI = (1, -1)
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
    def orbita(s, c, r, verso, t, apre=(.82, .52), gonfio=1.20, sopra=.24, sotto=.15, piega=0., orlo=0x2a1218, k=.55, pieghe=0):
        """L'occhio dentro la carne: una gobba che si fonde con la testa, la palpebra di sopra che pesa, quella di sotto più sottile, e il taglio da cui si affaccia il bulbo."""
        c, d = V(*c), unit(V(*verso)); x = unit(np.cross(su, d)); y = np.cross(d, x); ca, sa = math.cos(piega), math.sin(piega); lato = 1 if c[0] >= 0 else -1; x, y = x * ca + y * sa * lato, y * ca - x * sa * lato; a = len(s.f); s.uovo(c - d * r * .12, (r * gonfio,) * 3, r * k); s.occhi.append((c + d * r * .6, r))
        def arco(da, a_, h, R, n=8):
            for i in range(n):
                q = []
                for e in (i / n, (i + 1) / n): an = da + (a_ - da) * e; w = math.sin(e * math.pi) ** .6; q.append((c + unit(x * math.cos(an) * apre[0] * 1.02 + y * math.sin(an) * h + d * (.62 + .16 * w)) * r * 1.17, r * R * (.45 + .55 * w)))
                s.osso(q[0][0], q[1][0], q[0][1], q[1][1], k=r * .16)
        arco(-.12, math.pi + .12, apre[1] * 1.28, sopra); arco(math.pi - .05, TAU + .05, apre[1] * 1.22, sotto); arco(.12, math.pi - .12, apre[1] * 2.15, sopra * .55); arco(math.pi + .2, TAU - .2, apre[1] * 2.0, sotto * .7)
        for j in range(pieghe): arco(.25, math.pi - .15, apre[1] * (2.75 + .55 * j), .085, 10); arco(math.pi + .15, TAU - .25, apre[1] * (1.62 + .42 * j), .070, 10)
        s.t.append((a, len(s.f), t, False))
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
    FILO = 1e-7  # sotto quest'area un triangolo si toglie: ai poli degli occhi sta sul confine e cambierebbe da un movimento all'altro
    ALZA, SCALA, LEVA = 0., 1., 0.  # SCALA: quanto è più grande delle misure scritte qui
    def __init__(s, A, seme=1): super().__init__(seme); s.vie = {}; s.arti = {}; s.scarto = V(0, 0, 0); s.apre = s.asta = s.muso = s.polso = s.collo = 0.; s.moto = None; s.giro = (0., 0., 0.); s.A = A; s.masse = []; s.lumi = []; s.corpo()
    def l(s, a, b): return a if s.A else b if FITTO == 1 or not isinstance(b, int) or not isinstance(a, int) or b < 2 or a <= b else min(a, round(b * FITTO))
    def metti(s, P, N, F, tinta, grana, kind, *a, **k):
        if not s.A and kind in (IRIDE, TESTA, PLACCA): tinta = np.asarray(tinta, float) * np.where(np.asarray(tinta)[..., :1] < np.asarray(tinta)[..., 1:2] * .45, V(2.6, 1.95, 1.75), 1.15)  # nel gioco non c'è il velo cangiante di Cycles: l'azzurro di fondo parte più chiaro
        if not s.A and kind == IRIDE: grana = np.asarray(grana) * .62  # le squame del dorso, più grandi di quelle della testa
        if not s.A and kind == VELO:  # gli stessi colori della membrana vera (materie.velo): i raggi restano scuri, la pelle è arancione
            c_ = np.asarray(tinta, float); g_ = c_[..., 1]; tinta = c_ * V(.55, .80, .92) if AZZURRA else me(c_, np.stack([np.interp(g_, (.10, .40, .88), v) for v in ((.30, .95, 1.25), (.065, .23, .43), (.024, .075, .15))], -1), smooth(.07, .24, g_))
        super().metti(P, N, F, tinta, grana, (PELLE if kind in (GUSCIO, MOLLE, PESCE, GENGIVA, RETE) else 30 if kind == VELO else 31 if kind in (IRIDE, TESTA, PLACCA) else LISCIO if kind == DENTE else 32 if kind == OSSA else kind) if not s.A else kind, *a, **k)
    def corpo(s): pass
    def sposta(s, P, q): return P
    def massa(s, m, base, passo, tri, extra=None, kind=PELLE):
        """Scolpisce e tiene da parte: P, N, F, colori, posto sulla materia."""
        liscia = extra if not (extra and m.occhi) else lambda P: extra(P) * np.prod([smooth(1.05, 1.9, np.linalg.norm(P - c, axis=-1) / r) for c, r in m.occhi], 0)  # le grinze si fermano al bordo delle palpebre
        P, N, F = m.pelle(passo * (1 if s.A else 2.2 / FITTO ** .5), liscia)
        if not s.A: Q, T = dirada(P, F, int(tri * FITTO ** 2)); N = N[vicini(Q, P)]; P = Q; F = np.c_[T, T[:, 2]]
        C = m.colori(P, base); ax = np.abs(N).argmax(1); f = F; fx = np.abs(N[F].sum(1)).argmax(1)
        for k in range(3):  # la materia si stende da tre lati
            g = f[fx == k]
            if len(g): us, inv = np.unique(g, return_inverse=True); s.masse.append((P[us], N[us], inv.reshape(-1, 4), C[us], P[us][:, [(2, 1), (0, 2), (0, 1)][k]] * UNITA, kind))
    # --- pezzi rifatti a ogni posa ---
    def arto(s, f, R, tinta, lato=(1, 0, 0), lati=10, passi=20, kind=PELLE, dove=None, punta=True, t=None, arco=(0, TAU), vere=False):
        """`R(t, dorso)` e `tinta(t, dorso)`: `dorso` va da 1 (schiena) a -1 (ventre)."""
        t = np.linspace(0, 1, passi + 1) if t is None else t; Q = f(t) if callable(f) else f; T = unit(np.gradient(Q, axis=0)); L = np.broadcast_to(np.asarray(lato, float), Q.shape); L = unit(L - T * (L * T).sum(1, keepdims=True) + 1e-9); D = np.cross(T, L); a = np.linspace(*arco, lati + 1); d = np.cos(a); TT, DD = np.meshgrid(t, d, indexing='ij'); r = np.broadcast_to(np.asarray(R(TT, DD) if callable(R) else R, float), TT.shape); O = D[:, None] * d[None, :, None] + L[:, None] * np.sin(a)[None, :, None]; P = Q[:, None] + O * r[..., None]; ds = np.maximum(1e-4, np.gradient(np.r_[0, np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()])); pend = np.clip(np.gradient(r, axis=0) / ds[:, None], -3, 3); N = unit(O - T[:, None] * pend[..., None]); C = tinta(TT, DD) if callable(tinta) else np.tile(tinta, (*TT.shape, 1)); run = np.r_[0, np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()]
        if vere: M_ = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); M_[:, 0] = M_[:, -1] = M_[:, 0] + M_[:, -1]; M_ = unit(M_ + 1e-12); N = np.where((M_ * N).sum(-1, keepdims=True) < 0, -M_, M_)  # luce giusta anche dove la sezione è incavata
        s.griglia(P, C, kind, N=N, dritto=True, grana=np.stack([a * r.mean() * np.ones_like(TT), run[:, None] * np.ones(lati + 1)], -1) * UNITA, dove=dove)
        if punta: s.metti(np.r_[[Q[-1] + T[-1] * r[-1].mean() * .7], P[-1]], np.r_[[T[-1]], N[-1]], [(0, i, i + 1, i + 1) for i in range(1, lati + 1)] + [(0, i + 1, i, i) for i in range(1, lati + 1)][:0], C[-1].mean(0), np.zeros((lati + 2, 2)), kind, dove=dove)
        return Q, T, L, D, t
    def spina(s, a, b, r, c, punta=None, piega=(0, 0, 0), kind=GUSCIO):
        a, b, g = V(*a), V(*b), V(*piega); c = np.asarray(c); p = c if punta is None else punta; n = s.l(9, 2); t = np.linspace(0, 1, n + 1); Q = a + (b - a) * t[:, None] + g * (4 * t * (1 - t))[:, None]; s.arto(Q, lambda T, D: r * (1 - T) ** .8 + .03, lambda T, D: me(c, p, T), (1, .01, .02) if abs(unit(b - a)[0]) < .9 else (0, 0, 1), s.l(12, 4), kind=kind, t=t, punta=False)
    def placche(s, c, r, verso, alto, punta, tinta, cima, kind=PLACCA, osso=0., punte=.85, fonda=0.):
        """Scaglie in rilievo posate sulla pelle scolpita: tonde davanti, a punta dietro, con la costola in mezzo. Una riga per scaglia; seguono la curva della pelle."""
        P = np.concatenate([m[0] for m in s.pelle_]); N = np.concatenate([m[1] for m in s.pelle_]); c, r, alto, punta = np.asarray(c, float), np.asarray(r, float), np.asarray(alto, float), np.asarray(punta, float); i = vicini(c, P); c, n = P[i], N[i]
        v = np.broadcast_to(np.asarray(verso, float), c.shape); v = unit(v - n * (v * n).sum(1, keepdims=True) + 1e-9); x = np.cross(n, v); q = s.l(16, 6); ro = np.array([0, .35, .68, .9, 1., 1., 0] if s.A else [0, .68, 1., 1.]); a = np.linspace(0, TAU, q + 1); RO, A_ = np.meshgrid(ro, a, indexing='ij'); ca, sa = np.cos(A_), np.sin(A_); dietro = np.maximum(0, ca)
        pu = punta[:, None, None]; fo = RO * (1 + pu * dietro ** 5) ; U, W = fo * ca * 1.12, RO * sa * .90 * np.maximum(.12, 1 - .42 * pu * dietro ** 2); H = (1 - RO ** 6) * (.62 + .38 * ca * RO) + .60 * dietro * RO ** 2 * pu * (1 - .3 * RO) + .34 * np.maximum(0, 1 - np.abs(W) / .30) * (1 - RO ** 4); R_ = r[:, None, None]
        Q = c[:, None, None] + v[:, None, None] * (U * R_)[..., None] + x[:, None, None] * (W * R_)[..., None]; j = vicini(Q.reshape(-1, 3), P).reshape(Q.shape[:3]); Nj = N[j]; Q = Q - Nj * ((Q - P[j]) * Nj).sum(-1, keepdims=True)
        for _ in range(s.l(3, 0)): g_ = Q[:, :, :-1]; g_ = (g_ * 2 + np.roll(g_, 1, 2) + np.roll(g_, -1, 2)) / 4; Q = np.concatenate([g_, g_[:, :, :1]], 2); Q[:, 1:4] = (Q[:, 1:4] * 2 + Q[:, 2:5] + Q[:, :3]) / 4; Q[:, 0] = Q[:, 0, :-1].mean(1, keepdims=True); Q[:, 5] = Q[:, 4]; Q[:, 6] = Q[:, 6].mean(1, keepdims=True)
        orlo = np.zeros(RO.shape); orlo[-2 if s.A else -1:] = 1  # l'ultimo giro scende dentro la pelle: sotto la scaglia non resta un vuoto
        G = Q + n[:, None, None] * (alto[:, None, None] * H * (1 - orlo))[..., None] - Nj * ((.34 + fonda) * R_ * orlo)[..., None]
        k, m = len(ro), q + 1; F = np.array([(e * m + f, e * m + f + 1, e * m + m + f + 1, e * m + m + f) for e in range(k - 1) for f in range(q)]); L = G.reshape(len(c), -1, 3); no = np.zeros_like(L); f_ = np.cross(L[:, F[:, 2]] - L[:, F[:, 0]], L[:, F[:, 3]] - L[:, F[:, 1]])
        for e in range(4): np.add.at(no, (slice(None), F[:, e]), f_)
        no = no.reshape(G.shape); no[:, 0] = no[:, 0].sum(1, keepdims=True); no[:, :, 0] = no[:, :, -1] = no[:, :, 0] + no[:, :, -1]; no = unit(no + n[:, None, None] * 1e-6); sg = np.sign((no[:, :3] * n[:, None, None]).sum()) or 1.; no = no * sg; L0 = L[0]; F1 = F[:q * 2]; F = F if (np.cross(L0[F1[:, 2]] - L0[F1[:, 0]], L0[F1[:, 3]] - L0[F1[:, 1]]) @ n[0]).sum() > 0 else F[:, ::-1]
        T = np.broadcast_to(np.asarray(tinta, float).reshape(-1, 1, 1, 3), G.shape); C = T * (1.30 - .85 * RO ** 3)[None, ..., None]; C = me(C, np.asarray(cima) * (1.08 - .40 * RO ** 4)[None, ..., None], np.clip(np.broadcast_to(np.asarray(osso, float).reshape(-1, 1, 1), G.shape[:3]) * (.70 + .30 * ca * RO)[None], 0, 1)); C = me(C, np.asarray(cima) * 1.25, np.clip(pu, 0, 1) * np.broadcast_to(dietro ** 9 * RO ** 3, G.shape[:3]) * punte); m_ = G.shape[1] * G.shape[2]; FF = (F[None] + (np.arange(len(c)) * m_)[:, None, None]).reshape(-1, 4)
        s.masse.append((G.reshape(-1, 3), no.reshape(-1, 3), FF, C.reshape(-1, 3), np.stack([U * R_, W * R_], -1).reshape(-1, 2) * UNITA * s.l(1, .3), kind))
    def pinna(s, base, orlo, spess, tinta, passi=24, raggi=0, onda=0., kind=PELLE, dove=None, cava=0., rientra=0., tondo=0.):
        """Una membrana fra due curve, con i raggi che la tendono. `tinta(t, fuori)`."""
        n, m = (passi * 4, 14) if s.A else (max(5, round(passi // 2 * FITTO)), round(3 * FITTO)); t = np.linspace(0, 1, n); o = np.linspace(0, 1, m); a, b = base(t), orlo(t); P = a[:, None] + (b - a)[:, None] * o[None, :, None]; T, OO = np.meshgrid(t, o, indexing='ij'); P = P + (P[:1] - P) * (cava * 4 * OO * (1 - OO) * T ** .3)[..., None]; P[..., 0] *= 1 - rientra * (4 * OO * (1 - OO)) ** 2.2 * smooth(0, .35, T); N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) + 1e-12); med = unit(N.mean((0, 1))); N = np.where((N @ med)[..., None] < 0, -N, N); sp = spess * .5 * (1 - .82 * OO) * (np.sqrt(np.clip((1 - T) / tondo, .004, 1)) if tondo else 1)
        if s.A and raggi: sp = sp * (.45 + .9 * np.abs(np.cos(T * math.pi * raggi)) ** 12)
        if onda: P = P + N * (np.sin(T * 26) * onda * OO)[..., None]
        C = tinta(T, OO); C = C * (1 - .3 * (np.abs(np.cos(T * math.pi * raggi)) ** 14))[..., None] if raggi else C
        for e in (1, -1):
            W = P + N * (e * np.maximum(sp, .02 if s.A else .06))[..., None]; M = np.cross(np.gradient(W, axis=0), np.gradient(W, axis=1)); M = unit(M + 1e-12); M = np.where((M * N * e).sum(-1, keepdims=True) < 0, -M, M); s.griglia(W, C, kind, N=M, dritto=True, grana=np.stack([T * np.linalg.norm(np.diff(a, axis=0), axis=1).sum(), OO * np.linalg.norm(b - a, axis=1).mean()], -1) * UNITA, dove=dove)
        if not s.A:  # i due fogli si chiudono sugli orli, altrimenti di taglio si vede dentro
            W = [P + N * (e * np.maximum(sp, .06))[..., None] for e in (1, -1)]
            for g, v in (((0, slice(None)), P[0].mean(0) - P[1].mean(0)), ((-1, slice(None)), P[-1].mean(0) - P[-2].mean(0)), ((slice(None), -1), (b - a).mean(0))): s.griglia(np.stack([W[0][g], W[1][g]], 1), np.repeat(C[g][:, None], 2, 1), kind, verso=v, dove=dove)
        if s.A: W = np.stack([P[:, -1] + N[:, -1] * sp[:, -1:], P[:, -1] - N[:, -1] * sp[:, -1:]], 1); s.griglia(W, np.repeat(C[:, -1:], 2, 1), kind, verso=(b - a).mean(0), dove=dove); W = np.stack([P[-1] + N[-1] * sp[-1][:, None], P[-1] - N[-1] * sp[-1][:, None]], 1); s.griglia(W, np.repeat(C[-1][:, None], 2, 1), kind, verso=P[-1].mean(0) - P[-2].mean(0), dove=dove)  # anche il bordo davanti è chiuso: non si vede fra le due facce
    def vela(s, base, orlo, spess, pelle, osso, passi, raggi, grosso, cute=None, seme=0):
        """Una pinna ad ala, come una calza tirata da stecchi: un foglio solo che veste i raggi, si gonfia dove ci sono e si assottiglia in mezzo. Venature che nascono dai raggi, orlo ad archi, qualche strappo. `orlo` è la punta dei raggi."""
        A = s.A; R = raggi; x = np.r_[0, .008, .016, .026, np.linspace(.04, .5, 52)] if A else np.r_[0, .16, .5]; x = np.r_[x, 1 - x[-2:0:-1]]; t = np.r_[(np.arange(R)[:, None] + x).reshape(-1), R] / R; o = np.linspace(0, 1, 210) if A else np.r_[0, .45, .85, 1]; T, O = np.meshgrid(t, o, indexing='ij'); fr = (T * R) % 1; fr = np.where(np.isclose(fr, 1), 0, fr); d = np.minimum(fr, 1 - fr); cella = np.minimum(np.floor(T * R + 1e-6), R - 1)
        a, b = base(t), orlo(t); lu = np.linalg.norm(b - a, axis=1); arco = .33 * (4 * d[:, 0] * (1 - d[:, 0])) ** .62; taglio = np.zeros(len(t))
        if A:
            for i in range(R):  # gli strappi: dall'orlo verso l'interno, stretti, mai uguali
                for j in range(2):
                    if caso(i, j, seme + 11) < .20: c_ = (i + .22 + .56 * caso(i, j, seme + 5)) / R; w = (.05 + .07 * caso(i, j, seme + 6)) / R; u_ = (t - c_) / w; taglio = np.maximum(taglio, (.20 + .22 * caso(i, j, seme + 7)) * np.exp(-np.abs(u_) ** (1.3 + caso(i, j, seme + 8))))
            arco = arco + .004 * np.sin(t * R * 41) * smooth(.04, .15, d[:, 0])
        fuori = np.clip(1 - arco - taglio, .2, 1)[:, None]; OO = O * fuori; P = a[:, None] + (b - a)[:, None] * OO[..., None]
        da, db = np.gradient(a, t, axis=0), np.gradient(b, t, axis=0); larga = np.linalg.norm(da[:, None] + (db - da)[:, None] * OO[..., None], axis=2) / R  # distanza fra due raggi, senza contare strappi e archi dell'orlo
        w = d * larga  # quanto è lontano dal raggio più vicino, in misure vere
        ra = (grosso * np.minimum(1, lu / 6)[:, None] * (1 - OO) ** .75 + .03); pelle_ = spess * (.07 + .30 * (1 - OO) ** 2.2) + .012
        N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) + 1e-12); P = P + N * (((-1) ** cella) * np.sin(fr * math.pi) ** 2 * .12 * larga * np.sin(np.clip(OO, 0, 1) * math.pi) ** 1.5)[..., None]  # la pelle fra due stecchi fa la pancia
        tonda = np.sqrt(np.clip(1 - (w / ra) ** 2, 0, 1)) * ra; tesa = ra * .70 * np.exp(-np.maximum(0, w / ra - .5) * .85); sp = np.maximum(tonda, tesa) + pelle_ + grosso * .55 * np.exp(-OO * lu[:, None] / .55) * (cute is not None)
        vicino = np.exp(-np.maximum(0, w / ra - .6) / 1.3); C = me(pelle(T, OO), osso(OO, OO), vicino)
        if A:
            u = np.minimum(fr, 1 - fr) * 2; se = cella * 2.7 + (fr > .5) * 1.3 + seme; hh = OO * lu[:, None]; f0 = hh / 1.7 - u * 1.25 + .16 * np.sin(u * 7 + se * 3) + .10 * np.sin(hh * 2.1 + se) + se; riga = lambda f, g_: np.exp(-((((f % 1) - .5)) / g_) ** 2)
            ram = riga(f0, .105 * (1.25 - .70 * u)) * smooth(1.05, .30, u) ** .8; fini = riga(f0 * 2 + .5 + (u - .3) * .9, .13) * smooth(.22, .40, u) * smooth(1.02, .8, u) * .55; lungo = 0 * u  # vene: rami larghi che partono dai raggi verso l'orlo, e a metà strada si dividono
            ve = np.clip(np.maximum(np.maximum(ram, fini), lungo), 0, 1) * (1 - vicino) ** .35; C = me(C, osso(OO, OO) * .55, np.minimum(1, ve * .95)); sp = sp + ve * .030 + tonda * .06 * np.sin(OO * lu[:, None] * 5 + np.sin(T * 90))
            C = me(C, C * V(.55, .62, .66), smooth(.955, 1, O) * .8)
        if cute is not None: C = me(C, np.asarray(cute), np.exp(-(OO * lu[:, None] / 1.0) ** 1.4))
        if A: sp = sp * np.sqrt(np.clip((1 - O) / .02, .05, 1))
        G = np.stack([T * np.linalg.norm(np.diff(a, axis=0), axis=1).sum(), OO * lu.mean()], -1) * UNITA; tieni = None; lati = []
        for e in (1, -1):
            W = P + N * (e * np.maximum(sp, .012 if A else .05))[..., None]; Q_ = np.cross(np.gradient(W, axis=0), np.gradient(W, axis=1)); Q_ = unit(Q_ + 1e-12); Q_ = np.where((Q_ * N * e).sum(-1, keepdims=True) < 0, -Q_, Q_)
            for _ in range(8 if A else 0): Q_[1:-1] = Q_[1:-1] * .5 + (Q_[2:] + Q_[:-2]) * .25  # il riflesso scorre liscio fra una colonna e l'altra
            Q_ = unit(Q_ + 1e-12); lati.append((W, Q_)); s.griglia(W, C, VELO, N=Q_, dritto=True, grana=G)
        if A: W = np.stack([lati[0][0][:, -1], lati[1][0][:, -1]], 1); s.griglia(W, np.repeat(C[:, -1:], 2, 1), VELO, verso=(b - a).mean(0))
        else:
            for p, q, l_ in zip(base(np.linspace(0, 1, R + 1)), orlo(np.linspace(0, 1, R + 1)), np.linalg.norm(orlo(np.linspace(0, 1, R + 1)) - base(np.linspace(0, 1, R + 1)), axis=1)):
                if l_ > .8: s.arto(p + (q - p) * np.linspace(-.05, 1.0, 4)[:, None], lambda T, D: grosso * min(1, l_ / 6) * (1 - T) ** .7 + .035, osso, (0, 0, 1) if abs(unit(q - p)[2]) < .8 else (1, 0, 0), 3, 3, GUSCIO, punta=False)
    def dente(s, a, b, r, piega, seme=0.):
        """Un dente vero: curvo, a sezione un po' schiacciata e scanalata, sporco alla radice e quasi trasparente in punta."""
        n = s.l(18, 2) + (2 if FITTO > 1 and not s.A else 0); t = np.linspace(0, 1, n + 1); Q = a + (b - a) * t[:, None] + V(*piega) * (4 * t * (1 - t))[:, None]
        s.arto(Q, lambda T, D: r * (1 - T) ** .72 * (1 + (.05 * np.sin(np.arccos(np.clip(D, -1, 1)) * 7 + seme) * (1 - T) + .10 * np.exp(-((T - .17) / .06) ** 2) if s.A else 0)) + .02, lambda T, D: me(me(rgb(0x6b5228), rgb(0xcdb98a), smooth(.12, .40, T + .05 * np.sin(D * 5 + seme))), rgb(0xf0e8d2), smooth(.45, .95, T)), (1, .01, .02), s.l(20, 4), kind=DENTE, t=t, punta=False)
    def palla_(s, c, r, tinta, res=8, kind=LISCIO, dove=None): s.palla(c, r, tinta, kind, s.l(max(12, res * 3), max(5, res)), dove=dove)
    def occhio(s, c, r, verso, iride, bianco=0xe8e0d0, fessura=0., luce=0., pupilla=0x050406):
        """Il bulbo guarda lungo `verso`: pupilla, iride a raggi e cornea bagnata."""
        ov = lambda A: 1 / np.sqrt((np.cos(A) / (1 - fessura * .72)) ** 2 + (np.sin(A) / (1 + fessura * .95)) ** 2); d = unit(V(*verso)); x = unit(np.cross(su, d)); y = np.cross(d, x); n = s.l(72, 24 if FITTO > 1 else 12); th = np.r_[np.linspace(0, .30, 8), np.linspace(.32, .72, 22), np.linspace(.74, 2.2, 14)] if s.A else V(0, .26, .29, .68, .74, 1.3, 2.1); a = np.linspace(0, TAU, n + 1); TH, AA = np.meshgrid(th, a, indexing='ij'); f = ov(AA); st = np.where(TH <= .30, TH * f, .30 * f + (TH - .30) * (.72 - .30 * f) / .42); st = np.where(TH >= .70, TH, st); O = x * np.cos(AA)[..., None] + y * np.sin(AA)[..., None]; N = O * np.sin(st)[..., None] + d * np.cos(st)[..., None]; I, B = rgb(iride), rgb(bianco); rag = 1 + .30 * np.sin(AA * 23 + np.sin(AA * 7) * 2) * smooth(.3, .5, TH) if s.A else 1 + 0 * TH; C = me(I * .55, I * 1.35, smooth(.30, .52, TH)) * rag[..., None]; C = me(C, I * .20, smooth(.60, .71, TH)); C = np.where((TH > .73)[..., None], B, C); C = np.where((TH <= .285)[..., None], rgb(pupilla), C); s.griglia(V(*c) + N * r, C, 37 if s.A else 4, N=N, dritto=True, grana=np.stack([AA, TH], -1) * .1)
        if luce: m = (TH > .29) & (TH < .72); q = np.linspace(.34, .66, 5 if s.A else 2); T2, A2 = np.meshgrid(q, a, indexing='ij'); f2 = ov(A2); s2 = .30 * f2 + (T2 - .30) * (.72 - .30 * f2) / .42; O = x * np.cos(A2)[..., None] + y * np.sin(A2)[..., None]; N = O * np.sin(s2)[..., None] + d * np.cos(s2)[..., None]; s.griglia(V(*c) + N * r * 1.012, I * (1 + .35 * np.sin(A2 * 23 + np.sin(A2 * 7) * 2))[..., None] if s.A else (I * V(1, .62, .3) * (.62 + .22 * np.cos(np.arange(n + 1) * math.pi))[None, :, None] * np.ones(TH[:2, :, None].shape) if GIOCO else I), LISCIO, N=N, dritto=True, dove='luci')
    def ventosa(s, P, N, R, c, scuro):
        """Tante ventose in un colpo solo: anelli con la coppa."""
        if s.A: pr = [(.55, -.5), (.95, -.1), (1., .25), (.82, .42), (.62, .30), (.35, .05), (0, -.05)]; q = 18; cc = np.array([.8, 1, 1.15, 1.2, .8, .45, .4])
        elif FITTO > 1:  # da vicino la ventosa è tonda e ha il bordo; le piccole verso la punta sono solo un disco
            if scuro is None: g = R > np.sort(R)[-min(len(R), 32)]; [s.ventosa(P[v], N[v], R[v], c[v], w) for v, w in ((g, 1), (~g, 0)) if v.any()]; return
            pr, q, cc = ([(1.02, -.42), (.84, .42), (0, -.06)], 8, np.array([.95, 1.2, .42])) if scuro else ([(.98, .12), (0, .0)], 6, np.array([1.15, .45]))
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
        Q = via(*punti)(np.linspace(0, 1, s.l(16, 7))); K = [s.cerca(q) for q in Q]; P = np.array([a for a, _ in K]); N = np.array([b for _, b in K]); P = P if s.A else Q - N * ((Q - P) * N).sum(1, keepdims=True);  # con pochi vertici il più vicino salta di qua e di là: si resta sul piano della pelle
        T = unit(np.gradient(P, axis=0)); L = unit(np.cross(N, T)); s.arto(P - N * r * .55, lambda T, D: r * np.sin(np.clip(T, .02, .98) * math.pi) + .02, rgb(c), L, s.l(14, 4), t=np.linspace(0, 1, len(P)), punta=False)
    def posa(s, p=0., vivo=1):
        q = p * TAU; s.pezzi = {}; s.lumi = []; s.v = vivo
        for P, N, F, C, G, k in s.masse: s.metti(P, N, F, C, G, k)
        s.resto(q)
        for d in s.pezzi.values():
            for i, P in enumerate(d['P']):
                h = .02; W = s.sposta(P, q); N = d['N'][i]; b = unit(np.cross(N, V(.31, .9, .2))); c = np.cross(N, b); M = np.cross(s.sposta(P + b * h, q) - W, s.sposta(P + c * h, q) - W); M = unit(M); d['N'][i] = np.where((M * N).sum(1, keepdims=True) < 0, -M, M); d['P'][i] = W * UNITA * s.SCALA + V(0, s.ALZA, 0)
        s.lumi = [((s.sposta(V(*p)[None], q)[0] * UNITA * s.SCALA + V(0, s.ALZA, 0)), w * s.SCALA ** 2, c) for p, w, c in s.lumi]; return s
    def resto(s, q): pass

# --- le braccia di polpo, kraken e medusa ---
PUNTI = 14; ULT = PUNTI - 1
SOLIDI = dict(polpo=[((0, 8, 2), (11, 11, 10.5)), ((0, 18, 5), (13, 7.5, 7)), ((0, 11, -10), (10, 12, 8)), ((0, 12, -25), (14.5, 15, 14)), ((0, 8, -39), (10, 10, 11))], kraken=[((0, 11, 1), (18, 12, 15)), ((0, 20, 9), (18, 7.5, 9.5)), ((0, 22, -4), (18, 12, 17)), ((0, 34, -10), (19.5, 12, 18)), ((0, 45, -20), (17, 12, 16)), ((0, 52, -31), (18, 9, 12))])
def braccio(ang, da, lungo, grosso, verso, fase, q, vivo, scia=False, solidi=(), leva=0.):
    """Un braccio a riposo: si alza, si stende, si arriccia. Il giro del tempo si chiude su sé stesso."""
    alto = .5 + .5 * math.sin(q * vivo + fase); t = np.arange(PUNTI) / ULT; onda = np.sin(q * vivo * 2 + fase - t * 4.6) * t; yaw = ang + verso * (.5 * math.sin(q * vivo + fase * 1.3) * t + 1.5 * smooth(.45, 1, t) * (1 - alto)) + onda * .5; basso = .62 * np.cos(t * 3.1) - .1; su_ = .1 + 1.05 * smooth(.02, .4, t) + 3.4 * smooth(.5, 1.05, t) ** 1.4; pit = -.55 * np.cos(t * 2.7) + onda * .35 if scia else basso + (su_ - basso) * alto + onda * .5 + (leva or 0) * (1 - .55 * t)
    if leva is None: pit = .40 * np.exp(-t * 7) - .06 + 1.15 * smooth(.48, 1, t) ** 1.2 + onda * .22; yaw = ang + verso * (.35 * math.sin(q * vivo + fase) * t + 1.1 * smooth(.5, 1, t)) + onda * .3  # steso sull'acqua, con la punta che si arriccia: lascia vedere la faccia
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
        P, L = braccio(ang, da, lungo, grosso, (1 if i % 2 else -1) * (-1 if chi == 'polpo' and i in (3, 4) else 1), i * 2.4, q, s.v, solidi=SOLIDI[chi], leva=s.LEVA[i] if isinstance(s.LEVA, tuple) else s.LEVA); n = s.l(170 if lungo < 60 else 320, (50 if chi == 'polpo' else 40) if FITTO > 1 else 22); t = np.linspace(0, 1, n + 1); f = via(*P); Q = f(t); L = np.stack([np.interp(t * ULT, np.arange(PUNTI), L[:, k]) for k in range(3)], 1); Q, L = s.vie[i](t) if i in s.vie else (Q, L);  # `vie`: la strada già decisa di un braccio che afferra
        R = lambda T: grosso * (1 - T) ** .8 + min(.35, grosso * .3) + mazza * np.exp(-(((T - .88) / .07) ** 2)); rug = (lambda T, D: 1 + .006 * np.sin(T * lungo * 5.2) * (D > -.3) + .012 * np.sin(T * lungo * 2.1 + D * 4)) if A else (lambda T, D: 1)
        Q, T, LL, D, _ = s.arto(Q, lambda T, D: R(T) * np.where(D < 0, 1 - .16 * D * D, 1) * rug(T, D), lambda T, D: me(chiaro, tinta(T, D), smooth(-.55, -.15, D)), L, s.l(32, 7 if chi == 'polpo' or FITTO == 1 else 6), kind=RETE if chi == 'polpo' else MOLLE, t=t)
        m = s.l(ventose * 2, max(6, ventose // 3)); u = .08 + .88 * (np.arange(m) / m) ** .9
        if A or GIOCO:  # la versione da vicino ha le ventose negli stessi posti: le immagini cotte devono combaciare
            u = [.07]
            while u[-1] < .97: u.append(u[-1] + max(.004, 1.9 * float(R(u[-1])) * .43 / lungo))
            u = np.array(u); u = u if A or FITTO > 1 else u[u < .72]  # da lontano la punta porta solo il disegno
        j = u * n; g = lambda X: np.stack([np.interp(j, np.arange(n + 1), X[:, k]) for k in range(3)], 1); q0, l0, d0 = g(Q), unit(g(LL)), unit(g(D)); r = R(u); PP, NN, RR = [], [], []
        for k in LATI: nn = unit(l0 * .52 * k - d0 * .85); PP.append(q0 + (l0 * .52 * k - d0 * .85) * (r * .88)[:, None]); NN.append(nn); RR.append(r * (.43 if A or GIOCO else .46))
        PP, NN, RR = map(np.concatenate, (PP, NN, RR)); s.ventosa(PP, NN, RR, np.tile(chiaro * 1.05, (len(PP), 1)), None)
def cirripedi(s, posti):
    """Balani attaccati alla pelle: conetti a placche con la bocca buia."""
    for i, (p, _) in enumerate(posti):
        r = .22 + caso(i, 5) ** 2 * .42; p, o = s.cerca(p); u = unit(o + V(caso(i, 6) - .5, .2, caso(i, 7) - .5) * .4); pr = [(1.45, -.35), (1.38, .02), (1.05, .30), (.62, .62), (.44, .68), (.34, .64), (.20, .74), (0, .80)] if s.A else [(1.4, -.2), (.5, .65), (0, .8)]; n = s.l(48, 6); a = np.linspace(0, TAU, n + 1); x = unit(np.cross(u, V(.3, .2, 1))); y = np.cross(u, x); pl = 1 + (.10 * np.abs(np.sin(a * 3)) ** .5 - .05 if s.A else 0 * a); pr = np.array(pr); G = p + ((x * np.cos(a)[:, None] + y * np.sin(a)[:, None])[None] * (pr[:, :1] * pl)[..., None] + u * pr[:, None, 1:]) * r; ch, sc = rgb(0xa39a86), rgb(0x6f6656); k = len(pr); C = np.array([sc, sc, ch * .8, ch, ch, sc * .9, ch * .9, ch] if s.A else [sc, ch, ch])[:, None] * (.8 + .3 * np.abs(np.sin(a * 9)))[None, :, None]; s.griglia(G, C, GUSCIO, verso=None, dritto=True, N=np.broadcast_to(unit((x * np.cos(a)[:, None] + y * np.sin(a)[:, None]) + u * .5), G.shape))

class Granchio(Mostro):
    SCALA = 1.3; PERNO = (2.1, 7.6)  # dove gira il dito mobile: altezza e distanza dal polso
    def corpo(s):
        R, S, CR = 0x581511, rgb(0x260a0b), rgb(0x8e6a50); s.g = g = pelt(R, 0x7c2618, 0x8e6a50, .5); m = Massa(); m.u((0, 2.6, -2), (16.5, 7.4, 12), g).u((0, 6.5, -3), (10, 5, 8), g, 4)
        for k in LATI: m.u((k * 9.5, 5.2, -1), (5.4, 4.4, 6.5), g, 1.2).u((k * 5, 7.4, 4), (3.4, 3, 4), g, 1).u((k * 6, 6.6, -9), (4.6, 3.4, 4), g, 1.2)
        m.u((0, 2.4, 9.6), (6.2, 2.8, 2.2), CR, 1.5)
        for k in LATI: m.via(via((k * 2.2, 7.2, 9.6), (k * 4.6, 9.0, 8.4), (k * 7.2, 6.6, 9.0)), lambda t: .95 - abs(t - .5) * .5, g, 1.).u((k * 4.6, 6.4, 10.2), (2.1, 2.1, 2.3), S, .5, True)
        def grani(P): return -.13 * np.maximum(0, np.sin(P[:, 0] * 4.3) * np.sin(P[:, 2] * 4.1 + 1) * np.sin(P[:, 1] * 3.7)) ** .7 * smooth(1, 4, P[:, 1]) + .30 * np.exp(-((np.abs(P[:, 0]) - 4.8 + ((P[:, 2] + 3) / 5) ** 2 * 2) / .45) ** 2) * smooth(7, 9, P[:, 1]) * smooth(3, 1, P[:, 2]) * smooth(-10, -8, P[:, 2])
        s.massa(m, g, .17, 1300, grani if s.A else None, GUSCIO)
        s.chele = {}
        for k in LATI:
            # dalle foto dei granchi grandi: il palmo è lungo e schiacciato e il dito fisso è lo stesso pezzo; quello mobile esce dall'angolo in alto, incastrato fra due bordi, e si chiude sul primo a V.
            # I denti sono gobbe basse e tonde del guscio stesso, più grosse in fondo, e quelle di sopra cadono fra quelle di sotto
            G = 1.55 if k > 0 else 1.2; gg = pelt(R, 0x7c2618, 0x8e6a50, -4.2, 4); f = lambda P: me(gg(P), INCH, smooth(10.6 * G, 13.2 * G, P[:, 2] + .8 * np.sin(P[:, 1] * 1.3)) * .86); L = lambda *p: [(k * x * G, y * G, z * G) for x, y, z in p]; PE = V(0, *s.PERNO) * G; pal, mob = Massa(), Massa()
            pal.via(via(*L((0, -.1, -1.2), (0, .1, 1.6), (0, .35, 4.6), (0, .1, 7.2))), lambda t: mix(2.0, 3.75, smooth(0, .62, t)) * G, gg, 1.2 * G, 14).via(via(*L((0, -1.5, 6.0), (0, -2.0, 9.4), (-.2, -1.35, 13), (-.75, .15, 16.4))), lambda t: mix(2.05, .20, t ** 1.05) * G, f, .9 * G, 30)
            pal.u((0, 2.5 * G, 7.9 * G), (3.45 * G, 1.8 * G, 1.55 * G), gg, .9 * G)  # la spalla che abbraccia la base del dito
            pal.u(PE + V(0, -.1, 1.0) * G, (2.55 * G, 1.95 * G, 2.2 * G), lambda P: P * 0 + S, .22, True)  # la sede: il dito ci entra a filo
            mob.u(PE + V(0, -.05, .5) * G, (2.3 * G, 1.72 * G, 2.0 * G), gg, .5).via(via(*L((0, 2.25, 8.2), (0, 3.15, 11), (-.1, 2.5, 14.2), (-.55, .55, 17.0))), lambda t: mix(1.72, .18, t ** 1.1) * G, f, .6 * G, 30)
            su_, giu = via(*L((0, 1.15, 9.0), (0, 1.62, 11), (-.1, 1.4, 13.8), (-.5, .55, 16.2))), via(*L((0, .10, 8.4), (0, .05, 10.4), (-.2, -.15, 13), (-.6, .35, 15.6)))
            for M, F, e, n in ((mob, su_, .5, 7), (pal, giu, 0., 7)):
                M.via(lambda t, F=F: F(t), lambda t: mix(.60, .16, t) * G, f, .35 * G, 26)  # il filo su cui stanno i denti
                for i in range(n): t = (i + .35 + e) / (n + .35); r = mix(1.0, .36, t) * G * (1 + .18 * (caso(i, 6, k + 2) - .5)); M.u(F(min(.98, t)) + V(0, (-.62 if M is mob else .62) * r, 0), (r * .95, r * .85, r * .80), f, .09 * G)
            s.chele[k] = []
            for M, q, n in ((pal, 0, 620), (mob, 1, 420)):
                a = len(s.masse); s.massa(M, gg, .13, n, grani if s.A else None, GUSCIO)
                for P, N, *altro in s.masse[a:]: P = P * V(.66, 1, 1); s.chele[k].append((q, (P, unit(N / V(.66, 1, 1)), *altro)))
                del s.masse[a:]
    def peduncolo(s, k, w, R, S, CR):
        """L'occhio dei granchi veri: un gambo di guscio che esce dalla sua fossetta e si allarga a calice; la cornea scura è la punta del gambo, non una palla appoggiata."""
        A = s.A; a0, c = V(k * 4.5, 5.4, 8.9), V(k * 5.5 + w * .5, 9.2, 11.4); asse = unit(c - a0 + V(k * .5, 2, .6)); fr = V(k * .30, 0, 1); fr = unit(fr - asse * (fr @ asse)); la = np.cross(asse, fr); n = s.l(64, 9); a = np.linspace(0, TAU, n + 1); O = fr * np.cos(a)[:, None] + la * np.sin(a)[:, None]; r, al = 1.12, 1.35
        # la cornea: un uovo fitto di faccette, più chiaro in basso, con la falsa pupilla che guarda avanti
        th = np.linspace(.0, math.pi, s.l(60, 9)); T, AA = np.meshgrid(th, a, indexing='ij'); N = O[None] * np.sin(T)[..., None] + asse * np.cos(T)[..., None]; P = c + O[None] * (np.sin(T) * r)[..., None] + asse * (np.cos(T) * al)[..., None]; gu = unit(fr + V(k * .25, .25, 0)); pu = smooth(.955, .985, N @ gu); C = me(rgb(0x7a1408), rgb(0x180506), smooth(-.5, .45, N @ asse)); C = me(C, rgb(0x050406), pu); C = C * (1 + .16 * np.sin(AA * 40) * np.sin(T * 40))[..., None] if A else C; s.griglia(P, C, 37 if A else 4, N=N, dritto=True, grana=np.stack([AA, T], -1) * .1)
        # il gambo e il calice: l'orlo sta basso davanti e sale dietro
        m = s.l(26, 5); t = np.linspace(0, 1, m); G = a0 + (c - a0) * t[:, None] + V(k * .25, 0, .3) * np.sin(t * math.pi)[:, None]; col = np.interp(t, [0, .12, .30, .36, .42, .62, .80], [1.5, 1.05, .78, .90, .72, .74, .88]); g = []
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
        A = s.A; R, S, CR = rgb(0x581511), rgb(0x260a0b), rgb(0x8e6a50); PU = me(R, S, .55)  # le poche punte sono guscio: lo stesso rosso, appena più scuro
        for i in range(9):
            for k in LATI: a = .42 + i * .17; x, z = math.sin(a) * 16 * k, math.cos(a) * 11.6 - 2; h = .62 + .22 * caso(i, 5, k + 2); s.spina((x * .96, 3.0, z), (x * (1 + .15 * h), 3.4 + .7 * h, z + math.cos(a) * 2.6 * h), 1.45, R, PU)
        for k in LATI:
            for i in range(4):
                z, ap = 5 - i * 5.2, (1.3 - i) * 5; w = math.sin(q * 2 + i * 1.6 + k) * .55 * s.v; f = via((k * 12, 2, z * .8), (k * 18, 7.5 - i * .4 + w * .5, z + ap * .35), (k * 24, 6.5 + w, z + ap * .8 + w * .4), (k * 28, -.5 + w * .3, z + ap * 1.1), (k * 29.5, -6, z + ap * 1.2)) if not s.scarto.any() else via(*[V(*p) - s.scarto * e for p, e in zip(((k * 12, 2, z * .8), (k * 18, 7.5 - i * .4 + w * .5, z + ap * .35), (k * 24, 6.5 + w, z + ap * .8 + w * .4), (k * 28, -.5 + w * .3, z + ap * 1.1), (k * 29.5, -6, z + ap * 1.2)), (0, .3, .75, 1, 1))]); s.arto(f, lambda T, D: (2 - T * 1.6) * (1 + .28 * np.sin(T * TAU * 1.9 - .6)) + .12, lambda T, D: me(me(CR, R, smooth(-.7, 0, D)), INCH, smooth(.78, .95, T) * .8) * (1 - .22 * (np.abs(np.sin(T * TAU * .95 - 1.1)) < .12))[..., None], (0, 0, -k), s.l(26, 7), s.l(90, 14), GUSCIO)
                P = f(np.array([.24 + .08 * caso(i, 8), .5 + .1 * caso(i, 9)])); [s.spina(p + V(0, .8, 0), p + V(k * .6, 2.0 + caso(j, i) * .7, .3), .5, R, PU) for j, p in enumerate(P)]
                if A:
                    for t in np.linspace(.08, .72, 60): p = f(t); o = unit(V(k * (caso(t * 9, i) - .5), 1, caso(t * 7, i, 2) - .5)); r = (2 - t * 1.6) * (1 + .28 * math.sin(t * TAU * 1.9 - .6)); s.arto(np.array([p + o * r * .9, p + o * (r + .5), p + o * (r + .9) + V(k * .3, 0, 0)]), lambda T, D: .05 * (1 - T) + .01, rgb(0x6a3a22), (0, .1, 1), 4, t=V(0, .5, 1), punta=False)
            b = math.sin(q + k) * s.v; J = [(k * 10, 3, 4), (k * 17.5, 6.4, 5), (k * 19.6, 8 + b * .5, 9), (k * (19 + b * .3), 8.6 + b * .9, 13.5)]; J, gira_, alza_, apri_ = s.arti[k](J) if k in s.arti else (J, -k * .30, 0., 0.); pl = lambda T: np.sin(np.pi * np.where(T < .60, T / .60, (T - .60) / .40).clip(0, 1)); s.arto(via(*J), lambda T, D: 1.7 + np.where(T < .60, 1.15, 1.2) * pl(T) ** .55, lambda T, D: me(S, me(me(CR, R, .72), R, smooth(-1., -.5, D)), smooth(.05, .3, pl(T))), (0, 0, -k), s.l(36, 9), s.l(130, 21), GUSCIO)
            # la chela sta in fondo al braccio e guarda in avanti, un poco in dentro
            o = V(*J[3]); an = gira_; c, z_ = math.cos(an), math.sin(an); M = np.array([[c, 0, z_], [0, 1, 0], [-z_, 0, c]]) @ np.array([[1, 0, 0], [0, math.cos(alza_), math.sin(alza_)], [0, -math.sin(alza_), math.cos(alza_)]]); ap = (.10 + .10 * math.sin(q * 2 + k)) * s.v + .04 + apri_ + s.apre; G = 1.55 if k > 0 else 1.2
            def giro(P, u): a = 2 * ap * u * -1.; y0, z0 = s.PERNO[0] * G, s.PERNO[1] * G; Y, Z = P[:, 1] - y0, P[:, 2] - z0; return np.stack([P[:, 0], y0 + Y * math.cos(a) - Z * math.sin(a), Y * math.sin(a) + Z * math.cos(a) + z0], 1)
            for u, (P, N, F, C, Gr, kd) in s.chele[k]: ce = V(0, s.PERNO[0] * G, s.PERNO[1] * G); P2 = giro(P, u); N2 = giro(N + ce, u) - ce; s.metti(P2 @ M.T + o, N2 @ M.T, F, C, Gr, kd)
            for i in range(3): s.spina(V(-k * .3 + k * i * .5, 3.4 * G, (1.6 + i * 2.1) * G) @ M.T + o, V(k * (.2 + i * .5), (4.35 + .15 * i) * G, (1.7 + i * 2.2) * G) @ M.T + o, .72, R, PU)
            w = math.sin(q * 2 + k) * .35 * s.v; s.peduncolo(k, w, R, S, CR)
            s.arto(via((k * 2, 5.5, 10.5), (k * 3.5, 9, 14.5 + w), (k * 7 + w * 3, 10, 19)), lambda T, D: .32 - T * .24, S, (1, 0, 0), s.l(10, 3), s.l(24, 6)); s.arto(via((k * 3.4, .8, 10.5), (k * 2, 2.6, 12.4), (k * .7, .2 + w, 12.2)), lambda T, D: 1.1 - T * .6, CR * .7, (1, 0, 0) if A or not GIOCO else (0, 0, 1), s.l(18, 5), s.l(16, 4) + (4 if FITTO > 1 and not A else 0))
        for i in range(9): x, z = (((i * .382) % 1) - .5) * 21, -10 + caso(i, 22) * 13; p, o = s.cerca((x, 12, z)); lu = .9 + caso(i, 23) * 1.1; s.spina(p - o * .5, p + o * lu + V(0, .2, -lu * .3), .62 + lu * .16, R, PU)
        for k in LATI: [s.spina(p - V(0, .3, 0), p + V(k * (j - 1) * .8, 1.5 + .3 * (j == 2), 1.1), .75, R, PU) for j in (0, 2) for p in [s.cerca((k * (3 + j * 2.3), 10, 8.6))[0]]]  # la cresta sopra gli occhi
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]
        cirripedi(s, [((math.sin(a) * r, 11.3 - r * r * .055, math.cos(a) * r - 4), (math.sin(a) * .2, 1, math.cos(a) * .2)) for i in range(9) for a, r in [(caso(i, 1) * TAU, 2 + caso(i, 2) * 6)]])

class Squalo(Mostro):
    ALZA, SCALA = .3, 1.35
    def corpo(s):
        g = s.g = pelt(0x232f36, 0x3a4a50, 0xa8a69a, -1.6, 9); m = Massa(); m.u((0, 0, 1), (6.6, 6.2, 19), g).via(via((0, .4, -8), (0, .8, -20), (0, 1.6, -32)), lambda t: mix(5, 1.1, t), g, 4).u((0, .8, 18), (6, 4.4, 9), g, 4).via(via((0, 6.1, 10), (0, 5.9, -6), (0, 3.6, -24)), .7, g, 2)
        for k in LATI:
            m.u((k * 5, 1.7, 26.6), (1.1, .6, 1), INCH, .4, True)
            for i in range(5): m.u((k * 6.3, .9, 11.6 - i * 1.7), (1.1, 3.1 - i * .2, .3), rgb(0x0b1114), .35, True)
        [m.u((x, 1.5, 26.0 - (x / 16) ** 2 * 5.2), (3.6, 1.75 + .5 * math.cos(x / 11), 3.5), g, 1.6) for x in np.linspace(-14, 14, 11)]
        for k in LATI: m.orbita((k * 16.4, 1.7, 21.4), 1.7, (k, .12, .5), g, (.80, .56), 1.20, .20, .15, 0., 0x0b1114)
        m.u((0, -5.0, 15.5), (5.6, 2.2, 7.5), g, 2.2); m.u((0, -2.9, 19.5), (5.4, 2.5, 6.6), lambda P: me(rgb(0x1a0508), rgb(0x6a1f28), smooth(15, 23, P[:, 2])), .5, True); s.massa(m, g, .17, 1500)
    def sposta(s, P, q):  # esce dall'acqua con la testa alta e le fauci in vista; la coda resta sotto e spinge
        z = P[:, 2]; a = np.clip((26 - z) / 64, 0, 1); t = np.linspace(-60, 40, 401); th = (.50 + s.muso + .04 * math.sin(q) * s.v) * smooth(-22, 10, t); cy, cz = (np.r_[0, (f(th[1:]) + f(th[:-1])).cumsum() * .125] for f in (np.sin, np.cos)); th = np.interp(z, t, th); y = np.interp(z, t, cy) + P[:, 1] * np.cos(th); z2 = -60 + np.interp(z, t, cz) - P[:, 1] * np.sin(th)
        return np.stack([P[:, 0] + (np.sin(q - z * .085) * (.35 + 4.6 * a ** 1.7) - .4 * math.sin(q)) * s.v, y, z2], 1)
    def resto(s, q):
        T_, B, W = rgb(0x232f36), rgb(0x3a4a50), rgb(0xa8a69a); sk = lambda T, O: me(B, T_, .4 + O * .6); ln = lambda f: (lambda t: np.stack(np.broadcast_arrays(*f(np.asarray(t, float))), -1).astype(float))
        s.pinna(ln(lambda t: (0, 5.0 - t * .6, 5 - t * 11)), via((0, 7, 3.4), (0, 15, -3.4), (0, 20, -8.6), (0, 12, -6.6), (0, 6.4, -8)), 1.3, lambda T, O: me(sk(T, O), INCH, smooth(.75, 1, O) * smooth(.2, .5, T) * .6)); s.pinna(ln(lambda t: (0, 2.6, -19 - t * 4)), via((0, 4, -20), (0, 7, -23.6), (0, 3.4, -24.6)), .7, sk, 12); s.pinna(ln(lambda t: (0, 3 - t * 3.4, -30.6)), via((0, 5, -32), (0, 11, -38), (0, 16.5, -43), (0, 8, -39), (0, 1.4, -35.4), (0, -4, -38), (0, -8, -40), (0, -3, -34), (0, -.6, -31.4)), .9, sk, 40)
        for k in LATI:
            w = math.sin(q + k) * .8 * s.v; s.pinna(ln(lambda t: (k * 5.0, -1.8 - t * .4, 7 - t * 7.5)), via((k * 7, -2.4, 6), (k * 15, -4.4 + w * .6, -1), (k * 20, -5.6 + w, -7), (k * 13, -4 + w * .5, -6), (k * 6, -2.6, -2)), 1., lambda T, O: me(B, W, O * .3)); s.pinna(ln(lambda t: (k * 3.2, -1.6, -12 - t * 4)), via((k * 4, -2, -12.6), (k * 9, -3.6, -17), (k * 4, -2, -17)), .6, lambda T, O: np.broadcast_to(B, (*T.shape, 3)), 12); s.occhio((k * 16.4, 1.7, 21.4), 1.7, (k, .12, .5), 0x2e2818, 0x08090a, .75)
            for i in range(3): s.segno((k * (4.4 + i * .2), 4.9 - i * .7, 6 - i * 1.3), (k * (5.2 + i * .2), 4 - i * .7, 3.4 - i * 1.3), (k * (5 + i * .1), 4 - i * .7, .4 - i * 1.3))
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]
        ra_ = .35 if s.A or FITTO == 1 else .75  # la gengiva leggera è più bassa in qualche punto: la radice scende di più
        for i in range(17):  # tre file di denti a triangolo, storti e di misure diverse, sull'orlo delle due mascelle
            for riga in range(3 if s.A else 2 if FITTO > 1 else 1):
                a = (i + .5 * (riga % 2) - 8) / 8 * 1.15; lu = (1.5 + caso(i, riga, 2) * 1.5) * (1 - .22 * riga) * (1 - .25 * abs(a)); x, z = math.sin(a) * 5.0, 19.0 + math.cos(a) * 5.6 - riga * .8; p, _ = s.cerca((x, -.8, z)); s.spina(p + V(0, ra_, 0), p + V((caso(i, 4) - .5) * .7, -lu, -.25), .30 + lu * .13, OSSO * .8, rgb(0xf4efe0))
                x, z = math.sin(a) * 4.7, 17.4 + math.cos(a) * 4.6 - riga * .7; p, _ = s.cerca((x, -4.9, z)); s.spina(p - V(0, ra_, 0), p + V((caso(i, 5) - .5) * .7, lu * .85, .15), .26 + lu * .12, OSSO * .8, rgb(0xf4efe0))
        for i in range(9): p = s.cerca(((caso(i, 31) - .5) * 24, 5, 24 - caso(i, 32) * 22))[0]; d = V(caso(i, 33) - .5, 0, caso(i, 34) - .5) * 5; s.segno(tuple(p), tuple(p + d * .5), tuple(p + d), r=.16, c=0x8f9a98)

class Polpo(Mostro):
    """Un polpo vero, esagerato: la testa è piccola e sta davanti, con gli occhi rialzati come torrette; dietro la strozzatura del collo il sacco degli organi si stende lungo sull'acqua; le braccia partono quasi tutte in avanti, lunghissime, unite alla base da una membrana."""
    SCALA, ALZA, LEVA, ANG = 1.05, -.15, (None, -.05, .40, .10, .10, .40, .05, None), [math.radians(g) for g in (13, 38, 63, 88, 272, 297, 322, 347)]; BRACCIA = [(lu, gr) for lu, gr in ((120, 5.4), (116, 5.3), (92, 4.8), (66, 4.1))]; BRACCIA = BRACCIA + BRACCIA[::-1]  # le braccia partono tutte da davanti: quelle dietro sono poche e corte
    def corpo(s):
        g, sc, ma, cr = pelt(0xa9835a, 0x7a5230, 0xc4a67c, 1, 9), rgb(0x24140c), rgb(0x5a371f), rgb(0xcbb088); m = Massa()
        def pelle(P):
            c = g(P); c = me(c, ma, smooth(.52, .66, nube(P, .34, 21)) * .75); c = me(c, sc, smooth(.62, .74, nube(P * V(1, 1, .7), .55, 33)) * .7)
            c = me(c, cr, smooth(.66, .78, nube(P, .8, 12)) * .5); Q = np.stack([np.abs(P[:, 0]) - 6.9, P[:, 1] - 18.7, P[:, 2] - 5.9], 1); d = np.linalg.norm(Q, axis=1); te = np.maximum(np.exp(-(d / 8.5) ** 2), .55 * smooth(-12, -2, P[:, 2]) * smooth(5, 10, P[:, 1]))  # i polpi cambiano colore: sulla testa e attorno agli occhi affiorano viola e bianco
            c = me(c, rgb(0x6a3f78), te * smooth(.44, .62, nube(P, .42, 51)) * .72); c = me(c, rgb(0x7d5a86), smooth(-14, -40, P[:, 2]) * smooth(.56, .70, nube(P, .30, 57)) * .40); ra = np.maximum(0, np.sin(np.arctan2(Q[:, 1], Q[:, 2]) * 7 + nube(P, .5, 44) * 5)) ** 3 * smooth(3.4, 4.6, d) * smooth(10.5, 6, d)
            return me(c, rgb(0xeadfd2), np.clip(ra * .75 + te * smooth(.60, .70, nube(P, 1.1, 63)) * .70, 0, .85))
        m.u((0, 1, 1), (12.5, 5, 12), pelle).u((0, 8.8, 2), (9.4, 9.2, 9.0), pelle, 4).u((0, .3, 3.5), (18, 2.4, 16.5), pelle, 4)  # corona delle braccia, testa e membrana
        m.via(via((0, 10.0, -3), (0, 10.8, -8), (0, 13.0, -18), (0, 11.6, -30), (0, 7.8, -41), (0, 4.0, -49)), lambda t: np.interp(t, [0, .14, .38, .62, .84, 1], [7.0, 7.2, 12.2, 12.6, 8.2, 2.6]), pelle, 3.2, 22)  # il collo e il sacco, steso all'indietro
        for k in LATI:
            m.via(via((k * 2.8, 10.5, 4), (k * 5.0, 15.0, 4.4), (k * 6.4, 18.2, 4.8)), lambda t: 5.0 - 1.1 * t, pelle, 2.4, 8)  # la torretta dell'occhio
            m.via(via((k * 2.8, 19.0, 9.6), (k * 5.6, 21.6, 8.9), (k * 9.6, 22.0, 5.2), (k * 10.0, 19.8, .8)), lambda t: .8 + .55 * math.sin(t * 3), lambda P: me(pelle(P), sc, .35), 1.8, 10)
            O = V(k * 6.9, 18.7, 5.9); m.molle(O, 3.4, (k * .95, .10, .80), lambda P, O=O: me(pelle(P), sc, np.exp(-((np.linalg.norm(P - O, axis=1) - 2.4) / 1.6) ** 2) * .8), (.84, .38), 1.42, -.34, 0x140a06, rgb(0x8a6440), 1.2)
            for (x, y, z), lu, r in (((5.9, 22.0, 6.8), 5.0, 1.3), ((9.0, 21.6, 3.6), 3.6, 1.1), ((3.9, 21.0, 4.2), 2.7, .9)): m.via(via((k * x, y - 1.2, z), (k * (x + .5), y + lu * .5, z - .8), (k * (x + 1.3), y + lu, z - 2.2)), lambda t, r=r: r * (1 - t) ** .8 + .14, lambda P: me(pelle(P), sc, .4), 1.4, 6)
        for i in range(110):  # le papille che un polpo arrabbiato drizza su tutto il sacco
            t, a = caso(i, 11), (caso(i, 12) - .5) * 3.6; z = -9 - t * 36; c = V(0, np.interp(-z, [8, 18, 30, 41], [10.8, 13, 11.6, 7.8]), z); r = np.interp(-z, [8, 18, 30, 41, 49], [7.2, 12.2, 12.6, 8.2, 2.6]); o = V(math.sin(a), math.cos(a), 0); lu = .5 + caso(i, 13) ** 3 * 2.8; m.via(via(c + o * (r - .4), c + o * (r + lu * .5), c + o * (r + lu) + V(0, 0, -lu * .4)), lambda t, lu=lu: (.35 + lu * .26) * (1 - t) ** .8 + .10, lambda P: me(pelle(P), sc, .3), .9, 3)
        f = via((6.4, 5.6, -4), (10.4, 5.4, -2.6), (14.2, 6.6, -.6)); m.via(f, lambda t: 2.3 - t * .9, pelle, 1.6).via(via(f(.5), f(.8), f(1.) + (f(1.) - f(.9)) * 5), lambda t: .7 + t * .35, sc, .25, 6, True)  # il sifone, di lato sotto il collo
        def grinze(P): return .40 * (nube(P * V(1, 1, .5), .7, 8) - .5) + .07 * smooth(.52, .8, nube(P, 2.6, 4)) + .10 * np.maximum(0, np.sin(P[:, 2] * 1.25 + nube(P, .5, 2) * 5)) ** 3 * smooth(-1, -5, P[:, 2]) * smooth(-14, -8, P[:, 2])
        s.massa(m, g, .20, 2300, grinze if s.A else None, RETE)
    def sposta(s, P, q): w = smooth(-5, -18, P[:, 2]) * smooth(18.5, 14.5, np.hypot(P[:, 0], P[:, 1] - 12)); b = .035 * math.sin(q * 2) * s.v; return P + np.stack([P[:, 0] * b + math.sin(q) * 1.1 * s.v * smooth(-10, -45, P[:, 2]), (P[:, 1] - 10) * b, 0 * w], 1) * w[:, None]
    def resto(s, q):
        be, ma, sc, cr = rgb(0xa07a50), rgb(0x5f3b21), rgb(0x24140c), rgb(0xd8c19c); [s.occhio((k * 6.9, 18.7, 5.9), 3.4, (k * .95, .10, .80), 0xb8862a, 0x2c1a0e, -.76) for k in LATI]
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]
        def tinta(T, D): f = smooth(.15, .75, np.sin(T * 47 + D * 1.7) * .55 + np.sin(T * 119 + 2) * .45); return me(me(me(be, ma, f * .8), sc, smooth(.75, .97, np.sin(T * 71 + D * 2.4)) * .55), sc, smooth(.55, 1, T) * .35)
        base_ = tinta; tinta = lambda T, D: me(base_(T, D), rgb(0x6f4a7a), (smooth(.22, .02, T) * .35 + smooth(.5, .9, np.sin(T * 29 + 1.3)) * .30 + smooth(.7, 1, T) * .25) * smooth(-.6, .3, D))
        tentacoli(s, 'polpo', [(a, 9.5, *s.BRACCIA[i], 0) for i, a in enumerate(s.ANG)], 30, tinta, cr, q)

class Kraken(Mostro):
    SCALA, ALZA, LEVA = 1.45, -3.6, .55  # a riposo la testa resta bassa nell'acqua e si vedono soprattutto le braccia; negli attacchi esce
    def corpo(s):
        g, sc, ne, sa = pelt(0x4a1013, 0x74231a, 0x7a3f30, -1, 10), rgb(0x4a1013), rgb(0x18060a), rgb(0xc39a7c); m = Massa(); m.u((0, 2, 0), (20, 7, 19), g).u((0, 12, 2), (14.5, 12, 13), g, 6).via(via((0, 18, -2), (0, 33, -9), (0, 45, -20), (0, 52, -33)), lambda t: 15.5 + math.sin(t * 2.9) * 3 - t * 13, g, 6, 12).via(via((0, 32, 6), (0, 48, -4), (0, 56, -19)), lambda t: 2.4 - t, ne, 3)
        for k in LATI: m.u((k * 10.5, 18, 10), (6.4, 6.4, 6), g, 3).via(via((k * 13, 28, -2), (k * 13.5, 39, -11), (k * 7, 49, -24)), lambda t: 2.6 - t * 1.4, lambda P: me(sc, ne, .5 + .3 * np.sin(P[:, 1])), 2.4).u((k * 15, 9, -2), (4, 5, 6), g, 3)
        for k in LATI:
            m.via(via((k * 2, 19.4, 14.6), (k * 7.6, 22.0, 16), (k * 13.4, 23.8, 12.6), (k * 15.6, 23.6, 5)), lambda t: 1.5 + 1.0 * math.sin(t * 3), lambda P: me(g(P), ne, .5), 4.6, 9)
            O = V(k * 11.6, 18.6, 12.6); m.molle(O, 4.7, (k * .70, .10, 1), lambda P, O=O: me(g(P), ne, np.exp(-((np.linalg.norm(P - O, axis=1) - 3.9) / 2.4) ** 2) * .85), (.80, .36), 1.50, -.50, 0x1c0508, rgb(0x5c2418), 1.3)
            for (x, y, z), lu, r in (((9.6, 23.6, 13.2), 6.2, 1.9), ((14.0, 22.8, 10.4), 4.4, 1.5), ((6.6, 24.0, 11.4), 3.0, 1.3)): m.via(via((k * x, y - 1.6, z), (k * (x + 1.0), y + lu * .5, z - .8), (k * (x + 2.2), y + lu, z - 2.8)), lambda t, r=r: r * (1 - t) ** .8 + .18, lambda P: me(g(P), ne, .7), 2.2, 6)
        m.u((0, 1, 0), (26, 3.6, 25), g, 5)
        for i in range(70): a, h = caso(i, 11) * TAU, caso(i, 12); r = 15 - h * 6; m.u((math.sin(a) * r * 1.05, 24 + h * 24, -7 - h * 20 + math.cos(a) * r), (.5 + caso(i, 13) ** 2 * 1.5,) * 3, ne, 1.2)
        for i in range(18): a, h = caso(i, 7) * TAU, caso(i, 8); r = 15.5 - h * 7; z = -5 - h * 20 + math.cos(a) * r; m.u((math.sin(a) * r * 1.08, 22 + h * 24, z), (1.1 + caso(i, 6) * 1.5,) * 3, rgb(0x5e1c18), 1.6)
        def grinze(P): return .50 * (nube(P * V(1, .55, 1), .5, 8) - .5) + .08 * smooth(.55, .8, nube(P, 1.8, 4))
        s.massa(m, g, .28, 2100, grinze if s.A else None, MOLLE)
    def sposta(s, P, q): w = smooth(16, 50, P[:, 1]) * smooth(38, 28, np.linalg.norm(P[:, [0, 2]] + V(0, 14), axis=1)); b = .03 * math.sin(q * 2) * s.v; return P + np.stack([P[:, 0] * b * w + math.sin(q) * 1.6 * w * s.v, 0 * w, (P[:, 2] + 14) * b * w], 1)
    def resto(s, q):
        sc, ne, sa = rgb(0x4a1013), rgb(0x18060a), rgb(0xc39a7c)
        for k in LATI:
            s.occhio(V(k * 11.6, 18.6, 12.6) + unit(V(k * .70, .10, 1)) * .32, 4.72, (k * .70, .10, 1), 0xff9a1f, 0x6d1a12, -.78, .45); w = math.sin(q * 2 + k) * 1.8 * s.v; ln = lambda t: np.stack([k * (7.5 - t * 5), 38 + t * 14, -14 - t * 18], -1); s.pinna(ln, via((k * 13, 36, -14), (k * 24, 43 + w, -23), (k * 25, 51 + w, -32), (k * 14, 55 + w * .5, -38), (k * 3, 54, -36)), 1.5, lambda T, O: me(sc, ne, O * .8), 60, 8, .5)
            for i in range(4): s.spina((k * (13 - i * 1.6), 29 + i * 6.2, -3.5 - i * 5), (k * (18 - i * 1.6), 34.5 + i * 6, -4 - i * 5.4), 1.7, ne, sa, (k * 1.4, -.4, 0))
        s.segno((15.5, 34, -2), (14, 38, .4), (10, 41, 1.4), r=.34, c=0xcf8a68); s.segno((16.5, 31, -4), (15.4, 35, -.6), (12, 38.6, 1.6), r=.28, c=0xcf8a68)
        cirripedi(s, [((math.sin(a) * 15.6, 28 + h * 12, -5 - h * 9 + math.cos(a) * 14.6), (math.sin(a), .35, math.cos(a))) for i in range(42) for a, h in [((caso(i % 6, 1) - .5) * 2.6 + (caso(i, 3) - .5) * .30, caso(i % 6, 2) + (caso(i, 4) - .5) * .32)]])
        s.lumi += [((0, 7, 34), 85, (1., .16, .06))] + [((k * 14, 17, 22), 14, (1., .5, .1)) for k in LATI]
        tentacoli(s, 'kraken', [((i + .5) / 10 * TAU, 14, *((128, 4.6, 2.2) if i in (1, 8) else (100 + i % 4 * 6, 5.0, 0))) for i in range(10)], 25, lambda T, D: me(me(sc, ne, smooth(.15, .95, T) * .75), rgb(0x8a3422), smooth(.75, 1, D) * .3), sa, q)

CAMPANA = 54  # la gelatina con le strisce che di notte brillano
class Medusa(Mostro):
    ALZA, SCALA = .4, 1.3
    def resto(s, q):
        A = s.A; aq, ve, ro, ch = map(rgb, (0x2a1450, 0x5a2f8c, 0xb0182c, 0xc9a6ff)); po = .055 * math.sin(q * 2) * s.v + s.polso; n, m = (256, 80) if A else (96, 12); a = np.linspace(0, TAU, n + 1); v = np.linspace(.004 if A else 0, 1, m); AA, W = np.meshgrid(a, v); orl = 1 + .045 * np.cos(AA * 16) + .03 * np.cos(AA * 8)
        def campana(AA, W, k=1.): r = 16.5 * k * np.sin(np.minimum(1, W * 1.04) * math.pi * .56) * (1 + (orl - 1) * smooth(.6, 1, W)) * (1 + po * W); y = 1.5 + 14 * k * np.cos(W * math.pi * .54) * (1 - po) + .25 * np.cos(AA * 32) * smooth(.3, .8, W) * (1 if A else 0); return np.stack([np.sin(AA) * r, y - smooth(.9, 1, W) * (1 + (.8 if A else .25) * np.cos(AA * 16)), np.cos(AA) * r], -1)
        P = campana(AA, W); N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)) + 1e-12); N[0] = su; N = np.where((N * (P - V(0, -4, 0))).sum(-1, keepdims=True) < 0, -N, N); N[:, -1] = N[:, 0]; costa = smooth(.55, 1, np.cos(AA * 32)) * smooth(.25, .6, W); pet = np.abs(np.hypot((((AA / TAU) * 4 + .5) % 1 - .5) * 2.2, (W - .31) * 6.4) - .62); C = me(me(ve, aq, smooth(.1, .85, W)), ch, costa * .55); C = me(me(C, ro * .7, (1 - smooth(.05, .5, pet)) * .55), ch, smooth(.93, 1, W) * .6); s.griglia(P, C, CAMPANA if A else PELLE, N=N, dritto=True, grana=np.stack([AA * 3, W * 4], -1) * .3)
        if A: Pi = campana(AA, W, .94) - V(0, .5, 0); s.griglia(Pi, C, GELO, N=-N, dritto=True)
        b, w = np.meshgrid(np.linspace(0, TAU, s.l(96, 24) + 1), np.linspace(0, 1, s.l(16, 4))); s.griglia(np.stack([np.sin(b) * 15.2 * (1.004 - w), 2.0 + 7.4 * np.sin(w * 1.5), np.cos(b) * 15.2 * (1.004 - w)], -1), me(rgb(0x160a30), ro, w), GELO if A else PELLE, verso=-su)
        if A:  # i quattro anelli rosa, dentro
            for i in range(4): t = np.linspace(.5, TAU - .5, 60); c = (i + .5) / 4 * TAU; ce = V(math.sin(c), 0, math.cos(c)) * 6.2 + V(0, 11, 0); x = V(math.cos(c), 0, -math.sin(c)); y = V(math.sin(c) * .8, -.45, math.cos(c) * .8); s.tubo(ce + x * np.cos(t)[:, None] * 2.6 + y * np.sin(t)[:, None] * 2.6, .55 + .12 * np.sin(t * 14), ro, LISCIO, 12)
        for i in range(6):
            a0 = i / 6 * TAU; f = lambda k: (lambda t: (lambda r, g: np.stack([np.sin(g) * r, 3 - t * 9, np.cos(g) * r], -1))(3 + t * 15 + k * np.sin(t * 23 + i) * .7, a0 + np.sin(t * 4 + i + math.sin(q + i) * .5 * s.v) * .35 + k * .5 / (1 + t * 3))); s.pinna(f(-1), f(1), .4, lambda T, O: me(ro, ch, np.clip(np.abs(O - .5) * 1.3 + T * .2, 0, 1)), 40, 0, .7, GELO if A else PELLE)
        for i in range(8): P, L = braccio((i + .5) / 8 * TAU, 13, 38 + i % 3 * 5, .95, 1 if i % 2 else -1, i * 2.4, q, s.v, True); P[3:, 1] = np.minimum(P[3:, 1], -2.4) if A else P[3:, 1]; f = via(*P); f = s.vie[200 + i](f) if 200 + i in s.vie else f; an = lambda T: np.maximum(0, np.sin(T * 75)) ** 3; s.arto(f, lambda T, D: .95 * (1 - T * .62) * (1 + .42 * an(T) * (1 if A else 0)), lambda T, D: me(me(aq, ro, smooth(.2, 1, T)), ch, an(T) * .8), (0, 1, .01), s.l(20, 4), s.l(260, 36 if GIOCO else 26), GELO if A else PELLE)
        for i in range(36 if A or GIOCO else 18):
            i2 = i * (1 if A or GIOCO else 2); a0, far = i2 / 36 * TAU, 24 + caso(i2, 4) * 12; f = lambda t: (lambda g, r: np.stack([np.sin(g) * r, 1.6 - 7 * np.sin(t * 1.7) - t * 1.5 + np.sin(q + i2) * t * 1.2 * s.v, np.cos(g) * r], -1))(a0 + np.sin(t * 5 + i2) * .13 + t * .06 * math.sin(q + i2 * .7) * s.v, (15.2 if GIOCO and not A else 16) + (far - (15.2 if GIOCO and not A else 16)) * t ** .9); f = s.vie[300 + i](f) if 300 + i in s.vie else f; s.arto(f, lambda T, D: (.36 if A or not GIOCO else .50) * (1 - T * .7) * (1 + .5 * np.maximum(0, np.sin(T * 80)) * (1 if A else 0)), lambda T, D: me(ch, ve if i2 % 3 else ro, T), (0, 1, .01), s.l(8, 3), s.l(110, 10), GELO if A else PELLE, punta=GIOCO and not A)
        for i in range(7):  # le fruste urticanti che si alzano dall'acqua, con le punte accese
            a0 = (i + .3) / 7 * TAU + caso(i, 51) * .4; o, tg = V(math.sin(a0), 0, math.cos(a0)), V(math.cos(a0), 0, -math.sin(a0)); hh = 13 + caso(i, 52) * 9; w = math.sin(q + i * 1.7) * 1.4 * s.v; e = 1 if i % 2 else -1
            f = via(o * 11 - su * 1, o * 18 - su * 4, o * 24 + su * hh * .35 + tg * e * 1.5, o * (26 + w) + su * hh * .85 + tg * e * 4, o * (23 + w) + su * hh * 1.05 + tg * e * 8, o * (20 + w) + su * hh * .86 + tg * e * 9.5); f = s.vie[100 + i](f) if 100 + i in s.vie else f; s.arto(f, lambda T, D: (1.05 * (1 - T) ** .7 + .16) * (1 + .20 * np.maximum(0, np.sin(T * 90)) * (1 if A else 0)), lambda T, D: me(me(aq, ve, smooth(.1, .8, T)), ro * 1.3, smooth(.80, 1, T)), tuple(tg), s.l(20, 7 if FITTO > 1 else 4), s.l(200, 30 if GIOCO else 20), GELO if A else PELLE)
            if A: [s.spina(p, p + unit(V(caso(i, j) - .5, caso(j, i) - .3, caso(i + 3, j) - .5)) * 1.1, .13, ve, ch) for j, p in enumerate(f(np.linspace(.35, .97, 26)))]
        s.lumi += [((0, 7, 0), 22, (.08, .40, 1.)), ((0, -1.5, 0), 16, (.10, .55, 1.))]; s.bagliore = ((.012, .20, .62), 1.75 * 16.5 * UNITA * s.SCALA, .11)

class Pescatrice(Mostro):
    ALZA, SCALA = 1.68, 1.6
    def corpo(s):
        ne, br, ve = rgb(0x140e1c), rgb(0x2b1c30), rgb(0x3b2a2e); g = pelt(0x140e1c, 0x2e1d33, 0x3b2a2e, -3, 6); ca, go = rgb(0x4a1c24), rgb(0x070204); m = Massa(); f1, f2 = bocca(); q = np.linspace(0, 1, 60); K = np.r_[f1(q), f2(q)]; s.denti = morso()
        def filo(P): return np.sqrt(np.min([((P - k) ** 2).sum(1) for k in K], 0))
        def carne(P): return me(ca * .8, g(P), smooth(.7, 1.5, filo(P) + (nube(P, 1.3, 6) - .5) * 1.5))
        m.u((0, 5, -5), (13, 12.5, 14), g).via(via((0, 4, -12), (0, 4, -19), (0, 4.6, -26)), lambda t: mix(9, 1.6, t), g, 4, 8).u((0, 11.5, 3.5), (11, 6.2, 10), g, 3).u((0, -5.2, 8), (11.4, 5, 14), g, 3)
        for k in LATI:
            O = V(k * 8.4, 14.2, 5.4); m.molle(O, 2.1, (k * .80, .16, 1), lambda P, O=O: me(g(P), ne * .5, np.exp(-((np.linalg.norm(P - O, axis=1) - 1.9) / 1.2) ** 2) * .9), (.80, .62), 1.5, -.30, 0x080509, br, 1.2)
            m.via(via((k * 2.4, 15.6, 11), (k * 6.6, 17.0, 8.6), (k * 10.6, 15.8, 4.2), (k * 12, 13, -1)), lambda t: 1.35 - .7 * t, g, 1.6, 8)  # l'arcata pesante sopra l'occhio
            m.via(via((k * 10.8, 10.4, 4), (k * 11.8, 6, 2), (k * 12.4, 1, -1)), lambda t: 1.3 - .4 * t, g, 1.6, 6)
        for i in range(34): a, z = (caso(i, 3) - .5) * 2.8, -16 + caso(i, 4) * 18; r = 12.5 * math.sqrt(max(.1, 1 - ((z + 5) / 15) ** 2)); m.u((math.sin(a) * r * 1.03, 5 + math.cos(a) * r, z), (.5 + caso(i, 6) * .8,) * 3, br, .9)
        m.u((0, 5, 11.5), (10, 6.9, 13), lambda P: me(go, ca * .4, smooth(9, 20, P[:, 2]) * .7), .8, True)  # la bocca è cava fino in gola
        m.via(f1, 1.0, carne, 1.5, 26).via(f2, 1.05, carne, 1.5, 30)
        for k in LATI:  # il labbro di sopra: una piega che scende oltre l'angolo della bocca
            m.via(via((k * 1.5, 13.6, 14), (k * 6.4, 12.4, 12.6), (k * 11, 8.6, 8.6), (k * 12.4, 3.2, 4.4), (k * 12.2, -1.4, 2.6)), lambda t: .9 + .5 * t, g, .7, 14)
            for i in range(3): m.via(via((k * (13 - i), 9 - i, -3 - i * 2.4), (k * (13.4 - i), 4, -4 - i * 2.4), (k * (12 - i), -.5, -3.4 - i * 2.4)), .4, go, .5, 6, True)
        for k in LATI: m.via(via((k * 10.9, 6.5, 6.4), (k * 11.6, 3.4, 5.4), (k * 11.3, .4, 7.4)), 1.7, g, 2.2, 6)
        for b, d, lu, r, giu in s.denti: m.via(via(b - d * .3, b + d * .35, b + d * (.75 + lu * .06)), lambda t, r=r: r * (2.5 - 1.25 * t), lambda P: me(ca, rgb(0x6a3434), .4), .7, 3)
        s.massa(m, g, .17, 2900, (lambda P: .20 * (nube(P, .8, 8) - .5) + .16 * smooth(.55, .8, nube(P, 2.2, 4))) if s.A else None, PESCE)
    def sposta(s, P, q):
        x, y, z = P.T; sotto = x > 500; x = np.where(sotto, x - 1000, x); a = .11 * (.5 - .5 * math.cos(q)) * s.v + s.apre; w = np.where(sotto, 1, smooth(2.6, -.4, y)) * smooth(4, 12, z); Y, Z = y - 1, z - 3; an = a * w; y2 = 1 + Y * np.cos(an) - Z * np.sin(an); z2 = 3 + Y * np.sin(an) + Z * np.cos(an); c = np.clip((-z - 10) / 24, 0, 1); r = smooth(15.5, 26, y) * smooth(1, 4, z); u = s.asta * smooth(16.5, 21, y + np.maximum(0, z - 14) * .9) * smooth(1, 3.4, z) * (1 - sotto); Y, Z = y2 - 15, z2 - 3; y2, z2 = 15 + Y * np.cos(u) + Z * np.sin(u), 3 - Y * np.sin(u) + Z * np.cos(u); return np.stack([x + math.sin(q - 1) * 3.2 * c ** 1.5 * s.v + 1.1 * r * math.sin(q + .4) * s.v, y2 + .5 * r * math.sin(q * 2) * s.v, z2], 1)
    def esca(s, q):
        """La lanterna: la punta dell'asta che si gonfia in un bulbo di carne velata, con la pelle scura che le scende sopra a lembi, le vene, il poro da cui entrano i batteri e le frange."""
        A = s.A; sc, ve, ca, vivo = rgb(0x1c1a30), rgb(0x2a4a5c), rgb(0x3f9c98), rgb(0x9cfff0); m = Massa(); C0 = V(.1, 19.9, 23.5)
        def carne(P):
            v = P - C0; h = v[:, 1] + (nube(P, 1.5, 4) - .5) * 1.9; an = np.arctan2(v[:, 0], v[:, 2]); dentro = np.exp(-(np.linalg.norm((v - V(.1, -.7, .3)) / V(1.7, 1.9, 1.7), axis=1) ** 2) * .55); c = me(ca, vivo, np.clip(dentro * 1.5, 0, 1)); ven = smooth(.86, .985, np.abs(np.sin(an * 3.5 + v[:, 1] * .9 + (nube(P, 2.2, 9) - .5) * 5))) * smooth(-2.2, .4, v[:, 1]); c = me(c, ve * .55, ven * .7); return me(c, sc, smooth(.55, 1.5, h))
        m.via(via((0, 23.4, 21.9), (0, 22.4, 22.9), (.05, 21.2, 23.4)), lambda t: .62 + t * .75, carne, .5, 5).u(C0, (1.95, 2.15, 1.85), carne, .9).u(C0 + V(-.75, -.9, .35), (1.25, 1.2, 1.3), carne, .8).u(C0 + V(.85, .35, -.3), (1.15, 1.35, 1.2), carne, .8).u(C0 + V(.35, -1.75, .3), (1.05, 1.15, 1.0), carne, .8)
        for i in range(13): a = i / 13 * TAU + caso(i, 2) * .4; h = .75 - caso(i, 3) * 1.5; m.via(via(C0 + V(math.sin(a) * 1.25, 1.5, math.cos(a) * 1.2), C0 + V(math.sin(a) * 1.93, .9, math.cos(a) * 1.85), C0 + V(math.sin(a) * 2.02, h - .3, math.cos(a) * 1.92)), lambda t: .30 - t * .16, carne, .35, 4)
        m.u(C0 + V(-.25, -1.0, 2.05), (.62, .52, .3), carne, .3).u(C0 + V(-.25, -1.0, 2.2), (.27, .2, .5), rgb(0x0e2c34), .16, True)
        def grinze(P): return -.10 * np.maximum(0, nube(P, 2.6, 8) - .5) * 3 + .012 * np.sin(P[:, 1] * 9 + np.sin(P[:, 0] * 4) * 1.5) * smooth(-1.2, .8, (P - C0)[:, 1])
        P, N, F = m.pelle(.07 if A else .42, grinze if A else None)
        if not A: Q, T = dirada(P, F, 300); N = N[vicini(Q, P)]; P = Q; F = np.c_[T, T[:, 2]]
        C = m.colori(P, carne); G = P[:, [0, 1]] * UNITA; s.metti(P, N, F, C, G, ESCA if A else LISCIO)
        if not A: L = smooth(1.3, -.4, (P - C0)[:, 1])[:, None]; s.metti(P + N * .03, N, F, C * (.05 + .95 * L) * V(.42, 1., .92), G, LISCIO, dove='luci')
        # le frange: nascono grosse dal bulbo e finiscono in un bottoncino acceso
        for i in range(9 if A else 6):
            a = i / (9 if A else 6) * TAU + .3 + caso(i, 5) * .4; lu = 3.2 + caso(i, 6) * 3.4; w = math.sin(q * 2 + a) * .55 * s.v; w2 = math.cos(q * 2 + a * 1.7) * .4 * s.v; o = V(math.sin(a), 0, math.cos(a)); f = via(C0 + o * .75 - su * 1.5, C0 + o * 1.35 - su * (2.3 + lu * .15), C0 + o * (1.25 + caso(i, 7)) - su * (2.2 + lu * .6) + V(w * .5, 0, w2 * .5), C0 + o * (.8 + caso(i, 8) * 1.5) - su * (2.2 + lu) + V(w, 0, w2)); ra = lambda T, D: (.44 * (1 - T) ** 1.5 + .11) * (1 + (.10 * np.sin(T * 40 + i) if A else 0)) + .15 * np.exp(-((T - .95) / .045) ** 2); co = lambda T, D: me(me(ca, ve, smooth(0, .6, T)), vivo, smooth(.86, .96, T)); s.arto(f, ra, co, (1, 0, .1), s.l(16, 4), s.l(60, 6), ESCA if A else LISCIO)
            if not A: s.arto(f, lambda T, D: ra(T, D) + .03, lambda T, D: co(T, D) * ((.42 if GIOCO else .10) + .9 * smooth(.8, .97, T) + .5 * smooth(.35, 0, T))[..., None] * V(.42, 1., .92), (1, 0, .1), s.l(16, 4), s.l(60, 6), LISCIO, dove='luci')
    def resto(s, q):
        no, pr = rgb(0x140e1c), rgb(0x2b1c30)
        # i denti nascono larghi dentro la guaina, si piegano verso la gola e finiscono a punta: ambrati alla radice, bianchi in cima
        for b, d, lu, r, giu in s.denti:  # quelli di sotto si muovono con la mandibola: `sposta` li riconosce dalla x
            fu = unit(V(b[0], 0, b[2] - 6)); f = via(b - d * (.5 if giu else 1.9) - fu * (0 if giu else .5), b + d * lu * .35 + fu * lu * .07, b + d * lu * .72 + fu * lu * .05, b + d * lu - fu * lu * .08); s.arto((lambda t, f=f: f(t) + V(1000, 0, 0)) if giu else f, lambda T, D: r * ((1 - T) ** .72 * .94 + .06 * (1 - T)) + .012, lambda T, D: me(me(rgb(0x4a3020), rgb(0xb9a270), smooth(.05, .4, T)), rgb(0xe6dcc0), smooth(.5, 1, T)), (1, .02, .03), s.l(16, 3), s.l(22, 2) + (2 if FITTO > 1 and not s.A else 0), kind=LISCIO, punta=False)
        L6 = rgb(0x8ff6ff); vi = rgb(0x5a4038); v2 = rgb(0x4e3634)
        for k in LATI:
            s.occhio(V(k * 8.4, 14.2, 5.4) + unit(V(k * .80, .16, 1)) * .10, 2.1, (k * .80, .16, 1), 0x6f8060, 0x39402f, 0, 0, 0x2a3328); w = math.sin(q * 2 + k) * 1.3 * s.v; s.pinna(lambda t: np.stack([k * (11.8 + 0 * t), 3 + t * 2.4, -4 - t * 5], -1), via((k * 15, 1, -3), (k * 21, 2 + w, -7), (k * 22, 6 + w, -12), (k * 17, 8 + w * .5, -12)), .6, lambda T, O: me(pr, vi, O), 28, 7)
            for i in range(9): c = (k * (13 - abs(i - 3) * .5 - max(0, i - 5) * 1.6), 3.4 + math.sin(i) * .7, 3 - i * 2.8); s.palla(c, (.42,) * 3, L6, LISCIO, s.l(14, 4)); s.palla(c, (.45,) * 3, L6, LISCIO, s.l(14, 4), dove='luci')
        s.pinna(lambda t: np.stack([0 * t, 15 - t * 6 - t * t * 2, -3 - t * 17], -1), lambda t: np.stack([0 * t + math.sin(q) * .5 * s.v, 21 - t * 9 + np.abs(np.sin(t * 22)) * 2, -6 - t * 18], -1), .7, lambda T, O: me(no, v2, O), 60, 7, .3); s.pinna(lambda t: np.stack([0 * t, 6 - t * 3.4, 0 * t - 23.6], -1), via((0, 9, -25), (0, 15, -32), (0, 9, -34.5), (0, 2, -34.5), (0, -5, -31), (0, 1, -25)), .7, lambda T, O: me(no, v2, O), 60, 9, .3)
        s.arto(via((0, 14.6, 3), (0, 23, 4), (0, 28.5, 12), (0, 26, 20), (0, 22, 23)), lambda T, D: .95 - T * .55, lambda T, D: me(pr, rgb(0x6a5058), T), (1, 0, 0), s.l(20, 6), s.l(60, 14))
        s.esca(q)
        s.lumi += [((0, 18.6, 26.2), 75, (.10, 1., .78))] + [((k * 17, 3.4, 2), 1, (.3, .9, 1.)) for k in LATI]

SOLCHI = ([(30.4, 34.2), (31.1, 32.2), (31.7, 29.8), (31.9, 27.0)], [(29.6, 33.4), (30.3, 31.6), (30.8, 29.2), (31.0, 26.6)], [(28.5, 33.2), (29.3, 31.6), (29.9, 29.4), (30.1, 26.8)])  # (y, z): le rughe del naso viste di lato, dalla narice verso l'occhio e la guancia
def ruga(P):
    """Quanto un punto è lontano dalla ruga più vicina, guardando il muso di fianco."""
    Q = np.concatenate([via(*[(0, y, z) for y, z in q])(np.linspace(0, 1, 60)) for q in SOLCHI]); d = np.full(len(P), 9.); m = (P[:, 2] > 24) & (P[:, 1] > 26); p = P[m]; d[m] = np.concatenate([np.sqrt(((a[:, None, 1:] - Q[None, :, 1:]) ** 2).sum(-1).min(1)) for a in np.array_split(p, len(p) // 15000 + 1)]) if len(p) else 0; return d
class Serpente(Mostro):
    """Quasi un drago: testa scolpita a creste e incavi, una fila di denti tutti uguali, la lamina di pelle tesa fra le mascelle, una sola pinna palmata lungo tutto il dorso."""
    SP = [(0, 28, 15), (0, 26.8, 10), (.4, 21.5, 5.6), (1.2, 13, 5.8), (1.6, 4, 8.6), (.8, -5.5, 8), (-1.6, -8, 1.5), (-3.8, -1, -5), (-5.2, 7, -9.6), (-5.4, 10, -15), (-4.6, 7, -20.4), (-2.8, -1, -25), (0, -8, -30), (2.6, -6.5, -36.5), (4.2, 1, -41), (4.6, 6.6, -45.6), (3.8, 6.2, -51), (2, -.5, -55.6), (-.4, -7, -60), (-2.4, -5, -66), (-3, 1.4, -70.4), (-2.6, 4.6, -75), (-1.4, 1, -79.6), (.2, -3.4, -84), (1.2, 0, -89), (1.4, 7, -92.4), (1, 13, -93.6)]
    SU, GIU = [(4.1, 25.8, 14.5), (3.9, 26.2, 20), (3.1, 27.1, 27), (2.0, 27.6, 33), (0, 27.6, 36.0)], [(4.1, 23.2, 14.5), (3.9, 21.3, 20.2), (3.1, 19.5, 26.6), (2.0, 18.1, 32.2), (0, 17.6, 35.2)]  # il filo delle due mascelle, dall'angolo della bocca alla punta
    SCALA = 1.35
    ZANNE = True  # due zanne lunghe sopra, due più corte sotto e denti di misure diverse; False: i denti tutti uguali di prima
    @staticmethod
    def piano(z): return 25.6 - .18 * (np.asarray(z) - 14.5)  # dove passa il vuoto della bocca aperta
    CORTO, BASSO = .30, .27  # di quanto la bocca è più corta e meno alta delle misure scritte qui: denti, lingua e labbra la seguono
    @classmethod
    def raccolta(s, x, y, z):
        u = np.maximum(0, z - 17); f = smooth(14, 21, z); largo = (.26 * smooth(27, 14, z) - .20 * smooth(23, 32, z) * mix(.45, 1, smooth(24, 27, y))) * np.maximum(smooth(17, 23, y), smooth(11, 15, z)); return x * (1 + largo), 26.6 + (y - 26.6) * (1 - f * np.where(y < 26.6, s.BASSO, .10)), z - s.CORTO * np.where(u < 4, u * u / 8, u - 2)
    def corpo(s):
        g = pelt(0x185f7c, 0x082738, 0x23788e, 22, 5); sc = rgb(0x05161d); cu = lambda P: g(P) * .45; or_ = lambda P: me(g(P), rgb(0x2f8ba4), .28); K = lambda k, L: [(k * x, y, z) for x, y, z in L]; m = Massa()
        m.u((0, 29.6, 13), (5.2, 4.4, 6.2), g).u((0, 27.6, 9.6), (5.8, 6.4, 5.2), g, 1.4).via(via((0, 30.2, 17), (0, 30.6, 26), (0, 29.0, 34.2)), lambda t: mix(3.9, 1.9, t), g, 1.6, 10).via(via((0, 23.0, 13), (0, 19.9, 21), (0, 16.3, 33.2)), lambda t: mix(3.0, 1.2, t), g, 1.6, 8)
        for k in LATI: m.u((k * 4.3, 26.4, 10.6), (2.3, 4.8, 4.0), g, 1.6).u((k * 3.7, 28.1, 19.5), (1.5, 1.5, 6.0), g, 1.0)
        for k in LATI: m.via(via(*K(k, [(4.3, 23.2, 12.5), (3.5, 20.5, 19.0), (2.5, 18.1, 26.5), (1.1, 16.6, 32.4)])), lambda t: 1.25 - .40 * t, g, 1.2, 24)  # il fianco della mandibola: un volume solo fra il labbro e lo spigolo
        for k in LATI:
            m.via(via(*K(k, s.SU)), lambda t: .82 - .22 * t, g, .9, 30).via(via(*K(k, s.GIU)) , lambda t: .92 - .28 * t, g, .9, 30)  # le labbra: due bordi netti che portano i denti
            m.via(via(*K(k, [(5.0, 35.4, 8), (5.9, 35.2, 14), (5.2, 34.1, 19.5), (3.3, 32.6, 23.6)])), lambda t: 1.15 - .5 * t, or_, 1.0, 36)  # il sopracciglio, che muore nella scanalatura
            m.u((k * 1.60, 29.5, 31.0), (1.45, 1.75, 4.8), g, 1.8)  # le ali delle narici: dentro la linea del muso, che scende dritta dalla fronte alla punta
            m.via(via(*K(k, [(3.6, 33.4, 12.0), (4.8, 35.0, 9.4), (6.2, 36.6, 6.6)])), lambda t: mix(2.2, 1.9, t), g, 1.6, 10)  # la radice del corno nasce dal sopracciglio, di lato
            m.via(via(*K(k, [(5.9, 26.2, 8.6), (5.9, 28.0, 14), (4.7, 29.0, 20.5), (3.3, 29.2, 28)])), lambda t: .85 - .5 * t, or_, 1.1, 30)  # lo zigomo
            m.via(via(*K(k, [(5.4, 25.6, 9), (5.0, 21.4, 14.4), (4.0, 18.1, 21.5), (2.5, 15.7, 30), (.6, 15.0, 34.4)])), lambda t: 1.0 - .45 * t, or_, 1.1, 32)  # lo spigolo della mandibola
            m.via(via(*K(k, [(5.6, 29, 8), (6.3, 26.4, 8.4), (5.6, 23.4, 9.6)])), .9, g, 1.6, 6)
            m.u((k * 5.4, 31.2, 25.8), (2.2, 1.25, 4.8), cu, .35, True).u((k * 7.0, 31.6, 11.4), (1.8, 1.6, 3.6), cu, .4, True)  # gli incavi fra una cresta e l'altra
            m.orbita((k * 4.0, 31.45, 20.4), 1.50, (k * .80, .02, 1.30), lambda P: P * 0 + V(.036, .047, .056), (1.02, .43), 1.12, .085, .05, -.46, 0x05161d, .32, 3); m.via(via(*K(k, [(6.3, 34.8, 13.6), (6.1, 34.0, 16.8), (5.4, 33.3, 19.6), (4.2, 32.45, 21.9), (2.9, 31.9, 24.0)])), lambda t: 1.10 - .35 * t, or_, .40, 14)  # l'arcata aggrottata: scende verso il naso e copre il sopra dell'occhio
        if s.ZANNE: p_ = via(*s.GIU)(.80); [m.u((k * (p_[0] + 1.50), p_[1] - .2, p_[2] + .25), (1.62, 2.7, 1.80), g, .6, True) for k in LATI]; p_ = via(*s.SU)(.785); [m.u((k * (p_[0] + .58), p_[1] - .02, p_[2] - .10), (.98, .86, 1.12), g, .40) for k in LATI]  # il colletto di pelle da cui esce la zanna
        for k in LATI: m.u((k * 2.8, 33.6, 24.6), (.8, .7, 3.2), cu, .9, True)  # ai lati del dorso del naso
        m.via(via((0, 33.3, 18.5), (0, 31.9, 26), (0, 29.5, 34.0)), lambda t: 2.0 - .75 * t, g, 1.5, 14)  # il dorso del muso: una linea sola
        m.u((0, 16.7, 32.6), (2.0, 1.5, 2.4), g, 1.2)  # il mento
        m.u((0, 33.2, 10.8), (5.7, 4.0, 6.6), g, 1.8).u((0, 33.0, 16.8), (4.5, 2.7, 5.4), g, 1.8).u((0, 30.6, 6.6), (5.0, 4.8, 3.8), g, 1.8)  # il cranio: una cupola sola, dalla fronte alla nuca
        for k in LATI: m.via(via((k * 2.4, 34.0, 13.2), (k * 2.6, 36.2, 11.4)), lambda t: mix(1.7, 1.1, t), g, 1.2, 6)  # da qui nascono le corna piccole
        for k in LATI:
            for L, v in ((s.SU, -1), (s.GIU, 1)): m.via(via(*[(k * max(0, x - .95), y + v * .30, z - .75) for x, y, z in L]), .52, lambda P: P * 0 + rgb(0x7a3560), .35, 40)  # le gengive, dietro il labbro
        m.via(via((0, 23.2, 16), (0, 20.6, 24), (0, 18.4, 33)), lambda t: mix(2.1, 1.25, t), lambda P: P * 0 + rgb(0x55204a), .4, 12, True)
        m.via(via((0, 25.6, 14.5), (0, 23.6, 23), (0, 22.6, 36)), lambda t: 1.9 + t * 1.6, lambda P: me(rgb(0x43193b), rgb(0x6a2f5e), smooth(15, 25, P[:, 2])), .4, 12, True); [m.u((k * 3.7, 29.3, 25.4), (1.1, .9, 2.2), g, .7) for k in LATI]; s.narici(m, or_, g)
        def solchi(P):
            z, y, x = P[:, 2], P[:, 1], np.abs(P[:, 0]); sb = np.sin(x * 1.9 + z * 1.3 + np.sin(y * 1.7) * 1.4) * np.sin(y * 2.1 - z * .9 + np.sin(x * 2.3)); gr_ = np.maximum(0, np.sin(z * 3.1 + y * 1.6 + np.sin(x * 2.7 + z) * .9)) ** 5  # le sbavature: niente è perfettamente liscio, e la pelle fa le grinze all'angolo della bocca
            d_ = ruga(P); lato_ = smooth(1.2, 2.4, x) * smooth(25.8, 29.0, z); ru_ = lato_ * (.15 * np.exp(-((d_ - .36) / .20) ** 2) - .26 * np.exp(-(d_ / .17) ** 2))  # le rughe del naso: un solco con il labbro gonfio ai lati
            pi_ = z * 2.9 + x * x * .30 + .5 * np.sin(x * 2.1 + z); ru_ = ru_ + smooth(2.5, 1.7, x) * smooth(24.0, 25.5, z) * smooth(32.6, 31.4, z) * smooth(29.8, 30.8, y) * (.13 * np.sin(pi_) - .22 * np.maximum(0, -np.sin(pi_)) ** 5)  # le pieghe di traverso sul dorso del naso, come quando ringhia
            return ru_ + .045 * sb + .09 * gr_ * smooth(21, 16, z) * smooth(20, 23, y) * smooth(31, 28, y) + .07 * np.maximum(0, np.sin(z * 2.6 + np.abs(P[:, 0]) * 1.4)) ** 6 * smooth(29.5, 31.5, y) * smooth(22, 25, z) + .05 * np.maximum(0, np.sin(z * 2.2 - y * .8)) ** 6 * smooth(21, 19, y)
        s.massa(m, g, .12, 1500, solchi if s.A else None, TESTA); s.bocca(); s.scaglie(g); s.dorso()
    def bocca(s):
        """Dentro le labbra la pelle è carne viola: niente squame."""
        a, b = np.array(s.SU)[::-1][::-1], np.array(s.GIU); fi = lambda L, z, q: np.interp(z, L[:, 2], L[:, q])
        for n, (P, N, F, C, G, k) in enumerate(s.masse):
            x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; sotto = smooth(.25, .5, N[:, 1]) * smooth(-2.6, -2.2, y - fi(b, z, 1)) * smooth(.9, .5, y - s.piano(z) + .6) * (x < fi(b, z, 0) - .35); sopra = smooth(-.25, -.5, N[:, 1]) * smooth(2.8, 2.4, y - fi(a, z, 1)) * (y > s.piano(z)) * (x < fi(a, z, 0) - .35); verso_ = N[:, 0] * np.sign(P[:, 0]); parete = (x < np.where(y < s.piano(z), fi(b, z, 0), fi(a, z, 0)) + .05) * smooth(.30, .05, verso_) * np.where(y < s.piano(z), (y > fi(b, z, 1) - 1.9) * ((N[:, 1] > .15) | (verso_ < -.1)), (y < fi(a, z, 1) + 1.9) * ((N[:, 1] < -.15) | (verso_ < -.1))) * (z < 34.6); d = np.maximum(np.maximum(sotto, sopra), parete) * smooth(14.0, 15.0, z)
            C = me(C, rgb(0x6a2f5e) * (.75 + .25 * np.sin(z * 5 + np.sin(x * 3)))[:, None], d)
            for c_, d_, f_, y_ in s.fori: q = P - c_; de = q @ d_; C = me(C, rgb(0x080406), smooth(.45, -.15, de) * smooth(-4.2, -3.6, de) * smooth(1.25, 1.0, np.hypot(q @ f_ / 1.30, (q @ y_ - .15) / 1.75)))  # dentro le narici è buio
            s.masse[n] = (P, N, F, C, G, k)
    grossa = staticmethod(lambda t: mix(3.9, 5.6, smooth(0, .26, t)) * (1 - smooth(.34, 1, t) * .88))
    def dorso(s):
        """Le squame del corpo: grandi, a mandorla, con la costola in mezzo, una sopra l'altra come tegole dalla testa alla coda. Nel gioco le fa la piastrella, stesa più larga."""
        if not s.A: return
        t0 = np.linspace(0, 1, 6000); Q = via(*s.SP)(t0); T = unit(np.gradient(Q, axis=0)); L = unit(V(-1, 0, 0) - T * -T[:, :1]); D = np.cross(T, L); run = np.r_[0, np.linalg.norm(np.diff(Q, axis=0), axis=1).cumsum()]; fine = run[-1]
        largo = math.radians(17.6); righe = []; p = np.interp(.028, t0, run)
        while p < fine * .985: righe.append(p); p += .235 * float(s.grossa(np.interp(p, run, t0)))
        p, a = np.array([(p, (j - 6 + .5 * (i % 2)) * largo) for i, p in enumerate(righe) for j in range(13 - i % 2)]).T; n = len(p); R = s.grossa(np.interp(p, run, t0)); caso_ = s.rng.uniform(-1, 1, (n, 3)); p = p + caso_[:, 0] * .025 * R; a = a + caso_[:, 1] * .025
        u, w = np.linspace(0, 1, 13), np.linspace(-1, 1, 11); U, W = np.meshgrid(u, w, indexing='ij'); mezza = np.where(U < .42, .80 + .24 * np.sin(np.clip(U / .42, 0, 1) * math.pi / 2), 1.04 * np.clip(1 - ((U - .42) / .58) ** 1.75, 0, 1) ** .85)  # la sagoma: tonda sotto la vicina, a punta verso la coda
        H = (.012 + .088 * U) * (1 - .55 * W ** 4) + .030 * np.maximum(0, 1 - np.abs(W) / .22) * np.sin(np.clip(U * 1.05, 0, 1) * math.pi) ** .6 - .010 * np.maximum(0, np.sin(W * 9 + U * 3)) * U; orlo = np.zeros_like(U); orlo[-1] = 1; orlo[:, 0] = orlo[:, -1] = 1; H = np.where(orlo > 0, H - .055, H)
        sp_ = p[:, None, None] + (U * .60 - .16)[None] * R[:, None, None]; an = a[:, None, None] + (W * mezza)[None] * largo * .56; k = np.clip(sp_, 0, fine); al = lambda X: np.stack([np.interp(k, run, X[:, j]) for j in range(3)], -1); ra = s.grossa(np.interp(k, run, t0)); O = al(D) * np.cos(an)[..., None] + al(L) * np.sin(an)[..., None]; O = unit(O); G = al(Q) + O * (ra * (1 + H[None] * (1 + .25 * caso_[:, 2])[:, None, None]))[..., None]
        N = unit(np.cross(np.gradient(G, axis=1), np.gradient(G, axis=2)) + 1e-12); N = np.where((N * O).sum(-1, keepdims=True) < 0, -N, N); h, l = U.shape; i = np.arange(h * l).reshape(h, l); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); g0 = G[0].reshape(-1, 3); F = F if (np.cross(g0[F[:, 2]] - g0[F[:, 0]], g0[F[:, 3]] - g0[F[:, 1]]) @ O[0, 6, 5]).sum() > 0 else F[:, ::-1]
        su_ = smooth(-.3, .9, np.cos(a)); c = me(rgb(0x23789a), rgb(0x0d3c58), su_) * (1 + .28 * caso_[:, 2:]); C = c[:, None, None] * (.30 + 1.05 * smooth(.10, .62, U) - .35 * W ** 4)[None, ..., None]; C = me(C, rgb(0x5fa9bb), np.broadcast_to((smooth(.80, .98, U) * .30 + .16 * np.maximum(0, 1 - np.abs(W) / .16) * smooth(.3, .6, U)), G.shape[:3]))
        s.masse.append((G.reshape(-1, 3), N.reshape(-1, 3), (F[None] + (np.arange(n) * h * l)[:, None, None]).reshape(-1, 4), C.reshape(-1, 3), np.broadcast_to(np.stack([W, U * 1.6], -1), (n, h, l, 2)).reshape(-1, 2) * UNITA, PLACCA))
    def onda(s, testa, indietro, alza, fase, vivo):
        """Il corpo in moto. `testa(r)`, `indietro(r)`, `alza(r)`: di lato, avanti e in alto, per un punto in ritardo di `r` (0 la testa, 1 la coda). `fase`: a che punto è l'onda che risale il corpo dall'acqua verso la testa. Il collo tiene la sua lunghezza: se si sporge si abbassa."""
        def moto(d, giu=0.):
            r = np.clip(np.asarray(d, float) / 130, 0, 1); coll = smooth(34, 0, d); on = smooth(6, 40, d) * (1 - .35 * r) * vivo; f = fase + np.asarray(d) * .105
            return testa(r) * mix(.30, 1., coll) + on * 2.7 * np.sin(f), alza(r) * mix(.5, 1., coll) + on * 1.5 * np.sin(f * 1.0 + 1.9) - giu * coll, indietro(r) * mix(.12, 1., coll)
        a = np.linspace(0, 32, 60); L = lambda g: np.linalg.norm(np.diff(np.stack([*(moto(a, g)[:1]), -a + moto(a, g)[1], np.interp(a, [0, 5, 13, 22, 32], [9, 5.6, 5.8, 8.6, 8]) + moto(a, g)[2]], 1), axis=0), axis=1).sum(); L0 = np.linalg.norm(np.diff(np.stack([a * 0, -a, np.interp(a, [0, 5, 13, 22, 32], [9, 5.6, 5.8, 8.6, 8])], 1), axis=0), axis=1).sum(); lo, hi = -8., 12.
        for _ in range(30): g = (lo + hi) / 2; lo, hi = (g, hi) if L(g) > L0 else (lo, g)
        s.moto = lambda d, g=(lo + hi) / 2: moto(d, g); return s
    NARICE = (1.48, 28.95, 34.75)
    def narici(s, m, or_, g_):
        """Due aperture oblique che guardano avanti e in fuori: il bordo gonfio in rilievo e il buco profondo."""
        s.fori = []
        for k in LATI:
            # l'ala: un arco carnoso che nasce dal dorso del muso, gira sopra e in fuori e muore sotto; il foro sta riparato lì sotto e risale verso l'interno
            c, d = V(*s.NARICE) * V(k, 1, 1), unit(V(k * .74, .12, .66)); y = unit(V(k * .46, .88, -.34) - d * (V(k * .46, .88, -.34) @ d)); f = np.cross(d, y) * -k; giro = lambda a, l, h: c + f * (np.cos(a) * l)[..., None] + y * (np.sin(a) * h)[..., None]
            s.fori.append((c, d, f, y))
            if k > 0: ta = np.linspace(.08, .92, 26); s.labbro = giro(math.pi * (.90 - 1.18 * ta), 1.42, 1.72) + d * (.64 * np.sin(ta * math.pi) - .45 * ta ** 3)[:, None]
            m.via(lambda t: giro(math.pi * (.90 - 1.18 * np.asarray(t)), 1.42, 1.72) + d * (.64 * np.sin(np.asarray(t) * math.pi))[..., None] - d * (.45 * np.asarray(t) ** 3)[..., None], lambda t: .12 + .46 * math.sin(min(1., .10 + t * .95) * math.pi) ** .9, lambda P: g_(P) * .55 + V(.030, .085, .105), .22, 40)
            for q_, ra_ in (([(2.75, 29.0, 33.9), (3.0, 30.2, 32.2), (3.0, 31.3, 29.8), (3.1, 32.1, 26.6)], .70), ([(2.95, 28.3, 33.6), (3.35, 29.2, 31.6), (3.5, 30.2, 29.0), (3.7, 30.9, 26.0)], .66), ([(2.7, 27.9, 33.7), (3.4, 28.3, 31.4), (3.8, 28.9, 28.6), (4.1, 29.6, 25.4)], .58), ([(1.0, 30.5, 34.0), (1.6, 31.1, 32.6), (2.1, 31.9, 30.2), (2.3, 32.8, 27.2)], .60)): m.via(via(*[(k * (a_ + .22), b_, c_) for a_, b_, c_ in q_]), lambda t, ra_=ra_: ra_ * (.35 + math.sin(min(1., t * .85 + .15) * math.pi)), lambda P: g_(P) * .85, .16, 24)
            for e in np.linspace(-1.22, .84, 12): q_ = (e + 1.22) / 2.06; m.via(via(c + y * e - f * (.42 - .44 * q_) + d * .95, c + y * (e * .80 + .28) - f * (.36 - .44 * q_) - d * .50, c + y * (e * .45 + .70) + f * .20 - d * 1.35), lambda t, q_=q_: (.34 + .60 * q_ ** 1.0) * (1 - .35 * t), lambda P, c=c, d=d: me(rgb(0x2c1a2c), rgb(0x0a0508), smooth(.75, -.25, (P - c) @ d)), .14, 6, True)
    def scaglie(s, g):
        """Le placche della faccia: grandi e appuntite su sopracciglia e zigomi, a rombo sulla fronte, piccole attorno agli occhi e sul muso. Nel gioco restano solo le grandi: le altre stanno nel rilievo."""
        s.pelle_ = list(s.masse); P = np.concatenate([m[0] for m in s.masse]); C = np.concatenate([m[3] for m in s.masse]); osso = rgb(0xd6cfb4); fissi = []
        def fila(L, verso, alto, punta):
            for k in LATI if L[0][0] else (1,):
                c = np.array([(k * x, y, z) for x, y, z, _ in L]); r = np.array([q[3] for q in L]); i = vicini(c, P); s.placche(c, r, V(k, 1, 1) * V(*verso), r * alto * .72, np.full(len(r), punta), C[i] * 1.28, osso, osso=.03, punte=.95, fonda=1.); fissi.extend((*P[a], b) for a, b in zip(i, r))
        fila([(4.4, 32.8, 22.4, .80), (5.4, 33.6, 20.4, 1.0), (6.3, 34.8, 17.8, 1.12), (6.9, 35.5, 15.2, 1.2), (7.0, 36.1, 12.6, 1.22), (6.9, 36.5, 10.0, 1.2)], (1.0, .18, -.9), .46, 2.3)  # l'arcata sopra l'occhio
        fila([(4.6, 30.0, 24.2, .58), (5.2, 29.5, 22.2, .70), (5.7, 29.0, 20., .82), (6.0, 28.6, 17.6, .94), (6.3, 28.3, 15., 1.04), (6.6, 28.0, 12.2, 1.1), (6.7, 27.8, 9.4, 1.15)], (1.0, -.02, -.9), .54, 2.3)  # lo zigomo, sotto l'occhio
        fila([(4.9, 28.0, 22.6, .52), (5.5, 27.3, 20.2, .64), (6.0, 26.6, 17.6, .76), (6.3, 26.0, 14.8, .86), (6.5, 25.4, 11.9, .94), (6.4, 24.8, 9.0, 1.)], (1.0, -.18, -.9), .50, 2.1)  # una seconda fila più sotto
        fila([(5.5, 22.8, 10.4, .92), (5.2, 21.6, 13.4, .84), (4.7, 20.2, 16.6, .76), (4.1, 18.8, 20., .68), (3.5, 17.5, 23.6, .60), (2.8, 16.5, 27.2, .52)], (.55, -.35, -1), .50, 1.3)  # lo spigolo della mandibola
        fila([(0, 40, z, r) for z, r in ((33., .46), (31.4, .54), (29.6, .62), (27.6, .74), (25.3, .88), (22.7, 1.04), (19.8, 1.18), (16.6, 1.3), (13.1, 1.4), (9.6, 1.4))], (0, 0, -1), .52, 1.1)  # la cresta in mezzo, dalla punta del muso alla nuca
        fila([(2.2, 40, 18.8, .9), (2.7, 40, 16., 1.1)], (.18, 0, -1), .34, .6)
        if not s.A: return
        occhio = V(4.0, 31.45, 20.4); x, y, z = P.T; de = np.linalg.norm(P - occhio, axis=1);  dn = np.linalg.norm(P - V(*s.NARICE), axis=1); sol = np.where((x > 1.8) & (z > 25), ruga(P), 9); lab = np.sqrt(((P[:, None] - s.labbro[None]) ** 2).sum(-1).min(1)); su_ = smooth(29, 33, y)
        su_ *= smooth(30, 22, z); giu = smooth(27, 24, y); mis = .66 + .29 * su_; mis = (mis + (.80 - mis) * giu) * (1 - .36 * smooth(23, 33, z)); mis = mis * .74; mis = np.minimum(mis, .26 + .20 * np.maximum(0, de - 1.5)); mis = np.minimum(mis, .30 + .25 * np.maximum(0, dn - 1.6))
        buona = (x >= .05) & (C.max(1) > .035) & (z > 5.5 - 6.5 * (y > 25.5)) & (C[:, 0] < C[:, 1] * .9) & (de > 1.72) & (dn > 1.62) & (lab > .72) & (sol > .34); i = np.where(buona)[0]; i = s.rng.permutation(i)[:42000]; i = i[np.argsort(-mis[i] * (1 + .25 * s.rng.uniform(size=len(i))), kind='stable')]; K = np.array(fissi); K = K[K[:, 0] > -.3]; presi = []; Kp = np.zeros((len(i) + len(K), 4)); Kp[:len(K)] = K; n = len(K); stretto = np.ones(len(Kp)); stretto[:n] = .62  # le scaglie piccole arrivano fin sotto le grandi
        for a in i:
            r = mis[a]
            if (((Kp[:n, :3] - P[a]) ** 2).sum(1) > ((Kp[:n, 3] * stretto[:n] + r) * .66) ** 2).all(): Kp[n] = (*P[a], r); n += 1; presi.append(a)
        a = np.array(presi); r = mis[a]; vic = np.sqrt((((P[a][:, None] - K[None, :, :3]) ** 2).sum(-1)).min(1)); qo = np.clip(.05 * smooth(2.2, .8, vic) + s.rng.uniform(-.05, .05, len(a)), 0, .1)
        for k in LATI: c = P[a] * V(k, 1, 1); s.placche(c, r, np.stack([0 * r + k * .30, .05 - 2.4 * smooth(10.5, 5.5, c[:, 2]), -1 + .75 * smooth(10.5, 5.5, c[:, 2])], 1), r * (.17 + .08 * s.rng.uniform(size=len(r))), .60 + .75 * smooth(32, 21, c[:, 2]) * s.rng.uniform(.7, 1, len(r)), C[a] * s.rng.uniform(1.0, 1.55, (len(r), 1)), osso, osso=qo, punte=.22)
    def sposta(s, P, q):
        x, y, z = P.T; sotto, sopra = x > 500, x < -500; x = x - 1000. * sotto + 1000. * sopra; capo = y > 1000; y = y - 2000. * capo; h = np.where(capo, 1., smooth(5, 25, y) * smooth(-2, 5, z + (y - 5) * .3)); a = .10 * (.5 - .5 * math.cos(q * 2)) * s.v + s.apre; w = np.where(sotto, 1, np.where(sopra, 0, smooth(.7, -.7, y - s.piano(z)))) * smooth(12.5, 17, z) * smooth(12, 14, y); x, y, z = s.raccolta(x, y, z); Y, Z, g = y - 25, z - 13, a * w; y1, z = 25 + Y * np.cos(g) - Z * np.sin(g), np.where(w > 0, 13 + Y * np.sin(g) + Z * np.cos(g), z); c = 1 - h; dx = dy = dz = 0.
        if s.moto:  # l'attacco muove tutto il corpo: `moto(d)` dice di quanto si sposta ogni punto della schiena, `d` è la strada dalla testa; la testa gira anche su di sé
            t_ = np.maximum(np.maximum(h, smooth(27, 31, y)), smooth(20, 27, y) * smooth(-16, -10, z)); collo = smooth(-3, 6, z + (y - 5) * .3); d = np.maximum(0, 26 - y) * collo * (1 - t_) + (30 + np.maximum(0, 6 - z) * 1.35) * (1 - collo) * (1 - t_); dx, dy, dz = s.moto(d)
            g, r_, b_ = s.giro; k = smooth(12, 0, d); cg, sg, cr, sr, cb, sb = np.cos(g * k), np.sin(g * k), np.cos(r_ * k), np.sin(r_ * k), np.cos(b_ * k), np.sin(b_ * k); X, Y, Z = x, y1 - 25, z - 9; Y, Z = Y * cb - Z * sb, Y * sb + Z * cb; X, Y = X * cr - Y * sr, X * sr + Y * cr; X, Z = X * cg + Z * sg, Z * cg - X * sg; x, y1, z = X, Y + 25, Z + 9
        return np.stack([x + dx + (math.sin(q) * 1.7 * h + np.sin(q - z * .12) * 1.1 * c * smooth(8, -2, z)) * s.v, y1 + dy + (math.sin(q * 2) * .5 * h + np.sin(q - z * .10) * .9 * c * smooth(4, -4, z)) * s.v, z + dz + s.collo * h + math.cos(q) * .8 * h * s.v], 1)
    def resto(s, q):
        s.lumi += [((26, 24, 34), 130, (1., .55, .22))]; A = s.A; gi, pr, ve, fi, ch = map(rgb, (0x1a6480, 0x0a2f42, 0x1d4f4a, 0x1b4f5c, 0x62a0a8)); sp = via(*s.SP); gr = s.grossa; lastre = lambda T: (T * 74) % 1
        def tinta(T, D): b = smooth(-.1, .9, D + .22 * np.sin(T * 37) + .12 * np.sin(T * 91)); c = me(gi, pr, b); c = me(c, ch, smooth(.07, .0, np.abs(D + .27)) * .55); L = lastre(T); return me(rgb(0x5e7463) * (.80 + .45 * L - .85 * smooth(.88, .97, L))[..., None], c, smooth(-.42, -.30, D))  # il ventre è più chiaro, liscio e a lastre: le squame stanno sul dorso
        t0 = np.linspace(0, 1, 1200); Q0 = sp(t0); T0 = unit(np.gradient(Q0, axis=0)); Dz = unit(np.cross(T0, V(-1, 0, 0) - T0 * -T0[:, :1])); stretta = np.clip(1 - 6.5 * np.maximum(0, -(np.gradient(T0, axis=0) / np.linalg.norm(np.gradient(Q0, axis=0), axis=1)[:, None] * Dz).sum(1)), .04, 1)  # nelle pieghe strette le placche si sollevano meno
        kv_ = np.maximum(1e-4, -(np.gradient(T0, axis=0) / np.linalg.norm(np.gradient(Q0, axis=0), axis=1)[:, None] * Dz).sum(1)); cap_ = np.clip(.58 / (kv_ * gr(t0) + 1e-4), .30, 1); cap_ = np.convolve(np.pad(cap_, 20, 'edge'), np.ones(41) / 41, 'valid'); stringe = lambda T, D: 1 - (1 - np.interp(T, t0, cap_)) * smooth(.2, -.7, D)
        s.arto(sp, lambda T, D: gr(T) * np.sqrt(np.clip((1 - T) / .035, .002, 1)) * stringe(T, D) * (1 - .07 * smooth(-.30, -.42, D) + (.035 * smooth(.09, .0, np.abs(D + .22)) if A else 0)), tinta, (-1, 0, 0), s.l(72, 9), s.l(1480, 84), IRIDE)
        # il ventre: grandi placche chiare d'osso, una sull'altra come tegole, con il bordo a V; sono un pezzo a sé, staccato dalle squame
        nP, D0 = 44, -.24; tv = np.linspace(.004, .985, 1500) if A else np.unique(np.r_[.004, np.concatenate([(i / nP, (i + .16) / nP, (i + .90) / nP) for i in range(1, nP - 1)])])
        lama = lambda T, D: (T * nP + (.75 * (np.clip(1 + D, 0, None) / (1 + D0)) ** 1.3 if A else 0)) % 1; dentro = lambda D: smooth(D0, D0 - .10, D)
        solco = lambda T, D: np.sin(np.arccos(np.clip(D, -1, 1)) * 31 + np.floor(T * nP) * 2.1 + np.sin(T * 190) * .7) * (.6 + .4 * np.sin(T * 420 + D * 9))  # le venature d'osso, lungo il corpo
        rv = lambda T, D: gr(T) * stringe(T, D) * (1.015 + dentro(D) * (.028 + .125 * np.interp(T, t0, stretta) * lama(T, D) * ((1 - smooth(.955, 1, lama(T, D))) if A else 1)) - (.022 * np.maximum(0, solco(T, D)) * dentro(D) if A else 0))
        def ventre(T, D):
            L = lama(T, D); g_ = np.arccos(np.clip(D, -1, 1)); st = .5 + .5 * np.sin(g_ * 46 + np.floor(T * nP) * 2.1 + np.sin(T * 260) * .8) * np.sin(g_ * 17 + T * 40); c = me(rgb(0x88877a), rgb(0xbdbbab), smooth(.05, .75, L) * .75 + .25 * st); c = me(c, rgb(0x55544a), np.maximum(0, solco(T, D)) * .80 if A else 0. * T); c = me(c, rgb(0x4c4a40), smooth(.86, .97, L) * .55); return me(rgb(0x2b2a1e), c, smooth(.0, .10, L) * (.55 + .45 * dentro(D))) if A else me(rgb(0xc8c6b6), rgb(0x98968a), smooth(.3, .9, L)) * (.28 + 1.25 * smooth(.02, .14, L))[..., None]
        if A:  # tegole vere: ognuna nasce sotto la vicina, si alza e finisce con un labbro spesso che le sta sopra
            U = np.r_[np.linspace(0, 1.20, 26), 1.235, 1.25, 1.24, 1.21, 1.0]; giu_ = np.r_[np.zeros(26), .012, .034, .056, .064, .066]; an = np.linspace(math.acos(D0), TAU - math.acos(D0), 57); Dv_ = np.cos(an); lato_ = unit(V(-1, 0, 0) - T0 * -T0[:, :1]); ax_ = lambda X, k_: np.stack([np.interp(k_, t0, X[:, j]) for j in range(3)], -1)
            for i in range(1, nP - 1):
                UU, DD = np.meshgrid(U, Dv_, indexing='ij'); AN = np.broadcast_to(an, UU.shape); br = .007 * np.sin(AN * 9 + i * 2.3) + .008 * np.sin(AN * 23 + i * 5.1); T_ = np.clip((i + UU * (1 + br * smooth(.6, 1.2, UU)) - .80 * (np.clip(1 + DD, 0, None) / (1 + D0)) ** 1.15) / nP, .001, .99); st_ = np.interp(T_, t0, stretta) ** 1.6; g_ = gr(T_) * stringe(T_, DD); de = dentro(DD); ve_ = np.maximum(0, np.sin(AN * 31 + i * 2.1 + np.sin(UU * 7 + i) * .7)) * (.6 + .4 * np.sin(UU * 9 + DD * 9))
                h = 1.012 + (.25 + .75 * de) * (.020 + st_ * (.160 * np.clip(UU, 0, 1.2) ** 1.15 - giu_[:, None] * 1.15)) - .020 * ve_ * de + .016 * np.exp(-((DD + 1) / .03) ** 2) * de; O_ = unit(ax_(Dz, T_) * DD[..., None] + ax_(lato_, T_) * np.sin(AN)[..., None]); P_ = ax_(Q0, T_) + O_ * (g_ * h)[..., None]; N_ = unit(np.cross(np.gradient(P_, axis=0), np.gradient(P_, axis=1)) + 1e-12); N_ = N_ * (1 if (N_[:20] * O_[:20]).sum() > 0 else -1)
                st2 = .5 + .5 * np.sin(AN * 46 + i * 2.1 + np.sin(UU * 6) * .8) * np.sin(AN * 17 + UU * 3); c = me(rgb(0x7d7b6c), rgb(0xc2bfae), smooth(.25, 1.05, UU) * .75 + .25 * st2) * (1 + .10 * math.sin(i * 4.7)); c = me(c, rgb(0x55544a), ve_ * .75); c = me(c, rgb(0x37352b), np.maximum(smooth(.42, .20, UU), (giu_ > .03)[:, None] * .35)); c = me(c, rgb(0x6d6a5a), smooth(1.10, 1.22, UU) * .55); s.griglia(P_, c, OSSA, N=N_, dritto=True, grana=np.stack([AN * g_.mean(), UU * 2.4 + i], -1) * UNITA)
        else: s.arto(sp, rv, ventre, (-1, 0, 0), 4, 0, OSSA, punta=False, t=tv, arco=(math.acos(D0), TAU - math.acos(D0)))
        t0 = np.linspace(0, 1, 1200); Q0 = sp(t0); T0 = unit(np.gradient(Q0, axis=0)); D0 = unit(np.cross(T0, V(-1, 0, 0) - T0 * -T0[:, :1])); dor = lambda k: np.stack([np.interp(k, t0, D0[:, j]) for j in range(3)], -1)
        run0 = np.r_[0, np.linalg.norm(np.diff(Q0, axis=0), axis=1).cumsum()]; dentro_ = (np.gradient(T0, axis=0) / np.gradient(run0)[:, None] * D0).sum(1); dentro_ = np.convolve(np.pad(dentro_, 50, 'edge'), np.ones(101) / 101, 'valid')  # dove la schiena si piega all'indietro le stecche si incrocerebbero: lì la pinna è più bassa
        Qv = Q0[::8]; gv = gr(t0[::8]); rv0 = run0[::8]; Dv = unit(D0[::8] + .42 * T0[::8]); hv = np.full(len(Qv), 12.)
        for j in range(len(Qv)):  # l'altezza a cui la stecca incontra un'altra ansa o la metà strada verso la sua pinna
            for h_ in np.arange(1, 12, .5):
                if ((np.linalg.norm(Qv[j] + Dv[j] * (gv[j] + h_) - Qv, axis=1) - gv < h_ * .55 + .3) & (np.abs(rv0 - rv0[j]) > 3.2 * gv[j] + h_)).any(): hv[j] = h_ - .5; break
        hv = np.array([hv[max(0, j - 4):j + 5].min() for j in range(len(hv))]); hv = np.convolve(np.pad(hv, 4, 'edge'), np.ones(9) / 9, 'valid')
        rag = 34; kk = lambda t: .015 + .965 * t; alta = lambda t: np.minimum.reduce([mix(10.5, 5.2, smooth(.1, .9, t)), (.50 / np.maximum(1e-3, np.interp(kk(t), t0, dentro_)) - gr(kk(t)) * .6).clip(.9), np.interp(kk(t), t0[::8], hv)]) * smooth(.0, .15, t) * smooth(1, .97, t) + .25; cu_ = V(.012, .075, .105); pel = lambda T, O: me(rgb(0x4aa6c6), rgb(0xcdf1ff), smooth(.0, .6, O)); os_ = lambda T, D: me(rgb(0x0d3947), rgb(0x2f6f80), T)
        s.vela(lambda t: sp(kk(t)) + dor(kk(t)) * (gr(kk(t)) * .92)[:, None], lambda t: sp(kk(t)) + (dor(kk(t)) - .42 * unit(sp(kk(t) - .004) - sp(kk(t) + .004)) * -1) * alta(t)[:, None] + dor(kk(t)) * gr(kk(t))[:, None], .5, pel, os_, 272, rag, .74, cu_)  # una sola pinna, dalla nuca alla coda: membrana tesa fra i raggi
        for k in LATI:  # il ventaglio in fondo alla coda
            co = lambda t: sp(.985 - t * .05); s.vela(co, via((k * 1.5, 21, -96), (k * 6, 20.5, -94.5), (k * 8.5, 15, -92), (k * 5.5, 9, -91)), .4, pel, os_, 40, 6, .5)
            s.occhio((k * 4.0, 31.45, 20.4), 1.36, (k * .80, .02, 1.30), 0xb9cbd2, 0x74888f, .85, .35)
            # le corna: due grandi che partono dietro le ciglia, larghe alla base, vanno indietro e in fuori e girano in su; due piccole più in alto. Anelli d'osso infilati uno nell'altro, che si perdono verso la punta
            for L, r, nA in (([(5.2, 35.5, 8.6), (7.0, 38.9, 4.6), (9.4, 41.9, -.6), (11.2, 45.4, -5.0), (11.5, 50.0, -7.8)], 2.35, 9), ([(2.5, 35.8, 11.8), (3.0, 38.0, 9.2), (3.7, 39.7, 5.8), (4.0, 43.0, 3.2)], 1.15, 6)):
                an_ = lambda T, D, nA=nA: ((T * nA + .06 * np.sin(T * nA * 2.2) - (1.50 * np.arcsin(np.clip(np.abs(D), 0, 1)) / 1.571 if A else 0 * D)) % 1); vivi = lambda T: smooth(.97, .70, T); corno = via(*[(k * x, y + 2000, z) for x, y, z in L]); gi_ = lambda D: np.arccos(np.clip(D, -1, 1)); cad = lambda L_: L_ * (1 - smooth(.90, 1, L_))  # piastre infilate una nell'altra, col bordo a V davanti e dietro, come quelle del ventre
                s.arto(corno, lambda T, D, r=r, an_=an_: r * (1 - T) ** .72 * (1 + ((.24 * cad(an_(T, D)) * vivi(T) + .045 * np.exp(-(np.abs(D) / .16) ** 2) + .014 * np.sin(gi_(D) * 23 + T * 30)) if A else .20 * an_(T, D) * vivi(T))) + .04, lambda T, D, an_=an_: me(me(rgb(0x38362c), rgb(0xaca892), smooth(.05, .85, an_(T, D)) * vivi(T) + .60 * (1 - vivi(T))) * ((1 - .78 * smooth(.80, .95, an_(T, D)) * vivi(T) - .20 * smooth(.16, .0, an_(T, D)) * vivi(T))[..., None] if A else 1) * (1 + .20 * np.sin(gi_(D) * 17 + np.sin(T * 60)))[..., None], rgb(0x4a463a), smooth(.80, 1, T) * .8), (0, .42, 1), s.l(128, 5), 0, OSSA, punta=False, t=np.linspace(0, 1, 900) if A else np.unique(np.r_[0, np.concatenate([(i / 6 + .02, i / 6 + .155) for i in range(6)]), 1.]))
            w = math.sin(q * 2 + k) * .45 * s.v; ba = via((k * 4.6, 2033, 8), (k * 6.0, 2028.5, 7.6), (k * 5.4, 2023.5, 8.4), (k * 3.6, 2019.5, 8.6)); fu = via((k * (10.5 + w), 2035.0, -4.5), (k * (16.5 + w), 2030, -4.5), (k * (15.5 + w), 2021.5, -2.5), (k * 9, 2015, 2))  # y + 2000: attaccato alla testa, si muove con lei tutto intero
            s.vela(ba, lambda t: ba(t) + (fu(t) - ba(t)) * 1.04, .45, pel, os_, 84, 7, .50, cu_, 40 + k)
            # la lamina tesa all'angolo della bocca
            fu_ = mix(-.7, .05, float(smooth(-.2, .1, s.apre))); a_, b_ = via(*[(k * (x + fu_), y - .1, z) for x, y, z in s.SU]), via(*[(k * (x + fu_ + .30 * float(smooth(0, .3, s.apre))), y - .1, z) for x, y, z in s.GIU]); s.pinna(lambda t: a_(t * .40), lambda t: b_(t * .40), .85, lambda T, O: me(rgb(0x8a4a7c), rgb(0x5a2852), .10 + .50 * (.5 + .5 * np.cos(T * math.pi * 11 + 1.2 * np.sin(O * 3))) + .20 * smooth(.5, 1, 1 - T)), 26, 0, onda=.05, kind=GENGIVA, cava=.46, tondo=.45, rientra=.08 * float(smooth(-.1, .3, s.apre)))  # viola come la lingua, un foglio solo che finisce dove cominciano i denti
            if s.ZANNE:
                for L, verso, sh, fila_ in ((s.SU, -1, -1000, ((.40, .85), (.46, 1.05), (.52, .9), (.58, 1.2), (.64, 1.), (.70, 1.2), (.785, 2.45), (.87, 1.05), (.935, .85))), (s.GIU, 1, 1000, ((.40, .8), (.46, .95), (.525, .85), (.59, 1.1), (.655, .95), (.71, 1.10), (.87, 1.75), (.945, .9)))):
                    fi_ = via(*[(k * x, y, z) for x, y, z in L]); gz = np.array([q[0] for q in fila_]); gg = np.array([q[1] for q in fila_])
                    s.arto(lambda T: fi_(.36 + .64 * T) + V(sh - k * .22, verso * .22, 0) - V(k * 1.35, -.10, 0) * (np.exp(-((.36 + .64 * T - .79) / .085) ** 2) * (verso > 0))[..., None] - np.stack([0 * T, 0 * T, .75 * smooth(.7, 1, T)], -1), lambda T, D: .46 + .20 * np.max(np.exp(-((.36 + .64 * T)[..., None] - gz) ** 2 / .0003) * np.minimum(gg, 1.8), -1), lambda T, D: me(rgb(0x7a3f6e), rgb(0xa2628e), .5 + .5 * np.sin(T * 60)), (0, 1, 0), s.l(18, 4), s.l(150, 12), GENGIVA)  # la gengiva: gonfia attorno a ogni radice
                    for i, (t, g_) in enumerate(fila_):  # la zanna di sopra esce di lato: a bocca chiusa passa fuori dal labbro di sotto
                        p = fi_(t); zanna = g_ > 1.6; lu = 1.85 * g_ * (1 if zanna else .95 + .10 * caso(i, 3, k)); fu_ = .46 if zanna and verso < 0 else -.38 - .42 * math.exp(-((t - .72) / .05) ** 2) * (verso > 0); s.dente(p + V(sh + k * fu_, -verso * .3, -.9 * float(smooth(.80, 1, t))), p + V(k * .10, verso, -.16) * lu + V(sh + k * (fu_ + (-.45 if zanna and verso < 0 else .10 * caso(i, k, 3))), verso * .4, -.9 * float(smooth(.80, 1, t)) - .30 + .25 * caso(i, 5, 9)), .48 * g_ ** .55 * (.84 if zanna else 1), (k * (.20 if zanna and verso < 0 else 0), 0, (.62 if zanna else .42) * g_ ** .5), i * 3.1)
                        if zanna and verso < 0 and A:  # il labbro stringe la radice: un orlo di gengiva basso, non un anello
                            q0 = p + V(sh + k * fu_, .3, 0); rz = .48 * g_ ** .55 * .84; s.arto(via(q0 + V(-k * .30, .50, -.12), q0 + V(-k * .04, .10, 0), q0 + V(k * .03, -.32, .06)), lambda T, D, rz=rz: rz * (1.05 + .20 * smooth(0, .4, T) - .22 * smooth(.55, 1, T) ** 2), lambda T, D: me(rgb(0x16566e), rgb(0x633a66), smooth(.45, .95, T)), (0, 0, 1), 40, 24, GENGIVA, punta=False)
            else:
                for L, n, verso, sh in ((s.SU, 19, -1, -1000), (s.GIU, 17, 1, 1000)):  # denti tutti aguzzi, della stessa altezza, fino in fondo alla bocca
                    fi_ = via(*[(k * x, y, z) for x, y, z in L])
                    for i in range(n): p = fi_(mix(.16, .955, i / (n - 1))); lu = 2.7 * (.93 + .14 * caso(i, n, k)) * (1 - .30 * smooth(3, 0, i)); d = V(k * .10, verso, -.16); s.dente(p + V(sh - k * .3, -verso * .8, 0), p + d * lu + V(sh - k * (.3 + .25 * caso(i, k, 3)), verso * .5, -.35 + .3 * caso(i, n, 9)), .46 * (.9 + .2 * caso(n, i, k + 5)), (0, 0, .42), i * 3.1)
            for i in range(1, 5): p = via(*[(k * x, y, z) for x, y, z in [(5.4, 25.6, 9), (5.0, 21.4, 14.4), (4.0, 18.1, 21.5), (2.5, 15.7, 30)]])(i / 5); p, n_ = s.cerca(p + V(k * .8, -1.2, 0)); s.spina(p - n_ * 1.7 + V(1000 * (i > 1) - k * (.8 if i > 1 else 1.9), .9, 1.2 if i > 1 else -.2), p + V(1000 * (i > 1) + k * 1.3, -1.6 + i * .1, -3.2 + i * .28), .85 - i * .08, pr, rgb(0xc4bfa2))
            for i in range(2, 4): p, n = s.cerca((k * (5.4 - i * .5), 36, 10.5 + i * 3.4)); s.spina(p - V(k * .5, 2.0 - i * .30, -2.2) * 1.0 - n * .9, p + V(k * .5, 2.0 - i * .30, -2.2), .75 - i * .1, pr, rgb(0xc4bfa2))
        for i in range(4): p, _ = s.cerca((0, 38, 10 + i * 3.4)); s.spina(p - V(0, 1.6, -.8), p + V(0, 2.1 - i * .2, -2.0), .7 - i * .06, pr, rgb(0xc4bfa2))
        w = math.sin(q * 2) * .35 * s.v; r = float(smooth(-.22, -.02, s.apre)); 
        # la lingua: larga e carnosa in fondo, col solco in mezzo; si inarca, scende e finisce a punta rivolta in su. x + 1000: segue la mandibola
        lx = 1000 + w * .5; li = via((lx, mix(22.0, 23.2, r), 14.2), (lx, mix(22.2, 25.6, r), mix(18, 19.5, r)), (lx + w * .3, mix(20.8, 25.4, r), mix(22, 25.5, r)), (lx + w * .7, mix(19.8, 23.6, r), mix(26, 30.5, r)), (lx + w * 1.2, mix(19.0, 23.0, r), mix(29, 34.2, r)), (lx + w * 1.6, mix(18.8, 24.6, r), mix(31, 37.2, r)))
        lar = lambda T: (2.55 + .40 * np.sin(np.clip(T / .45, 0, 1) * math.pi)) * (1 - .48 * smooth(.25, .66, T) + .10 * np.exp(-((T - .80) / .12) ** 2)) * np.sqrt(np.clip(1 - np.clip((T - .56) / .225, 0, 1) ** 2, 0, 1)) + .02; spe = lambda T: (1.0 - .40 * smooth(.2, .8, T)) * np.clip((.79 - T) / .16, 0, 1) ** .6 + .02
        def bordo(T, D):
            la_, sp_ = lar(T), spe(T); se = np.sqrt(np.clip(1 - D * D, 0, 1)); R_ = 1 / np.sqrt((D / sp_) ** 2 + (se / la_) ** 2)
            if not A: return R_ * (1 - .5 * smooth(.40, 1, D) * smooth(1, .95, T))
            lo, hi = 0 * R_, R_ * 1.25  # la conca: larga e tonda, coi bordi carnosi rialzati
            for _ in range(26): m_ = (lo + hi) / 2; u = m_ * se / la_; alto = sp_ * (1.12 * np.sqrt(np.clip(1 - u * u, 0, 1)) - .80 * np.exp(-(u / .44) ** 2)); ol = m_ * D > alto; lo, hi = np.where(ol, lo, m_), np.where(ol, m_, hi)
            su = smooth(.02, .25, D); return (R_ * (1 - su) + lo * su) * (1 + (.012 * np.sin(T * 118 + 2.2 * np.sin(D * 5) + 1.3 * np.sin(T * 31)) + .006 * np.sin(T * 260 + D * 9)) * smooth(.05, .5, D) * smooth(.85, .6, T))
        s.arto(li, bordo, lambda T, D: me(me(rgb(0x4a1d44), rgb(0x84467a), smooth(-.6, .7, D)), rgb(0xa2628e), smooth(.55, 1, T) * .6) * (1 - .34 * smooth(.45, 1, D) * smooth(1, .8, T))[..., None], (1, 0, 0), s.l(72, 6), s.l(150, 9), GENGIVA, punta=False, vere=A, t=np.linspace(0, .785, s.l(140, 9)))
        for k in LATI:  # le due punte: nascono dentro la lingua, si aprono e si arricciano in su
            fo = lambda T, k=k: li(.50 + .52 * T) + np.stack([k * (.60 + .06 * T + 1.55 * T ** 3), -.16 * smooth(.45, .1, T) + .75 * T ** 2.4 * r, 0 * T], -1); s.arto(fo, lambda T, D: (.76 * smooth(-.6, .3, T) * (1 - T ** 1.3) ** .75 + .03) * (1 - .22 * np.abs(D)), lambda T, D: me(me(rgb(0x5c2856), rgb(0x8c4c80), smooth(-.6, .7, D)), rgb(0xa8668f), smooth(.2, 1, T) * .7), (1, 0, 0), s.l(40, 5), s.l(90, 6), GENGIVA)
MOSTRI = dict(granchio=Granchio, squalo=Squalo, polpo=Polpo, medusa=Medusa, pescatrice=Pescatrice, serpente=Serpente, kraken=Kraken)
