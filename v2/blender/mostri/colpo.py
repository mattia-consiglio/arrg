"""I colpi dei mostri da soli, nelle loro coordinate: il bersaglio è davanti (+z) e il gioco gira e avvicina il mostro come serve.

blender -b --python colpo.py -- cartella [mostro ...]
I tempi sono quelli del gioco. I momenti non sono a passo fisso: più fitti dove il colpo cade. Il primo e l'ultimo sono la guardia: il mostro è accanto alla nave e non la tocca. `colpi` dice quando e dove arriva ogni colpo."""
import sys, os, math; Q = os.path.dirname(os.path.abspath(__file__)); sys.argv.append('leggero'); sys.path[:0] = [os.path.join(Q, '..', 'comune'), Q]
import numpy as np, mostri, leggera
from forme import *
from mostri import via, UNITA, unit, smooth, caso, LATI, SOLIDI
from attacco import Posto, strada, unisci, braccio_, fuori_nave, TRATTI
TT = np.linspace(0, 1, TRATTI + 1); PONTE = 1.5  # l'altezza della murata di una nave media
def su(a, b, t): return float(smooth(a, b, t))
def sbalzo(t, *punti): return float(np.interp(t, *zip(*punti)))
def morbido(t, *punti):
    """Una curva liscia per i punti dati, che parte e arriva ferma e non li supera."""
    T, Y = np.array(punti, float).T; t = np.clip(np.asarray(t, float), T[0], T[-1]); h = np.diff(T); s = np.diff(Y) / h; m = np.r_[0, np.where(s[1:] * s[:-1] > 0, 2 * s[1:] * s[:-1] / (s[1:] + s[:-1] + 1e-9), 0), 0]; i = np.clip(np.searchsorted(T, t, 'right') - 1, 0, len(h) - 1); u = (t - T[i]) / h[i]
    return Y[i] * (1 + 2 * u) * (1 - u) ** 2 + m[i] * h[i] * u * (1 - u) ** 2 + Y[i + 1] * u * u * (3 - 2 * u) + m[i + 1] * h[i] * u * u * (u - 1)
def nave_a(D): return lambda P: np.minimum(np.minimum(P[:, 2] - D, D + 3.7 - P[:, 2]), np.minimum(PONTE - P[:, 1], P[:, 1] + 1.))
def catena(m, posto, riposo, lungo, raggio, alzata, giu, k1, k2, solido):
    """Un braccio di lunghezza fissa: dal riposo si alza (k1) e poi cade (k2), prima la base e per ultima la punta. Rende la via nelle misure del modello."""
    u = UNITA * m.SCALA; f0 = riposo(TT) * u; f0 = posto.fuori(f0); base = f0[0]; d = np.diff(f0, axis=0); d = unit(d); lato = V(0, 1, 0) + 0 * f0; ri = (d, lato)
    a, g = (strada(base, alzata, lungo, raggio), strada(base, giu, lungo, raggio)) if k1 > 0 or k2 > 0 else (0, 0); w = lambda k: smooth(0, 1, k * 1.7 - TT * .7); posa = unisci(unisci(ri, a, w(k1)), g, w(k2)) if k1 > 0 or k2 > 0 else ri; P, N = braccio_(base, posa, lungo)
    if solido: P = fuori_nave(P, raggio(TT), Posto(), lungo, 160, solido)
    P = posto.dentro(P) / u; N = posto.dentro(N, True)
    return lambda t: np.stack([np.interp(t, TT, P[:, i]) for i in range(3)], 1), lambda t: np.stack([np.interp(t, TT, N[:, i]) for i in range(3)], 1)
def corpo_di(m, chi, posto):
    u = UNITA * m.SCALA
    def f(P): W = posto.dentro(P) / u; return np.max([(1 - np.linalg.norm((W - V(*c)) / V(*g), axis=1)) * min(g) * u for c, g in SOLIDI[chi]], 0)
    return f
def schiaffi(chi, cls, D, elenco, da):
    """Polpo e kraken: ogni braccio dell'elenco (numero, quando, dove di lato, sull'acqua) si alza e si abbatte."""
    def scena(t, q):
        m = cls(False); alza = m.ALZA; m.ALZA = 0.; u = UNITA * m.SCALA; dati = m.BRACCIA if chi == 'polpo' else [((128, 4.6) if i in (1, 8) else (100 + i % 4 * 6, 5.0)) for i in range(10)]; T = [e[1] for e in elenco if not e[3]]
        cala = max(math.exp(-((t - c) / .16) ** 2) for c in T); carica = max(su(c - 1.0, c - .4, t) * (1 - su(c - .3, c - .05, t)) for c in T); vivo = su(0, .7, t) * (1 - su(T[-1] + .55, T[-1] + 1.1, t)); posto = Posto(0, alza + vivo * (1.1 if chi == 'polpo' else 3.4) + .35 * carica - .3 * cala, -.5 * carica + .7 * cala, 0, 0, -.07 * carica + .10 * cala); nave = nave_a(D); corpo = corpo_di(m, chi, posto); solido = lambda P: np.maximum(corpo(P), nave(P))
        for i, c, x, acqua in elenco + [(i, 99., 3., False) for i in range(len(dati)) if i not in [e[0] for e in elenco]]:
            k1 = su(c - 1.15, c - .5, t) * (1 - su(c + .42, c + 1.02, t)); k2 = 0. if t > c + 1.02 else np.clip((t - c + .30) / .30, 0, 1) ** 1.5 * (1 - su(c + .40, c + 1.0, t) * .0); lu, gr = dati[i]; ang = m.ANG[i] if chi == 'polpo' else (i + .5) / 10 * math.tau; e = 1 if i % 2 else -1; e *= -1 if chi == 'polpo' and i in (3, 4) else 1
            P0, L0 = mostri.braccio(ang, da, lu, gr, e, i * 2.4, q, 1, solidi=SOLIDI[chi], leva=m.LEVA[i] if isinstance(m.LEVA, tuple) else m.LEVA); rip = via(*P0); L = lu * u; rag = lambda T, gr=gr: (gr * (1 - np.asarray(T)) ** .8 + .35) * u; b = posto.fuori(V(math.sin(ang) * da, -.5, math.cos(ang) * da) * u); h = L * .56; s_ = math.copysign(1, x)
            alz = [tuple(b + V(s_ * .8, h * .35, 1.0)), tuple(b + V(s_ * 1.6, h * .80, 1.3)), tuple(b + V(s_ * 2.2, h * 1.12, .3)), tuple(b + V(s_ * 2.6, h * 1.30, -2.2)), tuple(b + V(s_ * 2.9, h * 1.28, -5.))]
            y = .15 if acqua else PONTE + .05; giu = [tuple((b + V(x, 0, D)) / 2 * V(1, 0, 1) + V(0, y + 1.5, 0)), ((x, y, D + .1), (0, 1, -.25)), ((x, y, D + 1.9), (0, 1, 0)), ((x, y, D + 3.7), (0, 1, .25)), (x * 1.1, .5 if not acqua else .1, D + 6.2), (x * 1.2, .1, D + 11)]
            if acqua: giu = [tuple((b + V(x, 0, D * .6)) / 2 * V(1, 0, 1) + V(0, 1.6, 0)), ((x * .8, y, D * .55), (0, 1, 0)), ((x, y, D * .85), (0, 1, 0)), ((x * 1.35, y, D * .92), (0, 1, 0)), ((x * 2.2, y, D * .9), (0, 1, 0)), ((x * 3.6, y, D * .9), (0, 1, 0))]
            f, n = catena(m, posto, rip, L, rag, alz, giu, k1, k2, solido); ritorno = su(c + .40, c + 1.02, t)
            if ritorno > 0:  # dal colpo torna al riposo passando dall'aria
                f, n = catena(m, posto, rip, L, rag, alz, giu, 1 - ritorno, max(0., 1 - ritorno * 2.2), solido)
            if t < c - 1.15 or t >= c + 1.02: k1 = 0.; f, n = catena(m, posto, rip, L, rag, alz, giu, 0., 0., solido)  # in guardia: scavalca la nave
            def pezzo(tt, f=f, n=n, L0=L0, k=max(k1, 1e-3)):
                X = f(tt); G = unit(np.gradient(X, axis=0)); la = np.stack([np.interp(tt * (len(L0) - 1), np.arange(len(L0)), L0[:, j]) for j in range(3)], 1); D_ = n(tt); D_ = unit(D_ - G * (D_ * G).sum(1, keepdims=True) + 1e-9); la2 = np.cross(D_, G); w = min(1., k * 2.5); la = unit(la * (1 - w) + la2 * w + 1e-9); return X, unit(la - G * (la * G).sum(1, keepdims=True))
            m.vie[i] = pezzo
        return m, posto
    return scena, [dict(t=c, posto=[x, .15 if a else PONTE, round(D * .85 if a else D + 1.9, 2)], acqua=a) for _, c, x, a in elenco]
def granchio():
    """In guardia tiene le chele raccolte e alte; carica, e abbranca la murata da sopra: un dito dentro e uno fuori."""
    H = .95
    def scena(t, q):
        m = mostri.Granchio(False); alza = m.ALZA; m.ALZA = 0.; carica = su(0, .55, t) * (1 - su(.62, .76, t)); colpo = np.clip((t - .63) / (H - .63), 0, 1) ** 1.6 * (1 - su(1.8, 2.5, t)); tira = su(1.05, 1.7, t) * (1 - su(1.8, 2.5, t)); m.scarto = V(0, 1.6 * carica - .6 * tira, -3 * carica + 6 * colpo - 1.2 * tira)
        def arto(J, k, ca, co):
            J = [V(*p) for p in J]; d = [J[i + 1] - J[i] for i in range(3)]; lu = [np.linalg.norm(x) for x in d]; g = [(k * .85, .50, -.1), (k * .30, .9, -.1), (0, .75, .65)]; w = [(k * .75, .62, -.25), (k * .35, .9, -.35), (0, .9, .3)]; c = [(k * .20, .75, .63), (0, .85, .5), (0, .6, .8)]; P = [J[0]]
            for a, b, e, l in zip(g, w, c, lu): P.append(P[-1] + unit(unit(V(*a)) * max(0., 1 - ca - co) + unit(V(*b)) * ca + unit(V(*e)) * co + 1e-6) * l)
            return P
        apri = sbalzo(t, (0, .06), (.62, .46), (.84, .52), (H, .20), (H + .1, .07), (1.8, .07), (2.05, .34), (2.65, .06))
        m.arti = {1: lambda J: (arto(J, 1, carica, colpo), -.34 + .20 * colpo, mix(.72, .95, carica) * (1 - colpo) - .78 * colpo + .06 * tira, apri), -1: lambda J: (arto(J, -1, .6 * colpo, 0), .34, .85 + .15 * colpo, .10 + .25 * carica)}; return m, Posto(*(m.scarto * UNITA * m.SCALA + V(0, alza, 0)), 0, 0, -.05 * carica + .03 * colpo)
    return scena, [dict(t=H, posto='chela')]
def squalo():
    def scena(t, q):
        m = mostri.Squalo(False); alza = m.ALZA; m.ALZA = 0.; k = [(0, 0), (.14, -.7), (.30, 1.5), (.42, .5), (.70, -1.7), (1.1, -.9), (1.4, 0)]; m.muso = sbalzo(t, (0, 0), (.14, .10), (.30, -.22), (.45, .16), (.75, .22), (1.4, 0)); scossa = math.exp(-max(0, t - .3) * 3.2) * (t > .3) * (1 - su(1.0, 1.4, t)); return m, Posto(.25 * scossa * math.sin((t - .3) * 17), alza + .25 * scossa * math.sin((t - .3) * 9), sbalzo(t, *k), .16 * scossa * math.sin((t - .3) * 17), .10 * scossa * math.sin((t - .3) * 13), 0)
    return scena, [dict(t=.30, posto='muso')]
def medusa():
    D = 7.8; quali = [(0, 1.5, 1.2), (6, 1.74, -1.2), (1, 1.98, 3.2), (5, 2.22, -3.2)]
    def scena(t, q):
        m = mostri.Medusa(False); alza = m.ALZA; m.ALZA = 0.; u = UNITA * m.SCALA; m.polso = .13 * su(.3, 1.2, t) * (1 - su(1.3, 1.5, t)) - sum(.10 * math.exp(-((t - c) / .07) ** 2) for _, c, _ in quali); carica = su(.1, 1.15, t) * (1 - su(1.25, 1.5, t)); colpo = su(1.3, 1.5, t) * (1 - su(2.4, 3.05, t)); posto = Posto(0, alza + .4 * carica, -.5 * carica + .5 * colpo, 0, 0, -.10 * carica + .12 * colpo); solido = nave_a(D)
        altri = [(100 + i, 99., 0.) for i in (2, 3, 4)] + [(200 + i, 99., 0.) for i in range(8)] + [(300 + i, 99., 0.) for i in range(18)]
        for i, c, x in [(100 + i, c, x) for i, c, x in quali] + altri:
            k1 = su(c - 1.2, c - .35, t) * (1 - su(2.42, 3.08, t)); k2 = np.clip((t - c + .24) / .24, 0, 1) ** 1.4; ri = su(2.38, 3.08, t); k1, k2 = (1 - ri, max(0., 1 - ri * 2)) if ri > 0 else (k1, k2)
            if i > 99 and c == 99.: k1 = k2 = 0.
            def avvolgi(f, k1=k1, k2=k2, x=x):
                s = np.linspace(0, 1, 400); F = f(s); a = np.r_[0, np.linalg.norm(np.diff(F, axis=0), axis=1).cumsum()]; L = a[-1] * u; rip = lambda t: np.stack([np.interp(np.asarray(t) * a[-1], a, F[:, j]) for j in range(3)], 1); rag = lambda T: ((1 - np.asarray(T)) ** .7 * 1.05 + .16) * u; b = posto.fuori(rip(np.array([0., 1.]))[0] * u); o = unit(b * V(1, 0, 1) + V(0, 0, .5))
                alz = [tuple(b + o * 1.7 + V(0, -.7, 0)), tuple(b + o * 3.6 + V(0, .8, 0)), tuple(b + o * 4.0 + V(0, 3.4, 0)), tuple(b + o * 2.9 + V(0, 5.8, 0))]; giu = [tuple(b + o * 1.7 + V(0, -.6, 0)), tuple((b + V(x, 0, D)) / 2 * V(1, 0, 1) + o * .8 + V(0, 1.0, 0)), ((x, 1.0, D), (0, .1, -1)), ((x, PONTE, D + .1), (0, 1, -.6)), ((x, PONTE, D + 1.2), (0, 1, 0)), ((x, PONTE, D + 3.), (0, 1, 0))]
                g, _ = catena(m, posto, rip, L, rag, alz, giu, k1, k2, solido); return g
            m.vie[i] = avvolgi
        return m, posto
    return scena, [dict(t=c, posto=[x, 1.0, D]) for _, c, x in quali]
def serpente():
    def scena(t, q):
        m = mostri.Serpente(False); alza = m.ALZA; m.ALZA = 0.; ca = max(su(c - .75, c - .2, t) * (1 - su(c - .17, c - .02, t)) for c in (1.15, 2.1)); co = max(su(c - .16, c, t) * (1 - su(c + .1, c + .5, t)) for c in (1.15, 2.1)); m.apre = .12 * ca + .42 * co; vivo = su(0, .45, t) * (1 - su(2.25, 2.7, t))
        # si carica di lato e all'indietro, scatta attraversando la mira, e le anse arrivano dopo
        lato = lambda t: morbido(t, (0, 0), (.45, 2.6), (.92, 5.0), (1.15, -.6), (1.32, -2.6), (1.60, -4.2), (1.92, -5.0), (2.10, .6), (2.28, 2.2), (2.7, 0)); avanti = lambda t: morbido(t, (0, 0), (.45, -1.6), (.95, -5.2), (1.15, 5.0), (1.30, 4.2), (1.62, -1.5), (1.93, -4.8), (2.10, 5.0), (2.28, 3.6), (2.7, 0)); alto = lambda t: morbido(t, (0, 0), (.45, .6), (.95, 2.0), (1.15, -1.0), (1.32, -1.4), (1.62, .6), (1.93, 1.8), (2.10, -1.0), (2.28, -1.0), (2.7, 0))
        rit = lambda f: lambda r: f(np.clip(t - np.asarray(r) * .30, 0, 2.7)) * np.where(np.asarray(r) > 0, vivo + (1 - vivo) * (1 - smooth(0, .3, r)), 1); m.onda(rit(lato), rit(avanti), rit(alto), 6.4 * t, vivo); v = (lato(t + .02) - lato(t - .02)) / .04; m.giro = (float(-.045 * lato(t)), float(np.clip(-.016 * v, -.30, .30) * vivo), float(-.10 * ca + .10 * co)); return m, Posto(0, alza, 0, 0, 0, 0)
    return scena, [dict(t=c, posto='bocca') for c in (1.15, 2.1)]
def pescatrice():
    def scena(t, q):
        m = mostri.Pescatrice(False); alza = m.ALZA; m.ALZA = 0.; preso = su(.5, .55, t) * (1 - su(1.35, 1.45, t)); m.apre = sbalzo(t, (0, 0), (.34, .46), (.44, .46), (.5, .14), (1.38, .14), (1.5, .36), (1.9, .05), (2.2, 0)); m.asta = sbalzo(t, (0, 0), (.4, .45), (.5, .75), (1.4, .6), (2.2, 0)); return m, Posto(0, alza + sbalzo(t, (0, 0), (.3, -.35), (.5, .5), (1.4, .2), (2.2, 0)), sbalzo(t, (0, 0), (.3, -1.2), (.5, 1.8), (1.4, 1.2), (1.7, -.6), (2.2, 0)), .11 * preso * math.sin((t - .5) * 15), .12 * preso * math.sin((t - .5) * 15 + .8), sbalzo(t, (0, 0), (.3, -.16), (.5, .06), (1.4, .02), (2.2, 0)))
    return scena, [dict(t=.5, posto='bocca')]
def polpo(): return schiaffi('polpo', mostri.Polpo, 5.8, [(0, 1.35, 1.5, False), (7, 1.95, -1.5, False), (1, 1.51, 5.2, True), (6, 2.11, -5.2, True)], 9.5)
def kraken(): return schiaffi('kraken', mostri.Kraken, 8.6, [(0, 1.35, 1.3, False), (9, 1.95, -1.9, False), (1, 2.55, 4.6, False), (8, 1.51, -8., True), (2, 2.11, 8.5, True)], 14)
MOMENTI = dict(granchio=(2.65, [.3, .55, .68, .78, .87, .95, 1.05, 1.3, 1.6, 1.85, 2.05, 2.3]), squalo=(1.4, [.07, .14, .22, .30, .36, .42, .5, .6, .7, .8, .95, 1.1, 1.25]), medusa=(3.1, [.35, .7, 1.05, 1.25, 1.38, 1.5, 1.62, 1.74, 1.86, 1.98, 2.1, 2.22, 2.38, 2.6, 2.85]), serpente=(2.7, [.2, .4, .6, .8, .95, 1.05, 1.15, 1.25, 1.4, 1.55, 1.7, 1.85, 2.0, 2.1, 2.2, 2.35, 2.5]), pescatrice=(2.2, [.18, .32, .42, .5, .6, .7, .8, .92, 1.04, 1.16, 1.28, 1.4, 1.55, 1.75, 1.95]), polpo=(3.05, [.3, .6, .85, 1.05, 1.16, 1.26, 1.35, 1.51, 1.68, 1.78, 1.87, 1.95, 2.11, 2.3, 2.5, 2.72, 2.9]), kraken=(3.65, [.3, .6, .85, 1.05, 1.16, 1.26, 1.35, 1.51, 1.68, 1.78, 1.87, 1.95, 2.11, 2.28, 2.38, 2.47, 2.55, 2.75, 2.95, 3.2, 3.42]))
if __name__ == '__main__':
    a = [x for x in sys.argv[sys.argv.index('--') + 1:] if x != 'leggero']; cart = a[0]
    for chi in a[1:] or list(MOMENTI):
        scena, colpi = globals()[chi](); fine, mezzo = MOMENTI[chi]; tempi = [0., *mezzo, fine]; corpo, luci = [], []
        for t in tempi:
            m, po = scena(t, t / fine * math.tau); c = m.posa(t / fine)
            for dove, scelti in ((corpo, lambda d, k: d not in ('luci', 'dentro', 'fuoco')), (luci, lambda d, k: d in ('luci', 'fiamma'))): d = c.insieme(scelti); n = len(d['P']); d['P'] = po.fuori(d['P']) if n else d['P']; d['N'] = po.fuori(d['N'], True) if n else d['N']; dove.append(d)
        parti = {}
        for nome, L in (('corpo', corpo), ('luci', luci)):
            if len(L[0]['P']): assert len({len(d['P']) for d in L}) == 1, 'i punti cambiano numero'; L[0]['pose'] = [(d['P'], d['N']) for d in L]; parti[nome] = L[0]
        for c in colpi:
            if isinstance(c['posto'], str): X = corpo[tempi.index(c['t'])]['P']; X = X[X[:, 0] > 0] if c['posto'] == 'chela' else X[X[:, 1] > np.percentile(X[:, 1], 60)] if chi == 'serpente' else X; B = {'chela': V(0, 0, -.9), 'bocca': V(0, 0, -1.7 if chi == 'pescatrice' else 0)}.get(c['posto'], 0); c['posto'] = (X[X[:, 2] > X[:, 2].max() - .5].mean(0) + B).round(2).tolist()
        D = min(c['posto'][2] for c in colpi if not c.get('acqua')) - (1.9 if chi in ('polpo', 'kraken') else 0)
        if chi != 'serpente': d = [nave_a(D)(L['P'][np.unique(L['T'])]) for L in corpo]; print(chi, 'fianco a', round(D, 2), 'entra', [round(float(max(0, x.max())), 2) for x in d], 'punti', [int((x > .05).sum()) for x in d])
        print(chi, colpi); leggera.scrivi(os.path.join(cart, chi + '_colpo.bin'), parti, dict(tempi=tempi, colpi=colpi))
