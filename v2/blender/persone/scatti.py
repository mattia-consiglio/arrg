"""scatti delle ossa: un osso che per qualche fotogramma gira di colpo su sé stesso strozza stoffa e pelle. Con --scrivi raddrizza quelli di mezzo giro
uso: blender --python tools/scatti.py -- [--scrivi] nome …"""
import bpy,sys,os,math
from mathutils import Matrix
A=sys.argv[sys.argv.index('--')+1:]; SCRIVI='--scrivi' in A
for n in [a for a in A if a!='--scrivi']:
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'work/p/{n}/fin/{n}.blend')); sc=bpy.context.scene; rig=next(o for o in bpy.data.objects if o.type=='ARMATURE'); P=rig.pose.bones; F=range(sc.frame_start,sc.frame_end+1); M={}
    for f in F:
        sc.frame_set(f); M[f]={b.name:b.matrix.copy() for b in P}
    loc=lambda f,b:((M[f][b.parent.name].inverted()@M[f][b.name]).to_quaternion() if b.parent else M[f][b.name].to_quaternion())
    trovati={}
    for b in P:
        q=[loc(f,b) for f in F]; d=[]
        for i in range(len(q)):
            r=q[i-1].inverted()@q[i]; d.append(math.degrees(2*math.acos(min(1,abs(r.w)))))
        if max(d)>55: trovati[b.name]=[(F[i],round(x)) for i,x in enumerate(d) if x>55]
    print('SC',n,trovati or 'nessuno',flush=True)
    if not SCRIVI: continue
    for s in 'lr':
        c='calf_'+s; g='foot_'+s; b=P[c]; ang=lambda m,f:(M[f]['thigh_'+s].inverted()@m).to_quaternion().angle; base=min(F,key=lambda f:ang(M[f][c],f)); r0=(M[base]['thigh_'+s].inverted()@M[base][c]).to_quaternion()
        for f in F:
            m=M[f][c]; alt=m@Matrix.Rotation(math.pi,4,'Y'); t=lambda x:(r0.inverted()@(M[f]['thigh_'+s].inverted()@x).to_quaternion()).angle; t2=lambda x:min(t(x),2*math.pi-t(x))
            if t2(alt)<t2(m)-.3:
                sc.frame_set(f); b.matrix=alt; bpy.context.view_layer.update(); k='rotation_quaternion' if b.rotation_mode=='QUATERNION' else 'rotation_euler'; b.keyframe_insert(k,frame=f); P[g].matrix=M[f][g]; bpy.context.view_layer.update(); P[g].keyframe_insert('rotation_quaternion' if P[g].rotation_mode=='QUATERNION' else 'rotation_euler',frame=f); print('SC raddrizzato',n,c,f,round(math.degrees(t2(m))),'->',round(math.degrees(t2(alt))),flush=True)
    bpy.ops.wm.save_mainfile()
