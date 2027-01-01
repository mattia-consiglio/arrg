"""L'icona dell'app: una nave pirata col teschio sulla vela. Con `giorno` è al sole sul mare turchese; senza, è di notte davanti alla luna.
blender -b --python icona.py -- cartella [w=512] [campioni=48] [respiro=1.5] [strati] [fili=12]    [giorno] [video]    (senza `video` lavora sul processore, così la scheda resta libera)
L'icona di adesso: giorno video strati w=1620 campioni=128 respiro=1.5 largo=12.1 giro=-32 china=5 x=.85 acqua=.38 onda=.13 chiaro=.5
`respiro` allarga il campo senza spostare la camera: con 1.5 i due terzi centrali sono l'icona quadrata e il resto è il margine che Android ritaglia.
`strati` scrive anche lo sfondo senza la nave (che però lascia luce e riflesso sul mare) e la nave da sola, trasparente."""
import sys, os, math; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [Q, os.path.join(Q, '..', 'comune')]
import bpy, numpy as np, nave, materie, scena
from mathutils import Vector as Vc, Matrix
from materie import Nodi
from forme import in_blender, rgb
a = sys.argv[sys.argv.index('--') + 1:]; cart = os.path.abspath(a[0]); kw = dict(q.split('=') for q in a if '=' in q); W = int(kw.get('w', 512)); G = lambda k, d: float(kw.get(k, d))
LIV = int(kw.get('livello', 4)); GIORNO = 'giorno' in a
# da piccola si legge solo ciò che è grande: un albero, poche vele chiare, il teschio
nave.DATI['aspetti'][LIV - 1].update(pattern=kw.get('vela', 'plain'), jibs=0, masts=[dict(at=G('at', .56), height=G('albero', .62), rig='square', sails=int(kw.get('vele', 1)))])
import tessere; tes = tessere.teschio; tessere.teschio = lambda px=1024: tes(px, False)  # nell'icona il teschio è dipinto di fresco: niente graffi né buchi
INK = rgb(nave.DATI['colori']['player']['flagship']['flag'])
if GIORNO: nave.DATI['colori']['player']['flagship'].update(flag=0xc8281c, sail=0xfff4dc); nave.DATI['aspetti'][LIV - 1]['hull'].update(wood=0xb4602c, plank=0xa04e22, band=0xc8281c, trim=0xf2b632)  # legno caldo, fascia rossa, filetti d'oro
vela0 = nave.Nave.vela  # e il teschio più grande che nel gioco
def vela(s, nome, posto, legata, vento, agio, n, alto, pancia, disegno=None, **k):
    g = G('teschio', 1.32); return vela0(s, nome, posto, legata, vento, agio, n, alto, pancia, disegno and (lambda x, y, f=disegno[0]: tuple(q / g for q in f(x, y)), disegno[1]), **k)
nave.Nave.vela = vela; nave.Nave.stragli = lambda s: None  # le cime davanti al teschio da piccole sono solo graffi
scena.vuota(); n = nave.Nave('flagship', LIV, 'player', True); sc = scena.scheda(int(kw.get('campioni', 48)), W, int(kw.get('h', W)))
sc.cycles.device = 'GPU' if 'video' in a else 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(kw.get('fili', 12)); sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.denoising_use_gpu = False
prima = set(bpy.data.objects); in_blender(n.c, materie.tutte(not GIORNO, tuple(INK), 0), 'Nave'); della_nave = [o for o in bpy.data.objects if o not in prima]
for o in della_nave:
    if 'corta' in kw: o.matrix_world = Matrix.Diagonal((1, G('corta', 1), 1, 1)) @ o.matrix_world  # la navicella della barra: scafo più corto, così la vela si legge da piccola
    if 'bandiere' in o.name: o.visible_shadow = False  # la sua ombra sulla vela sembrava uno strappo
for mt in {k for o in della_nave for k in o.data.materials if k and k.name.startswith('Tela')}:  # e niente macchie sul teschio
    for q in mt.node_tree.nodes:
        if q.type == 'MIX' and any(k.type == 'RGBA' and not k.is_linked and abs(k.default_value[0] - .20) < .001 and abs(k.default_value[1] - .13) < .001 for k in q.inputs):
            for l in list(q.inputs[0].links): mt.node_tree.links.remove(l)
            q.inputs[0].default_value = 0; print('macchie tolte')
C = lambda x, y, z: Vc((x, -z, y)); yaw, pitch = math.radians(G('giro', 28)), math.radians(G('china', 3)); d = (math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch))
if GIORNO:
    # sole alto davanti, un poco di lato: la vela è chiara e lo scafo ha colore; il cielo pieno e l'acqua turchese staccano la nave anche da piccola
    s_ = Vc((math.cos(yaw), 0, -math.sin(yaw))) * G('sole', 1); scena.cielo(False, (d[0] * .8 - s_.x * .45, -(d[2] * .8 - s_.z * .45), .60)); mare = scena.mare(onda=G('onda', .10))
    w = sc.world.node_tree; r = next(q for q in w.nodes if q.type == 'VALTORGB'); [setattr(e, 'color', (*c, 1)) or setattr(e, 'position', p) for e, (p, c) in zip(r.color_ramp.elements, [(0., (.30, .72, .90)), (.03, (.12, .50, .86)), (.16, (.012, .20, .66)), (.7, (.012, .12, .48))])]; w.nodes['Background'].inputs[1].default_value = 1.; sc.view_settings.exposure = G('chiaro', .35); sc.view_settings.look = kw.get('tono', 'AgX - Medium High Contrast')
    b = next(q for q in mare.data.materials[0].node_tree.nodes if q.type == 'BSDF_PRINCIPLED').inputs; b['Base Color'].default_value = (.0, .20, .24, 1); b['Emission Color'].default_value = (.0, .26, .32, 1); b['Emission Strength'].default_value = G('acqua', .5); b['Roughness'].default_value = .12
else: scena.cielo(True, (-d[0] * .8 + .55, .55, -d[2] * .8)); mare = scena.mare(notte=True, onda=.12)
alto = n.ponte + n.L * max(m['height'] for m in n.look['masts'])
def lume(p, en, r=.12, col=(1., .42, .10)):
    l = bpy.data.lights.new('Lume', 'POINT'); l.energy = en; l.color = col; l.shadow_soft_size = r; o = bpy.data.objects.new('Lume', l); sc.collection.objects.link(o); o.location = C(*p); o.visible_camera = o.visible_glossy = False; return o
F = G('fuoco', 2.4); m = next(q for q in n.look['masts'] if q['rig'] == 'square'); z = float(n.z(m['at'])); P = n.ponte
for x in () if GIORNO else (-.7, .7): lume((x, P + 1.5, z - .9), 240 * F); lume((x, P + 3.3, z - .8), 300 * F)
if not GIORNO: lume((0, P + 1.1, z + 1.6), 70 * F)
for q, mira, e, c in () if GIORNO else (((3.4, P + 1., n.L * 1.05), (.3, P * .62, n.L * .38), 700, (1., .62, .32)), ((8., P + 1.2, n.L * .35), (1., P * .6, -n.L * .05), 700, (1., .62, .34))):  # solo lo scafo: la vela resta accesa da dietro
    l = bpy.data.lights.new('Scafo', 'SPOT'); l.energy = e * G('prua', 2.5); l.color = c; l.shadow_soft_size = .3; l.spot_size = math.radians(34); l.spot_blend = .7; o = bpy.data.objects.new('Scafo', l); sc.collection.objects.link(o); o.location = C(*q); o.rotation_euler = (C(*q) - C(*mira)).to_track_quat('Z', 'Y').to_euler(); o.visible_camera = o.visible_glossy = False
# la luna: un disco lontano con i suoi mari, un poco spostato dalla nave
D = 400; dv = Vc((d[0], -d[2], d[1])).normalized(); cen = C(G('x', .3), G('alto', alto * G('su', .40)), .4); lato = dv.cross(Vc((0, 0, 1))).normalized() * -1; su = lato.cross(dv) * -1; campo = G('largo', 12.7)
bpy.ops.mesh.primitive_circle_add(vertices=128, radius=1, fill_type='NGON'); luna = bpy.context.object; ob = G('ob', 60); dist = campo * ob / 36; k = (D + dist) / dist
luna.scale = [campo * G('luna', .38) * k] * 3; luna.location = cen - dv * D + lato * campo * k * G('lx', .07) + Vc((0, 0, 1)) * campo * k * G('ly', .05); luna.rotation_euler = dv.to_track_quat('Z', 'Y').to_euler()
q = Nodi('Luna'); p = q.posto(); mm = q.rumore(p, 1.6, 8, .62); col = q.mescola(q.rampa(mm, (.44, 0.), (.60, 1.)), (1., .90, .66), (.52, .47, .38)); q.set(Base_Color=(0, 0, 0, 1), Emission_Color=col, Emission_Strength=G('lume', 1.3)); luna.data.materials.append(q.m); luna.visible_shadow = False; luna.hide_render = GIORNO
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; cam.data.lens = ob / G('respiro', 1); cam.data.clip_end = 3000; cam.data.shift_x, cam.data.shift_y = G('sx', 0), G('sy', 0); cam.location = cen + dv * dist; cam.rotation_euler = dv.to_track_quat('Z', 'Y').to_euler()
def scatta(nome): sc.render.filepath = os.path.join(cart, nome + '.png'); bpy.ops.render.render(write_still=True); print('scatto', nome, flush=True)
scatta(kw.get('nome', 'prova'))
if 'strati' in a:
    for o in della_nave: o.visible_camera = False
    scatta('sfondo')
    for o in della_nave: o.visible_camera = True
    sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; mare.is_holdout = True; luna.visible_camera = False; scatta('nave')
