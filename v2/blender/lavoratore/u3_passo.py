import bpy,os,sys,json,math,numpy as np
sys.path.insert(0,os.path.abspath('tools'))
from mathutils import Vector as V,Matrix,Quaternion as Q
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/2_scheletro.blend'))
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
    return V((side*(.075+.006),(p.y-sr.y)*K+REST['thigh'+s].translation.y+.048,z)),df,db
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
FN=('thumb','index','middle','ring','pinky'); ADD={}
for s in 'lr':
    mid=REST['middle_01_'+s].to_3x3().col[1]
    for f in FN:
        r=REST[f+'_01_'+s].to_3x3(); d=r.inverted()@mid; a=math.atan2(-d.x,d.y)
        for k in (.45,.75): ADD[f,s,k]=Q((0,0,1),a*k) if f!='thumb' else Q()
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
        P[n]=follow(n,P)
        sh=P[n]@V((0,LEN[n],0)); l1,l2=LEN['upperarm'+s],LEN['lowerarm'+s]
        if True:
            ph=math.sin(math.tau*(u-.27+(.5 if s=='_r' else 0))); ang=math.radians(2+15*ph); bend=.978-.022*max(0,ph)
            d=V((sg*.35,-math.sin(ang),-math.cos(ang))).normalized(); w=sh+d*(l1+l2)*bend; pole=V((sg*.35,1,0))
        el,w=two(sh,w,l1,l2,pole); d=(w-sh).normalized(); pp=(pole-d*pole.dot(d)).normalized()
        P['upperarm'+s]=aim('upperarm'+s,sh,el-sh,pp,V((0,1,0))); fore=aim('lowerarm'+s,el,w-el,pp,V((0,1,0)))
        P['lowerarm'+s]=fore; P['hand'+s]=follow('hand'+s,P)
        for f in FN:
            for k in (1,2,3):
                n=f'{f}_0{k}{s}'; P[n]=follow(n,P,(ADD[f,s[1],.75] if k==1 else Q())@Q((1,0,0),-math.radians((14,24,14)[k-1]*(.6 if f=='thumb' else 1+.12*FN.index(f)))))
    return P,X
def basis(P):
    o={}
    for n in ORDER:
        p=PAR[n]; r=(P[p]@REST[p].inverted()@REST[n]) if p else REST[n]; m=r.inverted()@P[n]; o[n]=(m.to_quaternion(),m.translation.copy())
    return o
SETTLE,HOLD,CYC,N=24,6,36,2
rig.animation_data_create(); act=bpy.data.actions.new('Camminata'); rig.animation_data.action=act
for p in rig.pose.bones: p.rotation_mode='QUATERNION'
poses=[basis(pose(k/CYC)[0]) for k in range(CYC)]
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
sc.frame_set(start); bpy.context.view_layer.update(); print('ossa', {n:round((rig.pose.bones[n].tail-rig.pose.bones[n].head).length-LEN[n],5) for n in ('upperarm_r','lowerarm_r','thigh_l','calf_r')})
v0=[pose(k/CYC)[0] for k in range(CYC)]; ys=[m['ball_l'].translation.y for m in v0]; sc['velocita']=VEL/1.2; print('ALTEZZA punta mm',[round(m['ball_l'].translation.z*1000) for m in v0]); print('VELOCITA piede a terra m/s',[round((ys[k+1]-ys[k])*30,2) for k in range(0,35)])
print('ANCA-CAVIGLIA estensione',[round((m['foot_l'].translation-m['thigh_l'].translation).length/(LEN['thigh_l']+LEN['calf_l']),3) for m in v0[::3]])
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('work/uomo/3_passo.blend'))
