"""Dipinge la vecchia mappa della schermata di caricamento: coste, monti, palme, rosa dei venti, pieghe. Niente rotta né croce: le disegna il gioco.
python mappa_caricamento.py cartella verticale|orizzontale [tela=10240]     poi icona_mappa.py con le opzioni che stampa (INQ)
Isole e disegni sono messi per posto sullo schermo (0..1 da sinistra e dall'alto): la stessa camera di icona.py li riporta sulla carta."""
import sys,os,math; import numpy as np
from PIL import Image,ImageDraw,ImageFilter
cart,modo=sys.argv[1:3]; kw=dict(q.split('=',1) for q in sys.argv[3:]); N=int(kw.get('tela',10240)); V=modo=='verticale'
# camera: gli stessi numeri che riceve Blender
INQ=dict(giro=-32,china=36,ob=85,x=3.4,alto=5.2,piano=.55,lato=176); INQ.update(dict(w=1440,h=3200,largo=59,sx=.062,sy=-.205) if V else dict(w=2560,h=1152,largo=29.5,sx=.315,sy=-.058)); INQ.update({k:float(v) for k,v in kw.items() if k in INQ})
yaw,pit=math.radians(INQ['giro']),math.radians(INQ['china']); dv=np.array([math.sin(yaw)*math.cos(pit),math.sin(pit),math.cos(yaw)*math.cos(pit)]); ri=np.array([math.cos(yaw),0,-math.sin(yaw)]); su=np.cross(dv,ri); cen=np.array([INQ['x'],INQ['alto'],.4]); L=INQ['lato']; s=N/L
def posto(fx,fy):  # schermo -> metri sulla carta (a = destra, b = verso chi guarda)
    asp=INQ['w']/INQ['h']; u=((fx-.5)*asp+INQ['sx'])*36/INQ['ob']; v=((.5-fy)+INQ['sy'])*36/INQ['ob']; o=cen+dv*INQ['largo']*INQ['ob']/36; r=-dv+ri*u+su*v; p=o+r*(INQ['piano']-o[1])/r[1]
    return p@ri,p[0]*math.sin(yaw)+p[2]*math.cos(yaw)
px=lambda a,b:((a/L+.5)*N,(b/L+.5)*N)
INK=(84,50,26); R=np.random.RandomState(5)
def rumore(n,celle,seme,ott=4):  # nuvole morbide 0..1
    q=np.random.RandomState(seme); t=np.zeros((n,n),np.float32); z=0
    for k in range(ott): c=celle*2**k; t+=np.asarray(Image.fromarray(q.rand(c+1,c+1).astype(np.float32)).resize((n,n),Image.BICUBIC))*.5**k; z+=.5**k
    return t/z
im=Image.new('RGB',(N,N),(240,192,110)); D=ImageDraw.Draw(im)
def rosa(fx,fy,ra,disegna=True):
    a,b=posto(fx,fy); X,Y=px(a,b)
    for k in range(32): t=k*math.pi/16; D.line((X,Y,X+math.cos(t)*2*N,Y+math.sin(t)*2*N),(205,162,98) if k%4 else (186,134,76),4 if k%4 else 6)
    if not disegna: return
    n=int(ra*s*2.6)*2; p=Image.new('RGBA',(n,n),(*INK,0)); d=ImageDraw.Draw(p); c=n/2; r=ra*s*2; P=lambda t,k:(c+math.sin(t)*r*k,c-math.cos(t)*r*k)
    d.ellipse((c-r*.80,c-r*.80,c+r*.80,c+r*.80),(236,205,140,255))
    for k_,w in ((.80,14),(.73,6),(.40,8)): d.ellipse((c-r*k_,c-r*k_,c+r*k_,c+r*k_),None,(*INK,255),w)
    for k in range(64): t=k*math.pi/32; d.line((*P(t,.73),*P(t,.80)),(*INK,255),10 if k%4==0 else 5)
    for giro,lu,la,c1,c2 in ((math.pi/8,.62,.13,(112,150,150),(228,204,150)),(math.pi/4,.86,.19,(70,118,130),(238,214,160)),(0,1.12,.24,(176,58,36),(246,222,168))):
        for k in range(8 if giro<.5 and giro else 4):
            t=giro+k*(math.pi/4 if giro and giro<.5 else math.pi/2); q=math.pi/8 if giro and giro<.5 else math.pi/4
            d.polygon([(c,c),P(t-q,la),P(t,lu)],(*c1,255),(*INK,255),7); d.polygon([(c,c),P(t+q,la),P(t,lu)],(*c2,255),(*INK,255),7)
    d.ellipse((c-r*.07,c-r*.07,c+r*.07,c+r*.07),(232,182,70,255),(*INK,255),8)
    g=[P(0,1.14),P(.10,1.20),P(.05,1.24),P(0,1.33),P(-.05,1.24),P(-.10,1.20)]; d.polygon(g,(176,58,36,255),(*INK,255),7)
    p=p.resize((n//2,n//2),Image.LANCZOS); im.paste(p,(int(X-n/4),int(Y-n/4)),p)
def monte(d,x,y,h,q):  # a inchiostro, lato in ombra col tratteggio
    w=h*q.uniform(.62,.8); cima=(x+q.uniform(-.08,.08)*w,y-h); S=[(x-w,y)]+[(x-w*(1-t)+q.uniform(-.05,.05)*w,y-h*t**1.15) for t in (.3,.55,.8)]+[cima]; Z=[cima]+[(x+w*(1-t)+q.uniform(-.05,.05)*w,y-h*t**1.15) for t in (.8,.55,.3)]+[(x+w,y)]; co=[cima]+[(cima[0]+(.10*(1 if k%2 else -1)+.12*t)*w,y-h*(1-t)) for k,t in enumerate((.25,.5,.75,1.))]
    d.polygon(S+co[1:][::-1][::-1]+[(x-w,y)],(190,142,86)); d.polygon(Z+co[::-1],(132,86,48)); k=max(6,int(h*.045)); d.line(S+Z[1:],INK,k,'curve'); d.line(co,INK,k-2)
    for t in (.3,.5,.7): d.line((cima[0]+w*(t+.05),y-h*(1-t)+h*.08,cima[0]+w*(t-.10),y-h*(1-t)+h*.34),INK,k-3)
def palma(d,x,y,h,q):
    pe=q.uniform(-.25,.25)*h; T=[(x+pe*t*t,y-h*t) for t in np.linspace(0,1,7)]; d.line(T,(104,64,34),max(7,int(h*.11)),'curve'); X,Y=T[-1]
    for a in (-2.9,-2.35,-1.75,-1.2,-.65,-.1): l=h*.62; d.line([(X+math.cos(a)*l*t,Y+math.sin(a)*l*t+l*.75*t*t) for t in np.linspace(0,1,6)],(74,104,44),max(8,int(h*.13)),'curve')
def casa(d,x,y,h,q):
    w=h*.62; d.rectangle((x-w,y-h*.55,x+w,y),(240,222,176),INK,max(5,int(h*.07))); d.polygon([(x-w*1.3,y-h*.5),(x,y-h*1.15),(x+w*1.3,y-h*.5)],(186,66,40)); d.line([(x-w*1.3,y-h*.5),(x,y-h*1.15),(x+w*1.3,y-h*.5),(x-w*1.3,y-h*.5)],INK,max(5,int(h*.07)),'curve'); d.rectangle((x-w*.25,y-h*.34,x+w*.2,y),INK)
def vulcano(d,x,y,h,q):
    w=h*1.05; d.polygon([(x-w,y),(x-w*.55,y-h*.45),(x-w*.24,y-h),(x-w*.05,y-h*.9),(x+w*.2,y-h)]+[(x,y)],(178,128,80)); d.polygon([(x+w*.2,y-h),(x+w*.5,y-h*.45),(x+w,y),(x-w*.15,y),(x+w*.02,y-h*.5)],(124,80,48)); d.polygon([(x-w*.24,y-h),(x-w*.05,y-h*.9),(x+w*.2,y-h),(x+w*.13,y-h*.72),(x+w*.04,y-h*.55),(x-w*.04,y-h*.74),(x-w*.16,y-h*.62)],(206,70,34))
    d.line([(x-w,y),(x-w*.55,y-h*.45),(x-w*.24,y-h),(x-w*.05,y-h*.9),(x+w*.2,y-h),(x+w*.5,y-h*.45),(x+w,y)],INK,max(6,int(h*.045)),'curve')
    for k,r_ in ((1.12,.10),(1.30,.15),(1.52,.20)): X_=x+w*.35*(k-1); d.ellipse((X_-h*r_,y-h*k-h*r_*.8,X_+h*r_,y-h*k+h*r_*.8),(222,206,176),INK,max(4,int(h*.03)))
def isola(fx,fy,ra,seme,monti=3,palme=6,largo=1.25,case=0,fuoco=0):
    q=np.random.RandomState(seme); a,b=posto(fx,fy); X,Y=px(a,b); m=int(ra*s*1.9*largo); n=2*m; g=(np.arange(n,dtype=np.float32)-m)/(ra*s); x,y=np.meshgrid(g/largo,g); t=np.arctan2(y,x); k=np.ones_like(t)
    for j in range(2,30): k+=q.normal()*.24/j**1.25*np.sin(j*t+q.rand()*6.3)
    f=np.hypot(x,y)/np.clip(k,.55,1.5)+(rumore(n,10,seme+50,3)-.5)*.10; w=1.6/(ra*s); st=lambda e,z=w:np.clip((f-e)/z+.5,0,1)[...,None]
    A=np.asarray(im.crop((int(X)-m,int(Y)-m,int(X)+m,int(Y)+m))).astype(np.float32); mar=np.array((104,172,184),np.float32); z=np.clip((1.62-f)/.62,0,1)[...,None]; C=A*(1-.78*z**1.5)+mar*.78*z**1.5
    for e,o in ((1.13,.75),(1.27,.5),(1.43,.28)): l=np.exp(-((f-e)/(.035/ra*1.3))**2)[...,None]*o*(rumore(n,14,seme+int(e*9),2)[...,None]>.38); C=C*(1-l)+np.array((64,112,122),np.float32)*l
    lin=.10/ra; sab=np.array((238,206,138),np.float32); ve=np.array((128,152,72),np.float32)*(.80+.42*rumore(n,16,seme+9,3)[...,None]); dentro=f+(rumore(n,14,seme+3,3)-.5)*.34; gv=np.clip((.80-dentro)/(.05)+.5,0,1)[...,None]
    terra=sab*(1-gv)+ve*gv; ov=np.exp(-((dentro-.80)/.03)**2)[...,None]*.45; terra=terra*(1-ov)+np.array((96,104,50),np.float32)*ov
    C=C*st(1+lin)+np.array(INK,np.float32)*(1-st(1+lin)); i_=1-st(1); C=C*(1-i_)+terra*i_
    p=Image.fromarray(C.clip(0,255).astype(np.uint8)).resize((2*n,2*n),Image.LANCZOS); d=ImageDraw.Draw(p); u=ra*s*2; co=lambda e,g_:(n+e*u*largo,n+g_*u); seg=[]
    for j in range(monti): h=ra*.62*q.uniform(.75,1.15); seg.append((*co((j-(monti-1)/2)*.30+q.uniform(-.05,.05),-.12+q.uniform(-.10,.10)),h*s*2,monte))
    if fuoco: seg.append((*co(0,-.05),ra*.80*s*2,vulcano))
    for j in range(case): seg.append((*co((j-(case-1)/2)*.34,.16+.10*(j%2)),ra*s*2*.27,casa))
    for j in range(palme): an=j/palme*6.283+q.uniform(-.3,.3); seg.append((*co(math.cos(an)*.52,.20+math.sin(an)*.34),ra*s*2*.34*q.uniform(.85,1.15),palma))
    for x_,y_,h,f_ in sorted(seg,key=lambda e:e[1]): f_(d,x_,y_,h,q)
    im.paste(p.resize((n,n),Image.LANCZOS),(int(X)-m,int(Y)-m))
def tratti(fx,fy,ra,linee,col=(120,82,46),w=7):  # disegnini a penna: linee in unità di `ra`
    a,b=posto(fx,fy); X,Y=px(a,b)
    for l in linee: D.line([(X+x*ra*s,Y+y*1.5*ra*s) for x,y in l],col,w,'curve')
def onde(fx,fy):
    for dx,dy in ((0,0),(1.5,.55),(-1.1,.75)): tratti(fx,fy,.62,[[(dx+j*.9+.9*t,dy-.30*math.sin(math.pi*t)) for t in np.linspace(0,1,9)] for j in (-1,0,1)],(96,134,136),7)
if V:
    rosa(.80,.600,3.5); isola(.17,.06,3.1,21,0,6,fuoco=1); isola(.80,.075,2.7,33,2,6); isola(.10,.215,2.3,8,2,5); isola(.15,.555,2.5,14,2,6); isola(.47,.700,1.7,61,1,4); isola(.125,.835,1.55,41,1,4,case=3); isola(.875,.815,1.55,46,3,3)
    for q in ((.30,.155),(.62,.14),(.10,.475),(.45,.63),(.10,.70),(.90,.945),(.11,.955),(.93,.49)): onde(*q)
else:
    rosa(.80,.300,4.0); isola(.085,.19,3.0,21,0,6,fuoco=1); isola(.60,.13,2.6,33,2,6); isola(.085,.52,2.7,14,2,6); isola(.955,.60,2.7,8,2,6); isola(.655,.60,2.0,61,1,5); isola(.14,.85,2.4,41,1,5,case=3); isola(.86,.86,2.5,46,3,5)
    for q in ((.19,.35),(.675,.36),(.78,.66),(.30,.73),(.04,.70),(.98,.38)): onde(*q)
# carta vecchia: nuvole, macchie, fibre e due pieghe, poi girata come la vede la camera
n2=N//4; toni=(.83+.30*rumore(n2,14,2,5)-.34*np.clip(rumore(n2,18,7,3)-.60,0,1)/.4)
a0,b0=posto(.5,.5); gr=(np.arange(n2)/n2-.5)*L
for c_,asse in ((posto(.5,.67 if V else .74)[1],0),(a0,1)):
    d_=gr-c_; pi=1-.16*np.exp(-((d_+.07)/.10)**2)+.10*np.exp(-((d_-.10)/.10)**2)-.05*np.exp(-(d_/.9)**2); toni=toni*(pi[:,None] if asse==0 else pi[None,:])
t_=Image.fromarray(toni.astype(np.float32)).resize((N,N),Image.BICUBIC); im=Image.composite(im,im.filter(ImageFilter.GaussianBlur(2)),Image.new('L',(N,N),150))
out=np.empty((N,N,3),np.uint8); t_=np.asarray(t_); A=np.asarray(im)
for j in range(0,N,1024): z=t_[j:j+1024,:,None]; out[j:j+1024]=(A[j:j+1024]*z*np.array((1,1-.0,1),np.float32)).clip(0,255).astype(np.uint8)
im=Image.fromarray(out); c,sn=math.cos(yaw),math.sin(yaw); h=N/2; im=im.transform((N,N),Image.AFFINE,(c,-sn,h-h*c+h*sn,sn,c,h-h*sn-h*c),Image.BICUBIC,fillcolor=(222,186,120))
os.makedirs(cart,exist_ok=True); im.save(os.path.join(cart,'mappa_tela.png'),compress_level=1); print('INQ',' '.join(f'{k}={v:g}' for k,v in INQ.items()))
