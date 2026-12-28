"""Bandiera e fiamma al vento, simulate con la stoffa di Blender. Scrive bandiera.npy e fiamma.npy: (fotogrammi, righe, colonne, avanti/lato/alto), in lunghezze."""
import bpy, os, math, numpy as np
Q = os.path.dirname(os.path.abspath(__file__)); sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def w(ty, forza, rot, **kw):
    bpy.ops.object.effector_add(type=ty, location=(-4, 0, 0), rotation=rot); f = bpy.context.object.field; f.strength = forza
    for k, v in kw.items(): setattr(f, k, v)
for nome, L, H, nx, ny, punta in (('bandiera', 3., 3 * .30, 73, 23, 0), ('fiamma', 4., 4 * .105, 121, 13, .75)):
    X, Y = np.meshgrid(np.linspace(0, L, nx), np.linspace(0, 1, ny)); Z = -Y * H * (1 - punta * X / L); me = bpy.data.meshes.new(nome); i = np.arange(nx * ny).reshape(ny, nx); rng = np.random.RandomState(2)
    me.from_pydata(np.stack([X, .03 * np.sin(X * 3) * X / L, Z], -1).reshape(-1, 3).tolist(), [], np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4).tolist()); o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o)
    g = o.vertex_groups.new(name='asta'); g.add([int(i[0, 0]), int(i[-1, 0]), int(i[ny // 2, 0])], 1, 'REPLACE'); g.add([int(v) for v in i[:, 0]], 1, 'REPLACE'); m = o.modifiers.new('s', 'CLOTH'); c = m.settings; c.quality = 9; c.mass = .12; c.air_damping = 1.; c.tension_stiffness = c.compression_stiffness = 18; c.shear_stiffness = 6; c.bending_stiffness = .06; c.vertex_group_mass = 'asta'; c.effector_weights.gravity = .12; m.collision_settings.use_collision = False; m.collision_settings.use_self_collision = False; m.point_cache.frame_end = 200
w('WIND', 2600, (0, math.radians(90), 0), noise=2.5); vento = bpy.context.object; w('TURBULENCE', 260, (0, 0, 0), size=1.1, flow=.4); sc.frame_end = 200
R = {'bandiera': (23, 73, 3.), 'fiamma': (13, 121, 4.)}; F = {k: [] for k in R}
for f in range(1, 201):
    vento.rotation_euler = (math.radians(9) * math.sin(f * .31), math.radians(90), math.radians(13) * math.sin(f * .23)); sc.frame_set(f); d = bpy.context.evaluated_depsgraph_get()
    if f <= 80: continue
    for k, (ny, nx, L) in R.items():
        e = bpy.data.objects[k].evaluated_get(d); a = np.empty(nx * ny * 3, np.float32); e.data.vertices.foreach_get('co', a); F[k].append(a.reshape(ny, nx, 3) / L)
for k, v in F.items():
    v = np.stack(v); print(k, v.shape, 'lato', v[..., 1].min().round(2), v[..., 1].max().round(2), 'giù', v[..., 2].min().round(2), 'lunga', v[..., 0].max().round(2)); np.save(os.path.join(Q, k + '.npy'), v[::2].astype(np.float16))
