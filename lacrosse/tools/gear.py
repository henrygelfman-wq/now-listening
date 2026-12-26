"""Lacrosse equipment, sculpted at about a millimetre and a half."""
import numpy as np
from sdf import *

# ---- helmet: head space, centred on the skull at (0, 1.80, .06) ----
C = (0, 1.80, .06)
def _skull(x, y, z, g=0.0):
    a = np.abs(x); d = ell(x, y, z, (0, 1.828, .052), (.1245 + g, .139 + g, .166 + g)); d = smin(d, ell(x, y, z, (0, 1.775, .03), (.117 + g, .1 + g, .138 + g)), .05)
    d = smin(d, box(a, y, z, (.078, 1.735, .075), (.036 + g, .058 + g, .085 + g), .034), .05)               # ear and jaw flank
    return smin(d, cone(a, y, z, (.098, 1.735, .12), (.066, 1.700, .205), .026 + g, .017 + g), .035)          # jaw guard sweeping to the chin
def _face(x, y, z):
    a = np.abs(x); top = 1.852 - 1.2 * a * a; bot = 1.722 + .9 * a * a; s = .102 - .35 * np.maximum(0, z - .17)
    d = np.maximum(np.maximum(y - top, bot - y), a - s); d = smax(smax(y - top, bot - y, .03), a - s, .045); return smax(d, .098 + 1.1 * np.maximum(0, a - .06) * 0 + .35 * (1.79 - y) * 0 - z, .02)
def _slot(a, y, z, p, q, r): return cone(a, y, z, p, q, r, r * .7)
def _up(a, z, g=.001): return 1.828 + .139 * np.sqrt(max(0, 1 - (a / .1245)**2 - ((z - .052) / .166)**2)) + g
def vents(a, y, z):
    v = np.full_like(a, 9.0)
    for P in ([(.038, .150), (.041, .105), (.042, .060)], [(.075, .125), (.080, .080), (.082, .035)], [(.046, .020), (.048, -.020), (.047, -.055)]):
        for (a0, z0), (a1, z1) in zip(P, P[1:]): v = np.minimum(v, cone(a, y, z, (a0, _up(a0, z0), z0), (a1, _up(a1, z1), z1), .0085, .0085))
    v = np.minimum(v, cone(a, y, z, (.128, 1.862, .085), (.128, 1.872, -.005), .0065)); v = np.minimum(v, cone(a, y, z, (.026, 1.80, -.115), (.062, 1.785, -.10), .0085)); return np.minimum(v, cone(a, y, z, (.026, 1.768, -.11), (.060, 1.755, -.095), .0075))
def _quad(u, v, P):
    """Signed distance-ish to a convex polygon in a plane, points counter-clockwise."""
    d = np.full_like(u, -9.0)
    for (a, b), (c, e) in zip(P, P[1:] + P[:1]): n = np.array([e - b, a - c]); n = n / np.hypot(*n); d = np.maximum(d, (u - a) * n[0] + (v - b) * n[1])
    return d
def shell(x, y, z):
    a = np.abs(x); d = _skull(x, y, z); u = z; v = y
    # crown: two hard ridges running front to back with a dropped centre channel, wings outside them
    rid = a - (.030 + .016 * ss(.18, -.05, z)); crown = ss(1.868, 1.892, y); d = d - .0060 * ss(.0015, -.0015, np.abs(rid) - .0075) * crown + .0016 * ss(.002, -.002, rid + .0075) * crown
    wing = _quad(u, v, [(.205, 1.862), (.085, 1.888), (-.075, 1.872), (-.105, 1.905), (.02, 1.99), (.21, 1.99)][::-1]); d = d - .0040 * ss(.0012, -.0012, wing) * ss(.050, .053, a)
    # flank: a blade-like panel from the brow, over the ear, down to the jaw
    blade = _quad(u, v, [(.155, 1.853), (.118, 1.842), (.015, 1.848), (-.068, 1.858), (-.066, 1.846), (.010, 1.832), (.090, 1.822), (.128, 1.80), (.150, 1.826)][::1]); d = d - .0045 * ss(.0012, -.0012, np.abs(y - 1.846 - .10 * np.maximum(0, .02 - z) + .05 * np.maximum(0, z - .06)) - .0075) * ss(.09, .095, a) * ss(-.075, -.07, z) * ss(.165, .16, z)
    jaw = _quad(u, v, [(.205, 1.70), (.205, 1.745), (.12, 1.788), (.088, 1.788), (.070, 1.745), (.105, 1.692)]); d = d - .0045 * ss(.0014, -.0014, np.minimum(jaw, -_quad(u, v, [(.205, 1.70), (.205, 1.745), (.12, 1.788), (.088, 1.788), (.070, 1.745), (.105, 1.692)][::-1]))) * ss(.06, .07, a)
    rear = ss(-.040, -.046, z + .35 * (y - 1.79)) * ss(1.842, 1.837, y); d = d - .0050 * rear
    d = smax(d, 1.6885 + .035 * ss(.06, -.06, z) - y, .005); d = smax(d, -_face(x, y, z), .004); d = smax(d, -_skull(x, y, z, -.0065), .003)
    d = smax(d, -vents(a, y, z), .003)
    sv = np.maximum(cone(a, y, z, (.125, 1.800, .100), (.125, 1.770, .092), .0085, .0065), .07 - a); d = smax(d, -sv, .003)                      # vent in front of the ear
    ear = np.hypot((y - 1.783), (z - .042) / 1.1) - .0185; d = smax(d, -np.maximum(ear, .09 - a), .003)
    d = np.minimum(d, smax(np.maximum(np.abs(_skull(x, y, z) + .001) - .0038, np.maximum(ear - .0075, -ear)), .09 - a, .002))
    for c in ((.118, 1.742, .125), (.121, 1.838, .122), (.114, 1.735, -.02)): d = np.minimum(d, ell(a, y, z, c, (.012, .0062, .0062)))
    return d
def liner(x, y, z):
    a = np.abs(x); d = smax(_skull(x, y, z, -.0075), -_skull(x, y, z, -.017), .004); d = smax(d, -(_face(x, y, z) - .004), .004); d = smax(d, 1.70 + .035 * ss(.06, -.06, z) - y, .006); g = np.minimum(np.abs(np.mod(z + .5, .045) - .0225), np.abs(np.mod(y, .05) - .025)) - .0035; return smax(d, -smax(g, -_skull(x, y, z, -.0145) * -1, .002) * 1.0 - .0, .002) if False else d
def visor(x, y, z):
    a = np.abs(x); r = np.hypot(x / .1235, (z - .045) / .2115); top = 1.868 - (z - .16) * .30 - a * a * 1.35; d = smax((r - 1) * .14, np.abs(y - top) - (.0042 + .004 * ss(.24, .17, z)), .0025); d = smax(d, -_skull(x, y, z, -.004), .002); d = smax(d, .105 + a * .28 - z, .004); lip = smax(np.abs((r - .985) * .16) - .0022, np.abs(y - top) - .0062, .002); d = np.minimum(d, smax(lip, .15 - z, .002))
    slot = box(a, y, z, (.045, 1.86, .222), (.016, .05, .0045), .004); return smax(d, -slot, .002)
def chin(x, y, z):
    a = np.abs(x); r = np.hypot(x, (z - .085) * .70) - .1085; d = smax(np.abs(r) - .0065, np.abs(y - 1.700 - .02 * ss(.06, .11, a)) - (.0175 + .004 * ss(.06, .0, a)), .006); d = smax(d, .15 - z, .004); d = smax(d, -smax(np.abs(y - 1.70) - .0032, .035 - a, .001) - .0, .003)
    cup = ell(x, y, z, (0, 1.692, .176), (.036, .024, .02)); cup = smax(cup, -ell(x, y, z, (0, 1.70, .158), (.034, .026, .024)), .004); return np.minimum(d, cup)
def strap(x, y, z):
    a = np.abs(x); P = [(.094, 1.765, .07), (.082, 1.725, .11), (.058, 1.69, .15), (.026, 1.681, .182)]; Q = [(.096, 1.735, .02), (.086, 1.70, .075), (.058, 1.678, .14), (.026, 1.677, .18)]; return np.minimum(path(a, y, z, P, .0052), path(a, y, z, Q, .0046))
def bars():
    """Centre lines of the cage wire."""
    L = []; bulge = lambda y: .246 + .020 * np.sin(np.clip((1.862 - y) / .17, 0, 1) * np.pi * .72)
    def hoop(y, w=.1225, drop=.004, a1=1.34, z0=.105): t = np.linspace(-a1, a1, 25); return np.stack([np.sin(t) * w / np.sin(a1) * .985, y - (1 - np.cos(t)) * drop + 0 * t, z0 + (bulge(y) - z0) * (np.cos(t) - np.cos(a1)) / (1 - np.cos(a1)) ], 1)
    L += [hoop(1.846, .121, -.004, 1.3, .13), hoop(1.788, .1235, -.012), hoop(1.759, .1225, -.006), hoop(1.732, .120, .002), hoop(1.706, .112, .006)]
    for x in (-.034, .034): yy = np.linspace(1.788, 1.703, 9); L.append(np.stack([x * (1 - .2 * (1.788 - yy) / .085), yy, bulge(yy) - 6.5 * x * x + .0005], 1))
    for x in (-.074, .074): yy = np.linspace(1.846, 1.703, 11); s = (1.846 - yy) / .143; L.append(np.stack([x * (1 - .06 * s), yy, bulge(yy) - 7.0 * x * x - .002], 1))
    return L

# ---- glove: hand space of the left hand, wrist at the origin, fingers down, shaft along x at (y -.083, z -.010) ----
def glove(x, y, z):
    d = cone(x, y, z, (0, .100, .004), (0, .010, .004), .0515, .0445, 1.08); an = np.arctan2(x, z)
    r = np.hypot(x, z / 1.06); base = .0545 + (y - .02) * .085; yy = y - .010 * np.cos(an)                                                      # flared cuff
    band = np.full_like(x, 9.0)
    for lo, hi, t in ((.066, .104, .0085), (.034, .0645, .0080), (.013, .0325, .0070)):                                                          # padded tiers, split into panels round the back
        e = smax(smax(np.abs(r - base) - t, np.maximum(lo - yy, yy - hi), .010), -(np.abs(np.mod(an / np.pi * 180 + 200, 56) - 28) * np.pi / 180 * .055 - .0011), .004); band = np.minimum(band, e)
    under = smax(np.abs(r - base) - .0045, np.maximum(.008 - yy, yy - .1), .004); d = smax(d, y - .095, .006); d = smin(np.minimum(d, under), band, .002); hole = cone(x, y, z, (0, .13, .004), (0, .05, .004), .047, .036, 1.06); d = smax(d, -hole, .004)
    palm = box(x, y, z, (.0, -.036, .003), (.0465, .046, .0245), .021); d = smin(d, palm, .016)
    for row, (yy, zz, h, t) in enumerate(((-.0035, .0255, .0165, .0110), (-.0385, .0285, .0165, .0110))):                                      # back of the hand
        for i, xx in enumerate((-.031, .0, .031)): d = np.minimum(d, box(x, y, z, (xx, yy - .003 * abs(i - 1), zz - .13 * abs(xx)), (.0146, h, t), .0085))
    for i in range(4): # fingers wrap the shaft, a foam block over every bone
        fx = -.0375 + i * .025; k = (.004, 0, .0015, .007)[i]; K = [(fx, -.057, .0285), (fx, -.0955 + k, .0245), (fx, -.1105 + k, -.006), (fx, -.091 + k, -.0315), (fx * .98, -.0665, -.0325)]; f = path(x, y, z, K, [.0135, .0130, .0122, .0116, .0105])
        for j, L in enumerate((.0165, .0150, .0118)):
            A, B = np.array(K[j]), np.array(K[j+1]); m = (A + B) / 2; t = (B - A) / np.linalg.norm(B - A); n = np.array([0, -t[2], t[1]]); n = n if np.dot(n, m - np.array([fx, -.083, -.010])) > 0 else -n; R = np.stack([[1, 0, 0], t, n], 1); f = smin(f, box(x, y, z, m + n * .0058, (.0118, L, .0095), .0072, R), .0025)
        d = smin(d, f, .0025)
    T = [(-.041, -.004, .008), (-.0555, -.040, .005), (-.052, -.068, -.023), (-.031, -.080, -.045)]; th = path(x, y, z, T, [.019, .0168, .0148, .0125])
    for j, L in enumerate((.017, .017, .0125)): A, B = np.array(T[j]), np.array(T[j+1]); m = (A + B) / 2; t = (B - A) / np.linalg.norm(B - A); n = m - np.array([0, -.05, -.004]); n -= t * n.dot(t); n /= np.linalg.norm(n); R = np.stack([np.cross(t, n), t, n], 1); th = smin(th, box(x, y, z, m + n * .0075, (.0132, L, .0092), .0075, R), .003)
    return smin(d, th, .005)

# ---- cleat: foot space of the left foot, ankle joint above the origin, ground at y 0 ----
def _foot(x, z):
    t = np.clip((z + .062) / .27, 0, 1); cx = .0 + .014 * np.sin(t * 2.6) - .004; w = .0365 + .0165 * ss(.25, .72, t) - .010 * ss(.80, 1.0, t) - .004 * np.exp(-((t - .42) / .12)**2); return np.sqrt((x - cx)**2 + (np.maximum(0, np.maximum(-.026 - z, z - .176)))**2) - w
def cleat(x, y, z):
    t = np.clip((z + .062) / .27, 0, 1); o = _foot(x, z); lift = .016 * ss(.72, 1.05, t)**1.4; sole = smax(o - .0030, np.abs(y - .0225 - lift) - .0070, .004); h = .118 - .075 * ss(.22, .62, t) - .018 * ss(.62, 1.0, t)
    cx = .014 * np.sin(t * 2.6) - .004; u = smax(o + .0005 + .32 * np.maximum(0, y - .04 - lift) * ss(.2, .9, t) + .10 * np.maximum(0, y - .045), y - h - .02, .035); u = smin(u, cone(x, y, z, (.002, .128, -.012), (.002, .06, -.016), .0415, .047), .03)
    u = smax(u, y - .142 - .10 * np.clip(-z, -.05, .06), .006); u = smax(u, -cone(x, y, z, (.002, .20, -.010), (.002, .085, -.012), .034, .030), .006)
    u = smax(u, .022 + lift - y, .003); u = u - .0024 * ss(.0012, -.0012, y - (.058 + .30 * np.maximum(0, .01 - z) + .10 * np.maximum(0, z - .12)))                             # overlay round the foot
    u = u - .003 * ss(.001, -.001, np.abs(z + .058) - .012 - .1 * (y - .05)) * ss(.03, .04, y)                                                       # heel counter
    d = np.minimum(smin(u, sole, .004), sole)
    for i in range(6): zz = .030 + i * .0175; yy = .112 - .62 * (zz - .02) * .62; d = np.minimum(d, path(x - cx, y, z, [(-.0215, yy - .009, zz - .004), (-.010, yy + .0015, zz), (.010, yy + .0015, zz + .003), (.0215, yy - .009, zz + .006)], .0031))
    for sx, sz, r in ((-.024, -.045, .0085), (.026, -.045, .0085), (-.030, .085, .0085), (.040, .080, .0085), (-.020, .150, .008), (.034, .145, .008), (.004, .115, .0065), (.012, .178, .006)): d = np.minimum(d, cone(x, y, z, (sx, .016 + .016 * ss(.72, 1.05, (sz + .062) / .27), sz), (sx * 1.0, .002, sz), r, r * .62))
    return smax(d, -y, .001)

# ---- stick head: throat at the origin, scoop up, ball side +z ----
HY = np.array([0, .035, .08, .13, .18, .23, .275, .315, .345, .362, .371]); HF = np.array([.004, .000, -.004, -.005, -.002, .005, .014, .022, .027, .030, .031])
# half width, sidewall depth, number of side windows, window size
HEADS = {
  'attack':  (np.array([.0135, .0175, .0245, .038, .062, .089, .1075, .1055, .0835, .052, 0]), np.array([.032, .038, .046, .050, .049, .045, .037, .028, .020, .016, .015]), 9.0, .55),  # pinched throat for hold
  'middie':  (np.array([.0135, .0205, .0345, .055, .078, .098, .1085, .1045, .0835, .052, 0]), np.array([.031, .037, .044, .048, .048, .044, .036, .028, .020, .016, .015]), 7.0, .62),
  'defense': (np.array([.0135, .0290, .0520, .076, .095, .1075, .1115, .1055, .085, .054, 0]), np.array([.034, .041, .048, .051, .050, .046, .038, .030, .022, .018, .016]), 5.0, .50),  # wide and stiff
  'goalie':  (np.array([.0135, .0400, .0750, .102, .120, .130, .131, .1215, .098, .062, 0]), np.array([.026, .030, .035, .038, .038, .035, .030, .025, .020, .016, .015]), 7.0, .60),
}
_t = np.linspace(0, 1, 400)
def _curve(k):
    from scipy.interpolate import CubicSpline
    HW, HD, _, _ = HEADS[k]; s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(HW), np.diff(HY)))]); s /= s[-1]; return [CubicSpline(s, v, bc_type='natural')(_t) for v in (HW, HY, HF, HD)]
CU = {k: _curve(k) for k in HEADS}
def stickhead(x, y, z, k='middie'):
    CK = CU[k]; win, big = HEADS[k][2:]
    from scipy.spatial import cKDTree
    a = np.abs(x); tr = cKDTree(np.stack([CK[0], CK[1]], 1)); dist, i = tr.query(np.stack([a.ravel(), y.ravel()], 1), workers=-1); dist = dist.reshape(x.shape); i = i.reshape(x.shape); f = CK[2][i]; h = CK[3][i]; t = _t[i]
    # sidewall lies between the front rail at z=f and the back rail at z=f-h
    m = f - h / 2; flare = (z - m) * .10; sd = dist; wall = smax(sd - .0034, np.abs(z - m) - h / 2, .002); w = np.sin(t * np.pi * win); hz = (np.abs(z - m) / (h / 2)); cut = np.maximum(hz - .62, -(w + big) * .35) * .02 ; cut = np.maximum(cut, np.maximum(.12 - t, t - .84) * .3); wall = smax(wall, -cut, .002)
    front = np.hypot(sd, (z - f) * .85) - .0066; back = np.hypot(sd, z - f + h) - .0058; d = smin(np.minimum(front, back), wall, .004); th = smax(cone(x, y, z, (0, -.085, -.013), (0, .02, -.016), .0225, .0185), -.088 - y, .002); d = smin(d, th, .010); d = smin(d, box(x, y, z, (0, .022, -.018), (.018, .016, .013), .006), .01); return smax(d, -cone(x, y, z, (0, -.12, -.013), (0, -.03, -.013), .0155), .001)

# ---- hair, cap and street shoes ----
def _strands(x, y, z, f): a = np.arctan2(x, -(z - .05)); return np.sin(a * f + 5 * np.sin(y * 21 + a * 3)) * .5 + np.sin(a * f * 2.3 + 7 * np.sin(y * 14 - a * 5) + 1.7) * .3 + np.sin(a * f * 4.1 + y * 30) * .2
def flow(x, y, z):
    """Hair out of the back of the helmet."""
    a = np.abs(x); d = ell(x, y, z, (0, 1.70, -.045), (.096, .082, .050)); d = smin(d, ell(x, y, z, (0, 1.655, -.068), (.074, .062, .030)), .04); d = smax(d, -ell(x, y, z, (0, 1.70, .045), (.085, .2, .085)), .015); tip = 1.612 + .016 * np.sin(x * 95 + 1) + .010 * np.sin(x * 211) + .25 * a * a / .1; d = smax(d, tip - y, .018); d = d + .0038 * _strands(x, y, z, 42); return smax(d, y - 1.745, .006)
def crop(x, y, z):
    """Short back and sides below a cap."""
    a = np.abs(x); d = ell(x, y, z, (0, 1.832, .055), (.0965, .110, .1235)); d = smax(d, y - 1.905, .004); line = 1.735 + .62 * np.clip(z + .03, 0, .06) + np.where(z > .075, 9, 0) + .05 * ss(.03, .05, z); d = smax(d, line - y, .006); return d + .0016 * _strands(x, y, z, 60)
def cap(x, y, z):
    a = np.abs(x); d = ell(x, y, z, (0, 1.845, .052), (.1045, .118, .1315)); d = d + .0012 * np.exp(-(np.mod(np.arctan2(x, z - .05) + np.pi / 6 + np.pi, np.pi / 3) / .035)**2) ; d = smax(d, 1.848 + .06 * (z - .05) - y, .005); d = smax(d, -ell(x, y, z, (0, 1.843, .052), (.1005, .114, .1275)), .002)
    r = np.hypot(x / .086, (z - .135) / .125); top = 1.853 - .20 * (z - .17) - 3.4 * a * a - .6 * np.maximum(0, z - .2) ** 1.0 * .2; br = smax(smax((r - 1) * .08, np.abs(y - top) - .0026, .002), .150 - 1.6 * a * a * 2 - z, .003); d = np.minimum(d, br); return np.minimum(d, ell(x, y, z, (0, 1.963, .052), (.008, .005, .008)))
def sneaker(x, y, z):
    t = np.clip((z + .062) / .27, 0, 1); o = _foot(x, z); sole = smax(o - .0060, np.abs(y - .0165) - .0165, .006); h = .115 - .070 * ss(.22, .62, t) - .012 * ss(.62, 1.0, t); cx = .014 * np.sin(t * 2.6) - .004; u = smax(o + .0005 + .30 * np.maximum(0, y - .045) * ss(.2, .9, t) + .10 * np.maximum(0, y - .045), y - h - .02, .035); u = smin(u, cone(x, y, z, (.002, .115, -.012), (.002, .06, -.016), .042, .047), .03); u = smax(u, y - .118, .006); d = smax(np.minimum(u, sole), -cone(x, y, z, (.002, .20, -.010), (.002, .085, -.012), .034, .030), .005)
    for i in range(5): zz = .035 + i * .0175; yy = .108 - .38 * (zz - .02); d = np.minimum(d, path(x - cx, y, z, [(-.0215, yy - .009, zz - .004), (0, yy + .001, zz), (.0215, yy - .009, zz + .004)], .003))
    return smax(d, -y, .001)
