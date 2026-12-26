"""A hood worn down, laid by construction on the finished shell, as garments_collar.py does it: up from the neckline, over, into the opening, over its hem and down the back.

One regular grid that rides on the shell, so every fit and `hang` get the same clean shape. The neckline is a ring that starts at the middle of the front.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial import cKDTree
import garments_finish as F
unit = lambda a: a/(np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def ease(x): x = np.clip(x, 0, 1); return x*x*(3 - 2*x)
RISE, DOWN = 11, 18      # rows from the seam to the hem of the opening, rows from there down the outside
def surface(X, N, chain, shell, c, body=None):
    m, P = c.get('columns', 72), X[chain]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, s[-1], m); q = lambda a: np.stack([np.interp(t, s, a[:, i]) for i in range(3)], 1)
    w = dict(axis=0, mode='nearest'); C = gf(q(P), 1.5, **w); a = 1 - np.abs(np.linspace(-1, 1, m)); T = unit(gf(np.gradient(C, axis=0), 2, **w)); mid = np.array([0, 0, C[:, 2].mean()]); O = unit(gf(unit((C - mid)*[1, 0, 1]), 3, **w)); Y = np.array([0, 1., 0])
    b, side = ease((a - .42)/.58)[:, None], ease(a/.30)[:, None]                       # b: how much of the back, side: away from the middle of the front
    rise, wide = .010 + .026*side + .012*b, .010 + .012*side + .026*b                  # height at the neck, width of the opening
    k = np.linspace(0, 1, RISE)[:, None, None]; up = np.interp(k[..., 0], [0, .3, .45, .6, .8, 1], [0, .85, 1.05, .82, .70, .98])[..., None]; dip = np.exp(-((k - .70)/.14)**2)*.016*b; out = np.interp(k[..., 0], [0, .3, .45, .6, .8, 1], [0, .06, .18, .42, .72, 1.])[..., None]
    G = [C[None] - Y*.004*(k == 0) + Y*(up*rise*1.0 - dip) + O*out*wide]
    # down the outside: along the shell, standing off it by a cushion that runs out to nothing at the tip
    S, Ns = X[shell], N[shell]; tr = cKDTree(S)
    def near(R):
        d, i = tr.query(R, k=8); v = 1/(d + 2e-3)**2; v /= v.sum(1, keepdims=True); return (S[i]*v[..., None]).sum(1), unit((Ns[i]*v[..., None]).sum(1))
    drop = (np.interp(a, [0, .10, .30, .50, .72, .88, 1], [.006, .012, .040, .078, .135, .178, .190])*c.get('size', 1))[:, None]; drop = gf(drop, 2, **w); R = C + O*.004; path, nn = [], []; back = np.array([0, -1., 0]); D = unit(O*(1 - .75*b) + back*b*1.1 - Y*.25)
    n = 26
    for j in range(n + 1):
        Q, u = near(R); u = unit(gf(u, 2, **w)); path.append(Q); nn.append(u); D = unit(gf(unit(D*.7 + (O*(1 - .8*b) - Y*(.25 + .9*b))*.3), 1.5, **w)); d = unit(D - (D*u).sum(1, keepdims=True)*u); R = Q + d*drop/n
    path, nn = gf(np.stack(path), 1.2, **w), np.stack(nn); f = np.linspace(0, 1, DOWN + 1)[1:]; thick = (.012 + .014*side[:, 0] + .024*b[:, 0]); at = lambda A, x: A[int(x*n)]*(1 - x*n % 1) + A[min(n, int(x*n) + 1)]*(x*n % 1)
    top = G[0][-1]; h0 = top - path[0]; E = []; ang = np.linspace(-1, 1, m)
    for x in f:      # leaves the hem as it stands and turns into the cushion
        g = x**.85; cush = thick*(np.clip(1 - g**3.2, 0, 1)**.5)*(1 + .10*np.sin(9*g + 1.0)*b[:, 0]*g) + .003; k_ = np.exp(-(x/.16)**1.4); fold = .0045*b[:, 0]*np.sin(7.5*g - 9*ang**2)*np.sin(np.pi*g)
        E.append(at(path, g) + at(nn, g)*(cush + fold)[:, None]*(1 - k_) + h0*k_*(1 + .10*np.sin(np.pi*min(1, x/.3))))
    G = np.concatenate([G[0], np.stack(E), (path[-1] - nn[-1]*.0005 + (path[-1] - path[-2])*-.4)[None]])
    for _ in range(3): A = G.copy(); A[1:-1] = .6*A[1:-1] + .2*(G[:-2] + G[2:]); A[1:, 1:-1] = .6*A[1:, 1:-1] + .2*(A[1:, :-2] + A[1:, 2:]); G = np.concatenate([G[:1], A[1:]])
    if body is not None:
        for _ in range(3):
            for i in range(len(G)): d = body(G[i]); G[i] = G[i] + O*gf(np.clip(.006 - d, 0, .02), 1.)[:, None]
    return G, t
def add(g, chain, shell, c, slot='main', body=None):
    X = {}; hem = RISE - 1; lines = {}
    for k in g.names: X[k], t = surface(g.W[k], g.N[k], chain, shell, c, None if k == 'hang' else body)
    r, m, _ = X['regular'].shape; i = np.arange(r*m).reshape(r, m); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); T = np.r_[q[:, :3], q[:, [0, 2, 3]]]; P = X['regular'].reshape(-1, 3); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); o = (T[:, 0]//m > RISE + 4) & (T[:, 0]//m < r - 4); mid = np.array([0, P[:, 1].min() - .1, .02])
    if (f*(P[T[:, 0]] - mid))[o].sum(1).mean() < 0: T = T[:, ::-1]
    G = X['regular']; v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).max(1))]; uv = np.stack(np.meshgrid(v, t, indexing='ij'), -1).reshape(-1, 2)[:, ::-1]
    a = 1 - np.abs(np.linspace(-1, 1, m)); b = ease((a - .3)/.5); row = np.arange(r); dark = np.interp(row, [0, 3, 5, 7, 8, hem, r - 4, r - 1], [.75, .9, .85, .55, .6, 1, 1, .72]); col = 1 - (1 - dark[:, None])*(np.where(row < hem, .35 + .65*b[:, None].T, 1.) if False else np.where(row[:, None] < hem, .35 + .65*b[None], 1.))
    p = F.Part(slot, {k: x.reshape(-1, 3) for k, x in X.items()}, uv, T, g.fresh(r*m), col.ravel()); p.lined[:] = 0; g.parts.append(p)
    def line(pick, w=.00065, lift=.0007):          # a row of thread that follows the grid
        A = {}
        for k in g.names:
            G = X[k]; n = unit(np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0))); sg = np.sign((n[RISE + 6:r - 6]*(G[RISE + 6:r - 6] - G.mean((0, 1)))).sum(-1).mean()) or 1; Q, u = pick(G), unit(pick(n))*sg; s = unit(np.cross(u, unit(np.gradient(Q, axis=0))))*w; A[k] = np.concatenate([Q - s + u*lift, Q + s + u*lift])
        Q = A['regular']; L = len(Q)//2; x = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q[:L], axis=0), axis=1))]; j = np.arange(L - 1); g.parts.append(F.Part('stitch', A, np.r_[np.c_[x, 0*x], np.c_[x, 0*x + 1]], np.r_[np.c_[j, j+1, j+L+1], np.c_[j, j+L+1, j+L]], g.fresh(2*L)))
    line(lambda G: G[hem + 3, 2:-2]); half = (m - 1)/2; [line(lambda G, s=s: G[hem + 3:-3, int(half + s)]) for s in (-7, 8)]      # hem of the opening, and the two seams of the middle panel
    return X
def cord(g, sew, starts, length, r=.0021, slot='lace'):
    """Two drawcords that hang from the hood on the chest, each with a metal tip."""
    seg = 6; th = np.linspace(0, 2*np.pi, seg, endpoint=False)
    for (q, x), l in zip(starts, length):
        y0 = g.uv[sew.idx[q]['neck']][:, 1].min() + .012; n = 13; y = np.linspace(0, l, n); path = np.c_[x*(1 + .18*np.sin(y/l*2.6)), y0 - y]; lo = g.locate(q, path); X, Z = {}, {}
        for k in g.names:
            P, N = g.at(k, lo); P = P + N*(.0030 + .010*np.exp(-y/.016))[:, None]; t = unit(np.gradient(P, axis=0)); s = unit(np.cross(t, N)); u = np.cross(s, t); ring = lambda P, s, u, r: (P[:, None] + r*(np.cos(th)[None, :, None]*s[:, None] + np.sin(th)[None, :, None]*u[:, None])).reshape(-1, 3); X[k] = ring(P, s, u, r); e = P[-1] + np.outer([-.002, .015], t[-1]); Z[k] = np.r_[ring(e, np.repeat(s[-1:], 2, 0), np.repeat(u[-1:], 2, 0), r*1.25), e[1:]]
        def tube(n): j = np.arange(seg); jn = (j + 1) % seg; return np.concatenate([np.r_[np.c_[i*seg + j, i*seg + jn, (i+1)*seg + jn], np.c_[i*seg + j, (i+1)*seg + jn, (i+1)*seg + j]] for i in range(n - 1)])
        def right(T, Q): f = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]); c = Q[(T[:, 0]//seg)[:, None]*seg + np.arange(seg)].mean(1); return T if (f*(Q[T[:, 0]] - c)).sum() > 0 else T[:, ::-1]
        T = right(tube(n), X['regular']); g.parts.append(F.Part(slot, X, np.c_[np.tile(th/6.28*.013, n), np.repeat(y, seg)], T, g.fresh(n*seg))); j = np.arange(seg); T = right(tube(2), Z['regular']); cap = np.c_[seg + j, seg + (j + 1) % seg, 0*j + 2*seg]; Q = Z['regular']; f = np.cross(Q[cap[:, 1]] - Q[cap[:, 0]], Q[cap[:, 2]] - Q[cap[:, 0]]).sum(0); cap = cap if f @ (Q[2*seg] - Q[0]) > 0 else cap[:, ::-1]; g.parts.append(F.Part('hardware', Z, np.zeros((2*seg + 1, 2)), np.r_[T, cap], g.fresh(2*seg + 1)))
