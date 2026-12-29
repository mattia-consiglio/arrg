"""Spiana le punte che la simulazione lascia nella stoffa (un vertice tirato in fuori, come un capezzolo sulla coscia) senza toccare le pieghe.
Uso: spiana.py -- nome [nome ...]: corregge calzoni e grembiule nel file finito della persona, in tutti i fotogrammi."""
import numpy as np
def _media(Q,E,c):
    N=Q.shape[0]; return np.stack([np.bincount(E[:,0],Q[E[:,1],a],N)+np.bincount(E[:,1],Q[E[:,0],a],N) for a in range(Q.shape[1])],1)/c[:,None]
def spiana(X,E,soglia=(.019,.027),giri=45):
    "X: fotogrammi x vertici x 3 (ciclo chiuso, senza il primo ripetuto); E: spigoli. Torna le posizioni nuove"
    K,N,_=X.shape; c=np.bincount(E.ravel(),minlength=N).astype(float); c[c==0]=1; b=c<4
    for _ in range(4): b2=b.copy(); b2[E[b[E[:,0]],1]]=True; b2[E[b[E[:,1]],0]]=True; b=b2
    W=np.zeros((K,N))
    for k in range(K):
        Q=X[k]
        for _ in range(12): Q=_media(Q,E,c)
        d=np.linalg.norm(X[k]-Q,axis=1); d[b]=0; w=np.clip((d-soglia[0])/(soglia[1]-soglia[0]),0,1)
        for _ in range(4): m=np.zeros(N); np.maximum.at(m,E[:,0],w[E[:,1]]); np.maximum.at(m,E[:,1],w[E[:,0]]); w=np.maximum(w,m*.9)
        for _ in range(4): w=_media(w[:,None],E,c)[:,0]
        w[b&(c<4)]=0; W[k]=w
    h=np.hanning(11)[1:-1]; h/=h.max(); T=np.max([np.roll(W,s,0)*q for s,q in zip(range(-4,5),h)],0); T=sum(np.roll(T,s,0) for s in (-2,-1,0,1,2))/5 # il peso entra ed esce piano nel tempo
    Y=X.copy()
    for k in range(K):
        if T[k].max()<.02: continue
        w=T[k][:,None]*.75
        for _ in range(giri): Y[k]+=w*(_media(Y[k],E,c)-Y[k])
    return Y,T
if __name__=='__main__':
    import bpy,sys
    from mathutils import Vector as V
    from mathutils.bvhtree import BVHTree
    for n in sys.argv[sys.argv.index('--')+1:]:
        f=f'work/p/{n}/fin/{n}.blend'; bpy.ops.wm.open_mainfile(filepath=f); sc=bpy.context.scene; F0=sc.frame_start; base=None
        def ev(k):
            q=bpy.data.objects[k]; e=q.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); P=[tuple(q.matrix_world@v.co) for v in m.vertices]; F=[tuple(p.vertices) for p in m.polygons]; e.to_mesh_clear(); return BVHTree.FromPolygons(P,F)
        def inc():
            r=[0,0,0]
            for g in range(F0,sc.frame_end,max(1,(sc.frame_end-F0)//6)):
                sc.frame_set(g); c=ev('Calzoni')
                for i,k in enumerate(('Corpo','Camicia','Grembiule')):
                    if k in bpy.data.objects: r[i]=max(r[i],len(c.overlap(ev(k))))
            return r
        a=inc()
        for g in ('Calzoni','Grembiule'):
            o=bpy.data.objects.get(g)
            if not o or not o.data.shape_keys: continue
            me=o.data; KB=me.shape_keys.key_blocks; N=len(me.vertices); E=np.empty(len(me.edges)*2,'i'); me.edges.foreach_get('vertices',E); E=E.reshape(-1,2); X=np.empty((len(KB),N*3),'f')
            for i,k in enumerate(KB): k.data.foreach_get('co',X[i])
            X=X.reshape(len(KB),N,3).astype(float); chiuso=np.abs(X[-1]-X[0]).max()<1e-4; ult=len(KB)-int(chiuso); Y=X.copy(); Y[:ult],T=spiana(X[:ult],E)
            # la stoffa spianata resta fuori da ciò che copre
            sotto=[k for k in (('Corpo','Calze') if g=='Calzoni' else ('Calzoni',)) if k in bpy.data.objects]; fuori=0
            for i in range(ult):
                I=np.where(np.linalg.norm(Y[i]-X[i],axis=1)>.0005)[0]
                if not len(I): continue
                sc.frame_set(F0+i); TT=[ev(k) for k in sotto]
                for _ in range(2):
                    D=np.zeros((N,3))
                    for v in I:
                        for t_ in TT:
                            h=t_.find_nearest(V(Y[i,v]),.08)
                            if h[0] is None: continue
                            s=(V(Y[i,v])-h[0]).dot(h[1])
                            if s<.008 and h[3]<.06: q=np.array(h[1])*(.008-s); D[v]=q if np.linalg.norm(q)>np.linalg.norm(D[v]) else D[v]
                    D=np.where(np.linalg.norm(D,axis=1)[:,None]>0,D,0); m_=np.linalg.norm(D,axis=1)>0; fuori+=int(m_.sum()); Y[i]+=D
            if chiuso: Y[-1]=Y[0]
            m=np.linalg.norm(Y-X,axis=2); print('SP',n,g,'chiuso' if chiuso else 'APERTO','chiavi',len(KB),'fotogrammi',sc.frame_end-F0,'mosso mm',round(m.max()*1000),'vertici toccati %',round(float((m>.002).mean())*100,1),'rimessi fuori',fuori,flush=True)
            for i,k in enumerate(KB): k.data.foreach_set('co',Y[i].astype('f').ravel())
            me.vertices.foreach_set('co',Y[0].astype('f').ravel()); me.update()
        print('SP',n,'incroci calzoni con corpo, camicia, grembiule: prima',a,'dopo',inc(),flush=True); bpy.context.preferences.filepaths.save_version=0; bpy.ops.wm.save_mainfile(compress=True)
