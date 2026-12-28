# attrezzi e cose in alta definizione, a misura vera. Ogni funzione rende un oggetto con l'origine dove serve a chi lo usa.
# Convenzione degli attrezzi con manico: il manico corre lungo +Z, l'origine è in fondo al manico; la testa guarda verso -Y.
import bpy,bmesh,math,random
from mathutils import Vector as V,Matrix,noise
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
    m=mat('Ferro rovente',(0xff7a20,0xff9a35,0xd8480e),(1,1,1),60,.6); b=m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.22,.03,1); b.inputs['Emission Strength'].default_value=6; return m
cuoio=lambda:mat('Cuoio',(0x6a4a34,0x5a3d2a,0x3c281b),(1,1,1),80,.6,bump=.4)
def mesh(nm,vs,fs,ms,mi=None,smooth=True,posto=None):
    m=bpy.data.meshes.new(nm); m.from_pydata([tuple(v) for v in vs],[],fs); 
    for x in (ms if isinstance(ms,(list,tuple)) else [ms]): m.materials.append(x)
    if mi: m.polygons.foreach_set('material_index',mi)
    a=m.attributes.new('posto','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',[c for v in (posto or vs) for c in v])
    for p in m.polygons: p.use_smooth=smooth
    o=bpy.data.objects.new(nm,m); bpy.context.scene.collection.objects.link(o); return o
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
    P=poi([(0,.62,1.22),(0,.40,1.06),(0,.10,.84),(0,-.20,.58),(0,-.42,.32),(0,-.55,.07)],7); a=tubo('a',P,lambda t:.0175-.002*t,legno(),N=18); obs=[a]
    for (y,z),s in (((.36,1.03),-1),((-.02,.735),1)):
        obs.append(tubo('n',[(0,y,z),(s*.05,y-.02,z+.045),(s*.095,y-.03,z+.09),(s*.135,y-.035,z+.125)],lambda t:.0145+.002*t,legno(),N=14))
    c=[]; L=.84
    for i in range(33):
        t=i/32; c.append((t,0))
    vs=[];fs=[];M=8
    for i in range(41):
        t=i/40; x=-L*t; y=-.55-.165*math.sin(t*2.0)*1.0+.20*t*t; w=.062*(1-t**3)**.6+.002; dy=1
        for j in range(M+1): q=j/M; vs.append(V((x,y-w*(1-q),.028+.010*q**2+.004*(1 if j==M else 0)+.02*t)))
    fs=[(i*(M+1)+j,(i+1)*(M+1)+j,(i+1)*(M+1)+j+1,i*(M+1)+j+1) for i in range(40) for j in range(M)]
    b=mesh('l',vs,fs,[ferro(),filo()],[1 if j<3 else 0 for i in range(40) for j in range(M)]); s=b.modifiers.new('s','SOLIDIFY'); s.thickness=.003; bpy.context.view_layer.objects.active=b; bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); obs.append(b)
    obs.append(tubo('g',[(0,-.52,.13),(0,-.545,.08),(-.02,-.56,.045),(-.06,-.57,.036)],lambda t:.011+.003*t,ferro(),N=12)); return unisci('Falce',obs)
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
    x=unisci('c',[c,f],Matrix.Translation((0,0,1.13))@Matrix.Rotation(math.pi/2,4,'X')); return unisci('Mestolo',[h,g,x])
def canna_pesca():
    h=tubo('m',[(0,-.05*(t**2.4),3.0*t) for t in lin(0,1,30)],lambda t:.0135*(1-t)+.0028,mat('Canna di bambù',(0xb8975a,0xa38348,0x7a5c30),(5,5,1),50,.45),N=14,flat=lambda t:1)
    for v in h.data.vertices: 
        k=math.exp(-(((v.co.z*5.2)%1-.5)/.05)**2); v.co.x*=1+.10*k
    return unisci('Canna da pesca',[h])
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
    for s in (1,-1): obs.append(tubo('c',[(s*.445,0,.045),(s*.445,.024,.02),(s*.445,0,-.008),(s*.445,-.024,.02),(s*.445,0,.045)],.0058,corda(),N=10)); obs.append(tubo('c',[(s*.445,0,z) for z in lin(-.005,-.20,8)],.0055,corda(),N=10)); obs.append(tubo('g',poi([(s*.445,0,-.19),(s*.445,.014,-.215),(s*.445,.012,-.24),(s*.445,-.004,-.246),(s*.445,-.012,-.232)],5),.0042,ferro(),N=8))
    return unisci('Giogo',obs)
def carriola():
    """carriola di legno del Settecento. Origine a terra tra le mani; le stanghe vanno verso -Y; le impugnature a z .60 quando è alzata"""
    obs=[]; w=.255; H=.60; yr=-1.30; R=.215
    for s in (1,-1):
        P=poi([(s*(w+.015),.07,H),(s*(w+.015),-.12,H-.012),(s*w,-.45,.50),(s*(w-.06),-.9,.36),(s*.075,yr-.02,R)],6); obs.append(tubo('s',P,lambda t:.0165+.007*SM(.1,.25,t),legno(),N=16))
        obs.append(pezzo('g',(.035,.045,.40),legno_s(),.005,(s*(w+.0),-.42,.30),seme=s+2))
    for i in range(5): obs.append(pezzo('f',(.40-.03*i,.115,.018),asse(),.004,(0,-.46-.12*i,.522-.047*i),seme=i,rot=None))
    q=math.radians(-21); 
    from mathutils import Euler
    for s in (1,-1): obs.append(pezzo('l',(.018,.66,.20),asse(),.005,(s*.215,-.70,.555),Euler((math.radians(21),math.radians(s*-14),math.radians(s*3))),seme=s+5,tagli=6))
    obs.append(pezzo('t',(.32,.018,.25),asse(),.005,(0,-1.02,.47),Euler((math.radians(-24),0,0)),seme=9))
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
        if t>.93: rx=.03+.05*(t-.93)/.07; rz=.028+.02*(t-.93)/.07
        for i in range(N): a=TAU*i/N; g=1+.03*noise.noise(V((math.cos(a)*2,y*9,math.sin(a)*2+seme)))+.02*math.sin(a*9+seme)*SM(.70,.93,t); vs.append(V((math.copysign(abs(math.cos(a))**.85,math.cos(a))*rx*g,y,zc+math.copysign(abs(math.sin(a))**.8,math.sin(a))*rz*g)))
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
