"""Cerca i pezzi che non toccano niente: né terra né altri pezzi, entro tre centimetri.

Dalla radice del progetto: python v2/blender/comune/sospesi.py edifici leggero|ricco nome …"""
import sys; sys.path[:0]=['v2/blender/'+q for q in ('natura','edifici','comune')]+['v2/blender/'+sys.argv[1]]
import numpy as np

def unisci(x,y,n):
    l=np.arange(n)
    while True:
        m=np.minimum(l[x],l[y]); q=l.copy(); np.minimum.at(q,x,m); np.minimum.at(q,y,m); np.minimum.at(q,l[x],m); np.minimum.at(q,l[y],m); q=q[q]
        if (q==l).all(): return np.unique(l,return_inverse=True)[1]
        l=q
import importlib; m=importlib.import_module('edifici' if sys.argv[1]=='edifici' else 'modelli')
A=sys.argv[2]=='ricco'
for nome in sys.argv[3:]:
    f=getattr(m,nome,None); c=f(A,1) if sys.argv[1]=='edifici' else m.costruisci(nome,A,1)
    d=c.insieme(lambda dove,k: dove not in('luci','dentro','fiamma')); P,T=d['P'],d['T']
    key=np.unique(np.round(P,4),axis=0,return_inverse=True)[1].ravel(); T=key[T]; Q=np.zeros((key.max()+1,3)); Q[key]=P
    n=len(Q); g=unisci(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]],n)
    a,b,e=Q[T[:,0]],Q[T[:,1]],Q[T[:,2]]; ar=np.linalg.norm(np.cross(b-a,e-a),axis=1)/2; k=np.minimum(20000,np.ceil(ar/.0012)).astype(int)+1; i=np.repeat(np.arange(len(T)),k); r=np.random.RandomState(0).rand(len(i),2); w=r.sum(1)>1; r[w]=1-r[w]
    S=np.r_[a[i]+(b-a)[i]*r[:,:1]+(e-a)[i]*r[:,1:],Q[T].reshape(-1,3)]; C=g[np.r_[T[i,0],T.reshape(-1)]]
    # isole: componenti unite se si avvicinano a meno di 3 cm
    V=np.floor(S/.03).astype(np.int64)+4000; H=lambda v:(v[:,0]*8192+v[:,1])*8192+v[:,2]; u=np.unique(H(V)*100000+C); hu,cu=u//100000,u%100000; x,y=[],[]
    for o in np.ndindex(3,3,3):
        t=hu+((o[0]-1)*8192+o[1]-1)*8192+o[2]-1; lo=np.searchsorted(hu,t); hi=np.searchsorted(hu,t,'right')
        for z in range(int((hi-lo).max())): ok=lo+z<hi; x.append(cu[ok]); y.append(cu[(lo+z)[ok]])
    x,y=np.concatenate(x),np.concatenate(y); k=np.unique(x*100000+y); x,y=k//100000,k%100000
    N=g.max()+1; h=unisci(x,y,N)[C]; giu={q for q in np.unique(h[S[:,1]<.03])}; out=[]
    for q in np.unique(h):
        if q not in giu: s=S[h==q]; out.append((s.mean(0).round(2).tolist(),(s.max(0)-s.min(0)).round(2).tolist()))
    print(nome,'sospesi',len(out),out[:7],flush=True)
