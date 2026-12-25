"""The shoe last and the parts every shoe is built from.

The upper is a loft: u in 0..1 runs around the sole edge (heel, outside, toe, inside), t from the sole up to the topline.
Panels, seams, eyelets and laces are placed in (u, t), so they always lie on the leather.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from goods_core import Kit, norm, oriented, smooth
import garments_core as C
CX = .148
# sole edge: x outwards +, z forwards
OUT = np.array([(0, -.060), (.024, -.051), (.0345, -.025), (.0350, .01), (.0370, .05), (.0432, .088), (.0490, .125), (.0472, .160), (.0360, .195), (.0130, .2165), (-.0075, .2195), (-.0265, .207),
                (-.0405, .180), (-.0460, .145), (-.0450, .115), (-.0385, .08), (-.0325, .045), (-.0330, .01), (-.0335, -.025), (-.023, -.051)])
# topline point, then three shaping points (share of the way in, outward metres, height)
LOW = [((0, .079, -.0515), (0, .006, .020), (.2, .009, .046), (.9, -.003, .064)), ((.019, .0765, -.0445), (0, .006, .020), (.3, .008, .044), (.95, -.002, .062)), ((.0315, .065, -.022), (0, .005, .018), (0, .006, .038), (1, -.001, .053)),
       ((.0335, .0605, .010), (0, .005, .017), (0, .006, .035), (1, .001, .049)), ((.0290, .076, .037), (0, .005, .018), (0, .006, .038), (.6, .004, .062)), ((.0225, .0865, .057), (0, .005, .018), (.05, .005, .038), (.55, .006, .068)),
       ((.0175, .073, .086), (0, .005, .018), (.10, .005, .036), (.6, .004, .058)), ((.0140, .0615, .110), (0, .005, .018), (.12, .003, .034), (.6, .001, .050)), ((.0085, .0555, .1265), (0, .004, .020), (.10, .002, .036), (.55, 0, .047)),
       ((.0030, .0535, .1310), (0, .003, .022), (.08, .002, .037), (.5, 0, .0445)), ((-.0025, .0535, .1310), (0, .003, .022), (.08, .002, .037), (.5, 0, .0445)), ((-.0080, .0550, .1275), (0, .004, .021), (.10, .002, .037), (.55, 0, .0465)),
       ((-.0130, .0605, .112), (0, .004, .019), (.12, .003, .036), (.6, .001, .051)), ((-.0165, .0715, .091), (0, .004, .018), (.10, .004, .038), (.6, .003, .058)), ((-.0200, .083, .070), (0, .004, .018), (.06, .004, .040), (.6, .004, .066)),
       ((-.0240, .0855, .050), (0, .003, .019), (.05, .003, .042), (.6, .003, .068)), ((-.0290, .071, .032), (0, .003, .019), (0, .004, .038), (.6, .002, .060)), ((-.0305, .0615, .008), (0, .004, .018), (0, .005, .036), (1, .001, .050)),
       ((-.0300, .066, -.020), (0, .005, .018), (0, .006, .038), (1, -.001, .054)), ((-.018, .0765, -.0445), (0, .006, .020), (.3, .008, .044), (.95, -.002, .062))]

def periodic(P): P = np.asarray(P, 'f8'); n = len(P); f = CubicSpline(np.arange(n + 1) / n, np.concatenate([P, P[:1]]), bc_type='periodic'); return lambda u: f(np.asarray(u, 'f8') % 1)

class Last:
    def __init__(s, keys=LOW, out=OUT, y0=.002):
        s.o, s.y0, s.puff = periodic(out), y0, None; s.k = periodic(np.array([np.concatenate([np.ravel(c) for c in k]) for k in keys])); s.fu = np.linspace(0, 1, 4001); s.fz = s.o(s.fu)
    def u(s, z, side=1):
        """Position on the sole edge at length z, side 1 = outside, -1 = inside"""
        i = (s.fz[:, 0] > .001) if side > 0 else (s.fz[:, 0] < -.004); z = np.asarray(z, 'f8'); a, b = s.fz[i, 1], s.fu[i]; o = np.argsort(a); return np.interp(z, a[o], b[o])
    def edge(s, u):
        d = s.o(np.asarray(u) + 5e-4) - s.o(np.asarray(u) - 5e-4); return s.o(u), norm(np.stack([d[..., 1], -d[..., 0]], -1))
    def raw(s, u, t):
        o, n = s.edge(u); K = s.k(u); S = np.stack([o[..., 0], np.full(o.shape[:-1], s.y0), o[..., 1]], -1); T = K[..., :3]; N = np.stack([n[..., 0], 0 * n[..., 0], n[..., 1]], -1); P = [S]
        for i in (3, 6, 9): q = S + (T - S) * K[..., i:i+1] + N * K[..., i+1:i+2]; q[..., 1] = K[..., i+2]; P.append(q)
        P.append(T); t = np.asarray(t, 'f8')[..., None]; r = 1 - t; return r**4 * P[0] + 4*r**3*t * P[1] + 6*r*r*t*t * P[2] + 4*r*t**3 * P[3] + t**4 * P[4]
    def __call__(s, u, t, off=0.):
        """Point and outward normal"""
        u, t = np.broadcast_arrays(np.asarray(u, 'f8'), np.asarray(t, 'f8')); e = 1.5e-3; p = s.raw(u, t); a = s.raw(u + e, t) - s.raw(u - e, t); b = s.raw(u, np.minimum(t + e, 1)) - s.raw(u, np.maximum(t - e, 0)); n = norm(np.cross(b, a))
        if ((n * (p - [0, .03, .08])).sum(-1)).mean() < 0: n = -n
        return p + n * (np.asarray(off) + (s.puff(u, t) if s.puff else 0.))[..., None], n
def last_sign(L):
    """The outline runs anticlockwise seen from above, so `edge` must point away from the middle."""
    o, n = L.edge(np.linspace(0, 1, 50)); return np.sign(((o - [0, .08]) * n).sum(1).mean())
assert last_sign(Last()) > 0

def rows(n, a=0., b=1.):
    """t values, closer together where the side turns over"""
    t = np.linspace(0, 1, 400); d = 1 + 1.6 * np.exp(-((t - .22) / .16) ** 2); c = np.r_[0, np.cumsum((d[1:] + d[:-1]) / 2)]; c /= c[-1]; lo, hi = np.interp([a, b], t, c); return np.interp(np.linspace(lo, hi, n), c, t)
def panel(kit, L, slot, U, Tt, off=.0014, **k):
    """Leather piece on the upper over the (u, t) grid U, Tt (a, b)"""
    return sheet(kit, slot, *L(*np.broadcast_arrays(U, Tt), off), off=off, **k)
def around(shell, z, phi, off=0., y=.03, x=0., cast=None):
    """Points on the shell seen from its long axis: z (a, b) lengths, phi (a, b) angles from straight up, positive towards the outside."""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    import garments_finish as F
    z, phi = np.broadcast_arrays(np.asarray(z, 'f8'), phi); s = z.shape; d = np.stack([np.sin(phi), np.cos(phi), 0 * phi], -1).reshape(-1, 3); o = np.stack([np.full(s, x), np.full(s, y), z], -1).reshape(-1, 3); h, i, t = RayMeshIntersector(trimesh.Trimesh(shell.X, shell.T, process=False)).intersects_location(o, d, multiple_hits=False)
    assert len(np.unique(i)) == len(o), 'strap misses the shoe'; P, N = np.zeros((len(o), 3)), np.zeros((len(o), 3)); vn = F.vnormals(shell.X, shell.T, shell.weld); b = trimesh.triangles.points_to_barycentric(shell.X[shell.T[t]], h, method='cross'); n = norm((vn[shell.T[t]] * b[..., None]).sum(1)); n *= np.sign((n * d[i]).sum(1, keepdims=True)); P[i], N[i] = h + n * off, n
    return P.reshape(*s, 3), N.reshape(*s, 3)
def sheet(kit, slot, P, N, off=.0014, base=-.0004, soft=.0006, stitch=(), inset=(.0022,), col=1., scol=1., look=None, slook=None, name=''):
    """Leather piece with its face at P (a, b, 3), lying off above the shoe, with a rounded edge. stitch: which edges get seams, from 'a0', 'a1', 'b0', 'b1'."""
    def rim(P, N, o):
        i0 = P[:, 0] + norm(P[:, 1] - P[:, 0]) * soft; i1 = P[:, -1] + norm(P[:, -2] - P[:, -1]) * soft; n = lambda j: N[:, j]
        return np.concatenate([(P[:, 0] + n(0) * (base - off))[:, None], (P[:, 0] - n(0) * off * .35)[:, None], i0[:, None], P[:, 1:-1], i1[:, None], (P[:, -1] - n(-1) * off * .35)[:, None], (P[:, -1] + n(-1) * (base - off))[:, None]], 1), np.concatenate([N[:, :1]] * 3 + [N[:, 1:-1]] + [N[:, -1:]] * 3, 1)
    Q, M = rim(P, N, off); Q2, M2 = rim(Q.transpose(1, 0, 2), M.transpose(1, 0, 2), off); Q, M = Q2.transpose(1, 0, 2), M2.transpose(1, 0, 2)
    p = oriented(kit, slot, Q, M, col=col, look=look, deg=62, name=name)
    E = dict(a0=(P[0], N[0], P[1] - P[0]), a1=(P[-1], N[-1], P[-2] - P[-1]), b0=(P[:, 0], N[:, 0], P[:, 1] - P[:, 0]), b1=(P[:, -1], N[:, -1], P[:, -2] - P[:, -1]))
    for e in stitch:
        q, n, d = E[e]; tg = norm(np.gradient(q, axis=0)); d = norm(d - (d * tg).sum(-1, keepdims=True) * tg)
        for w in inset: kit.seam(q + d * w + n * .00005, n, col=scol, look=slook)
    return p
def strip(us, t0, t1, nb=6): us = np.asarray(us); f = np.linspace(0, 1, nb); t0, t1 = (np.broadcast_to(x, us.shape)[:, None] for x in (t0, t1)); return us[:, None], t0 * (1 - f) + t1 * f
def line(kit, L, us, ts, off=.0001, **k): P, N = L(us, ts, off); kit.seam(P, N, **k)

def upper(kit, L, pad, slot='main', nu=96, nt=16, inner=8, col=1., lcol=.62, bottom=.12, look=None, lslot='main', llook=None, wrinkle=None, ts=None):
    """Outer leather, rolled topline and inner lining down to the footbed. pad(u) is the thickness at the topline."""
    u = np.arange(nu) / nu; t = rows(nt) if ts is None else np.asarray(ts); nt = len(t); UU, TT = np.broadcast_arrays(u[:, None], t[None]); O = np.zeros(UU.shape)
    if wrinkle: O = O + wrinkle(UU, TT)
    P, N = L(UU, TT, O); th = pad(u)[:, None]; a, n = P[:, -1], N[:, -1]; up = norm(P[:, -1] - P[:, -2]); ang = np.linspace(0, np.pi, 5)[1:]
    R = np.stack([a - n * th / 2 + (n * np.cos(x) + up * np.sin(x) * .8) * th / 2 for x in ang], 1); oriented(kit, slot, np.concatenate([P, R], 1), np.concatenate([N, *[N[:, -1:]] * len(ang)], 1), wrap=True, col=np.concatenate([np.full((nu, nt), col), np.full((nu, len(ang)), col)], 1) if np.ndim(col) == 0 else col, look=look, deg=70, name='shell')
    tt = np.linspace(.95, bottom, inner); I, M = L(u[:, None], tt[None]); I = I - M * np.clip(th, .0015, .006)[:, :, None][:, :, 0][..., None]; I = np.concatenate([R[:, -1:], I], 1)
    kit_n = np.concatenate([M[:, :1], M], 1); oriented(kit, lslot, I, -kit_n, wrap=True, col=lcol, look=llook, deg=70, name='lining')
    o, n = L.edge(u); F = [np.stack([(o - n * d)[:, 0], np.full(nu, y), (o - n * d)[:, 1]], 1) for d, y in ((-.001, .006), (.004, .003))]; mid = F[-1].copy(); mid[:, 0] = np.interp(mid[:, 2], [-.05, .06, .21], [0, .001, -.006]); mid[:, 1] = .002; mid[:, 2] = np.clip(mid[:, 2], -.045, .195)
    oriented(kit, lslot, np.stack([*F, mid], 1), np.tile([0, 1., 0], (nu, 3, 1)), wrap=True, col=lcol, look=llook, name='footbed')

def cull(kit, reach=.0045, sink=.0004):
    """Removes the base leather where a panel lies on it and sinks it a little next to the panel edges."""
    import trimesh, garments_finish as F
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    cover = [p for p in kit.parts if p.name not in ('shell', 'lining', 'footbed', 'seam', 'tongue', 'label') and p.slot in ('main', 'suede', 'accent', 'sole')]; r = RayMeshIntersector(trimesh.util.concatenate([trimesh.Trimesh(p.X, p.T, process=False) for p in cover]))
    for p in kit.parts:
        if p.name != 'shell': continue
        N = F.vnormals(p.X, p.T, p.weld)
        def hit(X, N): h, i, _ = r.intersects_location(X - N * .0012, N, multiple_hits=False); m = np.zeros(len(X), bool); m[i[np.linalg.norm(h - X[i], axis=1) < reach]] = True; return m
        v = hit(p.X, N); c = v[p.T].all(1); g = [(i / 5, j / 5) for i in range(6) for j in range(6 - i)]      # a face goes only if every sample on it is covered
        for a, b in g: w = np.array([a, b, 1 - a - b])[None, :, None]; c[c] = hit((p.X[p.T[c]] * w).sum(1), norm((N[p.T[c]] * w).sum(1)))
        p.T = p.T[~c]; p.X = p.X - N * (v * sink)[:, None]; p.under = v
        used, inv = np.unique(p.T, return_inverse=True); p.T = inv.reshape(-1, 3); p.X, p.uv, p.col, p.under = p.X[used], p.uv[used], p.col[used], v[used]; p.weld = np.unique(p.weld[used], return_inverse=True)[1].ravel()

def clip(poly, lug):
    """Sutherland-Hodgman: polygon (n, 2) cut by a convex anticlockwise lug."""
    for i in range(len(lug)):
        a, b = lug[i], lug[(i + 1) % len(lug)]; e = b - a; out = []; s = e[0] * (poly[:, 1] - a[1]) - e[1] * (poly[:, 0] - a[0])
        for j in range(len(poly)):
            p, q, sp, sq = poly[j], poly[(j + 1) % len(poly)], s[j], s[(j + 1) % len(poly)]
            if sp >= 0: out.append(p)
            if (sp >= 0) != (sq >= 0): out.append(p + (q - p) * sp / (sp - sq))
        if len(out) < 3: return None
        poly = np.array(out)
    return poly
def bars(angle, pitch, width, box, zig=0., wave=.02):
    """Parallel lugs over box (x0, z0, x1, z1), herringbone when zig > 0 (metres of offset per half wave)."""
    x0, z0, x1, z1 = box; out = []; d = np.array([np.cos(angle), np.sin(angle)]); n = np.array([-d[1], d[0]]); c = np.array([(x0 + x1) / 2, (z0 + z1) / 2]); R = np.hypot(x1 - x0, z1 - z0) / 2 + .01
    for k in range(-int(R / pitch), int(R / pitch) + 1):
        if not zig: q = np.array([c + n * k * pitch + d * sx * R + n * sy * width / 2 for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); out.append(q); continue
        m = int(R / wave) + 1
        for j in range(-m, m):
            h0, h1 = (0, zig) if j % 2 == 0 else (zig, 0); out.append(np.array([c + n * (k * pitch + h - width / 2 * s) + d * (jj * wave) for jj, h, s in ((j, h0, 1), (j + 1, h1, 1), (j + 1, h1, -1), (j, h0, -1))]))
    lim = np.array([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); return [q for q in (clip(b, lim) for b in out) if q is not None]
def lugs(kit, outline, shapes, y0, y1, slot='sole', col=1., look=None, taper=.0005, least=3e-5):
    """Tread blocks from the web y0 down to the ground y1, cut to the outline."""
    X, T, uv, k = [], [], [], 0
    for s in shapes:
        a = np.cross(s[1] - s[0], s[2] - s[0]); s = s if a > 0 else s[::-1]; p = clip(outline, s)
        if p is None: continue
        p = p[np.linalg.norm(p - np.roll(p, 1, 0), axis=1) > 2e-4]
        if len(p) < 3 or abs(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - p[:, 1] * np.roll(p[:, 0], -1))) < 2 * least: continue
        c = p.mean(0); q = c + (p - c) * (1 - taper / np.linalg.norm(p - c, axis=1, keepdims=True).clip(.001)); n = len(p); i = np.arange(n); j = (i + 1) % n
        X += [np.c_[p[:, 0], np.full(n, y0), p[:, 1]], np.c_[q[:, 0], np.full(n, y1), q[:, 1]], ]; T += [np.c_[i, j, n + j] + k, np.c_[i, n + j, n + i] + k, np.c_[0 * i[2:] + n, n + i[1:-1], n + i[2:]] + k]; uv += [p, q]; k += 2 * n
    X, T = np.concatenate(X), np.concatenate(T); return kit.add(slot, X, T, np.concatenate(uv), col, look, 30, name='tread')

def rings(kit, ctr, radii, width, y0, y1, slot='sole', n=30, col=1., look=None):
    th = np.linspace(0, 2 * np.pi, n + 1)[:, None]
    for r in radii: P = np.stack([np.concatenate([ctr[0] + q * np.cos(th), np.full_like(th, y), ctr[1] + q * np.sin(th)], 1) for q, y in ((r, y0), (r + .0004, y1), (r + width - .0004, y1), (r + width, y0))], 1); oriented(kit, slot, P, np.tile([0, -1., 0], (n + 1, 4, 1)), col=col, look=look, deg=30, name='tread')

def slab(kit, outline, y0, y1, slot='sole', col=1., look=None, bevel=.0010, taper=0., name='tread'):
    """Block with the plan `outline` (n, 2) from y0 down to y1; taper pulls the lower edge in."""
    c = outline.mean(0); q = lambda d: c + (outline - c) * (1 - d / np.linalg.norm(outline - c, axis=1, keepdims=True).clip(.004)); r = lambda o, y: np.c_[o[:, 0], np.broadcast_to(y, len(o)), o[:, 1]]
    from goods_core import solid
    return solid(kit, slot, [r(outline, y0), r(q(taper), y1 + bevel), r(q(taper + bevel), y1)], look=look, col=col, deg=30, name=name)
def cut(outline, z0, z1): return clip(clip(outline if area(outline) > 0 else outline[::-1], np.array([[-.2, z0], [.2, z0], [.2, .4], [-.2, .4]])), np.array([[-.2, -.4], [.2, -.4], [.2, z1], [-.2, z1]]))
def area(p): return np.sum(p[:, 0] * np.roll(p[:, 1], -1) - p[:, 1] * np.roll(p[:, 0], -1)) / 2
def resample(p, n): p = np.concatenate([p, p[:1]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; x = np.linspace(0, d[-1], n, endpoint=False); return np.stack([np.interp(x, d, p[:, i]) for i in (0, 1)], 1)
def pitch(drop, z0=.005, z1=.090):
    """Lowers the front of the last so that a heel can be higher than the forefoot although the body stands flat."""
    def f(X): X = X.copy(); X[:, 1] -= drop * smooth(z0, z1, X[:, 2]); return X
    return f

def edge_u(n):
    """n positions around the sole edge, closer together at the tight turns of toe and heel"""
    x = np.linspace(0, 1, 2001); d = 1 + 1.6 * np.exp(-((x - .4875) / .07) ** 2) + .8 * np.exp(-(np.minimum(x, 1 - x) / .07) ** 2); c = np.r_[0, np.cumsum((d[1:] + d[:-1]) / 2)]; return np.interp(np.arange(n) / n, c / c[-1], x)
def cup(kit, L, prof, base, slot='sole', nu=132, look=None, cols=None, deg=40, ribs=None):
    """Sole wall. prof(u, z) -> rings (outset, y) from the inner lip down to the ground edge, each (nu,). base = height of the web between the lugs."""
    u = edge_u(nu); o, n = L.edge(u); R = []
    for d, y in prof(u, o[:, 1]): p = o + n * np.broadcast_to(d, nu)[:, None]; R.append(np.stack([p[:, 0], np.broadcast_to(y, nu), p[:, 1]], 1))
    P = np.stack(R, 1); N = np.stack([n[:, 0], 0 * u, n[:, 1]], 1)[:, None].repeat(P.shape[1], 1); oriented(kit, slot, P, N, wrap=True, col=1. if cols is None else np.tile(cols, (nu, 1)), look=look, deg=deg, name='wall')
    e = R[-1]; inner = e.copy(); inner[:, 1] = base; q = o + n * (np.broadcast_to(prof(u, o[:, 1])[-1][0], nu) - .0012)[:, None]; inner[:, 0], inner[:, 2] = q[:, 0], q[:, 1]; mid = inner.copy(); mid[:, 0] = np.interp(mid[:, 2], [-.06, .06, .21], [0, .001, -.006]); mid[:, 2] = np.clip(mid[:, 2], -.040, .185)
    oriented(kit, slot, np.stack([e, inner, mid], 1), np.tile([0, -1., 0], (nu, 3, 1)), wrap=True, col=1. if cols is None else np.full((nu, 3), .8 * cols[-1]), look=look, deg=30, name='web'); return inner[:, [0, 2]]

def tongue(kit, path, half, thick, slot='main', col=1., R=.032, ns=30, nphi=24, look=None):
    """Padded tongue. path: rows (y, z, x), half and thick at the same rows. Returns y, z of the middle and the surface function."""
    s = 1 - (1 - np.linspace(0, 1, ns)) ** 1.45; path = np.asarray(path, 'f8'); k = np.linspace(0, 1, len(path)); C3 = CubicSpline(k, np.c_[path, half, thick])(s); y, z, x, w, th = C3.T; mid = np.stack([x, y, z], 1); tg = norm(np.gradient(mid, axis=0)); n = norm(np.cross(tg, [1., 0, 0])); n *= np.sign(n[:, 1:2] + n[:, 2:3] * .5)
    ph = np.linspace(0, 2 * np.pi, nphi, endpoint=False); c, d = np.cos(ph), np.sin(ph); a = np.sign(c) * np.abs(c) ** .75; h = np.sign(d) * np.abs(d) ** .8
    end = np.sqrt(np.clip(1 - np.clip((s - .84) / .16, 0, 1) ** 2 * .97, 0, 1)); W = (w * (1 - .62 * np.clip((s - .82) / .18, 0, 1) ** 2.8))[:, None] * a[None]; H = (th / 2 * end)[:, None] * h[None]
    P = mid[:, None] + np.stack([W, 0 * W, 0 * W], -1) + n[:, None] * (H - W ** 2 / (2 * R))[..., None]; P = np.concatenate([P, (mid[-1] + tg[-1] * th[-1] * .12 - n[-1] * w[-1]**2 / (6*R))[None, None].repeat(nphi, 1)]); P = P.transpose(1, 0, 2)
    kit.grid(slot, P, wrap=True, col=col, look=look, deg=75, name='tongue')
    if (np.cross(P[1:, :-1] - P[:-1, :-1], P[:-1, 1:] - P[:-1, :-1])[0:3] * n[0]).sum() < 0: kit.parts[-1].T = kit.parts[-1].T[:, ::-1]
    def at(q, v=0., off=0.):
        """q 0..1 along, v metres across -> point, normal on the front face"""
        i = lambda A: np.stack([np.interp(q, s, A[:, j]) for j in range(A.shape[1])], -1); m, nn, t = i(mid), norm(i(n)), np.interp(q, s, th * end); v = np.asarray(v, 'f8'); ww = np.interp(q, s, w); e = np.sqrt(np.clip(1 - (v / ww) ** 2, 0, 1)) ** .8
        return m + np.stack([v + 0 * t, 0 * t, 0 * t], -1) + nn * (t / 2 * e - v ** 2 / (2 * R) + off)[..., None], norm(nn + np.stack([v / R + 0 * t, 0 * t, 0 * t], -1))
    at.z = z; at.y = y; at.s = s; return at

def eyelets(kit, L, us, t, off, r=.0021, slot='main', hole=.10, metal=False, look=None):
    P, N = L(np.asarray(us), np.full(len(us), t), off)
    for p, n in zip(P, N):
        kit.disc(slot, p + n * .00012, n, r, 9, col=hole, ao=False, carrier=False, look=look)
        kit.ring('hardware' if metal else slot, p + n * .0001, n, r * 1.08, .00055 if metal else .0004, 10, 4, col=1. if metal else .72, ao=False, carrier=False, look=None if metal else look)
def laces(kit, L, ul, um, tong, t=.90, off=.0030, w=.0031, flat=.30, slot='lace', col=1., sides=6, seg=14, look=None):
    """Criss-cross lacing: out of one eyelet, over the tongue, under the other edge. ul, um = eyelets outside and inside, toe first."""
    ul, um = np.asarray(ul), np.asarray(um); zq = tong.z[::-1]; k = tong.s[::-1]
    def over(m, lift):   # height of the tongue below the middle of a crossing
        q, n = tong(np.interp(m[2], zq, k), m[0] - np.interp(m[2], zq, tong_x(tong)[::-1])); return q + n * lift
    def run(a, b, high, bar=False):
        (P, N), (Q, M) = (L(a, np.array([t, (t + 1) / 2, 1.]), np.array([off - .0010, off + .0012, .0034])), L(b, np.array([1., .95, .90]), np.array([-.0012, -.0040, -.0050])) if not bar else L(b, np.array([1., (t + 1) / 2, t]), np.array([.0034, off + .0012, off - .0010])))
        c = over((P[2] + Q[0]) / 2, w * flat + (.0011 if high else .0001)); pts = np.concatenate([P, [c], Q]); nr = np.concatenate([N, [norm(N[2] + M[0])], M]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; x = np.linspace(0, d[-1], seg)
        from scipy.interpolate import PchipInterpolator as I
        kit.tube(slot, I(d, pts)(x), w, sides, flat, up=norm(I(d, nr)(x)), col=col, look=look, carrier=False, deg=80)
    run(ul[0], um[0], False, True)
    for i in range(len(ul) - 1): run(ul[i], um[i+1], i % 2 == 0); run(um[i], ul[i+1], i % 2 == 1)
    a = len(ul) - 1; run(ul[a], um[a], True, True)
def tong_x(tong): return np.zeros_like(tong.z)
def toe_spring(rise=.010, start=.105, end=.2195, power=2., heel=0.):
    def f(X):
        X = X.copy(); X[:, 1] += rise * np.clip((X[:, 2] - start) / (end - start), 0, 1.1) ** power + heel * np.clip((-.03 - X[:, 2]) / .03, 0, 1) ** 2; return X
    return f
