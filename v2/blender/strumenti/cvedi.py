# cvedi.py -- file.glb cartella nome:giro:alza:largo:dove[:fotogramma] … : il .glb con le sue immagini, come lo vedrà il gioco
import bpy, sys, math, os
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; f, out = a[0], os.path.abspath(a[1]); os.makedirs(out, exist_ok=True); base = f[:-4]
for s in ('1', '_colpo', '_attacco'):
    if base.endswith(s): base = base[:-len(s)]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); sc = bpy.context.scene; O = sorted([o for o in sc.objects if o.type == 'MESH'], key=lambda o: o.name); im = {c: bpy.data.images.load(os.path.abspath(f'{base}_{c}{"_4k" if "4k" in a else ""}.png')) for c in ('colore', 'normale', 'orm')}
for c in ('normale', 'orm'): im[c].colorspace_settings.name = 'Non-Color'
im['colore'].alpha_mode = 'CHANNEL_PACKED'; im['orm'].alpha_mode = 'CHANNEL_PACKED'
for m in bpy.data.materials:
    m.use_nodes = True; t = m.node_tree; b = next((x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    if not b or m.name.startswith('Luce'): continue
    [t.links.remove(l) for l in list(t.links) if l.to_node == b]; uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = O[0].data.uv_layers[3].name; x = {}
    for c in im: x[c] = t.nodes.new('ShaderNodeTexImage'); x[c].image = im[c]; t.links.new(uv.outputs[0], x[c].inputs[0])
    n = t.nodes.new('ShaderNodeNormalMap'); n.uv_map = uv.uv_map; t.links.new(x['normale'].outputs[0], n.inputs['Color']); t.links.new(n.outputs[0], b.inputs['Normal']); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(x['orm'].outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); mu = t.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; t.links.new(x['colore'].outputs[0], mu.inputs[6]); t.links.new(s.outputs[0], mu.inputs[7]); t.links.new(mu.outputs[2], b.inputs['Base Color']); t.links.new(x['colore'].outputs[1], b.inputs['Alpha']); b.inputs['Metallic'].default_value = 0; b.inputs['Coat Weight'].default_value = .25 if m.name.startswith(('Iride', 'T29')) else 0
s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2; s.angle = .02; so = bpy.data.objects.new('s', s); so.rotation_euler = (.75, .25, .6); sc.collection.objects.link(so); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.45, .62, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 9; sc.render.resolution_x, sc.render.resolution_y = 1000, 750; sc.view_settings.view_transform = 'AgX'; sc.frame_set(0)
for q in a[2:]:
    if ':' not in q: continue
    p = q.split(':'); g, h, z = math.radians(float(p[1])), math.radians(float(p[2])), float(p[3]); c = Vector([float(v) for v in p[4].split(',')]); c = Vector((c.x, -c.z, c.y)); L = int(p[5]) if len(p) > 5 else 0; d = Vector((math.sin(g) * math.cos(h), -math.cos(g) * math.cos(h), math.sin(h))); cam.location = c + d * z; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    for i, o in enumerate(O): o.hide_render = i != L
    if len(p) > 6: sc.frame_set(int(p[6]))
    sc.render.filepath = f'{out}/{p[0]}.png'; bpy.ops.render.render(write_still=True)
