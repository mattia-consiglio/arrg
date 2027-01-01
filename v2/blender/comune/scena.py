"""Luce, cielo, mare e inquadrature dei modelli ricchi. Di giorno sole caldo; di notte luna, stelle e lumi a olio."""
import bpy, math, os, time
import numpy as np
from mathutils import Vector as Vc
from materie import Nodi

def scheda(campioni=96, W=1400, H=1400):
    sc = bpy.context.scene; p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: p.compute_device_type = t; p.get_devices()
        except Exception: continue
        if any(d.type == t for d in p.devices):
            for d in p.devices: d.use = d.type == t
            break
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'; sc.cycles.samples = campioni; sc.cycles.use_denoising = True; sc.cycles.adaptive_threshold = .02; sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 24
    sc.cycles.use_light_tree = True; sc.cycles.sample_clamp_indirect = 6; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.use_persistent_data = True
    if os.environ.get('PROCESSORE'): sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ['PROCESSORE']); sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.denoising_use_gpu = False  # quando la scheda video serve a qualcun altro
    return sc

def vuota():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)

def sole(nome, dir, en, col, ang):
    l = bpy.data.lights.new(nome, 'SUN'); l.energy = en; l.color = col; l.angle = ang; o = bpy.data.objects.new(nome, l); bpy.context.scene.collection.objects.link(o); o.rotation_euler = Vc(dir).to_track_quat('Z', 'Y').to_euler(); return o

def cielo(notte=False, dir=(.55, -.55, .62), alba=False):
    """`dir` è da dove viene la luce del sole, o della luna."""
    sc = bpy.context.scene; w = bpy.data.worlds.new('Cielo'); sc.world = w; w.use_nodes = True; t = w.node_tree; n, l = t.nodes, t.links; bg = n['Background']; tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'], sp.inputs[0]); r = n.new('ShaderNodeValToRGB'); ab = n.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; l.new(sp.outputs[2], ab.inputs[0]); l.new(ab.outputs[0], r.inputs[0]); e = r.color_ramp.elements
    st = [(0., (.60, .69, .74)), (.02, (.60, .71, .78)), (.16, (.34, .52, .72)), (.7, (.09, .22, .50))] if not notte else [(0., (.032, .048, .078)), (.02, (.030, .046, .078)), (.2, (.011, .018, .040)), (.8, (.004, .007, .020))]
    if alba: st = [(0., (.50, .25, .15)), (.03, (.42, .24, .20)), (.2, (.11, .13, .24)), (.8, (.022, .040, .105))]
    while len(e) < len(st): e.new(.5)
    for q, (p, c) in zip(e, st): q.position = p; q.color = (*c, 1)
    # nuvole leggere, e di notte le stelle
    mp = n.new('ShaderNodeMapping'); l.new(tc.outputs['Generated'], mp.inputs[0]); mp.inputs['Scale'].default_value = (1.5, 1.5, 5.5); nz = n.new('ShaderNodeTexNoise'); l.new(mp.outputs[0], nz.inputs[0]); nz.inputs['Scale'].default_value = 1.7; nz.inputs['Detail'].default_value = 9; nz.inputs['Roughness'].default_value = .58; cr = n.new('ShaderNodeValToRGB'); l.new(nz.outputs[0], cr.inputs[0]); cr.color_ramp.elements[0].position = .52; cr.color_ramp.elements[1].position = .78; mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(cr.outputs[0], mx.inputs[0]); l.new(r.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (.95, .93, .90, 1) if not notte else (.035, .045, .066, 1) if not alba else (.40, .24, .22, 1); col = mx.outputs[2]
    if notte and not alba:
        v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 170; l.new(tc.outputs['Generated'], v.inputs[0]); s = n.new('ShaderNodeValToRGB'); l.new(v.outputs['Distance'], s.inputs[0]); s.color_ramp.elements[0].position = .02; s.color_ramp.elements[0].color = (1, 1, 1, 1); s.color_ramp.elements[1].position = .075; s.color_ramp.elements[1].color = (0, 0, 0, 1); a = n.new('ShaderNodeMix'); a.data_type = 'RGBA'; a.blend_type = 'ADD'; a.inputs[0].default_value = .5; l.new(col, a.inputs[6]); l.new(s.outputs[0], a.inputs[7]); col = a.outputs[2]
    l.new(col, bg.inputs[0]); bg.inputs[1].default_value = .85 if not notte else 1.7
    if alba: sole('Sole', (.9, .15, .16), .8, (1., .60, .40), .03)
    elif notte: sole('Luna', dir, 1.15, (.62, .76, 1.), .012)
    else: sole('Sole', dir, 3.9, (1., .90, .74), .009)

def mare(lato=70, seme=3, onda=.10, notte=False, bagliore=None):
    """`bagliore`: colore, raggio e forza della luce che un animale manda nell'acqua, attorno all'origine. L'acqua la sparge: è chiara vicino e si perde piano."""
    me = bpy.data.meshes.new('Mare'); o = bpy.data.objects.new('Mare', me); bpy.context.scene.collection.objects.link(o); me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)]); m = o.modifiers.new('Onde', 'OCEAN'); m.geometry_mode = 'GENERATE'; m.repeat_x = m.repeat_y = 15; m.spatial_size = 34; m.size = 1.; m.resolution = m.viewport_resolution = 11; m.wave_scale = onda * 4; m.wave_scale_min = .02; m.choppiness = 1.1; m.wind_velocity = 5.5; m.random_seed = seme; m.time = 2.; o.location = (-34 * 7.5, -34 * 7.5, 0)
    q = Nodi('Acqua'); p = q.posto(); q.set(Base_Color=(.006, .045, .055, 1) if not notte else (.003, .014, .022, 1), Roughness=.05); q.b.inputs['IOR'].default_value = 1.333; q.b.inputs['Specular IOR Level'].default_value = .55; q.set(Normal=q.rilievo(q.rumore(p, 7, 6, .6, .4), .22, .02))
    if bagliore:
        c, r, f = bagliore; M = q.math; x, y, _ = q.xyz(q.n('NewGeometry').outputs['Position']); d = M('SQRT', M('ADD', M('MULTIPLY', x, x), M('MULTIPLY', y, y))); s = M('MULTIPLY', M('EXPONENT', M('MULTIPLY', M('POWER', M('DIVIDE', d, r), 2.), -1.)), M('ADD', .55, M('MULTIPLY', q.rumore(p, .8, 4, .55), .9))); q.set(Emission_Color=(*c, 1), Emission_Strength=M('MULTIPLY', s, f))
    me.materials.append(q.m)
    for f in me.polygons: f.use_smooth = True
    return o

def terreno(raggio=14, colore=((.10, .14, .035), (.21, .24, .07)), sabbia=False, z=0.):
    """Un prato o una spiaggia attorno al modello, con le sue gobbe."""
    n = 220; g = np.linspace(-raggio * 4, raggio * 4, n); X, Y = np.meshgrid(g, g); R = np.hypot(X, Y); Z = z + .05 * np.maximum(0, R - raggio * .5) ** .8 * np.sin(X * .13 + 1) * np.cos(Y * .11); me = bpy.data.meshes.new('Terra'); i = np.arange(n * n).reshape(n, n); me.from_pydata(np.stack([X, Y, Z], -1).reshape(-1, 3).tolist(), [], np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4).tolist()); o = bpy.data.objects.new('Terra', me); bpy.context.scene.collection.objects.link(o)
    for f in me.polygons: f.use_smooth = True
    q = Nodi('Terra'); p = q.posto(); a = q.rumore(p, 3., 10, .7); b = q.rumore(p, .5, 6, .6); c = q.mescola(q.rampa(a, (.35, 0.), (.65, 1.)), *colore); c = q.mescola(q.rampa(b, (.5, 0.), (.66, .75)), c, (.30, .21, .12)); q.set(Base_Color=c, Roughness=.95, Normal=q.rilievo(q.rumore(p, 22, 8, .75), .7, .03)); me.materials.append(q.m); return o

def scatta(nome, centro, da, largo, obiettivo=60, apertura=0., cartella='.'):
    """`centro` e `da` nelle coordinate del gioco; `largo` è quanto campo si vede in verticale."""
    sc = bpy.context.scene; cam = sc.camera
    if not cam: cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; cam.data.clip_end = 2000
    c = Vc((centro[0], -centro[2], centro[1])); d = Vc((da[0], -da[2], da[1])).normalized(); dist = largo * obiettivo / 36; cam.data.lens = obiettivo; cam.data.clip_start = min(.1, dist * .05); cam.location = c + d * dist; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); cam.data.dof.use_dof = apertura > 0; cam.data.dof.aperture_fstop = apertura or 8; cam.data.dof.focus_distance = dist
    t = time.time(); sc.render.filepath = os.path.join(os.path.abspath(cartella), nome + '.png'); bpy.ops.render.render(write_still=True); print('scatto', nome, round(time.time() - t, 1), 's', flush=True)
