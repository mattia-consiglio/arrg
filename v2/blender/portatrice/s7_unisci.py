# unisce le simulazioni, chiude il ciclo, stacca le stoffe dal corpo e misura le compenetrazioni
import bpy,os,struct,time,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/6_dettagli.blend')); sc=bpy.context.scene; T0=time.time()
CY=36; END=sc.frame_end; F0=END-CY; N=['Gonna','Camicia','Code']; print('fotogrammi',F0,END)
S={n:np.load(f'work/sim_{n}.npy') for n in N}
for n in N: print(n,S[n].shape,'finito',np.isfinite(S[n]).all(),'differenza ciclo mm',round(float(np.linalg.norm(S[n][END-1]-S[n][END-1-CY],axis=1).max()*1000),1)); assert len(S[n])==END
B=10
def loop(n):
    out=[]
    for k in range(CY):
        x=S[n][F0-1+k]; w=max(0,(k-(CY-B))/B); w=w*w*(3-2*w); out.append(x*(1-w)+S[n][F0-1+k-CY]*w if w>0 else x.copy())
    return np.array(out,np.float32)
X={n:loop(n) for n in N}
body=bpy.data.objects['Corpo']; body.modifiers['Multires'].levels=2; body.modifiers['Multires'].render_levels=2
def tree(ob):
    e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); co=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',co); co=co.reshape(-1,3); M=np.array(ob.matrix_world); co=co@M[:3,:3].T+M[:3,3]
    m.calc_loop_triangles(); t=np.empty(len(m.loop_triangles)*3,np.int32); m.loop_triangles.foreach_get('vertices',t); e.to_mesh_clear(); return BVHTree.FromPolygons(co.tolist(),t.reshape(-1,3).tolist()),co
topo={}
for n in N:
    m=bpy.data.objects[n].data; E=np.array([e.vertices for e in m.edges]); m.calc_loop_triangles(); topo[n]=(E,np.bincount(E.ravel(),minlength=len(m.vertices))[:,None],[tuple(t.vertices) for t in m.loop_triangles])
def push(x,tr,gap,n,only=None):
    E,c,_=topo[n]; d=np.zeros_like(x); worst=0
    for i in (range(len(x)) if only is None else only):
        h,nn,_,dist=tr.find_nearest(x[i],.05)
        if h is None: continue
        s=(V(x[i])-h).dot(nn); s=dist if s>=0 else -dist
        if s<gap and s>-.04: d[i]=(np.array(nn)*(gap-s)); worst=min(worst,s)
    if d.any():
        m=np.linalg.norm(d,axis=1)>0; g=d.copy()
        for _ in range(3):
            a=np.zeros_like(g); np.add.at(a,E[:,0],g[E[:,1]]); np.add.at(a,E[:,1],g[E[:,0]]); g=np.where(m[:,None],d,a/c*.8)
        x+=g.astype(np.float32)
    return worst
import sys; sys.path.insert(0,os.path.abspath('tools')); from rifinisci import distendi
# la punta del seno, sotto la stoffa, si arrotonda: la camicia non deve segnarla
bm_=body.data; P_=np.array([v.co for v in bm_.vertices]); E8=np.array([e.vertices for e in bm_.edges]); c8=np.bincount(E8.ravel(),minlength=len(P_))[:,None]; w_=np.zeros(len(P_))
for sg in (1,-1):
    q=np.where((P_[:,0]*sg>.04)&(P_[:,0]*sg<.16)&(P_[:,2]>1.1)&(P_[:,2]<1.32))[0]; ap=P_[q[P_[q,1].argmin()]]; w_=np.maximum(w_,np.clip(1.5-np.linalg.norm(P_-ap,axis=1)/.032,0,1)*(np.abs(P_[:,2]-1.21)<.12)); print('punta',ap.round(3))
for _ in range(30): s_=np.zeros_like(P_); np.add.at(s_,E8[:,0],P_[E8[:,1]]); np.add.at(s_,E8[:,1],P_[E8[:,0]]); P_+=(s_/c8-P_)*(.5*w_)[:,None]
bm_.vertices.foreach_set('co',P_.astype(np.float32).ravel()); bm_.update()
xs=X['Camicia'][0]; ES=topo['Camicia'][0]; cs=topo['Camicia'][1]; sc.frame_set(F0); w2=np.zeros(len(xs)); rc=np.array([v.co for v in bpy.data.objects['Camicia'].data.vertices])
for sg in (1,-1): q=np.where((rc[:,0]*sg>.03)&(rc[:,0]*sg<.17)&(rc[:,2]>1.1)&(rc[:,2]<1.32))[0]; ap=rc[q[rc[q,1].argmin()]]; w2=np.maximum(w2,np.clip(1.6-np.linalg.norm(rc-ap,axis=1)/.035,0,1))
for x in X['Camicia']:
    for _ in range(45): s_=np.zeros_like(x); np.add.at(s_,ES[:,0],x[ES[:,1]]); np.add.at(s_,ES[:,1],x[ES[:,0]]); x+=((s_/cs-x)*(.5*w2)[:,None]).astype(np.float32)
distendi(X['Camicia'],topo['Camicia'][0],topo['Camicia'][2],'camicia',forza=25,anelli=5)
before={n:0 for n in N}; after={n:[0,0] for n in N}; altri={}; SAND=[o for o in bpy.data.objects if o.name.startswith(('Suola','Striscia','Cinturino'))]
for k in range(CY):
    sc.frame_set(F0+k); tb,_=tree(body); ts,fc=tree(bpy.data.objects['Fascia']); FZ=float(fc[:,2].mean())
    for n in N:
        x=X[n][k]; before[n]=max(before[n],len(BVHTree.FromPolygons(x.tolist(),topo[n][2]).overlap(tb)))
        for it in range(3): push(x,tb,.0025 if n!='Gonna' else .0035,n)
    tc=BVHTree.FromPolygons(X['Camicia'][k].tolist(),topo['Camicia'][2])
    for it in range(2): push(X['Code'][k],tc,.003,'Code')
    st_=[tree(o) for o in SAND]; st=[q[0] for q in st_]; CEN={o.name:q[1].mean(0) for o,q in zip(SAND,st_)}
    for it in range(7):
        x=X['Gonna'][k]; lo=np.where(x[:,2]<.5)[0]
        push(x,tb,.0035,'Gonna'); push(x,tb,.0085,'Gonna',lo)
        for q in st: push(x,q,.005,'Gonna',lo)
    # se un lembo resta infilato nella suola, si allontana dal piede
    E_,c_,F_=topo['Gonna']
    for it in range(40):
        t_=BVHTree.FromPolygons(x.tolist(),F_); hit=set()
        for o,q in zip(SAND,st):
            for a_,_b in t_.overlap(q): hit|={(v,o.name) for v in F_[a_]}
        if not hit: break
        d=np.zeros_like(x)
        for v,nm in hit:
            q=st[[o.name for o in SAND].index(nm)]; cc=CEN[nm]; w=x[v]-cc; w[2]*=.3; d[v]=w/np.linalg.norm(w)*.003
        gg=d.copy(); m_=np.abs(d).sum(1)>0
        for _ in range(4):
            a2=np.zeros_like(gg); np.add.at(a2,E_[:,0],gg[E_[:,1]]); np.add.at(a2,E_[:,1],gg[E_[:,0]]); gg=np.where(m_[:,None],d,a2/c_*.9)
        x+=gg.astype(np.float32)
    tg=BVHTree.FromPolygons(X['Gonna'][k].tolist(),topo['Gonna'][2])
    for nm,a_,b_ in (('gonna-fascia',tg,ts),('sandali-gonna',tg,None),('fascia-corpo',ts,tb),('foulard-corpo',tree(bpy.data.objects['Foulard'])[0],tb)):
        q=len(a_.overlap(b_)) if b_ else sum(len(a_.overlap(tree(o)[0])) for o in SAND); altri[nm]=max(altri.get(nm,0),q)
    for n in N:
        t=BVHTree.FromPolygons(X[n][k].tolist(),topo[n][2]); o=len(t.overlap(tb)); after[n][0]=max(after[n][0],o); after[n][1]+=o>0
    if k in (0,5): print(k,round(time.time()-T0),'s',flush=True)
print('triangoli che si attraversano col corpo, fotogramma peggiore: prima',before,'dopo [max, fotogrammi]',after)
print('altri incroci, fotogramma peggiore',altri)
os.makedirs('work/fin',exist_ok=True)
for n in N:
    x=np.concatenate([X[n],X[n][:1]]); o=bpy.data.objects[n]; o.modifiers.remove(o.modifiers['Armature']); o.data.vertices.foreach_set('co',x[0].ravel())
    for j in range(CY+1):
        kb=o.shape_key_add(name=f'{n} {j:02d}',from_mix=False); kb.data.foreach_set('co',x[j].ravel()); kb.interpolation='KEY_LINEAR'
    K=o.data.shape_keys; K.use_relative=False; fr=[b.frame for b in K.key_blocks]
    for f,e in ((F0,fr[0]),(END,fr[-1])): K.eval_time=e; K.keyframe_insert('eval_time',frame=f)
    fc=K.animation_data.action.layers[0].strips[0].channelbags[0].fcurves[0]
    for kp in fc.keyframe_points: kp.interpolation='LINEAR'
    s=o.modifiers.new('Spessore','SOLIDIFY'); s.thickness=.0012; s.offset=1
    if n!='Gonna': u=o.modifiers.new('Liscio','SUBSURF'); u.levels=0; u.render_levels=1
# prova: quello che Blender mostra è quello che è stato misurato
for q in (0,7,20,35):
    sc.frame_set(F0+q); dg=bpy.context.evaluated_depsgraph_get()
    for n in N:
        o=bpy.data.objects[n]; o.modifiers['Spessore'].show_viewport=False; dg.update(); e=o.evaluated_get(dg).data; b=np.empty(len(e.vertices)*3,np.float32); e.vertices.foreach_get('co',b); err=np.abs(b.reshape(-1,3)-X[n][q]).max(); assert err<1e-4,(n,q,err); o.modifiers['Spessore'].show_viewport=True
print('forme animate uguali alla simulazione')
gap=0
for q in range(0,CY,3):
    sc.frame_set(F0+q); _,bc=tree(body)
    for s_,l_ in ((1,'_l'),(-1,'_r')):
        ts_,_c=tree(bpy.data.objects['Suola'+l_])
        if q==0: ft=[v for v in body.data.vertices if v.co.x*s_>0 and v.co.z<.1]; ym=max(v.co.y for v in ft); zm=min(v.co.z for v in ft if v.co.y>ym-.05); rest=[v.index for v in ft if v.co.y>ym-.05 and v.co.z<zm+.006]; HE=globals().setdefault('HE',{}); HE[s_]=rest
        gap=max(gap,max(ts_.find_nearest(V(bc[i]))[3] for i in HE[s_]))
print('tallone staccato dalla suola, al massimo mm',round(gap*1000,1))
sc.frame_start=F0; sc.frame_end=END-1; sc.frame_set(F0)
for b in body.modifiers:
    if b.type=='MULTIRES': b.levels=1; b.render_levels=3
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/fin/portatrice.blend'),compress=True); print('totale',round(time.time()-T0),'s')
