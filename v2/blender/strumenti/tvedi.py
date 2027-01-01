# tvedi.py -- cartella nome.glb:giro:alza:largo[:LOD[:altezza]] … : il .glb con le piastrelle comuni, come in Unity
import bpy, sys, math, os, json
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; out = os.path.abspath(a[0]); os.makedirs(out, exist_ok=True); IM = os.environ['IMMAGINI'] + '/'; MA = {m['nome']: m for m in json.load(open(IM + 'materie.json'))}; MA['T33'] = dict(file='33_taglio', giro=[1, 1]); TG = os.environ['TAGLIO']
for i, q in enumerate(a[1:]):
    p = q.split(':'); f = p[0]; g, h, z = math.radians(float(p[1])), math.radians(float(p[2])), float(p[3]); L = int(p[4]) if len(p) > 4 else 0; alto = float(p[5]) if len(p) > 5 else None
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(f)); sc = bpy.context.scene; O = sorted([o for o in sc.objects if o.type == 'MESH'], key=lambda o: o.name)
    for m in bpy.data.materials:
        k = m.name.split('.')[0]
        if k not in MA: continue
        t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); [t.links.remove(l) for l in list(t.links) if l.to_node == b]; uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = O[0].data.uv_layers[0].name; d = TG + '/' if k == 'T33' else IM; x = {}
        for c in ('tinta', 'normale', 'orm'):
            n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(d + MA[k]['file'] + f'_{c}.png'); t.links.new(uv.outputs[0], n.inputs[0]); x[c] = n
            n.image.colorspace_settings.name = 'Non-Color'
        vc = t.nodes.new('ShaderNodeVertexColor'); vc.layer_name = O[0].data.color_attributes[0].name; mu = t.nodes.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY'; t.links.new(vc.outputs[0], mu.inputs[0]); t.links.new(x['tinta'].outputs[0], mu.inputs[1]); du = t.nodes.new('ShaderNodeVectorMath'); du.operation = 'SCALE'; du.inputs[3].default_value = 2; t.links.new(mu.outputs[0], du.inputs[0]); ga = t.nodes.new('ShaderNodeGamma'); ga.inputs[1].default_value = 2.2; t.links.new(du.outputs[0], ga.inputs[0]); t.links.new(ga.outputs[0], b.inputs['Base Color']); nm = t.nodes.new('ShaderNodeNormalMap'); nm.uv_map = uv.uv_map; t.links.new(x['normale'].outputs[0], nm.inputs['Color']); t.links.new(nm.outputs[0], b.inputs['Normal'])
        s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(x['orm'].outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); b.inputs['Metallic'].default_value = 0; b.inputs['Alpha'].default_value = 1
        if MA[k].get('foglia'): t.links.new(x['tinta'].outputs[1], b.inputs['Alpha'])
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2; s.angle = .02; so = bpy.data.objects.new('s', s); so.rotation_euler = (.75, .25, .6); sc.collection.objects.link(so); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.45, .62, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    bpy.ops.mesh.primitive_plane_add(size=60); gr = bpy.context.object; gm = bpy.data.materials.new('erba'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.12, .2, .05, 1); gr.data.materials.append(gm)
    P = [o_.matrix_world @ Vector(c) for o_ in O[:1] for c in o_.bound_box]; lo, hi = Vector([min(v[j] for v in P) for j in range(3)]), Vector([max(v[j] for v in P) for j in range(3)]); c = (lo + hi) / 2; c.z = alto if alto is not None else max(c.z, 0)
    for j, o in enumerate(O): o.hide_render = j != L
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50; d = Vector((math.sin(g) * math.cos(h), -math.cos(g) * math.cos(h), math.sin(h))); cam.location = c + d * z; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 9; sc.render.resolution_x, sc.render.resolution_y = 900, 720; sc.view_settings.view_transform = 'AgX'; sc.render.filepath = f'{out}/{i}.png'; bpy.ops.render.render(write_still=True)
