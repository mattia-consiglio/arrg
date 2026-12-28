"""Le materie del modello ricco, tutte procedurali: legno, tela, ferro, vetro, corda, oro."""
import bpy, math
import numpy as np

class Nodi:
    """Un po' di zucchero per scrivere un materiale in poche righe."""
    def __init__(s, nome):
        s.m = bpy.data.materials.new(nome); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes['Principled BSDF']; s.out = s.t.nodes['Material Output']
    def n(s, tipo, **kw):
        q = s.t.nodes.new('ShaderNode' + tipo)
        for k, v in kw.items():
            if k.startswith('i_'): q.inputs[k[2:].replace('_', ' ')].default_value = v
            else: setattr(q, k, v)
        return q
    def l(s, a, b): s.t.links.new(a, b); return b
    def set(s, **kw):
        for k, v in kw.items():
            i = s.b.inputs[k.replace('_', ' ')]
            if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket): s.l(v, i)
            else: i.default_value = v
    def uv(s, nome='grana'): return s.n('UVMap', uv_map=nome).outputs[0]
    def tinta(s, nome='tinta'): return s.n('Attribute', attribute_name=nome).outputs['Color']
    def math(s, op, a, b=0., c=None, clamp=False):
        q = s.n('Math', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, bpy.types.NodeSocket): s.l(v, q.inputs[i])
            else: q.inputs[i].default_value = v
        return q.outputs[0]
    def vec(s, v, scala=(1, 1, 1), dove=(0, 0, 0)):
        q = s.n('Mapping'); s.l(v, q.inputs[0]); q.inputs['Scale'].default_value = scala; q.inputs['Location'].default_value = dove; return q.outputs[0]
    def rumore(s, v, scala=5., dett=6., ruv=.6, dist=0.):
        q = s.n('TexNoise'); s.l(v, q.inputs['Vector']); q.inputs['Scale'].default_value = scala; q.inputs['Detail'].default_value = dett; q.inputs['Roughness'].default_value = ruv; q.inputs['Distortion'].default_value = dist; return q.outputs[0]
    def rampa(s, f, *tappe):
        q = s.n('ValToRGB'); s.l(f, q.inputs[0]); e = q.color_ramp.elements
        while len(e) < len(tappe): e.new(.5)
        for x, (p, c) in zip(e, tappe): x.position = p; x.color = (*c, 1) if hasattr(c, '__len__') else (c, c, c, 1)
        return q.outputs[0]
    def mescola(s, f, a, b, modo='MIX'):
        q = s.n('Mix', data_type='RGBA', blend_type=modo)
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket): s.l(v, q.inputs[i])
            else: q.inputs[i].default_value = v if i == 0 else (*v, 1) if len(v) == 3 else v
        return q.outputs[2]
    def rilievo(s, h, forza=.3, dist=.01, sopra=None):
        q = s.n('Bump'); s.l(h, q.inputs['Height']); q.inputs['Strength'].default_value = forza; q.inputs['Distance'].default_value = dist
        if sopra is not None: s.l(sopra, q.inputs['Normal'])
        return q.outputs[0]
    def xyz(s, v): q = s.n('SeparateXYZ'); s.l(v, q.inputs[0]); return q.outputs
    def posto(s): return s.n('NewGeometry').outputs['Position']
    def tasca(s, dist=.12, campioni=8):
        """Quanto un punto è chiuso tra altri: lì si raccoglie lo sporco."""
        q = s.n('AmbientOcclusion', samples=campioni); q.inputs['Distance'].default_value = dist; return q.outputs['AO']

def legno(nome='Legno', bagnato=True, scala=1., lucido=.62):
    q = Nodi(nome); uv = q.uv(); v1 = q.vec(uv, (1.1 * scala, 34 * scala, 1)); v2 = q.vec(uv, (3.5 * scala, 150 * scala, 1), (7, 3, 0))
    g1 = q.rumore(v1, 1., 5, .62, 1.1); g2 = q.rumore(v2, 1., 3, .7, .3); pos = q.posto(); macchia = q.rumore(pos, 1.3, 8, .65); usura = q.rumore(q.vec(pos, (1, 1, 3)), 2.2, 7, .6)
    c = q.tinta(); vena = q.rampa(g1, (.28, .52), (.5, .95), (.72, 1.18)); c = q.mescola(1., c, vena, 'MULTIPLY'); c = q.mescola(.8, c, q.rampa(g2, (.3, .62), (.62, 1.1)), 'MULTIPLY'); c = q.mescola(.7, c, q.rampa(macchia, (.3, .66), (.7, 1.16)), 'MULTIPLY')
    # il sole e il sale sbiancano il legno dove è più esposto
    chiaro = q.mescola(.35, q.mescola(1., c, (1.7, 1.62, 1.5), 'MULTIPLY'), (.26, .22, .17)); c = q.mescola(q.rampa(usura, (.5, 0.), (.82, .5)), c, chiaro); ao = q.tasca(); c = q.mescola(q.rampa(ao, (.25, .72), (.85, 0.)), c, (.018, .012, .008))
    r = q.math('ADD', lucido - .14, q.math('MULTIPLY', g1, .3))
    if bagnato:
        z = q.xyz(pos)[2]; onda = q.rumore(pos, 2.4, 5, .6); h = q.math('ADD', z, q.math('MULTIPLY', q.math('SUBTRACT', onda, .5), .34)); w = q.rampa(h, (.10, 1.), (.34, 0.)); c = q.mescola(w, c, q.mescola(1., c, (.40, .47, .42), 'MULTIPLY'))
        alga = q.math('MULTIPLY', q.rampa(h, (.0, 1.), (.09, 0.)), q.rampa(q.rumore(pos, 14, 6, .7), (.42, 0.), (.62, .75))); c = q.mescola(alga, c, (.035, .06, .018)); r = q.math('SUBTRACT', r, q.math('MULTIPLY', w, .32))
        # colature scure sotto portelli e ombrinali
        cola = q.rumore(q.vec(pos, (9, 9, .55)), 1., 4, .6); c = q.mescola(q.rampa(cola, (.56, 0.), (.74, .42)), c, (.02, .015, .011))
    q.set(Base_Color=c, Roughness=r, Normal=q.rilievo(q.math('ADD', g1, q.math('MULTIPLY', g2, .5)), .35, .006)); q.b.inputs['Specular IOR Level'].default_value = .38
    return q.m

def ferro():
    q = Nodi('Ferro'); p = q.posto(); n = q.rumore(p, 26, 8, .7); m = q.rumore(p, 5, 5, .6); c = q.mescola(q.rampa(n, (.52, 0.), (.72, .6)), q.tinta(), (.085, .034, .014)); c = q.mescola(q.rampa(q.tasca(.06), (.3, .6), (.9, 0.)), c, (.03, .014, .008))
    q.set(Base_Color=c, Metallic=.72, Roughness=q.math('ADD', .34, q.math('MULTIPLY', m, .34)), Normal=q.rilievo(n, .22, .004)); return q.m

def oro():
    """Legno intagliato e dorato: foglia d'oro lisa sugli spigoli, scura nelle pieghe."""
    q = Nodi('Doratura'); p = q.posto(); n = q.rumore(p, 11, 7, .68); lisa = q.rampa(n, (.6, 0.), (.74, .8)); ao = q.rampa(q.tasca(.07, 12), (.2, .85), (.85, 0.)); c = q.mescola(1., q.tinta(), (1.05, .84, .60), 'MULTIPLY'); c = q.mescola(lisa, c, (.20, .085, .03)); c = q.mescola(ao, c, (.045, .02, .008))
    q.set(Base_Color=c, Metallic=q.math('MULTIPLY', q.math('SUBTRACT', 1., lisa), .85), Roughness=q.math('ADD', .27, q.math('MULTIPLY', n, .3)), Normal=q.rilievo(n, .25, .004)); return q.m

def corda():
    q = Nodi('Corda'); u = q.xyz(q.uv()); f = q.math('SINE', q.math('ADD', q.math('MULTIPLY', u[0], .85), q.math('MULTIPLY', u[1], 3.))); n = q.rumore(q.posto(), 40, 4, .7); c = q.mescola(q.rampa(f, (.0, .7), (.5, 0.)), q.tinta(), q.mescola(1., q.tinta(), (.3, .3, .3), 'MULTIPLY')); c = q.mescola(.5, c, q.rampa(n, (.3, .6), (.7, 1.3)), 'MULTIPLY')
    q.set(Base_Color=c, Roughness=.86, Normal=q.rilievo(f, .5, .003)); return q.m

def liscio():
    q = Nodi('Tinta'); q.set(Base_Color=q.tinta(), Roughness=.8); return q.m

def vetro():
    """Vetri soffiati: verdastri, ondulati, con il cielo dentro."""
    q = Nodi('Vetro'); p = q.posto(); q.set(Base_Color=(.02, .035, .04, 1), Roughness=.07, Normal=q.rilievo(q.rumore(p, 9, 3, .5), .25, .02)); q.b.inputs['Specular IOR Level'].default_value = .9; q.b.inputs['Coat Weight'].default_value = .6; return q.m

def lume(forza=0., colore=(1., .43, .10)):
    """Candele e olio dietro un vetro: di giorno non si vede."""
    q = Nodi('Lume'); p = q.posto(); e = q.n('Emission'); q.l(q.mescola(q.rumore(p, 5, 3, .5), (colore[0], colore[1] * .7, colore[2] * .5), (colore[0], colore[1] * 1.35, colore[2] * 1.9)), e.inputs[0]); e.inputs[1].default_value = forza
    if forza: q.l(e.outputs[0], q.out.inputs[0])
    else: q.l(q.n('BsdfTransparent').outputs[0], q.out.inputs[0])
    return q.m

def teschio(px=1024):
    """Il teschio con le tibie incrociate, dipinto a mano sulla tela: copertura e chiaro dei buchi."""
    y, x = np.mgrid[0:px, 0:px]; x = (x + .5) / px * 2.6 - 1.3; y = (y + .5) / px * 2.6 - 1.3
    def el(cx, cy, rx, ry, a=0., ex=2.): c, s = math.cos(a), math.sin(a); u, v = x - cx, y - cy; p, q = (u * c + v * s) / rx, (v * c - u * s) / ry; return ((np.abs(p) ** ex + np.abs(q) ** ex) ** (1 / ex) - 1) * min(rx, ry)
    rng = np.random.RandomState(4); k = np.fft.rfft2(rng.normal(size=(px, px))); fy, fx = np.fft.fftfreq(px)[:, None] * px, np.fft.rfftfreq(px)[None] * px; r = np.hypot(fx, fy); nz = np.fft.irfft2(k * np.exp(-((r - 40) / 40) ** 2), (px, px)); nz /= nz.std()
    ossa = np.minimum.reduce([el(0, -.36, .98, .085, a, 4) for a in (.46, -.46)] + [el(sx * math.cos(.46) * .95 + ox, -.36 + sy * math.sin(.46) * .95 + oy, .135, .115, 0) for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)) for ox, oy in ((.05 * sx, .09 * sy), (.07 * sx, -.07 * sy))])
    cranio = np.minimum.reduce([el(0, .24, .56, .52), el(0, -.02, .43, .3, 0, 2.6), el(0, -.30, .30, .23, 0, 3)])
    X = np.abs(x); fuori = lambda d: np.maximum(d, -(cranio - .035)); ossa = fuori(ossa)
    occhi = np.minimum(el(.225, .12, .155, .15, .25), el(-.225, .12, .155, .15, -.25)); naso = np.minimum(el(.045, -.10, .05, .095, .35), el(-.045, -.10, .05, .095, -.35))
    denti = np.minimum.reduce([el(q * .095, -.335, .012, .085) for q in (-2, -1, 0, 1, 2)] + [el(0, -.325, .235, .013)]); cresta = el(0, .37, .012, .1, .5)
    ink = np.minimum(cranio, ossa) + nz * .003; buchi = np.minimum.reduce([occhi, naso, denti, cresta]) + nz * .002; s = .006
    cop = lambda d: np.clip(.5 - d / s, 0, 1); liso = np.clip(1. - np.maximum(0, nz - 1.3) * .35, .6, 1)
    a = np.stack([cop(ink) * liso, cop(buchi) * cop(ink), np.zeros_like(x), np.ones_like(x)], -1).astype(np.float32); im = bpy.data.images.new('Teschio', px, px, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.ravel()); im.pack(); return im

def tela(inchiostro=(.012, .012, .016)):
    q = Nodi('Tela'); u = q.uv(); X = q.xyz(u); c = q.tinta(); p = q.posto()
    # il disegno sta nella tela: segue ogni piega
    d = q.vec(q.uv('disegno'), (1 / 2.6, 1 / 2.6, 1), (.5, .5, 0)); t = q.n('TexImage', image=teschio(), extension='CLIP'); q.l(d, t.inputs[0]); k = q.n('SeparateColor'); q.l(t.outputs[0], k.inputs[0]); buco = (.80, .70, .48) if sum(inchiostro) < .4 else (.02, .02, .02)
    c = q.mescola(k.outputs[0], c, q.mescola(k.outputs[1], inchiostro, buco))
    f = q.math('ABSOLUTE', q.math('SUBTRACT', q.math('FRACT', q.math('ADD', X[0], .5)), .5)); cuc = q.rampa(f, (.0, 1.), (.020, .85), (.026, 0.)); punti = q.math('MULTIPLY', q.rampa(q.math('ABSOLUTE', q.math('SUBTRACT', f, .018)), (.0, 1.), (.004, 0.)), q.rampa(q.math('SINE', q.math('MULTIPLY', X[1], 260.)), (.3, 0.), (.6, 1.)))
    m = q.rumore(p, 1.6, 8, .62); s = q.rumore(q.vec(p, (3, 3, .7)), 1.5, 5, .6); c = q.mescola(.75, c, q.rampa(m, (.3, .68), (.68, 1.12)), 'MULTIPLY'); c = q.mescola(q.rampa(s, (.55, 0.), (.8, .30)), c, (.20, .13, .06)); c = q.mescola(q.math('MULTIPLY', cuc, .24), c, (.10, .075, .045)); c = q.mescola(q.math('MULTIPLY', punti, .5), c, (.08, .06, .04))
    tr = q.n('TexWave', wave_type='BANDS', bands_direction='X'); q.l(q.vec(u, (30, 30, 1)), tr.inputs[0]); tr.inputs['Scale'].default_value = 2.; h = q.math('ADD', q.math('MULTIPLY', cuc, 1.), q.math('ADD', q.math('MULTIPLY', q.rumore(q.vec(u, (60, 90, 1)), 1.2, 2, .5), .35), q.math('MULTIPLY', q.rumore(p, 9, 5, .6), .9)))
    nr = q.rilievo(h, .32, .008); q.set(Base_Color=c, Roughness=.9, Normal=nr); q.b.inputs['Sheen Weight'].default_value = .12
    tl = q.n('BsdfTranslucent'); q.l(q.mescola(1., c, (1., .87, .66), 'MULTIPLY'), tl.inputs[0]); q.l(nr, tl.inputs['Normal']); mx = q.n('MixShader'); mx.inputs[0].default_value = .30; q.l(q.b.outputs[0], mx.inputs[1]); q.l(tl.outputs[0], mx.inputs[2]); q.l(mx.outputs[0], q.out.inputs[0]); return q.m

def tutte(notte=False, inchiostro=(.012, .012, .016)):
    L = legno(); f = lume(7. if notte else 0.); V = vetro(); lam = lume(26., (1., .47, .13)) if notte else Nodi('Fanale')
    if not notte:
        lam.set(Base_Color=(.8, .62, .3, 1), Roughness=.12); lam.b.inputs['Transmission Weight'].default_value = .6; lam = lam.m
    return {0: liscio(), 1: L, 2: tela(inchiostro), 3: ferro(), 4: V, 5: corda(), 6: oro(), ('luci', 4): f, ('fanali', 4): lam}
