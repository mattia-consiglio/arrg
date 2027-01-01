"""La penna d'oca che scrive la linea di caricamento: immagine trasparente con la sua ombra, e la posizione della punta.
blender -b --python penna.py -- uscita [alto=1100] [campioni=96] [giro=57] [alza=34] [video]"""
import bpy,sys,os,math; import numpy as np; from mathutils import Vector as Vc,Matrix
a=sys.argv[sys.argv.index('--')+1:]; usc=os.path.abspath(a[0]); kw=dict(q.split('=') for q in a if '=' in q); G=lambda k,d:float(kw.get(k,d)); os.makedirs(usc,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; r=np.random.RandomState(3); L=10.; V=[];F=[];C=[]
sm=lambda a_,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a_)/(b-a_),0,1))
asse=lambda s:np.stack([-.95*np.sin(np.asarray(s)*1.9)*np.asarray(s)**1.25,np.asarray(s)*L,.55*np.asarray(s)**2],-1)  # curva appena, come una penna vera
def foglio(P,col):  # P: n x m x 3
    n,m=P.shape[:2]; b=len(V); V.extend(P.reshape(-1,3).tolist()); C.extend(np.broadcast_to(col,(n,m,3)).reshape(-1,3).tolist()); F.extend((b+i*m+j,b+i*m+j+1,b+(i+1)*m+j+1,b+(i+1)*m+j) for i in range(n-1) for j in range(m-1))
# lo stelo: tondo, chiaro, con la punta tagliata e nera d'inchiostro
s=np.r_[np.linspace(0,.06,14),np.linspace(.07,1,70)]; Q=asse(s); ra=np.interp(s,[0,.018,.05,.10,.30,.7,1],[.012,.05,.125,.15,.135,.075,.015]); t=np.linspace(0,2*math.pi,15); T=np.gradient(Q,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; X=np.cross(T,(0,0,1)); X/=np.linalg.norm(X,axis=1)[:,None]; Z=np.cross(X,T)
ta=np.where(s<.055,.55,1.)[:,None]; P=Q[:,None]+X[:,None]*(np.cos(t)*ra[:,None])[...,None]+Z[:,None]*(np.sin(t)*ra[:,None]*ta)[...,None]; k=(sm(.050,.066,s+.006*np.sin(s*300)))[:,None,None]; foglio(P,(1-k)*np.array((.016,.008,.010))+k*np.array((.72,.48,.20)))
# le barbe: tante striscioline inclinate verso la cima, unite a ciuffi con qualche spacco
for lato in (1,-1):
    N=420; spacco=np.cumsum(r.rand(N)<.022); off=r.uniform(-.05,.05,N+5)[spacco]; lung=1+.10*r.uniform(-1,1,N+5)[spacco]
    for i,u in enumerate(np.linspace(.235,.995,N)):
        w=(1.42 if lato<0 else .98)*sm(.225,.40,u)**.8*(1-np.clip((u-.50)/.52,0,1)**2.2*.93)*lung[i]*(1+.02*r.randn()); 
        if u<.30: w*=.55+.45*sm(.235,.30,u)+.25*r.rand()
        v=np.linspace(0,1,11); an=math.radians(50-16*u-22*sm(.8,1.,u))+off[i]; b=asse([u])[0]; j=np.argmin(abs(s-u)); d0=X[j]*lato*math.sin(an)+T[j]*math.cos(an); c=b+d0*(w*v)[:,None]*1.25+T[j]*(.34*w*v**2)[:,None]+np.array((0,0,1.))*(.06+.30*w*(v-.9*v**2)*(.9 if lato<0 else .6)+.012*(i%3))[:,None]
        la=.030*(1-.55*v); q=np.stack([c-T[j]*la[:,None],c+T[j]*la[:,None]],1); bar=.5+.5*math.sin(u*46+lato*.4); e=v[:,None]; gr=np.clip(.04+.85*sm(.30,.95,v)*sm(.25,.75,bar)*sm(.30,.5,u)+.75*sm(.80,.97,u),0,1)[:,None]*(.9+.2*r.rand()); col=(1-gr)*np.array((.80,.70,.52))+gr*np.array((.13,.065,.030)); foglio(q,col[:,None,:]*(.90+.14*r.rand()))
me=bpy.data.meshes.new('Penna'); me.from_pydata(V,[],F); at=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.c_[np.array(C),np.ones(len(C))].astype(np.float32).ravel()); [setattr(f,'use_smooth',True) for f in me.polygons]; o=bpy.data.objects.new('Penna',me); sc.collection.objects.link(o)
m=bpy.data.materials.new('Penna'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; n=nt.nodes.new('ShaderNodeVertexColor'); n.layer_name='Col'; nt.links.new(n.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.55; me.materials.append(m)
gi,al=math.radians(G('giro',57)),math.radians(G('alza',26)); y=Vc((math.cos(gi)*math.cos(al),math.sin(gi)*math.cos(al),math.sin(al))); x=Vc((math.sin(gi),-math.cos(gi),0)); z=x.cross(y); o.matrix_world=Matrix((x,y,z)).transposed().to_4x4()
bpy.ops.mesh.primitive_plane_add(size=80); pi=bpy.context.object; pi.location.z=-.02; pi.is_shadow_catcher=True
su=bpy.data.lights.new('s','SUN'); su.energy=3.6; su.angle=.03; so=bpy.data.objects.new('s',su); sc.collection.objects.link(so); so.rotation_euler=Vc((-.62,.30,.95)).to_track_quat('Z','Y').to_euler(); w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.80,.86,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
W=[o.matrix_world@v.co for v in me.vertices]; x0,x1,y0,y1=min(v.x for v in W)-.4,max(v.x for v in W)+4.2,min(v.y for v in W)-1.6,max(v.y for v in W)+.4; al_=int(G('alto',1100)); px=al_/(y1-y0)
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.type='ORTHO'; c.data.ortho_scale=max(x1-x0,y1-y0); c.location=((x0+x1)/2,(y0+y1)/2,30)
sc.render.engine='CYCLES'; sc.cycles.samples=int(G('campioni',96)); sc.cycles.use_denoising=True; sc.cycles.denoiser='OPENIMAGEDENOISE'; sc.render.threads_mode='FIXED'; sc.render.threads=8
sc.render.resolution_x=int(px*(x1-x0)); sc.render.resolution_y=al_; sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.05
sc.render.filepath=os.path.join(usc,'penna_intera.png'); bpy.ops.render.render(write_still=True)
im=bpy.data.images.load(sc.render.filepath); q=np.array(im.pixels[:],np.float32).reshape(-1,4); om=q[:,:3].max(1)<.03; q[om,3]*=.50; im.pixels.foreach_set(q.ravel()); im.save()  # l'ombra più leggera, come quelle della mappa
o.visible_camera=False; sc.render.filepath=os.path.join(usc,'penna_ombra.png'); bpy.ops.render.render(write_still=True); im=bpy.data.images.load(sc.render.filepath); q=np.array(im.pixels[:],np.float32).reshape(-1,4); q[:,:3]=0; q[:,3]*=.50; im.pixels.foreach_set(q.ravel()); im.save()  # l'ombra intera, anche dove la penna la copre: serve quando si solleva
open(os.path.join(usc,'penna_punta.txt'),'w').write(f'{-x0*px:.1f} {y1*px:.1f}'); print('scatto penna',sc.render.resolution_x,al_)
