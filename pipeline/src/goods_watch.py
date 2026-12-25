"""watch-silver: steel cushion case, round bezel, three-row bracelet on the left wrist. python goods_watch.py [+draft]

Local axes: x towards the hand (3 o'clock), y towards 12 o'clock, z away from the skin, origin in the middle of the wrist.
"""
import os, sys
import numpy as np
from scipy.interpolate import CubicSpline
import garments_core as C, garments_catalog as K, goods_core as G, goods_view as W
from goods_core import Kit, frame, norm, oriented, solid
from goods_views import GOODS
SATIN, POLISH = dict(fabric='metal', hex='#c4c4c1', rough=.34), dict(fabric='metal', hex='#d6d6d3', rough=.12); DIAL = dict(fabric='acetate', hex='#f1ede2', rough=.42, coat=.15); GLASS = dict(fabric='acetate', hex='#ffffff', rough=.04, opacity=.10, coat=1)
A, Bz = .0238, .0274             # inner half axes of the bracelet: away from the skin, across the wrist

def wrist(B):
    h = B.J[B.j['hand_l']]; d = norm(h - B.J[B.j['lowerarm_l']]); o = h - d * .021; m = (B.arm > .6) & (B.v[:, 0] > .1) & (np.abs((B.v - o) @ d) < .012); z = norm(np.array([1., 0, 0]) - d * d[0]); y = np.cross(z, d); r = B.v[m] - o
    o = o + sum(a * ((r @ a).max() + (r @ a).min()) / 2 for a in (y, z)); return o, d, y, z
def squircle(a, b, n=128, p=3.2): t = np.linspace(0, 2 * np.pi, n, endpoint=False) + .5 * 2 * np.pi / n; c, s = np.cos(t), np.sin(t); return np.stack([a * np.sign(c) * np.abs(c) ** (2 / p), b * np.sign(s) * np.abs(s) ** (2 / p)], 1)
def ring_like(s): return s / np.linalg.norm(s, axis=1, keepdims=True)
def ringed(prof, shape): return [np.c_[shape * k, np.full(len(shape), h)] for k, h in prof]
def circle(r, n=96): t = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.stack([np.cos(t), np.sin(t)], 1) * r

def build(B):
    org, *ax = wrist(B); f = frame(org, *ax); k = Kit(); loc = lambda X: (X - org) @ np.stack(ax).T; flat = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1); k.lay = lambda X: flat(loc(X)); add = lambda slot, rings, look, deg=28, **q: solid(k, slot, [f(r) for r in rings], look=look, deg=deg, **q); h = A - .0002
    # case with brushed flanks and a polished bevel, back plate
    sq = squircle(.0178, .0186); add('hardware', ringed([(.90, h + .0006), (.985, h + .0020), (1., h + .0024), (1., h + .0054)], sq), SATIN, cap=False); add('hardware', ringed([(1., h + .0054), (.955, h + .0064), (.88, h + .0068)], sq) + [np.c_[ring_like(sq) * .0160, np.full(128, h + .0070)]], POLISH, cap=False); add('hardware', ringed([(.90, h + .0006), (.60, h)], sq), SATIN)
    # bezel: outer bevel, flat top, inner wall down to the dial
    c = circle(1.); add('hardware', [np.c_[c * r, np.full(96, z)] for r, z in ((.0163, h + .0064), (.0163, h + .0073), (.0153, h + .0086), (.0146, h + .0087), (.0144, h + .0084))], POLISH, cap=False, deg=22)
    P = np.stack([f(np.c_[c * r, np.full(96, z)]) for r, z in ((.0144, h + .0084), (.0137, h + .0064))], 1); oriented(k, 'dial', np.concatenate([P, P[:1]]), -np.concatenate([P, P[:1]]) + P.mean((0, 1)), look=DIAL, col=.82, deg=30)
    zd = h + .0064; nz = f([[0, 0, 1.]])[0] - f([[0, 0, 0.]])[0]; k.disc('dial', f([0, 0, zd]), nz, .0138, 96, look=DIAL, deg=30, ao=False)
    def bar(ang, r0, r1, w0, w1, z, t, look=POLISH, slot='hardware', col=1., ridge=.35):
        """Faceted baton from radius r0 to r1; angle clockwise from 12"""
        d = np.array([np.sin(ang), np.cos(ang)]); s = np.array([d[1], -d[0]]); q = [np.r_[d * r, 0] + np.r_[s * x, z + y] for r, w in ((r0, w0), (r1, w1)) for x, y in ((-w / 2, 0), (-w / 2, t * .55), (0, t * (.55 + ridge)), (w / 2, t * .55), (w / 2, 0))]; q = f(np.array(q)).reshape(2, 5, 3); solid(k, slot, q, look=look, col=col, deg=12, carrier=False)
    for i in range(60):
        a = i * np.pi / 30
        if i % 5: d = np.array([np.sin(a), np.cos(a)]); s = np.array([d[1], -d[0]]) * .00008; X = f(np.array([[*(d * r + q), zd + .00005] for r, q in ((.0122, -s), (.0130, -s), (.0130, s), (.0122, s))])); k.add('dial', X, [[0, 2, 1], [0, 3, 2]], None, .16, DIAL, ao=False, carrier=False)
    for i in range(12):
        a = i * np.pi / 6
        if i == 0:
            for o in (-.05, .05): bar(o, .0094, .0130, .00062, .00062, zd, .00055)
        else: bar(a, .0094 if i % 3 == 0 else .0102, .0130, .0008, .0008, zd, .00055)
    # hands at 10:09:36
    for a, r, w0, w1, z in ((np.radians(304.5), .0078, .0013, .0008, .0009), (np.radians(57.5), .0118, .0011, .0006, .0013)): bar(a, -.0016, r, w0, w1, zd + z, .00028)
    bar(np.radians(216), -.0030, .0124, .00028, .00018, zd + .0018, .00012, ridge=.1); add('hardware', ringed([(1, zd + .0002), (1, zd + .0021), (.7, zd + .0023)], circle(.0008, 14)), POLISH, carrier=False)
    # domed crystal
    P = np.stack([f(np.c_[circle(r), np.full(96, z)]) for r, z in ((.0145, h + .0083), (.0143, h + .0088), (.0120, h + .0091), (.006, h + .0093), (0, h + .00935))], 1); oriented(k, 'lens', np.concatenate([P, P[:1]]), nz, look=GLASS, deg=60, ao=False)
    # fluted crown
    n = 40; t = np.linspace(0, 2 * np.pi, n, endpoint=False); fl = 1 + .045 * (np.arange(n) % 2); zc = h + .0036
    add('hardware', [np.c_[np.full(n, x), np.cos(t) * r * (fl if g else 1), zc + np.sin(t) * r * (fl if g else 1)] for x, r, g in ((.0150, .0013, 0), (.0176, .0013, 0), (.0177, .0022, 0), (.0180, .0025, 1), (.0205, .0025, 1), (.0209, .0022, 0))], POLISH, deg=20)
    # bracelet path in the (y, z) plane, from the 12 o'clock side round under the wrist
    g = .0017; th = np.radians(np.linspace(52, 308, 40)); el = np.stack([(Bz + g) * np.sin(th), (A + g) * np.cos(th)], 1); q = np.concatenate([[[.0172, h + .0037], [.0196, h + .0022]], el, [[-.0196, h + .0022], [-.0172, h + .0037]]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; sp = CubicSpline(L, q)
    m = 20; ys = lambda q: np.where(q < L[-1] / 2, .0172 + q, -(.0172 + L[-1] - q)); drop = lambda q: h + .0017 + .0020 * np.exp(-np.minimum(q, L[-1] - q) / .004)       # the open bracelet lying on a tray
    pitch = L[-1] / m; mid = L[-1] / 2; clasp = 2.0 * pitch
    def link(s0, s1, x0, x1, t, look, ends=.0005, dome=.00035):
        """One link between path lengths s0, s1 and widths x0, x1"""
        a = np.array([0, .035, .10, .25, .40, .60, .75, .90, .965, 1]); c = (s0 + s1) / 2; p0, p1 = sp(s0), sp(s1); d = norm(p1 - p0); n = np.array([-d[1], d[0]]); n = n * np.sign(n @ p0)
        crown = t * .5 + dome * (1 - (2 * a - 1) ** 2); crown[[0, -1]] -= .16 * t; crown[[1, -2]] -= .035 * t; run = np.r_[a, a[::-1][[0, 1, -2, -1]]]; high = np.r_[crown, np.array([-.34, -.5, -.5, -.34]) * t]        # a rigid piece: flat back, slightly domed face, broken edges
        mid_ = (p0 + p1) / 2; g = np.linalg.norm(p1 - p0); w = mid_ + ((run - .5) * g)[:, None] * d + high[:, None] * n; ctr = mid_
        k.lay = lambda X, ctr=ctr, d=d, n=n, c=c: flat(np.stack([(q := loc(X))[:, 0], ys(c) + (q[:, 1:] - ctr) @ d, drop(c) + (q[:, 1:] - ctr) @ n], 1)); R = []
        for x, v in ((x0, .72), (x0 + ends * .3, .90), (x0 + ends, 1.), (x1 - ends, 1.), (x1 - ends * .3, .90), (x1, .72)): R.append(np.c_[np.full(len(run), x), ctr + ((run - .5) * g * (1 - (1 - v) * t / g))[:, None] * d + (high * v)[:, None] * n])
        add('hardware', R, look, deg=33)
    hw = lambda s: .0100 - .0022 * (1 - abs(s - mid) / mid)
    for i in range(m):                                                 # outer rows
        s0 = i * pitch; s1 = s0 + pitch - .0003; w = hw((s0 + s1) / 2)
        if s1 > mid - clasp + .001 and s0 < mid + clasp - .001: continue
        for sx in (1, -1): a, b = sorted((sx * w, sx * w * .46)); link(s0, s1, a, b, .0030, SATIN)
    for i in range(m - 1):                                             # middle row, half a link further
        s0 = (i + .5) * pitch; s1 = s0 + pitch - .0003; w = hw((s0 + s1) / 2) * .44
        if s1 > mid - clasp + .004 and s0 < mid + clasp - .004: continue
        link(s0, s1, -w, w, .0031, POLISH)
    for s0 in (.0002, L[-1] - .5 * pitch): w = hw(s0) * .44; link(s0, s0 + .5 * pitch - .0003, -w, w, .0031, POLISH)
    for a, b in ((-1, -.02), (.02, 1)): link(mid + a * clasp, mid + b * clasp, -.0081, .0081, .0030, SATIN, dome=.0002)
    link(mid - .0022, mid + .0022, -.0086, .0086, .0040, POLISH, dome=.0002)
    return k, f
if __name__ == '__main__':
    B = C.Body(); k, f = build(B); g = GOODS['watch-silver']; o, x, y, z = wrist(B); print('centre', o, 'normal', z, 'tris', sum(len(p.T) for p in k.parts))
    if '+draft' in sys.argv: G.occlusion(k.parts, .006)
    else:
        head = lambda X: (((X - o) @ z) > A - .0004) & (np.abs((X - o) @ y) < .0190); G.export('watch-silver', k.parts, B, joints=('lowerarm_l',), rigid=[(head, o + z * .022)], hide=False, reach=.006); K.publish('watch-silver', [], fits=['regular'])
    if '+rest' in sys.argv:
        X = G.lying(k.parts); b = np.concatenate(X); print('rest', b.min(0), b.max(0)); [setattr(p, 'X', x) for p, x in zip(k.parts, X)]
        W.view(k.parts, os.path.join(C.CACHE, 'watch-silver.rest.png'), [dict(az=0, el=35, at=(0, 0, 0), w=.24), dict(az=0, el=50, at=(0, 0, 0), w=.09)], g['hex'], g['fabric']); sys.exit()
    W.view(k.parts, os.path.join(C.CACHE, 'watch-silver.png'), g['views'], g['hex'], g['fabric'])
