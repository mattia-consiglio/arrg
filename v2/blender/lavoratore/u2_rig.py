import bpy,os,heapq,numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/1_corpo.blend'))
body=bpy.data.objects['Corpo']; me=body.data; N=len(me.vertices)
P=np.array([v.co for v in me.vertices]); adj=[[] for _ in range(N)]
for e in me.edges:
    a,b=e.vertices; d=float(np.linalg.norm(P[a]-P[b])); adj[a].append((b,d)); adj[b].append((a,d))
def geo(src,lim=9):
    D=np.full(N,np.inf); q=[]
    for s in src: D[s]=0; q.append((0,s))
    heapq.heapify(q)
    while q:
        d,u=heapq.heappop(q)
        if d>D[u] or d>lim: continue
        for v,w in adj[u]:
            if d+w<D[v]: D[v]=d+w; heapq.heappush(q,(D[v],v))
    return D
# isola del corpo collegata
def ring(c,ax,r,half=.012):
    c=np.array(c); ax=np.array(ax)/np.linalg.norm(ax); q=P-c; h=q@ax; rad=np.linalg.norm(q-np.outer(h,ax),axis=1)
    m=(abs(h)<half)&(rad<r); return Vector(P[m].mean(0))
sh=Vector((.176,.014,1.335)); el=ring((.297,.0,1.085),(.42,-.1,-.9),.075); wr=ring((.382,-.088,.86),(.35,-.3,-.9),.055)
el=ring(el,(wr-sh),.07); wr=ring(wr,(wr-el),.05)
kn=ring((.137,.025,.475),(0,0,1),.09); an=ring((.174,.054,.085),(0,0,1),.07); hip=Vector((.092,-.008,.875))
print('J',el,wr,kn,an)
# dita: massimi della distanza dal polso
hand=np.where((np.linalg.norm(P-np.array(wr),axis=1)<.24)&((P-np.array(wr))@np.array((wr-el).normalized())>-.005)&(P[:,0]>.28))[0]; hs=set(hand)
near=[int(i) for i in hand if (P[i]-np.array(wr))@np.array((wr-el).normalized())<.006]
D=geo(near,.4)
tips=[i for i in hand if D[i]<9 and D[i]>.09 and all(D[i]>=D[n] for n,_ in adj[i])]
tips.sort(key=lambda i:-D[i]); keep=[]
for i in tips:
    if all(np.linalg.norm(P[i]-P[k])>.013 for k in keep): keep.append(i)
print('TIPS',[(int(i),round(D[i],3),P[i].round(3).tolist()) for i in keep])
keep=keep[:5]; keep.sort(key=lambda i:P[i][1])
F={}
LEN={'thumb':(.026,.056,.1),'index':(.021,.043,.083),'middle':(.022,.049,.092),'ring':(.022,.046,.086),'pinky':(.019,.036,.068)}
for name,t in zip(LEN,keep):
    G=geo([int(t)],.13); pts=[]
    def cen(s,w=.005):
        m=(G>s-w)&(G<s+w); return P[m].mean(0)
    joints=[Vector(P[t])]
    for k,s in enumerate(LEN[name]): joints.append(Vector(cen(s)))
    F[name]=joints[::-1]; print(name,[tuple(round(c,3) for c in j) for j in F[name]],[round((a-b).length,3) for a,b in zip(joints,joints[1:])])
arm=bpy.data.armatures.new('Scheletro'); rig=bpy.data.objects.new('Scheletro',arm); bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='EDIT'); E=arm.edit_bones
def bone(n,h,t,p=None,con=False,deform=True,up=None):
    b=E.new(n); b.head=h; b.tail=t; b.parent=E[p] if p else None; b.use_connect=con; b.use_deform=deform
    if up is not None: b.align_roll(up)
    return b
V=Vector
bone('root',V((0,0,0)),V((0,-.2,0)),deform=False)
sp=[(0,.0,.9),(0,-.02,.99),(0,-.018,1.09),(0,.0,1.2),(0,.018,1.385),(0,-.02,1.475),(0,-.05,1.684)]
for i,n in enumerate(['pelvis','spine_01','spine_02','spine_03','neck_01','Head']): bone(n,V(sp[i]),V(sp[i+1]),(['root','pelvis','spine_01','spine_02','spine_03','neck_01'])[i],i>0,up=V((0,-1,0)))
for s,l in ((1,'_l'),(-1,'_r')):
    m=lambda v:V((v.x*s,v.y,v.z))
    bone('clavicle'+l,m(V((.02,-.03,1.37))),m(sh),'spine_03',up=V((0,0,1)))
    bone('upperarm'+l,m(sh),m(el),'clavicle'+l,True,up=V((0,-1,0))); bone('lowerarm'+l,m(el),m(wr),'upperarm'+l,True,up=V((0,-1,0)))
    # piano del palmo
    a,b=F['index'][0]-wr,F['pinky'][0]-wr; dors=a.cross(b).normalized()
    if dors.x<0: dors=-dors
    if s>0: print('DORSO',dors)
    d=m(dors)
    bone('hand'+l,m(wr),m((F['middle'][0]+F['ring'][0])/2),'lowerarm'+l,up=d)
    for n,j in F.items():
        u=d if n!='thumb' else m(V((.35,-.75,.55)))
        for k in range(3): bone(f'{n}_0{k+1}{l}',m(j[k]),m(j[k+1]),f'{n}_0{k}{l}' if k else 'hand'+l,k>0,up=u)
    bone('thigh'+l,m(hip),m(kn),'pelvis',up=V((0,-1,0))); bone('calf'+l,m(kn),m(an),'thigh'+l,True,up=V((0,-1,0)))
    ball=V((an.x+.022,-.055,.024)); bone('foot'+l,m(an),m(ball),'calf'+l,True,up=V((0,0,1))); bone('ball'+l,m(ball),m(V((ball.x+.01,-.128,.014))),'foot'+l,True,up=V((0,0,1)))
bpy.ops.object.mode_set(mode='OBJECT')
body.modifiers.remove(body.modifiers['Multires']) if False else None
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active=rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
body.modifiers.move(len(body.modifiers)-1,0); body.modifiers[0].use_deform_preserve_volume=True
un=[v.index for v in me.vertices if not v.groups]; print('SENZA PESI',len(un),[m.name for m in body.modifiers])
for l in 'LR':
    e=bpy.data.objects['Occhio.'+l]; mw=e.matrix_world.copy(); g=e.vertex_groups.new(name='Head'); g.add(range(len(e.data.vertices)),1,'REPLACE'); md=e.modifiers.new('Armature','ARMATURE'); md.object=rig
# posizione a riposo, per i materiali
at=me.attributes.new('riposo','FLOAT_VECTOR','POINT'); at.data.foreach_set('vector',P.astype(np.float32).ravel())
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/uomo/2_scheletro.blend'))
