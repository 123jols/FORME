"""Simulated cloth -> wearable GLB: hems, stitching, body binding, skin weights, shading, `hides`.

Asset layout is described in docs/ASSET_CONTRACT.md. The GLB is written by hand so the attributes stay exactly as specified.
"""
import json, os, struct, subprocess
import numpy as np, trimesh
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree
from trimesh.ray.ray_pyembree import RayMeshIntersector
import garments_core as C
ASSETS = os.path.join(C.R, '..', 'public', 'assets')

def vnormals(X, T, weld=None):
    n = np.zeros((len(X) if weld is None else weld.max()+1, 3)); f = np.cross(X[T[:, 1]]-X[T[:, 0]], X[T[:, 2]]-X[T[:, 0]]); W = T if weld is None else weld[T]
    for a in range(3): np.add.at(n, W[:, a], f)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; return n if weld is None else n[weld]
def averager(T, n):
    e = T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); A = coo_matrix((np.ones(len(e)*2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
    return diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A

class Part:
    """Geometry in one material. X holds one position array per variant."""
    def __init__(s, slot, X, uv, T, weld, col=None): s.slot, s.X, s.uv, s.T, s.weld = slot, X, uv, T, weld; s.col = np.ones(len(uv)) if col is None else col; s.lined = np.ones(len(uv))   # lined 0: both sides show the outer cloth, e.g. a collar that folds over

class Garment:
    def __init__(s, sew, uv, variants):
        """variants: name -> welded positions; 'regular' is the base mesh"""
        s.sew, s.uv, s.names = sew, uv, list(variants); s.W = {k: np.asarray(v, 'f8') for k, v in variants.items()}
        s.N = {k: vnormals(v, sew.T) for k, v in s.W.items()}; s.parts = []; s.nw = sew.nw
    def fresh(s, n): a = s.nw; s.nw += n; return a + np.arange(n)
    def cloth(s, slots):
        """slots[i] is the material of fabric i"""
        for k, slot in enumerate(slots):
            t = s.sew.Tc[s.sew.part == k]
            if not len(t): continue
            u, inv = np.unique(t, return_inverse=True); w = s.sew.weld[u]
            s.parts.append(Part(slot, {n: x[w] for n, x in s.W.items()}, s.uv[u], inv.reshape(-1, 3), w)); s.parts[-1].pan = np.array([p.name for p in s.sew.panels])[s.sew.pid[u]]
    def hem(s, panel, edge, slot, depth=.02, thick=.0022):
        """Folded edge: a rounded lip and the turned-up allowance inside."""
        i = s.sew.idx[panel][edge]; w = s.sew.weld[i]; a, b, _ = s.sew.off[panel]; q = s.uv[i]; tg = np.gradient(q, axis=0)
        inn = np.c_[-tg[:, 1], tg[:, 0]]; inn /= np.linalg.norm(inn, axis=1, keepdims=True)
        loc = s.locate(panel, q + inn * depth); n = len(i); X = {}
        for k in s.names:
            P, N = s.W[k][w], s.N[k][w]; U, NU = s.at(k, loc)
            X[k] = np.concatenate([P, P - N*thick*.5 - (U-P)*.05, P - N*thick, U - NU*thick])
        g = np.arange(n*4).reshape(4, n); t = []
        for r in range(3):
            for j in range(n-1): t += [[g[r, j], g[r+1, j], g[r+1, j+1]], [g[r, j], g[r+1, j+1], g[r, j+1]]]
        we = np.r_[w, s.fresh(3*n)]
        s.parts.append(Part(slot, X, np.concatenate([q, q-inn*.002, q-inn*.004, q-inn*(depth+.004)]), np.array(t), we, np.repeat([1, .9, .8, .75], n))); s.parts[-1].pan = np.full(4*n, panel); s.parts[-1].flat = np.r_[q, q, q, q - inn*.002]
    def locate(s, panel, q):
        """Pattern points -> (welded triangle, barycentric)"""
        a, b, _ = s.sew.off[panel]; T = s.sew.Tc[(s.sew.Tc[:, 0] >= a) & (s.sew.Tc[:, 0] < b)]; c = s.uv[T]; t = cKDTree(c.mean(1)); _, cand = t.query(q, k=min(16, len(T)))
        A, Bv, Cv = c[cand].transpose(2, 0, 1, 3); v0, v1, v2 = Bv-A, Cv-A, q[:, None]-A; d = v0[..., 0]*v1[..., 1]-v0[..., 1]*v1[..., 0]
        x = (v2[..., 0]*v1[..., 1]-v2[..., 1]*v1[..., 0])/d; y = (v0[..., 0]*v2[..., 1]-v0[..., 1]*v2[..., 0])/d; bar = np.stack([1-x-y, x, y], -1)
        j = bar.min(-1).argmax(1); r = np.arange(len(q)); bb = bar[r, j]
        o = np.flatnonzero(bb.min(1) < -1e-9)       # beyond the edge: the nearest point of the cloth
        if len(o):
            P = c[cand[o]]; best = np.full(len(o), np.inf)
            for a_, b_ in ((0, 1), (1, 2), (2, 0)):
                e = P[:, :, b_] - P[:, :, a_]; t = np.clip(((q[o][:, None] - P[:, :, a_])*e).sum(-1)/(e*e).sum(-1), 0, 1); d_ = np.linalg.norm(P[:, :, a_] + t[..., None]*e - q[o][:, None], axis=-1); k = d_.argmin(1); i = np.arange(len(o)); m = d_[i, k] < best - 1e-12
                best[m] = d_[i, k][m]; j[o[m]] = k[m]; w = np.zeros((m.sum(), 3)); w[:, a_] = 1 - t[i, k][m]; w[:, b_] = t[i, k][m]; bb[o[m]] = w
        bb = np.clip(bb, 0, None); return s.sew.weld[T[cand[r, j]]], bb / bb.sum(1, keepdims=True)
    def at(s, k, loc):
        w, b = loc; N = (s.N[k][w]*b[..., None]).sum(1); return (s.W[k][w]*b[..., None]).sum(1), N/np.linalg.norm(N, axis=1, keepdims=True)
    def ribbon(s, panel, path, width=.0013, lift=.0006, slot='stitch', step=.012, col=1.):
        """A strip lying on the cloth along a pattern path. uv.x is metres along, uv.y crosses 0..1."""
        from garments_pattern import resample
        path = np.asarray(path, 'f8'); L = np.linalg.norm(np.diff(path, axis=0), axis=1).sum(); n = max(2, int(L/step)); p = resample(path, n)
        tg = np.gradient(p, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True); nr = np.c_[-tg[:, 1], tg[:, 0]] * width/2
        l0, l1 = s.locate(panel, p-nr), s.locate(panel, p+nr); X = {}
        for k in s.names:
            a, na = s.at(k, l0); b, nb = s.at(k, l1); m = (a+b)/2; d = b-a; d /= np.linalg.norm(d, axis=1, keepdims=True)+1e-9
            X[k] = np.concatenate([m-d*width/2+na*lift, m+d*width/2+nb*lift])
        i = np.arange(n); t = np.r_[np.c_[i, i+1, i+n+2], np.c_[i, i+n+2, i+n+1]]; x = np.linspace(0, L, n+1)
        s.parts.append(Part(slot, X, np.r_[np.c_[x, 0*x], np.c_[x, 0*x+1]], t, s.fresh(2*n+2), np.full(2*n+2, col)))
    def patch(s, panel, G, slot='main', lift=.0016, col=1., stitch=(.0022, .0072)):
        """A second layer of cloth on the pattern grid G (a, b, 2), edges turned under, stitched around."""
        a, b, _ = G.shape; loc = s.locate(panel, G.reshape(-1, 2)); i = np.arange(a*b).reshape(a, b); X = {}
        rim = np.r_[i[0], i[1:, -1], i[-1, -2::-1], i[-2:0:-1, 0]]; m = len(rim); j = np.arange(m)
        for k in s.names: P, N = s.at(k, loc); X[k] = np.concatenate([P + N*lift, P[rim] - N[rim]*.0004])
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); T = np.r_[q[:, :3], q[:, [0, 2, 3]]]; uv = G.reshape(-1, 2)
        d = np.cross(uv[T[:, 1]]-uv[T[:, 0]], uv[T[:, 2]]-uv[T[:, 0]]); T[d < 0] = T[d < 0][:, ::-1]; r1 = a*b + j
        T = np.r_[T, np.c_[rim, r1, np.roll(r1, -1)], np.c_[rim, np.roll(r1, -1), np.roll(rim, -1)]]
        s.parts.append(Part(slot, X, np.r_[uv, uv[rim]], T, s.fresh(a*b + m), np.r_[np.full(a*b, col), np.full(m, .8*col)])); s.parts[-1].pan = np.full(a*b + m, panel)
        c = uv.mean(0); R = uv[rim]; tg = np.roll(R, -1, 0) - np.roll(R, 1, 0); n = np.c_[-tg[:, 1], tg[:, 0]]; n /= np.linalg.norm(n, axis=1, keepdims=True); n *= 1 if ((c - R)*n).sum(1).mean() > 0 else -1
        for o in stitch or (): Q = R + n*o; s.ribbon(panel, np.r_[Q, Q[:1]], lift=np.max(lift) + .0006, step=.008)
    def applique(s, panel, ring, slot, lift=.0010, h=.0095, stitch=(.0024,)):
        """A piece of cloth of any outline sewn flat onto a panel, such as a number. ring: counterclockwise corners in pattern metres."""
        from garments_pattern import mesh_panel, resample
        R = np.asarray(ring, 'f8'); C_ = [resample(np.array([a, b]), max(1, int(round(np.linalg.norm(b - a)/h))))[:-1] for a, b in zip(R, np.roll(R, -1, 0))]; rim = np.concatenate(C_); m = len(rim); q, T = mesh_panel(rim, h); loc = s.locate(panel, q); n = len(q); X = {}
        for k in s.names: P, N = s.at(k, loc); X[k] = np.concatenate([P + N*lift, P[:m] - N[:m]*.0004])
        j = np.arange(m); jn = (j + 1) % m; T = np.r_[T, np.c_[j, n + j, n + jn], np.c_[j, n + jn, jn]]; s.parts.append(Part(slot, X, np.r_[q, rim], T, s.fresh(n + m), np.r_[np.ones(n), np.full(m, .8)])); s.parts[-1].pan = np.full(n + m, panel)
        for o in stitch or ():       # the corners are mitred so that the thread runs parallel to the edge
            d = np.roll(R, -1, 0) - R; d /= np.linalg.norm(d, axis=1, keepdims=True); nr = np.c_[-d[:, 1], d[:, 0]]; p = np.roll(nr, 1, 0); w = (p + nr)/(1 + (p*nr).sum(1, keepdims=True)); Q = R + w*o; s.ribbon(panel, np.r_[Q, Q[:1]], lift=lift + .0005, step=.009)
    def edge_offset(s, panel, edge, d):
        q = s.uv[s.sew.idx[panel][edge]]; tg = np.gradient(q, axis=0); n = np.c_[-tg[:, 1], tg[:, 0]]; return q + n/np.linalg.norm(n, axis=1, keepdims=True)*d

def bind(B, X, N, T, nw):
    """Four body vertices per garment vertex. Prefers skin that faces the same way, then evens the anchors out over the cloth."""
    fn = np.array(B.mesh.face_normals); c = B.v[B.f].mean(1); t = cKDTree(c); A = averager(T, nw)
    def pick(p, reach):
        d, i = t.query(p, k=48); cost = d + reach*(1 - np.einsum('nka,na->nk', fn[i], N)); j = i[np.arange(len(p)), cost.argmin(1)]
        tri = B.v[B.f[j]]; q = trimesh.triangles.closest_point(tri, p); b = np.nan_to_num(trimesh.triangles.points_to_barycentric(tri, q, method='cross'), nan=1/3); b = np.clip(b, 0, 1); return j, b/b.sum(1, keepdims=True), q
    j, b, q = pick(X, .05)
    for _ in range(3):
        for _ in range(26): q = .4*q + .6*(A @ q)
        j, b, q = pick(q, .05)
    idx = np.c_[B.f[j], np.zeros(len(j), int)]; wt = np.c_[b, np.zeros(len(j))]; w = np.einsum('nk,nkj->nj', b, B.w[B.f[j]])
    for _ in range(14): w = .4*w + .6*(A @ w)
    o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); return idx, wt, o, ww/ww.sum(1, keepdims=True)

def elbows(B, X, ji, jw, sleeve, at=(-.065, .005)):
    """A wide sleeve that ends just below the elbow turns with the forearm from a little above the joint on. Smoothed weights lag there, and a bent forearm comes through its front."""
    W = np.zeros((len(X), len(B.names))); np.put_along_axis(W, ji, jw, 1); side = np.where(X[:, 0] > 0, 'l', 'r')
    for s in 'lr':
        u, l = B.j['upperarm_' + s], B.j['lowerarm_' + s]; e, h = B.J[l], B.J[B.j['hand_' + s]]; t = np.clip(((X - e) @ ((h - e)/np.linalg.norm(h - e)) - at[0])/(at[1] - at[0]), 0, 1); m = sleeve & (side == s); arm = W[:, u] + W[:, l]; w = np.maximum(W[:, l], arm*t*t*(3 - 2*t)); W[m, u] = (arm - w)[m]; W[m, l] = w[m]
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); return o, w/w.sum(1, keepdims=True)

def hides(B, states, rays=40, spread=1.15, rings=2):
    """Body vertices from which no outward ray escapes in any state, then eroded. A narrow spread tells what covers cloth, a wide one what covers skin."""
    rng = np.random.default_rng(0); cov = np.ones(len(B.v), bool)
    for X, T in states:
        r = RayMeshIntersector(trimesh.Trimesh(X, T, process=False)); hit = np.ones(len(B.v), bool)
        for _ in range(rays):
            d = rng.normal(size=B.v.shape); d /= np.linalg.norm(d, axis=1, keepdims=True); d = B.n + spread*.62*d; d /= np.linalg.norm(d, axis=1, keepdims=True)
            hit &= r.intersects_any(B.v + B.n*.0008 - B.n*.004, d)
        cov &= hit
    for _ in range(rings):
        bad = ~cov; e = B.f[bad[B.f].any(1)]; cov[e.ravel()] = False
    return cov

def tidy(X, T, chains, sigma=4., reach=10):
    """Evens out open edges such as a zip front, which a cloth solver leaves wavy at mesh scale; the cloth beside them follows."""
    from scipy.ndimage import gaussian_filter1d
    A = averager(T, len(X)); D = np.zeros_like(X); fix = np.concatenate(chains)
    d = np.concatenate([gaussian_filter1d(X[c], sigma, axis=0, mode='nearest') - X[c] for c in chains]); D[fix] = d
    for _ in range(reach): D = .95*(A @ D); D[fix] = d
    return X + D
def shade(X, T, N, body, rays=36):
    """Soft occlusion inside folds, 0.55..1"""
    r = RayMeshIntersector(trimesh.util.concatenate([trimesh.Trimesh(X, T, process=False), body])); rng = np.random.default_rng(2); a = np.zeros(len(X))
    for _ in range(rays):
        d = rng.normal(size=X.shape); d /= np.linalg.norm(d, axis=1, keepdims=True); o = X + N*.0025
        h = r.intersects_location(o, (N + .95*d)/np.linalg.norm(N + .95*d, axis=1, keepdims=True), multiple_hits=False); k = np.linalg.norm(h[0]-o[h[1]], axis=1); a[h[1]] += np.clip(1 - k/.12, 0, 1)
    return 1 - .55*a/rays

def export(gid, g, B, tint=None, looks=None, rigid=False, layout=None):
    """looks: material name -> `look` extras (see src/three/garments/materials.ts). rigid: hard goods, never inflated. layout: garments_atlas.Layout, for photos and prints."""
    """Writes <id>.glb and <id>.hides.bin. tint(uv, part) may return extra per-vertex brightness."""
    out = os.path.join(ASSETS, 'garments'); os.makedirs(out, exist_ok=True); base = 'regular'
    P0 = g.W[base]; N0 = g.N[base]; idx, wt, ji, jw = bind(B, P0, N0, g.sew.T, len(P0)); near = cKDTree(P0); ji, jw = elbows(B, P0, ji, jw, np.isin(np.arange(len(P0)), g.elbow)) if getattr(g, 'elbow', None) is not None else (ji, jw)
    ao = shade(P0, g.sew.T, N0, B.mesh); turned = np.unique(np.concatenate([p.weld[(p.lined < .5) & (p.weld < len(P0))] for p in g.parts])) if any((p.lined < .5).any() for p in g.parts) else []
    if len(turned): ao[turned] = np.maximum(ao, shade(P0, g.sew.T, -N0, B.mesh))[turned]      # a folded collar shows its other side
    A = averager(g.sew.T, len(P0)); ao = .5*ao + .5*(A @ ao)
    if 'hang' in g.W: h = shade(g.W['hang'], g.sew.T, g.N['hang'], trimesh.Trimesh([[0, 9, 0], [0, 9, .001], [.001, 9, 0]], [[0, 1, 2]], process=False)); ao += .75*np.maximum(0, .5*h + .5*(A @ h) - ao)   # folds of the worn shape must not be painted on the hanging one
    prims = {}
    for p in g.parts: prims.setdefault(p.slot, []).append(p)
    bufs, views, acc = [], [], []
    def add(a, typ, comp, norm=False, target=None, mm=False):
        b = a.tobytes(); o = sum(len(x) for x in bufs); bufs.append(b + b'\0'*(-len(b) % 4)); v = dict(buffer=0, byteOffset=o, byteLength=len(b)); target and v.update(target=target); views.append(v)
        d = dict(bufferView=len(views)-1, componentType=comp, count=len(a), type=typ); norm and d.update(normalized=True)
        if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(d); return len(acc)-1
    morphs = [n for n in g.names if n != base]; jm = []; nv = 0; tot = []
    for slot, ps in prims.items():
        k = 0; T = []
        for p in ps: T.append(p.T + k); k += len(p.uv)
        X = np.concatenate([p.X[base] for p in ps]); _, nn = near.query(X); we = np.concatenate([p.weld for p in ps])
        c = np.concatenate([p.col for p in ps]) * ao[nn]
        if tint is not None: c = c * np.concatenate([tint(p.uv, p) for p in ps])
        T = np.concatenate(T); nv += len(X); tot.append((slot, X, T)); u = lambda a: (np.round(np.asarray(a, 'f8')*16384)/16384).astype('<f4')
        N = np.concatenate([vnormals(p.X[base], p.T) if p.weld.min() >= len(P0) else N0[np.minimum(p.weld, len(N0)-1)] for p in ps])
        at = dict(POSITION=add(u(X), 'VEC3', 5126, target=34962, mm=True), NORMAL=add(u(N), 'VEC3', 5126, target=34962), TEXCOORD_0=add(u(np.concatenate([p.uv for p in ps])*[1, -1]), 'VEC2', 5126, target=34962),
                  COLOR_0=add(np.clip(np.c_[np.repeat(c[:, None], 3, 1), np.concatenate([p.lined for p in ps])]*255, 0, 255).astype('u1'), 'VEC4', 5121, True, 34962),
                  JOINTS_0=add(ji[nn].astype('u1'), 'VEC4', 5121, target=34962), WEIGHTS_0=add(u(jw[nn]), 'VEC4', 5126, target=34962),
                  _BINDIDX=add(idx[nn].astype('<u2'), 'VEC4', 5123, target=34962), _BINDWT=add(u(wt[nn]), 'VEC4', 5126, target=34962), _WELD=add(u(we), 'SCALAR', 5126, target=34962), _ANCHOR=add(u(nn), 'SCALAR', 5126, target=34962), **({} if layout is None else {'TEXCOORD_1': add(np.concatenate([layout.part(p) for p in ps]).astype('<f4'), 'VEC2', 5126, target=34962)}))
        tg = [dict(POSITION=add(u(np.concatenate([p.X[m] for p in ps]) - X), 'VEC3', 5126, target=34962, mm=True)) for m in morphs]
        jm.append((slot, dict(attributes=at, indices=add(T.astype('<u4').ravel(), 'SCALAR', 5125, target=34963), material=len(jm), **({'targets': tg} if tg else {}))))
    ibm = np.tile(np.eye(4), (len(B.J), 1, 1)); ibm[:, 3, :3] = -B.J; ia = add(ibm.astype('<f4').reshape(-1, 16), 'MAT4', 5126)
    nodes = []; nj = len(B.names)
    for i, n in enumerate(B.names):
        p = B.par[i]; d = dict(name=n, translation=(B.J[i] - (B.J[p] if p >= 0 else 0)).tolist()); ch = [int(k) for k in np.flatnonzero(B.par == i)]; ch and d.update(children=ch); nodes.append(d)
    nodes += [dict(name=gid, mesh=0, skin=0), dict(name='garment', children=[*[int(i) for i in np.flatnonzero(B.par < 0)], nj], extras=dict(hides=gid + '.hides.bin', **({'rigid': True} if rigid else {})))]
    J = dict(asset=dict(version='2.0', generator='forme'), scene=0, scenes=[dict(nodes=[nj+1])], nodes=nodes, meshes=[dict(name=gid, primitives=[p for _, p in jm], extras=dict(targetNames=[('fit_' + m) if m in ('fitted', 'relaxed', 'oversized', 'extra') else m for m in morphs]))],
             skins=[dict(joints=list(range(nj)), inverseBindMatrices=ia)], materials=[dict(name=s, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.9), **({'extras': dict(look=looks[s])} if looks and s in looks else {})) for s, _ in jm], accessors=acc, bufferViews=views, buffers=[dict(byteLength=sum(map(len, bufs)))])
    if not morphs: J['meshes'][0].pop('extras')
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4); bb = b''.join(bufs)
    raw = os.path.join(C.CACHE, gid + '.raw.glb')
    with open(raw, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28+len(js)+len(bb)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bb), 0x004E4942) + bb)
    subprocess.run(['node', os.path.join(C.R, '..', 'scripts', 'pack-garment.mjs'), raw, os.path.join(out, gid + '.glb')], check=True)
    if layout is not None: layout.write(os.path.join(out, gid + '.photo.json'))
    # on a hanger nobody is inside
    st = [(g.W[k], g.sew.T) for k in g.names if k != 'hang']; cov = hides(B, st); under = cov | hides(B, st, 14, .45, 2); np.r_[np.packbits(cov, bitorder='little'), np.packbits(under, bitorder='little')].tofile(os.path.join(out, gid + '.hides.bin'))
    print(gid, 'verts', nv, 'slots', [s for s, *_ in tot], 'KB', os.path.getsize(os.path.join(out, gid + '.glb'))//1024, 'hides', cov.sum(), 'covers', under.sum(), flush=True)
    return tot, cov
