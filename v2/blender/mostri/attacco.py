"""I mostri che attaccano la nave, fase per fase.

blender -b --python attacco.py -- kraken cartella [fasi=0,1,2,3] [notte] [w= h= campioni=] [prova | leggero]
Le braccia hanno lunghezza fissa e partono sempre dalla base: fra una fase e l'altra cambiano solo le direzioni dei loro tratti. `prova` non disegna: misura quanto le braccia entrano nella nave.
`leggero` scrive l'attacco intero per il motore di gioco: sedici momenti in fila, nelle coordinate della nave."""
import sys, os, math; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(Q, '..', d) for d in ('comune', 'navi')] + [Q]
import numpy as np, mostri
from forme import *
from mostri import via, UNITA, unit, smooth
TRATTI = 160; RICCO = 'leggero' not in sys.argv
def tra(fase, *v): return float(np.interp(fase, range(len(v)), v))  # le fasi sono quattro, ma l'animazione passa anche in mezzo
def gira(P, ax, an):
    """Ruota attorno a x (0), y (1) o z (2)."""
    c, s = math.cos(an), math.sin(an); M = [np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])][ax]; return np.asarray(P, float) @ M.T
class Posto:
    """Dove sta un corpo nella scena: spostamento, giro e inclinazione, nelle coordinate del gioco."""
    def __init__(s, x=0, y=0, z=0, yaw=0, rollio=0, becco=0): s.p, s.yaw, s.rollio, s.becco = V(x, y, z), yaw, rollio, becco
    def fuori(s, P, dire=False): W = gira(gira(gira(P, 2, s.rollio), 0, s.becco), 1, s.yaw); return W if dire else W + s.p
    def dentro(s, P, dire=False): W = np.asarray(P, float) - (0 if dire else s.p); return gira(gira(gira(W, 1, -s.yaw), 0, -s.becco), 2, -s.rollio)
def strada(base, punti, lungo, raggio, nave=None):
    """Dalla base passa per i punti e si ferma alla lunghezza del braccio. Un punto è (dove, fuori): `fuori` è la normale della cosa stretta, e il centro del braccio se ne scosta del proprio raggio; senza, il braccio è in aria."""
    C, N, presa = [V(*base)], [V(0, 1, 0)], [0]
    for p in punti:
        p, n = (p if isinstance(p[0], tuple) else (p, None)); c = V(*p); m = c - V(0, 5, 0) if n is None else V(*n)
        if n is not None and nave: c, m = nave.fuori(c), nave.fuori(m, True)
        C.append(c); N.append(unit(m)); presa.append(0 if n is None else 1)
    C, N, presa = np.array(C), np.array(N), np.array(presa, float); D = C.copy(); q = np.linspace(0, 1, 900)
    for _ in range(5):
        F = via(*D)(q); a = np.r_[0, np.linalg.norm(np.diff(F, axis=0), axis=1).cumsum()]; T = np.clip(np.interp(np.linspace(0, 1, len(D)), q, a) / lungo, 0, 1); D = C + N * (raggio(T) * presa)[:, None]
    F = via(*D)(q); a = np.r_[0, np.linalg.norm(np.diff(F, axis=0), axis=1).cumsum()]; Nq = np.stack([np.interp(q, np.linspace(0, 1, len(N)), N[:, k]) for k in range(3)], 1); s = np.linspace(0, lungo, TRATTI + 1)
    if a[-1] < lungo:  # avanza braccio: la punta si arriccia dalla parte delle ventose
        k = int(np.searchsorted(s, a[-1])); d = unit(F[-1] - F[-6]); n = unit(Nq[-1] - d * (Nq[-1] @ d)); E, M = [], []; p = F[-1]; an = 0; st = lungo / TRATTI
        for i in range(TRATTI + 2 - k): an += st / max(.5, (lungo - a[-1]) * .22 * (1 - i / (TRATTI + 3 - k)) + .25); p = p + (d * math.cos(an) - n * math.sin(an)) * st; E.append(p); M.append(n * math.cos(an) + d * math.sin(an))
        F, Nq, a = np.r_[F, E], np.r_[Nq, M], np.r_[a, a[-1] + st * np.arange(1, len(E) + 1)]
    pr = lambda X: np.stack([np.interp(s, a, X[:, k]) for k in range(3)], 1); P = pr(F); return unit(np.diff(P, axis=0)), unit(pr(Nq))
def unisci(a, b, t):
    """A metà fra due pose: si mescolano le direzioni, così il braccio non si allunga mai."""
    t = np.clip(np.asarray(t, float), 0, 1); d = a[0] * (1 - t)[1:, None] + b[0] * t[1:, None]; n = a[1] * (1 - t)[:, None] + b[1] * t[:, None]; return unit(d + 1e-6), unit(n + 1e-6)
def braccio_(base, posa, lungo):
    P = V(*base) + np.r_[[V(0, 0, 0)], (posa[0] * (lungo / TRATTI)).cumsum(0)]; return P, posa[1]
def fuori_nave(P, r, nave, lungo, giri=240, solido=None):
    """Spinge fuori dalla nave i tratti che ci entrano, poi rimette ogni tratto alla sua lunghezza: la base non si muove."""
    solido = solido or corpo_nave; W = nave.dentro(P); st = lungo / TRATTI; h = .03; k = np.exp(-(np.arange(-9, 10) / 5.) ** 2); k /= k.sum()
    for _ in range(giri):
        d = np.maximum(solido(W) + r, 0); d[:6] = 0
        if d.max() < .02: break
        G = np.stack([solido(W + h * e) - solido(W - h * e) for e in np.eye(3)], 1); G = unit(G + 1e-9); M = -G * d[:, None] * .8; M = np.stack([np.convolve(np.pad(M[:, i], 9, 'edge'), k, 'valid') for i in range(3)], 1); M *= np.minimum(1, np.arange(len(W)) / 12)[:, None]; W = W + M; D = unit(np.diff(W, axis=0)); D = np.stack([np.convolve(np.pad(D[:, i], 2, 'edge'), [.1, .2, .4, .2, .1], 'valid') for i in range(3)], 1); W = W[0] + np.r_[[V(0, 0, 0)], (unit(D) * st).cumsum(0)]
    return nave.fuori(W)
# --- le prese, nelle coordinate della nave: prua verso +z, il mostro arriva da -x ---
SU = (0, 1, 0)
def ponte(x, z, y=1.55): return [((-x, y + .1, z), (-.5, .86, 0)), ((0, y, z), SU), ((x, y + .1, z), (.5, .86, 0)), ((x + .15, .3, z + .1), (1, .1, 0)), ((x + .15, -1.3, z + .4), (1, 0, 0)), ((x + .4, -5, z + 1.), (1, 0, 0)), ((x + .6, -14, z + 1.4), (1, 0, 0))]
RANDA = [((-3.1, 5., -1.7), (-1, 0, .25)), ((-3.05, 5.2, -3.5), (-1, 0, -.3)), ((0, 5.7, -4.9), (0, 0, -1)), ((3.05, 6.3, -2.8), (1, 0, 0)), ((0, 7.3, -.9), (0, 0, 1)), ((-2.6, 7.9, -2.8), (-1, 0, 0)), ((0, 8.5, -4.3), (0, 0, -1)), ((2.2, 9.1, -2.6), (1, 0, 0)), ((0, 9.8, -1.2), (0, 0, 1)), ((-1.8, 10.6, -2.6), (-1, 0, 0))]
TRINCHETTO = [((-2.7, 5., 3.), (-1, 0, .3)), ((-2.65, 5.1, 1.7), (-1, 0, -.3)), ((0, 5.4, .85), (0, 0, -1)), ((2.65, 6., 2.2), (1, 0, 0)), ((0, 6.6, 3.5), (0, 0, 1)), ((-2.2, 7.3, 2.2), (-1, 0, 0)), ((0, 7.9, 1.2), (0, 0, -1)), ((1.9, 8.5, 2.2), (1, 0, 0)), ((0, 9.1, 3.), (0, 0, 1))]
def alzato(b, x, y, z): b = V(*b); return [tuple(b + V(x * .10, y * .32, z * .5)), tuple(b + V(x * .22, y * .78, z * .9)), tuple(b + V(x * .55, y * 1.02, z)), tuple(b + V(x * .92, y * .92, z * .9)), tuple(b + V(x, y * .74, z * .8))]
def afferra(cls, fase, nave, posto, dati, raggio, prese, alti, quando):
    """Le braccia di `prese` passano da alzate a strette, ognuna al suo momento (`quando`, per fase); le altre di `alti` restano in aria, pronte a colpire."""
    m = cls(RICCO); m.ALZA = 0.; u = UNITA * m.SCALA; N_ = len(dati); via_ = {}; T = np.linspace(0, 1, TRATTI + 1)
    for i, a in alti.items():
        lu, gr = dati[i]; ang = getattr(m, 'ANG', None)[i] if hasattr(m, 'ANG') else (i + .5) / N_ * math.tau; base = posto.fuori(V(math.sin(ang) * raggio, -.5, math.cos(ang) * raggio) * u); L = lu * u; rag = lambda T, gr=gr: (gr * (1 - np.asarray(T)) ** .8 + .35) * u; su = strada(base, alzato(base, *a), L, rag)
        if i in prese: giu = strada(base, prese[i], L, rag, nave); k = tra(fase, *quando[i]); posa = su if k == 0 else giu if k == 1 else unisci(su, giu, smooth(0, 1, k * 1.7 - T * .7))
        else: posa = unisci(su, strada(base, alzato(base, a[0] + 3, a[1] * .8, a[2] * .7), L, rag), np.full(TRATTI + 1, fase / 3))
        P, N = braccio_(base, posa, L); via_[i] = (fuori_nave(P, rag(T), nave, L), N, rag)
    def dentro(P, N):
        P, N = posto.dentro(P) / u, posto.dentro(N, True)
        def f(t): Q = np.stack([np.interp(t, T, P[:, k]) for k in range(3)], 1); G = unit(np.gradient(Q, axis=0)); D = np.stack([np.interp(t, T, N[:, k]) for k in range(3)], 1); D = unit(D - G * (D * G).sum(1, keepdims=True) + 1e-9); return Q, np.cross(D, G)
        return f
    m.vie = {i: dentro(P, N) for i, (P, N, _) in via_.items()}; return m, posto, via_
def kraken(fase, nave):
    """0 emerge, 1 si abbatte, 2 afferra, 3 stringe e la tira giù."""
    return afferra(mostri.Kraken, fase, nave, Posto(tra(fase, -12.5, -11.2, -10.6, -10.4), tra(fase, -9, -3.6, -.9, .7), 0, math.pi / 2, 0, tra(fase, .02, .10, .16, .20)), [((128, 4.6) if i in (1, 8) else (100 + i % 4 * 6, 5.0)) for i in range(10)], 14,
        {0: [(-5.8, 4.2, -.9)] + ponte(1.95, .1), 1: [(-7.6, 4.4, -2.4)] + RANDA, 8: [(-6, 4.4, 5.2)] + ponte(1.15, 4.3, 1.7), 9: [(-6.4, 4.8, 3.9)] + TRINCHETTO},
        {0: (4.5, 13, -2.5), 9: (4.5, 13.5, 2.5), 1: (6, 18, -7), 8: (6, 17.5, 7), 2: (8, 16, -8), 7: (7.5, 15.5, 9)}, {0: (0, .55, 1, 1), 9: (0, .30, .93, 1), 1: (0, .22, .86, 1), 8: (0, .7, 1, 1)})
def polpo(fase, nave):
    """Più piccolo del kraken: si arrampica sulla murata e la nave si inclina dalla sua parte."""
    return afferra(mostri.Polpo, fase, nave, Posto(tra(fase, -8.6, -6.6, -5.9, -5.6), tra(fase, -3.8, -.4, .3, .7), .3, math.pi / 2, 0, tra(fase, .02, .12, .20, .26)), mostri.Polpo.BRACCIA, 9.5,
        {0: [(-3.9, 3.3, -.5)] + ponte(1.95, .1), 1: [(-5.2, 4.2, -1.8)] + RANDA, 7: [(-4.4, 4.6, 3.6)] + TRINCHETTO, 6: [(-4, 3.6, 4.8)] + ponte(1.15, 4.3, 1.7)},
        {0: (3.5, 9.5, -2), 7: (3.5, 10, 2.5), 1: (3.5, 12, -5.5), 6: (3.5, 11.5, 5.5), 2: (2, 11.5, -8), 5: (2, 11, 8)}, {0: (0, .6, 1, 1), 7: (0, .35, .95, 1), 1: (0, .25, .9, 1), 6: (0, .7, 1, 1)})
def pescatrice(fase, nave):
    """0 la lanterna attira, 1 si lancia a fauci aperte, 2 addenta la poppa, 3 la strappa verso il fondo."""
    m = mostri.Pescatrice(RICCO); m.ALZA = 0.; m.apre = tra(fase, 0., .42, .30, .24); m.asta = tra(fase, 0., .30, .85, .90); return m, Posto(tra(fase, 2.5, .4, 0, .15), tra(fase, -3.7, -.1, .70, .05), tra(fase, -17.5, -13.2, -9.5, -9.7), tra(fase, -.15, 0, 0, .05), tra(fase, 0, 0, 0, .10), tra(fase, -.04, -.30, 0, .06)), {}
TORCE, STRETTA = -1.2, -.12  # nel morso la testa si corica su un fianco, così le mascelle stringono l'albero e la vela ci passa in mezzo
def muovi_serpente(m, fase):
    """Tutto il corpo lavora: sale ondeggiando, si carica di lato e indietro, morde, e mentre tira le anse frustano. Nel morso la testa resta sull'albero."""
    lato = lambda f: np.interp(f, *zip(*[(0, 3.0), (.5, .5), (1, -4.6), (1.4, -4.2), (2, 0), (3, 0)])); dietro = lambda f: np.interp(f, *zip(*[(0, 0), (.5, -1.), (1, -4.2), (1.4, -4.), (2, 0), (3, 0)])); alto = lambda f: np.interp(f, *zip(*[(0, 0), (1, 1.5), (2, 0), (3, 0)])); rit = lambda g: lambda r: sum(g(np.clip(fase + e - np.asarray(r) * .55, 0, 3)) for e in (-.12, -.06, 0, .06, .12)) / 5 * np.where(np.asarray(r) > 0, 1, 1)
    m.apre = tra(fase, 0., .44, STRETTA, STRETTA); m.onda(rit(lato), rit(dietro), rit(alto), 2.6 * fase, 1.); m.giro = (float(-.05 * lato(fase)), float(tra(fase, .06, -.12, TORCE, TORCE)), 0.); return m
def serpente(fase, nave):
    """0 affiora di fianco, 1 si alza e spalanca la bocca, 2 azzanna l'albero maestro con le vele, 3 lo tira giù con tutto il peso."""
    m = mostri.Serpente(RICCO); muovi_serpente(m, fase); return m, Posto(tra(fase, -15.5, -12.6, -7.7, -9.15), tra(fase, -3.2, .9, -.1, .05), tra(fase, -3.4, -2.8, -2.0, -1.1), math.pi / 2, tra(fase, 0, .05, 0, -.10), tra(fase, .03, -.26, .02, .14)), {}
SCENE = dict(kraken=kraken, polpo=polpo, pescatrice=pescatrice, serpente=serpente)
NAVE = lambda fase, chi: Posto(0, tra(fase, 0, 0, -.05, -.25), 0, 0, tra(fase, 0, 0, .02, .07), tra(fase, 0, 0, -.04, -.17)) if chi == 'pescatrice' else Posto(0, tra(fase, 0, 0, -.1, -.45), 0, 0, tra(fase, 0, .03, .10, .20), tra(fase, 0, 0, .02, .05))
def corpo_nave(P):
    """Quanto un punto è dentro la nave (scafo e vele come blocchi): positivo dentro."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; mezza = np.interp(z, [-6, -4, 0, 2.5, 4.3, 5.6, 6.5], [1.6, 1.8, 1.9, 1.6, 1.0, .4, 0]); alto = np.where(z < -.9, 2.9, 1.5); scafo = np.minimum(np.minimum(mezza - x, alto - y), np.minimum(y + .8, 6.3 - np.abs(z)))
    vela = lambda z0, z1, X: np.minimum(np.minimum(np.interp(y, [4, 7, 10.5], X) - x, np.minimum(z - z0, z1 - z)), np.minimum(y - 4, 10.2 - y)); return np.maximum(scafo, np.maximum(vela(-4.6, -1., [2.9, 2.6, 1.6]), vela(1., 3.2, [2.5, 2.2, 1.4])))
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; chi, cart = a[0], a[1]; kw = dict(q.split('=') for q in a if '=' in q); fasi = [float(x) if '.' in x else int(x) for x in kw.get('fasi', '0,1,2,3').split(',')]; notte = 'notte' in a
    if 'leggero' in a:
        import json; sys.path.insert(0, os.path.join(Q, '..', 'comune')); import leggera; tempi = np.linspace(0, 3, 16); giu = lambda dove, k: dove not in ('luci', 'dentro', 'fuoco'); su = lambda dove, k: dove in ('luci', 'fiamma'); corpo, luci, mossa = [], [], []
        for f in tempi:
            n = NAVE(f, chi); m, po, _ = SCENE[chi](f, n); c = m.posa(0.); mossa.append([round(float(v), 4) for v in (*n.p, n.yaw, n.rollio, n.becco)])
            for dove, scelti in ((corpo, giu), (luci, su)): d = c.insieme(scelti); d['P'] = po.fuori(d['P']) if len(d['P']) else d['P']; d['N'] = po.fuori(d['N'], True) if len(d['P']) else d['N']; dove.append(d)
        parti = {}
        for nome, L in (('corpo', corpo), ('luci', luci)):
            if len(L[0]['P']): assert len({len(d['P']) for d in L}) == 1, 'i punti cambiano numero'; L[0]['pose'] = [(d['P'], d['N']) for d in L]; parti[nome] = L[0]
        leggera.scrivi(os.path.join(cart, chi + '_attacco.bin'), parti, dict(nave=mossa)); sys.exit()
    if 'prova' in a:
        for f in fasi:
            n = NAVE(f, chi); m, po, vie = SCENE[chi](f, n)
            for i, (P, N, rag) in sorted(vie.items()): r = rag(np.linspace(0, 1, len(P))); W = n.dentro(P); d = corpo_nave(W) + r; k = d.argmax(); print('fase', f, 'braccio', i, 'entra di', round(float(d[k]), 2), 'a', round(k / TRATTI, 2), W[k].round(1), 'raggio', round(float(r[k]), 2), 'punta', P[-1].round(1), 'lungo', round(float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()), 1))
        sys.exit()
    import bpy, materie, scena, nave
    from mathutils import Vector as Vc, Matrix
    from forme import in_blender, rgb
    B = lambda p: (p[0], -p[2], p[1]); os.makedirs(cart, exist_ok=True)
    for f in fasi:
        scena.vuota(); sc = scena.scheda(int(kw.get('campioni', 32)), int(kw.get('w', 960)), int(kw.get('h', 720))); scena.cielo(notte, (-.62, -.45, .50) if chi == 'pescatrice' else (.72, -.30, .52)); scena.mare(130, onda=.16, notte=notte); link = sc.collection.objects.link
        def metti(c, mat, nome, posto):
            prima = set(bpy.data.objects); in_blender(c, mat, nome); R = Matrix(np.array([B(posto.fuori(V(*e), True)) for e in ((1, 0, 0), (0, 0, -1), (0, 1, 0))]).T.tolist()).to_4x4(); R.translation = B(posto.p)
            for o in set(bpy.data.objects) - prima: o.matrix_world = R @ o.matrix_world; o.visible_shadow = o.visible_shadow and ' luci ' not in o.name
        n = nave.Nave('flagship', 5, 'player', True); metti(n.c, materie.tutte(True, tuple(rgb(n.col['flag'])), 0 if f < 2 else 1), 'Nave', NAVE(f, chi))
        try: import dettagli; dettagli.aggiungi(n, True)
        except ImportError: pass
        m, po, vie = SCENE[chi](f, NAVE(f, chi)); m.posa(0.); metti(m, materie.natura(True), chi, po)
        # dove un corpo rompe l'acqua: spuma attorno e gocce in aria
        r = np.random.RandomState(7 + f); nv = NAVE(f, chi); botte = [(nv.fuori(V(e * np.interp(z, [-6, -4, 0, 4, 6], [1.6, 1.85, 1.95, 1.2, .2]), 0, z)) * V(1, 0, 1), .30, 1.2 if f else .18) for z in np.arange(-6, 6.4, .6) for e in (-1, 1)]
        for P, N, rag in vie.values():
            R = rag(np.linspace(0, 1, len(P))); [botte.append((P[k] * V(1, 0, 1), float(R[k]) * 1.1, 3.4 if f == 1 and k > 40 else 2.0 if k > 40 else 1.1)) for k in np.nonzero(np.diff(np.sign(P[:, 1])))[0]]
        largo_ = dict(kraken=6.6, polpo=3.0, pescatrice=4.2, serpente=1.9)[chi]; [botte.append((po.p * V(1, 0, 1) + V(math.sin(t) * largo_, 0, math.cos(t) * largo_ * .9), largo_ * .16, (.12 if chi == 'pescatrice' else 1.) if f == 0 else 1.6 if f == 1 else .9)) for t in np.linspace(0, math.tau, 26)[:-1]]
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); o = bpy.context.object; v0 = np.array([q.co[:] for q in o.data.vertices]); f0 = np.array([q.vertices[:] for q in o.data.polygons]); bpy.data.objects.remove(o); VV = []
        for p, ra, forza in botte:
            n = int(620 * forza * (1 + ra)); t = r.rand(n) * math.tau; d = ra * (1 + r.rand(n) * .5); vel = forza * (1.4 + 2.2 * r.rand(n) ** 2); tem = r.rand(n) * vel * .36; out = r.rand(n) * forza * .9; pos = np.stack([p[0] + np.sin(t) * (d + out * tem), np.maximum(vel * tem * 1.4 - 4.9 * tem ** 2, 0) + .05, p[2] + np.cos(t) * (d + out * tem)], 1); g = .007 + .034 * r.rand(n) ** 5; VV.append(np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], 1)[:, None] + v0[None] * g[:, None, None])
            n = int(1500 * (ra + .4) * min(1, .15 + forza * .8)); t = r.rand(n) * math.tau; d = ra + r.rand(n) ** 2.2 * (ra * .8 + .9) * min(1.4, forza); g = .012 + .06 * r.rand(n) ** 3; VV.append(np.stack([p[0] + np.sin(t) * d, -(p[2] + np.cos(t) * d), .10 + .07 * r.rand(n)], 1)[:, None] + v0[None] * np.stack([g, g, g * .22], 1)[:, None])
        VV = np.concatenate(VV); me = bpy.data.meshes.new('Spuma'); FF = (f0[None] + (np.arange(len(VV)) * len(v0))[:, None, None]).reshape(-1, 3); me.vertices.add(VV.shape[0] * len(v0)); me.vertices.foreach_set('co', VV.reshape(-1).astype(np.float32)); me.loops.add(FF.size); me.loops.foreach_set('vertex_index', FF.reshape(-1).astype(np.int32)); me.polygons.add(len(FF)); me.polygons.foreach_set('loop_start', np.arange(0, FF.size, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(FF), 3, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(FF), bool)); me.update()
        q = materie.Nodi('Spuma'); q.set(Base_Color=(.78, .86, .88, 1), Roughness=.35); q.b.inputs['Subsurface Weight'].default_value = .3; me.materials.append(q.m); link(bpy.data.objects.new('Spuma', me))
        for p_, w_, col_ in getattr(m, 'lumi', []): l = bpy.data.lights.new('Lume', 'POINT'); l.energy = 26 * w_ * (1 if notte else .15); l.color = col_; l.shadow_soft_size = .15; o = bpy.data.objects.new('Lume', l); link(o); o.location = B(po.fuori(V(*p_))); o.visible_camera = False
        VISTE = dict(kraken=('-3.6,6.6,0', '1,.20,-.42', 27), polpo=('-2.6,5.6,0', '1,.32,-.45', 24), pescatrice=('0,4.2,-7.5', '-1,.22,-.20', 20), serpente=('-7.8,5.1,-2', '.75,.75,-.35', 20)); kw = dict(zip(('centro', 'da', 'largo'), VISTE[chi])) | kw
        c = V(*[float(x) for x in kw.get('centro', '-4,7.5,0').split(',')]); d = unit(V(*[float(x) for x in kw.get('da', '1,.30,.62').split(',')])); largo = float(kw.get('largo', 36)); ob = 40
        cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); link(cam); sc.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; cam.data.lens = ob; cam.data.clip_end = 2000; cam.location = Vc(B(c)) + Vc(B(d)) * largo * ob / 36; cam.rotation_euler = Vc(B(d)).to_track_quat('Z', 'Y').to_euler()
        sc.render.filepath = os.path.abspath(os.path.join(cart, f"{kw.get('pre', '')}{chi}_{'notte' if notte else 'giorno'}_{f}.png")); bpy.ops.render.render(write_still=True); print('fatto', f, flush=True)
