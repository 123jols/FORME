"""Glasses, belt, earphones, cap, chain and tote. python goods_wear.py <id>[+draft] ..."""
import os, sys
import numpy as np, trimesh
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
import garments_core as C   # first: it puts embree on the path
from trimesh.ray.ray_pyembree import RayMeshIntersector
import garments_catalog as K, garments_preview as P, goods_core as G, goods_view as W
from goods_core import Kit, along, norm, oriented, rigid, smooth, solid
from goods_views import GOODS
lin = np.linspace; UP = np.array([0, 1., 0])
STEEL = dict(fabric='metal', hex='#cfcfcc', rough=.16); BRUSHED = dict(fabric='metal', hex='#bdbdb9', rough=.36)

def worn(X, T, gap=.0034):
    """Cloth as the studio draws it: every layer stands off a little along its normals (LAYER_GAP in src/three/garments), plus room for folds."""
    m = trimesh.Trimesh(X, T, process=False); w = np.unique(np.round(X, 5), axis=0, return_inverse=True)[1].ravel(); N = np.zeros((w.max() + 1, 3)); np.add.at(N, w, m.vertex_normals); return trimesh.Trimesh(X + norm(N[w]) * gap, T, process=False)
class Cover:
    """What a piece lies on: the body plus the garments that may be under it."""
    def __init__(s, B, garments=()):
        M = [trimesh.Trimesh(B.v, B.f, process=False)]
        for gid, fits in garments:
            for p in P.read(gid)[0]:
                if p['slot'] != 'stitch':
                    for f in fits: M.append(worn(p['X'] + (p['m'][f] if f else 0), p['T']))
        s.r = RayMeshIntersector(trimesh.util.concatenate(M))
    def inward(s, o, d):
        """Distance from the points o along d to the first surface, inf when missed"""
        o = np.asarray(o, 'f8'); d = np.broadcast_to(norm(np.asarray(d, 'f8')), o.shape); h, i, _ = s.r.intersects_location(o, d, multiple_hits=False); r = np.full(len(o), np.inf); r[i] = np.linalg.norm(h - o[i], axis=1); return r

def rounded(w, h, r, n=6):
    """Rounded rectangle outline, anticlockwise"""
    a = [np.stack([sx * (w / 2 - r) + r * np.cos(t), sy * (h / 2 - r) + r * np.sin(t)], 1) for sx, sy, t in ((1, 1, lin(0, np.pi/2, n)), (-1, 1, lin(np.pi/2, np.pi, n)), (-1, -1, lin(np.pi, 1.5*np.pi, n)), (1, -1, lin(1.5*np.pi, 2*np.pi, n)))]; return np.concatenate(a)
def outward(p): d = np.roll(p, -1, 0) - np.roll(p, 1, 0); return norm(np.stack([d[:, 1], -d[:, 0]], 1))
def frame_ring(k, slot, inner, width, z0, z1, f, bevel=.0006, **q):
    """Closed band around the outline `inner`, width metres wide, from depth z0 to z1, corners broken."""
    n = outward(inner); w = np.broadcast_to(width, len(inner))[:, None]; b = bevel; R = [(0, z0 + b), (b / w.min(), z0), (1 - b / w.min(), z0), (1, z0 + b), (1, z1 - b), (1 - b / w.min(), z1), (b / w.min(), z1), (0, z1 - b), (0, z0 + b)]
    X = np.stack([f(np.c_[inner + n * w * s, np.full(len(inner), z)]) for s, z in R], 1); X = np.concatenate([X, X[:1]]); c = (X[:, :1] + X[:, 4:5]) / 2; return k.grid(slot, X, flip=flips(X, X - (X[:, 1:2] + X[:, 5:6]) / 2), **q)
def flips(X, N): a = np.cross(X[1:, :-1] - X[:-1, :-1], X[:-1, 1:] - X[:-1, :-1]); return (a * N[:-1, :-1]).sum() < 0
def rail(k, slot, path, side, up, w, t, r=.0010, **q):
    """Rounded bar along path (n, 3); side and up are unit vectors per point, w and t the full size in those directions."""
    sq = rounded(1, 1, .22, 3); path = np.asarray(path); w, t = np.broadcast_to(w, len(path)), np.broadcast_to(t, len(path)); side, up = np.broadcast_to(side, path.shape), np.broadcast_to(up, path.shape); return solid(k, slot, [p + s * a * sq[:, :1] + u * b * sq[:, 1:] for p, s, u, a, b in zip(path, side, up, w, t)], **q)

def glasses(B):
    k = Kit(); ac = dict(fabric='acetate', rough=.17, coat=.7); face = Cover(B); hz = .1487
    back = lambda X: np.stack([X[:, 0], X[:, 2] - hz, -(X[:, 1] - 1.63)], 1)           # lying on the folded temples, lenses up
    def fold(sx): return lambda X: back(np.stack([sx * .0718 + sx * (X[:, 2] - hz), X[:, 1], hz - .0050 * (sx < 0) - .0030 + .0718 - sx * X[:, 0]], 1))
    f = lambda p: np.stack([p[:, 0], 1.6285 + p[:, 1], .1640 - p[:, 0] ** 2 / .60 + p[:, 2] + p[:, 1] * .10], 1)
    t = np.linspace(0, 2 * np.pi, 64, endpoint=False); c, s = np.cos(t), np.sin(t); p = 2 / 3.6; x = .0252 * np.sign(c) * np.abs(c) ** p; y = .0172 * np.sign(s) * np.abs(s) ** p; x = x * (1 + .055 * y / .0172) + .0012 * (y / .0172); lens = np.stack([x + .0353, y + .0012 * (x / .025)], 1)
    n = outward(lens); wid = .0040 + .0022 * np.clip(n[:, 1], 0, 1) + .0008 * np.clip(n[:, 0], 0, 1)
    for sx in (1, -1):
        k.lay = back; m = lambda p, sx=sx: f(p) * [sx, 1, 1]; frame_ring(k, 'main', lens, wid, -.0021, .0021, m, bevel=.0007, look=ac, deg=34)
        P_ = np.stack([m(np.c_[lens.mean(0) + (lens - lens.mean(0)) * q, np.full(64, .0004 + .0011 * (1 - q * q))]) for q in (1.01, .7, .35, 0)], 1); oriented(k, 'lens', np.concatenate([P_, P_[:1]]), [0, 0, 1.], look=dict(fabric='acetate', hex='#f4f7f7', rough=.03, opacity=.12, coat=1), ao=False, deg=80)
        # end piece, hinge and temple following the side of the head
        z = np.r_[.1500, .1440, .1360, lin(.124, .030, 11)]; h = 1.6419 + .0006 * smooth(.14, .03, z); o = np.c_[np.full(len(z), .11), h, z]; side = .11 - face.inward(o, [-1, 0, 0]); side = np.where(np.isfinite(side), side, 0) + .0030
        w = (.150 - z) / .120; q = w > .3; end = max(.0700, ((side - .0716 * (1 - w)) / np.maximum(w, .01))[q].max()); xx = .0716 * (1 - w) + end * w          # straight arms, opened just enough to clear the head
        v = lin(0, 1, 11)[1:]; tail = np.c_[xx[-1] - .0055 * v, 1.6425 - .034 * v ** 1.6, .030 - .025 * v ** .85]; path = np.concatenate([np.c_[xx, h, z], tail]); path[:, 0] *= sx; tg = norm(np.gradient(path, axis=0)); u = norm(np.cross(tg, np.cross(UP, tg))); a = lin(0, 1, len(path)); u = norm(UP - tg * tg[:, 1:2]); s_ = np.cross(tg, u)
        k.lay = fold(sx); hh = np.interp(a, [0, .12, .65, .9, 1], [.0098, .0086, .0052, .0062, .0040]); rail(k, 'main', path, u, s_, hh, np.interp(a, [0, .1, .9, 1], [.0042, .0036, .0030, .0022]), look=ac, deg=40)
        k.lay = back; e = f(np.array([[.0615, .0120, .0000], [.0668, .0128, -.0001], [.0702, .0132, -.0022], [.0717, .0134, -.0080]])) * [sx, 1, 1]; rail(k, 'main', e, UP, norm(np.array([[0, 0, 1], [.25 * sx, 0, 1], [.8 * sx, 0, .8], [sx, 0, .1]])), [.0090, .0098, .0100, .0098], [.0038, .0041, .0042, .0042], look=ac, deg=40)
        q = m(np.array([[.0660, .0128, .0024], [.0660, .0153, .0022], [.0660, .0103, .0022]])); nz = norm(np.array([.21 * sx, 0, 1.]))
        for i in (1, 2): k.disc('hardware', q[i], nz, .0011, 10, dome=.0004, look=STEEL, ao=False, carrier=False)
        # nose pad
        b = lin(0, 1, 7); pad = f(np.stack([.0098 + .0016 * b, .0045 - .0150 * b, -.0024 - .0026 * np.sin(np.pi * b)], 1)) * [sx, 1, 1]; rail(k, 'main', pad, norm(np.array([sx * .7, 0, -.7])), norm(np.array([-sx * .7, 0, -.7])), .0034 + .0016 * np.sin(np.pi * b), .0030, look=ac, deg=60)
    k.lay = back; b = lin(-1, 1, 11); br = f(np.c_[b * .0125, .0072 + .0024 * (1 - b * b), .0003 * np.ones(11)]); rail(k, 'main', br, UP, [0, 0, 1.], .0052 + .0030 * b ** 4, .0040, look=ac, deg=40); return k

def belt(B):
    k = Kit(); cov = Cover(B, [('wide-denim', ('', 'fit_relaxed'))]); c = np.array([0, .035]); n = 220; th = np.linspace(0, 2 * np.pi, n, endpoint=False)      # th 0 = front, towards the wearer's left
    d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); yb = .9870 + .0055 * (1 - np.cos(th)); r = np.zeros(n)
    for dy in (-.015, -.007, 0, .007, .013): r = np.maximum(r, .30 - cov.inward(np.c_[c[0] + d[:, 0] * .30, yb + dy, c[1] + d[:, 2] * .30], -d))
    r = gaussian_filter1d(np.maximum(r, gaussian_filter1d(r, 4, mode='wrap')), 5, mode='wrap') + .0060; ri = CubicSpline(np.r_[th, 2 * np.pi], np.r_[r, r[0]], bc_type='periodic'); H, TH = .0350, .0036
    def f(a, v, o):
        """Belt surface: angle a, height v across, distance o out from the inside face"""
        a, v, o = np.broadcast_arrays(np.asarray(a, 'f8'), v, o); R = ri(a % (2 * np.pi)); e = 1e-3; p = lambda q: np.stack([np.sin(q) * ri(q % (2*np.pi)), .9870 + .0055 * (1 - np.cos(q)), .035 + np.cos(q) * ri(q % (2*np.pi))], -1); tg = norm(p(a + e) - p(a - e)); nn = norm(np.stack([tg[..., 2] * -1, 0 * R, tg[..., 0]], -1)); nn = nn * np.sign((nn * np.stack([np.sin(a), 0 * a, np.cos(a)], -1)).sum(-1, keepdims=True)); up = norm(UP - tg * tg[..., 1:2]); return p(a) + up * v[..., None] + nn * o[..., None], nn, up
    prof = [(-.5, .3), (-.47, .02), (0, 0), (.47, .02), (.5, .3), (.5, .7), (.46, .96), (.25, 1.03), (0, 1.05), (-.25, 1.03), (-.46, .96), (-.5, .7), (-.5, .3)]; col = np.array([.8, .7, .6, .7, .8, .85, 1, 1, 1, 1, 1, .85, .8])
    def strap(a, o0, w=None, ends=(0, -1)):
        w = np.ones(len(a)) if w is None else w; X = np.stack([f(a, v * H * w, o0 + q * TH)[0] for v, q in prof], 1); m = X.mean(1, keepdims=True); k.grid('main', X, flip=flips(X, X - m), col=np.tile(col, (len(a), 1)), deg=60)
        for i in ends: k.add('main', np.concatenate([m[i], X[i, :-1]]), [[0, j + 1, (j + 1) % 12 + 1] for j in range(12)], None, .7)
        for v in (-1, 1): p, nn, _ = f(a, v * (H / 2 - .0032) * w, o0 + TH * 1.0); k.seam(p, nn, w=.0009, col=.55)
    ab = -.018                                                       # buckle centre, a touch to the wearer's right
    # unbuckled and rolled up when it lies in a tray: buckle outside, tip inside
    aa = lin(ab - .30, 2 * np.pi + .95, 2400); over = lambda a: smooth(ab - .24, ab - .06, a - 2 * np.pi); up_on = lambda a: over(a) * (TH * 1.05 + .0016 * smooth(ab - .1, ab + .02, a - 2 * np.pi) * smooth(ab + .30, ab + .1, a - 2 * np.pi)); P0, N0, _ = f(aa, 0., up_on(aa)); S = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P0, axis=0), axis=1))]
    ph = lin(0, 9 * np.pi, 6000); rr = .0600 - .0056 * ph / (2 * np.pi); cp = np.stack([np.sin(ph) * rr, 0 * ph, np.cos(ph) * rr], 1); cs = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cp, axis=0), axis=1))]; ph = np.interp(S, cs, ph); rr = .0600 - .0056 * ph / (2 * np.pi); cp, cn = np.stack([np.sin(ph) * rr, 0 * ph, np.cos(ph) * rr], 1), np.stack([np.sin(ph), 0 * ph, np.cos(ph)], 1); assert S[-1] < cs[-1]
    def roll(a0, a1): m = (aa >= a0 - .01) & (aa <= a1 + .01); return along(P0[m], N0[m], cp[m], cn[m])
    def stiff(a): i = int(np.searchsorted(aa, a)); fr = lambda P, N: (lambda t: np.stack([t, N[i], np.cross(t, N[i])]))(norm(np.cross(N[i], [0, -1., 0]) * np.sign((np.cross(N[i], [0, -1., 0]) * (P[i+1] - P[i-1])).sum()))); return rigid(P0[i], fr(P0, N0), cp[i], fr(cp, cn))
    k.lay = roll(ab, np.pi); strap(lin(ab + .10, np.pi, 80), 0., ends=(0,))
    a = 2 * np.pi + np.r_[lin(-np.pi, ab - .24, 66), lin(ab - .20, .80, 48), .82, .835, .845, .850]; w = np.r_[np.ones(114), .93, .78, .55, .25]; k.lay = roll(np.pi, 7.5); strap(a, up_on(a), w, ends=(-1,))       # the free end lies on top
    for i in range(5): p, nn, _ = f(np.array([ab + .315 + i * .095]), 0., TH * 2.13); k.disc('main', p[0], nn[0], .0021, 12, col=.05, ao=False, carrier=False); k.ring('main', p[0], nn[0], .0023, .00045, 14, 4, col=.7, ao=False, carrier=False)
    # buckle: heavy rectangular frame, prong and keeper
    k.lay = stiff(ab)
    q0, nn, up = (x[0] for x in f(np.array([ab]), 0., TH * 1.4)); tg = np.cross(up, nn); g = lambda p: q0 + p[:, :1] * tg + p[:, 1:2] * up + (p[:, 2:3] - p[:, :1] ** 2 / .30) * nn
    frame_ring(k, 'hardware', rounded(.0400, .0390, .0035, 5), .0052, .0012, .0058, g, bevel=.0011, look=STEEL, deg=30)
    pr = lin(0, 1, 9); path = g(np.stack([-.0205 + .0440 * pr, 0 * pr, .0052 + .0022 * np.sin(np.pi * pr) + .0014 * pr], 1)); rail(k, 'hardware', path, up, nn, .0042 - .0008 * pr, .0030, look=STEEL, deg=40)
    a = np.array([ab + .222]); k.lay = stiff(ab + .222); loop = np.concatenate([rounded(.0395, .0112, .0022, 4)]); n0, n1, u1 = (x[0] for x in f(a, 0., .0046)); t1 = np.cross(u1, n1); rg = [n0 + t1 * x + u1 * (loop[:, :1] * s) + n1 * (loop[:, 1:] * s2) for x, s, s2 in ((-.0050, .97, .90), (-.0050, 1.03, 1.12), (-.0044, 1.05, 1.18), (.0044, 1.05, 1.18), (.0050, 1.03, 1.12), (.0050, .97, .90), (-.0050, .97, .90))]; X = np.array(rg).transpose(1, 0, 2); X = np.concatenate([X, X[:1]]); k.grid('main', X, flip=flips(X, X - n0), deg=50)
    return k

def drape(cov, xy, gap, z0=.40):
    """Lays the path xy (n, 2) on the front of the figure"""
    xy = np.asarray(xy, 'f8'); z = z0 - cov.inward(np.c_[xy, np.full(len(xy), z0)], [0, 0, -1.]); return np.c_[xy, z + gap]
def spaced(p, n): d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return np.stack([np.interp(lin(0, d[-1], n), d, p[:, i]) for i in range(3)], 1)
def soft(p, s): q = gaussian_filter1d(p, s, axis=0, mode='nearest'); q[0], q[-1] = p[0], p[-1]; return q

def earphones(B):
    k = Kit(); cov = Cover(B, [('tee-heavyweight', ('', 'fit_relaxed', 'fit_oversized', 'fit_extra'))]); body = Cover(B); rub = dict(fabric='rubber', rough=.42); junction = np.array([.004, 1.285]); ends = []
    def wound(q, r0, turn, sign, flare=0., top=0., h=.0012):
        """Points as far apart as those of the cable q on a loose coil; flare: how far the last part leaves it."""
        S = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; ph = lin(0 if sign > 0 else .50, 22, 9000); start = lambda p: (r0 - .0290) * (1 - smooth(.5, 1.7, p)) if sign < 0 else 0      # both arms leave the junction together
        rr = r0 + turn * ph / (2 * np.pi) - start(ph)
        for _ in range(2):
            c = np.stack([np.sin(ph) * rr * sign, 0 * ph, np.cos(ph) * rr], 1); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; e = np.interp(S[-1], d, ph); rr = r0 + turn * ph / (2 * np.pi) - start(ph) + flare * np.clip((ph - e + 1.9) / 1.9, 0, 2) ** 2
        ph_ = np.interp(S, d, ph); c = np.stack([np.interp(ph_, ph, c[:, i]) for i in range(3)], 1); x = S / S[-1]; c[:, 1] = h + top * smooth(.72, .84, x) + (.0085 - h - top) * smooth(.86, 1, x) * (flare > 0) + (.0026 * smooth(2.3, 1.5, ph_) if sign < 0 else 0); return c
    laid = lambda q, c: along(spaced(q, 700), np.tile([0, 0, 1.], (700, 1)) + 1e-3, spaced(c, 700), np.tile([0, 1., 0], (700, 1)))
    for sx in (1, -1):
        y, z = 1.6120, .0500; x = .2 - body.inward([[.2, y, z]], [-1, 0, 0])[0]; n = norm(np.array([1., -.05, .28])); o = np.array([x, y, z]); t = lin(0, 2 * np.pi, 28, endpoint=False); a = norm(np.cross(n, UP)); b = np.cross(n, a); M = [sx, 1, 1]
        k.lay = lambda X, sx=sx: buds[sx](X); ring = lambda h, r, dy=0.: (o + n * h + UP * dy + (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b) * r) * M
        solid(k, 'main', [ring(h, r) for h, r in ((-.0030, .0046), (.0010, .0056), (.0040, .0070), (.0068, .0070), (.0084, .0058), (.0090, .0040))], look=rub, deg=50); k.disc('main', (o + n * .0091) * M, n * M, 0.0032, 24, col=.35, ao=False, carrier=False, look=rub)
        s0 = o + n * .0052 + np.array([0, -.004, 0]); s1 = s0 + [.0002, -.0270, .0035]; solid(k, 'main', [(p + (np.cos(t)[:, None] * [1, 0, 0] + np.sin(t)[:, None] * [0, 0, 1.]) * r) * M for p, r in ((s0, .0028), (s0 + (s1 - s0) * .8, .0026), (s1, .0020))], look=rub, deg=50); ends.append((s1 * M))
    buds = {}
    for sx, e in zip((1, -1), ends):                            # free hang past the jaw, then onto the chest
        chest = drape(cov, np.stack([np.interp(lin(0, 1, 30), [0, .5, 1], [sx * .058, sx * .036, junction[0] + sx * .0012]), lin(1.415, junction[1], 30)], 1), .0045); p = np.concatenate([[e, e + [0, -.030, .004], [sx * .0745, 1.510, .072], [sx * .068, 1.455, chest[0, 2] - .002]], chest]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        q = spaced(soft(np.stack([np.interp(lin(0, d[-1], 150), d, p[:, i]) for i in range(3)], 1), 5), 64); q[20:] = np.maximum(q[20:], np.c_[q[20:, :2] * 0 - 9, drape(cov, q[20:, :2], .0030)[:, 2]]); c = wound(q[::-1], .0365 if sx > 0 else .0392, .0054, -1, .026 if sx > 0 else .010, .0030 if sx > 0 else 0.)[::-1]; k.lay = laid(q, c); k.tube('main', q, .00095, 6, look=rub, up=[0, 0, 1.])
        d0 = norm(q[0] - q[3]); n0 = np.array([sx, -.05, .28]); n0 = norm(n0 - d0 * (n0 @ d0)); d1 = norm((c[0] - c[4]) * [1, 0, 1]); n1 = np.array([0, 1., 0]); buds[sx] = rigid(q[0], np.stack([d0, n0, np.cross(d0, n0)]), c[0], np.stack([d1, n1, np.cross(d1, n1)]))
    j = drape(cov, [junction, junction - [0, .016]], .0042); k.lay = lambda X: trunk(X); solid(k, 'main', [np.c_[j[0] * (1 - s) + j[1] * s + np.zeros((12, 3))] + np.c_[np.cos(lin(0, 2*np.pi, 12, endpoint=False)) * r, np.zeros(12), np.sin(lin(0, 2*np.pi, 12, endpoint=False)) * r * .7] for s, r in ((0, .0018), (.1, .0030), (.9, .0026), (1, .0014))], look=rub, deg=60)
    v = lin(0, 1, 60); xy = np.stack([junction[0] + (.128 - junction[0]) * v ** 2.1 + .012 * np.sin(2.4 * np.pi * v) * (1 - v), junction[1] - .016 + (.978 - junction[1] + .016) * v], 1); p = drape(cov, xy, .0042); p = np.concatenate([p, p[-1:] + [[.006, -.018, -.012]]]); q = spaced(soft(p, 1.6), 84); q[:78, 2] = np.maximum(q[:78, 2], drape(cov, q[:78, :2], .0030)[:, 2]); trunk = laid(q, wound(q, .0290, .0027, 1)); k.tube('main', q, .0011, 6, look=rub, up=[0, 0, 1.])
    d = norm(q[-1] - q[-2]); a = norm(np.cross(d, [1., 0, 0])); b = np.cross(d, a); t = lin(0, 2 * np.pi, 16, endpoint=False); R = lambda s, r: q[-1] + d * s + (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b) * r        # plug, in the pocket while worn
    end = q[-1].copy(); trunk2 = lambda X: trunk(end + (X - end)); k.lay = trunk2; solid(k, 'main', [R(s, r) for s, r in ((-.004, .0014), (0, .0024), (.012, .0024), (.013, .0021))], look=rub, deg=40); solid(k, 'hardware', [R(s, r) for s, r in ((.0128, .00165), (.0225, .00165), (.0230, .0010), (.0250, .0015), (.0268, .0005))], look=STEEL, deg=30)
    return k

def cap(B):
    k = Kit(0, 1.); k.lay = lambda X: X; o = np.array([0, 1.640, .055]); body = Cover(B); na, ne = 73, 13; ribs = 6
    az = np.linspace(-np.pi, np.pi, na)                          # 0 = front
    base = 1.6560 - .0100 * (1 - np.cos(az)) / 2                 # lower edge, a little deeper at the back
    e0 = np.arctan2(base - o[1], .092); el = e0[:, None] + (np.pi / 2 - e0[:, None]) * lin(0, 1, ne)[None] ** .92; d = np.stack([np.sin(az)[:, None] * np.cos(el), np.sin(el), np.cos(az)[:, None] * np.cos(el)], -1); r = .4 - body.inward((o + d * .4).reshape(-1, 3), -d.reshape(-1, 3)).reshape(na, ne)
    r = gaussian_filter1d(gaussian_filter1d(r, 2, axis=0, mode='wrap'), 1.2, axis=1, mode='nearest'); r = r + .0060 + .010 * np.sin(np.clip(el, 0, np.pi/2)) ** 2 * smooth(-.6, .9, np.cos(az))[:, None] + .003 * np.sin(np.pi * lin(0, 1, ne))[None]; r[:, -1] = r[:, -1].mean()
    hole = np.clip(1 - (np.abs(np.abs(az) - np.pi) / .42) ** 2, 0, 1) ** .5; lift = .036 * hole; elo = el.copy(); X = o + d * r[..., None]
    # opening at the back: rows slide up over the strap
    f = lin(0, 1, ne)[None]; sp = [CubicSpline(f[0], X[i]) for i in range(na)]; start = lift / .12; X = np.stack([sp[i](start[i] + (1 - start[i]) * f[0]) for i in range(na)]); N = norm(X - o); S = np.array([i / 12 for i in range(1, 12, 2)])
    oriented(k, 'main', X, N, deg=70); oriented(k, 'lining', X - N * .0016, -N, deg=70); e = np.stack([X[:, 0], X[:, 0] - UP * .0008 - N[:, 0] * .0008, X[:, 0] - N[:, 0] * .0016], 1); oriented(k, 'main', e, np.broadcast_to(-UP, e.shape), deg=80)
    k.seam(X[:, 0] + norm(X[:, 1] - X[:, 0]) * .0050 + N[:, 0] * .0004, N[:, 0]); band = X[:, :4] - N[:, :4] * .0028 + UP * .0006; oriented(k, 'lining', band, -N[:, :4], col=.8)
    for a in np.radians([0, 60, 120, 180, 240, 300]):              # panel seams with taped double stitching, one eyelet each
        i = (a + np.pi) / (2 * np.pi) * (na - 1); i = i % (na - 1); i0 = int(i); w = i - i0; L_ = X[i0] * (1 - w) + X[i0 + 1] * w; M_ = norm(L_ - o); t = norm(np.cross(np.gradient(L_, axis=0), M_)); k.tube('main', L_[:-1] + M_[:-1] * .0001, .0006, 5, col=.75, carrier=False)
        for s in (1, -1): k.seam(L_[:-2] + t[:-2] * s * .0026 + M_[:-2] * .0003, M_[:-2])
        b = a + np.pi / 6; j = int(round((b % (2 * np.pi) + np.pi) / (2 * np.pi) * (na - 1))) % (na - 1); q, m = X[j, 9], N[j, 9]; k.disc('main', q + m * .0003, m, .0018, 10, col=.12, ao=False, carrier=False); k.ring('stitch', q + m * .0003, m, .0025, .0008, 14, 5, col=.95, ao=False, carrier=False); k.parts[-1].uv[:] = 0
    t = lin(0, 2 * np.pi, 20, endpoint=False); top = X[:, -1].mean(0); solid(k, 'main', [top + np.c_[np.cos(t) * q, np.full(20, h), np.sin(t) * q] for q, h in ((.0062, -.0010), (.0066, .0008), (.0050, .0026), (.0020, .0032))], deg=60)
    # strap across the opening with a metal slide
    s = lin(-.50, .50, 25); bk = o + np.stack([-np.sin(s + 0) * .5, 0 * s, -np.cos(s) * .5], 1); bk[:, 1] = 1.6545; dd = norm(np.stack([o[0] - bk[:, 0], 0 * s, o[2] - bk[:, 2]], 1)); q = bk + dd * (body.inward(bk, dd)[:, None] - .0068); q = gaussian_filter1d(q, 2, axis=0, mode='nearest'); rail(k, 'main', q, UP, -dd, .0190, .0018, deg=40); k.seam(q - dd * .0011 + UP * .0072, -dd); k.seam(q - dd * .0011 - UP * .0072, -dd); m = q[15]; u = np.cross(UP, dd[15]); frame_ring(k, 'hardware', rounded(.0110, .0200, .0015, 4), .0022, .0008, .0026, lambda p: m + u * p[:, :1] + UP * p[:, 1:2] - dd[15] * p[:, 2:], look=BRUSHED, deg=35)
    # brim
    na2 = 57; a = 1.1149 * np.sin(lin(-np.pi / 2, np.pi / 2, na2)); idx = np.interp(a, az, np.arange(na)); X0 = np.stack([np.interp(idx, np.arange(na), X[:, 0, j]) for j in range(3)], 1); w = lin(0, 1, 9); reach = .073 * np.clip(1 - (np.abs(a) / 1.115) ** 2.6, 0, 1) ** .62; Bm = X0[:, None] + (np.stack([np.sin(a) * .55, 0 * a, np.cos(a) * .4 + .6], 1) * reach[:, None])[:, None] * w[None, :, None]; Bm[..., 1] += .0016 - (.0190 * (X0[:, None, 0] / .072) ** 2 * w ** .85 * np.clip(reach / .040, 0, 1)[:, None]) - .10 * reach[:, None] * w ** 1.3; nb = np.broadcast_to(UP, Bm.shape); T2 = np.where(reach > .001, .0016, .0008)[:, None, None] * UP
    oriented(k, 'main', Bm + T2, nb, deg=80); oriented(k, 'main', Bm - T2, -nb, deg=80, col=.85); ed = np.stack([Bm[:, -1] + T2[:, 0], Bm[:, -1] + norm(Bm[:, -1] - Bm[:, 0]) * .0014, Bm[:, -1] - T2[:, 0]], 1); oriented(k, 'main', ed, np.broadcast_to([0, 0, 1.], ed.shape), deg=100)
    n = norm(np.cross(np.gradient(Bm, axis=1), np.gradient(Bm, axis=0))); n *= np.sign(n[..., 1:2]); 
    for j in lin(.20, .95, 7): x = j * 8; i = int(x); q = (Bm[:, i] * (1 - x + i) + Bm[:, min(i+1, 8)] * (x - i))[2:-2] + UP * .0017; k.seam(q, n[2:-2, i])
    return k

def chain(B):
    k = Kit(); cov = Cover(B, [('tee-heavyweight', ('', 'fit_relaxed', 'fit_oversized', 'fit_extra'))]); n = 240; t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    # plan loop, resting on whatever lies below: neck base at the back, chest at the front
    fr = (1 + np.cos(t)) / 2; x = .083 * np.sin(t) * (1 - .10 * fr); y = 1.470 - .098 * fr ** 2.0 + .012 * (1 - fr) ** 2; d = np.stack([np.sin(t) * 1.0, .42 * (1 - fr) + .18, np.cos(t)], 1); d = norm(d); c = np.stack([x * .25, y, np.full(n, .020)], 1); R = .35 - cov.inward(c + d * .35, -d); p = c + d * (R + .0024)[:, None]
    p = gaussian_filter1d(p, 3, axis=0, mode='wrap'); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.concatenate([p, p[:1]]), axis=0), axis=1))]; m = int(round(L[-1] / .0051 / 2)) * 2; s = np.arange(m) * L[-1] / m; I = lambda a, q: np.stack([np.interp(q % L[-1], L, np.r_[a[:, j], a[0, j]]) for j in range(3)], 1); q, nn = I(p, s), norm(I(d, s)); tg = norm(np.roll(q, -1, 0) - np.roll(q, 1, 0)); nn = norm(nn - tg * (nn * tg).sum(1, keepdims=True)); w = np.cross(tg, nn); th = np.linspace(0, 2 * np.pi, 19)
    v = lin(0, 4 * np.pi, 4000); rr = .062 * (1 + .13 * np.cos(v / 2)); e = np.stack([rr * np.sin(v) * (1 + .03 * np.sin(2 * v + .6)), .0030 * np.exp(-((v - np.pi) / .42) ** 2), rr * .90 * np.cos(v)], 1); eL = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e, axis=0), axis=1))]; e *= L[-1] / eL[-1]; eL *= L[-1] / eL[-1]; E = np.stack([np.interp(s, eL, e[:, j]) for j in range(3)], 1); et = norm(np.roll(E, -1, 0) - np.roll(E, 1, 0))      # two loose turns, small enough for one compartment
    for i in range(m):                                           # flat curb links, each rolled towards the next
        k.lay = rigid(q[i], np.stack([tg[i], nn[i], w[i]]), E[i], np.stack([et[i], UP, np.cross(et[i], UP)])); r = np.radians(26); a = w[i] * np.cos(r) + nn[i] * np.sin(r); u = nn[i] * np.cos(r) - w[i] * np.sin(r); path = q[i] + (np.cos(th) * .0041)[:, None] * (tg[i] * .97 + a * .24) + (np.sin(th) * .0026)[:, None] * a; k.tube('hardware', path, .00092, 6, .8, up=u, closed=True, look=STEEL, deg=80)
    return k

def tote(B):
    k = Kit(0, 1.); h = B.J[B.j['middle_02_r']]; grip = np.array([h[0] - .004, h[1] - .012, h[2] - .010]); wide, tall, deep = .37, .39, .095; top = grip[1] - .235; cx, cz = grip[0] - .012, grip[2]      # the bag hangs front to back beside the leg
    nu, nv = 97, 17; u = np.linspace(0, 1, nu); per = rounded(wide, deep, .020, 7); per = np.concatenate([per, per[:1]]); dd = np.r_[0, np.cumsum(np.linalg.norm(np.diff(per, axis=0), axis=1))]; pl = np.stack([np.interp(u * dd[-1], dd, per[:, i]) for i in (0, 1)], 1); v = lin(0, 1, nv)
    # canvas falls in: mouth narrower than the base, soft folds, sagging bottom
    prof = .30 + .70 * smooth(0, .75, v); X = np.zeros((nu, nv, 3)); a = pl[:, 0] / (wide / 2); side = np.sign(pl[:, 1]); X[..., 2] = cz + pl[:, None, 0] * (1 - .035 * (1 - v) - .02 * smooth(.9, 1, v)); fold = .0050 * np.sin(a[:, None] * 5.2 + 1.7 * v * 3 + side[:, None]) * np.sin(np.pi * np.clip(v * 1.05, 0, 1)) + .0030 * np.sin(a[:, None] * 11 - v * 7 + 2 * side[:, None]) * v * (1 - v) * 3
    X[..., 0] = cx + pl[:, None, 1] * prof[None] + side[:, None] * fold * np.clip(1 - np.abs(a[:, None]) ** 6, 0, 1); X[..., 1] = top - tall * v - .0060 * (1 - a[:, None] ** 2) * (1 - v) ** 4 * 1. + .003 * np.sin(a[:, None] * 9) * v ** 6; m = np.array([cx, top - tall / 2, cz]); per_ = np.concatenate([X[-3:-1], X, X[1:3]]); N = np.cross(np.gradient(per_, axis=0), np.gradient(per_, axis=1))[2:-2]; N = norm(N); N *= np.sign((N * (X - m) * [1, 0, 1]).sum()); k.lay = lambda P: np.stack([P[:, 2], P[:, 1], -P[:, 0]], 1)
    oriented(k, 'main', X, N, deg=80); inn = X - N * .0014; oriented(k, 'lining', inn, -N, deg=80); e = np.stack([X[:, 0], X[:, 0] + UP * .0008 - N[:, 0] * .0007, inn[:, 0]], 1); oriented(k, 'main', e, np.broadcast_to(UP, e.shape), deg=90)
    bt = X[:, -1]; bc = bt * [0, 1, 1] + [cx, -.0015, 0]; oriented(k, 'main', np.stack([bt, (bt + bc) / 2 - UP * .002, bc], 1), np.broadcast_to(-UP, (nu, 3, 3)), deg=60)
    for y in (.0030, .0290): j = y / tall * (nv - 1); i = int(j); q = X[:, i] * (1 - j + i) + X[:, i + 1] * (j - i); k.seam(q + N[:, i] * .0004, N[:, i], w=.0011)
    for s in (0., .5): i = int(round(((np.argmax(pl[:, 0]) if s == 0 else np.argmin(pl[:, 0]))))); k.tube('main', X[i] + N[i] * .0003, .0011, 5, col=.8, carrier=False)
    # webbing handles, sewn on with crossed squares, meeting in the hand
    for sx in (1, -1):
        rows = []; f = lambda zz, vv: (lambda i, j: X[i, int(j)] * (1 - j + int(j)) + X[i, min(int(j) + 1, nv - 1)] * (j - int(j)))(int(np.argmin(np.abs(pl[:, 0] - zz) + 9 * (np.sign(pl[:, 1]) != sx))), vv * (nv - 1)) + [sx * .0016, 0, 0]
        A_ = [f(-.075, q) for q in (.16, .08, 0)]; C_ = [f(.075, q) for q in (0, .08, .16)]; g = grip + [sx * .0040, 0, 0]; pts = np.array(A_ + [A_[-1] * .55 + (g + [0, 0, -.034]) * .45 + [0, .004, 0], g + [0, -.004, -.026], g, g + [0, -.004, .026], C_[0] * .55 + (g + [0, 0, .034]) * .45 + [0, .004, 0]] + C_); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; q = CubicSpline(L, pts)(np.linspace(0, L[-1], 46)); tg = norm(np.gradient(q, axis=0)); nn = np.array([sx, 0, 0.]) - tg * tg[:, :1] * sx; nn = norm(nn); w = np.cross(tg, nn); rail(k, 'main', q, w, nn, .0250 - .009 * np.exp(-((lin(0, 1, 46) - .5) / .10) ** 2), .0024, deg=40, name='handle')
        for s in (1, -1): k.seam(q + nn * .0014 + w * s * .0098 * (1 - .36 * np.exp(-((lin(0, 1, 46) - .5) / .10) ** 2))[:, None], nn)
        for q0 in (A_, C_): c = (q0[0] + q0[2]) / 2 + [sx * .0016, 0, 0]; zz = np.array([0, 0, .0100]); yy = np.array([0, .0120, 0]); [k.seam(np.stack([c - zz * s - yy, c, c + zz * s + yy]), np.tile([sx, 0, 0.], (3, 1))) for s in (1, -1)]
    return k

HEAD = ('head',)
MODELS = {'glasses-black': (glasses, dict(joints=HEAD, hide=False, reach=.006)), 'belt-black': (belt, dict(joints=('pelvis', 'spine_01'), hide=False, reach=.008)), 'earphones-wired': (earphones, dict(hide=False, reach=.004, follow='tee-heavyweight')),
          'cap': (cap, dict(joints=HEAD, reach=.03)), 'chain': (chain, dict(hide=False, reach=.004, follow='tee-heavyweight')), 'tote-bag': (tote, dict(joints=('hand_r',), hide=False, reach=.08))}
if __name__ == '__main__':
    B = C.Body()
    for a in sys.argv[1:]:
        gid = a.split('+')[0]; fn, kw = MODELS[gid]; k = fn(B); g = GOODS[gid]; print(gid, 'tris', sum(len(p.T) for p in k.parts), flush=True)
        if '+draft' in a: G.occlusion(k.parts, kw['reach'])
        else: G.export(gid, k.parts, B, **kw); K.publish(gid, [], fits=['regular'])
        if '+rest' in a:
            X = G.lying(k.parts); b = np.concatenate(X); print('rest', np.round(b.min(0), 3), np.round(b.max(0), 3)); w = 1.5 * max(np.ptp(b[:, 0]), np.ptp(b[:, 2]), np.ptp(b[:, 1])); c = (0, b[:, 1].max() / 2, 0); [setattr(p, 'X', x) for p, x in zip(k.parts, X)]
            W.view(k.parts, os.path.join(C.CACHE, gid + '.rest.png'), [dict(az=0, el=35, at=c, w=w), dict(az=0, el=89, at=c, w=w)], g['hex'], g['fabric']); continue
        W.view(k.parts, os.path.join(C.CACHE, gid + '.png'), g['views'], g['hex'], g['fabric'])
