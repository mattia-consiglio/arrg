"""Dipinge la mappa del tesoro dell'icona: isole, rotta tratteggiata e X.   python mappa_dipinta.py cartella [tela=8192] [isole=x,y,raggio,seme;…] [rotta=x,y;…] [croce=x,y]"""
import sys,os,math; import numpy as np
cart=sys.argv[1]; kw=dict(q.split('=',1) for q in sys.argv[2:] if '=' in q)
from PIL import Image,ImageDraw,ImageFilter
W_=int(kw.get('tela',8192)); r=np.random.RandomState(4); im=Image.new('RGB',(W_,W_),(246,206,124)); D_=ImageDraw.Draw(im)
def via(*P):
    P=np.array(P,float); P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]])
    def f(t):
        n=len(P)-3; u=np.asarray(t)*n; i=np.minimum(u.astype(int),n-1); u=(u-i)[:,None]; a,b,c,d=P[i],P[i+1],P[i+2],P[i+3]
        return .5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3)
    return f
def isola(cx,cy,ra,seme,col=(126,150,74)):
    q=np.random.RandomState(seme); a_=np.linspace(0,2*math.pi,90)[:-1]; k=1+sum(q.uniform(.05,.16)*np.sin(a_*j+q.rand()*6.3) for j in (2,3,5,7))
    for g_,c_ in ((1.16,(112,176,180)),(1.08,(168,206,190)),(1.,(92,58,30)),(.955,(226,190,118)),(.80,col)): D_.polygon([(cx+math.cos(t)*ra*g_*w_,cy+math.sin(t)*ra*g_*w_) for t,w_ in zip(a_,k)],c_)
    for _ in range(int(ra/16)): x_,y_=cx+q.uniform(-.45,.45)*ra,cy+q.uniform(-.45,.45)*ra; D_.polygon([(x_-26,y_+20),(x_,y_-34),(x_+26,y_+20)],(120,84,46))
for x_ in range(0,W_,256): D_.line((x_,0,x_,W_),(206,168,106),4); D_.line((0,x_,W_,x_),(206,168,106),4)
for a_ in kw.get('isole','4470,4760,330,5;3150,4500,280,3;4900,3300,300,8;3300,3200,260,4;2300,3900,300,6;5700,4300,280,9;4100,2450,300,7;2500,2500,300,12;5700,2500,300,14;3300,5700,300,15;5300,5500,280,16;3300,1700,280,17;4900,1500,300,18').split(';'): isola(*[int(v) for v in a_.split(',')])
P=[tuple(float(v) for v in e.split(',')) for e in kw.get('rotta','2700,4030;3100,4030;3500,4080;3900,4180;4200,4430;4400,4640').split(';')]; L_=via(*[(x_,y_,0) for x_,y_ in P])(np.linspace(0,1,400)); 
d_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L_,axis=0),axis=1))]
for a_ in range(400-1):
    if d_[a_]%120<74: D_.line((*L_[a_,:2],*L_[a_+1,:2]),(196,34,24),40); D_.ellipse((L_[a_,0]-19,L_[a_,1]-19,L_[a_,0]+19,L_[a_,1]+19),(196,34,24))
xx,yy=[int(v) for v in kw.get('croce','4500,4760').split(',')]
for s1 in (1,-1): D_.line((xx-120,yy-120*s1,xx+120,yy+120*s1),(196,34,24),62)
no=np.asarray(Image.fromarray((r.rand(64,64)*255).astype(np.uint8)).resize((W_,W_),3)).astype(float)/255; A_=np.asarray(im).astype(float)*(.93+.12*no)[...,None]; yy_,xx_=np.mgrid[:W_,:W_]; bo=np.minimum.reduce([xx_,yy_,W_-1-xx_,W_-1-yy_]); A_*=(1-.45*np.exp(-bo/90))[...,None]; fp=os.path.join(cart,'mappa_tela.png'); os.makedirs(cart,exist_ok=True); Image.fromarray(A_.clip(0,255).astype(np.uint8)).save(fp)
