"""Flat pattern panels -> triangle mesh, sewn into one welded garment.

A spec function returns panels (named edges in 2D metres, viewed from outside, y up) and seams.
Any size of the same spec shares one topology: interior points follow the outline harmonically.
"""
import numpy as np
from scipy.spatial import Delaunay
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu

def resample(p, n):
    p = np.asarray(p, 'f8'); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n + 1); return np.stack([np.interp(t, s, p[:, k]) for k in range(p.shape[1])], 1)
def curve(*pts, n=24):
    """Smooth curve through points (Catmull-Rom, centripetal enough for patterns)."""
    p = np.array(pts, 'f8'); p = np.r_[[2*p[0]-p[1]], p, [2*p[-1]-p[-2]]]; out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, n, endpoint=False)[:, None]; a, b, c, d = p[i-1:i+3]
        out.append(.5 * (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t**2 + (3*b-a-3*c+d)*t**3))
    return np.r_[np.concatenate(out), [p[-2]]]
def bez(a, b, c, d, n=32):
    t = np.linspace(0, 1, n)[:, None]; a, b, c, d = map(np.array, (a, b, c, d))
    return (1-t)**3*a + 3*t*(1-t)**2*b + 3*t*t*(1-t)*c + t**3*d
def inside(poly, q):
    x, y = q.T; r = np.zeros(len(q), bool); a = poly; b = np.roll(poly, -1, 0)
    for (x0, y0), (x1, y1) in zip(a, b):
        if y0 == y1: continue
        r ^= ((y0 > y) != (y1 > y)) & (x < (x1-x0)*(y-y0)/(y1-y0) + x0)
    return r
def seg_dist(poly, q):
    d = np.full(len(q), 9.)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        t = np.clip(((q-a) @ (b-a)) / max(1e-12, (b-a) @ (b-a)), 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[:, None]*(b-a), axis=1))
    return d

class Panel:
    def __init__(s, name, edges, place, part=0, h=1., grain=0.):
        """edges: ordered [(name, pts)] CCW closed; place(uv)->xyz; part = fabric slot; h = local mesh size factor"""
        s.name, s.edges, s.place, s.part, s.h = name, edges, place, part, h
    def outline(s, ns):
        P, idx, k = [], {}, 0
        for (e, p) in s.edges:
            q = resample(p, ns[e]); idx[e] = list(range(k, k + ns[e] + 1)); P.append(q[:-1]); k += ns[e]
        idx[s.edges[-1][0]][-1] = 0
        return np.concatenate(P), idx

def lap(uv, T):
    n = len(uv); I, J, W = [], [], []
    for a in range(3):
        i, j, k = T[:, a], T[:, (a+1) % 3], T[:, (a+2) % 3]; x, y = uv[i]-uv[k], uv[j]-uv[k]
        c = np.maximum(.05, (x*y).sum(1) / np.maximum(1e-12, np.abs(np.cross(x, y)))) / 2
        I += [i, j]; J += [j, i]; W += [c, c]
    W_ = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr()
    from scipy.sparse import diags
    return diags(np.asarray(W_.sum(1)).ravel()) - W_

def mesh_panel(out, h):
    lo, hi = out.min(0) - h, out.max(0) + h; r = h * np.sqrt(3) / 2
    g = [(x + (h/2 if j % 2 else 0), y) for j, y in enumerate(np.arange(lo[1], hi[1], r)) for x in np.arange(lo[0], hi[0], h)]
    q = np.array(g); q = q[inside(out, q)]; q = q[seg_dist(out, q) > .62*h]; nb = len(out); P = np.r_[out, q]
    for it in range(4):
        T = Delaunay(P).simplices; c = P[T].mean(1); T = T[inside(out, c)]
        a, b = P[T[:, 1]]-P[T[:, 0]], P[T[:, 2]]-P[T[:, 0]]; ar = np.cross(a, b); T = T[np.abs(ar) > 1e-9]; ar = np.cross(P[T[:, 1]]-P[T[:, 0]], P[T[:, 2]]-P[T[:, 0]])
        T[ar < 0] = T[ar < 0][:, ::-1]
        if it == 3: break
        S = np.zeros_like(P); C = np.zeros(len(P))
        for a in range(3):
            for b in (1, 2): np.add.at(S, T[:, a], P[T[:, (a+b) % 3]]); np.add.at(C, T[:, a], 1)
        ok = C > 0; Q = P.copy(); Q[ok] = S[ok] / C[ok][:, None]; P[nb:] = P[nb:]*.4 + Q[nb:]*.6
    return P, T

class Sewn:
    """Topology from spec(base). size(params) gives the rest pattern of another size."""
    def __init__(s, spec, params, h=.011):
        s.spec, s.h = spec, h; pan, seams = spec(params); s.panels = pan; s.seams = seams; P = {p.name: p for p in pan}
        L = lambda k: np.linalg.norm(np.diff(dict(P[k[0]].edges)[k[1]], axis=0), axis=1).sum() / P[k[0]].h
        par = {(p.name, e): (p.name, e) for p in pan for e, _ in p.edges}
        def find(k):
            while par[k] != k: k = par[k]
            return k
        for a, b, _ in seams: par[find(a)] = find(b)
        ln = {}
        for k in par: ln[find(k)] = max(ln.get(find(k), 0), L(k))
        s.ns = {p.name: {e: max(2, int(round(ln[find((p.name, e))] / h))) for e, _ in p.edges} for p in pan}
        s.off, s.idx, UV, T, part, pid = {}, {}, [], [], [], []; n = 0
        for k, p in enumerate(pan):
            o, ix = p.outline(s.ns[p.name]); uv, t = mesh_panel(o, h * p.h)
            s.off[p.name] = (n, n + len(uv), len(o)); s.idx[p.name] = {e: np.array(i) + n for e, i in ix.items()}
            UV.append(uv); T.append(t + n); part += [p.part] * len(t); pid += [k] * len(uv); n += len(uv)
        s.uv = np.concatenate(UV); s.Tc = np.concatenate(T); s.part = np.array(part); s.pid = np.array(pid)
        w = np.arange(n)
        def root(i):
            while w[i] != i: w[i] = w[w[i]]; i = w[i]
            return i
        for (a, b, rev) in seams:
            i, j = s.idx[a[0]][a[1]], s.idx[b[0]][b[1]]; j = j[::-1] if rev else j
            assert len(i) == len(j)
            for x, y in zip(i, j): w[root(x)] = root(y)
        r = np.array([root(i) for i in range(n)]); u, s.weld = np.unique(r, return_inverse=True); s.nw = len(u)
        s.T = s.weld[s.Tc]; s.solve = {}
        for p in pan:
            a, b, nb = s.off[p.name]
            if b - a > nb:
                t = s.Tc[(s.Tc[:, 0] >= a) & (s.Tc[:, 0] < b)] - a; Lm = lap(s.uv[a:b], t).tocsc()
                s.solve[p.name] = (splu(Lm[nb:, nb:]), Lm[nb:, :nb])
    def size(s, params):
        pan, _ = s.spec(params); uv = s.uv.copy()
        for p in pan:
            a, b, nb = s.off[p.name]; o, _ = p.outline(s.ns[p.name]); d = o - s.uv[a:a+nb]; uv[a:a+nb] = o
            if b - a > nb: S, Lb = s.solve[p.name]; uv[a+nb:b] += S.solve(-(Lb @ d))
        return uv
    def place(s, params, uv):
        pan, _ = s.spec(params); X = np.zeros((len(uv), 3))
        for p in pan: a, b, _ = s.off[p.name]; X[a:b] = p.place(uv[a:b])
        out = np.zeros((s.nw, 3)); c = np.zeros(s.nw); np.add.at(out, s.weld, X); np.add.at(c, s.weld, 1); return out / c[:, None]
    def corners(s, uv): return uv[s.Tc]
    def w_ids(s, panel, edge): return s.weld[s.idx[panel][edge]]
    def panel_w(s, *names): return np.unique(np.concatenate([s.weld[s.off[n][0]:s.off[n][1]] for n in names]))
