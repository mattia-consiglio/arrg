import bpy,os,sys,json,math,numpy as np
sys.path.insert(0,os.path.abspath('tools'))
from mathutils import Vector as V,Matrix,Quaternion as Q
from mathutils.bvhtree import BVHTree
import cesta
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/2_scheletro.blend'))
rig=bpy.data.objects['Scheletro']; B=rig.data.bones; sc=bpy.context.scene; sc.render.fps=30
REST={b.name:b.matrix_local.copy() for b in B}; PAR={b.name:(b.parent.name if b.parent else None) for b in B}; LEN={b.name:b.length for b in B}
ORDER=[b.name for b in B.data.bones] if False else []
def visit(b):
    ORDER.append(b.name)
    for c in b.children: visit(c)
visit(B['root'])
src=json.load(open('work/walk.json')); SR={k:Matrix(v) for k,v in src['rest'].items()}
def smat(n,u):
    x=(u%1)*48; i=int(x); f=x-i; a,b=Matrix(src['frames'][i][n]),Matrix(src['frames'][min(48,i+1)][n])
    q=a.to_quaternion().slerp(b.to_quaternion(),f); return a.translation.lerp(b.translation,f),q
def delta(n,u): return smat(n,u)[1]@SR[n].to_quaternion().inverted()
def mean(n):
    qs=[delta(n,k/24) for k in range(24)]; s=Q((0,0,0,0)); 
    v=np.sum([np.array(q)*(1 if q.dot(qs[0])>0 else -1) for q in qs],0); return Q(v/np.linalg.norm(v))
MEAN={n:mean(n) for n in ('pelvis','spine_03','Head')}
def dev(n,u,k): return Q().slerp(delta(n,u)@MEAN[n].inverted(),k)
pz=[smat('pelvis',k/48)[0] for k in range(48)]; zlo,zhi=min(p.z for p in pz),max(p.z for p in pz); xm=sum(p.x for p in pz)/48
def frame(d,h):
    d=d.normalized(); s=h-d*h.dot(d); s.normalize(); return Matrix((d,s,d.cross(s))).transposed()
def aim(n,head,d,h,rh):
    r=REST[n].to_3x3(); rd=r.col[1]
    m=(frame(d,h)@frame(rd,rh).transposed()@r).to_4x4(); m.translation=head; return m
def follow(n,P,extra=None):
    p=PAR[n]; m=P[p]@REST[p].inverted()@REST[n]
    if extra: m=m@extra.to_matrix().to_4x4()
    return m
def two(a,b,l1,l2,pole):
    d=b-a; L=d.length
    if L>l1+l2-.0015: b=a+d*((l1+l2-.0015)/L); L=l1+l2-.0015
    d=(b-a).normalized(); x=(l1*l1+L*L-l2*l2)/(2*L); h=math.sqrt(max(0,l1*l1-x*x)); p=(pole-d*pole.dot(d)).normalized()
    return a+d*x+p*h,b
SOLE=[V((0,.05,0)),V((0,-.068,0)),V((0,-.145,0))]
K=.80/.83*.93
def sole(R,ank,toe):  # punto più basso rispetto alla caviglia
    pts=[]
    return pts
MYA={s:REST['foot'+s].translation for s in ('_l','_r')}
def foot(s,u):
    p,_=smat('foot'+s,u); df,db=delta('foot'+s,u),delta('ball'+s,u)
    def low(ank,ball,scale):
        heel=V((0,.05*scale,-ank.z)); bl=V((0,ball.y-ank.y,-ank.z)); t=V((0,-.078*scale,-0.0))
        c=df@bl; return min((df@heel).z,c.z,(c+db@t).z)
    sr=SR['foot'+s].translation; clear=p.z+low(sr,SR['ball'+s].translation,1.1)
    my=MYA[s]; z=max(0,clear*K-.002)-low(my,REST['ball'+s].translation,1)
    side=1 if s=='_l' else -1
    return V((side*(.075+.006),(p.y-sr.y)*K+my.y,z)),df,db
RAW=foot
def bally(s,u):
    a,df,db=RAW(s,u); return a.y+(df@(REST['ball'+s].translation-MYA[s])).y
ST0,ST1=.03,.46
VEL=(bally('_l',.36)-bally('_l',.06))/.30
MID=bally('_l',.21)
def fix(v): # v: fase del piede, 0 = tocca terra
    lin=lambda x: MID+VEL*(x-.21)-bally('_l',x)
    v%=1
    if ST0<=v<=ST1: return lin(v)
    x=((v-ST1)%1)/(1-ST1+ST0); x=x*x*(3-2*x); return lin(ST1)*(1-x)+lin(ST0)*x
def foot(s,u):
    a,df,db=RAW(s,u); a.y+=fix(u if s=='_l' else u+.5); return a,df,db
CROWN=REST['Head']@V((0,LEN['Head'],0))
CESTO=Matrix.Translation(V((0,-.04,CROWN.z+.0155)))@Matrix.Rotation(math.radians(20),4,'Z')
basket=cesta.build(); basket.matrix_world=CESTO; bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
bv=BVHTree.FromPolygons([CESTO@v.co for v in basket.data.vertices],[p.vertices for p in basket.data.polygons])
# presa: mano destra sull'orlo, nel riferimento della testa a riposo
az=math.radians(200); out=V((math.cos(az),math.sin(az),0)); C=CESTO.translation
up=(V((0,0,1))-out*.12).normalized(); dors=(out-up*out.dot(up)).normalized()
hm=Matrix((up.cross(dors),up,dors)).transposed()
FN=('thumb','index','middle','ring','pinky')
RAD={'thumb':.0095,'index':.0082,'middle':.0082,'ring':.0078,'pinky':.0068}
def segclear(a,b,r,n=7):
    m=9
    for i in range(n):
        q=a.lerp(b,i/(n-1)); hit=bv.find_nearest(q); m=min(m,hit[3]-r)
    return m
def hand(at):
    H=hm.to_4x4(); H.translation=at; return H
P0={}
def palm(at):
    H=hand(at); m=9
    for f in FN[1:]:
        k=(H@REST['hand_r'].inverted()@REST[f+'_01_r']).translation; m=min(m,segclear(at.lerp(k,.35),k,.0125))
    return m
rimz=C.z+cesta.H; best=None
at=C+out*(cesta.R+.09); at.z=rimz-.088
while palm(at)>.0008: at-=out*.0005
print('POLSO',at,'aria palmo',round(palm(at),4))
ADD={}
for s in 'lr':
    mid=REST['middle_01_'+s].to_3x3().col[1]
    for f in FN:
        r=REST[f+'_01_'+s].to_3x3(); d=r.inverted()@mid; a=math.atan2(-d.x,d.y)
        for k in (.45,.75): ADD[f,s,k]=Q((0,0,1),a*k) if f!='thumb' else Q()
def fingers(H,close):
    ext={}; P={'hand_r':H}
    for f in FN:
        if f=='thumb':
            best=None
            for zz in range(-50,51,5):
                for xx in range(-60,61,5):
                    e=Q((0,0,1),math.radians(zz))@Q((1,0,0),math.radians(xx)); PP=dict(P); m=9
                    for k in (1,2,3):
                        n=f'{f}_0{k}_r'; PP[n]=follow(n,PP,e if k==1 else Q((1,0,0),-math.radians(8))); m=min(m,segclear(PP[n].translation if k>1 else PP[n]@V((0,.012,0)),PP[n]@V((0,LEN[n],0)),RAD[f]))
                    c=abs(m-.001)*400+(abs(zz)+abs(xx))/60
                    if m>.0004 and (best is None or c<best[0]): best=(c,e,PP,m,zz,xx)
            _,e,P2,m,zz,xx=best; print('pollice aria mm',round(m*1000,1),zz,xx); P.update(P2); ext.update({f'{f}_01_r':e,f'{f}_02_r':Q((1,0,0),-math.radians(8)),f'{f}_03_r':Q((1,0,0),-math.radians(8))}); continue
        for k in (1,2,3):
            n=f'{f}_0{k}_r'; lim=(75,85,60)[k-1] if f!='thumb' else (25,35,30)[k-1]; ang=0; e=Q()
            if k==1: e=ADD[f,'r',.45]
            while ang<lim:
                a2=ang+1; e2=(ADD[f,'r',.45] if k==1 else Q())@Q((1,0,0),-math.radians(a2)); m=follow(n,P,e2); t=m@V((0,LEN[n],0))
                # chiudendosi, né questa falange né le prossime distese entrano nell'oggetto
                if segclear(m.translation,t,RAD[f]*(1 if k<3 else .93))<.0006: break
                ang,e=a2,e2
            P[n]=follow(n,P,e); ext[n]=e; tip=P[n]@V((0,LEN[n],0))
            if close: print(n,ang,'aria mm',round(1000*segclear(P[n].translation,tip,RAD[f]),1))
    return ext
CURL=fingers(hand(at),True)
HANDREL=REST['Head'].inverted()@hand(at)
def pose(u):
    P={}; P['root']=REST['root'].copy(); X={}
    p,_=smat('pelvis',u); z=(p.z-zlo)/(zhi-zlo)
    def body(n,q,pos):
        m=(q.to_matrix()@REST[n].to_3x3()).to_4x4(); m.translation=pos; P[n]=m
    off=V(((p.x-xm)*.75,0,-.034+.03*z)); qp=dev('pelvis',u,.8); body('pelvis',qp,REST['pelvis'].translation+off)
    qc=dev('spine_03',u,.45); lean=Q((1,0,0),math.radians(2)); 
    for i,n in enumerate(('spine_01','spine_02','spine_03')):
        q=qp.slerp(lean@qc,(i+1)/3); body(n,q,P[PAR[n]]@V((0,LEN[PAR[n]],0)))
    qh=dev('Head',u,.12)
    body('neck_01',qc.slerp(qh,.5),P['spine_03']@V((0,LEN['spine_03'],0))); body('Head',qh,P['neck_01']@V((0,LEN['neck_01'],0)))
    for s,sg in (('_l',1),('_r',-1)):
        P['thigh'+s]=follow('thigh'+s,P); h=P['thigh'+s].translation; a,df,db=foot(s,u); a.x+=off.x*.15
        kn,a=two(h,a,LEN['thigh'+s],LEN['calf'+s],V((sg*.1,-1,0))); hint=V((sg*.1,-1,0))
        P['thigh'+s]=aim('thigh'+s,h,kn-h,hint,V((0,-1,0))); P['calf'+s]=aim('calf'+s,kn,a-kn,hint,V((0,-1,0)))
        body('foot'+s,df,a); body('ball'+s,db,P['foot'+s]@V((0,LEN['foot'+s],0)))
        n='clavicle'+s; w=None
        if s=='_r': P[n]=follow(n,P,None); q=Q((0,1,0),math.radians(24)); m=(q.to_matrix()@P[n].to_3x3()).to_4x4(); m.translation=P[n].translation; P[n]=m
        else: P[n]=follow(n,P)
        sh=P[n]@V((0,LEN[n],0)); l1,l2=LEN['upperarm'+s],LEN['lowerarm'+s]
        if s=='_r':
            Hm=P['Head']@HANDREL; w=Hm.translation; pole=V((-1,-.25,-.15))
        else:
            ph=math.sin(math.tau*(u-.27)); ang=math.radians(2+15*ph); bend=.978-.022*max(0,ph)
            d=V((.2,-math.sin(ang),-math.cos(ang))).normalized(); w=sh+d*(l1+l2)*bend; pole=V((.35,1,0))
        el,w=two(sh,w,l1,l2,pole); d=(w-sh).normalized(); pp=(pole-d*pole.dot(d)).normalized()
        P['upperarm'+s]=aim('upperarm'+s,sh,el-sh,pp,V((0,1,0))); fore=aim('lowerarm'+s,el,w-el,pp,V((0,1,0)))
        if s=='_l':
            P['lowerarm_l']=fore; m=follow('hand_l',P,Q((0,1,0),math.radians(0))); P['hand_l']=m
        else:
            # metà della torsione della mano la prende l'avambraccio, che non si strizza al polso
            f0=fore@REST['lowerarm_r'].inverted()@REST['hand_r']; y=fore.to_3x3().col[1]
            za,zb=f0.to_3x3().col[2],Hm.to_3x3().col[2]; za=za-y*za.dot(y); zb=zb-y*zb.dot(y); tw=za.angle(zb)*(1 if za.cross(zb).dot(y)>0 else -1)
            X['tw']=math.degrees(tw); q=Q(y,tw*.55); m=(q.to_matrix()@fore.to_3x3()).to_4x4(); m.translation=el; P['lowerarm_r']=m; Hm.translation=w; P['hand_r']=Hm
        for f in FN:
            for k in (1,2,3):
                n=f'{f}_0{k}{s}'; P[n]=follow(n,P,CURL[n] if s=='_r' else (ADD[f,'l',.75] if k==1 else Q())@Q((1,0,0),-math.radians((14,24,14)[k-1]*(.6 if f=='thumb' else 1+.12*FN.index(f)))))
    return P,X
def basis(P):
    o={}
    for n in ORDER:
        p=PAR[n]; r=(P[p]@REST[p].inverted()@REST[n]) if p else REST[n]; m=r.inverted()@P[n]; o[n]=(m.to_quaternion(),m.translation.copy())
    return o
SETTLE,HOLD,CYC,N=24,6,36,2
rig.animation_data_create(); act=bpy.data.actions.new('Camminata con cesta'); rig.animation_data.action=act
for p in rig.pose.bones: p.rotation_mode='QUATERNION'
poses=[basis(pose(k/CYC)[0]) for k in range(CYC)]
print('TORSIONE POLSO',[round(pose(k/6)[1]['tw']) for k in range(6)])
last={}
def key(f,b):
    for n,(q,t) in b.items():
        pb=rig.pose.bones[n]
        if n in last and last[n].dot(q)<0: q=-q
        last[n]=q; pb.rotation_quaternion=q; pb.keyframe_insert('rotation_quaternion',frame=f)
        if t.length>1e-5 or n=='pelvis': pb.location=t; pb.keyframe_insert('location',frame=f)
idq={n:(Q(),V()) for n in ORDER}
for f in range(1,SETTLE+1,1):
    k=(f-1)/(SETTLE-1); k=k*k*(3-2*k); key(f,{n:(Q().slerp(q,k),t*k) for n,(q,t) in poses[0].items()})
key(SETTLE+HOLD,poses[0]); start=SETTLE+HOLD
for f in range(CYC*N+1): key(start+f,poses[f%CYC])
sc.frame_start=1; sc.frame_end=start+CYC*N; sc['inizio']=start; sc['giro']=CYC
basket.parent=rig; basket.parent_type='BONE'; basket.parent_bone='Head'; sc.frame_set(1); bpy.context.view_layer.update()
basket.matrix_parent_inverse=(rig.matrix_world@rig.pose.bones['Head'].matrix@Matrix.Translation((0,LEN['Head'],0))).inverted(); basket.matrix_basis=CESTO; 
sc.frame_set(start); bpy.context.view_layer.update(); print('ossa', {n:round((rig.pose.bones[n].tail-rig.pose.bones[n].head).length-LEN[n],5) for n in ('upperarm_r','lowerarm_r','thigh_l','calf_r')})
v0=[pose(k/CYC)[0] for k in range(CYC)]; ys=[m['ball_l'].translation.y for m in v0]; sc['velocita']=VEL/1.2; print('ALTEZZA punta mm',[round(m['ball_l'].translation.z*1000) for m in v0]); print('VELOCITA piede a terra m/s',[round((ys[k+1]-ys[k])*30,2) for k in range(0,35)])
print('ANCA-CAVIGLIA estensione',[round((m['foot_l'].translation-m['thigh_l'].translation).length/(LEN['thigh_l']+LEN['calf_l']),3) for m in v0[::3]])
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/3_passo.blend'))
