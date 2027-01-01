"""Il fuoco simulato: gas caldo che sale, si torce e si spegne, calcolato da Blender.  blender -b --python fuoco.py -- braciere|incendio cartella [res=] [fino=]

Scrive un volume per fotogramma (OpenVDB). I modelli ricchi li mettono in scena così come sono; `fogli.py` li fotografa per farne le fiamme leggere del gioco."""
import sys, os, math, time
import bpy
# base larga e profonda, altezza della scatola, forza, fumo, fotogrammi buttati prima che il fuoco sia a regime
TIPI = dict(braciere=dict(base=(.95, .55), scatola=(1.5, 1.1, 1.35), res=128, fuochi=34, brucia=1.7, vortice=.75, alfa=.8, beta=1.6, avvio=40, fumo=.0),
            incendio=dict(base=(1.7, 1.0), scatola=(3.2, 2.6, 5.2), res=160, fuochi=14, brucia=.55, vortice=.45, alfa=1.0, beta=2.0, avvio=60, fumo=.8))
def simula(tipo, cart, res=None, fino=96):
    c = TIPI[tipo]; sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc.render.fps = 24; sc.frame_start = 1; sc.frame_end = c['avvio'] + fino; import random; r = random.Random(5); W, D, H = c['scatola']
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, H / 2 - .12)); dom = bpy.context.object; dom.name = 'Aria'; dom.scale = (W, D, H); bpy.ops.object.transform_apply(location=False, rotation=False)
    for i in range(c['fuochi']):
        a, q = r.uniform(0, math.tau), r.random() ** .5; x, y = math.cos(a) * q * c['base'][0] / 2, math.sin(a) * q * c['base'][1] / 2; g = (r.uniform(.05, .10) if c['fumo'] else r.uniform(.035, .06)) * c['base'][0] * (1.25 - .5 * q)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=g, location=(x, y, .02), segments=16, ring_count=8); o = bpy.context.object; o.scale[2] = .5; m = o.modifiers.new('f', 'FLUID'); m.fluid_type = 'FLOW'; f = m.flow_settings; f.flow_type = 'BOTH' if c['fumo'] else 'FIRE'; f.flow_behavior = 'INFLOW'; f.density = c['fumo']; f.temperature = 1.6; f.use_initial_velocity = True; f.velocity_coord = (0, 0, .35); f.surface_distance = .6
        for k in range(1, sc.frame_end + 8, 7): f.fuel_amount = (r.uniform(.35, 1.35) if c['fumo'] else max(0., r.uniform(-.35, 1.25))) * (1.2 - .4 * q); f.keyframe_insert('fuel_amount', frame=k)
    m = dom.modifiers.new('f', 'FLUID'); m.fluid_type = 'DOMAIN'; d = m.domain_settings; d.domain_type = 'GAS'; d.resolution_max = int(res or c['res']); d.cache_directory = os.path.abspath(cart); d.cache_type = 'ALL'; d.cache_frame_start = 1; d.cache_frame_end = sc.frame_end; d.cache_data_format = 'OPENVDB'; d.openvdb_cache_compress_type = 'ZIP' if 'ZIP' in d.bl_rna.properties['openvdb_cache_compress_type'].enum_items else 'BLOSC'
    d.burning_rate = c['brucia']; d.flame_smoke = .6 if c['fumo'] else .0; d.flame_vorticity = c['vortice']; d.flame_ignition = 1.3; d.flame_max_temp = 2.6; d.vorticity = .12; d.alpha = c['alfa']; d.beta = c['beta']; d.use_dissolve_smoke = True; d.dissolve_speed = 45 if c['fumo'] else 12; d.use_adaptive_domain = False
    for lato in ('front', 'back', 'left', 'right', 'top', 'bottom'): setattr(d, f'use_collision_border_{lato}', lato == 'bottom')
    t = time.time(); bpy.context.view_layer.objects.active = dom; dom.select_set(True); print(bpy.ops.fluid.bake_all(), 'simulato', tipo, round(time.time() - t, 1), 's', flush=True)
CARTELLA = os.environ.get('FUOCO', os.path.join(os.environ.get('TEMP', '/tmp'), 'arrg_fuoco'))
def materia(tipo, notte=False, forza=1.):
    """Il colore lo dà il calore: rosso cupo dove il gas si spegne, arancio, e giallo chiaro solo nel cuore. Il fumo è vero fumo, che le fiamme rischiarano da sotto."""
    from materie import Nodi
    # `fumo`: la stessa nube dell'incendio, più rada e senza fiamme
    q = Nodi('Fuoco ' + tipo); forza = 0. if tipo == 'fumo' else forza; M = q.math; at = lambda n: q.n('Attribute', attribute_name=n).outputs['Fac']; f = at('flame'); c = q.rampa(f, (.0, (.35, .02, .0)), (.22, (1., .10, .008)), (.55, (1., .30, .035)), (.95, (1., .62, .20))); e = M('MULTIPLY', M('POWER', M('MINIMUM', f, 1.3), 1.7), (24. if tipo == 'braciere' else 9.) * forza); v = q.n('VolumePrincipled'); v.inputs['Density Attribute'].default_value = ''; v.inputs['Color'].default_value = (.10, .085, .075, 1) if not notte else (.06, .05, .045, 1); v.inputs['Anisotropy'].default_value = .2; z = q.xyz(q.n('TexCoord').outputs['Object'])[2]; sfuma = M('MINIMUM', M('MAXIMUM', M('DIVIDE', M('SUBTRACT', 5., z), 2.4), 0.), 1.); q.l(M('MULTIPLY', M('MULTIPLY', at('density'), sfuma), dict(incendio=11., fumo=5.).get(tipo, 0.)), v.inputs['Density']); q.l(e, v.inputs['Emission Strength']); q.l(c, v.inputs['Emission Color']); q.l(v.outputs[0], q.out.inputs['Volume']); q.t.nodes.remove(q.b); return q.m
def quadro(tipo, i):
    """Il fotogramma `i` del fuoco a regime."""
    tipo = 'incendio' if tipo == 'fumo' else tipo; c = TIPI[tipo]; n = 96; return os.path.join(CARTELLA, tipo, 'data', f"fluid_data_{c['avvio'] + 1 + i % n:04d}.vdb")
def metti(p, largo, alto, giro=0., tipo='braciere', i=0, notte=False, profondo=None, forza=1., materiali={}):
    """Accende un fuoco simulato in `p` (coordinate del gioco), largo e alto quanto serve. Per un video basta cambiare `filepath` a ogni fotogramma."""
    c = TIPI['incendio' if tipo == 'fumo' else tipo]; v = bpy.data.volumes.new('Fuoco'); v.filepath = quadro(tipo, i); o = bpy.data.objects.new('Fuoco', v); bpy.context.scene.collection.objects.link(o); k = (tipo, notte, forza)
    if k not in materiali: materiali[k] = materia(tipo, notte, forza)
    v.materials.append(materiali[k]); sx = largo / c['base'][0]; sy = (profondo / c['base'][1]) if profondo else sx; W, D, _ = c['scatola']; ox, oy = -W / 2 * sx, -D / 2 * sy; ca, sa = math.cos(giro), math.sin(giro); o.location = (p[0] + ox * ca - oy * sa, -p[2] + ox * sa + oy * ca, p[1] - .12 * alto); o.rotation_euler[2] = giro; o.scale = (sx, sy, alto); o['tipo'], o['quadro'] = tipo, i; o.visible_shadow = tipo != 'braciere'; return o
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; kw = dict(q.split('=') for q in a if '=' in q); simula(a[0], a[1], kw.get('res'), int(kw.get('fino', 96)))
