# Immagini della pergamena per i menu. Doppia risoluzione: 2 pixel per ogni punto dell'interfaccia.
import numpy as np
from PIL import Image
qui='./'
def rum(n,passi,seme):
    """Rumore morbido lungo n, che si ripete senza giunta."""
    g=np.random.default_rng(seme); x=np.arange(n); o=np.zeros(n); t=0
    for p,a in passi:
        k=n//p; v=g.uniform(-1,1,k); i=x/p; j=i.astype(int); f=i-j; f=f*f*(3-2*f)
        o+=a*(v[j%k]*(1-f)+v[(j+1)%k]*f); t+=a
    return o/t
def salva(rgb,a,nome): Image.fromarray(np.dstack([np.clip(rgb,0,255),np.clip(a,0,1)*255]).round().astype(np.uint8)).save(qui+nome,optimize=True)
carta=np.asarray(Image.open(qui+'carta.jpg').convert('RGB')).astype(float)
# --- pulsanti e cartellini a 9 parti ---
def scatola(w,h,rag,rientro,spesso,fondo,riga,seme,nome,af=1,ar=1,sotto=None,ondul=1.3):
    S=3; W,H=w*S,h*S; yy,xx=np.mgrid[0:H,0:W].astype(float)
    m=rum(W,[(W//4,1),(W//12,.5)],seme)*ondul*S; q=rum(H,[(H//2,1),(H//6,.5)],seme+1)*ondul*S
    yy2=yy+m[None,:]; xx2=xx+q[:,None]
    r=rag*S; i=rientro*S; qx=np.abs(xx2-W/2)-(W/2-i-r); qy=np.abs(yy2-H/2)-(H/2-i-r)
    dd=np.hypot(np.clip(qx,0,None),np.clip(qy,0,None))+np.minimum(np.maximum(qx,qy),0)-r
    dentro=np.clip(-dd+.5,0,1)*af; linea=np.clip(spesso*S/2-np.abs(dd+spesso*S/2)+.5,0,1)*ar
    def sopra(c1,a1,c2,a2):
        ao=a2+a1*(1-a2); co=(np.asarray(c2,float)*a2[...,None]+np.asarray(c1,float)*(a1*(1-a2))[...,None])/np.maximum(ao,1e-6)[...,None]; return co,ao
    base=(np.zeros((H,W,3)),np.zeros((H,W)))
    if sotto is not None:
        p=np.asarray(Image.open(qui+'pennello.png').convert('RGBA').resize((W,H),Image.LANCZOS)).astype(float)[...,3]/255; base=(np.ones((H,W,3))*sotto,p)
    c,al=sopra(*base,np.ones((H,W,3))*fondo,dentro); c,al=sopra(c,al,np.ones((H,W,3))*riga,linea)
    pm=np.dstack([c*al[...,None],al*255]).reshape(h,S,w,S,4).mean((1,3)); al=pm[...,3]/255
    salva(pm[...,:3]/np.maximum(al,1e-6)[...,None],al,nome)
INK=(74,40,18)
scatola(192,96,18,3,3.4,(251,240,211),INK,11,'pulsante.png',af=.78)
scatola(192,112,18,8,3.4,(246,203,99),INK,13,'pulsante-oro.png',sotto=(237,169,38))
cc=carta[200:296,200:392]; scatola(192,96,5,4,3.2,(231,206,158),INK,17,'cartellino.png',ondul=1.8)
