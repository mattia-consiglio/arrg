# rifiniture comuni a tutte le persone: pieghe pizzicate, orli, immagini cotte
import numpy as np
def bordi(F,n):
    q={}
    for f in F:
        for i in range(len(f)): k=tuple(sorted((f[i],f[(i+1)%len(f)]))); q[k]=q.get(k,0)+1
    eb=np.array([k for k,v in q.items() if v==1]).reshape(-1,2); o=np.zeros(n,bool); o[eb.ravel()]=True; return o,eb
def media(x,E,n):
    s=np.zeros_like(x); c=np.zeros(n); np.add.at(s,E[:,0],x[E[:,1]]); np.add.at(s,E[:,1],x[E[:,0]]); np.add.at(c,E.ravel(),1); return s,c
def liscia(x,E,eb,orlo,w,giri,passo=.5):
    n=len(x); c=np.bincount(E.ravel(),minlength=n)[:,None]; cb=np.maximum(1,np.bincount(eb.ravel(),minlength=n))[:,None]
    for _ in range(giri):
        s,_c=media(x,E,n); b,_c=media(x,eb,n); x+=((np.where(orlo[:,None],b/cb,s/c)-x)*(passo*w)[:,None]).astype(x.dtype)
def distendi(X,E,F,nome='',soglia=-.1,giri=5,forza=10,anelli=3,fuori=None):
    """dove la stoffa si ripiega su se stessa la distende, con la stessa maschera per tutto il giro. X: elenco di pose"""
    n=len(X[0]); Fa=np.array(F); lati={}
    for i,f in enumerate(F):
        for a,b in ((0,1),(1,2),(2,0)): lati.setdefault(tuple(sorted((f[a],f[b]))),[]).append(i)
    co=np.array([v for v in lati.values() if len(v)==2]); ve=np.array([k for k,v in lati.items() if len(v)==2]); orlo,eb=bordi(F,n); conta=[]
    for g in range(giri):
        w=np.zeros(n); m=0
        for x in X:
            nn=np.cross(x[Fa[:,1]]-x[Fa[:,0]],x[Fa[:,2]]-x[Fa[:,0]]); nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12; q=(nn[co[:,0]]*nn[co[:,1]]).sum(1)<soglia; m=max(m,int(q.sum())); w[ve[q].ravel()]=1
        if fuori is not None: w[fuori]=0
        conta.append(m)
        if not w.any(): break
        for _ in range(anelli): s=np.zeros(n); np.maximum.at(s,E[:,0],w[E[:,1]]); np.maximum.at(s,E[:,1],w[E[:,0]]); w=np.maximum(w,s*.7)
        if fuori is not None: w[fuori]=0
        for x in X: liscia(x,E,eb,orlo,w,forza)
    print('pieghe pizzicate',nome,'per giro',conta,flush=True)
def pulisci_rilievo(px):
    """dove il raggio ha preso una piega nascosta il rilievo è quasi di taglio e si vede come una macchia: si spiana"""
    v=px[:,:,:3]*2-1; k=np.clip((v[:,:,2]-.55)/.25,0,1)[:,:,None]; q=v*k+np.array([0,0,1])*(1-k); q/=np.linalg.norm(q,axis=2)[:,:,None]+1e-9; px[:,:,:3]=q*.5+.5; return px
def orlo_dolce(X,E,F,giri=14,anelli=5):
    """toglie le punte agli orli: il bordo si liscia lungo se stesso e le file vicine lo seguono"""
    n=len(X[0]); orlo,eb=bordi(F,n); cb=np.maximum(1,np.bincount(eb.ravel(),minlength=n))[:,None]; c=np.bincount(E.ravel(),minlength=n)[:,None]; w=orlo.astype(float)
    for _ in range(anelli): s,_c=media(w[:,None],E,n); w=np.where(orlo,1,np.maximum(w,(s/c)[:,0]))
    for x in X:
        d=np.zeros_like(x); b=x.copy()
        for g in range(giri*2): s,_c=media(b,eb,n); b=np.where(orlo[:,None],b+(s/cb-b)*(.5 if g%2==0 else -.52),b) # va e torna: la punta sparisce ma l'orlo non si stringe
        d[orlo]=(b-x)[orlo]
        for _ in range(anelli): s,_c=media(d,E,n); d=np.where(orlo[:,None],d,s/c)
        x+=d.astype(x.dtype)
