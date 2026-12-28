# il file da aprire: luci e camera pronte, niente resti di lavoro
import bpy,sys,os
a=sys.argv; i=a.index('--'); sys.argv=a[:i+1]+['work/fin/portatrice.blend','tools/vuoto.txt','128','1080','1500']
exec(open('tools/luce.py',encoding='utf8').read())
from mathutils import Vector as V
d=V((.75,-1,.12)).normalized(); cam.location=V((0,0,1.02))+d*(2.2*70/36); cam.rotation_euler=d.to_track_quat('Z','Y').to_euler(); cam.data.dof.focus_distance=2.2*70/36-.12
v=sc['velocita']; F=sc.frame_start
for f in (F,F+36): g.location.y=v*(f-F)/30; g.keyframe_insert('location',index=1,frame=f)
for kp in g.animation_data.action.layers[0].strips[0].channelbags[0].fcurves[0].keyframe_points: kp.interpolation='LINEAR'
sc.render.fps=30; rig=bpy.data.objects['Scheletro']; rig.hide_viewport=False; rig.show_in_front=False; rig.hide_set(True)
for s in bpy.data.screens:
    for ar in s.areas:
        if ar.type=='VIEW_3D': ar.spaces[0].shading.type='MATERIAL'; ar.spaces[0].region_3d.view_perspective='CAMERA'; ar.spaces[0].overlay.show_overlays=False
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('out/portatrice-alta-definizione.blend'),compress=True); print('percorsi esterni',bpy.utils.blend_paths(absolute=False))
