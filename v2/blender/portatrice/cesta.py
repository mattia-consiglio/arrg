import bpy,math
from mathutils import Vector
R,H,TUBE=.262,.15,.0125
PROF=[(.0,0),(.05,0),(.1,.001),(.135,.006),(.17,.024),(.2,.05),(.226,.085),(.246,.12),(.257,.146)]
def prof(t):
    # Catmull-Rom sulla lunghezza
    n=len(PROF)-1; x=min(max(t,0),1)*n; i=min(int(x),n-1); f=x-i
    p=[Vector(PROF[max(0,min(n,i+k))]) for k in (-1,0,1,2)]
    return .5*((2*p[1])+(-p[0]+p[2])*f+(2*p[0]-5*p[1]+4*p[2]-p[3])*f*f+(-p[0]+3*p[1]-3*p[2]+p[3])*f**3)
def nor(t):
    d=prof(min(1,t+.01))-prof(max(0,t-.01)); d.normalize(); return Vector((d.y,-d.x))
def curve(name,polys,mat=None,res=3):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=1; c.bevel_resolution=res; c.use_fill_caps=True
    for pts,cyc,rad in polys:
        s=c.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=cyc
        for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=rad(i/len(pts)) if callable(rad) else rad
    o=bpy.data.objects.new(name,c); bpy.context.scene.collection.objects.link(o)
    if mat: c.materials.append(mat)
    return o
def build(mat=None):
    import random; rnd=random.Random(4)
    tau=math.tau; N=37; polys=[]
    # montanti
    for k in range(N):
        a=k/N*tau; pts=[]
        for i in range(60):
            t=.09+.91*i/59; r,z=prof(t); pts.append((math.cos(a)*r,math.sin(a)*r,z))
        polys.append((pts,False,.0031))
    # giri intrecciati: lunghezza lungo il profilo
    L=[0]; M=800
    for i in range(M): L.append(L[-1]+(prof((i+1)/M)-prof(i/M)).length)
    def at(l):
        import bisect; return min(M,bisect.bisect(L,l))/M
    l=.028; j=0
    while l<L[-1]-.004:
        t=at(l); base,n=prof(t),nor(t); rr=.0037 if l>.06 else .003; S=N*8; pts=[]
        m=max(1,1 if base.x>.075 else 2); w=.0044
        for i in range(S):
            a=i/S*tau; o=math.cos(a*N/2*1.0+(j%2)*math.pi) if N%2==0 else math.cos(math.pi*(i/8)+(j%2)*math.pi)
            if N%2 and i>S-9: o*=(S-1-i)/8 # la ripresa del giro
            p=base+n*o*w*(1.12 if base.x>.05 else .8); y=rnd.uniform(-.0002,.0002)
            pts.append((math.cos(a)*p.x,math.sin(a)*p.x,p.y+y))
        polys.append((pts,True,rr*rnd.uniform(.93,1.05))); l+=rr*1.93; j+=1
    # centro a spirale
    pts=[]
    for i in range(260): a=i/40*tau; r=.002+i/260*.027; pts.append((math.cos(a)*r,math.sin(a)*r,.0005))
    polys.append((pts,False,.0024))
    # orlo a treccia
    for k in range(4):
        pts=[]; S=900
        for i in range(S):
            a=i/S*tau; q=a*26+k*tau/4; pts.append((math.cos(a)*(R+math.cos(q)*.0066),math.sin(a)*(R+math.cos(q)*.0066),H+math.sin(q)*.0066))
        polys.append((pts,True,.0056))
    o=curve('Cesta',polys,mat); bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH')
    o=bpy.context.object
    for p in o.data.polygons: p.use_smooth=True
    return o
