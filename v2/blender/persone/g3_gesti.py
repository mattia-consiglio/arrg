# posa e gesto di ogni persona: ossa fisse, mani che stringono davvero, piedi fermi a terra, attrezzi agganciati
import os,sys,math; sys.path.insert(0,os.path.abspath('tools')); os.environ.setdefault('GENTE','minatore'); NOME=os.environ['GENTE']
from gente import CHI; C=CHI[NOME]
src=open('tools/u3_passo.py',encoding='utf8').read(); src=src[:src.index('def basis(P)')].replace('work/uomo/2_scheletro.blend',{'u':'work/uomo','d':'work'}[C['base']]+'/2_scheletro.blend').replace('lean=Q((1,0,0),math.radians(2))','lean=Q((1,0,0),math.radians(LEAN))').replace("json.load(open('work/walk.json'))","json.load(open('work/walk.json'))")
LEAN=C.get('china',2); exec(src); passo=pose
import cose
SM=lambda x:(lambda q:q*q*(3-2*q))(min(1,max(0,x))); rad=math.radians; X_,Y_,Z_=V((1,0,0)),V((0,1,0)),V((0,0,1))
def rot(yaw=0,pitch=0,side=0): return Q(Z_,rad(yaw))@Q(X_,rad(pitch))@Q(Y_,rad(side))
def curva(keys):
    """chiavi (t, valori) su un giro chiuso: curva liscia che non scavalca mai i valori"""
    ks=sorted(((t%1 if t<1 else 0.,tuple(v) if hasattr(v,'__len__') else (v,)) for t,v in keys if t<1),key=lambda k:k[0]); n=len(ks); T=[k[0] for k in ks]; W=[k[1] for k in ks]; D=len(W[0])
    dt=[(T[(i+1)%n]-T[i])%1 or 1 for i in range(n)]; sl=[[(W[(i+1)%n][d]-W[i][d])/dt[i] for d in range(D)] for i in range(n)]
    m=[[0 if sl[i-1][d]*sl[i][d]<=0 else (dt[i-1]+dt[i])*3/((2*dt[i]+dt[i-1])/sl[i-1][d]+(dt[i]+2*dt[i-1])/sl[i][d]) for d in range(D)] for i in range(n)]
    def f(u):
        u%=1; i=max([j for j in range(n) if T[j]<=u] or [n-1]); h=dt[i]; x=((u-T[i])%1)/h; j=(i+1)%n; o=[]
        for d in range(D): a,b=W[i][d],W[j][d]; o.append(a*(1+2*x)*(1-x)**2+m[i][d]*h*x*(1-x)**2+b*x*x*(3-2*x)+m[j][d]*h*x*x*(x-1))
        return o if D>1 else o[0]
    return f
# ---------- la mano che stringe
RAD={'thumb':.0098,'index':.0086,'middle':.0086,'ring':.0082,'pinky':.0072}; PALMO=.0145 if C['base']=='u' else .0125
def pend(p,c,h): q=p-c; return (q-h*q.dot(h)).length
def seg(a,b,c,h,r): return min(pend(a.lerp(b,i/6),c,h) for i in range(7))-r
PRESE={}
def presa(s,r,tilt=20):
    if (s,r,tilt) in PRESE: return PRESE[s,r,tilt]
    H0=REST['hand'+s].inverted(); L={n:H0@REST[n] for n in ORDER if n.endswith(s) and n.startswith(FN)}
    tx=1 if L['thumb_01'+s].translation.x>0 else -1; h=(X_*tx*math.cos(rad(tilt))+Y_*math.sin(rad(tilt))).normalized(); I=Matrix.Identity(4)
    kn=[L[f+'_01'+s].translation for f in FN[1:]]; d=.06
    def libero(d): c=Y_*.080-Z_*d; return min(seg(k*.35,k,c,h,PALMO) for k in kn)-r
    while libero(d)>.0006: d-=.0003
    c=Y_*.080-Z_*d; P={'hand'+s:I.copy()}; ext={}
    def fol(n,e): p=PAR[n]; return P[p]@REST[p].inverted()@REST[n]@e.to_matrix().to_4x4()
    for f in FN[1:]:
        for k in (1,2,3):
            n=f'{f}_0{k}{s}'; lim=(88,105,70)[k-1]; ang=0; e=ADD[f,s[1],.45] if k==1 else Q()
            while ang<lim:
                e2=(ADD[f,s[1],.45] if k==1 else Q())@Q(X_,-rad(ang+1)); m=fol(n,e2)
                if seg(m.translation,m@V((0,LEN[n],0)),c,h,RAD[f]*(1 if k<3 else .93))-r<.0005: break
                ang+=1; e=e2
            P[n]=fol(n,e); ext[n]=e
    best=None
    for zz in range(-60,61,10):
        for xx in range(-70,71,10):
            for fl in (5,25,45):
                e=Q(Z_,rad(zz))@Q(X_,rad(xx)); PP=dict(P); m=9
                for k in (1,2,3):
                    n=f'thumb_0{k}{s}'; p=PAR[n]; PP[n]=PP[p]@REST[p].inverted()@REST[n]@(e if k==1 else Q(X_,-rad(fl))).to_matrix().to_4x4(); a=PP[n]@V((0,.012 if k==1 else 0,0)); b=PP[n]@V((0,LEN[n],0)); m=min(m,seg(a,b,c,h,RAD['thumb'])-r)
                    for f in ('index','middle'):
                        for j in (2,3): q=PP[f'{f}_0{j}{s}']; q1=q@V((0,LEN[f'{f}_0{j}{s}'],0)); m=min(m,min((a.lerp(b,i/4)-q.translation.lerp(q1,g/4)).length for i in range(5) for g in range(5))-RAD['thumb']-RAD[f]) if k>1 else m
                tip=PP[f'thumb_03{s}']@V((0,LEN[f'thumb_03{s}'],0)); co=pend(tip,c,h)*60+(abs(zz)+abs(xx))/45
                if m>.0003 and (best is None or co<best[0]): best=(co,zz,xx,fl)
    if best: _,zz,xx,fl=best; ext.update({f'thumb_01{s}':Q(Z_,rad(zz))@Q(X_,rad(xx)),f'thumb_02{s}':Q(X_,-rad(fl)),f'thumb_03{s}':Q(X_,-rad(fl))})
    print('presa',s,r,tilt,'palmo mm',round(d*1000),'pollice',best and best[1:]); PRESE[s,r,tilt]=(c,h,ext); return PRESE[s,r,tilt]
def molle(s,k=1): return {f'{f}_0{j}{s}':(ADD[f,s[1],.75] if j==1 else Q())@Q(X_,-rad((14,24,14)[j-1]*k*(.6 if f=='thumb' else 1+.12*FN.index(f)))) for f in FN for j in (1,2,3)}
def distesa(s): return {f'{f}_0{j}{s}':(ADD[f,s[1],.45] if j==1 else Q())@Q(X_,-rad(6 if f=='thumb' else (8,10,8)[j-1])) for f in FN for j in (1,2,3)}
ERR={'arriva':0,'polso':0}
def braccio(P,s,sp,u):
    """mette un braccio secondo `sp`. La scapola sale da sola quando la mano va in alto o lontano"""
    sg=1 if s=='_l' else -1; k=sp[0]; l1,l2=LEN['upperarm'+s],LEN['lowerarm'+s]; n='clavicle'+s; base=follow(n,P); ext=None
    chest=(P['spine_03']@REST['spine_03'].inverted()).to_3x3()
    if k=='giu': # pende: ang avanti(+)/indietro, bend, quanto in fuori
        _,ang,bend,fuori=sp; P[n]=base; sh=base@V((0,LEN[n],0)); d=chest@V((sg*fuori,-math.sin(rad(ang)),-math.cos(rad(ang)))).normalized(); w=sh+d*(l1+l2)*bend; pole=chest@V((sg*.35,1,0)); el,w=two(sh,w,l1,l2,pole); P['upperarm'+s]=aim('upperarm'+s,sh,el-sh,(pole-d*pole.dot(d)).normalized(),Y_); P['lowerarm'+s]=aim('lowerarm'+s,el,w-el,(pole-d*pole.dot(d)).normalized(),Y_); P['hand'+s]=follow('hand'+s,P); ext=molle(s)
        for m,e in sorted(ext.items(),key=lambda x:x[0][-3]): P[m]=follow(m,P,e)
        return
    if k=='stringe': _,g,a,r,pole=sp[:5]; a=a.normalized(); c,h,ext=presa(s,r,*(sp[5:6])); meta=g
    else: _,wr,fing,dors,pole,ext=sp; ext=ext or molle(s); meta=wr
    pole=chest@pole
    sh0=base@V((0,LEN[n],0)); v=meta-sh0; up=max(0,min(1,(v.normalized().dot(chest@Z_)+.15)/.9)); far=max(0,min(1,(v.length-(l1+l2)*.86)/.10)); ck=base.translation; q=Q(chest@Y_,rad(-sg*24*up))@Q(chest@Z_,rad(-sg*13*far*max(0,(chest.inverted()@v.normalized())@V((0,-1,0)) if False else (chest.inverted()@v).normalized().dot(V((0,-1,0)))))); m=(q.to_matrix()@base.to_3x3()).to_4x4(); m.translation=ck; P[n]=m; sh=m@V((0,LEN[n],0))
    if k=='stringe':
        f=(g-sh).normalized(); yl=(Y_-h*h.dot(Y_)).normalized(); LM=Matrix((h,yl,h.cross(yl))).transposed()
        for _ in range(7):
            e2=f-a*f.dot(a); e2=e2.normalized() if e2.length>.05 else (g-sh).normalized(); WM=Matrix((a,e2,a.cross(e2))).transposed(); R=WM@LM.transposed(); w=g-R@c; el,w1=two(sh,w,l1,l2,pole); f=(g-el).normalized()
        H=R.to_4x4(); H.translation=w
    else: y=fing.normalized(); z=(dors-y*dors.dot(y)).normalized(); H=Matrix((y.cross(z),y,z)).transposed().to_4x4(); w=wr; H.translation=w; el,w1=two(sh,w,l1,l2,pole)
    e_=(w1-w).length; ERR['arriva']=max(ERR['arriva'],e_); d=(w1-sh).normalized(); pp=(pole-d*pole.dot(d)).normalized(); P['upperarm'+s]=aim('upperarm'+s,sh,el-sh,pp,Y_); fore=aim('lowerarm'+s,el,w1-el,pp,Y_)
    f0=fore@REST['lowerarm'+s].inverted()@REST['hand'+s]; y=fore.to_3x3().col[1]; za,zb=f0.to_3x3().col[2],H.to_3x3().col[2]; za=za-y*za.dot(y); zb=zb-y*zb.dot(y); tw=za.angle(zb,0)*(1 if za.cross(zb).dot(y)>0 else -1); BR.setdefault(s,[]).append((round(u,2),round(math.degrees(y.angle(H.to_3x3().col[1]))),round(math.degrees(tw)),round(e_*1000)))
    m=(Q(y,tw*.55).to_matrix()@fore.to_3x3()).to_4x4(); m.translation=el; P['lowerarm'+s]=m; H.translation=w1; P['hand'+s]=H
    for m_ in sorted(ext,key=lambda x:x[-3]): P[m_]=follow(m_,P,ext[m_])
BR={}
def fermo(c):
    """busto, testa e gambe di chi sta sul posto. c: bacino (x,y,z,giro,china,lato), petto, testa, piedi (x,y,giro,tallone su)"""
    P={'root':REST['root'].copy()}
    def body(n,q,pos): m=(q.to_matrix()@REST[n].to_3x3()).to_4x4(); m.translation=pos; P[n]=m
    x,y,z,*r=c['bacino']; qp=rot(*r); qc=rot(*c['petto']); qh=rot(*c['testa']); body('pelvis',qp,REST['pelvis'].translation+V((x,y,z)))
    for i,n in enumerate(('spine_01','spine_02','spine_03')): body(n,qp.slerp(qc,(i+1)/3),P[PAR[n]]@V((0,LEN[PAR[n]],0)))
    body('neck_01',qc.slerp(qh,.5),P['spine_03']@V((0,LEN['spine_03'],0))); body('Head',qh,P['neck_01']@V((0,LEN['neck_01'],0)))
    for s,sg in (('_l',1),('_r',-1)):
        fx,fy,fg,su,*al=c['piedi'][s]; al=al or (0,0); my=MYA[s]; b=REST['ball'+s].translation-my; qz=Q(Z_,rad(fg)); df=qz@Q(X_,rad(su)); a=V((fx,fy,my.z+al[0]))+qz@b-df@b
        P['thigh'+s]=follow('thigh'+s,P); h=P['thigh'+s].translation; hint=qz@V((sg*.12,-1,0)); kn,a1=two(h,a,LEN['thigh'+s],LEN['calf'+s],hint); ERR['piede']=max(ERR.get('piede',0),(a-a1).length); P['thigh'+s]=aim('thigh'+s,h,kn-h,hint,V((0,-1,0))); P['calf'+s]=aim('calf'+s,kn,a1-kn,hint,V((0,-1,0)))
        body('foot'+s,df,a1); body('ball'+s,qz@Q(X_,rad(su*al[1])),P['foot'+s]@V((0,LEN['foot'+s],0)))
    return P
def dir_(th,yaw=0): return Q(Z_,rad(yaw))@V((0,-math.cos(rad(th)),math.sin(rad(th))))
def attrezzo(o,d,lead):
    "matrice dell'attrezzo: +Z lungo d, -Y verso lead"
    d=d.normalized(); y=-(lead-d*lead.dot(d)).normalized(); m=Matrix((y.cross(d),y,d)).transposed().to_4x4(); m.translation=o; return m
G={}
exec(open('tools/g_gesti.py',encoding='utf8').read())
OBJ={}; CYC=C.get('giro') or G[C['gesto']].giro; GE=G[C['gesto']](C); 
def posa(u): P,ob=GE(u%1); return P,ob
def basis(P):
    o={}
    for n in ORDER:
        p=PAR[n]; r=(P[p]@REST[p].inverted()@REST[n]) if p else REST[n]; m=r.inverted()@P[n]; o[n]=(m.to_quaternion(),m.translation.copy())
    return o
SETTLE,HOLD,N=24,6,2; rig.animation_data_create(); act=bpy.data.actions.new(NOME); rig.animation_data.action=act
for p in rig.pose.bones: p.rotation_mode='QUATERNION'
giri=[posa(k/CYC) for k in range(CYC)]; poses=[basis(p) for p,_ in giri]; last={}
print('mano non arriva mm',round(ERR['arriva']*1000,1),'piede mm',round(ERR.get('piede',0)*1000,1)); [print('polso',s,'piega max',max(v,key=lambda x:x[1]),'torsione',min(v,key=lambda x:x[2]),max(v,key=lambda x:x[2]),'manca',max(v,key=lambda x:x[3])) for s,v in BR.items()]
def key(f,b):
    for n,(q,t) in b.items():
        pb=rig.pose.bones[n]
        if n in last and last[n].dot(q)<0: q=-q
        last[n]=q; pb.rotation_quaternion=q; pb.keyframe_insert('rotation_quaternion',frame=f)
        if t.length>1e-5 or n=='pelvis': pb.location=t; pb.keyframe_insert('location',frame=f)
start=SETTLE+HOLD
for f in range(1,SETTLE+1): k=(f-1)/(SETTLE-1); k=k*k*(3-2*k); key(f,{n:(Q().slerp(q,k),t*k) for n,(q,t) in poses[0].items()})
key(start,poses[0])
for f in range(CYC*N+1): key(start+f,poses[f%CYC])
for nm,o in OBJ.items():
    o.name=nm; o.rotation_mode='QUATERNION'; o['cosa']=1; ql=None
    fermo_=all((giri[k][1][nm]-giri[0][1][nm]).median_scale is not None and max(abs(a-b) for r1,r2 in zip(giri[k][1][nm],giri[0][1][nm]) for a,b in zip(r1,r2))<1e-6 for k in range(CYC)) if False else all(max(abs(a-b) for r1,r2 in zip(giri[k][1][nm],giri[0][1][nm]) for a,b in zip(r1,r2))<1e-6 for k in range(CYC))
    for f in ([0] if fermo_ else range(CYC*N+1)):
        t,q,s=giri[f%CYC][1][nm].decompose(); q=-q if ql and ql.dot(q)<0 else q; ql=q; o.location,o.rotation_quaternion,o.scale=t,q,s
        for c in ('location','rotation_quaternion','scale'): o.keyframe_insert(c,frame=start+f)
for o in [rig]+list(OBJ.values()):
    for a in o.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for k in a.keyframe_points: k.interpolation='LINEAR'
sc.frame_start=1; sc.frame_end=start+CYC*N; sc['inizio']=start; sc['giro']=CYC; sc['velocita']=G[C['gesto']].passo*30/CYC if hasattr(G[C['gesto']],'passo') else (VEL/1.2*36/CYC) if getattr(G[C['gesto']],'cammina',False) else 0.
os.makedirs(f'work/p/{NOME}',exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'work/p/{NOME}/3_passo.blend')); print('fatto',NOME,CYC)
