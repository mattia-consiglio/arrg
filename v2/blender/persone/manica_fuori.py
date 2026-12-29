"""la manica che preme su fianco, cintura o gilet: si misura quanto entra in ogni fotogramma e, con --scrivi, la si riporta fuori
uso: blender --python tools/manica_fuori.py -- [--scrivi] nome …"""
import bpy,sys,os,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
A=sys.argv[sys.argv.index('--')+1:]; SCRIVI='--scrivi' in A
SOTTO=('Calzoni','Cintura','Gilet','Grembiule','Gonna','Corpetto','Fascia')
for n in [a for a in A if a!='--scrivi']:
    f_=os.path.abspath(f'work/p/{n}/fin/{n}.blend'); bpy.ops.wm.open_mainfile(filepath=f_); sc=bpy.context.scene; F0=sc.frame_start
    rig=next(o for o in bpy.data.objects if o.type=='ARMATURE'); o=bpy.data.objects['Camicia']; KB=o.data.shape_keys.key_blocks; N=len(o.data.vertices)
    X=np.empty((len(KB),N*3),np.float32); [k.data.foreach_get('co',X[i]) for i,k in enumerate(KB)]; X=X.reshape(len(KB),N,3).astype(float); chiuso=np.abs(X[-1]-X[0]).max()<1e-4; ult=len(KB)-int(chiuso)
    def g(k):
        q=bpy.data.objects[k].evaluated_get(bpy.context.evaluated_depsgraph_get()); m=q.to_mesh(); M=np.array(q.matrix_world); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); F=[tuple(p.vertices) for p in m.polygons]; q.to_mesh_clear(); return v.reshape(-1,3)@M[:3,:3].T+M[:3,3],F
    D=[];S={k:[] for k in SOTTO if k in bpy.data.objects}; scarto=0
    for i in range(ult):
        sc.frame_set(F0+i)
        if i==0: v,_=g('Camicia'); scarto=np.abs(v[:N]-X[0]).max()
        d=np.full(N,9.)
        for s in('_l','_r'):
            for b,t0 in(('upperarm',.35),('lowerarm',0)):
                p=rig.pose.bones[b+s]; h=np.array(rig.matrix_world@p.head); e=np.array(rig.matrix_world@p.tail)-h; u=np.clip((X[i]-h)@e/(e@e),t0,1); d=np.minimum(d,np.linalg.norm(X[i]-h-u[:,None]*e,axis=1))
        D.append(d)
        for k in S: S[k].append(BVHTree.FromPolygons(*[q if j else q.tolist() for j,q in enumerate(g(k))]))
    GN={g.index for g in o.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand'))}; man=np.array([sum(q.weight for q in v.groups if q.group in GN) for v in o.data.vertices])>.6; I=np.where(man)[0]; E=np.array([e.vertices for e in o.data.edges]); ce=np.maximum(1,np.bincount(E.ravel(),minlength=N))[:,None]
    def dentro(P,i,marg):
        R=np.zeros((N,3))
        for v in I:
            for k in S:
                h=S[k][i].find_nearest(V(P[v]),.032)
                if h[0] is None: continue
                s=(V(P[v])-h[0]).dot(h[1])
                if s<marg and h[3]>1e-6 and abs(s)>.8*h[3] or (s<marg and h[3]<marg):
                    q=np.array(h[1])*(marg-s)
                    if np.linalg.norm(q)>np.linalg.norm(R[v]): R[v]=q
        return R
    prima=[dentro(X[i],i,0) for i in range(ult)]; pr=np.array([np.linalg.norm(p,axis=1).max() for p in prima]); c=int(pr.argmax())
    print('MF',n,'scarto',round(float(scarto),4),'manica',len(I),'chiusa' if chiuso else 'APERTA','fotogrammi dentro',int((pr>.002).sum()),'su',ult,'massimo mm',round(pr.max()*1000),'al',F0+c,'vertici',int((np.linalg.norm(prima[c],axis=1)>.002).sum()),flush=True)
    if not SCRIVI or pr.max()<.003: continue
    Y=X.copy()
    for giro in range(5):
        Q=np.array([dentro(Y[i],i,.005) for i in range(ult)])
        # lo spostamento si allarga sulla stoffa vicina e sui fotogrammi vicini: niente gradini né scatti
        for _ in range(3): Q=np.where(np.linalg.norm(Q,axis=2)[:,:,None]>=np.linalg.norm((np.roll(Q,1,0)+np.roll(Q,-1,0))*.45,axis=2)[:,:,None],Q,(np.roll(Q,1,0)+np.roll(Q,-1,0))*.45)
        for i in range(ult):
            w=Q[i]
            for _ in range(8): s=np.zeros_like(w); np.add.at(s,E[:,0],w[E[:,1]]); np.add.at(s,E[:,1],w[E[:,0]]); s/=ce; w=np.where(np.linalg.norm(w,axis=1)[:,None]>np.linalg.norm(s,axis=1)[:,None],w,s)
            Y[i]+=w
    if chiuso: Y[-1]=Y[0]
    do=[np.linalg.norm(dentro(Y[i],i,0),axis=1).max() for i in range(ult)]; sp=np.linalg.norm(Y-X,axis=2)
    for i,k in enumerate(KB): k.data.foreach_set('co',Y[i].astype(np.float32).ravel())
    o.data.update(); inc=[]
    sc.frame_set(F0+c); a,b=g('Corpo'),g('Camicia'); print('MF',n,'dopo: massimo mm',round(max(do)*1000,1),'spostata al più mm',round(sp.max()*1000),'incroci corpo e camicia',len(BVHTree.FromPolygons(a[0].tolist(),a[1]).overlap(BVHTree.FromPolygons(b[0].tolist(),b[1]))),flush=True)
    bpy.ops.wm.save_mainfile()
