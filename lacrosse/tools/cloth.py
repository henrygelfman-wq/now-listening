"""Clothes cut from the body's own surface, let out, then dropped and simulated while the body moves into pose."""
import bpy, numpy as np, scipy.sparse as sp
import human as H, rig
from human import BONES, norm

def subdivide(p, F, attrs, n=1):
    """Catmull-Clark through Blender, carrying per-vertex attributes along."""
    o = rig.mesh('tmp', p, F); names = []
    for k, a in attrs.items():
        for c in range(a.shape[1]): at = o.data.attributes.new(f'{k}{c}', 'FLOAT', 'POINT'); at.data.foreach_set('value', a[:, c].astype(np.float32)); names.append((k, c))
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = n; rig.only(o); bpy.ops.object.modifier_apply(modifier='s'); q = rig.verts(o); G = rig.faces(o); out = {k: np.zeros((len(q), a.shape[1])) for k, a in attrs.items()}
    for k, c in names: v = np.empty(len(q), np.float32); o.data.attributes[f'{k}{c}'].data.foreach_get('value', v); out[k][:, c] = v
    bpy.data.objects.remove(o); return q, G, out
def compact(p, F, attrs):
    use = np.unique(np.concatenate([np.asarray(f) for f in F])); m = -np.ones(len(p), int); m[use] = np.arange(len(use)); return p[use], [tuple(m[list(f)]) for f in F], {k: a[use] for k, a in attrs.items()}, use
def lap(F, n):
    e = np.concatenate([np.stack([np.asarray(f), np.roll(f, -1)], 1) for f in F]); e = np.concatenate([e, e[:, ::-1]]); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A.data[:] = 1; return sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
def normals(p, F):
    n = np.zeros_like(p); T = np.array([(f[0], f[i], f[i+1]) for f in F for i in range(1, len(f)-1)]); c = np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]])
    for i in range(3): np.add.at(n, T[:, i], c)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def clip(p, F, attrs, f):
    """Keep f<0 and slide the ragged edge onto f=0."""
    v = f(p); F = [q for q in F if (v[list(q)] < 0).all()]; p, F, attrs, _ = compact(p, F, attrs); b = boundary(F)
    for _ in range(4):
        x = p[b]; e = 1e-4; g = np.stack([(f(x + np.eye(3)[i] * e) - f(x - np.eye(3)[i] * e)) / (2 * e) for i in range(3)], 1); d = f(x); g2 = (g * g).sum(1); p[b] -= np.where(np.abs(d) < .02, d, 0)[:, None] * g / np.maximum(g2, 1e-6)[:, None]
    return p, F, attrs
def boundary(F):
    c = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): k = (min(a, b), max(a, b)); c[k] = c.get(k, 0) + 1
    return np.unique([i for k, n in c.items() if n == 1 for i in k])

def padded(b, p, pads=1.0):
    """Body surface with lacrosse shoulder pads under the shirt."""
    if not pads: return p
    n = normals(p, [tuple(f) for f in b.F]); j = b.j; ax = np.abs(p[:, 0]); d = np.zeros(len(p))
    tor = b.W[:, 0] + b.W[:, 1]; ua = b.W[:, 3] + b.W[:, 6]
    y = p[:, 1]; ss = lambda a, c, v: (lambda t: t*t*(3-2*t))(np.clip((v - a) / (c - a), 0, 1))
    d += .013 * tor * ss(1.24, 1.33, y) * ss(1.66, 1.6, y) * (ax < .3)
    sh = np.array([.205, 1.572, .012]); r = np.linalg.norm((np.stack([ax, y, p[:, 2]], 1) - sh) / [.1, .085, .1], axis=1); d += .03 * ss(1.15, .35, r)
    t = np.clip(np.linalg.norm(np.stack([ax, y, p[:, 2]], 1) - j['shL'], axis=1), 0, 1); d += .011 * ua * ss(.05, .09, t) * ss(.2, .17, t); return p + n * d[:, None]

def garment(b, kind, staff=False):
    W = b.W; F = [tuple(int(i) for i in f) for f in b.F]; j = b.j; tor = W[:, 0] + W[:, 1]; ua = W[:, 3] + W[:, 6]; th = W[:, 9] + W[:, 12]; sh = W[:, 10] + W[:, 13]
    if kind == 'top': ok = (tor + ua > .45) | (W[:, 2] < .6) & (tor > .2)
    else: ok = (W[:, 0] + th + sh > .4) & (np.abs(b.p[:, 0]) < .4) & (b.p[:, 1] < 1.2)
    ok &= np.isin(np.arange(len(b.p)), np.unique(b.F)); G = [f for f in F if ok[list(f)].all()]
    p, G, A, use = compact(padded(b, b.p, 0 if staff else 1) if kind == 'top' else b.p, G, {'W': W}); L = lap(G, len(p)); B = np.zeros(len(p), bool); B[boundary(G)] = 1
    N = normals(p, G); q = p.copy()
    if kind == 'top':
        for _ in range(26): q = np.where(B[:, None], q, .45 * q + .55 * (L @ q))
        N = normals(q, G); s = np.clip((1.5 - q[:, 1]) / .3, 0, 1); slv = A['W'][:, 3] + A['W'][:, 6]
        ease = (.012 + .024 * s) if staff else (.012 + .03 * s); q = q + N * (ease * (1 - slv) + (.021 if staff else .025) * slv)[:, None]
    else:
        for _ in range(40 if not staff else 14): q = np.where(B[:, None], q, .45 * q + .55 * (L @ q))
        N = normals(q, G); low = np.clip((1.0 - q[:, 1]) / .3, 0, 1); q = q + N * ((.008 + .03 * low) if not staff else (.008 + .02 * low))[:, None]
        if not staff: c = np.array([.135, 0, .005]); s = np.sign(q[:, 0]); q[:, 0] += np.clip((.92 - q[:, 1]) / .3, 0, 1) * (q[:, 0] - s * .15) * .28; q[:, 2] += np.clip((.92 - q[:, 1]) / .3, 0, 1) * (q[:, 2] - .01) * .2
    q, G, A = subdivide(q, G, A, 2)
    if kind == 'top':
        d = norm(j['elL'] - j['shL']); lu = np.linalg.norm(j['elL'] - j['shL']); cut = .80 if not staff else .74
        q, G, A = clip(q, G, A, lambda x: ((np.stack([np.abs(x[:, 0]), x[:, 1], x[:, 2]], 1) - j['shL']) @ d) - lu * cut)
        q, G, A = clip(q, G, A, lambda x: .93 + .012 * np.cos(np.arctan2(x[:, 0], x[:, 2]) * 2) - x[:, 1] if not staff else .985 - x[:, 1])
        nk = (lambda x: x[:, 1] - 1.60 - .3 * np.clip(np.hypot(x[:, 0], x[:, 2] - .0) - .078, 0, 1) + np.clip(.075 - np.abs(x[:, 0]), 0, 1) * np.clip(x[:, 2] / .04, 0, 1) * 1.15) if not staff else (lambda x: x[:, 1] - 1.655 + .15 * np.clip(x[:, 2], 0, .1))
        q, G, A = clip(q, G, A, nk)
    else:
        q, G, A = clip(q, G, A, lambda x: x[:, 1] - (1.075 if not staff else 1.09))
        if staff: q, G, A = clip(q, G, A, lambda x: .1 - x[:, 1])
        else: q, G, A = clip(q, G, A, lambda x: .605 - x[:, 1])
    A['rest'] = q.copy(); return q, G, A

def simulate(b, layers, frames=46, settle=34, pads=1.0, quality=7):
    """layers: list of (name, p, G, W, settings). Sim one over the other. Returns posed vertices."""
    sc = bpy.context.scene; sc.frame_start = 1; sc.frame_end = frames + settle; res = {}
    Fb = [tuple(int(i) for i in f) for f in b.F]; bp = padded(b, b.p, pads)
    col = rig.mesh('body', bp, Fb); col.shape_key_add(name='Basis'); K = 12
    for k in range(1, K + 1):
        s = col.shape_key_add(name=f'k{k}'); s.data.foreach_set('co', rig.skin(b, bp, b.W, k / K).astype(np.float32).ravel()); fr = lambda i: 4 + (frames - 4) * i / K
        for i, v in ((k - 1, 0), (k, 1), (k + 1, 0)):
            if i <= K: s.value = v; s.keyframe_insert('value', frame=fr(i))
    for sl in getattr(col.data.shape_keys.animation_data.action, 'fcurves', []) or []:
        for kp in sl.keyframe_points: kp.interpolation = 'LINEAR'
    c = col.modifiers.new('c', 'COLLISION'); col.collision.thickness_outer = .0045; col.collision.cloth_friction = 12
    for name, p, G, A, st in layers:
        o = rig.mesh(name, p, G); m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = quality; s.mass = st.get('mass', .22); s.tension_stiffness = st.get('ten', 18); s.compression_stiffness = st.get('com', 14); s.shear_stiffness = st.get('shear', 6); s.bending_stiffness = st.get('bend', .06); s.tension_damping = 6; s.compression_damping = 6; s.shear_damping = 5; s.bending_damping = .6; s.air_damping = 1.2
        q = m.collision_settings; q.distance_min = .004; q.use_self_collision = True; q.self_distance_min = .0035; q.collision_quality = 3; q.self_friction = 6
        if st.get('pin') is not None:
            g = o.vertex_groups.new(name='pin'); 
            for i in np.nonzero(st['pin'] > .01)[0]: g.add([int(i)], float(st['pin'][i]), 'REPLACE')
            s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
            # Pinned waistbands ride the pelvis, which does not move between the two poses.
        for f in range(1, sc.frame_end + 1): sc.frame_set(f)
        out = rig.verts(o, True); res[name] = out; bpy.data.objects.remove(o)
        w = rig.mesh(name + '_c', out, G); w.modifiers.new('c', 'COLLISION'); w.collision.thickness_outer = .005; w.collision.cloth_friction = 6; w.name = name + '_col'
    return res
