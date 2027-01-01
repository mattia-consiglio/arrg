"""Unisce i passi di icona_mappa.py (opzione `livelli`) nel fondo e nelle figure ritagliate della schermata di caricamento.
python livelli_caricamento.py cartella verticale|orizzontale nome uscita [grande]
Ordine dal basso: 1 nave, 2 drago, 3 bordo dello strappo (fermo, copre il collo del drago), 4 velierino a penna, 5 coda di balena. Ogni figura porta con sé la sua ombra."""
import sys,os,math; import numpy as np
from PIL import Image,ImageDraw,ImageFilter
cart,modo,nome,usc=sys.argv[1:5]; V=modo=='verticale'; os.makedirs(usc,exist_ok=True)
L=lambda n:np.asarray(Image.open(os.path.join(cart,f'{nome}_{n}.png'))).astype(np.float32)/255
sf=lambda m,r:np.asarray(Image.fromarray((m.clip(0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
def largo(m,r):  # allarga una maschera di r punti, a passi
    i=Image.fromarray(((m>.5)*255).astype(np.uint8)); k=max(1,int(round(r/8)))
    for _ in range(k): i=i.filter(ImageFilter.MaxFilter(17))
    return np.asarray(i).astype(np.float32)/255
fondo=L('vuoto')[...,:3]; H,W=fondo.shape[:2]; u=W/1440 if V else W/2560
def ombra(n,fig):  # solo vicino alla figura: lontano resta la grana del render
    a=1-((L(n)[...,:3]+.004)/(fondo+.004)).mean(-1); a=np.clip((sf(a,1.2*u)-.03)/.97,0,1); return np.where(a>.006,a,0)*sf(largo(fig,150*u),30*u)
def sopra(c,a,om):  # la figura sulla sua ombra nera, in un solo livello
    A=a+om*(1-a); return np.dstack([c*(a/np.maximum(A,1e-4))[...,None],A])
nave,drago,solo,carta=L('nave'),L('drago'),L('drago_solo'),L('carta')
# via i puntini staccati dallo scafo (bocche di cannone viste di sbieco): resta solo il pezzo più grande
im_=Image.fromarray(((nave[...,3]>.25)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).convert('L'); m_=np.asarray(im_); yy,xx=np.nonzero(m_); c0=(int(np.median(xx)),int(np.median(yy)))
i_=np.argmin((xx-c0[0])**2+(yy-c0[1])**2); ImageDraw.floodfill(im_,(int(xx[i_]),int(yy[i_])),128); nave[...,3]*=np.asarray(im_.filter(ImageFilter.MinFilter(1)))==128
# il collo continua sotto il bordo di carta, e sott'acqua sfuma: così un piccolo spostamento non scopre tagli
nascosto=np.clip(solo[...,3]-drago[...,3],0,1); y=np.arange(H)[:,None]/H; x=np.arange(W)[None]/W
acqua=(fondo[...,2]>fondo[...,0]+.12)
# dove il collo passa dietro il lembo davanti: le colonne in cui sotto il drago visibile comincia subito il drago nascosto dalla carta
lem=carta[...,3]>.5; basso=y>(.25 if V else .45); col=[]; vis=drago[...,3]>.5; nas=(nascosto>.5)&lem&basso
for q in np.nonzero(nas.any(0))[0]:
    i0=np.nonzero(nas[:,q])[0][0]
    if vis[max(0,i0-int(9*u)):i0,q].any() and vis[max(0,i0-int(60*u)):i0,q].mean()>.7: col.append((q,i0))
qs=np.array([c_[0] for c_ in col]); gr_=np.split(np.arange(len(qs)),np.nonzero(np.diff(qs)>6*u)[0]+1); gr_=max(gr_,key=len); x0_,x1_=qs[gr_[0]],qs[gr_[-1]]; yl=int(np.median([col[k][1] for k in gr_])); print('collo',x0_/W,x1_/W,yl/H)
X=np.arange(W)[None]; Y=np.arange(H)[:,None]; qui=(X>=x0_-2*u)&(X<=x1_+2*u)&(Y>yl-60*u)&(Y<yl+60*u)
# il collo continua dietro il lembo; il lembo torna sopra, solo lì e solo la carta arricciata
sotto=np.clip(sf(drago[...,3],26*u)*1.5,0,1)*nascosto*acqua*.75*(~qui); tinta=solo[...,:3]*.45+fondo*.55
c,a=drago[...,:3],drago[...,3]
largoqui=(X>=x0_-16*u)&(X<=x1_+16*u)&(Y>yl-60*u)&(Y<yl+90*u); bordo=carta[...,3]*sf(largoqui.astype(np.float32),5*u)*(1-sf(largo(nave[...,3],10*u),3*u))
# il pezzo nascosto sta tutto sotto il lembo, lontano dal suo orlo basso: da fermo non spunta niente
B=(bordo>.97); k=int(16*u); giu=np.zeros_like(B); giu[:-k]=B[k:]; B=B&giu; orlo=np.asarray(Image.fromarray((vis*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)))>0; pezzo=(qui&(B|(orlo&(bordo>.03))))*solo[...,3]
def unisci(c,a,c2,a2): A=a+a2*(1-a); return (c*a[...,None]+c2*(a2*(1-a))[...,None])/np.maximum(A,1e-4)[...,None],A
# vicino al lembo il colore viene già dal collo intero, così non c'è giunta
fu=(qui*np.clip((Y-(yl-34*u))/(26*u),0,1))[...,None]*(solo[...,3:]>.5); c=c*(1-fu)+solo[...,:3]*fu
c,a=unisci(c,a,solo[...,:3],pezzo); c,a=unisci(c,a,tinta,sotto)
liv=[('nave',sopra(nave[...,:3],nave[...,3],ombra('ombra_nave',nave[...,3])),(.006,.004,1.2,7)),('drago',sopra(c,a,ombra('ombra_drago',drago[...,3])*(1-sf(nave[...,3],1.5*u))),(.003,.0027,.35,9)),('bordo',np.dstack([carta[...,:3],bordo]),(0,0,0,10))]
# a penna: un velierino che beccheggia e una coda di balena che saluta
def curva(P,n=10):
    P=np.array(P,float); P=np.vstack([P[0],P,P[-1]]); o=[]
    for i in range(1,len(P)-2):
        for t in np.linspace(0,1,n,False): a_,b,c_,d=P[i-1:i+3]; o.append(.5*(2*b+(c_-a_)*t+(2*a_-5*b+4*c_-d)*t*t+(3*b-a_-3*c_+d)*t**3))
    return [tuple(q) for q in o]+[tuple(P[-1])]
INK=(92,62,42,255)
def penna(fx,fy,r,disegno):
    m=int(r*2.2); K=4; p=Image.new('RGBA',(2*m*K,2*m*K),(*INK[:3],0)); d=ImageDraw.Draw(p); T=lambda P:[(m*K+x_*r*K,m*K+y_*r*K) for x_,y_ in P]; w=int(4.2*u*K)
    def forma(P,col,liscia=True,chiusa=True): Q=T(curva(P) if liscia else P); col and d.polygon(Q,col); d.line(Q+(Q[:1] if chiusa else []),INK,w,'curve')
    disegno(forma); p=p.resize((2*m,2*m),Image.LANCZOS); o=Image.new('RGBA',(W,H),(*INK[:3],0)); o.paste(p,(int(fx*W-m),int(fy*H-m))); return np.asarray(o).astype(np.float32)/255
def velierino(f):
    for x_,h in ((-.42,1.05),(.32,1.25)): f([(x_,.1),(x_,-h-.12)],None,False,False)
    f([(.95,.0),(1.45,-.32)],None,False,False); f([(-1.12,-.22),(-.78,-.16),(-.70,.02),(.95,.02),(1.08,-.06),(.78,.46),(-.80,.46),(-1.12,-.22)],(158,98,62,255),False)
    for x_,t,b,q in ((-.42,-.98,-.16,.42),(.32,-1.18,-.16,.46)): f([(x_-q*.8,t),(x_+q*.8,t),(x_+q*1.12,(t+b)/2),(x_+q,b),(x_-q,b),(x_-q*.72,(t+b)/2),(x_-q*.8,t)],(232,214,176,255))
    f([(.32,-1.37),(.72,-1.30),(.32,-1.20)],(190,62,42,255),False)
    for k in (0,.22): f([(-1.5+k+j*.38,.58+k-(.10 if j%2 else 0)) for j in range(8 if not k else 7)],None,True,False)
def coda(f):
    f([(-.58,.62),(-.34,.24),(-.17,-.12),(-.42,-.28),(-.85,-.48),(-1.32,-.98),(-.90,-.90),(-.42,-.76),(-.12,-.60),(0,-.44),(.12,-.60),(.42,-.76),(.90,-.90),(1.32,-.98),(.85,-.48),(.42,-.28),(.17,-.12),(.34,.24),(.58,.62)],(92,138,152,255))
    for q in (-1,1): f([(q*.28,-.44),(q*.62,-.58),(q*.95,-.80)],None,True,False)
    for k,z in ((0,1.15),(.24,.8)): f([(-z+j*z/3,.62+k-(.10 if j%2 else 0)) for j in range(7)],None,True,False)
P=((.47,.085,74),(.45,.585,62)) if V else ((.90,.10,66),(.625,.44,54))
liv+= [('velierino',penna(*P[0][:2],P[0][2]*u,velierino),(.004,.002,3,6)),('coda',penna(*P[1][:2],P[1][2]*u,coda),(.001,.004,3,8))]
pila=fondo.copy(); righe=[]
Image.fromarray((fondo*255+.5).astype(np.uint8)).save(os.path.join(usc,modo+'.png'),optimize=True)
for k,(n,l,mo) in enumerate(liv,1):
    yy,xx=np.nonzero(l[...,3]>.008); x0,x1,y0,y1=max(0,xx.min()-2),min(W,xx.max()+3),max(0,yy.min()-2),min(H,yy.max()+3); q=(l[y0:y1,x0:x1]*255+.5).clip(0,255).astype(np.uint8)
    Image.fromarray(q,'RGBA').save(os.path.join(usc,f'{modo}-{k}.png'),optimize=True); righe.append(f'{modo}-{k} {x0/W:.5f} {y0/H:.5f} {(x1-x0)/W:.5f} {(y1-y0)/H:.5f} '+' '.join(f'{v:g}' for v in mo)); pila=pila*(1-l[...,3:])+l[...,:3]*l[...,3:]; print(n,righe[-1])
Image.fromarray((pila.clip(0,1)*255+.5).astype(np.uint8)).save(os.path.join(cart,modo+'_intera.png'))
fp=os.path.join(usc,'livelli.txt'); alt=[r for r in (open(fp).read().split('\n') if os.path.exists(fp) else []) if r and not r.startswith(modo)]; open(fp,'w',newline='\n').write('\n'.join(sorted(alt+righe,reverse=True and False))+'\n')
