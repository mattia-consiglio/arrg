# frutti che si attraversano fra loro, col cesto o con la mano
import bpy,os
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/fin/portatrice.blend')); sc=bpy.context.scene; T={}
def tr(o): e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); return BVHTree.FromPolygons([o.matrix_world@v.co for v in e.vertices],[tuple(p.vertices) for p in e.polygons])
for f in (66,78,90):
    sc.frame_set(f); T={o.name:tr(o) for o in bpy.data.objects if o.name.split('.')[0] in('Arancia','Mango','Banana','Ananas','Ciuffo','Cesta','Corpo')}; n=sorted(T); print(f,[(a,b,len(T[a].overlap(T[b]))) for i,a in enumerate(n) for b in n[i+1:] if T[a].overlap(T[b]) and {a,b}!={'Cesta','Corpo'} and a.split('.')[0]+b.split('.')[0]!='AnanasCiuffo'])
