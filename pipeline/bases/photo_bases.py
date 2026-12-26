"""A frozen copy of the garments_*.py modules lies beside this file, because src/ is being worked on.
Plain base shapes that carry the user's own photo (docs/TRY_ON_PLAN.md A2): no pocket, button, thread or wash of their own, because the photo shows those.
bash ../bases/build.sh photo_bases.py drape <id> [variant...] ; python photo_bases.py build <id>   -> public/assets/bases/<id>.{glb,hides.bin,photo.json}, listed in src/three/photo/bases.ts
Uses the garments pipeline as it is and writes nothing of its files. Every variant is a morph on one mesh, `len_*` and `arm_*` too, so the shape follows the proportions of the photo.
"""
import os, sys, time
import numpy as np
import garments_core as C, garments_tops as T, garments_jackets as G, garments_trousers as TR, garments_finish as F, garments_atlas as A, garments_collar as L, garments_build_shirts as BS, garments_build_tee as BT, garments_build_trousers as BR
from garments_pattern import Sewn
FITS = T.FITS; add = lambda **k: (lambda p: [p.__setitem__(a, p[a] + b) for a, b in k.items()])
# ---- what each base is cut from ----
G.KIND['base-shirt-long'] = dict(cut=dict(G.SHIRT, slen=.470, sop=.300, cuffh=.054, cuffk=.95, vopen=.020, vlen=.070), fab=G.SHIRTING, h=.0126, facing=40, face=.034, over='top', gap=.0075, collar=dict(stand=.028, low=.55, rise=.05, fall=.050, point=.026, pointw=.060, slant=-.004, roll=.0028, thick=.0024))
_short = {k: v for k, v in dict(G.SHIRT, hw=.300, hemw=.296, sh=.270, len=.700, slen=.205, sop=.430, sw=.510, cuffh=.030, cuffk=.995, cuffat=-.225, hold=.12, vopen=.020, vlen=.070).items() if k not in ('tail', 'taildrop')}      # boxy, straight hem, plain turned-up sleeve ends
G.KIND['base-shirt-short'] = dict(G.KIND['base-shirt-long'], cut=_short)
JACKET = [C.Fabric(.45, 1000, 600, 150, 1.6e-5, .0045, .35), C.Fabric(.70, 1700, 1300, 450, 1.1e-4, .0055, .35)]
G.KIND['base-jacket'] = dict(cut=dict(hw=.312, hemw=.312, sh=.272, len=.690, top=1.492, slope=.052, neck=(.088, .080, .018), arm=.260, sw=.530, sop=.335, slen=.462, cap=.098, off=.060, cuffh=.040, cuffk=.97), fab=JACKET, h=.0135, collar=dict(stand=.022, low=.35, fall=.058, point=.018, slant=-.004))
def crew(B, fit='regular', **k): i = FITS.index(fit) - 1; return T.tee_params(B, fit, len=.690 + .012*i, hw=.272 + .020*i, hemw=.256 + .020*i, sh=.232 + .015*i, sw=.420 + .020*i, slen=.560 + .004*i, sop=.225 + .014*i, cap=.112, **k)
T.KIND['base-tee'] = (T.tee_spec, lambda B, fit='regular': T.tee_params(B, fit), [T.JERSEY, T.RIB], .0096)
FLEECE = C.Fabric(.34, 560, 380, 45, 5.0e-6, .0042, .45)
T.KIND['base-crew-long'] = (T.tee_spec, crew, [FLEECE, T.RIB], .0105)
_params = TR.params
CUT = {'straight': dict(waist=.209, hip=.246, crotch=.782, fork=(.052, .092), knee=.128, hem=.114, hemy=.010, band=.038, bandk=.985, stack=.30), 'shorts': dict(waist=.209, hip=.246, crotch=.782, fork=(.052, .092), knee=.140, hem=.140, hemy=.455, ky=.60, kh=.04, band=.038, bandk=.985, stack=0.)}
def trouser_params(B, kind='wide', fit='regular', **k):
    if kind not in CUT: return _params(B, kind, fit, **k)
    p = _params(B, 'wide', fit); w = _params(B, 'wide', 'regular'); c = dict(CUT[kind]); [c.__setitem__(a, c[a] + p[a] - w[a]) for a in ('waist', 'hip', 'knee', 'hem', 'crotch', 'hemy')]; p.update(c); p.update(k); return p
TR.params = trouser_params; TWILL = C.Fabric(.32, 760, 340, 110, 3.0e-5, .0038, .3); TR.KIND.update({'base-trousers': ('straight', TR.DENIM), 'base-shorts': ('shorts', TWILL)})
# ---- other proportions: pattern changes that become morphs ----
VAR = {'base-shirt-long': dict(len_short=add(len=-.13), len_long=add(len=.14), arm_short=add(slen=-.10), arm_long=add(slen=.10), len_even=add(tail=-.056, taildrop=-.020)), 'base-shirt-short': dict(len_short=add(len=-.13), len_long=add(len=.12), arm_short=add(slen=-.05), arm_long=add(slen=.10)), 'base-jacket': dict(len_short=add(len=-.15), len_long=add(len=.30), arm_short=add(slen=-.10), arm_long=add(slen=.10)),
 'base-tee': dict(len_short=add(len=-.13), len_long=add(len=.15), arm_short=add(slen=-.07), arm_long=add(slen=.13)), 'base-crew-long': dict(len_short=add(len=-.13), len_long=add(len=.14), arm_short=add(slen=-.12), arm_long=add(slen=.10)),
 'base-trousers': dict(leg_slim=add(hip=-.008, knee=-.036, hem=-.040, hemy=.030, stack=-.25), leg_wide=add(knee=.026, hem=.052, stack=-.1), leg_baggy=add(hip=.028, knee=.040, hem=.058, hemy=-.055, stack=.45), len_short=add(hemy=.16, stack=-.3)), 'base-shorts': dict(leg_slim=add(knee=-.018, hem=-.020), leg_wide=add(knee=.030, hem=.034), len_short=add(hemy=.12))}
RAIL = {'base-trousers': ['leg_wide_hang', 'leg_baggy_hang'], **{g: ['hang_flat'] for g in ('base-shirt-long', 'base-shirt-short', 'base-tee', 'base-crew-long', 'base-jacket')}}     # a cut that hangs differently than the plain one does: src/ai/fit/bases.ts railMorph()
NAMES = lambda gid: ['regular', *(f for f in FITS if f != 'regular'), *VAR.get(gid, {}), 'hang', *RAIL.get(gid, [])]
def sewn(B, gid):
    if gid in G.KIND: return Sewn(G.spec, G.params(B, gid), h=G.KIND[gid]['h'])
    if gid in T.KIND: s, p, _, h = T.KIND[gid]; return Sewn(s, p(B), h=h)
    return Sewn(TR.spec, TR.params(B, TR.KIND[gid][0]), h=TR.H_)
def hang_open(c, band, a=.160, b=.098, **floor):
    """On the rail in the shape of the photo: the waistband keeps the open oval that a photographed pair shows, and the legs fall from it, no longer resting on a shoe. Pressed flat at the clips instead, a waist looks a third wider and every tube below turns its narrow side to the front."""
    import garments_hang as H; X = c.X = c.X.copy(); c.V[:] = 0; P = X[band].copy(); m = (P.max(0) + P.min(0))/2; h = (P.max(0) - P.min(0))/2; P[:, 0] = (P[:, 0] - m[0])*a/h[0]; P[:, 2] = m[2] + (P[:, 2] - m[2])*b/h[2]
    P0 = X[band].copy()
    for t in np.linspace(.125, 1, 8): c.pin, c.pinx, c.pink = band, P0 + (P - P0)*t, np.full((len(band), 3), .2); c.step(H.EMPTY, .06, damp=5, vmax=.8, **floor)
    c.step(H.EMPTY, 1.6, damp=3, vmax=1., **floor); c.step(H.EMPTY, .9, damp=8, **floor); return c
def lay_flat(c, sew):
    """A top as it lies in a photo: on the hanger it stays as round as the body it came off, a third narrower than its own pattern. Every place of the trunk is led to where the flat pattern has it, front over back; the sleeves only lose their depth."""
    import garments_hang as H; h = H.hanger(); n = len(c.X); c.X = c.X.copy(); c.V[:] = 0; to = np.full(n, np.nan); z = np.zeros(n); k = np.zeros(n)
    for q in ('front', 'frontL', 'frontR', 'back'):
        if q not in sew.off: continue
        a, b, _ = sew.off[q]; w = sew.weld[a:b]; s = -1 if q == 'back' else 1; u = sew.uv[a:b, 0]; m = np.abs(u).max(); r = np.isnan(to[w]); to[w] = np.where(r, s*u*.985, to[w]); np.add.at(z, w, s*.024*np.sqrt(np.maximum(0, 1 - (u/m)**2))); np.add.at(k, w, 1)
    t = ~np.isnan(to); z[t] /= np.maximum(1, k[t]); P0 = c.X.copy(); zs = np.where(t, H.WZ + z, H.WZ + (P0[:, 2] - H.WZ)*.35); x1 = np.where(t, to, P0[:, 0])
    # The sleeve moves out with the seam it hangs from.
    arm = np.flatnonzero(~t); far = P0[:, 0].copy(); push = np.zeros(n); side = np.sign(far); seam = np.intersect1d(np.flatnonzero(t), sew.panel_w('sleeveL', 'sleeveR'))
    for s in (-1, 1): i = seam[P0[seam, 0]*s > 0]; push[side == s] = (to[i] - P0[i, 0]).mean()
    x1[arm] += push[arm]
    for q in np.linspace(.1, 1, 14):
        c.pin = np.arange(n); c.pinx = np.c_[P0[:, 0] + (x1 - P0[:, 0])*q, P0[:, 1], P0[:, 2] + (zs - P0[:, 2])*q]; kx = np.where(t, .03, .004); kx[np.abs(P0[:, 0]) < .075] *= .3; c.pink = np.c_[kx, 0*kx, np.full(n, .02)]; c.step(h, .09, damp=5, vmax=1., mu=.3)
    c.pink[:, 0] = np.where(t, .004, 0); c.pink[:, 2] = np.where(t, .002, .001); c.step(h, 1.2, damp=2.5, vmax=1., mu=.5); c.step(h, .6, damp=7, mu=.6); return c
def drape(job):
    gid, v = job; B = C.Body(); sew = sewn(B, gid); path = lambda n: os.path.join(C.CACHE, f'{gid}.{n}.npz'); st = np.load(path('regular'))['X'] if v != 'regular' else None; fit = v if v in FITS else 'regular'; log = lambda m: print(gid, v, m, flush=True); ch = VAR.get(gid, {}).get(v.removesuffix('_hang')); rail = 'hang' in v
    if v.endswith('_hang'): st = np.load(path(v.removesuffix('_hang')))['X']
    if v == 'hang_flat':
        st = np.load(path('hang'))['X']; par = G.params(B, gid) if gid in G.KIND else T.KIND[gid][1](B); fabs = G.KIND[gid]['fab'] if gid in G.KIND else T.KIND[gid][2]; uv = sew.size(par); c = C.Cloth(st.copy(), sew.T, T.slack(sew, uv, .3), sew.part, fabs); c.selfr = min(.007, sew.h*.8); lay_flat(c, sew)
    elif gid in G.KIND:
        p = G.params(B, gid, fit); arm = p['slen']; ch and ch(p); p['cuffat'] = p.get('cuffat', .022) + (p['slen'] - arm)*(.92 if p['slen'] < arm or arm < .3 else .25); c, uv = G.drape(B, gid, sew, p, 'fitted' if ch else v, log=log, start=st)
    elif gid in T.KIND:
        _, par, fabs, _ = T.KIND[gid]; p = par(B, fit); ch and ch(p); c, uv = T.drape_top(B, sew, p, fabs, start=st, amt=.3 if v == 'hang' else 1., over=None if v == 'hang' else T.under(B, 'top'), log=log)
        if v == 'hang': import garments_hang as H; H.hang_top(c)
    else:
        kind, fab = TR.KIND[gid]; p = TR.params(B, kind, fit); ch and ch(p); c, uv = TR.drape(B, sew, p, [fab, TR.BAND], log=log, start=st, amt=0. if v == 'hang' else 1.)
        if rail: hang_open(c, sew.panel_w('WFL', 'WFR', 'WBL', 'WBR'), **(dict(floor=-.015, mu=.35) if 'baggy' in v else {}))      # legs that are too long pile up at the hem in the photo; hanging free they would be straight
    np.savez_compressed(path(v), X=c.X, uv=uv); import garments_view as W; W.shot(os.path.join(C.CACHE, f'{gid}.{v}.png'), ([] if rail else [(B.v, B.f, np.array([.72, .70, .67]))]) + [(c.X, sew.T, np.array([.50, .54, .60]))], y=(-.05, 1.1) if gid in TR.KIND else (.60, 1.62), h=700, xw=.62 if gid in TR.KIND else .9)
# ---- finishing: hems, collar and placket only ----
def shirt(gid, sew, uv, V, p, B, jacket=False):
    g = F.Garment(sew, uv, V); g.cloth(['main']*2); top, hem = p['top'] - p['neck'][1], p['top'] - p['len']
    for q in ('frontL', 'frontR', 'back'): g.hem(q, 'hem', 'main', depth=.012, thick=.0032 if jacket else .0022)
    for q in ('cuffL', 'cuffR'): g.hem(q, 'bot', 'main', depth=p['cuffh'] - .004, thick=.0040)
    g.hem('frontR', 'zip', 'main', depth=.026, thick=.0020); BS.placket(g, top, hem); L.add(g, L.neckline(sew, ('frontL', 'neck'), ('back', 'neck'), ('frontR', 'neck')), sew.panel_w('frontL', 'frontR', 'back', 'sleeveL', 'sleeveR'), G.KIND[gid]['collar'], stitch=(.0045,), body=G.arm_sdf(B, 0, G.N)); return g
def shirt_layout(sew, uv, p, g):
    I = dict(front=dict(frontL=A.same, frontR=A.same), back=dict(back=A.same)); M = {n: A.body_marks(sew, uv, I[n]) for n in I}
    for n, q in (('sleeveL', 'sleeveR'), ('sleeveR', 'sleeveL')): c = 'cuff' + q[-1]; l = np.ptp(uv[sew.idx[c]['bot']][:, 0]); e = uv[sew.idx[q]['cuff']]; f = A.strip(e[:, 0].min(), e[:, 0].max(), l, e[0, 1] - p['cuffh']); I[n] = {q: A.same, c: f}; M[n] = A.sleeve_marks(sew, uv, q, (c, f))
    I['collar'] = {}; I['collar']['collar'], M['collar'] = L.island(g); return A.Layout(sew, uv, I, [['front', 'back'], ['sleeveL', 'sleeveR'], ['collar']], M)
def crewneck(sew, uv, V):
    g = F.Garment(sew, uv, V); g.cloth(['main', 'rib']); [g.hem(q, e, 'main') for q, e in (('front', 'hem'), ('back', 'hem'), ('sleeveL', 'cuff'), ('sleeveR', 'cuff'))]; [g.hem(q, 'top', 'rib', depth=.012) for q in ('ribF', 'ribB')]; return g
def trousers(sew, uv, V, p):
    g = F.Garment(sew, uv, V); g.cloth(['main', 'main'])
    for q in ('FL', 'FR', 'BL', 'BR'): g.hem(q, 'hem', 'main', depth=.016, thick=.003); g.hem('W' + q, 'top', 'main', depth=p['band'] - .004, thick=.0045)
    return g
def build(gid):
    B = C.Body(); sew = sewn(B, gid); V = {}; names = [v for v in NAMES(gid) if os.path.exists(os.path.join(C.CACHE, f'{gid}.{v}.npz'))]
    for k in names: d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); uv = d['uv'] if k == 'regular' else uv; V[k] = F.tidy(d['X'], sew.T, [sew.w_ids('frontL', 'zip'), sew.w_ids('frontR', 'zip')], sigma=2.5, reach=6) if gid in G.KIND else d['X']
    if gid in TR.KIND:      # a photographed pair often stands with its legs apart; on the rail they may do so too
        X = V['regular']; d = np.maximum(0, .79 - X[:, 1]); s = np.zeros(len(X)); s[sew.panel_w('FL', 'BL')] = 1; s[sew.panel_w('FR', 'BR')] = -1; V['hang_splay'] = X + np.c_[.1*s*d*d/(d + .05), 0*d, 0*d]
    if 'hang_flat' in V:    # both are kept as a change of the plain one, and photographed sleeves lie at any angle: 20 degrees further out at 1
        X = V['regular']; Y = V['hang_flat'].copy(); V['hang_flat'] = X + Y - V['hang']; d = np.zeros_like(X); body = sew.panel_w(*[q for q in ('front', 'frontL', 'frontR', 'back') if q in sew.off])
        for q, s in (('sleeveL', 1), ('sleeveR', -1)):
            i = np.setdiff1d(sew.panel_w(q, *[c for c in ('cuff' + q[-1],) if c in sew.off]), body); seam = np.intersect1d(sew.panel_w(q), body); s = np.sign(Y[seam, 0].mean()); top = Y[seam[np.argsort(-Y[seam, 1])[:6]]].mean(0)
            from scipy.spatial import cKDTree
            t = np.clip(cKDTree(Y[seam]).query(Y[i])[0]/.09, 0, 1); a = s*np.radians(20)*t*t*(3 - 2*t); p = Y[i] - top; d[i] = np.c_[p[:, 0]*np.cos(a) - p[:, 1]*np.sin(a) - p[:, 0], p[:, 0]*np.sin(a) + p[:, 1]*np.cos(a) - p[:, 1], 0*a]
        V['hang_arms'] = X + d
    if gid not in TR.KIND:      # steps of a quarter of a millimetre: finer ones only make the file larger than allowed
        for k in V: V[k] = V[k] if k == 'regular' or k in FITS else V['regular'] + np.round((V[k] - V['regular'])*4096)/4096
    if gid in G.KIND: p = G.params(B, gid); g = shirt(gid, sew, uv, V, p, B, gid == 'base-jacket'); lay = shirt_layout(sew, uv, p, g)
    elif gid in T.KIND: g = crewneck(sew, uv, V); lay = BT.layout(sew, uv)
    else: p = TR.params(B, TR.KIND[gid][0]); g = trousers(sew, uv, V, p); lay = BR.layout(sew, uv, p)
    g.parts = [q for q in g.parts if q.slot in ('main', 'rib')]
    out = os.path.join(F.ASSETS, 'bases'); os.makedirs(out, exist_ok=True); keep = F.ASSETS; tmp = os.path.join(C.OUT, 'bases'); F.ASSETS = tmp     # export() writes to <ASSETS>/garments, which belongs to the catalogue
    try: F.export(gid, g, B, layout=lay)
    finally: F.ASSETS = keep
    import shutil
    for e in ('.glb', '.hides.bin', '.photo.json'): shutil.copyfile(os.path.join(tmp, 'garments', gid + e), os.path.join(out, gid + e))
if __name__ == '__main__':
    what, gid = sys.argv[1:3]
    if what == 'build': build(gid)
    else:
        from multiprocessing import Pool
        v = sys.argv[3:] or NAMES(gid); B = C.Body()
        if gid in G.KIND: [G.arm_sdf(B, k, G.N) for k in range(G.N + 1)]; G.under(B); G.under(B, 'top')
        elif gid in T.KIND: [T.arm_sdf(B, k) for k in range(7)]; T.under(B, 'top')
        else: TR.shoe_sdf(B)
        if 'regular' in v: drape((gid, 'regular'))
        for r in ([(gid, k) for k in v if k != 'regular' and k not in RAIL.get(gid, [])], [(gid, k) for k in v if k in RAIL.get(gid, [])]):
            if r:
                with Pool(min(3, len(r))) as q: q.map(drape, r, chunksize=1)
