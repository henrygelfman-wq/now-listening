"""Dress, bake and export the people in the game.   python build_player.py [player|staff|sticks|all]

Output: src/assets/{player,staff}.bin (three levels of detail), their baked normal and
occlusion maps, three skin albedo maps, and sticks.bin.
"""
import json, os, sys, time
import bpy, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import human as H, rig, cloth as C, gear as G, sdf
from human import BONES
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/assets/'); os.makedirs(OUT, exist_ok=True); CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache/'); os.makedirs(CACHE, exist_ok=True)
DRAFT = '--draft' in sys.argv; RES = 1024 if DRAFT else 2048; CELL = 1.5 if DRAFT else 1.0
PART = dict(jersey=0, shorts=1, shell=2, plastic=3, bars=4, glove=5, face=6, arm=7, pad=8, leg=9, shoe=10, shaft=11, head=12, net=13, hair=14, pants=15, cap=16, hand=17, sock=18, liner=19, strap=20, eye=21, polo=22)
# bones 0..14 as in human.BONES, 15 shaft, 16 stick head, then joints that turn half way
HALF = {('chest','uaL'):17, ('uaL','faL'):18, ('faL','haL'):19, ('chest','uaR'):20, ('uaR','faR'):21, ('faR','haR'):22, ('pelvis','thL'):23, ('thL','shL'):24, ('shL','ftL'):25, ('pelvis','thR'):26, ('thR','shR'):27, ('shR','ftR'):28, ('pelvis','chest'):29, ('chest','head'):30}
BI = {n: i for i, n in enumerate(BONES)}

def skin4(W):
    """Fifteen smooth weights to four influences, using half-turn joints to keep volume at the bends."""
    X = np.zeros((len(W), 31)); X[:, :15] = W
    for (a, b), h in HALF.items(): m = np.minimum(X[:, BI[a]], X[:, BI[b]]); X[:, h] += 2 * m; X[:, BI[a]] -= m; X[:, BI[b]] -= m
    o = np.argsort(-X, 1)[:, :4]; w = np.take_along_axis(X, o, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); return o.astype(np.uint8), q.astype(np.uint8)
def rigid(n, *mix): W = np.zeros((n, 15)); [W.__setitem__((slice(None), BI[b]), w) for b, w in mix]; return W

class Builder:
    def __init__(s, staff):
        s.staff = staff; s.b = H.Body(muscle=.62, weight=.55, prop=.4, age=.25) if staff else H.Body(muscle=.95, weight=.42); s.parts = []; s.R, s.P, s.E, s.jt = rig.pose(s.b); s.skinp = rig.skin(s.b, s.b.p, s.b.W)
    def toJ(s, p, W):
        """Asset pose to the straight-limbed space the animator and the paint shader use."""
        j = s.b.j; dom = np.argmax(W, 1); q = p.copy()
        for sd, sg in (('L', 1), ('R', -1)):
            for bn, fr, at, by in (('ua','UA','sh',0), ('fa','FA','el',1), ('ha','FA','wr',2), ('th','TH','hip',0), ('sh','SH','kn',1), ('ft',None,'an',2)):
                m = dom == BI[bn+sd]; R = np.eye(3) if fr is None else s.jt[fr+sd]; q[m] = (p[m] - s.jt[at+sd]) @ R + s.Jb(bn) * [sg, 1, 1]
        return q
    def Jb(s, bn):
        j = s.b.j; n = np.linalg.norm; ua, fa, th, sh = n(j['shL']-j['elL']), n(j['elL']-j['wrL']), n(j['hipL']-j['knL']), n(j['knL']-j['anL']); S, Hh = j['shL'], j['hipL']
        return dict(ua=np.array([S[0], S[1], 0]), fa=np.array([S[0], S[1]-ua, 0]), ha=np.array([S[0], S[1]-ua-fa, 0]), th=np.array([Hh[0], Hh[1], 0]), sh=np.array([Hh[0], Hh[1]-th, 0]), ft=np.array([Hh[0], Hh[1]-th-sh, 0]))[bn]
    def add(s, name, part, p, F, W, tris, rest=None, uv=None, FU=None, boost=1.0, bake=True, occ=True):
        """tris: triangle budget for each level of detail."""
        s.parts.append(dict(name=name, part=PART[part], p=np.asarray(p, float), F=[tuple(int(i) for i in f) for f in F], W=W, rest=s.toJ(p, W) if rest is None else rest, tris=tris, uv=uv, FU=FU, boost=boost, bake=bake, occ=occ))
    def body(s, name, part, mask, tris, sub=2, boost=1.0, grow=None):
        """A piece of skin, with its photographic UVs."""
        b = s.b; ok = mask(b.p, b.W); k = ok[b.F].all(1); F, FU = b.F[k], b.FU[k]; o = rig.mesh(name, s.skinp, F, b.uv, FU); u = np.unique(F); 
        for i in range(15): a = o.data.attributes.new(f'w{i}', 'FLOAT', 'POINT'); a.data.foreach_set('value', b.W[:, i].astype(np.float32))
        import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
        m = o.modifiers.new('s', 'SUBSURF'); m.levels = sub; rig.only(o); bpy.ops.object.modifier_apply(modifier='s'); p = rig.verts(o); n = len(p); W = np.zeros((n, 15))
        for i in range(15): v = np.empty(n, np.float32); o.data.attributes[f'w{i}'].data.foreach_get('value', v); W[:, i] = v
        L = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', L); F = rig.faces(o); bpy.data.objects.remove(o); W = np.maximum(W, 0); W /= W.sum(1, keepdims=True)
        if grow is not None: p = grow(p, s.toJ(p, W), C.normals(p, F), W)
        L = L.reshape(-1, 2); i = 0; FU2 = []
        for f in F: FU2.append(tuple(range(i, i + len(f)))); i += len(f)
        s.add(name, part, p, F, W, tris, uv=L, FU=FU2, boost=boost); return p, F, W

    # ---- wardrobe ----
    def dress(s):
        b, j, st = s.b, s.b.j, s.staff; f = CACHE + ('staff' if st else 'player') + '.npz'
        if not os.path.exists(f):
            S = C.garment(b, 'bot', st, quads=8000 if st else 6000); T = C.garment(b, 'top', st, quads=10000); pin = np.clip((S[0][:, 1] - 1.05) / .02, 0, 1)
            r = C.simulate(b, [('low', *S, dict(mass=.2 if st else .17, bend=.02 if st else .008, pin=pin)), ('top', *T, dict(mass=.17, bend=.006 if st else .004))], pads=0 if st else 1)
            np.savez(f, lp=r['low'], lr=S[2]['rest'], lw=S[2]['W'], lf=np.array(S[1]), tp=r['top'], tr=T[2]['rest'], tw=T[2]['W'], tf=np.array(T[1]))
            for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        D = np.load(f)
        for nm, part, a, tr in (('low', 'pants' if st else 'shorts', 'l', (4600, 1500, 420)), ('top', 'polo' if st else 'jersey', 't', (7800, 2300, 620))):
            F = [tuple(q) for q in D[a+'f']]; P0, R0, W0 = relax(D[a+'p'], D[a+'r'], np.maximum(0, D[a+'w']), F, a == 't', st, b); p, F, A = C.subdivide(P0, F, dict(rest=R0, W=W0), 2); W = A['W'] / A['W'].sum(1, keepdims=True); rest = A['rest']
            # turn the hems in so the cloth has an edge
            e = {}; 
            for q in F:
                for u, w in zip(q, q[1:] + q[:1]): e.setdefault((min(u, w), max(u, w)), []).append((u, w))
            B = [v[0] for v in e.values() if len(v) == 1]; bv = np.unique(np.array(B)); n = C.normals(p, F); ctr = {}
            nb = {}; [nb.setdefault(u, set()).add(w) or nb.setdefault(w, set()).add(u) for q in F for u, w in zip(q, q[1:] + q[:1]) if u in set() or True]
            inn = np.array([np.mean([p[k] for k in nb[i] if k not in set(bv[:0])], 0) - p[i] for i in bv]); inn /= np.linalg.norm(inn, axis=1, keepdims=True) + 1e-9; m = len(p); idx = {v: m + i for i, v in enumerate(bv)}
            p = np.concatenate([p, p[bv] - n[bv] * .0040 + inn * .003]); rest = np.concatenate([rest, rest[bv]]); W = np.concatenate([W, W[bv]])
            for u, w in B: F += [(w, u, idx[u], idx[w])]
            s.add(nm, part, p, F, W, tr, rest=rest, boost=1.0)
    def lookupW(s, p): u = np.unique(s.b.F); d, i = cKDTree(s.skinp[u]).query(p, 6); w = 1 / (d + .004)**2; w /= w.sum(1, keepdims=True); return (s.b.W[u][i] * w[..., None]).sum(1)
    def surf(s, f, lo, hi, cell): return sdf.surf(f, lo, hi, cell * CELL)
    def player(s):
        b, jt = s.b, s.jt; lo, hi = (-.15, 1.64, -.14), (.15, 2.0, .27)
        s.dress()
        s.body('face', 'face', lambda p, W: (p[:, 1] > 1.455) & (W[:, 3] + W[:, 6] < .12) & (p[:, 1] < 1.90), (4200, 1000, 260), 2, 1.7)
        q = b.proxy('eyes_low-poly'); s.add('eyes', 'eye', q['p'], q['F'], rigid(len(q['p']), ('head', 1)), (170, 90, 0), uv=q['uv'], FU=q['FU'], boost=1.6, bake=False)
        for nm, part, f, tr, cell, bo in (('shell', 'shell', G.shell, (6500, 1700, 420), .0016, 1.25), ('liner', 'liner', G.liner, (900, 260, 60), .003, .4), ('visor', 'plastic', G.visor, (900, 220, 70), .0016, 1), ('chin', 'plastic', G.chin, (1100, 260, 70), .0016, 1), ('strap', 'strap', G.strap, (700, 120, 0), .0016, .8)):
            p, F = s.surf(f, lo, hi, cell); s.add(nm, part, p, F, rigid(len(p), ('head', 1)), tr, boost=bo, bake=nm != 'strap')
        for i, L in enumerate(G.bars()): s.tube(f'bar{i}', 'bars', L, .0034, [(18, 6), (9, 4), (5, 3) if i in (1, 3, 5, 6) else None], rigid(1, ('head', 1)))
        p, F = s.surf(lambda x, y, z: G.flow(x, y, z), (-.12, 1.56, -.17), (.12, 1.76, -.02), .0016); W = rigid(len(p), ('head', 1)); k = np.clip((1.72 - p[:, 1]) / .14, 0, 1) * .45; W[:, 2] = 1 - k; W[:, 1] = k; s.add('flow', 'hair', p, F, W, (1500, 420, 0))
        s.body('arms', 'arm', lambda p, W: ((W[:, 3] + W[:, 4] + W[:, 5] + W[:, 6] + W[:, 7] + W[:, 8]) > .8) & (np.abs(p[:, 0]) > .30) & (np.linalg.norm(np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1) - b.j['wrL'], axis=1) > .0) & (W[:, 5] + W[:, 8] < .6), (1900, 560, 170), 2, 1.1)
        s.body('legs', 'leg', lambda p, W: (p[:, 1] < .74) & (p[:, 1] > .36), (1900, 560, 200), 2, 1.0, lambda p, r, n, W: p - n * (.016 * np.clip((r[:, 1] - .575) / .07, 0, 1))[:, None])
        def sock(p, r, n, W): a = np.arctan2(r[:, 0] - np.sign(r[:, 0]) * s.Jb('th')[0], r[:, 2]); y = r[:, 1]; t = np.clip((.405 - y) / .012, 0, 1); return p + n * (.0048 * np.minimum(1, t * 3) + .0010 * np.cos(a * 46) * t + .0022 * np.exp(-((y - .392) / .006)**2) + .0016 * C_ridge(y) * np.clip((.2 - y) / .08, 0, 1))[:, None]
        s.body('socks', 'sock', lambda p, W: (p[:, 1] < .47) & (p[:, 1] > .045) & (p[:, 2] < .055), (1300, 420, 150), 3, 1.0, sock); P = s.parts[-1]; shin = lambda x: np.where(x[:, 0] > 0, ((x - jt['knL']) @ jt['SHL'])[:, 1], ((x - jt['knR']) @ jt['SHR'])[:, 1]) + s.Jb('sh')[1] - .408; q, F, A = C.clip(P['p'], P['F'], dict(W=P['W'], r=P['rest']), shin); P.update(p=q, W=A['W'], rest=s.toJ(q, A['W']), F=[tuple(int(i) for i in f) for f in F], uv=None, FU=None)
        s.feet(True); s.gloves()
        el = np.linalg.norm(b.j['shL'] - b.j['elL'])
        for sd in 'LR':
            A, B, D = jt['sh'+sd], jt['el'+sd], jt['wr'+sd]; P0 = B + (A - B) / np.linalg.norm(A - B) * .088; P1 = B + (D - B) / np.linalg.norm(D - B) * .098; out = H.norm(B - (A + D) / 2); mid = B - out * .004
            def pad(x, y, z):
                d = sdf.path(x, y, z, [P0, mid, P1], [.0585, .058, .049]); u = (x - B[0]) * out[0] + (y - B[1]) * out[1] + (z - B[2]) * out[2]; ax = H.norm(P0 - P1); t = (x - B[0]) * ax[0] + (y - B[1]) * ax[1] + (z - B[2]) * ax[2]
                cap = sdf.ell(x - (B + out * .030)[0], y - (B + out * .030)[1], z - (B + out * .030)[2], (0, 0, 0), (.047, .047, .047)); d = sdf.smin(d, cap, .012); d = d - .0040 * sdf.ss(.001, -.001, np.abs(np.mod(t + .5, .034) - .017) - .0145) * sdf.ss(.004, .014, u)
                for c, ps, pn in ((A - B, P0, 1), (D - B, P1, 1)): nn = H.norm(c); e = (x - ps[0]) * nn[0] + (y - ps[1]) * nn[1] + (z - ps[2]) * nn[2]; d = sdf.smax(d, e, .006); d = d - .002 * sdf.ss(.001, -.001, np.abs(e + .010) - .006)
                return d
            c = B; p, F = s.surf(pad, c - .16, c + .16, .0024); s.add('pad' + sd, 'pad', p, F, s.lookupW(p), (900, 280, 80))
    def gloves(s):
        for sd, sg in (('L', 1), ('R', -1)):
            p, F = s.surf(G.glove, (-.085, -.14, -.085), (.085, .13, .085), .0014); t = np.clip((p[:, 1] - .0) / .07, 0, 1); t = t * t * (3 - 2 * t) * .62; p = p * [sg, 1, 1]; F = F if sg > 0 else F[:, ::-1]
            s.add('glove' + sd, 'glove', p @ s.jt['FA'+sd].T + s.jt['wr'+sd], F, rigid(len(p), ('ha'+sd, 1 - t), ('fa'+sd, t)), (3200, 820, 210), rest=p + s.Jb('ha') * [sg, 1, 1], boost=1.2)
    def feet(s, studs):
        for sd, sg in (('L', 1), ('R', -1)):
            an = s.jt['an'+sd]; f = G.cleat if studs else G.sneaker; p, F = s.surf(f, (-.078, -.004, -.09), (.088, .175, .23), .0015); p = p * [sg, 1, 1]; F = F if sg > 0 else F[:, ::-1]; k = np.clip((p[:, 1] - .07) / .08, 0, 1) * .55
            s.add('shoe' + sd, 'shoe', p + [an[0], s.b.j['anL'][1] * 0 + an[1] - s.b.j['anL'][1], an[2]], F, rigid(len(p), ('ft'+sd, 1 - k), ('sh'+sd, k)), (2200, 600, 160), rest=p + [s.Jb('ft')[0] * sg, 0, 0])
    def staffers(s):
        s.dress(); s.body('face', 'face', lambda p, W: (p[:, 1] > 1.46) & (W[:, 3] + W[:, 6] < .12), (5200, 1300, 340), 2, 1.8)
        q = s.b.proxy('eyes_low-poly'); s.add('eyes', 'eye', q['p'], q['F'], rigid(len(q['p']), ('head', 1)), (170, 90, 0), uv=q['uv'], FU=q['FU'], boost=1.6, bake=False)
        s.body('arms', 'arm', lambda p, W: ((W[:, 3] + W[:, 4] + W[:, 5] + W[:, 6] + W[:, 7] + W[:, 8]) > .8) & (np.abs(p[:, 0]) > .30), (5200, 1200, 300), 1, 1.2); s.feet(False)
        p, F = s.surf(G.cap, (-.13, 1.80, -.10), (.13, 1.99, .29), .0016); s.add('cap', 'cap', p, F, rigid(len(p), ('head', 1)), (1500, 420, 130))
        p, F = s.surf(G.crop, (-.12, 1.72, -.10), (.12, 1.95, .19), .0016); s.add('crop', 'hair', p, F, rigid(len(p), ('head', 1)), (1500, 420, 130))
    def tube(s, name, part, L, r, lods, W):
        s.parts.append(dict(name=name, part=PART[part], tube=(np.asarray(L), r), lods=lods, W=W, bake=False))

def relax(p, r, W, F, top, staff, b):
    """Hems become fair curves, and the cloth hangs across the seat instead of clinging to it."""
    p, r, W = p.copy(), r.copy(), W.copy(); nb = {}; cnt = {}
    for q in F:
        for u, w in zip(q, q[1:] + q[:1]): nb.setdefault(u, set()).add(w); nb.setdefault(w, set()).add(u); k = (min(u, w), max(u, w)); cnt[k] = cnt.get(k, 0) + 1
    B = {}
    for (u, w), c in cnt.items():
        if c == 1: B.setdefault(u, []).append(w); B.setdefault(w, []).append(u)
    bi = np.array([k for k, v in B.items() if len(v) == 2]); bn = np.array([B[k] for k in bi])
    for a in (p, r):
        for _ in range(12): a[bi] = .5 * a[bi] + .25 * (a[bn[:, 0]] + a[bn[:, 1]])
    L = C.lap(F, len(p)); m = np.clip((1.12 - r[:, 1]) / .08, 0, 1) * np.clip((r[:, 1] - .80) / .05, 0, 1) * np.clip((-.035 - r[:, 2]) / .03, 0, 1) * np.clip((.13 - np.abs(r[:, 0])) / .05, 0, 1); hold = np.zeros(len(p), bool); hold[bi] = True; m[hold] = 0; m = m[:, None] * .7
    for _ in range(140): q = p + m * (L @ p - p); q[:, 2] = np.minimum(q[:, 2], p[:, 2] + .0002); p = q
    # the simulated drop is smoothed round the collar and under the arms, where thin cloth likes to fold through itself
    q0 = rig.skin(b, r, W / W.sum(1, keepdims=True)); D = p - q0; S = D.copy()
    for _ in range(160): S = .4 * S + .6 * (L @ S)
    if top: neck = np.clip((.150 - np.hypot(r[:, 0], r[:, 2] - .004)) / .035, 0, 1) * (r[:, 1] > 1.40); pit = np.clip(1.3 - np.linalg.norm((np.stack([np.abs(r[:, 0]), r[:, 1], r[:, 2]], 1) - (b.j['shL'] + [-.015, -.115, 0])) / [.075, .085, .10], axis=1), 0, .3) / .3 * .85; k = np.maximum(neck, pit)[:, None]; p = p + k * (S - D)
    if top: # the shirt follows the hips, hardly the legs
        t = W[:, 9] + W[:, 12] + W[:, 10] + W[:, 13]; W[:, 0] += t * .35; W[:, 9:15] *= .65
        for _ in range(12): W = .5 * W + .5 * (L @ W)
    return p, r, W
def soften(P, a):
    """Cloth and skin move against each other, so their contact shadows are kept soft and never black."""
    low = {0: .42, 1: .42, 15: .4, 22: .42, 6: .3, 7: .6, 9: .6, 18: .55}.get(P['part'])
    if low is None: return a
    L = C.lap(P['F'], len(P['p']))
    for _ in range(25 if P['part'] in (0, 1, 15, 22) else 8): a = .4 * a + .6 * (L @ a)
    return low + (1 - low) * np.clip(a, 0, 1)
def C_ridge(y): return np.sin(y * 260) * .5
def tube(L, r, seg, rad):
    t = np.linspace(0, len(L) - 1, seg + 1); q = np.stack([np.interp(t, np.arange(len(L)), L[:, i]) for i in range(3)], 1); T = np.gradient(q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0, 0, 1.]) if abs(T[:, 2]).mean() < .7 else np.array([0, 1., 0]); X = np.cross(T, up); X /= np.linalg.norm(X, axis=1, keepdims=True); Y = np.cross(T, X); p, n = [], []
    for i in range(seg + 1):
        for k in range(rad): a = k / rad * 2 * np.pi; v = X[i] * np.cos(a) + Y[i] * np.sin(a); p.append(q[i] + v * r); n.append(v)
    F = [(i*rad + k, i*rad + (k+1) % rad, (i+1)*rad + (k+1) % rad) for i in range(seg) for k in range(rad)] + [(i*rad + k, (i+1)*rad + (k+1) % rad, (i+1)*rad + k) for i in range(seg) for k in range(rad)]; p, n = np.array(p), np.array(n); f = np.array(F); c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); 
    if (c * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    return p, f, n

# ---- meshes to maps ----
def tri(o): rig.only(o); m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
def decimate(o, n):
    tri(o); c = len(o.data.polygons)
    if n < c: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / c; m.use_collapse_triangulate = True; rig.only(o); bpy.ops.object.modifier_apply(modifier='d')
def copy(o, name): m = o.data.copy(); q = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(q); return q
def loops(o, layer): a = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers[layer].data.foreach_get('uv', a); return a.reshape(-1, 2)

def chart(o):
    """Few, large charts: faces grouped by the general way they face, small scraps folded into their neighbours, then unwrapped."""
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    F = np.array(rig.faces(o)); p = rig.verts(o); c = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]]); ar = np.linalg.norm(c, axis=1) + 1e-12; n = c.copy(); e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); fi = np.tile(np.arange(len(F)), 3); k = e[:, 0].astype(np.int64) * len(p) + e[:, 1]; od = np.argsort(k, kind='stable'); k, fi2 = k[od], fi[od]; same = np.nonzero(k[1:] == k[:-1])[0]; a, b = fi2[same], fi2[same + 1]; M = len(F); A = sp.coo_matrix((np.ones(2 * len(a)), (np.r_[a, b], np.r_[b, a])), (M, M)).tocsr()
    for _ in range(5): n = n + A @ n
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; ax = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float) @ np.linalg.qr(np.array([[1, .13, .07], [.02, 1, -.11], [-.05, .09, 1]]))[0]; lab = np.argmax(n @ ax.T, 1)
    def comps(): sm = lab[a] == lab[b]; return connected_components(sp.coo_matrix((np.ones(sm.sum()), (a[sm], b[sm])), (M, M)), directed=False)[1]
    for _ in range(14): # fold scraps
        cc = comps(); area = np.bincount(cc, ar); tot = ar.sum(); small = area[cc] < tot * .012
        if not small.any(): break
        x, y = np.r_[a, b], np.r_[b, a]; m = small[x] & (cc[x] != cc[y]); 
        if not m.any(): break
        key = cc[x[m]] * 6 + lab[y[m]]; w = np.bincount(key, minlength=(cc.max() + 1) * 6).reshape(-1, 6); best = w.argmax(1); has = w.sum(1) > 0; sel = small & has[cc]; lab[sel] = best[cc[sel]]
    ed = {}; 
    for q, x, y in zip(k[same], a, b):
        if lab[x] != lab[y]: ed[int(q)] = 1
    for q in o.data.edges: u, v = sorted(q.vertices); q.use_seam = (u * len(p) + v) in ed
    rig.only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.0); bpy.ops.object.mode_set(mode='OBJECT'); cc = comps(); L = loops(o, 'atlas').reshape(-1, 3, 2).astype(float); d1, d2 = L[:, 1] - L[:, 0], L[:, 2] - L[:, 0]; ua = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]); n_ = cc.max() + 1; k_ = np.sqrt(np.bincount(cc, ar, n_) / np.maximum(np.bincount(cc, ua, n_), 1e-9)); big = np.bincount(cc, minlength=n_) >= 12; L = L * np.minimum(k_, 60)[cc][:, None, None] * np.where(big, 1, .5)[cc][:, None, None]; o.data.uv_layers['atlas'].data.foreach_set('uv', L.astype(np.float32).ravel()); print('chart', o.name, comps().max() + 1)

def build(kind):
    rig.reset(); t0 = time.time(); s = Builder(kind == 'staff'); s.staffers() if s.staff else s.player(); log = lambda *a: print('##', round(time.time() - t0), *a, flush=True); log('sculpted'); sc = bpy.context.scene
    hi, low = [], []
    for P in s.parts:
        if 'tube' in P: continue
        h = rig.mesh('hi_' + P['name'], P['p'], P['F'], P['uv'], P['FU']); hi.append(h); l = copy(h, 'l0_' + P['name']); P['hi'] = h; P['l'] = [l]; decimate(l, P['tris'][0])
    log('decimated', sum(len(P['l'][0].data.polygons) for P in s.parts if 'l' in P))
    # ambient occlusion on the sculpts themselves, everything shading everything
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 12 if DRAFT else 48; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .16; lows = [P['l'][0] for P in s.parts if 'l' in P]
    for o in lows: o.hide_render = True
    occ = []
    for P in s.parts:
        if 'tube' in P: p, f, n = tube(*P['tube'], 18, 5); occ.append(rig.mesh('occ', p, f))
    for P in s.parts:
        if 'hi' not in P: continue
        h = P['hi']; a = h.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); h.data.color_attributes.active_color = a; h.data.materials.append(rig.material('m', (.8, .8, .8)))
        rig.only(h); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); v = np.empty(len(h.data.vertices) * 4, np.float32); a.data.foreach_get('color', v); P['ao'] = soften(P, v.reshape(-1, 4)[:, 0])
    for o in occ: bpy.data.objects.remove(o)
    log('occlusion')
    # unwrap: skin keeps its photographic layout, everything else is projected, then all of it is packed together
    for P in s.parts:
        if 'l' not in P: continue
        o = P['l'][0]; me = o.data
        if P['uv'] is not None: me.uv_layers[0].name = 'photo'; a = me.uv_layers.new(name='atlas', do_init=True)
        else: a = me.uv_layers.new(name='atlas')
        me.uv_layers.active = me.uv_layers['atlas']; a.active_render = True
        if P['uv'] is None and P['bake']:
            chart(o)
    J = [P for P in s.parts if 'l' in P and (P['bake'] or P['uv'] is not None)]
    for o in sc.objects: o.select_set(False)
    for P in J: P['l'][0].select_set(True)
    bpy.context.view_layer.objects.active = J[0]['l'][0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for P in J:
        if P['uv'] is None: continue
        o = P['l'][0]; F = np.array(rig.faces(o)); p = rig.verts(o); A3 = np.linalg.norm(np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]]), axis=1).sum(); L = loops(o, 'atlas').reshape(-1, 3, 2); a_, b_ = L[:, 1] - L[:, 0], L[:, 2] - L[:, 0]; k_ = np.sqrt(A3 / max(1e-9, np.abs(a_[:, 0] * b_[:, 1] - a_[:, 1] * b_[:, 0]).sum())); o.data.uv_layers['atlas'].data.foreach_set('uv', (L * k_).ravel())
    for P in J: l = P['l'][0].data.uv_layers['atlas']; u = loops(P['l'][0], 'atlas') * P['boost']; l.data.foreach_set('uv', u.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0035); bpy.ops.object.mode_set(mode='OBJECT'); log('packed')
    # every texel takes its normal and occlusion from the nearest sculpted surface facing the same way
    from scipy.ndimage import distance_transform_edt
    N = np.zeros((RES, RES, 3), np.float32); A = np.ones((RES, RES), np.float32); cov = np.zeros((RES, RES), bool)
    for P in J:
        o = P['l'][0]; ua = loops(o, 'atlas'); vi = np.empty(len(ua), np.int32); o.data.loops.foreach_get('vertex_index', vi); tl = np.arange(len(ua)).reshape(-1, 3); T, BC = raster(np.stack([ua[:, 0], 1 - ua[:, 1]], 1), tl, RES); m = T >= 0; w = BC[m]; w = np.clip(w, 0, 1); w /= w.sum(1, keepdims=True); w = w[..., None]; nl = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('normal', nl); nl = nl.reshape(-1, 3); v = vi[tl[T[m]]]; pos = (rig.verts(o)[v] * w).sum(1); nn = (nl[v] * w).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        h = P['hi']; hp = rig.verts(h); hn = np.empty(len(hp) * 3, np.float32); h.data.vertices.foreach_get('normal', hn); hn = hn.reshape(-1, 3)
        if P['part'] in (2, 3): Lh = C.lap(P['F'], len(hp)); [hn.__setitem__(slice(None), .35 * hn + .65 * (Lh @ hn)) for _ in range(6)]; hn /= np.linalg.norm(hn, axis=1, keepdims=True) + 1e-9
        K = .010; d, i = cKDTree(np.concatenate([hp, hn * K], 1)).query(np.concatenate([pos, nn * K], 1), 4, workers=-1); q = 1 / (d + 3e-4)**2; q /= q.sum(1, keepdims=True); r = (hn[i] * q[..., None]).sum(1); N[m] = r / (np.linalg.norm(r, axis=1, keepdims=True) + 1e-9); A[m] = (P['ao'][i] * q).sum(1); cov |= m
    ix = distance_transform_edt(~cov, return_distances=False, return_indices=True); N = N[ix[0], ix[1]] * .5 + .5; A = A[ix[0], ix[1]]; Image.fromarray((np.clip(N, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + kind + '_n.webp', quality=90, method=6); Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(OUT + kind + '_ao.webp', quality=82, method=6); log('baked')
    albedo(s, J, kind); log('skin')
    # lighter levels keep the same atlas
    for P in s.parts:
        if 'l' in P:
            for k in (1, 2):
                if not P['tris'][k]: P['l'].append(None); continue
                o = copy(P['l'][k-1] if k == 2 and P['l'][1] else P['l'][0], f"l{k}_{P['name']}"); decimate(o, P['tris'][k]); P['l'].append(o)
    save(s, kind); log('saved'); return s

def raster(uv, tris_uv, res):
    """Which triangle, and where in it, lands on every texel."""
    T = np.full((res, res), -1, np.int32); BC = np.zeros((res, res, 3), np.float32); Q = uv[tris_uv] * res
    for i, q in enumerate(Q):
        x0, y0 = np.maximum(0, np.floor(q.min(0) - 1.5)).astype(int); x1, y1 = np.minimum(res - 1, np.ceil(q.max(0) + 1.5)).astype(int); X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a, b, c = q; d = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1])
        if abs(d) < 1e-9: continue
        l0 = ((b[1]-c[1])*(X-c[0]) + (c[0]-b[0])*(Y-c[1])) / d; l1 = ((c[1]-a[1])*(X-c[0]) + (a[0]-c[0])*(Y-c[1])) / d; L = np.stack([l0, l1, 1 - l0 - l1], -1); mn = L.min(-1); size = np.sqrt(abs(d)) + 1e-6; m = mn > -1.6 / size; old = T[y0:y1+1, x0:x1+1]; ob = BC[y0:y1+1, x0:x1+1]; m &= (old < 0) | (mn > ob.min(-1)); old[m] = i; ob[m] = L[m]
    return T, BC
def samp(im, uv): h, w = im.shape[:2]; x = np.clip(uv[..., 0] * w - .5, 0, w - 1.001); y = np.clip((1 - uv[..., 1]) * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); f, g = (x - i)[..., None], (y - j)[..., None]; return (im[j, i] * (1-f) + im[j, i+1] * f) * (1-g) + (im[j+1, i] * (1-f) + im[j+1, i+1] * f) * g
SKINS = [('young_caucasian_male', 'eyes_blue', '#6b4a2c'), ('young_asian_male', 'eyes_brown', '#1a1412'), ('young_african_male', 'eyes_darkbrown', '#0e0b0a')]
def albedo(s, J, kind):
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    b = s.b; tex = [np.array(Image.open(H.DATA + f'textures/skin_{a}.jpg').convert('RGB'), np.float32) / 255 for a, _, _ in SKINS]; eye = [np.array(Image.open(H.DATA + f'textures/{e}.png').convert('RGB'), np.float32) / 255 for _, e, _ in SKINS]
    # eyebrows, flattened to a front view so they can be painted straight on
    br = b.proxy('eyebrows_eyebrow008'); bt = np.array(Image.open(H.DATA + 'textures/eyebrows_eyebrow008.png').convert('RGBA'), np.float32) / 255; R = 512; fu = br['uv'][br['FU']]; fp = br['p'][br['F']][..., :2]; UVb = np.concatenate([fu[:, [0, 1, 2]], fu[:, [0, 2, 3]]]).reshape(-1, 2); Pb = np.concatenate([fp[:, [0, 1, 2]], fp[:, [0, 2, 3]]]).reshape(-1, 2); q = (Pb - [-.08, 1.79]) / [.16, .16]; T, BC = raster(q, np.arange(len(q)).reshape(-1, 3), R); m = T >= 0; brow = np.zeros((R, R)); brow[m] = samp(bt, (UVb.reshape(-1, 3, 2)[T[m]] * BC[m][..., None]).sum(1))[..., 3]
    out = [np.zeros((RES, RES, 3), np.float32) for _ in SKINS]; cov = np.zeros((RES, RES), bool)
    for P in J:
        if P['uv'] is None: continue
        o = P['l'][0]; ua, up = loops(o, 'atlas'), loops(o, 'photo'); tl = np.arange(len(ua)).reshape(-1, 3); vi = np.empty(len(ua), np.int32); o.data.loops.foreach_get('vertex_index', vi); T, BC = raster(np.stack([ua[:, 0], 1 - ua[:, 1]], 1), tl, RES); m = T >= 0; w = BC[m][..., None]; u = (up[tl[T[m]]] * w).sum(1); pos = (rig.verts(o)[vi[tl[T[m]]]] * w).sum(1); cov |= m
        for k in range(3):
            c = samp(eye[k] if P['part'] == PART['eye'] else tex[k], u)
            if P['part'] == PART['face']: g = (pos[:, :2] - [-.08, 1.79]) / .16; ins = ((g > 0) & (g < 1)).all(1) & (pos[:, 2] > .1); al = np.zeros(len(g)); gi = np.clip((g * R).astype(int), 0, R - 1); al[ins] = gaussian_filter(brow, .8)[gi[ins, 1], gi[ins, 0]]; h = np.array([int(SKINS[k][2][i:i+2], 16) for i in (1, 3, 5)]) / 255; c = c * (1 - al[:, None] * .85) + h * al[:, None] * .85
            out[k][m] = c
    ix = distance_transform_edt(~cov, return_distances=False, return_indices=True)
    for k in range(3): a = out[k][ix[0], ix[1]]; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((1024, 1024) if s.staff else (RES, RES), Image.LANCZOS).save(OUT + f'{kind}_skin{k}.webp', quality=82, method=6)

def save(s, kind):
    b = s.b; blob = bytearray(); meta = dict(kind=kind, lods=[], scale=1 / 12000)
    for k in range(3):
        V = dict(p=[], n=[], uv=[], r=[], b=[], w=[]); I = []; base = 0; cnt = {}
        for P in s.parts:
            if 'tube' in P:
                if P['lods'][k] is None: continue
                p, F, n = tube(*P['tube'], *P['lods'][k]); W = np.repeat(P['W'], len(p), 0); uv = np.full((len(p), 2), -1.); rest = p; ao = np.ones(len(p)); idx = F
            else:
                o = P['l'][k]
                if o is None: continue
                vi = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', vi); pv = rig.verts(o); nv = np.empty(len(pv) * 3, np.float32); o.data.vertices.foreach_get('normal', nv); nv = nv.reshape(-1, 3); baked = P['bake'] or P['uv'] is not None; ul = loops(o, 'atlas') if baked else np.full((len(vi), 2), -1.)
                key = np.concatenate([vi[:, None], np.round(ul * 8192).astype(int)], 1); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); v = vi[fi]; p, n, uv = pv[v], nv[v], ul[fi]; idx = inv.reshape(-1, 3); tr = cKDTree(P['p']); d, i = tr.query(p, 4); w = 1 / (d + 1e-4)**2; w /= w.sum(1, keepdims=True); mixv = lambda a: (a[i] * w.reshape(w.shape + (1,) * (a.ndim - 1))).sum(1); W = mixv(P['W']); rest = mixv(P['rest']); ao = mixv(P['ao'])
                if P['uv'] is not None and not P['bake']: pass
            bn, bw = skin4(W); V['p'].append(p); V['n'].append(np.concatenate([n * 127, ao[:, None] * 127], 1)); V['uv'].append(np.where(uv < 0, 65535, np.clip(np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 0, 1) * 65000)); V['r'].append(np.concatenate([rest * 12000, np.full((len(p), 1), P['part'])], 1)); V['b'].append(bn); V['w'].append(bw); I.append(idx + base); base += len(p); cnt[P['name']] = len(idx)
        I = np.concatenate(I).astype(np.uint16 if base < 65535 else np.uint32); L = dict(verts=base, tris=len(I), at={})
        for nm, a, ty in (('p', np.concatenate([np.concatenate(V['p']) * 12000, np.zeros((base, 1))], 1), np.int16), ('n', np.concatenate(V['n']), np.int8), ('uv', np.concatenate(V['uv']), np.uint16), ('r', np.concatenate(V['r']), np.int16), ('b', np.concatenate(V['b']), np.uint8), ('w', np.concatenate(V['w']), np.uint8), ('i', I, I.dtype)):
            while len(blob) % 4: blob.append(0)
            L['at'][nm] = [len(blob), str(np.dtype(ty))]; blob += (np.round(a) if np.issubdtype(a.dtype, np.floating) else a).astype(ty).tobytes()
        meta['lods'].append(L); print(kind, k, 'verts', base, 'tris', len(I), cnt)
    j = b.j; r = lambda v: [round(float(x), 5) for x in v]; meta['J'] = dict(pelvis=r(j['pelvis']), chest=r(j['chest']), neck=r(j['neck']), shoulder=r(j['shL']), hip=r(j['hipL']), **{k: r(s.Jb(v)) for k, v in (('elbow', 'fa'), ('wrist', 'ha'), ('knee', 'sh'), ('ankle', 'ft'))})
    meta['rest'] = {k: r(j[k]) for k in ('shL', 'elL', 'hipL', 'knL')}; meta['fix'] = {}
    for sd, sg in (('L', 1), ('R', -1)):
        for bn, fr, at in (('ua','UA','sh'), ('fa','FA','el'), ('ha','FA','wr'), ('th','TH','hip'), ('sh','SH','kn'), ('ft',None,'an')): R = np.eye(3) if fr is None else s.jt[fr+sd]; t = s.Jb(bn) * [sg, 1, 1] - R.T @ s.jt[at+sd]; meta['fix'][BI[bn+sd]] = r(np.concatenate([R.T, t[:, None]], 1).ravel())
    piv = {('chest','ua'): 'sh', ('ua','fa'): 'el', ('fa','ha'): 'wr', ('pelvis','th'): 'hip', ('th','sh'): 'kn', ('sh','ft'): 'an'}
    meta['half'] = [[h, BI[a], BI[c], r(s.jt[piv[(a.rstrip('LR') if a not in ('pelvis',) else a, c.rstrip('LR'))] + c[-1]] if (a, c) not in (('pelvis','chest'), ('chest','head')) else j['chest'] if c == 'chest' else j['neck'])] for (a, c), h in HALF.items()]
    open(OUT + kind + '.bin', 'wb').write(blob); json.dump(meta, open(OUT + kind + '.json', 'w'), separators=(',', ':'))

def sticks():
    rig.reset(); blob = bytearray(); meta = dict(scale=1/12000, heads={})
    for k in G.HEADS:
        p, F = sdf.surf(lambda x, y, z: G.stickhead(x, y, z, k), (-.16, -.095, -.08), (.16, .40, .055), .0016); h = rig.mesh('h', p, F); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .05; meta['heads'][k] = []
        cu = G.CU[k]
        for n in (3400, 1000, 300):
            o = copy(h, 'l'); decimate(o, n); pv = rig.verts(o); nv = np.empty(len(pv) * 3, np.float32); o.data.vertices.foreach_get('normal', nv); f = np.array(rig.faces(o), np.uint16); L = {}
            for nm, a, ty in (('p', np.concatenate([pv * 12000, np.zeros((len(pv), 1))], 1), np.int16), ('n', np.concatenate([nv.reshape(-1, 3) * 127, np.full((len(pv), 1), 127)], 1), np.int8), ('i', f, np.uint16)):
                while len(blob) % 4: blob.append(0)
                L[nm] = [len(blob), str(np.dtype(ty)), len(a)]; blob += np.round(a).astype(ty).tobytes()
            meta['heads'][k].append(L)
        i = np.linspace(0, 399, 24).astype(int); meta[k] = [[round(float(cu[c][q]), 4) for q in i] for c in range(4)]
    open(OUT + 'sticks.bin', 'wb').write(blob); json.dump(meta, open(OUT + 'sticks.json', 'w'), separators=(',', ':')); print('sticks', len(blob))

if __name__ == '__main__':
    for a in [a for a in sys.argv[1:] if not a.startswith('-')]: sticks() if a == 'sticks' else build(a)
