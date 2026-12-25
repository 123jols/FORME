"""crossbody-black: nylon messenger bag at the right hip, webbing over the left shoulder. python goods_bag.py crossbody-black[+draft][+rest][+on]

Bag axes: x towards the wearer's right seen from behind, y up, z away from the body. The strap is the taut line (convex hull) around whatever top is worn;
the morph `over` moves it out for jackets and hoodies.
"""
import numpy as np, trimesh
from scipy.ndimage import gaussian_filter1d
import garments_core as C   # first: it puts embree on the path
from trimesh.ray.ray_pyembree import RayMeshIntersector
import garments_preview as Pv, goods_more as M
from goods_core import Kit, along, norm, oriented, rigid, smooth, solid
from goods_more import band
from goods_wear import Cover, UP, frame_ring, rail, rounded, worn
lin = np.linspace
NYLON, GLOSS = None, dict(fabric='nylon', tint=1.0, rough=.16, coat=.8); WEB = dict(fabric='twill', tint=1.25, rough=.62); GUN = dict(fabric='metal', hex='#8f9092', rough=.24); STEEL = dict(fabric='metal', hex='#cfcfcc', rough=.18)
W, H, D = .250, .185, .060

class Torso(Cover):
    """Body and tops without the arms and sleeves"""
    def __init__(s, B, tops):
        neck = B.v[(np.abs(B.v[:, 0] - .088) < .012) & (B.arm < .45) & (B.v[:, 1] < 1.56), 1].max() + .03; print('neck cut', round(neck, 3))
        m = []; arm = np.array([any(q in n for q in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'pinky', 'ring', 'thumb')) for n in B.names]); m.append(trimesh.Trimesh(B.v, B.f[(B.arm[B.f] < .45).all(1) & (B.v[B.f][..., 1] < neck).all(1)], process=False))
        for gid, fits in tops:
            for p in Pv.read(gid)[0]:
                if p['slot'] == 'stitch': continue
                a = (p['jw'] * arm[p['ji'].astype(int)]).sum(1); T = p['T'][(a[p['T']] < .55).all(1)]
                for f in fits: m.append(worn(p['X'] + (p['m'][f] if f else 0), T))
        s.r = RayMeshIntersector(trimesh.util.concatenate(m))

def outline(n=112):
    """Front view of the bag, anticlockwise: straight top with small corners, sides running into a deep curved bottom."""
    x, y = [], []; t = lin(0, np.pi, 200); bx, by = np.cos(t), np.sin(t); P = np.concatenate([np.stack([np.sign(bx) * np.abs(bx) ** .62 * W / 2, -np.abs(by) ** .80 * H * .72 + H * .18], 1)[::-1], [[W / 2 * .985, H * .40]], [[W / 2 * .955, H * .485]], [[W / 2 * .91, H * .50]], [[-W / 2 * .91, H * .50]], [[-W / 2 * .955, H * .485]], [[-W / 2 * .985, H * .40]]])
    P = np.concatenate([P, P[:1]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; keep = np.r_[True, np.diff(d) > 1e-9]; s = lin(0, d[-1], n, endpoint=False); return np.stack([np.interp(s, d[keep], P[keep, i]) for i in (0, 1)], 1)

def taut(cov, A, S, E, half, gap, side, n=132):
    """Strap centre line A - shoulder S - E: a string pulled tight over the clothes, across the back and down the chest. Returns rows (n, 5, 3), their normals, centre line and its normals."""
    def polar(p): c = np.stack([.25 * p[:, 0], np.minimum(p[:, 1], 1.24), np.full(len(p), .0)], 1); d = p - c; r = np.linalg.norm(d, axis=1); return c, d / r[:, None], r
    def surf(p): c, d, r = polar(p); R = .8 - cov.inward(c + d * .8, -d); R[~np.isfinite(R)] = 0; return c, d, r, R
    def even(p, m): L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return np.stack([np.interp(lin(0, L[-1], m), L, p[:, i]) for i in range(3)], 1)
    def side_of(P0, way, m):
        X = even(np.array(way), m)
        for it in range(1500):
            X[1:-1] = .5 * X[1:-1] + .25 * (X[:-2] + X[2:]); c, d, r, R = surf(X); out = r < R + gap; out[[0, -1]] = False; X[out] = (c + d * (R + gap)[:, None])[out]
            if it % 50 == 49: X = even(X, m)
        return X
    back = side_of(A, [A, (A + S) / 2 - [0, 0, .25], S], 50); front = side_of(S, [S, [0, 1.30, .30], [-.22, 1.15, .12], E], 80)
    X = even(np.concatenate([back, front[1:]]), 600); f = smooth(0, .03, np.minimum(lin(0, 1, 600), 1 - lin(0, 1, 600)))[:, None]; X = X * (1 - f) + gaussian_filter1d(X, 7, axis=0, mode='nearest') * f; c, d, r, R = surf(X); push = np.maximum(R + gap * .8 - r, 0); push[:12] = push[-12:] = 0; X = even(X + d * gaussian_filter1d(push, 4)[:, None], n)
    t = norm(np.gradient(X, axis=0)); d = polar(X)[1]; d = norm(d - (d * t).sum(1)[:, None] * t); sd = np.cross(d, t)
    # the edges follow the slope of the cloth under them
    lift = [(lambda q: q[3] - q[2])(surf(X + sd * half * q)) for q in (-1, 1)]; on = np.exp(-np.maximum((lambda q: q[2] - q[3])(surf(X)) - gap, 0) / .006); k = gaussian_filter1d(np.clip((lift[1] - lift[0]) / 2, -.014, .014) * on, 4, mode='nearest'); sd = norm(sd + d * (k / half)[:, None])
    # at both ends the webbing turns to lie flat in its ring
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; w = 1 - smooth(.008, .085, np.minimum(L, L[-1] - L)); e = side * np.where((L < L[-1] / 2), np.sign(sd[6] @ side), np.sign(sd[-7] @ side))[:, None]; sd = sd * (1 - w)[:, None] + e * w[:, None]; sd = norm(sd - (sd * t).sum(1)[:, None] * t); N = norm(np.cross(t, sd)); return X[:, None] + sd[:, None] * (lin(-1, 1, 5) * half)[None, :, None], np.repeat(N[:, None], 5, 1), X, N

def crossbody(B):
    k = Kit(0, .8); tops = [('tee-heavyweight', ('', 'fit_relaxed', 'fit_oversized'))]; cov = Torso(B, tops + [('wide-denim', ('', 'fit_oversized'))]); thick = Torso(B, tops + [('leather-jacket-brown', ('', 'fit_oversized')), ('wide-denim', ('',))])
    az = np.radians(33); z = np.array([-np.sin(az), .06, -np.cos(az)]); z = norm(z); x = norm(np.cross(UP, z)); y = np.cross(z, x); q = np.radians(-9); x, y = x * np.cos(q) + y * np.sin(q), y * np.cos(q) - x * np.sin(q); Rm = np.stack([x, y, z]); bend = lambda p: p - np.stack([0 * p[..., 0], 0 * p[..., 0], p[..., 0] ** 2 / .62], -1)
    def seat(cv):
        """Origin of the bag: its back just touches the clothes"""
        gx, gy = (a.ravel() for a in np.meshgrid(lin(-.11, .11, 13), lin(-.10, .08, 11))); o = np.array([-.010, 1.035, .02]); p = o + bend(np.stack([gx, gy, 0 * gx], 1)) @ Rm; d = .5 - cv.inward(p + z * .5, -z); return o + z * (np.percentile(d[np.isfinite(d)], 96) + .003)
    o1, o2 = seat(cov), seat(thick); f = lambda p: o1 + bend(np.asarray(p, 'f8')) @ Rm; k.lay = lambda X: (X - o1) @ Rm.T; shift = lambda X: X + (o2 - o1); start = 0
    out = outline(); c = np.array([0, .004]); lvl = lambda s, h: f(np.c_[c + (out - c) * s, np.full(len(out), h)]) if np.ndim(h) == 0 else f(np.c_[c + (out - c) * s, h]); puff = lambda s: .012 * (1 - s ** 2.4)
    # body: back panel, gusset, padded front; piping on both seams
    solid(k, 'main', [lvl(s, h) for s, h in ((.0, 0), (.5, 0), (.94, 0), (.985, .0022), (1, .006), (1.012, D * .35), (1.012, D * .65), (1, D - .006), (.985, D - .0016), (.94, D + puff(.94)), (.8, D + puff(.8)), (.6, D + puff(.6)), (.4, D + puff(.4)), (.2, D + puff(.2)), (0, D + puff(0)))], cap=False, look=NYLON, deg=55)
    for h in (.0045, D - .0045): p = lvl(1.004, h); k.tube('main', np.concatenate([p, p[:1]]), .0019, 6, up=z, closed=True, look=dict(fabric='nylon', tint=.8, rough=.4), carrier=False)
    ang = np.arctan2(out[:, 1] - c[1], out[:, 0] - c[0]); rad = np.linalg.norm(out - c, axis=1); so = np.argsort(ang); reach = lambda X, Y: np.interp(np.arctan2(Y - c[1], X - c[0]), np.r_[ang[so] - 2 * np.pi, ang[so], ang[so] + 2 * np.pi], np.tile(rad[so], 3)); front = lambda X, Y: D + puff(np.clip(np.hypot(X - c[0], Y - c[1]) / reach(X, Y), 0, 1))
    # front pocket: same curve, smaller, standing off the front
    pc = np.array([0, -.022]); po = pc + (out - np.array([0, 0])) * [.78, .66]; ps = lambda s, h: (lambda q: f(np.c_[q, front(q[:, 0], q[:, 1]) + h]))(pc + (po - pc) * s); pk = lambda s: .017 + .007 * (1 - s ** 2.2)
    solid(k, 'main', [ps(s, h) for s, h in ((1.0, -.001), (1.006, .006), (1, .0135), (.975, .0165), (.9, pk(.9)), (.7, pk(.7)), (.45, pk(.45)), (.2, pk(.2)), (0, pk(0)))], cap=False, look=NYLON, deg=55); p = ps(1.004, .0140); k.tube('main', np.concatenate([p, p[:1]]), .0015, 6, up=z, closed=True, look=dict(fabric='nylon', tint=.8, rough=.4), carrier=False)
    pang = np.arctan2(po[:, 1] - pc[1], po[:, 0] - pc[0]); prad = np.linalg.norm(po - pc, axis=1); ps_ = np.argsort(pang); preach = lambda X, Y: np.interp(np.arctan2(Y - pc[1], X - pc[0]), np.r_[pang[ps_] - 2 * np.pi, pang[ps_], pang[ps_] + 2 * np.pi], np.tile(prad[ps_], 3)); pfront = lambda X, Y: front(X, Y) + pk(np.clip(np.hypot(X - pc[0], Y - pc[1]) / preach(X, Y), 0, 1))
    # glossy flap over the pocket, a few soft waves in the coated cloth
    u, v = lin(-1, 1, 41), lin(0, 1, 21); hw = W * .39 * (1.02 - .10 * v ** 3); X = u[:, None] * hw[None]; yt = pc[1] + H * .66 * .5 + .006; Y = yt - v[None] * (.074 + .020 * (1 - np.abs(u[:, None]) ** 2.6)); zf = pfront(X, Y) + .0026 + .0011 * np.sin(u[:, None] * 5.1 + 3 * v[None]) * v[None] + .0008 * np.sin(u[:, None] * 11 - 5 * v[None]) * v[None] * (1 - v[None] * .4); hinge = smooth(0, .10, v)[None]; zf = zf * hinge + (front(X, Y) + .0150) * (1 - hinge); zf = gaussian_filter1d(gaussian_filter1d(zf, 1.2, axis=0, mode='nearest'), 1.0, axis=1, mode='nearest') + .0012
    P = f(np.stack([X, Y, zf], -1)); N = norm(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))); N *= np.sign((N * z).sum()); from goods_last import sheet; sheet(k, 'main', P, N, off=.0008, base=-.0014, soft=.0010, stitch=('b1', 'a0', 'a1'), inset=(.0045,), look=GLOSS, col=1.)
    # zips: tape, teeth and puller. One closes the bag along the top of the front, one runs above the pocket.
    def zipper(y0, w, sag, pull, hgt=.0008):
        t = lin(-1, 1, 41); xs = t * w / 2; ys = y0 - sag * t ** 2; path = lambda dy, dz: f(np.stack([xs, ys + dy, front(xs, ys + dy) + dz], 1)); tape = np.stack([path(d, hgt) for d in (-.0085, -.003, .003, .0085)], 1); oriented(k, 'main', tape, z, look=dict(fabric='twill', tint=.7), carrier=False, deg=60)
        for s in (1, -1): p = path(s * .0062, hgt + .0008); k.tube('main', p, .0011, 5, up=z, look=NYLON, carrier=False); k.seam(path(s * .0098, .0006), np.tile(z, (41, 1)), look=dict(fabric='cotton', tint=1.9))
        m = int(w / .0026); tt = lin(-.985, .985, m); xt = tt * w / 2; yt_ = y0 - sag * tt ** 2; zt = front(xt, yt_) + hgt + .0002
        bx = np.array([[-.00075, -.0019, 0], [.00075, -.0019, 0], [.00075, .0019, 0], [-.00075, .0019, 0], [-.0005, -.0016, .0013], [.0005, -.0016, .0013], [.0005, .0016, .0013], [-.0005, .0016, .0013]]); F = np.array([[4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]])
        V = f((np.stack([xt, yt_, zt], 1)[:, None] + bx[None]).reshape(-1, 3)); k.add('hardware', V, (F[None] + np.arange(m)[:, None, None] * 8).reshape(-1, 3), None, 1., GUN, 20, ao=False, carrier=False)
        q = np.array([pull * w / 2, y0 - sag * pull ** 2]); b = front(q[0], q[1]) + hgt; sl = rounded(.0105, .0085, .002, 4); solid(k, 'hardware', [f(np.c_[q + sl * g, np.full(len(sl), b + h)]) for g, h in ((1, .0008), (1, .0032), (.8, .0042))], look=GUN, deg=35, carrier=False); tb = rounded(.0062, .0260, .0026, 5) + [0, -.0175]; solid(k, 'hardware', [f(np.c_[q + tb * [g, 1], np.full(len(tb), b + h)]) for g, h in ((.85, .0036), (1, .0040), (1, .0052), (.85, .0056))], look=GUN, deg=35, carrier=False)
    zipper(H * .375, W * .80, .004, .86); zipper(H * .262, W * .62, .003, -.88)
    # webbing tabs with rings at both top corners
    zc = D * .5; ring = {}
    for sx in (-1, 1):
        cx_, cy_ = sx * (W / 2 - .020), H * .5; g = lambda a, b, w0=.017: f(np.stack([np.stack([cx_ + w0 * s + 0 * a, a, b], 1) for s in (-1, 1)], 1)); a = lin(0, np.pi, 9); loop = np.concatenate([[[cy_ - .022, zc + .0310]], [[cy_ - .001, zc + .0290]], np.stack([cy_ + .0070 + .0040 * np.sin(a), zc + .0040 * np.cos(a)], 1), [[cy_ - .001, zc - .0290]], [[cy_ - .022, zc - .0310]]]); T = g(loop[:, 0], loop[:, 1]); s = lin(-1, 1, 5); T = T[:, :1] * (1 - (s[None, :, None] + 1) / 2) + T[:, 1:] * (s[None, :, None] + 1) / 2; Nt = norm(np.cross(np.gradient(T, axis=0), np.gradient(T, axis=1))); Nt *= np.sign((Nt * (T - f([[cx_, cy_ - .02, zc]]))).sum()); band(k, 'main', T, Nt, .0017, r=.0006, look=WEB)
        rc = np.array([cx_, cy_ + .0170, zc]); ring[sx] = rc; e = rounded(.0420, .0180, .0045, 6); e = np.concatenate([e, e[:1]]); k.tube('hardware', f(rc + np.c_[e, 0 * e[:, 0]]), .0017, 8, up=z, closed=True, look=GUN, deg=80)
    # snap clip and split ring hanging from the outer corner of the pocket
    lp = np.array([-W * .405, H * .20]); zb = front(lp[0], lp[1]) + .003; th = lin(0, 2 * np.pi, 25); k.tube('hardware', f(np.c_[lp[0] + .0085 * np.cos(th), lp[1] + .0085 * np.sin(th), zb + .0016 * np.sin(th)]), .0010, 6, up=z, closed=True, look=STEEL, deg=80); tb = rounded(.010, .016, .001, 2) + lp + [0, .0130]; solid(k, 'main', [f(np.c_[tb, np.full(len(tb), zb - h)]) for h in (.0032, .0010, .0002)], look=WEB, deg=40, carrier=False)
    a = lin(.0, 1, 30); cl = np.concatenate([np.stack([.0060 * np.cos(lin(-.35, np.pi, 14)), .0060 * np.sin(lin(-.35, np.pi, 14))], 1), np.stack([np.full(8, -.0060), lin(-.002, -.018, 8)], 1), np.stack([-.0060 * np.cos(lin(.2, np.pi, 10)), -.0180 - .0060 * np.sin(lin(.2, np.pi, 10))], 1), np.stack([lin(.0060, .0052, 8), lin(-.016, -.0035, 8)], 1)]); base = lp + [.0005, -.0135]; k.tube('hardware', f(np.c_[base + cl, np.full(len(cl), zb + .0010)]), .0014, 8, up=z, look=STEEL, deg=80, caps=True)
    sw = [(-.0245, .0032), (-.0275, .0036), (-.0285, .0024), (-.0310, .0024), (-.0320, .0034), (-.0345, .0030)]; t = lin(0, 2 * np.pi, 16, endpoint=False); solid(k, 'hardware', [f(np.stack([base[0] + r * np.cos(t), np.full(16, base[1] + h), zb + .0010 + r * np.sin(t)], 1)) for h, r in sw], look=STEEL, deg=40)
    nb = len(k.parts)
    for p in k.parts: p.morph['over'] = shift
    # strap
    def shoulder(cv): p = np.array([[.088, 1.75, .012]]); return p[0] - UP * cv.inward(p, -UP[None])[0]
    half = .0190; line = []
    for cv, oo in ((cov, o1), (thick, o2)):
        r = {s: oo + bend(ring[s] + [0, .0015, 0]) @ Rm for s in ring}; line.append(taut(cv, r[-1], shoulder(cv), r[1], half, .0042, x)); print('strap', round(np.linalg.norm(np.diff(line[-1][2], axis=0), axis=1).sum(), 3), 'm')
    (Q, N, X, Nn), (_, _, X2, N2) = line; n = len(X)
    # lying: folded in a zigzag behind the bag
    top, bot = H * .36, -H * .30; Ls = np.linalg.norm(np.diff(X, axis=0), axis=1).sum(); zz = [np.array([ring[-1][0], ring[-1][1] + .0015, zc]), np.array([-.090, H * .5 + .026, zc - .020]), np.array([-.088, H * .5 + .010, -.010])]; m = 6; xs = lin(-.080, .080, m + 1)
    for i in range(m): dz = -.016 - .0065 * i; a, b = ((top, bot) if i % 2 == 0 else (bot, top)); zz += [np.array([xs[i], a, dz]), np.array([xs[i + 1], b, dz])]
    zz += [np.array([.088, H * .5 + .018, -.016 - .0065 * m]), np.array([.090, H * .5 + .030, zc - .020]), np.array([ring[1][0], ring[1][1] + .0015, zc])]; zz = np.array(zz); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(zz, axis=0), axis=1))]; print('folded', round(d[-1], 3), 'of', round(Ls, 3)); fold = np.stack([np.interp(lin(0, d[-1], 900), d, zz[:, i]) for i in range(3)], 1); fold = gaussian_filter1d(fold, 3.5, axis=0, mode='nearest'); tf = norm(np.gradient(fold, axis=0)); nf = np.cross([1., 0, 0], tf); nf = norm(nf) * (np.sign((np.cross([1., 0, 0], tf[2]))[2]) or 1)
    up_ = lambda A, m_=900: np.stack([np.interp(lin(0, 1, m_), lin(0, 1, len(A)), A[:, i]) for i in range(3)], 1); k.lay = along(up_(X), up_(Nn), fold, nf if (np.cross(tf[5], nf[5]) @ np.array([1., 0, 0])) * (np.cross(norm(X[3] - X[0]), Nn[2]) @ x) > 0 else -nf); over = along(up_(X), up_(Nn), up_(X2), up_(N2))
    band(k, 'main', Q, N, .0019, r=.0005, look=WEB, col=1.)
    s0, s1 = int(n * .20), int(n * .235)                                  # the doubled end runs from the ring up to the slider on the back
    band(k, 'main', Q[2:s1 + 3] + N[2:s1 + 3] * .0021, N[2:s1 + 3], .0018, r=.0005, look=WEB, col=.94)
    for v in (0, 4): k.seam(Q[:, v] + (Q[:, 2] - Q[:, v]) * .16 + N[:, v] * .0020, N[:, v], look=dict(fabric='cotton', tint=1.8), col=.9)
    i = s1; tg = norm(X[i + 1] - X[i - 1]); nn = Nn[i]; sd = np.cross(tg, nn); g = lambda p: X[i] + p[:, :1] * sd + p[:, 1:2] * tg + p[:, 2:] * nn; frame_ring(k, 'hardware', rounded(.0420, .0230, .0030, 5), .0040, .0008, .0058, g, bevel=.0010, look=GUN, deg=30); bar = lin(-.0212, .0212, 5); rail(k, 'hardware', g(np.stack([bar, 0 * bar, 0 * bar + .0055], 1)), tg, nn, .0048, .0026, look=GUN, deg=40)
    for s in (0, n - 1): u = min(max(s, 3), n - 4); a = (X[3] - X[0]) if s == 0 else (X[-4] - X[-1]); c0 = X[s] + norm(a) * .020; j = np.abs(np.linalg.norm(X - c0, axis=1)).argmin(); w_ = Q[j, 0] - Q[j, 4]; q_ = np.stack([X[j] + w_ * .40 + Nn[j] * .0043, X[j] - w_ * .40 + Nn[j] * .0043]); q_ = lin(0, 1, 9)[:, None] * (q_[1] - q_[0]) + q_[0]; k.seam(q_, np.tile(Nn[j], (9, 1)), look=dict(fabric='cotton', tint=1.8))
    for p in k.parts[nb:]: p.morph['over'] = over
    k.bag = o1; bagpts = np.concatenate([p.X for p in k.parts[:nb]]); from scipy.spatial import cKDTree; tr = cKDTree(bagpts); k.inbag = lambda V: tr.query(V)[0] < 2e-5; return k

if __name__ == '__main__':
    M.main({'crossbody-black': (crossbody, dict(joints=('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'neck_01'), hide=False, reach=.02, follow='tee-heavyweight'), {})})
