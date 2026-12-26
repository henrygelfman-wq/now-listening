"""Vectorised signed-distance sculpting. Arrays in, arrays out."""
import numpy as np
from skimage.measure import marching_cubes
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def ss(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def ell(x, y, z, c, r):
    a, b, d = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]; k0 = np.sqrt(a*a + b*b + d*d); k1 = np.sqrt((a/r[0])**2 + (b/r[1])**2 + (d/r[2])**2); return np.where(k1 < 1e-9, -min(r), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
def cone(x, y, z, a, b, ra, rb=None, sq=1.0):
    rb = ra if rb is None else rb; a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; px, py, pz = x - a[0], y - a[1], z - a[2]; t = np.clip((px*d[0] + py*d[1] + pz*d[2]) / d.dot(d), 0, 1); return np.sqrt((px - d[0]*t)**2 + (py - d[1]*t)**2 + ((pz - d[2]*t) / sq)**2) - (ra + (rb - ra) * t)
def box(x, y, z, c, h, r, R=None):
    p = [x - c[0], y - c[1], z - c[2]]
    if R is not None: R = np.asarray(R); p = [R[0, i] * p[0] + R[1, i] * p[1] + R[2, i] * p[2] for i in range(3)]
    q = [np.abs(p[i]) - h[i] + r for i in range(3)]; return np.sqrt(sum(np.maximum(k, 0)**2 for k in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def path(x, y, z, pts, r):
    d = None
    for i in range(len(pts) - 1): r0, r1 = (r, r) if np.isscalar(r) else (r[i], r[i+1]); e = cone(x, y, z, pts[i], pts[i+1], r0, r1); d = e if d is None else np.minimum(d, e)
    return d
def surf(f, lo, hi, cell):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / cell).astype(int) + 1; ax = [(lo[i] + np.arange(n[i]) * cell).astype(np.float32) for i in range(3)]; g = np.meshgrid(*ax, indexing='ij', sparse=False); v = f(*g); p, F, _, _ = marching_cubes(v, 0, spacing=(cell,) * 3); p = p + lo
    for _ in range(2): # settle onto the true surface
        e = cell * .3; d = f(*p.T); G = np.stack([f(p[:, 0] + e, p[:, 1], p[:, 2]) - f(p[:, 0] - e, p[:, 1], p[:, 2]), f(p[:, 0], p[:, 1] + e, p[:, 2]) - f(p[:, 0], p[:, 1] - e, p[:, 2]), f(p[:, 0], p[:, 1], p[:, 2] + e) - f(p[:, 0], p[:, 1], p[:, 2] - e)], 1) / (2 * e); L = np.maximum((G * G).sum(1), .2); p -= (np.clip(d, -cell * .5, cell * .5) / L)[:, None] * G * .9
    return p, F
