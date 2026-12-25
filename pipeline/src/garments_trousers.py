"""Sewn trousers. python garments_trousers.py <id> [variant...] -> cached drapes; the finished GLB comes from garments_build_trousers.py

Four leg panels and a two piece waistband, cut in metres, sewn over the shoes and dropped so the hem stacks by itself.
"""
import os, sys, time
import numpy as np
import garments_core as C, garments_view as W
from garments_pattern import Panel, Sewn, bez, curve
from garments_tops import arm_sdf, rotz
WAIST = 1.012
def spec(p):
    """p: waist half (one quarter, m), hip quarter, rise y of crotch, fork front/back, thigh knee hem quarter widths, hemy"""
    w, hq, cy, kq, oq, hy, wb = p['waist'], p['hip'], p['crotch'], p['knee'], p['hem'], p['hemy'], p['band']; top = WAIST - wb; pans, seams = [], []
    for sx, S in ((1, 'L'), (-1, 'R')):
        J = {k: np.array([sx, 1, 1]) * p['leg'][k] for k in ('hip', 'knee', 'foot')}
        for f, Q in ((1, 'F'), (-1, 'B')):
            fork = p['fork'][0 if f > 0 else 1]; d = .012 if f < 0 else 0; ky = .50; ex = .012 if f < 0 else -.006
            # u from the centre seam (0) to the side seam; built for the left front, mirrored for the others
            side = np.r_[bez([w, top], [w + .012, top - .050], [hq - .002, top - .12], [hq, top - .20], 14)[:-1], bez([hq, top - .20], [hq, top - .32], [hq*.5 + kq + ex - .012, ky + .12], [hq*.5 + kq + ex - .012, ky], 14)[:-1], [[hq*.5 + kq + ex - .012, ky], [hq*.5 + oq + ex - .012, hy]]]
            ins = curve([hq*.5 - oq - ex - .012, hy], [hq*.5 - kq - ex - .012, ky], [-fork*.72, cy - .07], [-fork, cy], n=14)
            cen = bez([-fork, cy], [-fork*.35, cy + .004], [-.002, cy + .035], [0, cy + .10], 14); cen = np.r_[cen, [[d, top + (.018 if f < 0 else 0)]]]
            e = [('hem', np.array([side[-1], ins[0]])[::-1]), ('side', side[::-1]), ('top', np.array([side[0], cen[-1]])), ('cen', cen[::-1]), ('ins', ins[::-1])]
            nm = Q + S; mir = sx * f < 0
            e = [('hem', np.array([ins[0], side[-1]])), ('side', side[::-1]), ('top', np.array([side[0], cen[-1]])), ('cen', cen[::-1]), ('ins', ins[::-1])]
            if mir: e = [(k, (np.asarray(q)*[-1, 1])[::-1]) for k, q in e[::-1]]
            def place(q, sx=sx, f=f, J=J, mir=mir):
                u, v = q[:, 0] * (-1 if mir else 1), q[:, 1]; c = np.interp(v, [hy, ky, cy], [hq*.5 - .012, hq*.5 - .012, hq*.5 - .02]); hw = np.interp(v, [hy, ky, cy], [oq, kq, (hq + p['fork'][0])*.5])
                ax = np.stack([np.interp(v, [0, J['knee'][1], J['hip'][1]], [J['foot'][k], J['knee'][k], J['hip'][k]]) for k in (0, 2)], 1)
                th = np.clip((u - c)/hw, -1.08, 1.08) * np.pi/2; r = 2*hw/np.pi*1.02; leg = np.c_[ax[:, 0] + sx*r*np.sin(th), v, ax[:, 1] + .015 + f*r*np.cos(th)]
                a = np.interp(v, [cy, .9, top], [hq, hq, w]); t2 = np.clip(u/a, -.2, 1)*np.pi/2; A, Bz = a*.70, a*.56; tor = np.c_[sx*A*np.sin(t2), v, .02 + f*Bz*np.cos(t2)]
                k = np.clip((v - cy + .04)/.12, 0, 1)[:, None]; k = k*k*(3-2*k); X = leg*(1-k) + tor*k; return X
            pans.append(Panel(nm, e, place))
        a, b = ('F' + S), ('B' + S); seams += [((a, 'side'), (b, 'side'), True), ((a, 'ins'), (b, 'ins'), True)]
    seams += [(('FL', 'cen'), ('FR', 'cen'), True), (('BL', 'cen'), ('BR', 'cen'), True)]
    # waistband, one piece per quarter
    ln = lambda P, k: np.linalg.norm(np.diff(dict(P.edges)[k], axis=0), axis=1).sum()
    for P in list(pans):
        l = ln(P, 'top') * p.get('bandk', .985); tq = np.asarray(dict(P.edges)['top'])
        def place(q, P=P, l=l, tq=tq):
            t = np.clip(q[:, :1]/l, 0, 1); X = P.place(tq[-1]*(1-t) + tq[0]*t) if True else 0; X[:, 1] = np.maximum(X[:, 1], top) + q[:, 1]; return X
        # viewed from outside u runs right, the panel's top edge runs left
        pans.append(Panel('W' + P.name, [('bot', [[0, 0], [l, 0]]), ('e1', [[l, 0], [l, wb]]), ('top', [[l, wb], [0, wb]]), ('e0', [[0, wb], [0, 0]])], place, part=1))
        seams.append((('W' + P.name, 'bot'), (P.name, 'top'), True))
    # which end of each band piece touches which: e1 is the right end seen from outside
    seams += [(('WFL', 'e1'), ('WBL', 'e0'), True), (('WBL', 'e1'), ('WBR', 'e0'), True), (('WBR', 'e1'), ('WFR', 'e0'), True), (('WFR', 'e1'), ('WFL', 'e0'), True)]
    return pans, seams

DENIM = C.Fabric(.42, 900, 420, 150, 5.5e-5, .0040, .28); BAND = C.Fabric(.75, 2500, 2500, 900, 6e-4, .0045, .3)
WOOL = C.Fabric(.27, 600, 240, 70, 1.6e-5, .0035, .35)
FITS = ('fitted', 'regular', 'relaxed', 'oversized', 'extra')
BLOCK = dict(wide=dict(waist=.209, hip=.246, crotch=.782, fork=(.052, .092), knee=.128, hem=.114, hemy=.010, band=.038, bandk=.985, stack=.42),
 trousers=dict(hip=.248, fork=(.054, .094), knee=.134, hem=.124, hemy=.020, stack=.12), cargo=dict(hip=.250, crotch=.776, knee=.142, hem=.122, hemy=.012, stack=.36), shorts=dict(hip=.254, crotch=.772, knee=.156, hem=.152, hemy=.440, stack=0.))
def params(B, kind='wide', fit='regular', **k):
    i = FITS.index(fit) - 1; leg = dict(hip=B.J[B.j['thigh_l']], knee=B.J[B.j['calf_l']], foot=B.J[B.j['foot_l']] + [0, 0, .02])
    base = dict(BLOCK['wide'], **BLOCK[kind]); p = dict(base, leg=leg)
    p['waist'] += .004*i; p['hip'] += .010*i; p['knee'] += .013*i; p['hem'] += .012*i; p['crotch'] -= .006*i; p['hemy'] += .004*i; p.update(k); return p

def shoe_sdf(B, gid='retro-sneakers'):
    """Legs plus a convex hull of each shoe and ankle, so hems slide instead of catching on the collar."""
    from scipy.spatial import ConvexHull
    import trimesh
    d = np.load(os.path.join(C.CACHE, gid + '.shell.npz')); key = str(int(abs(d['X']).sum()*1e4))
    def build():
        out = C.SDF.of(d['X'], d['T']); ank = B.v[(B.leg > .5) & (B.v[:, 1] < .17) & (B.v[:, 1] > .08)]
        for sx in (1, -1):
            P = np.concatenate([d['X'][(d['X'][:, 0]*sx > 0) & (d['X'][:, 2] < .095)], ank[ank[:, 0]*sx > 0]]); m = trimesh.convex.convex_hull(P); m = m.subdivide_to_size(.01); out = out | C.SDF.of(np.array(m.vertices), np.array(m.faces), n=150000)
            Q = d['X'][(d['X'][:, 0]*sx > 0) & (d['X'][:, 1] < .022)]; m = trimesh.convex.convex_hull(np.r_[Q, Q*[1, 0, 1] - [0, .045, 0]]).subdivide_to_size(.01); out = out | C.SDF.of(np.array(m.vertices), np.array(m.faces), n=150000)   # no gap under the toe
        return out
    return C.cached(f'shoe_{B.key}_{gid}_{key}_shoe2', build)
def stepping(B, shoe, cells, fwd=0):
    """Legs without feet, plus the shoes lowered by a number of grid cells: raising them is how a foot enters a trouser leg."""
    leg = arm_sdf(B, 6).d.copy(); j = int((.125 - C.SDF.LO[1])/C.SDF.H); leg[:, :j] = .12; d = np.full_like(shoe.d, .12); n = d.shape[1]; d[:, :n-cells] = shoe.d[:, cells:]
    if fwd: d = np.concatenate([np.full_like(d[..., :fwd], .12), d[..., :-fwd]], 2)
    if cells == 0 and fwd == 0: return C.SDF(np.minimum(np.minimum(leg, d), arm_sdf(B, 6).d))
    return C.SDF(np.minimum(leg, d))
def crease(sew, uv, p, amt=1.):
    """Surplus length in the lower leg, different on each side, so the cloth breaks in several uneven folds instead of one bell."""
    U = sew.corners(uv); c = uv[sew.Tc].mean(1); nm = np.array([q.name for q in sew.panels])[sew.pid[sew.Tc[:, 0]]]; G = np.tile(np.eye(2), (len(U), 1, 1))
    for k, (q, s) in enumerate((('FL', 1.), ('BL', .6), ('FR', 1.), ('BR', .6))):
        i = np.flatnonzero(nm == q); y = c[i, 1] - p['hemy']; x = c[i, 0]; r = np.random.default_rng((11, 12, 23, 24)[k]); g = np.zeros(len(i))
        for _ in range(4):      # short slanted dashes of surplus, each its own fold
            y0, x0, t, w = r.uniform(.07, .27), r.uniform(-.05, .05) + np.median(x), r.uniform(-.45, .45), r.uniform(.05, .10); g += r.uniform(.22, .38)*np.exp(-((y - y0 - t*(x - x0))/.014)**2 - ((x - x0)/w)**2)
        d = np.array([.15, .99]); G[i] += amt*p.get('stack', 1.)*s*np.minimum(g, .4)[:, None, None]*np.outer(d, d)
        kn = .05*np.exp(-((y - .47)/.05)**2)*(1 + np.sin(x*60 + k*2)); G[i] += (amt*kn*(q[0] == 'B'))[:, None, None]*np.outer(d, d)
        w = c[i] - [0 if q[0] == 'F' else (-.05 if np.median(x) > 0 else .05), p['crotch'] + (.01 if q[0] == 'F' else -.03)]; l = np.linalg.norm(w, axis=1); w /= l[:, None] + 1e-9; t = np.c_[-w[:, 1], w[:, 0]]; a = (.12 if q[0] == 'F' else .09)*np.exp(-l/.10)*(.8 + .6*np.sin(np.arctan2(w[:, 1], np.abs(w[:, 0]))*9 + k*1.7)); G[i] += (amt*np.clip(a, 0, .15))[:, None, None]*t[:, :, None]*t[:, None, :]      # pulls that fan out from the crotch
    return np.einsum('tab,tkb->tka', G, U - U[:, :1])
def drape(B, sew, p, fabs, sole=-.017, log=print, start=None, amt=1.):
    uv = sew.size(p); X = sew.place(p, uv); shoe = shoe_sdf(B); t = time.time()
    bm = np.ones(sew.nw); lo = np.zeros(sew.nw); np.maximum.at(lo, sew.weld, uv[:, 1] - p['hemy']); legs = np.isin(np.arange(sew.nw), sew.panel_w('FL', 'FR', 'BL', 'BR')); bm[legs & (lo < .022)] = 7
    c = C.Cloth(X, sew.T, crease(sew, uv, p, amt), sew.part, fabs, bm); c.selfr = .0075; wb = sew.panel_w('WFL', 'WFR', 'WBL', 'WBR'); f = sole + .002; c.pin = wb; c.pink = np.tile([0, .03, 0], (len(wb), 1))
    def belt(): c.pinx = c.X[wb].copy(); c.pinx[:, 1] += WAIST - p['band']/2 - c.pinx[:, 1].mean()
    s = stepping(B, shoe, 0)
    if start is not None:      # other shapes grow out of the finished regular drape and share its folds
        c.X = start.copy(); belt()
        for _ in range(3): c.step(s, .35, damp=3, vmax=.8, floor=f, mu=.2); belt()
        c.step(s, .5, damp=2, floor=f, mu=.2); c.step(s, .5, damp=6, floor=f); d = s(c.X); log(f'{len(X)} verts {len(c.T)} tris {time.time()-t:.0f}s inside {(d < 0).sum()} speed {np.abs(c.V).max():.2f} y {c.X[:, 1].min():.3f}'); return c, uv
    fw = int(np.clip(round((.140 - p['hem'])/.006*1.0) + 6, 3, 9)); s = stepping(B, shoe, 30, fw); belt(); c.step(s, .3, off=(-.02, 0), grav=0, damp=8, vmax=.8, selfc=False); belt(); c.step(s, .5, grav=9.8, damp=4)
    for k in range(28, -1, -2): belt(); c.step(stepping(B, shoe, k, fw), .06, damp=3, vmax=1.5, mu=.12, floor=f - k*C.SDF.H)
    for k in range(fw-1, 0, -1): belt(); c.step(stepping(B, shoe, 0, k), .06, damp=3, vmax=1.5, mu=.12, floor=f)
    s = stepping(B, shoe, 0); c.step(s, 1.2, damp=1.5, floor=f, mu=.2); c.step(s, .6, damp=6, floor=f)
    d = s(c.X); log(f'{len(X)} verts {len(c.T)} tris {time.time()-t:.0f}s inside {(d < 0).sum()} speed {np.abs(c.V).max():.2f} y {c.X[:, 1].min():.3f}..{c.X[:, 1].max():.3f} waist {c.X[wb][:, 1].mean():.3f}')
    return c, uv
TWILL = C.Fabric(.30, 800, 380, 120, 2.8e-5, .0038, .28)
KIND = {'wide-denim': ('wide', DENIM), 'trousers-taupe': ('trousers', WOOL), 'cargo-olive': ('cargo', TWILL), 'denim-shorts': ('shorts', DENIM)}
H_ = .0119; HK = {'cargo-olive': .0129}; mesh_h = lambda gid: HK.get(gid, H_)      # big pockets need their share of the triangles
VAR = {'break': lambda p: p.update(hemy=p['hemy'] - .050, stack=1.), 'waist': lambda p: None}
def variants(gid): return [*FITS, *([] if KIND[gid][0] == 'shorts' else ['break']), 'hang']
def make(job):
    gid, v = job; B = C.Body(); kind, fab = KIND[gid]; sew = Sewn(spec, params(B, kind), h=mesh_h(gid)); r = os.path.join(C.CACHE, f'{gid}.regular.npz'); st = np.load(r)['X'] if v != 'regular' and os.path.exists(r) else None; st = st if st is not None and len(st) == sew.nw else None; p = params(B, kind, v if v in FITS else 'regular')
    if v in VAR: VAR[v](p)
    c, uv = drape(B, sew, p, [fab, BAND], log=lambda m: print(gid, v, m, flush=True), start=st, amt=0. if v == 'hang' else 1.)
    if v == 'hang':
        import garments_hang as H; H.hang_bottom(c, sew.panel_w('WFL', 'WFR', 'WBL', 'WBR'))
    np.savez_compressed(os.path.join(C.CACHE, f'{gid}.{v}.npz'), X=c.X, uv=uv)
    d = np.load(os.path.join(C.CACHE, 'retro-sneakers.shell.npz')); W.shot(os.path.join(C.CACHE, f'{gid}.{v}.png'), ([] if v == 'hang' else [(B.v, B.f, np.array([.72, .70, .67])), (d['X'], d['T'], np.array([.9, .9, .88]))]) + [(c.X, sew.T, np.array([.55, .66, .77]))], y=(-.05, 1.1), h=900, xw=.62)
if __name__ == '__main__':
    from multiprocessing import Pool
    gid = sys.argv[1]; v = sys.argv[2:] or variants(gid); shoe_sdf(C.Body())
    if len(v) == 1: make((gid, v[0]))
    else:
        if 'regular' in v: make((gid, 'regular'))
        with Pool(3) as p: p.map(make, [(gid, f) for f in v if f != 'regular'], chunksize=1)
