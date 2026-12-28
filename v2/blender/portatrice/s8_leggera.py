# versione leggera per il gioco: pochi triangoli, il dettaglio cotto in due immagini, il passo (stoffe comprese) in una tabella di posizioni
import bpy,bmesh,os,math,json,struct,sys,time,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
sys.path.insert(0,os.path.abspath('tools')); import cesta
T0=time.time(); say=lambda *a:print(*a,round(time.time()-T0),'s',flush=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/fin/portatrice.blend')); sc=bpy.context.scene; F0=sc.frame_start; NF=18; SZ=1024
O=bpy.data.objects; G=lambda *n:[o for o in O if o.type=='MESH' and o.name.split('.')[0].startswith(n)]
rig=O['Scheletro']; head0=None
for o in O:
    for m in o.modifiers:
        if m.type in('SOLIDIFY',) and o.name in('Gonna','Camicia','Code'): m.show_viewport=False
        if m.type in('SUBSURF',): m.show_viewport=False
        if m.type=='MULTIRES': m.levels=0
def ev(o):
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); a=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',a); a=a.reshape(-1,3); M=np.array(o.matrix_world); a=a@M[:3,:3].T+M[:3,3]; m.calc_loop_triangles(); t=np.empty(len(m.loop_triangles)*3,int); m.loop_triangles.foreach_get('vertices',t); f=[tuple(p.vertices) for p in m.polygons]; e.to_mesh_clear(); return a,t.reshape(-1,3),f
# pezzi: nome, oggetti ricchi, bersaglio di triangoli
FR=G('Arancia','Mango','Banana','Ananas','Fondo')
src=[O['Corpo'],O['Camicia'],O['Gonna'],O['Fascia'],O['Foulard'],O['Nodo'],O['Code'],O['Cercine'],O['Occhio.L'],O['Occhio.R']]+G('Suola','Striscia','Cinturino')+FR+G('Ciuffo')
frames=[F0+k*36//NF for k in range(NF)]; pos={o.name:[] for o in src}; topo={}; CM=[]
for f in frames:
    sc.frame_set(f); CM.append(np.array(O['Cesta'].matrix_world))
    for o in src:
        a,t,p=ev(o); pos[o.name].append(a); topo[o.name]=(t,p)
say('pose lette')
# cesta: guscio fuori, guscio dentro, orlo
def lathe(pr,A,flip):
    v=[(math.cos(2*math.pi*i/A)*r,math.sin(2*math.pi*i/A)*r,z) for r,z in pr for i in range(A)]; K=len(pr); f=[]
    for k in range(K-1):
        for i in range(A):
            q=(k*A+i,k*A+(i+1)%A,(k+1)*A+(i+1)%A,(k+1)*A+i); f.append(q[::-1] if flip else q)
    return v,f
A=30; pr=[(cesta.prof(t),cesta.nor(t)) for t in (.13,.4,.56,.7,.85,.99)]; ou=[(p+n*.0062) for p,n in pr]; inn=[(p-n*.0052) for p,n in pr]
low={}
v,f=lathe([(p.x,p.y) for p in ou],A,False); v2,f2=lathe([(p.x,p.y) for p in inn],A,True)
c=len(v); v+=[(0,0,-.006)]; f+=[(i,c,(i+1)%A)[::-1] for i in range(A)]; c2=len(v2); v2+=[(0,0,.006)]; f2+=[(i,(i+1)%A,c2)[::-1] for i in range(A)]
r5=[(cesta.R+math.cos(q)*.0125,cesta.H+math.sin(q)*.0125) for q in [2*math.pi*k/5+.3 for k in range(6)]]; v3,f3=lathe(r5,A,False)
def fixn(v,f,sign,cen):
    p=np.array(v,float); t=f[len(f)//2]; n=np.cross(p[t[1]]-p[t[0]],p[t[2]]-p[t[0]]); mid=p[list(t)].mean(0); return f if n.dot(mid-cen(mid))*sign>0 else [q[::-1] for q in f]
f=fixn(v,f,1,lambda m:np.array([0,0,.3])); f2=fixn(v2,f2,-1,lambda m:np.array([0,0,.3])); f3=fixn(v3,f3,1,lambda m:np.array([m[0],m[1],0])/np.hypot(m[0],m[1])*cesta.R+np.array([0,0,cesta.H]))
off=len(v); vb=v+v2; f=f+[tuple(i+off for i in q) for q in f2]; off=len(vb); vb+=v3; f+=[tuple(i+off for i in q) for q in f3]
W=lambda M,v:np.array(v)@M[:3,:3].T+M[:3,3]
basket=(np.array(vb,float),f)
# ciò che non si vede mai si toglie: da ogni punto partono raggi, se nessuno esce il punto è coperto
rng=np.random.RandomState(1); D=rng.normal(size=(56,3)); D/=np.linalg.norm(D,axis=1)[:,None]; D=[V(d) for d in D]
vis={n:np.zeros(len(pos[n][0]),bool) for n in pos}
CL={'Camicia','Gonna','Code'}
for k in (0,4,9,13):
    vv=[];tt=[];o0=0
    for n in pos: vv.append(pos[n][k]); tt.append(topo[n][0]+o0); o0+=len(pos[n][k])
    bw=W(CM[k],basket[0]); vv.append(bw); tb=[]
    for q in basket[1]: tb+= [(q[0]+o0,q[j]+o0,q[j+1]+o0) for j in range(1,len(q)-1)]
    al=np.concatenate(vv); bv=BVHTree.FromPolygons(al.tolist(),np.concatenate(tt).tolist()+tb)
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
say('coperti',{n:round(1-float(x.mean()),2) for n,x in vis.items() if len(x)>1500})
def mk(n,v,f):
    m=bpy.data.meshes.new(n); m.from_pydata([tuple(x) for x in v],[],f); m.update(); o=bpy.data.objects.new(n,m); sc.collection.objects.link(o); return o
def grid(n,A,K,step,kk,cyc=True): # sottoinsieme regolare di una griglia
    idx=[k*A+i for k in kk for i in range(0,A,step)] ; a=len(range(0,A,step)); g=len(kk); return idx,[(k*a+i,k*a+(i+1)%a,(k+1)*a+(i+1)%a,(k+1)*a+i) for k in range(g-1) for i in range(a if cyc else a-1)]
PESO=[float(q) for q in os.environ.get('PESO','.05 .3 .4 1').split()]
TGT={'Corpo':3300,'Camicia':900,'Fascia':260,'Foulard':420,'Nodo':90,'Cercine':200,'Occhio':70,'Suola':220,'Striscia':44,'Cinturino':60,'Arancia':60,'Mango':64,'Banana':84,'Ananas':170,'Ciuffo':200,'Fondo':70}
STRETTI={} # forme un po' più strette, solo per la cottura: così non fanno ombra al modello ricco
LOW=[] # (oggetto basso, posizioni per fotogramma, oggetti ricchi)
def bind(P0,n):
    bvh=BVHTree.FromPolygons(pos[n][0].tolist(),topo[n][0].tolist()); t=topo[n][0]; out=[]; idx=np.zeros((len(P0),3),int); w=np.zeros((len(P0),3)); 
    for i,p in enumerate(P0):
        h,_,fi,_=bvh.find_nearest(V(p)); a,b,c=[pos[n][0][j] for j in t[fi]]; M=np.array([b-a,c-a]).T; s=np.linalg.lstsq(M,np.array(h)-a,rcond=None)[0]; idx[i]=t[fi]; w[i]=(1-s[0]-s[1],s[0],s[1])
    return [ (q[idx]*w[:,:,None]).sum(1) for q in pos[n]]
for n in pos:
    P=pos[n]; kind=next((k for k in TGT if n.startswith(k)),None)
    if n in('Gonna','Code'):
        if n=='Gonna': ids,f=grid(n,200,78,2,[2,6,10,15,21,28,35,42,49,56,62,67,71,75,78]); f=[q[::-1] for q in f]
        else:
            ids=[];f=[]
            for s in (0,1):
                o0=s*61*23; b=len(ids); ids+=[o0+v*23+u for v in range(0,61,5) for u in (0,4,9,13,18,22)]; f+=[(b+v*6+u,b+v*6+u+1,b+(v+1)*6+u+1,b+(v+1)*6+u) for v in range(12) for u in range(5)]
        t0=topo[n][0][0]; hn=np.cross(P[0][t0[1]]-P[0][t0[0]],P[0][t0[2]]-P[0][t0[0]]); q=f[0]; p=P[0][ids]; ln=np.cross(p[q[1]]-p[q[0]],p[q[2]]-p[q[0]])
        if hn.dot(ln)<0: f=[q[::-1] for q in f]
        L=[x[ids] for x in P]; o=mk('b_'+n,L[0],f); lay=o.data.uv_layers.new(name=O[n].data.uv_layers[0].name)
        for p in o.data.polygons:
            hi_=[ids[v] for v in p.vertices]; cols=[h%200 for h in hi_]
            for h,li in zip(hi_,p.loop_indices):
                if n=='Gonna': c=h%200; c=200 if c==0 and max(cols)>150 else c; lay.data[li].uv=(c/200*2.3,(78-h//200)/78*.85)
                else: lay.data[li].uv=((h%23)/22*.09,(h//23)/60*.25)
    elif n.startswith('Ananas'): # le squame le fa l'immagine: la forma è un ovale regolare
        sc.frame_set(F0); c_=np.array([q.co for q in O[n].data.vertices]); zt=c_[:,2].max(); rr=np.hypot(c_[:,0],c_[:,1]); A_,K_=14,9; v_=[]; st_=[]
        for k in range(K_+1):
            z_=zt*(1-2*k/K_); s_=rr[abs(c_[:,2]-z_)<zt*.09]; r_=float(np.percentile(s_,60)) if len(s_) else .01
            r5=float(np.percentile(s_,2))-.001 if len(s_) else .006; st_+=[(math.cos(2*math.pi*i/A_)*r5,math.sin(2*math.pi*i/A_)*r5,z_*.985) for i in range(A_)]
            v_+=[(math.cos(2*math.pi*i/A_)*r_,math.sin(2*math.pi*i/A_)*r_,z_) for i in range(A_)]
        M=np.array(O[n].matrix_world); p0=np.array(v_)@M[:3,:3].T+M[:3,3]; f=[(k*A_+i,(k+1)*A_+i,(k+1)*A_+(i+1)%A_,k*A_+(i+1)%A_) for k in range(K_) for i in range(A_)]; I0=np.linalg.inv(CM[0])
        L=[(lambda D_:p0@D_[:3,:3].T+D_[:3,3])(C_@I0) for C_ in CM]; o=mk('b_'+n,p0,f); STRETTI[n]=np.array(st_)@M[:3,:3].T+M[:3,3]
    else:
        v=vis[n]; fs=[q for q in topo[n][1] if v[list(q)].any()]
        if not fs: say('sempre coperto',n); continue
        use=sorted({i for q in fs for i in q}); r={i:j for j,i in enumerate(use)}; o=mk('b_'+n,P[0][use],[tuple(r[i] for i in q) for q in fs]); tris=sum(len(q)-2 for q in fs); keep=v.mean() if n in('Corpo',) else 1
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; tg=TGT[kind]
        if tris>tg:
            d=o.modifiers.new('d','DECIMATE'); d.ratio=tg/tris; d.use_collapse_triangulate=True
            if n in('Camicia','Gilet','Calzoni','Colletto'): # gli orli tengono più punti: tagliati a caso fanno le punte
                from rifinisci import bordi
                ob_,_=bordi([tuple(p.vertices) for p in o.data.polygons],len(o.data.vertices)); g=o.vertex_groups.new(name='w'); g.add(range(len(ob_)),1,'REPLACE'); g.add([int(i) for i in np.where(ob_)[0]],.12,'REPLACE'); d.vertex_group='w'; d.vertex_group_factor=1
            if n=='Corpo': # viso e mani tengono più triangoli
                g=o.vertex_groups.new(name='w'); hb={g_.index for g_ in O['Corpo'].vertex_groups if g_.name.startswith(('hand','index','middle','ring','pinky','thumb','Head'))}
                for j,i in enumerate(use): 
                    s=sum(x.weight for x in O['Corpo'].data.vertices[i].groups if x.group in hb); c_=O['Corpo'].data.vertices[i].co; fa=c_.z>1.435 and c_.y<-.075; ey=min((c_-V(O['Occhio.'+q]['cx'])).length for q in 'LR')<.024; ez=V(O['Occhio.L']['cx']).z; mo=c_.y<-.07 and abs(c_.x)<.036 and ez-.085<c_.z<ez-.045; to=c_.z<.06; g.add([j],PESO[0] if ey or mo else PESO[1] if to else PESO[1] if fa else PESO[2] if s>.5 else PESO[3],'REPLACE')
                d.vertex_group='w'; d.vertex_group_factor=1
            bpy.ops.object.modifier_apply(modifier='d')
            if n=='Corpo': hz_=pos[n][0][:,2].max(); fz=[q.center for q in o.data.polygons if 1.4<q.center.z<1.63 and q.center.y<-.06 and abs(q.center.x)<.09]; print('triangoli del viso',len(fz),flush=True)
        L=bind(np.array([x.co for x in o.data.vertices]),n)
    hi=[O[n]]
    if n=='Corpo': hi+=[O['Capelli']]
    if n.startswith('Occhio'): L=[q+np.array([0,.0016,0]) for q in L]
    LOW.append((o,L,hi))
o=mk('b_Cesta',W(CM[0],basket[0]),basket[1]); LOW.append((o,[W(M,basket[0]) for M in CM],[O['Cesta']]))
for o,L,_ in LOW:
    o.data.vertices.foreach_set('co',L[0].astype(np.float32).ravel()); o.data.update()
    for p in o.data.polygons: p.use_smooth=True
print({o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o,_,_ in LOW}); say('triangoli',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o,_,_ in LOW))
# dove i triangoli grossi fanno toccare pelle e stoffa, la pelle rientra di poco sotto il vestito
from mathutils.bvhtree import BVHTree
B8=next(x for x in LOW if x[0].name=='b_Corpo'); fb=[tuple(p.vertices) for p in B8[0].data.polygons]; rientro=0
for f in range(NF):
    p0=B8[1][f]; p1=p0.copy()
    for _ in range(12):
        tb=BVHTree.FromPolygons([V(v) for v in p1],fb); bad=set()
        for nm in ('Gonna','Camicia','Code'):
            x=next(q for q in LOW if q[0].name=='b_'+nm); bad|={i for i,_j in tb.overlap(BVHTree.FromPolygons([V(v) for v in x[1][f]],[tuple(p.vertices) for p in x[0].data.polygons]))}
        if not bad: break
        nr=np.zeros_like(p1)
        for i,q in enumerate(fb):
            nn=np.cross(p1[q[1]]-p1[q[0]],p1[q[2]]-p1[q[0]])
            for v in q: nr[v]+=nn
        nr/=np.linalg.norm(nr,axis=1)[:,None]+1e-12; vs=sorted({v for i in bad for v in fb[i]}); p1[vs]-=nr[vs]*.0015
    rientro=max(rientro,np.linalg.norm(p1-p0,axis=1).max()); B8[1][f]=p1
print('rientro massimo mm',round(rientro*1000,1))
B8[0].data.vertices.foreach_set('co',B8[1][0].astype(np.float32).ravel()); B8[0].data.update()
# un'unica mappa per tutti
for k,(o,_,_) in enumerate(LOW):
    a=o.data.attributes.new('pezzo','INT','FACE'); a.data.foreach_set('value',[k]*len(o.data.polygons)); MP=o.data.uv_layers.new(name='Mappa'); o.data.uv_layers.active=MP; MP.active_render=False
bpy.ops.object.select_all(action='DESELECT')
for o,_,_ in LOW: o.select_set(True)
bpy.context.view_layer.objects.active=LOW[0][0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(68),island_margin=.0,area_weight=.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
# la gonna ha già la sua mappa, tutta intera: tante isole piccole lascerebbero filetti chiari sulle pieghe
go=O['b_Gonna'].data; a_=go.uv_layers[O['Gonna'].data.uv_layers[0].name].data; b_=go.uv_layers['Mappa'].data
for i in range(len(b_)): b_[i].uv=(a_[i].uv.x*.42,a_[i].uv.y*.42)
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
        s={'Gonna':.75,'Camicia':.75,'Cesta':.95,'Occhio.L':2.2,'Occhio.R':2.2,'Foulard':1.7,'Nodo':1.2,'Code':1.2}.get(n,.8)
        if n=='Corpo': s=1.9 if cz>hz-.03 and xx<.12 else 1.0
        for x in isl:
            for l in x.loops: l[lay].uv*=s
    bm.to_mesh(o.data); bm.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0035); bpy.ops.object.mode_set(mode='OBJECT')
uvs=np.concatenate([np.array([d.uv for d in o.data.uv_layers['Mappa'].data]) for o,_,_ in LOW]); print('mappa',uvs.min(0),uvs.max(0)); say('mappa fatta')
# sopracciglia e attaccatura delle ciglia: dipinte, i peli sono troppo sottili per questa immagine
B_=O['Corpo'].data; eye=V(O['Occhio.L']['cx']); at=B_.attributes['capelli']
for v in B_.vertices:
    p=v.co
    if p.y>-.06 or p.z<1.5: continue
    u=(abs(p.x)-eye.x+.0165)/.041; m=0
    if -.05<u<1.05:
        z=eye.z+.0205+.0052*math.sin(math.pi*min(1,max(0,u)*1.05)**.9*.92)-.0045*max(0,u-.62)/.38; w=.0042*(math.sin(math.pi*min(1,max(0,u)*.75+.22))**.8)*(1-.5*max(0,u-.6)/.4); m=max(0,min(1,1.5-abs(p.z-z)/w))*.9
    c_=V((eye.x*(1 if p.x>0 else -1),eye.y,eye.z)); d=(p-c_).length
    if d<.0152 and p.z>eye.z+.001: m=max(m,.75)
    at.data[v.index].value=max(at.data[v.index].value,m)
# cottura
for n_ in STRETTI: O[n_].data.flip_normals() # le facce dell'ananas guardavano in dentro
for n_,q_ in STRETTI.items(): m_=bpy.data.objects['b_'+n_].data; m_.vertices.foreach_set('co',q_.astype(np.float32).ravel()); m_.update()
for o in O:
    for m in o.modifiers:
        if m.type in('SOLIDIFY','SUBSURF'): m.show_viewport=True
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
sc.render.engine='CYCLES'; sc.cycles.device='GPU'; sc.cycles.use_denoising=False
back=mk('Fondo',*(lambda q:(q[0],q[1]))(lathe([(cesta.prof(t).x,cesta.prof(t).y) for t in np.linspace(.05,1,14)],60,False))); back.matrix_world=O['Cesta'].matrix_world; bm_=bpy.data.materials.new('Scuro'); bm_.use_nodes=True; bm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.045,.024,.011,1); back.data.materials.append(bm_)
LOW[-1][2].append(back)
mt=bpy.data.materials.new('Bersaglio'); mt.use_nodes=True; tn=mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active=tn
TN=[tn]
for o,_,hi in LOW:
    o.data.materials.clear(); o.hide_render=True; n=o.name[2:]
    if n in('Gonna','Code'):
        mc=hi[0].data.materials[0].copy(); t2=mc.node_tree.nodes.new('ShaderNodeTexImage'); mc.node_tree.nodes.active=t2; TN.append(t2); o.data.materials.append(mc)
    else: o.data.materials.append(mt)
IMG={}
for nm,ty,smp,cs in (('colore','DIFFUSE',16,'sRGB'),('rilievo','NORMAL',16,'Non-Color'),('ombra','AO',96,'Non-Color')):
    im=bpy.data.images.new(nm,SZ,SZ,alpha=False,float_buffer=False); im.colorspace_settings.name=cs; im.generated_color=(.5,.5,1,1) if ty=='NORMAL' else (.3,.2,.15,1) if ty=='DIFFUSE' else (1,1,1,1); [setattr(q,'image',im) for q in TN]; sc.cycles.samples=smp; IMG[nm]=im
    for o,_,hi in LOW:
        O['Corpo'].modifiers['Multires'].levels=O['Corpo'].modifiers['Multires'].render_levels=3 if o.name=='b_Corpo' else 0
        bpy.ops.object.select_all(action='DESELECT'); o.hide_render=False
        for h in hi: h.hide_render=False; h.hide_set(False); h.select_set(True)
        o.select_set(True); bpy.context.view_layer.objects.active=o; n=o.name[2:]
        if n in('Gonna','Code'):
            # la stoffa che si muove prende il disegno dalla sua stessa mappa: le pieghe le fa la forma, non l'immagine
            if ty=='DIFFUSE': [h.select_set(False) for h in hi]; bpy.ops.object.bake(type=ty,use_selected_to_active=False,margin=6,use_clear=False,pass_filter={'COLOR'})
            o.hide_render=True; continue
        if n=='Camicia' and ty=='DIFFUSE': # dove i raggi non trovano la stoffa resta il suo colore, non un buco
            o.data.materials[0]=hi[0].data.materials[0].copy(); nt=o.data.materials[0].node_tree; q=nt.nodes.new('ShaderNodeTexImage'); q.image=im; nt.nodes.active=q; hi[0].select_set(False); bpy.ops.object.bake(type=ty,use_selected_to_active=False,margin=6,use_clear=False,pass_filter={'COLOR'}); o.data.materials[0]=mt; hi[0].select_set(True)
        e=.012 if n=='Cesta' or n.startswith('Ananas') else .022 if n=='Camicia' else .008 if n=='Corpo' else .006
        kw=dict(pass_filter={'COLOR'}) if ty=='DIFFUSE' else {}
        bpy.ops.object.bake(type=ty,use_selected_to_active=True,cage_extrusion=e,max_ray_distance=e*2.6,margin=6,use_clear=False,**kw); o.hide_render=True
    say('cotto',nm)
def px(im): a=np.empty(SZ*SZ*4,np.float32); im.pixels.foreach_get(a); return a.reshape(SZ,SZ,4)
from rifinisci import pulisci_rilievo
IMG['rilievo'].pixels.foreach_set(pulisci_rilievo(px(IMG['rilievo'])).ravel())
col=px(IMG['colore']); ao=px(IMG['ombra'])[:,:,:1]; col[:,:,:3]*=(.6+.4*ao); IMG['colore'].pixels.foreach_set(col.ravel())
os.makedirs('work/gioco',exist_ok=True); s=sc.render.image_settings; s.file_format='WEBP'; s.color_mode='RGB'
sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
for nm,q in (('colore',86),('rilievo',88)): im=IMG[nm]; im.file_format='WEBP'; im.filepath_raw=os.path.abspath(f'work/gioco/{nm}.webp'); im.save(quality=q)
# tabella: vertici di disegno (punto + posto sulla mappa), triangoli, pose
key={}; vb=[];vu=[];tri=[]; base=0; PP=[[] for _ in range(NF)]; NN=[[] for _ in range(NF)]
for o,L,_ in LOW:
    m=o.data; m.calc_loop_triangles(); uv=m.uv_layers['Mappa'].data; T=np.array([t.vertices for t in m.loop_triangles])
    for t in m.loop_triangles:
        for li in t.loops:
            k=(base+m.loops[li].vertex_index,round(uv[li].uv.x*65535),round(uv[li].uv.y*65535)); 
            if k not in key: key[k]=len(vb); vb.append(k[0]); vu.append(k[1:])
            tri.append(key[k])
    for f in range(NF):
        q=L[f]; n=np.zeros_like(q); a,b,c=q[T[:,0]],q[T[:,1]],q[T[:,2]]; fn=np.cross(b-a,c-a); fn/=np.linalg.norm(fn,axis=1)[:,None]+1e-12
        for i,(x,y,z) in enumerate(((a,b,c),(b,c,a),(c,a,b))):
            u,w=y-x,z-x; an=np.arccos(np.clip((u*w).sum(1)/(np.linalg.norm(u,axis=1)*np.linalg.norm(w,axis=1)+1e-12),-1,1)); np.add.at(n,T[:,i],fn*an[:,None])
        n/=np.linalg.norm(n,axis=1)[:,None]+1e-12; PP[f].append(q); NN[f].append(n)
    base+=len(L[0])
flip=lambda q:np.stack([q[:,0],q[:,2],-q[:,1]],1)
P=np.stack([flip(np.concatenate(x)) for x in PP]); N=np.stack([flip(np.concatenate(x)) for x in NN]); P[:,:,1]+=.0137
lo,hi=P.min((0,1)),P.max((0,1)); qp=np.round((P-lo)/(hi-lo)*65535).astype('<u2'); qn=np.round(N*127).astype(np.int8)
head=json.dumps(dict(punti=base,vertici=len(vb),indici=len(tri),pose=NF,durata=1.2,velocita=sc['velocita'],lo=lo.tolist(),hi=hi.tolist())).encode(); head+=b' '*(-len(head)%4)
with open('work/gioco/passo.bin','wb') as f:
    f.write(struct.pack('<I',len(head))+head); 
    for a in (np.array(vb,'<u2'),np.array(vu,'<u2'),np.array(tri,'<u2')): f.write(a.tobytes())
    f.write(qp.tobytes()); f.write(qn.tobytes())
print(head.decode()); say('fatto')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/8_leggera.blend'),compress=True)
# misura: nella versione leggera la stoffa attraversa la pelle?
from mathutils.bvhtree import BVHTree
B8=next(x for x in LOW if x[0].name=='b_Corpo'); fb=[tuple(p.vertices) for p in B8[0].data.polygons]; ris={}
for nm in ('Gonna','Camicia','Code'):
    x=next(q for q in LOW if q[0].name=='b_'+nm); fc=[tuple(p.vertices) for p in x[0].data.polygons]
    ris[nm]=[len(BVHTree.FromPolygons([V(v) for v in B8[1][f]],fb).overlap(BVHTree.FromPolygons([V(v) for v in x[1][f]],fc))) for f in range(NF)]
print('incroci leggera, per posa',ris)
