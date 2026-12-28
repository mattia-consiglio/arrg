"""I pezzi scolpiti che le tavole non sanno fare: la polena dorata, una figura alata che si protende sul mare."""
import bpy, math
import numpy as np
from mathutils import Vector as Vc
from forme import *
import materie

def _fondi(pezzi, passo, liscia, nome, mat):
    """Unisce ellissoidi e tubi in un solo corpo scolpito."""
    me = bpy.data.meshes.new(nome); V_, F_ = [], []
    for P, F in pezzi: F_ += (np.asarray(F) + len(V_)).tolist(); V_ += np.asarray(P).tolist()
    me.from_pydata(V_, [], F_); o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('fondi', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = passo; m.use_smooth_shade = True
    m = o.modifiers.new('liscia', 'SMOOTH'); m.factor = .5; m.iterations = liscia
    me.materials.append(mat); at = me.color_attributes.new('tinta', 'FLOAT_COLOR', 'POINT'); return o

def _uovo(c, r, R=None, n=20):
    t, a = np.meshgrid(np.linspace(0, np.pi, n), np.linspace(0, 2 * np.pi, n * 2, endpoint=False), indexing='ij')
    P = np.stack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)], -1).reshape(-1, 3) * r
    if R is not None: P = P @ np.asarray(R).T
    i = np.arange(n * n * 2).reshape(n, n * 2); j = np.roll(i, -1, 1); return P + c, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)

def _giunco(P, r, n=14):
    """Una fila di uova fitte lungo una curva: braccia, collo, pieghe della veste."""
    P = np.asarray(P, float); t = np.linspace(0, 1, 26); s = np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]; s /= s[-1]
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
    z = [U((0, .30, .02), (.125, .10, .085)), U((0, .20, .01), (.10, .10, .072)), U((0, .08, 0), (.125, .11, .09)), U((0, -.06, -.03), (.14, .16, .10)), U((0, -.24, -.08), (.15, .17, .11)),
         U((.052, .285, .075), (.052, .052, .046)), U((-.052, .285, .075), (.052, .052, .046)),
         *G([(0, .34, 0), (0, .42, .012), (0, .47, .02)], [.048, .040, .042]), U((0, .545, .035), (.062, .080, .072)), U((0, .50, .062), (.040, .034, .036)), U((0, .535, .105), (.011, .017, .013)),
         U((0, .572, .085), (.045, .010, .018)), U((0, .492, .092), (.018, .006, .008)), U((0, .468, .080), (.018, .014, .016))]
    for e in (-1, 1):
        z += G([(e * .115, .335, -.005), (e * .19, .25, -.05), (e * .20, .13, -.03), (e * .10, .10, .085), (e * .02, .15, .115)], [.045, .042, .034, .028, .022])
        z.append(U((e * .024, .552, .094), (.014, .008, .008)))
        # capelli: ciocche mosse che scendono sulle spalle
        for j in range(6): q = j / 5; z += G([(e * (.012 + .045 * q), .60 - .03 * q, .06 - .07 * q), (e * (.05 + .025 * q), .57 - .05 * q, .0 - .05 * q), (e * (.06 + .05 * q), .47, -.05 - .03 * q), (e * (.09 + .05 * q), .38 - .03 * q, -.06 - .03 * q), (e * (.07 + .07 * q), .29 - .05 * q, -.085)], [.017, .021, .021, .018, .008])
    # corona, e pieghe della veste che si avvolgono verso la ruota
    for j in range(15): q = j / 15 * 2 * math.pi; z += G([(.060 * math.cos(q), .605, .03 + .064 * math.sin(q)), (.068 * math.cos(q), .655, .03 + .072 * math.sin(q))], [.010, .005 if j % 2 else .013])
    for j in range(9): q = (j / 8 - .5) * 2.7; z += G([(math.sin(q) * .10, .12, math.cos(q) * .078), (math.sin(q) * .145, -.05, math.cos(q) * .10 - .03), (math.sin(q + .2) * .165, -.25, math.cos(q + .2) * .12 - .08), (math.sin(q + .5) * .15, -.44, math.cos(q + .5) * .10 - .13)], [.012, .021, .024, .014])
    z += G([(-.13, .30, .05), (-.02, .19, .085), (.11, .10, .06), (.15, .02, -.02)], [.016, .020, .020, .014])
    o = _fondi(z, .0052 * k, 3, 'Polena', materie.oro()); 
    # le ali: tre file di penne che si aprono all'indietro lungo la prua
    c = Cantiere(3); T = rgb(0xe8b440)
    for e in (-1, 1):
        rad = A(e * .10, .27, -.055); dietro, su, lato = V(0, .10, -1), V(0, 1, .1), V(e, 0, 0)
        oss = np.array([rad + (dietro * (.62 * q) + su * (.26 * math.sin(q * 2.2)) + lato * (.02 + .20 * q)) * k for q in np.linspace(0, 1, 16)]); c.tubo(oss, lin(.036, .014, 16) * k, T, ORO, 12, dove='ali')
        for fila, (m, lu, la) in enumerate(((13, .40, .042), (12, .26, .036), (12, .14, .030))):
            for i in range(m):
                q = (i + .5) / m; b = rad + (dietro * (.62 * q) + su * (.26 * math.sin(q * 2.2)) + lato * (.02 + .20 * q)) * k; an = mix(1.35, .35, q ** 1.2); d = unit(dietro * math.cos(an) - su * math.sin(an) + lato * .12 * q); L_ = lu * (.62 + .5 * math.sin(q * 2.6)) * k
                t = lin(0, 1, 12); W = la * k * np.sqrt(np.clip(np.sin(np.minimum(1, t * .86 + .14) * np.pi) + .05, 0, 1)); tr = unit(np.cross(d, lato)); nn = unit(np.cross(tr, d)); nn = nn if nn[0] * e > 0 else -nn; al = (.010 + .012 * fila) * k
                Gg = np.stack([b + d * (t * L_)[:, None] + tr * (w * W)[:, None] + nn * (al + h * .010 * k - .03 * k * t ** 2 * 0)[..., None] for w, h in ((-1, 0), (-.5, .7), (0, 1.3), (.5, .7), (1, 0))]) if False else np.stack([b + d * (t * L_)[:, None] + tr * (w * W)[:, None] + nn * (al + h * .010 * k) for w, h in ((-1, 0), (-.5, .7), (0, 1.3), (.5, .7), (1, 0))])
                c.griglia(Gg, T * mix(.92, 1.06, (i * 37 % 10) / 10), ORO, verso=nn, doppia=False, dove='ali'); c.griglia(Gg - nn * .012 * k, T * .8, ORO, verso=-nn, dove='ali')
    in_blender(c, materie.tutte(), 'Ali')
    return o

def aggiungi(n, notte=False):
    if n.look.get('figurehead'): polena(n)
