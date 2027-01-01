"""Prova della linea di caricamento che si scrive a inchiostro, e le sue immagini per il gioco.
python linea_inchiostro.py livelli penna uscita.mp4 [piena] [senza] [orizzontale] [croce] [da=s] [ferma=t,t,…]      un filmato di prova; `croce`: la X resta vuota finché la penna non la riempie, alla fine
python linea_inchiostro.py livelli penna cartella immagini [orizzontale]      le immagini per il gioco, e una prova che ricompongano la linea
`livelli`: la cartella con verticale.png, le figure e livelli.txt; `penna`: la cartella di penna.py."""
import sys,os,math,subprocess; import numpy as np; from PIL import Image,ImageDraw,ImageFilter
liv,pen,usc=sys.argv[1:4]; piena,penna=('piena' in sys.argv),('senza' not in sys.argv); ferme=[float(v) for q in sys.argv if q.startswith('ferma=') for v in q[6:].split(',')]
oriz='orizzontale' in sys.argv; croce='croce' in sys.argv; DA=max([0.]+[float(q[3:]) for q in sys.argv if q.startswith('da=')]); imm='immagini' in sys.argv; VE='orizzontale' if oriz else 'verticale'; FPS,DUR=(60 if 'croce' in sys.argv else 30),10.; r=np.random.RandomState(8)
W,H,Y0,Y1,K=(3200,1440,1030,1400,.4) if oriz else (1440,3200,2360,2960,.5)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def rum(h,w,c,seme,ott=3):
    q=np.random.RandomState(seme); t=0;z=0
    for k in range(ott): n=c*2**k; t=t+np.asarray(Image.fromarray(q.rand(int(n*h/w)+2,n+1).astype(np.float32)).resize((w,h),3))*.55**k; z+=.55**k
    return t/z
# la linea: una curva larga da un'isola all'altra, come una rotta
P0=np.array([(600,1205),(840,1278),(1140,1292),(1460,1225),(1780,1142),(2110,1138),(2400,1200),(2612,1232)] if oriz else [(330,2712),(470,2775),(640,2770),(790,2672),(940,2598),(1075,2612),(1180,2655)],float)
def curva(P,n=200):
    P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); o=[]
    for i in range(1,len(P)-2):
        t=np.linspace(0,1,n,False)[:,None]; a,b,c,d=P[i-1:i+3]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.vstack(o+[P[-2:-1]])
Q=curva(P0); ar=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]; LU=ar[-1]; se=np.linspace(0,LU,int(LU)+1); Q=np.stack([np.interp(se,ar,Q[:,j]) for j in (0,1)],1); T=np.gradient(Q,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
# per ogni punto della fascia: quanto lungo la linea e quanto di lato
h=Y1-Y0; yy,xx=np.mgrid[Y0:Y1,0:W].astype(np.float32); D2=np.full((h,W),1e9,np.float32); Sg=np.zeros((h,W),np.float32)
for i in range(0,len(Q),3): d=(xx-Q[i,0])**2+(yy-Q[i,1])**2; m=d<D2; D2[m]=d[m]; Sg[m]=i
i_=Sg.astype(int); Sg=np.clip(Sg+((xx-Q[i_,0])*T[i_,0]+(yy-Q[i_,1])*T[i_,1]),-40,LU+40); i_=np.clip(Sg,0,LU).astype(int); Dd=(xx-Q[i_,0])*-T[i_,1]+(yy-Q[i_,1])*T[i_,0]
SP=19.; PASSO,TRATTO=128.,86.; nt=int((LU+PASSO-TRATTO)//PASSO); PASSO=(LU-TRATTO)/(nt-1) if nt>1 else PASSO
ru1,ru2,ru3=rum(h,W,60,1),rum(h,W,190,2),rum(h,W,26,3); trama=rum(h,W,420,4,2)
def tratti(w,fine=None,inizio=0.):  # distanza dal bordo (negativa dentro): tratti con le punte tonde, oppure un tratto solo fino a `fine`
    if fine is None:
        k=np.clip(np.round((Sg-TRATTO/2)/PASSO),0,nt-1); c=k*PASSO+TRATTO/2; u=np.abs(Sg-c)-(TRATTO/2-9); return np.hypot(np.maximum(u,0),np.maximum(np.abs(Dd)-(w-9),0))+np.minimum(np.maximum(u,np.abs(Dd)-(w-9)),0)-9
    else: u=np.maximum(-(Sg-SP*.9),Sg-(fine-SP*.45))
    return np.hypot(np.maximum(u,0),Dd)-w
CARTA=np.asarray(Image.open(f'{liv}/{VE}.png').convert('RGB').resize((W,H),3)).astype(np.float32)/255
# ciò che manca: un contorno a matita, quasi coprente perché si legga anche sopra l'isola
VUO=np.array((.71,.55,.39))
g=tratti(SP*.90)+(ru1-.5)*6+(ru2-.5)*3; man=sm(1.2,-1.2,g); orlo=np.exp(-((g+2.2)/2.4)**2)
fas=CARTA[Y0:Y1].copy(); fas=fas*(1-.88*man[...,None])+VUO*(.88*man[...,None]); fas=fas*(1-.85*orlo[...,None])+np.array((.40,.22,.11))*(.85*orlo[...,None])
# la X: pennellate, già asciutte
cx,cy=(2726,1205) if oriz else (1262,2622)
def segno(a,b,l,seme):
    a,b=np.array(a,float),np.array(b,float); u=(b-a)/np.linalg.norm(b-a); n_=np.linalg.norm(b-a); x=(xx-a[0])*u[0]+(yy-a[1])*u[1]; y=(xx-a[0])*-u[1]+(yy-a[1])*u[0]; return np.hypot(np.maximum(np.maximum(-x,x-n_),0),y+4*np.sin(x/30+seme))-l*(.80+.25*np.sin(np.clip(x/n_,0,1)*math.pi))+(ru1-.5)*9+(ru2-.5)*5
xs=np.minimum(segno((cx-62,cy-58),(cx+60,cy+60),17,1),segno((cx+60,cy-64),(cx-64,cy+58),17,2)); mx=sm(1.3,-1.3,xs); ROS,ORL,BAG=np.array((.70,.13,.065)),np.array((.46,.065,.035)),np.array((.30,.030,.025))
def inchiostra(f,a,bordo,bagno=0.,lucido=None):
    c=ROS*(.90+.22*ru3[...,None])*(.95+.10*trama[...,None]); c=c*(1-bordo[...,None])+ORL*bordo[...,None]; bagno=np.broadcast_to(bagno,a.shape); c=c*(1-bagno[...,None])+BAG*bagno[...,None]
    if lucido is not None: c=c+np.array((.95,.80,.74))*lucido[...,None]
    return f*(1-a[...,None]*.95)+c*(a[...,None]*.95)
if not croce: fas=inchiostra(fas,mx,np.exp(-((xs+2.5)/3.2)**2)*.7)
# la X disegnata alla fine: due tratti decisi, larghi dove la penna si appoggia e sottili dove scappa via
TX=9.02; XA,XB,XC,XD=[np.array((cx+10+u,cy+v),float) for u,v in ((-64,-62),(66,64),(62,-68),(-70,62))]; TEMPI=TX+np.array([0,.11,.26,.36,.51])
def colpo(a,b,q,seme):  # q: quanto del tratto è già fatto
    n_=np.linalg.norm(b-a); u=(b-a)/n_; x=(xx-a[0])*u[0]+(yy-a[1])*u[1]; y=(xx-a[0])*-u[1]+(yy-a[1])*u[0]+5*np.sin(np.clip(x/n_,0,1)*math.pi)*seme; l=20*(1-.52*sm(.45,1.,x/n_)); return np.hypot(np.maximum(np.maximum(-x,x-n_*q),0),y)-l+(ru1-.5)*8+(ru2-.5)*5,x/n_,y
if croce:  # la X ancora vuota: solo il contorno, come i tratti da percorrere
    g=np.minimum(g,np.minimum(colpo(XA,XB,1.,1)[0],colpo(XC,XD,1.,-1)[0])+1.2); man=sm(1.2,-1.2,g); orlo=np.exp(-((g+2.2)/2.4)**2); mx=mx*0
    fas=CARTA[Y0:Y1].copy(); fas=fas*(1-.88*man[...,None])+VUO*(.88*man[...,None]); fas=fas*(1-.85*orlo[...,None])+np.array((.40,.22,.11))*(.85*orlo[...,None])
def fatto(t,k): v=float(np.clip((t-TEMPI[2*k+1])/(TEMPI[2*k+2]-TEMPI[2*k+1]),0,1)); return v*v*(1.6-.6*v)
# il passo del caricamento: a scatti, come succede davvero
kt=np.array([0,.5,1.5,2.1,3.3,4.2,4.8,6.1,7.2,7.9,8.8,10]); kv=np.array([0,0,.13,.19,.38,.47,.49,.70,.80,.90,1,1]); tt=np.linspace(0,DUR,3001); vv=np.convolve(np.pad(np.interp(tt,kt,kv),60,'edge'),np.ones(121)/121,'valid'); av=lambda t:float(np.interp(t,tt,vv))*LU
quando=np.interp(np.arange(len(Q)),np.maximum.accumulate(vv)*LU+np.arange(3001)*1e-6,tt)[i_]  # quando la penna è passata
# goccioline: schizzi piccoli vicino alla punta, che si allargano appena e svaniscono nella carta
gocce=[]; t=.5
while t<8.9:
    v=(av(t+.05)-av(t-.05))/.1
    if v>25 and (piena or ((av(t)%PASSO)<TRATTO)):
        for _ in range(r.choice([0,1,1,2])): i=int(min(av(t),LU)); n=np.array((-T[i,1],T[i,0])); l=r.choice((-1,1))*(SP+abs(r.normal(0,11))+2); gocce.append((t+r.uniform(0,.05),Q[i].copy(),Q[i]+n*l+T[i]*r.normal(10,11),min(4.6,1.5+r.exponential(1.1)),r.uniform(.7,1.6),r.choice([0,0,0,.12,.28])))
    t+=.10
if croce:  # qualche goccia che scappa nel verso del tratto
    for k,(a_,b_) in enumerate(((XA,XB),(XC,XD))):
        u=(b_-a_)/np.linalg.norm(b_-a_); n=np.array((-u[1],u[0]))
        for q_ in (.35,.7,.9,1.,1.,1.): gocce.append((TEMPI[2*k+1]+.15*q_**.7,a_+(b_-a_)*q_,a_+(b_-a_)*q_+u*r.uniform(8,34)+n*r.choice((-1,1))*(r.uniform(3,13) if q_==1 else r.uniform(22,30)),min(4.6,1.6+r.exponential(1.2)),r.uniform(.7,1.6),r.choice([0,.15,.3])))
base=Image.fromarray((np.clip(CARTA,0,1)*255).astype(np.uint8)); FI=[]
for l in open(f'{liv}/livelli.txt'):
    q=l.split()
    if q and q[0].startswith(VE): v=[float(x) for x in q[1:]]; FI.append((Image.open(f'{liv}/{q[0]}.png').convert('RGBA').resize((max(1,round(v[2]*W*K)),max(1,round(v[3]*H*K))),3),v))
fondo=base.resize((int(W*K),int(H*K)),3)
pi=Image.open(f'{pen}/penna_intera.png').convert('RGBA'); pom=Image.open(f'{pen}/penna_ombra.png').convert('RGBA'); tx,ty=[float(v) for v in open(f'{pen}/penna_punta.txt').read().split()]; LP=430/1000; M=900; tela=Image.new('RGBA',(2*M,2*M)); tela.paste(pi,(round(M-tx),round(M-ty)))  # la punta sta al centro della tela: girando resta ferma
def una_penna(t):
    s=av(t); i=int(min(s,LU-1)); te=math.degrees(math.atan2(-T[i,1],T[i,0])); v=(av(t+.06)-av(t-.06))/.12; viva=sm(5,90,v)
    gi=te*.55+9-20*s/LU+2.2*math.sin(t*2.1)+1.3*math.sin(t*5.3+1)+viva*1.5*math.sin(t*17); su=0.
    if not piena: f=(s%PASSO); su=math.sin(math.pi*np.clip((f-TRATTO)/(PASSO-TRATTO),0,1))*20 if s<LU-4 else 0.
    if croce and t>TX:
        P_=[Q[int(len(Q)-1-SP*.45)],XA,XB,XC,XD]; g0=te*.55-11; G_=[g0,6,1,9,14]; k=min(int(np.searchsorted(TEMPI,t,'right'))-1,4)
        if k==4: via=max(0.,(t-TEMPI[4])/.38)**1.5; return XD+(430*via,-60*via),G_[4]-30*min(via,1.5),230*via,1.,float(via<2.2)
        q=fatto(t,(k-1)//2) if k in (1,3) else float(sm(TEMPI[k],TEMPI[k+1],t)); return P_[k]+(P_[k+1]-P_[k])*q,G_[k]+(G_[k+1]-G_[k])*q,0. if k in (1,3) else math.sin(math.pi*q)*26,1.,1.
    via=float(sm(0,1.,t-ARR)) if not croce else 0.; su+=90*via; gi-=10*via
    al=1+.035*math.sin(t*1.7)-.05*te/40
    k_=int(np.clip(s-SP*.45,0,len(Q)-1)); return Q[k_]+(50*via,3),gi,su,al,1-float(sm(.35,1.,t-ARR))
if imm:
    # il gioco ricompone la linea con due soglie: dove è arrivata la penna e, più indietro, dove l'inchiostro è già asciutto
    os.makedirs(usc,exist_ok=True); SC=.8 if oriz else 1.; x0,x1=int(Q[:,0].min()-70),min(W,int(cx+110)); y0,y1=max(Y0,int(min(Q[:,1].min(),cy-70)-60)),min(Y1,int(max(Q[:,1].max(),cy+70)+60)); ta=lambda v:v[y0-Y0:y1-Y0,x0:x1]; MI=(round((x1-x0)*SC/2),round((y1-y0)*SC/2)); MI=(MI[0]*2,MI[1]*2)
    def ritaglio(x0_,y0_,x1_,y1_):
        global x0,y0,x1,y1,MI; x0,y0,x1,y1=x0_,y0_,x1_,y1_; MI=(round((x1-x0)*SC/2)*2,round((y1-y0)*SC/2)*2)
    def esci(nome,col,a):  # colore pieno anche dove è trasparente: niente orli scuri quando la scheda video rimpicciolisce
        c=np.broadcast_to(col,a.shape+(3,)); q=np.dstack([np.clip(ta(c),0,1),np.clip(ta(a),0,1)]); Image.fromarray((q*255+.5).astype(np.uint8)).resize(MI,Image.LANCZOS).save(f'{usc}/{VE}-{nome}.png',optimize=True)
    def colore(bordo,ba,luc=0): c=ROS*(.90+.22*ru3[...,None])*(.95+.10*trama[...,None]); c=c*(1-bordo[...,None])+ORL*bordo[...,None]; c=c*(1-ba)+BAG*ba; return c+np.array((.95,.80,.74))*(luc if np.isscalar(luc) else luc[...,None])
    a1,a2=.88*man,.85*orlo*(g<3); a=1-(1-a1)*(1-a2); cm=(VUO*(a1*(1-a2))[...,None]+np.array((.40,.22,.11))*a2[...,None])/np.maximum(a,1e-3)[...,None]; cm=np.where(a[...,None]>.02,cm,np.array((.40,.22,.11))); cx_=colore(np.exp(-((xs+2.5)/3.2)**2)*.7,0); ax=mx*.95; at=ax+a*(1-ax); esci('manca',(cx_*ax[...,None]+cm*(a*(1-ax))[...,None])/np.maximum(at,1e-3)[...,None]*(at>.02)[...,None]+np.array((.45,.20,.10))*(at<=.02)[...,None],at)
    for nome,tr in (('tratti',True),)+((('piena',False),) if not croce else ()):
        for st in ('asciutta','bagnata'):
            ba=st=='bagnata'; w=SP*(.86 if ba else 1.03); sb=(ru1-.5)*(5 if ba else 8)+(ru2-.5)*(4 if ba else 8); co=(tratti(w) if tr else tratti(w,fine=LU))+sb; av_=sm(1.4,-1.4,co); luc=np.exp(-((Dd+SP*.34+2*(ru1-.5)*8)/3.2)**2)*.36*(co<-4)*sm(.30,.55,ru2) if ba else 0
            al=np.clip(sm(13,0,co),0,1)*.24 if ba else 0*co; at=av_*.995+al*(1-av_); c=(colore(np.exp(-((co+2.6)/3.)**2)*.75,.86 if ba else 0,luc)*(av_*.995)[...,None]+np.array((.62,.25,.17))*(al*(1-av_))[...,None])/np.maximum(at,1e-3)[...,None]; esci(f'{nome}-{st}',np.where(at[...,None]>.01,c,np.array((.62,.25,.17)) if ba else ORL),at)
    pe=(Sg+SP*.55-np.sqrt(np.maximum((SP*.80)**2-Dd**2,0)))/LU; pe=np.where(np.abs(Dd)>60,1,pe); Image.fromarray((np.clip(ta(pe),0,1)*255+.5).astype(np.uint8)).resize(MI,3).save(f'{usc}/{VE}-percorso.png',optimize=True)
    with open(f'{usc}/{VE}-linea.txt','w') as f:
        f.write(f'riquadro {x0/W:.5f} {y0/H:.5f} {(x1-x0)/W:.5f} {(y1-y0)/H:.5f}\n')
        for k in range(41): j=min(int(round(k/40*LU)),len(Q)-1); f.write(f'punto {k/40:.3f} {Q[j,0]/W:.5f} {Q[j,1]/H:.5f} {math.degrees(math.atan2(-T[j,1],T[j,0])):.1f}\n')
        for k in range(nt): f.write(f'tratto {k*PASSO/LU:.4f} {(k*PASSO+TRATTO)/LU:.4f}\n')
        if croce:  # i due colpi della X: ognuno con le sue immagini, da ricomporre con lo stesso shader
            tutto=(x0,y0,x1,y1)
            for k,(a_,b_) in enumerate(((XA,XB),(XC,XD))):
                n_=np.linalg.norm(b_-a_); ritaglio(int(cx-90),int(cy-105),min(W,int(cx+115)),int(cy+105)); d_,x_,y_=colpo(a_,b_,1.,(1,-1)[k]); l_=20*(1-.52*sm(.45,1.,x_)); pe=np.clip(x_-np.sqrt(np.maximum((l_*1.15)**2-y_**2,0))/n_,0,1); pe=np.where(np.abs(y_)>45,1,pe); Image.fromarray((ta(pe)*255+.5).astype(np.uint8)).resize(MI,3).save(f'{usc}/{VE}-x{k+1}-percorso.png',optimize=True)
                for st in ('asciutta','bagnata'):
                    ba=st=='bagnata'; co=d_-(0 if ba else 1.5); av_=sm(1.4,-1.4,co); luc=np.exp(-((y_*(1,-1)[k]+6+(ru1-.5)*12)/2.8)**2)*.34*(d_<-5)*sm(.35,.6,ru2) if ba else 0; al=np.clip(sm(13,0,d_),0,1)*.24 if ba else 0*co; at=av_*.995+al*(1-av_); c=(colore(np.exp(-((co+2.6)/3.)**2)*.75,.86 if ba else 0,luc)*(av_*.995)[...,None]+np.array((.62,.25,.17))*(al*(1-av_))[...,None])/np.maximum(at,1e-3)[...,None]; esci(f'x{k+1}-{st}',np.where(at[...,None]>.01,c,np.array((.62,.25,.17)) if ba else ORL),at)
                f.write(f'colpo {k+1} da {a_[0]/W:.5f} {a_[1]/H:.5f} a {b_[0]/W:.5f} {b_[1]/H:.5f}\n')
            f.write(f'riquadro_x {x0/W:.5f} {y0/H:.5f} {(x1-x0)/W:.5f} {(y1-y0)/H:.5f}\n'); rx=(x0,y0,MI); ritaglio(*tutto)
    # penna e ombra separate, e quattro goccioline: uguali per i due orientamenti
    p_=np.asarray(pi).copy(); n_=(p_[...,:3].max(-1)<8)&(p_[...,3]<150); o_=np.asarray(pom); p_[n_,3]=0; h2=np.nonzero(p_[...,3].max(0)>8)[0].max()+8; f_=.6
    z=Image.fromarray(p_[:,:h2]); z.resize((round(z.width*f_),round(z.height*f_)),Image.LANCZOS).save(f'{usc}/penna.png',optimize=True); o=Image.fromarray(o_); o.resize((round(o.width*f_/2),round(o.height*f_/2)),Image.LANCZOS).save(f'{usc}/penna-ombra.png',optimize=True)
    go=Image.new('RGBA',(1024,256),(*[int(v*255) for v in BAG],0)); d=ImageDraw.Draw(go); q=np.random.RandomState(4); ve=np.linspace(0,2*math.pi,60)
    for k in range(4): R=84; fo=R*(1+.10*np.sin(ve*2+q.rand()*6)+.07*np.sin(ve*3+q.rand()*6)); d.polygon([(128+256*k+math.cos(v)*u*(1+.12*k),128+math.sin(v)*u) for v,u in zip(ve,fo)],(*[int(v*255) for v in BAG],240)); d.ellipse((92+256*k,84,116+256*k,100),(190,110,95,200))
    go.resize((256,64),Image.LANCZOS).save(f'{usc}/gocce.png',optimize=True)
    with open(f'{usc}/penna.txt','w') as f: f.write(f'punta_penna {tx/h2:.4f} {ty/p_.shape[0]:.4f}\npunta_ombra {tx/p_.shape[1]:.4f} {ty/p_.shape[0]:.4f}\nlarga_penna {h2*LP*1.18/1440:.4f}\nlarga_ombra {p_.shape[1]*LP*1.18/1440:.4f}\n')
    # prova: ricompongo come farà il gioco
    ap=lambda n:np.asarray(Image.open(f'{usc}/{VE}-{n}.png')).astype(np.float32)/255; car=Image.fromarray((CARTA*255).astype(np.uint8)).crop((x0,y0,x1,y1)).resize(MI,3); pr=ap('percorso'); ri=[]
    for tipo in ('tratti',) if croce else ('tratti','piena'):
        for s_,as_ in ((.45,.25),(.8,.72),(1.03,1.15)):
            f=np.asarray(car).astype(np.float32)/255; so=lambda v,l:np.clip((v-pr)/l+.5,0,1)[...,None]
            z=ap('manca'); f=f*(1-z[...,3:])+z[...,:3]*z[...,3:]; q=so(as_,.16); b_,d_=ap(tipo+'-bagnata'),ap(tipo+'-asciutta'); al=b_[...,3:]*(1-q)+d_[...,3:]*q; c=b_[...,:3]*b_[...,3:]*(1-q)+d_[...,:3]*d_[...,3:]*q; m=so(s_,.004); f=f*(1-al*m)+c*m
            if croce and as_>1:
                ox,oy=round((rx[0]-x0)*SC),round((rx[1]-y0)*SC)
                for q1,q2 in ((.6,0),(1.03,.5),(1.03,1.03)):
                    h_=f.copy(); z_=h_[oy:oy+rx[2][1],ox:ox+rx[2][0]]; h1,w1=z_.shape[:2]
                    for k,(q_,as2) in enumerate(((q1,.0 if q2<1 else .5),(q2,-.2))):
                        if q_<=0: continue
                        b_,d_,p2=[ap(f'x{k+1}-{n}')[:h1,:w1] for n in ('bagnata','asciutta','percorso')]; m=np.clip((q_-p2)/.02+.5,0,1)[...,None]; q=np.clip((as2-p2)/.5+.5,0,1)[...,None]; al=b_[...,3:]*(1-q)+d_[...,3:]*q; c=b_[...,:3]*b_[...,3:]*(1-q)+d_[...,:3]*d_[...,3:]*q; z_[:]=z_*(1-al*m)+c*m
                    ri.append((np.clip(h_,0,1)*255).astype(np.uint8))
            ri.append((np.clip(f,0,1)*255).astype(np.uint8))
    Image.fromarray(np.vstack(ri)).save(f'{usc}_prova_{VE}.png'); print('immagini',usc,MI,LU,nt); sys.exit()
def quadro(t):
    f=fas.copy(); s=av(t); eta=np.maximum(t-quando,0); gia=Sg<=s+SP
    w=SP*(.74+.24*sm(0,.55,eta)+.05*sm(.4,1.6,eta)); sb=(ru1-.5)*(3+5*sm(0,1.,eta))+(ru2-.5)*(2+6*sm(.1,1.2,eta))  # il bordo beve e si sfrangia
    front=np.hypot(np.maximum(Sg-(s-SP*.55),0),Dd)-SP*.74; corpo=(tratti(w,fine=max(s,.1)) if piena else np.maximum(tratti(w),np.where(Sg>s-SP*.55,front,-99)))+sb
    if s>1:
        a=sm(1.4,-1.4,corpo); ba=np.exp(-eta/.95)*.92; bo=np.exp(-((corpo+2.6)/3.)**2)*.75
        alone=np.clip(sm(13,0,corpo),0,1)*(1-a)*.30*sm(0,.25,eta)*np.exp(-eta/1.3)*(Sg<s+SP); f=f*(1-alone[...,None])+np.array((.62,.25,.17))*alone[...,None]  # l'umido che si allarga nella carta
        luc=np.exp(-((Dd+SP*.34+2*(ru1-.5)*8)/3.2)**2)*np.exp(-eta/.55)*.42*(a>.9)*(corpo<-4)*sm(.30,.55,ru2)
        f=inchiostra(f,a,bo,ba,luc)
    if croce:
        for k,(a_,b_) in enumerate(((XA,XB),(XC,XD))):
            if t<=TEMPI[2*k+1]: continue
            q=fatto(t,k); d_,x_,y_=colpo(a_,b_,q,(1,-1)[k]); et=np.maximum(t-TEMPI[2*k+1]-.15*np.clip(x_,0,1)**.7,0); a=sm(1.4,-1.4,d_-1.5*sm(0,1.,et)); ba=np.exp(-et/.95)*.92; al_=np.clip(sm(13,0,d_),0,1)*(1-a)*.30*sm(0,.25,et)*np.exp(-et/1.3); f=f*(1-al_[...,None])+np.array((.62,.25,.17))*al_[...,None]
            f=inchiostra(f,a,np.exp(-((d_+2.6)/3.)**2)*.75,ba,np.exp(-((y_*(1,-1)[k]+6+(ru1-.5)*12)/2.8)**2)*np.exp(-et/.55)*.38*(d_<-5)*sm(.35,.6,ru2))
    im=Image.fromarray((np.clip(f,0,1)*255).astype(np.uint8)).convert('RGBA'); go=Image.new('RGBA',(W*4,h*4),(90,10,8,0)); d=ImageDraw.Draw(go)
    for (t0,da,p,ra,vi,re) in gocce:
        e=t-t0
        if e<0: continue
        v_=1-(1-min(1,e/.16))**2; su_=p-da; su_=su_/max(1e-3,math.hypot(*su_)); all_=1+.9*(1-v_); p=da+(p-da)*v_
        R=ra*(.5+.5*min(1,e/.10)+.25*min(1,e/vi)); al=min(1,e/.05)*(re+(1-re)*math.exp(-(e/vi)**2)); ba=math.exp(-e/.8); c=tuple(int(255*v) for v in ROS*(1-ba)+BAG*ba); ve=np.linspace(0,2*math.pi,15)[:-1]; fo=R*(1+.16*np.sin(ve*2+ra*9)+.10*np.sin(ve*3+ra*31)); ex,ey=np.cos(ve)*fo*all_,np.sin(ve)*fo; d.polygon([(4*(p[0]+su_[0]*q1-su_[1]*q2),4*(p[1]-Y0+su_[1]*q1+su_[0]*q2)) for q1,q2 in zip(ex,ey)],(*c,int(225*al)))
    im=Image.alpha_composite(im,go.resize(im.size,Image.BOX)); q=fondo.copy().convert('RGBA'); q.paste(im.resize((int(W*K),int(h*K)),3),(0,int(Y0*K)))
    for i,(g_,v) in enumerate(FI):
        x,y,_,_,dx,dy,gr,se_=v; f1,f2=math.sin(2*math.pi*t/se_),math.sin(2*math.pi*t/se_*.8); z=g_.rotate(gr*f2,3) if gr else g_; ox,oy=x*W*K+dx*W*K*f1,y*H*K+dy*H*K*f2; z=z.transform(z.size,0,(1,0,-(ox%1),0,1,-(oy%1)),3); q.alpha_composite(z,(int(ox),int(oy)))
    if penna:
        p,gi,su,al,vis=una_penna(t); k=LP*K*2 ; c_,s_=math.cos(math.radians(gi)),math.sin(math.radians(gi)); px,py=p[0]*K,(p[1]-su)*K; L=int(300); B=(int(px)-60,int(py)-L-60,int(px)+L+160,int(py)+150)
        sc=1/(LP*K*1.18); X0,Y0_=B[0]-px,B[1]-py; mat=(c_*sc,-s_*sc,M+(c_*X0-s_*Y0_)*sc,s_*sc/al,c_*sc/al,M+(s_*X0+c_*Y0_)*sc/al); 
        for im_,ox,oy,ve_ in ((pio,su*K*1.0,su*K*.55,vis*(1-.3*min(1,su/60))),(pic,0,0,vis)):
            pp=im_.transform((B[2]-B[0],B[3]-B[1]),0,tuple(v/rid for v in mat),3); pp.putalpha(pp.getchannel('A').point(lambda v:int(v*ve_))); z=Image.new('RGBA',q.size); z.paste(pp,(round(B[0]+ox),round(B[1]+oy))); q=Image.alpha_composite(q,z)
    return q.convert('RGB')
rid=3.; ARR=8.95; te_=np.asarray(tela).copy(); nera=(te_[...,:3].max(-1)<8)&(te_[...,3]<150); te_[nera,3]=0; o_=Image.new('RGBA',(2*M,2*M)); o_.paste(pom,(round(M-tx),round(M-ty))); o_=np.asarray(o_); pic,pio=[Image.fromarray(v).resize((int(2*M/rid),int(2*M/rid)),Image.LANCZOS) for v in (te_,o_)]  # penna e ombra separate: quando si solleva, l'ombra si stacca
if ferme: [quadro(t).save(f'{usc[:-4]}_{t:g}.png') for t in ferme]
else:
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{int(W*K)}x{int(H*K)}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','19','-movflags','+faststart',usc],stdin=subprocess.PIPE)
    for j in range(int(FPS*((11.3 if croce else DUR)-DA))): p.stdin.write(quadro(DA+j/FPS).tobytes())
    p.stdin.close(); p.wait()
print('fatto',usc,'lunghezza',LU,'tratti',nt)
