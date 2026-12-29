# blender -b --python sheet.py -- out.png cols a.png b.png ...
import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; out,cols=a[0],int(a[1]); ims=[]
for f in a[2:]:
    i=bpy.data.images.load(f); w,h=i.size; p=np.empty(w*h*4,np.float32); i.pixels.foreach_get(p); ims.append(p.reshape(h,w,4)[::-1])
h=max(i.shape[0] for i in ims); w=max(i.shape[1] for i in ims); rows=-(-len(ims)//cols)
S=np.ones((rows*h,cols*w,4),np.float32)
for k,i in enumerate(ims): r,c=divmod(k,cols); S[r*h:r*h+i.shape[0],c*w:c*w+i.shape[1]]=i
o=bpy.data.images.new('s',cols*w,rows*h); o.pixels.foreach_set(S[::-1].ravel()); o.filepath_raw=out; o.file_format='PNG'; o.save()
