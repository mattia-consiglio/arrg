"""Costruisce una nave ricca e la fotografa.  blender -b --python ritrai.py -- categoria livello padrone cartella viste [notte] [salva=file.blend]"""
import sys, os, time, math; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [Q, os.path.join(Q, '..', 'comune')]
import bpy, numpy as np, nave, materie, scena
from forme import in_blender, rgb
a = sys.argv[sys.argv.index('--') + 1:]; cat, liv, pad, cart = a[0], int(a[1]), a[2], a[3]; viste = [v for v in a[4].split(',') if v]; notte = 'notte' in a; kw = dict(q.split('=') for q in a if '=' in q)
t = time.time(); scena.vuota(); n = nave.Nave(cat, liv, pad, True); print('costruita', round(time.time() - t, 1), 's', flush=True)
sc = scena.scheda(int(kw.get('campioni', 64)), int(kw.get('w', 1200)), int(kw.get('h', 1200)))
in_blender(n.c, materie.tutte(notte, tuple(rgb(n.col['flag'])), danno := int(kw.get('danno', 0))), 'Nave')
try:
    import dettagli; dettagli.aggiungi(n, notte)
except ImportError: pass
scena.cielo(notte, (.62, -.50, .60) if not notte else (.55, .45, .55)); scena.mare(notte=notte); print('scena', round(time.time() - t, 1), 's', flush=True)
L, P, B = n.L, n.ponte, n.B; alto = P + L * max(m['height'] for m in n.look['masts']); z = lambda q: float(n.z(q)); tt = float(n.ponte_a(0)); D = 1.
V = dict(
    gioco=((0, alto * .42, 0), (1, .816, 1), alto * 1.75), fianco=((0, alto * .46, L * .06), (1, .10, .12), max(alto * 1.32, L * 1.5)), prua=((0, alto * .44, 0), (.62, .16, 1), alto * 1.35), poppa=((0, alto * .44, 0), (.6, .22, -1), alto * 1.35), alto=((0, P, 0), (.02, 1, .05), L * 1.35),
    v_poppa=((0, (tt + .3) * .55 + .3, z(0)), (.45, .22, -1), (tt + 1.4) * 1.05), v_fianco=((B, P * .75, 0), (1, .28, .3), P * 1.5 + 1.2), v_ponte=((0, P + .3, z(.55)), (.55, .75, .45), 3.4), v_ponte2=((0, P + .4, z(.42)), (.35, .55, 1), 3.0), d_prua=((0, float(n.ponte_a(.95)), z(.95)), (.45, 1, -.55), 2.6), d_poppa=((0, float(n.ponte_a(.03)), z(.03)), (.4, 1, .7), max(2.6, B * 2.4)), v_prua=((0, P + .2, L / 2 + .2), (.75, .15, .7), P * 1.2 + 1.8), v_castello=((0, tt * .8 + .2, z(.2)), (.35, .55, 1), 2.6 + n.poppa * .35), v_albero=((0, mix_ := P + L * .42, z(max(n.look['masts'], key=lambda m: m['height'])['at'])), (.7, .15, -1), 3.6), v_vela=((0, P + L * .35, z(.6)), (.35, .1, 1), 4.2), v_sartie=((B, P + .5, z(max(n.look['masts'], key=lambda m: m['height'])['at']) - .3), (1, .25, -.25), 2.2))
if danno:
    # i focolai stanno dove li mette il gioco (BLAZES in view.ts); solo una nave molto danneggiata brucia
    import fuoco; g = max(.6, min(1.25, L / 14))
    for i, (lungo, lato) in enumerate(((.06, .35), (-.26, -.2), (.27, -.25))[: 3 if danno == 2 else 1]):
        x, zz = lato * B * 1.05, lungo * L; y = float(n.ponte_a(0)) if lungo < -.16 else P; fuoco.metti((x, y + .02, zz), (2.3 if danno == 2 else 1.3) * g, 1.75 * g, (1.57, .35, 1.57)[i], 'incendio' if danno == 2 else 'fumo', 7 + i * 31 + int(kw.get('quadro', 0)), notte, 1.2 * g, 1.2 if notte else 3.)
        if danno == 2: l = bpy.data.lights.new('Incendio', 'POINT'); l.energy = (900 if notte else 260) * g * g; l.color = (1., .40, .10); l.shadow_soft_size = .35; o = bpy.data.objects.new('Incendio', l); bpy.context.scene.collection.objects.link(o); o.location = (x, -zz, y + .9 * g); o.visible_camera = False
for v in viste: c, d, w = V[v]; scena.scatta(kw.get('pre', '') + v, c, d, w * float(kw.get('largo', 1)), cartella=cart)
if 'salva' in kw: bpy.context.preferences.filepaths.save_version = 0; bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(kw['salva']), compress=True)
