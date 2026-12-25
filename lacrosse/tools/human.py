"""Anatomical base body: MakeHuman's CC0 mesh, shaped into an athlete, scaled to yards and posed.

Everything here is offline. It feeds build_player.py, which dresses, sculpts, bakes and exports.
World here is y-up, +z forward, +x the player's left, one unit is a yard.
"""
import gzip, json, os, struct
import numpy as np

DATA = os.environ.get('HUMAN_DATA', os.path.join(os.path.dirname(__file__), 'cache/ara3d-data/package/assets')) + '/'
T = dict(Float32Array=np.float32, Uint32Array=np.uint32, Uint16Array=np.uint16, Int16Array=np.int16, Uint8Array=np.uint8)

def load(name):
    b = open(DATA + name, 'rb').read()
    if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    r = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + r]); o = b[8 + r:]
    return h['meta'], {a['name']: np.frombuffer(o, T[a['type']], a['length'], a['offset']).copy() for a in h['arrays']}

def norm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def rot(axis, a):
    x, y, z = norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])
def quat(R):
    w = np.sqrt(max(0, 1 + R[0,0] + R[1,1] + R[2,2])) / 2
    if w > 1e-3: return np.array([w, (R[2,1]-R[1,2])/(4*w), (R[0,2]-R[2,0])/(4*w), (R[1,0]-R[0,1])/(4*w)])
    i = int(np.argmax(np.diag(R))); j, k = (i+1) % 3, (i+2) % 3; s = np.sqrt(1 + R[i,i] - R[j,j] - R[k,k]) * 2; q = np.zeros(4); q[1+i] = s/4; q[0] = (R[k,j]-R[j,k])/s; q[1+j] = (R[j,i]+R[i,j])/s; q[1+k] = (R[k,i]+R[i,k])/s; return q

BONES = ['pelvis','chest','head','uaL','faL','haL','uaR','faR','haR','thL','shL','ftL','thR','shR','ftR']
def group(n):
    s = 'L' if n.endswith('.L') else 'R' if n.endswith('.R') else ''
    b = n.split('.')[0]
    if b.startswith('upperarm'): return 'ua' + s
    if b.startswith('lowerarm'): return 'fa' + s
    if b.startswith(('wrist', 'finger', 'metacarpal')): return 'ha' + s
    if b.startswith(('upperleg',)): return 'th' + s
    if b.startswith('lowerleg'): return 'sh' + s
    if b.startswith(('foot', 'toe')): return 'ft' + s
    if b.startswith(('pelvis', 'root', 'spine05')): return 'pelvis'
    if b.startswith(('spine', 'clavicle', 'shoulder', 'breast')): return 'chest'
    return 'head'

MACRO = {'muscle': .8, 'weight': .45, 'height': .35, 'prop': .55}
def shape(eth=(.45, .2, .35), age=0.0, **kw):
    """Blend body shapes. Returns raw MakeHuman positions."""
    m = {**MACRO, **kw}; meta, base = load('base.pack'); p = base['positions'].reshape(-1, 3).astype(float).copy()
    tm, ta = load('targets.pack'); idx = ta['idx']; d = [ta[c + 'lo'].astype(np.int64) | (ta[c + 'hi'].astype(np.int64) << 8) for c in 'xyz']
    def add(name, w):
        t = tm['targets'].get(name)
        if t is None: raise KeyError(name)
        if abs(w) < 1e-5: return
        s, n, k = t; i = np.cumsum(idx[s:s+n].astype(np.int64)); D = []
        for c in d: v = np.cumsum(c[s:s+n]) & 0xffff; D.append(np.where(v > 32767, v - 65536, v))
        np.add.at(p, i, np.stack(D, 1) * (k * w))
    ages = [('young', 1 - age), ('old', age)]
    three = lambda v, a: [(a[0], max(0, 1 - 2*v)), (a[1], 1 - abs(2*v - 1)), (a[2], max(0, 2*v - 1))]
    for ag, aw in ages:
        for e, w in zip(('caucasian', 'asian', 'african'), eth): add(f'macrodetails/{e}-male-{ag}', w * aw)
        for mu, w1 in three(m['muscle'], ('minmuscle', 'averagemuscle', 'maxmuscle')):
            for we, w2 in three(m['weight'], ('minweight', 'averageweight', 'maxweight')):
                w = w1 * w2 * aw
                if w < 1e-5: continue
                add(f'macrodetails/universal-male-{ag}-{mu}-{we}', w)
                h = m['height'] * 2 - 1; add(f'macrodetails/height/male-{ag}-{mu}-{we}-{"minheight" if h < 0 else "maxheight"}', w * abs(h))
                q = m['prop'] * 2 - 1; add(f'macrodetails/proportions/male-{ag}-{mu}-{we}-{"uncommonproportions" if q < 0 else "idealproportions"}', w * abs(q))
    for k, w in m.get('extra', {}).items(): add(k, w)
    return p, meta, base, tm

HEIGHT = 1.93  # yards to the crown
def joints(p, meta):
    J = lambda n, e='head': p[meta['joints'][f'{n}____{e}']].mean(0)
    o = {'neck': J('neck01'), 'skull': J('head'), 'pelvis': J('spine05'), 'chest': J('spine03')}
    for s in 'LR': o.update({'sh'+s: J('upperarm01.'+s), 'el'+s: J('lowerarm01.'+s), 'wr'+s: J('wrist.'+s), 'hip'+s: J('upperleg01.'+s), 'kn'+s: J('lowerleg01.'+s), 'an'+s: J('foot.'+s), 'toe'+s: J('toe2-1.'+s), 'mid'+s: J('finger3-1.'+s)})
    return o

class Body:
    def __init__(s, **kw):
        p, meta, base, tm = shape(**kw); s.meta = meta; s.base = base
        body = base['regions'] != 255; k = HEIGHT / (p[body][:, 1].max() - p[body][:, 1].min()); p = p * k; p[:, 1] -= p[body][:, 1].min(); s.scale = k
        s.p = p; s.region = base['regions']; F = base['faceVerts'].reshape(-1, 4); U = base['faceUVs'].reshape(-1, 4); keep = body[F].all(1); s.F = F[keep]; s.FU = U[keep]; s.uv = base['uvs'].reshape(-1, 2)
        s.j = joints(p, meta)
        names = [b['name'] if isinstance(b, dict) else b for b in meta['bones']]; s.bnames = names
        off, wb, wv = base['wOff'], base['wBone'], base['wVal']; W = np.zeros((len(p), len(names))); vi = np.repeat(np.arange(len(p)), np.diff(off)); np.add.at(W, (vi, wb), wv); s.WF = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
        s.W = np.stack([s.WF[:, [i for i, n in enumerate(names) if group(n) == b]].sum(1) for b in BONES], 1)
    def proxy(s, name):
        """Hair, eyes and brows that ride on the body surface."""
        m, a = load(f'proxies/{name}.pack'); r = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); o = a['offsets'].reshape(-1, 3); raw = s.p / s.scale
        sc = np.array([abs(raw[i][ax] - raw[j][ax]) / d for ax, (i, j, d) in enumerate(m['scale'])])
        return dict(p=((raw[r] * w[..., None]).sum(1) + o * sc) * s.scale, F=a['faceVerts'].reshape(-1, 4), FU=a['faceUVs'].reshape(-1, 4), uv=a['uvs'].reshape(-1, 2), meta=m, ref=r[:, 0])

def dqs(p, W, Rs, pivots, ends):
    """Dual-quaternion skinning: bone b turns by Rs[b] about pivots[b], which lands at ends[b]."""
    q = np.stack([quat(R) for R in Rs]); t = np.stack([e - R @ a for R, a, e in zip(Rs, pivots, ends)]); q *= np.where((q @ q[0])[:, None] < 0, -1, 1)
    def mul(a, b): return np.stack([a[...,0]*b[...,0]-a[...,1]*b[...,1]-a[...,2]*b[...,2]-a[...,3]*b[...,3], a[...,0]*b[...,1]+a[...,1]*b[...,0]+a[...,2]*b[...,3]-a[...,3]*b[...,2], a[...,0]*b[...,2]-a[...,1]*b[...,3]+a[...,2]*b[...,0]+a[...,3]*b[...,1], a[...,0]*b[...,3]+a[...,1]*b[...,2]-a[...,2]*b[...,1]+a[...,3]*b[...,0]], -1)
    d = 0.5 * mul(np.concatenate([np.zeros((len(t), 1)), t], 1), q); Q = W @ q; D = W @ d; n = np.linalg.norm(Q, axis=1, keepdims=True); Q /= n; D /= n; c = Q * [1, -1, -1, -1]
    P = np.concatenate([np.zeros((len(p), 1)), p], 1); r = mul(mul(Q, P), c)[:, 1:]; return r + 2 * mul(D, c)[:, 1:]
