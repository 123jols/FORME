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
def finish(sew, uv, V, p):
    g = F.Garment(sew, uv, V); g.cloth(['main', 'main']); legs = ('FL', 'FR', 'BL', 'BR'); top = G.WAIST - p['band']; w = p['waist']
    for q in legs:
        W_ = 'W' + q; m = (1 if q[1] == 'L' else -1) * (1 if q[0] == 'F' else -1); M = np.array([m, 1.]); back = q[0] == 'B'
        g.hem(q, 'hem', 'main', depth=.016, thick=.003); g.ribbon(q, g.edge_offset(q, 'hem', .013))
        for e, ds in (('side', (.0025, .0085) if back else (.0025,)), ('ins', (.0025,)), ('cen', (.0025, .0085) if back else (.0025,))): [g.ribbon(q, g.edge_offset(q, e, d)) for d in ds]
        g.hem(W_, 'top', 'main', depth=p['band'] - .004, thick=.0045); g.ribbon(W_, g.edge_offset(W_, 'top', .003)); g.ribbon(W_, g.edge_offset(W_, 'bot', .003))
        if not back:             # scoop pocket with the opening as a dark welt
            sc = bez([w*.44, top - .002], [w*.47, top - .055], [w*.62, top - .078], [w + .012, top - .083], 26); g.ribbon(q, (sc + [.0012, .0012])*M, width=.0030, slot='main', lift=.0010, col=.55)
            for d in (.002, .008): g.ribbon(q, (sc - [d*.6, d])*M)
        else:                    # patch pocket and yoke
            X, Y = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(0, 1, 13)); cx, cy = w*.52, top - .072; g.patch(q, np.stack([cx + X*(.072 - .008*Y), cy - Y*(.135 + .020*(1 - np.abs(X)))], -1)*M)
            for d in (0, .006): g.ribbon(q, (np.array([[.003, top - .062], [w + .008, top - .030]]) - [0, d])*M)
        l = g.uv[sew.idx[W_]['bot']][:, 0].max()
        for x in [.30 if back else .28] + ([.03] if q == 'BL' else []):
            x = (x if q in ('FL', 'BR') else 1 - x)*l; X, Y = np.meshgrid(np.linspace(-.0055, .0055, 4), np.linspace(.0015, p['band'] - .0015, 9)); g.patch(W_, np.stack([np.clip(x + X, .001, l - .001), Y], -1), lift=.0042, stitch=(.0020,))
    fl = curve([.034, top - .001], [.034, top - .085], [.028, top - .108], [.012, top - .122], [.002, top - .126], n=8)
    for d in (0, .006): g.ribbon('FL', fl - [d, 0])
    disc(g, 'WFL', [.014, p['band']*.5], [0, .0045, .0075, .0085, .0085], [.0042, .0044, .0036, .0026, 0]); return g
def layout(sew, uv, p):
    """frontL and frontR as the viewer sees the front, backL and backR as seen from behind. Waistbands are joined above their leg."""
    I, M = {}, {}; top = G.WAIST - p['band']
    for n, q in (('frontL', 'FR'), ('frontR', 'FL'), ('backL', 'BL'), ('backR', 'BR')):
        E = lambda e: uv[sew.idx[q][e]]; t = E('top'); l = np.ptp(uv[sew.idx['W' + q]['bot']][:, 0]); a, b = t[t[:, 0].argmin()], t[t[:, 0].argmax()]
        I[n] = {q: A.same, 'W' + q: (lambda a, b, l: lambda z: np.c_[a[0] + (b[0] - a[0])*np.asarray(z)[:, 0]/l, a[1] + (b[1] - a[1])*np.asarray(z)[:, 0]/l + np.asarray(z)[:, 1]])(a, b, l)}
        side, ins, cen = E('side'), E('ins'), E('cen'); hi = lambda z: z[z[:, 1].argmax()]; lo = lambda z: z[z[:, 1].argmin()]; kn = lambda z: z[np.abs(z[:, 1] - .50).argmin()]; up = np.array([0, p['band']])
        M[n] = dict(waistOut=hi(side) + up, waistIn=hi(cen) + up, crotch=lo(cen), kneeIn=kn(ins), hemIn=lo(ins), hemOut=lo(side), kneeOut=kn(side))
    return A.Layout(sew, uv, I, [['frontL', 'frontR', 'backL', 'backR']], M)
if __name__ == '__main__':
    gid = sys.argv[1]; B = C.Body(); kind, _ = G.KIND[gid]; p = G.params(B, kind); sew = Sewn(G.spec, p, h=G.H_); V = {}
    for k in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'break', 'hang'): d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); V[k] = d['X']; uv = d['uv'] if k == 'regular' else uv
    lay = layout(sew, uv, p); wash = WA.trousers(lay, gid, p); F.export(gid, finish(sew, uv, V, p), B, looks={'main': dict(wash=wash)}, layout=lay); K.publish(gid, ['break', 'hang'], gsm=420)
