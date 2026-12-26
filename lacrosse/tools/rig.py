"""Asset pose and Blender helpers."""
import bpy, bmesh, numpy as np
import human as H
from human import norm, BONES
from mathutils import Vector

UA, FA, TH, SH = norm([.52, -.70, .42]), norm([-.10, -.34, .93]), norm([.10, -.95, .24]), norm([.05, -.95, -.27])
def frame(Y, Z): Y = norm(Y); Z = norm(np.asarray(Z, float) - Y * np.dot(Z, Y)); return np.stack([np.cross(Y, Z), Y, Z], 1)
def limb(a, mid, b, arm, hint):
    d = norm(b - a); n = (mid - a) - d * np.dot(mid - a, d)
    if np.linalg.norm(n) < .02: n = np.asarray(hint, float); n = n - d * np.dot(n, d)
    n = norm(n); Z = -n if arm else n; return frame(a - mid, Z), frame(mid - b, Z)
def pose(b, t=1.0):
    """Rest to asset pose, 0..1. Returns rotations, pivots, landings per bone and the posed joints."""
    j = b.j; R = {k: np.eye(3) for k in BONES}; P = {'pelvis': j['pelvis'], 'chest': j['chest'], 'head': j['neck']}; E = dict(P); out = {}
    for s, sg in (('L', 1), ('R', -1)):
        m = np.array([sg, 1, 1.]); lu, lf, lt, ls = [np.linalg.norm(j[x+s] - j[y+s]) for x, y in (('sh','el'), ('el','wr'), ('hip','kn'), ('kn','an'))]
        mixd = lambda a, d: norm(norm(a) * (1 - t) + d * m * t)
        el = j['sh'+s] + mixd(j['el'+s] - j['sh'+s], UA) * lu; wr = el + mixd(j['wr'+s] - j['el'+s], FA) * lf
        kn = j['hip'+s] + mixd(j['kn'+s] - j['hip'+s], TH) * lt; an = kn + mixd(j['an'+s] - j['kn'+s], SH) * ls
        A0, A1 = limb(j['sh'+s], j['el'+s], j['wr'+s], True, [0, 0, -1]); B0, B1 = limb(j['sh'+s], el, wr, True, [0, 0, -1])
        C0, C1 = limb(j['hip'+s], j['kn'+s], j['an'+s], False, [0, 0, 1]); D0, D1 = limb(j['hip'+s], kn, an, False, [0, 0, 1])
        for k, r, p, e in (('ua', B0 @ A0.T, 'sh', j['sh'+s]), ('fa', B1 @ A1.T, 'el', el), ('ha', B1 @ A1.T, 'wr', wr), ('th', D0 @ C0.T, 'hip', j['hip'+s]), ('sh', D1 @ C1.T, 'kn', kn), ('ft', np.eye(3), 'an', an)): R[k+s] = r; P[k+s] = j[p+s]; E[k+s] = e
        out.update({'sh'+s: j['sh'+s], 'el'+s: el, 'wr'+s: wr, 'hip'+s: j['hip'+s], 'kn'+s: kn, 'an'+s: an, 'FA'+s: B1, 'UA'+s: B0, 'TH'+s: D0, 'SH'+s: D1})
    out.update({k: j[k] for k in ('neck', 'pelvis', 'chest', 'skull')}); return [R[k] for k in BONES], [P[k] for k in BONES], [E[k] for k in BONES], out
def skin(b, p, W, t=1.0): R, P, E, _ = pose(b, t); return H.dqs(p, W, R, P, E)

# ---- Blender ----
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.gravity = (0, -9.8 * 1.094, 0)
def mesh(name, p, F, uv=None, FU=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in p], [], [tuple(int(i) for i in f) for f in F]); me.update()
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); fu = np.concatenate([np.asarray(f) for f in FU]); l.data.foreach_set('uv', np.asarray(uv)[fu].astype(np.float32).ravel())
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def verts(o, ev=False):
    if ev: d = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(d).to_mesh()
    else: me = o.data
    a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)
def faces(o): return [tuple(p.vertices) for p in o.data.polygons]
def setv(o, p): o.data.vertices.foreach_set('co', np.asarray(p, np.float32).ravel()); o.data.update()
def only(o): 
    for x in bpy.context.scene.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
def material(name, col, rough=.6, metal=0, img=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes['Principled BSDF']; n.inputs['Base Color'].default_value = (*col, 1); n.inputs['Roughness'].default_value = rough; n.inputs['Metallic'].default_value = metal
    if img: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); m.node_tree.links.new(t.outputs[0], n.inputs[0])
    return m
def render(path, target=(0, 1.0, 0), dist=3.2, az=35, el=8, fov=36, res=(900, 1200), samples=24):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = res; s.render.threads_mode = 'AUTO'
    for o in [o for o in s.objects if o.name.startswith('_')]: bpy.data.objects.remove(o)
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); s.collection.objects.link(cam); cam.data.angle = np.radians(fov); a, e = np.radians(az), np.radians(el); t = Vector(target); cam.location = t + Vector((np.sin(a)*np.cos(e), np.sin(e), np.cos(a)*np.cos(e))) * dist
    d = (t - cam.location).normalized(); up = Vector((0, 1, 0)); r = d.cross(up).normalized(); u = r.cross(d); from mathutils import Matrix; M = Matrix((r, u, -d)).transposed(); cam.matrix_world = Matrix.Translation(cam.location) @ M.to_4x4(); s.camera = cam
    sun = bpy.data.objects.new('_sun', bpy.data.lights.new('_sun', 'SUN')); s.collection.objects.link(sun); sun.data.energy = 3.5; sun.data.angle = .02; L = Vector((-.5, -.8, -.55)).normalized(); sun.rotation_mode = 'QUATERNION'; sun.rotation_quaternion = L.to_track_quat('-Z', 'Y')
    w = s.world or bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.45, .55, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9; s.view_settings.view_transform = 'AgX'
    import os; s.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True)
