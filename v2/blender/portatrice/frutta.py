# misure vere dei frutti nella cesta e quanto spuntano dall'orlo
import bpy,sys,os,numpy as np
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(sys.argv[sys.argv.index('--')+1])); sc=bpy.context.scene; sc.frame_set(sc.get('inizio',1)); bk=bpy.data.objects['Cesta']; Z=np.array(bk.matrix_world.inverted())
W=lambda o:np.array([o.matrix_world@v.co for v in o.data.vertices])@Z[:3,:3].T+Z[:3,3]
b=W(bk); H=b[:,2].max(); print('cesta: larga cm',round(np.ptp(b[:,0])*100,1),'alta',round(np.ptp(b[:,2])*100,1))
for o in sorted(bpy.data.objects,key=lambda o:o.name):
    n=o.name.split('.')[0]
    if n in('Arancia','Mango','Banana','Ananas','Ciuffo','Lime','Papaia','Cocco'):
        L=np.array([v.co for v in o.data.vertices])*np.array(o.matrix_world.to_scale()); w=W(o); print(o.name,'cm',(np.ptp(L,axis=0)*100).round(1).tolist(),'cima sopra l orlo cm',round((w[:,2].max()-H)*100,1))
