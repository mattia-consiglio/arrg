import bpy,bmesh,os,math,numpy as np,random
from mathutils import Vector as V,noise
from mathutils.bvhtree import BVHTree
import sys; sys.path.insert(0,os.path.abspath('tools')); from gente import chi; C=chi()
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/3_passo.blend'))
sc=bpy.context.scene; body=bpy.data.objects['Corpo']; rig=bpy.data.objects['Scheletro']; me=body.data
sc.frame_set(1)
# il piede è un pezzo solo: il tallone non segue il polpaccio, e si piega dove si piega la suola
for s in ('_l','_r'):
    vg=body.vertex_groups; F_,B_,C_=vg['foot'+s].index,vg['ball'+s].index,vg['calf'+s].index; by=rig.data.bones['foot'+s].tail_local.y
    for v in me.vertices:
        if v.co.x*(1 if s=='_l' else -1)<=0 or v.co.z>.13: continue
        w={g.group:g.weight for g in v.groups}; q=min(1,max(0,(v.co.z-.07)/.06)); q=q*q*(3-2*q); calf=w.get(C_,0)*q; k=min(1,max(0,.5+(by-v.co.y)/.045)) if v.co.z<.09 else 0
        for g in list(w): vg[g].remove([v.index])
        vg[C_].add([v.index],calf,'REPLACE'); vg[F_].add([v.index],(1-calf)*(1-k),'REPLACE'); vg[B_].add([v.index],(1-calf)*k,'REPLACE')
# pettorali meno sporgenti: sotto la stoffa sembravano un seno
S01=lambda x:(lambda q:q*q*(3-2*q))(min(1,max(0,x)))
for v in me.vertices:
    c=v.co
    if c.y<-.03 and abs(c.x)<.19: c.y+=.017*S01((c.z-1.13)/.05)*S01((1.33-c.z)/.09)*S01((abs(c.x)-.005)/.04)*S01((.185-abs(c.x))/.06)*S01((-.03-c.y)/.04)
me.update()
GN=[g.name for g in body.vertex_groups]; W=[{GN[g.group]:g.weight for g in v.groups} for v in me.vertices]
P=[v.co.copy() for v in me.vertices]; NR=[v.normal.copy() for v in me.vertices]
bv=BVHTree.FromPolygons(P,[p.vertices for p in me.polygons])
arm=lambda w:sum(x for n,x in w.items() if n.startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb')))
def link(name,verts,faces,uv=None):
    m=bpy.data.meshes.new(name); m.from_pydata(verts,[],faces); m.update(); o=bpy.data.objects.new(name,m); sc.collection.objects.link(o)
    for p in m.polygons: p.use_smooth=True
    if uv:
        l=m.uv_layers.new(name='UV')
        for p in m.polygons:
            for k,li in enumerate(p.loop_indices): l.data[li].uv=uv(p,k)
    return o
def weights(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    for g in GN: 
        if g not in o.vertex_groups: o.vertex_groups.new(name=g)
    d=o.modifiers.new('t','DATA_TRANSFER'); d.object=body; d.use_vert_data=True; d.data_types_verts={'VGROUP_WEIGHTS'}; d.vert_mapping='POLYINTERP_NEAREST'
    bpy.ops.object.modifier_apply(modifier='t')
    a=o.modifiers.new('Armature','ARMATURE'); a.object=rig; a.use_deform_preserve_volume=True
def group(o,name,f):
    g=o.vertex_groups.new(name=name)
    for v in o.data.vertices:
        w=f(v.co,v.index)
        if w>0: g.add([v.index],w,'REPLACE')

B=rig.data.bones; J=lambda n:(B[n].head_local.copy(),B[n].tail_local.copy())
SM=lambda x:(lambda q:q*q*(3-2*q))(min(1,max(0,x)))
sm=lambda r,k:[sum(r[(i+j)%len(r)] for j in range(-k,k+1))/(2*k+1) for i in range(len(r))]
# --- un capo dal corpo gonfiato: g(p,braccio)>0 si taglia via, off(p,braccio) è l'aria sotto la stoffa
def capo(name,zlo,g,off,sleeve=None,it=260,inflate=.0):
    bm=bmesh.new(); bm.from_mesh(me); dl=bm.verts.layers.deform.verify(); AI={i for i,n in enumerate(GN) if n.startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))}
    def cut(co,no,sel): bmesh.ops.bisect_plane(bm,geom=sel,plane_co=co,plane_no=no,clear_outer=True)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>1.5 or v.co.z<zlo-.12],context='VERTS')
    if sleeve is not None:
        for s in ('_l','_r'):
            a_,b_=J('lowerarm'+s); d=(b_-a_).normalized(); sg=1 if s=='_l' else -1; u0=J('upperarm'+s)[0]
            vs_={v for v in bm.verts if v.co.x*sg>.2 and (v.co-a_).dot(d)>-.25 and sum(w for i,w in v[dl].items() if i in AI)>.5}; f=[x for x in bm.faces if all(v in vs_ for v in x.verts)]; es={e for x in f for e in x.edges}
            cut(a_+d*sleeve,d,list(vs_)+list(es)+f)
    cut(V((0,0,zlo)),V((0,0,-1)),list(bm.verts)+list(bm.edges)+list(bm.faces))
    aw={v:sum(w for i,w in v[dl].items() if i in AI) for v in bm.verts}
    for _ in range(3): aw={v:.5*aw[v]+.5*sum(aw[e.other_vert(v)] for e in v.link_edges)/max(1,len(v.link_edges)) for v in bm.verts}
    gv={v:g(v.co,aw[v]) for v in bm.verts}; new=[]
    for e in list(bm.edges):
        a_,b_=e.verts
        if (gv[a_]>0)!=(gv[b_]>0):
            k=gv[a_]/(gv[a_]-gv[b_]); _,nv=bmesh.utils.edge_split(e,a_,min(.96,max(.04,k))); gv[nv]=0; new.append(nv)
    bmesh.ops.connect_verts(bm,verts=new); ns=set(new); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in ns and gv.get(v,0)>0],context='VERTS')
    bm.verts.ensure_lookup_table(); seen=set(); best=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; comp=[]; seen.add(v)
        while st:
            x=st.pop(); comp.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        if len(comp)>len(best): best=comp
    bs=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in bs],context='VERTS'); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    m=bpy.data.meshes.new(name); bm.to_mesh(m); bm.free(); o=bpy.data.objects.new(name,m); sc.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    for x in GN: o.vertex_groups.new(name=x)
    s=o.modifiers.new('s','SUBSURF'); s.levels=1; s.subdivision_type='SIMPLE'; bpy.ops.object.modifier_apply(modifier='s')
    m=o.data; n=len(m.vertices); X0=np.array([v.co for v in m.vertices]); E=np.array([e.vertices for e in m.edges]); cnt=np.bincount(E.ravel(),minlength=n).astype(float)
    ek={tuple(sorted(e.vertices)):i for i,e in enumerate(m.edges)}; bct=np.zeros(len(m.edges),int)
    for p in m.polygons:
        for k in p.edge_keys: bct[ek[tuple(sorted(k))]]+=1
    eb=E[bct==1]; bc=np.bincount(eb.ravel(),minlength=n).astype(float); border=bc>0
    def lap(X):
        S=np.zeros_like(X); np.add.at(S,E[:,0],X[E[:,1]]); np.add.at(S,E[:,1],X[E[:,0]]); S/=cnt[:,None]
        Bb=np.zeros_like(X); np.add.at(Bb,eb[:,0],X[eb[:,1]]); np.add.at(Bb,eb[:,1],X[eb[:,0]]); S[border]=Bb[border]/bc[border][:,None]; return S
    aw=np.array([sum(q.weight for q in v.groups if GN[q.group].startswith(('upperarm','lowerarm','hand'))) for v in m.vertices]); N0=np.array([v.normal for v in m.vertices])
    for _ in range(12): N0=lap(N0)*.5+N0*.5; aw=(lap(aw[:,None])*.5+aw[:,None]*.5)[:,0]
    N0/=np.linalg.norm(N0,axis=1)[:,None]; of=np.array([off(V(x),a) for x,a in zip(X0,aw)]); X=X0+N0*of[:,None]
    for _ in range(it):
        X=X+(lap(X)-X)*np.where(border,.25,.6)[:,None]; sd=((X-X0)*N0).sum(1); X+=N0*np.clip(of-sd,0,None)[:,None]
        X[border]+=(X0+N0*of[:,None]-X)[border]*.15
    m.vertices.foreach_set('co',X.ravel()); m.update()
    for p in m.polygons: p.use_smooth=True
    # mappa a cilindro, in metri: busto attorno a z, maniche attorno al braccio
    l=m.uv_layers.new(name='UV')
    for p in m.polygons:
        ar=np.mean([aw[i] for i in p.vertices])>.55; cs=[V(X[i]) for i in p.vertices]
        if ar:
            s='_l' if cs[0].x>0 else '_r'; a0=J('upperarm'+s)[0]; ax_=(J('lowerarm'+s)[1]-a0).normalized(); e1=ax_.cross(V((0,1,0))).normalized(); e2=ax_.cross(e1); q=[((c-a0).dot(e1),(c-a0).dot(e2),(c-a0).dot(ax_)) for c in cs]; an=[math.atan2(y,x) for x,y,_ in q]; R_=.075; hh=[z for _,_,z in q]
        else: an=[math.atan2(c.x,-(c.y+.02)) for c in cs]; R_=.17; hh=[c.z for c in cs]
        if max(an)-min(an)>math.pi: an=[a+math.tau if a<0 else a for a in an]
        for li,a,h in zip(p.loop_indices,an,hh): l.data[li].uv=(a*R_,h)
    # i pesi si prendono dalla pelle da cui il punto è nato: gonfiato, il fianco finirebbe più vicino al braccio
    if C: m.vertices.foreach_set('co',X0.ravel()); m.update()
    weights(o); m.vertices.foreach_set('co',X.ravel()); m.update(); return o,X,aw,border
# --- camicia di lino: larga, scollo tondo con lo spacco davanti, maniche rimboccate sotto il gomito
SLIT=1.225
def gs(p,a):
    neck=p.z-(1.437+.33*p.y+2.2*p.x*p.x); slit=(.004+.03*SM((p.z-SLIT)/.2)-abs(p.x)) if p.y<0 and p.z>SLIT else -1
    return max(neck,slit) if abs(p.x)<.16 and a<.4 else -1
def braccio(p): # 0 alla spalla, 1 al gomito
    s='_l' if p.x>0 else '_r'; a_,b_=J('upperarm'+s); d=b_-a_; return min(1.3,max(0,(p-a_).dot(d)/d.dot(d)))
def dritto(p): # sotto i pettorali la stoffa scende dritta, non rientra
    return .005*SM((-.02-p.y)/.05)*SM((p.z-1.03)/.06)*SM((1.19-p.z)/.06)
def distal(c): s='_l' if c.x>0 else '_r'; a,b=J('lowerarm'+s); return (c-a).dot((b-a).normalized())
def os_(p,a): return (.004+.006*SM((p.z-1.03)/.05) if a<.3 else .010)+a*(.004+.017*SM((braccio(p)-.25)/.75))-a*.007*SM(distal(p)/.06)+(1-a)*((.010-.004*SM((abs(p.x)-.09)/.07))*SM((p.z-1.03)/.09)*SM((1.40-p.z)/.16)+.003+dritto(p))
shirt,XS,aw,brd=capo('Camicia',1.010,gs,os_,sleeve=C.get('manica',.075),it=900)
fa={}
def distal(c): s='_l' if c.x>0 else '_r'; a,b=J('lowerarm'+s); return (c-a).dot((b-a).normalized())
def solo_braccio(o,quanto): # la manica rimboccata segue solo il braccio, mai il fianco che le sta accanto
    br={g.index for g in o.vertex_groups if g.name.startswith(('upperarm','lowerarm'))}
    for v in o.data.vertices:
        k_=quanto(v)
        if k_<=0: continue
        s='_l' if v.co.x>0 else '_r'; W_={g.group:g.weight for g in v.groups if g.group<len(GN)}; tt=sum(w for i,w in W_.items() if i in br); up=o.vertex_groups['upperarm'+s].index
        if tt<1e-4: W2={up:1.}
        else: W2={i:w/tt for i,w in W_.items() if i in br}
        for i in set(W_)|set(W2): o.vertex_groups[i].add([v.index],W_.get(i,0)*(1-k_)+W2.get(i,0)*k_,'REPLACE')
group(shirt,'fermo',lambda c,i:1 if c.z<1.035 and abs(c.x)<.22 and aw[i]<.5 else (1 if aw[i]>.5 and brd[i] else .62 if aw[i]>.5 and distal(c)>.05 and not C else .72 if C and aw[i]>.5 and distal(c)>-.09 else .6 if brd[i] and c.z>1.34 else (.4 if aw[i]>.5 else .5 if c.z>1.37 else .3))); print('camicia',len(XS),XS.min(0),XS.max(0))
# risvolto della manica: tre giri di lino arrotolato
for s in ('_l','_r'):
    a_,b_=J('lowerarm'+s); d=(b_-a_).normalized(); e1=d.cross(V((0,1,0))).normalized(); e2=d.cross(e1); sg=1 if s=='_l' else -1; AA=96; prof=[]
    ed=[V(XS[i]) for i in range(len(XS)) if brd[i] and aw[i]>.5 and XS[i][0]*sg>0]; ce=sum(ed,V())/len(ed)
    def rad(q): # raggio del bordo della manica in quella direzione
        w=[((v-ce).dot(e1),(v-ce).dot(e2)) for v in ed]; b=min(w,key=lambda x:abs((math.atan2(x[1],x[0])-q+math.pi)%math.tau-math.pi)); return math.hypot(*b)
    rr=sm([rad(2*math.pi*i/AA-math.pi) for i in range(AA)],5); vs=[]; KK=22
    for k in range(KK+1):
        t=k/KK; h=(-.026+.05*t)
        for i in range(AA):
            q=2*math.pi*i/AA-math.pi; roll=.0035*abs(math.sin(t*math.pi*3+.5*math.sin(q*2))); rnd_=.0075*math.sqrt(max(0,1-(2*t-1)**6)); wv=.0012*math.sin(q*9+t*5)
            r=rr[i]-.0005+roll+rnd_+wv-(.012*SM((t-.93)/.07)); vs.append(ce+d*h+(e1*math.cos(q)+e2*math.sin(q))*r)
    fs=[(k*AA+i,k*AA+(i+1)%AA,(k+1)*AA+(i+1)%AA,(k+1)*AA+i) for k in range(KK) for i in range(AA)]
    o=link('Risvolto'+s,vs,fs,lambda p,k:((p.vertices[k]%AA)/AA*.42,(p.vertices[k]//AA)/KK*.07)); weights(o)
    if C: solo_braccio(o,lambda v:1)
if C:
    MA=C.get('manica',.075); g_=body.vertex_groups.new(name='in manica')
    for v in body.data.vertices:
        w_=sum(q.weight for q in v.groups if q.group<len(GN) and GN[q.group].startswith(('upperarm','lowerarm')))
        if w_>.75 and braccio(v.co)>.32 and distal(v.co)<MA-.045: g_.add([v.index],1,'REPLACE')
# colletto basso, in piedi, aperto davanti
vs=[]; AA=120; KK=8; bvS=BVHTree.FromPolygons([V(x) for x in XS],[tuple(p.vertices) for p in shirt.data.polygons])
top=[(math.atan2(XS[i][0],XS[i][1]+.005),V(XS[i])) for i in range(len(XS)) if brd[i] and XS[i][2]>1.36 and aw[i]<.5 and (abs(XS[i][0])>.028 or XS[i][1]>0)]; top.sort(key=lambda x:x[0]); an=np.array([x[0] for x in top]); tp=np.array([x[1] for x in top])
for k in range(KK+1):
    t=k/KK
    for i in range(AA+1):
        q=an[0]+(an[-1]-an[0])*i/AA; w=np.exp(-((an-q)/.07)**2); p=V((tp*w[:,None]).sum(0)/w.sum()); o_=V((p.x,p.y+.005,0)).normalized(); vs.append(p+V((0,0,-.003+.019*t))+o_*(.0015-.004*t))
fs=[(k*(AA+1)+i,k*(AA+1)+i+1,(k+1)*(AA+1)+i+1,(k+1)*(AA+1)+i)[::-1] for k in range(KK) for i in range(AA)]
col=link('Colletto',vs,fs,lambda p,k:((p.vertices[k]%(AA+1))/AA*.4,(p.vertices[k]//(AA+1))/KK*.02)); weights(col)
# --- gilet di lana, senza maniche, aperto davanti
def giro(p): # quanto un punto sta dentro il giromanica: profondo sotto l'ascella, stretto sulla spalla
    s='_l' if p.x>0 else '_r'; a_,b_=J('upperarm'+s); d=(b_-a_).normalized(); q=p-a_; q=q-d*max(0,q.dot(d)); return .052+.098*SM((1.36-p.z)/.14)-q.length
def gg(p,a):
    front=(.034+.03*SM((1.2-p.z)/.3)+.03*SM((p.z-1.24)/.12)-abs(p.x)) if p.y<.02 else -1
    return max((a-.36)*.1,giro(p) if p.z>1.0 else -1,front,p.z-(1.425+.3*p.y+2.*p.x*p.x) if abs(p.x)<.13 else -1)
def og(p,a): return .010+(.012-.006*SM((abs(p.x)-.09)/.07))*SM((p.z-1.02)/.09)*SM((1.40-p.z)/.16)+dritto(p)+.026*SM((1.08-p.z)/.07)+.010
GIL=C.get('gilet',1)
if GIL: gil,XG,awg,bg=capo('Gilet',.845,gg,og,it=700)
if GIL: group(gil,'fermo',lambda c,i:.75 if c.z>1.375 else (.45 if c.z>1.33 else .06 if c.z>1.2 else 0)); print('gilet',len(XG),XG.min(0),XG.max(0))
# --- calzoni larghi: due metà cucite al centro, cavallo e gambe a tubo
A,M_,KC,KL=56,20,24,46; ZT,ZC,ZB=1.04,.775,.37
def torso(z,a):
    d=V((math.sin(a),-math.cos(a),0)); c=V((0,-.02,z)); h=bv.ray_cast(c+d*.6,-d)
    while h[0] and arm(W[me.polygons[h[2]].vertices[0]])>.3: h=bv.ray_cast(h[0]-d*.004,-d)
    return (h[0]-c).dot(d) if h[0] else .1
def halves(sg):
    G={}; seq=[]
    return G
vid={}; vs=[]
def put(k,p): vid[k]=len(vs); vs.append(p)
hipmax=[max(torso(z,math.pi*i/A) for z in (.98,.94,.9,.86,.83)) for i in range(A+1)]; hipmax=[sum(hipmax[max(0,min(A,i+j))] for j in range(-3,4))/7 for i in range(A+1)]
wst=[torso(ZT-.012,math.pi*i/A) for i in range(A+1)]; wst=[sum(wst[max(0,min(A,i+j))] for j in range(-2,3))/5 for i in range(A+1)]
def trunk(k,i):
    t=k/KC; z=ZT-(ZT-ZC)*t; a=math.pi*i/A; dz=max(0,ZT-.03-z); w=SM(dz/.13); r=wst[i]+.011+(hipmax[i]+.03-wst[i]-.011)*w
    pleat=(.0025+.0125*SM(dz/.12))*math.sin(a*19+1.2*math.sin(a*3))*(math.sin(a)**.5 if 0<i<A else 0)
    return V((math.sin(a)*(r+pleat),-.02-math.cos(a)*(r+pleat),z))
LG={'_l':(J('thigh_l'),J('calf_l'))}
def legc(z):
    (h,k),(k2,an_)=LG['_l']
    return h.lerp(k,(h.z-z)/(h.z-k.z)) if z>k.z else k.lerp(an_,(k.z-z)/(k.z-an_.z))
NL=A+M_
for sg in (1,-1):
    for k in range(KC+1):
        for i in range(A+1):
            p=trunk(k,i)
            if i in(0,A):
                if sg==1: put(('m',k,i),V((0,p.y,p.z)))
                vid[(sg,k,i)]=vid[('m',k,i)]
            else: put((sg,k,i),V((p.x*sg,p.y,p.z)))
    F_,B_=trunk(KC,0),trunk(KC,A)
    for m_ in range(1,M_): # cavallo: dalla cucitura dietro a quella davanti
        if sg==1: t=m_/M_; put(('c',m_),V((0,B_.y+(F_.y-B_.y)*t,ZC-.035*math.sin(math.pi*t)**.7)))
        vid[(sg,KC,A+m_)]=vid[('c',m_)]
    row0=[V((abs(vs[vid[(sg,KC,i)]].x),*vs[vid[(sg,KC,i)]][1:])) for i in range(NL)]; c0=sum(row0,V())/NL; an0=[math.atan2(p.x-c0.x,-(p.y-c0.y)) for p in row0]
    for k in range(1,KL+1):
        t=k/KL; z=ZC-(ZC-ZB)*t; c=legc(z); e=SM(t/.45)
        for i in range(NL):
            q=an0[i]+(math.tau*i/NL-.35-an0[i]+(math.tau if an0[i]>math.tau*i/NL-.35+math.pi else -math.tau if an0[i]<math.tau*i/NL-.35-math.pi else 0))*e*.6
            r=C.get('gamba',.098 if C else .108)+(.004*t-.020*SM((t-.45)/.55) if C else .006*t); wv=.0115*SM(t/.3)*math.sin(q*13+1.1*math.sin(q*2)+t*1.5)+.006*math.sin(q*3)
            tgt=V((c.x+.004+math.sin(q)*(r*.98+wv),c.y-.004-math.cos(q)*(r*1.12+wv),z)); src=row0[i]+V(((c.x-c0.x)*t,0,z-row0[i].z)); p=src.lerp(tgt,e); p.x=max(p.x,.0045+.01*t); put((sg,KC+k,i),V((p.x*sg,p.y,p.z)))
fs=[];uvq=[]
for sg in (1,-1):
    for k in range(KC):
        for i in range(A): q=[(k,i),(k+1,i),(k+1,i+1),(k,i+1)]; q=q if sg==1 else q[::-1]; fs.append(tuple(vid[(sg,)+x] for x in q)); uvq.append([(x[1]/NL*.85*sg,-x[0]/KC*.27) for x in q])
    for k in range(KC,KC+KL):
        for i in range(NL): q=[(k,i),(k+1,i),(k+1,i+1),(k,i+1)]; q=q if sg==1 else q[::-1]; fs.append(tuple(vid[(sg,x[0],x[1]%NL)] for x in q)); uvq.append([(x[1]/NL*.85*sg,-.27-(x[0]-KC)/KL*.37) for x in q])
cal=link('Calzoni',vs,fs); l=cal.data.uv_layers.new(name='UV')
for p,u in zip(cal.data.polygons,uvq):
    for li,x in zip(p.loop_indices,u): l.data[li].uv=x
# mai dentro il corpo alla partenza
for v in cal.data.vertices:
    for _ in range(8):
        h=bv.find_nearest(v.co); 
        if (v.co-h[0]).dot(h[1])<.005: v.co=h[0]+h[1]*.0062
        else: break
weights(cal)
# ogni gamba dei calzoni segue la sua coscia, mai l'altra
for v in cal.data.vertices:
    w={GN[g.group]:g.weight for g in v.groups if g.group<len(GN)}
    for n_ in ('thigh','calf','foot','ball'):
        l_,r_=w.get(n_+'_l',0),w.get(n_+'_r',0); tt=l_+r_
        if tt==0: continue
        k_=SM(.5+v.co.x/.03); cal.vertex_groups[n_+'_l'].add([v.index],tt*k_,'REPLACE'); cal.vertex_groups[n_+'_r'].add([v.index],tt*(1-k_),'REPLACE')
CV=float(os.environ.get('CV','0')); zt={v.index for v in cal.data.vertices if v.co.z>ZT-.036}; OR=min(v.co.z for v in cal.data.vertices)+.05; ETA=bool(os.environ.get('GENTE')) and bool(__import__('gente').chi().get('eta')); group(cal,'fermo',lambda c,i:1 if i in zt else .80 if ETA and c.z<OR else SM((CV-abs(c.x))/.035)*SM((c.z-.60)/.07)*SM((.90-c.z)/.07))
hem=[V(vs[vid[(1,KC+KL,i)]]) for i in range(NL)]; print('calzoni',len(vs),'orlo di una gamba m',round(sum((hem[i]-hem[(i+1)%NL]).length for i in range(NL)),3))
# cintura cucita, chiusa davanti da due bottoni
vs=[]; AA=200; KK=10; full=lambda a:(lambda f:wst[int(f)]*(1-f%1)+wst[min(A,int(f)+1)]*(f%1))(abs((a+math.pi)%math.tau-math.pi)/math.pi*A*.99999)
for k in range(KK+1):
    t=k/KK; e=1-(2*t-1)**8
    for i in range(AA): a=math.tau*i/AA; r=full(a)+.0145+.0035*e+.0012*SM((.12-abs(a if a<math.pi else a-math.tau))/.02); vs.append((math.sin(a)*r,-.02-math.cos(a)*r,ZT+.004-.043*t))
fs=[(k*AA+i,(k+1)*AA+i,(k+1)*AA+(i+1)%AA,k*AA+(i+1)%AA) for k in range(KK) for i in range(AA)]
o=link('Cintura',vs,fs,lambda p,k:((p.vertices[k]%AA)/AA*.85,(p.vertices[k]//AA)/KK*.045)); weights(o)
# --- calze di lana sopra il ginocchio
bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),plane_co=V((0,0,.545)),plane_no=V((0,0,1)),clear_outer=True)
m=bpy.data.meshes.new('Calze'); bm.to_mesh(m); bm.free(); sk=bpy.data.objects.new('Calze',m); sc.collection.objects.link(sk)
for x in GN: sk.vertex_groups.new(name=x)
for v,nn in zip(m.vertices,[v.normal.copy() for v in m.vertices]): v.co+=nn*.0028
for p in m.polygons: p.use_smooth=True
l=m.uv_layers.get('UV') or m.uv_layers.new(name='UV')
for p in m.polygons:
    c=legc(p.center.z); an=[math.atan2(abs(m.vertices[i].co.x)-c.x,-(m.vertices[i].co.y-c.y)) for i in p.vertices]; an=[a+math.tau if a<0 and max(an)-min(an)>math.pi else a for a in an]
    for li,i,a in zip(p.loop_indices,p.vertices,an): l.data[li].uv=(a*.055,m.vertices[i].co.z)
a=sk.modifiers.new('Armature','ARMATURE'); a.object=rig; a.use_deform_preserve_volume=True
# --- berretto a maglia, bordo rialzato di 4 cm
HC=V((0,-.045,1.575)); AZ=240
def headr(d): h=bv.ray_cast(HC+d*.5,-d); return (h[0]-HC).length if h[0] else .1
def edgez(a): return 1.605-.028*(1-math.cos(a))/2 # fronte più alta della nuca
def cap(name,EL,lo,air,fold):
    Rg=np.zeros((EL+1,AZ)); D=[[None]*AZ for _ in range(EL+1)]
    for k in range(EL+1):
        for i in range(AZ):
            a=2*math.pi*i/AZ; hz=V((math.sin(a),-math.cos(a),0)); l_=math.atan2(edgez(a)-HC.z+lo[0],.1); hi_=lo[1](a); el=hi_+(l_-hi_)*k/EL; d=hz*math.cos(el)+V((0,0,math.sin(el))); D[k][i]=d; Rg[k,i]=headr(d)
    base=Rg.copy()
    for _ in range(60): g=(np.roll(Rg,1,1)+np.roll(Rg,-1,1)+np.vstack([Rg[:1],Rg[:-1]])+np.vstack([Rg[1:],Rg[-1:]]))/4; Rg=np.maximum(g,base+air)
    vs=[HC+D[k][i]*(Rg[k,i]+fold(k/EL,2*math.pi*i/AZ)) for k in range(EL+1) for i in range(AZ)]
    fs=[(k*AZ+i,(k+1)*AZ+i,(k+1)*AZ+(i+1)%AZ,k*AZ+(i+1)%AZ) for k in range(EL) for i in range(AZ)]
    o=link(name,vs,fs,lambda p,k:((p.vertices[k]%AZ+(AZ if max(p.vertices[j]%AZ for j in range(4))==AZ-1 and p.vertices[k]%AZ==0 else 0))/AZ*.6,-(p.vertices[k]//AZ)/EL*.16)); g=o.vertex_groups.new(name='Head'); g.add(range(len(vs)),1,'REPLACE'); x=o.modifiers.new('Armature','ARMATURE'); x.object=rig; return o
def crown(t,a): # la punta è molle e cade un poco indietro
    q=1-t; back=.5-.5*math.cos(a); return .016*q**1.5*(.5+1.1*back)+.003*math.sin(a*4+q*5)*q*(1-q)*4+.0022*math.sin(a*9+2*math.sin(a*2))*t*(1-t)*3
TIPO=C.get('cappello','berretto'); TOP=max(v.co.z for v in me.vertices)
def largo(name,tesa,alto,cupola,piega,stretto=.94): # cappelli a tesa: la cupola in "Berretto", la tesa in "Bordo"
    R0=[]
    for i in range(AZ):
        a=2*math.pi*i/AZ; hz=V((math.sin(a),-math.cos(a),0)); b_=0
        for dz in (0,.012,.025): c_=V((0,-.045,edgez(a)+dz)); h=bv.ray_cast(c_+hz*.4,-hz); b_=max(b_,(h[0]-c_).length if h[0] else .08)
        R0.append(b_+.006)
    R0=sm(sm(R0,8),8); zt=TOP+alto; pr=[(0,0)]+[(t_,0) for t_ in ()]; vs=[]; K=34; hz_=lambda a:V((math.sin(a),-math.cos(a),0))
    for k in range(K+1):
        t=k/K
        for i in range(AZ):
            a=2*math.pi*i/AZ; e=cupola; s_=t*math.pi/2; r=R0[i]*(1-(1-stretto)*math.sin(s_))*max(0,math.cos(s_))**(2/e); z=edgez(a)+(zt-edgez(a))*math.sin(s_)**(2/e); vs.append(V((0,-.045,z))+hz_(a)*r)
    def out(o): g=o.vertex_groups.new(name='Head'); g.add(range(len(o.data.vertices)),1,'REPLACE'); x=o.modifiers.new('Armature','ARMATURE'); x.object=rig
    uvc=lambda n_,s1,s2:(lambda p,k:((p.vertices[k]%AZ+(AZ if max(p.vertices[j]%AZ for j in range(4))==AZ-1 and p.vertices[k]%AZ==0 else 0))/AZ*s1,(p.vertices[k]//AZ)/n_*s2))
    out(link('Berretto',vs,[(k*AZ+i,k*AZ+(i+1)%AZ,(k+1)*AZ+(i+1)%AZ,(k+1)*AZ+i) for k in range(K) for i in range(AZ)],uvc(K,.6,.17)))
    vs=[]; K=26; TH=.0034; giro_=[(j/K,0) for j in range(K+1)]+[(j/K,1) for j in range(K,-1,-1)]
    for t,su in giro_:
        for i in range(AZ): a=2*math.pi*i/AZ; r,z=piega(t,a,tesa); vs.append(V((0,-.045,edgez(a)+z+.002+TH*su))+hz_(a)*(R0[i]-.0035+r))
    n_=len(giro_); out(link('Bordo',vs,[(k*AZ+i,(k+1)*AZ+i,(k+1)*AZ+(i+1)%AZ,k*AZ+(i+1)%AZ) for k in range(n_-1) for i in range(AZ)],uvc(n_-1,.9,2*tesa)))
def tesa_molle(t,a,w): return t*w,-.016*t*t-.007*t+.007*t*t*math.sin(a*3+1)+.003*t*math.sin(a*5)
def tesa_tonda(t,a,w): return t*w,.004*t+.010*t*t*(.5-.5*math.cos(2*a))+.003*t*math.sin(a*3+.6)
def tre_punte(t,a,w): # tesa rialzata su tre lati, una punta davanti
    q=.5-.5*math.cos(3*a); q=q**.62; w_=w*(1.12-.22*q); e=math.radians(12+76*q); l0=.017; L=t*w_; 
    if L<l0: return L*math.cos(e*L/l0*.5),L*math.sin(e*L/l0*.5)
    return l0*math.cos(e*.5)+(L-l0)*math.cos(e),l0*math.sin(e*.5)+(L-l0)*math.sin(e)
if TIPO=='paglia': largo('paglia',.092,.020,3.4,tesa_molle)
elif TIPO=='feltro': largo('feltro',.070,.018,2.5,tesa_tonda)
elif TIPO=='tricorno': largo('tricorno',.098,.012,2.3,tre_punte)
elif TIPO=='fazzoletto':
    cap('Berretto',80,(0,lambda a:math.pi/2),.0050,lambda t,a:.0035*max(0,math.sin(a*5+3*math.sin(a)+t*4))*t*(1-t)*4*(.3+.7*(.5-.5*math.cos(a))))
    cap('Bordo',26,(-.0015,lambda a:math.atan2(edgez(a)-HC.z+.024,.094)),.0085,lambda t,a:.003*math.sqrt(max(0,1-(2*t-1)**6))-.0035*(1-max(0,1-(2*t-1)**10))+.0012*math.sin(t*9+a*2))
    vs=[];fs=[];uvn=[]; kb=V((0,0,edgez(math.pi)+.010)); h=bv.ray_cast(kb+V((0,.4,0)),V((0,-1,0))); kb.y=h[0].y+.017 # nodo dietro e due punte
    for s,L in ((1,.105),(-1,.085)):
        b0=len(vs)
        for k in range(15):
            t=k/14; c_=kb+V((s*(.004+.030*t),.012*math.sin(t*3)-.006*t+.004,-L*t)); w=.006+.022*math.sin(math.pi*min(1,t*.9+.12))**.8*(1-.75*t**3)
            for j in range(9): u=j/4-1; vs.append(c_+V((u*w,.004*math.sin(u*3+t*4),.012*t*u*s)))
        fs+=[(b0+k*9+j,b0+k*9+j+1,b0+k*9+j+10,b0+k*9+j+9) for k in range(14) for j in range(8)]
    b0=len(vs)
    for k in range(13):
        for j in range(20): e,a=math.pi*k/12,math.tau*j/20; vs.append(kb+V((math.sin(e)*math.cos(a)*.015,math.sin(e)*math.sin(a)*.0115+.002,math.cos(e)*.0135))*1.)
    fs+=[(b0+k*20+j,b0+(k+1)*20+j,b0+(k+1)*20+(j+1)%20,b0+k*20+(j+1)%20) for k in range(12) for j in range(20)]
    o=link('Nodo',vs,fs,lambda p,k:(vs[p.vertices[k]].x,vs[p.vertices[k]].z)); g=o.vertex_groups.new(name='Head'); g.add(range(len(vs)),1,'REPLACE'); x=o.modifiers.new('Armature','ARMATURE'); x.object=rig
else:
    cap('Berretto',80,(0,lambda a:math.pi/2),.0075,crown)
    cap('Bordo',26,(-.0015,lambda a:math.atan2(edgez(a)-HC.z+.041,.094)),.0125,lambda t,a:.0035*math.sqrt(max(0,1-(2*t-1)**6))-.0045*(1-max(0,1-(2*t-1)**10))+.0009*math.sin(a*5))

if C.get('grembiule'): # grembiule di cuoio: pettorina, vita e un telo dritto fin sotto il ginocchio
    KG,AG=64,44; ZA,ZF=1.275,.44; tr_=[BVHTree.FromPolygons([v.co for v in bpy.data.objects[n_].data.vertices],[tuple(p.vertices) for p in bpy.data.objects[n_].data.polygons]) for n_ in ('Camicia','Calzoni','Cintura')]; Rg=np.zeros((KG+1,AG+1)); HW=lambda z:.115+.085*SM((1.17-z)/.10)+.03*SM((.9-z)/.4)
    def fuori(x,z): # il punto più avanti di ciò che sta sotto, a quell'altezza
        ys=[h[0].y for q in tr_ for h in [q.ray_cast(V((x,-.6,z)),V((0,1,0)))] if h[0]]; return min(ys) if ys else None
    Yg=np.zeros((KG+1,AG+1)); Xg=np.zeros_like(Yg); Zg=np.zeros_like(Yg)
    for k in range(KG+1):
        z=ZA+(ZF-ZA)*k/KG
        for i in range(AG+1):
            u=2*i/AG-1; x=u*min(HW(z),.172 if z<1.17 else 1); y=fuori(x,z); y=y if y is not None else (Yg[k,i-1]+.03 if i else -.02); Xg[k,i],Yg[k,i],Zg[k,i]=x,y-.012,z
    for k in range(KG+1): # ai lati si raccorda
        for i in range(AG//2,AG): Yg[k,i+1]=min(Yg[k,i+1],Yg[k,i]+.045) if False else Yg[k,i+1]
    for k in range(1,KG+1):
        if Zg[k,0]<1.0: Yg[k]=np.minimum(Yg[k],Yg[k-1]+.0005)
    for _ in range(6): Yg[1:-1]=np.minimum(Yg[1:-1],(Yg[:-2]+Yg[2:])/2); Yg[:,1:-1]=np.minimum(Yg[:,1:-1],(Yg[:,:-2]+Yg[:,2:])/2)
    vs=[V((Xg[k,i],Yg[k,i],Zg[k,i])) for k in range(KG+1) for i in range(AG+1)]; gr=link('Grembiule',vs,[(k*(AG+1)+i,(k+1)*(AG+1)+i,(k+1)*(AG+1)+i+1,k*(AG+1)+i+1) for k in range(KG) for i in range(AG)],lambda p,k:((p.vertices[k]%(AG+1))/AG*.4,-(p.vertices[k]//(AG+1))/KG*.83)); weights(gr); group(gr,'fermo',lambda c,i:1 if i<AG+1 else .75 if 1.045<c.z<1.085 else .55 if c.z>1.085 else 0)
# il gilet parte fuori da camicia, calzoni e cintura
if GIL:
    m=gil.data; X=np.array([v.co for v in m.vertices]); E=np.array([e.vertices for e in m.edges]); cnt=np.bincount(E.ravel(),minlength=len(X)).astype(float)[:,None]
    sotto=[BVHTree.FromPolygons([v.co for v in bpy.data.objects[n_].data.vertices],[tuple(p.vertices) for p in bpy.data.objects[n_].data.polygons]) for n_ in ('Camicia','Calzoni','Cintura')]
    for _ in range(60):
        S=np.zeros_like(X); np.add.at(S,E[:,0],X[E[:,1]]); np.add.at(S,E[:,1],X[E[:,0]]); X=np.where(bg[:,None],X,X*.6+S/cnt*.4); N_=0
        for i,x in enumerate(X):
            r=V((x[0],x[1]+.02,0)); 
            for tr in sotto:
                h=tr.find_nearest(V(x),.05)
                if h[0] is None: continue
                nn=h[1] if h[1].dot(V((x[0],x[1]+.02,0)))>-.02 else -h[1]; s_=(V(x)-h[0]).dot(nn)
                if s_<.007: X[i]+=np.array(nn)*(.0075-s_); N_+=1
    print('gilet: punti ancora spinti',N_); m.vertices.foreach_set('co',X.ravel()); m.update()
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/uomo/4_vesti'+os.environ.get('CVT','')+'.blend'))
