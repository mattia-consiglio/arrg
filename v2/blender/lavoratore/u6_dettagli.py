# uomo: scarpe, capelli, barba, bottoni, materiali: non dipende dai vestiti simulati
import bpy,bmesh,os,math,random,numpy as np
from mathutils import Vector as V,Matrix,Quaternion as Q,noise
from mathutils.bvhtree import BVHTree
import sys; sys.path.insert(0,os.path.abspath('tools')); from gente import chi; C=chi()
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/4_vesti.blend')); sc=bpy.context.scene; sc.frame_set(1)
body=bpy.data.objects['Corpo']; rig=bpy.data.objects['Scheletro']; me=body.data; rnd=random.Random(7)
P=[v.co.copy() for v in me.vertices]; bv=BVHTree.FromPolygons(P,[p.vertices for p in me.polygons]); B=rig.data.bones
# ---------- materiali
def mat(name): 
    m=bpy.data.materials.new(name); m.use_nodes=True; return m,m.node_tree.nodes,m.node_tree.links,m.node_tree.nodes['Principled BSDF']
class T: # scorciatoie per i nodi
    def __init__(s,m): s.n,s.l=m.node_tree.nodes,m.node_tree.links
    def add(s,t,inp={},**k):
        x=s.n.new(t); [setattr(x,a,b) for a,b in k.items()]
        for a,b in inp.items():
            if isinstance(b,bpy.types.NodeSocket): s.l.new(b,x.inputs[a])
            else: x.inputs[a].default_value=b
        return x
    def math(s,op,a,b=0.,c=0.): return s.add('ShaderNodeMath',{0:a,1:b,2:c},operation=op).outputs[0]
    def ramp(s,f,stops):
        r=s.add('ShaderNodeValToRGB',{0:f}); e=r.color_ramp.elements
        while len(e)<len(stops): e.new(.5)
        for x,(p,c) in zip(e,stops): x.position=p; x.color=(*c,1)
        return r.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        x=s.add('ShaderNodeMix',data_type='RGBA',blend_type=mode); 
        for i,v in ((0,f),(6,a),(7,b)):
            if isinstance(v,bpy.types.NodeSocket): s.l.new(v,x.inputs[i])
            else: x.inputs[i].default_value=v if i==0 else (*v,1)
        return x.outputs[2]
    def noise(s,v,sc,d=4,r=.55): return s.add('ShaderNodeTexNoise',{'Vector':v,'Scale':sc,'Detail':d,'Roughness':r}).outputs[0]
    def bump(s,h,st,dist,n=None): return s.add('ShaderNodeBump',{'Height':h,'Strength':st,'Distance':dist,**({'Normal':n} if n else {})}).outputs[0]
hx=lambda h:tuple(((c/255+.055)/1.055)**2.4 if c/255>.04 else c/255/12.92 for c in ((h>>16)&255,(h>>8)&255,h&255))
# pelle
PEL=C.get('pelle',(0xb07a55,0xc68e68,0x98603f)); CAP_=C.get('capelli',(.022,.013,.008,1))
SM=lambda a,b,x:(lambda q:q*q*(3-2*q))(min(1,max(0,(x-a)/(b-a))))
m,n,l,b=mat('Pelle'); t=T(m); at=lambda k:t.add('ShaderNodeAttribute',attribute_name=k).outputs['Fac']; r=t.add('ShaderNodeAttribute',attribute_name='riposo').outputs['Vector']; lip=at('labbra'); red=at('rossore'); nail=at('unghie'); bar=at('barba')
c=t.mix(t.noise(r,9),hx(PEL[0]),hx(PEL[1])); c=t.mix(t.math('MULTIPLY',t.noise(r,140,3),.35),c,hx(PEL[2])); c=t.mix(t.math('MULTIPLY',red,.5),c,hx(0xb8604a)); c=t.mix(t.math('MULTIPLY',lip,.6),c,hx(0xa05a4c)); c=t.mix(t.math('MULTIPLY',nail,.5),c,hx(0xdcae94))
c=t.mix(t.math('MULTIPLY',bar,t.math('ADD',.22,t.math('MULTIPLY',t.math('GREATER_THAN',t.noise(r,1500,2),.55),.3))),c,tuple(x*2 for x in CAP_[:3]) if C else hx(0x3a2a20)); c=t.mix(t.math('MULTIPLY',at('capelli'),.85),c,tuple(CAP_[:3]))
l.new(c,b.inputs['Base Color']); b.inputs['Subsurface Weight'].default_value=.18; b.inputs['Subsurface Radius'].default_value=(1,.32,.16); b.inputs['Subsurface Scale'].default_value=.008
rg=t.math('ADD',.5,t.math('MULTIPLY',t.noise(r,60,3),.2)); l.new(t.math('SUBTRACT',rg,t.math('MULTIPLY',t.math('ADD',lip,nail),.1)),b.inputs['Roughness'])
h=t.math('ADD',t.math('MULTIPLY',t.add('ShaderNodeTexVoronoi',{'Vector':r,'Scale':900.}).outputs[0],.5),t.noise(r,420,3)); l.new(t.bump(h,.35,.0009),b.inputs['Normal']); b.inputs['Specular IOR Level'].default_value=.38; body.data.materials.append(m)
# occhi
for s in 'LR':
    e=bpy.data.objects['Occhio.'+s]; co=[v.co.copy() for v in e.data.vertices]; cen=sum(co,V())/len(co); R=max((v-cen).length for v in co)
    a=e.data.attributes.new('raggio','FLOAT','POINT'); a.data.foreach_set('value',[math.hypot(v.x-cen.x,v.z-cen.z)/R if v.y<cen.y else 1.5 for v in co]); s2=e.modifiers.new('s','SUBSURF'); s2.levels=1; s2.render_levels=3
    if s=='L': EYE=(cen,R)
    e['cx']=cen
m,n,l,b=mat('Occhi'); t=T(m); a=t.add('ShaderNodeAttribute',attribute_name='raggio').outputs['Fac']; tc=t.add('ShaderNodeTexCoord').outputs['Object']
iris=t.mix(t.noise(tc,900,2),hx(0x2a1509),hx(0x5a3218)); c=t.mix(t.math('SMOOTH_MIN',1,t.math('MULTIPLY',t.math('GREATER_THAN',a,.185),1),0.),(.002,.002,.002),iris); f=t.add('ShaderNodeMapRange',{0:a,1:.46,2:.52},interpolation_type='SMOOTHSTEP').outputs[0]
c=t.mix(f,t.mix(t.add('ShaderNodeMapRange',{0:a,1:.38,2:.5}).outputs[0],c,(.01,.006,.004)),t.mix(t.noise(tc,60,2),hx(0xe4d8cc),hx(0xd8b8a8))); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=.25; b.inputs['Coat Weight'].default_value=1; b.inputs['Coat Roughness'].default_value=.02
for s in 'LR': bpy.data.objects['Occhio.'+s].data.materials.append(m)

eye,ER=EYE; LZ=1.5027; EY=-.034; EZ=1.553; hair_=lambda f:None
def lipm(p):
    if p.y>-.09 or not 1.485<p.z<1.52: return 0
    x=abs(p.x)/.029; z=(p.z-LZ)/(.0115 if p.z<LZ else .0088); return max(0,min(1,(1.1-x*x-abs(z)**1.6)/.3))
def redm(p):
    if p.y>-.02 or p.z<1.4: return 0
    q=lambda c,r_:math.exp(-((p-V(c)).length/r_)**2); return min(1,q((.052,-.115,1.54),.022)+q((-.052,-.115,1.54),.022)+.9*q((0,-.163,1.54),.014))
def barm(p):
    x=abs(p.x)
    if p.y>-.02 or p.z<1.425: return 0
    top=1.531-.012*SM(.0,.03,x)-.012*SM(.03,.045,x)+.036*SM(.05,.082,x); low=1.462-.02*SM(-.13,-.06,p.y); return SM(0,.012,top-p.z)*SM(0,.014,p.z-low)*(1-min(1,lipm(p)*1.5))*SM(-.03,-.05,p.y)
def hairm(p):
    if p.z<1.47: return 0
    if abs(p.x)>.076 and ((p.y-EY)/.02)**2+((p.z-EZ)/.034)**2<1: return 0
    return max(SM(-.078,-.066,p.y)*SM(1.548,1.562,p.z)*(1 if abs(p.x)>.05 else 0),SM(-.016,0,p.y)*SM(1.478,1.496,p.z))
tips=[(B[f'{f}_03_{s}'].tail_local.copy(),B[f'{f}_03_{s}'].matrix_local.to_3x3().col[2].copy()) for f in ('thumb','index','middle','ring','pinky') for s in 'lr']
nailm=lambda v:1 if any((v.co-tp).length<.0135 and v.normal.dot(d)>.72 for tp,d in tips) else 0
for nme,f in (('capelli',lambda v:hairm(v.co)),('labbra',lambda v:lipm(v.co)),('rossore',lambda v:redm(v.co)),('unghie',nailm),('barba',lambda v:0. if C.get('eta') else barm(v.co))):
    a=me.attributes.new(nme,'FLOAT','POINT'); a.data.foreach_set('value',[float(f(v)) for v in me.vertices])
# stoffe
def cloth(name,cols,dens,rough=.85,stripes=None,bumpst=.35,uv='UV',wrinkle=.0,righe=None):
    m,n,l,b=mat(name); t=T(m); u=t.add('ShaderNodeUVMap',uv_map=uv).outputs[0]; sx=t.add('ShaderNodeSeparateXYZ',{0:u}); X,Y=sx.outputs[0],sx.outputs[1]
    wob=t.math('MULTIPLY',t.noise(u,35,2),.006); a=t.math('SINE',t.math('MULTIPLY',t.math('ADD',X,wob),dens*math.pi)); bb=t.math('SINE',t.math('MULTIPLY',t.math('ADD',Y,wob),dens*math.pi)); w=t.math('MULTIPLY',a,bb) # tela: ordito sopra, trama sotto
    th=t.math('ADD',t.math('MULTIPLY',t.math('ABSOLUTE',a),t.math('GREATER_THAN',w,0)),t.math('MULTIPLY',t.math('ABSOLUTE',bb),t.math('LESS_THAN',w,0)))
    c=t.mix(t.noise(u,7,5),hx(cols[0]),hx(cols[1])); sl=t.add('ShaderNodeMapping',{0:u,3:(12,320,1)}).outputs[0]; c=t.mix(t.math('MULTIPLY',t.noise(sl,3,3),.45),c,hx(cols[2]))
    if stripes:
        for lo,hi,col in stripes: c=t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',Y,lo),t.math('LESS_THAN',Y,hi)),c,hx(col))
    if righe: c=t.mix(t.math('LESS_THAN',t.math('FRACT',t.math('MULTIPLY',X,righe[1])),righe[2]),c,hx(righe[0])) # righe tessute nell'ordito
    c=t.mix(t.math('MULTIPLY',t.math('SUBTRACT',1,th),.35),c,(.02,.015,.012)); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough; b.inputs['Sheen Weight'].default_value=.07; b.inputs['Sheen Roughness'].default_value=.5; b.inputs['Specular IOR Level'].default_value=.25
    n1=t.bump(t.noise(u,18,4),.25,.004); l.new(t.bump(th,bumpst,.0005,n1),b.inputs['Normal']); return m

lino=cloth('Lino grezzo',C.get('camicia',(0xd8ccb0,0xccbd9c,0xb09f7c)),900,righe=C.get('righe')); lana=cloth('Lana bruna',C.get('lana',(0x6b4a32,0x7a563b,0x4e3524)),520,rough=.95,bumpst=.5); panno=cloth('Panno grigio blu',C.get('panno',(0x55606b,0x616c76,0x3f4852)),600,rough=.92)
def maglia(nm,cols,rib,rows): # coste a maglia: colonne di punti a V
    m,n,l,b=mat(nm); t=T(m); u=t.add('ShaderNodeUVMap',uv_map='UV').outputs[0]; sx=t.add('ShaderNodeSeparateXYZ',{0:u}); X,Y=sx.outputs[0],sx.outputs[1]
    a=t.math('ABSOLUTE',t.math('SINE',t.math('MULTIPLY',X,rib*math.pi))); v=t.math('ABSOLUTE',t.math('SINE',t.math('MULTIPLY',t.math('ADD',Y,t.math('MULTIPLY',a,.7/rows)),rows*math.pi))); th=t.math('ADD',t.math('MULTIPLY',a,.7),t.math('MULTIPLY',v,.3))
    c=t.mix(t.noise(u,9,5),hx(cols[0]),hx(cols[1])); c=t.mix(t.math('MULTIPLY',t.math('SUBTRACT',1,th),.6),c,(.02,.015,.012)); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=.95; b.inputs['Sheen Weight'].default_value=.1; b.inputs['Specular IOR Level'].default_value=.2; l.new(t.bump(th,.6,.0012,t.bump(t.noise(u,60,4),.25,.002)),b.inputs['Normal']); return m
TIPO=C.get('cappello','berretto')
def cuoio():
    m,n,l,b=mat('Cuoio del grembiule'); t=T(m); o=t.add('ShaderNodeUVMap',uv_map='UV').outputs[0]; c=t.mix(t.noise(o,9,5),hx(0x6a4a34),hx(0x7c583e)); c=t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',t.noise(o,14,6),.6),.16),c,hx(0x3a2820)); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=.62; b.inputs['Specular IOR Level'].default_value=.3; l.new(t.bump(t.noise(o,420,4),.3,.0006,t.bump(t.noise(o,12,3),.3,.004)),b.inputs['Normal']); return m
def paglia():
    m,n,l,b=mat('Paglia intrecciata'); t=T(m); u=t.add('ShaderNodeUVMap',uv_map='UV').outputs[0]; sx=t.add('ShaderNodeSeparateXYZ',{0:u}); X,Y=sx.outputs[0],sx.outputs[1]; g_=t.math('FRACT',t.math('MULTIPLY',Y,110)); z_=t.math('ABSOLUTE',t.math('SINE',t.math('ADD',t.math('MULTIPLY',X,520),t.math('MULTIPLY',g_,2.6)))); s_=t.math('SINE',t.math('MULTIPLY',g_,math.pi)); th=t.math('MULTIPLY',t.math('POWER',s_,.5),t.math('ADD',.55,t.math('MULTIPLY',z_,.45))); c=t.mix(t.noise(u,30,4),hx(0xc9a75e),hx(0xdcc080)); c=t.mix(t.math('MULTIPLY',t.math('SUBTRACT',1,th),.6),c,hx(0x6a4c22)); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=.75; l.new(t.bump(th,.6,.0012),b.inputs['Normal']); return m
def feltro(c0): return cloth('Feltro',c0,300,rough=.96,bumpst=.08)
CAPPELLO={'paglia':paglia,'feltro':lambda:feltro(C.get('tinta',(0x3a2e26,0x443730,0x2a211b))),'tricorno':lambda:feltro(C.get('tinta',(0x1c1a1a,0x242020,0x121010))),'fazzoletto':lambda:cloth('Cotone del fazzoletto',C.get('tinta',(0x9a3a2e,0xa8463a,0x74281f)),800)}.get(TIPO)
berr=CAPPELLO() if CAPPELLO else maglia('Maglia bruna',C.get('tinta',(0x4a3a2e,0x5a4738))[:2],260,300); calz=maglia('Maglia grigia',C.get('calze',(0x8b877d,0x9b968a)),480,520)
for ks,v in ((('Camicia','Risvolto_l','Risvolto_r','Colletto'),lino),(('Gilet',),lana),(('Calzoni','Cintura'),panno),(('Berretto','Bordo','Nodo'),berr),(('Grembiule',),cuoio() if C.get('grembiule') else berr),(('Cintura',),cloth('Fascia',C['fascia'],500) if C.get('fascia') else panno),(('Calze',),calz)):
    for k in ks:
      if k in bpy.data.objects: d=bpy.data.objects[k].data; d.materials.clear(); d.materials.append(v)
def strands(name,items,col,mt):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=1; c.bevel_resolution=1
    for pts,r in items:
        s=c.splines.new('POLY'); s.points.add(len(pts)-1)
        for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=r*(1-.85*i/(len(pts)-1))
    o=bpy.data.objects.new(name,c); sc.collection.objects.link(o); c.materials.append(mt); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.convert(target='MESH'); o=bpy.context.object
    gg=o.vertex_groups.new(name='Head'); gg.add(range(len(o.data.vertices)),1,'REPLACE'); a=o.modifiers.new('Armature','ARMATURE'); a.object=rig; return o
hm,_,_,b=mat('Peli'); b.inputs['Base Color'].default_value=(.012,.007,.005,1); b.inputs['Roughness'].default_value=.45

def hair(nme,col):
    m,n,l,b=mat(nme); b.inputs['Base Color'].default_value=col; b.inputs['Roughness'].default_value=.42; return m
hm=hair('Peli',CAP_); it=[]; pi_=math.pi
for s in (1,-1):
    for i in range(420):
        u=rnd.random(); x=eye.x-.0165+u*.041; wd=.0036*(math.sin(math.pi*min(1,u*.75+.22))**.8)*(1-.55*max(0,u-.6)/.4); z=eye.z+.0165+.0052*math.sin(math.pi*min(1,u*1.05)**.9*.92)-.0045*max(0,u-.62)/.38+rnd.uniform(-1,1)*wd
        h=bv.ray_cast(V((x*s,-.4,z)),V((0,1,0))); 
        if not h[0]: continue
        no=h[1]; dr=V((s*(.35+.75*u),0,.95-1.25*u+rnd.uniform(-.2,.2))); dr=(dr-no*dr.dot(no)).normalized(); L=rnd.uniform(.0055,.0085); pts=[h[0]+dr*L*k/4+no*(.0002+.0011*math.sin(math.pi*k/4*.8)) for k in range(5)]; it.append((pts,rnd.uniform(.00007,.00012)))
strands('Sopracciglia',it,None,hm); it=[]
for s in (1,-1):
    E=bpy.data.objects['Occhio.'+('L' if s==1 else 'R')]; cc=V(E['cx']); 
    for i in range(110):
        u=i/109; x=cc.x+s*(-.0115+.026*u); z=cc.z-.002; last=None
        while z<cc.z+.013: # la palpebra comincia dove il volto copre l'occhio
            h=bv.ray_cast(V((x,-.4,z)),V((0,1,0))); d=V((x,h[0].y,z))-cc if h[0] else None
            if d and d.length>ER*1.005 and h[0].y<cc.y-.002: last=h; break
            z+=.0002
        if not last: continue
        p=last[0]; L=(.0042+.0035*math.sin(math.pi*(.25+u*.62)))*rnd.uniform(.85,1.1); side=s*(u-.42)*1.1+rnd.uniform(-.12,.12)
        pts=[p+V((side*L*k/5,-L*.8*math.sin(k/5*1.35),L*(.75*(k/5)**2.2)-.0002)) for k in range(6)]; it.append((pts,.00011))
strands('Ciglia',it,None,hm); print('ciglia',len(it))

# barba di qualche giorno
it=[]; F_=[(p.index,sum((me.vertices[i].co for i in p.vertices),V())/len(p.vertices)) for p in me.polygons]; F_=[(i,c,barm(c)*me.polygons[i].area) for i,c in F_ if barm(c)>.05]; pick=rnd.choices(F_,weights=[f[2] for f in F_],k=14000)
for i,_,_ in pick:
    vs_=[me.vertices[j].co for j in me.polygons[i].vertices]; u_,v_=rnd.random(),rnd.random(); w=[(1-u_)*(1-v_),u_*(1-v_),u_*v_,(1-u_)*v_] if len(vs_)==4 else [1]*len(vs_); p=sum((v*q for v,q in zip(vs_,w)),V())/sum(w); h=bv.find_nearest(p); no=h[1]; d=V((p.x*2,-.1,-1)); d=(d-no*d.dot(no)).normalized()+no*rnd.uniform(.5,1.)+V((rnd.uniform(-.3,.3),0,rnd.uniform(-.3,.3))); L=rnd.uniform(.0012,.0028); it.append(([h[0]-no*.0002,h[0]+d.normalized()*L*.6,h[0]+d.normalized()*L-no*L*.12],rnd.uniform(.00005,.00008)))
if C.get('barba')=='folta': # barba piena: ciocche lunghe che scendono dal mento
    for i,_,_ in rnd.choices(F_,weights=[f[2] for f in F_],k=9000):
        p=sum((me.vertices[j].co for j in me.polygons[i].vertices),V())/len(me.polygons[i].vertices)+V((rnd.uniform(-.002,.002),0,rnd.uniform(-.002,.002))); h=bv.find_nearest(p); no=h[1]; L=rnd.uniform(.010,.020)+.026*SM(.045,.0,abs(p.x))*SM(1.50,1.465,p.z); d=V((p.x*1.2+rnd.uniform(-.15,.15),-.25,-1)).normalized(); it.append(([h[0]-no*.0005+d*L*k/5+no*(.0045*math.sin(k/5*2.2)+.001*k*(1-k/9))+V((.0012*math.sin(k*1.7+p.x*400),0,0)) for k in range(6)],rnd.uniform(.00012,.0002)))
if C.get('barba')=='rasata': it=it[:1500]
strands('Barba',it,None,hm)
# capelli legati sulla nuca con un nastro
kn=bv.ray_cast(V((0,.3,1.512)),V((0,-1,0)))[0]; K_=kn+V((0,.006,0)); it=[]; tries=0
while len(it)<7500 and tries<120000:
    tries+=1; a=rnd.uniform(0,2*pi_); d=V((math.sin(a),-math.cos(a),0)); z=rnd.uniform(1.475,1.612); h=bv.ray_cast(V((0,-.03,z))+d*.3,-d)
    if not h[0] or hairm(h[0])<rnd.uniform(.25,.8): continue
    p,no=h[0],h[1]; dist=(K_-p).length; L=min(dist,rnd.uniform(.03,.085)); lay=rnd.uniform(.0004,.0034); q=p.copy(); pts=[]
    for k in range(9):
        up=(K_-q).length; pts.append(q+no*(lay*min(1,k/3)+.0004)); g_=K_-q; g_=g_-no*g_.dot(no)
        if g_.length<L/8: break
        q=q+(g_.normalized()+V((0,0,.02*math.sin(p.z*900))))*L/8; hh=bv.find_nearest(q); q,no=hh[0],hh[1]
    if len(pts)<4 or any(abs(x.x)>.077 and ((x.y-EY)/.017)**2+((x.z-EZ)/.03)**2<1 for x in pts): continue
    it.append((pts,rnd.uniform(.00007,.00012)))
strands('Capelli',it,None,hm); print('capelli',len(it))
bk_=[]
for n_ in ('Camicia','Gilet','Colletto'):
  if n_ in bpy.data.objects: d=bpy.data.objects[n_].data; bk_.append(BVHTree.FromPolygons([v.co for v in d.vertices],[tuple(p.vertices) for p in d.polygons]))
def back(z): return max([q[0].y for q in (x.ray_cast(V((0,.4,z)),V((0,-1,0))) for x in bk_+[bv]) if q[0]])
zs=[K_.z-.012*i for i in range(12)]; ys=[max(K_.y+.004,back(z)+.016) for z in zs]
for _ in range(6): ys=[ys[0]]+[max(ys[i],(ys[i-1]+ys[i+1])/2) for i in range(1,len(ys)-1)]+[ys[-1]]
it=[]
for i in range(1500):
    a,r_=rnd.uniform(0,2*pi_),math.sqrt(rnd.random()); n_=rnd.randint(8,12); ph=rnd.uniform(0,6); pts=[]
    for k in range(n_): s=k/11; w=(.0055+.0065*math.sin(pi_*min(1,s*1.15+.05)))*(1-.45*s); pts.append(V((math.cos(a)*r_*w+.002*math.sin(s*5),ys[k]+math.sin(a)*r_*w*.75,zs[k])))
    it.append((pts,rnd.uniform(.00007,.00012)))
co_=strands('Coda',it,None,hm)
rib,_,_,b=mat('Nastro'); b.inputs['Base Color'].default_value=(.012,.011,.013,1); b.inputs['Roughness'].default_value=.8
def ob(nm,vv,ff,mt):
    md=bpy.data.meshes.new(nm); md.from_pydata([tuple(v) for v in vv],[],ff); x=bpy.data.objects.new(nm,md); sc.collection.objects.link(x); md.materials.append(mt); bm=bmesh.new(); bm.from_mesh(md); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(md); bm.free()
    for p in md.polygons: p.use_smooth=True
    return x
def arm_(x,fn):
    for v in x.data.vertices:
        for g_,w in fn(v.co).items(): (x.vertex_groups.get(g_) or x.vertex_groups.new(name=g_)).add([v.index],w,'REPLACE')
    if 'Armature' not in x.modifiers: a=x.modifiers.new('Armature','ARMATURE'); a.object=rig; a.use_deform_preserve_volume=True
A=40; vv=[V((math.cos(2*pi_*i/A)*(.0078+.0012*math.sin(pi_*k/8)),ys[1]+math.sin(2*pi_*i/A)*(.0066+.0012*math.sin(pi_*k/8)),zs[1]+.006-.0015*k)) for k in range(9) for i in range(A)]
nas=ob('Nastro',vv,[(k*A+i,k*A+(i+1)%A,(k+1)*A+(i+1)%A,(k+1)*A+i) for k in range(8) for i in range(A)],rib)
SP=[b_.name for b_ in rig.data.bones if b_.name.startswith('spine')][-1]; fw=lambda c:{'Head':1-SM(0,.07,K_.z-.01-c.z),SP:SM(0,.07,K_.z-.01-c.z)}; arm_(co_,fw); arm_(nas,fw)
# ---------- scarpe di cuoio, punta tonda, cinturino e fibbia d'ottone
lm,_,_,b=mat('Cuoio scuro'); t=T(lm); o=t.add('ShaderNodeTexCoord').outputs['Object']; lm.node_tree.links.new(t.mix(t.noise(o,30,5),hx(0x3a2a20),hx(0x54402f)),b.inputs['Base Color']); lm.node_tree.links.new(t.bump(t.noise(o,260,5),.3,.0008),b.inputs['Normal']); b.inputs['Roughness'].default_value=.5
sm_,_,_,b=mat('Suola di cuoio'); b.inputs['Base Color'].default_value=(*hx(0x4a3424),1); b.inputs['Roughness'].default_value=.8
ot,_,_,b=mat('Ottone'); b.inputs['Base Color'].default_value=(*hx(0xb08a42),1); b.inputs['Metallic'].default_value=1; b.inputs['Roughness'].default_value=.35
import mathutils.geometry as mg
def apply(x):
    bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active=x
    for q in list(x.modifiers): bpy.ops.object.modifier_apply(modifier=q.name)
Z0=None; BASSO=[]
for s,l_ in ((1,'_l'),(-1,'_r')):
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.x*s<.02 or v.co.z>.3],context='VERTS'); r_=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=V((0,0,.17)),plane_no=V((0,0,1)),clear_outer=True); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4]); bm.normal_update()
    for v,nn in [(v,v.normal.copy()) for v in bm.verts]: v.co+=nn*.018
    low=[v.co.copy() for v in bm.verts if v.co.z<.03]; z_0=min(v.z for v in low); hu=[V((low[i].x,low[i].y)) for i in mg.convex_hull_2d([(v.x,v.y) for v in low])]; ch=sum(hu,V((0,0)))/len(hu); lay=[[bm.verts.new((ch.x+(q.x-ch.x)*k_,ch.y+(q.y-ch.y)*k_,z_0+dz)) for q in hu] for k_,dz in ((.985,0),(1,.006),(1,.026),(.93,.038))] # la suola interna riempie sotto le dita
    for a_,b_ in zip(lay,lay[1:]):
        for i in range(len(hu)): bm.faces.new((a_[i],a_[(i+1)%len(hu)],b_[(i+1)%len(hu)],b_[i]))
    bm.faces.new(lay[0][::-1]); bm.faces.new(lay[-1])
    md=bpy.data.meshes.new('Scarpa'); bm.to_mesh(md); bm.free(); x=bpy.data.objects.new('Scarpa'+l_,md); sc.collection.objects.link(x); q=x.modifiers.new('r','REMESH'); q.mode='VOXEL'; q.voxel_size=.003; q=x.modifiers.new('s','SMOOTH'); q.factor=.5; q.iterations=22; apply(x)
    bm=bmesh.new(); bm.from_mesh(md); bm.normal_update()
    for v,nn in [(v,v.normal.copy()) for v in bm.verts]: v.co-=nn*(.0118-.0045*SM(-.035,-.075,v.co.y))
    for _ in range(10): bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    for v in bm.verts: # il piede non esce dalla tomaia
        h=bv.find_nearest(v.co); d=(v.co-h[0]).dot(h[1])
        if d<.0045: v.co+=h[1]*(.0045-d)
    zb=min(v.co.z for v in bm.verts); Z0=zb if Z0 is None else Z0
    bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=V((0,.10,.068)),plane_no=V((0,.36,1)).normalized(),clear_outer=True); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(md); bm.free(); md.materials.append(lm)
    for p in md.polygons: p.use_smooth=True
    X=[v.co.copy() for v in md.vertices]; sb=BVHTree.FromPolygons(X,[tuple(p.vertices) for p in md.polygons])
    for g_ in body.vertex_groups: x.vertex_groups.new(name=g_.name)
    dt=x.modifiers.new('t','DATA_TRANSFER'); dt.object=body; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'; apply(x)
    by=B['foot'+l_].tail_local.y
    for v in md.vertices: # solo piede e punta: la tomaia non segue il polpaccio
        k=SM(.022,-.022,v.co.y-by); 
        for g_ in list(v.groups): x.vertex_groups[g_.group].remove([v.index])
        x.vertex_groups['foot'+l_].add([v.index],1-k,'REPLACE'); x.vertex_groups['ball'+l_].add([v.index],k,'REPLACE')
    a=x.modifiers.new('Armature','ARMATURE'); a.object=rig; q=x.modifiers.new('g','SOLIDIFY'); q.thickness=.0025; q.offset=-1
    fb=lambda c:(lambda k:{'foot'+l_:1-k,'ball'+l_:k})(SM(.022,-.022,c.y-by))
    # suola con tacco basso
    f=[p for p in X if p.z<zb+.016]; h=[V((f[i].x,f[i].y)) for i in mg.convex_hull_2d([(p.x,p.y) for p in f])]; c=sum(h,V((0,0)))/len(h); N=96
    def rad(d):
        best=0
        for i in range(len(h)):
            p,q=h[i]-c,h[(i+1)%len(h)]-c; e=q-p; den=d.x*e.y-d.y*e.x
            if abs(den)<1e-12: continue
            tt=(p.x*e.y-p.y*e.x)/den; uu=(p.x*d.y-p.y*d.x)/den
            if tt>0 and -1e-6<=uu<=1+1e-6: best=max(best,tt)
        return best
    dirs=[V((math.cos(2*pi_*i/N),math.sin(2*pi_*i/N))) for i in range(N)]; R_=[rad(d) for d in dirs]; R_=[sum(R_[(i+j)%N] for j in range(-3,4))/7+.0032 for i in range(N)]; vv=[]; pr=((0,.004),(.6,.004),(.95,.004),(1,.003),(1.006,-.001),(1.006,-.009),(.99,-.0105),(.8,-.0105),(.5,-.0105),(0,-.0105))
    for rr,dz in pr:
        for d,R0 in zip(dirs,R_): q=c+d*R0*rr; arc=SM(-.052,-.035,q.y)*(1-SM(.032,.036,q.y)) if dz<-.005 else 0; vv.append((q.x,q.y,zb+dz+.0055*arc))
    so=ob('Suola'+l_,vv,[(k*N+i,(k+1)*N+i,(k+1)*N+(i+1)%N,k*N+(i+1)%N) for k in range(len(pr)-1) for i in range(N)],sm_); arm_(so,fb)
    # cinturino sul collo del piede
    cx=lambda y:(lambda q:(min(p.x for p in q)+max(p.x for p in q))/2)([p for p in X if abs(p.y-y)<.005]); y0=-.012; ce=V((cx(y0),y0,zb+.03)); ax=V((0,1,.55)).normalized(); up=V((0,0,1)); up=(up-ax*up.dot(ax)).normalized(); sd=ax.cross(up); AA,W=60,8; vv=[]
    for i in range(AA+1):
        a_=-.15+(pi_+.3)*i/AA; d=sd*math.cos(a_)+up*math.sin(a_)
        for j in range(W+1): o_=ce+ax*(j/W-.5)*.026; hh=sb.ray_cast(o_+d*.12,-d); p=hh[0] or o_+d*.03; vv.append(p+d*(.0016 if 0<j<W else .0004))
    ci=ob('Cinturino'+l_,vv,[(i*(W+1)+j,(i+1)*(W+1)+j,(i+1)*(W+1)+j+1,i*(W+1)+j+1) for i in range(AA) for j in range(W)],lm); arm_(ci,fb)
    m_=ci.data.polygons[(AA//2)*W+W//2]
    if m_.normal.dot(up)<0: ci.data.flip_normals()
    q=ci.modifiers.new('g','SOLIDIFY'); q.thickness=.0014; q.offset=1; ci.modifiers.move(1,0)
    # fibbia: cornice arrotondata posata sul cinturino
    vv=[]; N=64; M_=10; cb=BVHTree.FromPolygons([v.co for v in ci.data.vertices],[tuple(p.vertices) for p in ci.data.polygons])
    for i in range(N):
        a_=2*pi_*i/N; q=lambda u:math.copysign(abs(u)**.45,u); px,py=q(math.cos(a_))*.019,q(math.sin(a_))*.0165; o_=ce+up*.15+sd*px+ax*py; hh=cb.ray_cast(o_,-up); hs=sb.ray_cast(o_,-up); z_=min([w[3] for w in (hh,hs) if w[0]] or [.12]); p=o_-up*(z_-.0036); ou=(sd*px+ax*py).normalized()
        for k in range(M_): b_=2*pi_*k/M_; vv.append(p+ou*math.cos(b_)*.0024+up*math.sin(b_)*.0019)
    fi=ob('Fibbia'+l_,vv,[(i*M_+k,((i+1)%N)*M_+k,((i+1)%N)*M_+(k+1)%M_,i*M_+(k+1)%M_) for i in range(N) for k in range(M_)],ot); arm_(fi,lambda c:{'foot'+l_:1})
# calze: la pelle sotto è nascosta, così non può spuntare dalla maglia
sk=bpy.data.objects['Calze']; q=sk.modifiers.new('Liscio','SUBSURF'); q.levels=1; q.render_levels=2
g_=body.vertex_groups.new(name='visibile'); im_=body.vertex_groups.get('in manica'); im_=im_.index if im_ else -1; g_.add([v.index for v in me.vertices if v.co.z>.515 and not any(q.group==im_ for q in v.groups)],1,'REPLACE'); q=body.modifiers.new('Sotto le calze','MASK'); q.vertex_group='visibile'; body.modifiers.move(len(body.modifiers)-1,0) if False else None
# due bottoni sulla cintura
co,_,_,b=mat('Corno'); b.inputs['Base Color'].default_value=(*hx(0x3a2c20),1); b.inputs['Roughness'].default_value=.4
cb=bpy.data.objects['Cintura']; tb=BVHTree.FromPolygons([v.co for v in cb.data.vertices],[tuple(p.vertices) for p in cb.data.polygons])
def button(c,no,up,R,N=20): # disco bombato con bordo
    sd=no.cross(up).normalized(); up=sd.cross(no).normalized(); pr=((1,-.0004),(1.02,.0008),(.94,.0019),(.8,.0016),(.45,.0021),(0.01,.0023)); return [c+(sd*math.cos(2*pi_*i/N)+up*math.sin(2*pi_*i/N))*R*r_+no*h_ for r_,h_ in pr for i in range(N)],[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(5) for i in range(N)]
for i,z in enumerate((1.030,1.012)): h=tb.ray_cast(V((.008,-.5,z)),V((0,1,0))); no=h[1] if h[1].y<0 else -h[1]; x=ob(f'Bottone cintura {i}',*button(h[0]+no*.0004,no,V((0,0,1)),.0072),co); arm_(x,lambda c:{'pelvis':1})
sc['suola_z']=float(Z0-.0105); print('suola',Z0-.0105,'spina',SP,'pelvis' in B)
sc['inizio']=66; bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/uomo/6_dettagli.blend'))
