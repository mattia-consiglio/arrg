import bpy,os,sys,time,numpy as np
name=sys.argv[sys.argv.index('--')+1]; LAST=int(sys.argv[sys.argv.index('--')+2]) if len(sys.argv)>sys.argv.index('--')+2 else None
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/4_vesti'+os.environ.get('CVT','')+'.blend')); sc=bpy.context.scene
body=bpy.data.objects['Corpo']; body.modifiers.remove(body.modifiers['Multires'])
CFG={'Grembiule':dict(mass=5,ten=30,comp=26,shear=18,bend=14,shrink=0,self=False,q=9,air=1.,nobraccia=1,fr=0),'Calzoni':dict(mass=3,ten=16,comp=12,shear=6,bend=6,shrink=0,self=True,q=9,air=.8,nobraccia=1,fr=0,sfr=0,cosce=.012),'Gilet':dict(mass=1.6,ten=18,comp=14,shear=8,bend=6,shrink=0,self=False,q=10,air=1.,nobraccia=1,fr=1),'Gonna':dict(mass=1.7,ten=16,comp=12,shear=6,bend=2.2,shrink=0,self=True,q=9,air=.8,nobraccia=1),'Camicia':dict(mass=.9,ten=14,comp=10,shear=4,bend=1,shrink=-.015,self=False,q=10,air=1.),'Code':dict(mass=.4,ten=15,comp=10,shear=5,bend=.5,shrink=0,self=False,q=9,air=1.)}
c=CFG[name]; c.setdefault('fr',2); TAG=''
for kv in os.environ.get('PROVA','').split(): k_,v_=kv.split('='); (c.__setitem__(k_,float(v_)) if k_!='tag' else None); TAG=v_ if k_=='tag' else TAG
o=bpy.data.objects[name]; col=[body]+([bpy.data.objects['Camicia']] if False else [])
SOTTO=['Camicia','Calzoni'] if name in('Gilet','Grembiule') else []
keep={'Corpo','Scheletro',name}|set(SOTTO)
for x in list(bpy.data.objects):
    if x.name not in keep: bpy.data.objects.remove(x)
if c.get('nobraccia'): # mani e braccia non spingono i calzoni: passano fuori, e si controlla dopo
    import bmesh
    bm=bmesh.new(); bm.from_mesh(body.data); dl=bm.verts.layers.deform.verify(); gi={g.index for g in body.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))}
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if sum(w for i,w in v[dl].items() if i in gi)>.4],context='VERTS'); bm.to_mesh(body.data); bm.free()
if c.get('cosce'): # l'interno coscia cede un poco: la stoffa non resta pizzicata
    for v in body.data.vertices:
        z,x=v.co.z,abs(v.co.x); w_=max(0,min(1,(z-.42)/.1))*max(0,min(1,(.84-z)/.05)); inn=max(0,-v.normal.x*(1 if v.co.x>0 else -1)); v.co-=v.normal*c['cosce']*w_*min(1,inn*1.6)
for b in col:
    m=b.modifiers.new('Urto','COLLISION'); b.collision.thickness_outer=.0035; b.collision.thickness_inner=.02; b.collision.cloth_friction=c['fr']; b.collision.damping=.5
PL={}
for n_ in SOTTO: # gli strati sotto, già simulati, fanno da ostacolo
    x=bpy.data.objects[n_]; x.modifiers.clear(); PL[n_]=np.load(f'work/uomo/sim_{n_}.npy'); x.shape_key_add(name='b')
    for f_ in range(len(PL[n_])): k_=x.shape_key_add(name=str(f_)); k_.data.foreach_set('co',PL[n_][f_].ravel())
    sk=x.data.shape_keys; sk.use_relative=False; sk.eval_time=0; T0=[q.frame for q in sk.key_blocks]
    for f_ in range(len(PL[n_])): sk.eval_time=T0[f_+1]; sk.keyframe_insert('eval_time',frame=f_+1)
    if n_=='Camicia': # solo il busto: le maniche non strizzano il gilet
        gi={g.index for g in x.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand'))}; g_=x.vertex_groups.new(name='busto'); g_.add([v.index for v in x.data.vertices if sum(q.weight for q in v.groups if q.group in gi)<.15+.33*max(0,min(1,(v.co.z-1.14)/.08))],1,'REPLACE'); mk=x.modifiers.new('m','MASK'); mk.vertex_group='busto'
    m=x.modifiers.new('Urto','COLLISION'); x.collision.thickness_outer=.004; x.collision.thickness_inner=.015; x.collision.cloth_friction=c.get('fr',2); x.collision.damping=.6
m=o.modifiers.new('Stoffa','CLOTH'); s=m.settings; s.quality=int(c['q']); s.mass=c['mass']/ (len(o.data.vertices)/2000)*.5; s.tension_stiffness=c['ten']; s.compression_stiffness=c['comp']; s.shear_stiffness=c['shear']; s.bending_stiffness=c['bend']; s.tension_damping=8; s.compression_damping=8; s.shear_damping=8; s.bending_damping=.5; s.air_damping=c['air']; s.vertex_group_mass='fermo'; s.pin_stiffness=6; s.shrink_min=c['shrink']
k=m.collision_settings; k.collision_quality=4; k.distance_min=.003; k.use_self_collision=bool(c['self']); k.self_distance_min=.0025; k.self_friction=c.get('sfr',5)
end=LAST or sc.frame_end; m.point_cache.frame_start=1; m.point_cache.frame_end=sc.frame_end
out=np.zeros((end,len(o.data.vertices),3),np.float32); t=time.time()
for f in range(1,end+1):
    sc.frame_set(f); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); e.data.vertices.foreach_get('co',b:=np.empty(len(o.data.vertices)*3,np.float32)); out[f-1]=b.reshape(-1,3)
    if f in (2,5,20,end): print(name,f,round(time.time()-t,1),'s max',np.abs(out[f-1]).max().round(2),flush=True)
d_=np.linalg.norm(np.diff(out,axis=0),axis=2).max(1); print(name,TAG,'primo scatto oltre 12 cm al fotogramma',next((i+2 for i,x in enumerate(d_) if x>.12),None),'massimo',round(float(d_.max()),3))
np.save(f'work/uomo/sim_{name}{TAG}.npy',out)
