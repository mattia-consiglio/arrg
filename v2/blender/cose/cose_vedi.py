import bpy,sys,os,math; sys.path.insert(0,os.path.abspath('tools')); bpy.ops.wm.read_factory_settings(use_empty=True)
import cose; from mathutils import Vector as V,Matrix
sc=bpy.context.scene; q=sys.argv[sys.argv.index('--')+1:] or list(cose.TUTTI)+['carriola']; x=0; bb=[]
for i,n in enumerate(q):
    r=getattr(cose,n)(); o=r if not isinstance(r,tuple) else cose.unisci(n,[r[0],(r[1].data.transform(Matrix.Translation(r[2])),r[1])[1]])
    c=[V(v.co) for v in o.data.vertices]; lo=[min(p[k] for p in c) for k in range(3)]; hi=[max(p[k] for p in c) for k in range(3)]; print(n,'misure',[round(hi[k]-lo[k],3) for k in range(3)],'facce',len(o.data.polygons)); s=1/max(hi[k]-lo[k] for k in range(3)); m=[(lo[k]+hi[k])/2 for k in range(3)]
    o.matrix_world=Matrix.Translation(((i%6)*1.15,0,-(i//6)*1.15))@Matrix.Rotation(math.radians(50),4,'Z')@Matrix.Scale(s,4)@Matrix.Translation(-V(m))
R=(len(q)+5)//6; C=min(6,len(q)); cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=max(C,R)*1.15; d=V((0,-1,.35)).normalized(); cam.location=V(((C-1)*.575,0,-(R-1)*.575))+d*30; cam.rotation_euler=d.to_track_quat('Z','Y').to_euler()
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); sun.data.energy=3; sun.data.angle=.1; sun.rotation_euler=(.8,.3,.4); sc.collection.objects.link(sun); w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.65,.8,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
sc.render.engine='CYCLES'; sc.cycles.device='GPU'; sc.cycles.samples=48; sc.cycles.use_denoising=True; sc.view_settings.view_transform='AgX'; sc.render.resolution_x=C*330; sc.render.resolution_y=R*330; sc.render.filepath=os.path.abspath('out/cose.png'); bpy.ops.render.render(write_still=True)
