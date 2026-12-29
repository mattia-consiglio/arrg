# quanto distano i pezzi leggeri da quelli veri nella posa di cottura: dist8.py -- nome
import sys,os
i=sys.argv.index('--'); nome=sys.argv[i+1]; os.environ['GENTE']=nome; os.environ['SOLO_FORMA']='1'; sys.argv=sys.argv[:i+1]; sys.path.insert(0,os.path.abspath('tools'))
t=open('tools/u8_leggera.py',encoding='utf8').read().replace('work/uomo/fin/lavoratore',f'work/p/{nome}/fin/{nome}').replace('work/uomo',f'work/p/{nome}')
a="    np.savez(f'work/p/%s/forma.npz',**{x[0].name:np.stack(x[1]) for x in LOW}); sys.exit()"%nome
a=a.replace("f'work","'work"); assert t.count(a)==1
D='''
    for nome_f,fr in (('posa 0',F0),):
        sc.frame_set(fr)
        for o,L,hi in LOW:
            n=o.name[2:]
            if n not in('Camicia','Grembiule','Gilet','Corpo','Risvolto_r','Risvolto_l') : continue
            P=[];T=[];b=0
            for h in hi:
                for m in h.modifiers:
                    if m.type=='SOLIDIFY': m.show_viewport=True
                x,tt,_=ev(h); P+=x.tolist(); T+=(tt+b).tolist(); b+=len(x)
            bv=BVHTree.FromPolygons(P,T); o.data.calc_loop_triangles(); d=[]
            for q in o.data.loop_triangles:
                c=q.center; N=q.normal; h1=bv.ray_cast(c+N*.014,-N,.036); near=bv.find_nearest(c); s=(near[0]-c).dot(N); d.append((s*1000,(near[0]-c).length*1000,h1[0] is None,q.area,tuple(round(v,2) for v in c)))
            ar=sum(x[3] for x in d); ms=sum(x[3] for x in d if x[2]); d.sort(key=lambda x:-x[1])
            print('DIST',n,'area senza colpo %.1f%%'%(100*ms/ar),'distanza max',[(round(x[0]),round(x[1]),x[2],x[4]) for x in d[:6]])
    sys.exit()'''
t=t.replace(a,D)
exec(compile(t,'u8d','exec'),{'__name__':'__main__'})
