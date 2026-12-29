"""Fotografa di piatto un rametto vero di ogni pianta: sono le figure delle versioni leggere, lette da tessere.py.

blender -b --python rami.py -- cartella   → <numero>_colore.png e <numero>_verso.png, con lo sfondo trasparente"""
import sys, os, math; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [Q, os.path.join(Q, '..', 'comune')]
import bpy, numpy as np, materie, scena
from mathutils import Vector
from forme import *
from piante import *
cart = sys.argv[sys.argv.index('--') + 1]; os.makedirs(cart, exist_ok=True)

def ramo_largo(r, foglie=26, misura=.30, largo=.54, colori=(0x3f6a2c, 0x7f9f48), storto=.05, aperto=1.):
    """Lungo y da 0 a 1, largo da -.5 a .5: un rametto con le sue foglie a ventaglio, viste dall'alto."""
    c = Cantiere(1); y = np.linspace(0, .86, 14); st = np.stack([storto * np.sin(y * 5), y, 0 * y], 1); c.tubo(st, lin(.013, .004, 14), rgb(0x6b5442), SCORZA, 6)
    for k in range(5): e = 1 if k % 2 else -1; b = st[2 + k * 2]; c.tubo([b, b + V(e * .13, .09, .01), b + V(e * .25, .20, .0)], [.007, .005, .002], rgb(0x6b5442), SCORZA, 5)
    t = np.r_[np.linspace(.10, .86, foglie), np.repeat(np.linspace(.2, .8, 5), 6)]; e = np.where(np.arange(len(t)) % 2 == 0, 1, -1); lato = np.r_[np.zeros(foglie), np.tile(np.linspace(.06, .26, 6), 5)]; p = np.stack([storto * np.sin(t * 5) + e * lato, t + lato * .7, r.uniform(-.03, .05, len(t))], 1); an = e * aperto * (1.15 - t * .75) + r.uniform(-.35, .35, len(t)); d = np.stack([np.sin(an), np.cos(an), r.uniform(-.25, .1, len(t))], 1); n = V(0, 0, 1) + r.normal(0, .28, p.shape); s = misura * r.uniform(.7, 1.1, len(t)) * (1 - t * .25)
    # niente deve uscire dal riquadro
    fine = p + unit(d) * s[:, None]; ok = (np.abs(fine[:, 0]) < .485) & (fine[:, 1] < .985) & (fine[:, 1] > .02) & (np.abs(p[:, 0]) < .45); p, d, n, s = p[ok], d[ok], n[ok], s[ok]
    a, b = rgb(colori[0]), rgb(colori[1]); spargi(c, foglie_vive(r, 7, largo=largo, nl=12, nw=4), assi(d, n) * s[:, None, None], p, (a + (b - a) * r.rand(len(p))[:, None]), RAMO, r=r); return c
def ramo_folto(r, misura=.135):
    """Un ramo intero visto di piatto: rametti che si aprono, ognuno con le sue foglie, e il cielo tra l'uno e l'altro."""
    c = Cantiere(1); Pp, Dd = [], []; c.tubo([(0, 0, 0), (.02, .3, 0), (-.02, .6, 0), (.01, .84, 0)], [.014, .010, .007, .003], rgb(0x6b5442), SCORZA, 6)
    vie = [(V(0, .80, 0), 0., .13)] + [(V(.01 * e, y, 0), e * a, l) for y, a, l in ((.10, 1.15, .34), (.24, 1.0, .40), (.38, .85, .38), (.53, .72, .32), (.67, .55, .24)) for e in (-1, 1)]
    for b, a, l in vie:
        a += r.uniform(-.12, .12); g = V(math.sin(a), math.cos(a), 0); t = np.linspace(0, 1, 5); L = b + g * (l * t)[:, None] + V(0, .06, 0) * (t ** 2)[:, None] * l; c.tubo(L, .007 * (1 - t) + .002, rgb(0x6b5442), SCORZA, 5); n = int(l * 38) + 4; k = r.rand(n) ** .7; e = np.where(np.arange(n) % 2 == 0, 1, -1); an = a + e * r.uniform(.35, 1.15, n) * (1 - k * .6); Pp.append(b + g * (l * k)[:, None] + V(0, .06, 0) * (k ** 2)[:, None] * l + V(0, 0, 1) * r.uniform(-.03, .05, n)[:, None]); Dd.append(np.stack([np.sin(an), np.cos(an), r.uniform(-.35, .1, n)], 1))
    p, d = np.concatenate(Pp), np.concatenate(Dd); s = misura * r.uniform(.75, 1.15, len(p)); f = p + unit(d) * s[:, None]; ok = (np.abs(f[:, 0]) < .49) & (f[:, 1] < .99) & (f[:, 1] > .01); p, d, s = p[ok], d[ok], s[ok]; a, b = rgb(0x3f6a2c), rgb(0x86a64a); spargi(c, foglie_vive(r, 7, largo=.56, nl=10, nw=3), assi(d, V(0, 0, 1) + r.normal(0, .3, p.shape)) * s[:, None, None], p, a + (b - a) * r.rand(len(p))[:, None], RAMO, r=r); return c
def ramo_abete(r):
    c = Cantiere(1); c.tubo([(0, 0, 0), (0, .5, 0), (0, .95, 0)], [.014, .009, .003], rgb(0x6b4c33), SCORZA, 6); B, D = [], []
    def fila(b, g, w, z=0):
        n = max(4, int(w / .0065)); q = np.linspace(.0, 1, n)[:, None]; B.append(b + g * w * q); D.append(np.tile(g, (n, 1))); c.tubo([b, b + g * w], [.005, .002], rgb(0x6b4c33), SCORZA, 4)
    fila(V(0, .02, 0), V(0, 1, 0), .94)
    for s in np.linspace(.05, .92, 13):
        w = (.44 * (1 - s) ** .7 + .05) * r.uniform(.72, 1.06)
        for e in (-1, 1):
            g = unit(V(e * .92, .52, 0)); b = V(0, s, 0); w1 = min(w * r.uniform(.88, 1.02), (.485 - 0) / g[0] * e if False else w); fila(b, g, w1)
            for u in np.arange(.28, .95, .085 / w1): 
                for e2 in (-1, 1): h = unit(g * .7 + V(-g[1], g[0], 0) * e2 * .7); fila(b + g * w1 * u, h, w1 * .22 * (1 - u * .7) + .02)
    B, D = np.concatenate(B), np.concatenate(D); n = len(B); a = r.rand(n) * 6.2832; f = np.stack([-D[:, 1], D[:, 0], 0 * a], 1); lungo = unit(D * .75 + f * np.cos(a)[:, None] + V(0, 0, 1) * np.abs(np.sin(a))[:, None] * .6); ok = np.abs(B[:, 0]) < .47
    c.stampa(ago(.052, .0032), assi(lungo, V(0, 0, 1) + r.normal(0, .3, B.shape))[ok], B[ok], (rgb(0x3c6a3a) + (rgb(0x86a65e) - rgb(0x3c6a3a)) * r.rand(n)[:, None])[ok], AGHI); return c
def ramo_palma(r):
    c = Cantiere(1); q = np.linspace(0, 1, 20); c.tubo(np.stack([0 * q, q * .97, 0 * q], 1), .013 * (1 - q) ** .7 + .003, rgb(0xb0b468), RAMO, 8); s = np.linspace(.035, .965, 62); w = .47 * np.sin(np.pi * np.clip(s * .88 + .12, 0, 1)) ** .6 + .02
    for e in (-1, 1): j = r.uniform(-.1, .1, len(s)); d = np.stack([np.full(len(s), e * 1.), .26 + .40 * s + j, r.uniform(-.05, .05, len(s))], 1); L = np.minimum(w * r.uniform(.86, 1.04, len(s)), (.992 - s) / np.maximum(.05, unit(d)[:, 1])); M = assi(d, V(0, 0, 1) + V(-e * .4, 0, 0) + r.normal(0, .1, d.shape)) * np.stack([np.ones(len(s)) * .55, L, L], -1)[:, None]; c.stampa(foglia(1., .042, 7, 1, .3, .05), M, np.stack([0 * s, s, 0 * s + .004], 1), rgb(0x7f9f48) * r.uniform(.78, 1.2, len(s))[:, None], FRONDA)
    return c
def ciuffo(r, n=34, alto=.95, spighe=0, largo=.05, apre=.55):
    """Fili d'erba che partono da un punto in basso al centro."""
    c = Cantiere(1); a = r.uniform(-1, 1, n); a = np.sign(a) * np.abs(a) ** .8; L = alto * r.uniform(.5, 1., n) * (1 - .25 * np.abs(a))
    for i in range(n):
        t = np.linspace(0, 1, 9); x = a[i] * .05 + a[i] * apre * (t * .35 + t ** 2 * .65) * .85; y = L[i] * (t - .22 * abs(a[i]) * t ** 2.6); P = np.stack([np.clip(x, -.485, .485), y, r.uniform(-.02, .02) + 0 * t], 1); w = largo * .5 * r.uniform(.6, 1.1) * (1 - t) ** .6 + .0015; T = unit(np.gradient(P, axis=0)); S = np.stack([T[:, 1], -T[:, 0], 0 * t], 1); U = np.array([-1, 0, 1.]); G = P[:, None] + S[:, None] * (U * w[:, None])[..., None] + V(0, 0, 1) * (np.abs(U) * w[:, None] * .5)[..., None]; col = rgb(0x7f9a3e) * r.uniform(.7, 1.3)
        c.griglia(G, col * np.linspace(.6, 1.1, 9)[:, None, None] * np.ones((1, 3, 3)), ERBA, verso=(0, 0, 1), grana=np.stack(np.meshgrid(U, t), -1))
    return c
def pino_ciuffo(r):
    """Un ciuffo di aghi lunghi, a tre a tre, attorno alla punta di un ramo."""
    c = Cantiere(1); c.tubo([(0, 0, 0), (0, .3, 0), (0, .55, 0)], [.022, .018, .008], rgb(0x7a5238), SCORZA, 6); n = 330; a = r.normal(0, .95, n).clip(-2.0, 2.0); y = r.uniform(.24, .55, n); L = r.uniform(.36, .46, n); L = np.minimum(L, .48 / np.maximum(.01, np.abs(np.sin(a)))); d = np.stack([np.sin(a), np.cos(a), r.uniform(-.5, .5, n)], 1); L = np.minimum(L, (.985 - y) / np.maximum(.05, unit(d)[:, 1]))
    c.stampa(foglia(1., .026, 6, 1, 0, .1), assi(d, V(0, 0, 1) + r.normal(0, .3, d.shape)) * L[:, None, None], np.stack([0 * y, y, r.uniform(-.02, .02, n)], 1), (rgb(0x4d7436) + (rgb(0x97b35c) - rgb(0x4d7436)) * r.rand(n)[:, None]), AGHI); return c
R = np.random.RandomState
RAMI = {8: lambda: ramo_folto(R(4)), 9: lambda: ramo_abete(R(2)), 10: lambda: ramo_palma(R(3)), 11: lambda: ramo_largo(R(9), 34, .19, .5, storto=.09), 12: lambda: ciuffo(R(5)), 27: lambda: pino_ciuffo(R(6))}

def verso():
    """Una pelle che mostra da che parte guarda la superficie."""
    q = materie.Nodi('Verso'); g = q.n('NewGeometry'); e = q.n('Emission'); v = q.n('VectorMath', operation='MULTIPLY_ADD'); q.l(g.outputs['Normal'], v.inputs[0]); v.inputs[1].default_value = (.5, .5, .5); v.inputs[2].default_value = (.5, .5, .5); q.l(v.outputs[0], e.inputs[0]); q.l(e.outputs[0], q.out.inputs[0]); return q.m
soli = [int(q) for q in sys.argv[sys.argv.index('--') + 2:]]
for k, f in RAMI.items():
    if soli and k not in soli: continue
    scena.vuota(); sc = scena.scheda(96, 512, 512); sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.render.image_settings.color_mode = 'RGBA'; w = bpy.data.worlds.new('Bianco'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.; c = f(); og = in_blender(c, materie.natura(), f'ramo{k}')
    scena.sole('Alto', (.3, .5, 1), 1.2, (1, 1, 1), .4); cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.
    # nel gioco il rametto sta in piedi lungo y e guarda verso z: in Blender z in alto, e lo si guarda da -y
    cam.location = (0, -5, .5); cam.rotation_euler = (math.pi / 2, 0, 0)
    for nome, m in (('colore', None), ('verso', verso())):
        if m: sc.view_settings.view_transform = 'Raw'; sc.cycles.use_denoising = False
        if m:
            for o in og.values(): o.data.materials.clear(); o.data.materials.append(m)
        sc.render.filepath = os.path.abspath(os.path.join(cart, f'{k}_{nome}.png')); bpy.ops.render.render(write_still=True)
