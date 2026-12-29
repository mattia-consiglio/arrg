# da adulto a bambino di circa 8 anni (1,28 m): si applica alla fine, a corpo e vestiti insieme, così niente si tocca.
# Misure: gambe e busto 0,71 dell'adulto, testa 20,5 cm invece di 23, collo e avambracci più sottili.
import bpy,numpy as np
from mathutils.kdtree import KDTree
SC,TESTA=.71,1.33
sm=lambda x,a,b:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
class Bimbo:
    def __init__(s,rig,body,eye,terra=0.):
        s.rig,s.eye,s.g=rig,np.array(eye),terra; me=body.data; n=len(me.vertices); s.W={k:np.zeros(n) for k in ('Head','neck_01','lowerarm_l','lowerarm_r','hand_l','hand_r','busto','br_l','br_r')}; nm={g.index:g.name for g in body.vertex_groups}
        for v in me.vertices:
            for g in v.groups:
                q=nm[g.group]; d='l' if q.endswith('_l') else 'r'
                if q[:5] in('thumb','index','middl','ring_','pinky'): q='hand_'+d
                if q in s.W: s.W[q][v.index]+=g.weight
                if q[:7]=='clavicl' or q in('spine_02','spine_03'): s.W['busto'][v.index]+=g.weight*(.5 if q=='spine_02' else 1)
                if q[:8] in('upperarm','lowerarm') or q[:5]=='hand_': s.W['br_'+d][v.index]+=g.weight
        R=np.empty(n*3); me.vertices.foreach_get('co',R); s.R=R.reshape(-1,3); s.fronte=s.R[(abs(s.R[:,0])<.008)&(s.R[:,2]<s.eye[2]-.01)&(s.R[:,2]>s.eye[2]-.055)][:,1].min()
        s.kd=None
    def _pose(s,body_pts):
        s.kd=KDTree(len(body_pts)); [s.kd.insert(p,i) for i,p in enumerate(body_pts.tolist())]; s.kd.balance()
    def pesi(s,nome,pts): # quanto ogni punto segue testa, collo e avambracci
        o={k:np.zeros(len(pts)) for k in s.W}
        if nome.startswith(('Occhio','Berretto','Bordo','Ciglia','Sopracciglia','Tricorno','Cappello','Paglia')): o['Head'][:]=1; return o
        for i,p in enumerate(pts.tolist()):
            q=s.kd.find_n(p,5); w=np.array([1/(d+.002) for _,_,d in q]); w/=w.sum()
            for k in o: o[k][i]=sum(a*s.W[k][j] for a,(_,j,_) in zip(w,q))
        if nome.startswith(('Coda','Nastro','Nodo')): # il codino segue tutto intero il punto della nuca da cui parte
            z=pts[:,2]; r=z>z.max()-.012 if nome.startswith('Coda') else np.ones(len(z),bool); s.nuca=getattr(s,'nuca',None) or {}; m={k:float(o[k][r].mean()) for k in o}; s.nuca.setdefault('w',m) if nome.startswith('Coda') else None
            for k in o: o[k][:]=s.nuca.get('w',m)[k]
        return o
    def viso(s,p):
        d=np.zeros_like(p); e=s.eye; h=e[2]-p[:,2]; ax=abs(p[:,0]); sx=np.sign(p[:,0]); av=1-sm(p[:,1],-.075,-.015); giu=sm(h,.0,.02)*(1-sm(h,.118,.175)); G=lambda *t:np.exp(-sum((a/b)**2 for a,b in t))
        d[:,2]+=.13*np.clip(h,0,.118)*giu*av
        d[:,0]-=p[:,0]*.11*sm(h,.045,.11)*(1-sm(h,.12,.175))
        gu=G((ax-.043,.020),(h-.047,.022))*av; d[:,0]+=sx*.0042*gu; d[:,1]-=.0032*gu
        yb=s.fronte+.026; na=np.clip(yb-p[:,1],0,.03)*G((ax,.017),(h-.030,.022)); d[:,1]+=.34*na; d[:,0]-=p[:,0]*.16*G((ax,.018),(h-.036,.014))*sm(yb-p[:,1],0,.008)
        d[:,1]+=.0034*G((ax-.02,.03),(h+.021,.010))*av; d[:,1]-=.0035*G((ax,.045),(h+.060,.022))*av
        d[:,2]-=.0035*G((ax-.03,.03),(h+.024,.010))*av # sopracciglia più basse e morbide
        d[:,0]-=p[:,0]*.10*G((ax,.03),(h-.070,.012))*av
        c=np.stack([sx*e[0],np.full(len(p),e[1]),np.full(len(p),e[2])],1); r=np.linalg.norm(p-c,axis=1); d+=(p-c)*(.15*(1-sm(r,.0165,.040)))[:,None]
        return d
    def cambia(s,nome,x,w,f):
        """punti x del fotogramma f, già posato: rende dove stanno sul bambino"""
        M=lambda n:np.array(s.rig.matrix_world@s.rig.pose.bones[n].matrix); q=x.astype(float).copy(); H=M('Head'); r=np.array(s.rig.data.bones['Head'].matrix_local)@np.linalg.inv(H)
        if nome.startswith(('Corpo','Occhio','Ciglia','Sopracciglia','Capelli')): p=q@r[:3,:3].T+r[:3,3]; q+=(s.viso(p)*sm(w['Head'],.0,.6)[:,None])@np.linalg.inv(r[:3,:3]).T
        if nome=='Corpo':
            for l in 'lr':
                for b,k in (('lowerarm_',.10),('hand_',.05)):
                    m=M(b+l); a,o_=m[:3,1],m[:3,3]; v=q-o_; v-=np.outer(v@a,a); q-=v*(k*w[b+l])[:,None]
        t_=M('spine_03'); X,Y,c_=t_[:3,0],t_[:3,2],t_[:3,3]; v=q-c_; q-=np.outer(v@X*.15*w['busto']+.027*(w['br_l']-w['br_r'])*(1 if X[0]>0 else -1),X)+np.outer((v@Y)*.07*w['busto'],Y) # spalle strette e torace sottile
        nk=M('neck_01'); a,o_=nk[:3,1],nk[:3,3]; v=q-o_; v-=np.outer(v@a,a); q-=v*((.20 if nome=='Corpo' else .10)*w['neck_01'])[:,None]; q-=np.outer(.024*(w['Head']+.5*w['neck_01']),a) # collo corto e sottile
        c=H[:3,3]-H[:3,1]*.004; q=c+(q-c)*(1+(TESTA-1)*sm(w['Head']+.45*w['neck_01'],0,1))[:,None]
        g=np.array([0,0,s.g]); return (q-g)*SC+g
