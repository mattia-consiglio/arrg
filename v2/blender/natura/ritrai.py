"""Fotografa una pianta, un animale, una roccia o un edificio (da=edifici).  blender -b --python ritrai.py -- nome seme cartella viste [notte|alba] [spento] [leggera] [salva=…] [pre= campioni= w= h= largo= terra=]"""
import sys, os, time, math, importlib; Q = os.path.dirname(os.path.abspath(__file__)); DA = next((q[3:] for q in sys.argv if q.startswith('da=')), 'natura'); sys.path[:0] = [os.path.join(Q, '..', DA), os.path.join(Q, '..', 'comune')]
import bpy, numpy as np, materie, scena
from forme import in_blender, rgb, V
from modelli import costruisci
if 'spento' in sys.argv: import opera; opera.Opera.spento = True
a = sys.argv[sys.argv.index('--') + 1:]; nome, seme, cart = a[0], int(a[1]), a[2]; viste = a[3].split(','); alba = 'alba' in a; notte = alba or 'notte' in a; kw = dict(q.split('=', 1) for q in a if '=' in q)
t = time.time(); scena.vuota(); c = costruisci(nome, 'leggera' not in a, seme, float(kw.get('posa', .12))); P = np.concatenate([p for q in c.pezzi.values() for p in q['P']]); print(nome, 'costruito', round(time.time() - t, 1), 's', sum(len(f) for q in c.pezzi.values() for f in q['F']), 'facce', flush=True)
scena.scheda(int(kw.get('campioni', 64)), int(kw.get('w', 900)), int(kw.get('h', 900))); ma = materie.natura(notte); alba and ma.__setitem__(('fuoco', 0), materie.acceso(3.)); in_blender(c, ma, nome)
lo, hi = np.percentile(P, .2, 0), np.percentile(P, 99.8, 0); ARIA = kw.get('terra') == 'aria'; lo[1] = lo[1] if ARIA else max(0, lo[1]); ctr = (lo + hi) / 2; dim = float(max(hi[1] - lo[1], hi[0] - lo[0], hi[2] - lo[2]))
sabbia = kw.get('terra') == 'sabbia'
if kw.get('terra') == 'mare': scena.mare(notte=notte, bagliore=getattr(c, 'bagliore', None) if notte else None)
elif not ARIA: scena.terreno(max(8, dim * 3), **(dict(colore=((.42, .33, .20), (.56, .46, .30))) if sabbia else {}))
scena.cielo(notte, (.62, -.50, .62) if not notte else (.9, .15, .55), alba)
for i, (x, y, z, giro, lar, prof, alt) in enumerate(getattr(c, 'fuochi', [])):
    import fuoco; fuoco.metti((x, y, z), lar, alt, giro, 'braciere', 11 + i * 23 + int(kw.get('quadro', 0)), notte and not alba, prof)
if notte and hasattr(c, 'lumi'):
    # i lumi dell'edificio: lanterne, finestre, fuochi
    for p, w, col in c.lumi: l = bpy.data.lights.new('Lume', 'POINT'); l.energy = 26 * w * (.4 if alba and col[1] < .45 else 1); l.color = col; l.shadow_soft_size = .06; o = bpy.data.objects.new('Lume', l); bpy.context.scene.collection.objects.link(o); o.location = (p[0], -p[2], p[1]); o.visible_camera = False
    # la carne della lanterna è accesa da dentro: il lume che la rappresenta illumina il resto, non lei
    carne = [o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('Carne viva')]
    if carne:
        k = bpy.data.collections.new('Senza lanterna'); [k.objects.link(o) for o in carne]
        for q in k.collection_objects: q.light_linking.link_state = 'EXCLUDE'
        for o in bpy.data.objects:
            if o.type == 'LIGHT' and o.data.type == 'POINT': o.light_linking.receiver_collection = k; o.light_linking.blocker_collection = k
    for o in bpy.data.objects:
        if ' luci ' in o.name or ' fiamma ' in o.name or ' 4' in o.name[-2:]: o.visible_shadow = False
elif notte:
    # una lanterna a olio posata lì accanto
    L = V(ctr[0] + dim * .12, .22, ctr[2] + dim * .52); l = bpy.data.lights.new('Lanterna', 'POINT'); l.energy = 9 * max(1, dim) ** 2; l.color = (1., .50, .16); l.shadow_soft_size = .05; o = bpy.data.objects.new('Lanterna', l); bpy.context.scene.collection.objects.link(o); o.location = (L[0], -L[2], L[1] + .12)
    from forme import Cantiere, VETRO, FERRO; g = Cantiere(); g.tornio(L - V(0, .2, 0), (0, 1, 0), [(.07, 0), (.075, .03), (.05, .05)], rgb(0x24262b), FERRO, 12); g.tornio(L - V(0, .15, 0), (0, 1, 0), [(.045, 0), (.055, .08), (.04, .17)], rgb(0xffd56b), VETRO, 12, tappi=False, dove='luci'); g.tornio(L + V(0, .02, 0), (0, 1, 0), [(.06, 0), (.05, .03), (.015, .07)], rgb(0x24262b), FERRO, 12); ma = {**materie.natura(), 3: materie.ferro(), ('luci', 4): materie.lume(20., vista=3.)}; [setattr(q, 'visible_shadow', False) for q in in_blender(g, ma, 'Lanterna').values()]
if notte and hasattr(c, 'fasci'):
    from mathutils import Vector
    for o_, d_, k_ in c.fasci:
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=1.5, radius2=6.2, depth=26, location=(0, 0, 0)); o = bpy.context.object; o.data.transform(__import__('mathutils').Matrix.Translation((0, 0, 13))); o.data.materials.append(materie.fascio(1.15 * k_)); o.location = (o_[0], -o_[2], o_[1]); o.rotation_euler = Vector((d_[0], -d_[2], d_[1])).to_track_quat('Z', 'Y').to_euler(); o.name = 'Fascio'
    o_ = c.fasci[0][0]; bpy.ops.mesh.primitive_uv_sphere_add(radius=3.4, location=(o_[0], -o_[2], o_[1])); o = bpy.context.object; o.data.materials.append(materie.alone(.28)); o.name = 'Alone'
    bpy.context.scene.cycles.volume_bounces = 0
OC = dict(polpo=(4, 17, 5.9, 20), kraken=(11.6, 18.6, 12.6, 14), pescatrice=(8.4, 14.2, 5.4, 8), serpente=(4.7, 31.7, 21.2, 9), squalo=(16.4, 14, 18, 10), granchio=(1, 8, 12, 16)).get(nome, (0, 0, 0, 5)); OP = V(*OC[:3]) * .2 * getattr(c, 'SCALA', 1.) + V(0, getattr(c, 'ALZA', 0), 0)
SC, AL = getattr(c, 'SCALA', 1.), getattr(c, 'ALZA', 0.)
pf = [q for (d, k), q in c.pezzi.items() if k == 44] if c.pezzi and isinstance(next(iter(c.pezzi)), tuple) else []; FP = max((p.mean(0) for q in pf for p in q['P']), key=lambda p: p @ V(.6, .3, .8), default=ctr); V_ = dict(fiore=((.45, .45, 1), .34, FP), colmo=((1, .28, .55), dim * .16, V(hi[0] - dim * .02, hi[1] - dim * .04, 0)) if nome != 'forno' else ((.8, .5, .75), 1.7, V(1.7, 4.45, 0)), occhio=((.75, .2, 1), OC[3] * .2 * 1.5, OP), profilo=((1, .15, .02), OC[3] * .2 * 1.5, OP), esca=((.55, .05, 1), 2.6 * SC, V(0, 3.6 * SC + AL, 4.7 * SC)), colata=((.45, .75, 1), 2.1, V(-2, .2, 4.4)), bocca=((.35, .22, 1), 3.2 * SC, V(0, 1.5 * SC + AL, 3.2 * SC) if nome != 'serpente' else V(0, 5. * SC, 4.6 * SC)), muso=((.85, .12, .75), 8.6 * SC, V(0, 5.5 * SC + AL, 3.4 * SC)) if nome != 'polpo' else ((.35, .30, 1), 8.5 * SC, V(0, 2.9 * SC + AL, 1.2 * SC)), gobba=((1, .35, .3), 6.5 * SC, V(-1. * SC, 2.4 * SC, -2.6 * SC)), ciglio=((.75, .2, 1), 1.3, V(2.2, 4.95, 2.9)), balani=((.8, .5, 1), 2.6, V(2.2, 6.9, .6)), chela=((1, .16, .25), 7.4, V(4.3, 2.6, 6.2)), morso=((.30, .10, 1), 5.6, V(4.1, 2.6, 7.)), nuca=((-.55, .25, -1), 9., V(0, 7., -3.)), sifone=((1, .25, .9), 1.7, V(2.3, 1.7, 2.)), cannoni=((.42, .16, 1), 3.4, V(0, 4.3, 2.4)), lanterna=((.7, .12, .75), 5.5, V(0, 14.9, 0)), sotto=((.5, -.7, .8), dim * 1.3, ctr), ingresso=((.28, .12, 1), dim * .55, V(ctr[0], lo[1] + dim * .22, hi[2] * .6)), tetto=((.7, .8, .7), dim * .42, V(ctr[0], hi[1] * .72, 0)), retro=((-.8, .45, -.8), dim * 1.3, ctr), gioco=((1, .816, 1), dim * 1.35, ctr), fianco=((.75, .16, .75), dim * 1.3, ctr), dietro=((-.8, .25, -.6), dim * 1.3, ctr), alto=((.02, 1, .05), dim * 1.4, ctr), vicino=((.8, .3, .6), dim * .42, ctr + V(0, dim * .12, 0)), chioma=((.6, .1, .8), dim * .30, V(ctr[0], hi[1] - dim * .28, hi[2] * .5)), tronco=((.8, .25, .6), dim * .30, V(0, dim * .13, 0)), lato=((1, .12, .0), dim * 1.12, ctr), davanti=((.25, .15, 1), dim * .9, ctr), testa=((.9, .2, .5), dim * .34, V(ctr[0], hi[1] - dim * .14, hi[2] - dim * .16)))
for v in viste: d, w, k = V_[v]; scena.scatta(kw.get('pre', nome + '_') + v, k, d, w * float(kw.get('largo', 1)), cartella=cart)
if 'salva' in kw: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(kw['salva']), compress=True)
