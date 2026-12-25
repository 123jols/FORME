"""Turns the canonical human into a shop mannequin: egg head, calm torso, simplified hands and feet.

Writes out/mannequin.npz with the same keys and the same vertex order as canonical.npz.
All smoothing is linear and is applied to the morph deltas too, so every body size stays clean.
"""
import os, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla
from itertools import combinations_with_replacement as cwr
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out')
d = dict(np.load(os.path.join(OUT, 'canonical.npz')))
V = d['verts'].astype('f8'); Q = d['quads']; W = d['weights'].astype('f8'); N = len(V)
names = list(d['joint_names']); J = d['joints'].astype('f8'); M = d['morphs'].astype('f8')
col = lambda *k: sum(W[:, i] for i, n in enumerate(names) if any(n.startswith(p) for p in k))
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

tri = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); tri = tri[(tri[:, 0] != tri[:, 2]) & (tri[:, 1] != tri[:, 2])]
e = np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]); e = e[e[:, 0] != e[:, 1]]
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (N, N)).tocsr(); A.data[:] = 1
P = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A; L = sp.identity(N) - P
def smoother(lam):
    """x minimising |x - x0|^2 + lam |L x|^2, lam per vertex."""
    s = sla.splu((sp.identity(N) + L.T @ sp.diags(lam) @ L).tocsc())
    return lambda X: np.stack([s.solve(X[:, i]) for i in range(3)], 1)
def soft(x, n=6):
    for _ in range(n): x = 0.5 * x + 0.5 * (P @ x)
    return x
def normals(X):
    f = np.cross(X[tri[:, 1]] - X[tri[:, 0]], X[tri[:, 2]] - X[tri[:, 0]]); n = np.zeros_like(X)
    for i in range(3): np.add.at(n, tri[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

# ---- 1. calm surfaces: no nipples, navel, muscle lines or creases ----
x, y, z = V.T; ax = np.abs(x)
torso = np.clip(col('spine', 'pelvis', 'clavicle'), 0, 1)
hand = np.clip(col('hand', 'index', 'middle', 'ring', 'pinky'), 0, 1); thumb = np.clip(col('thumb'), 0, 1)
fingers = np.clip(col('index', 'middle', 'ring', 'pinky', 'thumb'), 0, 1)
chest = np.exp(-(((ax - .095) / .05) ** 2 + ((y - 1.235) / .05) ** 2)) * (z > 0.02)
navel = np.exp(-((ax / .05) ** 2 + ((y - 1.03) / .06) ** 2)) * (z > 0.02)
seat = np.exp(-((ax / .12) ** 2 + ((y - .88) / .11) ** 2))
lam = 6 + 40 * torso + 700 * chest + 900 * navel + 300 * seat
lam = np.where(hand + thumb > .5, 1.2 + 2.5 * fingers, lam)
lam = np.exp(soft(np.log(lam), 8))
smooth_ = smoother(lam); low = smoother(np.full(N, 400.) * (hand + thumb < .5) + .5)
def smooth(A_):
    # smoothing shrinks, so give the broad part of what was lost back: girths stay, detail goes
    B_ = smooth_(A_); return B_ + low(A_ - B_)
X = smooth(V); D = np.stack([smooth(m) for m in M])

area = np.zeros(N); fa = np.linalg.norm(np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]]), axis=1)
for i in range(3): np.add.at(area, tri[:, i], fa)

# ---- 2. drawn shapes for head and forefoot ----
def fill(sel):
    """Biharmonic patch: linear in the surroundings, so it is the same operator for shape and morphs."""
    i = np.flatnonzero(sel); o = np.flatnonzero(~sel); LL = (L.T @ L).tocsr()[i]; s = sla.splu(LL[:, i].tocsc()); R_ = LL[:, o]
    def f(X):
        X = X.copy(); X[i] = -np.stack([s.solve(R_ @ X[o][:, k]) for k in range(3)], 1); return X
    return f
def tutte(sel, front):
    """Flat disc map of a patch with one border loop: no folds, whatever was modelled inside. Returns angle and 0..1 radius."""
    i = np.flatnonzero(sel); rim = i[np.asarray(A[i][:, ~sel].sum(1)).ravel() > 0]
    inn = np.setdiff1d(i, rim); t = front(rim); o = np.argsort(t)
    even = np.linspace(-np.pi, np.pi, len(rim), endpoint=False) - 0; th = np.empty(len(rim)); th[o] = 0.5 * t[o] + 0.5 * (even + np.mean(t[o] - even))
    B = np.c_[np.cos(th), np.sin(th)]; s = sla.splu(L[inn][:, inn].tocsc())
    uv = np.zeros((N, 2)); uv[rim] = B; uv[inn] = -np.stack([s.solve(L[inn][:, rim] @ B[:, k]) for k in range(2)], 1)
    return i, uv
poly = lambda a, b: np.stack([a ** i * b ** j for i in range(5) for j in range(5 - i)], 1)
for s in (1, -1):                                              # chest: a cubic sheet carried over from the ring around it
    front = (z > .02) & (hand < .1) & (col('upperarm', 'lowerarm') < .5)
    for c0, c1, r0, r1 in ((.095, 1.255, .045, .085),):
        a_, b_ = (s * X[:, 0] - c0) / .06, (X[:, 1] - c1) / .06; rr = np.hypot(a_, b_) * .06
        ring = front & (rr > r0 * .8) & (rr < r1 * 1.15); B = poly(a_, b_); w_ = np.sqrt(area)[:, None]
        G = np.linalg.solve((B[ring] * w_[ring]).T @ (B[ring] * w_[ring]) + 1e-7 * np.eye(B.shape[1]) * area[ring].sum(), (B[ring] * w_[ring] ** 2).T)
        k = np.where(front, 1 - step(rr, r0, r1), 0)
        X[:, 2] += k * (B @ (G @ X[ring, 2]) - X[:, 2])
        for m in D: m += k[:, None] * (B @ (G @ m[ring]) - m)

# head: an egg a little fuller at the back, with a whisper of brow and nose
hs = y + 0.64 * (z - 0.03)                                    # tilted cut: under the jaw at the front, nape at the back
CR, CH = 1.727, 1.497                                          # crown and chin
head = (hs > 1.532) & (np.clip(col('head', 'neck'), 0, 1) > .5)
from scipy.interpolate import PchipInterpolator as pch
hk = np.array([0, .04, .12, .25, .40, .55, .70, .84, .94, .985, 1.])   # height, 0 chin to 1 crown
halfw = pch(hk, [0, .032, .0500, .0630, .0705, .0755, .0775, .0665, .0435, .0225, 0])
frontz = pch(hk, [.100, .132, .1460, .1520, .1530, .1525, .1500, .1340, .1010, .0740, .046])
backz = pch(hk, [.100, .050, .020, -.006, -.030, -.0445, -.0470, -.0350, -.0060, .0180, .046])
def egg(u):
    """Distance from the head centre to the egg along unit directions, by bisection."""
    lo, hi = np.zeros(len(u)), np.full(len(u), .2)
    for _ in range(40):
        m = (lo + hi) / 2; p = hc + u * m[:, None]; t = np.clip((p[:, 1] - CH) / (CR - CH), 0, 1)
        a, b_ = halfw(t), np.where(p[:, 2] > .05, frontz(t) - .05, .05 - backz(t))
        out = ((np.abs(p[:, 0]) / np.maximum(a, 1e-5)) ** 2.05 + (np.abs(p[:, 2] - .05) / np.maximum(b_, 1e-5)) ** 2.05 > 1) | (p[:, 1] > CR) | (p[:, 1] < CH)
        hi = np.where(out, m, hi); lo = np.where(out, lo, m)
    return lo
hc = np.array([0, 1.615, 0.05])
u = V - hc; u /= np.linalg.norm(u, axis=1, keepdims=True); u0 = u.copy(); Ph = P[head]
for k in range(4000):                                          # harmonic map to the sphere: ears, lips and lids unfold
    a = Ph @ u; u[head] = a / np.linalg.norm(a, axis=1, keepdims=True)
R = egg(u[head]); az = np.arctan2(u[head][:, 0], u[head][:, 2]); el = np.arcsin(u[head][:, 1]); f = step(u[head][:, 2], .2, .7)
ridge = np.exp(-(az / .13) ** 2) * step(el, -.36, -.14) * (1 - step(el, -.12, .26))
brow = np.exp(-(az / .55) ** 2) * np.exp(-((el - .27) / .15) ** 2)
eyes = np.exp(-((np.abs(az) - .34) / .20) ** 2) * np.exp(-((el - .08) / .15) ** 2)
R = R + f * (.0062 * ridge + .0010 * brow - .0017 * eyes)
X[head] = hc + u[head] * R[:, None]
# morph deltas on the head: only their smooth part (quadratic in position), so no face returns
q = lambda p: np.c_[np.ones(len(p)), p - hc, (p - hc) ** 2, (p - hc)[:, [1]] * (p - hc)[:, [2]]]
ok = head & (np.abs(x) < .073) & ((normals(V) * u0).sum(1) > .4)
C = np.linalg.lstsq(q(V[ok]), np.concatenate(D[:, ok], 1), rcond=None)[0]
D[:, head] = (q(X[head]) @ C).reshape(head.sum(), len(D), 3).transpose(1, 0, 2)
band = (np.clip(col('head', 'neck'), 0, 1) > .5) & (np.abs(hs - 1.530) < .016)
f = fill(band); X = f(X); D = np.stack([f(m) for m in D])

# forefoot: a closed last shape without toes
ZC, ZT = .072, .197
tk = np.array([0, .25, .5, .72, .88, .97, 1.])
for s in (1, -1):
    foot = (s * x > 0) & (y < .12) & (z > ZC)
    i, uv = tutte(foot, lambda r: np.arctan2(y[r] - .035, s * x[r] - .150))
    rho = np.linalg.norm(uv[i], axis=1); th = np.arctan2(uv[i, 1], uv[i, 0])
    rk = np.argsort(np.argsort(rho)) / (len(i) - 1.); t = 1 - np.clip(.35 * rho + .65 * np.sqrt(rk), 0, 1)
    t = np.sin(np.clip(t, 0, 1) * np.pi / 2)
    zz = ZC + (ZT - ZC) * t
    out_, in_ = pch(tk, [.1905, .1935, .1930, .1850, .1700, .1530, .138])(t), pch(tk, [.1125, .1050, .1020, .1040, .1130, .1260, .138])(t)
    top = pch(tk, [.0700, .0520, .0410, .0340, .0280, .0205, .011])(t); mid = np.minimum(.022, top * .5)
    c, sn = np.cos(th), np.sin(th); xc = (out_ + in_) / 2; hw = (out_ - in_) / 2; pw = lambda v, e: np.sign(v) * np.abs(v) ** e
    X[i, 0] = s * (xc + hw * pw(c, .85)); X[i, 2] = zz
    X[i, 1] = np.where(sn > 0, mid + (top - mid) * pw(sn, .95), mid + (mid - .0005) * pw(sn, .55))
    fc = np.array([s * .1475, .0335, .118]); p = np.c_[np.ones(N), V - fc]; k = (s * x > 0) & (y < .12) & (z > .05)
    C = np.linalg.lstsq(p[k], np.concatenate(D[:, k], 1), rcond=None)[0]
    D[:, i] = (np.c_[np.ones(len(i)), X[i] - fc] @ C).reshape(len(i), len(D), 3).transpose(1, 0, 2)
    f = fill((s * x > 0) & (y < .13) & (np.abs(z - ZC) < .018) & (y > .012)); X = f(X); D = np.stack([f(m) for m in D])
polish = smoother(np.where(head | (y < .12), 2.0, .2)); X = polish(X); D = np.stack([polish(m) for m in D])
X[:, 1] = np.where(y < .1, np.maximum(X[:, 1], 0.0005), X[:, 1])

below = (y < 1.45) & (hand + thumb < .3) & (y > .1)
mv = np.linalg.norm(X - V, axis=1); fn = np.cross(X[tri[:, 1]] - X[tri[:, 0]], X[tri[:, 2]] - X[tri[:, 0]])
hd = head; ht = hd[tri].all(1)
flip = ((fn * (X[tri].mean(1) - hc)).sum(1) < 0) & ht
print('moved below neck: mean %.1f mm, max %.1f mm' % (mv[below].mean() * 1e3, mv[below].max() * 1e3), 'at', V[below][mv[below].argmax()].round(3))
print('head triangles', ht.sum(), 'flipped', flip.sum(), 'size', np.ptp(X[hd], axis=0).round(3), 'top', X[:, 1].max().round(4))
np.savez_compressed(os.path.join(OUT, 'mannequin.npz'), **{**d, 'verts': X.astype('f4'), 'morphs': D.astype('f4'), 'normals': normals(X).astype('f4')})
