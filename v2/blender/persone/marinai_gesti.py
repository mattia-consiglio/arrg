# i gesti di chi sta a bordo: letto in coda a g_gesti.py
import marinai_cose as mc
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
