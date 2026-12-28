import bpy,os,json
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('ual2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb'))
rig=next(o for o in bpy.data.objects if o.type=='ARMATURE'); sc=bpy.context.scene
print('RIG',rig.matrix_world.to_euler(),rig.scale[:],[t.name for t in rig.animation_data.nla_tracks][:3])
for t in rig.animation_data.nla_tracks: t.mute=True
act=bpy.data.actions['Walk_Carry_Loop']; rig.animation_data.action=act
if act.slots: rig.animation_data.action_slot=act.slots[0]
mw=rig.matrix_world
out={'rest':{b.name:[list(r) for r in (mw@b.matrix_local)] for b in rig.data.bones},'frames':[]}
for f in range(0,49):
    sc.frame_set(f); out['frames'].append({p.name:[list(r) for r in (mw@p.matrix)] for p in rig.pose.bones})
json.dump(out,open('work/walk.json','w'))
for f in range(0,49,4):
    F=out['frames'][f]; g=lambda n:[round(F[n][i][3],2) for i in range(3)]
    print(f,'pelvis',g('pelvis'),'footL',g('foot_l'),'footR',g('foot_r'),'handR',g('hand_r'),'head',g('Head'))
print({n:[round(out['rest'][n][i][3],2) for i in range(3)] for n in ('pelvis','thigh_l','calf_l','foot_l','ball_l','Head','hand_l')})
