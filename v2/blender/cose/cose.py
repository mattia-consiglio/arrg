# attrezzi e cose in alta definizione, a misura vera. Ogni funzione rende un oggetto con l'origine dove serve a chi lo usa.
# Convenzione degli attrezzi con manico: il manico corre lungo +Z, l'origine è in fondo al manico; la testa guarda verso -Y.
import bpy,bmesh,math,random
from mathutils import Vector as V,Matrix,noise,Quaternion
TAU=math.tau
hx=lambda h:tuple(((c/255+.055)/1.055)**2.4 if c/255>.04 else c/255/12.92 for c in ((h>>16)&255,(h>>8)&255,h&255))
MAT={}
def mat(nm,cols,sc=(1,1,1),fine=60,rough=.7,metal=0,bump=.3,dist=.001,vena=0,spec=.35):
    """colore a macchie lungo la venatura, rilievo fine. `sc` stira la venatura negli assi dell'oggetto"""
    if nm in MAT and MAT[nm].name in bpy.data.materials: return MAT[nm]
    m=bpy.data.materials.new(nm); m.use_nodes=True; n,l=m.node_tree.nodes,m.node_tree.links; b=n['Principled BSDF']
    at=n.new('ShaderNodeAttribute'); at.attribute_name='posto'; mp=n.new('ShaderNodeMapping'); mp.inputs[3].default_value=sc; l.new(at.outputs['Vector'],mp.inputs[0])
    def nz(s,d,src): x=n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=s; x.inputs['Detail'].default_value=d; l.new(src,x.inputs['Vector']); return x.outputs[0]
    def mix(f,a,c):
        x=n.new('ShaderNodeMix'); x.data_type='RGBA'
        for i,v in ((0,f),(6,a),(7,c)):
            if isinstance(v,bpy.types.NodeSocket): l.new(v,x.inputs[i])
            else: x.inputs[i].default_value=v if i==0 else (*v,1)
        return x.outputs[2]
    def rmp(f,a,c): x=n.new('ShaderNodeMapRange'); l.new(f,x.inputs[0]); x.inputs[1].default_value=a; x.inputs[2].default_value=c; return x.outputs[0]
    c=mix(rmp(nz(fine*.12,3,mp.outputs[0]),.35,.65),hx(cols[0]),hx(cols[1])); f=nz(fine,5,mp.outputs[0]); c=mix(rmp(f,.52,.75),c,hx(cols[2])); l.new(c,b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Specular IOR Level'].default_value=spec
    bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=dist; l.new(f,bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal']); MAT[nm]=m; return m
legno=lambda:mat('Legno di frassino',(0x9a7448,0x856038,0x5e4226),(6,6,.7),70,.62,bump=.35)
legno_s=lambda:mat('Legno scuro',(0x6b4a2c,0x5a3d25,0x3a2718),(5,5,.6),60,.72,bump=.5)
asse=lambda:mat('Asse vecchia',(0x8a6a44,0x765836,0x4c3722),(5,.6,5),55,.78,bump=.6,dist=.0015)
ferro=lambda:mat('Ferro battuto',(0x3b3a3a,0x4a4744,0x5a4030),(1,1,1),90,.5,bump=.5,dist=.0012,spec=.5)
filo=lambda:mat('Filo di lama',(0xa6a8a8,0x8e9090,0x77746e),(1,1,1),120,.35,bump=.15,spec=.6)
corda=lambda:mat('Corda',(0xa88a5a,0x977a4c,0x6b5433),(1,1,1),300,.95,bump=.8)
rovente=lambda:_rov()
def _rov():
    m=mat('Ferro rovente',(0xd8480a,0xe85c10,0xa83006),(1,1,1),60,.6); b=m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.13,.0,1); b.inputs["Emission Strength"].default_value=.62; return m
cuoio=lambda:mat('Cuoio',(0x6a4a34,0x5a3d2a,0x3c281b),(1,1,1),80,.6,bump=.4)
def mesh(nm,vs,fs,ms,mi=None,smooth=True,posto=None):
    m=bpy.data.meshes.new(nm); m.from_pydata([tuple(v) for v in vs],[],fs); 
    for x in (ms if isinstance(ms,(list,tuple)) else [ms]): m.materials.append(x)
    if mi: m.polygons.foreach_set('material_index',mi)
    a=m.attributes.new('posto','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',[c for v in (posto or vs) for c in v])
    for p in m.polygons: p.use_smooth=smooth
    o=bpy.data.objects.new(nm,m); bpy.context.scene.collection.objects.link(o); return o
LEG=False # versione leggera: le forme fitte si costruiscono già semplici
def norm_(o):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def frame(d,hint=V((0,0,1))):
    d=d.normalized(); a=hint-d*hint.dot(d); a=a.normalized() if a.length>1e-4 else d.orthogonal().normalized(); return a,d.cross(a)
def tubo(nm,pts,r,ms,N=20,cap=True,hint=V((1,0,0)),flat=lambda t:1,seme=None):
    """tubo lungo una spezzata; r(t) raggio, flat(t) quanto la sezione è schiacciata sul secondo asse"""
    pts=[V(p) for p in pts]; K=len(pts); vs=[]; po=[]; L=[0]
    for a,b in zip(pts,pts[1:]): L.append(L[-1]+(b-a).length)
    e=None
    for k,p in enumerate(pts):
        t=L[k]/L[-1]; d=(pts[min(K-1,k+1)]-pts[max(0,k-1)]).normalized()
        if e is None: e,_=frame(d,hint)
        e=(e-d*e.dot(d)).normalized(); f=d.cross(e); R=r(t) if callable(r) else r; z_=flat(t)
        for i in range(N): w=TAU*i/N; vs.append(p+e*math.cos(w)*R+f*math.sin(w)*R*z_); po.append(V((math.cos(w)*R,math.sin(w)*R,L[k]))+V((0,0,(seme or 0)*3.7)))
    fs=[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(K-1) for i in range(N)]
    if cap:
        for k,s in ((0,-1),(K-1,1)): c=len(vs); vs.append(pts[k]+(pts[k]-pts[k+(-1 if s>0 else 1)]).normalized()*(r((k and 1)) if callable(r) else r)*.18); po.append(vs[-1]); fs+=[((k*N+i),c,(k*N+(i+1)%N)) if s<0 else ((k*N+(i+1)%N),c,(k*N+i)) for i in range(N)]
    return norm_(mesh(nm,vs,fs,ms,posto=po))
def tornio(nm,prof,ms,N=40,onda=None):
    vs=[]; fs=[]; K=len(prof)
    for k,(r,z) in enumerate(prof):
        for i in range(N): w=TAU*i/N; q=r*(1+(onda(w,z) if onda else 0)); vs.append(V((math.cos(w)*q,math.sin(w)*q,z)))
    fs=[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(K-1) for i in range(N)]; return norm_(mesh(nm,vs,fs,ms))
def pezzo(nm,size,ms,bev=.004,at=(0,0,0),rot=None,seme=0,seg=2,storto=0,tagli=0):
    """asse o blocco con gli spigoli smussati; la venatura corre lungo Y dell'oggetto"""
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=size,verts=bm.verts)
    if tagli: bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if abs((e.verts[0].co-e.verts[1].co).normalized()[max(range(3),key=lambda i:size[i])])>.9],cuts=tagli,use_grid_fill=True)
    bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.5],offset=min(bev,min(size)*.45),segments=seg,affect='EDGES',profile=.6)
    ml=max(range(3),key=lambda i:size[i]); po=[]
    for v in bm.verts:
        c=v.co.copy(); q=[c[(ml+1)%3],c[ml],c[(ml+2)%3]]; po.append(V((q[0]+seme*1.37,q[1]+seme*.71,q[2]+seme*2.13)))
        if storto: v.co+=noise.noise_vector(c*6+V((seme*3.1,0,0)))*storto
    M=Matrix.Translation(V(at))@(rot.to_matrix().to_4x4() if rot else Matrix.Identity(4)); vs=[M@v.co for v in bm.verts]; bm.verts.index_update(); fs=[tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return norm_(mesh(nm,vs,fs,ms,posto=po))
def lama(nm,cont,sp,ms,at=None):
    """piastra da un contorno nel piano YZ; sp(y,z) mezzo spessore nel punto: sul filo va a zero"""
    bm=bmesh.new(); vv=[bm.verts.new((0,y,z)) for y,z in cont]; f=bm.faces.new(vv); bmesh.ops.triangulate(bm,faces=[f]); 
    for _ in range(3): bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>.012],cuts=1,use_grid_fill=False); bmesh.ops.triangulate(bm,faces=bm.faces[:])
    bmesh.ops.beautify_fill(bm,faces=bm.faces[:],edges=bm.edges[:]); bm.verts.index_update(); A=[v.co.copy() for v in bm.verts]; F=[tuple(v.index for v in f.verts) for f in bm.faces]; bd=[tuple(v.index for v in e.verts) for e in bm.edges if e.is_boundary]; bm.free(); n=len(A)
    vs=[V((sp(p.y,p.z),p.y,p.z)) for p in A]+[V((-sp(p.y,p.z),p.y,p.z)) for p in A]; fs=F+[tuple(i+n for i in f[::-1]) for f in F]+[(a,b,b+n,a+n) for a,b in bd]; return norm_(mesh(nm,vs,fs,ms))
def lama2(nm,righe,mezzo,filo_=.18,M=10):
    """lama a strisce, dal filo (q=0) al dorso (q=1): righe = [(punto sul filo, punto sul dorso)], mezzo(q,t) mezzo spessore. Il filo lucido finisce con una linea pulita"""
    qs=[0,filo_*.5,filo_]+[filo_+(1-filo_)*(j+1)/(M-2) for j in range(M-2)]; K=len(righe); vs=[]; C=len(qs)
    for s in (1,-1):
        for k,(a,b) in enumerate(righe):
            for q in qs: vs.append(V((s*max(.00025,mezzo(q,k/(K-1))),a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q)))
    n=K*C; fs=[];mi=[]
    for o in (0,n):
        for k in range(K-1):
            for j in range(C-1): fs.append((o+k*C+j,o+(k+1)*C+j,o+(k+1)*C+j+1,o+k*C+j+1)); mi.append(1 if j<2 else 0)
    giro=[k*C for k in range(K)]+[(K-1)*C+j for j in range(1,C)]+[k*C+C-1 for k in range(K-2,-1,-1)]+[j for j in range(C-2,0,-1)]
    for a,b in zip(giro,giro[1:]+giro[:1]): fs.append((a,b,b+n,a+n)); mi.append(0)
    o=norm_(mesh(nm,vs,fs,[ferro(),filo()],mi)); o.data.set_sharp_from_angle(angle=math.radians(35)); return o
def unisci(nm,obs,mat_=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=nm; o.data.name=nm
    if mat_: o.data.transform(mat_)
    return o
def lin(a,b,n): return [a+(b-a)*i/(n-1) for i in range(n)]
SM=lambda a,b,x:(lambda q:q*q*(3-2*q))(min(1,max(0,(x-a)/(b-a))))
def manico(nm,L,r=.0165,ms=None,ovale=.82,curva=lambda t:0,fondo=1.18,N=20,K=26):
    """manico di legno appena irregolare, con il fondo più grosso"""
    pts=[V((0,curva(t),L*t)) for t in lin(0,1,K)]; f=lambda t:r*(1+(fondo-1)*(1-SM(0,.08,t))+.03*math.sin(t*17)); return tubo(nm,pts,f,ms or legno(),N=N,hint=V((0,1,0)),flat=lambda t:ovale)
def poi(d,n=5):
    "polilinea lisciata (Catmull-Rom)"
    d=[V(p) for p in d]; o=[]
    for i in range(len(d)-1):
        a,b,c,e=d[max(0,i-1)],d[i],d[i+1],d[min(len(d)-1,i+2)]
        for k in range(n): t=k/n; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-e)*t*t+(3*b-a-3*c+e)*t**3))
    return o+[d[-1]]
# ---------------------------------------------------------------- attrezzi
def piccone():
    h=manico('m',.90,.017,fondo=1.2); P=poi([(0,.27,.80),(0,.18,.845),(0,.08,.872),(0,0,.88),(0,-.08,.872),(0,-.18,.845),(0,-.27,.80)],6)
    t=tubo('t',P,lambda t:.0205-.0165*abs(2*t-1)**1.6,ferro(),N=14,hint=V((0,0,1)),flat=lambda t:1.05-.1*abs(2*t-1))
    for v in t.data.vertices: # da una parte la punta, dall'altra un taglio largo
        k=SM(.12,.27,v.co.y); v.co.x*=1+1.9*k
    o=tubo('o',[(0,0,.835),(0,0,.86),(0,0,.90),(0,0,.922)],lambda t:.031-.006*abs(2*t-1),ferro(),N=18); return unisci('Piccone',[h,t,o])
def ascia():
    h=manico('m',.76,.0165,curva=lambda t:-.018*math.sin(t*math.pi*1.4)*t,fondo=1.25)
    ri=[]
    for k in range(17): # dall'alto in basso: il filo appena curvo, sopra e sotto si allarga
        u=k/16; zf=.797-.167*u; ri.append(((-.172+.014*(2*u-1)**2,zf),(.034,.742-.070*u)))
    ri=[(a_,(b_[0],b_[1])) for a_,b_ in ri]; b=lama2('l',ri,lambda q,s:.0004+.0115*SM(0,.95,q)**1.2,.16)
    for v in b.data.vertices: # fianchi incavati verso l'occhio
        q=SM(-.16,-.03,v.co.y); m=.707; v.co.z=m+(v.co.z-m)*(1-.16*math.sin(q*math.pi))
    q=tubo('q',[(0,0,.668),(0,0,.69),(0,0,.725),(0,0,.752)],lambda t:.0265-.003*abs(2*t-1),ferro(),N=18); return unisci('Ascia',[h,b,q])
def martello():
    h=manico('m',.40,.0145,fondo=1.15); a=pezzo('t',(.042,.115,.042),ferro(),.007,(0,-.004,.375),seg=3); return unisci('Martello',[h,a])
def tenaglie(ap=.012):
    "le ganasce guardano verso +Z; i manici, stretti nel pugno, scendono dall'origine"
    obs=[]
    for s in (1,-1):
        P=poi([(s*.016,0,-.10),(s*.0155,0,.0),(s*.014,0,.12),(s*.010,0,.26),(0,s*.004,.33),(-s*.016,0,.365),(-s*.016,0,.40),(-s*ap*.6,0,.455)],6); obs.append(tubo('t',P,lambda t:.0062+.0045*math.exp(-((t-.77)/.05)**2)+.002*SM(.8,.95,t),ferro(),N=12))
    obs.append(tubo('p',[(0,-.013,.33),(0,.013,.33)],.008,ferro(),N=12)); return unisci('Tenaglie',obs)
def ferro_caldo():
    a=pezzo('f',(.022,.24,.012),ferro(),.003,(0,-.02,0),tagli=12); a.data.materials.append(rovente())
    for p in a.data.polygons: p.material_index=1 if p.center.y<.02 else 0
    a.name='Ferro rovente'; return a
def incudine():
    "origine a terra, al centro del ceppo; il corno verso +X, la faccia a z .74"
    N=44; c=tornio('c',[(0.001,0),(.235,.0),(.24,.02),(.232,.2),(.225,.40),(.228,.455),(.215,.475),(.001,.478)],legno_s(),N=N,onda=lambda w,z:.03*math.sin(w*5+1)+.014*math.sin(w*13+z*3)); obs=[c]
    for z in (.08,.40): obs.append(tornio('r',[(.236,z-.018),(.246,z-.018),(.246,z+.018),(.236,z+.018)],ferro(),N=N,onda=lambda w,z:.03*math.sin(w*5+1)))
    sez=[(-.15,.052,.0),(.15,.052,.0)]
    b=pezzo('b',(.27,.20,.05),ferro(),.008,(0,0,.503),seg=3); w=pezzo('w',(.13,.10,.13),ferro(),.02,(0,0,.585),seg=4); f=pezzo('f',(.34,.105,.10),ferro(),.006,(-.03,0,.69),seg=3)
    k=tubo('k',poi([(.12,0,.69),(.20,0,.695),(.28,0,.705),(.345,0,.722),(.372,0,.73)],6),lambda t:.052*(1-t)**.62+.004,ferro(),N=22,hint=V((0,1,0)),flat=lambda t:.95); return unisci('Incudine',obs+[b,w,f,k])
def falce():
    """falce fienaia: asta curva di 1.5 m con due manopole. Origine a metà fra le mani, lama verso il basso davanti: la montatura si dà a chi la muove"""
    P=poi([(0,.215,1.155),(0,.18,1.10),(0,.02,.84),(0,-.17,.54),(0,-.33,.27),(0,-.43,.07)],7); a=tubo('a',P,lambda t:.0175-.002*t,legno(),N=18); obs=[a]
    for (y,z),s in (((.185,1.095),-1),((-.035,.755),1)):
        obs.append(tubo('n',[(0,y,z),(s*.05,y-.02,z+.045),(s*.095,y-.03,z+.09),(s*.135,y-.035,z+.125)],lambda t:.0145+.002*t,legno(),N=14))
    c=[]; L=.84
    for i in range(33):
        t=i/32; c.append((t,0))
    vs=[];fs=[];M=8
    for i in range(41):
        t=i/40; x=-L*t; y=-.43-.165*math.sin(t*2.0)*1.0+.20*t*t; w=.062*(1-t**3)**.6+.002; dy=1
        for j in range(M+1): q=j/M; vs.append(V((x,y-w*(1-q),.028+.010*q**2+.004*(1 if j==M else 0)+.02*t)))
    fs=[(i*(M+1)+j,(i+1)*(M+1)+j,(i+1)*(M+1)+j+1,i*(M+1)+j+1) for i in range(40) for j in range(M)]
    b=mesh('l',vs,fs,[ferro(),filo()],[1 if j<3 else 0 for i in range(40) for j in range(M)]); s=b.modifiers.new('s','SOLIDIFY'); s.thickness=.003; bpy.context.view_layer.objects.active=b; bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); obs.append(b)
    for q_ in (): pass
    obs.append(tubo('g',[(0,-.40,.13),(0,-.425,.08),(-.02,-.44,.045),(-.06,-.45,.036)],lambda t:.011+.003*t,ferro(),N=12)); return norm_(unisci('Falce',obs,Matrix.Scale(-1,4,(1,0,0))))
def scopa(seme=3):
    r=random.Random(seme); h=manico('m',1.28,.0135,fondo=1.05); obs=[h]; vs=[];fs=[]
    for i in range(420):
        w=r.uniform(0,TAU); q=math.sqrt(r.random()); L=r.uniform(.40,.52); a=V((math.cos(w)*.026*q,math.sin(w)*.026*q,.17)); b=V((math.cos(w)*(.085*q+.01),math.sin(w)*(.085*q+.01),.17-L)); m=a.lerp(b,.5)+V((r.uniform(-1,1),r.uniform(-1,1),0))*.012; u=(b-a).orthogonal().normalized(); k=(b-a).cross(u).normalized(); n=len(vs)
        for p,R in ((a,.0017),(m,.0014),(b,.0006)): vs+=[p+u*R,p-u*R*.5+k*R*.87,p-u*R*.5-k*R*.87]
        fs+=[(n+j*3+x,n+j*3+(x+1)%3,n+(j+1)*3+(x+1)%3,n+(j+1)*3+x) for j in range(2) for x in range(3)]
    obs.append(mesh('f',vs,fs,mat('Rametti di betulla',(0x6b4a30,0x7d5a3a,0x453020),(1,1,1),30,.85)))
    obs.append(tubo('c',[(0,0,.19),(0,0,.12),(0,0,.02),(0,0,-.12),(0,0,-.33)],lambda t:.024+.045*t,mat('Rametti di betulla',(0,0,0)),N=16))
    for z in (.135,.10,.045): obs.append(tornio('l',[(.0+.030+(.15-z)*.09,z-.006),(.036+(.15-z)*.09,z),(.030+(.15-z)*.09,z+.006)],corda(),N=20))
    return unisci('Scopa',obs,Matrix.Translation((0,0,.35)))
def mestolo():
    "manico di ferro e coppa piena di metallo fuso: la coppa sta in cima, verso +Z, con la bocca verso -Y"
    h=tubo('m',[(0,0,z) for z in lin(0,1.05,14)],lambda t:.0115,ferro(),N=14); g=manico('g',.52,.0165,fondo=1.1)
    c=tornio('c',[(.001,-.085),(.045,-.08),(.075,-.055),(.09,-.015),(.094,.03),(.089,.03),(.085,-.012),(.07,-.05),(.001,-.074)],ferro(),N=30); f=tornio('f',[(.001,.012),(.087,.012)],rovente(),N=30)
    x=unisci('c',[c,f],Matrix.Translation((0,0,1.13))@Matrix.Rotation(math.pi/2,4,'X')); o=unisci('Mestolo',[h,g,x])
    for v in o.data.vertices: # il fondo non sporge dietro la mano: toccherebbe il grembiule
        if v.co.z<.10: v.co.z=.046+max(0,v.co.z)*.54
    return o
def canna_pesca():
    h=tubo('m',[(0,-.05*(t**2.4),3.0*t) for t in lin(0,1,30)],lambda t:.0135*(1-t)+.0028,mat('Canna di bambù',(0xb8975a,0xa38348,0x7a5c30),(5,5,1),50,.45),N=14,flat=lambda t:1)
    for v in h.data.vertices: 
        k=math.exp(-(((v.co.z*5.2)%1-.5)/.05)**2); v.co.x*=1+.10*k
    return unisci('Canna da pesca',[h])
def lenza(L=2.51):
    "crine intrecciato che pende a piombo dalla punta della canna, con un galleggiante di sughero; l'origine è la punta"
    f=tubo('l',[(0,0,-L*i/12) for i in range(13)],lambda t:.0019,mat('Crine',(0xd8d0bc,0xc4baa2,0xe6e0d0),(1,1,.2),80,.7),N=6)
    g=tornio('g',[(.001,-L+.115),(.011,-L+.105),(.021,-L+.07),(.018,-L+.035),(.006,-L+.012),(.001,-L+.008)],mat('Sughero',(0xb08a58,0x94703f,0xc6a270),(1,1,1),90,.9),N=16); return unisci('Lenza',[f,g])
def roncola():
    "la lama corta e larga con cui si taglia la canna: 33 cm, uncino sul dorso"
    h=manico('m',.15,.0155,fondo=1.25,K=12)
    F_=poi([(0,-.013,.14),(0,-.038,.20),(0,-.064,.30),(0,-.074,.40),(0,-.060,.462),(0,-.030,.486)],8); D_=poi([(0,.013,.14),(0,.022,.20),(0,.026,.30),(0,.028,.38),(0,.056,.428),(0,.040,.474)],8); b=lama2('l',[((f.y,f.z),(d.y,d.z)) for f,d in zip(F_,D_)],lambda q,s:.0002+.0024*SM(0,.55,q),.20)
    q=tornio('q',[(.0175,.135),(.019,.14),(.019,.158),(.013,.164)],ferro(),N=16); return unisci('Roncola',[h,b,q])
def sega(L=1.55):
    "sega da tronchi per due: la lama nel piano YZ, i denti in basso, un manico ritto a ogni capo. Origine al centro del filo"
    n=62; c=[]
    for i in range(n): y=-L/2+L*i/n; z=.02*(2*y/L)**2; c+=[(y,z),(y+L/n*.5,z-.016)]
    top=[(L/2-L*i/24,.105+.035*(1-(2*(i/24)-1)**2)) for i in range(25)]; b=lama('l',c+[(L/2,.02)]+top,lambda y,z:.0009,[ferro(),filo()])
    for p in b.data.polygons: p.material_index=1 if p.center.z<.018 else 0; p.use_smooth=False
    obs=[b]
    for s in (1,-1): obs.append(tubo('m',[(0,s*(L/2-.012),z) for z in (.0,.06,.14,.22,.30,.335)],lambda t:.0165+.002*math.sin(t*9),legno(),N=16))
    return unisci('Sega',obs)
def secchio(acqua=True):
    "secchio di doghe, 28 cm: l'origine è in cima al manico di corda, dove lo prende il gancio"
    N=48; o_=[]; pr=[(.001,0),(.108,.0),(.110,.004),(.135,.262),(.1355,.27),(.125,.27),(.1235,.262),(.103,.03),(.001,.03)]
    o_.append(tornio('d',pr,asse(),N=N,onda=lambda w,z:.010*(abs(math.sin(w*8))**.35-1)))
    for z,r in ((.05,.1155),(.20,.1275)): o_.append(tornio('c',[(r,z-.011),(r+.003,z-.011),(r+.0045,z+.011),(r,z+.011)],ferro(),N=N))
    for s in (1,-1): o_.append(pezzo('o',(.012,.05,.075),asse(),.006,(s*.131,0,.292)))
    o_.append(tubo('k',poi([(-.142,0,.306),(-.13,0,.36),(-.06,0,.47),(0,0,.52),(.06,0,.47),(.13,0,.36),(.142,0,.306)],6),.0062,corda(),N=10))
    if acqua: m=mat('Acqua',(0x3a6470,0x47747e,0x2a4e58),(1,1,1),12,.05,bump=.1,spec=.8); o_.append(tornio('a',[(.001,.232),(.121,.232)],m,N=N))
    return unisci('Secchio',o_,Matrix.Translation((0,0,-.526)))
def giogo():
    "il bastone sagomato per le spalle: lungo X, incavato al collo, con due ganci di corda. Origine sotto l'incavo, dove posa"
    P=[(x,.055*math.exp(-(x/.10)**2)*1.0,.028-.010*(x/.47)**2+.0*x) for x in lin(-.47,.47,41)]; a=tubo('a',P,lambda t:.034-.013*abs(2*t-1)**1.4,legno(),N=20,hint=V((0,1,0)),flat=lambda t:.62+.2*abs(2*t-1)); obs=[a]
    for s in (1,-1): obs.append(tubo('c',[(s*.445,0,.045),(s*.445,.024,.02),(s*.445,0,-.008),(s*.445,-.024,.02),(s*.445,0,.045)],.0058,corda(),N=10)); obs.append(tubo('c',[(s*.445,0,z) for z in lin(-.005,-.48,14)],.0055,corda(),N=10)); obs.append(tubo('g',poi([(s*.445,0,-.47),(s*.445,.014,-.495),(s*.445,.012,-.52),(s*.445,-.004,-.526),(s*.445,-.012,-.512)],5),.0042,ferro(),N=8))
    return unisci('Giogo',obs)
def carriola():
    """carriola di legno del Settecento. Origine a terra tra le mani; le stanghe vanno verso -Y; le impugnature a z .60 quando è alzata"""
    obs=[]; w=.255; H=.60; yr=-1.30; R=.215
    for s in (1,-1):
        P=poi([(s*(w+.015),.07,H),(s*(w+.015),-.12,H-.012),(s*w,-.45,.50),(s*(w-.06),-.9,.36),(s*.075,yr-.02,R)],6); obs.append(tubo('s',P,lambda t:.0165+.007*SM(.1,.25,t),legno(),N=16))
        obs.append(pezzo('g',(.035,.045,.40),legno_s(),.005,(s*(w+.0),-.42,.30),seme=s+2))
    for i in (): obs.append(pezzo('f',(.40-.03*i,.115,.018),asse(),.004,(0,-.46-.12*i,.522-.047*i),seme=i,rot=None))
    q=math.radians(-21); 
    from mathutils import Euler
    pu=lambda u,x,h:V((x,-.40-.66*u-.33*h,.532-.232*u+.94*h)) # il cassone segue le stanghe: u da dietro a davanti, h in su
    def tavola(nm,q,sp,seme): # quattro angoli e uno spessore
        n_=(q[1]-q[0]).cross(q[3]-q[0]).normalized()*sp; K=6; vs=[q[0].lerp(q[1],i/K).lerp(q[3].lerp(q[2],i/K),j)+n_*z for z in (0,1) for j in (0,1) for i in range(K+1)]; a,b_,c_,d=0,K+1,2*(K+1),3*(K+1); fs=[f for i in range(K) for f in ((a+i,a+i+1,b_+i+1,b_+i),(c_+i,d+i,d+i+1,c_+i+1),(a+i,c_+i,c_+i+1,a+i+1),(b_+i,b_+i+1,d+i+1,d+i))]+[(a,b_,d,c_),(a+K,c_+K,d+K,b_+K)]; o=norm_(mesh(nm,vs,fs,asse(),smooth=False)); m_=o.modifiers.new('b','BEVEL'); m_.width=.003; m_.segments=2; return o
    lx=lambda u,h:(.205-.05*u)+.30*h
    for i in range(5): obs.append(tavola('f',[pu(i/5+.004,-lx(i/5,0),0),pu(i/5+.004,lx(i/5,0),0),pu(i/5+.196,lx(i/5+.2,0),0),pu(i/5+.196,-lx(i/5+.2,0),0)],.016,i))
    for s in (1,-1):
        for h0,h1 in ((-.012,.092),(.096,.20)): obs.append(tavola('l',[pu(-.02,s*lx(0,h0),h0),pu(1.0,s*lx(1,h0),h0),pu(1.0,s*lx(1,h1),h1),pu(-.02,s*lx(0,h1),h1)],.016*s,0))
    for h0,h1 in ((-.012,.092),(.096,.215)): obs.append(tavola('t',[pu(.985,-lx(1,h0)+.002,h0),pu(.985,lx(1,h0)-.002,h0),pu(.985,lx(1,h1)-.002,h1),pu(.985,-lx(1,h1)+.002,h1)],.016,0))
    for s in (): obs.append(pezzo('l',(.018,.66,.20),asse(),.005,(s*.215,-.70,.555),Euler((math.radians(21),math.radians(s*-14),math.radians(s*3))),seme=s+5,tagli=6))
    r=tornio('r',[(R-.05,-.02),(R-.004,-.022),(R,-.018),(R,.018),(R-.004,.022),(R-.05,.02),(R-.05,-.02)],legno_s(),N=48); c=tornio('c',[(R,-.02),(R+.005,-.018),(R+.005,.018),(R,.02)],ferro(),N=48); h=tornio('h',[(.001,-.06),(.032,-.06),(.04,-.03),(.04,.03),(.032,.06),(.001,.06)],legno_s(),N=20); raggi=[]
    for k in range(8): a=TAU*k/8; raggi.append(tubo('x',[(math.cos(a)*.03,math.sin(a)*.03,0),(math.cos(a)*(R-.04),math.sin(a)*(R-.04),0)],.0125,legno(),N=10))
    ruota=unisci('Ruota',[r,c,h]+raggi,Matrix.Rotation(math.pi/2,4,'Y')); perno=tubo('p',[(-.10,yr,R+.005),(.10,yr,R+.005)],.011,ferro(),N=12); b=unisci('Carriola',obs+[perno]); return b,ruota,V((0,yr,R+.005))
def tronco(L=1.5,R=.15,seme=1,nm='Tronco'):
    "tronco con la corteccia, lungo X, centro nell'origine"
    N=60; K=40; vs=[];fs=[];mi=[]
    c_=mat('Corteccia',(0x5a4634,0x6b5540,0x33261b),(.6,3,3),26,.95,bump=1,dist=.006); t_=mat('Legno tagliato',(0xc79a62,0xb58650,0x8c6236),(1,1,1),40,.8)
    for k in range(K+1):
        x=-L/2+L*k/K
        for i in range(N): a=TAU*i/N; r=R*(1+.05*noise.noise(V((x*2,math.cos(a),math.sin(a)+seme)))+.025*abs(noise.noise(V((x*5+seme,math.cos(a)*7,math.sin(a)*7))))); vs.append(V((x,math.cos(a)*r,math.sin(a)*r)))
    for k in range(K):
        for i in range(N): fs.append((k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i)); mi.append(0)
    for k in (0,K):
        n=len(vs); vs+=[V((-L/2+L*k/K,vs[k*N+i].y*.9,vs[k*N+i].z*.9)) for i in range(N)]; c=len(vs); vs.append(V((-L/2+L*k/K,0,0)))
        for i in range(N): fs+=[(k*N+i,k*N+(i+1)%N,n+(i+1)%N,n+i),(n+i,n+(i+1)%N,c)]; mi+=[0,1]
    return norm_(mesh(nm,vs,fs,[c_,t_],mi))
def cavalletto(R=.15):
    "due croci di pali che reggono il tronco: appoggio a z .60"
    obs=[]
    for x in (-.42,.42):
        for s in (1,-1): obs.append(tubo('g',[(x+.035*s,s*.30,0),(x+.035*s,s*.0,.52),(x+.035*s,-s*.17,.81)],.032,legno_s(),N=14))
    obs.append(tubo('g',[(-.5,.0,.42),(.5,0,.42)],.026,legno_s(),N=14)); return unisci('Cavalletto',obs)
def roccia(R=.30,seme=2,nm='Roccia',schiaccia=.62,cols=(0x8a847a,0x77716a,0x565049)):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=5,radius=1); rr=random.Random(seme); piani=[(V((rr.gauss(0,1),rr.gauss(0,1),rr.gauss(.2,1))).normalized(),rr.uniform(.62,.92)) for _ in range(16)]
    for v in bm.verts:
        p=v.co.copy()
        for n_,d in piani:
            q=p.dot(n_)-d
            if q>0: p-=n_*q
        p+=v.co*(noise.noise(v.co*3+V((seme,0,0)))*.05+noise.noise(v.co*11)*.018); v.co=V((p.x*R,p.y*R*.85,p.z*R*schiaccia))
    vs=[v.co.copy() for v in bm.verts]; bm.verts.index_update(); fs=[tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return mesh(nm,vs,fs,mat(f'Pietra {cols[0]:x}',(cols[0],cols[1],cols[1]),(1,1,1),30,.92,bump=.7,dist=.004),smooth=False)
def sacco(seme=1,nm='Sacco'):
    "sacco di iuta pieno, 62 cm, sdraiato lungo Y e piegato a sella sulla spalla: origine sotto, dove posa"
    N,K=56,44; vs=[];fs=[]
    for k in range(K+1):
        t=k/K; y=(t-.5)*.66; e=(1-abs(2*t-1)**3.2)**.5; rx=.165*e+.02; rz=.098*e+.006; zc=.098-.55*y*y
        if t<.22: rx=.165*max(e,.80)+.02; rz=.098*e+.004 # cucitura del fondo, con i due angoli
        if t>.93: rx=.03+.05*(t-.93)/.07; rz=.028+.02*(t-.93)/.07
        for i in range(N): a=TAU*i/N; g=1+.03*noise.noise(V((math.cos(a)*2,y*9,math.sin(a)*2+seme)))+(.035*math.sin(a*9+seme)*SM(.62,.92,t)+.03*math.sin(a*5+seme*2)*SM(.30,.05,t)+.018*math.sin(y*38+3*math.cos(a+seme))*(1-abs(2*t-1))); vs.append(V((math.copysign(abs(math.cos(a))**.85,math.cos(a))*rx*g,y,zc+math.copysign(abs(math.sin(a))**.8,math.sin(a))*rz*g)))
    fs=[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(K) for i in range(N)]+[tuple(range(N))[::-1],tuple(K*N+i for i in range(N))]
    b=mesh('s',vs,fs,mat('Iuta',(0xa98d62,0x9a7e54,0x6e5836),(1,1,1),420,.95,bump=.9)); c=tubo('c',[(.036*math.cos(a),.283,.054+.034*math.sin(a)) for a in lin(0,TAU,20)],.0055,corda(),N=8,cap=False); return unisci(nm,[norm_(b),c])
def cassa(nm='Cassa',L=.52,W=.36,H=.32):
    "cassa di assi con i listelli; lunga in X, origine al centro del fondo"
    obs=[]; n=3; r=random.Random(5)
    for i in range(n):
        z=H*(i+.5)/n; h=H/n-.004
        for s in (1,-1): obs.append(pezzo('a',(L,.016,h),asse(),.003,(0,s*(W/2-.008),z),seme=r.random()*9)); obs.append(pezzo('a',(.016,W-.034,h),asse(),.003,(s*(L/2-.008),0,z),seme=r.random()*9))
    for i in range(4): w=W/4; obs.append(pezzo('a',(L,w-.004,.014),asse(),.003,(0,-W/2+w*(i+.5),.007),seme=i)); obs.append(pezzo('a',(L+.006,w-.004,.016),asse(),.003,(0,-W/2+w*(i+.5),H+.008),seme=i+7))
    for sx in (1,-1):
        for s in (1,-1): obs.append(pezzo('l',(.045,.014,H),legno_s(),.003,(sx*(L/2-.03),s*(W/2+.006),H/2),seme=sx+s))
        for s in (1,-1):
            for z in (.05,H/2,H-.05): obs.append(tornio('c',[(.001,.0),(.005,-.001),(.0055,-.003),(.001,-.0035)],ferro(),N=8)); obs[-1].data.transform(Matrix.Translation((sx*(L/2-.03),s*(W/2+.0128),z))@Matrix.Rotation(-s*math.pi/2,4,'X')@Matrix.Rotation(math.pi,4,'X'))
    return unisci(nm,obs)
def lanterna(nm='Lanterna',alta=1.):
    "lanterna di latta e vetro con la candela, 26 cm: origine in cima all'anello, dove la tiene la mano"
    fe=ferro(); obs=[tornio('b',[(.001,0),(.062,0),(.066,.006),(.066,.018),(.05,.022),(.001,.022)],fe,N=32),tornio('t',[(.066,.165),(.07,.168),(.068,.176),(.03,.215),(.018,.22),(.018,.232),(.001,.236)],fe,N=32),tornio('c',[(.001,.022),(.012,.022),(.012,.075),(.006,.079),(.001,.08)],mat('Cera',(0xe8dcb8,0xdccfa6,0xc4b080),rough=.5),N=16)]
    fi=tornio('f',[(.001,.078),(.006,.088),(.0065,.097),(.003,.112),(.0005,.122)],_fiamma(),N=12); obs.append(fi)
    ve=tornio('v',[(.056,.022),(.057,.05),(.057,.14),(.056,.166)],_vetro(),N=32); obs.append(ve)
    for i in range(6): a=TAU*i/6; obs.append(tubo('x',[(math.cos(a)*.061,math.sin(a)*.061,.018),(math.cos(a)*.061,math.sin(a)*.061,.168)],.0026,fe,N=8))
    for z in (.07,.12): obs.append(tornio('y',[(.0595,z-.0015),(.0625,z),(.0595,z+.0015)],fe,N=32))
    obs.append(tubo('a',[(0,.026*math.cos(a),.256+.026*math.sin(a)) for a in lin(-math.pi/2,1.5*math.pi,24)],.003,fe,N=8,cap=False)); return unisci(nm,obs,Matrix.Translation((0,0,-.281)))
def _fiamma():
    m=mat('Fiamma',(0xffe0a0,0xffc050,0xff9a30)); b=m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.55,.15,1); b.inputs['Emission Strength'].default_value=30; return m
def _vetro():
    m=mat('Vetro',(0xe8d8a8,0xf0e0b0,0xd0c090),rough=.1,bump=.05); b=m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value=.9; b.inputs['Emission Color'].default_value=(1,.6,.2,1); b.inputs['Emission Strength'].default_value=.6; return m
def canne(n=26,seme=4,L=1.7,nm='Fascio di canna'):
    "canna da zucchero tagliata, legata in due punti: lungo Y, origine sotto"
    r=random.Random(seme); obs=[]; m=[mat(f'Canna da zucchero {i}',c,(3,.6,3),40,.5) for i,c in enumerate(((0x9aa04a,0x86903e,0x5f6a2c),(0xa8924a,0x96803c,0x6e5a2a)))]
    for i in range(n):
        a=i*2.399; q=.10*math.sqrt((i+.5)/n); l=L*r.uniform(.85,1); s=r.uniform(-.06,.06); P=[(math.cos(a)*q,-l/2+s+l*t,.105+math.sin(a)*q) for t in lin(0,1,40)]; obs.append(tubo('c',P,lambda t,f=r.random():.0132+.0022*math.exp(-(((t*l*8+f)%1-.5)/.07)**2),m[i%2],N=9))
    for y in (-.35,.35): obs.append(tubo('l',[(.118*math.cos(a),y,.105+.118*math.sin(a)) for a in lin(0,TAU,28)],.0065,corda(),N=8,cap=False))
    return unisci(nm,obs)
TUTTI={f.__name__:f for f in (piccone,ascia,martello,tenaglie,ferro_caldo,incudine,falce,scopa,mestolo,canna_pesca,roncola,sega,secchio,giogo,tronco,cavalletto,roccia,sacco,cassa,lanterna,canne)}

rame=lambda:mat('Rame battuto',(0x9a5a36,0xa86840,0x86502f),(1,1,1),45,.36,bump=.3,dist=.0012,spec=.6)
Z=V((0,0,1))
def annaffiatoio():
    "annaffiatoio di rame, 5 litri: origine al centro del manico in alto, dove lo stringe la mano; il becco va verso -Y"
    r=rame(); c=tornio('c',[(.001,0),(.088,0),(.092,.006),(.098,.05),(.094,.13),(.080,.165),(.072,.175),(.074,.182),(.068,.182),(.066,.172),(.001,.165)],r,N=36)
    b=tubo('b',poi([(0,-.075,.04),(0,-.14,.075),(0,-.22,.145),(0,-.285,.205)],7),lambda t:.017-.006*t,r,N=14); ro=tornio('r',[(.001,-.014),(.010,-.012),(.036,.018),(.038,.022),(.001,.028)],r,N=24)
    for v in ro.data.vertices: pass
    ro.data.transform(Matrix.Translation((0,-.292,.212))@Matrix.Rotation(math.radians(58),4,'X')); h=tubo('h',poi([(0,-.070,.165),(0,-.066,.235),(0,-.02,.272),(0,.05,.262),(0,.105,.20),(0,.100,.10)],8),lambda t:.0085,r,N=12); return unisci('Annaffiatoio',[c,b,ro,h],Matrix.Translation((0,-.005,-.271)))
def acqua_becco():
    "gli zampilli dalla rosa: si allungano verso il basso"
    m=mat('Acqua che cade',(0xc8dce0,0xb4ccd2,0xd8e8ea),rough=.1,bump=.1); obs=[]
    for i in range(12):
        a=TAU*i/12; q=.012+.018*(i%2); x0=V((math.cos(a)*q,0,math.sin(a)*q*.6)); obs.append(tubo('z',[x0*(1+1.6*t)+V((0,-.30*t+.02*t*t,-.72*t*t-.06*t)) for t in lin(0,1,9)],lambda t:.0016-.0006*t,m,N=5))
    return unisci('Acqua',obs)
def cesto(R=.19,H=.17,nm='Cesto',pieno=1):
    "cesto basso di vimini, con dentro il cotone raccolto"
    vi=mat('Vimini del cesto',(0xb08a50,0x9c763e,0x6a4c26),(1,1,1),160,.8,bump=.5); obs=[]; A=44; pr=lambda t:R*(.74+.26*math.sin(t*math.pi/2)**.8)
    if LEG: # nove giri grossi, a onde sfalsate, su un fondo scuro
        obs.append(tornio('i',[(pr(t)-.004,H*t) for t in lin(0,1,5)],mat('Vimini in ombra',(0x7c5c30,0x6e5028,0x4a3418)),N=22))
        for k in range(9): t=k/8; obs.append(tubo('v',[(math.cos(TAU*i/44)*(pr(t)+.004*(-1)**(i+k)),math.sin(TAU*i/44)*(pr(t)+.004*(-1)**(i+k)),.011+(H-.022)*t) for i in range(45)],.0105,vi,N=4,cap=False))
    for k in range(0 if LEG else 17):
        t=k/16; obs.append(tubo('v',[(math.cos(TAU*i/132)*(pr(t)+.0045*math.sin(TAU*i/132*22+math.pi*k)),math.sin(TAU*i/132)*(pr(t)+.0045*math.sin(TAU*i/132*22+math.pi*k)),.006+(H-.012)*t) for i in range(133)],.0056,vi,N=6,cap=False))
    for i in range(0 if LEG else A): a=TAU*i/A; obs.append(tubo('s',[(math.cos(a)*pr(t),math.sin(a)*pr(t),.004+(H-.006)*t) for t in lin(0,1,8)],.0034,vi,N=5))
    obs.append(tubo('o',[(math.cos(TAU*i/90)*(pr(1)),math.sin(TAU*i/90)*pr(1),H+.004*math.sin(TAU*i/90*24)) for i in range(91)],.0105,vi,N=8,cap=False)); obs.append(tornio('f',[(.001,.004),(R*.74,.006)],vi,N=30))
    if pieno:
        import random; r=random.Random(3); co=mat('Cotone in fiocco',(0xf0ece0,0xe6e0d0,0xcfc6b2),(1,1,1),60,1.,bump=.8,dist=.004); obs.append(tornio('p',[(.001,H*.72),(R*.95,H*.62)],co,N=30))
        for i in range(46):
            a=i*2.4; q=(i/46)**.5*(R-.03); rr=r.uniform(.026,.036); z=H*.80+.045*(1-(q/R)**2); ce=V((math.cos(a)*q,math.sin(a)*q,z)); vs=[];K,M=(4,7) if LEG else (8,12)
            for k in range(K+1):
                for j in range(M): e,b_=math.pi*k/K,TAU*j/M; d=V((math.sin(e)*math.cos(b_),math.sin(e)*math.sin(b_),math.cos(e))); vs.append(ce+d*rr*(1+.38*noise.noise(d*1.7+V((i*3.1,0,0)))+.12*noise.noise(d*5+V((0,i*2.,0)))))
            obs.append(mesh('c',vs,[(k*M+j,(k+1)*M+j,(k+1)*M+(j+1)%M,k*M+(j+1)%M) for k in range(K) for j in range(M)],co))
    return unisci(nm,obs)
def fiori(seme=2,nm='Aiuola'):
    "ciuffo di ibischi bassi in un vaso di coccio"
    import random; r=random.Random(seme); co=mat('Coccio',(0xa85c3a,0xb46a46,0x7c4028),(1,1,1),70,.85,bump=.4); fo=mat('Foglia',(0x4a7a34,0x5a8c3e,0x355a26),(1,1,1),30,.6); fi=mat('Petalo rosso',(0xc83a34,0xd84c40,0x982420),(1,1,1),30,.6); gi=mat('Petalo giallo',(0xe8b83a,0xf0c850,0xc08a20),(1,1,1),30,.6); obs=[tornio('v',[(.001,0),(.085,0),(.10,.02),(.125,.15),(.135,.19),(.142,.195),(.142,.215),(.128,.217),(.12,.19),(.001,.185)],co,N=36)]
    for i in range(34):
        a=i*2.4; q=.105*(i/34)**.5; b=V((math.cos(a)*q,math.sin(a)*q,.185)); L=r.uniform(.14,.30); d=V((math.cos(a)*q*3.2,math.sin(a)*q*3.2,1)).normalized(); obs.append(tubo('g',[b+d*L*t for t in lin(0,1,5)],.0026,fo,N=5))
        for j in range(5):
            u=d.cross(V((math.cos(j*2.2+i),math.sin(j*2.2+i),.2))).normalized(); w=u.cross(d); o=b+d*L*(.35+.14*j); vs=[]
            for k in range(6): t=k/5; c=o+u*.075*t+d*(.03*t-.045*t*t); h=.024*math.sin(math.pi*min(1,.12+t*.88))+.0004; vs+=[c-w*h+d*.004,c,c+w*h+d*.004]
            obs.append(mesh('f',vs,[(k*3+z,k*3+z+1,k*3+z+4,k*3+z+3) for k in range(5) for z in (0,1)],fo))
        if i%3==0:
            o=b+d*(L+.004); u=d.cross(V((1,.3,0))).normalized(); w=u.cross(d); m=fi if i%2 else gi
            for j in range(5):
                a2=TAU*j/5; e=u*math.cos(a2)+w*math.sin(a2); s=d.cross(e); vs=[]
                for k in range(5): t=k/4; c=o+e*.040*t+d*(.020*t-.012*t*t); h=.019*math.sin(math.pi*(.12+.74*t)); vs+=[c-s*h,c-d*.003,c+s*h]
                obs.append(mesh('p',vs,[(k*3+z,k*3+z+1,k*3+z+4,k*3+z+3) for k in range(4) for z in (0,1)],m))
    return unisci(nm,obs)
def cotone(nm='Pianta di cotone',seme=5,libero=None):
    "pianta di cotone matura, 85 cm"
    import random; r=random.Random(seme); st=mat('Stelo legnoso',(0x6a5038,0x7a5e42,0x483424),(1,1,.3),60,.85); fo=mat('Foglia di cotone',(0x5a7a34,0x6c8a3e,0x7a6a34),(1,1,1),30,.65); co=mat('Cotone in fiocco',(0xf0ece0,0xe6e0d0,0xcfc6b2),(1,1,1),60,1.,bump=.8,dist=.004); obs=[]
    for x,y in ((0,0),(.16,.05),(-.15,-.04)):
        H=r.uniform(.70,.86); obs.append(tubo('s',[(x+.02*math.sin(t*3),y,H*t) for t in lin(0,1,9)],lambda t:.008-.005*t,st,N=7))
        for i in range(9):
            a=i*2.4+x*9; z=H*(.25+.085*i)
            if libero and libero[0]<math.degrees(a)%360<libero[1] and z>.36: continue # il lato già raccolto, dove passano le braccia
            L=.20*(1.1-.07*i); d=V((math.cos(a),math.sin(a),.55)); b=V((x,y,z)); e=b+d*L; obs.append(tubo('r',[b,b+d*L*.5+V((0,0,-.008)),e],.0026,st,N=5)); u=V((-math.sin(a),math.cos(a),0))
            if i%4!=3:
                for j in range(4): q=TAU*j/4+i; g=e+V((math.cos(q)*.014,math.sin(q)*.014,.006*(j%2))); vs=[];K=6;M=9; [vs.append(g+D*.021*(1+.4*noise.noise(D*1.6+V((i*2.,j*1.3,x*9))))) for k in range(K+1) for m in range(M) for D in [V((math.sin(math.pi*k/K)*math.cos(TAU*m/M),math.sin(math.pi*k/K)*math.sin(TAU*m/M),math.cos(math.pi*k/K)))]]; obs.append(mesh('c',vs,[(k*M+m,(k+1)*M+m,(k+1)*M+(m+1)%M,k*M+(m+1)%M) for k in range(K) for m in range(M)],co))
            for j in (-1,1):
                o=b+d*L*.55; w=(u*j+d*.35).normalized(); s=w.cross(Z).normalized(); vs=[]
                for k in range(6): t=k/5; c=o+w*.085*t+V((0,0,.02*t-.05*t*t)); h=.034*math.sin(math.pi*min(1,.1+t*.9))**.7+.0005; vs+=[c-s*h,c+V((0,0,-.005)),c+s*h]
                obs.append(mesh('f',vs,[(k*3+z_,k*3+z_+1,k*3+z_+4,k*3+z_+3) for k in range(5) for z_ in (0,1)],fo))
    return unisci(nm,obs)

# ---- pirati
def sciabola():
    "sciabola corta da abbordaggio, 1720: lama appena curva di 62 cm, coccia a conchiglia di ferro. Origine al centro dell'impugnatura; la lama sale lungo +Z, il filo guarda -Y"
    R=[]; 
    for t in lin(0,1,30): z=.065+.62*t; c=-.030*t*t+.012*t; w=.036*(1-.12*t)*(1 if t<.86 else max(.02,1-((t-.86)/.14)**1.6)); R.append(((c*1.6-w*.5+.012*SM(.8,1,t),z),(c*1.6+w*.5,z)))
    l=lama2('l',R,lambda q,t:.0034*(1-.55*t)*(min(1,q/.55)))
    imp=manico('i',.115,.0135,legno_s(),curva=lambda t:0); imp.data.transform(Matrix.Translation((0,0,-.055))); obs=[l,imp]
    vs=[];fs=[];K=10;N=40
    for s in (0,1):
        for k in range(K+1):
            for i in range(N): a=TAU*i/N; r=.062*k/K*(1.15 if math.sin(a)<0 else .8); q=(k/K)**2; vs.append(V((math.cos(a)*r*.9,math.sin(a)*r-.006,.060-.024*q+.002*math.cos(a*9)*q-s*.0022)))
    o=0
    for s in (0,1):
        for k in range(K):
            for i in range(N): f=(o+k*N+i,o+k*N+(i+1)%N,o+(k+1)*N+(i+1)%N,o+(k+1)*N+i); fs.append(f if s==0 else f[::-1])
        o+=(K+1)*N
    n=(K+1)*N; fs+=[(K*N+i,K*N+(i+1)%N,n+K*N+(i+1)%N,n+K*N+i) for i in range(N)]; obs.append(norm_(mesh('c',vs,fs,ferro())))
    obs.append(tubo('g',poi([(0,-.058,.045),(0,-.066,.0),(0,-.050,-.045),(0,-.012,-.070)],8),lambda t:.0042,ferro(),N=10)); obs.append(tornio('p',[(.001,-.086),(.010,-.084),(.015,-.074),(.014,-.064),(.009,-.058),(.001,-.057)],ferro(),N=20))
    return unisci('Sciabola',obs)
# ---- merci e carretti
def botte(nm='Botte',H=.52,R=.165,chiara=0):
    "botte di doghe con i cerchi: origine al centro del fondo"
    n=18
    if LEG:
        w=mat('Doga chiara',(0xb08a58,0xa07a4a,0x74552f)) if chiara else mat('Doga di quercia',(0x7a5634,0x6a4a2c,0x432e1c)); pr=lambda t:R*(1+.17*(1-(2*t-1)**2)); obs=[]; e=lin(0,1,7)
        for i in range(n): # ogni doga è una striscia piatta, con la sua venatura
            a0,a1=TAU*i/n,TAU*(i+1)/n; vs=[V((math.cos(a)*pr(t),math.sin(a)*pr(t),H*t)) for t in e for a in (a0,a1)]; obs.append(mesh('d',vs,[(2*k,2*k+1,2*k+3,2*k+2) for k in range(6)],w,posto=[V((i*1.7+(j%2)*R*.35,v.z,0)) for j,v in enumerate(vs)]))
        for t in (.05,.17,.33,.67,.83,.95): d=.0135; obs.append(mesh('h',[V((math.cos(TAU*i/n)*q,math.sin(TAU*i/n)*q,H*z)) for z,q in ((t-d/H,pr(t-d/H)+.0015),(t-d/H,pr(t-d/H)+.006),(t+d/H,pr(t+d/H)+.006),(t+d/H,pr(t+d/H)+.0015)) for i in range(n)],[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for k in range(3) for i in range(n)],ferro()))
        for z,s in ((.022,-1),(H-.022,1)): # il fondo rientra: bordo, parete e tavole
            r1=pr(z/H); r0=pr(0 if s<0 else 1); z0=0 if s<0 else H; q=r0-.014; vs=[V((math.cos(TAU*i/n)*a,math.sin(TAU*i/n)*a,b)) for a,b in ((r0,z0),(q,z0),(r1-.013,z)) for i in range(n)]; fs=[(k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i) for k in range(2) for i in range(n)]; obs.append(mesh('b',vs,[f if s>0 else f[::-1] for f in fs],w)); R1=r1-.012; [obs.append(mesh('f',[V((x,s_*math.sqrt(max(0,R1*R1-x*x)),z)) for x,s_ in ((x0,-1),(xm,-1),(x1,-1),(x1,1),(xm,1),(x0,1))],[(0,1,2,3,4,5) if s>0 else (5,4,3,2,1,0)],w,posto=[V((j*2.3+(0 if o_ in(0,5) else .05),y_,0)) for o_,y_ in enumerate((-.1,-.1,-.1,.1,.1,.1))])) for j in range(5) for x0,x1 in ((-R1+2*R1*j/5,-R1+2*R1*(j+1)/5),) for xm in ((x0+x1)/2,)]
        c=tornio('z',[(.017,0),(.014,.013),(.001,.014)],legno_s(),N=8); c.data.transform(Matrix.Translation((pr(.5)-.001,0,H/2))@Matrix.Rotation(math.pi/2,4,'Y')); obs.append(c); return unisci(nm,obs)
    w=mat('Doga chiara',(0xb08a58,0xa07a4a,0x74552f),(7,7,.8),60,.7,bump=.45) if chiara else mat('Doga di quercia',(0x7a5634,0x6a4a2c,0x432e1c),(7,7,.8),60,.7,bump=.5); pr=lambda t:R*(1+.17*(1-(2*t-1)**2)); obs=[]
    for i in range(n):
        a0,a1=TAU*i/n+.004,TAU*(i+1)/n-.004; vs=[];fs=[];K=14;M=5; r_=(i*37%11-5)*.00025
        for s in (0,1):
            for k in range(K+1):
                for j in range(M): a=a0+(a1-a0)*j/(M-1); q=pr(k/K)+r_-s*.014-(.0022 if j in(0,M-1) and not s else 0); vs.append(V((math.cos(a)*q,math.sin(a)*q,H*k/K)))
        N=(K+1)*M
        for s in (0,1):
            for k in range(K):
                for j in range(M-1): f=(s*N+k*M+j,s*N+k*M+j+1,s*N+(k+1)*M+j+1,s*N+(k+1)*M+j); fs.append(f if not s else f[::-1])
        for k in range(K): fs+=[(k*M,(k+1)*M,N+(k+1)*M,N+k*M),(k*M+M-1,N+k*M+M-1,N+(k+1)*M+M-1,(k+1)*M+M-1)]
        for j in range(M-1): fs+=[(j,N+j,N+j+1,j+1),(K*M+j,K*M+j+1,N+K*M+j+1,N+K*M+j)]
        obs.append(norm_(mesh('d',vs,fs,w,smooth=False,posto=[v+V((i*1.7,0,0)) for v in vs])))
    for t in (.05,.17,.33,.67,.83,.95): q=pr(t); d=.013; obs.append(tornio('h',[(q-.002,H*t-d),(q+.0035,H*t-d+.001),(q+.0035,H*t+d-.001),(q-.002,H*t+d)],ferro(),N=54))
    for z,s in ((.022,-1),(H-.022,1)):
        obs.append(tornio('u',[(.001,z-.003),(pr(z/H)-.012,z-.003),(pr(z/H)-.012,z+s*.0045),(.001,z+s*.0045)],w,N=48))
        for i in range(5): x=(i-2)*R*.385; L=2*math.sqrt(max(.0004,(R*1.02-.008)**2-(abs(x)+R*.17)**2)); obs.append(pezzo('t',(R*.38,L,.014),w,.002,(x,0,z),seme=i+s))
    obs.append(tornio('i',[(.001,.026)]+[(pr(t)-.0125,H*t) for t in lin(.05,.95,13)]+[(.001,H-.026)],legno_s(),N=40))
    c=tornio('z',[(.001,.0),(.017,0),(.014,.013),(.001,.014)],legno_s(),N=16); c.data.transform(Matrix.Translation((pr(.5)-.001,0,H/2))@Matrix.Rotation(math.pi/2,4,'Y')); obs.append(c); return unisci(nm,obs)
def carrello():
    """carrello di miniera del primo Settecento: cassa di assi, cerniere e fasce di ferro, quattro ruote piccole di ferro con la gola, stanga dietro.
    Origine a terra al centro; avanti è -Y. Misure stimate: cassa 1,05 x 0,62 x 0,50 m"""
    obs=[]; L,Wd,H,z0=1.05,.62,.50,.215; fe=ferro(); r=random.Random(3)
    for s in (1,-1): obs.append(pezzo('t',(.075,L+.16,.085),legno_s(),.008,(s*.20,0,.17),seme=s+3)) # i due travi sotto
    for y in (-.34,.34): obs.append(pezzo('t',(Wd,.075,.05),legno_s(),.006,(0,y,z0-.002),seme=y))
    for i in range(6): w=Wd/6; obs.append(pezzo('f',(w-.004,L-.01,.026),asse(),.003,(-Wd/2+w*(i+.5),0,z0+.036),seme=i))
    for i in range(4):
        h=H/4; z=z0+.05+h*(i+.5)
        for s in (1,-1): obs.append(pezzo('a',(.028,L,h-.005),asse(),.004,(s*(Wd/2+.004),0,z),seme=r.random()*9,storto=.0015,tagli=6)); obs.append(pezzo('a',(Wd-.024,.028,h-.005),asse(),.004,(0,s*(L/2-.016),z),seme=r.random()*9,storto=.0015,tagli=4))
    zt=z0+.05+H
    for s in (1,-1):
        for y in (-.40,0,.40): obs.append(pezzo('m',(.007,.045,H+.03),fe,.002,(s*(Wd/2+.0215),y,z0+.05+H/2),seme=y))
        for y in (-1,1):
            obs.append(pezzo('m',(.045,.007,H+.02),fe,.002,(s*(Wd/2-.05),y*(L/2+.0015),z0+.05+H/2),seme=y+s))
        obs.append(pezzo('o',(.044,L+.03,.009),fe,.002,(s*(Wd/2+.004),0,zt+.002),seme=s)); obs.append(pezzo('o',(Wd+.05,.044,.009),fe,.002,(0,s*(L/2-.014),zt+.0035),seme=s+4))
        for y in (-.40,0,.40):
            for z in (z0+.10,z0+.30,z0+.48):
                c=tornio('c',[(.001,.0065),(.006,.0055),(.0095,0),(.001,-.001)],fe,N=10); c.data.transform(Matrix.Translation((s*(Wd/2+.025),y,z))@Matrix.Rotation(s*math.pi/2,4,'Y')); obs.append(c)
        obs.append(tubo('g',poi([(s*(Wd/2+.02),L/2-.05,.52),(s*(Wd/2+.03),L/2+.10,.70),(s*(Wd/2-.02),L/2+.20,.90)],6),.012,fe,N=12))
    obs.append(tubo('i',[(-(Wd/2+.03),L/2+.20,.90),(Wd/2+.03,L/2+.20,.90)],.0175,legno(),N=18))
    for y in (-.30,.30): obs.append(tubo('p',[(-.34,y,.115),(.34,y,.115)],.016,fe,N=14)); [obs.append(pezzo('s',(.09,.10,.05),fe,.004,(s*.20,y,.115),seme=s)) for s in (1,-1)]
    ruote=[]; RR=.115
    for y in (-.30,.30):
        for s in (1,-1):
            o=[tornio('r',[(RR-.030,-.022),(RR,-.022),(RR,.014),(RR+.016,.018),(RR+.016,.026),(RR-.030,.026),(RR-.030,-.022)],fe,N=40),tornio('m',[(.016,-.034),(.034,-.034),(.036,.034),(.016,.034)],fe,N=20)]
            for k in range(6): a=TAU*k/6; o.append(pezzo('x',(.062,.020,.016),fe,.003,(math.cos(a)*.060,math.sin(a)*.060,0),Quaternion((0,0,1),a),seme=k))
            q=unisci('Ruota',o,Matrix.Rotation(-s*math.pi/2,4,'Y')); q.data.transform(Matrix.Translation((s*.265,y,.115))); obs.append(q)
    return unisci('Carrello',obs)
def minerale(oro=0,nm='Minerale'):
    "il carico del carrello: sassi spaccati fino all'orlo e un po' sopra"
    r=random.Random(8); obs=[pezzo('b',(.555,.975,.06),mat('Terra di miniera',(0x5a4636,0x4a392c,0x2f241b),rough=.95),.01,(0,0,.625),storto=.01,tagli=8)]; cols=((0x8a8272,0x9a917e,0x5e5648) if oro else (0x7a4a34,0x8a5a40,0x4c2c20)); P=[]
    for i in range(2600):
        R=r.uniform(.05,.09) if i<700 else r.uniform(.028,.05); x,y=r.uniform(-.27+R*.8,.27-R*.8),r.uniform(-.48+R*.8,.48-R*.8); z=.655+.13*(1-(x/.27)**2)*(1-(y/.48)**2)
        if any((x-a)**2+(y-b)**2<((R+c)*.66)**2 for a,b,c in P): continue
        P.append((x,y,R)); q=roccia(R,i+3,f'r{i}',.85,cols); q.data.transform(Matrix.Translation((x,y,z-.35*R))@Quaternion(V((r.random()-.5,r.random()-.5,r.random()-.5)).normalized(),r.uniform(0,6)).to_matrix().to_4x4()); obs.append(q)
        if oro and i%2==0:
            au=mat('Oro nella roccia',(0xe0a830,0xecc050,0xa87818),(1,1,1),60,.35,bump=.5,spec=.7)
            for j in range(3): d=V((r.uniform(-1,1),r.uniform(-1,1),r.uniform(.3,1))).normalized(); g=roccia(r.uniform(.010,.018),j+i,f'g{i}{j}',.8,(0xe0a830,0xecc050,0xa87818)); g.data.materials.clear(); g.data.materials.append(au); g.data.transform(Matrix.Translation(V((x,y,z-.35*R))+d*R*.82)); obs.append(g)
    return unisci(nm,obs)
minerale_oro=lambda:minerale(1,'Minerale d oro')
def carrello_ferro(): return unisci('Carrello col ferro',[carrello(),minerale()])
def carrello_oro(): return unisci('Carrello con l oro',[carrello(),minerale(1)])
def tenaglie_ferro(): return tenaglie()
# ---- merci: tutte a misura vera, origine al centro del fondo, lunghe lungo X
def _ob(o,at=(0,0,0),rot=None): o.data.transform(Matrix.Translation(V(at))@((rot or Quaternion()).to_matrix().to_4x4())); return o
def _giro(P,r=.005,N=8): return tubo('l',P+[P[0]],r,corda(),N=N,cap=False)
def _anello(x,ry,rz,zc,r=.0055): "corda stretta attorno a un fascio lungo X, a x fisso"; return tubo('l',[(x+.003*math.sin(3*a),ry*math.cos(a),zc+rz*math.sin(a)) for a in lin(0,TAU,41)],r,corda(),N=8,cap=False)
def _nodo(p,s=1): return [tubo('n',poi([V(p)+V((-.012*s,0,0)),V(p)+V((0,-.012,.010)),V(p)+V((.012*s,0,0)),V(p)+V((0,.010,-.004))],5),.0062,corda(),N=8)]+[tubo('n',poi([V(p),V(p)+V((.018*q,-.014,-.022)),V(p)+V((.026*q,-.012,-.062))],5),.0045,corda(),N=7) for q in (1,-1)]
def covone(nm='Covone',in_piedi=1):
    "covone di grano legato: 95 cm, spighe in alto"
    r=random.Random(4); pa=mat('Paglia',(0xd6b45c,0xc49e46,0x957430),(1,1,.15),80,.75,bump=.4); sp=mat('Spighe',(0xdab458,0xc29238,0x8a6426),(1,1,1),200,.8,bump=.9); obs=[]
    for i in range(230):
        a=i*2.39996; q=(i/230)**.5; b=q*.105; t=q*.17*(.8+.4*r.random()); z1=.70+.10*r.random()-.06*q; da=r.uniform(-.25,.25); p0=V((math.cos(a)*b*1.35,math.sin(a)*b*1.35,.004+.012*r.random())); p1=V((math.cos(a)*b*.72,math.sin(a)*b*.72,.40)); p2=V((math.cos(a+da)*t,math.sin(a+da)*t,z1)); obs.append(tubo('p',poi([p0,p1,p2],4),.0024,pa,N=5)); d=(p2-p1).normalized()+V((math.cos(a),math.sin(a),-.5))*.35*q
        e=[p2+d*.105*k/7+V((0,0,-.03*q*(k/7)**2)) for k in range(8)]; obs.append(tubo('s',e,lambda t_:.0025+.0062*math.sin(math.pi*min(1,.12+t_*.9))*(1+.22*math.cos(t_*40)),sp,N=6))
    for dz in (0,.012): obs.append(tubo('l',[(math.cos(a)*.083,math.sin(a)*.083,.40+dz+.004*math.sin(3*a)) for a in lin(0,TAU,41)],.0068,pa,N=8,cap=False))
    return unisci(nm,obs)
def farina(nm='Sacco di farina'):
    "sacco di tela in piedi, legato in cima, 62 cm"
    N,K=64,50; te=mat('Tela di sacco',(0xd8cbb0,0xcabb9c,0xa08f70),(1,1,1),420,.95,bump=.8); vs=[]
    for k in range(K+1):
        t=k/K; z=.62*t; rr=.155*(1-.30*(abs(t-.36)/.64)**2.4); rr*=1-math.exp(-(t+.006)*26)*.35
        if t>.76: rr=rr*(1-SM(.76,.86,t))+.036*SM(.76,.86,t)
        if t>.87: rr=.036+.055*((t-.87)/.13)**.8
        for i in range(N): a=TAU*i/N; g=1+.05*noise.noise(V((math.cos(a)*1.4,math.sin(a)*1.4,z*5)))+(.13*math.sin(a*11+1)*SM(.68,.84,t)+.05*math.sin(a*6+z*8)*SM(.16,.0,t)); vs.append(V((math.cos(a)*rr*g*1.12,math.sin(a)*rr*g*.92,z)))
    fs=[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(K) for i in range(N)]+[tuple(range(N))[::-1],tuple(K*N+i for i in range(N))]
    return unisci(nm,[norm_(mesh('s',vs,fs,te))]+[tubo('l',[(math.cos(a)*.0435,math.sin(a)*.037,.535+dz+.003*math.sin(2*a)) for a in lin(0,TAU,31)],.0052,corda(),N=8,cap=False) for dz in (-.005,.005)]+_nodo((0,-.041,.535)))
def cassetta(L=.50,W=.34,H=.13,n=2,nm='Cassetta'):
    obs=[]; h=H/n
    for i in range(4): obs.append(pezzo('a',(L-.004,W/4-.003,.014),asse(),.003,(0,-W/2+W/4*(i+.5),.007),seme=i))
    for i in range(n):
        for s in (1,-1): obs.append(pezzo('a',(L,.015,h-.004),asse(),.003,(0,s*(W/2-.0075),.014+h*(i+.5)),seme=i*3+s)); obs.append(pezzo('a',(.015,W-.031,h-.004),asse(),.003,(s*(L/2-.0075),0,.014+h*(i+.5)),seme=i*5+s))
    for x in (1,-1):
        for y in (1,-1): obs.append(pezzo('a',(.024,.024,H-.004),legno_s(),.003,(x*(L/2-.0275),y*(W/2-.0275),.014+H/2),seme=x+y))
    return obs
def gallette(nm='Gallette da mare'):
    "gallette tonde di 10 cm, bucherellate, in file dentro una cassetta"
    bi=mat('Galletta',(0xc69a5a,0xb4853f,0x8a5e2a),(1,1,1),70,.85,bump=.6); fo=mat('Buchi',(0x5a3c1e,0x4a3018,0x3a2412)); obs=cassetta(); r=random.Random(2)
    for y in (-.108,0,.108):
        for i in range(17):
            if r.random()<.05: continue
            x=-.195+.0238*i; q=[tornio('g',[(.0005,-.007),(.045,-.0065),(.0505,-.002),(.0505,.002),(.045,.0065),(.0005,.007)],bi,N=28,onda=lambda w,z:.012*math.sin(w*5+i))]
            for k in range(13): a=k*2.4; d=.037*(k/13)**.5; q.append(tornio('b',[(.0002,.0074),(.0021,.0074),(.0002,.0066)],fo,N=6)); _ob(q[-1],(math.cos(a)*d,math.sin(a)*d,0))
            rot=Quaternion((0,1,0),math.radians(90-14+r.uniform(-4,4)))@Quaternion((0,0,1),r.uniform(0,6)); [_ob(o,(x,y+r.uniform(-.002,.002),.068+r.uniform(0,.004)),rot) for o in q]; obs+=q
    return unisci(nm,obs)
def razioni(nm='Razioni'):
    "una cassetta con pesce secco, due pani e una giara d'olio"
    obs=cassetta(.52,.36,.11); pa=mat('Crosta di pane',(0xa87a40,0x8a5c2a,0xd8bc8c),(1,1,1),30,.85,bump=.7,dist=.003); co=mat('Coccio smaltato',(0xa65f38,0x96522e,0x6e3c22),(1,1,1),45,.38,bump=.25); pe=mat('Pesce secco',(0xb6a07a,0x9a835e,0x5e4e38),(1,3,1),70,.75,bump=.7); st=mat('Sughero',(0xb08a5c,0x97744a,0x5e4428),(1,1,1),90,.95)
    obs.append(_ob(tornio('g',[(.001,0),(.052,0),(.058,.006),(.080,.06),(.088,.115),(.078,.165),(.050,.195),(.034,.21),(.034,.236),(.043,.244),(.043,.252),(.030,.252),(.028,.24),(.001,.238)],co,N=44),(.155,.065,.015))); obs.append(_ob(tornio('t',[(.001,.236),(.027,.238),(.030,.268),(.001,.271)],st,N=20),(.155,.065,.015)))
    for s in (1,-1): obs.append(_ob(tubo('m',poi([(s*.040,0,.225),(s*.072,0,.222),(s*.088,0,.19),(s*.080,0,.155)],5),.0075,co,N=10),(.155,.065,.015)))
    for i,(x,y,z,a) in enumerate(((-.145,.080,.016,.2),(.0,.085,.016,-.4))):
        vs=[];K=20;N=36
        for k in range(K+1):
            e=math.pi*k/K
            for j in range(N): b=TAU*j/N; d=V((math.sin(e)*math.cos(b),math.sin(e)*math.sin(b),math.cos(e))); cr=.10*max(0,1-abs(abs(d.x*1.0+.0)-.32)/.07)*max(0,d.z) if d.z>0 else 0; q=1+.05*noise.noise(d*2+V((i*5,0,0)))-cr; vs.append(V((d.x*.082*q,d.y*.072*q,.050+max(-.050,d.z*.058*q))))
        obs.append(_ob(norm_(mesh('p',vs,[(k*N+j,k*N+(j+1)%N,(k+1)*N+(j+1)%N,(k+1)*N+j) for k in range(K) for j in range(N)],pa)),(x,y,z),Quaternion((0,0,1),a)))
    for i in range(5): # pesci aperti e seccati, uno sull'altro
        vs=[];K=30;N=16;sg=1 if i%2 else -1
        for k in range(K+1):
            t=k/K; w=.044*math.sin(math.pi*min(1,.10+t*.95))**.7*(1-.55*t) if t<.84 else .009+.036*(t-.84)/.16; h=.0075*(1-.6*t)
            for j in range(N): b=TAU*j/N; vs.append(V((sg*(-.18+.37*t),math.cos(b)*w+.006*math.sin(t*5+i),math.sin(b)*h+.006*math.sin(t*7+i)+.010*(math.cos(b)**2)*(1-t))))
        obs.append(_ob(norm_(mesh('f',vs,[(k*N+j,k*N+(j+1)%N,(k+1)*N+(j+1)%N,(k+1)*N+j) for k in range(K) for j in range(N)]+[tuple(range(N)),tuple(K*N+j for j in range(N))],pe)),(-.02+.01*sg,-.088+.012*sg,.034+.0165*i),Quaternion((0,0,1),.09*sg+.03*i)))
    return unisci(nm,obs)
def tela(nm='Rotoli di tela'):
    "tre rotoli di tela da vele, legati"
    ms=[mat(f'Tela {i}',c,(1,1,1),420,.95,bump=.6) for i,c in enumerate(((0xd8cfb8,0xcbc0a6,0xa89c80),(0xb9a57e,0xa8936c,0x84714e),(0xd2c6a8,0xc4b694,0xa09070)))]; obs=[]; R=.073
    for i,(y,z) in enumerate(((-R,R),(R,R),(0,R*2.70))):
        N=150; vs=[]; Ls=(-.33,-.327,-.11,.11,.327,.33); g=3.5
        P=[(lambda a,r:(math.cos(a+i*2)*r,math.sin(a+i*2)*r))(TAU*g*k/N,.018+(R-.0195)*k/N) for k in range(N+1)]
        for x in Ls: vs+=[V((x+(.004*math.sin(k*.4+i)),y+p[0],z+p[1])) for k,p in enumerate(P)]
        M=N+1; o=mesh('r',vs,[(a*M+k,a*M+k+1,(a+1)*M+k+1,(a+1)*M+k) for a in range(len(Ls)-1) for k in range(N)],ms[i]); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.0085; q.offset=0; obs.append(o)
    h=lambda x:[(x,*p) for p in poi([(-2*R-.004,R),(-R*1.72,R*.28),(-R,-.004),(R,-.004),(R*1.72,R*.28),(2*R+.004,R),(R*1.62,R*2.02),(R*.92,R*3.30),(0,R*3.72),(-R*.92,R*3.30),(-R*1.62,R*2.02)],4)]
    for x in (-.18,.18): obs.append(_giro([V(p) for p in h(x)],.0055)); obs+=_nodo((x,-.03,R*3.70))
    return _ob(unisci(nm,obs),(0,0,.008))
def legname(nm='Fascio di legna'):
    "sette tronchetti con la corteccia, legati con la corda"
    obs=[]; R=.047; r=random.Random(6)
    for i,(y,z) in enumerate([(0,0)]+[(math.cos(TAU*k/6)*R*2.04,math.sin(TAU*k/6)*R*2.04) for k in range(6)]): obs.append(_ob(tronco(.62+r.uniform(-.03,.03),R*r.uniform(.95,1.02),i+2,f't{i}'),(r.uniform(-.015,.015),y,z+.14)))
    for x in (-.17,.17): obs.append(_giro([V((x,y,z+.14)) for y,z in poi([(math.cos(TAU*(k+q)/6)*R*3.13,math.sin(TAU*(k+q)/6)*R*3.13) for k in range(6) for q in (-.12,.12)],3)],.0062)); obs+=_nodo((x,-.03,.14+R*2.86))
    return unisci(nm,obs)
def assi(nm='Assi'):
    "sei assi segate, 1.1 m, legate"
    obs=[]; r=random.Random(3); ch=mat('Asse nuova',(0xc49a62,0xb58850,0x8e6638),(5,.5,5),50,.75,bump=.4)
    for i in range(6): obs.append(pezzo('a',(1.10+r.uniform(-.03,.03),.105,.024),ch,.0025,(r.uniform(-.02,.02),-.054+.108*(i%2),.013+.0255*(i//2)),seme=i*2.3,storto=.0008,tagli=8))
    for x in (-.32,.32): obs.append(_giro([V((x,y,z)) for y,z in poi([(-.111,.002),(-.108,-.004),(.108,-.004),(.112,.002),(.112,.076),(.108,.082),(-.108,.082),(-.111,.076)],3)],.005)); obs+=_nodo((x,-.03,.084))
    return _ob(unisci(nm,obs),(0,0,.009))
def mucchio(oro=0,nm='Sassi di ferro'):
    "minerale in una cassetta: sassi spaccati, o pepite nel quarzo"
    obs=cassetta(.46,.32,.12); r=random.Random(9); P=[]; cols=(0xd8d2c4,0xc8c0b0,0x9a9080) if oro else (0x7a4a34,0x8a5a40,0x4c2c20)
    for i in range(900):
        R=r.uniform(.038,.056) if i<250 else r.uniform(.020,.032); x,y=r.uniform(-.20+R*.7,.20-R*.7),r.uniform(-.13+R*.7,.13-R*.7); z=.105+.055*(1-(x/.21)**2)*(1-(y/.14)**2)
        if any((x-a)**2+(y-b)**2<((R+c)*.68)**2 for a,b,c in P): continue
        P.append((x,y,R)); q=roccia(R,i+3,f'r{i}',.88,cols); q.data.transform(Matrix.Translation((x,y,z-.45*R))@Quaternion(V((r.random()-.5,r.random()-.5,r.random()-.5)).normalized(),r.uniform(0,6)).to_matrix().to_4x4()); obs.append(q)
        if oro:
            au=oro_()
            for j in range(4 if R>.036 else 2): d=V((r.uniform(-1,1),r.uniform(-1,1),r.uniform(.2,1))).normalized(); g=roccia(r.uniform(.008,.016),j+i,f'g{i}{j}',.8,(0xe0a830,0xecc050,0xa87818)); g.data.materials.clear(); g.data.materials.append(au); obs.append(_ob(g,V((x,y,z-.45*R))+d*R*.80))
    obs.append(pezzo('f',(.42,.28,.07),mat('Terra di miniera',(0x5a4636,0x4a392c,0x2f241b),rough=.95),.01,(0,0,.055),storto=.006,tagli=6)); return unisci(nm,obs)
def oro_(): return mat('Oro',(0xe8b03a,0xf0c050,0xc08a20),(1,1,1),50,.30,bump=.12,spec=.9)
def lingotti(oro=0,nm='Lingotti di ferro'):
    "pani colati e impilati a strati incrociati su due assi"
    obs=[pezzo('a',(.44,.05,.022),legno_s(),.003,(0,s*.10,.011),seme=s) for s in (1,-1)]; m=oro_() if oro else mat('Ghisa',(0x55524e,0x4a4744,0x6a4a38),(1,1,1),70,.62,bump=.8,dist=.002,spec=.5); l,w,h=((.155,.058,.036) if oro else (.30,.068,.050)); r=random.Random(1)
    def pane(x,y,z,g):
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts: k=1 if v.co.z<0 else .80; v.co=V((v.co.x*(l-(1-k)*w),v.co.y*w*k,(v.co.z+.5)*h))
        bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.0045,segments=3,affect='EDGES',profile=.6); vs=[v.co.copy() for v in bm.verts]; bm.verts.index_update(); fs=[tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return _ob(norm_(mesh('p',vs,fs,m,posto=[v+V((x*7,y*7,z*7)) for v in vs])),(x,y,z),Quaternion((0,0,1),g+r.uniform(-.02,.02)))
    if oro:
        for k,(n,q) in enumerate(((4,2),(3,2),(4,1),(2,1))):
            for i in range(n):
                for j in range(q): a=(i-(n-1)/2)*(w+.006); b=(j-(q-1)/2)*(l+.008); obs.append(pane(b,a,.022+k*h,0) if k%2==0 else pane(a*1.05,b*.75,.022+k*h,math.pi/2))
    else:
        for k,n in enumerate((4,4,3)):
            for i in range(n): a=(i-(n-1)/2)*(w+.007); obs.append(pane(0,a,.022+k*h,0) if k%2==0 else pane(a,0,.022+k*h,math.pi/2))
    return unisci(nm,obs)
def cannone(nm='Canna di cannone',L=1.0):
    "canna di ferro da un quarto di libbra, 1 m, con cornici, orecchioni e codone. Lungo X, origine sotto il centro"
    fe=mat('Ghisa da cannone',(0x35383b,0x2d3033,0x4a423c),(1,1,1),80,.48,bump=.4,spec=.5); z=lambda t:-L/2+L*t; pr=[(.001,-.075),(.014,-.073),(.021,-.060),(.020,-.046),(.012,-.034),(.014,-.028),(.040,-.018),(.060,-.008),(.070,0),(.070,.016),(.064,.022),(.0625,.05),(.0605,.22),(.066,.226),(.066,.240),(.0585,.247),(.0555,.44),(.060,.446),(.060,.458),(.0535,.465),(.0455,.86),(.050,.866),(.050,.876),(.046,.884),(.050,.93),(.059,.972),(.060,.985),(.056,.998),(.024,1.0),(.0215,.99),(.0215,.62),(.001,.615)]
    obs=[_ob(tornio('c',[(r_,t*L) for r_,t in pr],fe,N=56),(-L/2,0,.072),Quaternion((0,1,0),math.pi/2)),tubo('o',[(-.04,-.105,.066),(-.04,.105,.066)],.0205,fe,N=22)]
    obs.append(_ob(tornio('f',[(.0002,.001),(.004,.001),(.004,.0015),(.0002,.0015)],mat('Focone',(0x0a0a0a,0x0a0a0a,0x050505)),N=12),(-L/2+.10,0,.072+.0615))); return unisci(nm,obs)
def forziere(nm='Scrigno di gioielli'):
    "scrigno aperto con monete, collane di perle e pietre"
    obs=[]; L,W,H=.42,.27,.17; fe=mat('Ottone brunito',(0x9a7434,0x86622a,0x5a421e),(1,1,1),80,.42,bump=.3,spec=.6); r=random.Random(12); le=mat('Noce lucidato',(0x5e3a22,0x4e2e1a,0x34200f),(5,.6,5),45,.45,bump=.3); au=oro_()
    for i in range(2):
        for s in (1,-1): obs.append(pezzo('a',(L,.016,H/2-.002),le,.003,(0,s*(W/2-.008),H/4+H/2*i),seme=i+s)); obs.append(pezzo('a',(.016,W-.034,H/2-.002),le,.003,(s*(L/2-.008),0,H/4+H/2*i),seme=i*2+s))
    obs.append(pezzo('f',(L-.03,W-.03,.014),le,.002,(0,0,.008)))
    K=9; ax=V((0,W/2,H)); co=[] # coperchio a botte, aperto indietro
    for k in range(K):
        a0,a1=math.pi*k/K,math.pi*(k+1)/K; ps=[(math.cos(a)*q*W/2,math.sin(a)*q*W/2*.62) for q in (1,.88) for a in (a0,a1)]; vs=[V((x,y,z)) for x in (-L/2,L/2) for y,z in ps]; co.append(norm_(mesh('d',vs,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],le,smooth=False)))
    for s in (1,-1): M=16; vs=[V((s*(L/2-.001-.014*q),math.cos(math.pi*k/M)*W/2*.90,math.sin(math.pi*k/M)*W/2*.55)) for q in (0,1) for k in range(M+1)]; co.append(norm_(mesh('t',vs,[tuple(range(M+1)),tuple(range(2*M+1,M,-1))]+[(k,k+1,M+2+k,M+1+k) for k in range(M)]+[(M,0,M+1,2*M+1)],le,smooth=False)))
    for x in (-.15,.15): co.append(tubo('b',[(x,math.cos(a)*(W/2+.002),math.sin(a)*(W/2*.62+.002)) for a in lin(0,math.pi,25)],.014,fe,N=10,flat=lambda t:.18,hint=V((1,0,0))))
    M_=Matrix.Translation(ax)@Matrix.Rotation(math.radians(-112),4,'X')@Matrix.Translation((0,-W/2,0))
    for o in co: o.data.transform(M_)
    obs+=co
    for x in (-.15,.15):
        for y,rr in ((-W/2-.002,0),(W/2+.002,0)): obs.append(pezzo('b',(.028,.005,H),fe,.0015,(x,y,H/2)))
    for x in (1,-1):
        for y in (1,-1): obs.append(pezzo('c',(.034,.034,.034),fe,.002,(x*(L/2-.015),y*(W/2-.015),.016)))
    obs.append(pezzo('s',(.052,.006,.062),fe,.002,(0,-W/2-.002,H-.045))); obs.append(pezzo('f',(L-.036,W-.036,H-.035),mat('Velluto',(0x5a1420,0x4a0e1a,0x2e0810),rough=1.),.01,(0,0,(H-.035)/2+.008)))
    hh=lambda x,y:H-.024+.045*max(0,(1-(x/.21)**2)*(1-(y/.13)**2))
    if LEG: M=10; vs=[V((-.19+.38*i/M,-.115+.23*j/M,hh(-.19+.38*i/M,-.115+.23*j/M)+.001)) for j in range(M+1) for i in range(M+1)]; obs.append(mesh('mm',vs,[(j*(M+1)+i,j*(M+1)+i+1,(j+1)*(M+1)+i+1,(j+1)*(M+1)+i) for j in range(M) for i in range(M)],mat('Monete',(0xa87c20,0x986c18,0x704c10))))
    for i in range(210 if LEG else 330): x,y=r.uniform(-.183,.183),r.uniform(-.108,.108); obs.append(_ob(mesh('m',[V((.0145*math.cos(TAU*q/7),.0145*math.sin(TAU*q/7),.003)) for q in range(7)]+[V((.0145*math.cos(TAU*q/7),.0145*math.sin(TAU*q/7),0)) for q in range(7)],[tuple(range(7))],au) if LEG else tornio('m',[(.0003,-.0010),(.0125,-.0010),(.0135,0),(.0125,.0010),(.0003,.0010)],au,N=18),(x,y,hh(x,y)+r.uniform(-.004,.007)),Quaternion(V((r.uniform(-1,1),r.uniform(-1,1),0)).normalized(),r.uniform(0,.8))))
    pe=mat('Perla',(0xf2ece0,0xe8dccb,0xd8cab6),rough=.22,bump=.02,spec=.8)
    for c in range(2):
        for i in range(46): a=TAU*i/46; x,y=-.07+.15*c+math.cos(a)*(.062+.012*math.sin(3*a)),-.02+.03*c+math.sin(a)*.050; obs.append(_ob(tornio('p',[(.0055*math.sin(math.pi*k/(3 if LEG else 8))+.00005,-.0055*math.cos(math.pi*k/(3 if LEG else 8))) for k in range(4 if LEG else 9)],pe if c==0 else au,N=5 if LEG else 12),(x,y,hh(x,y)+.0135)))
    for i,cl in enumerate(((0xa0101c,0x8a0c18,0x5e0810),(0x0e7a4a,0x0a6a3e,0x064a2a),(0x1a3a9a,0x142e80,0x0c1e58))*4):
        x,y=r.uniform(-.15,.15),r.uniform(-.09,.08); g=tornio('g',[(.0004,-.009),(.0105,0),(.0105,.002),(.0065,.0065),(.0003,.0065)],mat(f'Pietra {i%3}',cl,rough=.08,bump=0,spec=1.),N=8); 
        for p in g.data.polygons: p.use_smooth=False
        obs.append(_ob(g,(x,y,hh(x,y)+.016),Quaternion(V((r.uniform(-1,1),r.uniform(-1,1),0)).normalized(),r.uniform(0,.6))))
    return unisci(nm,obs)
def rare(nm='Merci rare'):
    "cassa chiusa e legata con la corda in croce"
    L,W,H=.46,.34,.30; obs=[cassa('c',L,W,H)]; t=.009
    obs.append(_giro([V((0,y,z)) for y,z in ([(-W/2-t*2.2,.01),(-W/2-t*.6,-t*.4),(W/2+t*.6,-t*.4),(W/2+t*2.2,.01),(W/2+t*2.2,H+.012),(W/2+t*.4,H+.022),(-W/2-t*.4,H+.022),(-W/2-t*2.2,H+.012)])],.0062)); obs.append(_giro([V((x,0,z)) for x,z in ([(-L/2-t*1.6,.01),(-L/2-t*.4,-t*.4),(L/2+t*.4,-t*.4),(L/2+t*1.6,.01),(L/2+t*1.6,H+.012),(L/2+t*.4,H+.028),(-L/2-t*.4,H+.028),(-L/2-t*1.6,H+.012)])],.0062)); obs+=_nodo((0,0,H+.034)); return unisci(nm,obs)
sassi_oro=lambda:mucchio(1,'Oro grezzo'); lingotti_oro=lambda:lingotti(1,'Lingotti d oro'); botte_acqua=lambda:botte('Barile d acqua',.50,.16,1)
# ---- il carretto a due ruote che fa la spola tra i porti
def _ruota_grande(R=.56,n=12):
    "ruota di carro: mozzo cerchiato, dodici raggi un poco inclinati, sei gavelli, cerchio di ferro inchiodato. Asse lungo Z, fuori è +Z"
    NN=36 if LEG else 72; le,ls,fe=legno(),legno_s(),ferro(); r=random.Random(7); o=[]; ri,ro=R-.078,R-.009; g=6; dish=.035
    for k in range(g): # gavelli con la giunta che si vede
        a0,a1=TAU*k/g+.006,TAU*(k+1)/g-.006; M=NN//g+1; vs=[]; 
        for i in range(M):
            a=a0+(a1-a0)*i/(M-1)
            for rr,z in ((ri+.006,-.03),(ri,-.022),(ri,.022),(ri+.006,.03),(ro-.004,.03),(ro,.024),(ro,-.024),(ro-.004,-.03)): vs.append((math.cos(a)*rr,math.sin(a)*rr,z+dish))
        fs=[(i*8+j,i*8+(j+1)%8,(i+1)*8+(j+1)%8,(i+1)*8+j) for i in range(M-1) for j in range(8)]+[tuple(range(8))[::-1],tuple((M-1)*8+j for j in range(8))]; o.append(norm_(mesh('g',vs,fs,ls,smooth=False)))
    o.append(tornio('c',[(ro,-.030+dish),(R-.001,-.030+dish),(R,-.027+dish),(R,.027+dish),(R-.001,.030+dish),(ro,.030+dish),(ro,-.030+dish)],fe,N=NN))
    o.append(tornio('m',[(.001,-.135),(.058,-.135),(.066,-.12),(.072,-.06),(.090,-.035),(.092,.03),(.078,.05),(.066,.11),(.060,.135),(.001,.135)],ls,N=20 if LEG else 40))
    for z,rr in ((-.115,.0675),(-.052,.079),(.058,.0775),(.118,.0665)): o.append(tornio('f',[(rr-.006,z-.012),(rr+.003,z-.012),(rr+.003,z+.012),(rr-.006,z+.012)],fe,N=20 if LEG else 40))
    for k in range(n):
        a=TAU*(k+.5)/n; c,s=math.cos(a),math.sin(a); o.append(tubo('r',[(c*x,s*x,z) for x,z in ((.075,0),(.20,.008),(.36,.020),(ri+.004,dish))],lambda t:.026-.007*SM(.1,.6,t),le,N=6 if LEG else 14,hint=V((0,0,1)),flat=lambda t:.72,seme=k))
    if not LEG:
        for k in range(24):
            a=TAU*(k+.25)/24; q=tornio('n',[(.001,.0035),(.006,.0025),(.009,0),(.001,-.001)],fe,N=8); q.data.transform(Matrix.Rotation(a,4,'Z')@Matrix.Translation((R,0,dish))@Matrix.Rotation(math.pi/2,4,'Y')); o.append(q)
    return o
def carretto(carico=(),nm='Carretto'):
    """carretto a due ruote del primo Settecento, per un asino o un cavallo: assi di quercia, sponde tenute da ritti, ferri battuti.
    Origine a terra sotto l'asse; avanti è -Y. Cassone 1,25 x 2,10 m, ruote da 1,12 m: le misure del carretto del gioco"""
    r=random.Random(11); fe=ferro(); le,ls=legno(),legno_s(); obs=[]; R=.56; L,W=2.10,1.25; zf=.735; H=.42
    for s in (1,-1): # le due stanghe corrono intere sotto il cassone e si alzano davanti
        P=poi([(s*.42,L/2+.05,.665),(s*.42,0,.665),(s*.42,-L/2,.675),(s*.41,-1.75,.745),(s*.39,-2.45,.845),(s*.365,-3.10,.915)],4); obs.append(tubo('s',P,lambda t:.046-.018*SM(.35,1,t),ls,N=10 if LEG else 20,hint=V((0,0,1)),flat=lambda t:.86,seme=s))
        for y,z in ((-2.62,.868),(-2.95,.901)): # anelli per i finimenti
            obs.append(tornio('a',[(.022,-.012),(.0335,-.012),(.0335,.012),(.022,.012)],fe,N=16)); obs[-1].data.transform(Matrix.Translation((s*(.384 if y>-2.8 else .371),y,z))@Matrix.Rotation(math.pi/2,4,'X'))
        # sostegno: a riposo il carretto senza bestia poggia su due gambe snodate
        obs.append(tubo('g',[(s*.415,-1.42,.70),(s*.425,-1.50,.35),(s*.43,-1.56,.004)],lambda t:.021-.003*t,le,N=8 if LEG else 14)); obs.append(tubo('p',[(s*.415-.05,-1.42,.69),(s*.415+.05,-1.42,.69)],.008,fe,N=8))
    for y in (-.92,.92): obs.append(pezzo('t',(W+.08,.085,.05),ls,.006,(0,y,zf-.055),seme=y,tagli=3))
    obs.append(pezzo('t',(1.18,.11,.085),ls,.008,(0,0,.5775+.0),seme=4,tagli=3)); obs.append(tubo('a',[(-.985,0,R),(.985,0,R)],.027,fe,N=12 if LEG else 20)) # asse di legno con l'anima di ferro
    n=7
    for i in range(n): w=W/n; obs.append(pezzo('f',(w-.005,L-.004,.030),asse(),.003,(-W/2+w*(i+.5),0,zf-.015),seme=i,storto=.001,tagli=6))
    for j in range(2):
        h=H/2; z=zf+h*(j+.5)+.002
        for s in (1,-1): obs.append(pezzo('l',(.030,L,h-.007),asse(),.004,(s*(W/2-.012),0,z),seme=r.random()*9,storto=.002,tagli=7)); obs.append(pezzo('q',(W-.058,.030,h-.007),asse(),.004,(0,s*(L/2-.018),z),seme=r.random()*9,storto=.002,tagli=4))
    for s in (1,-1):
        for y in (-.93,-.02,.93):
            obs.append(pezzo('r',(.052,.070,H+.15),ls,.007,(s*(W/2+.031),y,zf+H/2-.005),seme=y+s,tagli=3)); 
            for z in (zf+.10,zf+.31):
                c=tornio('c',[(.001,.008),(.008,.0065),(.0125,0),(.001,-.001)],fe,N=6 if LEG else 12); c.data.transform(Matrix.Translation((s*(W/2+.057),y,z))@Matrix.Rotation(s*math.pi/2,4,'Y')); obs.append(c)
        for y in (-1,1): # cantonali di ferro che chiudono sponda e testata
            for z in (zf+.09,zf+.32): obs.append(pezzo('k',(.006,.20,.034),fe,.0015,(s*(W/2+.0055),y*(L/2-.21),z),seme=z)); obs.append(pezzo('k',(.17,.006,.034),fe,.0015,(s*(W/2-.10),y*(L/2-.0005),z),seme=z+1))
        obs.append(pezzo('o',(.036,L,.008),fe,.002,(s*(W/2-.012),0,zf+H+.003),seme=s))
    obs.append(pezzo('sed',(W+.02,.30,.034),asse(),.006,(0,-.80,zf+H+.026),seme=8,storto=.001,tagli=5)) # il sedile
    for s in (1,-1):
        q=unisci('Ruota',_ruota_grande(R),Matrix.Rotation(s*math.pi/2,4,'Y')); q.data.transform(Matrix.Translation((s*.795,0,R))); obs.append(q)
        obs.append(pezzo('ac',(.012,.013,.105),fe,.002,(s*.953,0,R+.006),seme=s)) # l'acciarino che tiene la ruota
    # corda arrotolata su un ritto dietro
    obs.append(tubo('c',[(W/2+.031+.050*math.cos(a)+.006*a/6,.93+.058*math.sin(a),zf+H+.02-.007*a/6+.004*math.sin(3*a)) for a in lin(0,TAU*4,40 if LEG else 160)],.0075,corda(),N=6 if LEG else 10))
    for f,at,g in carico: o=f(); obs.append(_ob(o,(at[0],at[1],zf+.0015+at[2]),Quaternion((0,0,1),g)))
    return unisci(nm,obs)
def _posti(f,x=.29,ys=(-.42,.01,.44,.83),z=0,seme=1):
    r=random.Random(seme); return [(lambda k=k:f(k),(s*x+r.uniform(-.012,.012),y+r.uniform(-.008,.008),z),r.uniform(0,TAU)) for k,(y,s) in enumerate((y,s) for y in ys for s in (1,-1))]
def carretto_botti(): return carretto(_posti(lambda k:botte(chiara=k%3==0),ys=(-.42,-.01,.40,.81)),'Carretto con le botti')
def carretto_sacchi(): return carretto(_posti(lambda k:farina(),seme=4),'Carretto con la farina')
def carretto_cotone():
    casse=[(q[0],q[1],0) for q in _posti(lambda k:cassa(),ys=(-.42,.01,.44,.83),seme=2)]
    return carretto(casse+_posti(lambda k:cesto(),z=.322,seme=6),'Carretto con il cotone')
