"""I filmati: il faro che di notte gira e rischiara la baia, e la nave che brucia.

blender -b --python filmato.py -- faro|nave cartella [w= h= campioni= da= a= passo=]
Scrive un quadretto per fotogramma (a 24 al secondo); chi vuole il video li unisce con ffmpeg."""
import sys, os, math, importlib.util; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [Q] + [os.path.join(Q, '..', d) for d in ('navi', 'natura', 'edifici', 'terreno')]
import bpy, numpy as np, materie, scena, fuoco, nave
from mathutils import Vector as Vc, Matrix
from forme import in_blender, rgb
def modelli(d): s = importlib.util.spec_from_file_location('modelli_' + d, os.path.join(Q, '..', d, 'modelli.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m.costruisci
a = sys.argv[sys.argv.index('--') + 1:]; quale, cart = a[0], a[1]; kw = dict(q.split('=') for q in a if '=' in q); os.makedirs(cart, exist_ok=True)
FPS, GIRO = 24, 16.  # secondi per un giro intero del faro
scena.vuota(); sc = scena.scheda(int(kw.get('campioni', 48)), int(kw.get('w', 1280)), int(kw.get('h', 720))); sc.cycles.volume_bounces = 0; sc.cycles.max_bounces = 5
link = sc.collection.objects.link; MATERIE = materie.natura(True)
def porta(prima, x, y, z, yaw=0., scala=1.):
    """Tutto ciò che è nato da `prima` si sposta insieme, in coordinate del gioco."""
    e = bpy.data.objects.new('Posto', None); link(e)
    for o in set(bpy.data.objects) - prima - {e}:
        if not o.parent: o.parent = e
    e.location = (x, -z, y); e.rotation_euler[2] = yaw; e.scale = (scala,) * 3; return e
def luce(tipo, p, en, col, raggio=.06, padre=None, **kw_):
    l = bpy.data.lights.new('Lume', tipo); l.energy = en; l.color = col; l.shadow_soft_size = raggio; [setattr(l, k, v) for k, v in kw_.items()]; o = bpy.data.objects.new('Lume', l); link(o); o.location = p; o.visible_camera = False; o.parent = padre; return o
def pezzo(dove, nome, x, z, yaw=0., seme=1, y=0., scala=1.):
    prima = set(bpy.data.objects); c = modelli(dove)(nome, True, seme)
    in_blender(c, MATERIE, nome)
    for p, w, col in getattr(c, 'lumi', []): luce('POINT', (p[0], -p[2], p[1]), 26 * w, col)
    for o in set(bpy.data.objects) - prima:
        if ' luci ' in o.name or ' fuoco ' in o.name: o.visible_shadow = False
    return c, porta(prima, x, y, z, yaw, scala)
def veliero(cat, liv, pad, x, y, z, yaw, danno=0):
    prima = set(bpy.data.objects); n = nave.Nave(cat, liv, pad, True); in_blender(n.c, materie.tutte(True, tuple(rgb(n.col['flag'])), danno), 'Nave')
    try: import dettagli; dettagli.aggiungi(n, True)
    except ImportError: pass
    return n, porta(prima, x, y, z, yaw)
def rumore(X, Y, seme=4):
    r = np.random.RandomState(seme); s = 0
    for i in range(9): t, f = r.rand() * 6.28, .16 * 1.45 ** i; s = s + .7 ** i * np.sin((X * math.cos(t) + Y * math.sin(t)) * f + r.rand() * 9)
    return s / 2.6
def isola(raggio, livello):
    """Un'isola bassa: prato in alto, sabbia verso l'acqua. La cima è a zero, il mare a `livello`."""
    n = 420; g = np.linspace(-raggio * 1.6, raggio * 1.6, n); X, Y = np.meshgrid(g, g); R = np.hypot(X, Y * 1.18) / raggio + .10 * rumore(X, Y); k = np.clip((R - .72) / .42, 0, 1); k = k * k * (3 - 2 * k); Z = k * (livello - 1.6) + .05 * rumore(X * 4, Y * 4, 9) * np.clip((R - .3) * 4, 0, 1) - .015
    me = bpy.data.meshes.new('Isola'); i = np.arange(n * n).reshape(n, n); me.from_pydata(np.stack([X, Y, Z], -1).reshape(-1, 3).tolist(), [], np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4).tolist()); o = bpy.data.objects.new('Isola', me); link(o); [setattr(f, 'use_smooth', True) for f in me.polygons]
    q = materie.Nodi('Isola'); M = q.math; p = q.posto(); u, v = q.rumore(p, 3., 10, .7), q.rumore(p, .5, 6, .6); h = M('ADD', q.xyz(p)[2], M('MULTIPLY', M('SUBTRACT', u, .5), .35)); prato = q.mescola(q.rampa(u, (.35, 0.), (.65, 1.)), (.10, .14, .035), (.21, .24, .07)); prato = q.mescola(q.rampa(v, (.5, 0.), (.66, .75)), prato, (.30, .21, .12)); L = -livello; c = q.mescola(M('SMOOTH_MIN', M('MAXIMUM', M('MULTIPLY', M('SUBTRACT', M('MULTIPLY', h, -1.), .12), 5.), 0.), 1., .1), prato, (.50, .40, .25)); c = q.mescola(q.rampa(M('DIVIDE', M('MULTIPLY', h, -1.), L + 1.), (.55 * L / (L + 1), 0.), (.95 * L / (L + 1), .75)), c, (.16, .12, .07)); q.set(Base_Color=c, Roughness=.95, Normal=q.rilievo(q.rumore(p, 14., 6, .7), .5, .05)); me.materials.append(q.m)
def camera(c, da, largo, ob=45): 
    cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); link(cam); sc.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; cam.data.lens = ob; cam.data.clip_end = 2000; c = Vc((c[0], -c[2], c[1])); d = Vc((da[0], -da[2], da[1])).normalized(); cam.location = c + d * largo * ob / 36; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); return cam
mossa = []
scena.cielo(True, (-.62, -.45, .50)); m = scena.mare(notte=True)
if quale == 'faro':
    MARE = -1.5; m.location[2] = MARE; isola(17, MARE); durata = GIRO / 2
    faro, _ = pezzo('edifici', 'faro', -2, -4, .5); pezzo('edifici', 'casa', 6.5, 1.5, .35); pezzo('edifici', 'molo', 9, 14.2, .5, y=MARE)
    for i, (nome, x, z) in enumerate((('palma', 11.5, -1.5), ('palma', -8.5, 2.5), ('palma', 2.2, 6.5), ('latifoglia', 10, -7), ('cespuglio', 3, 3.4), ('cespuglio', -4.5, 1.5), ('cespuglio', 9.6, 4.6), ('masso', -6.5, 6))): pezzo('terreno' if nome == 'masso' else 'natura', nome, x, z, i * 1.9, 1 + i % 3 if nome != 'masso' else 1)
    pezzo('terreno', 'scoglio', -8, 14.5, 0, y=MARE); pezzo('terreno', 'scoglio', 15.5, 9.5, 2., seme=2, y=MARE)
    n, barca = veliero('flagship', 5, 'player', -17.5, MARE, 8.5, .95); n2, lontana = veliero('cargo', 2, 'player', 27, MARE, -6, -.7)
    # il fascio e la luce che porta girano insieme attorno alla lente
    f = next(iter(faro.fasci))[0]; perno = bpy.data.objects.new('Perno', None); link(perno); ca, sa = math.cos(.5), math.sin(.5); perno.location = (-2 + f[0] * ca + f[2] * sa, 4 - (-f[0] * sa + f[2] * ca), f[1])
    for lato in (0, math.pi):
        R = Matrix.Rotation(lato, 4, 'Z') @ Matrix.Rotation(math.pi / 2 + .05, 4, 'Y')
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=1.5, radius2=9.5, depth=42); o = bpy.context.object; o.data.transform(Matrix.Translation((0, 0, 21))); o.data.materials.append(materie.fascio(1.0, muore=17.)); o.parent = perno; o.matrix_local = R; o.visible_shadow = False
        for giu, apre, en in ((.10, .42, 420000), (.42, 1.25, 95000)): s = luce('SPOT', (0, 0, 0), en, (1., .74, .42), .12, perno, spot_size=apre, spot_blend=1.); s.matrix_local = Matrix.Rotation(lato, 4, 'Z') @ Matrix.Rotation(math.pi / 2 + giu, 4, 'Y') @ Matrix.Translation((0, 0, 1.4)) @ Matrix.Rotation(math.pi, 4, 'X')
    bpy.ops.mesh.primitive_uv_sphere_add(radius=3.4, location=perno.location); bpy.context.object.data.materials.append(materie.alone(.28)); bpy.context.object.visible_shadow = False
    # la lente e i vetri non devono fermare la luce che nasce lì dentro
    for o in bpy.data.objects:
        if o.name.startswith('faro ') and (o.name.split()[-1].split('.')[0] in ('4', '40', '41', '42') or ' luci ' in o.name): o.visible_shadow = False
    camera((-3.2, 5.6, 2), (.10, .17, 1), 29); mossa.append(lambda t: setattr(perno, 'rotation_euler', (0, 0, 2.2 - t / GIRO * 2 * math.pi)))
    y0 = barca.location[2]; mossa.append(lambda t: (setattr(barca, 'rotation_euler', (.012 * math.sin(t * math.tau / durata), .022 * math.sin(t * math.tau / durata * 2), .95)), barca.location.__setitem__(2, y0 + .07 * math.sin(t * math.tau / durata * 2 + 1))))
else:
    durata = 5.; n, barca = veliero('flagship', 5, 'player', 0, 0, 0, 0., 2); g = max(.6, min(1.25, n.L / 14)); L, B, P = n.L, n.B, n.ponte; fiamme = []; luci = []
    for i, (lungo, lato) in enumerate(((.06, .35), (-.26, -.2), (.27, -.25))):
        x, z = lato * B * 1.05, lungo * L; y = float(n.ponte_a(0)) if lungo < -.16 else P; o = fuoco.metti((x, y + .02, z), 2.6 * g, 2.5 * g, (1.57, .35, 1.57)[i], 'incendio', 7 + i * 31, True, 1.3 * g, 1.5); o.parent = barca; fiamme.append((o, 7 + i * 31)); luci.append(luce('POINT', (x, -z, y + .9 * g), 900 * g * g, (1., .40, .10), .35, barca))
    alto = P + L * max(q['height'] for q in n.look['masts']); cam = camera((0, alto * .42, 0), (1, .27, .42), alto * 1.42); c0 = Vc((0, 0, alto * .42)); d0 = cam.location - c0
    def ardi(t):
        i = round(t * FPS) % 96
        for o, k in fiamme: o.data.filepath = fuoco.quadro('incendio', i + k)
        for j, l in enumerate(luci): l.data.energy = 900 * g * g * (1 + .16 * math.sin(t * 23 + j * 2) + .12 * math.sin(t * 37 + j))
        barca.rotation_euler = (.015 * math.sin(t * 1.3), .03 * math.sin(t * 1.7), 0); cam.location = c0 + Matrix.Rotation(-.25 + t * .10, 3, 'Z') @ d0; cam.rotation_euler = (cam.location - c0).to_track_quat('Z', 'Y').to_euler()
    mossa.append(ardi)
import time; onda, t0 = m.modifiers['Onde'], time.time()
for i in range(int(kw.get('da', 0)), min(int(kw.get('a', 9999)), round(durata * FPS)), int(kw.get('passo', 1))):
    t = i / FPS; onda.time = 1 + t * .9; [f(t) for f in mossa]; sc.render.filepath = os.path.abspath(os.path.join(cart, f'{i:04d}.png'))
    if not os.path.exists(sc.render.filepath): bpy.ops.render.render(write_still=True); print('quadro', i, round(time.time() - t0, 1), 's', flush=True)
