"""python garments_build_trousers.py <id>  -> finished trousers GLB from the cached drapes"""
import os, sys, numpy as np
import garments_core as C, garments_trousers as G, garments_finish as F, garments_catalog as K, garments_atlas as A, garments_wash as WA
from garments_pattern import Sewn, bez, curve
def disc(g, panel, at, r, hh, slot='hardware', seg=16):
    """A small turned metal piece such as a button."""
    loc = g.locate(panel, np.array([at])); th = np.linspace(0, 2*np.pi, seg+1); r, hh = np.array(r), np.array(hh); X = {}; m, n = len(r), seg+1
    for k in g.names:
        P, N = g.at(k, loc); a = np.cross(N[0], [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(N[0], a); X[k] = (P[0] + hh[:, None, None]*N[0] + r[:, None, None]*(np.cos(th)[None, :, None]*a + np.sin(th)[None, :, None]*b)).reshape(-1, 3)
    i = np.arange(m*n).reshape(m, n); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); g.parts.append(F.Part(slot, X, np.zeros((m*n, 2)), np.r_[q[:, :3], q[:, [0, 2, 3]]], g.fresh(m*n)))
def finish(sew, uv, V, p, kind='wide'):
    """kind: wide (five-pocket denim), shorts (the same, cut off below the knee), trousers (slant pockets, welts behind, a pleat), cargo (slant pockets, big side pockets, knee darts)"""
    g = F.Garment(sew, uv, V); g.cloth(['main', 'main']); legs = ('FL', 'FR', 'BL', 'BR'); top = G.WAIST - p['band']; w = p['waist']; jean = kind in ('wide', 'shorts'); smart = kind == 'trousers'
    for q in legs:
        W_ = 'W' + q; m = (1 if q[1] == 'L' else -1) * (1 if q[0] == 'F' else -1); M = np.array([m, 1.]); back = q[0] == 'B'; sd = np.abs(uv[sew.idx[q]['side']]); sd = sd[np.argsort(sd[:, 1])]; side = lambda y: np.interp(y, sd[:, 1], sd[:, 0])
        g.hem(q, 'hem', 'main', depth=.016 if jean else .024, thick=.003)
        if not smart: g.ribbon(q, g.edge_offset(q, 'hem', .013 if jean else .020))
        for e, ds in () if smart else (('side', (.0025, .0085) if back else (.0025,)), ('ins', (.0025,)), ('cen', (.0025, .0085) if back else (.0025,))): [g.ribbon(q, g.edge_offset(q, e, d)) for d in ds]
        g.hem(W_, 'top', 'main', depth=p['band'] - .004, thick=.0045)
        if not smart: g.ribbon(W_, g.edge_offset(W_, 'top', .003)); g.ribbon(W_, g.edge_offset(W_, 'bot', .003))
        if not back and jean:             # scoop pocket with the opening as a dark welt
            sc = bez([w*.44, top - .002], [w*.47, top - .055], [w*.62, top - .078], [w + .012, top - .083], 26); g.ribbon(q, (sc + [.0012, .0012])*M, width=.0030, slot='main', lift=.0010, col=.55)
            for d in (.002, .008): g.ribbon(q, (sc - [d*.6, d])*M)
        elif not back:                    # slant pocket
            y = top - .165; sl = np.array([[w*.70, top - .003], [side(y) - .002, y]]); g.ribbon(q, (sl + [.0014, .0004])*M, width=.0030, slot='main', lift=.0010, col=.5)
            for d in (.0025,) if smart else (.0025, .0085): g.ribbon(q, (sl - [d, d*.4])*M)
            if smart: pl = curve([w*.46, top - .001], [w*.462, top - .06], [w*.468, top - .13], n=8); g.ribbon(q, pl*M, width=.0024, slot='main', lift=.0010, col=.5)      # a single pleat
        elif jean:                        # patch pocket and yoke
            X, Y = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(0, 1, 13)); cx, cy = w*.52, top - .072; g.patch(q, np.stack([cx + X*(.076 - .008*Y), cy - Y*(.142 + .020*(1 - np.abs(X)))], -1)*M)
            for d in (0, .006): g.ribbon(q, (np.array([[.003, top - .062], [w + .008, top - .030]]) - [0, d])*M)
        else:
            cx, cy = w*.52, top - .085
            for a_, b_, li in ((0, .006, .0022), (.0085, .0145, .0022)) if smart else ((0, .052, .0030),):      # double welt, or a flap
                X, Y = np.meshgrid(np.linspace(-.066, .066, 14), np.linspace(a_, b_, 4 if smart else 7)); g.patch(q, np.stack([cx + X, cy - Y], -1)*M, lift=li, stitch=() if smart else (.0025, .0085))
            if smart: g.ribbon(q, np.array([[cx - .066, cy - .0072], [cx + .066, cy - .0072]])*M, width=.0030, slot='main', lift=.0012, col=.25); disc(g, q, (np.array([cx, cy - .024])*M).tolist(), [0, .0045, .0062, .0068, .0068], [.0016, .0016, .0024, .0014, 0], slot='button')
        if kind == 'cargo':               # a pocket across the side seam: each panel has one half, the seam reads as the pleat
            y1, y0, wd = .640, .415, .098 if not back else .092; n = 9
            def half(ya, yb, wi, rows): X, Y = np.meshgrid(np.linspace(0, 1, n), np.linspace(ya, yb, rows)); return np.stack([side(Y) - .0008 - X*wi, Y], -1)*M
            g.patch(q, half(y1, y0, wd, 18), lift=.0050, stitch=(.0025, .0085)); g.patch(q, half(y1 + .016, y1 - .052, wd + .004, 7), lift=.0082, stitch=(.0025, .0085))
            disc(g, q, ((np.array([side(y1 - .034) - wd*.72, y1 - .034]))*M).tolist(), [0, .0045, .0064, .0070, .0070], [.0096, .0096, .0104, .0094, .0080], slot='button')
            if not back: [g.ribbon(q, (np.array([[side(y) - .004, y], [side(y) - .060, y - .006]]))*M) for y in (.545 - .165, .512 - .165)]
        l = g.uv[sew.idx[W_]['bot']][:, 0].max()
        for x in [.30 if back else .28] + ([.03] if q == 'BL' else []):
            x = (x if q in ('FL', 'BR') else 1 - x)*l; X, Y = np.meshgrid(np.linspace(-.0055, .0055, 4), np.linspace(.0015, p['band'] - .0015, 9)); g.patch(W_, np.stack([np.clip(x + X, .001, l - .001), Y], -1), lift=.0042, stitch=() if smart else (.0020,))
    fl = curve([.034, top - .001], [.034, top - .085], [.028, top - .108], [.012, top - .122], [.002, top - .126], n=8)
    for d in (0,) if smart else (0, .006): g.ribbon('FL', fl - [d, 0])
    disc(g, 'WFL', [.014, p['band']*.5], [0, .0045, .0075, .0085, .0085], [.0042, .0044, .0036, .0026, 0], slot='hardware' if jean else 'button'); return g
def layout(sew, uv, p):
    """frontL and frontR as the viewer sees the front, backL and backR as seen from behind. Waistbands are joined above their leg."""
    I, M = {}, {}; top = G.WAIST - p['band']
    for n, q in (('frontL', 'FR'), ('frontR', 'FL'), ('backL', 'BL'), ('backR', 'BR')):
        E = lambda e: uv[sew.idx[q][e]]; t = E('top'); l = np.ptp(uv[sew.idx['W' + q]['bot']][:, 0]); a, b = t[t[:, 0].argmin()], t[t[:, 0].argmax()]
        I[n] = {q: A.same, 'W' + q: (lambda a, b, l: lambda z: np.c_[a[0] + (b[0] - a[0])*np.asarray(z)[:, 0]/l, a[1] + (b[1] - a[1])*np.asarray(z)[:, 0]/l + np.asarray(z)[:, 1]])(a, b, l)}
        side, ins, cen = E('side'), E('ins'), E('cen'); hi = lambda z: z[z[:, 1].argmax()]; lo = lambda z: z[z[:, 1].argmin()]; kn = lambda z: z[np.abs(z[:, 1] - .50).argmin()]; up = np.array([0, p['band']])
        M[n] = dict(waistOut=hi(side) + up, waistIn=hi(cen) + up, crotch=lo(cen), kneeIn=kn(ins), hemIn=lo(ins), hemOut=lo(side), kneeOut=kn(side))
    return A.Layout(sew, uv, I, [['frontL', 'frontR', 'backL', 'backR']], M)
LOOKS = {'cargo-olive': {'button': dict(hex='#3b3d2e', fabric='acetate', rough=.45)}, 'trousers-taupe': {'button': dict(hex='#4a4137', fabric='acetate', rough=.38), 'stitch': dict(tint=.86)}}
if __name__ == '__main__':
    gid = sys.argv[1]; B = C.Body(); kind, fab = G.KIND[gid]; p = G.params(B, kind); sew = Sewn(G.spec, p, h=G.mesh_h(gid)); V = {}; names = ['regular', *[v for v in G.variants(gid) if v != 'regular' and os.path.exists(os.path.join(C.CACHE, f'{gid}.{v}.npz'))]]
    for k in names: d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); V[k] = d['X']; uv = d['uv'] if k == 'regular' else uv
    lay = layout(sew, uv, p); looks = dict(LOOKS.get(gid, {}))
    if K.CAT[gid]['fabric'] == 'denim': looks['main'] = dict(wash=WA.trousers(lay, gid, p))
    F.export(gid, finish(sew, uv, V, p, kind), B, looks=looks, layout=lay); K.publish(gid, [k for k in ('break', 'hang') if k in names], [f for f in K.FITS5 if f in names], gsm=round(fab.density*1000))
