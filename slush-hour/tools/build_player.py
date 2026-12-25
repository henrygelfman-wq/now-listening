"""Tailors the player from a Microsoft Rocketbox avatar (MIT).
usage: python3 build_player.py <rocketbox clone> <out dir>
Adds an original quilted puffer, cargo pockets and gloves, then exports GLB + mocap clips."""
import bpy, bmesh, sys, math, os
import numpy as np
from mathutils import Vector
from PIL import Image
RB, OUT = sys.argv[1], sys.argv[2]
AV = RB + '/Assets/Avatars/Adults/Male_Adult_18'
TMP = OUT + '/_tmp'; os.makedirs(TMP, exist_ok=True)

def tex():
    rng = np.random.default_rng(4)
    c = np.asarray(Image.open(AV+'/Textures/m023_body_color.tga').convert('RGB').resize((1024,1024), Image.LANCZOS)).astype(float)
    n = np.asarray(Image.open(AV+'/Textures/m023_body_normal.tga').convert('RGB').resize((1024,1024), Image.LANCZOS)).copy()
    yy, xx = np.mgrid[0:1024, 0:1024]
    s = 1024/700
    hand = (yy > 588*s) & ((xx < 158*s) | (xx > 538*s))
    # don't paint the shoes, which intrude on the hand rows
    skin = (c[...,0]-c[...,2] > 12)
    lum = c.mean(-1)
    knit = 24 + 7*np.sin(xx*1.9)*np.sin(yy*1.5) + (lum-90)*0.07 + rng.normal(0,1.5,lum.shape)
    m = hand & skin
    from PIL import ImageFilter
    mm = np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1))).astype(float)/255
    mm[~hand] = 0
    c = c*(1-mm[...,None]) + np.stack([knit, knit*1.0, knit*1.06], -1)*mm[...,None]
    # trousers: near-black -> dark charcoal/olive cargo cloth
    tr = (yy < 312*s) & ((xx < 212*s) | (xx > 488*s)) & (yy > 32*s)
    g = c[tr]; L = g.mean(-1, keepdims=True)
    c[tr] = L*np.array([1.42,1.40,1.18]) + 7
    Image.fromarray(np.clip(c,0,255).astype('uint8')).save(TMP+'/body.png')
    Image.fromarray(n).save(TMP+'/body_n.png')
    for a,b in (('head_color','head'),('head_normal','head_n')):
        Image.open(f'{AV}/Textures/m023_{a}.tga').convert('RGB').resize((1024,1024), Image.LANCZOS).save(f'{TMP}/{b}.png')
tex()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.fbx_import(filepath=AV+'/Export/Male_Adult_18.fbx')
arm = bpy.data.objects['Bip01']; body = [o for o in bpy.data.objects if o.type=='MESH'][0]
MW = body.matrix_world.copy(); MI = MW.inverted()
W = lambda b: arm.matrix_world @ arm.data.bones['Bip01 '+b].head_local

def material(name, color=None, img=None, nrm=None, rough=.9, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if color: b.inputs['Base Color'].default_value = (*color, 1)
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if nrm:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(nrm); t.image.colorspace_settings.name='Non-Color'
        q = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], q.inputs['Color']); nt.links.new(q.outputs[0], b.inputs['Normal'])
    return m
body.data.materials[0] = material('body', img=TMP+'/body.png', nrm=TMP+'/body_n.png', rough=.88)
body.data.materials[1] = material('head', img=TMP+'/head.png', nrm=TMP+'/head_n.png', rough=.55)
body.name = 'Body'

# ---- jacket ----------------------------------------------------------------
jk = body.copy(); jk.data = body.data.copy(); jk.name = 'Jacket'; bpy.context.collection.objects.link(jk)
gname = {g.index: g.name for g in jk.vertex_groups}
def uvpart(f, uvl):
    u = sum(l[uvl].uv.x for l in f.loops)/len(f.loops)*700; v = (1-sum(l[uvl].uv.y for l in f.loops)/len(f.loops))*700
    if f.material_index: return ''
    if 300 < v < 588 and (u < 216 or u > 484) and not (440 < v and 160 < u < 540): return 'sleeve'
    if 218 < u < 480 and v < 452: return 'torso'
    return ''
bm = bmesh.new(); bm.from_mesh(jk.data); uvl = bm.loops.layers.uv.active
HEM = .985
bad = [f for f in bm.faces if not uvpart(f, uvl)]
bmesh.ops.delete(bm, geom=bad, context='FACES')
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.05)
for v in bm.verts: v.co = MW @ v.co            # work in world metres
# trim hem and cuffs so the hoodie peeks out
bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0,0,HEM), plane_no=(0,0,-1), clear_outer=True)
for s,side in ((1,'L'),(-1,'R')):
    e, h = W(f'{side} Forearm'), W(f'{side} Hand'); d = (h-e).normalized()
    cut = h - d*.045
    g = [f for f in bm.faces if s*f.calc_center_median().x > .3]
    es = {e_ for f in g for e_ in f.edges}; vs = {v for f in g for v in f.verts}
    bmesh.ops.bisect_plane(bm, geom=list(vs)+list(es)+g, plane_co=cut, plane_no=d, clear_outer=True)
# the sleeve UVs leave a small gap under each elbow
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary and all(.27 < abs(v.co.x) < .47 for v in e.verts)], sides=0)
for it in range(7):
    lim = .023
    long = [e for e in bm.edges if e.calc_length() > lim*1.35]
    if not long: break
    bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=False)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.006)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bmesh.ops.beautify_fill(bm, faces=bm.faces, edges=bm.edges)
bm.normal_update()
bnd = lambda: {v for e in bm.edges if e.is_boundary for v in e.verts}
B = bnd()
for i in range(26):
    bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v not in B], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
dl = bm.verts.layers.deform.active
arm_i = {i for i,n in gname.items() if any(k in n for k in ('UpperArm','Forearm','Hand','Finger'))}
bm.normal_update()
SP = .078; info = {}
def prof(t): return abs(math.sin(math.pi*t/SP))**.55
def armparam(p):
    side = 'L' if p.x > 0 else 'R'
    a, e, h = W(side+' UpperArm'), W(side+' Forearm'), W(side+' Hand')
    d1, d2 = e-a, h-e
    t1 = max(-.2, min(1, (p-a).dot(d1)/d1.length_squared)); t2 = max(0, min(1.3, (p-e).dot(d2)/d2.length_squared))
    q = a+d1*t1 if t1 < 1 else e+d2*t2
    return t1*d1.length + t2*d2.length, p-q
AXY = {}
for v in bm.verts:
    aw = min(1, sum(w for i,w in v[dl].items() if i in arm_i)); aw = max(0, min(1, (aw-.35)/.3)); aw = aw*aw*(3-2*aw)
    t, r = armparam(v.co)
    info[v] = (aw, t, r, v.co.copy(), v.normal.copy())
for v,(aw,t,r,p,n) in info.items():
    pt = prof(p.z-HEM+.004); pa = prof(t+.03)
    k = pt*(1-aw)+pa*aw
    base = .016*(1-aw)+.013*aw; amp = .026*(1-aw)+.021*aw
    # belly of the jacket hangs a little wider than the chest
    belly = max(0, 1-abs(p.z-1.10)/.18)*.012*(1-aw)
    pocket = math.exp(-((abs(p.x)-.0)/.012)**2)*(1 if p.y < 0 and p.z < 1.5 else 0)*(1-aw)   # zip valley
    v.co = p + n*((base+belly+amp*k)*(1-.55*pocket))
    info[v] += (k*(1-.8*pocket),)
# rims: roll every open edge inwards; the neck becomes a stand-up collar
cl = bm.loops.layers.float_color.new('Col'); uvn = uvl
shade = {v: .42+.58*i[5] for v,i in info.items()}
def loops():
    ed = {e for e in bm.edges if e.is_boundary}; out = []
    while ed:
        st = [ed.pop()]; vs = set(st[0].verts); grew = True
        while grew:
            grew = False
            for e in list(ed):
                if e.verts[0] in vs or e.verts[1] in vs: vs |= set(e.verts); st.append(e); ed.discard(e); grew = True
        out.append(st)
    return out
def ext(edges, fn, sh):
    r = bmesh.ops.extrude_edge_only(bm, edges=edges)['geom']
    nv = [g for g in r if isinstance(g, bmesh.types.BMVert)]
    for v in nv: v.co = fn(v.co.copy()); shade[v] = sh
    return [g for g in r if isinstance(g, bmesh.types.BMEdge) and all(x in nv for x in g.verts)]
for lp in loops():
    c = sum((v.co for e in lp for v in e.verts), Vector())/(2*len(lp))
    print('rim', len(lp), [round(x,2) for x in c])
    if len(lp) < 8: continue
    if c.z > 1.35:
        nk = Vector((0, c.y, 0))
        out = lambda p, r, z: Vector((c.x+(p.x-c.x)*r, c.y+(p.y-c.y)*r, p.z+z))
        e1 = ext(lp, lambda p: out(p,1.04,.022), .95); e1 = ext(e1, lambda p: out(p,.99,.022), 1)
        e1 = ext(e1, lambda p: out(p,.93,.006), .8); ext(e1, lambda p: out(p,.90,-.05), .35)
    elif abs(c.x) > .3:
        s = 'L' if c.x > 0 else 'R'; d = (W(s+' Hand')-W(s+' Forearm')).normalized()
        e1 = ext(lp, lambda p: c+(p-c)*.93+d*.014, .7); ext(e1, lambda p: c+(p-c)*.8-d*.012, .25)
    else:
        e1 = ext(lp, lambda p: Vector((p.x*.965, c.y+(p.y-c.y)*.965, p.z-.022)), .75); ext(e1, lambda p: Vector((p.x*.93, c.y+(p.y-c.y)*.93, p.z+.03)), .25)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
if sum(f.normal.dot(f.calc_center_median()-Vector((0,0,1.2))) for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
dl = bm.verts.layers.deform.active
def muv(v):
    p = v.co; aw = min(1, sum(w for i,w in v[dl].items() if i in arm_i))
    if aw > .5:
        t, r = armparam(p); return (math.atan2(r.z, r.y)*.07+3, t)
    return (math.atan2(p.x, -p.y)*.17, p.z-HEM)
for f in bm.faces:
    uv = [muv(l.vert) for l in f.loops]
    if max(u[0] for u in uv)-min(u[0] for u in uv) > .2:
        P = 2*math.pi*(.07 if uv[0][0] > 1.5 else .17); uv = [(u+P if u < uv_mid else u, w) for u,w in uv for uv_mid in ((3 if P < .6 else 0),)]
    for l,(u,w) in zip(f.loops, uv):
        l[uvn].uv = (u/SP/4, w/SP/4); s = shade.get(l.vert, .6); l[cl] = (s, s, s, 1)
    f.material_index = 0; f.smooth = True
for v in bm.verts: v.co = MI @ v.co
bm.to_mesh(jk.data); print('jacket tris', len(bm.faces)); bm.free()
jk.data.materials.clear(); jk.data.materials.append(material('puffer', color=(.02,.021,.025), rough=.6))
jk.data.color_attributes.active_color = jk.data.color_attributes['Col']

# zip strip + chest patch (invented brand "NOPE") live on the spine
def strip(name, pts, w, mat, bone):
    me = bpy.data.meshes.new(name); vs=[]; fs=[]
    for i,(p) in enumerate(pts):
        vs += [Vector((p.x-w, p.y, p.z)), Vector((p.x+w, p.y, p.z))]
        if i: fs.append((2*i-2, 2*i-1, 2*i+1, 2*i))
    me.from_pydata([MI@v for v in vs], [], fs); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o, me
from mathutils.bvhtree import BVHTree
def bvh(o):
    b = bmesh.new(); b.from_mesh(o.data); b.transform(MW); t = BVHTree.FromBMesh(b); b.free(); return t
T = bvh(jk); pts=[]
z = HEM-.015
while z < 1.52:
    h = T.ray_cast(Vector((.0,-1,z)), Vector((0,1,0)))
    if h[0] and h[0].y < -.02: pts.append(h[0]+Vector((0,-.004,0)))
    z += .014
zo, zm = strip('Zip', pts, .0055, None, None)
zo.data.materials.append(material('zip', color=(.55,.56,.58), rough=.3, metal=1))
for side in ('L','R'): pass
def bind(o):
    """copy skin weights from the jacket surface under each vertex"""
    for g in jk.vertex_groups: o.vertex_groups.new(name=g.name)
    kd = __import__('mathutils').kdtree.KDTree(len(jk.data.vertices))
    for v in jk.data.vertices: kd.insert(v.co, v.index)
    kd.balance()
    for v in o.data.vertices:
        _, i, _ = kd.find(v.co)
        for g in jk.data.vertices[i].groups: o.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    o.parent = arm; o.matrix_world = MW
    md = o.modifiers.new('Armature','ARMATURE'); md.object = arm
bind(zo)
bpy.context.view_layer.objects.active = jk
for o in bpy.context.selected_objects: o.select_set(False)
jk.select_set(True); zo.select_set(True); bpy.ops.object.join()

# ---- body: drop what the jacket hides, add cargo pockets --------------------
bm = bmesh.new(); bm.from_mesh(body.data); uvl = bm.loops.layers.uv.active
kill = []
for f in bm.faces:
    p = uvpart(f, uvl); c = MW @ f.calc_center_median()
    if p == 'torso' and 1.03 < c.z < 1.42: kill.append(f)
    if p == 'sleeve':
        s = 'L' if c.x > 0 else 'R'; h, e = W(s+' Hand'), W(s+' Forearm')
        if (c-h).dot((h-e).normalized()) < -.10: kill.append(f)
bmesh.ops.delete(bm, geom=kill, context='FACES')
for s in (1,-1):
    sel = []
    for f in bm.faces:
        c = MW @ f.calc_center_median(); u = sum(l[uvl].uv.x for l in f.loops)/len(f.loops)*700
        n = (MW.to_3x3() @ f.normal).normalized()
        if f.material_index == 0 and .50 < c.z < .70 and s*n.x > .55 and s*c.x > .08 and (u < 215 or u > 485): sel.append(f)
    r = bmesh.ops.extrude_face_region(bm, geom=sel)
    nv = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
    for v in nv: v.co = MI @ ((MW @ v.co) + Vector((s*.022, 0, 0)))
    bmesh.ops.delete(bm, geom=sel, context='FACES_ONLY')
    print('pocket faces', len(sel))
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bm.to_mesh(body.data); bm.free()
print('body tris', len(body.data.polygons))
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
kw = dict(export_format='GLB', export_yup=True, export_skins=True, export_materials='EXPORT')
bpy.ops.export_scene.gltf(filepath=OUT+'/player_raw.glb', export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_image_format='AUTO', **kw)

# ---- mocap clips -------------------------------------------------------------
CL = {'idle':'static/m_idle_breathe_01','look':'static/m_idle_look_around_01','walk':'xy/m_walk_cool_01','run':'xy/m_run_neutral_01','sprint':'xy/m_run_fast_01'}
for name, f in CL.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.fbx_import(filepath=f'{RB}/Assets/Animations/all_animations_max_motextr_{f}.max.fbx')
    a = [o for o in bpy.data.objects if o.type=='ARMATURE'][0]
    for o in list(bpy.data.objects):
        if o is not a: bpy.data.objects.remove(o)
    act = a.animation_data.action; act.name = name
    fr = act.frame_range; bpy.context.scene.render.fps = 30
    print(name, a.name, tuple(fr), a.scale[:], len(a.data.bones))
    bpy.context.scene.frame_start = int(fr[0]); bpy.context.scene.frame_end = int(fr[1])
    bpy.ops.export_scene.gltf(filepath=f'{TMP}/clip_{name}.glb', export_animations=True, export_animation_mode='ACTIVE_ACTIONS', export_force_sampling=True, export_optimize_animation_size=True, **kw)
