"""calzoni sempre fuori da gamba e calza, grembiule sempre fuori dai calzoni: misura e, con --scrivi, corregge
uso: blender --python tools/gambe_dentro.py -- [--scrivi] nome …"""
import bpy,sys,os,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
A=sys.argv[sys.argv.index('--')+1:]; SCRIVI='--scrivi' in A
for n in [a for a in A if a!='--scrivi']:
    f_=os.path.abspath(f'work/p/{n}/fin/{n}.blend'); bpy.ops.wm.open_mainfile(filepath=f_); sc=bpy.context.scene; F0=sc.frame_start; ob=bpy.data.objects
    rig=next(o for o in ob if o.type=='ARMATURE'); fatto=False
    def g(k):
        o=ob[k]; mv=[(m,m.show_viewport) for m in o.modifiers]
        for m,_ in mv:
            if m.type in('SUBSURF','MULTIRES','SOLIDIFY'): m.show_viewport=False
        q=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=q.to_mesh(); M=np.array(q.matrix_world); v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); F=[tuple(p.vertices) for p in m.polygons]; q.to_mesh_clear()
        for m,s in mv: m.show_viewport=s
        return v.reshape(-1,3)@M[:3,:3].T+M[:3,3],F
    def lontano(v,nomi,t1=1.):
        d=np.full(len(v),9.)
        for b in nomi:
            p=rig.pose.bones[b]; h=np.array(rig.matrix_world@p.head); e=np.array(rig.matrix_world@p.tail)-h; u=np.clip((v-h)@e/(e@e),0,t1); d=np.minimum(d,np.linalg.norm(v-h-u[:,None]*e,axis=1))
        return d
    for veste,sotto,MARG in (('Calzoni',('Corpo','Calze'),.006),('Grembiule',('Calzoni',),.006)):
        if veste not in ob: continue
        o=ob[veste]; KB=o.data.shape_keys.key_blocks; N=len(o.data.vertices); X=np.empty((len(KB),N*3),np.float32); [k.data.foreach_get('co',X[i]) for i,k in enumerate(KB)]; X=X.reshape(len(KB),N,3).astype(float); chiuso=np.abs(X[-1]-X[0]).max()<2e-3; ult=len(KB)-int(chiuso)
        T=[]; zona=[]
        for i in range(ult):
            sc.frame_set(F0+i); L=[]
            for k in sotto:
                v,F=g(k)
                if k=='Corpo': ok=(lontano(v,('thigh_l','thigh_r','calf_l','calf_r'))<.12)&(lontano(v,('hand_l','hand_r','lowerarm_l','lowerarm_r'),1.9)>.11); F=[q for q in F if all(ok[j] for j in q)]
                if F: L.append(BVHTree.FromPolygons(v.tolist(),F))
            T.append(L); zona.append(lontano(X[i],('thigh_l','thigh_r','calf_l','calf_r'))<.3)
        E=np.array([e.vertices for e in o.data.edges]); ce=np.maximum(1,np.bincount(E.ravel(),minlength=N))[:,None]
        def dentro(P,i,marg):
            R=np.zeros((N,3))
            for v in np.where(zona[i])[0]:
                for t in T[i]:
                    h=t.find_nearest(V(P[v]),.04)
                    if h[0] is None: continue
                    s=(V(P[v])-h[0]).dot(h[1])
                    if s<marg and (abs(s)>.75*h[3] or h[3]<marg):
                        q=np.array(h[1])*(marg-s)
                        if np.linalg.norm(q)>np.linalg.norm(R[v]): R[v]=q
            return R
        pr=np.array([np.linalg.norm(dentro(X[i],i,0),axis=1) for i in range(ult)]); c=int(pr.max(1).argmax())
        print('GD',n,veste,'chiuso' if chiuso else 'APERTO','fotogrammi',int((pr.max(1)>.002).sum()),'su',ult,'massimo mm',round(pr.max()*1000),'al',F0+c,'vertici',int((pr[c]>.002).sum()),'dove',X[c][pr[c].argmax()].round(2).tolist(),flush=True)
        if not SCRIVI or pr.max()<.002: continue
        Y=X.copy()
        for giro in range(4):
            Q=np.array([dentro(Y[i],i,MARG) for i in range(ult)]); nq=lambda a: np.linalg.norm(a,axis=2)[:,:,None]
            for _ in range(3): m=(np.roll(Q,1,0)+np.roll(Q,-1,0))*.45; Q=np.where(nq(Q)>=nq(m),Q,m)
            for i in range(ult):
                w=Q[i]
                for _ in range(6): s=np.zeros_like(w); np.add.at(s,E[:,0],w[E[:,1]]); np.add.at(s,E[:,1],w[E[:,0]]); s/=ce; w=np.where(np.linalg.norm(w,axis=1)[:,None]>np.linalg.norm(s,axis=1)[:,None],w,s)
                Y[i]+=w
        if chiuso: Y[-1]=Y[0]
        do=max(np.linalg.norm(dentro(Y[i],i,0),axis=1).max() for i in range(ult)); [k.data.foreach_set('co',Y[i].astype(np.float32).ravel()) for i,k in enumerate(KB)]; o.data.update(); fatto=True
        print('GD',n,veste,'dopo: massimo mm',round(do*1000,1),'spostato al più mm',round(np.linalg.norm(Y-X,axis=2).max()*1000),flush=True)
    if fatto: bpy.ops.wm.save_mainfile()
