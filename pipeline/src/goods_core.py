"""Shared kit for hard goods: mesh parts with crisp or smooth edges, body binding, GLB export.

A Part is triangles in one material. Shoes are modelled for the left foot and mirrored. Metres, Y up, facing +Z.
GLB layout: docs/ASSET_CONTRACT.md. Extra here: material extras.look (fixed colours such as a gum sole) and root extras.rigid.
"""
import json, os, struct, subprocess
import numpy as np, trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from trimesh.ray.ray_pyembree import RayMeshIntersector
import garments_core as C, garments_finish as F
from goods_render_rules import lin
GARMENTS = os.path.join(F.ASSETS, 'garments')

def norm(a): return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Part:
    def __init__(s, slot, X, T, uv, col, weld, look, ao=True, carrier=True, name=''):
        s.slot, s.X, s.T, s.uv, s.col, s.weld, s.look, s.ao, s.carrier, s.name = slot, X, T, uv, col, weld, look or {}, ao, carrier, name; s.under = s.lay = None; s.morph = {}      # morph: name -> point map, for shapes beside the lying one
    def copy(s, X, T): p = Part(s.slot, X, T, s.uv, s.col, s.weld, s.look, s.ao, s.carrier, s.name); p.under = s.under; p.lay = s.lay; return p

def creased(X, T, uv, col, deg):
    """Splits vertices along edges sharper than deg. Smooth groups share a weld id, also across uv seams."""
    e1, e2 = X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]; fn = np.cross(e1, e2); a = np.linalg.norm(fn, axis=1); keep = a > 1e-13; T = T[keep]; fn = fn[keep] / a[keep, None]
    _, w = np.unique(np.round(X, 6), axis=0, return_inverse=True); w = w.ravel(); W = w[T]; m = len(T); face = np.repeat(np.arange(m), 3)
    c0 = np.arange(3 * m); c1 = c0 - c0 % 3 + (c0 + 1) % 3; A, B = W.ravel()[c0], W.ravel()[c1]; lo, hi = np.minimum(A, B), np.maximum(A, B); cl, ch = np.where(A < B, c0, c1), np.where(A < B, c1, c0)
    o = np.lexsort((hi, lo)); same = (lo[o][1:] == lo[o][:-1]) & (hi[o][1:] == hi[o][:-1]); i, j = o[:-1][same], o[1:][same]
    ok = np.einsum('ij,ij->i', fn[face[i]], fn[face[j]]) > np.cos(np.radians(deg)); i, j = i[ok], j[ok]
    _, r = connected_components(coo_matrix((np.ones(2 * len(i)), (np.r_[cl[i], ch[i]], np.r_[cl[j], ch[j]])), (3 * m, 3 * m)), directed=False)
    key, first, inv = np.unique(T.ravel().astype('i8') * (3 * m + 1) + r, return_index=True, return_inverse=True); v = T.ravel()[first]
    _, weld = np.unique(r[first], return_inverse=True); return X[v], inv.reshape(-1, 3), uv[v], col[v], weld.ravel()

class Kit:
    def __init__(s, cx=0., thread=1.): s.parts, s.cx, s.thread, s.lay = [], cx, thread, None     # thread: brightness of all seams; lay: point map to the lying shape for the parts added next
    def add(s, slot, X, T, uv=None, col=1., look=None, deg=50, ao=True, carrier=True, name=''):
        X = np.asarray(X, 'f8').reshape(-1, 3); T = np.asarray(T, int).reshape(-1, 3); uv = np.zeros((len(X), 2)) if uv is None else np.asarray(uv, 'f8')
        col = np.asarray(col, 'f8'); col = np.broadcast_to(col if col.ndim != 1 or len(col) == 3 else col[:, None], (len(X), 3)).copy()
        X, T, uv, col, weld = creased(X, T, uv, col, deg); p = Part(slot, X, T, uv, col, weld, look, ao, carrier, name); p.lay = s.lay; s.parts.append(p); return p
    def grid(s, slot, P, wrap=False, flip=False, col=1., uv=None, **k):
        """P (a, b, 3); wrap closes the first axis with a uv seam. Faces point along dP/da x dP/db unless flipped."""
        P = np.asarray(P, 'f8'); col = np.asarray(col, 'f8')
        if col.ndim == 2: col = np.repeat(col[..., None], 3, 2)
        if wrap: P = np.concatenate([P, P[:1]]); col = np.concatenate([col, col[:1]]) if col.ndim == 3 else col
        a, b = P.shape[:2]; i = np.arange(a * b).reshape(a, b); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        X = P.reshape(-1, 3); d = np.linalg.norm(X[q[:, 0]] - X[q[:, 2]], axis=1) <= np.linalg.norm(X[q[:, 1]] - X[q[:, 3]], axis=1)   # split along the shorter diagonal
        T = np.concatenate([np.where(d[:, None], q[:, [0, 1, 2]], q[:, [0, 1, 3]]), np.where(d[:, None], q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
        if flip: T = T[:, ::-1]
        if uv is None:
            d0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]; d1 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))]; uv = np.stack(np.broadcast_arrays(d0[:, None], d1[None]), -1)
        return s.add(slot, X, T, np.asarray(uv).reshape(-1, 2), col.reshape(-1, 3) if col.ndim == 3 else col, **k)
    def tube(s, slot, path, r, sides=8, flat=1., up=(0, 1, 0), closed=False, caps=False, **k):
        """Elliptic tube; `up` (one or per point) is the direction of the flattened side."""
        p = np.asarray(path, 'f8'); tg = np.gradient(p, axis=0)
        if closed: tg[0] = tg[-1] = p[1] - p[-2]
        tg = norm(tg); a = norm(np.cross(tg, np.broadcast_to(up, p.shape))); b = np.cross(a, tg); th = np.linspace(0, 2 * np.pi, sides + 1); r = np.broadcast_to(r, len(p))[:, None, None]
        P = p[:, None] + r * (np.cos(th)[None, :, None] * a[:, None] + flat * np.sin(th)[None, :, None] * b[:, None])
        if caps: P = np.concatenate([np.repeat(p[:1, None], sides + 1, 1), P, np.repeat(p[-1:, None], sides + 1, 1)])
        return s.grid(slot, P, **k)
    def seam(s, P, N, w=.00085, h=.0004, slot='stitch', col=1., look=None, step=None):
        """Raised row of stitches along P (n, 3) on a surface with normals N. uv.x is metres along, which the stitch mask turns into dashes."""
        P, N = np.asarray(P), np.asarray(N); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        if L[-1] < .004: return None
        if step: n = max(3, int(L[-1] / step)); x = np.linspace(0, L[-1], n); P = np.stack([np.interp(x, L, P[:, i]) for i in range(3)], 1); N = np.stack([np.interp(x, L, N[:, i]) for i in range(3)], 1); L = x
        side = norm(np.cross(N, np.gradient(P, axis=0))); G = np.stack([P - side * w / 2, P + N * h, P + side * w / 2], 1)
        return s.grid(slot, G, uv=np.stack(np.broadcast_arrays(L[:, None], np.array([[0, .5, 1.]])), -1), col=np.asarray(col) * s.thread, look=look, deg=180, ao=False, carrier=False, name='seam')
    def disc(s, slot, c, n, r, sides=14, dome=0., col=1., **k):
        """Small round face, used for punched holes and rivets."""
        n = norm(np.asarray(n, 'f8')); x = norm(np.cross(n, [.1, .2, 1.])); y = np.cross(n, x); th = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        R = np.cos(th)[:, None] * x + np.sin(th)[:, None] * y; X = np.concatenate([[np.asarray(c) + n * dome], c + R * r]); i = np.arange(sides)
        return s.add(slot, X, np.c_[0 * i, i + 1, (i + 1) % sides + 1], np.r_[[[0, 0]], np.c_[np.cos(th), np.sin(th)] * r], col, **k)
    def ring(s, slot, c, n, r, w, sides=20, tube=6, flat=1., **k):
        n = norm(np.asarray(n, 'f8')); x = norm(np.cross(n, [.1, .2, 1.])); y = np.cross(n, x); th = np.linspace(0, 2 * np.pi, sides + 1)[:, None]
        return s.tube(slot, c + r * (np.cos(th) * x + np.sin(th) * y), w, tube, flat, up=n, closed=True, **k)
    def bm(s, slot, bm, xf=None, col=1., look=None, deg=35, **k):
        """Takes over a bmesh (metres, already Y up). uv is box projected."""
        import bmesh
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update(); X = np.array([v.co[:] for v in bm.verts]); T = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
        n = np.abs(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])).argmax(1); ax = np.array([[2, 1], [0, 2], [0, 1]])[np.repeat(n, 3)]; key, f, inv = np.unique(T.ravel() * 3 + np.repeat(n, 3), return_index=True, return_inverse=True)
        v = T.ravel()[f]; uv = np.take_along_axis(X[v], ax[f], 1); X = X[v]
        return s.add(slot, X if xf is None else xf(X), inv.reshape(-1, 3), uv, col, look, deg, **k)
    def warp(s, f):
        for p in s.parts: p.X = f(p.X)
    def pair(s):
        """Left parts plus mirrored right ones"""
        L = [p.copy(p.X + [s.cx, 0, 0], p.T) for p in s.parts]; return L + [p.copy(p.X * [-1, 1, 1], p.T[:, ::-1]) for p in L]

def targets(parts):
    """Name -> one array per part for every morph target. A part without a map for a name stays where it is."""
    r = lying(parts); out = {'rest': r} if r else {}; [out.update({n: [p.morph[n](p.X) if n in p.morph else p.X for p in parts]}) for n in sorted({n for p in parts for n in p.morph})]; return out
def lying(parts):
    """The `rest` shape: every part through its lay map, then centred on x = z = 0 with its lowest point at y = 0. None when a part has no map."""
    if any(p.lay is None for p in parts): return None
    R = [p.lay(p.X) for p in parts]; A = np.concatenate(R); o = (A.min(0) + A.max(0)) / 2; o[1] = A[:, 1].min(); return [r - o for r in R]
def rigid(o, axes, to, taxes):
    """Point map that moves the frame (o, axes) onto (to, taxes); axes are three unit rows."""
    M = np.asarray(axes, 'f8').T @ np.asarray(taxes, 'f8'); return lambda X: (X - o) @ M + to
def along(P, N, P2, N2):
    """Point map that bends whatever follows the polyline P (surface normals N) so that it follows P2, N2, sample by sample."""
    def fr(P, N): P = np.asarray(P, 'f8'); t = norm(np.gradient(P, axis=0)); n = norm(N - t * (N * t).sum(1, keepdims=True)); return P, t, n, np.cross(t, n)
    (P, t, n, b), (Q, u, m, c) = fr(P, N), fr(P2, N2); tree = cKDTree(P)
    def f(X): i = tree.query(X)[1]; d = X - P[i]; g = lambda a: (d * a[i]).sum(1, keepdims=True); return Q[i] + g(t) * u[i] + g(n) * m[i] + g(b) * c[i]
    return f

def oriented(kit, slot, P, N, **k):
    """Grid whose faces look along N, which may be one direction or one per grid point."""
    P = np.asarray(P, 'f8'); N = np.broadcast_to(N, P.shape); a = np.cross(P[1:, :-1] - P[:-1, :-1], P[:-1, 1:] - P[:-1, :-1]); return kit.grid(slot, P, flip=(a * N[:-1, :-1]).sum() < 0, **k)
def solid(kit, slot, rings, cap=True, **k):
    """Closed body from rings (b, n, 3) of equal length, capped with flat fans."""
    R = np.asarray(rings, 'f8')
    if cap: c = lambda r: np.repeat(r.mean(0)[None], len(r), 0)[None]; R = np.concatenate([c(R[0]), R, c(R[-1])])
    P = R.transpose(1, 0, 2); m = P.reshape(-1, 3).mean(0); return oriented(kit, slot, np.concatenate([P, P[:1]]), np.concatenate([P, P[:1]]) - m, **k)
def frame(o, x, y, z): return lambda p: o + np.asarray(p, 'f8') @ np.stack([x, y, z])

def occlusion(parts, reach=.03, rays=48, depth=.62, body=None):
    """Soft contact shade per vertex, 1 in the open."""
    M = [trimesh.Trimesh(p.X, p.T, process=False) for p in parts if p.slot not in ('lens', 'stitch')] + ([body] if body is not None else []); r = RayMeshIntersector(trimesh.util.concatenate(M)); rng = np.random.default_rng(2)
    for p in parts:
        if not p.ao: p.occ = np.ones(len(p.X)); continue
        N = F.vnormals(p.X, p.T, p.weld); a = np.zeros(len(p.X)); o = p.X + N * .0004
        for _ in range(rays):
            d = norm(N + .97 * norm(rng.normal(size=N.shape))); h, i, _ = r.intersects_location(o, d, multiple_hits=False); a[i] += np.clip(1 - np.linalg.norm(h - o[i], axis=1) / reach, 0, 1)
        p.occ = 1 - depth * a / rays
        if p.name == '': h, i, _ = r.intersects_location(o, N, multiple_hits=False); p.under = np.zeros(len(o), bool); p.under[i[np.linalg.norm(h - o[i], axis=1) < .0035]] = True
        if p.under is not None: p.occ = np.where(p.under, .93, p.occ)      # vertices tucked under a panel edge

def unseen(parts, rays=96, rings=2):
    """Triangles that no line from outside reaches (leather under a panel, lining deep in the toe) go, except two rings next to seen ones."""
    import trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector
    X = np.concatenate([p.X for p in parts]); o = np.cumsum([0] + [len(p.X) for p in parts]); T = np.concatenate([p.T + k for p, k in zip(parts, o)]); r = RayMeshIntersector(trimesh.Trimesh(X, T, process=False)); q = X[T]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); n = norm(n); seen = np.zeros(len(T), bool)
    i = np.arange(rays) + .5; ph = np.arccos(1 - 2 * i / rays); th = np.pi * (1 + 5 ** .5) * i; D = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1); at = [(1/3, 1/3, 1/3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8)]
    for w in at:
        c = np.einsum('k,nkj->nj', np.array(w), q)
        for d in D: m = np.flatnonzero(~seen); s = np.sign(n[m] @ d); s[s == 0] = 1; seen[m] = ~r.intersects_any(c[m] + n[m] * s[:, None] * 4e-5, np.broadcast_to(d, (len(m), 3)))
    _, u = np.unique(np.round(X, 6), axis=0, return_inverse=True); W = u.ravel()[T]
    for _ in range(rings): v = np.zeros(W.max() + 1, bool); v[W[seen]] = True; seen = v[W].any(1)
    k = 0
    for p in parts: m = seen[k:k + len(p.T)]; k += len(p.T); p.T = p.T[m]
    print('unseen', int((~seen).sum()), 'of', len(T))

def slim(parts, budget):
    """Fewer triangles where they are not seen, for all parts together (goods_slim.mjs). Vertices that are left over go too."""
    unseen(parts); parts[:] = [p for p in parts if len(p.T)]
    a, b = (os.path.join(C.CACHE, f'slim.{os.getpid()}.{q}.json') for q in ('in', 'out'))
    with open(a, 'w') as h: json.dump(dict(budget=budget, parts=[dict(share=.35 if p.slot == 'stitch' else 1., x=p.X.ravel().round(7).tolist(), n=F.vnormals(p.X, p.T, p.weld).ravel().round(4).tolist(), t=p.T.ravel().tolist()) for p in parts]), h)
    subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'goods_slim.mjs'), a, b], check=True); new = json.load(open(b)); os.remove(a); os.remove(b)
    for p, t in zip(parts, new):
        t = np.array(t, int).reshape(-1, 3); keep, inv = np.unique(t, return_inverse=True); p.T = inv.reshape(-1, 3); p.X, p.uv, p.col = p.X[keep], p.uv[keep], p.col[keep]; p.under = p.under if p.under is None or np.ndim(p.under) == 0 else np.asarray(p.under)[keep]; p.weld = np.unique(p.weld[keep], return_inverse=True)[1].ravel()
    parts[:] = [p for p in parts if len(p.T)]

def follow_cloth(B, gid, u, idx, wt, W, held, near=.014, far=.045):
    """A strap, cable or chain moves with the cloth it lies on: where it is close to the garment it takes that garment's own skinning and body binding, fading out with distance and towards the rigid part `held`."""
    import garments_preview as Pv
    pts, ji, jw, bi, bw = [], [], [], [], []
    for p in Pv.read(gid)[0]:
        if p['slot'] == 'stitch': continue
        for d in ('', 'fit_relaxed', 'fit_oversized'):
            if d and d not in p['m']: continue
            pts.append(p['X'] + (p['m'][d] if d else 0)); ji.append(p['ji']); jw.append(p['jw']); bi.append(p['idx']); bw.append(p['wt'])
    pts, ji, jw, bi, bw = (np.concatenate(a) for a in (pts, ji, jw, bi, bw)); dist, n = cKDTree(pts).query(u, k=12); q = 1 / (dist + .006); q /= q.sum(1, keepdims=True)
    V = np.zeros_like(W); r = np.arange(len(u))[:, None]
    for c in range(12): np.add.at(V, (r, ji[n[:, c]].astype(int)), jw[n[:, c]] * q[:, c:c + 1])
    f = smooth(far, near, dist[:, 0])
    if held.any(): h, hn = cKDTree(u[held]).query(u); g = smooth(0, .09, h)
    else: g = np.ones(len(u))
    def mix(ia, wa, ib, wb, t):
        """The four strongest of two bindings, t = share of b"""
        i = np.concatenate([ia, ib], 1); w = np.concatenate([wa * (1 - t)[:, None], wb * t[:, None]], 1); o = np.argsort(-w, 1)[:, :4]; w = np.take_along_axis(w, o, 1); return np.take_along_axis(i, o, 1), w / w.sum(1, keepdims=True)
    free = ~held; I, X = mix(idx, wt, bi[n[:, 0]].astype(int), bw[n[:, 0]], f); V = W * (1 - f)[:, None] + V * f[:, None]
    if held.any(): hi = np.flatnonzero(held)[hn]; I, X = mix(idx[hi], wt[hi], I, X, g); V = W[hi] * (1 - g)[:, None] + V * g[:, None]
    idx[free], wt[free], W[free] = I[free], X[free], V[free]

def bind(B, parts, joints=None, rigid=None, follow=None):
    """Carrier surface that drives the body binding. joints limits skinning to some bones; rigid = list of (test(X) -> mask, point): those vertices move as one with the skin at that point."""
    X, T, k = [], [], 0
    for p in parts:
        if not p.carrier: continue
        X.append(p.X); T.append(p.T + k); k += len(p.X)
    X, T = np.concatenate(X), np.concatenate(T); u, inv = np.unique(np.round(X, 5), axis=0, return_inverse=True); T = inv.ravel()[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    left = np.ones(len(u), bool); idx, wt, W = np.zeros((len(u), 4), int), np.zeros((len(u), 4)), np.zeros((len(u), len(B.names)))
    for test, q in rigid or ():
        m = test(u) & left; left &= ~m; d, i = cKDTree(B.v).query(q, k=4); w = 1 / (d + .004); w /= w.sum(); idx[m], wt[m], W[m] = i, w, w @ B.w[i]
    if left.any():
        i, w, ji, jw = F.bind(B, u, F.vnormals(u, T), T, len(u)); f = np.zeros_like(W); np.add.at(f, (np.arange(len(u))[:, None], ji), jw); idx[left], wt[left], W[left] = i[left], w[left], f[left]
    if joints is not None:
        keep = np.array([n in joints for n in B.names]); W = W * keep; bad = W.sum(1) < 1e-3; W[bad] = keep / keep.sum(); W /= W.sum(1, keepdims=True)
    if follow: follow_cloth(B, follow, u, idx, wt, W, ~left)
    if joints is not None and 'ball_l' in joints:      # all layers of a shoe flex at the same line, so that panels stay on the upper
        for q in 'lr': f, b = list(B.names).index('foot_' + q), list(B.names).index('ball_' + q); s = W[:, f] + W[:, b]; t = smooth(B.J[b][2] - .022, B.J[b][2] + .034, u[:, 2]); W[:, f], W[:, b] = s * (1 - t), s * t
    o = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, o, 1); return u, T, idx, wt, o, ww / ww.sum(1, keepdims=True)

def export(gid, parts, B, joints=None, rigid=None, hide=True, reach=.03, force=None, follow=None):
    """Writes <id>.glb (and <id>.hides.bin) in the garment contract format."""
    occlusion(parts, reach); u, UT, idx, wt, ji, jw = bind(B, parts, joints, rigid, follow); near = cKDTree(u); prims = {}; shapes = targets(parts)
    for i, p in enumerate(parts): p.to = {n: q[i] for n, q in shapes.items()}
    for p in parts: prims.setdefault((p.slot, json.dumps(p.look, sort_keys=True)), []).append(p)
    bufs, views, acc = [], [], []
    def add(a, typ, comp, normed=False, target=34962, mm=False):
        b = a.tobytes(); o = sum(len(x) for x in bufs); bufs.append(b + b'\0' * (-len(b) % 4)); v = dict(buffer=0, byteOffset=o, byteLength=len(b)); target and v.update(target=target); views.append(v)
        d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ); normed and d.update(normalized=True); mm and d.update(min=a.min(0).tolist(), max=a.max(0).tolist()); acc.append(d); return len(acc) - 1
    f = lambda a, q=16384: (np.round(np.asarray(a, 'f8') * q) / q).astype('<f4'); P, mats, nv = [], [], 0
    for (slot, look), ps in prims.items():
        T, W, k, w0 = [], [], 0, 0
        for p in ps: T.append(p.T + k); W.append(p.weld + w0); w0 += p.weld.max() + 1; k += len(p.X)
        X = np.concatenate([p.X for p in ps]); _, nn = near.query(X); c = np.clip(np.concatenate([p.col * p.occ[:, None] for p in ps]), 0, 1); nv += len(X); T = np.concatenate(T); N = np.concatenate([F.vnormals(p.X, p.T, p.weld) for p in ps])
        at = dict(POSITION=add(f(X, 65536), 'VEC3', 5126, mm=True), NORMAL=add(f(N, 512), 'VEC3', 5126), TEXCOORD_0=add(f(np.concatenate([p.uv for p in ps]) * [1, -1]), 'VEC2', 5126),
                  COLOR_0=add(np.round(np.c_[c, np.ones(len(c))] * 255).astype('u1'), 'VEC4', 5121, True), JOINTS_0=add(ji[nn].astype('u1'), 'VEC4', 5121), WEIGHTS_0=add(f(jw[nn], 1024), 'VEC4', 5126),
                  _BINDIDX=add(idx[nn].astype('<u2'), 'VEC4', 5123), _BINDWT=add(f(wt[nn], 4096), 'VEC4', 5126), _WELD=add(np.concatenate(W).astype('<f4'), 'SCALAR', 5126), _ANCHOR=add(nn.astype('<f4'), 'SCALAR', 5126))
        look = json.loads(look); rgb = lin(look['hex']).tolist() if 'hex' in look else [.8, .8, .8]; m = dict(name=slot, doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=rgb + [look.get('opacity', 1)], metallicFactor=look.get('metal', 0), roughnessFactor=look.get('rough', .7)))
        if look: m['extras'] = dict(look=look)
        if look.get('opacity', 1) < 1: m['alphaMode'] = 'BLEND'
        tg = dict(targets=[dict(POSITION=add(f(np.concatenate([p.to[n] for p in ps]) - X, 65536), 'VEC3', 5126, mm=True)) for n in shapes]) if shapes else {}
        P.append(dict(**tg, attributes=at, indices=add(T.astype('<u4').ravel(), 'SCALAR', 5125, target=34963), material=len(mats))); mats.append(m)
    ibm = np.tile(np.eye(4), (len(B.J), 1, 1)); ibm[:, 3, :3] = -B.J; ia = add(ibm.astype('<f4').reshape(-1, 16), 'MAT4', 5126, target=None); nodes = []; nj = len(B.names)
    for i, n in enumerate(B.names):
        q = B.par[i]; d = dict(name=n, translation=(B.J[i] - (B.J[q] if q >= 0 else 0)).tolist()); ch = [int(k) for k in np.flatnonzero(B.par == i)]; ch and d.update(children=ch); nodes.append(d)
    root = dict(rigid=True); hide and root.update(hides=gid + '.hides.bin')
    nodes += [dict(name=gid, mesh=0, skin=0), dict(name='garment', children=[*[int(i) for i in np.flatnonzero(B.par < 0)], nj], extras=root)]
    J = dict(asset=dict(version='2.0', generator='forme'), scene=0, scenes=[dict(nodes=[nj + 1])], nodes=nodes, meshes=[dict(name=gid, primitives=P, **(dict(extras=dict(targetNames=list(shapes))) if shapes else {}))], skins=[dict(joints=list(range(nj)), inverseBindMatrices=ia)], materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=sum(map(len, bufs)))])
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bb = b''.join(bufs); raw = os.path.join(C.CACHE, gid + '.raw.glb'); out = os.path.join(GARMENTS, gid + '.glb')
    with open(raw, 'wb') as h: h.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bb)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bb), 0x004E4942) + bb)
    if hide:
        cov = F.hides(B, [(u, UT)]); cov |= force(B.v) if force else False; np.packbits(cov, bitorder='little').tofile(os.path.join(GARMENTS, gid + '.hides.bin'))
    subprocess.run(['node', os.path.join(C.R, '..', 'scripts', 'pack-garment.mjs'), raw, out + '.tmp.glb'], check=True); os.replace(out + '.tmp.glb', out)
    print(gid, 'verts', nv, 'tris', sum(len(p.T) for p in parts), 'KB', os.path.getsize(out) // 1024, 'hides', cov.sum() if hide else 0, 'parts', [m['name'] for m in mats], flush=True)
