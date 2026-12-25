"""Quick CPU look at meshes with embree: no Blender, no GPU lock. shot(path, [(V, T, rgb)], views)"""
import garments_core as C, numpy as np, trimesh
from PIL import Image
from trimesh.ray.ray_pyembree import RayMeshIntersector
def shot(path, parts, views=(0, 45, 90, 180), y=(-.06, 1.75), h=900, xw=.95, cx=0.):
    V, T, col, NN, k = [], [], [], [], 0
    for v, t, c in parts:
        m = trimesh.Trimesh(v, t, process=False); V.append(v); T.append(t + k); NN.append(np.array(m.vertex_normals)); k += len(v)
        col.append(np.tile(c, (len(t), 1)) if np.ndim(c) == 1 else c)
    V, T, col, NN = map(np.concatenate, (V, T, col, NN)); ray = RayMeshIntersector(trimesh.Trimesh(V, T, process=False))
    s = (y[1]-y[0]) / h; w = int(xw / s); ims = []; rng = np.random.default_rng(0)
    for a in views:
        a = np.radians(a); r = np.array([np.cos(a), 0, -np.sin(a)]); f = np.array([np.sin(a), 0, np.cos(a)])
        px, py = np.meshgrid((np.arange(w)-w/2)*s + cx, y[1]-np.arange(h)*s); O = px.reshape(-1, 1)*r + py.reshape(-1, 1)*[0, 1, 0] + 3*f
        loc, ri, ti = ray.intersects_location(O, np.tile(-f, (len(O), 1)), multiple_hits=False); img = np.full((len(O), 3), .93)
        b = trimesh.triangles.points_to_barycentric(V[T[ti]], loc, method='cross'); N = np.nan_to_num((NN[T[ti]]*b[..., None]).sum(1)); N /= np.linalg.norm(N, axis=1, keepdims=True)+1e-9
        N[(N @ f) < 0] *= -1; L = -.55*r + .75*np.array([0, 1, 0]) + .6*f; L /= np.linalg.norm(L)
        P = loc + N*.002; sh = np.zeros(len(P)); 
        for q in range(6): sh += ~ray.intersects_any(P, np.tile(L, (len(P), 1)) + rng.normal(0, .18, P.shape))
        ao = np.zeros(len(P))
        for q in range(8): d = N + rng.normal(0, .6, P.shape); ao += ~ray.intersects_any(P, d)
        lum = .75*np.clip(N @ L, 0, 1)*sh/6 + .45*ao/8*(.7 + .3*N[:, 1]) + .06; img[ri] = np.clip(col[ti]*lum[:, None]*1.1, 0, 1)**.8
        ims.append(img.reshape(h, w, 3))
    Image.fromarray((np.concatenate(ims, 1)*255).astype('u1')).save(path)
