import bpy,sys,os,math; from mathutils import Vector as V
n=sys.argv[sys.argv.index('--')+1]; src=open('tools/p_vedi.py',encoding='utf8').read(); src=src[:src.index('for c in range(4):')].replace("work/p/{n}/fin/{n}.blend","work/p/{n}/bimbo/{n}.blend").replace("b=bpy.data.objects['Corpo']","b=bpy.data.objects['B_Corpo']"); exec(src)
Cy=sc.frame_end-1; F=1
for c in range(4):
    f=F+round(Cy*c/4)
    for r,d in enumerate(((-.7,-1,.42),(1,-.1,.15))): scatta(d,(0,-.1,.62),3.7,f,f'{n}_{r}{c}')
    e=bpy.data.objects['B_Occhio.L'].evaluated_get(bpy.context.evaluated_depsgraph_get()); h=e.matrix_world@(sum((v.co for v in e.data.vertices),V())/len(e.data.vertices)); h.x=0
    for r,(d,D) in enumerate((((-.1,-1,.05) if c==0 else (-.7,-1,.12) if c==1 else (1,-.05,.05) if c==2 else (.8,.8,.2),.95),((-.7,-1,.25) if c<2 else (.9,.6,.3),2.0))): scatta(d,h+V((0,.06,-.02 if r==0 else -.25)),D,f,f'{n}_d{r}{c}')
