"""Sewn tops. python garments_tops.py tee-heavyweight [fit]  -> out/garments/<id>.<variant>.npz and a preview png.

Every top is sewn with the arms raised, then draped while they come down, so armpit folds are real.
"""
import sys, time, os
import numpy as np
import garments_core as C, garments_view as W
from garments_pattern import Panel, Sewn, curve, bez

RAISE = np.radians(34)
def rotz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def arms_up(B, a):
    """Body with both arms rotated outwards by a, using the skin weights."""
    v = B.v.copy()
    for s, sx in (('l', 1), ('r', -1)):
        ids = [i for i, n in enumerate(B.names) if n.endswith('_' + s) and any(k in n for k in ('arm_', 'hand', 'index', 'middle', 'pinky', 'ring', 'thumb'))]
        w = B.w[:, ids].sum(1)[:, None]; p = B.J[B.j['upperarm_' + s]]
        v += w * ((B.v - p) @ rotz(sx * a).T + p - B.v)
    return v
def arm_sdf(B, k, n=6):
    a = RAISE * k / n
    return C.cached(f'body_{B.key}_arm{k}of{n}', lambda: C.SDF.of(arms_up(B, a), B.f))

def layer_sdf(gid, fit, spec_sew, gap=.003):
    """Collider of a finished garment, so the next layer is draped over it. Everything within 4 cm behind the cloth is solid."""
    X = np.load(os.path.join(C.CACHE, f'{gid}.{fit}.npz'))['X']; key = int(np.abs(X).sum()*1e4) % 10**8
    s = C.cached(f'layer_{gid}_{fit}_{key}', lambda: C.SDF.of(X, spec_sew().T, solid=False, back=.04)); return C.SDF(s.d - np.float32(gap))
def under(B, what):
    """What a top or jacket is worn over."""
    import garments_trousers as GT
    s = layer_sdf('wide-denim', 'relaxed', lambda: Sewn(GT.spec, GT.params(B, 'wide'), h=GT.H_))
    if what == 'jacket': s = s | layer_sdf('tee-heavyweight', 'relaxed', lambda: Sewn(tee_spec, tee_params(B), h=TEE_H))
    return s
def tee_spec(p):
    """p: hw half chest width of one panel, sh shoulder half width, len, neck (half width, front drop, back drop), slen, sop, arm armhole depth, rib"""
    top = 1.478; nw, nf, nb = p['neck']; tip = np.array([p['sh'], top - .046]); ua = np.array([p['hw'], tip[1] - p['arm']]); hem = top - p['len']
    def body(name, drop, sgn):
        m = lambda q: np.array(q) * [-1, 1]
        neck = bez([-nw, top], [-nw*.92, top - drop*.72], [-nw*.55, top - drop], [0, top - drop]); neck = np.r_[neck, m(neck)[::-1][1:]]
        ar = bez(ua, ua + [-.030, .012], [tip[0] - .012, ua[1] + .07], tip); al = m(ar)[::-1]
        hh = p.get('hemw', p['hw']); xs = np.linspace(-hh, hh, 25); dp = p.get('dip', 0) * (1 if sgn > 0 else .35)
        e = [('hem', np.c_[xs, hem - dp*np.cos(xs/hh*np.pi/2)**1.5]), ('sideL', [[hh, hem], ua]), ('armL', ar), ('shL', [tip, [nw, top]]),
             ('neck', neck[::-1]), ('shR', [[-nw, top], m(tip)]), ('armR', al), ('sideR', [m(ua), [-hh, hem]])]
        def place(q):
            u, v = q.T; t = np.clip((v - 1.22) / .20, 0, 1); t = t*t*(3 - 2*t)
            th = u / p['hw'] * np.pi / 2; b = .165 if sgn > 0 else .150; a = .205
            x = (1-t) * a * np.sin(th) + t * u
            dep = np.clip((top + .015 - v - .2*np.abs(u)) / .16, 0, 1) ** .5
            z = (1-t) * b * np.cos(th) + t * b * dep * np.cos(np.clip(u/(p['sh']+.03), -1, 1) * np.pi/2) ** .5
            return np.c_[x if sgn > 0 else -x, v + t*.012, .025 + sgn * z]
        return Panel(name, e, place)
    F, Bk = body('front', nf, 1), body('back', nb, -1)
    alen = np.linalg.norm(np.diff(dict(F.edges)['armL'], axis=0), axis=1).sum()
    hwid = .5 * p['sw']; cap = p.get('cap', .085); op = p['sop'] / 2; sl = p['slen']
    def sleeve(name, sx):
        L = bez([hwid, 0], [hwid*.62, .004], [hwid*.42, cap], [0, cap]); Rr = (L * [-1, 1])[::-1]
        e = [('cuff', [[-op, -sl + cap], [op, -sl + cap]]), ('underA', [[op, -sl + cap], [hwid, 0]]), ('capA', L), ('capB', Rr), ('underB', [[-hwid, 0], [-op, -sl + cap]])]
        J = p['J']['l' if sx > 0 else 'r']; ax = np.array([sx*np.sin(np.radians(13) + RAISE), -np.cos(np.radians(13) + RAISE), 0])
        up = np.array([sx*np.cos(np.radians(13) + RAISE), np.sin(np.radians(13) + RAISE), 0]); fw = np.array([0, 0, 1.])
        def place(q):
            r = p['sw'] / (2*np.pi) * .92; th = q[:, 0] / p['sw'] * 2*np.pi   # u=0 on top of the arm; seen from outside, so u>0 is the back of the left arm
            d = p['off'] + (cap - q[:, 1])
            return J + d[:, None]*ax + r*np.cos(th)[:, None]*up + r*np.sin(th)[:, None]*fw*-sx
        return Panel(name, e, place), alen
    SL, _ = sleeve('sleeveL', 1); SR, _ = sleeve('sleeveR', -1)
    # neck rib: a strip, shorter than the neckline so it hugs
    ln = lambda P, k: np.linalg.norm(np.diff(dict(P.edges)[k], axis=0), axis=1).sum()
    pans = [F, Bk, SL, SR]
    seams = [(('front', 'sideL'), ('back', 'sideR'), True), (('front', 'sideR'), ('back', 'sideL'), True),
             (('front', 'shL'), ('back', 'shR'), True), (('front', 'shR'), ('back', 'shL'), True),
             (('sleeveL', 'capA'), ('back', 'armR'), True), (('sleeveL', 'capB'), ('front', 'armL'), True),
             (('sleeveR', 'capA'), ('front', 'armR'), True), (('sleeveR', 'capB'), ('back', 'armL'), True),
             (('sleeveL', 'underA'), ('sleeveL', 'underB'), True), (('sleeveR', 'underA'), ('sleeveR', 'underB'), True)]
    h = p['ribh']
    for nm, P, sgn in (('ribF', F, 1), ('ribB', Bk, -1)):
        l = ln(P, 'neck') * p.get('ribk', .80) / 2
        def place(q, P=P, l=l, sgn=sgn):
            n = np.array(dict(P.edges)['neck'])[::-1]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(n, axis=0), axis=1))]
            t = (q[:, 0] + l) / (2*l) * s[-1]; c = np.c_[np.interp(t, s, n[:, 0]), np.interp(t, s, n[:, 1])]
            X = P.place(c); X[:, 1] += q[:, 1] * .8; X[:, [0, 2]] = (X[:, [0, 2]] - [0, .02]) * (1 - 1.6*q[:, 1:2]) + [0, .02]; return X
        pans.append(Panel(nm, [('bot', [[-l, 0], [l, 0]]), ('b', [[l, 0], [l, h]]), ('top', [[l, h], [-l, h]]), ('a', [[-l, h], [-l, 0]])], place, part=1, h=1.))
        seams.append(((nm, 'bot'), (P.name, 'neck'), True))
    seams += [(('ribF', 'b'), ('ribB', 'a'), True), (('ribF', 'a'), ('ribB', 'b'), True)]
    return pans, seams

def cut(q, f):
    """Splits a polyline at the fraction f of its length."""
    q = np.asarray(q, 'f8'); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; t = f*s[-1]; m = np.array([np.interp(t, s, q[:, k]) for k in (0, 1)]); return np.r_[q[s < t - 1e-9], [m]], np.r_[[m], q[s > t + 1e-9]]
def jersey_spec(p):
    """The tee block with a shoulder yoke set in front and back. Lower body: part 0, ribs: 1, yoke and sleeves: 2. p['yoke']: (centre, armhole) drop below the neck point, front and back."""
    pans, seams = tee_spec(p); P = {q.name: q for q in pans}; top = 1.478; out, f = [], {}
    for nm, (yc, ya) in (('front', p['yoke'][0]), ('back', p['yoke'][1])):
        E = dict(P[nm].edges); al = np.asarray(E['armL']); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(al, axis=0), axis=1))]; f[nm] = np.interp(top - ya, al[:, 1], s)/s[-1]; lo, hi = cut(al, f[nm]); c = lo[-1]; m = lambda q: (np.asarray(q)*[-1, 1])[::-1]
        x = np.linspace(c[0], -c[0], 41); yk = np.c_[x, (top - yc) + (c[1] - top + yc)*(np.abs(x)/c[0])**1.8]
        out += [Panel(nm, [('hem', E['hem']), ('sideL', E['sideL']), ('armLlo', lo), ('yoke', yk), ('armRlo', m(lo)), ('sideR', E['sideR'])], P[nm].place), Panel(nm + 'Y', [('yoke', yk[::-1]), ('armLhi', hi), ('shL', E['shL']), ('neck', E['neck']), ('shR', E['shR']), ('armRhi', m(hi))], P[nm].place, part=2)]
    cap = {('sleeveL', 'capA'): ('back', 'armR'), ('sleeveL', 'capB'): ('front', 'armL'), ('sleeveR', 'capA'): ('front', 'armR'), ('sleeveR', 'capB'): ('back', 'armL')}
    for s in ('sleeveL', 'sleeveR'):
        E = []
        for k, q in P[s].edges:
            if k == 'capA': a, b = cut(q, f[cap[s, k][0]]); E += [('capAlo', a), ('capAhi', b)]
            elif k == 'capB': a, b = cut(q, 1 - f[cap[s, k][0]]); E += [('capBhi', a), ('capBlo', b)]
            else: E.append((k, q))
        out.append(Panel(s, E, P[s].place, part=2))
    out += [P['ribF'], P['ribB']]; S = [((n, 'yoke'), (n + 'Y', 'yoke'), True) for n in ('front', 'back')]
    for a, b, r in seams:
        if a in cap: S += [((a[0], a[1] + h), (b[0] + ('Y' if h == 'hi' else ''), b[1] + h), True) for h in ('lo', 'hi')]
        else: up = lambda k: (k[0] + 'Y', k[1]) if k[0] in ('front', 'back') and k[1] in ('shL', 'shR', 'neck') else k; S.append((up(a), up(b), r))
    return out, S

def slack(sew, uv, amt=1., arm=(.215, 1.285), sleeve=.10, side=.05):
    """Rest triangles with a little surplus cloth where worn garments fold: a fan from each armpit across chest and back,
    crossways in the lower body, lengthways in the sleeve near the seam. The cloth has to buckle there."""
    U = uv[sew.Tc].copy(); c = U.mean(1); names = np.array([p.name for p in sew.panels])[sew.pid[sew.Tc[:, 0]]]; G = np.tile(np.eye(2), (len(U), 1, 1)); rng = np.random.default_rng(5)
    wob = lambda q, f: sum(np.sin(q @ (rng.normal(size=2)*f) + rng.uniform(0, 6.3)) for _ in range(4))/2.8
    for nm in np.unique(names):
        i = np.flatnonzero(names == nm); q = c[i]; o = lambda d: d[:, :, None]*d[:, None, :]
        if nm.startswith(('front', 'back')):
            for sx in (1, -1):
                r = q - np.array([sx*arm[0], arm[1]]); l = np.linalg.norm(r, axis=1); r /= l[:, None] + 1e-9; t = np.c_[-r[:, 1], r[:, 0]]; a = .13*np.exp(-l/.17)*(.75 + .45*wob(q, 14)); G[i] += amt*np.clip(a, 0, .16)[:, None, None]*o(t)
            h = np.clip((1.18 - q[:, 1])/.25, 0, 1); G[i] += (amt*side*h*(1 + .7*wob(q*[1, .3], 13)))[:, None, None]*o(np.tile([1., 0], (len(i), 1)))
            h = np.exp(-((q[:, 1] - .98)/.09)**2); G[i] += (amt*(.045 if nm.startswith('front') else 0)*h*(1 + .8*wob(q, 9)))[:, None, None]*o(np.tile([.35, .94], (len(i), 1)))
        elif nm.startswith('sleeve'):
            top = q[:, 1].max(); h = np.exp(-((top - q[:, 1] - .10)/.09)**2); d = np.stack([.45*np.sign(q[:, 0]), np.full(len(q), .89)], 1); G[i] += (amt*sleeve*h*(1 + .8*wob(q, 16)))[:, None, None]*o(d)
    return np.einsum('tab,tkb->tka', G, U - U[:, :1])
MESH = C.Fabric(.20, 420, 260, 18, 1.6e-6, .0034, .4); DAZZLE = C.Fabric(.22, 520, 320, 40, 2.2e-6, .0034, .4)
JERSEY = C.Fabric(.24, 420, 300, 25, 1.2e-6, .0032, .45); RIB = C.Fabric(.30, 300, 260, 60, 2.5e-5, .0036, .4)
FITS = ('fitted', 'regular', 'relaxed', 'oversized', 'extra')
def tee_params(B, fit='regular', **k):
    i = FITS.index(fit) - 1
    p = dict(hw=.268 + .022*i, hemw=.252 + .022*i, dip=.022, sh=.243 + .017*i, len=.655 + .014*i, neck=(.090, .088, .020), slen=.240 + .008*i, sw=.45 + .022*i, sop=.335 + .022*i,
             arm=.232 + .010*i, ribh=.020, off=.035, cap=.112, J={s: B.J[B.j['upperarm_' + s]] for s in 'lr'})
    p.update(k); return p

def jersey_params(B, fit='regular'):
    i = FITS.index(fit) - 1
    return tee_params(B, 'regular', hw=.278 + .018*i, hemw=.272 + .018*i, dip=.010, sh=.262 + .014*i, len=.580 + .010*i, neck=(.092, .078, .018), slen=.290 + .008*i, sw=.480 + .020*i, sop=.408 + .020*i, arm=.246 + .008*i, cap=.104, ribh=.024, yoke=((.150, .098), (.078, .112)))
def drape_top(B, sew, params, fabs, amt=1., log=print, over=None, start=None):
    arms = arm_sdf if over is None else (lambda B, k: arm_sdf(B, k) | over)
    uv = sew.size(params); X = sew.place(params, uv)
    X = X + np.random.default_rng(3).normal(0, .0012, X.shape); c = C.Cloth(X, sew.T, slack(sew, uv, amt), sew.part, fabs); c.selfr = min(.007, sew.h*.8); t = time.time()
    s = arms(B, 0)
    if start is None:
        c.step(arms(B, 6), .35, off=(-.02, 0), grav=0, damp=8, vmax=.8, selfc=False)     # sew up
        c.step(arms(B, 6), .30, grav=4, damp=4, vmax=1.2)
        for k in range(5, 0, -1): c.step(arms(B, k), .12, grav=9.8, damp=3, vmax=1.5, mu=.12)     # arms down
        c.step(s, .9, damp=1.5, mu=.08); c.step(s, .5, damp=5, mu=.2)      # slippery, or the back catches on the seat and folds over
    else: c.X = start.copy(); c.step(s, .5, damp=3, vmax=.8, mu=.1); c.step(s, .6, damp=2, mu=.1); c.step(s, .4, damp=6, mu=.2)      # other fits grow out of the regular drape
    d = s(c.X); st = np.linalg.norm(c.X[c.T[:, 1]] - c.X[c.T[:, 0]], axis=1) / np.linalg.norm(c.U[:, 1] - c.U[:, 0], axis=1)
    log(f'{len(X)} verts {len(c.T)} tris {time.time()-t:.0f}s  inside {(d < 0).sum()}  stretch p1/50/99 {np.percentile(st, [1, 50, 99]).round(3)}  speed {np.abs(c.V).max():.2f}')
    return c, uv

TEE_H = .0104
def tuck(B, c, waist=.985):
    """Pull the hem inside the trousers and let the cloth blouse over the waistband."""
    X = c.X; i = np.flatnonzero(X[:, 1] < waist); P = X[i].copy(); P[:, 1] = np.maximum(P[:, 1] + .02, .80)
    for _ in range(12):   # onto a shell 5 mm off the skin
        s = arm_sdf(B, 0); d = s(P); e = 1e-3
        g = np.stack([(s(P + e*a) - s(P - e*a)) / (2*e) for a in np.eye(3)], 1); g[:, 1] = 0
        g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-6; P -= np.clip(d - .005, -.02, .02)[:, None] * g
    c.pin, c.pinx = i, P
    for k in (.002, .006, .02): c.pink = np.full((len(i), 3), k); c.step(arm_sdf(B, 0), .3, damp=3)
    c.step(arm_sdf(B, 0), .5, damp=5); return c

def fitted_params(B, fit='regular'):
    """Close to the body, a short sleeve and a hem at the hip."""
    i = FITS.index(fit) - 1
    return tee_params(B, 'regular', hw=.244 + .014*i, hemw=.236 + .014*i, dip=.008, sh=.214 + .010*i, len=.590 + .012*i, neck=(.092, .092, .022), slen=.190 + .008*i, sw=.380 + .016*i, sop=.310 + .016*i, arm=.206 + .007*i, cap=.118, ribh=.016)
KIND = {'tee-heavyweight': (tee_spec, tee_params, [JERSEY, RIB], TEE_H), 'football-jersey': (jersey_spec, jersey_params, [MESH, RIB, DAZZLE], .0108), 'tee-fitted': (tee_spec, fitted_params, [JERSEY, RIB], TEE_H)}
def make(job):
    gid, fit = job; B = C.Body(); spec, par, fabs, h = KIND[gid]; sew = Sewn(spec, par(B), h=h); tk = fit in ('tuck', 'hang'); r = os.path.join(C.CACHE, f'{gid}.regular.npz'); st = np.load(r)['X'] if fit not in ('regular', 'tuck', 'hang') and os.path.exists(r) else None
    c, uv = drape_top(B, sew, par(B, 'regular' if tk else fit), fabs, start=st if st is not None and len(st) == sew.nw else None, amt=.3 if fit == 'hang' else 1., over=None if fit in ('tuck', 'hang') else under(B, 'top'), log=lambda m: print(gid, fit, m, flush=True))
    if fit == 'tuck': tuck(B, c)
    if fit == 'hang':
        import garments_hang as H; H.hang_top(c)
    np.savez_compressed(os.path.join(C.CACHE, f'{gid}.{fit}.npz'), X=c.X, uv=uv)
    W.shot(os.path.join(C.CACHE, f'{gid}.{fit}.png'), ([] if fit == 'hang' else [(B.v, B.f, np.array([.72, .70, .67]))]) + [(c.X, sew.T, np.array([.62, .62, .62]))], y=(.6, 1.6), h=640)

if __name__ == '__main__':
    from multiprocessing import Pool
    gid = sys.argv[1]; v = sys.argv[2:] or [*FITS, 'tuck', 'hang']; B = C.Body(); [arm_sdf(B, k) for k in range(7)]; under(B, 'top')
    if 'regular' in v: make((gid, 'regular')); v = [f for f in v if f != 'regular']      # the others start from it
    if v:
        with Pool(min(3, len(v))) as p: p.map(make, [(gid, f) for f in v], chunksize=1)
