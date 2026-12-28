import bpy,os,sys,time,numpy as np
name=sys.argv[sys.argv.index('--')+1]; LAST=int(sys.argv[sys.argv.index('--')+2]) if len(sys.argv)>sys.argv.index('--')+2 else None
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/4_vesti.blend')); sc=bpy.context.scene
body=bpy.data.objects['Corpo']; body.modifiers.remove(body.modifiers['Multires'])
CFG={'Gonna':dict(mass=1.7,ten=16,comp=12,shear=6,bend=.8,shrink=0,self=True,q=9,air=.6),'Camicia':dict(mass=.6,ten=14,comp=10,shear=4,bend=2,shrink=-.05,self=False,q=10,air=1.),'Code':dict(mass=.4,ten=15,comp=10,shear=5,bend=.5,shrink=0,self=False,q=9,air=1.)}
c=CFG[name]; c.setdefault('fr',2); TAG=''
for kv in os.environ.get('PROVA','').split(): k_,v_=kv.split('='); (c.__setitem__(k_,float(v_)) if k_!='tag' else None); TAG=v_ if k_=='tag' else TAG
o=bpy.data.objects[name]; col=[body]+([bpy.data.objects['Camicia']] if False else [])
keep={'Corpo','Scheletro',name}|({'Fascia'} if name=='Camicia' else set())
for x in list(bpy.data.objects):
    if x.name not in keep: bpy.data.objects.remove(x)
for b in col:
    m=b.modifiers.new('Urto','COLLISION'); b.collision.thickness_outer=.0035; b.collision.thickness_inner=.02; b.collision.cloth_friction=c['fr']; b.collision.damping=.5
m=o.modifiers.new('Stoffa','CLOTH'); s=m.settings; s.quality=int(c['q']); s.mass=c['mass']/ (len(o.data.vertices)/2000)*.5; s.tension_stiffness=c['ten']; s.compression_stiffness=c['comp']; s.shear_stiffness=c['shear']; s.bending_stiffness=c['bend']; s.tension_damping=8; s.compression_damping=8; s.shear_damping=8; s.bending_damping=.5; s.air_damping=c['air']; s.vertex_group_mass='fermo'; s.pin_stiffness=6; s.shrink_min=c['shrink']
k=m.collision_settings; k.collision_quality=4; k.distance_min=.003; k.use_self_collision=bool(c['self']); k.self_distance_min=.0025; k.self_friction=5
end=LAST or sc.frame_end; m.point_cache.frame_start=1; m.point_cache.frame_end=sc.frame_end
out=np.zeros((end,len(o.data.vertices),3),np.float32); t=time.time()
for f in range(1,end+1):
    sc.frame_set(f); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); e.data.vertices.foreach_get('co',b:=np.empty(len(o.data.vertices)*3,np.float32)); out[f-1]=b.reshape(-1,3)
    if f in (2,5,20,end): print(name,f,round(time.time()-t,1),'s max',np.abs(out[f-1]).max().round(2),flush=True)
np.save(f'work/sim_{name}{TAG}.npy',out)
