# scena, luci, inquadrature Cycles. uso: luce.py -- file.blend viste.txt campioni [larghezza altezza]
import bpy,os,sys,math,time
from mathutils import Vector as V
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a[0])); sc=bpy.context.scene
p=bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX','CUDA'):
    try: p.compute_device_type=t; p.get_devices(); 
    except Exception as e: continue
    g=[d for d in p.devices if d.type==t]
    if g: 
        for d in p.devices: d.use=d.type==t
        break
sc.render.engine='CYCLES'; sc.cycles.device='GPU'; sc.cycles.samples=int(a[2]); sc.cycles.use_denoising=True; sc.render.use_persistent_data=True; print('scheda',t,[d.name for d in p.devices if d.use])
W,H=(int(a[3]),int(a[4])) if len(a)>4 else (700,900); sc.render.resolution_x,sc.render.resolution_y=W,H; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
w=sc.world or bpy.data.worlds.new('Cielo'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.42,.55,.75,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
def lamp(n,ty,loc,to,en,col,size):
    l=bpy.data.lights.new(n,ty); l.energy=en; l.color=col; o=bpy.data.objects.new(n,l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(V(to)-V(loc)).to_track_quat('-Z','Y').to_euler()
    if ty=='SUN': l.angle=size
    else: l.size=size
lamp('Sole','SUN',(-2.2,-3,3.6),(0,0,1),3.6,(1,.9,.76),.02); lamp('Riflesso','AREA',(2.6,-2.2,1.2),(0,0,1.2),45,(1,.86,.7),2.2); lamp('Contro','AREA',(1.5,2.6,2.4),(0,0,1.3),60,(.75,.86,1),1.4)
# terra sabbiosa e sfondo
TERRA=sc.get('terra',-.0137); me=bpy.data.meshes.new('Terra'); me.from_pydata([(-30,-30,TERRA),(30,-30,TERRA),(30,30,TERRA),(-30,30,TERRA)],[],[(0,1,2,3)]); g=bpy.data.objects.new('Terra',me); sc.collection.objects.link(g)
m=bpy.data.materials.new('Sabbia'); m.use_nodes=True; n,l=m.node_tree.nodes,m.node_tree.links; b=n['Principled BSDF']; b.inputs['Roughness'].default_value=.95; tc=n.new('ShaderNodeTexCoord'); n1=n.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=9; n1.inputs['Detail'].default_value=12; l.new(tc.outputs['Object'],n1.inputs['Vector'])
r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(.30,.215,.13,1); r.color_ramp.elements[1].color=(.52,.40,.27,1); l.new(n1.outputs[0],r.inputs[0]); l.new(r.outputs[0],b.inputs['Base Color']); bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.012; l.new(n1.outputs[0],bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal']); me.materials.append(m)
cam=bpy.data.objects.new('Camera',bpy.data.cameras.new('Camera')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.lens=70; cam.data.sensor_fit='VERTICAL'; cam.data.sensor_height=36; cam.data.dof.use_dof=True; cam.data.dof.aperture_fstop=2.8
s=sc.get('inizio',1); L={}; exec(open(a[1]).read())
for nme,(f,c,d,z) in L.items():
    t0=time.time(); sc.frame_set(f); d=V(d).normalized(); cam.location=V(c)+d*(z*70/36); cam.data.dof.focus_distance=z*70/36-.12; cam.rotation_euler=d.to_track_quat('Z','Y').to_euler(); sc.render.filepath=os.path.abspath('out/'+nme+'.png'); bpy.ops.render.render(write_still=True); print(nme,round(time.time()-t0,1),'s',flush=True)
