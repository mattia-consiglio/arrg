"""ginocchia molto piegate: i calzoni rientrati nella gamba si ridistendono attorno a coscia e polpaccio, in tutto il ciclo
uso: blender --python tools/ginocchio.py -- [--scrivi] nome …"""
import bpy,sys,os,numpy as np
A=sys.argv[sys.argv.index('--')+1:]; SCRIVI='--scrivi' in A
for n in [a for a in A if a!='--scrivi']:
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'work/p/{n}/fin/{n}.blend')); sc=bpy.context.scene; F0=sc.frame_start; ob=bpy.data.objects
    rig=next(o for o in ob if o.type=='ARMATURE'); o=ob['Calzoni']; KB=o.data.shape_keys.key_blocks; N=len(o.data.vertices); X=np.empty((len(KB),N*3),np.float32); [k.data.foreach_get('co',X[i]) for i,k in enumerate(KB)]; X=X.reshape(len(KB),N,3).astype(float); chiuso=np.abs(X[-1]-X[0]).max()<2e-3; ult=len(KB)-int(chiuso)
    E=np.array([e.vertices for e in o.data.edges]); uso={}
    for p in o.data.polygons:
        for k in p.edge_keys: uso[k]=uso.get(k,0)+1
    bordo=np.array([uso.get(tuple(sorted(e)),0)==1 for e in E.tolist()]); ib=np.zeros(N,bool); ib[E[bordo].ravel()]=True
    def media(P):
        s=np.zeros_like(P); c=np.zeros(N); 
        for e,ok in ((E,None),):
            a,b=e[:,0],e[:,1]; w1=(~ib[a]|bordo).astype(float); w2=(~ib[b]|bordo).astype(float); np.add.at(s,a,P[b]*w1[:,None]); np.add.at(s,b,P[a]*w2[:,None]); np.add.at(c,a,w1); np.add.at(c,b,w2)
        return s/np.maximum(c,1)[:,None]
    def ossa(f):
        sc.frame_set(f); M=rig.matrix_world; return {s:[np.array(M@rig.pose.bones[b+s].head) for b in('thigh_','calf_')]+[np.array(M@rig.pose.bones['calf_'+s].tail)] for s in 'lr'}
    B=[ossa(F0+i) for i in range(ult)]
    sc.frame_set(F0); q=ob['Calze'].evaluated_get(bpy.context.evaluated_depsgraph_get()); m=q.to_mesh(); C=np.array([q.matrix_world@v.co for v in m.vertices]); q.to_mesh_clear()
    def seg(P,a,b): e=b-a; t=(P-a)@e/(e@e); u=np.clip(t,0,1); v=P-a-u[:,None]*e; return t,v,np.linalg.norm(v,axis=1)
    t,_,d=seg(C,B[0]['l'][1],B[0]['l'][2]); RK=float(np.median(d[(t>.12)&(t<.3)&(d<.12)])); print('GN',n,'raggio sotto il ginocchio mm',round(RK*1000),'chiuso',chiuso,flush=True)
    # a quale gamba appartiene ogni punto: la più vicina in media nel ciclo
    da=np.mean([[np.minimum(seg(X[i],*B[i][s][:2])[2],seg(X[i],*B[i][s][1:])[2]) for s in 'lr'] for i in range(0,ult,3)],0); lato=np.where(da[0]<da[1],0,1)
    def fuori(P,i,marg):
        R=np.zeros_like(P)
        for k,s in enumerate('lr'):
            h,g,c=B[i][s]; t1,v1,d1=seg(P,h,g); t2,v2,d2=seg(P,g,c); r1=RK*(1.08+.3*np.clip(1-t1,0,1))+marg; r2=np.full(N,RK*1.02+marg)
            a=(lato==k)&(t1>.55)&(d1<r1); b=(lato==k)&(t2<.45)&(d2<r2); tra=a&b&(t2>.22)&(t1<.8) # dietro il ginocchio coscia e polpaccio si toccano: lì la stoffa resta stretta
            a&=~tra; b&=~tra
            q1=v1/(d1[:,None]+1e-9)*(r1-d1)[:,None]*a[:,None]; q2=v2/(d2[:,None]+1e-9)*(r2-d2)[:,None]*b[:,None]; R+=np.where(np.linalg.norm(q1,axis=1)[:,None]>np.linalg.norm(q2,axis=1)[:,None],q1,q2)
        return R
    pr=np.array([np.linalg.norm(fuori(X[i],i,0),axis=1) for i in range(ult)]); print('GN',n,'dentro la gamba, mm per fotogramma',(pr.max(1)*1000).round().astype(int).tolist(),flush=True)
    if not SCRIVI: continue
    # dal mezzo coscia in giù la stoffa segue le ossa, partendo dalla posa con quella gamba più dritta: la lunghezza resta, l'orlo sta fermo sul polpaccio
    from mathutils import Matrix,Quaternion,Vector
    def giri(f):
        sc.frame_set(f); M=rig.matrix_world; return {s:[(M@rig.pose.bones[b+s].matrix).to_quaternion() for b in('thigh_','calf_')] for s in 'lr'}
    G=[giri(F0+i) for i in range(ult)]; sm=lambda x: np.clip(x,0,1)**2*(3-2*np.clip(x,0,1)); Y=X.copy()
    def rot(qx,V_): # rotazione diversa per ogni punto
        w,u=qx[:,:1],qx[:,1:]; c=2*np.cross(u,V_); return V_+w*c+np.cross(u,c)
    for k,s in enumerate('lr'):
        piega=np.array([np.degrees(np.arccos(np.clip((B[i][s][1]-B[i][s][0])@(B[i][s][2]-B[i][s][1])/np.linalg.norm(B[i][s][1]-B[i][s][0])/np.linalg.norm(B[i][s][2]-B[i][s][1]),-1,1))) for i in range(ult)]); g=int(piega.argmin()); peso=sm((piega-55)/35); print('GN',n,s,'piega',piega.round().astype(int).tolist(),flush=True)
        h,kn,c=B[g][s]; l1=np.linalg.norm(kn-h); l2=np.linalg.norm(c-kn); t1=(X[g]-h)@(kn-h)/l1**2; t2=(X[g]-kn)@(c-kn)/l2**2; lungo=np.where(t2>0,t2*l2,(t1-1)*l1) # metri lungo la gamba, zero al ginocchio
        m=sm((lungo+.72*l1)/(.55*l1))*(lato==k); wc=sm((lungo+.075)/.15)
        for i in range(ult):
            if peso[i]==0: continue
            dt=G[i][s][0]@G[g][s][0].inverted(); dc=G[i][s][1]@G[g][s][1].inverted(); rel=dt.inverted()@dc
            if rel.w<0: rel.negate()
            ax,an=rel.to_axis_angle(); a_=an*wc/2; qx=np.concatenate([np.cos(a_)[:,None],np.sin(a_)[:,None]*np.array(ax)],1); P=rot(np.tile(np.array(dt),(N,1)),rot(qx,X[g]-kn))+B[i][s][1]
            # con la gamba piegata la stoffa si tende sul ginocchio
            _,v1,d1=seg(P,*B[i][s][:2]); _,v2,d2=seg(P,*B[i][s][1:]); v_=np.where((d1<d2)[:,None],v1,v2); d_=np.minimum(d1,d2); R_=RK*1.1+.006; su=np.clip(-lungo/l1,0,1)*.15; nuovo=np.minimum(d_,R_+su+(np.maximum(d_-R_-su,0))*.3); P=P+v_/(d_[:,None]+1e-9)*(nuovo-d_)[:,None]
            Y[i]+=(P-Y[i])*(m*peso[i])[:,None]
    for i in range(ult):
        z=np.linalg.norm(Y[i]-X[i],axis=1)>1e-3
        if not z.any(): continue
        for _ in range(40): Y[i]+=(media(Y[i])-Y[i])*(.5*z)[:,None]; Y[i]+=fuori(Y[i],i,.005)*z[:,None]
    if chiuso: Y[-1]=Y[0]
    print('GN',n,'dopo',[int(np.linalg.norm(fuori(Y[i],i,0),axis=1).max()*1000) for i in range(ult)],'spostato mm',int(np.linalg.norm(Y-X,axis=2).max()*1000),flush=True)
    [k.data.foreach_set('co',Y[i].astype(np.float32).ravel()) for i,k in enumerate(KB)]; o.data.update(); bpy.ops.wm.save_mainfile()
