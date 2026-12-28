import bpy
from mathutils import Matrix,Vector
import os
S=os.path.abspath('.')+'/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
bpy.ops.wm.read_factory_settings(use_empty=True)
names=['GEO-body_female_realistic','GEO-body_female_realistic.eye.L','GEO-body_female_realistic.eye.R']
with bpy.data.libraries.load(S,link=False) as (a,b): b.objects=names
sc=bpy.context.scene
obs=b.objects
for o in obs: sc.collection.objects.link(o)
bpy.context.view_layer.update()
body=obs[0]; off=Matrix.Translation(-body.matrix_world.translation)
mw=[off@o.matrix_world for o in obs]
for o,m in zip(obs,mw): o.parent=None; o.matrix_world=m
bpy.context.view_layer.update()
bpy.context.view_layer.objects.active=body
for o in obs: o.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
body.name='Corpo'; obs[1].name='Occhio.L'; obs[2].name='Occhio.R'
for o in obs: o.asset_clear()
m=body.modifiers['Multires']; m.levels=1; m.render_levels=3
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath('//')+'work/1_corpo.blend' if False else __import__('os').path.abspath('work/1_corpo.blend'))
vs=[v.co for v in body.data.vertices]
print('BB',[(min(v[i] for v in vs),max(v[i] for v in vs)) for i in range(3)])
# viste con griglia
import math
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.show_cavity=True; sc.display.shading.light='MATCAP'
sc.render.resolution_x=sc.render.resolution_y=1000
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'
def shot(n,c,d,scale):
    d=Vector(d); cam.location=Vector(c)+d*3; cam.rotation_euler=d.to_track_quat('Z','Y').to_euler(); cam.data.ortho_scale=scale
    sc.render.filepath=__import__('os').path.abspath('out/'+n+'.png'); bpy.ops.render.render(write_still=True)
shot('b_front',(0,0,.85),(0,-1,0),1.8); shot('b_side',(0,0,.85),(1,0,0),1.8)
tip=max(vs,key=lambda v:v.x); print('TIP',tip)
shot('b_handfront',(tip.x-.07,tip.y,tip.z+.07),(0,-1,0),.26); shot('b_handtop',(tip.x-.07,tip.y,tip.z+.07),(.7,0,.7),.26)
shot('b_face',(0,-.05,1.53),(.3,-.95,0),.34)
