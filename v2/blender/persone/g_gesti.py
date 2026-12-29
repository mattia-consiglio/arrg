# i gesti: ognuno rende, per il punto u del giro, le ossa e dove stanno gli attrezzi. Lo legge g3_gesti.py
def gesto(giro,cammina=False):
    def f(fn): fn.giro=giro; fn.cammina=cammina; G[fn.__name__]=fn; return fn
    return f
def lungo(M,z): return M@V((0,0,z))
def asse(M): return (M.to_3x3()@Z_).normalized()
def a_due(M,basso,alto,r,pl,pr,tiltl=20,tiltr=20): return {'_l':('stringe',lungo(M,basso),asse(M),r,pl,tiltl),'_r':('stringe',lungo(M,alto),asse(M),r,pr,tiltr)}
def fai(P,mani,u):
    for s in ('_l','_r'): braccio(P,s,mani[s],u)
    return P
def colpo(nome,fn,chiavi,corpo,basso,scorre,r,extra=None):
    """colpo a due mani dall'alto: chiavi (t, y e z della mano bassa, angolo del manico)"""
    k=curva(chiavi); b=curva(corpo); sc_=curva(scorre); OBJ[nome]=fn(); fissi=extra or {}
    def f(u):
        y,z,th,x=k(u); by,bz,pi,pe,te,gi=b(u); P=fermo(dict(bacino=(0,by,bz,gi*.4,pi,0),petto=(gi,pe,0),testa=(0,te,0),piedi={'_l':(.14,-.17,14,0),'_r':(-.15,.17,-24,0)}))
        M=attrezzo(V((x,y,z)),dir_(th),dir_(th-90)); M.translation-=asse(M)*basso; su=SM((z-1.0)/.5)
        fai(P,a_due(M,basso,sc_(u),r,V((1,.4-.6*su,-.7+.4*su)),V((-1,.4-.6*su,-.7+.4*su))),u); return P,{nome:M,**fissi}
    return f
@gesto(48)
def piccone(C):
    OBJ['Roccia']=cose.roccia(.27,2)
    return colpo('Piccone',cose.piccone,[(0,(-.10,1.60,128,.02)),(.10,(-.24,1.58,96,.02)),(.20,(-.40,1.10,20,0)),(.26,(-.40,.735,-27,0)),(.33,(-.40,.735,-27,0)),(.50,(-.38,.84,2,0)),(.72,(-.33,1.18,52,.01)),(.90,(-.14,1.56,115,.02))],
        [(0,(.03,-.02,-3,-9,-2,-6)),(.12,(.02,-.03,0,-4,6,-3)),(.26,(.05,-.105,22,40,30,3)),(.34,(.05,-.105,22,41,30,3)),(.55,(.05,-.08,16,28,24,0)),(.80,(.03,-.03,3,2,6,-4))],.09,[(0,.38),(.10,.34),(.24,.205),(.36,.205),(.55,.36),(.85,.38)],.0165,{'Roccia':Matrix.Translation((0,-1.00,.10))})
@gesto(46)
def ascia(C):
    OBJ['Tronco']=cose.tronco(1.05,.17,3)
    return colpo('Ascia',cose.ascia,[(0,(-.10,1.58,122,.02)),(.11,(-.25,1.55,92,.02)),(.21,(-.38,1.08,24,0)),(.27,(-.37,.745,-14,0)),(.35,(-.37,.745,-14,0)),(.52,(-.36,.88,10,0)),(.74,(-.32,1.18,54,.01)),(.90,(-.14,1.54,110,.02))],
        [(0,(.03,-.02,-3,-9,-2,-8)),(.12,(.02,-.03,0,-4,6,-4)),(.27,(.05,-.10,20,38,30,3)),(.36,(.05,-.10,20,39,30,3)),(.55,(.05,-.08,14,26,22,0)),(.80,(.03,-.03,3,2,6,-5))],.07,[(0,.36),(.10,.32),(.25,.185),(.37,.185),(.55,.34),(.85,.36)],.016,{'Tronco':Matrix.Translation((0,-.93,.165))})
@gesto(34)
def martello(C):
    OBJ['Incudine']=cose.incudine(); OBJ['Martello']=cose.martello(); OBJ['Tenaglie']=cose.tenaglie(); OBJ['Ferro rovente']=cose.ferro_caldo(); Z=.742; AN=V((-.05,-.60,0)); punta=V((-.07,-.60,Z+.0075)); t=V((-.62,-.78,-.05)).normalized(); mano=punta-t*.655
    T=attrezzo(mano,t,V((0,0,-1))); FE=Matrix.Translation(punta-t*.115)@Q(Z_,math.atan2(t.x,-t.y)).to_matrix().to_4x4()
    k=curva([(0,(-.27,-.13,1.36,108)),(.12,(-.25,-.22,1.32,82)),(.24,(-.13,-.32,.96,16)),(.30,(-.088,-.305,Z+.075,0)),(.36,(-.088,-.305,Z+.075,0)),(.48,(-.12,-.30,.92,18)),(.75,(-.24,-.18,1.24,78)),(.92,(-.27,-.13,1.35,106))]); b=curva([(0,(-.01,8,2,-8)),(.30,(-.035,17,14,6)),(.37,(-.035,17,14,6)),(.75,(-.015,10,6,-6))])
    def f(u):
        x,y,z,th=k(u); bz,pe,te,gi=b(u); P=fermo(dict(bacino=(0,-.02,bz,gi*.3,pe*.4,0),petto=(gi,pe,-1),testa=(4,te+8,0),piedi={'_l':(.15,-.13,16,0),'_r':(-.15,.13,-20,0)})); M=attrezzo(V((x,y,z)),dir_(th,-4),dir_(th-90,-4)); M.translation-=asse(M)*.085
        fai(P,{'_r':('stringe',V((x,y,z)),asse(M),.0135,V((-1,.6,-.7))),'_l':('stringe',mano,t,.0215,V((1,.9,-.4)))},u); return P,{'Martello':M,'Tenaglie':T,'Ferro rovente':FE,'Incudine':Matrix.Translation(AN)}
    return f
@gesto(60)
def falce(C):
    OBJ['Falce']=cose.falce(); A=[lambda s=s:None for s in ()]; k=curva([(0,(25,.0)),(.08,(24,.004)),(.42,(-42,.0)),(.52,(-44,.03)),(.70,(-10,.075)),(.90,(21,.05))]) # verso destra (-) si torna, verso sinistra (+) si taglia
    def f(u):
        g,su=k(1-u); P=fermo(dict(bacino=(0,.012,-.05,g*.45,11,0),petto=(g*.95,17,g*.04),testa=(g*.35,24,0),piedi={'_l':(.20,-.05,18,0),'_r':(-.20,.05,-18,0)})); M=Q(Z_,rad(g)).to_matrix().to_4x4()@Matrix.Translation((.125,-.468,su))
        g1,a1=M@V((.115,.155,1.20)),M.to_3x3()@V((.085,-.015,.08)); g2,a2=M@V((-.115,-.065,.86)),M.to_3x3()@V((.085,.015,-.08)); fai(P,{'_l':('stringe',g1,a1,.0155,V((1,.6,-.5))),'_r':('stringe',g2,a2,.0155,V((-1,.7,-.4)))},u); return P,{'Falce':M}
    return f
@gesto(80)
def mestolo(C):
    OBJ['Mestolo']=cose.mestolo(); OBJ['Staffa']=cose.unisci('Staffa',[cose.pezzo('a',(.44,.03,.20),cose.legno_s(),.004,(0,s*.16,.10),seme=s) for s in (1,-1)]+[cose.pezzo('b',(.03,.29,.20),cose.legno_s(),.004,(s*.205,0,.10),seme=s+3) for s in (1,-1)]+[cose.pezzo('t',(.38,.29,.17),cose.mat('Terra da fonderia',(0x3a302a,0x463a32,0x2a221d),fine=200,rough=.95,bump=.8),.002,(0,0,.098)),cose.tornio('g',[(.045,.1835),(.030,.1845),(.001,.1845)],cose.rovente(),N=20)]); OBJ['Colata']=cose.tubo('Colata',[(0,0,-i/12) for i in range(13)],lambda t:.0085-.003*t,cose.rovente(),N=10)
    k=curva([(0,(.0,0)),(.18,(-.05,0)),(.32,(-.06,62)),(.40,(-.06,74)),(.60,(-.06,96)),(.70,(-.05,40)),(.80,(-.02,0))])
    def f(u):
        dz,ro=k(u); P=fermo(dict(bacino=(0,.03,-.035,-6,9,0),petto=(-10,20+ -dz*40,0),testa=(-4,28,0),piedi={'_l':(.14,-.20,12,0),'_r':(-.15,.17,-26,0)})); d=dir_(-13); o=V((-.05,-.13,.985+dz*.6)); M=attrezzo(o,d,Q(d,rad(ro))@Z_); fai(P,{'_l':('stringe',lungo(M,.40),asse(M),.0165,V((1,.1,-.4))),'_r':('stringe',lungo(M,.10),asse(M),.0165,V((-1,.8,-.4)))},u)
        lip=M@V((0,-.03,1.13+.0))+Q(d,rad(ro))@Z_*.0; bocca=M@V((0,0,1.13)); up=Q(d,rad(ro))@Z_; lato=Q(d,rad(ro))@d.cross(Z_).normalized(); lato=lato if lato.z<0 else -lato; bocca+=up*.03+lato*.086; q=SM((ro-66)/6); h=max(.02,bocca.z-.185); A=Matrix.Translation(bocca)@Matrix.Diagonal((max(.02,q),max(.02,q),h if q>.02 else .001,1)); ST=Matrix.Translation((bocca.x if False else MB.x,MB.y,0)); return P,{'Mestolo':M,'Staffa':ST,'Colata':A}
    d=dir_(-13); M0=attrezzo(V((-.05,-.13,.985-.06*.6)),d,Q(d,rad(85))@Z_); up=Q(d,rad(85))@Z_; la=Q(d,rad(85))@d.cross(Z_).normalized(); la=la if la.z<0 else -la; MB=(M0@V((0,0,1.13)))+up*.03+la*.086
    return f
@gesto(72)
def canna(C):
    OBJ['Canna']=cose.canna_pesca(); OBJ['Lenza']=cose.lenza(); k=curva([(0,(34,0)),(.35,(37,.008)),(.5,(41,.014)),(.6,(36,.004)),(.8,(33,0))])
    def f(u):
        th,dz=k(u); P=fermo(dict(bacino=(-.015,.0,-.012,6,1,0),petto=(8,4,0),testa=(0,12,0),piedi={'_l':(.13,-.16,10,0),'_r':(-.13,.10,-26,0)})); d=dir_(th,4); M=attrezzo(V((-.10,-.14,.95+dz)),d,dir_(th-90,4)); fai(P,{'_r':('stringe',lungo(M,.10),d,.0135,V((-1,.9,-.4))),'_l':('stringe',lungo(M,.43),d,.0125,V((1,.2,-.9)))},u); return P,{'Canna':M,'Lenza':Matrix.Translation(M@V((0,-.05,3.0)))}
    return f
@gesto(96)
def solleva(C):
    OBJ['Cassa']=cose.cassa(L=.46,W=.32,H=.27); k=curva([(0,(.0,)),(.10,(.0,)),(.45,(1,)),(.62,(1,)),(.95,(0,))])
    def f(u):
        q=k(u); z=.005+.96*q; y=-.425-.012*q-.095*math.sin(math.pi*q); pi=lambda a,b:a+(b-a)*q; P=fermo(dict(bacino=(0,pi(.15,.015),pi(-.38,-.012),0,pi(36,-2),0),petto=(0,86-91*q**2,0),testa=(0,pi(48,10),0),piedi={'_l':(.24,-.08,30,0),'_r':(-.23,.06,-28,pi(22,0))})); M=Matrix.Translation((0,y,z)); m={}
        for s,sg in (('_l',1),('_r',-1)): m[s]=('mano',M@V((sg*.285,.05,.072+.135*(1-q))),V((-sg*.16,-.62,-.72)),V((sg,0,.0)),V((sg*1.3,.5,-.1)),PIANA[s])
        fai(P,m,u); return P,{'Cassa':M}
    return f
PIANA={s:{f'{f}_0{j}{s}':(ADD[f,s[1],.45] if j==1 else Q())@Q(X_,-rad(8 if f=='thumb' else (30,28,16)[j-1])) for f in FN for j in (1,2,3)} for s in ('_l','_r')}
@gesto(84)
def parla(C):
    k=curva([(0,(0,0,0)),(.15,(1.5,10,3)),(.28,(.6,2,1)),(.42,(1.6,12,3)),(.60,(.1,-5,-2)),(.80,(0,-3,0))])
    def f(u):
        q,g,t=k(u); P=fermo(dict(bacino=(.018,.0,-.012,0,0,1.5),petto=(g*.4,1,-1),testa=(g*.8,t,0),piedi={'_l':(.11,-.03,14,0),'_r':(-.13,.05,-22,0)})); ch=P['spine_03']@REST['spine_03'].inverted()
        fai(P,{'_r':('mano',ch@V((-.25-.05*q,-.24-.06*q,.99+.13*q)),V((.12,-1,.30+.2*q)),V((-.75,-.15,-.65+.3*q)),V((-.7,.7,-.8)),None),'_l':FIANCO(P,'_l')},u); return P,{}
    return f
def FIANCO(P,s):
    "mano chiusa a dorso sul fianco, gomito in fuori"
    sg=1 if s=='_l' else -1; m=P['pelvis']@REST['pelvis'].inverted(); return ('mano',m@V((sg*(.232 if C['base']=='u' else .215),.035,1.045)),m.to_3x3()@V((-sg*.42,-.80,-.42)),m.to_3x3()@V((sg*.55,-.35,.75)),V((sg*1,.55,-.1)),molle(s,1.6))
@gesto(72)
def aspetta(C):
    def f(u):
        a=math.sin(math.tau*u); P=fermo(dict(bacino=(.022+.004*a,0,-.014,0,-1,2),petto=(1.5*a,-1+.8*a,-2),testa=(4*math.sin(math.tau*u+.8),2,0),piedi={'_l':(.105,-.02,12,0),'_r':(-.17,-.04,-26,0)})); fai(P,{s:FIANCO(P,s) for s in ('_l','_r')},u); return P,{}
    return f
# ---- chi cammina con un carico: il passo è quello di sempre
def in_cammino(C,mani,ogg):
    def f(u):
        P,_=passo(u); fai(P,mani(P,u),u); return P,ogg(P,u)
    return f
def sciolto(s,u): ph=math.sin(math.tau*(u-.27+(.5 if s=='_r' else 0))); return ('giu',2+15*ph,.978-.022*max(0,ph),.35 if C['base']=='u' else .2)
petto=lambda P:P['spine_03']@REST['spine_03'].inverted()
@gesto(36,True)
def passeggia(C): return in_cammino(C,lambda P,u:{s:sciolto(s,u) for s in ('_l','_r')},lambda P,u:{})
@gesto(36,True)
def porta_lanterna(C):
    OBJ['Lanterna']=cose.lanterna()
    def g(P): return petto(P)@V((-.20,-.43,1.13))
    def M(P,u): return Matrix.Translation(g(P)+V((0,0,-.022)))@Q(X_,rad(5*math.sin(2*math.tau*u))).to_matrix().to_4x4()@Q(Z_,rad(90)).to_matrix().to_4x4()
    return in_cammino(C,lambda P,u:{'_l':sciolto('_l',u),'_r':('stringe',g(P),V((1,.15,.0)),.0065,V((-.8,.5,-.9)))},lambda P,u:{'Lanterna':M(P,u)})
@gesto(38,True)
def porta_sacco(C):
    OBJ['Sacco']=cose.sacco(); L=Matrix.Translation((-.262,.03,1.455))@(Q(Y_,rad(-16))@Q(X_,rad(10))).to_matrix().to_4x4()
    def m(P,u): S=petto(P)@L; return {'_r':('mano',S@V((-.175,-.29,.06)),S.to_3x3()@V((.50,.22,.84)),S.to_3x3()@V((-.80,-.45,.40)),V((-.7,-.9,-.8)),PIANA['_r']),'_l':sciolto('_l',u)}
    return in_cammino(C,m,lambda P,u:{'Sacco':petto(P)@L})
@gesto(38,True)
def porta_cassa(C):
    OBJ['Cassa']=cose.cassa(L=.46,W=.32,H=.27)
    def B(P): p=petto(P); return Matrix.Translation(p@V((0,-.402,.905)))@Q(Z_,p.to_euler().z*.6).to_matrix().to_4x4()
    def m(P,u): M=B(P); return {s:('mano',M@V((sg*.245,.055,.072)),V((-sg*.05,-.62,-.72)),V((sg,0,0)),V((sg*1,.8,-.3)),PIANA[s]) for s,sg in (('_l',1),('_r',-1))}
    return in_cammino(C,m,lambda P,u:{'Cassa':B(P)})
@gesto(38,True)
def giogo(C):
    OBJ['Giogo']=cose.giogo(); OBJ['Secchio l']=cose.secchio(); OBJ['Secchio r']=cose.secchio()
    def Y(P): p=petto(P); return Matrix.Translation(p@V((0,.035,1.462 if C['base']=='u' else 1.425)))@Q(Z_,p.to_euler().z).to_matrix().to_4x4()@Q(Y_,p.to_euler().y*.6).to_matrix().to_4x4()
    def m(P,u):
        y=Y(P); return {s:('stringe',y@V((sg*.445,-.0,-.425)),V((0,0,1)),.0065,V((sg*.35,1,-.3))) for s,sg in (('_l',1),('_r',-1))}
    def o(P,u):
        y=Y(P); r={'Giogo':y}
        for s,sg in (('l',1),('r',-1)): g=y@V((sg*.445,.003,-.523)); r['Secchio '+s]=Matrix.Translation(g)@Q(X_,rad(3.5*math.sin(2*math.tau*u-.6))).to_matrix().to_4x4()@Q(Z_,rad(90)).to_matrix().to_4x4()
        return r
    return in_cammino(C,m,o)
@gesto(40,True)
def carriola(C):
    b,ruota,ax=cose.carriola(); OBJ['Carriola']=b; OBJ['Ruota']=ruota; OBJ['Carico']=cose.unisci('Carico',[cose.roccia(.10+.018*(i%3),i+3,'r') for i in range(11)]) if False else CARICO(); base=Matrix.Translation((0,-.28,.075)); PZ=lambda u:.10+.006*math.sin(2*math.tau*u)
    def K(u): h=PZ(u); return base@Matrix.Translation(ax)@Q(X_,h/1.3).to_matrix().to_4x4()@Matrix.Translation(-ax)
    def m(P,u): M=K(u); return {s:('stringe',M@V((sg*.27,.02,.598)),M.to_3x3()@V((0,-1,-.09)),.0165,V((sg*.5,1,.1))) for s,sg in (('_l',1),('_r',-1))}
    return in_cammino(C,m,lambda P,u:{'Carriola':K(u),'Carico':K(u),'Ruota':base@Matrix.Translation(ax)@Q(X_,-math.tau*u*1.0*2/8*round(8*.96*1.0/(math.tau*.22)/2)).to_matrix().to_4x4()})
def CARICO():
    import random; r=random.Random(4); obs=[]
    for i,(x,y,z,R) in enumerate([(-.10,-.55,.60,.115),(.09,-.57,.60,.12),(-.09,-.75,.52,.12),(.10,-.76,.525,.115),(0,-.92,.46,.10),(-.01,-.66,.68,.115),(.02,-.84,.60,.10),(.12,-.90,.48,.07),(-.12,-.90,.47,.07)]):
        q=cose.roccia(R,i+3,f'r{i}',.8,(0x7a4a34,0x8a5a40,0x553226)); q.data.transform(Matrix.Translation((x,y,z))@Q(V((r.random(),r.random(),r.random())).normalized(),r.uniform(0,6)).to_matrix().to_4x4()); obs.append(q)
    return cose.unisci('Carico',obs)
@gesto(44)
def roncola(C):
    "taglio della canna: la sinistra tiene lo stelo, la destra colpisce basso vicino a terra"
    OBJ['Roncola']=cose.roncola(); OBJ['Canne']=CANNETO(); k=curva([(0,(-.45,-.06,1.27,66,-40)),(.14,(-.46,-.08,1.27,64,-44)),(.28,(-.30,-.40,.56,-8,-5)),(.34,(-.185,-.44,.40,-16,22)),(.42,(-.175,-.44,.395,-16,25)),(.60,(-.28,-.38,.60,5,0)),(.85,(-.43,-.12,1.16,56,-40))]); b=curva([(0,(.02,-.06,12,22,-14)),(.15,(.02,-.07,13,24,-16)),(.34,(.08,-.25,34,56,8)),(.43,(.08,-.25,34,56,8)),(.7,(.05,-.12,22,36,-4))])
    def f(u):
        x,y,z,th,ya=k(u); by,bz,pi,pe,gi=b(u); P=fermo(dict(bacino=(0,by,bz,gi*.3,pi,0),petto=(gi,pe,0),testa=(0,pe*.8,0),piedi={'_l':(.16,-.22,12,0),'_r':(-.17,.17,-26,max(0,(-bz-.1)*120))})); d=dir_(th,ya); M=attrezzo(V((x,y,z)),d,Q(Z_,rad(ya))@V((.90,-.25,-.35))); M.translation-=d*.075; fai(P,{'_r':('stringe',V((x,y,z)),d,.0148,V((-1,.7,-.3))),'_l':('stringe',V((.105,-.62,.68+.20*(1-SM((-bz-.06)/.14)))),V((0,0,1)),.0135,V((1,.4,-.5)),-5)},u); return P,{'Roncola':M,'Canne':Matrix.Identity(4)}
    return f
def CANNETO():
    import random; r=random.Random(8); obs=[]; m=cose.mat('Canna viva',(0x8a9a44,0x788a38,0x9a8a48),(3,3,.6),40,.5); fo=cose.mat('Foglia di canna',(0x5f8a3a,0x6f9a44,0x46702c),(1,1,1),20,.6)
    for i,(x,y) in enumerate([(.105,-.62),(.03,-.76),(.21,-.74),(.12,-.85),(.27,-.88),(.05,-.92)]):
        H=r.uniform(1.75,2.1); l=V((r.uniform(-.05,.05),r.uniform(-.09,.02),0)) if i else V((0,0,0)); f=r.random(); P=[V((x,y,0))+l*(t**2)*H+Z_*H*t for t in cose.lin(0,1,46)]; obs.append(cose.tubo('c',P,lambda t,f=f,H=H:.0125+.002*math.exp(-(((t*H*7+f)%1-.5)/.08)**2),m,N=10))
        for j in range(8):
            a=r.uniform(-2.7,-.35); b=P[24+int(21*(j/7)**.7)]; L=r.uniform(.6,.95); dr=V((math.cos(a),math.sin(a),0)); si=dr.cross(Z_); vs=[]
            for q in range(11): t=q/10; c=b+dr*L*(.75*t)+Z_*L*(.62*t-.95*t*t); w=.017*math.sin(math.pi*min(1,.18+t*.82))**.8+.0006; vs+=[c-si*w+Z_*.006,c,c+si*w+Z_*.006]
            obs.append(cose.mesh('f',vs,[(q*3+z,q*3+z+1,q*3+z+4,q*3+z+3) for q in range(10) for z in (0,1)],fo))
    return cose.unisci('Canne',obs)
@gesto(44)
def sega(C):
    "la sega a due uomini: chi sta di fronte fa lo stesso gesto mezzo giro dopo"
    solo=C.get('solo'); 
    if not solo: OBJ['Sega']=cose.sega(); OBJ['Tronco']=cose.tronco(1.25,.15,5); OBJ['Cavalletto']=cose.cavalletto()
    D=-1.17; k=curva([(0,(1,)),(.5,(-1,))]) # corsa: 1 tirata verso di sé
    def f(u):
        q=k(u); y=D+.20*q; P=fermo(dict(bacino=(0,.055+.055*q,-.075,-3,16-6*q,0),petto=(-6-8*q,38-15*q,0),testa=(0,24-8*q,0),piedi={'_l':(.15,-.24,10,0),'_r':(-.16,.24,-28,14-10*q)})); z=.655; h=V((0,y+.76,z)); fai(P,{'_r':('stringe',h+Z_*.13,Z_,.0165,V((-.7,.5,-1)),-10),'_l':('stringe',h+Z_*.25,Z_,.0165,V((.8,.4,-1)),-10)},u); r={} if solo else {'Sega':Matrix.Translation((0,y,z)),'Tronco':Matrix.Translation((0,D,.615)),'Cavalletto':Matrix.Translation((0,D,0))}; return P,r
    return f

# ---- donne
@gesto(60)
def spazza(C):
    OBJ['Scopa']=cose.scopa(); LS=[max(v.co.z for v in OBJ['Scopa'].data.vertices)][0]; k=curva([(0,(-24,.05)),(.10,(-25,.03)),(.45,(20,.0)),(.55,(23,.015)),(.75,(2,.075)),(.92,(-20,.07))])
    def f(u):
        g,su=k(u); P=fermo(dict(bacino=(0,.01,-.02,g*.18,4,0),petto=(g*.38,13,0),testa=(g*.4,20,0),piedi={'_l':(.11,-.12,12,0),'_r':(-.12,.09,-20,0)})); q=V((.02+.36*math.sin(rad(g)),-.60+.06*abs(math.sin(rad(g))),su+.004)); a=V((.17,-.36,1.16)); d=(q-a).normalized(); lato=Q(Z_,rad(g))@V((1,0,0)); M=attrezzo(q,-d,lato); a_=asse(M)
        fai(P,{'_l':('stringe',lungo(M,1.24),a_,.0125,V((1,.4,-.7))),'_r':('stringe',lungo(M,1.0),a_,.0125,V((-1,.6,-.6)))},u); return P,{'Scopa':M}
    return f
@gesto(72)
def annaffia(C):
    OBJ['Annaffiatoio']=cose.annaffiatoio(); OBJ['Aiuola']=cose.fiori(); OBJ['Acqua']=cose.acqua_becco(); k=curva([(0,(4,0)),(.18,(30,0)),(.30,(36,-6)),(.55,(36,8)),(.70,(32,4)),(.85,(6,0))])
    def f(u):
        th,g=k(u); P=fermo(dict(bacino=(-.01,.02,-.02,g*.3-4,5,0),petto=(g*.5-6,14,-2),testa=(-4,24,0),piedi={'_l':(.12,-.13,12,0),'_r':(-.12,.10,-22,0)})); o=V((-.13,-.35,.86)); M=Matrix.Translation(o)@Q(Z_,rad(g)).to_matrix().to_4x4()@Q(X_,rad(th)).to_matrix().to_4x4()
        q=SM((th-22)/8); b=M@V((0,-.305,-.05)); A=Matrix.Translation(b)@Q(Z_,rad(g)).to_matrix().to_4x4()@Matrix.Diagonal((max(.02,q),max(.02,q),max(.02,q*min(1,(b.z-.30)/.78)) if q>.02 else .001,1)); fai(P,{'_r':('stringe',M@V((0,.0,-.002)),M.to_3x3()@V((0,-1,.12)),.0085,V((-.6,1,-.5)),-10),'_l':('giu',6,.95,.42)},u); return P,{'Annaffiatoio':M,'Aiuola':Matrix.Translation((-.13,-.98,0)),'Acqua':A}
    return f
@gesto(84)
def raccoglie(C):
    OBJ['Pianta di cotone']=cose.cotone(libero=(30,165)); OBJ['Cesto']=cose.cesto(); k=curva([(0,(0,)),(.30,(1,)),(.42,(1,)),(.68,(0,))]); b=curva([(0,(0,)),(.34,(1,)),(.68,(.35,)),(.85,(0,))])
    def f(u):
        q=k(u); g=b(u); P=fermo(dict(bacino=(0,.10+.02*g,-.19,-4*g,32+3*g,0),petto=(-9*g,56+5*g,0),testa=(-5*g+6*(1-g),40,0),piedi={'_l':(.14,-.14,12,0),'_r':(-.14,.11,-22,4)})); via=lambda a,b_,h:a.lerp(b_,q)+Z_*h*math.sin(math.pi*q); hr=via(V((-.05,-.41,.54)),V((-.12,-.55,.68)),.06)
        fai(P,{'_r':('mano',hr,V((.12,-.8,-.55)),V((-.7,-.35,.6)),V((-1,.6,.1)),molle('_r',1.2+.7*q)),'_l':('stringe',V((.07,-.60,.66)),V((0,0,1)),.008,V((1,.5,-.2)),0)},u); return P,{'Pianta di cotone':Matrix.Translation((.07,-.60,0)),'Cesto':Matrix.Translation((-.18,-.43,.0))}
    return f

# ---- pirati e carrello
@gesto(72)
def guardia(C):
    "in guardia con la sciabola: il peso passa da un piede all'altro, la punta resta alta, la sinistra sul fianco"
    OBJ['Sciabola']=cose.sciabola(); k=curva([(0,(0,0,0)),(.25,(1,.4,.6)),(.5,(0,1,1)),(.75,(-1,.5,.3))])
    def f(u):
        a,b,c=k(u); P=fermo(dict(bacino=(.018*a,-.02+.02*b,-.055-.018*c,-18+3*a,3,0),petto=(-12+4*a,5+2*c,0),testa=(16-3*a,2,0),piedi={'_l':(.13,.17,42,0),'_r':(-.12,-.20,-8,0)})); q=V((-.27+.02*a,-.46-.03*b,1.13+.035*b)); M=attrezzo(q,dir_(52+6*c,20+5*a),V((-.15,-1,-1)))
        fai(P,{'_r':('stringe',M@V((0,0,-.002)),asse(M),.0135,V((-1,.6,-.7))),'_l':FIANCO(P,'_l')},u); return P,{'Sciabola':M}
    return f
@gesto(38,True)
def spinge(C):
    "spinge il carrello della miniera: braccia quasi tese sulla stanga, busto in avanti"
    OBJ['Carrello']=cose.carrello(); OBJ['Minerale']=cose.minerale(); K=Matrix.Translation((0,-1.14,-.0))
    def m(P,u): return {s:('stringe',K@V((sg*.21,.725,.90)),V((1,0,0)),.0175,V((sg*1,.7,-.5))) for s,sg in (('_l',1),('_r',-1))}
    return in_cammino(C,m,lambda P,u:{'Carrello':K,'Minerale':K})

@gesto(20,True)
def corre(C): # corsa: un piede per volta tocca terra, in mezzo si vola
    L=corre.passo=2.05; T=.34; y0=-.29
    k=curva([(0,(y0,0,0,0)),(T,(y0+L*T,0,54,.0)),(.44,(.53,.15,78,.6)),(.57,(.42,.35,84,.9)),(.71,(.02,.31,46,.9)),(.84,(-.31,.17,8,.8)),(.94,(-.375,.05,-7,.5))])
    def piede(v,sg):
        v%=1
        if v<=T: x=v/T; return (sg*.065,y0+L*v,sg*4,54*SM((x-.40)/.60)**1.2,0,0)
        y,z,su,ar=k(v); return (sg*.065,y,sg*4,su,z,ar)
    def f(u):
        c=math.cos(math.tau*(u-.10)); vv=math.cos(2*math.tau*(u-.17)); P=fermo(dict(bacino=(.012*math.cos(math.tau*(u-.17)),.0,-.070-.036*vv,-9*c,9,2*math.cos(math.tau*(u-.17))),petto=(11*c,11,0),testa=(1.5*c,3,0),piedi={'_l':piede(u,1),'_r':piede(u+.5,-1)}))
        for s,sg in (('_l',1),('_r',-1)): a=-sg*c; braccio(P,s,('giu',34+40*a,.74-.03*a,.20-.10*a),u)
        return P,{}
    return f
