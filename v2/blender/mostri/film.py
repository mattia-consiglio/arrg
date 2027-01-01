"""Il serpente dettagliato che attacca, un fotogramma ogni 1/24 di secondo.  blender -b --python film.py -- cartella sputo|morso [w= h= campioni= da= a= di=]

La palla d'acido è `forma`: una sfera gonfiata da onde di quattro misure che scorrono, più nove gocce staccate."""
import sys, os, math, time; R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sys.path[:0]=[R+'/mostri',R+'/comune',R+'/navi']; arg=sys.argv[sys.argv.index('--')+1:]; kw=dict(q.split('=') for q in arg if '=' in q)
import numpy as np, mostri, colpo, attacco; attacco.RICCO=True
import bpy, materie, scena, nave
from mathutils import Vector as Vc, Matrix
from forme import *; from attacco import Posto
from mostri import unit, smooth
cart,chi=arg[:2]; W,H=int(kw.get('w',800)),int(kw.get('h',450)); t0=time.time(); UN=mostri.Serpente(True); UN.v=1; print('corpo',round(time.time()-t0,1),flush=True)
def uno(*a): UN.moto=None; UN.giro=(0.,0.,0.); UN.collo=UN.apre=0.; UN.ALZA=type(UN).ALZA; return UN
Cl=mostri.Serpente; mostri.Serpente=uno
B=lambda p:(p[0],-p[2],p[1]); scena.vuota(); sc=scena.scheda(int(kw.get('campioni',20)),W,H); scena.cielo(False,(.72,-.30,.52)); scena.mare(130,onda=.16,notte=False); MAT=materie.natura(False)
def ruota(o,po): M=Matrix(np.array([B(po.fuori(V(*e),True)) for e in ((1,0,0),(0,0,-1),(0,1,0))]).T.tolist()).to_4x4(); M.translation=B(po.p); o.matrix_world=M
def cam(c,d,largo):
    c,d=V(*c),unit(V(*d)); k=bpy.data.objects.new('Camera',bpy.data.cameras.new('Camera')); sc.collection.objects.link(k); sc.camera=k; k.data.sensor_fit='VERTICAL'; k.data.sensor_height=36; k.data.lens=40; k.data.clip_end=2000; k.location=Vc(B(c))+Vc(B(d))*largo*40/36; k.rotation_euler=Vc(B(d)).to_track_quat('Z','Y').to_euler()
FPS=24
if chi=='morso':
    n=nave.Nave('flagship',5,'player',True); in_blender(n.c,materie.tutte(False,tuple(rgb(n.col['flag'])),0),'Nave'); navi=[o for o in bpy.data.objects if o.name.startswith('Nave ')]
    fa=lambda t: float(colpo.morbido(t,(0,0),(1.4,1.),(1.75,1.12),(2.1,2.),(2.45,2.12),(3.7,2.92),(4.,3.))); durata=4.; cam((-7.8,5.1,-2),(.75,.75,-.35),19)
    scena_=lambda t: (*attacco.serpente(fa(t),None)[:2],.0)
else:
    s,colpi=colpo.serpente(); durata=2.7; cam((0,4.6,1.5),(1,.22,.55),15); scena_=lambda t:(*s(t,t/2.7*math.tau),t/2.7)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6,radius=1); ico=bpy.context.object; v0=np.array([v.co[:] for v in ico.data.vertices]); q=materie.Nodi('Acido'); M=q.math; p=q.posto(); no=q.rumore(p,3.2,5,.6); c=q.rampa(no,(.36,(.02,.07,.0)),(.52,(.20,.50,.02)),(.68,(.70,1.,.10))); q.set(Base_Color=c,Roughness=.12); i=q.b.inputs; i['Coat Weight'].default_value=.6; q.l(c,i['Emission Color']); i['Emission Strength'].default_value=.9; i['Subsurface Weight'].default_value=.3; ico.data.materials.append(q.m); [setattr(f,'use_smooth',True) for f in ico.data.polygons]; sat=[]
    for k in range(9): o=ico.copy(); o.data=ico.data.copy(); sc.collection.objects.link(o); sat.append(o)
    bocca=[]
    for c_ in (1.15,2.1): m,po=s(c_,c_/2.7*math.tau); X=po.fuori(m.sposta(V([0,21.5,26.]) if 0 else np.array([[0,22.5,27.]]),c_/2.7*math.tau)*.2*Cl.SCALA)[0]; bocca.append((c_,X)); print('bocca',c_,X.round(2))
    def forma(v,t,seme,forte=1.):
        r=np.random.RandomState(seme); g=0
        for f,a in ((1.3,.20),(2.4,.15),(4.6,.075),(8.,.03)):
            for _ in range(3): k=r.normal(size=3)*f; g=g+a*np.sin(v@k+r.rand()*6.3+t*(5+f*2)*(1 if _%2 else -1))
        return v*(1+forte*g)[:,None]
    def palla(t):
        for o in (ico,*sat): o.hide_render=True
        for n_,(c_,X) in enumerate(bocca):
            e=t-c_+.10
            if not -.45<e<.62: continue
            if n_ and t<c_-.5: continue
            cr=float(smooth(-.45,0,e)); vo=max(0,e-.10); P=X+V(0,1.2*vo-2.4*vo*vo,19*vo) if e>0 else po_bocca(); st=1+.5*min(1,vo*4); ico.hide_render=False
            v=forma(v0,t,3+n_)*V(1,1+0*st,1); v[:,1]=v[:,1]*st+np.where(v[:,1]>0,.35*v[:,1]**2*(st-1),0); ico.data.vertices.foreach_set('co',(v*.62*cr).astype(np.float32).ravel()); ico.data.update(); ico.location=B(P)
            if vo>0:
                r=np.random.RandomState(40+n_)
                for k,o in enumerate(sat): o.hide_render=False; g=.05+.13*r.rand()**2; o.data.vertices.foreach_set('co',(forma(v0,t,50+k,.8)*V(1,1.5,1)*g).astype(np.float32).ravel()); o.data.update(); an=r.rand()*6.3; D=V(math.cos(an)*.9,math.sin(an)*.7,-1.6-2.2*r.rand()); o.location=B(P+D*min(1,vo*5)*(.5+.7*r.rand())+V(0,-3*vo*vo,0))
os.makedirs(cart,exist_ok=True)
for f in range(int(kw.get('da',0)),int(kw.get('a',int(durata*FPS)+1)),int(kw.get('di',1))):
    out=os.path.abspath(f'{cart}/{chi}_{f:03d}.png')
    if os.path.exists(out): continue
    t=f/FPS; m,po,fas=scena_(t); q_=fas*math.tau; m.posa(fas); po_bocca=lambda: po.fuori(m.sposta(np.array([[0,22.5,27.]]),q_)*.2*Cl.SCALA+V(0,m.ALZA,0))[0]
    for o in [o for o in bpy.data.objects if o.name.startswith('Mostro')]: me_=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me_)
    in_blender(m,MAT,'Mostro')
    for o in bpy.data.objects:
        if o.name.startswith('Mostro'): ruota(o,po)
    if chi=='morso': [ruota(o,attacco.NAVE(fa(t),'serpente')) for o in navi]
    else: palla(t)
    sc.render.filepath=out; bpy.ops.render.render(write_still=True); print('f',f,round(time.time()-t0,1),flush=True)
