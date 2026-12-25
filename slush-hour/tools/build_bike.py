"""Original e-bike, "HOOF Nag 3000". usage: python3 build_bike.py out.glb
Game axes: forward = +Z, up = +Y (Blender -Y, +Z). Origin = rear tyre contact patch."""
import bpy, math, sys
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
P = lambda s, z, x=0: Vector((x, -s, z))
WB, R = 1.26, .33
def mat(n, c, r, m=0, e=None):
    k = bpy.data.materials.new(n); k.use_nodes = True; b = k.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c,1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    if e: b.inputs['Emission Color'].default_value = (*e,1); b.inputs['Emission Strength'].default_value = 1
    return k
M = dict(paint=mat('paint',(.85,.16,.02),.32,.25), frame=mat('frame',(.03,.03,.034),.45,.6), metal=mat('metal',(.62,.63,.66),.28,1),
  dark=mat('dark',(.045,.047,.05),.6,.2), rubber=mat('rubber',(.022,.022,.024),.88), seat=mat('seat',(.03,.03,.032),.75),
  head=mat('headlight',(1,1,1),.2,0,(1,.96,.85)), tail=mat('taillight',(.5,.01,.01),.3,0,(1,.03,.02)), gold=mat('gold',(.75,.5,.15),.3,1), label=mat('label',(.9,.9,.88),.6))
parts = {}
def add(o, part, m, bevel=0, smooth=True):
    if o.name not in bpy.context.collection.objects: bpy.context.collection.objects.link(o)
    o.data.materials.clear(); o.data.materials.append(M[m])
    if bevel:
        b = o.modifiers.new('b','BEVEL'); b.width = bevel; b.segments = 2; b.limit_method='ANGLE'; b.harden_normals=False
    parts.setdefault(part, []).append((o, smooth)); return o
def tube(part, m, pts, r, seg=10, cyc=False, res=5):
    c = bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=max(1,seg//4); c.use_fill_caps=True; c.resolution_u=res
    s = c.splines.new('NURBS' if len(pts)>2 else 'POLY'); s.points.add(len(pts)-1)
    for p,q in zip(s.points, pts): p.co = (*q,1)
    if len(pts)>2: s.use_endpoint_u=True; s.order_u=3
    s.use_cyclic_u=cyc; o = bpy.data.objects.new('t',c); return add(o, part, m)
def mesh(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata(v,[],f); return bpy.data.objects.new(name, me)
def cyl(part, m, a, b, r, seg=16, r2=None, bevel=0):
    d=(b-a); bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a+b)/2, rotation=d.to_track_quat('Z','Y').to_euler())
    return add(bpy.context.object, part, m, bevel)
def prism(part, m, prof, w, bevel=.01, wtop=None):
    """side profile [(s,z)...] extruded to width"""
    n=len(prof); zs=[z for _,z in prof]; lo,hi=min(zs),max(zs)
    W=lambda z: w if wtop is None else w+(wtop-w)*(z-lo)/(hi-lo)
    v=[P(s,z,W(z)/2) for s,z in prof]+[P(s,z,-W(z)/2) for s,z in prof]
    f=[tuple(range(n)), tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    o=mesh('p',v,f); bpy.context.collection.objects.link(o); add(o,part,m,bevel); return o
def ring(part, m, c, r, prof, seg=40):
    """revolve [(radius offset, x)] around the axle"""
    v=[];f=[];n=len(prof)
    for i in range(seg):
        a=2*math.pi*i/seg
        for dr,x in prof: v.append(c+Vector((x, -math.cos(a)*(r+dr), math.sin(a)*(r+dr))))
    for i in range(seg):
        for j in range(n): f.append((i*n+j, i*n+(j+1)%n, ((i+1)%seg)*n+(j+1)%n, ((i+1)%seg)*n+j))
    o=mesh('r',v,f); return add(o,part,m)
def wheel(part, c, rear):
    w=.041 if rear else .037
    ring(part,'rubber',c,R-.045,[(-.03,-.022),(0,-w),(.024,-w*.95),(.038,-w*.55),(.042,0),(.038,w*.55),(.024,w*.95),(0,w),(-.03,.022)],44)
    n=44   # winter-ish tread blocks
    v=[];f=[]
    for i in range(n):
        for (x,off) in ((-w*.62,0),(0,.5),(w*.62,0)):
            a=2*math.pi*(i+off)/n; rr=R-.009 if x==0 else R-.016
            b=len(v)
            for dr in (0,.011):
                for dx,da in ((-.0105,-.028),(.0105,-.028),(.0105,.028),(-.0105,.028)):
                    q=rr+dr; v.append(c+Vector((x+dx,-math.cos(a+da)*q,math.sin(a+da)*q)))
            f+= [(b+4,b+5,b+6,b+7)]+[(b+k,b+(k+1)%4,b+(k+1)%4+4,b+k+4) for k in range(4)]
    add(mesh('k',v,f),part,'rubber',smooth=False)
    ring(part,'paint',c,R-.078,[(0,-.02),(.012,-.026),(.018,-.02),(.018,.02),(.012,.026),(0,.02)],44)
    cyl(part,'dark',c+Vector((-.045,0,0)),c+Vector((.045,0,0)),.028 if not rear else .036,14,bevel=.004)
    for i in range(24):
        a=2*math.pi*i/24; sd=1 if i%2 else -1; a2=a+.55*(1 if (i//2)%2 else -1)
        tube(part,'metal',[c+Vector((sd*.036,-math.cos(a2)*.03,math.sin(a2)*.03)), c+Vector((sd*.006,-math.cos(a)*(R-.075),math.sin(a)*(R-.075)))],.0016,4)
    x=.052; ring(part,'metal',c+Vector((x,0,0)),.085 if rear else .1,[(0,-.0018),(.026,-.0018),(.026,.0018),(0,.0018)],36)
    for i in range(6):
        a=2*math.pi*i/6; tube(part,'metal',[c+Vector((x,-math.cos(a)*.03,math.sin(a)*.03)),c+Vector((x,-math.cos(a+.35)*.09,math.sin(a+.35)*.09))],.0035,4)
RA, FA = P(0,R), P(WB,R)
wheel('RearWheel',RA,True); wheel('FrontWheel',FA,False)
ring('RearWheel','metal',RA+Vector((-.05,0,0)),.07,[(0,-.002),(.014,-.002),(.014,.002),(0,.002)],30)
# frame
HT,HB=P(.93,.93),P(.985,.81)
cyl('Frame','frame',HB,HT,.032,18,bevel=.004)
for s in (1,-1):
    tube('Frame','paint',[P(.95,.88,s*.02),P(.86,.85,s*.075),P(.68,.77,s*.10),P(.52,.66,s*.10),P(.47,.52,s*.085),P(.47,.40,s*.075)],.021,12)
    tube('Frame','paint',[P(.965,.82,s*.018),P(.90,.66,s*.07),P(.80,.47,s*.085),P(.70,.395,s*.08),P(.47,.385,s*.075)],.018,12)
    tube('Frame','frame',[P(.66,.765,s*.085),P(.35,.755,s*.08),P(.10,.80,s*.06),P(-.06,.835,s*.045)],.0115,8)
    tube('Frame','frame',[P(.49,.56,s*.085),P(.25,.72,s*.075),P(.12,.79,s*.06)],.0095,8)
    cyl('Frame','metal',P(.50,.345,s*.09),P(.50,.345,s*.235),.011,10)
    for k in range(5): cyl('Frame','metal',P(.482,.352,s*(.15+k*.019)),P(.518,.352,s*(.15+k*.019)),.005,6)
    # side plates
    o=prism('Frame','dark',[(.55,.47),(.76,.47),(.83,.62),(.80,.715),(.60,.70)],.014,.004); o.location.x+=s*.079
# battery with cooling ribs
prism('Frame','frame',[(.55,.42),(.76,.42),(.86,.62),(.83,.76),(.60,.745)],.142,.012)
for k in range(5): prism('Frame','metal',[(.575+k*.006,.45+k*.045),(.765+k*.018,.45+k*.045),(.768+k*.018,.458+k*.045),(.577+k*.006,.458+k*.045)],.166,.001)
# tank-ish cowl, seat, tail
prism('Frame','paint',[(.60,.765),(.86,.835),(.90,.875),(.80,.885),(.62,.845)],.15,.024,.10)
prism('Frame','seat',[(-.05,.835),(.12,.80),(.45,.785),(.64,.80),(.66,.845),(.58,.862),(.35,.845),(.14,.858),(-.05,.888),(-.085,.872)],.215,.022,.17)
prism('Frame','dark',[(.12,.79),(-.20,.80),(-.33,.735),(-.335,.728),(-.20,.788),(.12,.775)],.13,.003)
prism('Frame','taillight',[(-.075,.812),(-.095,.812),(-.10,.845),(-.08,.85)],.12,.003) if False else None
o=prism('Frame','tail',[(-.075,.815),(-.098,.815),(-.103,.84),(-.08,.848)],.12,.004)
# motor + shock
cyl('Frame','metal',P(.46,.455,-.075),P(.46,.455,.075),.085,28,bevel=.01); cyl('Frame','gold',P(.46,.455,.075),P(.46,.455,.084),.055,24,bevel=.003)
for k in range(7):
    a=k/7*2*math.pi; cyl('Frame','dark',P(.46+math.cos(a)*.068,.455+math.sin(a)*.068,.07),P(.46+math.cos(a)*.068,.455+math.sin(a)*.068,.08),.006,6)
cyl('Frame','metal',P(.50,.70),P(.41,.565),.012,10)
pts=[]; A,B=P(.49,.685),P(.415,.575); ax=(B-A).normalized(); u=Vector((1,0,0)); w=ax.cross(u)
for i in range(49):
    t=i/48; a=t*2*math.pi*6; pts.append(A+(B-A)*t+(u*math.cos(a)+w*math.sin(a))*.026)
tube('Frame','gold',pts,.005,4,res=1)
# swingarm
for s in (1,-1):
    tube('Swingarm','frame',[P(.44,.41,s*.07),P(.30,.415,s*.072),P(.14,.37,s*.074),P(0,R,s*.074)],.0165,10)
    tube('Swingarm','frame',[P(.36,.42,s*.06),P(.33,.52,s*.04),P(.36,.575,s*.012)],.011,8)
    cyl('Swingarm','metal',P(0,R,s*.055),P(0,R,s*.10),.012,10)
for z1,z2 in ((.035,.074),(-.035,-.074)): tube('Swingarm','dark',[P(.46,.455+z1,-.052),P(0,R+z2,-.052)],.0045,5)
prism('Swingarm','dark',[(.02,R+.02),(.02,R+.075),(.07,R+.085),(.085,R+.05)],.02,.003).location.x+=.055
# fork: group pivots on the steering axis
ax=(HT-HB).normalized()
def F(d,off=0,x=0):  # distance down the steering axis from the top
    q=HT-ax*d; n=Vector((0,-ax.z,ax.y)); n=n if n.y<0 else -n; return q+n*off+Vector((x,0,0))
off=.035
for d in (.0,.13):
    v=F(d,off*.6); o=prism('Fork','metal',[(0,0),(.075,0),(.075,.022),(0,.022)],.21,.006); o.matrix_world=Matrix.Translation(v)@Matrix.Rotation(math.atan2(-ax.y,ax.z)*-1,4,'X')@Matrix.Translation(Vector((0,.04,-.011)))
for s in (1,-1): cyl('Fork','gold',F(-.02,off,s*.082),F(.42,off,s*.082),.019,14)
low=[]
for s in (1,-1):
    cyl('ForkLower','dark',F(.36,off,s*.082),FA+Vector((s*.082,0,0)),.025,14,bevel=.004)
cyl('ForkLower','metal',FA+Vector((-.1,0,0)),FA+Vector((.1,0,0)),.01,10)
prism('ForkLower','dark',[(WB-.09,R+.05),(WB-.03,R+.09),(WB-.02,R+.03),(WB-.06,R+.01)],.022,.003).location.x+=.06
# front mudguard
g=[]
for i in range(13):
    a=math.radians(35+i*9.5); g.append((WB+math.cos(a)*(R+.05),R+math.sin(a)*(R+.05)))
prism('Fork','dark',g+[(WB+math.cos(math.radians(35+i*9.5))*(R+.045),R+math.sin(math.radians(35+i*9.5))*(R+.045)) for i in range(12,-1,-1)],.10,.001)
# bars
top=HT+ax*.05
bar=[P(.835,1.085,.37),P(.87,1.085,.22),P(.905,1.05,.12),P(.925,1.0,.05),P(.925,1.0,-.05),P(.905,1.05,-.12),P(.87,1.085,-.22),P(.835,1.085,-.37)]
tube('Fork','frame',bar,.0125,10); cyl('Fork','metal',P(.93,.95),P(.925,1.005),.026,12)
tube('Fork','paint',[P(.89,1.066,.15),P(.89,1.066,-.15)],.009,8)
for s in (1,-1):
    a,b=P(.835,1.085,s*.375),P(.862,1.085,s*.25)
    cyl('Fork','rubber',a,b,.0175,12)
    for k in range(6): cyl('Fork','rubber',a.lerp(b,.1+k*.15),a.lerp(b,.15+k*.15),.0195,12)
    tube('Fork','metal',[P(.87,1.08,s*.23),P(.91,1.075,s*.25),P(.895,1.07,s*.36)],.005,6)
cyl('Fork','dark',P(.925,1.02),P(.905,1.045),.035,20)
o=prism('Fork','dark',[(1.0,.88),(1.055,.89),(1.075,.97),(1.04,1.03),(.99,1.0)],.17,.016,.12)
cyl('Fork','head',P(1.058,.945),P(1.079,.95),.047,24); 
for s in (1,-1): tube('Fork','dark',[P(.90,1.07,s*.2),P(.98,1.0,s*.1),P(1.0,.86,s*.06),P(1.05,.72,s*.05)],.004,4)
# number board on the side: brand text
def text(part,t,loc,size,flip,m='label'):
    c=bpy.data.curves.new('x','FONT'); c.body=t; c.size=size; c.extrude=.0006; c.align_x='CENTER'; c.align_y='CENTER'; c.shear=.25; c.resolution_u=2
    o=bpy.data.objects.new('x',c); o.matrix_world=Matrix.Translation(loc)@Matrix.Rotation(math.pi/2*(1 if flip else -1),4,'Z')@Matrix.Rotation(math.pi/2,4,'X'); add(o,part,m,smooth=False)
text('Frame','HOOF',P(.70,.60,.0875),.058,True); text('Frame','HOOF',P(.70,.60,-.0875),.058,False)
text('Frame','NAG 3000',P(.69,.535,.0875),.024,True,'gold'); text('Frame','NAG 3000',P(.69,.535,-.0875),.024,False,'gold')
# ---- join by part, set origins
ORG=dict(Frame=P(0,0),Swingarm=P(.44,.41),RearWheel=RA,Fork=HT,ForkLower=FA,FrontWheel=FA)
dg=bpy.context.evaluated_depsgraph_get(); out=[]
for part,obs in parts.items():
    bm=__import__('bmesh').new(); mats=[]; me=bpy.data.meshes.new(part)
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
    for o,sm in obs:
        ev=o.evaluated_get(dg); tm=ev.to_mesh(); m=o.data.materials[0]
        if m not in mats: mats.append(m)
        tmp=__import__('bmesh').new(); tmp.from_mesh(tm); tmp.transform(Matrix.Translation(-ORG[part])@o.matrix_world); tmp.normal_update()
        t2=bpy.data.meshes.new('q'); 
        for f in tmp.faces: f.material_index=mats.index(m); f.smooth=sm
        for e in tmp.edges: e.smooth=not(len(e.link_faces)==2 and e.calc_face_angle(0)>.7)
        tmp.to_mesh(t2); tmp.free(); bm.from_mesh(t2)
    # from_mesh keeps material indices because every temp mesh already uses the final index
    __import__('bmesh').ops.recalc_face_normals(bm, faces=bm.faces); __import__('bmesh').ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me); print(part,len(bm.faces)); bm.free()
    for m in mats: me.materials.append(m)
    out.append((part,me))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
obj={}
for part,me in out:
    o=bpy.data.objects.new(part,me); bpy.context.collection.objects.link(o); obj[part]=o; o.location=ORG[part]
def par(c,p): c.parent=p; c.location=ORG[c.name]-ORG[p.name]
par(obj['FrontWheel'],obj['ForkLower']); par(obj['ForkLower'],obj['Fork'])
bpy.ops.export_scene.gltf(filepath=sys.argv[1],export_format='GLB',export_yup=True,export_animations=False)
