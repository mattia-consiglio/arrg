import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=__import__('os').environ['MODELLI']+'/edifici/magazzino1.glb')
for o in sorted([o for o in bpy.data.objects if o.type=='MESH'],key=lambda o:o.name):
    V=[o.matrix_world@v.co for v in o.data.vertices]; b=BVHTree.FromPolygons(V,[p.vertices[:] for p in o.data.polygons]); R={}
    for zona,z0,z1 in (('dentro, meta davanti',-.38,2.2),('porta',2.2,2.75),('davanti',2.75,5.)):
        m={-1:99,1:99}
        for i in range(60):
            z=z0+(z1-z0)*(i+.5)/60
            for j in range(40):
                y=.3+j*.05
                for s in (-1,1):
                    h=b.ray_cast(Vector((0,-z,y)),Vector((s,0,0)))
                    if h[0]: m[s]=min(m[s],abs(h[0].x))
        R[zona]=[round(m[-1],2),round(m[1],2)]
    al=min(b.ray_cast(Vector((x*.1,-z*.05,.4)),Vector((0,0,1)))[0].z for x in range(-17,18) for z in range(-6,54) if b.ray_cast(Vector((x*.1,-z*.05,.4)),Vector((0,0,1)))[0]); print(o.name,R,'altezza libera',round(al,2),'ingombro',[round(max(v[i] for v in V)-min(v[i] for v in V),2) for i in range(3)])
