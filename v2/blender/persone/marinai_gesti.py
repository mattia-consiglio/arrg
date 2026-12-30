# i gesti di chi sta a bordo: letto in coda a g_gesti.py
import marinai_cose as mc
SEDE=-.355
@gesto(120)
def timone(C):
    "alla ruota, da dietro, guardando la prua: la gira di poco da una parte e dall'altra senza lasciarla"
    OBJ['Ruota']=mc.ruota(); zc=1.03; ce=V((0,-.475,zc)); OBJ['Colonnine']=mc.colonnine(zc); OBJ['Tamburo']=mc.tamburo(zc); OBJ['Cime']=mc.cime(zc); Kc=Matrix.Translation((ce.x,ce.y,0)); k=curva([(0,(0,)),(.18,(13,)),(.36,(13,)),(.58,(-12,)),(.78,(-12,))]); RG=.40+.110
    def f(u):
        a=k(u); r=rad(a); P=fermo(dict(bacino=(-.0009*a,.03,-.030,0,3,-.10*a),petto=(-.16*a,9,-.22*a),testa=(.35*a,-3,0),piedi={'_l':(.16,-.02,16,0),'_r':(-.17,.10,-20,0)})); m={}
        for s,sg in (('_l',1),('_r',-1)): q=rad(sg*45)+r; d=V((math.sin(q),0,math.cos(q))); m[s]=('stringe',ce+d*RG,-d,.0158,V((sg*1.,.25,-.75)))
        fai(P,m,u); return P,{'Ruota':Matrix.Translation(ce)@Q(Y_,r).to_matrix().to_4x4(),'Colonnine':Kc,'Tamburo':Kc,'Cime':Kc}
    return f
@gesto(120)
def cannone_(C):
    "accanto alla culatta: tiene su il buttafuoco, lo abbassa sul focone, aspetta il colpo e lo rialza"
    OBJ['Buttafuoco']=mc.buttafuoco(); k=curva([(0,(-.24,-.34,1.04,58,8,0)),(.22,(-.24,-.34,1.05,60,8,0)),(.42,(-.25,-.50,1.13,-4,6,1)),(.58,(-.25,-.50,1.13,-5,6,1)),(.74,(-.25,-.36,1.08,64,9,.1)),(.88,(-.24,-.34,1.05,58,8,0))])
    def f(u):
        x,y,z,th,ya,q=k(u); P=fermo(dict(bacino=(0,.02-.03*q,-.030-.02*q,14+8*q,3+5*q,0),petto=(16+12*q,3+13*q,0),testa=(4,3+5*q,0),piedi={'_l':(.14,.15,30,0),'_r':(-.13,-.22,-6,0)})); M=attrezzo(V((x,y,z)),dir_(th,ya),dir_(th-90,ya))
        fai(P,{'_r':('stringe',lungo(M,.10),asse(M),.0135,V((-1,.7,-.6))),'_l':FIANCO(P,'_l')},u); return P,{'Buttafuoco':M}
    return f
@gesto(150)
def vedetta(C):
    "scruta il mare col cannocchiale: gira piano da una parte e dall'altra, il tubo resta all'occhio"
    OBJ['Cannocchiale']=mc.cannocchiale(); k=curva([(0,(0,0)),(.22,(20,1.5)),(.40,(20,-1)),(.68,(-20,.5)),(.86,(-19,2))])
    def f(u):
        a,al=k(u); P=fermo(dict(bacino=(0,.01,-.016,a*.35,-1,0),petto=(a*.8,-2,0),testa=(a,1-al,0),piedi={'_l':(.15,-.12,24,0),'_r':(-.15,.08,-24,0)})); H=P['Head']@REST['Head'].inverted(); e=H@OCCHIO; d=(Q(Z_,rad(a))@Q(X_,rad(-al))@V((0,-1,0))).normalized(); M=attrezzo(e+d*.012,d,V((0,0,-1)))
        fai(P,{'_r':('stringe',lungo(M,.115),-asse(M),.0135,V((-1,.35,-.75))),'_l':('stringe',lungo(M,.27),-asse(M),.0170,V((.9,-.2,-1)))},u); return P,{'Cannocchiale':M}
    return f
@gesto(120)
def guida(C):
    "a cassetta con le redini: ondeggia col carro, ogni tanto le tira appena. Lo zero è sopra la pedana, sotto i piedi; il sedile del carretto è 43 cm più su"
    OBJ['Pedana']=mc.pedana(); FERMI={'l':V((.13,-.35,.73)),'r':V((-.13,-.35,.73))}; LATI=(('_l',1,'l','Redine sinistra'),('_r',-1,'r','Redine destra')); k=curva([(0,(0,0,0)),(.20,(1,.2,.1)),(.36,(-.4,.9,.2)),(.50,(.5,1,1)),(.64,(-.8,.3,.3)),(.82,(.6,-.4,0))])
    G0={s:V((sg*.115,.035,.715)) for s,sg,_,_ in LATI}; A0={s:V((sg*.10,-.32,1)).normalized() for s,sg,_,_ in LATI}
    for s,sg,q,nm in LATI:
        M=attrezzo(G0[s],A0[s],V((0,-1,0))).inverted(); a,g,f=A0[s],G0[s],FERMI[q]; b=g-a*.055; P=mc.poi([g-a*.085+V((sg*.004,-.052,0)),g-a*.03+V((sg*.002,-.055,0)),g+a*.035+V((0,-.050,0)),g+a*.066+V((0,-.026,0)),g+a*.050,g,g-a*.045,b+V((0,-.022,-.012)),b.lerp(f,.35)+V((0,0,-.022)),b.lerp(f,.7)+V((0,0,-.014)),f],7); OBJ[nm]=mc.redini([M@p for p in P],nm)
    def f(u):
        a,b,c=k(u); P=fermo(dict(bacino=(.006*a,.455,SEDE+.003*b,0,-10,1.2*a),petto=(2*a,9+2*b-4*c,-1.5*a),testa=(9*a,2-2*b,0),piedi={'_l':(.15,.02,12,0),'_r':(-.13,.05,-10,0)})); m={}; ob={'Pedana':Matrix.Identity(4)}
        for s,sg,q,nm in LATI:
            g=G0[s]+V((0,.030*c+.008*b,.012*c+.006*a*sg)); d=(FERMI[q]-G0[s]).rotation_difference(FERMI[q]-g); R=d.to_matrix().to_4x4()@attrezzo(G0[s],A0[s],V((0,-1,0))); R.translation=g; ob[nm]=R; m[s]=('stringe',g,asse(R),.0085,V((sg*1,.55,-.55)))
        fai(P,m,u); return P,ob
    return f
