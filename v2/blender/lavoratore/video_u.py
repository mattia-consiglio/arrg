# giro attorno alla portatrice mentre cammina: video.py -- primo ultimo
import bpy,sys,os,math
a=sys.argv; i=a.index('--'); A,B=int(a[i+1]),int(a[i+2]); sys.argv=a[:i+1]+['work/uomo/fin/lavoratore.blend','tools/vuoto.txt','40','720','1080']
exec(open('tools/luce.py',encoding='utf8').read())
F0=sc.frame_start; v=sc['velocita']; TOT=144; os.makedirs('out/filmu',exist_ok=True)
for k in range(A,B):
    sc.frame_set(F0+k%36); g.location=(0,v*k/30,0); q=k/TOT; an=math.radians(-90+38+ 175*(q*q*(3-2*q))); z=2.0; d=V((math.cos(an),math.sin(an),.12)).normalized(); c=V((0,0,.86)); cam.location=c+d*(z*70/36); cam.data.dof.focus_distance=z*70/36-.12; cam.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    sc.render.filepath=os.path.abspath(f'out/filmu/{k:04d}.png'); bpy.ops.render.render(write_still=True)
print('fatto',A,B)
