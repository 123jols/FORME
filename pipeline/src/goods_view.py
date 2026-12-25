"""Fast CPU pictures with embree for modelling (no Blender, no GPU lock). Same views as goods_render."""
import numpy as np, trimesh
from PIL import Image
from trimesh.ray.ray_pyembree import RayMeshIntersector
import garments_finish as F, goods_core as G
from goods_render_rules import look
def view(parts, out, views, hx='#f0eee8', fabric='leather', size=(760, 540), cols=2, shadow=3, ao=5):
    V, T, C, N, S, k = [], [], [], [], [], 0; A = []
    for p in parts:
        f, h, r, me, op, coat = look(p, hx, fabric)
        if op < .7: continue
        V.append(p.X); T.append(p.T + k); N.append(F.vnormals(p.X, p.T, p.weld)); C.append(np.c_[np.asarray(h) * p.col * getattr(p, 'occ', np.ones(len(p.X)))[:, None], p.uv[:, 0] if p.slot == 'stitch' else np.full(len(p.X), -1.)]); S.append(np.tile([r, me], (len(p.X), 1))); k += len(p.X)
    V, T, N, C, S = map(np.concatenate, (V, T, N, C, S)); ray = RayMeshIntersector(trimesh.Trimesh(V, T, process=False)); ims = []; w, h = size; rng = np.random.default_rng(0)
    for v in views:
        az, el = np.radians(v.get('az', 0)), np.radians(v.get('el', 10)); d = np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)]); r = np.array([np.cos(az), 0, -np.sin(az)]); u = np.cross(d, r); q = np.radians(v.get('roll', 0)); r, u = r * np.cos(q) + u * np.sin(q), u * np.cos(q) - r * np.sin(q); at = np.array(v['at'], 'f8'); W = v['w']; D = W * 85 / 36; eye = at + d * D
        x, y = np.meshgrid((np.arange(w) - w / 2 + .5) * W / w, (h / 2 - np.arange(h) - .5) * W / w); R = G.norm(at + x.reshape(-1, 1) * r + y.reshape(-1, 1) * u - eye); O = np.tile(eye, (len(R), 1)); img = np.full((w * h, 3), .74)
        todo = np.arange(len(R)); o = O.copy()
        for _ in range(3):      # step through the gaps of the stitch mask
            loc, ri, ti = ray.intersects_location(o[todo], R[todo], multiple_hits=False); b = np.nan_to_num(trimesh.triangles.points_to_barycentric(V[T[ti]], loc, method='cross')); q = lambda a: (a[T[ti]] * b[..., None]).sum(1); c = q(C); pix = todo[ri]; gap = (c[:, 3] >= 0) & (c[:, 3] % .0036 > .0026)
            n = G.norm(q(N)); sr = q(S); vd = -R[pix]; n[(n * vd).sum(1) < 0] *= -1; P = loc + n * .0004; up = 1 if v.get('el', 10) > -20 else -1; col = np.zeros((len(P), 3)); alb = np.clip(c[:, :3], 0, 1.2); me = sr[:, 1:]; f0 = .04 * (1 - me) + alb * me; ex = 5 + 300 * (1 - sr[:, :1]) ** 3
            for L, e, sp in ((-.7 * r + 1.1 * u * up + .6 * d, .62, .30), (1.1 * r + .5 * u * up + .3 * d, .28, .22)):
                L = G.norm(L); s = np.mean([~ray.intersects_any(P, G.norm(L + rng.normal(0, sp, P.shape))) for _ in range(shadow)], 0)[:, None]; H = G.norm(L + vd); nl = np.clip(n @ L, 0, 1)[:, None]; col += e * s * nl * (alb * (1 - me) + f0 * (ex + 2) / 6 * np.clip((n * H).sum(1), 0, 1)[:, None] ** ex)
            a = np.mean([~ray.intersects_any(P, G.norm(n + .97 * G.norm(rng.normal(size=P.shape)))) for _ in range(ao)], 0)[:, None]; env = .5 + .5 * (2 * (n * vd).sum(1, keepdims=True) * n - vd)[:, 1:2]; col += a * (.42 * alb * (1 - me) + f0 * (.25 + .75 * env))
            img[pix[~gap]] = col[~gap]; todo = pix[gap]; o[todo] = loc[gap] + R[todo] * .0002
            if not len(todo): break
        ims.append((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype('u1').reshape(h, w, 3))
    rows = -(-len(ims) // cols); M = Image.new('RGB', (w * cols, h * rows), (222, 222, 222))
    for i, im in enumerate(ims): M.paste(Image.fromarray(im), (w * (i % cols), h * (i // cols)))
    M.save(out)
