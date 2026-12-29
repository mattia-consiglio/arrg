# foglio veloce di un gesto: sei fasi, di tre quarti e di lato
import bpy,sys,os,math; from mathutils import Vector as V
n=sys.argv[sys.argv.index('--')+1]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'work/p/{n}/3_passo.blend')); sc=bpy.context.scene
b=bpy.data.objects['Corpo']; 
for m in b.modifiers:
    if m.type=='MULTIRES': m.levels=m.render_levels=1
sc.render.engine='BLENDER_WORKBENCH'; s=sc.display.shading; s.light='STUDIO'; s.color_type='OBJECT'; s.show_cavity=True; s.show_shadows=True
for o in bpy.data.objects: o.color=(.8,.6,.45,1) if o.name in('Corpo',) else (.35,.45,.6,1)
bpy.ops.mesh.primitive_plane_add(size=3.4,location=(0,-.3,-.001)); bpy.context.object.color=(.5,.55,.45,1)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=2.25; sc.render.resolution_x=sc.render.resolution_y=330; F,Cy=sc['inizio'],sc['giro']; os.makedirs('out/g',exist_ok=True)
for r,d in enumerate(((-.8,-1,.55),(-1,0,.08),(.35,-1,.12))):
    d=V(d).normalized(); cam.location=V((0,-.32,.92))+d*6; cam.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    for c in range(6): sc.frame_set(F+round(Cy*c/6)); sc.render.filepath=os.path.abspath(f'out/g/{n}_{r}_{c}.png'); bpy.ops.render.render(write_still=True)

# quanto corpo entra nelle cose, mani escluse
from mathutils.bvhtree import BVHTree as T
gr={g.index:g.name for g in b.vertex_groups}; mano=[any(gr[g.group].startswith(('hand','thumb','index','middle','ring','pinky')) and g.weight>.05 for g in v.groups) for v in b.data.vertices]; ris={}; chi={}; dom=[max(((g.weight,gr[g.group]) for g in v.groups),default=(0,''))[1] for v in b.data.vertices]
for m in b.modifiers:
    if m.type!='ARMATURE': m.show_viewport=False
for c in range(12):
    sc.frame_set(F+round(Cy*c/12)); dg=bpy.context.evaluated_depsgraph_get(); e=b.evaluated_get(dg).to_mesh(); vs=[b.matrix_world@v.co for v in e.vertices]; A=T.FromPolygons(vs,[tuple(p.vertices) for p in e.polygons if not any(mano[i] for i in p.vertices)])
    for o in bpy.data.objects:
        if o.get('cosa'):
            q=o.evaluated_get(dg).to_mesh(); B=T.FromPolygons([o.matrix_world@v.co for v in q.vertices],[tuple(p.vertices) for p in q.polygons]); F_=[p for p in e.polygons if not any(mano[i] for i in p.vertices)]; hit={x for x,_ in A.overlap(B)}; k=len(hit); [chi.setdefault((o.name,dom[F_[x].vertices[0]]),set()).add(c) for x in hit]
            if k: ris.setdefault(o.name,{})[c]=k
print('incrocia corpo-cose',ris,{k:sorted(v) for k,v in chi.items()})
