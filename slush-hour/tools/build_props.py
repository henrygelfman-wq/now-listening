"""Original street props: phone box. usage: python3 build_props.py out.glb   (forward=+Z in game)"""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
P=lambda s,z,x=0: Vector((x,-s,z))
def mat(n,c,r,m=0,e=None):
    k=bpy.data.materials.new(n);k.use_nodes=True;b=k.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
    if e:b.inputs['Emission Color'].default_value=(*e,1);b.inputs['Emission Strength'].default_value=1
    return k
M=dict(carpaint=mat('carpaint',(1,1,1),.3,.1),glass=mat('glass',(.02,.026,.03),.08,.2),trim=mat('trim',(.03,.03,.032),.6),tyre=mat('tyre',(.025,.025,.027),.9),
 alloy=mat('alloy',(.55,.56,.58),.35,.9),lamp=mat('lamp',(.8,.82,.85),.12,.3),rear=mat('rear',(.4,.01,.01),.2),snow=mat('snowcap',(.9,.93,.98),.9),
 plateW=mat('plateW',(.85,.85,.8),.5),plateY=mat('plateY',(.8,.6,.05),.5),red=mat('boxred',(.55,.012,.012),.35),glow=mat('boxglow',(.9,.8,.55),.4,0,(1,.78,.42)),taxi=mat('taxilight',(.9,.5,.05),.4,0,(1,.5,.08)),cream=mat('cream',(.85,.82,.72),.5))
cur=[]
def add(o,m,bevel=0,seg=3):
    o.data.materials.clear();o.data.materials.append(M[m])
    if o.name not in bpy.context.collection.objects:bpy.context.collection.objects.link(o)
    if bevel:b=o.modifiers.new('b','BEVEL');b.width=bevel;b.segments=seg;b.limit_method='ANGLE';b.angle_limit=.4
    cur.append(o);return o
def prism(m,prof,w,bevel=.02,wtop=None,seg=3,zref=None):
    n=len(prof);zs=[z for _,z in prof];lo,hi=zref or (min(zs),max(zs));W=lambda z:w if wtop is None else w+(wtop-w)*max(0,min(1,(z-lo)/(hi-lo)))**1.3
    v=[P(s,z,W(z)/2) for s,z in prof]+[P(s,z,-W(z)/2) for s,z in prof];f=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    me=bpy.data.meshes.new('p');me.from_pydata(v,[],f);return add(bpy.data.objects.new('p',me),m,bevel,seg)
def box(m,s,z,x,ds,dz,dx,bevel=.01):
    o=prism(m,[(s-ds/2,z-dz/2),(s+ds/2,z-dz/2),(s+ds/2,z+dz/2),(s-ds/2,z+dz/2)],dx,bevel,seg=2);o.location.x=x;return o
def cyl(m,a,b,r,seg=24,bevel=0):
    d=b-a;bpy.ops.mesh.primitive_cylinder_add(vertices=seg,radius=r,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler());return add(bpy.context.object,m,bevel,2)
def arch(s,r,z0,n=9): return [(s-math.cos(math.pi*i/n)*r, z0+math.sin(math.pi*i/n)*r) for i in range(n+1)]
def snowlump(prof,w,z=.05):
    o=prism('snow',prof,w,.045,seg=3);return o
def finish(name):
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();bm=bmesh.new();mats=[]
    for o in cur:
        ev=o.evaluated_get(dg);tm=ev.to_mesh();m=o.data.materials[0]
        if m not in mats:mats.append(m)
        t=bmesh.new();t.from_mesh(tm);t.transform(o.matrix_world)
        for f in t.faces:f.material_index=mats.index(m);f.smooth=True
        for e in t.edges:e.smooth=not(len(e.link_faces)==2 and e.calc_face_angle(0)>.55)
        t2=bpy.data.meshes.new('q');t.to_mesh(t2);t.free();bm.from_mesh(t2)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bmesh.ops.triangulate(bm,faces=bm.faces);me=bpy.data.meshes.new(name);bm.to_mesh(me);print(name,len(bm.faces));bm.free()
    for m in mats:me.materials.append(m)
    for o in cur:bpy.data.objects.remove(o)
    cur.clear();DONE.append((name,me))
DONE=[]
# phone box ---------------------------------------------------------------
w=.92
prism('trim',[(-.48,0),(.48,0),(.48,.08),(-.48,.08)],.96,.01)
for a in (1,-1):
    for b in (1,-1): box('red',a*(w/2-.045),1.12,b*(w/2-.045),.09,2.1,.09,.012)
box('red',0,2.20,0,w+.04,.24,w+.04,.02);box('red',0,.17,0,w,.2,w,.015)
prism('red',[(-.45,2.32),(.45,2.32),(.40,2.42),(.22,2.50),(-.22,2.50),(-.40,2.42)],.90,.05,.55);snowlump([(-.40,2.42),(.40,2.42),(.2,2.56),(-.18,2.58)],.62)
for side in range(4):
    R=Matrix.Rotation(side*math.pi/2,4,'Z')
    st=len(cur);box('cream',w/2+.022,2.20,0,.01,.14,.62,.002);box('glass',w/2-.05,1.17,0,.01,1.85,.74,0)
    for k in range(9):box('red',w/2-.04,.27+k*.227,0,.03,.022,.76,0)
    for x in (-.24,.24):box('red',w/2-.04,1.17,x,.03,1.86,.022,0)
    for o in cur[st:]:o.matrix_world=R@Matrix.Translation(o.location)
box('glow',0,2.05,0,.5,.03,.5,.005);box('trim',-.2,1.35,0,.12,.6,.34,.02)
finish('PhoneBox')
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
for n,me in DONE:o=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=sys.argv[1],export_format='GLB',export_yup=True,export_animations=False)
