# unisce le simulazioni, chiude il ciclo, stacca le stoffe dal corpo e misura le compenetrazioni
import bpy,os,struct,time,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import sys; sys.path.insert(0,os.path.abspath('tools')); from gente import chi; C=chi()
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/6_dettagli.blend')); sc=bpy.context.scene; T0=time.time()
CY=int(sc.get('giro',36)); END=sc.frame_end; F0=END-CY; FU='Grembiule' if 'Grembiule' in bpy.data.objects else 'Gilet' if 'Gilet' in bpy.data.objects else None; N=['Calzoni','Camicia']+([FU] if FU else []); print('fotogrammi',F0,END)
S={n:np.load(f'work/uomo/sim_{n}.npy') for n in N}
for n in N: print(n,S[n].shape,'finito',np.isfinite(S[n]).all(),'differenza ciclo mm',round(float(np.linalg.norm(S[n][END-1]-S[n][END-1-CY],axis=1).max()*1000),1)); assert len(S[n])==END
B=10
COSE=[o.name for o in bpy.data.objects if o.get('cosa')]
def loop(n):
    out=[]
    for k in range(CY):
        x=S[n][F0-1+k]; w=max(0,(k-(CY-B))/B); w=w*w*(3-2*w); out.append(x*(1-w)+S[n][F0-1+k-CY]*w if w>0 else x.copy())
    return np.array(out,np.float32)
X={n:loop(n) for n in N}
if C.get('eta'): # i calzoni di chi corre sono stretti al ginocchio: la calza che sta sotto non si vede e non serve
    import bmesh
    o=bpy.data.objects['Calze']; zo=min(v.co.z for v in bpy.data.objects['Calzoni'].data.vertices)+.05; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>zo],context='VERTS'); bm.to_mesh(o.data); bm.free(); print('calza fino a',round(zo,3))
body=bpy.data.objects['Corpo']; body.modifiers['Multires'].levels=2; body.modifiers['Multires'].render_levels=2
def tree(ob):
    e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); co=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',co); co=co.reshape(-1,3); M=np.array(ob.matrix_world); co=co@M[:3,:3].T+M[:3,3]
    m.calc_loop_triangles(); t=np.empty(len(m.loop_triangles)*3,np.int32); m.loop_triangles.foreach_get('vertices',t); e.to_mesh_clear(); return BVHTree.FromPolygons(co.tolist(),t.reshape(-1,3).tolist()),co
topo={}
for n in N:
    m=bpy.data.objects[n].data; E=np.array([e.vertices for e in m.edges]); m.calc_loop_triangles(); topo[n]=(E,np.bincount(E.ravel(),minlength=len(m.vertices))[:,None],[tuple(t.vertices) for t in m.loop_triangles])
def punte(n,lim=.003): # un punto solo che sporge dalla stoffa sembra un bottone: rientra tra i vicini
    E,c,_=topo[n]; x0=X[n][0]; ok=(abs(x0[:,0])>.035)&(x0[:,2]<.74); fe={}
    for p in bpy.data.objects[n].data.polygons:
        for k in p.edge_keys: fe[k]=fe.get(k,0)+1
    ok[[v for k,q in fe.items() if q==1 for v in k]]=False
    def med(x): s=np.zeros_like(x); np.add.at(s,E[:,0],x[E[:,1]]); np.add.at(s,E[:,1],x[E[:,0]]); return s/c
    for x in X[n]:
        for _ in range(4): d=x-med(x); r=d-med(d); q=np.linalg.norm(r,axis=1)[:,None]; x-=np.where(ok[:,None],r*np.clip(1-lim/(q+1e-9),0,1)*.7,0).astype(np.float32)
punte('Calzoni')
def push(x,tr,gap,n,only=None,mx=.04,sm=3):
    E,c,_=topo[n]; d=np.zeros_like(x); worst=0
    for i in (range(len(x)) if only is None else only):
        h,nn,_,dist=tr.find_nearest(x[i],.05)
        if h is None: continue
        s=(V(x[i])-h).dot(nn); s=dist if s>=0 else -dist
        if s<gap and s>-mx: d[i]=(np.array(nn)*(gap-s)); worst=min(worst,s)
    if d.any():
        m=np.linalg.norm(d,axis=1)>0; g=d.copy()
        for _ in range(sm):
            a=np.zeros_like(g); np.add.at(a,E[:,0],g[E[:,1]]); np.add.at(a,E[:,1],g[E[:,0]]); g=np.where(m[:,None],d,a/c*(.8 if sm<9 else .97))
        x+=g.astype(np.float32)
    return worst

O=lambda n:bpy.data.objects[n]; body.modifiers['Sotto le calze'].show_viewport=False
WA={}; 
for n in N:
    o=O(n); gi={g.index for g in o.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand'))}; WA[n]=np.array([sum(q.weight for q in v.groups if q.group in gi) for v in o.data.vertices])
ZC_=[v.co.z for v in O('Camicia').data.vertices]; torso=[f for f in topo['Camicia'][2] if all(WA['Camicia'][i]<.15+.33*max(0,min(1,(ZC_[i]-1.14)/.08)) for i in f)]; dorso=[f for f in topo['Camicia'][2] if WA['Camicia'][list(f)].mean()<.5]; manica=[f for f in topo['Camicia'][2] if WA['Camicia'][list(f)].mean()>=.5]; mbassa=[f for f in manica if max(O('Camicia').data.vertices[i].co.z for i in f)<1.16]; basso=[v.index for v in O('Camicia').data.vertices if v.co.z<1.06 and WA['Camicia'][v.index]<.3]; man=np.where((WA['Camicia']>=.5)&(np.array([v.co.z for v in O('Camicia').data.vertices])<1.12))[0]
bvh=lambda n,k,F=None:BVHTree.FromPolygons(X[n][k].tolist(),F or topo[n][2])
FISSI=['Cintura','Risvolto_l','Risvolto_r','Colletto','Calze','Scarpa_l','Scarpa_r','Fibbia_l','Fibbia_r']; before={n:0 for n in N}; after={}
DOVE={}
def conta(nm,a,b,k):
    ov=a.overlap(b); q=len(ov); a0,b0=nm.split('-') if nm.count('-')==1 else (nm,'')
    if q>after.get(nm,[0])[0] and a0 in X: DOVE[nm]=np.percentile(np.array([X[a0][k][list(topo[a0][2][i])].mean(0) for i,_ in ov]),[5,50,95],axis=0).round(3).tolist()
    w=after.setdefault(nm,[0,0]); w[0]=max(w[0],q); w[1]+=q>0
import sys; sys.path.insert(0,os.path.abspath('tools')); from rifinisci import distendi,orlo_dolce
if C: # la camicia si muove poco rispetto al corpo: dove la simulazione l'ha trascinata lontano, torna vicina
    x0=[]; EC,cC,_=topo['Camicia']
    for k in range(CY): sc.frame_set(F0+k); x0.append(tree(O('Camicia'))[1])
    x0=np.array(x0,np.float32); d_=X['Camicia']-x0; l_=np.linalg.norm(d_,axis=2,keepdims=True); LM=.028; print('camicia, distanza dalle ossa cm: massima',round(float(l_.max()*100),1),'punti fermati',int((l_>LM).any(0).sum())); d_*=LM*np.tanh(l_/LM)/np.maximum(l_,1e-6)
    for k in range(CY):
        for _ in range(6): a_=np.zeros_like(d_[k]); np.add.at(a_,EC[:,0],d_[k][EC[:,1]]); np.add.at(a_,EC[:,1],d_[k][EC[:,0]]); d_[k]=d_[k]*.5+a_/cC*.5
    X['Camicia'][:]=x0+d_
for n in N: distendi(X[n],topo[n][0],topo[n][2],n)
orlo_dolce(X['Calzoni'],topo['Calzoni'][0],topo['Calzoni'][2],40)
# il gilet posa sulla spalla: dove si stacca dalla camicia si riavvicina
if FU=='Gilet':
 RG=np.array([v.co for v in O('Gilet').data.vertices]); wg=np.clip((RG[:,2]-1.24)/.07,0,1); wg=wg*wg*(3-2*wg); EG,cG,_=topo['Gilet']
 for k in range(CY):
    x=X['Gilet'][k]; t_=bvh('Camicia',k); d_=np.zeros_like(x)
    for i in np.where(wg>0)[0]:
        h,nn,_,dist=t_.find_nearest(V(x[i]),.09)
        if h is not None and dist>.0055: d_[i]=(np.array(h)-x[i])*(1-.0055/dist)*wg[i]
    for _ in range(4): a=np.zeros_like(d_); np.add.at(a,EG[:,0],d_[EG[:,1]]); np.add.at(a,EG[:,1],d_[EG[:,0]]); d_=d_*.5+a/cG*.5
    x+=d_.astype(np.float32)
zs=[]
for k in range(CY):
    sc.frame_set(F0+k); tb,_=tree(body); f_={n:tree(O(n)) for n in FISSI}; ft=[tree(O(n))[0] for n in COSE]; fuori_=[(n,t_) for n,t_ in zip(COSE,ft)]; zs.append(min(tree(O('Suola'+l))[1][:,2].min() for l in ('_l','_r')))
    for n in N: before[n]=max(before[n],len(bvh(n,k).overlap(tb)))
    for it in range(4): push(X['Camicia'][k],tb,.0025,'Camicia')
    for t_ in ft: # le stoffe cedono a ciò che si porta o si stringe
        for n in N: push(X[n][k],t_,.003,n,mx=.03)
    gambe=np.where(X['Calzoni'][k][:,2]<.62)[0]
    for it in range(6):
        push(X['Calzoni'][k],tb,.0035,'Calzoni',sm=3 if it>1 else 24)
        push(X['Calzoni'][k],f_['Calze'][0],.0035,'Calzoni',gambe)
    ci=f_['Cintura'][0]; xc=X['Camicia'][k] # la camicia infilata sta dentro la cintura
    for it in range(8):
        for v in basso:
            h,nn,_,d_=ci.find_nearest(V(xc[v]),.03)
            if h is None: continue
            if nn.dot(V((xc[v][0],xc[v][1]+.02,0)))<0: nn=-nn
            s_=(V(xc[v])-h).dot(nn)
            if s_>-.0025: xc[v]-=np.array(nn)*(s_+.0025)
        push(xc,tb,.0015,'Camicia',basso)
    for it in range(30 if FU else 0):
        for tr,g_ in ((bvh('Camicia',k,torso),.0032),(bvh('Calzoni',k),.0045),(ci,.0035)): push(X[FU][k],tr,g_,FU,mx=.05)
        push(X['Camicia'][k],bvh(FU,k),.0032,'Camicia',man,mx=.02); push(X['Camicia'][k],tb,.0022,'Camicia')
        if it>5 and it%3==0 and not bvh(FU,k).overlap(bvh('Camicia',k)) and not bvh('Camicia',k).overlap(tb) and not bvh(FU,k).overlap(tb): break
        if it<29:
            for tr in (bvh('Camicia',k,mbassa),f_['Risvolto_l'][0],f_['Risvolto_r'][0]): push(X[FU][k],tr,.003,FU,mx=.03)
    ci=f_['Cintura'][0]; xc=X['Camicia'][k] # la camicia infilata sta dentro la cintura
    for it in range(8):
        for v in basso:
            h,nn,_,d_=ci.find_nearest(V(xc[v]),.03)
            if h is None: continue
            if nn.dot(V((xc[v][0],xc[v][1]+.02,0)))<0: nn=-nn
            s_=(V(xc[v])-h).dot(nn)
            if s_>-.0012: xc[v]-=np.array(nn)*(s_+.0012)
        push(xc,tb,.0006,'Camicia',basso)
    if FU=='Grembiule': # dove tocca ancora i calzoni il cuoio va un poco avanti
        for _ in range(60):
            hit={i for a,_b in bvh(FU,k).overlap(bvh('Calzoni',k)) for i in topo[FU][2][a]}
            if not hit: break
            d_=np.zeros_like(X[FU][k]); d_[list(hit),1]=-.0022; E,c,_t=topo[FU]
            for _s in range(4): g_=np.zeros_like(d_); np.add.at(g_,E[:,0],d_[E[:,1]]); np.add.at(g_,E[:,1],d_[E[:,0]]); d_=np.minimum(d_,g_/c)
            X[FU][k]+=d_
    B_={n:bvh(n,k) for n in N}
    mk_=body.modifiers['Sotto le calze']; mk_.show_viewport=True; tv,_=tree(body); mk_.show_viewport=False # si misura la pelle che esiste davvero
    for n in N: conta(n+'-corpo',B_[n],tv,k)
    if FU: conta(FU+'-Calzoni',B_[FU],B_['Calzoni'],k); conta(FU+'-Camicia busto',B_[FU],bvh('Camicia',k,dorso),k); conta(FU+'-Camicia manica',B_[FU],bvh('Camicia',k,manica),k)
    for n_,t_ in fuori_:
        for n in N: conta(n+'-'+n_,B_[n],t_,k)
    for a,b in ((FU,'Cintura'),('Camicia','Cintura'),(FU,'Risvolto_l'),(FU,'Risvolto_r'),('Calzoni','Risvolto_l'),('Calzoni','Risvolto_r'),('Calzoni','Calze'),(FU,'Colletto')):
        if a: conta(a+'-'+b,B_[a],f_[b][0],k)
    for l in ('_l','_r'): conta('Risvolto-corpo',f_['Risvolto'+l][0],tv,k); conta('Scarpa-calza',f_['Scarpa'+l][0],f_['Calze'][0],k)
    if k in (0,5): print(k,round(time.time()-T0),'s',flush=True)
print('dove',DOVE); print('col corpo prima',before); print('dopo [triangoli nel fotogramma peggiore, fotogrammi]',after); print('suola, z minimo per fotogramma mm',(np.array(zs)*1000).round(1).tolist())
sc['terra']=float(np.median(zs)); body.modifiers['Sotto le calze'].show_viewport=True
# bottoni: diciotto in fila sull'orlo destro del gilet, incollati alla stoffa
g=O(FU or 'Camicia').data; cnt={}
for p in g.polygons:
    for a in p.edge_keys: cnt[a]=cnt.get(a,0)+1
R0=np.array([v.co for v in g.vertices]); bo={v for a,c in cnt.items() if c==1 for v in a}; col=sorted([v for v in bo if .005<R0[v][0]<.12 and R0[v][1]<-.05 and .86<R0[v][2]<1.33],key=lambda v:R0[v][2]); P_=R0[col]; zz=np.linspace(.885,1.31,18) if FU=='Gilet' else []; q0=bpy.data.materials['Corno']; NB=20; tri=topo[FU or 'Camicia'][2]
def bott(x):
    t_=BVHTree.FromPolygons(R0.tolist(),tri); vv=[]
    for z in zz:
        i=np.interp(z,P_[:,2],range(len(col))); e0=np.array([np.interp(z,P_[:,2],P_[:,a]) for a in range(3)]); h=t_.find_nearest(V(e0)+V((.013,0,0))); f=tri[h[2]]; A=np.linalg.solve(np.array([R0[f[0]],R0[f[1]],R0[f[2]]]).T+np.eye(3)*1e-9,np.array(h[0])); a,b,c=(x[j] for j in f); n_=np.cross(b-a,c-a); n_/=np.linalg.norm(n_); p=A[0]*a+A[1]*b+A[2]*c
        u=np.array([0,0,1.])-n_*n_[2]; u/=np.linalg.norm(u); s_=np.cross(n_,u); n0=np.cross(R0[f[1]]-R0[f[0]],R0[f[2]]-R0[f[0]]); sg=1 if n0[1]<0 else -1
        for r_,h_ in ((1,.002),(1.02,.0032),(.94,.0044),(.8,.004),(.45,.0046),(.01,.0048)):
            for j in range(NB): w=2*np.pi*j/NB; vv.append(p+(s_*np.cos(w)+u*np.sin(w))*.0066*r_+n_*sg*h_)
    return np.array(vv,np.float32)
if FU=='Gilet': X['Bottoni']=np.array([bott(X['Gilet'][k]) for k in range(CY)]); ff=[(b*120+k*NB+i,b*120+k*NB+(i+1)%NB,b*120+(k+1)*NB+(i+1)%NB,b*120+(k+1)*NB+i) for b in range(18) for k in range(5) for i in range(NB)]
if FU=='Gilet': md=bpy.data.meshes.new('Bottoni'); md.from_pydata(X['Bottoni'][0].tolist(),[],ff); md.materials.append(q0); bb=bpy.data.objects.new('Bottoni',md); sc.collection.objects.link(bb); bb.modifiers.new('Armature','ARMATURE'); N.append('Bottoni')
if FU=='Gilet': [setattr(p,'use_smooth',True) for p in md.polygons]
if FU=='Grembiule': # lacci di cuoio: uno al collo e uno in vita, incollati alla camicia
    RC=np.array([v.co for v in O('Camicia').data.vertices]); tC=topo['Camicia'][2]; tC=dorso; bC=BVHTree.FromPolygons(RC.tolist(),tC); via=[]; bb0=[v.co for v in O('Corpo').data.vertices]
    def nastro(pts,larga,mezzo): # pts sul busto, larga: verso della larghezza
        r=[]
        for p,w in zip(pts,larga):
            for s_ in (-1,-.33,.33,1): h=bC.find_nearest(p+w*s_*mezzo); r.append(h)
        return r
    def poi_(d,n):
        o=[]
        for i in range(len(d)-1):
            a,b,c,e=(V(d[max(0,min(len(d)-1,i+j))]) for j in (-1,0,1,2))
            for q in range(n): t=q/n; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-e)*t*t+(3*b-3*c+e-a)*t**3))
        return o+[V(d[-1])]
    M_=[]; F_=[]
    for d in ([(.108,-.13,1.262),(.112,-.12,1.32),(.105,-.06,1.41),(.088,.0,1.445),(.055,.06,1.425),(0,.085,1.405),(-.055,.06,1.425),(-.088,.0,1.445),(-.105,-.06,1.41),(-.112,-.12,1.32),(-.108,-.13,1.262)],[(.150,-.10,1.072),(.175,-.03,1.072),(.15,.06,1.072),(.08,.11,1.072),(0,.12,1.072),(-.08,.11,1.072),(-.15,.06,1.072),(-.175,-.03,1.072),(-.150,-.10,1.072)]):
        pt=poi_(d,9); b0=len(M_); hs=[bC.find_nearest(p) for p in pt]; pt=[h[0] for h in hs]; tg=[(pt[min(len(pt)-1,i+1)]-pt[max(0,i-1)]).normalized() for i in range(len(pt))]; M_+=nastro(pt,[t.cross(h[1]).normalized() for t,h in zip(tg,hs)],.0095); F_+=[(b0+i*4+j,b0+i*4+j+1,b0+i*4+j+5,b0+i*4+j+4) for i in range(len(pt)-1) for j in range(3)]
    fi=np.array([tC[h[2]] for h in M_]); w_=np.array([np.linalg.solve(np.array([RC[a] for a in tC[h[2]]]).T+np.eye(3)*1e-9,np.array(h[0])) for h in M_])
    def lacci(x):
        a,b,c=x[fi[:,0]],x[fi[:,1]],x[fi[:,2]]; n_=np.cross(b-a,c-a); n_/=np.linalg.norm(n_,axis=1)[:,None]; o_=np.array([V(p).dot(V((p[0],p[1]+.01,.25*(p[2]-1.2)))) for p in n_]); return (a*w_[:,:1]+b*w_[:,1:2]+c*w_[:,2:]+n_*.0032).astype(np.float32)
    X['Lacci']=np.array([lacci(X['Camicia'][k]) for k in range(CY)]); md=bpy.data.meshes.new('Lacci'); md.from_pydata(X['Lacci'][0].tolist(),[],F_); md.materials.append(bpy.data.materials['Cuoio del grembiule']); bb=bpy.data.objects.new('Lacci',md); sc.collection.objects.link(bb); bb.modifiers.new('Armature','ARMATURE'); N.append('Lacci'); md.uv_layers.new(name='UV'); [setattr(p,'use_smooth',True) for p in md.polygons]
    if np.mean([V(p.normal).dot(V((p.center.x,p.center.y+.01,.2))) for p in md.polygons])<0: md.flip_normals()
os.makedirs('work/uomo/fin',exist_ok=True)
for n in N:
    x=np.concatenate([X[n],X[n][:1]]); o=bpy.data.objects[n]; o.modifiers.remove(o.modifiers['Armature']); o.data.vertices.foreach_set('co',x[0].ravel())
    for j in range(CY+1):
        kb=o.shape_key_add(name=f'{n} {j:02d}',from_mix=False); kb.data.foreach_set('co',x[j].ravel()); kb.interpolation='KEY_LINEAR'
    K=o.data.shape_keys; K.use_relative=False; fr=[b.frame for b in K.key_blocks]
    for f,e in ((F0,fr[0]),(END,fr[-1])): K.eval_time=e; K.keyframe_insert('eval_time',frame=f)
    fc=K.animation_data.action.layers[0].strips[0].channelbags[0].fcurves[0]
    for kp in fc.keyframe_points: kp.interpolation='LINEAR'
    s=o.modifiers.new('Spessore','SOLIDIFY'); s.thickness={'Gilet':.0024,'Calzoni':.0016,'Grembiule':.0026,'Lacci':.0022}.get(n,.0012); s.offset=1
    if n=='Bottoni': o.modifiers.remove(s); o.modifiers.new('Spessore','SOLIDIFY').thickness=0; continue
    u=o.modifiers.new('Liscio','SUBSURF'); u.levels=0; u.render_levels=1
# prova: quello che Blender mostra è quello che è stato misurato
for q in sorted({0,7,min(20,CY-1),CY-1}):
    sc.frame_set(F0+q); dg=bpy.context.evaluated_depsgraph_get()
    for n in N:
        o=bpy.data.objects[n]; o.modifiers['Spessore'].show_viewport=False; dg.update(); e=o.evaluated_get(dg).data; b=np.empty(len(e.vertices)*3,np.float32); e.vertices.foreach_get('co',b); err=np.abs(b.reshape(-1,3)-X[n][q]).max(); assert err<1e-4,(n,q,err); o.modifiers['Spessore'].show_viewport=True
print('forme animate uguali alla simulazione')
sc.frame_start=F0; sc.frame_end=END-1; sc.frame_set(F0)
for b in body.modifiers:
    if b.type=='MULTIRES': b.levels=1; b.render_levels=3
from cupola import cupola; cupola()
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/uomo/fin/lavoratore.blend'),compress=True); print('totale',round(time.time()-T0),'s')
