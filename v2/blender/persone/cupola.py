# la cupola del cappello non deve mai lasciar uscire la testa: dove è troppo bassa si allarga di quel che serve
import bpy,os,sys,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
def cupola(gioco=.006):
    if 'Berretto' not in bpy.data.objects: return 0
    o=bpy.data.objects['Berretto']; b=bpy.data.objects['Corpo']; m=o.data; H=V((0,-.045,1.575)); t=BVHTree.FromPolygons([v.co[:] for v in b.data.vertices],[tuple(p.vertices) for p in b.data.polygons])
    P=np.array([v.co[:] for v in m.vertices]); add=np.zeros(len(P)); zb=P[:,2].min()+.012
    for i,p in enumerate(P):
        if p[2]<zb: continue
        d=V(p)-H; r=d.length; d/=r; h=t.ray_cast(H+d*.5,-d,.5)[0]
        if h is not None and h.z>1.55: add[i]=max(0,(h-H).length+gioco-r)
    n=int((add>gioco+1e-4).sum())
    if add.max()<1e-4: return 0
    E=np.array([e.vertices for e in m.edges]); c=np.bincount(E.ravel(),minlength=len(P)); req=add.copy()
    for _ in range(40):
        g=np.zeros(len(P)); np.add.at(g,E[:,0],add[E[:,1]]); np.add.at(g,E[:,1],add[E[:,0]]); add=np.maximum(req,g/np.maximum(c,1)); add[P[:,2]<zb]=0
    D=P-np.array(H); P2=P+D/np.linalg.norm(D,axis=1)[:,None]*add[:,None]
    m.vertices.foreach_set('co',P2.ravel()); 
    if m.shape_keys:
        for k in m.shape_keys.key_blocks: k.data.foreach_set('co',P2.ravel())
    m.update(); print('cupola allargata al massimo mm',round(add.max()*1000,1),'punti scoperti prima',n,flush=True); return n
if __name__=='__main__':
    for n in sys.argv[sys.argv.index('--')+1:]:
        for f in (f'work/p/{n}/fin/{n}.blend',):
            bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f)); print('CUP',n); 
            if cupola(): bpy.ops.wm.save_mainfile(compress=True)
