"""Body data, signed distance colliders and the XPBD cloth solver used by every sewn garment.

Cloth is a triangle mesh whose rest state is its flat 2D pattern, so folds come from real ease,
gravity and bending stiffness. Strain is resolved per triangle in warp, weft and shear (FEM style),
bending is the quadratic isometric model. Metres, kilograms, seconds.
"""
import hashlib, os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.append(os.path.join(R, 'vendor', 'py'))
import numpy as np, trimesh
from numba import njit
from scipy.spatial import cKDTree
from scipy.ndimage import binary_dilation
OUT = os.path.join(R, 'out'); CACHE = os.path.join(OUT, 'garments'); os.makedirs(CACHE, exist_ok=True)

def tris(q):
    f = np.r_[q[:, :3], q[:, [0, 2, 3]]]
    return f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]

class Body:
    def __init__(s):
        p = os.path.join(OUT, 'mannequin.npz')
        d = np.load(p if os.path.exists(p) else os.path.join(OUT, 'canonical.npz'))
        s.v = d['verts'].astype('f8'); s.f = tris(d['quads']); s.w = d['weights']; s.J = d['joints'].astype('f8')
        s.names = [str(n) for n in d['joint_names']]; s.par = d['parents']
        s.morphs = {str(k): m for k, m in zip(d['morph_names'], d['morphs'])}
        s.jmorphs = {str(k): m for k, m in zip(d['morph_names'], d['joint_morphs'])}
        s.mesh = trimesh.Trimesh(s.v, s.f, process=False); s.n = np.array(s.mesh.vertex_normals)
        s.key = hashlib.sha1(d['verts'].tobytes()).hexdigest()[:8]
        j = {n: i for i, n in enumerate(s.names)}; s.j = j
        arm = [i for i, n in enumerate(s.names) if any(k in n for k in ('arm_', 'hand', 'index', 'middle', 'pinky', 'ring', 'thumb'))]
        leg = [i for i, n in enumerate(s.names) if any(k in n for k in ('thigh', 'calf', 'foot', 'ball'))]
        s.arm, s.leg = s.w[:, arm].sum(1), s.w[:, leg].sum(1)
        s.hand = s.w[:, [i for i in arm if 'arm_' not in s.names[i]]].sum(1)

class SDF:
    """Signed distance on a grid. min() of closed solids and of open cloth layers."""
    H = .006; LO = np.array([-.72, -.07, -.28]); N = np.array([241, 290, 104])
    def __init__(s, d=None): s.d = d
    @staticmethod
    def pts():
        g = np.meshgrid(*[SDF.LO[i] + SDF.H * np.arange(SDF.N[i]) for i in range(3)], indexing='ij')
        return np.stack(g, -1).reshape(-1, 3)
    @staticmethod
    def of(v, f, solid=True, back=.02, n=250000):
        m = trimesh.Trimesh(v, f, process=False); vn = np.array(m.vertex_normals)
        rng = np.random.default_rng(1); a = m.area_faces; k = rng.choice(len(f), n, p=a / a.sum())
        b = rng.dirichlet([1, 1, 1], n); P = (v[f[k]] * b[..., None]).sum(1); Nn = (vn[f[k]] * b[..., None]).sum(1)
        edge = np.zeros(len(v), bool)
        if not solid:
            e = np.sort(f[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1); u, c = np.unique(e, axis=0, return_counts=True)
            edge[u[c == 1]] = True
        X = SDF.pts().astype('f4'); t = cKDTree(P)
        # only voxels within .11 m of the surface are searched, found on a grid 6 times coarser
        cs = SDF.H * 6; cn = SDF.N // 6 + 2; o = np.zeros(cn, bool); ci = np.clip(((P - SDF.LO) / cs).astype(int), 0, cn - 1); o[tuple(ci.T)] = True
        o = binary_dilation(o, np.ones((3, 3, 3)), 3); xi = ((X - SDF.LO) / cs + 1e-4).astype(int); near = np.flatnonzero(o[tuple(xi.T)])
        D = np.full(len(X), np.inf); I = np.full(len(X), len(P)); D[near], I[near] = t.query(X[near], distance_upper_bound=.12, workers=8)
        far = I == len(P); I[far] = 0
        sg = np.einsum('ij,ij->i', X - P[I], Nn[I]) >= 0
        d = np.where(sg, D, -D)
        if solid: d[far] = .12
        else:
            rim = edge[f[k[I]]].any(1); d[far] = .12
            d = np.where(~far & ~sg & (rim | (D > back)), .12, d)
        return SDF(d.reshape(SDF.N).astype('f4'))
    def __or__(s, o): return SDF(np.minimum(s.d, o.d))
    def __call__(s, x): return sample(s.d, SDF.LO, SDF.H, np.asarray(x, 'f8'))

def cached(name, fn):
    p = os.path.join(CACHE, name + '.sdf.npz')
    if os.path.exists(p): return SDF(np.load(p)['d'])
    s = fn(); np.savez(p, d=s.d); return s

@njit(cache=True, fastmath=True)
def tri_lin(g, lo, h, x, y, z):
    a = (x - lo[0]) / h; b = (y - lo[1]) / h; c = (z - lo[2]) / h
    i = int(a); j = int(b); k = int(c)
    if a < 0 or b < 0 or c < 0 or i >= g.shape[0] - 1 or j >= g.shape[1] - 1 or k >= g.shape[2] - 1: return .12, 0., 0., 0.
    a -= i; b -= j; c -= k
    q000 = g[i, j, k]; q001 = g[i, j, k+1]; q010 = g[i, j+1, k]; q011 = g[i, j+1, k+1]
    q100 = g[i+1, j, k]; q101 = g[i+1, j, k+1]; q110 = g[i+1, j+1, k]; q111 = g[i+1, j+1, k+1]
    x00 = q000 + (q100 - q000) * a; x01 = q001 + (q101 - q001) * a; x10 = q010 + (q110 - q010) * a; x11 = q011 + (q111 - q011) * a
    y0 = x00 + (x10 - x00) * b; y1 = x01 + (x11 - x01) * b
    gx = ((q100 - q000) * (1-b) + (q110 - q010) * b) * (1-c) + ((q101 - q001) * (1-b) + (q111 - q011) * b) * c
    gy = (x10 - x00) * (1-c) + (x11 - x01) * c
    return y0 + (y1 - y0) * c, gx / h, gy / h, (y1 - y0) / h

@njit(cache=True)
def sample(g, lo, h, X):
    d = np.empty(len(X))
    for i in range(len(X)): d[i] = tri_lin(g, lo, h, X[i, 0], X[i, 1], X[i, 2])[0]
    return d

@njit(cache=True)
def pairs(X, r, ring_ptr, ring, cap):
    """Vertex pairs closer than r that are not topological neighbours."""
    n = len(X); M = 1 << 15; head = np.full(M, -1, np.int64); nxt = np.empty(n, np.int64); out = np.empty((cap, 2), np.int64); c = 0
    ix = np.floor(X / r).astype(np.int64)
    for i in range(n):
        k = ((ix[i, 0] * 73856093) ^ (ix[i, 1] * 19349663) ^ (ix[i, 2] * 83492791)) & (M - 1)
        nxt[i] = head[k]; head[k] = i
    for i in range(n):
        for a in range(-1, 2):
            for b in range(-1, 2):
                for d in range(-1, 2):
                    k = (((ix[i, 0]+a) * 73856093) ^ ((ix[i, 1]+b) * 19349663) ^ ((ix[i, 2]+d) * 83492791)) & (M - 1)
                    j = head[k]
                    while j >= 0:
                        if j > i:
                            e0 = X[i, 0]-X[j, 0]; e1 = X[i, 1]-X[j, 1]; e2 = X[i, 2]-X[j, 2]
                            if e0*e0 + e1*e1 + e2*e2 < r*r:
                                ok = True
                                for q in range(ring_ptr[i], ring_ptr[i+1]):
                                    if ring[q] == j: ok = False; break
                                if ok and c < cap: out[c, 0] = i; out[c, 1] = j; c += 1
                        j = nxt[j]
    return out[:c]

@njit(cache=True, fastmath=True)
def run(X, V, w, T, Dm, A, ks, B, K, kb, g, lo, h, thick, off0, off1, mu, grav, damp, dt, steps, floor, pin, pinx, pink, selfr, ring_ptr, ring, vmax):
    n = len(X); P = X.copy(); pr = np.empty((0, 2), np.int64)
    for st in range(steps):
        off = off0 + (off1 - off0) * min(1., st / max(1., .7 * steps))
        if selfr > 0 and st % 6 == 0: pr = pairs(X, selfr * 1.6, ring_ptr, ring, n * 12)
        for i in range(n):
            if w[i] == 0: continue
            V[i, 1] -= grav * dt; s = 1 - damp * dt
            l = np.sqrt(V[i, 0]**2 + V[i, 1]**2 + V[i, 2]**2) * s
            if l > vmax: s *= vmax / l
            for a in range(3): V[i, a] *= s; P[i, a] = X[i, a]; X[i, a] += V[i, a] * dt
        for t in range(len(T)):
            i0, i1, i2 = T[t]; a, b, c, d = Dm[t]
            for q in range(3):
                e1x = X[i1, 0]-X[i0, 0]; e1y = X[i1, 1]-X[i0, 1]; e1z = X[i1, 2]-X[i0, 2]
                e2x = X[i2, 0]-X[i0, 0]; e2y = X[i2, 1]-X[i0, 1]; e2z = X[i2, 2]-X[i0, 2]
                ux = e1x*a + e2x*c; uy = e1y*a + e2y*c; uz = e1z*a + e2z*c
                vx = e1x*b + e2x*d; vy = e1y*b + e2y*d; vz = e1z*b + e2z*d
                if q < 2:
                    if q == 0: r1 = a; r2 = c; nx = ux; ny = uy; nz = uz
                    else: r1 = b; r2 = d; nx = vx; ny = vy; nz = vz
                    l = np.sqrt(nx*nx + ny*ny + nz*nz) + 1e-12; C = l - 1; nx /= l; ny /= l; nz /= l
                    k = ks[t, 0] if C > 0 else ks[t, 1]
                    g1x = nx*r1; g1y = ny*r1; g1z = nz*r1; g2x = nx*r2; g2y = ny*r2; g2z = nz*r2
                else:
                    C = ux*vx + uy*vy + uz*vz; k = ks[t, 2]
                    g1x = a*vx + b*ux; g1y = a*vy + b*uy; g1z = a*vz + b*uz
                    g2x = c*vx + d*ux; g2y = c*vy + d*uy; g2z = c*vz + d*uz
                g0x = -g1x-g2x; g0y = -g1y-g2y; g0z = -g1z-g2z
                D = w[i0]*(g0x*g0x+g0y*g0y+g0z*g0z) + w[i1]*(g1x*g1x+g1y*g1y+g1z*g1z) + w[i2]*(g2x*g2x+g2y*g2y+g2z*g2z) + 1/(k*A[t]*dt*dt)
                L = -C / D
                X[i0, 0] += L*w[i0]*g0x; X[i0, 1] += L*w[i0]*g0y; X[i0, 2] += L*w[i0]*g0z
                X[i1, 0] += L*w[i1]*g1x; X[i1, 1] += L*w[i1]*g1y; X[i1, 2] += L*w[i1]*g1z
                X[i2, 0] += L*w[i2]*g2x; X[i2, 1] += L*w[i2]*g2y; X[i2, 2] += L*w[i2]*g2z
        for t in range(len(B)):
            i0, i1, i2, i3 = B[t]; k0, k1, k2, k3 = K[t]
            D = w[i0]*k0*k0 + w[i1]*k1*k1 + w[i2]*k2*k2 + w[i3]*k3*k3 + 1/(kb[t]*dt*dt)
            for a in range(3):
                L = -(k0*X[i0, a] + k1*X[i1, a] + k2*X[i2, a] + k3*X[i3, a]) / D
                X[i0, a] += L*w[i0]*k0; X[i1, a] += L*w[i1]*k1; X[i2, a] += L*w[i2]*k2; X[i3, a] += L*w[i3]*k3
        for t in range(len(pr)):
            i = pr[t, 0]; j = pr[t, 1]
            e0 = X[i, 0]-X[j, 0]; e1 = X[i, 1]-X[j, 1]; e2 = X[i, 2]-X[j, 2]; l = np.sqrt(e0*e0+e1*e1+e2*e2) + 1e-9
            if l < selfr and w[i] + w[j] > 0:
                s = .5 * (selfr - l) / l / (w[i] + w[j])
                X[i, 0] += s*w[i]*e0; X[i, 1] += s*w[i]*e1; X[i, 2] += s*w[i]*e2
                X[j, 0] -= s*w[j]*e0; X[j, 1] -= s*w[j]*e1; X[j, 2] -= s*w[j]*e2
        for t in range(len(pin)):
            i = pin[t]
            for a in range(3): X[i, a] += (pinx[t, a] - X[i, a]) * pink[t, a]
        for i in range(n):
            if w[i] == 0: continue
            d, gx, gy, gz = tri_lin(g, lo, h, X[i, 0], X[i, 1], X[i, 2]); m = thick[i] + off
            if d < m:
                l = np.sqrt(gx*gx + gy*gy + gz*gz)
                if l > .2:
                    gx /= l; gy /= l; gz /= l; s = min(m - d, .004); X[i, 0] += s*gx; X[i, 1] += s*gy; X[i, 2] += s*gz
                    dx = X[i, 0]-P[i, 0]; dy = X[i, 1]-P[i, 1]; dz = X[i, 2]-P[i, 2]; q = dx*gx + dy*gy + dz*gz
                    dx -= q*gx; dy -= q*gy; dz -= q*gz; l = np.sqrt(dx*dx + dy*dy + dz*dz) + 1e-12; f = min(1., mu * s / l)
                    X[i, 0] -= f*dx; X[i, 1] -= f*dy; X[i, 2] -= f*dz
            if X[i, 1] < floor + thick[i]:
                X[i, 1] = floor + thick[i]; X[i, 0] -= .5*(X[i, 0]-P[i, 0]); X[i, 2] -= .5*(X[i, 2]-P[i, 2])
        for i in range(n):
            for a in range(3): V[i, a] = (X[i, a] - P[i, a]) / dt
    return X

SUB = 1800   # steps per second; fewer leaves the cloth rubbery and folds disappear
class Fabric:
    """density kg/m2, stretch/compress/shear N/m, bend N m, thick m, friction"""
    def __init__(s, density, stretch, comp, shear, bend, thick, mu=.35):
        s.density, s.stretch, s.comp, s.shear, s.bend, s.thick, s.mu = density, stretch, comp, shear, bend, thick, mu

class Cloth:
    """X (n,3) start, T triangles, U (t,3,2) rest 2D corners per triangle, part (t,) index into fabrics."""
    def __init__(s, X, T, U, part, fabs, bendmul=None):
        s.X = np.array(X, 'f8'); s.T = np.array(T, 'i8'); s.V = np.zeros_like(s.X); s.fabs = fabs; s.part = np.asarray(part); s.bendmul = bendmul
        n = len(X); T = s.T
        e = np.sort(T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1); from scipy.sparse import csr_matrix
        G = csr_matrix((np.ones(len(e)*2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)); G = (G + G @ G).tocsr(); G.sort_indices()
        s.ptr, s.ring = G.indptr.astype('i8'), G.indices.astype('i8')
        E = {}
        for t in range(len(T)):
            for a in range(3):
                i, j = T[t, a], T[t, (a+1) % 3]; E.setdefault((min(i, j), max(i, j)), []).append((t, a))
        s.hinge = [(k, v) for k, v in E.items() if len(v) == 2]
        s.rest(U)
        s.pin = np.zeros(0, 'i8'); s.pinx = np.zeros((0, 3)); s.pink = np.zeros((0, 3))
        s.selfr = .007
    def rest(s, U):
        T = s.T; U = np.asarray(U, 'f8'); s.U = U
        a, b = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; det = a[:, 0]*b[:, 1] - a[:, 1]*b[:, 0]
        assert (det > 0).all(), f'{(det <= 0).sum()} flipped pattern triangles'
        s.A = det / 2; s.Dm = np.c_[b[:, 1], -b[:, 0], -a[:, 1], a[:, 0]] / det[:, None]
        # Dm rows as [a b; c d] with F = [e1 e2] Dm
        fa = s.fabs; g = lambda k: np.array([getattr(f, k) for f in fa])[s.part]
        m = np.zeros(len(s.X)); np.add.at(m, T.ravel(), np.repeat(s.A * g('density') / 3, 3)); s.w = 1 / np.maximum(m, 1e-7)
        s.ks = np.c_[g('stretch'), g('comp'), g('shear')]
        th = np.zeros(len(s.X)); np.maximum.at(th, T.ravel(), np.repeat(g('thick'), 3)); s.thick = th
        s.mu = float(np.mean(g('mu')))
        B, K, kb = [], [], []; bend = g('bend')
        for (i, j), ((t0, a0), (t1, a1)) in s.hinge:
            def cots(t, a):
                p, q, r = U[t, a], U[t, (a+1) % 3], U[t, (a+2) % 3]
                c = lambda o, x, y: np.dot(x-o, y-o) / max(1e-12, abs(np.cross(x-o, y-o)))
                return T[t, a], c(p, q, r), c(q, p, r), T[t, (a+2) % 3]   # cot at start vertex, cot at end vertex
            v0, c0s, c0e, o0 = cots(t0, a0); v1, c1s, c1e, o1 = cots(t1, a1)
            ci0, cj0 = (c0s, c0e) if v0 == i else (c0e, c0s); ci1, cj1 = (c1s, c1e) if v1 == i else (c1e, c1s)
            B.append((i, j, o0, o1)); K.append((cj0 + cj1, ci0 + ci1, -(ci0 + cj0), -(ci1 + cj1)))
            mul = 1 if s.bendmul is None else min(s.bendmul[i], s.bendmul[j])
            kb.append(3 / (s.A[t0] + s.A[t1]) * max(bend[t0], bend[t1]) * mul)
        s.B, s.K, s.kb = np.array(B, 'i8'), np.array(K, 'f8'), np.array(kb, 'f8')
        return s
    def step(s, sdf, secs, off=(0., 0.), grav=9.81, damp=1.5, sub=None, floor=-.5, vmax=2.5, mu=None, selfc=True):
        sub = sub or SUB; rng = np.random.default_rng(0); o = rng.permutation(len(s.T)); b = rng.permutation(len(s.B))
        run(s.X, s.V, s.w, s.T[o], s.Dm[o], s.A[o], s.ks[o], s.B[b], s.K[b], s.kb[b], sdf.d, SDF.LO, SDF.H, s.thick, off[0], off[1],
            s.mu if mu is None else mu, grav, damp, 1 / sub, int(secs * sub), floor, s.pin, s.pinx, s.pink, s.selfr if selfc else 0., s.ptr, s.ring, vmax)
        assert np.isfinite(s.X).all(), 'cloth blew up'
        return s
