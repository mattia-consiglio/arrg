# le donne degli altri mestieri: gli script della portatrice (s4...s7) senza cesta né frutta, con colori, grembiule e attrezzi di ognuna
import re
def sost(t,L,scr):
    for a,b in L:
        assert t.count(a)==1,(scr,a[:90],t.count(a)); t=t.replace(a,b)
    return t
def taglia(t,a,b,scr,mettici=''): # toglie da a (compreso) a b (escluso)
    i=t.index(a); j=t.index(b,i); return t[:i]+mettici+t[j:]
TESTA="import sys,os; sys.path.insert(0,os.path.abspath('tools')); from gente import chi; C=chi()\n"
def donna(scr,t,nome):
    if scr=='s4_vesti':
        t=taglia(t,'# cercine',"bpy.ops.wm.save_as_mainfile",scr)
        t=sost(t,[("weights(shirt)\n","m.vertices.foreach_set('co',X0.ravel()); m.update(); weights(shirt); m.vertices.foreach_set('co',X.ravel()); m.update()\nim_=body.vertex_groups.new(name='in manica'); LA={s:(rig.data.bones['lowerarm'+s].head_local.copy(),(rig.data.bones['lowerarm'+s].tail_local-rig.data.bones['lowerarm'+s].head_local).normalized()) for s in ('_l','_r')}\nfor v in body.data.vertices:\n    s_='_l' if v.co.x>0 else '_r'\n    if arm(W[v.index])>.75 and along(v.co)>.32 and (v.co-LA[s_][0]).dot(LA[s_][1])<.030: im_.add([v.index],1,'REPLACE')\n"),
        # la camicia da donna del 1720 ha la manica larga fin sotto il gomito
        ("    cut(a_+(b_-a_)*.86,d,","    a2_,b2_=rig.data.bones['lowerarm'+s].head_local,rig.data.bones['lowerarm'+s].tail_local; d2_=(b2_-a2_).normalized(); cut(a2_+d2_*.065,d2_,")],scr)
    if scr=='s6_dettagli':
        t=TESTA+t
        t=taglia(t,'# vimini\n','# ---------- peli',scr)
        i=t.index('# ---------- frutta che cade'); j=t.rindex('bpy.ops.wm.save_as_mainfile'); t=t[:i]+"g_=body.vertex_groups.new(name='visibile'); im_=body.vertex_groups['in manica'].index; g_.add([v.index for v in body.data.vertices if not any(q.group==im_ for q in v.groups)],1,'REPLACE'); q=body.modifiers.new('Sotto le maniche','MASK'); q.vertex_group='visibile'\n"+t[j:]
        t=sost(t,[("; M['Cercine']=cloth('Canapa',(0xb9a88a,0xa08d6c,0x7d6c4e),420)",""),
        ("cloth('Lino chiaro',(0xe2d8c2,0xd2c4a8,0xb8a888),900,uv=uvn)","cloth('Lino chiaro',C.get('camicia',(0xe2d8c2,0xd2c4a8,0xb8a888)),900,uv=uvn)"),
        ("cloth('Lana rossa',(0x7a3228,0x8a4034,0x5a241e),620,stripes=((.045,.06,0xd9c49a),(.072,.08,0xd9c49a),(.092,.107,0x2f4a4c)))","cloth('Panno della gonna',C.get('gonna',(0x7a3228,0x8a4034,0x5a241e)),620,stripes=C.get('balze',((.045,.06,0xd9c49a),(.072,.08,0xd9c49a))))"),
        ("cloth('Cotone ocra',(0xb98a3c,0xa87830,0x8a5f24),800)","cloth('Cotone della fascia',C.get('fascia',(0xb98a3c,0xa87830,0x8a5f24)),800)"),
        ("cloth('Cotone rosso a righe',(0x96301f,0xa63a26,0x74241a),760,quadri=(.027,0xe6d8b8))","cloth('Cotone del fazzoletto',C.get('tinta',(0x96301f,0xa63a26,0x74241a)),760,quadri=C.get('quadri'))"),
        ],scr)
        t=t.replace("for k,v in M.items(): bpy.data.objects[k]","if C.get('corpetto'): setattr(cloth('Tela del corpetto',C['corpetto'],700,rough=.9,stecche=1),'use_fake_user',True)\nfor k,v in M.items(): bpy.data.objects[k]",1)
        t=t.replace("wrinkle=.0,quadri=None):","wrinkle=.0,quadri=None,stecche=0):",1)
        a_="l.new(t.bump(th,bumpst,.0005,n1),b.inputs['Normal']); return m"; assert t.count(a_)==1
        t=t.replace(a_,'''
    if stecche: n1=t.bump(t.math('POWER',t.math('ABSOLUTE',t.math('SINE',t.math('MULTIPLY',X,math.pi/.021))),.35),.55,.0016,n1)
    if name=='Lino chiaro': # arricciata dal cordoncino allo scollo
        ar=t.add('ShaderNodeAttribute',attribute_name='arriccio').outputs['Vector']; q_=t.add('ShaderNodeSeparateXYZ',{0:ar}); n1=t.bump(t.math('MULTIPLY',t.math('SINE',t.math('ADD',q_.outputs[0],t.math('MULTIPLY',t.noise(ar,1.2,2),3))),q_.outputs[1]),.8,.0045,n1)
    l.new(t.bump(th,bumpst,.0005,n1),b.inputs['Normal']); return m''')
        t=t.replace("shirt=bpy.data.objects['Camicia']; uvn=","""shirt=bpy.data.objects['Camicia']; at_=shirt.data.attributes.new('arriccio','FLOAT_VECTOR','POINT'); s1_=lambda x:min(1,max(0,x))
for v_ in shirt.data.vertices:
    c_=v_.co; g_=1.312+.60*(c_.y+.1)+5.5*c_.x*c_.x-c_.z; at_.data[v_.index].vector=(math.atan2(c_.x,-(c_.y+.03))*34,(1-s1_(g_/.075))*s1_((.2-abs(c_.x))/.05),0)
uvn=""",1)
        p=C_(nome).get('pelle')
        if p:
            mix=lambda a,b,k:sum(int(((a>>s)&255)*(1-k)+((b>>s)&255)*k)<<s for s in (0,8,16))
            t=t.replace('0x8a5638',hex(p[0])).replace('0xa56b48',hex(p[1])).replace('0x7c4a30',hex(p[2])).replace('0xa04c36',hex(mix(p[1],0xa03020,.4))).replace('0x8c3f36',hex(mix(p[0],0x8c3036,.55))).replace('0xd39a80',hex(mix(p[1],0xf0c8b0,.5)))
        if C_(nome).get('capelli'): c=C_(nome)['capelli']; t=t.replace('(.012,.007,.005,1)',repr(tuple(c)))
    if scr=='s7_unisci':
        t="import math\n"+TESTA+t
        t=sost(t,[("CY=36;","CY=int(sc.get('giro',36)); COSE=[o for o in bpy.data.objects if o.get('cosa') and o.name not in('Acqua','Aiuola')];"),
        ("for q in (0,7,20,35):","for q in (0,7,20,CY-1):"),
        ("import sys; sys.path.insert(0,os.path.abspath('tools')); from rifinisci import distendi\n","import sys; from rifinisci import distendi\nMK=body.modifiers['Sotto le maniche']; MK.show_viewport=False\n"+STRETTA),
        ("t=BVHTree.FromPolygons(X[n][k].tolist(),topo[n][2]); o=len(t.overlap(tb))","t=BVHTree.FromPolygons(X[n][k].tolist(),topo[n][2]); MK.show_viewport=n=='Camicia'; o=len(t.overlap(tree(body)[0] if n=='Camicia' else tb)); MK.show_viewport=False"),
        ("sc.frame_start=F0; sc.frame_end=END-1","MK.show_viewport=True; [setattr(q,'show_viewport',True) for q in bpy.data.objects['Camicia'].modifiers if q.name=='Sotto il corpetto']; sc.frame_start=F0; sc.frame_end=END-1"),
        ("    tc=BVHTree.FromPolygons(X['Camicia'][k].tolist(),topo['Camicia'][2])\n","    co_=[(o.name,tree(o)[0]) for o in COSE]\n    for nm_,q_ in co_:\n        for n in ('Gonna','Camicia'): push(X[n][k],q_,.004,n)\n    tc=BVHTree.FromPolygons(X['Camicia'][k].tolist(),topo['Camicia'][2])\n"),
        ("    for n in N:\n        t=BVHTree.FromPolygons(X[n][k].tolist(),topo[n][2]);","    for nm_,q_ in co_:\n        for n in N: v_=len(BVHTree.FromPolygons(X[n][k].tolist(),topo[n][2]).overlap(q_)); altri[n+'-'+nm_]=max(altri.get(n+'-'+nm_,0),v_)\n    for n in N:\n        t=BVHTree.FromPolygons(X[n][k].tolist(),topo[n][2]);"),
        ("    tg=BVHTree.FromPolygons(X['Gonna'][k].tolist(),topo['Gonna'][2])\n","    for gi_ in range(4): # le pieghe spezzate si distendono, poi la stoffa torna fuori dal corpo\n        x=X['Gonna'][k]; g_=x.reshape(-1,200,3); y_=g_.copy()\n        for _ in range(5):\n            z_=y_.copy(); z_[1:-1]=(y_[:-2]+y_[2:]+np.roll(y_,1,1)[1:-1]+np.roll(y_,-1,1)[1:-1])/4; z_[-1]=(np.roll(y_[-1],1,0)+np.roll(y_[-1],-1,0))/2; z_[:6]=y_[:6]; y_=y_*.5+z_*.5\n        x[:]=y_.reshape(-1,3); push(x,tb,.0035,'Gonna')\n        for q in st: push(x,q,.005,'Gonna',np.where(x[:,2]<.5)[0])\n        for nm_,q_ in co_: push(x,q_,.004,'Gonna')\n    tg=BVHTree.FromPolygons(X['Gonna'][k].tolist(),topo['Gonna'][2])\n"),
        ("os.makedirs('work/fin',exist_ok=True)\n","""os.makedirs('work/fin',exist_ok=True); sc['terra']=-.0137
if C.get('grembiule'): # grembiule di lino: nasce dalla fascia e scende sul davanti posato sulla gonna, che lo porta con sé
    A_=200; col=[i%A_ for i in range(-33,34)]; righe=list(range(1,66)); nc=len(col); ng=len(righe); base_=[k*A_+i for k in righe for i in col]
    ff=[(a*nc+b,a*nc+b+1,(a+1)*nc+b+1,(a+1)*nc+b) for a in range(ng-1) for b in range(nc-1)]; gi=[]
    for k in range(CY):
        x=X['Gonna'][k]; g_=x.reshape(-1,A_,3); nn=np.cross(np.roll(g_,-1,1)-np.roll(g_,1,1),np.gradient(g_,axis=0)); nn/=np.linalg.norm(nn,axis=2)[...,None]+1e-9
        c_=g_.mean(1,keepdims=True); nn*=np.sign(((g_-c_)*nn).sum(2).mean()); y=g_.copy()
        for _ in range(10): z_=y.copy(); z_[1:-1]=(y[:-2]+y[2:]+np.roll(y,1,1)[1:-1]+np.roll(y,-1,1)[1:-1])/4; d_=((z_-g_)*nn).sum(2,keepdims=True); y=z_+nn*np.maximum(0,.0035-d_)
        gi.append(y.reshape(-1,3)[base_])
    X['Grembiulino']=np.array(gi,np.float32); md=bpy.data.meshes.new('Grembiulino'); md.from_pydata(X['Grembiulino'][0].tolist(),[],ff); l_=md.uv_layers.new(name='UV')
    for p in md.polygons:
        p.use_smooth=True
        for v,li in zip(p.vertices,p.loop_indices): l_.data[li].uv=((v%nc)/A_*2.3,-(v//nc)/78*.85)
    q0=md.polygons[len(md.polygons)//2]
    if q0.normal.y>0: md.flip_normals()
    m_=bpy.data.materials['Lino chiaro'].copy(); m_.name='Lino del grembiule'
    for n_ in m_.node_tree.nodes:
        if n_.type=='UVMAP': n_.uv_map='UV'
    md.materials.append(m_); o=bpy.data.objects.new('Grembiulino',md); sc.collection.objects.link(o); o.modifiers.new('Armature','ARMATURE'); N.append('Grembiulino'); topo['Grembiulino']=(None,None,[t_ for f in ff for t_ in ((f[0],f[1],f[2]),(f[0],f[2],f[3]))])
    print('grembiule-gonna, triangoli',max(len(BVHTree.FromPolygons(X['Grembiulino'][k].tolist(),topo['Grembiulino'][2]).overlap(BVHTree.FromPolygons(X['Gonna'][k].tolist(),topo['Gonna'][2]))) for k in range(0,CY,4)))
"""),
        ],scr)
        i=t.index("if C.get('grembiule')"); t=t[:i]+CORPETTO+t[i:]
    return t.replace("'work/fin/portatrice",f"'work/p/{nome}/fin/{nome}").replace("'work/",f"'work/p/{nome}/").replace(f"'work/p/{nome}/p/{nome}/",f"'work/p/{nome}/")
STRETTA="""x0=[]; EC,cC,_=topo['Camicia'] # la camicia resta vicina al corpo anche quando la simulazione la trascina
for k in range(CY): sc.frame_set(F0+k); x0.append(tree(bpy.data.objects['Camicia'])[1])
x0=np.array(x0,np.float32); d_=X['Camicia']-x0; l_=np.linalg.norm(d_,axis=2,keepdims=True); LM=.026; d_*=LM*np.tanh(l_/LM)/np.maximum(l_,1e-6)
for k in range(CY):
    for _ in range(6): a_=np.zeros_like(d_[k]); np.add.at(a_,EC[:,0],d_[k][EC[:,1]]); np.add.at(a_,EC[:,1],d_[k][EC[:,0]]); d_[k]=d_[k]*.5+a_/cC*.5
X['Camicia'][:]=x0+d_
"""
CORPETTO="""if C.get('corpetto'): # corpetto di tela robusta sopra la camicia, allacciato davanti: ogni punto è incollato alla stoffa sotto
    oc=bpy.data.objects['Camicia']; RC=np.array([v.co for v in oc.data.vertices]); gi_={g.index for g in oc.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand'))}; wb=np.array([sum(q.weight for q in v.groups if q.group in gi_) for v in oc.data.vertices]); tC=[f for f in topo['Camicia'][2] if wb[list(f)].mean()<.45]; bC=BVHTree.FromPolygons(RC.tolist(),tC)
    A_,K_=151,30; ap=.13; sm_=lambda x:(lambda q:q*q*(3-2*q))(min(1,max(0,x))); fi=[]; wi=[]; top_=lambda c: 1.262-.035*sm_((c-.72)/.28)+.035*sm_((-c-.45)/.45)-.045*(1-sm_((abs(c)-.25)/.45))
    for k in range(K_):
        for i in range(A_):
            a=ap*(1+.9*k/K_)+(2*math.pi-2*ap*(1+.9*k/K_))*i/(A_-1); co_=math.cos(a); top=top_(co_); z=1.036+(top-1.036)*k/(K_-1); d=V((math.sin(a),-co_,0)); h=bC.ray_cast(V((0,0,z)),d)
            if h[0] is None: h=bC.find_nearest(V((0,0,z))+d*.13)
            f=tC[h[2]]; fi.append(f); wi.append(np.linalg.solve(np.array([RC[j] for j in f]).T+np.eye(3)*1e-9,np.array(h[0])))
    fi=np.array(fi); wi=np.array(wi); ff=[(k*A_+i,k*A_+i+1,(k+1)*A_+i+1,(k+1)*A_+i) for k in range(K_-1) for i in range(A_-1)]; out=[]; lac=[]
    def filo(P,r,N=6): # un cordoncino lungo i punti P
        T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; U=np.cross(T,[0,1,.2]); U/=np.linalg.norm(U,axis=1)[:,None]; W=np.cross(T,U); return np.concatenate([P[:,None]+r*(U[:,None]*np.cos(np.arange(N)*2*np.pi/N)[None,:,None]+W[:,None]*np.sin(np.arange(N)*2*np.pi/N)[None,:,None])]).reshape(-1,3)
    for k in range(CY):
        x=X['Camicia'][k]; a,b,c=x[fi[:,0]],x[fi[:,1]],x[fi[:,2]]; p=a*wi[:,:1]+b*wi[:,1:2]+c*wi[:,2:]; g_=p.reshape(K_,A_,3); nn=np.cross(np.gradient(g_,axis=1),np.gradient(g_,axis=0)); nn/=np.linalg.norm(nn,axis=2)[...,None]+1e-9; c_=g_.mean(1,keepdims=True); nn*=np.sign(((g_-c_)*nn).sum(2).mean()); y=g_+nn*.004
        for _ in range(40): z_=y.copy(); z_[1:-1,1:-1]=(y[:-2,1:-1]+y[2:,1:-1]+y[1:-1,:-2]+y[1:-1,2:])/4; z_[0,1:-1]=(y[0,:-2]+y[0,2:])/2; z_[-1,1:-1]=(y[-1,:-2]+y[-1,2:])/2; z_[1:-1,0]=(y[:-2,0]+y[2:,0])/2; z_[1:-1,-1]=(y[:-2,-1]+y[2:,-1])/2; d_=((z_-g_)*nn).sum(2,keepdims=True); y=z_+nn*np.maximum(0,.0042-d_)
        t_=BVHTree.FromPolygons(x.tolist(),[f for f in topo['Camicia'][2] if wb[list(f)].mean()<.6])
        for _ in range(3): # mai sotto la camicia
            for q in range(K_):
                for r_ in range(A_):
                    h=t_.find_nearest(V(y[q,r_]),.03)
                    if h[0] is not None:
                        s_=(V(y[q,r_])-h[0]).dot(h[1])
                        if s_<.0032: y[q,r_]+=np.array(h[1])*(.0032-s_)
        out.append(y.reshape(-1,3)); kk=np.linspace(2,K_-2,9).round().astype(int); L_=[]
        for w in range(2):
            P=[]
            for j,q in enumerate(kk):
                i=(2 if (j+w)%2 else A_-3); P.append(y[q,i]+nn[q,i]*.0045)
            P=np.array(P); P=np.concatenate([P[j]+(P[j+1]-P[j])*np.linspace(0,1,7)[:-1,None]+np.array([0,-.003,0])*np.sin(np.linspace(0,1,7)[:-1]*np.pi)[:,None]*(1+w) for j in range(len(P)-1)]+[P[-1:]]); L_.append(filo(P,.0021))
        lac.append(np.concatenate(L_))
    # la camicia si toglie solo dove il corpetto la copre in ogni posa, e resta comunque un margine di tre file di punti
    nas=np.array([wb[i_]<.6 and 1.022<v_[2]<1.30 for i_,v_ in enumerate(RC)]); TR_=np.array(topo['Camicia'][2]); ED_=np.array([e.vertices for e in oc.data.edges])
    for k in range(0,CY,2):
        bv=BVHTree.FromPolygons(np.asarray(out[k]).tolist(),ff); x=X['Camicia'][k]; fn_=np.cross(x[TR_[:,1]]-x[TR_[:,0]],x[TR_[:,2]]-x[TR_[:,0]]); vn=np.zeros_like(x); [np.add.at(vn,TR_[:,c_],fn_) for c_ in range(3)]; vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-12
        for i_ in np.flatnonzero(nas):
            q_=V(x[i_]); m_=V(vn[i_]); ne=bv.find_nearest(q_,.028)
            if ne[0] is None or bv.ray_cast(q_-m_*.012,m_,.045)[0] is None: nas[i_]=False
    for _ in range(3): b_=nas.copy(); f_=~nas; b_[ED_[f_[ED_[:,1]],0]]=False; b_[ED_[f_[ED_[:,0]],1]]=False; nas=b_
    print('camicia nascosta sotto il corpetto, punti',int(nas.sum()))
    g_c=oc.vertex_groups.new(name='scoperta'); g_c.add([int(i) for i in np.where(~nas)[0]],1,'REPLACE'); q=oc.modifiers.new('Sotto il corpetto','MASK'); q.vertex_group='scoperta'; q.show_viewport=False
    X['Corpetto']=np.array(out,np.float32); X['Stringa']=np.array(lac,np.float32); npt=len(lac[0])//12
    for n_,F_,m_ in (('Corpetto',ff,'Tela del corpetto'),('Stringa',[(w*npt*6+i*6+j,w*npt*6+i*6+(j+1)%6,w*npt*6+(i+1)*6+(j+1)%6,w*npt*6+(i+1)*6+j) for w in (0,1) for i in range(npt-1) for j in range(6)],'Lino chiaro')):
        md=bpy.data.meshes.new(n_); md.from_pydata(X[n_][0].tolist(),[],F_); l_=md.uv_layers.new(name=bpy.data.objects['Camicia'].data.uv_layers[0].name if n_=='Stringa' else 'UV')
        for p in md.polygons:
            p.use_smooth=True
            for v,li in zip(p.vertices,p.loop_indices): l_.data[li].uv=((v%A_)/A_*.85,(v//A_)/K_*.23) if n_=='Corpetto' else (v%6*.003,v//6*.004)
        q0=md.polygons[len(ff)//2+A_//2] if n_=='Corpetto' else md.polygons[0]
        if n_=='Corpetto' and q0.normal.dot(q0.center-V((0,0,q0.center.z)))<0: md.flip_normals()
        md.materials.append(bpy.data.materials[m_]); o=bpy.data.objects.new(n_,md); sc.collection.objects.link(o); o.modifiers.new('Armature','ARMATURE'); N.append(n_); topo[n_]=(None,None,[t_ for f in F_ for t_ in ((f[0],f[1],f[2]),(f[0],f[2],f[3]))])
    ps=lambda n_,k:BVHTree.FromPolygons(X[n_][k].tolist(),topo[n_][2]); r_=[]
    for k in range(0,CY,4): sc.frame_set(F0+k); r_.append((len(ps('Corpetto',k).overlap(BVHTree.FromPolygons(X['Camicia'][k].tolist(),[f for f in topo['Camicia'][2] if not nas[list(f)].any()]))),len(ps('Corpetto',k).overlap(tree(bpy.data.objects['Fascia'])[0])),len(ps('Corpetto',k).overlap(tree(body)[0]))))
    print('altri corpetto con camicia, fascia, corpo',np.max(r_,0))
"""
def C_(n):
    from gente import CHI; return CHI[n]
def leggera(t):
    "u8 vale anche per le donne: cambiano i pezzi, le quote del viso e le stoffe"
    return sost(t,[("in('Calzoni','Camicia','Gilet','Grembiule','Lacci')","in('Calzoni','Camicia','Gilet','Grembiule','Lacci','Gonna','Code','Grembiulino','Corpetto')"),
    ("for n in ('Corpo','Camicia','Colletto'","for n in ('Corpo','Camicia','Corpetto','Stringa','Gonna','Grembiulino','Fascia','Foulard','Code','Striscia_l','Striscia_r','Striscia2_l','Striscia2_r','Colletto'"),
    ("CODA.append(ev(O['Coda'])[0])","pass"),("CL={'Grembiule',","CL={'Gonna','Grembiulino','Code','Fascia','Grembiule',"),
    ("else .515; ","else -1; "),
    ("TGT={'Corpo':4000,","TGT={'Corpetto':700,'Stringa':220,'Gonna':2600,'Grembiulino':700,'Fascia':300,'Foulard':460,'Code':240,'Striscia':44,'Striscia2':44,'Corpo':4000,"),
    ("if n in('Camicia','Gilet','Grembiule','Calzoni','Colletto')","if n in('Camicia','Gilet','Grembiule','Calzoni','Colletto','Gonna','Grembiulino','Code')"),
    ("c_.z>1.47 and","c_.z>1.435 and"),("hi+=[O['Capelli'],O['Barba']]","hi+=[O['Capelli']]"),
    ("COPPIE=[('Corpo','Camicia')","COPPIE=[('Camicia','Corpetto'),('Corpetto','Fascia'),('Corpo','Corpetto'),('Corpo','Gonna'),('Corpo','Foulard'),('Corpo','Code'),('Corpo','Fascia'),('Camicia','Gonna'),('Camicia','Fascia'),('Gonna','Fascia'),('Gonna','Grembiulino'),('Grembiulino','Fascia'),('Camicia','Code'),('Suola_l','Gonna'),('Suola_r','Gonna'),('Corpo','Camicia')"),
    ("p.y>-.06 or p.z<1.54","p.y>-.06 or p.z<1.5"),("eye.z+.0168","eye.z+.0205"),
    ("if n=='Calzoni': o.hide_render=True; continue","if n in('Gonna','Code','Grembiulino'): o.hide_render=True; continue"),
    ("s={'Camicia':.75,","s={'Gonna':.7,'Grembiulino':.75,'Foulard':1.5,'Code':1.,'Fascia':.9,'Camicia':.75,")],'u8')
def togli_coda(t): # le donne raccolte nel fazzoletto non hanno la coda di capelli
    i=t.index('# la coda di capelli'); j=t.index('# superfici morbide per tutti',i); t=t[:i]+t[j:]
    return t.replace("B('Calzoni')","B('Gonna')").replace("FC['Calzoni']","FC['Gonna']")
