# gli attrezzi di chi sta a bordo, 1715-1725: si aggiungono a cose.py
import cose,math
from cose import *
def ruota(R=.40,cop=True):
    """la ruota del timone, nuova in quegli anni: otto raggi torniti con le caviglie da impugnare. Centro nello zero, asse lungo Y"""
    L=legno_s; obs=[]; N=96
    for r0,r1,sp in ((R-.030,R+.030,.030),):  # la corona, a sezione quadra con gli spigoli smussati
        se=[(r0,-sp+.006),(r0+.006,-sp),(r1-.006,-sp),(r1,-sp+.006),(r1,sp-.006),(r1-.006,sp),(r0+.006,sp),(r0,sp-.006)]; vs=[V((math.sin(TAU*i/N)*r,y,math.cos(TAU*i/N)*r)) for i in range(N) for r,y in se]; K=len(se); fs=[(i*K+k,((i+1)%N)*K+k,((i+1)%N)*K+(k+1)%K,i*K+(k+1)%K) for i in range(N) for k in range(K)]; obs.append(norm_(mesh('corona',vs,fs,L(),posto=[V((r_*.0+math.atan2(v.x,v.z)*R,v.y,v.length)) for v in vs for r_ in (0,)])))
    for i in range(8):
        a=TAU*i/8; q=Quaternion((0,1,0),a); pr=[(.018,.045),(.022,.09),(.014,.13),(.013,.17),(.019,.25),(.021,.29),(.016,R-.035),(.018,R),(.016,R+.032),(.0205,R+.040),(.0135,R+.052),(.0135,R+.066),(.0165,R+.095),(.0165,R+.13),(.0145,R+.155),(.0185,R+.172),(.013,R+.186),(.001,R+.189)]; o=tornio('raggio',pr,L(),N=22); o.data.transform(q.to_matrix().to_4x4()); obs.append(o)
    m=tornio('mozzo',[(.001,-.060),(.050,-.060),(.066,-.045),(.070,0),(.066,.045),(.050,.060),(.001,.060)],L(),N=40); m.data.transform(Quaternion((1,0,0),math.pi/2).to_matrix().to_4x4()); obs.append(m)
    o=mat('Ottone',(0xb9913f,0xc9a24e,0x8a6a2a),(1,1,1),60,.32,metal=1,bump=.15); b=tornio('borchia',[(.001,-.068),(.026,-.066),(.030,-.060)],o,N=30); b.data.transform(Quaternion((1,0,0),math.pi/2).to_matrix().to_4x4()); obs.append(b); c=tornio('borchia',[(.001,.068),(.026,.066),(.030,.060)],o,N=30); c.data.transform(Quaternion((1,0,0),math.pi/2).to_matrix().to_4x4()); obs.append(c); return unisci('Ruota',obs)
def colonnine(zc=1.02):
    """i due montanti che reggono la ruota, con l'asse di ferro. Lo zero è sul ponte, sotto il centro della ruota"""
    L=legno_s; obs=[]
    for y,s in ((-.13,1),(-.50,2)):
        obs+=[pezzo('p',(.13,.075,zc+.02),L(),.008,(0,y,(zc+.02)/2),seme=s,tagli=5),pezzo('c',(.17,.10,.10),L(),.012,(0,y,zc+.02),seme=s+4),pezzo('z',(.46,.09,.09),L(),.010,(0,y,.045),seme=s+7)]+[pezzo('b',(.05,.05,.40),L(),.005,(k*.13,y,.22),Quaternion((0,1,0),-k*.55),seme=s+k+9) for k in (1,-1)]
    a=tornio('albero',[(.001,-.04),(.022,-.04),(.022,.57),(.001,.57)],ferro(),N=20); a.data.transform(_lungo_y(zc)); return unisci('Colonnine',obs+[a])
def _lungo_y(zc): return Matrix.Translation((0,0,zc))@Quaternion((1,0,0),math.pi/2).to_matrix().to_4x4()
def tamburo(zc=1.02):
    "il tamburo e i giri di cima: un tornio a onde, così anche la versione leggera resta tonda"
    t=tornio('t',[(.001,.19),(.098,.19),(.098,.205),(.080,.212),(.080,.418),(.098,.425),(.098,.44),(.001,.44)],legno_s(),N=36); g=12; c=tornio('c',[(.080,.214)]+[(.0885+.0072*math.sin(math.pi*(k%8)/8)**.7,.214+.0168*k/8) for k in range(1,g*8)]+[(.080,.214+.0168*g)],corda(),N=40)
    for o in (t,c): o.data.transform(_lungo_y(zc))
    return unisci('Tamburo',[t,c])
def cime(zc=1.02): "i due capi che scendono sotto il ponte, verso la barra"; return unisci('Cime',[tubo('cima',[(k*.092,-.235 if k>0 else -.395,zc+.01),(k*.094,-.24 if k>0 else -.39,zc*.5),(k*.095,-.25 if k>0 else -.38,.0)],.0095,corda(),N=10) for k in (1,-1)])
def buttafuoco():
    """l'asta del cannoniere: legno chiaro, forcella di ferro in cima e la miccia accesa avvolta attorno. L'impugnatura corre lungo +Z, zero in fondo"""
    m=manico('i',.80,.0135,legno()); f=[tubo('f',poi([(0,0,.78),(k*.012,0,.83),(k*.040,0,.87),(k*.034,-.010,.925),(k*.012,-.022,.950)],8),lambda t:.0060*(1-.45*t),ferro(),N=12) for k in (1,-1)]; g=tornio('g',[(.0165,.745),(.0175,.75),(.0165,.80),(.010,.812)],ferro(),N=24); P=[(math.cos(u)*.0178,math.sin(u)*.0165,.36+.38*u/(TAU*9)) for u in lin(0,TAU*9,190)]+poi([(.0178,0,.745),(.022,-.02,.80),(.010,-.034,.86),(-.006,-.040,.92),(.004,-.052,.965)],6); c=tubo('miccia',P,.0052,corda(),N=9); b=tubo('brace',[(.0038,-.0515,.962),(.0045,-.0540,.972),(.0050,-.0560,.981)],.0058,rovente(),N=10); return unisci('Buttafuoco',[m,g,c,b]+f)
def cannocchiale():
    """cannocchiale di primo Settecento: il primo tubo foderato di cuoio, due che scorrono, le ghiere d'ottone. Lungo +Z, l'oculare nello zero"""
    o=mat('Ottone',(0xb9913f,0xc9a24e,0x8a6a2a),(1,1,1),60,.32,metal=1,bump=.15); c=mat('Cuoio rosso',(0x5c241c,0x6a2c22,0x3a1610),(1,1,1),90,.55,bump=.4); v=mat('Lente',(0x0e1620,0x14202c,0x0a1016),(1,1,1),20,.04,bump=0,spec=.9)
    return unisci('Cannocchiale',[tornio('t1',[(.004,.010),(.0125,.008),(.0145,0),(.0160,.004),(.0160,.016),(.0128,.020),(.0128,.165)],o,N=36),tornio('t2',[(.0128,.160),(.0168,.160),(.0168,.172),(.0152,.176),(.0152,.320)],o,N=36),tornio('g2',[(.0152,.315),(.0212,.315),(.0212,.332),(.0195,.334)],o,N=40),tornio('t3',[(.0195,.332),(.0200,.336),(.0215,.60),(.0212,.604)],c,N=40),tornio('g3',[(.0212,.602),(.0238,.602),(.0245,.612),(.0245,.638),(.0225,.642),(.0205,.640),(.0205,.632)],o,N=40),tornio('l',[(.0205,.632),(.012,.6335),(.001,.634)],v,N=30),tornio('o',[(.0045,.011),(.001,.0112)],v,N=16)])
def pedana():
    "l'asse su cui il carrettiere poggia i piedi, di traverso sulle stanghe del carretto. Lo zero è sopra, al centro"
    return unisci('Pedana',[pezzo('p',(.94,.150,.028),asse(),.005,(0,y,-.014),seme=k,tagli=5) for y,k in ((.072,3),(-.082,5))])
def redini(P,nm): "una redine di cuoio lungo i punti P, piatta"; return tubo(nm,P,lambda t:.0100,mat('Cuoio redini',(0x4a2c18,0x5a3820,0x2e1a0e),(1,1,1),90,.55,bump=.3),N=8,flat=lambda t:.24)
