# uomo, versione leggera per il gioco: pochi triangoli, il dettaglio cotto in due immagini, il passo (stoffe comprese) in una tabella di posizioni
import bpy,bmesh,os,math,json,struct,sys,time,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
sys.path.insert(0,os.path.abspath('tools'))
T0=time.time(); say=lambda *a:print(*a,round(time.time()-T0),'s',flush=True)
import sys; sys.path.insert(0,os.path.abspath('tools')); from gente import chi; C=chi()
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/fin/lavoratore.blend')); sc=bpy.context.scene; F0=sc.frame_start; CY=int(sc.get('giro',36)); NF=CY if CY<24 else min(30,CY//2); SZ=1024
O=bpy.data.objects; G=lambda *n:[o for o in O if o.type=='MESH' and o.name.split('.')[0].startswith(n)]
rig=O['Scheletro']; head0=None
for o in O:
    for m in o.modifiers:
        if m.type=='SOLIDIFY' and o.name in('Calzoni','Camicia','Gilet','Grembiule','Lacci'): m.show_viewport=False
        if m.type in('SUBSURF',): m.show_viewport=False
        if m.type=='MULTIRES': m.levels=0
        if m.type=='MASK': m.show_viewport=False
def ev(o):
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); a=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',a); a=a.reshape(-1,3); M=np.array(o.matrix_world); a=a@M[:3,:3].T+M[:3,3]; m.calc_loop_triangles(); t=np.empty(len(m.loop_triangles)*3,int); m.loop_triangles.foreach_get('vertices',t); f=[tuple(p.vertices) for p in m.polygons]; e.to_mesh_clear(); return a,t.reshape(-1,3),f
# pezzi: nome, oggetti ricchi, bersaglio di triangoli
src=[O[n] for n in ('Corpo','Camicia','Colletto','Risvolto_l','Risvolto_r','Gilet','Grembiule','Lacci','Calzoni','Cintura','Calze','Scarpa_l','Scarpa_r','Suola_l','Suola_r','Cinturino_l','Cinturino_r','Fibbia_l','Fibbia_r','Berretto','Bordo','Nodo','Nastro','Occhio.L','Occhio.R') if n in O]; COSE=[o for o in O if o.get('cosa')]; src+=COSE; COSE=[o.name for o in COSE]
CODA=[]
for n_ in ('Bordo','Berretto'): # tesa e cupola devono guardare in fuori, se no sembrano sempre nascoste
    if n_ in O:
        m_=O[n_].data; c_=sum((v.co for v in m_.vertices),V())/len(m_.vertices); s_=sum(p.normal.dot(p.center-(c_ if n_=='Berretto' else V((0,0,0))))*p.area for p in m_.polygons)
        if s_<0: m_.flip_normals(); print('girato',n_,round(s_,4))
frames=[F0+k*CY//NF for k in range(NF)]; pos={o.name:[] for o in src}; topo={}
for f in frames:
    sc.frame_set(f); CODA.append(ev(O['Coda'])[0])
    for o in src:
        a,t,p=ev(o); pos[o.name].append(a); topo[o.name]=(t,p)
say('pose lette')
# ciò che non si vede mai si toglie: da ogni punto partono raggi, se nessuno esce il punto è coperto
rng=np.random.RandomState(1); D=rng.normal(size=(56,3)); D/=np.linalg.norm(D,axis=1)[:,None]; D=[V(d) for d in D]
vis={n:np.zeros(len(pos[n][0]),bool) for n in pos}
CL={'Grembiule','Lacci','Nodo','Canne','Camicia','Calzoni','Gilet','Colletto'}
im_=O['Corpo'].vertex_groups.get('in manica'); im_=im_.index if im_ else -1
gu_={g.index for g in O['Corpo'].vertex_groups if g.name.startswith('upperarm')}; gl_={g.index for g in O['Corpo'].vertex_groups if g.name.startswith('lowerarm')}; av_={s:(rig.data.bones['lowerarm'+s].head_local.copy(),(rig.data.bones['lowerarm'+s].tail_local-rig.data.bones['lowerarm'+s].head_local).normalized()) for s in ('_l','_r')}
DENTRO={} # quanto avambraccio sta sempre sotto la manica: fin dentro il risvolto, in ogni posa
for s in ('_l','_r'):
    DENTRO[s]=.034; b_=rig.data.bones['lowerarm'+s]; W_=rig.matrix_world; q_=[]
    if 'Risvolto'+s in pos:
        for k,f in enumerate(frames):
            sc.frame_set(f); M_=W_@rig.pose.bones['lowerarm'+s].matrix@b_.matrix_local.inverted(); a_=np.array(M_@b_.head_local); z_=np.array(M_@b_.tail_local)-a_; z_/=np.linalg.norm(z_); q_.append(np.percentile((pos['Risvolto'+s][k]-a_)@z_,3))
        DENTRO[s]=max(.034,min(q_)+.012)
print('dentro la manica',DENTRO,flush=True)
def in_manica(v): # tutto il braccio dentro la manica: con pochi triangoli la pelle uscirebbe dalla stoffa
    if any(q.group==im_ for q in v.groups): return True
    u=sum(q.weight for q in v.groups if q.group in gu_); l=sum(q.weight for q in v.groups if q.group in gl_); h,d=av_['_l' if v.co.x>0 else '_r']; return u>.72 or (u+l>.72 and (v.co-h).dot(d)<DENTRO['_l' if v.co.x>0 else '_r'])
SOTTO_Z=1.02 if C.get('eta') else .515; br_={g.index for g in O['Corpo'].vertex_groups if g.name.startswith(('upperarm','lowerarm','hand','thumb','index','middle','ring','pinky'))}; sotto=np.array([(v.co.z<SOTTO_Z and sum(q.weight for q in v.groups if q.group in br_)<.3) or in_manica(v) for v in O['Corpo'].data.vertices]) # sotto le calze la pelle non c'è
for k in (0,NF*2//9,NF//2,NF*13//18):
    vv=[];tt=[];o0=0
    for n in pos: vv.append(pos[n][k]); tt.append(topo[n][0]+o0); o0+=len(pos[n][k])
    al=np.concatenate(vv); bv=BVHTree.FromPolygons(al.tolist(),np.concatenate(tt).tolist())
    for n in pos:
        p=pos[n][k]; t=topo[n][0]; fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); nn=np.zeros_like(p); [np.add.at(nn,t[:,j],fn) for j in range(3)]; nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12
        for i in np.where(~vis[n])[0]:
            N=V(nn[i])
            for d in D:
                s=d.dot(N)
                if n in CL: q=V(p[i])+N*(.0012 if s>0 else -.0012)
                elif s<=.05: continue
                else: q=V(p[i])+N*.0012
                if bv.ray_cast(q+d*.0004,d,3)[0] is None: vis[n][i]=True; break
vis['Corpo']&=~sotto
say('coperti',{n:round(1-float(x.mean()),2) for n,x in vis.items() if len(x)>1500})
def mk(n,v,f,mi=None):
    m=bpy.data.meshes.new(n); m.from_pydata([tuple(x) for x in v],[],f); m.update(); [m.materials.append(None) for _ in range(6)] if mi else None; m.polygons.foreach_set('material_index',mi) if mi else None; o=bpy.data.objects.new(n,m); sc.collection.objects.link(o); return o
def grid(n,A,K,step,kk,cyc=True): # sottoinsieme regolare di una griglia
    idx=[k*A+i for k in kk for i in range(0,A,step)] ; a=len(range(0,A,step)); g=len(kk); return idx,[(k*a+i,k*a+(i+1)%a,(k+1)*a+(i+1)%a,(k+1)*a+i) for k in range(g-1) for i in range(a if cyc else a-1)]
PESO=[float(q) for q in os.environ.get('PESO','.05 .3 .4 1').split()]
TGT={'Corpo':4000,'Camicia':1700,'Colletto':160,'Risvolto':200,'Gilet':1900,'Calzoni':2600,'Cintura':160,'Calze':420,'Scarpa':420,'Suola':260,'Cinturino':60,'Fibbia':80,'Berretto':420,'Bordo':260,'Nastro':40,'Occhio':70,'Grembiule':700,'Lacci':160,'Nodo':200}
if C.get('cappello') in('paglia','feltro','tricorno'): TGT.update(Bordo=700)
QUANTI={'Cesto':2600,'Scopa':6500,'Aiuola':2400,'Sciabola':900,'Annaffiatoio':900,'Carrello':1900,'Minerale':900,'Sacco':600,'Canne':2600,'Falce':500,'Giogo':300,'Carriola':900,'Carico':700,'Ruota':700,'Cavalletto':400,'Tronco':450,'Lanterna':900,'Incudine':500,'Sega':1900,'Colata':80,'Ferro rovente':80,'Roccia':450}
TGT={**{n:QUANTI.get(n,520) for n in sorted(COSE,key=len,reverse=True)},**TGT}
LOW=[] # (oggetto basso, posizioni per fotogramma, oggetti ricchi)
def bind(P0,n):
    bvh=BVHTree.FromPolygons(pos[n][0].tolist(),topo[n][0].tolist()); t=topo[n][0]; out=[]; idx=np.zeros((len(P0),3),int); w=np.zeros((len(P0),3)); 
    for i,p in enumerate(P0):
        h,_,fi,_=bvh.find_nearest(V(p)); a,b,c=[pos[n][0][j] for j in t[fi]]; M=np.array([b-a,c-a]).T; s=np.linalg.lstsq(M,np.array(h)-a,rcond=None)[0]; idx[i]=t[fi]; w[i]=(1-s[0]-s[1],s[0],s[1])
    return [ (q[idx]*w[:,:,None]).sum(1) for q in pos[n]]
for n in pos:
    P=pos[n]; kind=next((k for k in TGT if n.startswith(k)),None)
    if 1:
        v=vis[n]; fs=[q for q in topo[n][1] if v[list(q)].any()]; mi=[p.material_index for p,q in zip(O[n].data.polygons,topo[n][1]) if v[list(q)].any()] if n in COSE else None
        if not fs: say('sempre coperto',n); continue
        use=sorted({i for q in fs for i in q}); r={i:j for j,i in enumerate(use)}; o=mk('b_'+n,P[0][use],[tuple(r[i] for i in q) for q in fs],mi); tris=sum(len(q)-2 for q in fs); keep=v.mean() if n in('Corpo',) else 1
        if n=='Berretto' and len(P[0])%240==0: # cupola ad anelli regolari: sfoltita a caso diventa una piramide
            AZ_=240; K_c=len(P[0])//AZ_; kk=sorted({round(q) for q in np.linspace(0,K_c-1,10)}); ix,qf=grid(n,AZ_,K_c,10,kk); a_=len(ix)//len(kk)
            zr=[P[0][k*AZ_:(k+1)*AZ_][:,2].mean() for k in (0,K_c-1)]; top=(len(kk)-1)*a_ if zr[1]>zr[0] else 0
            cap_=list(range(top,top+a_)); qf=qf+[tuple(cap_ if top else cap_[::-1])]; bpy.data.objects.remove(o); o=mk('b_'+n,P[0][ix],qf); tris=0
            m_=o.data; c_=P[0].mean(0)
            if sum(p.normal.dot(p.center-V(c_))*p.area for p in m_.polygons)<0: m_.flip_normals()
            import bmesh; bm=bmesh.new(); bm.from_mesh(m_); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(m_); bm.free(); print('cupola',len(m_.polygons),flush=True)
        if n.startswith('Suola'): # la suola si tiene intera e saldata: a pezzi staccati, sfoltendola si aprono buchi e si vede la calza
            import bmesh; bpy.data.objects.remove(o); o=mk('b_'+n,P[0],topo[n][1]); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-5); bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-6); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); ap_=sum(len(e.link_faces)==1 for e in bm.edges); bm.to_mesh(o.data); bm.free(); tris=sum(len(q.vertices)-2 for q in o.data.polygons); print('suola',n,'bordi aperti',ap_,'triangoli',tris,flush=True)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; tg=TGT[kind]
        if n.startswith('Pianta'): # foglie e rami restano interi, si sfoltiscono solo i fiocchi
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT'); ci_=[i for i,m__ in enumerate(O[n].data.materials) if m__ and m__.name.startswith('Cotone')]
            for p_ in o.data.polygons: p_.select=p_.material_index in ci_
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.decimate(ratio=.2); bpy.ops.object.mode_set(mode='OBJECT'); tris=0; print('pianta',sum(len(q.vertices)-2 for q in o.data.polygons),ci_,flush=True)
        if tris>tg:
            d=o.modifiers.new('d','DECIMATE'); d.ratio=tg/tris; d.use_collapse_triangulate=True
            if n in('Camicia','Gilet','Grembiule','Calzoni','Colletto'): # gli orli tengono più punti: tagliati a caso fanno le punte
                from rifinisci import bordi
                ob_,_=bordi([tuple(p.vertices) for p in o.data.polygons],len(o.data.vertices)); g=o.vertex_groups.new(name='w'); g.add(range(len(ob_)),1,'REPLACE'); g.add([int(i) for i in np.where(ob_)[0]],.12,'REPLACE'); d.vertex_group='w'; d.vertex_group_factor=1
            if n=='Corpo': # viso e mani tengono più triangoli
                g=o.vertex_groups.new(name='w'); hb={g_.index for g_ in O['Corpo'].vertex_groups if g_.name.startswith(('hand','index','middle','ring','pinky','thumb','Head'))}
                ab_={g_.index for g_ in O['Corpo'].vertex_groups if g_.name.startswith('lowerarm')} # l'avambraccio è liscio: senza un peso suo resterebbe squadrato come un'asse
                for j,i in enumerate(use): 
                    s=sum(x.weight for x in O['Corpo'].data.vertices[i].groups if x.group in hb); c_=O['Corpo'].data.vertices[i].co; fa=c_.z>1.47 and c_.y<-.075; ey=min((c_-V(O['Occhio.'+q]['cx'])).length for q in 'LR')<.024; ez=V(O['Occhio.L']['cx']).z; mo=c_.y<-.07 and abs(c_.x)<.036 and ez-.085<c_.z<ez-.045; to=c_.z<.06; g.add([j],PESO[0] if ey or mo else PESO[1] if to else PESO[1] if fa else PESO[2] if s>.5 else PESO[2]*.4 if sum(x.weight for x in O['Corpo'].data.vertices[i].groups if x.group in ab_)>.5 else PESO[3],'REPLACE')
                d.vertex_group='w'; d.vertex_group_factor=1
            bpy.ops.object.modifier_apply(modifier='d')
            if n=='Corpo': hz_=pos[n][0][:,2].max(); fz=[q.center for q in o.data.polygons if 1.44<q.center.z<1.67 and q.center.y<-.06 and abs(q.center.x)<.09]; print('triangoli del viso',len(fz),flush=True)
        L=bind(np.array([x.co for x in o.data.vertices]),n)
    hi=[O[n]]
    if n=='Corpo': hi+=[O['Capelli'],O['Barba']]
    if n=='Gilet' and 'Bottoni' in O: hi+=[O['Bottoni']]
    if n=='Cintura': hi+=G('Bottone cintura')
    if n.startswith('Occhio'): L=[q+np.array([0,.0016,0]) for q in L]
    LOW.append((o,L,hi))
# la coda di capelli: un cono che segue i peli, anello per anello
c0=CODA[0]; zt,zb=c0[:,2].max(),c0[:,2].min(); K_,A_=9,7; an=[]
for k in range(K_):
    z_=zt+(zb-zt)*k/(K_-1); s_=np.abs(c0[:,2]-z_)<(zt-zb)/K_*.6; c_=c0[s_].mean(0); r_=np.percentile(np.linalg.norm(c0[s_][:,:2]-c_[:2],axis=1),82)*(1 if k<K_-1 else .3); an.append((s_,c_,np.array([(c_[0]+math.cos(2*math.pi*i/A_)*r_,c_[1]+math.sin(2*math.pi*i/A_)*r_,z_) for i in range(A_)])))
Lc=[]
for q in CODA:
    out_=[]
    for s_,c_,p_ in an:
        a_=c0[s_]-c_; b_=q[s_]; d_=b_.mean(0); U,_,Vt=np.linalg.svd(a_.T@(b_-d_)); D_=np.diag([1,1,np.sign(np.linalg.det(U@Vt))]); out_.append((p_-c_)@(U@D_@Vt)+d_)
    Lc.append(np.concatenate(out_))
o=mk('b_Coda',Lc[0],[(k*A_+i,(k+1)*A_+i,(k+1)*A_+(i+1)%A_,k*A_+(i+1)%A_) for k in range(K_-1) for i in range(A_)]); LOW.append((o,Lc,[O['Coda']]))
# superfici morbide per tutti i pezzi
for o,L,_ in LOW:
    o.data.vertices.foreach_set('co',L[0].astype(np.float32).ravel()); o.data.update()
    for p in o.data.polygons: p.use_smooth=True
print({o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o,_,_ in LOW}); say('triangoli',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o,_,_ in LOW))
# dove i triangoli grossi fanno toccare due pezzi, quello sotto rientra di poco sotto quello sopra
B=lambda n:next(x for x in LOW if x[0].name=='b_'+n); FC={x[0].name[2:]:[tuple(p.vertices) for p in x[0].data.polygons] for x in LOW}
COPPIE=[('Corpo','Camicia'),('Corpo','Gilet'),('Corpo','Calzoni'),('Corpo','Colletto'),('Corpo','Risvolto_l'),('Corpo','Risvolto_r'),('Corpo','Calze'),('Corpo','Berretto'),('Corpo','Bordo'),('Camicia','Gilet'),('Colletto','Gilet'),('Camicia','Calzoni'),('Camicia','Cintura'),('Calzoni','Cintura'),('Calzoni','Gilet'),('Cintura','Gilet'),('Calze','Calzoni'),('Calze','Scarpa_l'),('Calze','Scarpa_r'),('Camicia','Risvolto_l'),('Camicia','Risvolto_r'),('Corpo','Grembiule'),('Camicia','Grembiule'),('Calzoni','Grembiule'),('Cintura','Grembiule'),('Colletto','Grembiule')]
CI={x[0].name[2:] for x in LOW}; COPPIE=[(a,b) for a,b in COPPIE if a in CI and b in CI]
def incroci(a,b,f): return BVHTree.FromPolygons(B(a)[1][f].tolist(),FC[a]).overlap(BVHTree.FromPolygons(B(b)[1][f].tolist(),FC[b]))
rientro={}; prima={}
# i calzoni si lisciano appena: con pochi triangoli le pieghe piccole diventano spigoli
E8=np.array([e.vertices for e in B('Calzoni')[0].data.edges]); q_={}
for f_ in FC['Calzoni']:
    for i in range(len(f_)): k_=tuple(sorted((f_[i],f_[(i+1)%len(f_)]))); q_[k_]=q_.get(k_,0)+1
fermi=np.zeros(len(B('Calzoni')[1][0]),bool); fermi[[i for k_,n_ in q_.items() if n_==1 for i in k_]]=True; c8=np.bincount(E8.ravel(),minlength=len(fermi))[:,None]
for x in B('Calzoni')[1]:
    for _ in range(3): s_=np.zeros_like(x); np.add.at(s_,E8[:,0],x[E8[:,1]]); np.add.at(s_,E8[:,1],x[E8[:,0]]); x+=np.where(fermi[:,None],0,(s_/c8-x)*.4)
# le maniche: passano davanti a corpetto, gilet e grembiule, non vanno infilate sotto come il resto della camicia. Si riconoscono dai pesi del braccio
_g={g.index for g in O['Camicia'].vertex_groups if g.name.startswith(('upperarm','lowerarm','hand'))}; _w=np.array([sum(q.weight for q in v.groups if q.group in _g) for v in O['Camicia'].data.vertices])
from mathutils.kdtree import KDTree
_v=pos['Camicia'][0]; _n=min(len(_w),len(_v)); _k=KDTree(_n); [_k.insert(V(_v[i]),i) for i in range(_n)]; _k.balance()
MANICA=np.array([np.mean([_w[i] for _,i,_d in _k.find_n(V(x),3)])>.6 for x in B('Camicia')[1][0]]); print('punti di manica',int(MANICA.sum()),'su',len(MANICA),flush=True); SOPRA={i for i,q in enumerate(FC['Camicia']) if MANICA[list(q)].all()}
# mani e avambracci: una mano sul fianco sta sopra gonna, cintura e calzoni, non va infilata sotto. Sono pezzi di pelle staccati dal resto
Lc_=B('Corpo')[1]; pa_=list(range(len(Lc_[0])))
def ra_(i):
    while pa_[i]!=i: pa_[i]=pa_[pa_[i]]; i=pa_[i]
    return i
for q in FC['Corpo']:
    for v in q[1:]: pa_[ra_(v)]=ra_(q[0])
pa_=np.array([ra_(i) for i in range(len(pa_))]); sc.frame_set(frames[0]); da_=np.full(len(pa_),9.)
for s in ('_l','_r'):
    h_=np.array(rig.matrix_world@rig.pose.bones['lowerarm'+s].head); e_=np.array(rig.matrix_world@rig.pose.bones['lowerarm'+s].tail)-h_; u_=np.clip((Lc_[0]-h_)@e_/(e_@e_),0,1.75); da_=np.minimum(da_,np.linalg.norm(Lc_[0]-h_-u_[:,None]*e_,axis=1))
BRACCIA=np.zeros(len(pa_),bool)
for k in np.unique(pa_):
    m_=pa_==k
    if np.median(da_[m_])<.07 and da_[m_].max()<.2: BRACCIA|=m_
MANI={i for i,q in enumerate(FC['Corpo']) if BRACCIA[list(q)].all()}; print('punti di braccia e mani',int(BRACCIA.sum()),'su',len(BRACCIA),flush=True)
# le stoffe infilate una sotto l'altra in vita (gonna, grembiule, corpetto, camicia della donna) rientrano dritte verso la schiena: seguendo la propria superficie le pieghe si rivoltano e spunta una punta
INFILATE={('Calzoni','Cintura'),('Gonna','Fascia'),('Gonna','Grembiulino'),('Grembiulino','Fascia'),('Corpetto','Fascia'),('Camicia','Corpetto'),('Camicia','Gonna'),('Camicia','Fascia')}; ASSE=[]
if any(c_ in INFILATE for c_ in COPPIE):
    for f_ in frames: sc.frame_set(f_); ASSE.append((np.array(rig.matrix_world@rig.pose.bones['pelvis'].head),np.array(rig.matrix_world@rig.pose.bones['neck_01'].head)))
    sc.frame_set(frames[0])
for a,b in COPPIE[::-1]:
    fb=FC[a]
    for f in range(NF):
        p0=B(a)[1][f]; p1=p0.copy()
        for it in range(45):
            bad={i for i,_j in incroci(a,b,f)}
            if a=='Camicia' and not b.startswith('Risvolto'): bad-=SOPRA
            if a=='Corpo' and b not in ('Camicia','Risvolto_l','Risvolto_r'): bad-=MANI
            if it==0: prima[a+'-'+b]=max(prima.get(a+'-'+b,0),len(bad))
            if not bad: break
            nr=np.zeros_like(p1)
            for q in fb:
                nn=np.cross(p1[q[1]]-p1[q[0]],p1[q[2]]-p1[q[0]])
                for v in q: nr[v]+=nn
            nr/=np.linalg.norm(nr,axis=1)[:,None]+1e-12; vs=sorted({v for i in bad for v in fb[i]}); p1=p1.copy()
            if (a,b) in INFILATE:
                h0,h1=ASSE[f]; e_=h1-h0; w_=p1[vs]-h0; w_=w_-(np.clip(w_@e_/(e_@e_),-.6,1)[:,None])*e_; p1[vs]-=w_/(np.linalg.norm(w_,axis=1)[:,None]+1e-9)*.002
                d_=p1-p0; l_=np.linalg.norm(d_,axis=1)[:,None]; p1=p0+d_*np.minimum(1,(.008 if a=='Calzoni' else .03)/(l_+1e-9))
            elif a=='Camicia' and b in('Calzoni','Cintura'): # l'orlo infilato in vita: rientra verso l'interno del pezzo che lo copre, e di poco
                tb_=BVHTree.FromPolygons(B(b)[1][f].tolist(),FC[b])
                for v in vs:
                    h_=tb_.find_nearest(V(p1[v]))
                    if h_[0] is not None: s_=(V(p1[v])-h_[0]).dot(h_[1]); p1[v]-=np.array(h_[1])*min(.003,max(0,s_+.004))
                d_=p1-p0; l_=np.linalg.norm(d_,axis=1)[:,None]; p1=p0+d_*np.minimum(1,.022/(l_+1e-9))
            else: p1[vs]-=nr[vs]*.0015
            B(a)[1][f]=p1
        if a=='Corpo' and b in('Camicia','Risvolto_l','Risvolto_r'): dd=p1-p0; nd=np.linalg.norm(dd,axis=1)[:,None]; p1=p0+dd*np.minimum(1,.009/(nd+1e-9)); B(a)[1][f]=p1
        if a=='Calze' and b=='Calzoni': dd=p1-p0; nd=np.linalg.norm(dd,axis=1)[:,None]; p1=p0+dd*np.minimum(1,.014/(nd+1e-9)); B(a)[1][f]=p1 # il polpaccio non si assottiglia
        if a=='Corpo' and b in('Berretto','Bordo','Nodo'): dd=p1-p0; nd=np.linalg.norm(dd,axis=1)[:,None]; p1=p0+dd*np.minimum(1,.012/(nd+1e-9)); B(a)[1][f]=p1 # la pelle non si scava mai
        if a=='Camicia' and b.startswith('Risvolto'): dd=p1-p0; nd=np.linalg.norm(dd,axis=1)[:,None]; p1=p0+dd*np.minimum(1,.005/(nd+1e-9)); B(a)[1][f]=p1 # stessa stoffa: la manica non si deforma per il risvolto
        q_=np.linalg.norm(p1-p0,axis=1); q_[q_<.012]=0
        if q_.any(): print('rientro grande',a,b,f,[(p0[i].round(2).tolist(),round(float(q_[i])*1000)) for i in np.argsort(-q_)[:3] if q_[i]])
        rientro[a+'-'+b]=max(rientro.get(a+'-'+b,0),float(np.linalg.norm(p1-p0,axis=1).max()*1000))
print('incroci prima',prima); print('rientro massimo mm',{k:round(v,1) for k,v in rientro.items() if v})
for o,L,_ in LOW: o.data.vertices.foreach_set('co',L[0].astype(np.float32).ravel()); o.data.update()
if os.environ.get('SOLO_FORMA'): # prova veloce: si ferma prima delle immagini
    np.savez('work/uomo/forma.npz',**{x[0].name:np.stack(x[1]) for x in LOW}); sys.exit()
# un'unica mappa per tutti
for k,(o,_,_) in enumerate(LOW):
    a=o.data.attributes.new('pezzo','INT','FACE'); a.data.foreach_set('value',[k]*len(o.data.polygons)); MP=o.data.uv_layers.new(name='Mappa'); o.data.uv_layers.active=MP; MP.active_render=False
bpy.ops.object.select_all(action='DESELECT')
for o,_,_ in LOW: o.select_set(True)
bpy.context.view_layer.objects.active=LOW[0][0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(68),island_margin=.0,area_weight=.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
# il viso conta di più, il resto del corpo e la frutta meno
sc.frame_set(F0); hz=(rig.matrix_world@rig.pose.bones['Head'].matrix).translation.z
for o,L,_ in LOW:
    uv=o.data.uv_layers['Mappa'].data
    # isole: si scalano per pezzo; nel corpo per isola, secondo quanto stanno in alto
    bm=bmesh.new(); bm.from_mesh(o.data); lay=bm.loops.layers.uv['Mappa']; seen=set(); bm.faces.ensure_lookup_table()
    for f0 in bm.faces:
        if f0 in seen: continue
        st=[f0]; seen.add(f0); isl=[]
        while st:
            x=st.pop(); isl.append(x)
            for l in x.loops:
                for l2 in l.edge.link_loops:
                    y=l2.face
                    if y in seen: continue
                    ends=lambda q,e:{tuple(round(c,5) for c in z[lay].uv) for z in q.loops if z.vert in e.verts}
                    if ends(x,l.edge)==ends(y,l.edge): seen.add(y); st.append(y)
        cz=sum(x.calc_center_median().z for x in isl)/len(isl); xx=sum(abs(x.calc_center_median().x) for x in isl)/len(isl); n=o.name[2:]
        s={'Camicia':.75,'Calzoni':.7,'Gilet':.85,'Occhio.L':2.2,'Occhio.R':2.2,'Berretto':1.,'Bordo':1.1,'Fibbia_l':1.4,'Fibbia_r':1.4,'Coda':.7,'Tronco':.45,'Cavalletto':.4,'Incudine':.55,'Carriola':.55,'Carico':.55,'Canne':.4,'Roccia':.55,'Colata':.2,'Staffa':.5,'Falce':.6,'Canna':.5,'Sacco':.65,'Cassa':.6,'Grembiule':.65}.get(n,.8 if n not in COSE else .7)
        if n=='Corpo': s=1.9 if cz>hz-.03 and xx<.12 else 1.0
        for x in isl:
            for l in x.loops: l[lay].uv*=s
    bm.to_mesh(o.data); bm.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0035); bpy.ops.object.mode_set(mode='OBJECT')
# i ritagli di pochi punti non trovano posto nell'immagine e verrebbero scuri: prendono la tinta dal pezzo accanto
for o,_,_h in LOW:
    bm=bmesh.new(); bm.from_mesh(o.data); lay=bm.loops.layers.uv['Mappa']; bm.faces.ensure_lookup_table(); isl={}; aree=[]
    def quasi(l,l2): # stesso lato, stessi punti sulla mappa
        e_={z.vert:z[lay].uv for z in (l2,l2.link_loop_next)}; return all((z[lay].uv-e_[z.vert]).length<2e-5 for z in (l,l.link_loop_next))
    for f0 in bm.faces:
        if f0 in isl: continue
        k=len(aree); st=[f0]; isl[f0]=k; ar=0.; pp=[]
        while st:
            x=st.pop(); u=[l[lay].uv for l in x.loops]; pp+=[q[:] for q in u]; ar+=abs(sum(u[i].x*u[(i+1)%len(u)].y-u[(i+1)%len(u)].x*u[i].y for i in range(len(u))))/2
            for l in x.loops:
                for l2 in l.edge.link_loops:
                    if l2.face not in isl and quasi(l,l2): isl[l2.face]=k; st.append(l2.face)
        pp=np.array(pp); lu=np.linalg.norm(pp.max(0)-pp.min(0))*SZ; aree.append(ar*SZ*SZ if ar*SZ*SZ/max(lu,1e-6)>2.2 else 0.) # troppo stretto conta come troppo piccolo
    piccole={k for k,q in enumerate(aree) if q<14}; n0=len(piccole)
    for _g in range(6):
        fatte={}
        for f0 in bm.faces:
            k=isl[f0]
            if k not in piccole or k in fatte: continue
            for l in f0.loops:
                for l2 in l.edge.link_loops:
                    if isl[l2.face] not in piccole and l2.face.material_index==f0.material_index: c_=sum((z[lay].uv for z in l2.face.loops),V((0,0)))/len(l2.face.loops); fatte[k]=l2[lay].uv.lerp(c_,.45); break
                if k in fatte: break
        if not fatte: break
        for f0 in bm.faces:
            if isl[f0] in fatte:
                for l in f0.loops: l[lay].uv=fatte[isl[f0]]
        piccole-=set(fatte)
    print('ritagli',o.name,len(aree),'piccoli',n0,'rimasti',len(piccole),flush=True); bm.to_mesh(o.data); bm.free()
uvs=np.concatenate([np.array([d.uv for d in o.data.uv_layers['Mappa'].data]) for o,_,_ in LOW]); print('mappa',uvs.min(0),uvs.max(0)); say('mappa fatta')
# sopracciglia e attaccatura delle ciglia: dipinte, i peli sono troppo sottili per questa immagine
B_=O['Corpo'].data; eye=V(O['Occhio.L']['cx']); at=B_.attributes['capelli']
for v in B_.vertices:
    p=v.co
    if p.y>-.06 or p.z<1.54: continue
    u=(abs(p.x)-eye.x+.0165)/.041; m=0
    if -.05<u<1.05:
        z=eye.z+.0168+.0052*math.sin(math.pi*min(1,max(0,u)*1.05)**.9*.92)-.0045*max(0,u-.62)/.38; w=.0042*(math.sin(math.pi*min(1,max(0,u)*.75+.22))**.8)*(1-.5*max(0,u-.6)/.4); m=max(0,min(1,1.5-abs(p.z-z)/w))*.9
    c_=V((eye.x*(1 if p.x>0 else -1),eye.y,eye.z)); d=(p-c_).length
    if d<.0152 and p.z>eye.z+.001: m=max(m,.75)
    at.data[v.index].value=max(at.data[v.index].value,m)
# le immagini si cuociono nella posa con i gomiti più lontani dal corpo: dove la manica tocca il fianco resterebbe dipinta una macchia d'ombra
def largo_(k):
    sc.frame_set(frames[k]); T_=np.array([(rig.matrix_world@rig.pose.bones[b].head)[:] for b in ('pelvis','spine_02','spine_03')]); q_=[]
    for s in ('_l','_r'):
        g_=np.array(rig.matrix_world@rig.pose.bones['lowerarm'+s].head); q_.append(min(np.linalg.norm(g_-(a_+(b_-a_)*u_)) for a_,b_ in zip(T_[:-1],T_[1:]) for u_ in (0,.25,.5,.75,1)))
    return min(q_)
lg_=[largo_(k) for k in range(NF)]; KB_=int(np.argmax(lg_)) if max(lg_)>lg_[0]+.02 else 0; sc.frame_set(frames[KB_]); print('posa delle immagini',KB_,'gomito dal corpo',round(lg_[0],3),'->',round(lg_[KB_],3),flush=True)
for o_,L_,_ in LOW: o_.data.vertices.foreach_set('co',L_[KB_].astype(np.float32).ravel()); o_.data.update()
# cottura
for o in O:
    for m in o.modifiers:
        if m.type in('SOLIDIFY','SUBSURF'): m.show_viewport=True
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
sc.render.engine='CYCLES'; sc.cycles.device='GPU'; sc.cycles.use_denoising=False
ACCESO=('ovente','iamma','etro')
mt=bpy.data.materials.new('Bersaglio'); mt.use_nodes=True; tn=mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active=tn
TN=[tn]
for o,_,hi in LOW:
    n=o.name[2:]; o.hide_render=True; nomi=[m.name if m else '' for m in O[n].data.materials] if n in COSE else []; gl=[int(any(k in (nomi[p.material_index] if p.material_index<len(nomi) else '') for k in ('ovente','iamma','etro'))) for p in o.data.polygons]; a_=o.data.attributes.new('luce','INT','FACE'); a_.data.foreach_set('value',gl); o.data.materials.clear(); o.data.polygons.foreach_set('material_index',[0]*len(o.data.polygons))
    o.data.materials.append(mt)
# i fili d'acqua sono tutti più stretti di un punto: ogni loro faccia usa lo stesso quadretto libero dell'immagine, grande abbastanza da cuocersi
ac_=[o for o,_,_h in LOW if o.name[2:]=='Acqua']
if ac_:
    pieno_=np.zeros((SZ,SZ),bool)
    for o,_,_h in LOW:
        if o is ac_[0]: continue
        U_=np.empty(len(o.data.loops)*2,np.float32); o.data.uv_layers['Mappa'].data.foreach_get('uv',U_); U_=U_.reshape(-1,2)*SZ
        for q in o.data.polygons:
            u_=U_[list(q.loop_indices)]; x0,y0=np.maximum(0,np.floor(u_.min(0)).astype(int)-3); x1,y1=np.ceil(u_.max(0)).astype(int)+4
            if (x1-x0)*(y1-y0)<900 : pieno_[y0:y1,x0:x1]=True; continue
            X_,Y_=np.meshgrid(np.arange(x0,min(x1,SZ))+.5,np.arange(y0,min(y1,SZ))+.5); d_=[]
            for i in range(len(u_)): a_,b_=u_[i],u_[(i+1)%len(u_)]; e_=b_-a_; d_.append(((X_-a_[0])*e_[1]-(Y_-a_[1])*e_[0])/(np.hypot(*e_)+1e-9))
            d_=np.array(d_); pieno_[y0:y0+X_.shape[0],x0:x0+X_.shape[1]]|=(d_>-4).all(0)|(d_<4).all(0)
    s_=np.pad(pieno_.astype(np.int64).cumsum(0).cumsum(1),((1,0),(1,0))); lib_=None
    for LQ in (16,12,9,7,5):
        v_=np.argwhere(s_[LQ:,LQ:]-s_[:-LQ,LQ:]-s_[LQ:,:-LQ]+s_[:-LQ,:-LQ]==0)
        if len(v_): lib_=v_[0]; break
    print('quadretto per l\'acqua',LQ,lib_,flush=True); assert lib_ is not None
    ang_=[(0,0),(1,0),(1,1),(0,1)]; ly_=ac_[0].data.uv_layers['Mappa'].data
    for q in ac_[0].data.polygons:
        for i,l in enumerate(q.loop_indices): ly_[l].uv=((lib_[1]+ang_[i%4][0]*LQ)/SZ,(lib_[0]+ang_[i%4][1]*LQ)/SZ)
# il filo di metallo che cola è più stretto di un punto dell'immagine: usa il posto del metallo nel mestolo
cl_=[o for o,_,_h in LOW if o.name[2:]=='Colata']
if cl_:
    m_,p_=max(((o.data,p) for o,_,_h in LOW if o.name[2:]=='Mestolo' for p in o.data.polygons if o.data.attributes['luce'].data[p.index].value),key=lambda q:q[1].area); U_=m_.uv_layers['Mappa'].data; c_=sum((U_[l].uv for l in p_.loop_indices),V((0,0)))/len(p_.loop_indices)
    for q in cl_[0].data.uv_layers['Mappa'].data: q.uv=c_
    print('colata sul mestolo',c_,flush=True)
IMG={}; NASC={o:o.hide_render for o in O if o.type=='MESH'}
for m_ in bpy.data.materials:
    q_=m_.node_tree.nodes.get('Principled BSDF') if m_.node_tree else None
    if q_ is None: continue
    for l_ in list(q_.inputs['Metallic'].links): m_.node_tree.links.remove(l_)
    q_.inputs['Metallic'].default_value=0; q_.inputs['Transmission Weight'].default_value=0
    if any(k in m_.name for k in ACCESO): # ciò che brucia: la tinta della luce diventa il suo colore
        for l_ in list(q_.inputs['Base Color'].links): m_.node_tree.links.remove(l_)
        e_=q_.inputs['Emission Color']
        if e_.links: m_.node_tree.links.new(e_.links[0].from_socket,q_.inputs['Base Color'])
        else: q_.inputs['Base Color'].default_value=(1,.62,.25,1) if 'etro' in m_.name else e_.default_value # il colore del metallo si cuoce solo così
for nm,ty,smp,cs in (('colore','DIFFUSE',16,'sRGB'),('rilievo','NORMAL',16,'Non-Color'),('ombra','AO',192,'Non-Color')):
    im=bpy.data.images.new(nm,SZ,SZ,alpha=False,float_buffer=False); im.colorspace_settings.name=cs; im.generated_color=(.5,.5,1,1) if ty=='NORMAL' else (.3,.2,.15,1) if ty=='DIFFUSE' else (1,1,1,1); [setattr(q,'image',im) for q in TN]; sc.cycles.samples=smp; IMG[nm]=im
    for o,_,hi in LOW:
        if os.environ.get('SOLO') and o.name[2:]!=os.environ['SOLO']: continue
        O['Corpo'].modifiers['Multires'].levels=O['Corpo'].modifiers['Multires'].render_levels=3 if o.name=='b_Corpo' else 0
        bpy.ops.object.select_all(action='DESELECT'); o.hide_render=False
        for h in hi: h.hide_render=False; h.hide_set(False); h.select_set(True)
        for q_,h_ in NASC.items(): q_.hide_render=h_ if ty=='AO' else q_ not in hi # per colore e rilievo basta il pezzo da copiare
        if ty=='AO' and o.name[2:].startswith(('Camicia','Gilet','Grembiule','Corpetto','Gonna','Risvolto','Colletto')): O['Corpo'].hide_render=True # la pelle appena sotto la stoffa la sporcherebbe d'ombra
        if ty=='AO' and o.name[2:] in ('Camicia','Gilet','Corpetto','Colletto','Risvolto_l','Risvolto_r'): # le braccia si muovono: l'ombra di gambe e attrezzi in una posa sola resterebbe dipinta come una macchia
            for q_ in NASC: q_.hide_render=q_.hide_render or q_.name not in ('Camicia','Gilet','Corpetto','Colletto','Risvolto_l','Risvolto_r','Cintura','Fascia')
        for h in hi: h.hide_render=False
        o.hide_render=False
        o.select_set(True); bpy.context.view_layer.objects.active=o; n=o.name[2:]
        if n not in('Corpo','Occhio.L','Occhio.R') and n not in COSE and ty=='DIFFUSE': # dove i raggi non trovano la stoffa resta il suo colore, non un buco
            o.data.materials[0]=hi[0].data.materials[0].copy(); nt=o.data.materials[0].node_tree; q=nt.nodes.new('ShaderNodeTexImage'); q.image=im; nt.nodes.active=q; [h.select_set(False) for h in hi]; bpy.ops.object.bake(type=ty,use_selected_to_active=False,margin=1,use_clear=False,pass_filter={'COLOR'}); o.data.materials[0]=mt; [h.select_set(True) for h in hi]
        if n=='Calzoni': o.hide_render=True; continue # si muovono molto: le pieghe le fa la forma, non l'immagine di una posa sola
        if n=='Coda' and ty!='AO': o.hide_render=True; continue # tinta unita e liscia: i peli uno per uno farebbero solo rumore
        e=.014 if n in('Camicia','Calzoni','Gilet') else .008
        kw=dict(pass_filter={'COLOR'}) if ty=='DIFFUSE' else {}
        bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=e,max_ray_distance=e*2.6,margin=1,use_clear=False,**kw); o.hide_render=True
    if os.environ.get('SOLO'): im.file_format='PNG'; im.filepath_raw=os.path.abspath(f'out/solo_{nm}.png'); im.save()
    say('cotto',nm)
if os.environ.get('SOLO'): sys.exit()
def px(im): a=np.empty(SZ*SZ*4,np.float32); im.pixels.foreach_get(a); return a.reshape(SZ,SZ,4)
from rifinisci import pulisci_rilievo
IMG['rilievo'].pixels.foreach_set(pulisci_rilievo(px(IMG['rilievo'])).ravel())
col=px(IMG['colore']); ao=px(IMG['ombra'])[:,:,:1].copy()
def maschera(o,g=.05):
    o.data.calc_loop_triangles(); U_=o.data.uv_layers['Mappa'].data; mk_=np.zeros((SZ,SZ),bool)
    for t_ in o.data.loop_triangles:
        q_=np.array([U_[l].uv for l in t_.loops])*SZ; x0,y0=np.maximum(0,np.floor(q_.min(0)-1)).astype(int); x1,y1=np.minimum(SZ,np.ceil(q_.max(0)+2)).astype(int)
        d_=(q_[1,0]-q_[0,0])*(q_[2,1]-q_[0,1])-(q_[2,0]-q_[0,0])*(q_[1,1]-q_[0,1])
        if abs(d_)<1e-9 or x1<=x0 or y1<=y0: continue
        X_,Y_=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); b_=((X_-q_[0,0])*(q_[2,1]-q_[0,1])-(q_[2,0]-q_[0,0])*(Y_-q_[0,1]))/d_; c_=((q_[1,0]-q_[0,0])*(Y_-q_[0,1])-(X_-q_[0,0])*(q_[1,1]-q_[0,1]))/d_
        mk_[y0:y1,x0:x1]|=(b_>=-g)&(c_>=-g)&(b_+c_<=1+g)
    return mk_
# punti che nessun raggio ha raggiunto: hanno ancora il colore di fondo, si riempiono con ciò che sta attorno
TUTTO_=np.zeros((SZ,SZ),bool)
for o,_,_h in LOW: TUTTO_|=maschera(o,.4)
fuori_=np.round(col[~TUTTO_][:,:3]*255).astype(int); q_,n_=np.unique(fuori_,axis=0,return_counts=True); FONDO=q_[n_.argmax()]
VUOTO=(np.abs(np.round(col[:,:,:3]*255)-FONDO).max(2)<=1); print('fondo',FONDO,'punti vuoti dentro i pezzi',int((VUOTO&TUTTO_).sum()),flush=True)
# sui vestiti l'ombra delle pieghe profonde si ammorbidisce: la forma leggera quelle pieghe non le ha, e resterebbero macchie dure
for o,_,_h in LOW:
    if o.name[2:] not in ('Camicia','Gilet','Corpetto'): continue
    mk_=maschera(o)
    s_=np.where(mk_,np.maximum(ao[:,:,0],.5),0.); w_=mk_.astype(float)
    for _i in range(3):
        for ax in (0,1):
            s_=sum(np.roll(s_,k,ax) for k in range(-3,4))/7; w_=sum(np.roll(w_,k,ax) for k in range(-3,4))/7
        s_=np.where(mk_,s_/np.maximum(w_,1e-6),0.); w_=mk_.astype(float)
    ao[:,:,0]=np.where(mk_,s_,ao[:,:,0]); print('ombra morbida',o.name,int(mk_.sum()),flush=True)
col[:,:,:3]*=(.6+.4*ao); IMG['colore'].pixels.foreach_set(col.ravel())
# il margine attorno ai ritagli si stende alla fine, per tutti insieme: così nessun pezzo copre i ritagli piccoli del vicino
PIENO=np.zeros((SZ,SZ),bool)
for o,_,_h in LOW: PIENO|=maschera(o,0.)
PIENO&=~VUOTO
for nm in ('colore','rilievo'):
    a_=px(IMG[nm]); m_=PIENO.copy(); c_=a_[:,:,:3].copy()
    for _i in range(40):
        s_=np.zeros_like(c_); w_=np.zeros((SZ,SZ,1))
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                if dx or dy: r_=np.roll(m_,(dx,dy),(0,1))[:,:,None]; s_+=np.roll(c_,(dx,dy),(0,1))*r_; w_+=r_
        n_=~m_&(w_[:,:,0]>0); c_[n_]=(s_/np.maximum(w_,1))[n_]; m_|=n_
    a_[:,:,:3]=c_; IMG[nm].pixels.foreach_set(a_.ravel())
os.makedirs('work/uomo/gioco',exist_ok=True); s=sc.render.image_settings; s.file_format='WEBP'; s.color_mode='RGB'
sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
for nm,q in (('colore',86),('rilievo',88)): im=IMG[nm]; im.file_format='WEBP'; im.filepath_raw=os.path.abspath(f'work/uomo/gioco/{nm}.webp'); im.save(quality=q)
# un bambino: a immagini fatte, corpo e vestiti si riducono insieme
if chi().get('eta'):
    from bimbo import Bimbo
    BB=Bimbo(rig,O['Corpo'],O['Occhio.L']['cx'],sc['terra']); sc.frame_set(frames[0]); mv=[(m,m.show_viewport) for m in O['Corpo'].modifiers]
    for m,_ in mv: m.show_viewport=m.type=='ARMATURE'
    BB._pose(ev(O['Corpo'])[0]); WW=[BB.pesi(o.name[2:],L[0]) for o,L,_ in LOW]
    for f in range(NF):
        sc.frame_set(frames[f])
        for (o,L,_),w_ in zip(LOW,WW): L[f]=BB.cambia(o.name[2:],np.asarray(L[f],float),w_,f)
    for m,v_ in mv: m.show_viewport=v_
    sc['velocita']*=.71
# tabella: vertici di disegno (punto + posto sulla mappa), triangoli, pose
key={}; vb=[];vu=[];vg=[];tri=[]; base=0; PP=[[] for _ in range(NF)]; NN=[[] for _ in range(NF)]
for o,L,_ in LOW:
    m=o.data; m.calc_loop_triangles(); uv=m.uv_layers['Mappa'].data; lu=m.attributes['luce'].data; T=np.array([t.vertices for t in m.loop_triangles])
    for t in m.loop_triangles:
        for li in t.loops:
            k=(base+m.loops[li].vertex_index,round(uv[li].uv.x*65535),round(uv[li].uv.y*65535),lu[t.polygon_index].value); 
            if k not in key: key[k]=len(vb); vb.append(k[0]); vu.append(k[1:3]); vg.append(k[3])
            tri.append(key[k])
    for f in range(NF):
        q=L[f]; n=np.zeros_like(q); a,b,c=q[T[:,0]],q[T[:,1]],q[T[:,2]]; fn=np.cross(b-a,c-a); fn/=np.linalg.norm(fn,axis=1)[:,None]+1e-12
        for i,(x,y,z) in enumerate(((a,b,c),(b,c,a),(c,a,b))):
            u,w=y-x,z-x; an=np.arccos(np.clip((u*w).sum(1)/(np.linalg.norm(u,axis=1)*np.linalg.norm(w,axis=1)+1e-12),-1,1)); np.add.at(n,T[:,i],fn*an[:,None])
        n/=np.linalg.norm(n,axis=1)[:,None]+1e-12; PP[f].append(q); NN[f].append(n)
    base+=len(L[0])
flip=lambda q:np.stack([q[:,0],q[:,2],-q[:,1]],1)
P=np.stack([flip(np.concatenate(x)) for x in PP]); N=np.stack([flip(np.concatenate(x)) for x in NN]); P[:,:,1]-=sc['terra']
lo,hi=P.min((0,1)),P.max((0,1)); qp=np.round((P-lo)/(hi-lo)*65535).astype('<u2'); qn=np.round(N*127).astype(np.int8)
LU={}
if any(vg): # punti accesi, e dove sta la luce in ogni posa
    ac=sorted({b for b,g in zip(vb,vg) if g}); LU=dict(accesi=1,luce=[[round(float(q),3) for q in P[f][ac].mean(0)] for f in range(NF)])
head=json.dumps(dict(punti=base,vertici=len(vb),indici=len(tri),pose=NF,durata=round(CY/30,4),velocita=sc['velocita'],lo=lo.tolist(),hi=hi.tolist(),**LU)).encode(); head+=b' '*(-len(head)%4)
with open('work/uomo/gioco/passo.bin','wb') as f:
    f.write(struct.pack('<I',len(head))+head); 
    for a in (np.array(vb,'<u2'),np.array(vu,'<u2'),np.array(tri,'<u2')): f.write(a.tobytes())
    f.write(qp.tobytes()); f.write(qn.tobytes()); f.write(np.array(vg,np.uint8).tobytes()) if any(vg) else None
print(head.decode()); say('fatto')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/uomo/8_leggera.blend'),compress=True)
ris={a+'-'+b:max(len(incroci(a,b,f)) for f in range(NF)) for a,b in COPPIE}
print('incroci leggera, massimo per posa',{k:v for k,v in ris.items() if v})
