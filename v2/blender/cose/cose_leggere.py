"""Versioni leggere di merci e attrezzi, nel formato di v2/src/render/fine.ts. Ogni pezzo si dirada per conto suo; le materie sono quelle comuni.
blender -b --python cose_leggere.py -- cartella nome[=triangoli] …"""
import bpy,bmesh,sys,os,math,random; sys.path.insert(0,os.path.abspath('tools'))
import numpy as np, cose, leggera_comune as leggera
from mathutils import Vector as V
S=float(os.environ.get('SCALA','1')); a=sys.argv[sys.argv.index('--')+1:]; OUT=a[0]
KIND={'Legno di frassino':1,'Legno scuro':1,'Asse vecchia':1,'Asse nuova':1,'Doga chiara':1,'Doga di quercia':1,'Noce lucidato':1,'Legno tagliato':0,'Corteccia':13,'Ferro battuto':3,'Filo di lama':3,'Ferro':3,'Ghisa':3,'Ghisa da cannone':3,'Rame battuto':3,'Ottone brunito':3,'Oro':6,'Oro nella roccia':6,'Monete':0,'Corda':5,'Tela di sacco':2,'Iuta':2,'Paglia':0,'Spighe':0,'Terra di miniera':22,'Vimini del cesto':5,'Coccio':18,'Coccio smaltato':18}
SPAN={0:(1,1),1:(4.8,2.4),2:(1.6,1.6),3:(1.6,1.6),5:(1,1),6:(2,2),13:(1.2,1.2),17:(2.4,2.4),18:(3.2,3.2),22:(2.2,2.2)}
lin=lambda c:c
def tinte(m):
    "i tre colori della materia: si leggono dai nodi"
    q=[]
    for n in m.node_tree.nodes:
        if n.type=='MIX': q+=[np.array(i.default_value[:3]) for i in (n.inputs[6],n.inputs[7]) if not i.is_linked]
    return (q[0]+q[1])/2 if len(q)>1 else np.array(q[0]) if q else np.array([.5]*3)
def fai(nome,budget):
    bpy.ops.wm.read_factory_settings(use_empty=True); cose.MAT.clear(); cose.LEG=True; r=random.Random(3); r_=getattr(cose,nome)(); obs=[r_] if not isinstance(r_,tuple) else [r_[0],r_[1]]
    if isinstance(r_,tuple): from mathutils import Matrix; r_[1].data.transform(Matrix.Translation(r_[2]))
    dg=bpy.context.evaluated_depsgraph_get(); isole=[]
    for o in obs:
        m=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bm=bmesh.new(); bm.from_mesh(m); nome.startswith('botte') or bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); po=bm.verts.layers.float_vector.get('posto'); visto=set()
        for f0 in bm.faces:
            if f0.index in visto: continue
            st=[f0]; visto.add(f0.index); g=[]
            while st:
                f=st.pop(); g.append(f)
                for e in f.edges:
                    for h in e.link_faces:
                        if h.index not in visto: visto.add(h.index); st.append(h)
            vi={}; F=[]; [F.append((tuple(vi.setdefault(v.index,len(vi)) for v in f.verts),f.material_index)) for f in g]; inv=sorted(vi,key=vi.get)
            isole.append(dict(P=[bm.verts[i].co.copy() for i in inv],Q=[(bm.verts[i][po].copy() if po else bm.verts[i].co.copy()) for i in inv],F=F,A=sum(f.calc_area() for f in g),M=[x.name if x else '' for x in m.materials],mats=list(m.materials)))
        bm.free()
    # i pezzi più piccoli di un'unghia non si vedono: si tolgono, tranne i preziosi
    tot=sum(i['A'] for i in isole); Pp,Nn,Cc,Gg,Kk,Tt=[],[],[],[],[],[]; Lu=[]; n0=0; tenuti=0; peso=lambda i:i['A']**.55; W=sum(peso(i) for i in isole)
    for k,i in enumerate(isole):
        P=np.array(i['P']); d=np.ptp(P,axis=0)
        if np.sort(d)[-1]<.0085 and len(isole)>60: continue
        me=bpy.data.meshes.new('i'); me.from_pydata([tuple(p) for p in i['P']],[],[f for f,_ in i['F']]); me.materials.clear(); [me.materials.append(x) for x in i['mats']]; me.polygons.foreach_set('material_index',[q for _,q in i['F']])
        at=me.attributes.new('posto','FLOAT_VECTOR','POINT'); at.data.foreach_set('vector',np.array(i['Q'],dtype=np.float32).ravel()); o=bpy.data.objects.new('i',me); bpy.context.scene.collection.objects.link(o)
        nt=sum(len(f)-2 for f,_ in i['F']); pronta=nome.startswith('botte') or (nome in('cesto','forziere') and nt<700); vuole=max(6 if len(isole)>200 else 8 if np.sort(d)[-1]<.05 else 14,budget*peso(i)/W)
        if not pronta and nt>vuole*1.15: q=o.modifiers.new('d','DECIMATE'); q.ratio=max(.004,vuole/nt); q.use_collapse_triangulate=True
        dg=bpy.context.evaluated_depsgraph_get(); m=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); m.calc_loop_triangles(); bpy.data.objects.remove(o)
        if not len(m.loop_triangles): continue
        P=np.array([v.co for v in m.vertices]); Q=np.array([x.vector for x in m.attributes['posto'].data]); T=np.array([t.vertices for t in m.loop_triangles]); mi=np.array([t.material_index for t in m.loop_triangles]); tenuti+=1
        fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); ar=np.linalg.norm(fn,axis=1)[:,None]+1e-15; fu=fn/ar
        # normali: lisce dove l'angolo è dolce, vive sugli spigoli
        vf=[[] for _ in P]; [vf[v].append(j) for j,t in enumerate(T.tolist()) for v in t]
        duro=math.cos(math.radians(85 if any('Cotone' in x or 'Tela di sacco' in x or 'pane' in x for x in i['M']) and len(i['mats'])==1 or nome in('cesto','farina') else 42)); spesso=np.ptp(Q,axis=0); lungo=int(np.argmax(spesso)); tono=1+r.uniform(-.09,.09); sposta=(r.random()*3,r.randrange(16))
        for j,t in enumerate(T.tolist()):
            mt=i['mats'][mi[j]] if i['mats'] else None; nm=(mt.name if mt else '').split('.')[0]; K=KIND.get(nm,2 if nm.startswith('Tela') else 17 if nm.startswith(('Roccia','r')) or 'occia' in nm else 0); c=tinte(mt)*tono if mt else np.array([.4]*3); ax=int(np.argmax(np.abs(fu[j])))
            for v in t:
                n=sum((fn[h] for h in vf[v] if fu[h]@fu[j]>duro),np.zeros(3)); n/=np.linalg.norm(n)+1e-15; n=np.array([0,0,1.]) if nm=='Acqua' else n if n[2]>0 or not nm.startswith('Petalo') else -n; q=Q[v]*S
                if K==1: # la venatura corre lungo il pezzo, e una tavola del disegno copre tutta la larghezza
                    al=[x for x in range(3) if x!=1 and x!=ax] or [0]; g=(q[1]+sposta[0],(sposta[1]+.5)*.15+max(-.062,min(.062,(Q[v][al[0]]-Q[:,al[0]].mean())*S*min(1,.115/(spesso[al[0]]*S+1e-6)))))
                elif K==5: g=((q[(lungo+1)%3]+q[(lungo+2)%3])*6,q[lungo]*6)
                else: x=[y for y in range(3) if y!=ax]; g=(q[x[0]]+sposta[0]*.3,q[x[1]])
                Pp.append(P[v]*S); Nn.append(n); Cc.append(c); Gg.append(g); Kk.append(K)
            Tt.append((n0,n0+1,n0+2)); n0+=3; Lu.append(nm in('Fiamma','Vetro','Ferro rovente'))
    P=np.array(Pp); N=np.array(Nn); C=np.array(Cc); G=np.array(Gg); K=np.array(Kk); T=np.array(Tt); giu=lambda x:np.stack([x[:,0],x[:,2],-x[:,1]],1); P,N=giu(P),giu(N); P[:,1]-=P[:,1].min()
    key=np.round(np.c_[P*4000,N*40,C*200,G*400,K]).astype(np.int64); _,pr,chi=np.unique(key,axis=0,return_index=True,return_inverse=True); chi=chi.ravel(); P,N,C,G,K=P[pr],N[pr],C[pr],G[pr],K[pr]; T=chi[T]; ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]); T=T[ok]; Lu=np.array(Lu)[ok]
    O=leggera.ombre(P,N,T,raggi=28,lontano=.35*S,sotto=float(P[:,1].min())); O=np.maximum(O,.8) if nome in('fiori','secchio') else O; print(nome,'pezzi',len(isole),'tenuti',tenuti); leggera.scrivi(os.path.join(OUT,nome+'.bin'),{k:dict(P=P,N=N,C=C,G=G,K=K,T=t,O=O if k=='corpo' else np.ones(len(P))) for k,t in (('corpo',T[~Lu]),('luci',T[Lu])) if len(t)})
for q in a[1:]: n,_,b=q.partition('='); fai(n,int(b or 1200))
