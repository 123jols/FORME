"""Sewn outerwear. python garments_jackets.py <id> [variant...] -> cached drapes; garments_build_jackets.py makes the GLB.

Back, two fronts, long sleeves with cuffs, hem band and a collar that is folded over. Base mesh is zipped; `open` parts the fronts.
"""
import os, sys, time
import numpy as np
import garments_core as C, garments_view as W, garments_tops as T
from scipy.spatial import cKDTree
from garments_pattern import Panel, Sewn, bez
from garments_tops import arm_sdf, rotz, RAISE, FITS
def length(e): return np.linalg.norm(np.diff(np.asarray(e), axis=0), axis=1).sum()

def spec(p):
    top, (nw, nf, nb), hw, sh = p['top'], p['neck'], p['hw'], p['sh']; hem = top - p['len']; tip = np.array([sh, top - p['slope']]); ua = np.array([hw, tip[1] - p['arm']]); m = lambda q: np.asarray(q)*[-1, 1]
    arm = bez(ua, ua + [-.034, .012], [tip[0] - .014, ua[1] + .08], tip); hh = p['hemw']; pans, seams = [], []
    def body(sgn):
        def place(q):
            u, v = q.T; t = np.clip((v - 1.22)/.20, 0, 1); t = t*t*(3 - 2*t); th = u/hw*np.pi/2; b = .185 if sgn > 0 else .145; a = .225; x = (1-t)*a*np.sin(th) + t*u
            dep = np.clip((top + .015 - v - .2*np.abs(u))/.16, 0, 1)**.5; z = (1-t)*b*np.cos(th) + t*b*dep*np.cos(np.clip(u/(sh + .03), -1, 1)*np.pi/2)**.5; return np.c_[x if sgn > 0 else -x, v + t*.014, .025 + sgn*z]
        return place
    nk = lambda drop: bez([nw, top], [nw*.92, top - drop*.72], [nw*.55, top - drop], [0, top - drop])
    tail = lambda low: np.c_[np.linspace(0, hh, 25), hem - low + (p['tail'] + low)*np.clip((np.linspace(0, 1, 25) - .30)/.70, 0, 1)**1.7] if 'tail' in p else np.array([[0, hem], [hh, hem]])      # a shirt tail rises to the side seams
    L = [('hem', tail(0)), ('side', [tail(0)[-1], ua]), ('arm', arm), ('sh', [tip, [nw, top]]), ('neck', nk(nf)), ('zip', [[0, top - nf], [0, hem]])]
    FL = Panel('frontL', L, body(1)); FR = Panel('frontR', [(k, m(q)[::-1]) for k, q in L[::-1]], body(1)); n = nk(nb)
    tb = tail(p.get('taildrop', 0)); BK = Panel('back', [('hem', np.r_[m(tb)[::-1], tb[1:]]), ('sideL', [tb[-1], ua]), ('armL', arm), ('shL', [tip, [nw, top]]), ('neck', np.r_[n, m(n)[::-1][1:]]), ('shR', [[-nw, top], m(tip)]), ('armR', m(arm)[::-1]), ('sideR', [m(ua), m(tb[-1])])], body(-1)); pans += [FL, FR, BK]
    seams += [(('frontL', 'side'), ('back', 'sideR'), True), (('frontR', 'side'), ('back', 'sideL'), True), (('frontL', 'sh'), ('back', 'shR'), True), (('frontR', 'sh'), ('back', 'shL'), True)]
    # sleeves with cuffs
    w, cap, op, sl, ch = p['sw']/2, p['cap'], p['sop']/2, p['slen'], p['cuffh']
    for nm, sx, a, b in (('sleeveL', 1, ('back', 'armR'), ('frontL', 'arm')), ('sleeveR', -1, ('frontR', 'arm'), ('back', 'armL'))):
        cv = bez([w, 0], [w*.62, .004], [w*.42, cap], [0, cap]); y0 = cap - sl; J, H = p['J']['l' if sx > 0 else 'r']; ax = H - J; ax /= np.linalg.norm(ax); fw = np.cross(ax, [0, 1, 0])*-sx; fw = np.array([0, 0, 1.]) - ax*ax[2]; fw /= np.linalg.norm(fw); up = np.cross(fw, ax)*sx; up *= np.sign(up[1])
        e = [('cuff', [[-op, y0], [op, y0]]), ('underA', [[op, y0], [w*.80, y0*.45], [w, 0]]), ('capA', cv), ('capB', m(cv)[::-1]), ('underB', [[-w, 0], [-w*.80, y0*.45], [-op, y0]])]
        def place(q, sx=sx, J=J, ax=ax, up=up, fw=fw):
            hwid = np.interp(q[:, 1], [y0, y0*.45, 0], [op, w*.80, w]); r = hwid/np.pi*.95; th = q[:, 0]/hwid*np.pi; return J + (p['off'] + cap - q[:, 1])[:, None]*ax + (r*np.cos(th))[:, None]*up - (r*np.sin(th))[:, None]*fw*sx
        S = Panel(nm, e, place); pans.append(S); seams += [((nm, 'capA'), a, True), ((nm, 'capB'), b, True), ((nm, 'underA'), (nm, 'underB'), True)]
        l = 2*op*p['cuffk']; pans.append(Panel('cuff' + nm[-1], [('bot', [[0, 0], [l, 0]]), ('e1', [[l, 0], [l, ch]]), ('top', [[l, ch], [0, ch]]), ('e0', [[0, ch], [0, 0]])], lambda q, S=S, l=l: S.place(np.c_[(q[:, 0]/l*2 - 1)*op, y0 - ch + q[:, 1]]), part=1))
        seams += [(('cuff' + nm[-1], 'top'), (nm, 'cuff'), True), (('cuff' + nm[-1], 'e1'), ('cuff' + nm[-1], 'e0'), True)]
    # hem band
    bh = p.get('bandh', 0)
    for P, nm in ((FL, 'bandL'), (FR, 'bandR'), (BK, 'bandB')) if bh else ():
        q0 = np.asarray(dict(P.edges)['hem']); x0, x1 = q0[0, 0], q0[-1, 0]; l = (x1 - x0)*p['bandk']
        pans.append(Panel(nm, [('bot', [[0, 0], [l, 0]]), ('e1', [[l, 0], [l, bh]]), ('top', [[l, bh], [0, bh]]), ('e0', [[0, bh], [0, 0]])], lambda q, P=P, x0=x0, x1=x1, l=l: P.place(np.c_[x0 + (x1 - x0)*q[:, 0]/l, hem - bh + q[:, 1]]), part=1)); seams.append(((nm, 'top'), (P.name, 'hem'), True))
    if bh: seams += [(('bandL', 'e1'), ('bandB', 'e0'), True), (('bandB', 'e1'), ('bandR', 'e0'), True)]
    return pans, seams      # the collar is laid on afterwards by garments_collar.py

N = 24                  # arm steps: the wrist moves 1.4 cm a step, less than half a forearm, so it cannot jump through the sleeve
LEATHER = [C.Fabric(.75, 1500, 900, 220, 2.3e-5, .0050, .35), C.Fabric(1.0, 2200, 1800, 700, 2.0e-4, .0060, .35)]
SHIRTING = [C.Fabric(.30, 700, 380, 90, 7.5e-6, .0036, .35), C.Fabric(.50, 1200, 900, 300, 6e-5, .0045, .35)]
SHIRT = dict(hw=.292, hemw=.286, sh=.258, len=.735, top=1.488, slope=.050, neck=(.082, .084, .018), arm=.252, sw=.50, sop=.235, slen=.545, cap=.100, off=.050, cuffh=.062, cuffk=.92, tail=.062, taildrop=.022, vopen=.036, vlen=.105)
POCKET = dict(x=(.058, .176), y=(1.222, 1.352))
KIND = {'shirt-denim-rolled': dict(cut=dict(SHIRT, slen=.395, sop=.315, cuffh=.056, cuffk=.97, cuffat=-.118), fab=SHIRTING, h=.0126, facing=40, face=.034, over='top', gap=.0075, rolled=True, collar=dict(stand=.028, low=.55, rise=.05, fall=.050, point=.026, pointw=.060, slant=-.004, roll=.0028, thick=.0024)),
 'leather-jacket-brown': dict(cut=dict(hw=.316, hemw=.304, sh=.278, len=.535, top=1.492, slope=.052, neck=(.092, .078, .018), arm=.262, sw=.545, sop=.345, slen=.496, cap=.098, off=.062, cuffh=.050, cuffk=.84, bandh=.055, bandk=.88), fab=LEATHER, h=.0135, collar=dict(stand=.019, low=.1, fall=.064, point=.020, slant=-.004), stiff=[('frontL', .070, .215, 1.295, 1.340)])}
def params(B, gid, fit='regular'):
    p = dict(KIND[gid]['cut']); i = FITS.index(fit) - 1; J = {}
    for s, sx in (('l', 1), ('r', -1)): a, h = B.J[B.j['upperarm_' + s]], B.J[B.j['hand_' + s]]; J[s] = (a, a + rotz(sx*RAISE) @ (h - a))
    p['J'] = J; p['hw'] += .017*i; p['hemw'] += .017*i; p['sh'] += .012*i; p['len'] += .012*i; p['sw'] += .022*i; p['sop'] += .012*i; p['arm'] += .008*i; p['slen'] += .002*i; return p

def under(B, what='jacket', tee='regular'):
    import garments_trousers as GT
    if what == 'top': return T.under(B, 'top')
    s = T.layer_sdf('wide-denim', 'relaxed', lambda: Sewn(GT.spec, GT.params(B, 'wide'), h=GT.H_))
    class Torso:            # the tee without its sleeves: a jacket sleeve squeezes those flat
        def __init__(t): w = Sewn(T.tee_spec, T.tee_params(B), h=T.TEE_H); n = np.array([q.name for q in w.panels])[w.pid[w.Tc[:, 0]]]; t.T = w.T[~np.char.startswith(n, 'sleeve')]
    return s | T.layer_sdf('tee-heavyweight', tee, Torso)
def surplus(sew, uv):
    """A little extra cloth: along the sleeve at the elbow and above the cuff, and a fan from the armpit."""
    U = uv[sew.Tc]; c = U.mean(1); nm = np.array([q.name for q in sew.panels])[sew.pid[sew.Tc[:, 0]]]; G = np.tile(np.eye(2), (len(U), 1, 1)); r = np.random.default_rng(4); o = lambda d: d[:, :, None]*d[:, None, :]
    wob = lambda q, f: sum(np.sin(q @ (r.normal(size=2)*f) + r.uniform(0, 6.3)) for _ in range(4))/2.8
    for k in np.unique(nm):
        i = np.flatnonzero(nm == k); q = c[i]
        if k.startswith('sleeve'):
            y = q[:, 1]; g = .24*np.exp(-((y + .13)/.09)**2) + .11*np.exp(-((y - y.min() - .08)/.09)**2) + .08*np.exp(-((y - .01)/.05)**2); d = np.stack([.35*np.sin(q[:, 0]*22), np.ones(len(q))], 1); d /= np.linalg.norm(d, axis=1, keepdims=True); G[i] += (g*(1 + .7*wob(q, 13)))[:, None, None]*o(d)
        elif k in ('back', 'frontL', 'frontR'):
            for sx in (1, -1):
                v = q - [sx*.235, 1.27]; l = np.linalg.norm(v, axis=1); v /= l[:, None] + 1e-9; G[i] += np.clip(.09*np.exp(-l/.15)*(.8 + .5*wob(q, 12)), 0, .13)[:, None, None]*o(np.c_[-v[:, 1], v[:, 0]])
            G[i] += (.045*np.exp(-((q[:, 1] - 1.03)/.07)**2)*(1 + .8*wob(q, 10)))[:, None, None]*o(np.tile([.25, .97], (len(i), 1)))
    return np.einsum('tab,tkb->tka', G, U - U[:, :1])

def drape(B, gid, sew, p, variant='regular', log=print, start=None):
    uv = sew.size(p); X = sew.place(p, uv) + np.random.default_rng(3).normal(0, .0008, (sew.nw, 3)); ov = under(B, tee='relaxed') if variant == 'open' else under(B, KIND[gid].get('over', 'jacket')); t = time.time(); arms = lambda k: arm_sdf(B, k, N) | ov
    bm = np.ones(sew.nw); neck = np.unique(np.concatenate([sew.w_ids(q, 'neck') for q in ('frontL', 'frontR', 'back')])); bm[cKDTree(X[neck]).query(X)[0] < .024] = 12      # the collar seam holds the neckline
    pn = np.array([q.name for q in sew.panels])[sew.pid]; bl = {k: uv[pn == k][:, 0].max() for k in ('bandR',) if (pn == k).any()}      # doubled leather and zip tape keep the front edges flat
    fw = KIND[gid].get('face', .042); face = (np.char.startswith(pn, 'front') & (np.abs(uv[:, 0]) < fw)) | ((pn == 'bandL') & (uv[:, 0] < .042)) | ((pn == 'bandR') & (uv[:, 0] > bl.get('bandR', 9) - .042)); bm[np.unique(sew.weld[face])] = KIND[gid].get('facing', 45)
    for q, x0, x1, y0, y1 in KIND[gid].get('stiff', []): bm[np.unique(sew.weld[(pn == q) & (uv[:, 0] > x0) & (uv[:, 0] < x1) & (uv[:, 1] > y0) & (uv[:, 1] < y1)])] = 25      # a bound pocket is several layers
    c = C.Cloth(X, sew.T, surplus(sew, uv), sew.part, KIND[gid]['fab'], bm); c.selfr = KIND[gid].get('gap', .0085)
    band = 'bandL' in sew.idx; a = np.r_[sew.w_ids('frontL', 'zip'), sew.w_ids('bandL', 'e0')[1:]] if band else sew.w_ids('frontL', 'zip'); b = np.r_[sew.w_ids('frontR', 'zip')[::-1], sew.w_ids('bandR', 'e1')[::-1][1:]] if band else sew.w_ids('frontR', 'zip')[::-1]; assert len(a) == len(b)
    # each cuff is led as a whole to the wrist, like a cuff that sits snugly; the spare sleeve length has to fold above it
    cu = [(sew.panel_w('cuffL'), p['J']['l'], 1), (sew.panel_w('cuffR'), p['J']['r'], -1)]
    def cuffs(up, k):
        I, P, W_ = [], [], []
        for w, (J, H), sx in cu: at = J + rotz(sx*(up - RAISE)) @ ((H - J)*(1 + p.get('cuffat', .022)/np.linalg.norm(H - J))); I.append(w); P.append(c.X[w] + at - c.X[w].mean(0)); W_.append(np.full((len(w), 3), k*p.get('hold', 1.)))
        return np.concatenate(I), np.concatenate(P), np.concatenate(W_)
    def pins(*g): c.pin, c.pinx, c.pink = (np.concatenate(q) for q in zip(*g))
    ya = np.r_[0, np.cumsum(np.linalg.norm(np.diff(uv[sew.idx['frontL']['zip']], axis=0), axis=1))]; ap = np.zeros((len(a), 3)); ap[:len(ya), 0] = p.get('vopen', 0)*np.clip(1 - ya/p.get('vlen', 1), 0, 1)      # the neck is worn open
    def zipped(k=.35):
        mid = (c.X[a] + c.X[b])/2; mid[:, 0] *= .5; w = np.full((2*len(a), 3), k*.12); w[:, 0] = k; return np.r_[a, b], np.r_[mid + ap + [.0035, 0, 0], mid - ap - [.0035, 0, 0]], w
    def run(s, secs, n, up=0., k=.02, **kw):
        for _ in range(n): pins(zipped(), cuffs(up, k)); c.step(s, secs/n, **kw)
    s = arms(0)
    if start is None:
        run(arms(N), .35, 5, RAISE, .004, off=(-.012, 0), grav=0, damp=8, vmax=.8, selfc=False); run(arms(N), .3, 6, RAISE, .01, grav=5, damp=4, vmax=1.2)
        for k in range(N - 1, 0, -1): run(arms(k), .045, 2, RAISE*k/N, damp=3, vmax=2.5)
        run(s, .8, 20, damp=1.8); run(s, .4, 10, damp=5)
    else:        # every other shape grows out of the finished regular drape, so the morphs share its folds and can be added together
        c.X = start.copy()
        if variant in FITS: run(s, .7, 14, damp=3, vmax=.8); run(s, .5, 10, damp=2); run(s, .3, 6, damp=6)
    if variant == 'open':
        # the fronts are led apart and stay led across: worn leather keeps the set it has been given
        h = np.linspace(0, 1, len(a)); L, Rr = .058 + .040*h**.8, .058 + .066*h**.9; z = np.r_[a, b]; x0 = c.X[z, 0].copy(); to = np.r_[L, -Rr]
        zs = np.linspace(.30, -.05, 176)
        def front(t):          # where the layer below lies at that place, seen from the front
            y = c.X[z, 1]; Q = np.stack([np.repeat(t[:, None], 176, 1), np.repeat(y[:, None], 176, 1), np.repeat(zs[None], len(t), 0)], -1).reshape(-1, 3); d = s(Q).reshape(len(t), 176) < p.get('lie', .016); q = np.where(d.any(1), zs[d.argmax(1)], .08)
            from scipy.ndimage import gaussian_filter1d as gf; m = len(a); return np.r_[gf(np.maximum.accumulate(q[:m][::-1])[::-1]*.5 + q[:m]*.5, 3, mode='nearest'), gf(np.maximum.accumulate(q[m:][::-1])[::-1]*.5 + q[m:]*.5, 3, mode='nearest')]
        def led(t, k): P = c.X[z].copy(); P[:, 0] = t; P[:, 2] = front(t); return z, P, np.tile([k, 0, k*.6], (len(z), 1))
        for q in np.linspace(.08, 1, 14): pins(led(x0 + (to - x0)*q, .10), cuffs(0, .02)); c.step(s, .07, damp=3, vmax=1.2)
        for _ in range(8): pins(led(to, .02), cuffs(0, .02)); c.step(s, .15, damp=1.8)
        c.step(s, .3, damp=6)
    if variant == 'tuck': c.pin = np.zeros(0, 'i8'); T.tuck(B, c)
    if variant == 'hang':
        import garments_hang as H
        H.hang_top(c)
    e = np.linalg.norm(c.X[c.T[:, 1]] - c.X[c.T[:, 0]], axis=1)/np.linalg.norm(c.U[:, 1] - c.U[:, 0], axis=1); log(f'{gid} {variant} {len(X)} verts {len(c.T)} tris {time.time()-t:.0f}s inside {(s(c.X) < 0).sum()} stretch {np.percentile(e, [1, 50, 99]).round(3)} speed {np.abs(c.V).max():.2f}'); return c, uv
def make(job):
    gid, v = job; B = C.Body(); sew = Sewn(spec, params(B, gid), h=KIND[gid]['h']); r = os.path.join(C.CACHE, f'{gid}.regular.npz'); st = np.load(r)['X'] if v != 'regular' and os.path.exists(r) else None; c, uv = drape(B, gid, sew, params(B, gid, v if v in FITS else 'regular'), v, log=lambda m: print(m, flush=True), start=st if st is not None and len(st) == sew.nw else None); np.savez_compressed(os.path.join(C.CACHE, f'{gid}.{v}.npz'), X=c.X, uv=uv)
    col = np.array([[.42, .30, .24], [.36, .25, .20]] if 'tail' not in KIND[gid]['cut'] else [[.55, .57, .60], [.50, .52, .55]])[sew.part]; W.shot(os.path.join(C.CACHE, f'{gid}.{v}.png'), ([] if v == 'hang' else [(B.v, B.f, np.array([.72, .70, .67]))]) + [(c.X, sew.T, col)], y=(.72, 1.62), h=800, xw=.9)
if __name__ == '__main__':
    from multiprocessing import Pool
    gid = sys.argv[1]; v = sys.argv[2:] or [*FITS, 'open', *(['tuck'] if 'tail' in KIND[gid]['cut'] else []), 'hang']; B = C.Body(); [arm_sdf(B, k, N) for k in range(N + 1)]; under(B); under(B, tee='relaxed'); under(B, 'top')
    if len(v) == 1: make((gid, v[0]))
    else:
        with Pool(3) as q: [make((gid, 'regular'))] if 'regular' in v else 0; q.map(make, [(gid, f) for f in v if f != 'regular'], chunksize=1)
