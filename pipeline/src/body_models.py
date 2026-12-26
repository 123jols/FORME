"""python body_models.py -- the female body and the finer measures, as further morphs on the mannequin's own mesh.

Reads out/body_check.npz (what body.py shipped) and MakeHuman's female targets. Writes public/assets/body/models.json and models.bin.gz.
body.json and body.bin.gz are never touched, so the male mannequin stays as it is, vertex for vertex.
"""
import os, json, gzip, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla
from scipy.spatial import ConvexHull
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(HERE, '..'); DST = os.path.join(R, '..', 'public', 'assets', 'body')
# Loading and posing exactly as canonical.py does, without writing its file again.
ns = {'__file__': os.path.join(HERE, 'canonical.py')}; exec(open(ns['__file__']).read().split('\nNB = ')[0], ns)
V0, tgt, pose, BASE, names, S, MF = ns['V0'], ns['tgt'], ns['pose'], ns['BASE'], ns['names'], ns['S'], ns['macro']
c = np.load(os.path.join(R, 'out', 'body_check.npz')); B = c['verts'].astype('f8'); OLD = [str(n) for n in c['morph_names']]; D0 = c['morphs'].astype('f8'); N = len(B)
js = json.load(open(os.path.join(DST, 'body.json'))); J0 = np.array(js['joints']); DJ0 = np.array(js['jointMorphs']); Q = c['quads']
W = ns['w'][:N]; tri = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); tri = tri[(tri[:, 0] != tri[:, 2]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 1])]
part = lambda *k: np.clip(W[:, [i for i, n in enumerate(names) if any(s in n for s in k)]].sum(1), 0, 1)
step = lambda t, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1))
Vb, Jb, _ = pose(V0 + BASE); floor = Vb[:N, 1].min()
def shape(d):
    X, P, _ = pose(V0 + d); return (X[:N] - [0, floor, 0]) * S, (P - [0, floor, 0]) * S
C, JC = shape(BASE)

# ---- smoothing, as in body_shape.py ----
e = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]); e = e[e[:, 0] != e[:, 1]]
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (N, N)).tocsr(); A.data[:] = 1
P_ = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A; L = sp.identity(N) - P_
def smoother(lam):
    s = sla.splu((sp.identity(N) + L.T @ sp.diags(lam) @ L).tocsc()); return lambda X: np.stack([s.solve(X[:, i]) for i in range(3)], 1)
def soft(x, n=6):
    for _ in range(n): x = .5 * x + .5 * (P_ @ x)
    return x
x, y, z = B.T; ax = np.abs(x); torso = part('spine', 'pelvis', 'clavicle'); hand = part('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'); fingers = part('index', 'middle', 'ring', 'pinky', 'thumb')
fem = MF('female'); Fraw, JF = shape(fem)
# the fullest point of the bust on the raw target, wearer's left
fr = np.flatnonzero((torso > .6) & (B[:, 1] > 1.12) & (B[:, 1] < 1.36) & (x > .04)); apex = fr[np.argmax(Fraw[fr, 2])]; ap = Fraw[apex]
print('apex', ap.round(3), 'base', B[apex].round(3))
bust = np.exp(-(((np.abs(Fraw[:, 0]) - ap[0]) / .045) ** 2 + ((Fraw[:, 1] - ap[1]) / .045) ** 2)) * (Fraw[:, 2] > .02)
navel = np.exp(-((ax / .05) ** 2 + ((y - 1.03) / .06) ** 2)) * (z > .02); seat = np.exp(-((ax / .12) ** 2 + ((y - .88) / .11) ** 2))
lam = 6 + 40 * torso + 900 * bust + 900 * navel + 300 * seat; lam = np.where(hand > .5, 1.2 + 2.5 * fingers, lam); lam = np.exp(soft(np.log(lam), 8))
sm, low = smoother(lam), smoother(np.full(N, 400.) * (hand < .5) + .5)
def calm(X): b = sm(X); return b + low(X - b)
# The bust is one plain form, as under a fitted layer: a low-order sheet carried over from the skin around its middle. The same linear rule serves every morph.
area = np.zeros(N); fa = np.linalg.norm(np.cross(Fraw[tri[:, 1]] - Fraw[tri[:, 0]], Fraw[tri[:, 2]] - Fraw[tri[:, 0]]), axis=1)
for i in range(3): np.add.at(area, tri[:, i], fa)
SHEETS = []
for s in (1, -1):
    a_, b_ = (s * Fraw[:, 0] - ap[0] + .008) / .06, (Fraw[:, 1] - ap[1] - .004) / .06; rr = np.hypot(a_, b_) * .06; fr_ = (Fraw[:, 2] > .02) & (torso > .6)
    ring = fr_ & (rr > .06) & (rr < .11); Pm = np.stack([a_ ** i * b_ ** j for i in range(3) for j in range(3 - i)], 1); w_ = area[ring][:, None]
    G = np.linalg.solve((Pm[ring] * w_).T @ Pm[ring] + 2e-4 * w_.sum() * np.eye(Pm.shape[1]), (Pm[ring] * w_).T); SHEETS.append((ring, Pm @ G, (fr_ * (1 - step(rr, .055, .10)))[:, None]))
mild = smoother(np.exp(soft(np.log(1 + 400 * np.clip(SHEETS[0][2][:, 0] + SHEETS[1][2][:, 0], 0, 1)), 14)))
def form(X):
    X = X.copy()
    for ring, G, k in SHEETS: X += k * (G @ X[ring] - X)
    return mild(X)

trunkw = 1 - soft((part('upperarm', 'lowerarm', 'hand') > .5).astype(float), 3)
# Head, neck and feet of the shipped body follow its own rules; everything between them is the female target.
own = step(y, .10, .22) * (1 - step(y + .64 * (z - .03), 1.44, 1.53)); own = soft(np.where(hand > .3, 1, own), 4)[:, None]
fi = OLD.index('feminine'); oldF = B + .8 * D0[fi]; oldJ = J0 + .8 * DJ0[fi]
dC = B - calm(C)                                                 # what the mannequin's own finish did to the base
F = form(calm(Fraw))
# One broad curve across the chest, fuller below than above and joined over the middle. Its size is the bust measure; it has no other feature.
bx, by = np.abs(F[:, 0]), F[:, 1] - ap[1] - .004
mound = (np.exp(-((bx - .068) / .060) ** 2) + np.exp(-((bx + .068) / .060) ** 2)) * np.exp(-np.where(by > 0, by / .090, by / .074) ** 2) * step(F[:, 2], -.03, .11) * trunkw
mound = soft(mound, 10); BUST = np.c_[.10 * mound * np.sign(x) * np.minimum(1, bx / .05), -.10 * mound, mound]
F = F + .015 * BUST
X = oldF + own * (F - oldF); dj = JF - oldJ; jo = np.array([1. if .12 < J0[i, 1] < 1.44 or 'hand' in n or '_0' in n and 'neck' not in n else 0. for i, n in enumerate(names)]); dj *= jo[:, None]
# The mesh is very dense at two spots of the chest, and anything worked out along the mesh puckers there. So the chest is evened out in space instead:
# each point takes the mean of the skin within a few centimetres, by area. No feature smaller than that survives.
front = (part('upperarm', 'lowerarm') < .5) & (hand < .1) & (z > -.02) & (y > 1.05) & (y < 1.45); fv = np.flatnonzero(front)
g2 = ((B[fv][:, None] - B[fv][None]) ** 2).sum(2); K = np.exp(-g2 / (2 * .032 ** 2)) * area[fv][None]; K /= K.sum(1, keepdims=True); K2 = 1.5 * K - .5 * K @ K     # the second pass gives most of the broad form back
keep = np.zeros(N); keep[fv] = (step(z, .0, .05) * step(y, 1.09, 1.15) * (1 - step(y, 1.36, 1.42)))[fv]
def plain(d):
    d = d.copy(); d[fv] += keep[fv, None] * (K2 @ d[fv] - d[fv]); return d
# A longer neck and a slightly smaller head, which her target has and the shared egg head had lost.
up = step(y, 1.43, 1.50); hs_ = part('head') * step(y, 1.47, 1.52); neckd = np.c_[0 * x, .014 * up, 0 * x] - .05 * hs_[:, None] * (oldF - [0, oldF[near_chin := int(np.argmin(np.abs(y - 1.50) + np.abs(x) + np.abs(z - .05))), 1], .04])
X = X + neckd
for i, n in enumerate(names):
    if J0[i, 1] > 1.43 and ('neck' in n or 'head' in n): dj[i, 1] += .014 * float(step(np.array(J0[i, 1]), 1.43, 1.50))
out, outj, mn = [], [], []
def add(name, d, j): mn.append(name); out.append(plain(d)); outj.append(j)
def slimmer(a, b, at, s_, k, w):
    d = np.zeros_like(B)
    for side in 'lr':
        p, q = J0[names.index(f'{a}_{side}')], J0[names.index(f'{b}_{side}')]; ln = np.linalg.norm(q - p); u = (q - p) / ln; r = B - p; t = r @ u; d -= (k * np.exp(-((t - at * ln) / s_) ** 2) * w * ((x > 0) == (side == 'l')))[:, None] * (r - t[:, None] * u)
    return soft(d, 3)
X = X + slimmer('upperarm', 'lowerarm', .5, .12, .09, part('upperarm', 'lowerarm')) + slimmer('lowerarm', 'hand', .3, .10, .06, part('lowerarm'))
X = plain(X)
# Clothes copy the skin's movement, also up and down. MakeHuman's female lets the skin bunch above the knee and at the waist, which creases cloth.
# So the points are shared out evenly along legs and trunk by sliding them over the finished skin: the form stays, only the spacing changes.
def normals(P):
    m = np.zeros_like(P); f = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    for i in range(3): np.add.at(m, tri[:, i], f)
    return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12)
def even(X):
    from scipy.spatial import cKDTree
    nX = normals(X); body = part('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb') < .5
    want = np.interp(y, [.07, .88, 1.40], [0, -.098, -.100])
    k = body * trunkw * step(y, .08, .16) * (1 - step(y, 1.20, 1.38)) * np.clip(1 - nX[:, 1] ** 2, 0, 1)
    d = soft(((want - (X - B)[:, 1]) * k)[:, None], 10)[:, 0]
    # the skin as many points with their normals
    m = 5; bc = np.array([(i / m, j / m, 1 - (i + j) / m) for i in range(m + 1) for j in range(m + 1 - i)]); tb = tri[body[tri].all(1)]
    pts = np.einsum('bk,tkc->tbc', bc, X[tb]).reshape(-1, 3); pn = np.einsum('bk,tkc->tbc', bc, nX[tb]).reshape(-1, 3); pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-9)
    mv = np.flatnonzero(np.abs(d) > 1e-5); tree = cKDTree(pts); q = X[mv].copy()
    for _ in range(4):                                             # small steps, so that a point never jumps to the other leg
        q[:, 1] += d[mv] / 4; dist, ix = tree.query(q, 24); ok = np.einsum('vkc,vc->vk', pn[ix], nX[mv]) > .3; best = np.where(ok.any(1), np.argmin(np.where(ok, dist, 9), 1), 0)
        at = ix[np.arange(len(mv)), best]; q -= np.einsum('vc,vc->v', q - pts[at], pn[at])[:, None] * pn[at]
    mvd = q - X[mv]; ln = np.linalg.norm(mvd, axis=1); q = X[mv] + mvd * np.minimum(1, 1.3 * np.abs(d[mv]) / np.maximum(ln, 1e-9))[:, None]     # under the arm the nearest skin can be the wrong one
    Y = X.copy(); Y[mv] = q; far = np.where(np.abs(d[mv]) > 1e-3, tree.query(Y[mv])[0], 0)
    print('even: slid mm', round(np.abs(d).max() * 1e3, 1), 'off the skin mm', round(far.max() * 1e3, 2), 'moved sideways mm', round(np.abs((Y - X)[:, [0, 2]]).max() * 1e3, 1)); return Y
X = even(X)
add('female', X - oldF, dj); out[0] = X - oldF
def linear(name, d, k=1., bustform=True):
    """A female target against the female body, with the same finish."""
    Y, JY = shape(fem + d); m = calm(Y) - calm(Fraw)
    if bustform: m = form(m)
    add(name, m * own * k, (JY - JF) * jo[:, None] * k)
add('cup-incr', .02 * BUST * own, np.zeros_like(J0)); add('cup-decr', -.01 * BUST * own, np.zeros_like(J0))
linear('muscle-f', MF('female', mus='max') - fem); linear('soft-f', MF('female', mus='min') - fem)
linear('heavy-f', MF('female', wt='max') - fem); linear('light-f', MF('female', wt='min') - fem)

# ---- one region each: skin moves away from the bone or the middle of the trunk, nothing else does ----
ji = names.index; arm = part('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'); leg = part('thigh', 'calf', 'foot', 'ball'); trunk = 1 - soft((arm > .5).astype(float), 3)
bell = lambda t, s: np.exp(-(t / s) ** 2)
def ringed(name, h, s, front=1., back=1., low=None):
    """Trunk: 10 percent wider and deeper at height h, reaching s upwards and low downwards."""
    k = bell(y - h, np.where(y > h, s, low or s)) * trunk * torso; zc = np.interp(y, [.8, 1.0, 1.2, 1.4], [.0, .012, .0, -.01]); d = np.zeros_like(B)
    d[:, 0] = .1 * k * x; d[:, 2] = .1 * k * (z - zc) * np.where(z > zc, front, back); add(name, soft(d, 3), np.zeros_like(J0))
def limb(name, a, b, at, s, w):
    """Limb: 10 percent thicker around the bone from a to b, at this share of its length."""
    d = np.zeros_like(B)
    for side in 'lr':
        p, q = J0[ji(f'{a}_{side}')], J0[ji(f'{b}_{side}')]; ln = np.linalg.norm(q - p); u = (q - p) / ln; r = B - p; t = r @ u; sd = (x > 0) == (side == 'l')
        d += (.1 * bell(t - at * ln, s) * w * sd)[:, None] * (r - t[:, None] * u)
    add(name, soft(d, 2), np.zeros_like(J0))
TAPE = dict(underbust=1.205, upperChest=1.345, abdomen=(1.082 + .812) / 2, highHip=.895)
ringed('underbust', TAPE['underbust'], .05, low=.09); ringed('upper-chest', TAPE['upperChest'], .035); ringed('abdomen', TAPE['abdomen'], .055, 1.5, .5); ringed('high-hip', TAPE['highHip'], .04)
armw, legw = part('upperarm', 'lowerarm'), part('thigh', 'calf')
limb('upper-arm', 'upperarm', 'lowerarm', .55, .075, armw); limb('forearm', 'lowerarm', 'hand', .25, .06, armw); limb('wrist', 'lowerarm', 'hand', .97, .035, part('lowerarm', 'hand'))
limb('knee', 'thigh', 'calf', 1.0, .06, legw); limb('ankle', 'calf', 'foot', .88, .05, part('calf', 'foot'))
# Lengths for the female and neutral body. MakeHuman stretches each in one short band; here the same length is spread from joint to joint.
def stretch(name, old, y0, y1, w=None):
    o = D0[OLD.index(old + '-incr')]; dj = DJ0[OLD.index(old + '-incr')]; lo, hi = np.median(o[y < .04, 1]), np.median(o[y > 1.55, 1]); t = np.clip((y - y0) / (y1 - y0), 0, 1)
    t = t + .5 * (t * t * (3 - 2 * t) - t); d = np.zeros_like(B); d[:, 1] = lo + (hi - lo) * t
    d[:, 1] = np.where(y > y1, hi, d[:, 1]); a = arm[:, None]; d = d * (1 - a) + a * np.array([0, hi, 0]); add(name, d, np.c_[0 * dj[:, 0], dj[:, 1], 0 * dj[:, 2]])
stretch('thigh-length', 'upperleg-height', .44, .84); stretch('shin-length', 'lowerleg-height', .09, .50); stretch('lower-trunk', 'waisttohip-dist', .86, 1.20)
# shoulders 5 degrees lower: the collar bone turns about its inner end, the arm goes with it and stays upright
d, dj = np.zeros_like(B), np.zeros_like(J0); t5 = np.radians(5)
for s, side in ((1, 'l'), (-1, 'r')):
    p, q = J0[ji('clavicle_' + side)], J0[ji('upperarm_' + side)]; r = q - p; mv = np.array([r[0] * (np.cos(t5) - 1) + s * r[1] * np.sin(t5), -s * r[0] * np.sin(t5) + r[1] * (np.cos(t5) - 1), 0])
    al = W[:, [i for i, n in enumerate(names) if n.endswith('_' + side) and any(k in n for k in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1)
    cl = W[:, ji('clavicle_' + side)] * np.clip((s * (x - p[0])) / abs(r[0]), 0, 1); d += np.clip(al + cl, 0, 1)[:, None] * mv
    for i, n in enumerate(names):
        if n.endswith('_' + side) and any(k in n for k in ('arm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')): dj[i] = mv
add('slope', soft(d, 4), dj)

M, MJ = np.array(out), np.array(outj); print('morphs', mn, 'largest mm', (np.abs(M).max((1, 2)) * 1e3).round(1))

# ---- tapes: female ones lie on the female body ----
E = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0); notarm = arm < .5; left = x > 0
def tape(X_, h, sel):
    a, b = X_[E[:, 0], 1], X_[E[:, 1], 1]; k = ((a - h) * (b - h) < 0) & sel[E].all(1); ed = E[k]; t = (h - a[k]) / (b[k] - a[k]); return [[int(i), int(j), round(float(s), 4)] for (i, j), s in zip(ed, t)]
def across(p, u, sel):
    """Around a limb, square to its bone."""
    r = (B - p) @ u; a, b = r[E[:, 0]], r[E[:, 1]]; k = (a * b < 0) & sel[E].all(1); ed = E[k]; t = -a[k] / (b[k] - a[k]); return [[int(i), int(j), round(float(s), 4)] for (i, j), s in zip(ed, t)]
def girth(tp, X_, flat=(0, 2)):
    tp = np.array(tp); i, j = tp[:, 0].astype(int), tp[:, 1].astype(int); p = X_[i] + (X_[j] - X_[i]) * tp[:, 2:]
    if flat == 3: q = p - p.mean(0); p = q @ np.linalg.svd(q, full_matrices=False)[2][:2].T; return ConvexHull(p).area * 100
    return ConvexHull(p[:, list(flat)]).area * 100
tapes = {k: tape(B, h, notarm) for k, h in TAPE.items()}; planes = {}
tapes['bust'] = tape(X, X[apex, 1], notarm)
def limbtape(k, a, b, at, w):
    p, q = J0[ji(a + '_l')], J0[ji(b + '_l')]; u = (q - p) / np.linalg.norm(q - p); m = p + (q - p) * at; near_ = np.linalg.norm(B - m, axis=1) < .14; tapes[k] = across(m, u, left & near_ & (w > .5))
    # two directions across the bone, in which the girth is laid flat
    e1 = np.cross(u, [0, 0, 1.]); e1 /= np.linalg.norm(e1); planes[k] = [e1.round(6).tolist(), np.cross(u, e1).round(6).tolist()]
limbtape('upperArm', 'upperarm', 'lowerarm', .55, armw); limbtape('forearm', 'lowerarm', 'hand', .25, armw); limbtape('wrist', 'lowerarm', 'hand', .97, arm)
limbtape('knee', 'thigh', 'calf', 1.0, leg); limbtape('ankle', 'calf', 'foot', .88, leg)
allt = {**js['tapes'], **tapes}
for k, t in allt.items(): print(f'{k:11s} n {len(t):3d} base {girth(t, B, 3 if k in planes else (0, 2)):6.1f} old female {girth(t, oldF, 3 if k in planes else (0, 2)):6.1f} female {girth(t, X, 3 if k in planes else (0, 2)):6.1f}')
for h in np.arange(.76, 1.42, .03): print(round(h, 2), round(girth(tape(B, h, notarm), B), 1), round(girth(tape(X, h, notarm), X), 1), end=' | ')
print()

# ---- volume, second order, for all morphs together ----
D = np.concatenate([D0, M])
def dvol(P):
    g = np.zeros_like(B)
    for i in range(3): np.add.at(g, tri[:, i], np.cross(P[tri[:, (i + 1) % 3]], P[tri[:, (i + 2) % 3]]) / 6)
    return g
g = np.einsum('mij,ij->m', D, dvol(B)); H = np.stack([np.einsum('mij,ij->m', D, (dvol(B + m) - dvol(B - m)) / 2) for m in D])
STEP = js['morphStep']; m16 = np.round(M / STEP); assert np.abs(m16).max() < 32767; m16 = np.ascontiguousarray(m16.astype('i2').transpose(0, 2, 1)).reshape(-1).view('u2')
raw = np.concatenate([(m16 & 255).astype('u1'), (m16 >> 8).astype('u1')]).tobytes()
open(os.path.join(DST, 'models.bin.gz'), 'wb').write(gzip.compress(raw, 9, mtime=0)); r9 = lambda a: np.round(a, 9).tolist()
json.dump(dict(version=1, vertexCount=N, morphNames=mn, jointMorphs=np.round(MJ, 6).tolist(), tapes=tapes, planes=planes, volume=dict(g=r9(g[len(D0):]), h=r9(H[len(D0):]))), open(os.path.join(DST, 'models.json'), 'w'), separators=(',', ':'))
np.savez(os.path.join(R, 'out', 'models_check.npz'), verts=X, quads=Q, morph_names=np.array(OLD + mn), morphs=D); np.savez(os.path.join(R, 'out', 'oldfemale.npz'), verts=oldF, quads=Q, morph_names=np.array(OLD + mn), morphs=D)
for n in ('models.json', 'models.bin.gz'): print(n, os.path.getsize(os.path.join(DST, n)) // 1024, 'KB')
