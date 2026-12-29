# il bambino in alta definizione: ogni pezzo diventa una forma per fotogramma, già ridotta. Sotto i vestiti non c'è corpo.
import bpy,os,sys,numpy as np
sys.path.insert(0,os.path.abspath('tools')); from bimbo import Bimbo; from gente import chi; NOME=os.environ['GENTE']
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('work/uomo/fin/lavoratore.blend')); sc=bpy.context.scene; O=bpy.data.objects; rig=O['Scheletro']; CY=int(sc['giro']); F0=sc.frame_end-CY
body=O['Corpo']; B=Bimbo(rig,body,O['Occhio.L']['cx'],sc.get('terra',0.)); mu=[(m,m.show_viewport) for m in body.modifiers]
def punti(o):
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=e.to_mesh(); a=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',a); a=a.reshape(-1,3); M=np.array(o.matrix_world); e.to_mesh_clear(); return a@M[:3,:3].T+M[:3,3]
sc.frame_set(F0)
for m,_ in mu: m.show_viewport=m.type=='ARMATURE'
B._pose(punti(body))
for m,v in mu: m.show_viewport=v or m.type in('MASK','MULTIRES')
body.modifiers['Multires'].levels=2
src=[o for o in O if o.type in('MESH','CURVES','CURVE') and not o.hide_render and o.name not in('Terreno','Terra','Piano')]; print([ (o.name,o.type,len(o.data.vertices) if o.type=='MESH' else 0) for o in src])
src=[o for o in src if o.type=='MESH' and o.name not in('Barba','Coda','Nastro')] # un bambino non ha barba, e porta i capelli corti
for o in src:
    if o!=body:
        for m in o.modifiers: m.show_viewport=m.show_render
new={}; dg=bpy.context.evaluated_depsgraph_get()
for o in src:
    e=o.evaluated_get(dg); me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=dg); x=punti(o)
    if len(x)!=len(me.vertices): print('salto',o.name); continue
    n=bpy.data.objects.new('B_'+o.name,me); w=B.pesi(o.name,x); tieni=None
    if o==body: tieni=(w['Head']+w['neck_01']+w['lowerarm_l']+w['lowerarm_r']+w['hand_l']+w['hand_r']>.35)|((x[:,1]<rig.pose.bones['neck_01'].head.y-.0)&(x[:,2]>rig.pose.bones['spine_03'].head.z-.06)&(abs(x[:,0])<.10))
    new[o.name]=(n,w,[],tieni)
for k in range(CY):
    sc.frame_set(F0+k)
    for a,(n,w,L,_) in new.items(): L.append(B.cambia(a,punti(O[a]),w,k))
for a,(n,w,L,tieni) in new.items():
    sc.collection.objects.link(n); me=n.data; me.vertices.foreach_set('co',L[0].ravel()); n.shape_key_add(name='0')
    for k in range(1,CY): s=n.shape_key_add(name=str(k)); s.data.foreach_set('co',L[k].ravel())
    s=n.shape_key_add(name=str(CY)); s.data.foreach_set('co',L[0].ravel()); ks=me.shape_keys; ks.use_relative=False
    for q in ks.key_blocks: q.interpolation='KEY_LINEAR'
    z=[q.frame for q in ks.key_blocks]; ks.eval_time=z[0]; ks.keyframe_insert('eval_time',frame=1); ks.eval_time=z[-1]; ks.keyframe_insert('eval_time',frame=1+CY)
    for fc in ks.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        fc.extrapolation='LINEAR'; fc.modifiers.new('CYCLES')
        for q in fc.keyframe_points: q.interpolation='LINEAR'
    if tieni is not None:
        import bmesh; bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.flatnonzero(~tieni)],context='VERTS'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
for o in [q for q in O if q not in [v[0] for v in new.values()] and (q.type in('MESH','CURVES','ARMATURE'))]: bpy.data.objects.remove(o)
z=[max(v[2][0][:,2].max() for v in new.values()),min(v[2][k][:,2].min() for v in new.values() for k in range(CY))]; print('altezza',round(z[0],3),'terra',round(z[1],4))
sc.frame_start=1; sc.frame_end=CY+1; sc['velocita']*=.71; bpy.ops.outliner.orphans_purge(do_recursive=True); os.makedirs('work/uomo/bimbo',exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'work/uomo/bimbo/{NOME}.blend'),compress=True); print('salvato')
