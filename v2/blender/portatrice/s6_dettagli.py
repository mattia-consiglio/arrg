# frutta, sandali, ciglia e sopracciglia, materiali: non dipende dai vestiti simulati
import bpy,bmesh,os,math,random,numpy as np
from mathutils import Vector as V,Matrix,Quaternion as Q,noise
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/4_vesti.blend')); sc=bpy.context.scene; sc.frame_set(1)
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
m,n,l,b=mat('Pelle'); t=T(m); r=t.add('ShaderNodeAttribute',attribute_name='riposo').outputs['Vector']; lip=t.add('ShaderNodeAttribute',attribute_name='labbra').outputs['Fac']; red=t.add('ShaderNodeAttribute',attribute_name='rossore').outputs['Fac']; nail=t.add('ShaderNodeAttribute',attribute_name='unghie').outputs['Fac']
c=t.mix(t.noise(r,9),hx(0x8a5638),hx(0xa56b48)); c=t.mix(t.math('MULTIPLY',t.noise(r,140,3),.35),c,hx(0x7c4a30)); c=t.mix(t.math('MULTIPLY',red,.55),c,hx(0xa04c36)); c=t.mix(t.math('MULTIPLY',lip,.75),c,hx(0x8c3f36)); c=t.mix(t.math('MULTIPLY',nail,.6),c,hx(0xd39a80)); c=t.mix(t.math('MULTIPLY',t.add('ShaderNodeAttribute',attribute_name='capelli').outputs['Fac'],.85),c,(.02,.012,.009))
l.new(c,b.inputs['Base Color']); b.inputs['Subsurface Weight'].default_value=.18; b.inputs['Subsurface Radius'].default_value=(1,.32,.16); b.inputs['Subsurface Scale'].default_value=.008
rg=t.math('ADD',.5,t.math('MULTIPLY',t.noise(r,60,3),.2)); rg=t.math('SUBTRACT',rg,t.math('MULTIPLY',t.math('ADD',lip,nail),.12)); l.new(rg,b.inputs['Roughness'])
pores=t.add('ShaderNodeTexVoronoi',{'Vector':r,'Scale':900.}).outputs[0]; h=t.math('ADD',t.math('MULTIPLY',pores,.5),t.noise(r,420,3)); l.new(t.bump(h,.3,.0008),b.inputs['Normal']); b.inputs['Specular IOR Level'].default_value=.38; body.data.materials.append(m)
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
# maschere
eye,ER=EYE; print('occhio',eye,ER)
front=lambda x,z:(bv.ray_cast(V((x,-.4,z)),V((0,1,0)))[0])
# le labbra: il punto più sporgente sotto il naso
mz=max(((-(front(0,1.45+i*.0005).y),1.45+i*.0005) for i in range(50)))[1]; prof_=[(round(1.44+i*.003,3),round(front(0,1.44+i*.003).y*1000,1)) for i in range(24)]; print('profilo',prof_)
LZ=1.4655
def lipm(p):
    if p.y>-.06 or p.z>1.5: return 0
    x=abs(p.x)/.0255; z=(p.z-LZ)/(.0105 if p.z<LZ else .0088); d=x*x+abs(z)**1.6; return max(0,min(1,(1.12-d)/.3))
def redm(p):
    if p.y>-.02 or p.z<1.4: return 0
    g=lambda c,r:math.exp(-((p-V(c)).length/r)**2)
    return min(1,g((.043,-.1,1.497),.022)+g((-.043,-.1,1.497),.022)+.9*g((0,-.145,1.502),.013))
tips=[(B[f'{f}_03_{s}'].tail_local.copy(),B[f'{f}_03_{s}'].matrix_local.to_3x3().col[2].copy()) for f in ('thumb','index','middle','ring','pinky') for s in 'lr']
def nailm(v):
    for tp,d in tips:
        if (v.co-tp).length<.0125 and v.normal.dot(d)>.72: return 1
    return 0
def hairm(p):
    if p.z<1.462 or p.z>1.62: return 0
    ear=((p.y-EARY)/.03)**2+((p.z-EARZ)/.042)**2
    if abs(p.x)>.066 and ear<1: return 0
    sm=lambda a,b,x:(lambda q:q*q*(3-2*q))(min(1,max(0,(x-a)/(b-a))))
    # davanti all'orecchio scende una basetta, dietro si arriva alla nuca
    side=sm(-.082,-.062,p.y+.25*max(0,p.z-1.55))*sm(1.523,1.54,p.z); back=sm(EARY+.012,EARY+.03,p.y)*sm(1.468,1.488,p.z); return max(side,back)
def frontm(p): # davanti si vede un dito di capelli sotto il foulard
    if p.y>-.02 or p.z>1.62: return 0
    q=min(1,max(0,(p.z+.12*abs(p.x)+.0012*math.sin(p.x*420)+.0016*math.sin(p.x*173+1)-1.5795)/.013)); return q*q*(3-2*q)
ears=[p for p in P if 1.46<p.z<1.58 and abs(p.x)>max(abs(q.x) for q in P if 1.46<q.z<1.58)-.012]; EARY=sum(p.y for p in ears)/len(ears); EARZ=sum(p.z for p in ears)/len(ears); print('orecchio',EARY,EARZ)
for nme,f in (('capelli',lambda v:max(hairm(v.co),frontm(v.co))),('labbra',lambda v:lipm(v.co)),('rossore',lambda v:redm(v.co)),('unghie',nailm)):
    a=me.attributes.new(nme,'FLOAT','POINT'); a.data.foreach_set('value',[float(f(v)) for v in me.vertices])
# stoffe
def cloth(name,cols,dens,rough=.85,stripes=None,bumpst=.35,uv='UV',wrinkle=.0,quadri=None):
    m,n,l,b=mat(name); t=T(m); u=t.add('ShaderNodeUVMap',uv_map=uv).outputs[0]; sx=t.add('ShaderNodeSeparateXYZ',{0:u}); X,Y=sx.outputs[0],sx.outputs[1]
    wob=t.math('MULTIPLY',t.noise(u,35,2),.006); a=t.math('SINE',t.math('MULTIPLY',t.math('ADD',X,wob),dens*math.pi)); bb=t.math('SINE',t.math('MULTIPLY',t.math('ADD',Y,wob),dens*math.pi)); w=t.math('MULTIPLY',a,bb) # tela: ordito sopra, trama sotto
    th=t.math('ADD',t.math('MULTIPLY',t.math('ABSOLUTE',a),t.math('GREATER_THAN',w,0)),t.math('MULTIPLY',t.math('ABSOLUTE',bb),t.math('LESS_THAN',w,0)))
    c=t.mix(t.noise(u,7,5),hx(cols[0]),hx(cols[1])); sl=t.add('ShaderNodeMapping',{0:u,3:(12,320,1)}).outputs[0]; c=t.mix(t.math('MULTIPLY',t.noise(sl,3,3),.45),c,hx(cols[2]))
    if stripes:
        for lo,hi,col in stripes: c=t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',Y,lo),t.math('LESS_THAN',Y,hi)),c,hx(col))
    if quadri: # righe chiare incrociate, tessute: una larga e una sottile accanto
        ps,col=quadri; ln=lambda q,lo,hi:t.math('MULTIPLY',t.math('GREATER_THAN',q,lo),t.math('LESS_THAN',q,hi))
        for ax in (X,Y): q=t.math('FRACT',t.math('DIVIDE',t.math('ADD',ax,5),ps)); c=t.mix(t.math('MULTIPLY',t.math('ADD',ln(q,.1,.26),ln(q,.36,.41)),.72),c,hx(col))
    c=t.mix(t.math('MULTIPLY',t.math('SUBTRACT',1,th),.35),c,(.02,.015,.012)); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough; b.inputs['Sheen Weight'].default_value=.07; b.inputs['Sheen Roughness'].default_value=.5; b.inputs['Specular IOR Level'].default_value=.25
    n1=t.bump(t.noise(u,18,4),.25,.004); l.new(t.bump(th,bumpst,.0005,n1),b.inputs['Normal']); return m
shirt=bpy.data.objects['Camicia']; uvn=shirt.data.uv_layers[0].name
M={'Camicia':cloth('Lino chiaro',(0xe2d8c2,0xd2c4a8,0xb8a888),900,uv=uvn),'Gonna':cloth('Lana rossa',(0x7a3228,0x8a4034,0x5a241e),620,stripes=((.045,.06,0xd9c49a),(.072,.08,0xd9c49a),(.092,.107,0x2f4a4c))),'Fascia':cloth('Cotone ocra',(0xb98a3c,0xa87830,0x8a5f24),800),'Foulard':cloth('Cotone rosso a righe',(0x96301f,0xa63a26,0x74241a),760,quadri=(.027,0xe6d8b8))}
# il foulard: mappa in metri dalla cima, orlo ripiegato e pieghe che corrono verso il nodo
pi_=math.pi; sf=bpy.data.objects['Foulard'].data; AZ,EL=240,90; C_=V((0,.012,1.545)); co=[v.co.copy() for v in sf.vertices]; cu=[]
for i_,q in enumerate(co):
    k,i=divmod(i_,AZ); a=2*pi_*i/AZ; d=q-C_; th_=math.acos(max(-1,min(1,d.z/d.length))); r=.105*2*math.sin(th_/2); cu.append((math.sin(a)*r,-math.cos(a)*r))
    t_=k/EL; bk_=(1-math.cos(a))/2; w_=max(0,min(1,(t_-.62)/.14))*max(0,min(1,(.93-bk_)/.2)); s_=a if a<pi_ else 2*pi_-a
    u_=t_*7.5-s_*1.15; f_=(u_%1); rib=(f_/.72 if f_<.72 else (1-f_)/.28)
    hem=max(0,min(1,(t_-.86)/.012)); sf.vertices[i_].co=q+d.normalized()*w_*max(0,min(1,(math.hypot(q.x,q.y+.04)-.073)/.008))*(.0034*rib**.8*(1-hem)+.0012*hem)-d.normalized()*.0035*max(0,min(1,(t_-.88)/.12))*max(0,min(1,(.8-bk_)/.3))
ul=sf.uv_layers[0].data
for p_ in sf.polygons:
    for l_ in p_.loop_indices: ul[l_].uv=cu[sf.loops[l_].vertex_index]
sf.update()
M['Nodo']=M['Code']=M['Foulard']; M['Cercine']=cloth('Canapa',(0xb9a88a,0xa08d6c,0x7d6c4e),420)
for k,v in M.items(): bpy.data.objects[k].data.materials.clear(); bpy.data.objects[k].data.materials.append(v)
# vimini
m,n,l,b=mat('Vimini'); t=T(m); g=t.add('ShaderNodeNewGeometry').outputs['Random Per Island']; o=t.add('ShaderNodeTexCoord').outputs['Object']
c=t.ramp(g,[(0,hx(0x8a5f34)),(.4,hx(0xb48850)),(.75,hx(0xc79d62)),(1,hx(0x9a7040))]); c=t.mix(t.math('MULTIPLY',t.noise(o,55,5),.6),c,hx(0x6e4824)); c=t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',t.noise(o,240,2),.66),.5),c,hx(0x4a2e16)); l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=.5
l.new(t.bump(t.noise(o,300,4),.4,.0008),b.inputs['Normal']); bk=bpy.data.objects['Cesta']; bk.data.materials.append(m)
# ---------- peli: ciglia e sopracciglia
def strands(name,items,col,mt):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=1; c.bevel_resolution=1
    for pts,r in items:
        s=c.splines.new('POLY'); s.points.add(len(pts)-1)
        for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=r*(1-.85*i/(len(pts)-1))
    o=bpy.data.objects.new(name,c); sc.collection.objects.link(o); c.materials.append(mt); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.convert(target='MESH'); o=bpy.context.object
    gg=o.vertex_groups.new(name='Head'); gg.add(range(len(o.data.vertices)),1,'REPLACE'); a=o.modifiers.new('Armature','ARMATURE'); a.object=rig; return o
hm,_,_,b=mat('Peli'); b.inputs['Base Color'].default_value=(.012,.007,.005,1); b.inputs['Roughness'].default_value=.45
pi_=math.pi; it=[]
for s in (1,-1):
    for i in range(330):
        u=rnd.random(); x=eye.x-.0165+u*.041; wd=.0036*(math.sin(math.pi*min(1,u*.75+.22))**.8)*(1-.55*max(0,u-.6)/.4); z=eye.z+.0205+.0052*math.sin(math.pi*min(1,u*1.05)**.9*.92)-.0045*max(0,u-.62)/.38+rnd.uniform(-1,1)*wd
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
        pts=[p+V((side*L*k/5,-L*.95*math.sin(k/5*1.35),L*(.75*(k/5)**2.2)-.0002)) for k in range(6)]; it.append((pts,.00011))
strands('Ciglia',it,None,hm); print('ciglia',len(it))
it=[]; K_=V((0,.07,1.524)); tries=0
while len(it)<5200 and tries<90000: # capelli corti tirati verso il nodo
    tries+=1; a=rnd.uniform(0,2*pi_); d=V((math.sin(a),-math.cos(a),0)); z=rnd.uniform(1.465,1.6); h=bv.ray_cast(V((0,.0,z))+d*.3,-d)
    if not h[0] or hairm(h[0])<rnd.uniform(.25,.8): continue
    p,no=h[0],h[1]; L=rnd.uniform(.018,.03); q=p.copy(); pts=[]
    for k in range(6):
        g=(K_-q); g=(g-no*g.dot(no)); g=g.normalized()+V((0,0,rnd.uniform(-.12,.12))); pts.append(q+no*(.0004+.0006*k/5+rnd.uniform(0,.0004))); q=q+g*L/5; hh=bv.find_nearest(q); q,no=hh[0],hh[1]
    if min((x.y-EARY)**2/.028**2+(x.z-EARZ)**2/.04**2 if abs(x.x)>.066 else 9 for x in pts)<1: continue
    it.append((pts,rnd.uniform(.00006,.0001)))
r2=random.Random(5); n0=len(it); tries=0
while len(it)<n0+2600 and tries<60000: # sulla fronte: pettinati in su e indietro, sotto il foulard
    tries+=1; a=r2.uniform(-1.15,1.15); d=V((math.sin(a),-math.cos(a),0)); z=r2.uniform(1.565,1.6); h=bv.ray_cast(V((0,.0,z))+d*.3,-d)
    if not h[0] or frontm(h[0])<r2.uniform(.05,.75): continue
    q,no=h[0],h[1]; L=r2.uniform(.012,.02); pts=[]
    for k in range(6):
        g=V((r2.uniform(-.1,.1)+q.x*6,.35,1)); g=(g-no*g.dot(no)).normalized(); pts.append(q+no*(.0004+.0006*k/5)); hh=bv.find_nearest(q+g*L/5); q,no=hh[0],hh[1]
    it.append((pts,r2.uniform(.00006,.0001)))
strands('Capelli',it,None,hm); print('capelli',len(it))
# ---------- sandali
lm,_,_,b=mat('Cuoio'); t=T(lm); o=t.add('ShaderNodeTexCoord').outputs['Object']; lm.node_tree.links.new(t.mix(t.noise(o,30,5),hx(0x5a3820),hx(0x7d5230)),b.inputs['Base Color']); lm.node_tree.links.new(t.bump(t.noise(o,350,4),.35,.0008),b.inputs['Normal']); b.inputs['Roughness'].default_value=.55
import mathutils.geometry as mg
SH=[]
for s,l_ in ((1,'_l'),(-1,'_r')):
    f=[p for p in P if p.x*s>0 and p.z<.028]; h=[f[i] for i in mg.convex_hull_2d([(p.x,p.y) for p in f])]; c=sum((V((p.x,p.y)) for p in h),V((0,0)))/len(h)
    # contorno liscio
    out=[]; N=72
    for i in range(N):
        a=2*math.pi*i/N; d=V((math.cos(a),math.sin(a))); out.append(c+d*(max(0,min(.3,1/max(1e-6,max(((V((q.x,q.y))-c).dot(d.orthogonal())*0+0) for q in h)+1e-9))) if False else 0))
    def rad(d):
        best=0
        for i in range(len(h)):
            p,q=V((h[i].x,h[i].y))-c,V((h[(i+1)%len(h)].x,h[(i+1)%len(h)].y))-c; e=q-p; den=d.x*e.y-d.y*e.x
            if abs(den)<1e-12: continue
            tt=(p.x*e.y-p.y*e.x)/den; uu=(p.x*d.y-p.y*d.x)/den
            if tt>0 and -1e-6<=uu<=1+1e-6: best=max(best,tt)
        return best
    out=[c+V((math.cos(2*math.pi*i/N),math.sin(2*math.pi*i/N)))*(rad(V((math.cos(2*math.pi*i/N),math.sin(2*math.pi*i/N))))+.0045) for i in range(N)]
    vv=[]; ff=[]
    for rr,z in ((.0,.0006),(.35,.0006),(.7,.0006),(.97,.0006),(1,-.0008),(1.006,-.005),(1.0,-.0055),(1.01,-.006),(1.01,-.0125),(.98,-.0135),(.6,-.0135),(0,-.0135)):
        for p in out: q=c+(p-c)*rr; vv.append((q.x,q.y,z))
    # il piede sta col tallone un poco alzato: la suola gli arriva sotto, più spessa dietro
    hy=[(y,min([q.z for q in f if abs(q.y-y)<.011] or [0])) for y in np.arange(min(q.y for q in f)-.01,max(q.y for q in f)+.011,.008)]
    hs=np.array([h_ for _,h_ in hy]); hs=np.convolve(np.pad(hs,2,'edge'),np.ones(5)/5,'valid')
    ys=np.array([y for y,_ in hy]); hs=np.where(ys<-.11,np.minimum(hs,.0035),hs)
    vv=[(x_,y_,z_+max(0,float(np.interp(y_,ys,hs))-.0008)*min(1,max(0,(z_+.0135)/.0141))) for x_,y_,z_ in vv]
    K=12; ff=[(k*N+i,(k+1)*N+i,(k+1)*N+(i+1)%N,k*N+(i+1)%N) for k in range(K-1) for i in range(N)]
    md=bpy.data.meshes.new('Suola'); md.from_pydata(vv,[],ff); bm=bmesh.new(); bm.from_mesh(md); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(md); bm.free()
    so=bpy.data.objects.new('Suola'+l_,md); sc.collection.objects.link(so); by=B['foot'+l_].tail_local.y
    gf,gb=so.vertex_groups.new(name='foot'+l_),so.vertex_groups.new(name='ball'+l_)
    for v in md.vertices: k=min(1,max(0,.5+(by-v.co.y)/.045)); gf.add([v.index],1-k,'REPLACE'); gb.add([v.index],k,'REPLACE')
    SH.append(so)
    # strisce: attorno al piede, su un piano
    def strap(nm,cen,ax,w,lo,hi):
        ax=V(ax).normalized(); up=V((0,0,1)); up=(up-ax*up.dot(ax)).normalized(); sd=ax.cross(up); vv=[]; A,Wd=64,8
        for i in range(A+1):
            a=lo+(hi-lo)*i/A; d=sd*math.cos(a)+up*math.sin(a)
            for j in range(Wd+1):
                o=cen+ax*(j/Wd-.5)*w; hh=bv.ray_cast(o+d*.12,-d); q=hh[0] if hh[0] else o; vv.append(q+d*.0012)
        g=np.array(vv).reshape(A+1,Wd+1,3)
        for _ in range(3): g[1:-1]=np.maximum(0,0)+(g[:-2]+g[2:]+2*g[1:-1])/4
        vv=[]; 
        for q in g.reshape(-1,3):
            hh=bv.find_nearest(q); q=V(q); sdist=(q-hh[0]).dot(hh[1]); vv.append(q+hh[1]*max(0,.0014-sdist))
        ff=[(i*(Wd+1)+j,(i+1)*(Wd+1)+j,(i+1)*(Wd+1)+j+1,i*(Wd+1)+j+1) for i in range(A) for j in range(Wd)]
        md=bpy.data.meshes.new(nm); md.from_pydata(vv,[],ff); x=bpy.data.objects.new(nm+l_,md); sc.collection.objects.link(x); bm=bmesh.new(); bm.from_mesh(md); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        f0=bm.faces[:][len(ff)//2]; 
        if f0.normal.dot(f0.calc_center_median()-cen)<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
        bm.to_mesh(md); bm.free()
        for gr in body.vertex_groups: x.vertex_groups.new(name=gr.name)
        bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active=x
        dt=x.modifiers.new('t','DATA_TRANSFER'); dt.object=body; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}; dt.vert_mapping='POLYINTERP_NEAREST'; bpy.ops.object.modifier_apply(modifier='t'); so_=x.modifiers.new('g','SOLIDIFY'); so_.thickness=.0022; so_.offset=1; SH.append(x)
    ft=[p for p in P if p.x*s>0 and p.z<.1]
    def cn(y,dz): q=[p for p in ft if abs(p.y-y)<.008 and p.z<.08]; return V(((min(p.x for p in q)+max(p.x for p in q))/2,y,min(p.z for p in q)+dz))
    strap('Striscia',cn(-.075,.006),(0,1,0),.026,-.25,math.pi+.25); strap('Striscia2',cn(-.012,.01),(0,1,.45),.018,-.25,math.pi+.25)
    an=B['foot'+l_].head_local; strap('Cinturino',V((an.x,an.y+.008,an.z+.012)),(0,.25,1),.012,0,2*math.pi)
for x in SH:
    x.data.materials.append(lm); a=x.modifiers.new('Armature','ARMATURE'); a.object=rig; a.use_deform_preserve_volume=True
    if x.name.startswith(('Str','Cin')): x.modifiers.move(len(x.modifiers)-1,0)
    for p in x.data.polygons: p.use_smooth=True
# ---------- frutta che cade nella cesta
from math import pi
import sys; sys.path.insert(0,os.path.abspath('tools')); import cesta
def ob(nm,vv,ff,mt,uv=None):
    md=bpy.data.meshes.new(nm); md.from_pydata(vv,[],ff); x=bpy.data.objects.new(nm,md); sc.collection.objects.link(x); md.materials.append(mt)
    bm=bmesh.new(); bm.from_mesh(md); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(md); bm.free()
    for p in md.polygons: p.use_smooth=True
    return x
def grid(f,A,K): return [f(2*pi*i/A,k/K) for k in range(K+1) for i in range(A)],[(k*A+i,k*A+(i+1)%A,(k+1)*A+(i+1)%A,(k+1)*A+i) for k in range(K) for i in range(A)]
def fm(nm,c1,c2,scale,rough,bs,bd,extra=None):
    m,n,l,b=mat(nm); t=T(m); o=t.add('ShaderNodeTexCoord').outputs['Object']; inf=t.add('ShaderNodeObjectInfo').outputs['Random']; c=t.mix(t.noise(o,scale,4),hx(c1),hx(c2)); 
    if extra: c=extra(t,c,o)
    c=t.add('ShaderNodeHueSaturation',{'Hue':t.math('ADD',.49,t.math('MULTIPLY',inf,.02)),'Value':t.math('ADD',.85,t.math('MULTIPLY',inf,.3)),'Color':c}).outputs[0]
    l.new(c,b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough; b.inputs['Subsurface Weight'].default_value=.08; b.inputs['Subsurface Scale'].default_value=.005
    if bs: l.new(t.bump(t.add('ShaderNodeTexVoronoi',{'Vector':o,'Scale':bs},feature='SMOOTH_F1').outputs[0],.35,bd),b.inputs['Normal'])
    return m
gz=lambda t,o,a,b_:t.add('ShaderNodeMapRange',{0:t.add('ShaderNodeSeparateXYZ',{0:o}).outputs[2],1:a,2:b_},interpolation_type='SMOOTHSTEP').outputs[0]
mo=fm('Arancia',0xe07a14,0xf09a28,25,.38,420,.0008); mg_=fm('Mango',0xd8a028,0xe0b840,22,.33,0,0,lambda t,c,o:t.mix(t.math('MULTIPLY',gz(t,o,-.01,.045),.85),c,hx(0xb83a22))); mb=fm('Banana',0xe0b428,0xeac648,14,.42,0,0,lambda t,c,o:t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',t.noise(o,75,4),.63),.75),c,hx(0x5a3a18)))
gr=fm('Foglia',0x3a6a2a,0x557f34,30,.45,0,0); br=fm('Picciolo',0x4a3a1c,0x3a2c14,60,.7,0,0); mp=fm('Ananas',0xb07a28,0xc89a3a,40,.5,0,0)
F=[]
for i in range(17):
    R=rnd.uniform(.035,.040); f=lambda a,k:V((math.sin(pi*k)*math.cos(a)*R,math.sin(pi*k)*math.sin(a)*R,math.cos(pi*k)*R*.95-(.0035*math.exp(-(k/.07)**2) if k<.3 else 0)))
    x=ob('Arancia',*grid(f,40,24),mo); d=ob('Rosetta',*grid(lambda a,k:V((math.cos(a)*k*.006*(1+.35*math.cos(a*5)),math.sin(a)*k*.006*(1+.35*math.cos(a*5)),R*.95-.0023+.001*(1-k))),30,3),gr); d.parent=x; F.append((x,R))
for i in range(8):
    f=lambda a,k:(lambda w:1.1*V((math.sin(pi*k)*math.cos(a)*.035*w+.010*math.sin(pi*k)*math.cos(pi*k),math.sin(pi*k)*math.sin(a)*.030*w,math.cos(pi*k)*.052)))(1+.12*math.cos(pi*k)); F.append((ob('Mango',*grid(f,40,28),mg_),.045))
for i in range(9):
    def f(a,k):
        q=(k-.5)*1.95; c=V((0,math.sin(q)*.088,.088-math.cos(q)*.088)); nr=V((0,-math.sin(q),math.cos(q))); r=.0158*(min(1,(1-k)*4.5+.14)**.75)*(min(1,k*3.6+.2)**.85); r*=1+.045*math.cos(a*5); return (c+V((1,0,0))*math.cos(a)*r+nr*math.sin(a)*r)*1.2
    F.append((ob('Banana',*grid(f,30,40),mb),.05))
def pf(a,k):
    r=.045*math.sin(pi*(.06+.88*k))**.55; z=.075-.15*k; best=1e9; u=a/(2*pi); s=0
    p1,p2=(u*8+k*6.5)%1,(u*8-k*6.5)%1; e=min(abs(p1-.5),.5)*2,min(abs(p2-.5),.5)*2; s=(1-max(e)**3)*.0045+(.0035*math.exp(-((e[0]**2+e[1]**2)/.03))); return V((math.cos(a)*(r+s),math.sin(a)*(r+s),z))
PINE=[]
for sc_ in (1,.9): # ananas intero: 20 cm senza ciuffo, 12 di diametro
    pn=ob('Ananas',*grid(lambda a,k:(lambda q:V((q.x*1.14,q.y*1.14,q.z*1.36))*sc_)(pf(a,k)),192,150),mp); lv=[];lf=[]
    for i in range(58):
        a=i*2.39996; q=i/58; L=.085+.10*(1-abs(q-.55)); lean=1.15*(1-q)+.12; o=len(lv); 
        for k in range(9):
            s=k/8; ang=lean*(.35+.9*s); r=.012*(1-q)+L*s*math.sin(ang); z=.094+L*s*math.cos(ang); w=.0115*(1-s)**.6*(1-.3*q)+.0002
            c=V((math.cos(a)*r,math.sin(a)*r,z)); sd=V((-math.sin(a),math.cos(a),0)); nn=V((math.cos(a),math.sin(a),0))
            lv+=[sc_*x for x in (c-sd*w+nn*-.002*(1-s),c-nn*-.0015*(1-s),c+sd*w+nn*-.002*(1-s))]
        lf+=[(o+k*3+j,o+k*3+j+1,o+k*3+j+4,o+k*3+j+3) for k in range(8) for j in (0,1)]
    cr=ob('Ciuffo',lv,lf,gr); cr.parent=pn; F.append((pn,.06)); PINE.append((pn,sc_))
Z=bk.matrix_world.copy(); top=Z.translation
bowl=ob('Conca',*grid(lambda a,k:(lambda p:V((math.cos(a)*(p.x-.013),math.sin(a)*(p.x-.013),p.y+.005)) if k<1 else V((math.cos(a)*(cesta.R-.021),math.sin(a)*(cesta.R-.021),cesta.H+.035)))(cesta.prof(min(1,k*1.05+.001))),64,30),mo); bowl.matrix_world=Z
bpy.ops.rigidbody.world_add(); sc.rigidbody_world.point_cache.frame_end=400; sc.rigidbody_world.substeps_per_frame=10; sc.rigidbody_world.solver_iterations=30
def rb(x,ty,sh,mass=.2):
    bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); bpy.context.view_layer.objects.active=x; bpy.ops.rigidbody.object_add(type=ty); r=x.rigid_body; r.collision_shape=sh; r.mass=mass; r.friction=.7; r.restitution=0; r.use_margin=True; r.collision_margin=.0004; r.linear_damping=.3; r.angular_damping=.5
rb(bowl,'PASSIVE','MESH')
# falso fondo di foglie secche: la frutta comincia poco sotto l'orlo e fa la cupola
fz=lambda r:.137-.028*(r/.222)**2
fo=ob('Fondo',*grid(lambda a,k:V((math.cos(a)*k*.222,math.sin(a)*k*.222,fz(k*.222)+.0025*math.sin(a*7+k*20)*k)),64,16),fm('Foglie secche',0x4e3a20,0x684e2c,60,.9,0,0)); fo.matrix_world=Z; rb(fo,'PASSIVE','MESH')
# la mano sull'orlo è un ostacolo: si prende dal passo e si porta nel riferimento della cesta
lv_=body.modifiers['Multires'].levels; body.modifiers['Multires'].levels=0; sc.frame_set(sc['inizio']); e_=body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); Mi=bk.matrix_world.inverted()@body.matrix_world; q_=[Mi@v.co for v in e_.vertices]; ok_=[c.z>-.02 and math.hypot(c.x,c.y)<.36 and c.z<.4 for c in q_]; ff_=[tuple(p.vertices) for p in e_.polygons if all(ok_[i] for i in p.vertices)]; us=sorted({i for f_ in ff_ for i in f_}); ix={i:n_ for n_,i in enumerate(us)}
ma=ob('ManoUrto',[q_[i]*1 for i in us],[tuple(ix[i] for i in f_) for f_ in ff_],mo); print('mano',len(us)); body.modifiers['Multires'].levels=lv_; sc.frame_set(1); ma.matrix_world=Z; rb(ma,'PASSIVE','MESH')
order=[x for x,_ in F]; k=0; rnd.shuffle(order)
for x in order:
    if x.name.startswith('Ananas'): # in piedi, un po' inclinati, appoggiati al fondo
        n_=[q for q,_ in PINE].index(x); x.location=top+[V((.06,.075,.219)),V((-.085,-.03,.207))][n_]; x.rotation_euler=[(-.30,.22,0),(.16,-.34,1)][n_]; rb(x,'PASSIVE','CONVEX_HULL',.9); continue
    a=k*2.4; r=.17 if k<17 else .11; x.location=top+V((math.cos(a)*r,math.sin(a)*r,.195+.028*k)); x.rotation_euler=(rnd.uniform(-.6,.6),rnd.uniform(-.6,.6),rnd.uniform(0,6)); rb(x,'ACTIVE','CONVEX_HULL'); k+=1
nasc=[x for x in sc.objects if not x.rigid_body and not x.hide_viewport and x is not bk]
for x in nasc: x.hide_viewport=True
import time; t0_=time.time(); sc.gravity=(0,0,-3)
for f in range(1,241):
    sc.frame_set(f)
    if f in(5,20,240): print('caduta',f,round(time.time()-t0_,1),'s',flush=True)
fin=[x.matrix_world.copy() for x in order]; sc.frame_set(1);
for x in nasc: x.hide_viewport=False
sc.gravity=(0,0,-9.81); bpy.ops.rigidbody.world_remove(); bpy.data.objects.remove(bowl); bpy.data.objects.remove(ma); fo.parent=bk; fo.matrix_parent_inverse=bk.matrix_world.inverted()
for x,mw in zip(order,fin):
    if x.rigid_body: 
        bpy.context.view_layer.objects.active=x; x.select_set(True); bpy.ops.rigidbody.object_remove()
    x.matrix_world=mw; q=Z.inverted()@mw.translation; print(x.name,[round(c,3) for c in q],'DENTRO' if math.hypot(q.x,q.y)<.25 and .05<q.z<.4 else 'FUORI')
    if not (math.hypot(q.x,q.y)<.25 and .05<q.z<.4): [bpy.data.objects.remove(c_) for c_ in list(x.children)]; bpy.data.objects.remove(x); continue
    x.parent=bk; x.matrix_parent_inverse=bk.matrix_world.inverted()
sc.rigidbody_world and None
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/6_dettagli.blend'))
