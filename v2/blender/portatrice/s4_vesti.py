import bpy,bmesh,os,math,numpy as np,random
from mathutils import Vector as V,noise
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/3_passo.blend'))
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
# --- camicia: il corpo gonfiato, dal collo alla vita e fin sopra il gomito
ax={s:(rig.data.bones['upperarm'+s].head_local,rig.data.bones['upperarm'+s].tail_local) for s in ('_l','_r')}
def along(p):
    a,b=ax['_l' if p.x>0 else '_r']; d=b-a; return (p-a).dot(d)/d.length_squared
bm=bmesh.new(); bm.from_mesh(me)
def cut(co,no,sel=None):
    g=[x for x in list(bm.verts)+list(bm.edges)+list(bm.faces)] if sel is None else sel
    bmesh.ops.bisect_plane(bm,geom=g,plane_co=co,plane_no=no,clear_outer=True)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>1.47],context='VERTS')
for s in ('_l','_r'):
    a_,b_=ax[s]; d=(b_-a_).normalized(); sg=1 if s=='_l' else -1
    vsel={v for v in bm.verts if v.co.x*sg>.17 and (v.co-a_).dot(d)>.12}; f=[x for x in bm.faces if all(v in vsel for v in x.verts)]; es={e for x in f for e in x.edges}
    cut(a_+(b_-a_)*.86,d,[v for v in bm.verts if v in vsel]+[e for e in bm.edges if e in es]+f)
cut(V((0,0,1.004)),V((0,0,-1)))
# scollo tondo: taglio lungo una curva
gz_=lambda p:p.z-(1.312+.60*(p.y+.1)+5.5*p.x*p.x)
gv={v:gz_(v.co) for v in bm.verts}; new=[]
for e in list(bm.edges):
    a_,b_=e.verts
    if (gv[a_]>0)!=(gv[b_]>0) and max(a_.co.z,b_.co.z)>1.2:
        k=gv[a_]/(gv[a_]-gv[b_]); _,nv=bmesh.utils.edge_split(e,a_,min(.98,max(.02,k))); gv[nv]=0; new.append(nv)
bmesh.ops.connect_verts(bm,verts=new); ns=set(new)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in ns and gv.get(v,0)>0 and v.co.z>1.2],context='VERTS')
# un pezzo solo
bm.verts.ensure_lookup_table(); seen=set(); best=[]
for v in bm.verts:
    if v in seen: continue
    st=[v]; comp=[]; seen.add(v)
    while st:
        x=st.pop(); comp.append(x)
        for e in x.link_edges:
            y=e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if min(x.co.z for x in comp)<1.1 and len(comp)>len(best): best=comp
bs=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in bs],context='VERTS')
m=bpy.data.meshes.new('Camicia'); bm.to_mesh(m); bm.free(); shirt=bpy.data.objects.new('Camicia',m); sc.collection.objects.link(shirt)
bpy.ops.object.select_all(action='DESELECT'); shirt.select_set(True); bpy.context.view_layer.objects.active=shirt
for g in GN: shirt.vertex_groups.new(name=g)
s=shirt.modifiers.new('s','SUBSURF'); s.levels=1; s.subdivision_type='SIMPLE'; bpy.ops.object.modifier_apply(modifier='s')
m=shirt.data; n=len(m.vertices); X0=np.array([v.co for v in m.vertices]); E=np.array([e.vertices for e in m.edges]); cnt=np.bincount(E.ravel(),minlength=n).astype(float)
ek={tuple(sorted(e.vertices)):i for i,e in enumerate(m.edges)}; bcount=np.zeros(len(m.edges),int)
for p in m.polygons:
    for k in p.edge_keys: bcount[ek[tuple(sorted(k))]]+=1
eb=E[bcount==1]; bc=np.bincount(eb.ravel(),minlength=n).astype(float); border=bc>0
def lap(X):
    S=np.zeros_like(X); np.add.at(S,E[:,0],X[E[:,1]]); np.add.at(S,E[:,1],X[E[:,0]]); S/=cnt[:,None]
    B=np.zeros_like(X); np.add.at(B,eb[:,0],X[eb[:,1]]); np.add.at(B,eb[:,1],X[eb[:,0]]); S[border]=B[border]/bc[border][:,None]; return S
aw=np.array([sum(g.weight for g in v.groups if GN[g.group].startswith(('upperarm','lowerarm'))) for v in m.vertices])
al=np.clip([along(V(x)) for x in X0],0,1); N0=np.array([v.normal for v in m.vertices])
for _ in range(12): N0=lap(N0)*.5+N0*.5; aw=(lap(aw[:,None])*.5+aw[:,None]*.5)[:,0]
N0/=np.linalg.norm(N0,axis=1)[:,None]
o=.009+aw*(.004+.02*al**.8)+(1-aw)*.018*np.clip((X0[:,2]-1.065)/.06,0,1)*np.clip((1.31-X0[:,2])/.08,0,1)
X=X0+N0*o[:,None]
for it in range(260):
    X=X+(lap(X)-X)*np.where(border,.25,.6)[:,None]; sd=((X-X0)*N0).sum(1); X+=N0*np.clip(o-sd,0,None)[:,None]
    X[border]+= (X0+N0*o[:,None]-X)[border]*.15
m.vertices.foreach_set('co',X.ravel()); m.update()
for p in m.polygons: p.use_smooth=True
weights(shirt)
SL=(.8,.55)
group(shirt,'fermo',lambda c,i:1 if c.z<1.05 else (.55 if border[i] and c.z>1.2 and abs(c.x)<.14 else (SL[0 if c.x<0 else 1]*(1.1 if border[i] else 1)*min(1,aw[i]/.6)*min(1,.35+al[i]*2)) if aw[i]>.5 else .44))
print('camicia',n,'min z',X[:,2].min())
# --- gonna a ruota arricciata
A,K=200,78; top,bot=1.028,.2
def ring(z,a):
    d=V((math.sin(a),-math.cos(a),0)); c=V((0,-.01,z)); h=bv.ray_cast(c+d*.6,-d); 
    while h[0] and arm(W[me.polygons[h[2]].vertices[0]])>.3: h=bv.ray_cast(h[0]-d*.004,-d)
    return (h[0]-c).dot(d) if h[0] else 0
wr=[ring(top,2*math.pi*i/A) for i in range(A)]; hipr=[max(ring(z,2*math.pi*i/A) for z in (.98,.94,.9,.86,.82,.78)) for i in range(A)]
sm=lambda r,k:[sum(r[(i+j)%A] for j in range(-k,k+1))/(2*k+1) for i in range(A)]
wr,hipr=sm(wr,3),sm(hipr,8); vs=[]; slope=.165
for k in range(K+1):
    t=k/K; z=top-(top-bot)*t; dz=max(0,top-z-.038)
    for i in range(A):
        a=2*math.pi*i/A; r=wr[i]+.013+dz*slope+.045*(1-math.exp(-dz/.05))
        body_r=max((ring(z,a) if False else 0),0)
        tt=min(1,dz/.17); hh=wr[i]+.013+(hipr[i]+.012-wr[i])*tt*tt*(3-2*tt)
        r=.5*(r+hh+math.sqrt((r-hh)**2+.0004)); q=a*31+1.5*math.sin(a*5+.5)+.8*math.sin(a*3); amp=.0035+.012*min(1,dz/.3)
        r+=amp*math.sin(q)*min(1,.2+dz*12); vs.append((math.sin(a)*r,-.01-math.cos(a)*r,z))
fs=[(k*A+i,k*A+(i+1)%A,(k+1)*A+(i+1)%A,(k+1)*A+i) for k in range(K) for i in range(A)]; fs=[f[::-1] for f in fs]
def uvs(p,k):
    vi=p.vertices[k]; i,kk=vi%A,vi//A; j=min(x%A for x in p.vertices); 
    if max(x%A for x in p.vertices)==A-1 and j==0 and i==0: i=A
    return (i/A*2.3,(K-kk)/K*.85)
skirt=link('Gonna',vs,fs,uvs); weights(skirt); group(skirt,'fermo',lambda c,i:1 if i<A*5 else (.6 if i<A*6 else 0)); print('gonna',len(vs),'orlo m',sum((V(vs[K*A+i])-V(vs[K*A+(i+1)%A])).length for i in range(A)))
# --- fascia in vita
AA,KK=220,26; vs=[]
rr=sm(wr,10); rr2=[max(ring(z,2*math.pi*int(i*A/A)/A) for z in (1.0,1.03,1.06)) for i in range(A)]; rr2=sm(rr2,6)
for k in range(KK):
    t=k/(KK-1); z0=1.058-.064*t
    for i in range(AA):
        a=2*math.pi*i/AA; f=i*A/AA; i0=int(f)%A; b=rr2[i0]*(1-f%1)+rr2[(i0+1)%A]*(f%1)
        q=t*5.2+.35*math.sin(a*2+.6)+.2*math.sin(a*5); fold=.0032*abs(math.sin(q*math.pi/1.6))
        edge=min(1,min(t,1-t)/.07); r=b+.019+fold+.004*math.sqrt(edge)-(0 if edge>=1 else .006*(1-edge)); vs.append((math.sin(a)*r,-.01-math.cos(a)*r,z0+.006*math.sin(a+1)))
fs=[(k*AA+i,(k+1)*AA+i,(k+1)*AA+(i+1)%AA,k*AA+(i+1)%AA) for k in range(KK-1) for i in range(AA)]
sash=link('Fascia',vs,fs,lambda p,k:((p.vertices[k]%AA)/AA*1.6,(p.vertices[k]//AA)/KK*.12)); weights(sash)
# --- foulard: raggi dal centro della testa
C=V((0,.012,1.545)); AZ,EL=240,90; vs=[]
def edge(a): # piano: fronte alta, nuca bassa; a=0 davanti
    c=math.cos(a); return 1.53+.057*c
def headr(d):
    h=bv.ray_cast(C+d*.5,-d); return (h[0]-C).length if h[0] else .1
Rg=np.zeros((EL+1,AZ))
for k in range(EL+1):
    for i in range(AZ):
        a=2*math.pi*i/AZ; hz=V((math.sin(a),-math.cos(a),0)); lo=math.atan2(edge(a)-C.z,.105); el=math.pi/2-(math.pi/2-lo)*k/EL; d=hz*math.cos(el)+V((0,0,math.sin(el))); Rg[k,i]=headr(d)
base=Rg.copy()
for it in range(40):
    g=(np.roll(Rg,1,1)+np.roll(Rg,-1,1)+np.vstack([Rg[:1],Rg[:-1]])+np.vstack([Rg[1:],Rg[-1:]]))/4; Rg=np.maximum(g,base+.0055)
for k in range(EL+1):
    for i in range(AZ):
        a=2*math.pi*i/AZ; hz=V((math.sin(a),-math.cos(a),0)); lo=math.atan2(edge(a)-C.z,.1); el=math.pi/2-(math.pi/2-lo)*k/EL; d=hz*math.cos(el)+V((0,0,math.sin(el)))
        t=k/EL; back=(1-math.cos(a))/2 # pieghe tirate verso il nodo
        ang=math.atan2(t*1.2-.98,abs(math.sin(a/2+math.pi/2))+.03); side=1 if a<math.pi else -1
        f=.5+.5*math.sin(ang*21+side*.7+1.1*noise.noise(V((a*1.3,t*3,side)))*2.2); amp=(.0008+.0042*back**1.3)*min(1,t*3)
        vs.append(C+d*(Rg[k,i]+f*amp+.0025*(1 if t>.965 else 0)))
fs=[(k*AZ+i,(k+1)*AZ+i,(k+1)*AZ+(i+1)%AZ,k*AZ+(i+1)%AZ) for k in range(EL) for i in range(AZ)]
scarf=link('Foulard',vs,fs,lambda p,k:((vs[p.vertices[k]]-C).x*2.2,(vs[p.vertices[k]]-C).y*2.2)); bpy.ops.object.select_all(action='DESELECT')
def onhead(o):
    g=o.vertex_groups.new(name='Head'); g.add(range(len(o.data.vertices)),1,'REPLACE'); a=o.modifiers.new('Armature','ARMATURE'); a.object=rig
onhead(scarf); nape=V(vs[EL*AZ+AZ//2]); print('nuca',nape,'fronte',vs[EL*AZ])
# nodo
def tube(name,path,rad,seg=28,twist=0,fold=.0):
    n=len(path); vv=[]; 
    for i,p in enumerate(path):
        d=(path[min(n-1,i+1)]-path[max(0,i-1)]).normalized(); u=d.cross(V((.3,.2,1))).normalized(); w=d.cross(u); r=rad(i/(n-1))
        for j in range(seg):
            q=2*math.pi*j/seg; rr=1+fold*math.sin(q*5+twist*i/n); vv.append(p+u*math.cos(q)*r[0]*rr+w*math.sin(q)*r[1]*rr)
    ff=[(i*seg+j,i*seg+(j+1)%seg,(i+1)*seg+(j+1)%seg,(i+1)*seg+j) for i in range(n-1) for j in range(seg)]+[tuple(range(seg))[::-1],tuple((n-1)*seg+j for j in range(seg))]
    return link(name,vv,ff,lambda p,k:((p.vertices[k]%seg)/seg*.1,(p.vertices[k]//seg)/n*.2))
K0=nape+V((0,.016,-.002)); path=[K0+V((.019*math.cos(q)*(1),.011*math.sin(q)+.002,.017*math.sin(q*1.0))) for q in [math.pi*x/20 for x in range(-6,27)]]
knot=tube('Nodo',path,lambda t:(.0125*(.72+.28*math.sin(math.pi*t)),.0115*(.72+.28*math.sin(math.pi*t))),fold=.07,twist=3); onhead(knot)
vv=[]; ff=[]; NU,NV=22,60; pin=[]
for t,(sx,L,wd) in enumerate(((1,.25,.085),(-1,.205,.08))):
    o=len(vv)
    for v in range(NV+1):
        s=v/NV; 
        for u in range(NU+1):
            x=u/NU-.5; w=wd*(.16+.84*min(1,s*3)**.8)*(1-.0*s); zig=.004*math.sin(x*9+t)*min(1,s*4)*(1-.3*s)+.007*(1-min(1,s*6))*math.cos(x*9)
            vv.append(K0+V((sx*(.008+.03*s)+x*w,.016+.02*min(1,s*5)+.02*s+zig+t*.008,-.004-s*L-(.5-abs(x))*.05*s*s)))
            if v<3: pin.append(len(vv)-1)
    ff+=[(o+v*(NU+1)+u,o+v*(NU+1)+u+1,o+(v+1)*(NU+1)+u+1,o+(v+1)*(NU+1)+u) for v in range(NV) for u in range(NU)]
tails=link('Code',vv,ff,lambda p,k:((p.vertices[k]%(NU+1))/NU*.09,(p.vertices[k]//(NU+1))/NV*.25)); onhead(tails); ps=set(pin); group(tails,'fermo',lambda c,i:1 if i in ps else 0)
# cercine
crown=max(v[2] for v in vs); path=[]; RR=.052
for i in range(161):
    a=2*math.pi*i/160; path.append(V((RR*math.cos(a),-.04+RR*math.sin(a),0)))
seg=36; vv=[]
for i in range(160):
    a=2*math.pi*i/160; o=V((math.cos(a),math.sin(a),0))
    for j in range(seg):
        q=2*math.pi*j/seg; tw=q*3-a*9; r=.0185*(1+.13*abs(math.sin(tw/1))+.03*math.sin(q*11-a*30)); z=math.sin(q)*r*.72; vv.append(path[i]+o*math.cos(q)*r+V((0,0,z)))
ff=[(i*seg+j,((i+1)%160)*seg+j,((i+1)%160)*seg+(j+1)%seg,i*seg+(j+1)%seg) for i in range(160) for j in range(seg)]
pad=link('Cercine',vv,ff,lambda p,k:((p.vertices[k]//seg)/160*.5,(p.vertices[k]%seg)/seg*.12)); 
# si schiaccia tra il foulard e il fondo della cesta
sb=BVHTree.FromPolygons([V(v) for v in vs],[p.vertices for p in scarf.data.polygons]); zc=bpy.data.objects['Cesta'].matrix_world.translation.z
# sotto prende la forma della testa tutto intorno, sopra fa un piano per la cesta
top=zc-.0045
for v in pad.data.vertices:
    j=v.index%seg; q=2*math.pi*j/seg; a=2*math.pi*(v.index//seg)/160
    h=sb.ray_cast(V((v.co.x,v.co.y,2.2)),V((0,0,-1)))[0]; lo=h.z+.0009
    k=.5+.5*max(-1,min(1,(math.sin(q)*1.12))); rope=.0022*abs(math.sin((q*3-a*9)))*(1-abs(2*k-1))
    r=math.hypot(v.co.x,v.co.y+.04)-RR; v.co.x+=math.cos(a)*(rope*(1 if r>0 else -1)); v.co.y+=math.sin(a)*(rope*(1 if r>0 else -1))
    v.co.z=lo+(top-lo)*k
onhead(pad); print('crown',crown,'fondo cesta',zc)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/4_vesti.blend'))
