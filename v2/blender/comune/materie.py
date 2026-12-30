"""Le materie del modello ricco, tutte procedurali: legno, tela, ferro, vetro, corda, oro."""
import bpy, math, os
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
    def posto(s): return s.n('TexCoord').outputs['Object']  # legato al pezzo: se la nave dondola, venature e strappi dondolano con lei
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
    """Ghisa e ferro battuto lasciati all'aria di mare: opachi, con i pori della colata e la ruggine a chiazze, più fitta negli angoli."""
    q = Nodi('Ferro'); p = q.posto(); M = q.math; grana, pori, larga = q.rumore(p, 26, 8, .7), q.rumore(p, 95, 4, .7), q.rumore(p, 4.2, 7, .68); chiuso = q.rampa(q.tasca(.10), (.35, .55), (.9, 0.)); rug = M('MINIMUM', M('ADD', q.rampa(M('ADD', M('MULTIPLY', larga, .72), M('MULTIPLY', grana, .28)), (.53, 0.), (.68, .75)), M('MULTIPLY', chiuso, .7)), 1.); tono = q.mescola(grana, (.16, .058, .020), (.34, .135, .045))
    c = q.mescola(.7, q.tinta(), q.rampa(grana, (.3, .65), (.7, 1.3)), 'MULTIPLY'); c = q.mescola(M('MULTIPLY', rug, .80), c, tono); q.set(Base_Color=c, Metallic=M('MULTIPLY', M('SUBTRACT', 1., rug), .45), Roughness=M('ADD', M('ADD', .50, M('MULTIPLY', rug, .32)), M('MULTIPLY', M('SUBTRACT', grana, .5), .35)), Normal=q.rilievo(M('ADD', M('ADD', M('MULTIPLY', grana, .6), M('MULTIPLY', pori, .5)), M('MULTIPLY', rug, .35)), .5, .008)); return q.m

def oro(tinta=None):
    """Legno intagliato e dorato: foglia d'oro lisa sugli spigoli, scura nelle pieghe."""
    q = Nodi('Doratura'); p = q.posto(); n = q.rumore(p, 11, 7, .68); lisa = q.rampa(n, (.6, 0.), (.74, .8)); ao = q.rampa(q.tasca(.07, 12), (.2, .85), (.85, 0.)); c = q.mescola(1., tinta or q.tinta(), (1.05, .84, .60), 'MULTIPLY'); c = q.mescola(lisa, c, (.20, .085, .03)); c = q.mescola(ao, c, (.045, .02, .008))
    q.set(Base_Color=c, Metallic=q.math('MULTIPLY', q.math('SUBTRACT', 1., lisa), .85), Roughness=q.math('ADD', .27, q.math('MULTIPLY', n, .3)), Normal=q.rilievo(n, .25, .004)); return q.m

def corda():
    q = Nodi('Corda'); u = q.xyz(q.uv()); f = q.math('SINE', q.math('ADD', q.math('MULTIPLY', u[0], .85), q.math('MULTIPLY', u[1], 3.))); n = q.rumore(q.posto(), 40, 4, .7); c = q.mescola(q.rampa(f, (.0, .7), (.5, 0.)), q.tinta(), q.mescola(1., q.tinta(), (.3, .3, .3), 'MULTIPLY')); c = q.mescola(.5, c, q.rampa(n, (.3, .6), (.7, 1.3)), 'MULTIPLY')
    q.set(Base_Color=c, Roughness=.86, Normal=q.rilievo(f, .5, .003)); return q.m

def liscio():
    q = Nodi('Tinta'); q.set(Base_Color=q.tinta(), Roughness=.8); return q.m

def vetro():
    """Vetri soffiati: verdastri, ondulati, con il cielo dentro."""
    q = Nodi('Vetro'); p = q.posto(); q.set(Base_Color=(.02, .035, .04, 1), Roughness=.07, Normal=q.rilievo(q.rumore(p, 9, 3, .5), .25, .02)); q.b.inputs['Specular IOR Level'].default_value = .9; q.b.inputs['Coat Weight'].default_value = .6; return q.m

def lume(forza=0., colore=(1., .40, .08), vista=1.):
    """Candele e olio dietro un vetro: di giorno non si vede. All'occhio è ambra, e intanto illumina quello che ha intorno."""
    q = Nodi('Lume'); p = q.posto(); e = q.n('Emission'); f = q.rampa(q.rumore(p, 3.2, 4, .55), (.32, .35), (.68, 1.35)); lp = q.n('LightPath'); q.l(q.mescola(f, (colore[0], colore[1] * .62, colore[2] * .35), (colore[0], colore[1] * 1.25, colore[2] * 2.2)), e.inputs[0]); q.l(q.math('MULTIPLY', f, q.math('ADD', q.math('MULTIPLY', lp.outputs['Is Camera Ray'], vista - forza), forza)), e.inputs[1])
    if forza: q.l(e.outputs[0], q.out.inputs[0])
    else: q.l(q.n('BsdfTransparent').outputs[0], q.out.inputs[0])
    return q.m

def teschio(px=1024):
    """Il teschio con le tibie incrociate: copertura e chiaro dei buchi. È lo stesso delle navi leggere (tessere.py)."""
    import tessere
    a, b = tessere.teschio(px); q = np.stack([a, b, 0 * a, 0 * a + 1], -1).astype(np.float32); im = bpy.data.images.new('Teschio', px, px, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(q.ravel()); im.pack(); return im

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

def corteccia(palma=False):
    """La scorza: solchi lunghi e placche; quella della palma ha gli anelli delle fronde cadute."""
    q = Nodi('Scorza di palma' if palma else 'Corteccia'); u = q.uv(); X = q.xyz(u); p = q.posto(); c = q.tinta()
    if palma:
        on = q.math('ADD', q.math('MULTIPLY', X[0], 9.), q.math('MULTIPLY', q.rumore(p, 6, 4, .6), .9)); f = q.math('FRACT', on); a = q.rampa(f, (0., 0.), (.12, .9), (.8, 1.), (1., 0.)); fi = q.rumore(q.vec(u, (6, 60, 1)), 1.3, 6, .7); h = q.math('ADD', a, q.math('MULTIPLY', fi, .5)); buio = q.rampa(a, (.0, .75), (.6, 0.)); forza = .45
    else:
        w = q.rumore(q.vec(u, (2.2, 15, 1)), 1., 8, .66, 1.3); v = q.rumore(q.vec(u, (7, 34, 1), (3, 5, 0)), 1., 6, .7, .6); h = q.math('ADD', q.rampa(w, (.36, 0.), (.56, 1.)), q.math('MULTIPLY', v, .45)); buio = q.rampa(w, (.36, .85), (.52, 0.)); forza = .8
    c = q.mescola(buio, c, (.022, .014, .009)); c = q.mescola(.7, c, q.rampa(q.rumore(p, 9, 7, .7), (.3, .62), (.7, 1.25)), 'MULTIPLY'); lic = q.rampa(q.rumore(p, 3.1, 8, .7), (.56, 0.), (.68, .75)); c = q.mescola(q.math('MULTIPLY', lic, .6), c, (.30, .33, .24)); mus = q.math('MULTIPLY', q.rampa(q.rumore(p, 4.3, 7, .7), (.48, 0.), (.62, 1.)), q.rampa(q.xyz(p)[2], (.15, .8), (1.2, 0.))); c = q.mescola(mus, c, (.05, .085, .018))
    q.set(Base_Color=c, Roughness=.92, Normal=q.rilievo(h, forza, .03 if not palma else .015)); return q.m

def foglia(nome='Foglia', vene=9., lucida=.42, passa=.42):
    """Una foglia vera: opaca, con la lama che si gonfia fra le nervature, il verde che cambia da cellula a cellula, i bordi secchi, qualche macchia, il rovescio più chiaro e la luce che la attraversa. La grana è (di lato da -1 a 1, dal picciolo alla punta)."""
    q = Nodi(nome); M = q.math; X = q.xyz(q.uv()); p = q.posto(); c = q.tinta(); ax = M('ABSOLUTE', X[0]); n, fi, larga = q.rumore(p, 7, 6, .65), q.rumore(p, 150, 4, .7), q.rumore(p, 2.3, 4, .6); mid = q.rampa(ax, (.0, 1.), (.055, 0.)); storta = M('MULTIPLY', M('SUBTRACT', q.rumore(p, 26, 3, .6), .5), .16); la = M('ABSOLUTE', M('SUBTRACT', M('FRACT', M('ADD', M('SUBTRACT', M('MULTIPLY', X[1], vene), M('MULTIPLY', M('POWER', ax, 1.25), vene * .32)), storta)), .5)); lat = M('MULTIPLY', q.rampa(la, (.0, .7), (.060, 0.)), q.rampa(ax, (.55, 1.), (.95, .15))); ven = M('MAXIMUM', mid, lat); gonfia = M('MULTIPLY', q.rampa(la, (.0, 0.), (.38, 1.)), q.rampa(ax, (.0, 0.), (.25, 1.)))
    c = q.mescola(.75, c, q.rampa(n, (.3, (.62, .70, .62)), (.7, (1.26, 1.18, 1.05))), 'MULTIPLY'); c = q.mescola(.55, c, q.rampa(larga, (.35, (.78, .86, .80)), (.65, (1.22, 1.12, .82))), 'MULTIPLY'); c = q.mescola(.55, c, q.rampa(fi, (.32, .66), (.68, 1.30)), 'MULTIPLY'); c = q.mescola(M('MULTIPLY', ven, .26), c, q.mescola(1., c, (2.0, 1.75, 1.5), 'MULTIPLY')); c = q.mescola(M('MULTIPLY', M('SUBTRACT', 1., gonfia), .20), c, q.mescola(1., c, (.5, .58, .5), 'MULTIPLY'))
    # secco sul bordo e sulla punta, e le macchie di chi ci è passato sopra
    bordo = M('MULTIPLY', q.rampa(M('ADD', M('MAXIMUM', ax, M('MULTIPLY', X[1], .98)), M('MULTIPLY', M('SUBTRACT', q.rumore(p, 38, 5, .7), .5), .35)), (.90, 0.), (1.02, 1.)), q.rampa(q.rumore(p, 5.5, 3, .5), (.44, .12), (.62, .9))); c = q.mescola(bordo, c, (.17, .095, .030)); sec = M('MULTIPLY', q.rampa(q.rumore(p, 31, 5, .7), (.64, 0.), (.70, .75)), q.rampa(q.rumore(p, 4, 3, .5), (.46, 0.), (.60, 1.))); c = q.mescola(sec, c, (.15, .085, .025)); die = q.n('NewGeometry').outputs['Backfacing']; c = q.mescola(M('MULTIPLY', die, .40), c, (.17, .22, .12))
    nr = q.rilievo(M('ADD', M('ADD', M('MULTIPLY', ven, -.55), M('MULTIPLY', gonfia, .60)), M('ADD', M('MULTIPLY', n, .35), M('MULTIPLY', fi, .22))), .55, .0045); q.set(Base_Color=c, Roughness=M('ADD', lucida + .12, M('ADD', M('MULTIPLY', M('SUBTRACT', larga, .5), .5), M('ADD', M('MULTIPLY', M('SUBTRACT', fi, .5), .35), M('MULTIPLY', M('ADD', sec, bordo), .2)))), Normal=nr); q.b.inputs['Specular IOR Level'].default_value = .24; tl = q.n('BsdfTranslucent'); q.l(q.mescola(1., c, (1.25, 1.35, .50), 'MULTIPLY'), tl.inputs[0]); q.l(nr, tl.inputs['Normal']); mx = q.n('MixShader'); mx.inputs[0].default_value = passa * .85; q.l(q.b.outputs[0], mx.inputs[1]); q.l(tl.outputs[0], mx.inputs[2]); q.l(mx.outputs[0], q.out.inputs[0]); return q.m
def petalo():
    """Un petalo: velluto sottile, più scuro verso l'unghia, con le venature che si aprono a ventaglio e la luce che ci passa dentro."""
    q = Nodi('Petalo'); M = q.math; X = q.xyz(q.uv()); p = q.posto(); c = q.tinta(); n, fi = q.rumore(p, 45, 5, .65), q.rumore(p, 420, 3, .7); v = M('ABSOLUTE', M('SINE', M('ADD', M('MULTIPLY', X[0], 13.), M('MULTIPLY', M('SUBTRACT', q.rumore(p, 70, 3, .6), .5), 2.2)))); ven = M('MULTIPLY', q.rampa(v, (.0, 1.), (.30, 0.)), q.rampa(X[1], (.15, 1.), (.95, .15))); c = q.mescola(q.rampa(X[1], (.04, .85), (.40, 0.)), c, q.mescola(1., c, (.42, .10, .20), 'MULTIPLY')); c = q.mescola(M('MULTIPLY', ven, .38), c, q.mescola(1., c, (.62, .35, .48), 'MULTIPLY')); c = q.mescola(q.rampa(X[1], (.72, 0.), (1., .35)), c, q.mescola(1., c, (1.35, 1.5, 1.4), 'MULTIPLY')); c = q.mescola(.5, c, q.rampa(n, (.3, .75), (.7, 1.2)), 'MULTIPLY'); c = q.mescola(.35, c, q.rampa(fi, (.3, .7), (.7, 1.3)), 'MULTIPLY')
    nr = q.rilievo(M('ADD', M('MULTIPLY', ven, -.6), M('ADD', M('MULTIPLY', n, .5), M('MULTIPLY', fi, .3))), .45, .0012); q.set(Base_Color=c, Roughness=.86, Normal=nr); i = q.b.inputs; i['Specular IOR Level'].default_value = .14; i['Sheen Weight'].default_value = .35; i['Sheen Roughness'].default_value = .45; tl = q.n('BsdfTranslucent'); q.l(q.mescola(1., c, (1.25, 1.05, 1.05), 'MULTIPLY'), tl.inputs[0]); q.l(nr, tl.inputs['Normal']); mx = q.n('MixShader'); mx.inputs[0].default_value = .42; q.l(q.b.outputs[0], mx.inputs[1]); q.l(tl.outputs[0], mx.inputs[2]); q.l(mx.outputs[0], q.out.inputs[0]); return q.m

# quanto copre ogni tessera (come SPANS in fine.ts), quanto è ruvida e quanto sporge
PIETRE = {15: ('Muro', 2.4, 2.4, .9, .045), 16: ('Conci', 2.4, 2.4, .85, .02), 17: ('Roccia', 3.2, 3.2, .88, .12), 18: ('Intonaco', 3.6, 3.6, .92, .012), 19: ('Coppi', 1.7, 1.9, .82, .05), 20: ('Paglia', 1.6, 1.6, .8, .02), 21: ('Pelo', .5, .5, .55, .004), 22: ('Terra', 2.2, 2.2, .95, .05), 23: ('Sabbia', 3.2, 3.2, .95, .03), 24: ('Prato', 1.6, 1.6, .85, .05), 25: ('Squame', 2., 2., .32, .03), 28: ('Mattoni', 1.8, 1.8, .88, .012)}
def tessera(k, notte=False):
    """La stessa tessera della versione leggera, quattro volte più fitta, con grana, macchie e sporco in più."""
    import os, sys, subprocess, tempfile
    nome, su, sv, ruvido, alto = PIETRE[k]; cart = os.path.join(tempfile.gettempdir(), 'arrg_tessere'); f = os.path.join(cart, f'{k}_altezza.png')
    if not os.path.exists(f): subprocess.run(['python', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tessere.py'), 'grande', cart, str(k)], env={**{q: v for q, v in os.environ.items() if not q.startswith('PYTHON')}, 'TESSERA': '1536'}, check=True)
    q = Nodi(nome); p = q.posto(); v = q.vec(q.uv(), (1 / su, 1 / sv, 1)); a, b = (bpy.data.images.load(os.path.join(cart, f'{k}_{n}.png'), check_existing=True) for n in ('tinta', 'altezza')); a.colorspace_settings.name = b.colorspace_settings.name = 'Non-Color'; ta, tb = q.n('TexImage', image=a), q.n('TexImage', image=b, interpolation='Cubic'); q.l(v, ta.inputs[0]); q.l(v, tb.inputs[0])
    n, m, fi = q.rumore(p, 34, 7, .72), q.rumore(p, 1.1, 7, .62), q.rumore(p, 7, 7, .66); c = q.mescola(1., q.tinta(), q.mescola(1., ta.outputs[0], (2, 2, 2), 'MULTIPLY'), 'MULTIPLY'); c = q.mescola(.75, c, q.rampa(m, (.3, .62), (.7, 1.25)), 'MULTIPLY'); c = q.mescola(.6, c, q.rampa(n, (.3, .7), (.7, 1.22)), 'MULTIPLY')
    if k in (15, 16, 17, 18, 19, 28):
        ao = q.rampa(q.tasca(.22, 8), (.2, .75), (.85, 0.)); c = q.mescola(ao, c, (.028, .024, .018)); z = q.xyz(p)[2]; um = q.math('MULTIPLY', q.rampa(fi, (.42, 0.), (.62, .8)), q.rampa(z, (.0, 1.), (.9, 0.))); c = q.mescola(um, c, (.05, .062, .024)); cola = q.rumore(q.vec(p, (7, 7, .45)), 1., 5, .62); c = q.mescola(q.rampa(cola, (.56, 0.), (.76, .35)), c, (.055, .045, .03))
    r = q.math('ADD', ruvido - .1, q.math('MULTIPLY', fi, .2)) if k != 25 else q.math('ADD', q.rampa(q.math('ADD', q.math('MULTIPLY', m, .6), q.math('MULTIPLY', fi, .4)), (.40, .34), (.60, .72)), q.math('MULTIPLY', q.math('SUBTRACT', n, .5), .3)); h = q.math('ADD', tb.outputs[0], q.math('MULTIPLY', n, .22 if k != 25 else .06)); q.set(Base_Color=c, Roughness=r, Normal=q.rilievo(h, .75, alto)); q.b.inputs['Specular IOR Level'].default_value = .5 if k in (21, 25) else .28
    if k == 21: q.b.inputs['Sheen Weight'].default_value = .15
    if k == 25: q.b.inputs['Coat Weight'].default_value = .5; q.b.inputs['Coat Roughness'].default_value = .18
    return q.m
def pietra(nome='Pietra', cotto=False):
    """La materia di un pezzo solo: una pietra scalpellata, un mattone o un coppo, con muschio, licheni e colature."""
    q = Nodi(nome); p = q.posto(); c = q.tinta(); a, b, m, g = q.rumore(p, 9, 9, .68), q.rumore(p, 55, 6, .72), q.rumore(p, 1.2, 7, .62), q.rumore(p, 4.5, 8, .7); c = q.mescola(.8, c, q.rampa(a, (.3, .62), (.7, 1.3)), 'MULTIPLY'); c = q.mescola(.6, c, q.rampa(b, (.3, .62), (.7, 1.25)), 'MULTIPLY'); c = q.mescola(.6, c, q.rampa(m, (.3, .7), (.7, 1.2)), 'MULTIPLY')
    li = q.rampa(g, (.60, 0.), (.68, .55 if not cotto else .5)); c = q.mescola(li, c, (.34, .35, .25) if not cotto else (.30, .29, .16)); z = q.xyz(p)[2]; um = q.math('MULTIPLY', q.rampa(q.rumore(p, 6, 7, .68), (.44, 0.), (.62, .85)), q.rampa(z, (.0, 1.), (.9, 0.))); c = q.mescola(um, c, (.05, .068, .022)); cola = q.rumore(q.vec(p, (7, 7, .45)), 1., 5, .62); c = q.mescola(q.rampa(cola, (.56, 0.), (.76, .40)), c, (.05, .042, .03)); c = q.mescola(q.rampa(q.tasca(.10, 8), (.2, .85), (.85, 0.)), c, (.03, .025, .018))
    q.set(Base_Color=c, Roughness=q.math('ADD', .78, q.math('MULTIPLY', g, .2)), Normal=q.rilievo(q.math('ADD', a, q.math('MULTIPLY', b, .5)), .55 if not cotto else .35, .02 if not cotto else .008)); q.b.inputs['Specular IOR Level'].default_value = .28; return q.m
def acqua():
    q = Nodi('Acqua dolce'); p = q.posto(); q.set(Base_Color=(.35, .62, .60, 1), Roughness=.03, Normal=q.rilievo(q.rumore(p, 3, 4, .5), .12, .02)); q.b.inputs['IOR'].default_value = 1.333; q.b.inputs['Transmission Weight'].default_value = .9; return q.m
def gemma():
    q = Nodi('Gemma'); q.set(Base_Color=q.tinta(), Roughness=.02); q.b.inputs['IOR'].default_value = 1.9; q.b.inputs['Transmission Weight'].default_value = .55; q.b.inputs['Coat Weight'].default_value = 1.; return q.m
def stanza(forza=0., vista=1.5):
    """Un vetro di notte. La luce non sta sul vetro: si calcola dove lo sguardo tocca il muro in fondo alla stanza, e lì è chiara attorno al lume."""
    q = Nodi('Stanza'); M = q.math; u, v, _ = q.xyz(q.uv()); g = q.n('NewGeometry'); vm = lambda op, a, b: (lambda k: (q.l(a, k.inputs[0]), q.l(b, k.inputs[1]) if isinstance(b, bpy.types.NodeSocket) else setattr(k.inputs[1], 'default_value', b), k)[2])(q.n('VectorMath', operation=op))
    I, N = g.outputs['Incoming'], g.outputs['Normal']; T = vm('NORMALIZE', vm('CROSS_PRODUCT', N, (0, 0, -1)).outputs[0], (0, 0, 0)).outputs[0]; dz = M('MAXIMUM', M('ABSOLUTE', vm('DOT_PRODUCT', I, N).outputs['Value']), .15); tx = M('DIVIDE', vm('DOT_PRODUCT', I, T).outputs['Value'], dz); ty = M('MULTIPLY', M('DIVIDE', q.xyz(I)[2], dz), .22)  # da dentro il lume rischiara anche pavimento e tavolo: guardando dall'alto la stanza non si spegne
    def punto(prof): return M('SUBTRACT', M('PINGPONG', M('SUBTRACT', M('SUBTRACT', u, M('MULTIPLY', tx, prof)), .38), .85), 0.), M('SUBTRACT', M('SUBTRACT', v, M('MULTIPLY', ty, prof)), .34)
    def lontano(prof): a, b = punto(prof); return M('ADD', M('MULTIPLY', a, a), M('MULTIPLY', b, b))
    fondo = M('EXPONENT', M('MULTIPLY', lontano(.8), -6.5)); fiamma = M('EXPONENT', M('MULTIPLY', lontano(.4), -170.)); alone = M('EXPONENT', M('MULTIPLY', lontano(.4), -16.)); sporco = q.rampa(q.rumore(q.posto(), 9, 5, .6), (.3, .72), (.65, 1.))
    c = q.mescola(q.rampa(fondo, (.05, 0.), (.9, 1.)), (.20, .050, .010), (1., .46, .15)); lum = M('ADD', M('ADD', M('MULTIPLY', M('ADD', fondo, .22), .72), M('MULTIPLY', alone, .42)), M('MULTIPLY', fiamma, 3.)); lum = M('MULTIPLY', lum, sporco); lp = q.n('LightPath').outputs['Is Camera Ray']; e = q.n('Emission'); q.l(c, e.inputs[0]); q.l(M('MULTIPLY', lum, M('ADD', M('MULTIPLY', lp, vista - forza), forza)), e.inputs[1])
    q.l((e if forza else q.n('BsdfTransparent')).outputs[0], q.out.inputs[0]); return q.m
def limpido():
    """Vetro sottile e pulito: lascia passare la luce e riflette appena."""
    q = Nodi('Vetro limpido'); m = q.n('MixShader'); m.inputs[0].default_value = .10; q.l(q.n('BsdfTransparent').outputs[0], m.inputs[1]); b = q.n('BsdfGlossy'); b.inputs['Roughness'].default_value = .05; q.l(b.outputs[0], m.inputs[2]); q.l(m.outputs[0], q.out.inputs[0]); return q.m
def lente(notte=False):
    """La lente del faro: cristallo verdino, che di notte è piena della luce della lampada."""
    q = Nodi('Lente'); q.set(Base_Color=(.80, .92, .87, 1), Roughness=.06); i = q.b.inputs; i['Transmission Weight'].default_value = .85; i['IOR'].default_value = 1.3; i['Coat Weight'].default_value = .5
    if notte: i['Emission Color'].default_value = (1., .74, .40, 1); i['Emission Strength'].default_value = 2.2
    return q.m
def fascio(forza, raggio=.42, apre=.085, muore=11.):
    """L'aria accesa davanti alla lente. È un volume: più chiaro al centro, senza bordo, e si perde con la distanza."""
    q = Nodi('Fascio'); M = q.math; x, y, z = q.xyz(q.n('TexCoord').outputs['Object']); w = M('ADD', raggio, M('MULTIPLY', z, apre)); w2 = M('MULTIPLY', w, w); r2 = M('ADD', M('MULTIPLY', x, x), M('MULTIPLY', y, y)); d = M('EXPONENT', M('MULTIPLY', M('DIVIDE', r2, w2), -2.6)); f = M('MULTIPLY', M('DIVIDE', d, w2), M('EXPONENT', M('DIVIDE', z, -muore))); f = M('MULTIPLY', f, M('SMOOTH_MIN', M('MULTIPLY', z, 1.6), 1., .4)); v = q.n('Emission'); v.inputs[0].default_value = (1., .74, .42, 1); q.l(M('MULTIPLY', M('MAXIMUM', f, 0.), forza), v.inputs[1]); q.l(v.outputs[0], q.out.inputs['Volume']); q.t.nodes.remove(q.b); return q.m
def alone(forza, R=3.4):
    """Il bagliore attorno a una lampada fortissima."""
    q = Nodi('Alone'); M = q.math; x, y, z = q.xyz(q.n('TexCoord').outputs['Object']); r2 = M('ADD', M('ADD', M('MULTIPLY', x, x), M('MULTIPLY', y, y)), M('MULTIPLY', z, z)); k = M('MAXIMUM', M('SUBTRACT', 1., M('DIVIDE', M('SQRT', r2), R)), 0.); f = M('MULTIPLY', M('DIVIDE', 1., M('ADD', r2, .10)), M('MULTIPLY', k, k)); v = q.n('Emission'); v.inputs[0].default_value = (1., .68, .34, 1); q.l(M('MULTIPLY', f, forza), v.inputs[1]); q.l(v.outputs[0], q.out.inputs['Volume']); q.t.nodes.remove(q.b); return q.m
def acceso(forza):
    """Ciò che arde: il colore è quello del punto."""
    q = Nodi('Acceso'); e = q.n('Emission'); q.l(q.tinta(), e.inputs[0]); e.inputs[1].default_value = forza; q.l(e.outputs[0], q.out.inputs[0]); return q.m
def iride(testa=False):
    """Squame azzurre con un velo metallico: il colore è azzurro, il riflesso è verde. Dove la tinta è meno verde (il ventre) la pelle è liscia, dove è rossa (la bocca) è carne bagnata."""
    import os, tempfile
    q = Nodi('Squame cangianti della testa' if testa else 'Squame cangianti'); M = q.math; p = q.posto(); m, fi, n = q.rumore(p, 1.1, 7, .62), q.rumore(p, 8, 7, .62), q.rumore(p, 55, 5, .65); t = q.tinta(); sc = q.n('SeparateColor'); q.l(t, sc.inputs[0]); ro = M('DIVIDE', sc.outputs[0], M('ADD', sc.outputs[1], .0005)); sq = q.rampa(M('MULTIPLY', ro, .5), (.20, 1.), (.29, 0.)); carne = q.rampa(M('MULTIPLY', ro, .3), (.36, 0.), (.54, 1.))
    if testa:  # sulla testa le squame sono placche irregolari, senza una direzione
        a, b = q.n('TexVoronoi', feature='DISTANCE_TO_EDGE'), q.n('TexVoronoi'); [(q.l(p, x.inputs['Vector']), setattr(x.inputs['Scale'], 'default_value', 12.)) for x in (a, b)]; h = q.rampa(a.outputs['Distance'], (.0, 0.), (.10, .72), (.34, 1.)); cella = b.outputs['Color']
        if testa == 'placca': h = q.rampa(fi, (0., .75), (1., .85))  # ogni scaglia è già un pezzo in rilievo: qui solo grana e sporco
    else:
        tessera(25); _, su, sv, _, _ = PIETRE[25]; v = q.vec(q.uv(), (1.15 / su, 1.15 / sv, 1)); tb = q.n('TexImage', image=bpy.data.images.load(os.path.join(tempfile.gettempdir(), 'arrg_tessere', '25_altezza.png'), check_existing=True), interpolation='Cubic'); tb.image.colorspace_settings.name = 'Non-Color'; q.l(v, tb.inputs[0]); h = tb.outputs[0]; cella = q.n('TexVoronoi'); q.l(p, cella.inputs['Vector']); cella.inputs['Scale'].default_value = 9; cella = cella.outputs['Color']
    cs = q.n('SeparateColor'); q.l(cella, cs.inputs[0]); caso_ = cs.outputs[0]; grinze = q.n('TexNoise'); q.l(q.vec(p, (1, 1, 2.6)), grinze.inputs['Vector']); grinze.inputs['Scale'].default_value = 11; grinze.inputs['Detail'].default_value = 9; grinze.inputs['Distortion'].default_value = 1.; liscia = M('MULTIPLY', M('ABSOLUTE', M('SUBTRACT', grinze.outputs[0], .5)), .9)
    alt = M('ADD', M('ADD', M('MULTIPLY', h, sq), M('MULTIPLY', liscia, M('SUBTRACT', 1., sq))), M('ADD', M('MULTIPLY', n, .10), M('MULTIPLY', fi, .22))); nr = q.rilievo(alt, .60, .011 if testa else .016)
    # il colore di base: verde scuro, spento, a chiazze, con lo sporco nelle fessure e i bordi consumati più chiari
    c = q.mescola(.85, t, q.rampa(fi, (.30, .45), (.70, 1.55)), 'MULTIPLY'); c = q.mescola(q.rampa(m, (.46, 0.), (.66, .55)), c, (.018, .085, .105)); c = q.mescola(M('MULTIPLY', M('SUBTRACT', 1., q.rampa(h, (.06, 0.), (.40, 1.))), M('MULTIPLY', sq, .85)), c, (.003, .008, .007)); c = q.mescola(M('MULTIPLY', q.rampa(h, (.80, 0.), (1., .35)), sq), c, (.09, .30, .36)); c = q.mescola(M('MULTIPLY', M('MULTIPLY', caso_, .45), sq), c, (.008, .070, .110))
    ao = q.n('AmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .3; c = q.mescola(.8, c, q.rampa(ao.outputs['AO'], (.25, .22), (.95, 1.)), 'MULTIPLY')
    bagna = q.rampa(q.rumore(p, 1.7, 7, .66), (.46, 0.), (.66, 1.)); ruv = M('SUBTRACT', M('ADD', .58, M('MULTIPLY', fi, .26)), M('ADD', M('MULTIPLY', bagna, .20), M('MULTIPLY', carne, .22))); q.set(Base_Color=c, Metallic=0., Roughness=ruv, Normal=nr); i = q.b.inputs; i['Subsurface Weight'].default_value = .06; i['Subsurface Radius'].default_value = (.05, .08, .04); q.l(M('MULTIPLY', bagna, .18), i['Coat Weight']); i['Coat Roughness'].default_value = .20
    # il riflesso cangiante, steso sopra: ogni squama ha la sua inclinazione
    lw = q.n('LayerWeight'); lw.inputs[0].default_value = .5; q.l(nr, lw.inputs['Normal']); f = M('ADD', lw.outputs['Facing'], M('ADD', M('MULTIPLY', M('SUBTRACT', m, .5), .5), M('MULTIPLY', M('SUBTRACT', caso_, .5), .22))); ir = q.rampa(f, (.12, (.12, 1., .34)), (.45, (.05, 1., .42)), (.70, (.03, .85, .60)), (.90, (.05, .60, .80)))
    g = q.n('BsdfAnisotropic'); q.l(ir, g.inputs['Color']); q.l(M('ADD', .20, M('MULTIPLY', fi, .20)), g.inputs['Roughness']); q.l(nr, g.inputs['Normal']); mx = q.n('MixShader'); q.l(M('MULTIPLY', M('MULTIPLY', M('ADD', .02, M('MULTIPLY', sq, M('ADD', .06 if testa else .15, M('MULTIPLY', caso_, .12 if testa else .16)))), q.rampa(m, (.34, .55), (.62, 1.))), M('SUBTRACT', 1., carne)), mx.inputs[0]); q.l(q.b.outputs[0], mx.inputs[1]); q.l(g.outputs[0], mx.inputs[2]); q.l(mx.outputs[0], q.out.inputs[0]); return q.m
ARANCIO = os.environ.get('MEMBRANA') != 'azzurra'  # le pinne del serpente: arancioni come nel disegno di riferimento, scelte; con MEMBRANA=azzurra tornano azzurre
def velo():
    """La pelle delle pinne: sottile, tesa e semitrasparente, con le venature; contro luce si accende."""
    q = Nodi('Membrana'); M = q.math; p = q.posto(); fi, n = q.rumore(p, 7, 7, .62), q.rumore(p, 45, 5, .6); t = q.tinta(); v = q.n('TexVoronoi', feature='DISTANCE_TO_EDGE'); q.l(q.vec(p, (1, 1.7, 1)), v.inputs['Vector']); v.inputs['Scale'].default_value = 4.5; ve = q.rampa(v.outputs['Distance'], (.0, 1.), (.045, 0.)); sv = q.n('SeparateColor'); q.l(t, sv.inputs[0]); tc = t if not ARANCIO else q.mescola(q.rampa(sv.outputs[1], (.07, 0.), (.24, 1.)), t, q.rampa(sv.outputs[1], (.10, (.24, .065, .034)), (.40, (.74, .22, .105)), (.88, (1., .44, .22))))  # stessa pelle, stesso spessore: cambia solo il colore fra i raggi
    c = q.mescola(.8, tc, q.rampa(fi, (.32, .6), (.68, 1.25)), 'MULTIPLY'); c = q.mescola(M('MULTIPLY', ve, .10), c, (.14, .03, .015) if ARANCIO else (.02, .10, .16)); nr = q.rilievo(M('ADD', M('MULTIPLY', ve, .10), M('ADD', M('MULTIPLY', n, .06), M('MULTIPLY', fi, .5))), .25, .006)
    q.set(Base_Color=c, Roughness=.50, Normal=nr); q.b.inputs['Coat Weight'].default_value = .10; q.b.inputs['Coat Roughness'].default_value = .30; tl = q.n('BsdfTranslucent'); q.l(c, tl.inputs['Color']); q.l(nr, tl.inputs['Normal']); a = q.n('MixShader'); a.inputs[0].default_value = .65; q.l(q.b.outputs[0], a.inputs[1]); q.l(tl.outputs[0], a.inputs[2])
    tr = q.n('BsdfTransparent'); tr.inputs[0].default_value = (1., .66, .42, 1) if ARANCIO else (.60, .90, 1., 1); sc = q.n('SeparateColor'); q.l(t, sc.inputs[0]); sot = M('MULTIPLY', q.rampa(sc.outputs[1], (.05, .0), (.35, .12), (.60, .44), (.88, .62)), M('SUBTRACT', 1., M('MULTIPLY', ve, .14))); b = q.n('MixShader'); q.l(sot, b.inputs[0]); q.l(a.outputs[0], b.inputs[1]); q.l(tr.outputs[0], b.inputs[2]); q.l(b.outputs[0], q.out.inputs[0]); return q.m
def dente():
    """Avorio: venature lungo il dente, macchie alla radice, un po' di luce che passa in punta."""
    q = Nodi('Dente'); M = q.math; p = q.posto(); fi, a = q.rumore(q.vec(p, (1, .18, 1)), 26, 6, .6), q.rumore(p, 6, 7, .65); c = q.mescola(.7, q.tinta(), q.rampa(fi, (.32, .62), (.66, 1.15)), 'MULTIPLY'); c = q.mescola(q.rampa(a, (.52, 0.), (.72, .32)), c, (.30, .23, .13)); q.set(Base_Color=c, Roughness=M('ADD', .26, M('MULTIPLY', a, .30)), Normal=q.rilievo(fi, .25, .005)); i = q.b.inputs; i['Subsurface Weight'].default_value = .22; i['Subsurface Radius'].default_value = (.06, .04, .02); i['Coat Weight'].default_value = .2; return q.m
def osso():
    """Placche d'osso vecchio: opache, ruvide, con venature e sporco nelle fessure. Nessun velo d'acqua."""
    q = Nodi('Osso'); M = q.math; p = q.posto(); a, b, n = q.rumore(p, 5, 7, .65), q.rumore(q.vec(p, (1, .3, 1)), 24, 6, .62), q.rumore(p, 60, 5, .65); c = q.mescola(.8, q.tinta(), q.rampa(b, (.30, .60), (.70, 1.12)), 'MULTIPLY'); c = q.mescola(q.rampa(a, (.50, 0.), (.72, .5)), c, (.16, .13, .07)); q.set(Base_Color=c, Roughness=M('ADD', .80, M('MULTIPLY', b, .15)), Normal=q.rilievo(M('ADD', M('MULTIPLY', b, .7), M('ADD', M('MULTIPLY', n, .25), M('MULTIPLY', a, .3))), .55, .010)); q.b.inputs['Specular IOR Level'].default_value = .22; return q.m
def fuso(forza=1.):
    """Ferro che scorre o si raffredda: vene chiare e, sopra, isole di crosta scura."""
    q = Nodi('Ferro fuso'); M = q.math; p = q.posto(); a, b = q.rumore(p, 5, 7, .6), q.rumore(p, 22, 5, .6); v = q.rampa(M('ADD', M('MULTIPLY', a, .72), M('MULTIPLY', b, .28)), (.40, .10), (.60, 1.)); e = q.n('Emission'); q.l(q.mescola(1., q.tinta(), q.mescola(v, (.55, .16, .06), (1., 1., 1.)), 'MULTIPLY'), e.inputs[0]); q.l(M('MULTIPLY', v, forza), e.inputs[1]); q.l(e.outputs[0], q.out.inputs[0]); return q.m
def viscida(guscio=False):
    """Pelle bagnata di mostro: pori, vene, macchioline di colore, pieghe più scure e un velo d'acqua sopra."""
    q = Nodi('Guscio' if guscio else 'Pelle viscida'); p = q.posto(); a, b, m = q.rumore(p, 9, 7, .62), q.rumore(p, 42, 5, .6), q.rumore(p, 2.2, 6, .6); c = q.mescola(.7, q.tinta(), q.rampa(a, (.32, .45), (.68, 1.3)), 'MULTIPLY'); c = q.mescola(.6, c, q.rampa(m, (.35, .55), (.65, 1.25)), 'MULTIPLY')
    v = q.n('TexVoronoi'); q.l(p, v.inputs['Vector']); v.inputs['Scale'].default_value = 34 if not guscio else 22; mac = q.math('MULTIPLY', q.rampa(v.outputs['Distance'], (.22, 1.), (.38, 0.)), q.rampa(q.rumore(p, 5, 4, .6), (.42, 0.), (.60, 1.))); c = q.mescola(q.math('MULTIPLY', mac, .55), c, (.10, .035, .05)); chi = q.rampa(q.rumore(p, 6.5, 3, .5), (.62, 0.), (.72, 1.)); c = q.mescola(q.math('MULTIPLY', chi, .22), c, (.85, .70, .62))
    ao = q.n('AmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .35; c = q.mescola(.85, c, q.rampa(ao.outputs['AO'], (.25, (.28, .16, .18)), (.95, (1, 1, 1))), 'MULTIPLY')
    # la lucidità cambia da zona a zona: asciutta e opaca in alto, bagnata a chiazze, lucida solo vicino all'acqua. E un rilievo vero: pieghe, pori, grinze
    M = q.math; z = q.xyz(p)[2]; chiazze = q.rampa(q.rumore(p, 1.5, 7, .66), (.50, 0.), (.66, 1.)); riva = q.rampa(M('ADD', M('MULTIPLY', z, .45), M('MULTIPLY', q.rumore(p, 2.6, 5, .6), .5)), (.42, 1.), (.85, 0.)); bagna = M('MINIMUM', M('ADD', M('MULTIPLY', chiazze, .62), riva), 1.); poro = q.rampa(v.outputs['Distance'], (.0, 0.), (.45, 1.)); grinze = q.n('TexNoise'); q.l(q.vec(p, (1, 1, 3.2)), grinze.inputs['Vector']); grinze.inputs['Scale'].default_value = 6.5; grinze.inputs['Detail'].default_value = 9; grinze.inputs['Distortion'].default_value = .8; solco = M('ABSOLUTE', M('SUBTRACT', grinze.outputs[0], .5))
    ruv = M('ADD', M('SUBTRACT', .74 if not guscio else .62, M('MULTIPLY', bagna, .40 if not guscio else .32)), M('MULTIPLY', M('SUBTRACT', b, .5), .5 if not guscio else .25)); h = M('ADD', M('ADD', M('MULTIPLY', a, .8), M('MULTIPLY', b, .4 if not guscio else .12)), M('ADD', M('MULTIPLY', poro, .30), M('MULTIPLY', M('MINIMUM', solco, .10), 4.)))
    q.set(Base_Color=q.mescola(M('MULTIPLY', bagna, .35), c, q.mescola(1., c, (.6, .6, .6), 'MULTIPLY')), Roughness=ruv, Normal=q.rilievo(h, .75 if not guscio else .5, .032)); i = q.b.inputs; i['Specular IOR Level'].default_value = .45; i['Subsurface Weight'].default_value = 0. if guscio else .06; i['Subsurface Radius'].default_value = (.10, .04, .03); q.l(M('MULTIPLY', bagna, .36), i['Coat Weight']); q.l(M('ADD', .16, M('MULTIPLY', b, .3)), i['Coat Roughness']); return q.m
def molle(rete=True, scala=1., scuro=1.):
    """Pelle di polpo o di pesce senza squame: liscia e tesa, con la rete scura fra una macchia e l'altra, i puntini di colore e un velo d'acqua a chiazze."""
    q = Nodi('Pelle molle' if rete else 'Pelle di pesce'); M = q.math; p = q.posto(); a, b, m = q.rumore(p, 6, 5, .55), q.rumore(p, 60, 4, .6), q.rumore(p, 1.6, 5, .55)
    s = q.n('VectorMath', operation='ADD'); q.l(p, s.inputs[0]); nz = q.n('TexNoise'); q.l(p, nz.inputs['Vector']); nz.inputs['Scale'].default_value = 5.; k = q.n('VectorMath', operation='SCALE'); q.l(nz.outputs['Color'], k.inputs[0]); k.inputs['Scale'].default_value = .12; q.l(k.outputs[0], s.inputs[1])
    def maglia(scala): v = q.n('TexVoronoi', feature='DISTANCE_TO_EDGE'); q.l(s.outputs[0], v.inputs['Vector']); v.inputs['Scale'].default_value = scala; return v.outputs['Distance']
    g, f = maglia(6.5 * scala), maglia(26 * scala); forte = q.rampa(m, (.36, .25 if rete else .0), (.62, 1. if rete else .35))
    c = q.mescola(.55, q.tinta(), q.rampa(m, (.35, .62), (.66, 1.30)), 'MULTIPLY'); c = q.mescola(.45, c, q.rampa(a, (.34, .60), (.66, 1.28)), 'MULTIPLY')
    c = q.mescola(M('MULTIPLY', q.rampa(g, (.0, 1.), (.13, 0.)), M('MINIMUM', M('MULTIPLY', M('ADD', forte, .35 * (scuro - 1.)), .72 * scuro), .92)), c, q.mescola(1., c, (.24, .16, .22) if scuro == 1. else (.10, .07, .06), 'MULTIPLY')); c = q.mescola(M('MULTIPLY', q.rampa(f, (.0, 1.), (.16, 0.)), M('MULTIPLY', forte, .34)), c, q.mescola(1., c, (.40, .30, .36), 'MULTIPLY'))
    c = q.mescola(M('MULTIPLY', q.rampa(g, (.22, 0.), (.42, 1.)), .30), c, q.mescola(1., c, (1.9, 1.75, 1.7), 'MULTIPLY'))
    ao = q.n('AmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .30; c = q.mescola(.7, c, q.rampa(ao.outputs['AO'], (.25, (.34, .20, .22)), (.95, (1, 1, 1))), 'MULTIPLY')
    bagna = q.rampa(q.rumore(p, 1.3, 5, .6), (.46, 0.), (.68, 1.)); h = M('ADD', M('ADD', M('MULTIPLY', q.rampa(g, (.0, 0.), (.30, 1.)), .24 if rete else .06), M('MULTIPLY', q.rampa(f, (.0, 0.), (.30, 1.)), .05)), M('ADD', M('MULTIPLY', a, .30), M('MULTIPLY', b, .05)))
    q.set(Base_Color=c, Roughness=M('SUBTRACT', M('ADD', .52, M('MULTIPLY', M('SUBTRACT', b, .5), .25)), M('MULTIPLY', bagna, .20)), Normal=q.rilievo(h, .50, .030)); i = q.b.inputs; i['Specular IOR Level'].default_value = .45; i['Subsurface Weight'].default_value = .12; i['Subsurface Radius'].default_value = (.12, .05, .04); q.l(M('MULTIPLY', bagna, .30), i['Coat Weight']); i['Coat Roughness'].default_value = .22; return q.m
def gengiva():
    """Carne bagnata della bocca: con le venuzze e le papille in rilievo."""
    q = Nodi('Gengiva'); p = q.posto(); vo = q.n('TexVoronoi'); q.l(p, vo.inputs['Vector']); vo.inputs['Scale'].default_value = 30; pap = q.rampa(vo.outputs['Distance'], (.05, 1.), (.55, 0.)); a, b = q.rumore(p, 7, 6, .6), q.rumore(p, 38, 4, .6); c = q.mescola(.6, q.tinta(), q.rampa(a, (.34, .62), (.66, 1.3)), 'MULTIPLY'); q.set(Base_Color=c, Roughness=q.rampa(b, (.3, .24), (.7, .42)), Normal=q.rilievo(q.math('ADD', q.math('MULTIPLY', a, .8), q.math('ADD', q.math('MULTIPLY', b, .35), q.math('MULTIPLY', pap, .28))), .6, .025)); i = q.b.inputs; i['Subsurface Weight'].default_value = .22; i['Subsurface Radius'].default_value = (.10, .03, .03); i['Coat Weight'].default_value = .45; i['Coat Roughness'].default_value = .20; return q.m
def bulbo():
    q = Nodi('Occhio'); q.set(Base_Color=q.tinta(), Roughness=.22); i = q.b.inputs; i['Coat Weight'].default_value = 1.; i['Coat Roughness'].default_value = .02; i['Subsurface Weight'].default_value = .1; i['Subsurface Radius'].default_value = (.03, .02, .02); return q.m
def suolo():
    """Sabbia, erba e terra: il colore viene dal modello, qui si aggiungono i granelli, le zolle e il bagnato vicino al mare."""
    q = Nodi('Suolo'); p = q.posto(); a, b, m = q.rumore(p, 14, 8, .7), q.rumore(p, 160, 3, .7), q.rumore(p, 1.6, 6, .6); c = q.mescola(.8, q.tinta(), q.rampa(b, (.3, .68), (.7, 1.28)), 'MULTIPLY'); c = q.mescola(.7, c, q.rampa(a, (.3, .72), (.7, 1.2)), 'MULTIPLY'); c = q.mescola(.5, c, q.rampa(m, (.35, .75), (.65, 1.2)), 'MULTIPLY'); y = q.xyz(p)[2]; q.set(Base_Color=c, Roughness=q.rampa(q.math('ADD', y, q.math('MULTIPLY', m, .08)), (.05, .10), (.16, .95)), Normal=q.rilievo(q.math('ADD', a, q.math('MULTIPLY', b, .25)), .55, .03)); return q.m
def gelatina(campana=False):
    """Il corpo della medusa: quasi acqua, colorata. Di notte la luce nasce azzurra nelle strisce chiare (i canali della campana) e la pelle trasparente la sparge attorno; orlo e tentacoli brillano meno, il resto si vede appena."""
    def fai(notte):
        q = Nodi('Gelatina'); c = q.tinta(); p = q.posto(); q.set(Base_Color=c, Roughness=.12, Normal=q.rilievo(q.rumore(p, 7, 4, .5), .15, .01), Emission_Color=c); i = q.b.inputs; i['IOR'].default_value = 1.12; i['Transmission Weight'].default_value = .86; i['Subsurface Weight'].default_value = .25; i['Subsurface Radius'].default_value = (.12, .2, .22); i['Coat Weight'].default_value = .6; i['Emission Strength'].default_value = .05
        if notte:
            M = q.math; ch = q.n('SeparateColor'); q.l(c, ch.inputs[0]); nube = q.rampa(q.rumore(p, 1.1, 5, .6), (.32, .38), (.68, 1.)); grumi = q.rampa(q.rumore(p, 7., 6, .7), (.36, .40), (.66, 1.4))  # le cellule di luce stanno a grumi, non sono una vernice
            if campana:
                # la grana della campana dice dove siamo: giro e discesa. Il filo del canale è vivo, attorno la luce si perde piano
                u, w, _ = q.xyz(q.uv()); giro = M('COSINE', M('MULTIPLY', u, 32 / .9)); w = M('DIVIDE', w, 1.2); a = M('ADD', M('MULTIPLY', giro, .5), .5); scende = q.rampa(w, (.22, 0.), (.62, 1.), (.96, .85))
                filo = M('MULTIPLY', M('POWER', a, 11.), .62); velo_ = M('ADD', M('MULTIPLY', M('POWER', a, 2.2), .24), .05); luce = M('MULTIPLY', M('MULTIPLY', M('ADD', M('MULTIPLY', filo, grumi), velo_), scende), nube)
            else: luce = M('MULTIPLY', M('MULTIPLY', M('MINIMUM', M('MULTIPLY', M('MAXIMUM', M('SUBTRACT', ch.outputs[1], .03), 0.), 1.1), .32), grumi), nube)
            q.set(Emission_Color=q.mescola(M('MINIMUM', M('MULTIPLY', luce, 1.15), 1.), (.008, .10, .60), (.11, .56, 1.)), Emission_Strength=M('ADD', .022, M('MULTIPLY', luce, 1.35)))
        return q.m
    return fai
def carne_viva(notte=False):
    """La lanterna della pescatrice: tessuto velato, umido e pieno di vene. La luce viene dai batteri in fondo al bulbo: si vede attraverso la carne, più forte dove lo sguardo entra dritto, e si spegne sotto la pelle scura."""
    q = Nodi('Carne viva'); M = q.math; p = q.posto(); c = q.tinta(); a, b = q.rumore(p, 13, 7, .64), q.rumore(p, 60, 4, .65); c = q.mescola(.65, c, q.rampa(a, (.3, (.36, .50, .58)), (.68, (1.02, 1.14, 1.16))), 'MULTIPLY'); r1, r2 = (M('ABSOLUTE', M('SUBTRACT', q.rumore(q.vec(p, (1, 1, .42), (k, 0, 0)), sc, 3, .5, 1.6), .5)) for sc, k in ((3.2, 0), (6.5, 3))); vena = M('MAXIMUM', q.rampa(r1, (.0, .80), (.030, 0.)), q.rampa(r2, (.0, .42), (.022, 0.))); c = q.mescola(vena, c, (.012, .055, .075)); h = M('ADD', M('ADD', M('MULTIPLY', a, .5), M('MULTIPLY', b, .22)), M('MULTIPLY', vena, .45)); nr = q.rilievo(h, .38, .010)
    ch = q.n('SeparateColor'); q.l(q.tinta(), ch.inputs[0]); lume_ = M('POWER', M('MAXIMUM', M('SUBTRACT', ch.outputs[2], .10), 0.), 2.4); lw = q.n('LayerWeight'); lw.inputs[0].default_value = .5; fondo = M('POWER', M('SUBTRACT', 1., lw.outputs['Facing']), 1.5); forza = M('MULTIPLY', M('MULTIPLY', lume_, M('ADD', .12, fondo)), M('MULTIPLY', M('SUBTRACT', 1., M('MULTIPLY', vena, .72)), M('ADD', .45, M('MULTIPLY', a, 1.1))))
    q.set(Base_Color=c, Roughness=M('ADD', .34, M('MULTIPLY', b, .30)), Normal=nr, Emission_Color=q.mescola(M('MINIMUM', M('MULTIPLY', forza, 1.3), 1.), (.0, .34, .42), (.10, 1., .74)), Emission_Strength=M('MULTIPLY', forza, 4.2 if notte else .8)); i = q.b.inputs; i['Subsurface Weight'].default_value = .85; i['Subsurface Radius'].default_value = (.04, .12, .10); i['Specular IOR Level'].default_value = .38; i['Coat Weight'].default_value = .18; i['Coat Roughness'].default_value = .22
    return q.m
def crine():
    q = Nodi('Crine'); u = q.uv(); n = q.rumore(q.vec(u, (60, 1.5, 1)), 1., 3, .6); q.set(Base_Color=q.mescola(1., q.tinta(), q.rampa(n, (.3, .6), (.7, 1.4)), 'MULTIPLY'), Roughness=.42); q.b.inputs['Specular IOR Level'].default_value = .5; return q.m
class Pigro(dict):
    """Le materie si preparano solo quando un modello le usa."""
    def __init__(s, fare): s.fare = fare
    def __contains__(s, k): return k in s.fare
    def __missing__(s, k): s[k] = v = s.fare[k](); return v
    def get(s, k, d=None): return s[k] if k in s.fare else d
def natura(notte=False):
    f = foglia(); d = {k: (lambda m=m: m) for k, m in _piante(f).items()}; d.update({k: (lambda k=k: tessera(k)) for k in PIETRE}); d.update({2: lambda: tela(), 3: ferro, 4: vetro, 5: corda, 6: oro, 26: crine, 32: pietra, 33: lambda: pietra('Cotto', True), 29: viscida, 45: molle, 46: lambda: molle(False), 47: gengiva, 49: iride, 50: velo, 52: lambda: iride(True), 55: lambda: iride('placca'), 56: osso, 53: dente, 51: lambda: molle(True, .62, 2.7), 37: bulbo, 39: suolo, 38: lambda: viscida(True), 34: acqua, 35: gemma, 36: lambda: gelatina()(notte), 54: lambda: gelatina(True)(notte), 43: lambda: carne_viva(notte), 44: petalo, ('luci', 40): lambda: stanza(3. if notte else 0., vista=1.8), 41: limpido, 42: lambda: lente(notte), ('luci', 0): lambda: acceso(1.5 if notte else .5), ('luci', 4): lambda: lume(10. if notte else 0., vista=1.8), ('fuoco', 48): lambda: fuso(5.), ('fuoco', 0): lambda: acceso(7. if notte else 2.6), ('fiamma', 0): lambda: acceso(12. if notte else 3.6)}); return Pigro(d)
def _piante(f):
    ago = foglia('Ago', 1., .5, .25); return {0: liscio(), 1: legno(bagnato=False), 8: f, 9: ago, 10: foglia('Fronda', 1.2, .45, .35), 11: f, 12: foglia('Erba', 1., .55, .4), 13: corteccia(), 14: corteccia(True)}

def ferita(m, stoffa, forza):
    """I danni della battaglia su una materia già fatta: vele strappate con l'orlo bruciato, legno sfondato dalle palle, schegge chiare attorno al foro e fuliggine."""
    q = Nodi.__new__(Nodi); q.m = m; q.t = m.node_tree; q.b = q.t.nodes['Principled BSDF']; q.out = q.t.nodes['Material Output']; M = q.math; p = q.posto(); bc = q.b.inputs['Base Color']; c = bc.links[0].from_socket; a, b = q.rumore(p, .85, 3, .5), q.rumore(p, 4.5, 6, .72)
    if stoffa:
        s_ = M('ADD', M('MULTIPLY', a, .74), M('MULTIPLY', b, .26)); sg = .66 - .115 * forza; buco = q.rampa(s_, (sg, 0.), (sg + .004, 1.)); arso = q.rampa(s_, (sg - .05 - .03 * forza, 0.), (sg - .004, 1.)); c = q.mescola(arso, c, (.010, .007, .005)); c = q.mescola(q.rampa(s_, (sg - .13, 0.), (sg - .04, .6)), c, (.13, .07, .03)); q.l(c, bc); v = q.out.inputs[0].links[0].from_socket; mx = q.n('MixShader'); q.l(buco, mx.inputs[0]); q.l(v, mx.inputs[1]); q.l(q.n('BsdfTransparent').outputs[0], mx.inputs[2]); q.l(mx.outputs[0], q.out.inputs[0]); return m
    v = q.n('TexVoronoi'); v.inputs['Scale'].default_value = .95; v.inputs['Randomness'].default_value = .75; x_, y_, z_ = q.xyz(p); vv = q.n('CombineXYZ'); q.l(M('MULTIPLY', M('SIGN', x_), 30.), vv.inputs[0]); q.l(y_, vv.inputs[1]); q.l(z_, vv.inputs[2]); q.l(vv.outputs[0], v.inputs['Vector']); nx = M('ABSOLUTE', q.xyz(q.n('NewGeometry').outputs['Normal'])[0]); k = q.n('SeparateColor'); q.l(v.outputs['Color'], k.inputs[0]); d = M('ADD', M('ADD', M('DIVIDE', v.outputs['Distance'], .95), M('MULTIPLY', M('SUBTRACT', b, .5), .30)), M('ADD', M('MULTIPLY', M('GREATER_THAN', k.outputs[0], .16 + .30 * forza), 9.), M('MULTIPLY', M('LESS_THAN', nx, .45), 9.)))
    foro = q.rampa(d, (.13, 1.), (.15, 0.)); schegge = q.rampa(d, (.14, 0.), (.16, 1.), (.21, .8), (.26, 0.)); nero = q.rampa(d, (.16, .92), (.55, 0.)); sporco = M('MULTIPLY', q.rampa(M('ADD', M('MULTIPLY', a, .6), M('MULTIPLY', b, .4)), (.46, 0.), (.64, .85)), forza)
    c = q.mescola(M('MAXIMUM', nero, sporco), c, (.016, .012, .010)); c = q.mescola(M('MULTIPLY', schegge, .85), c, q.mescola(b, (.20, .10, .045), (.62, .40, .20))); c = q.mescola(foro, c, (.002, .0015, .001)); q.l(c, bc); n0 = q.b.inputs['Normal'].links; q.l(q.rilievo(M('ADD', M('MULTIPLY', foro, -1.), M('MULTIPLY', M('MULTIPLY', schegge, b), 1.2)), .9, .05, n0[0].from_socket if n0 else None), q.b.inputs['Normal']); r = q.b.inputs['Roughness']; r0 = r.links[0].from_socket if r.links else r.default_value; q.l(M('MAXIMUM', r0, M('MULTIPLY', M('MAXIMUM', M('MAXIMUM', nero, sporco), foro), .96)), r); return m
def tutte(notte=False, inchiostro=(.012, .012, .016), danno=0):
    L = legno(); f = stanza(7. if notte else 0., vista=2.6); V = vetro(); lam = lume(75., (1., .45, .11), 3.2) if notte else Nodi('Fanale')
    if not notte:
        lam.set(Base_Color=(.8, .62, .3, 1), Roughness=.12); lam.b.inputs['Transmission Weight'].default_value = .6; lam = lam.m
    te = tela(inchiostro)
    if danno: ferita(L, False, (0, .4, 1.)[danno]); ferita(te, True, (0, .4, 1.)[danno])
    return {0: liscio(), 1: L, 2: te, 3: ferro(), 4: V, 5: corda(), 6: oro(), ('luci', 4): f, ('accesi', 4): lume(9. if notte else 0., vista=1.7), ('fanali', 4): lam}
