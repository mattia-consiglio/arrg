import bpy, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
U=__import__('os').environ['MODELLI']+'/'; O=U+'edifici/'
def carica(f):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); o=sorted([o for o in bpy.data.objects if o.type=='MESH'],key=lambda o:o.name)[0]; V=np.array([(lambda q:(q.x,q.z,-q.y))(o.matrix_world@v.co) for v in o.data.vertices]); return V,[tuple(p.vertices) for p in o.data.polygons]
V,F=carica(O+'magazzino2.glb'); C,_=carica(U+'merci/carretto.glb'); H,_=carica(U+'natura/cavallo1.glb')
b=BVHTree.FromPolygons([Vector(v) for v in V],F); print('M ingombro',V.min(0).round(2),V.max(0).round(2))
for nome,xc in (('gente',-2.8),('carri',3.16)):
    for z0,z1,et in ((3.35,3.8,'vano'),(-3.4,3.3,'dentro'),(3.8,5.5,'rampa')):
        L=R=99; al=99
        for z in np.linspace(z0,z1,40):
            fondo=.27 if z<3.76 else .27*(5.5-z)/1.75
            for y in np.arange(fondo+.12,fondo+2.6,.12):
                for s in (-1,1):
                    h=b.ray_cast(Vector((xc,y,z)),Vector((s,0,0)))[0]
                    if h: 
                        q=abs(h.x-xc)
                        if s<0: L=min(L,q)
                        else: R=min(R,q)
            for x in np.linspace(-1.35,1.35,13):
                h=b.ray_cast(Vector((xc+x,fondo+.1,z)),Vector((0,1,0)))[0]
                if h: al=min(al,h.y-fondo)
        print('M',nome,et,'sinistra',round(L,2),'destra',round(R,2),'altezza',round(al,2))
h=b.ray_cast(Vector((3.16,1.5,3.6)),Vector((0,0,-1)))[0]; print('M corsia fino a z',round(h.z,2),'lunga',round(3.6-h.z,2))
for y in (0,.5,1.,1.5,2.,2.5): pass
for ass in (.9,1.2):
    P=np.concatenate([C*[1,1,-1],(H+[0,0,2.79])*[1,1,-1]])+[3.16,.27,ass]; print('M carro asse a z',ass,'da',P[:,2].min().round(2),'a',P[:,2].max().round(2))
    for off in (-48,-24,0,24,48):
        a=math.radians(off); d=Vector((math.sin(a)*.8165,.5774,math.cos(a)*.8165)); v=[b.ray_cast(Vector(p)+d*.01,d)[0] is None for p in P[::5]]; print('M   telecamera a',off,'si vede',round(100*np.mean(v)),'%')
