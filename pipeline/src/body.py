"""python body.py -- writes public/assets/body from out/mannequin.npz.

mannequin.glb  skinned mesh with 53 joints, for tools and other pipelines
body.json/.bin.gz  what the app loads: base mesh, skin, morph deltas, measuring tapes

Tapes are material: each point sits on a mesh edge, so it travels with the body as it changes size.
"""
import os, json, gzip, struct, numpy as np
from scipy.spatial import ConvexHull
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DST = os.path.join(R, '..', 'public', 'assets', 'body'); os.makedirs(DST, exist_ok=True)
d = np.load(os.path.join(R, 'out', 'mannequin.npz'))
V = d['verts'].astype('f8'); Q = d['quads']; W = d['weights'].astype('f8'); names = [str(n) for n in d['joint_names']]
J = d['joints'].astype('f8'); par = d['parents']; D = d['morphs'].astype('f8'); DJ = d['joint_morphs'].astype('f8'); mn = [str(m) for m in d['morph_names']]
N = len(V); x, y, z = V.T; step = lambda t, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1))
tri = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); tri = tri[(tri[:, 0] != tri[:, 2]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 1])]
part = lambda *k: W[:, [i for i, n in enumerate(names) if any(s in n for s in k)]].sum(1)

# Face as one calm plane, wider jaw, round chin. Only skin above the collar moves, so clothes made on mannequin.npz still fit.
hc = np.array([0, 1.615, .05]); u_ = V - hc; r_ = np.linalg.norm(u_, axis=1); u_ /= r_[:, None]
az, el = np.arctan2(u_[:, 0], u_[:, 2]), np.arcsin(np.clip(u_[:, 1], -1, 1))
# An egg, 2.6 power, narrower towards the jaw; the crown, the sides and the neck stay.
egg = ((np.abs(u_[:, 0]) / (.076 * (1 - .09 * step(-u_[:, 1], 0, .6)))) ** 2.6 + (np.abs(u_[:, 1]) / .126) ** 2.6 + (np.abs(u_[:, 2]) / .105) ** 2.6) ** (-1 / 2.6)
calm = (1 - step(np.abs(az), 1.0, 1.7)) * step(el, -1.2, -.95) * (1 - step(el, .2, .7)) * (part('head') + part('neck')) * (y > 1.47)
V = V + u_ * (calm * (egg - r_))[:, None]
x, y, z = V.T

# ---- morphs that MakeHuman does not have ----
def add(name, dv, dj): mn.append(name); globals().update(D=np.concatenate([D, dv[None]]), DJ=np.concatenate([DJ, dj[None]]))
dv, dj = np.zeros_like(V), np.zeros_like(J)
for s, side in ((1, 'l'), (-1, 'r')):                          # foot +10%, about the ankle, sole on the floor
    a = J[names.index('foot_' + side)] * [1, 0, 1]; k = (W[:, names.index('foot_' + side)] + W[:, names.index('ball_' + side)]) * (1 - step(y, .05, .12))
    dv += k[:, None] * (V - a) * [.08, .06, .1]; b = names.index('ball_' + side); dj[b] = (J[b] - a) * [.08, .06, .1]
add('foot', dv, dj)
# crotch 1 cm lower, thighs closing in below it
k = np.exp(-(x / .055) ** 2) * np.exp(-((y - .815) / .045) ** 2) * (1 - step(np.abs(z - .01), .06, .12))
add('rise', np.c_[0 * x, -.01 * k, 0 * x], np.zeros_like(J))

# volume: a coat of about 2 cm at the waist, less elsewhere; arms and legs move apart to make room
def soft(a, n):
    import scipy.sparse as sp
    A_ = sp.coo_matrix((np.ones(len(tri) * 6), (np.r_[tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]], np.r_[tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])), (N, N)).tocsr(); A_.data[:] = 1
    P_ = sp.diags(1 / np.asarray(A_.sum(1)).ravel()) @ A_
    for _ in range(n): a = .5 * a + .5 * (P_ @ a)
    return a
f = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]]); vn = np.zeros_like(V)
for i in range(3): np.add.at(vn, tri[:, i], f)
vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
trunk, armw, legw = part('spine', 'pelvis', 'clavicle'), part('upperarm', 'lowerarm'), part('thigh', 'calf')
fr = step(vn[:, 2], -.6, .9)                                   # 0 back, 1 front
a_tr = np.interp(y, [.78, .86, .96, 1.08, 1.18, 1.30, 1.38, 1.44, 1.50], [.011, .0135, .0155, .0165, .0155, .0120, .0070, .0030, .0020]) * (.80 + .45 * fr * np.exp(-((y - 1.05) / .16) ** 2))
a_lg = np.interp(y, [.05, .12, .36, .48, .60, .80], [.0005, .0020, .0050, .0035, .0065, .0110]) * np.where(vn[:, 0] * np.sign(x) < 0, 1 - .45 * step(-vn[:, 0] * np.sign(x), 0, .8), 1)
a_ar = np.interp(y, [.88, .95, 1.10, 1.22, 1.36], [.0008, .0022, .0032, .0068, .0055])
a_nk = part('neck') * np.interp(y, [1.44, 1.48, 1.53], [.003, .0030, .0010])
amp = trunk * a_tr + armw * a_ar + legw * a_lg + a_nk
nh = soft(vn, 40); nh[:, 1] *= .25; nh /= np.maximum(np.linalg.norm(nh, axis=1, keepdims=True), 1e-9)
dv = soft(amp[:, None] * nh, 24)
for c0, c1, r0, r1 in ((.095, 1.255, .035, .07), (-.095, 1.255, .035, .07), (0, 1.045, .035, .07)):   # dense spots would pucker: carry the surroundings over
    a_, b_ = (x - c0) / .06, (y - c1) / .06; rr = np.hypot(a_, b_) * .06; front = (z > .03) & (trunk > .6)
    B = np.stack([a_ ** i * b_ ** j for i in range(4) for j in range(4 - i)], 1); ring = front & (rr > r0 * .9) & (rr < r1 * 1.2)
    C = np.linalg.lstsq(B[ring], dv[ring], rcond=None)[0]; k = np.where(front, 1 - step(rr, r0, r1), 0)[:, None]; dv += k * (B @ C - dv)
dj = np.zeros_like(J)
for s, side in ((1, 'l'), (-1, 'r')):
    A_ = W[:, [i for i, n in enumerate(names) if n.endswith('_' + side) and any(k in n for k in ('arm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1)
    L_ = W[:, [i for i, n in enumerate(names) if n.endswith('_' + side) and any(k in n for k in ('thigh', 'calf', 'foot', 'ball'))]].sum(1)
    dv[:, 0] += s * (.0105 * A_ + .0035 * L_)
    for i, n in enumerate(names):
        if n.endswith('_' + side) and 'clavicle' not in n: dj[i, 0] = s * (.0035 if any(k in n for k in ('thigh', 'calf', 'foot', 'ball')) else .0105)
add('volume', dv, dj)

# ---- tapes ----
e = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0)
arm = part('arm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'); notarm = arm < .5; left = (x > 0) & notarm
def tape(h, sel):
    a, b = V[e[:, 0]], V[e[:, 1]]; k = ((a[:, 1] - h) * (b[:, 1] - h) < 0) & sel[e].all(1); ed = e[k]; t = (h - a[k, 1]) / (b[k, 1] - a[k, 1])
    return [[int(i), int(j), round(float(s), 4)] for (i, j), s in zip(ed, t)]
def girth(tp, X):
    tp = np.array(tp); i, j = tp[:, 0].astype(int), tp[:, 1].astype(int); p = X[i] + (X[j] - X[i]) * tp[:, 2:]; return ConvexHull(p[:, [0, 2]]).area
tapes = {'chest': tape(1.302, notarm), 'waist': tape(1.082, notarm), 'hip': tape(.812, notarm), 'thigh': tape(.762, left), 'calf': tape(.392, left), 'neck': tape(1.4895, notarm)}
for k, t in tapes.items(): print(k, len(t), round(girth(t, V) * 100, 1), 'volume', round(girth(t, V + D[-1]) * 100, 1), 'feminine', round(girth(t, V + D[0]) * 100, 1), 'heavy', round(girth(t, V + D[1]) * 100, 1))
near = lambda p, m: int(np.flatnonzero(m)[np.argmin(np.linalg.norm(V[m] - p, axis=1))])
sh = np.flatnonzero((y > 1.355) & (y < 1.375) & (x > 0)); shl = int(sh[np.argmax(x[sh])]); shr = near(V[shl] * [-1, 1, 1], x < 0)
cr = np.flatnonzero((np.abs(x) < .004) & (y > .75) & (y < .9)); crotch = int(cr[np.argmin(y[cr])])
cap = np.flatnonzero((np.abs(x - .195) < .01) & (z > 0) & (z < .04) & (y > 1.35)); acr = int(cap[np.argmax(y[cap])])
sole = np.flatnonzero(y < .006); crown = np.flatnonzero(y > y.max() - .004)
points = dict(shoulder=[shl, shr], acromion=acr, crotch=crotch, crown=[int(i) for i in crown], sole=[int(i) for i in sole[::max(1, len(sole) // 40)]])
ji = names.index; el, wr = J[ji('lowerarm_l')], J[ji('hand_l')]
print('shoulder', (V[shl] - V[shr])[0], 'crotch', V[crotch], 'arm', np.linalg.norm(V[acr] - el) + np.linalg.norm(el - wr), 'leg', J[ji('thigh_l'), 1], 'torso', J[ji('neck_01'), 1] - J[ji('thigh_l'), 1], 'height', np.ptp(y))

# ---- volume up to second order: V(w) = v0 + g.w + w.H.w / 2 ----
v0 = np.einsum('ti,ti->', V[tri[:, 0]], np.cross(V[tri[:, 1]], V[tri[:, 2]])) / 6
def dvol(P):                                                     # gradient of volume by vertex
    g = np.zeros_like(V)
    for i in range(3): np.add.at(g, tri[:, i], np.cross(P[tri[:, (i + 1) % 3]], P[tri[:, (i + 2) % 3]]) / 6)
    return g
g0 = dvol(V); g = np.einsum('mij,ij->m', D, g0)
H = np.stack([np.einsum('mij,ij->m', D, (dvol(V + m) - dvol(V - m)) / 2) for m in D])
np.savez(os.path.join(R, 'out', 'body_check.npz'), verts=V, quads=Q, morph_names=np.array(mn), morphs=D)
print('litres', v0 * 1e3, 'volume', g[-1] * 1e3, 'heavy', (v0 + g[1] + H[1, 1] / 2) * 1e3)

# ---- normals and skin ----
f = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]]); nn = np.zeros_like(V)
for i in range(3): np.add.at(nn, tri[:, i], f)
nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True); q8 = np.round(tw * 255).astype(int); q8[:, 0] += 255 - q8.sum(1); q8 = q8.astype('u1'); top = np.where(q8 > 0, top, 0).astype('u1')

# ---- body.bin.gz: 0.05 mm steps, high and low bytes apart, so it packs well ----
STEP = 5e-5; planes = lambda a: np.concatenate([(a.reshape(-1).view('u2') & 255).astype('u1'), (a.reshape(-1).view('u2') >> 8).astype('u1')]).tobytes()
m16 = np.round(D / STEP); assert np.abs(m16).max() < 32767; m16 = np.ascontiguousarray(m16.astype('i2').transpose(0, 2, 1))
blocks = [('position', V.astype('f4').tobytes()), ('index', tri.astype('u2').tobytes()), ('skinIndex', top.tobytes()), ('skinWeight', q8.tobytes()), ('morphs', planes(m16))]
idx, raw = {}, b''
for k, b in blocks: idx[k] = [len(raw), len(b)]; raw += b; raw += b'\0' * (-len(raw) % 4)
open(os.path.join(DST, 'body.bin.gz'), 'wb').write(gzip.compress(raw, 9, mtime=0))
r5 = lambda a: np.round(a, 6).tolist()
json.dump(dict(version=1, vertexCount=N, triangleCount=len(tri), blocks=idx, morphStep=STEP, morphNames=mn, jointNames=names, parents=[int(p) for p in par],
    joints=r5(J), jointMorphs=r5(DJ), tapes=tapes, points=points, volume=dict(v0=float(v0), g=np.round(g, 9).tolist(), h=np.round(H, 9).tolist())),
    open(os.path.join(DST, 'body.json'), 'w'), separators=(',', ':'))

# ---- mannequin.glb ----
views, acc, buf = [], [], b''
def put(a, ct, ty, target=None, mm=False, norm=False):
    global buf
    b = a.tobytes(); v = dict(buffer=0, byteOffset=len(buf), byteLength=len(b)); buf += b + b'\0' * (-len(b) % 4)
    if target: v['target'] = target
    views.append(v); c = dict(bufferView=len(views) - 1, componentType=ct, count=len(a) if a.ndim > 1 else a.size, type=ty)
    if mm: c.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    if norm: c['normalized'] = True
    acc.append(c); return len(acc) - 1
ibm = np.tile(np.eye(4, dtype='f4'), (len(J), 1, 1)); ibm[:, 3, :3] = -J
at = dict(POSITION=put(V.astype('f4'), 5126, 'VEC3', 34962, True), NORMAL=put(nn.astype('f4'), 5126, 'VEC3', 34962), JOINTS_0=put(top, 5121, 'VEC4', 34962), WEIGHTS_0=put(q8, 5121, 'VEC4', 34962, norm=True))
ix = put(tri.astype('u2').reshape(-1), 5123, 'SCALAR', 34963); ib = put(ibm.reshape(-1, 16), 5126, 'MAT4')
nodes = [dict(name=n, translation=r5(J[i] - (J[par[i]] if par[i] >= 0 else 0))) for i, n in enumerate(names)]
for i, n in enumerate(nodes):
    c = [int(k) for k in np.flatnonzero(par == i)]
    if c: n['children'] = c
nodes.append(dict(name='Mannequin', mesh=0, skin=0))
js = dict(asset=dict(version='2.0', generator='FORME body.py'), scene=0, scenes=[dict(nodes=[0, len(names)])], nodes=nodes, skins=[dict(joints=list(range(len(names))), inverseBindMatrices=ib, skeleton=0)],
    meshes=[dict(name='Mannequin', primitives=[dict(attributes=at, indices=ix, material=0)])], materials=[dict(name='porcelain', pbrMetallicRoughness=dict(baseColorFactor=[.8, .79, .77, 1], metallicFactor=0, roughnessFactor=.5))],
    accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])
jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
with open(os.path.join(DST, 'mannequin.glb'), 'wb') as o:
    o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(jb) + len(buf)) + struct.pack('<I4s', len(jb), b'JSON') + jb + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
for n in os.listdir(DST): print(n, os.path.getsize(os.path.join(DST, n)) // 1024, 'KB')
