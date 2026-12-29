"""I pezzi scolpiti che le tavole non sanno fare: la polena dorata, una figura alata che si protende sul mare."""
import bpy, math
import numpy as np
from mathutils import Vector as Vc
from forme import *
import materie

def _fondi(pezzi, passo, liscia, nome, mat):
    """Unisce ellissoidi e tubi in un solo corpo scolpito."""
    me = bpy.data.meshes.new(nome); V_, F_ = [], []
    for P, F in pezzi: F_ += (np.asarray(F) + len(V_)).tolist(); P = np.asarray(P); V_ += np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist()
    me.from_pydata(V_, [], F_); o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('fondi', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = passo; m.use_smooth_shade = True
    m = o.modifiers.new('liscia', 'SMOOTH'); m.factor = .5; m.iterations = liscia
    me.materials.append(mat); return o

def _uovo(c, r, R=None, n=20):
    t, a = np.meshgrid(np.linspace(0, np.pi, n), np.linspace(0, 2 * np.pi, n * 2, endpoint=False), indexing='ij')
    P = np.stack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)], -1).reshape(-1, 3) * r
    if R is not None: P = P @ np.asarray(R).T
    i = np.arange(n * n * 2).reshape(n, n * 2); j = np.roll(i, -1, 1); return P + c, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)

def _giunco(P, r, n=14):
    """Una fila di uova fitte lungo una curva: braccia, collo, pieghe della veste."""
    P = np.asarray(P, float); t = np.linspace(0, 1, max(26, int(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() / (min(r) * .5 + .004)))); s = np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]; s /= s[-1]
    Q = np.stack([np.interp(t, s, P[:, k]) for k in range(3)], 1); k = np.ones(5) / 5
    for d in range(3): Q[2:-2, d] = np.convolve(Q[:, d], k, 'valid')
    R = np.interp(t, np.linspace(0, 1, len(r)), r); return [_uovo(q, np.full(3, x), n=n // 2 + 3) for q, x in zip(Q, R)]

def polena(n):
    """Il busto nasce dalla prua: petto in fuori, testa alta, capelli e veste portati indietro dal vento."""
    k = 1.25 if n.liv >= 9 else 1.05 if n.liv >= 8 else .95; p = n.posto_polena + V(0, .02, .02)
    # riferimento: y lungo il corpo, z in avanti; poi tutto si inclina verso il mare
    a = .72; ca, sa = math.cos(a), math.sin(a); R = np.array([[1, 0, 0], [0, ca, -sa * 0 - sa], [0, sa, ca]])
    A = lambda x, y, z: p + R @ (V(x, y, z) * k)
    U = lambda c, r: _uovo(A(*c), np.array(r) * k, R)
    G = lambda P, r: _giunco([A(*q) for q in P], np.array(r) * k)
    # la testa guarda avanti, all'orizzonte: è alzata rispetto al corpo
    h = -.62; Rh = np.array([[1, 0, 0], [0, math.cos(h), -math.sin(h)], [0, math.sin(h), math.cos(h)]]); collo = V(0, .455, .012); H = lambda q: collo + Rh @ (V(*q) - collo)
    T = lambda c, r: _uovo(A(*H(c)), np.array(r) * k, R @ Rh); TG = lambda P, r: G([H(q) for q in P], r)
    z = [U((0, .30, .015), (.128, .10, .082)), U((0, .27, .045), (.108, .075, .070)), U((0, .20, .01), (.104, .10, .074)), U((0, .08, 0), (.125, .11, .09)), U((0, -.06, -.03), (.14, .16, .10)), U((0, -.24, -.06), (.135, .20, .09)),
         *G([(0, .34, 0), (0, .42, .010), H((0, .48, .015))], [.056, .048, .046]), T((0, .545, .025), (.064, .078, .074)), T((0, .505, .055), (.042, .040, .038)), T((0, .535, .099), (.010, .017, .012)),
         T((0, .572, .078), (.046, .010, .018)), T((0, .497, .086), (.017, .005, .008)), T((0, .474, .078), (.018, .013, .015)), T((.026, .512, .062), (.022, .018, .024)), T((-.026, .512, .062), (.022, .018, .024))]
    for e in (-1, 1):
        z += G([(e * .112, .335, -.005), (e * .175, .26, -.045), (e * .19, .15, -.02), (e * .11, .105, .085), (e * .02, .15, .112)], [.046, .043, .034, .028, .022]); z.append(T((e * .024, .552, .088), (.013, .008, .008)))
        # capelli: ciocche mosse, dalla riga in mezzo alle spalle
        for j in range(9):
            q = j / 8; a = q * 2.0; r = .068; f = lambda y, g=1.: H((e * r * g * math.sin(a * .5 + .25), y, .025 + r * g * math.cos(a * .5 + .25) * (.62 - 1.5 * q)))
            z += G([H((e * .006, .622 - .012 * q, .055 - .075 * q)), f(.60, .85), f(.555, 1.08), f(.50, 1.05), (e * (.055 + .05 * q), .40, -.055 - .02 * q), (e * (.075 + .05 * (1 - q)), .30, -.085), (e * (.03 + .10 * (1 - q)), .20 + .03 * math.sin(j * 2.1), -.095)], [.010, .014, .015, .015, .016, .014, .005])
    # il diadema, e la veste: pieghe fitte dalle spalle ai fianchi e poi indietro verso la ruota
    for j in range(17): q = (j / 16 - .5) * 3.4; b = H((.066 * math.sin(q), .592, .022 + .070 * math.cos(q))); t = H((.074 * math.sin(q), .592 + (.050 if j == 8 else .034 if j % 2 == 0 else .018), .024 + .080 * math.cos(q))); z += G([b, t], [.0085, .004])
    z += TG([(.068 * math.sin(q), .590, .022 + .072 * math.cos(q)) for q in np.linspace(-1.8, 1.8, 24)], [.0085, .0085])
    for j in range(13):
        q = (j / 12 - .5); z += G([(-.112 + .03 * j / 12, .372 - .012 * j, .02 + .004 * j), (-.05 + .02 * q, .315 - .013 * j, .098 - .0015 * j), (.05 + .02 * q, .262 - .012 * j, .108 - .003 * j), (.105, .215 - .010 * j, .055 - .003 * j)], [.008, .012, .012, .009])
    z += G([(.108 * math.sin(q), .118, .082 * math.cos(q)) for q in np.linspace(-2.4, 2.4, 30)], [.016, .016])
    for j in range(19): q = (j / 18 - .5) * 4.6; w = .012 * math.sin(j * 1.9); z += G([(math.sin(q) * .105, .115, math.cos(q) * .080), (math.sin(q) * (.146 + w), -.05, math.cos(q) * .102 - .03), (math.sin(q + .2) * (.158 + w), -.25, math.cos(q + .2) * .112 - .06), (math.sin(q + .45) * (.150 - w), -.46, math.cos(q + .45) * .10 - .09)], [.010, .018, .021, .016])
    o = _fondi(z, .0052 * k, 3, 'Polena', materie.oro(tuple(rgb(0xe8b440))))
    # le ali: tre file di penne che si aprono all'indietro lungo la prua
    c = Cantiere(3); T = rgb(0xe8b440)
    for e in (-1, 1):
        rad = A(e * .10, .27, -.055); dietro, su, lato = V(0, .10, -1), V(0, 1, .1), V(e, 0, 0)
        oss = np.array([rad + (dietro * (.62 * q) + su * (.26 * math.sin(q * 2.2)) + lato * (.02 + .20 * q)) * k for q in np.linspace(0, 1, 16)]); c.tubo(oss, lin(.036, .014, 16) * k, T, ORO, 12, dove='ali')
        for fila, (m, lu, la) in enumerate(((13, .40, .042), (12, .26, .036), (12, .14, .030))):
            for i in range(m):
                q = (i + .5) / m; b = rad + (dietro * (.62 * q) + su * (.26 * math.sin(q * 2.2)) + lato * (.02 + .20 * q)) * k; an = mix(1.35, .35, q ** 1.2); d = unit(dietro * math.cos(an) - su * math.sin(an) + lato * .12 * q); L_ = lu * (.62 + .5 * math.sin(q * 2.6)) * k
                t = lin(0, 1, 12); W = la * k * np.sqrt(np.clip(np.sin(np.minimum(1, t * .86 + .14) * np.pi) + .05, 0, 1)); tr = unit(np.cross(d, lato)); nn = unit(np.cross(tr, d)); nn = nn if nn[0] * e > 0 else -nn; al = (.010 + .012 * fila) * k
                Gg = np.stack([b + d * (t * L_)[:, None] + tr * (w * W)[:, None] + nn * (al + h * .010 * k) for w, h in ((-1, 0), (-.5, .7), (0, 1.3), (.5, .7), (1, 0))])
                c.griglia(Gg, T * mix(.92, 1.06, (i * 37 % 10) / 10), ORO, verso=nn, doppia=False, dove='ali'); c.griglia(Gg - nn * .012 * k, T * .8, ORO, verso=-nn, dove='ali')
    in_blender(c, materie.tutte(), 'Ali')
    return o

def aggiungi(n, notte=False):
    if n.look.get('figurehead'): polena(n)
