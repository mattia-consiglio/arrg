import bpy,os,math,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/fin/portatrice.blend')); sc=bpy.context.scene; s=sc.get('inizio',sc.frame_start)
for f in (s,s+9,s+18,s+27):
    sc.frame_set(f); dg=bpy.context.evaluated_depsgraph_get(); D={}
    for n in ('Foulard','Cercine','Cesta'):
        e=bpy.data.objects[n].evaluated_get(dg); m=e.to_mesh(); vs=[e.matrix_world@v.co for v in m.vertices]; D[n]=(vs,BVHTree.FromPolygons(vs,[tuple(p.vertices) for p in m.polygons])); 
    p=D['Cercine'][0]; c=sum(p,V())/len(p); r=[]
    for k in range(12):
        a=k/12*math.tau; best=1; bc=1
        for v in p:
            q=v-c
            if q.length<1e-4: continue
            da=(math.atan2(q.y,q.x)-a+math.pi)%math.tau-math.pi
            if abs(da)<.26: best=min(best,D['Foulard'][1].find_nearest(v)[3]); bc=min(bc,D['Cesta'][1].find_nearest(v)[3])
        r.append((round(best*1000,1),round(bc*1000,1)))
    print(f,'(testa mm, cesta mm) ogni 30°',r,'z anello',round(min(v.z for v in p),3),round(max(v.z for v in p),3),'cima foulard',round(max(v.z for v in D['Foulard'][0]),3))
