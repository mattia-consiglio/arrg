import bpy,os,sys
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a[0])); sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='MATCAP'; sc.display.shading.show_cavity=True; sc.render.resolution_x=sc.render.resolution_y=700
b=bpy.data.objects['Corpo'].modifiers.get('Multires')
if b: b.render_levels=1
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.clip_end=20
if a[2:]: [bpy.data.objects[n].__setattr__('hide_render',True) for n in a[2:]]
s=sc.get('inizio',1); L={}
exec(open(a[1]).read())
for n,(f,c,d,z) in L.items():
    sc.frame_set(f); d=Vector(d).normalized(); cam.location=Vector(c)+d*5; cam.rotation_euler=d.to_track_quat('Z','Y').to_euler(); cam.data.ortho_scale=z
    sc.render.filepath=os.path.abspath('out/'+n+'.png'); bpy.ops.render.render(write_still=True)
