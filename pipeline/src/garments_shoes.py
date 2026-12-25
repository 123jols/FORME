"""Modelled footwear on one shared last. python garments_shoes.py <id>...

The last is a loft: every point u around the sole edge owns a curve t from the sole up to the topline,
so overlays, stitching and laces are placed in (u, t) and always sit on the leather.
"""
import os, sys
from types import SimpleNamespace as NS
import numpy as np
import garments_core as C, garments_finish as F, garments_view as W, garments_catalog as K
CX = .148
# plan outline of the feather edge (x lateral +, z) and its topline point (x, y, z, vamp 0..1). Starts at the heel, goes round the outside.
OUT = np.array([(0, -.060), (.024, -.051), (.0345, -.025), (.0345, .01), (.0365, .05), (.043, .088), (.0495, .125), (.048, .160), (.037, .195), (.012, .217), (-.008, .2195), (-.026, .208),
                (-.041, .180), (-.0465, .145), (-.0455, .115), (-.0385, .08), (-.0325, .045), (-.033, .01), (-.0335, -.025), (-.023, -.051)])
LOW = np.array([(0, .080, -.043, 0), (.020, .076, -.036, 0), (.033, .063, -.012, 0), (.035, .062, .020, .1), (.027, .090, .050, .5), (.0175, .0815, .080, .9), (.0125, .068, .108, 1), (.007, .0565, .130, 1), (.002, .0535, .137, 1), (.0005, .053, .139, 1),
                (-.0005, .053, .139, 1), (-.002, .0535, .138, 1), (-.006, .0555, .133, 1), (-.0125, .0665, .111, 1), (-.0165, .078, .087, 1), (-.0215, .090, .058, .8), (-.031, .078, .035, .3), (-.034, .064, .008, 0), (-.032, .064, -.015, 0), (-.019, .076, -.036, 0)])

def closed(P, n):
    """Periodic Catmull-Rom through the key points, n samples per key, returns function of u in 0..1"""
    m = len(P)
    def f(u):
        x = np.asarray(u, 'f8') % 1 * m; i = np.floor(x).astype(int); t = (x - i)[..., None]; a, b, c, d = (P[(i+k) % m] for k in (-1, 0, 1, 2))
        return .5*(2*b + (c-a)*t + (2*a-5*b+4*c-d)*t**2 + (3*b-a-3*c+d)*t**3)
    return f

class Last:
    def __init__(s, top=LOW, y0=.004, toe=.036, bulge=.0085, scale=1.):
        s.o, s.top, s.y0, s.toe, s.b = closed(OUT*scale, 0), closed(np.asarray(top, 'f8'), 0), y0, toe, bulge
    def out(s, u):
        e = 1e-3; d = s.o(u + e) - s.o(u - e); n = np.stack([-d[..., 1], d[..., 0]], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return s.o(u), -n
    def raw(s, u, t):
        o, n = s.out(u); T = s.top(u); k = np.clip(T[..., 3:4], 0, 1); S = np.stack([o[..., 0], np.full(o.shape[:-1], s.y0), o[..., 1]], -1); N = np.stack([n[..., 0], 0*n[..., 0], n[..., 1]], -1); T = T[..., :3]
        h = T[..., 1:2] - s.y0; up = np.array([0, 1., 0]); front = np.clip((S[..., 2:3] - .12)/.08, 0, 1)
        P1 = S + up*(h*.45*(1-k) + (s.toe*(.75 + .25*front))*k) + N*s.b
        d = S - T; d[..., 1] = 0; ln = np.linalg.norm(d, axis=-1, keepdims=True)
        P2 = T + (1-k)*(-up*h*.35 + N*s.b) + k*(d*(.50 + .06*front) - up*.004)
        t = np.asarray(t)[..., None]; return (1-t)**3*S + 3*t*(1-t)**2*P1 + 3*t*t*(1-t)*P2 + t**3*T
    def __call__(s, u, t, off=0.):
        u, t = np.broadcast_arrays(np.asarray(u, 'f8'), np.asarray(t, 'f8')); p = s.raw(u, t); e = 2e-3
        a = s.raw(u+e, t) - s.raw(u-e, t); b = s.raw(u, np.minimum(t+e, 1)) - s.raw(u, np.maximum(t-e, 0)); n = np.cross(b, a); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
        n *= np.sign((n*(p - [0, .03, .08])).sum(-1, keepdims=True).mean()) or 1; return p + n*np.asarray(off)[..., None], n

class Kit:
    """Collects parts for the left side and mirrors them."""
    def __init__(s, cx=CX): s.parts, s.nw, s.cx = [], 0, cx
    def add(s, slot, X, T, uv, col=1., weld=None):
        X = np.asarray(X, 'f8') + [s.cx, 0, 0]; T = np.asarray(T)
        if weld is None: _, weld = np.unique(np.round(X, 5), axis=0, return_inverse=True); weld = weld.ravel()
        k = weld.max() + 1; s.parts.append(F.Part(slot, {'regular': X}, np.asarray(uv, 'f8'), T, weld + s.nw, np.broadcast_to(col, len(X)).astype(float))); s.nw += k
        return s.parts[-1]
    def grid(s, slot, P, wrap=False, flip=False, col=1.):
        """P (a, b, 3). wrap closes the first axis with a uv seam."""
        if wrap: P = np.concatenate([P, P[:1]])
        a, b = P.shape[:2]; d0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, b//2], axis=0), axis=1))]; d1 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))]
        i = np.arange(a*b).reshape(a, b); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); T = np.r_[q[:, :3], q[:, [0, 2, 3]]]; X = P.reshape(-1, 3)
        T = T[np.linalg.norm(np.cross(X[T[:, 1]]-X[T[:, 0]], X[T[:, 2]]-X[T[:, 0]]), axis=1) > 1e-10]
        if flip: T = T[:, ::-1]
        return s.add(slot, X, T, np.stack(np.broadcast_arrays(d0[:, None], d1[None]), -1).reshape(-1, 2), np.broadcast_to(col, (a, b)).ravel() if np.ndim(col) else col)
    def tube(s, slot, path, r, sides=8, flat=1., up=(0, 1, 0), closed=False):
        p = np.asarray(path, 'f8'); tg = np.gradient(p, axis=0); 
        if closed: tg[0] = tg[-1] = p[1] - p[-2]
        tg /= np.linalg.norm(tg, axis=1, keepdims=True); a = np.cross(tg, up); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9; b = np.cross(a, tg)
        th = np.linspace(0, 2*np.pi, sides+1); r = np.broadcast_to(r, len(p))[:, None, None]
        return s.grid(slot, p[:, None] + r*(np.cos(th)[None, :, None]*a[:, None] + flat*np.sin(th)[None, :, None]*b[:, None]))
    def mirrored(s):
        out = list(s.parts)
        for p in s.parts: out.append(F.Part(p.slot, {'regular': p.X['regular']*[-1, 1, 1]}, p.uv, p.T[:, ::-1], p.weld + s.nw, p.col))
        return out

def solid(kit, p, up=False):
    """Turns a shell so it faces outwards and adds it to the collider."""
    X = p.X['regular']; T = p.T; c = np.array([0, 1., 0]) if up else X[T].mean(1) - [kit.cx, .02, .08]
    if (np.cross(X[T[:, 1]]-X[T[:, 0]], X[T[:, 2]]-X[T[:, 0]]) * c).sum() < 0: p.T = T[:, ::-1]
    kit.coll = getattr(kit, 'coll', []) + [p]
def overlay(kit, L, slot, us, t0, t1, off=.0013, nt=8, stitch=True, col=1., flip=False):
    """Leather piece lying on the upper between t0(u) and t1(u), with a turned edge."""
    us = np.asarray(us); t0 = np.broadcast_to(t0, us.shape); t1 = np.broadcast_to(t1, us.shape); f = np.r_[0, np.linspace(0, 1, nt), 1]; o = np.r_[-.0004, np.full(nt, off), -.0004]
    U = np.repeat(us[:, None], nt+2, 1); Tt = t0[:, None]*(1-f) + t1[:, None]*f; O = np.repeat(o[None], len(us), 0)
    U = np.concatenate([U[:1], U, U[-1:]]); Tt = np.concatenate([Tt[:1], Tt, Tt[-1:]]); O = np.concatenate([O[:1]*0-.0004, O, O[-1:]*0-.0004]); P, _ = L(U, Tt, O); kit.grid(slot, P, flip=flip, col=col)
    if stitch:
        for e in (.10, .90):
            ps, _ = L(us, t0*(1-e) + t1*e, off + .0004); pa, _ = L(us, t0*(1-e) + t1*e + .012, off + .0004); d = pa - ps; d /= np.linalg.norm(d, axis=1, keepdims=True)
            kit.grid('stitch', np.stack([ps, ps + d*.0011], 1), flip=flip); kit.parts[-1].uv[:, 1] = np.round(kit.parts[-1].uv[:, 1]/.0011)

def upper(kit, L, slot='main', nu=120, nt=20, lining=True, rim=.0028):
    u = np.arange(nu)/nu; t = np.linspace(0, 1, nt); P, _ = L(u[:, None], t[None]); solid(kit, kit.grid(slot, P, wrap=True))
    if not lining: return
    a, na = L(u, np.ones(nu)); c = a - na*rim*.5; c[:, 1] += rim*.55; b = a - na*rim; e, ne = L(u, np.full(nu, .72)); e = e - ne*rim*1.15; m, nm = L(u, np.full(nu, .88)); m = m - nm*rim*1.1
    kit.grid(slot, np.stack([a, c, b], 1), wrap=True); kit.grid('lining', np.stack([b, m, e], 1), wrap=True)

def sole(kit, L, rings, slot='sole', nu=140, cols=None):
    """rings: (outset, y) from the upper down to the ground; the last ring is filled. y may depend on z."""
    u = np.arange(nu)/nu; o, n = L.out(u); R = []
    for d, y in rings: p = o + n*d; R.append(np.stack([p[:, 0], y(p[:, 1]) if callable(y) else np.full(nu, y), p[:, 1]], 1))
    last = R[-1]; mid = last.copy(); mid[:, 0] = -.002; solid(kit, kit.grid(slot, np.stack(R + [mid], 1), wrap=True))

def tongue(kit, y=.0, slot='main', top=.128, w=.027):
    s = np.linspace(0, 1, 16)[:, None]; c = np.linspace(-1, 1, 9)[None]; z = .140 - .098*s; hy = np.interp(s, [0, .3, .65, 1], [.054, .070, .092, top]) + y; ww = np.interp(s, [0, .3, 1], [.012, .021, w])
    X = np.stack(np.broadcast_arrays(c*ww*(1 - .25*np.clip((s-.85)/.15, 0, 1)**2), hy - .010*c**2*(1+s) - .008*c**4*np.clip((s-.8)/.2, 0, 1), z - .006*c**2), -1); solid(kit, kit.grid(slot, X), up=True); B = X.copy(); B[..., 1] -= .004; B[..., 2] -= .002; kit.grid('lining', B, flip=True)
    e = np.concatenate([X[:, 0], X[-1, 1:], X[::-1, -1][1:]]); kit.tube(slot, e - [0, .002, .001], .0024, 6)

def laces(kit, L, ul, um, slot="lace", r=.0024, t=.93, bow=False):
    """Flat laces between eyelets at u positions on both sides, then a small bow."""
    A, na = L(np.array(ul), np.full(len(ul), t), .0016); Bp, nb = L(np.array(um), np.full(len(um), t), .0016); s = np.linspace(0, 1, 11)[:, None]
    for i in range(len(ul)):
        lift = np.array([0, .0045, .0012]); a, b = A[i], Bp[i]; m = np.sin(np.pi*s); kit.tube(slot, a*(1-s) + b*s + m**.5*lift, r, 8, .42)
        for p, n in ((a, na[i]), (b, nb[i])):
            th = np.linspace(0, 2*np.pi, 13); x = np.cross(n, [0, 0, 1]); x /= np.linalg.norm(x); y = np.cross(n, x); kit.tube('hardware', p + n*.0004 + .0030*(np.cos(th)[:, None]*x + np.sin(th)[:, None]*y), .0008, 5, closed=True, up=n)
    if bow:
        k = (A[-1] + Bp[-1])/2 + [0, .0055, .003]; q = np.linspace(0, 1, 22)[:, None]
        for sx in (1, -1):
            loop = k + np.c_[sx*.026*np.sin(np.pi*q)**.9, -.012*np.sin(np.pi*q) - .010*q*(1-q)*2 + .003*np.sin(2*np.pi*q), .010*np.sin(np.pi*q) + .013*np.sin(2*np.pi*q)*1.0]; kit.tube(slot, loop, r*.95, 8, .45)
            tail = k + np.c_[sx*.024*q, -.016*q**1.4 + .003*np.sin(np.pi*q), .004 + .020*q]; kit.tube(slot, tail, r*.95, 8, .45)
        th = np.linspace(-1, 1, 7)[:, None]; kit.tube(slot, k + th*[.005, 0, 0], .0042*np.sqrt(1.05-th[:, 0]**2), 8, .8)

def finish(gid, kit, B, controls=(), carrier=0, shells=None):
    """carrier: which part of the kit drives binding and occlusion"""
    ps = kit.mirrored(); T, X, k = [], [], 0
    for p in ps:
        if p.slot in ('stitch', 'hardware', 'lace'): continue
        X.append(p.X['regular']); T.append(p.T + k); k += len(X[-1])
    X, T = np.concatenate(X), np.concatenate(T); u, inv = np.unique(np.round(X, 5), axis=0, return_inverse=True); T = inv.ravel()[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    for p in ps: p.weld = p.weld + len(u)     # hard goods own their normals
    g = NS(W={'regular': u}, N={'regular': F.vnormals(u, T)}, sew=NS(T=T), parts=ps, names=['regular'])
    X, T_, k = [], [], 0
    for p in kit.coll:
        for m in (1, -1): X.append(p.X['regular']*[m, 1, 1]); T_.append((p.T if m > 0 else p.T[:, ::-1]) + k); k += len(X[-1])
    np.savez(os.path.join(C.CACHE, gid + '.shell.npz'), X=np.concatenate(X), T=np.concatenate(T_)); return F.export(gid, g, B)

def retro(B):
    L = Last(); kit = Kit(); upper(kit, L); r = np.linspace
    gy = lambda y0, y1: (lambda z: y0 + (y1-y0)*np.clip((z - .13)/.09, 0, 1)**2)
    sole(kit, L, [(-.001, .0135), (.0020, .0135), (.0032, .0108), (.0034, -.0075)], cols=None)
    sole(kit, L, [(.0034, -.0075), (.0042, -.0084), (.0042, gy(-.0195, -.0165)), (.0018, gy(-.022, -.0185)), (-.006, gy(-.022, -.0195))], 'outsole')
    q = r(.375, .625, 46); a = np.clip(1 - np.abs(q - .5)/.125, 0, 1); overlay(kit, L, 'suede', q, .02, .16 + .52*np.sin(a*np.pi/2)**.8)           # toe
    q = np.r_[r(-.075, .075, 24)]; overlay(kit, L, 'accent', q, .50 + .8*np.abs(q)*3, .985)                                                    # heel tab
    q = r(.065, .185, 20); overlay(kit, L, 'suede', q, .03, .42 - .25*(q-.065)/.12); overlay(kit, L, 'suede', 1-q, .03, .42 - .25*(q-.065)/.12)      # heel counter
    for sx in (1, -1):                                                                                                                        # eyestay and one slanted saddle
        c = lambda x: x if sx > 0 else 1-x
        q = c(r(.205, .372, 26)); overlay(kit, L, 'main', q, .74, .985, off=.0016)
        s = r(0, 1, 12); f = r(0, 1, 9); U = c(.222 + .030*f[None] + .050*(1-s[:, None])); P, _ = L(U, .05 + .70*s[:, None] + 0*f[None], .0013); kit.grid('accent', P); 
        for e in (0, -1): P2, _ = L(U[:, e], .05 + .70*s, .0017); P3, _ = L(U[:, e] + sx*(.0016 if e == 0 else -.0016), .05 + .70*s, .0017); kit.grid('stitch', np.stack([P2, P3], 1)); kit.parts[-1].uv[:, 1] = np.round(kit.parts[-1].uv[:, 1]/kit.parts[-1].uv[:, 1].max())
    tongue(kit); laces(kit, L, [.352, .330, .307, .284, .262, .240], [1-x for x in (.352, .330, .307, .284, .262, .240)])
    return kit
MODELS = {'retro-sneakers': (retro, 2.2)}
if __name__ == '__main__':
    B = C.Body(); HEX = dict(main=(.93, .92, .9), suede=(.72, .71, .68), accent=(.16, .16, .17), sole=(.9, .88, .82), outsole=(.35, .34, .31), lining=(.8, .8, .78), lace=(.97, .97, .95), stitch=(.6, .6, .58), hardware=(.6, .6, .6))
    for gid in sys.argv[1:]:
        kit = MODELS[gid][0](B); finish(gid, kit, B); K.publish(gid, [], fits=['regular'], lift=MODELS[gid][1])
        W.shot(os.path.join(C.CACHE, gid + '.png'), [(p.X['regular'], p.T, np.array(HEX[p.slot])) for p in kit.mirrored()], y=(-.04, .16), h=480, xw=.42, views=(0, 40, 90, 180))
