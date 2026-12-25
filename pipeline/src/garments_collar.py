"""A turned-over collar, laid by construction on the finished shell: stand, roll, fall. A cloth solver crumples it at this mesh size.

The collar is a regular grid that rides on the shell like a pocket does, so every fit, `open` and `hang` get the same clean shape.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial import cKDTree
import garments_finish as F
unit = lambda a: a/(np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def surface(X, N, chain, shell, c, body=None):
    """(rows, columns, 3) of the visible face and its (row, column) sizes in metres. chain: welded ids of the neckline from the wearer's left front to the right front."""
    m, P = c.get('columns', 60), X[chain]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, s[-1], m); sm = lambda a, k: gf(a, k, axis=0, mode='nearest'); q = lambda a: np.stack([np.interp(t, s, a[:, i]) for i in range(3)], 1)
    C = q(P); e = C[[0, -1]].copy(); C = sm(C, 1.5); w = np.exp(-np.minimum(np.arange(m), np.arange(m)[::-1])/2.)[:, None]; C = C*(1 - w) + w*np.where(np.arange(m)[:, None] < m/2, C - C[0] + e[0], C - C[-1] + e[1])
    n = unit(sm(q(N[chain]), 4)); T = unit(sm(np.gradient(C, axis=0), 2)); mid = np.median(C, 0); out = sm(unit((C - [mid[0], 0, C[:, 2].mean()])*[1, 0, 1]), 3)
    up = np.cross(n, T); up *= np.sign((up*[0, 1, 0]).sum(1).mean()) or 1; U = .45*unit(up) + [0, .75, 0] - .10*out; U = unit(U - (U*T).sum(1, keepdims=True)*T); O = np.cross(U, T); O *= np.sign((O*out).sum(1))[:, None]; O = unit(sm(O, 2))
    a = np.minimum(t, t[-1] - t); st = (c['stand']*(c.get('low', .35) + (1 - c.get('low', .35))*np.clip(a/c.get('rise', .09), 0, 1)**.8))[:, None]; r = (c.get('roll', .0036)*(.45 + .55*np.clip(a/.03, 0, 1)))[:, None]; th = c.get('thick', .0032)
    rows = [C - U*.004 - O*.0005]; v = [0]
    for k in (.4, .75, 1.): rows.append(C + U*st*k - O*.0005); v.append(c['stand']*k)
    for g in np.linspace(0, np.pi, 6)[1:]: rows.append(C + U*(st + r*np.sin(g)) + O*r*(1 - np.cos(g))); v.append(v[-1] + c.get('roll', .0036)*np.pi/5)
    if body is not None:      # never inside the neck
        for i, R in enumerate(rows): d = body(R); rows[i] = R + O*np.clip(.006 - d, 0, .02)[:, None]
    g = np.clip(1 - a/c.get('pointw', .055), 0, 1); f = (c['fall'] + c.get('point', .015)*g**1.5)[:, None]; k = c.get('rows', 9); S, Ns = X[shell], N[shell]; tr = cKDTree(S); D = unit(-U + .10*O); gap = th + .0016
    def near(R):
        d, i = tr.query(R, k=6); w = 1/(d + 1e-3)**2; w /= w.sum(1, keepdims=True); nn = unit((Ns[i]*w[..., None]).sum(1)); return ((R - (S[i]*w[..., None]).sum(1))*nn).sum(1), nn, d[:, 0]
    fall = [rows[-1]]
    for j in range(k):
        R = fall[-1] + D*f/k; h, nn, d = near(R); on = d < .04; h = sm(h, 1.); nn = unit(sm(nn, 1.5)); R = R + nn*(np.clip(gap - h, 0, .02)*on)[:, None]; fall.append(R)
        L = D - (D*nn).sum(1, keepdims=True)*nn*on[:, None] - nn*(np.clip((h - gap)/.03, 0, .5)*on)[:, None] + [0, -.15, 0]; L -= (L*T).sum(1, keepdims=True)*T*.8; D = unit(.45*D + .55*unit(L)); D = unit(sm(D, 1.5))
    fall = np.stack(fall); sl = c.get('slant', 0.)*g[None]*np.linspace(0, 1, k + 1)[:, None]; inward = T*np.where(np.arange(m) < m/2, 1, -1)[:, None]; fall = fall + sl[..., None]*inward
    for _ in range(6):
        A = fall.copy(); A[1:-1] = .5*A[1:-1] + .25*(fall[:-2] + fall[2:]); A[1:, 1:-1] = .6*A[1:, 1:-1] + .2*(A[1:, :-2] + A[1:, 2:]); fall = A
        for j in range(2, k + 1): h, nn, d = near(fall[j]); fall[j] += nn*(np.clip(gap - h, 0, .02)*(d < .04))[:, None]
    v += [v[-1] + (c['fall'] + .5*c.get('point', .015))*(j + 1)/k for j in range(k)]; return np.concatenate([np.stack(rows), fall[1:]]), np.array(v), t
def add(g, chain, shell, c, slot='main', stitch=(.006,), body=None):
    """Puts the collar on garment g as closed leather or cloth of thickness c['thick'], with rows of stitching along its free edge."""
    shell = np.setdiff1d(shell, []); th = c.get('thick', .0032); X, St = {}, {}; tail = 3
    for k in g.names:
        G, v, t = surface(g.W[k], g.N[k], chain, shell, c, None if k == 'hang' else body); r, m, _ = G.shape
        def normal(G): n = unit(np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0))); return n
        n = normal(G); a = G[2] - G[2].mean(0); sg = np.sign((n[2:4]*(a*[1, 0, 1])).sum(-1).mean()); n = -n*sg       # the visible face looks at the neck on the stand
        iv = np.r_[np.arange(r), r-1, r-1, r-2]; dv = np.r_[np.zeros(r), .5, 1, .95]; ov = np.r_[np.zeros(r), .35, 0, 0]; ih = np.r_[1, 0, 0, np.arange(m), m-1, m-1, m-2]; dh = np.r_[.95, 1, .5, np.zeros(m), .5, 1, .95]; oh = np.r_[0, 0, -.35, np.zeros(m), .35, 0, 0]
        ev = unit(np.gradient(G, axis=0)); eh = unit(np.gradient(G, axis=1)); I, J = np.meshgrid(iv, ih, indexing='ij'); d = np.maximum(dv[:, None], dh[None]); X[k] = (G[I, J] - n[I, J]*(d*th)[..., None] + ev[I, J]*(ov[:, None]*th*np.ones(len(ih)))[..., None] + eh[I, J]*(oh[None]*th*np.ones((len(iv), 1)))[..., None]).reshape(-1, 3)
        St[k] = []
        for o in stitch:          # along one end, the edge and the other end; a tuple (offset, half width, slot) is a stripe
            o, w, _ = o if isinstance(o, tuple) else (o, .00065, 'stitch'); vv = v - v[-1]; row = np.interp(-o, vv, np.arange(r)); tt = [np.interp(x, t, np.arange(m)) for x in (o, t[-1] - o)]; r0 = 9.; from scipy.ndimage import map_coordinates as mc
            at = lambda a, b, H=G: np.stack([mc(H[..., i], [a, b], order=1, mode='nearest') for i in range(3)], -1); y = np.linspace(r0, row, 10); x = np.linspace(tt[0], tt[1], 48); a_ = np.r_[y, np.full(46, row), y[::-1]]; b_ = np.r_[np.full(10, tt[0]), x[1:-1], np.full(10, tt[1])]
            P = at(a_, b_); nn = unit(at(a_, b_, n)); tg = unit(np.gradient(P, axis=0)); s = np.cross(nn, tg)*w; St[k].append(np.concatenate([P - s + nn*.0006, P + s + nn*.0006]))
    R, M = len(iv), len(ih); i = np.arange(R*M).reshape(R, M); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); T = np.r_[q[:, :3], q[:, [0, 2, 3]]]; P = X['regular']; f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); mid = ((T[:, 0]//M > 1) & (T[:, 0]//M < r - 2) & (T[:, 0] % M > 4) & (T[:, 0] % M < M - 5))
    if (f*n[iv[T[:, 0]//M], ih[T[:, 0] % M]]).sum(1)[mid].mean() < 0: T = T[:, ::-1]
    uv = np.stack(np.meshgrid(v[iv] + np.r_[np.zeros(r), .002, .004, .012], t[ih], indexing='ij'), -1).reshape(-1, 2)[:, ::-1]
    col = np.ones((R, M)); col[0] = .62; col[1] = .72; col[2] = .86; col[r+1:] = .7; p = F.Part(slot, X, uv, T, g.fresh(R*M), col.ravel()); p.lined[:] = 0; fold = v[6]; p.pan = np.full(R*M, 'collar'); p.flat = np.stack(np.meshgrid(fold - np.maximum(v[iv], fold), t[ih], indexing='ij'), -1).reshape(-1, 2)[:, ::-1]; g.collar = dict(length=t[-1], depth=v[-1] - fold); g.parts.append(p)
    for o in range(len(stitch)):
        A = {k: St[k][o] for k in g.names}; P = A['regular']; L = len(P)//2; x = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:L], axis=0), axis=1))]; j = np.arange(L - 1); g.parts.append(F.Part(stitch[o][2] if isinstance(stitch[o], tuple) else 'stitch', A, np.r_[np.c_[x, 0*x], np.c_[x, 0*x + 1]], np.r_[np.c_[j, j+1, j+L+1], np.c_[j, j+L+1, j+L]], g.fresh(2*L)))
def neckband(g, chain, h, slot='rib', th=.0028, body=None, columns=76):
    """A knitted band round the neckline that carries on the slope of the cloth. A chain that ends where it starts becomes a ring."""
    ring = chain[0] == chain[-1]; m = columns; X = {}; w = dict(axis=0, mode='wrap' if ring else 'nearest'); prof = [(-.0025, .30), (.0005, .5), (h*.35, .5), (h*.7, .5), (h*.94, .42), (h, 0), (h*.94, -.42), (h*.5, -.5), (-.002, -.5)]
    for k in g.names:
        P, N = g.W[k][chain], g.N[k][chain]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, s[-1], m + 1 if ring else m)[:m]; q = lambda a: np.stack([np.interp(t, s, a[:, i]) for i in range(3)], 1); D = q(P); C = gf(D, 1.4, **w); C = C if ring else np.r_[D[:1], C[1:-1], D[-1:]]; n = unit(gf(q(N), 4, **w))
        T = unit(gf(np.roll(C, -1, 0) - np.roll(C, 1, 0) if ring else np.gradient(C, axis=0), 2, **w)); up = np.cross(n, T); up *= np.sign(up[:, 1].mean()); U = unit(unit(up) + [0, .45, 0]); U = unit(U - (U*T).sum(1, keepdims=True)*T); U = unit(gf(U, 2, **w)); O = np.cross(U, T); O *= np.sign((O*n).sum(1).mean()); L = np.stack([C + U*u + O*(o*th) for u, o in prof])
        if body is not None and k != 'hang':
            for i, R in enumerate(L): L[i] = R + O*gf(np.clip(.0022 - body(R), 0, .02), 1.5, **w)[:, None]
        X[k] = L.reshape(-1, 3)
    r = len(prof); i = np.arange(r*m).reshape(r, m); i = np.c_[i, i[:, :1]] if ring else i; q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); T = np.r_[q[:, :3], q[:, [0, 2, 3]]]; P = X['regular']; f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); c = P.mean(0); o = T[:, 0]//m < 3
    if (f*(P[T[:, 0]] - c)*[1, 0, 1]).sum(1)[o].mean() < 0: T = T[:, ::-1]
    v = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(prof)*[1, th], axis=0).T))]; g.parts.append(F.Part(slot, X, np.stack(np.meshgrid(v, t, indexing='ij'), -1).reshape(-1, 2)[:, ::-1], T, g.fresh(r*m), np.repeat([.72, .9, 1, 1, 1, .95, .85, .75, .65], m))); g.parts[-1].lined[:] = 0
def neckline(sew, *edges):
    """Welded ids of joined (panel, edge) pairs in order; an edge that runs the other way is turned round."""
    out = []
    for q, e in edges:
        w = sew.w_ids(q, e); w = w[::-1] if (out and w[-1] == out[-1]) or (not out and len(edges) > 1 and w[0] in sew.w_ids(*edges[1])) else w; assert not out or w[0] == out[-1], (q, e); out += list(w[1:] if out else w)
    return np.array(out)
def island(g):
    """The visible leaf for garments_atlas: from the wearer's left point round the back to the right one, fold above."""
    l, d = g.collar['length'], g.collar['depth']; f = lambda q: np.asarray(q, 'f8'); return (f, np.array([[0, 0], [0, -d], [l, -d], [l, 0]])), dict(standR=[0, 0], backC=[l/2, 0], standL=[l, 0], tipL=[l, -d], tipR=[0, -d])
