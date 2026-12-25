"""Slides, beanie, rings, bracelet and card wallet. python goods_more.py <id>[+draft][+rest][+on] ..."""
import os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
import garments_core as C
import garments_catalog as K, goods_core as G, goods_view as W
from goods_core import Kit, norm, oriented, rigid, smooth, solid
from goods_last import CX, Last, area, bars, cup, edge_u, lugs, toe_spring
from goods_shoes import shaped
from goods_views import GOODS
from goods_wear import Cover, STEEL, UP, rounded
lin = np.linspace

def band(k, slot, P, N, t, r=.0012, **q):
    """Closed strap: P (a, b, 3) is its inner face with outward normals N, t its thickness (scalar or (a, b)). The b edges are rounded, the a ends left open."""
    t = np.broadcast_to(t, P.shape[:2]); O = P + N * t[..., None]; side = lambda i, j: norm(P[:, i] - P[:, j]); e0, e1 = side(0, 1), side(-1, -2); w = lambda x: x[:, None]
    ring = np.concatenate([P, w(P[:, -1] + e1 * r + N[:, -1] * t[:, -1:] * .3), w(P[:, -1] + e1 * r + N[:, -1] * t[:, -1:] * .7), O[:, ::-1], w(P[:, 0] + e0 * r + N[:, 0] * t[:, :1] * .7), w(P[:, 0] + e0 * r + N[:, 0] * t[:, :1] * .3), P[:, :1]], 1)
    D = np.concatenate([-N, w(e1), w(e1), N[:, ::-1], w(e0), w(e0), -N[:, :1]], 1); return oriented(k, slot, ring, D, deg=50, **q)

def slides(B):
    """Moulded slide: contoured footbed with a raised rim, one wide strap with a raised panel, wave tread."""
    k = Kit(CX); L = Last(shaped()); foot = Cover(B); foam = dict(fabric='rubber', rough=.72); yg = -.026; toe = lambda z: smooth(.150, .214, z); heel = lambda z: smooth(-.02, -.055, z)
    rim = lambda z: .0040 + .0055 * heel(z) + .0010 * toe(z)
    def prof(u, z):
        f = toe(z); t = rim(z); return [(-.0060, t - .0055), (-.0032, t - .0012), (-.0010, t), (.0016, t), (.0034, t - .0016), (.0040, t - .0050), (.0044, -.0100), (.0040, yg + .0060 + .003 * f), (.0026 - .003 * f, yg + .0020 + .002 * f), (.0002 - .006 * f, yg + .0006 + .0006 * f)]
    web = cup(k, L, prof, yg + .0022, look=foam, slot='main', cols=np.array([.9, 1, 1, 1, 1, 1, .97, .94, .9, .8]), deg=55)
    # footbed inside the rim, slightly dished, with fine ribs across
    o, n = L.edge(edge_u(132)); e = o - n * .0060; mid = np.stack([np.interp(e[:, 1], [-.05, .06, .21], [0, .001, -.006]), np.clip(e[:, 1], -.040, .185)], 1); g = lin(0, 1, 12)[None, :, None] ** .9; q = e[:, None] * (1 - g) + mid[:, None] * g; g = g[..., 0]
    y = (rim(o[:, 1]) - .0055)[:, None] * (1 - smooth(0, .22, g)) - .0022 * smooth(0, .22, g); F = np.stack([q[..., 0], y, q[..., 1]], -1); oriented(k, 'main', F, np.tile(UP, (*F.shape[:2], 1)), wrap=True, look=foam, col=.9, deg=70)
    ins = o - n * .0110; ins = ins if area(ins) > 0 else ins[::-1]; lugs(k, ins, bars(0, .0052, .0026, (-.034, -.044, .034, .196)), -.0024, -.0014, slot='main', look=foam, col=.97, taper=.0004); k.parts[-1].T = k.parts[-1].T[:, ::-1]
    c = np.array([0, .08]); inset = c + (web - c) * .975; lugs(k, inset, bars(0, .0112, .0066, (-.07, -.08, .07, .24), zig=.0045, wave=.0170), yg + .0022, yg, slot='main', look=foam, col=.62)
    # strap, laid over the foot by rays from outside
    na, nb = 45, 15; ph = np.radians(lin(-97, 97, na)); s = lin(-1, 1, nb); half = .0330 + .0065 * np.abs(np.sin(ph)) ** 3; z = .1130 - .006 * np.sin(ph)[:, None] + half[:, None] * s[None]; O = np.stack([np.full_like(z, CX), np.full_like(z, .010), z], -1); d = np.stack([np.sin(ph), np.cos(ph), 0 * ph], -1)[:, None].repeat(nb, 1)
    R = .14 - foot.inward((O + d * .14).reshape(-1, 3), -d.reshape(-1, 3)).reshape(na, nb); R = np.where(np.isfinite(R), R, np.nanmax(np.where(np.isfinite(R), R, np.nan), 1, keepdims=True)); R = gaussian_filter1d(gaussian_filter1d(R, 1.6, axis=0, mode='nearest'), 2.2, axis=1, mode='nearest') + .0030; P = O + d * R[..., None]; P[..., 0] -= CX; edge = {}
    for i in (0, -1):                       # the ends run down into the sole wall
        zz = P[i, :, 2]; oo, nn = L.edge(L.u(zz, -1 if i == 0 else 1)); r = lambda y: np.stack([oo[:, 0] - nn[:, 0] * .0030, np.full(nb, y), zz], 1); edge[i] = np.stack([r(-.0110), r(.0030)] if i == 0 else [r(.0030), r(-.0110)])
    P = np.concatenate([edge[0], P[3:-3], edge[-1]]); P = gaussian_filter1d(P, .9, axis=0, mode='nearest'); N = norm(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))); N *= np.sign((N * (P - [0, .01, .11])).sum()); a = lin(0, 1, len(P))[:, None]
    band(k, 'main', P, N, .0052 + .0013 * smooth(.80, .68, np.abs(s))[None] * smooth(0, .12, a) * smooth(1, .88, a), r=.0016, look=foam); k.warp(toe_spring(.0060, .13)); return k

def beanie(B):
    """Ribbed knit cap with a turned-up cuff."""
    k = Kit(); o = np.array([0, 1.640, .050]); head = Cover(B); ribs = 64; na, ne = ribs * 4 + 1, 26; az = lin(-np.pi, np.pi, na); base = 1.6600 - .0330 * (1 - np.cos(az)) / 2; e0 = np.arctan2(base - o[1], .094); el = e0[:, None] + (np.pi / 2 - e0[:, None]) * lin(0, 1, ne)[None]
    d = np.stack([np.sin(az)[:, None] * np.cos(el), np.sin(el), np.cos(az)[:, None] * np.cos(el)], -1); r = .4 - head.inward((o + d * .4).reshape(-1, 3), -d.reshape(-1, 3)).reshape(na, ne); r = gaussian_filter1d(gaussian_filter1d(r, 7, axis=0, mode='wrap'), 1.5, axis=1, mode='nearest'); top = np.sin(np.clip(el, 0, np.pi / 2)); r = r + .0030 + .0150 * top ** 5 + .004 * np.sin(2 * az + .8)[:, None] * top ** 2 * np.clip(np.cos(el), 0, 1) ** .5; r[:, -1] = r[:, -1].mean()
    wave = np.cos(az * ribs)[:, None]; fade = np.clip(np.cos(el) / .30, 0, 1); X = o + d * (r + .0011 * wave * fade)[..., None]; N = d; shade = 1 - .18 * (1 - wave) / 2 * fade
    k.lay = lambda X: np.stack([X[:, 0] * 1.13, (X[:, 2] - .050) * .08, -(X[:, 1] - 1.70 - (X[:, 2] - .050) * .19 * smooth(1.80, 1.66, X[:, 1])) * 1.05], 1)          # pressed flat, front up
    knit = dict(fabric='knit'); oriented(k, 'main', X, N, look=knit, col=shade, deg=120); oriented(k, 'main', X[::2, ::2] - N[::2, ::2] * .0022, -N[::2, ::2], look=knit, col=.6, deg=120)
    # cuff: the lower 6 cm folded outwards
    h = lin(0, 1, 9); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=1), axis=2).mean(0))]; f = np.interp(h * .058, L, np.arange(ne)); i0 = np.clip(f.astype(int), 0, ne - 2); w = (f - i0)[None, :, None]; Y = X[:, i0] * (1 - w) + X[:, i0 + 1] * w; M = norm(d[:, i0] * [1, 0, 1]); th = .0024 + .0030 * np.sin(np.pi * np.clip(h * .9 + .1, 0, 1)) ** .5 + .0012 * h; Y = Y + M * th[None, :, None] + M * (.0011 * wave)[..., None]
    fold = Y[:, 0] - M[:, 0] * .0022 - UP * .0024; low = X[:, 0] - N[:, 0] * .0020 - UP * .0004; edge = Y[:, -1] + UP * .0016 - M[:, -1] * .0012; back = Y[:, -1] - M[:, -1] * .0036
    Q = np.concatenate([np.stack([low, fold], 1), Y, np.stack([edge, back], 1)], 1); D = np.concatenate([np.stack([-M[:, 0] - UP, -UP + 0 * M[:, 0]], 1), M, np.stack([UP + 0 * M[:, 0], UP - M[:, 0]], 1)], 1); s = np.tile(.80 + .20 * (wave + 1) / 2, (1, Q.shape[1])); s[:, 0] = s[:, -1] = .55; oriented(k, 'main', Q, D, look=knit, col=s, deg=120); return k

def finger(B, a, b, at):
    """Centre, axis and widest radius of a finger at the share `at` between the joints a and b"""
    p, q = B.J[B.j[a]], B.J[B.j[b]]; d = norm(q - p); c = p + (q - p) * at; m = (B.w[:, [B.j[a], B.j[b]]].sum(1) > .5) & (np.abs((B.v - c) @ d) < .006); x = norm(np.cross(d, [0, 0, 1.])); y = np.cross(d, x); r = B.v[m] - c; c = c + sum(e * ((r @ e).max() + (r @ e).min()) / 2 for e in (x, y)); r = B.v[m] - c; u, v = r @ x, r @ y; th = lin(0, np.pi, 24, endpoint=False); wide = np.array([np.ptp(u * np.cos(a) + v * np.sin(a)) for a in th]) / 2; return c, d, np.sqrt(wide.max() * wide.min())
def rings(B):
    """A flat-topped signet and a plain band, one on each hand."""
    k = Kit(); k.fix = []; n = 72; th = lin(0, 2 * np.pi, n, endpoint=False)
    for j, (a, b, at, wide, signet) in enumerate((('index_01_l', 'index_02_l', .60, .0042, True), ('ring_01_r', 'ring_02_r', .60, .0046, False))):
        c, d, r = finger(B, a, b, at); r += .0006; out = np.array([np.sign(c[0]), 0, 0]); out = norm(out - d * (out @ d)); s = np.cross(d, out); k.fix.append(c); f = lambda A, h, R: c + (np.cos(A)[:, None] * out + np.sin(A)[:, None] * s) * R[:, None] + d * h[:, None]
        k.lay = rigid(c, np.stack([s, d, np.cross(s, d)]), np.array([-.017 if j else .017, 0, -.004 if j else .004]), np.eye(3))
        top = np.exp(-(np.minimum(th, 2 * np.pi - th) / .62) ** 4) if signet else 0 * th; hw = wide / 2 * (1 + 1.15 * top); t = .0015 + .0013 * top; flat = np.where(top > .02, np.minimum((r + .0026) / np.maximum(np.cos(th), .2), r + t), r + t); R0 = np.full(n, r)
        P = np.stack([f(th, hw * h, R0 + (flat - R0) * q) for h, q in ((-.72, 0), (-1, .18), (-1, .62), (-.82, .96), (0, 1. if signet else 1.06), (.82, .96), (1, .62), (1, .18), (.72, 0), (-.72, 0))], 1); P = np.concatenate([P, P[:1]]); ctr = f(th, 0 * th, (R0 + flat) / 2)[:, None]; oriented(k, 'hardware', P, P - np.concatenate([ctr, ctr[:1]]), look=dict(STEEL, rough=.14), deg=34)
    return k

def bracelet(B):
    """Curb links around the right wrist, a little loose, with a flat clasp."""
    from goods_watch import wrist
    k = Kit(); m = np.array([-1, 1, 1]); o, d, y, z = wrist(B); o = (o + d * .010) * m; d, y, z = d * m, y * m, z * m; n = 900; t = lin(0, 2 * np.pi, n, endpoint=False); wr = Cover(B); e = np.cos(t)[:, None] * z + np.sin(t)[:, None] * y; sag = d * (.0050 * np.cos(t - .5))[:, None]
    R = .06 - wr.inward(o + sag + e * .06, -e); R = np.maximum(R, gaussian_filter1d(R, 40, mode='wrap')); R = gaussian_filter1d(R, 25, mode='wrap') + .0030; p = o + sag + e * R[:, None]; q = np.concatenate([p, p[:1]]); S = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; m = int(round(S[-1] / .0066 / 2)) * 2; s = np.arange(m) * S[-1] / m; I = lambda a: np.stack([np.interp(s, S, np.r_[a[:, j], a[0, j]]) for j in range(3)], 1)
    Q, nn = I(p), norm(I(e)); tg = norm(np.roll(Q, -1, 0) - np.roll(Q, 1, 0)); nn = norm(nn - tg * (nn * tg).sum(1, keepdims=True)); w = np.cross(tg, nn); th = lin(0, 2 * np.pi, 23); look = dict(STEEL, rough=.13)
    v = lin(0, 2 * np.pi, 2000); E = np.stack([.040 * np.sin(v), 0 * v, .026 * np.cos(v) * (1 + .10 * np.sin(2 * v))], 1); EL = np.r_[0, np.cumsum(np.linalg.norm(np.diff(E, axis=0), axis=1))]; E *= S[-1] / EL[-1]; EL *= S[-1] / EL[-1]; E = np.stack([np.interp(s, EL, E[:, j]) for j in range(3)], 1); et = norm(np.roll(E, -1, 0) - np.roll(E, 1, 0))
    for i in range(m):
        k.lay = rigid(Q[i], np.stack([tg[i], nn[i], w[i]]), E[i], np.stack([et[i], UP, np.cross(et[i], UP)])); r = np.radians(24); a = w[i] * np.cos(r) + nn[i] * np.sin(r); u = nn[i] * np.cos(r) - w[i] * np.sin(r)
        if i == m // 2: sh = rounded(.0125, .0058, .0028, 7); solid(k, 'hardware', [Q[i] + tg[i] * sh[:, :1] * g + w[i] * sh[:, 1:] * g + nn[i] * h for g, h in ((.80, -.0012), (1, -.0006), (1, .0008), (.80, .0015))], look=look, deg=40); continue
        k.tube('hardware', Q[i] + (np.cos(th) * .0054)[:, None] * (tg[i] * .97 + a * .24) + (np.sin(th) * .0036)[:, None] * a, .00125, 8, .78, up=u, closed=True, look=look, deg=80)
    return k

def grip(B, half, seed=0):
    """Finds how a flat card case sits between the thumb and the fingers of the left hand: touching both sides, as little as possible inside the hand."""
    hand = (B.hand > .5) & (B.v[:, 0] > 0); V, Vn = B.v[hand], B.n[hand]; T = cKDTree(V); box = np.stack(np.meshgrid(*[lin(-h, h, m) for h, m in zip(half, (15, 11, 3))], indexing='ij'), -1).reshape(-1, 3); j = lambda n: B.J[B.j[n]]; fingers = (j('index_02_l') + j('middle_02_l')) / 2; thumb = j('thumb_03_l') * 1.5 - j('thumb_02_l') * .5; rng = np.random.default_rng(seed); best = (1e9, None)
    def axes(n, roll): x = norm(np.cross(UP, n)); y = np.cross(n, x); c, s = np.cos(roll), np.sin(roll); return np.stack([x * c + y * s, y * c - x * s, n])
    def cost(o, R):
        P = o + box @ R; _, i = T.query(P); pen = np.clip(-np.einsum('ij,ij->i', P - V[i], Vn[i]), 0, .02); f = (V - o) @ R.T; on = (np.abs(f[:, 0]) < half[0]) & (np.abs(f[:, 1]) < half[1]); gap = [min(abs(np.where(on & (s * f[:, 2] > 0), s * f[:, 2] - half[2], 9).min()), .03) for s in (1, -1)]
        return 900 * pen.sum() / len(P) ** .5 + 60 * pen.max() + 12 * sum(gap) + 2 * np.linalg.norm(o - (fingers + thumb) / 2 + [0, .012, 0])
    for it in range(5000):
        sc = .5 ** (it / 900); src = best[1] or ((fingers + thumb) / 2, norm(fingers - thumb), 0.); o = src[0] + rng.normal(0, .012 * sc, 3); n = norm(src[1] + rng.normal(0, .45 * sc, 3)); r = src[2] + rng.normal(0, .5 * sc); c = cost(o, axes(n, r))
        if c < best[0]: best = (c, (o, n, r))
    o, n, r = best[1]; print('grip cost', round(best[0], 4)); return o, axes(n, r)
def wallet(B):
    """Card case: two leather faces, a flap with a curved edge, painted edges, stitches."""
    k = Kit(0, 1.); w, h, t = .102, .074, .0085; o, R = grip(B, np.array([w / 2, h / 2, t / 2])); k.lay = lambda X: (lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1))((X - o) @ R.T); f = lambda x, y, z: o + np.stack(np.broadcast_arrays(x, y, z), -1) @ R
    out = rounded(w, h, .0060, 8); layer = lambda z0, z1, s=1., c=1.: solid(k, 'main', [f(out[:, 0] * g * s, out[:, 1] * g * s, z) for g, z in ((.985, z0), (1, z0 + .0004), (1, z1 - .0005), (.988, z1))], col=c, deg=40)
    layer(-t / 2, -t / 2 + .0030); layer(-t / 2 + .0030, t / 2 - .0036, .985, .55); layer(t / 2 - .0036, t / 2 - .0014)
    x = lin(-w / 2, w / 2, 33); lip = -.0060 + .0030 * np.cos(2 * np.pi * x / w); top = np.interp(np.abs(x), [w / 2 - .006, w / 2 - .003, w / 2], [h / 2, h / 2 - .0012, h / 2 - .0060]); v = lin(0, 1, 9); X = x[:, None] * np.ones(9); Y = lip[:, None] * (1 - v) + top[:, None] * v; zt = t / 2 + .0002 + .0006 * np.sin(np.pi * v)[None] * (1 - (x[:, None] / (w / 2)) ** 4) - .0014 * smooth(.93, 1, v)[None] - .0008 * smooth(.92, 1, np.abs(x) / (w / 2))[:, None]
    P = f(X, Y, zt); oriented(k, 'main', P, np.broadcast_to(R[2], P.shape), deg=60); lo = f(X, Y, zt - .0016); e = np.stack([P[:, 0], f(x, lip - .0004, zt[:, 0] - .0008), lo[:, 0]], 1); oriented(k, 'main', e, np.broadcast_to(-R[1], e.shape), col=.7, deg=60)
    for i in (0, -1): e = np.stack([P[i], lo[i]], 1); oriented(k, 'main', e, np.broadcast_to(R[0] * (1 if i else -1), e.shape), col=.7)
    k.seam(f(x[2:-2], lip[2:-2] + .0026, np.interp(.06, v, zt[16]) + .0003), np.broadcast_to(R[2], (29, 3)), col=.9)
    q = rounded(w - .0056, h - .0056, .0040, 8); q = np.concatenate([q, q[:1]]); low = q[q[:, 1] < -.0085]; low = low[np.argsort(np.arctan2(low[:, 0], -low[:, 1]))]; k.seam(f(low[:, 0], low[:, 1], t / 2 - .00135), np.broadcast_to(R[2], (len(low), 3)), col=.9, step=.003); k.seam(f(q[:, 0], q[:, 1], -t / 2 - .00005), np.broadcast_to(-R[2], (len(q), 3)), col=.9, step=.003); return k

FOOT = ('foot_l', 'ball_l', 'foot_r', 'ball_r')
MODELS = {'slides': (slides, dict(joints=FOOT, hide=False, reach=.02), dict(lift=2.6)), 'beanie': (beanie, dict(joints=('head',), reach=.02), {}), 'rings': (rings, dict(joints=('index_01_l', 'ring_01_r'), hide=False, reach=.004), {}),
          'bracelet': (bracelet, dict(joints=('lowerarm_r',), hide=False, reach=.004), {}), 'wallet': (wallet, dict(joints=('hand_l',), hide=False, reach=.006), {})}
def dressed(B, coat=False):
    import garments_preview as P
    out = []
    for gid, fit, hx in (('tee-heavyweight', 'fit_oversized', '#2f5a41'), ('wide-denim', 'fit_oversized', '#55585b')) + ((('leather-jacket-brown', 'fit_oversized', '#5a4030'),) if coat else ()):
        for p in P.read(gid)[0]:
            if p['slot'] != 'stitch': q = G.Part('main', p['X'] + p['m'][fit], p['T'], np.zeros((len(p['X']), 2)), np.ones((len(p['X']), 3)), np.arange(len(p['X'])), dict(fabric='jersey', hex=hx, rough=.9)); q.occ = np.ones(len(q.X)); out.append(q)
    return out
def main(models):
    B = C.Body()
    for a in sys.argv[1:]:
        gid = a.split('+')[0]; fn, kw, pub = models[gid]; k = fn(B); ps = k.pair() if gid == 'slides' else k.parts; g = GOODS[gid]; print(gid, 'tris', sum(len(p.T) for p in ps), flush=True)
        if gid == 'rings': kw = dict(kw, rigid=[(lambda X: X[:, 0] > 0, k.fix[0]), (lambda X: X[:, 0] < 0, k.fix[1])])
        if gid == 'wallet': kw = dict(kw, rigid=[(lambda X: np.ones(len(X), bool), ps[0].X.mean(0))])
        if gid == 'crossbody-black': kw = dict(kw, rigid=[(k.inbag, k.bag)])
        if '+draft' in a: G.occlusion(ps, kw['reach'])
        else: G.export(gid, ps, B, **kw); K.publish(gid, [], fits=['regular'], **pub)
        if '+rest' in a:
            X = G.lying(ps); b = np.concatenate(X); print('rest', np.round(b.min(0), 3), np.round(b.max(0), 3)); w = 1.5 * np.ptp(b, axis=0).max(); c = (0, b[:, 1].max() / 2, 0); [setattr(p, 'X', x) for p, x in zip(ps, X)]
            W.view(ps, os.path.join(C.CACHE, gid + '.rest.png'), [dict(az=0, el=35, at=c, w=w), dict(az=0, el=89, at=c, w=w)], g['hex'], g['fabric']); continue
        if gid == 'crossbody-black' and ('+on' in a or '+coat' in a):
            if '+coat' in a: [setattr(p, 'X', p.morph['over'](p.X)) for p in ps]
            ps = ps + dressed(B, '+coat' in a)
        body = []
        if '+on' in a or '+coat' in a: p = G.Part('dial', B.v, B.f, np.zeros((len(B.v), 2)), np.ones((len(B.v), 3)), np.arange(len(B.v)), dict(fabric='acetate', hex='#d8d6d2', rough=.5)); p.occ = np.ones(len(B.v)); body = [p]
        W.view((ps[:len(k.parts)] if gid == 'slides' else ps) + body, os.path.join(C.CACHE, gid + ('.coat' if '+coat' in a else '') + '.png'), g['views'], g['hex'], g['fabric'])
if __name__ == '__main__': main(MODELS)
