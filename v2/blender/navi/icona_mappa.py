"""L'icona con la mappa del tesoro: il serpente la strappa e ne esce accanto alla nave, la rotta porta alla X e alle monete.
python mappa_dipinta.py cartella          (prima: dipinge la mappa, senza Blender)
blender -b --python icona_mappa.py -- cartella mappa buca nome=fin strati video respiro=1.92 w=1966 campioni=128 giro=-32 acqua=.38 onda=.13 chiaro=.5 largo=18.5 china=34 lato=150 dipinta=88 su=.60 x=3.4 mostro=6.6,3.6,-.55,-30,.88 margine=.45 unisci=1.6 alto_=2.9 lembo=2.2 monete=5.2,8.6,3;6.2,9.0,1;4.9,9.6,1
Accetta anche le opzioni di icona.py, da cui prende nave, mare, sole e camera. Senza `video` lavora sul processore.
`mostro` = a destra, dietro, su, giro, scala; `lato` = metri di mappa, `dipinta` = metri coperti dal disegno (oltre continua a specchio).
Con respiro=1.92 l'icona quadrata sono i 1024 punti centrali; il quadro intero sono i due strati di Android."""
import sys, os
if 'giorno' not in sys.argv: sys.argv.append('giorno')
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); __file__=os.path.join(R,'navi','icona.py'); IDEA='mappa'
T=open(__file__,encoding='utf8').read(); exec(compile(T[:T.index('\ndef scatta(')],__file__,'exec'))
sys.path[:0]=[R+'/mostri']; from mathutils import Matrix; from forme import *; import mostri
def posa_(c,mat,nome,x,y,z,giro=0,sc_=1.,becco=0,rol=0):
    pr=set(bpy.data.objects); in_blender(c,mat,nome); M=Matrix.Translation(C(x,y,z))@Matrix.Rotation(math.radians(giro),4,'Z')@Matrix.Rotation(math.radians(becco),4,'X')@Matrix.Rotation(math.radians(rol),4,'Y')@Matrix.Scale(sc_,4); n_=[o for o in bpy.data.objects if o not in pr]
    for o in n_: o.matrix_world=M@o.matrix_world
    return n_
if IDEA=='mappa':
    def carta_uv(q):  # il disegno copre `dipinta` metri al centro; oltre continua a specchio, così l'orlo della mappa resta fuori dal quadro
        k_=G('lato',13.)/G('dipinta',G('lato',13.)); mp=q.n('Mapping'); q.l(q.n('TexCoord').outputs['UV'],mp.inputs[0]); mp.inputs['Scale'].default_value=(k_,k_,1); mp.inputs['Location'].default_value=((1-k_)/2,(1-k_)/2,0); return mp.outputs[0]
    mare.hide_render='buca' not in sys.argv; fp=os.path.join(cart,'mappa_tela.png')
    lm=G('lato',13.); N_=160; u=np.linspace(-1,1,N_); U,V_2=np.meshgrid(u,u); br=np.random.RandomState(2); bordo=lambda t,s_:1+.012*np.sin(t*9+s_)+.010*np.sin(t*23+s_*2); X_=U*bordo(V_2,1.)*lm/2; Z_=V_2*bordo(U,3.)*lm/2; H=.9*np.maximum(0,(U+V_2-1.25))**1.6*3+.9*np.maximum(0,(-U-V_2-1.35))**1.6*3+.8*np.maximum(0,(U-V_2-1.3))**1.6*3+.10*np.sin(X_*.8)*np.sin(Z_*.7+1); H=H if 'buca' not in sys.argv else .05*np.sin(X_*.8)*np.sin(Z_*.7+1); PP=np.stack([X_,-Z_,H],-1).reshape(-1,3); F_=[(j*N_+k_,j*N_+k_+1,(j+1)*N_+k_+1,(j+1)*N_+k_) for j in range(N_-1) for k_ in range(N_-1)]
    me_=bpy.data.meshes.new('Carta'); me_.from_pydata(PP.tolist(),[],F_); uv=me_.uv_layers.new(); co=np.zeros(len(me_.loops)*2); vi=np.zeros(len(me_.loops),int); me_.loops.foreach_get('vertex_index',vi); uv.data.foreach_set('uv',np.stack([(U.ravel()[vi]+1)/2,1-(V_2.ravel()[vi]+1)/2],1).ravel()); [setattr(f_,'use_smooth',True) for f_ in me_.polygons]; carta=bpy.data.objects.new('Carta',me_); sc.collection.objects.link(carta); carta.modifiers.new('s','SOLIDIFY').thickness=.05; carta.rotation_euler[2]=math.radians(G('gira',0)); carta.location=C(0,G('piano',.55),0)
    q=Nodi('Carta'); t_=q.n('TexImage',image=bpy.data.images.load(fp),extension='MIRROR'); q.l(carta_uv(q),t_.inputs[0]); q.set(Base_Color=t_.outputs[0],Roughness=.75); me_.materials.append(q.m)
    bpy.ops.mesh.primitive_plane_add(size=300); ta=bpy.context.object; ta.hide_render='buca' in sys.argv; ta.location=C(0,G('piano',.55)-.25,0); q=Nodi('Tavolo'); q.set(Base_Color=(*[float(v) for v in kw.get('fondo','.0,.16,.24').split(',')],1),Roughness=.55); ta.data.materials.append(q.m)
    # monete d'oro
    g=Cantiere(); r=np.random.RandomState(7)
    for x_,z_,h_ in [tuple(float(v) for v in e.split(',')) for e in kw.get('monete','3.9,3.6,3;4.9,2.7,2;3.0,4.6,1;4.7,4.4,1').split(';')]:
        for k_ in range(int(h_)): o_=V(x_+r.uniform(-.1,.1),G('piano',.55)+.10+k_*.2,z_+r.uniform(-.1,.1)); g.tornio(o_,(0,1,0),[(.66,0),(.70,.05),(.70,.12),(.66,.17)],rgb(0xf2b632),ORO if 'ORO' in globals() else 6,40)
    in_blender(g,materie.tutte(False,tuple(INK),0),'Monete')
if IDEA=='mappa' and 'mostro' in kw:
    de,di,up,gi,sk=(float(v) for v in kw['mostro'].split(',')); ri=Vc((math.cos(yaw),0,-math.sin(yaw))); m=mostri.Serpente(True); m.apre=.30; m.posa(0.)
    posa_(m,materie.natura(False),'Mostro',ri.x*de-math.sin(yaw)*di,G('piano',.55)+up,ri.z*de-math.cos(yaw)*di,gi+math.degrees(yaw),sk)
if IDEA=='mappa' and 'buca' in sys.argv:
    # la mappa si strappa dove passa il serpente: sotto c'è il mare, i lembi si arricciano in su
    pi_=G('piano',.55); X=np.concatenate([np.array([o.matrix_world@v.co for v in o.data.vertices]) for o in bpy.data.objects if o.name.startswith('Mostro') and o.type=='MESH' and len(o.data.vertices)]); taglio_=X[np.abs(X[:,2]-pi_)<.22][:,:2]; ce=np.unique(np.round(taglio_/.35).astype(int),axis=0)*.35; gr=[]; resto=list(range(len(ce)))
    while resto:
        coda=[resto.pop()]; g_=[]
        while coda:
            i_=coda.pop(); g_.append(i_); vi_=[j for j in resto if np.hypot(*(ce[j]-ce[i_]))<G('unisci',2.6)]; [resto.remove(j) for j in vi_]; coda+=vi_
        if len(g_)>5: gr.append(ce[g_])
    print('buchi',[(q.mean(0).round(1).tolist(),len(q)) for q in gr]); LT=lm; tela=bpy.data.images['mappa_tela.png']; NM=5000; masc=np.ones((NM,NM),np.float32); ax=((np.arange(NM)+.5)/NM-.5)*LT; MX,MY=np.meshgrid(ax,ax); r_=np.random.RandomState(11); gg=-math.radians(G('gira',0)); mc_,ms_=math.cos(gg),math.sin(gg); lembi=[]
    for q in gr:
        ct=(q.max(0)+q.min(0))/2; te=np.linspace(0,2*math.pi,721)[:-1]; di_=np.stack([np.cos(te),np.sin(te)],1); R1=np.array([max(.5,((q-ct)@e).max()) for e in di_])+G('margine',.75); li_=int(G('liscio',30)); R1=np.convolve(np.r_[R1[-li_:],R1,R1[:li_]],np.ones(2*li_+1)/(2*li_+1),'valid'); R1*=1+.05*np.sin(te*5+r_.rand()*6)+.035*np.sin(te*11+r_.rand()*6)
        dritti='dritti' in a  # i lembi si arricciano a squadra col bordo (e non verso il centro) e sono spaziati lungo il bordo: dove la buca è storta non si sfrangiano
        if dritti: eb=ct+di_*R1[:,None]; tg=np.roll(eb,-1,0)-np.roll(eb,1,0); nn=np.stack([tg[:,1],-tg[:,0]],1); nn=np.stack([np.convolve(np.r_[nn[-12:,j],nn[:,j],nn[:12,j]],np.ones(25)/25,'valid') for j in (0,1)],1); nn/=np.linalg.norm(nn,axis=1)[:,None]; arco=np.r_[0,np.cumsum(np.linalg.norm(np.diff(eb,axis=0),axis=1))]; giro_=arco[-1]+np.linalg.norm(eb[0]-eb[-1])
        nl_=int(max(6,round(2*math.pi*R1.mean()/G('lembo',1.9)))); ta_=np.sort((np.arange(nl_)+r_.uniform(-.40,.40,nl_))/nl_*2*math.pi); dq=np.min(np.abs((te[:,None]-ta_[None]+math.pi)%(2*math.pi)-math.pi),1); i_=np.searchsorted(ta_,te)%nl_; lu_=.55+.75*r_.rand(nl_); W_=dq*R1; LL=np.minimum(W_*1.9,lu_[i_]*G('alto_',1.25))*(1+.10*np.sin(te*83)+.07*np.sin(te*151))+.03
        if dritti: nl_=int(max(6,round(giro_/G('lembo',1.9)))); tb=np.sort((np.arange(nl_)+r_.uniform(-.30,.30,nl_))/nl_*giro_); ta_=np.interp(tb,arco,te); W_=np.min(np.abs((arco[:,None]-tb[None]+giro_/2)%giro_-giro_/2),1); i_=np.searchsorted(tb,arco)%nl_; lu_=.65+.55*r_.rand(nl_); LL=np.minimum(W_*1.7,lu_[i_]*G('alto_',1.25))*(1+.05*np.sin(arco*5)+.03*np.sin(arco*11.3))+.03
        R1=R1+.22*np.exp(-(W_/.10)**2)
        x_,y_=MX*mc_+MY*ms_*-1 if 0 else MX,MY; dx,dy=x_-ct[0],y_-ct[1]; an=np.arctan2(dy,dx)%(2*math.pi); masc[np.hypot(dx,dy)<np.interp(an,np.r_[te,2*math.pi],np.r_[R1,R1[0]])]=0
        ns=16; ss=np.linspace(0,1,ns); Rk=.42+.16*np.interp(te,ta_,r_.rand(nl_)); fi=LL[:,None]*ss[None]/Rk[:,None]; rad=R1[:,None]-Rk[:,None]*np.sin(fi); al=Rk[:,None]*(1-np.cos(fi)); P_=np.stack([ct[0]+di_[:,0,None]*rad,ct[1]+di_[:,1,None]*rad,pi_+al+.01],-1); uv_=np.stack([(ct[0]+di_[:,0,None]*(R1[:,None]-LL[:,None]*ss[None]))/LT+.5,(ct[1]+di_[:,1,None]*(R1[:,None]-LL[:,None]*ss[None]))/LT+.5],-1); n_=len(te)
        if dritti: eb=ct+di_*R1[:,None]; P_[...,0]=eb[:,0,None]-nn[:,0,None]*Rk[:,None]*np.sin(fi); P_[...,1]=eb[:,1,None]-nn[:,1,None]*Rk[:,None]*np.sin(fi); uv_=np.stack([(eb[:,j,None]-nn[:,j,None]*LL[:,None]*ss[None])/LT+.5 for j in (0,1)],-1)
        F2=[(i*ns+j,i*ns+j+1,((i+1)%n_)*ns+j+1,((i+1)%n_)*ns+j) for i in range(n_) for j in range(ns-1)]
        me2=bpy.data.meshes.new('Lembi'); me2.from_pydata(P_.reshape(-1,3).tolist(),[],F2); u2=me2.uv_layers.new(); v2=np.zeros(len(me2.loops),int); me2.loops.foreach_get('vertex_index',v2); u2.data.foreach_set('uv',uv_.reshape(-1,2)[v2].ravel()); [setattr(f_,'use_smooth',True) for f_ in me2.polygons]; bo=me2.attributes.new('orlo','FLOAT','POINT'); bo.data.foreach_set('value',np.maximum(np.broadcast_to(ss,(n_,ns)),0).ravel()); o2=bpy.data.objects.new('Lembi',me2); sc.collection.objects.link(o2); lembi.append(o2)
    q=Nodi('Lembo'); t_=q.n('TexImage',image=tela,extension='MIRROR'); q.l(carta_uv(q),t_.inputs[0]); ge=q.n('NewGeometry'); at=q.n('Attribute',attribute_name='orlo'); ru=q.rumore(q.posto(),9,5,.6); chi=q.mescola(.5,(.80,.62,.36),q.rampa(ru,(.3,.75),(.7,1.1)),'MULTIPLY'); c_=q.mescola(ge.outputs['Backfacing'],t_.outputs[0],chi); c_=q.mescola(q.rampa(at.outputs['Fac'],(.86,0.),(.97,1.)),c_,(.95,.86,.66)); q.set(Base_Color=c_,Roughness=.8); [o.data.materials.append(q.m) for o in lembi]
    im_=bpy.data.images.new('Maschera',NM,NM,float_buffer=False); im_.colorspace_settings.name='Non-Color'; px=np.ones((NM,NM,4),np.float32); px[...,:3]=masc[...,None]; im_.pixels.foreach_set(px.ravel()); im_.update(); m_=carta.data.materials[0].node_tree; bs=next(e for e in m_.nodes if e.type=='BSDF_PRINCIPLED'); ti=m_.nodes.new('ShaderNodeTexImage'); ti.image=im_; tc=m_.nodes.new('ShaderNodeTexCoord'); m_.links.new(tc.outputs['UV'],ti.inputs[0]); m_.links.new(ti.outputs[0],bs.inputs['Alpha']); carta.modifiers.clear()
def scatta(nome): sc.render.filepath=os.path.join(cart,nome+'.png'); bpy.ops.render.render(write_still=True); print('scatto',nome,flush=True)
nome=kw.get('nome',IDEA)
if 'livelli' not in a: scatta(nome)
else:
    # per la schermata di caricamento: fondo vuoto, lo stesso con una sola ombra, e le figure da sole; livelli_caricamento.py li unisce
    drago=[o for o in bpy.data.objects if o.name.startswith('Mostro')]; maglie=[o for o in bpy.data.objects if o.type=='MESH']
    def passo(n_,ombre=(),vedi=None,copre=(),sfondo=True,via=()):  # ombre = figure che si vedono solo come ombra; vedi = le sole figure da ritrarre; copre = ciò che le nasconde
        for o in maglie:
            if o is luna or o is ta: continue
            viva=o in drago or o in della_nave; o.hide_render=(sfondo and viva and o not in ombre) or o in via
            o.visible_camera=(not viva) if sfondo else (o in vedi or o in copre); o.is_holdout=(not sfondo) and o in copre
        sc.render.film_transparent=not sfondo; sc.render.image_settings.color_mode='RGB' if sfondo else 'RGBA'; scatta(nome+'_'+n_)
    terra=[o for o in maglie if o not in drago and o not in della_nave and o is not luna and o is not ta]; carte=[carta]+lembi
    passo('vuoto'); passo('ombra_nave',della_nave); passo('ombra_drago',drago)
    passo('nave',vedi=della_nave,copre=terra,sfondo=False); passo('drago',vedi=drago,copre=terra,sfondo=False); passo('drago_solo',vedi=drago,sfondo=False,via=terra); passo('carta',vedi=lembi,copre=drago+della_nave+[carta],sfondo=False)  # il drago solo è senza carta né mare: il collo nascosto resta in luce
if 'strati' in a or 'strati' in sys.argv:
    # per Android: lo sfondo (mappa, buca, monete, ombre) e davanti nave e serpente, trasparenti; dove la mappa o il mare li coprono restano coperti
    vivi=della_nave+[o for o in bpy.data.objects if o.name.startswith('Mostro')]
    for o in vivi: o.visible_camera=False
    scatta(nome+'_sfondo')
    for o in vivi: o.visible_camera=True
    for o in bpy.data.objects:
        if o.type=='MESH' and o not in vivi: o.is_holdout=True
    sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'; luna.visible_camera=False; scatta(nome+'_davanti')
