"""python garments_build_jackets.py <id>  -> finished jacket GLB from the cached drapes"""
import os, sys, numpy as np
import garments_core as C, garments_collar as L, garments_jackets as G, garments_finish as F, garments_catalog as K
from garments_pattern import Sewn
def seg(a, b, n=2): return np.linspace(a, b, n)
def welt(g, panel, a, b, h=.013, lift=.0022):
    """Bound pocket opening from a to b: a raised lip with a dark slit above it."""
    a, b = np.array(a), np.array(b); t = (b - a)/np.linalg.norm(b - a); n = np.array([-t[1], t[0]]); n *= np.sign(n[1]) or 1; L = np.linalg.norm(b - a)
    X, Y = np.meshgrid(np.linspace(0, L, 14), [0, h*.33, h*.67, h]); g.patch(panel, a + X[..., None]*t - Y[..., None]*n, lift=lift, stitch=())
    X, Y = np.meshgrid(np.linspace(0, L, 14), [0, h*.5]); g.patch(panel, a + X[..., None]*t + (Y[..., None] + .002)*n, lift=lift*.8, stitch=())
    g.ribbon(panel, np.array([a, b]) + n*.001, width=.0026, slot='main', lift=.0012, col=.25)
    o = [a - t*.003 - n*(h + .003), b + t*.003 - n*(h + .003), b + t*.003 + n*(h*.5 + .005), a - t*.003 + n*(h*.5 + .005)]; [g.ribbon(panel, np.array(q)) for q in zip(o, o[1:] + o[:1])]
def shirr(g, panel, x0, x1, y0, y1):
    """Elastic run through the band: fine vertical ripples held by rows of stitching."""
    n = int(abs(x1 - x0)/.0023); x = np.linspace(x0, x1, n); y = np.linspace(y0, y1, 5); X, Y = np.meshgrid(x, y); r = .0030 + .0016*np.sin(np.arange(n)*np.pi*.5 + .6*np.sin(np.arange(n)*.7)) + 0*Y; r[0] = r[-1] = .0016
    g.patch(panel, np.stack([X, Y], -1), lift=r.reshape(-1, 1), stitch=(), col=1.)
    for k in (.25, .5, .75): g.ribbon(panel, seg([x0, y0 + (y1 - y0)*k], [x1, y0 + (y1 - y0)*k]), lift=.0044, step=.009)
def zipper(g, sides, tooth=.0050):
    """Dark tape that comes out from under each front edge, with one row of small teeth on its rim."""
    unit = lambda a: a/np.linalg.norm(a, axis=-1, keepdims=True)
    for q, e in sides:
        E = np.asarray(g.edge_offset(q, e, .0008)); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(E, axis=0), axis=1))]; k = int(s[-1]/tooth); at = lambda P, x: np.stack([np.interp(x, s, np.asarray(P)[:, i]) for i in (0, 1)], 1); I = g.edge_offset(q, e, .0120)
        x = np.linspace(0, s[-1], max(8, int(s[-1]/.012))); lo = [g.locate(q, at(P, x)) for P in (E, I)]; y = (np.arange(k) + .5)*tooth; lt = [g.locate(q, at(P, y)) for P in (E, I)]; X, Z = {}, {}
        for v in g.names:
            (A, N), (J, _) = g.at(v, lo[0]), g.at(v, lo[1]); o = unit(A - J); X[v] = np.concatenate([J - N*.0034 + o*.004, A - N*.0026, A + o*.0100 - N*.0014])
            (A, N), (J, _) = g.at(v, lt[0]), g.at(v, lt[1]); o = unit(A - J); ax = unit(np.cross(N, o)); c = A + o*.0088 - N*.0012; Z[v] = np.stack([c + a*.0012*ax + b*.0017*o + N*h for h in (-.0010, .0014) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1).reshape(-1, 3)
        n = len(x); i = np.arange(3*n).reshape(3, n); Q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); g.parts.append(F.Part('main', X, np.stack(np.meshgrid([0, .008, .018], x, indexing='ij'), -1).reshape(-1, 2), np.r_[Q[:, :3], Q[:, [0, 2, 3]]], g.fresh(3*n), np.full(3*n, .30))); g.parts[-1].lined[:] = 0
        f = np.array([[4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]); g.parts.append(F.Part('hardware', Z, np.zeros((8*k, 2)), (f[None] + 8*np.arange(k)[:, None, None]).reshape(-1, 3), g.fresh(8*k)))
def pull(g, panel, at):
    """Slider body with a hanging tab."""
    lo = g.locate(panel, np.array([at, [at[0], at[1] - .01]])); X = {}; box = lambda c, u, w, n, a, b, h: np.array([c + i*a*u + j*b*w + k*h*n for k in (0, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for v in g.names:
        P, N = g.at(v, lo); n = N[0]; w = P[1] - P[0]; w /= np.linalg.norm(w); u = np.cross(n, w); u /= np.linalg.norm(u); c = P[0] + n*.002; X[v] = np.r_[box(c, u, w, n, .0050, .0065, .0040), box(c + n*.0042 + w*.012, u, w, n, .0024, .0130, .0016)]
    f = np.array([[4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]); g.parts.append(F.Part('hardware', X, np.zeros((16, 2)), np.r_[f, f + 8], g.fresh(16)))
def finish(gid, sew, uv, V, p, B):
    g = F.Garment(sew, uv, V); g.cloth(['main']*2)
    top, hem, bh = p['top'], p['top'] - p['len'], p['bandh']
    c = G.KIND[gid].get('collar'); sdf = G.arm_sdf(B, 0, G.N)
    if c: L.add(g, L.neckline(sew, ('frontL', 'neck'), ('back', 'neck'), ('frontR', 'neck')), sew.panel_w('frontL', 'frontR', 'back', 'sleeveL', 'sleeveR'), c, body=sdf)
    for q in ('cuffL', 'cuffR'): g.hem(q, 'bot', 'main', depth=p['cuffh'] - .004, thick=.0050); g.ribbon(q, g.edge_offset(q, 'bot', .004)); g.ribbon(q, g.edge_offset(q, 'top', .003))
    for q in ('bandL', 'bandR', 'bandB'): g.hem(q, 'bot', 'main', depth=bh - .004, thick=.0055); g.ribbon(q, g.edge_offset(q, 'top', .003))
    for q, e in (('frontL', 'zip'), ('frontR', 'zip'), ('bandL', 'e0'), ('bandR', 'e1')): g.hem(q, e, 'main', depth=.045, thick=.0035); g.parts[-1].lined[:] = 0; g.ribbon(q, g.edge_offset(q, e, .0105))
    for q, es in (('frontL', ('arm', 'sh')), ('frontR', ('arm', 'sh')), ('back', ('armL', 'armR', 'shL', 'shR'))): [g.ribbon(q, g.edge_offset(q, e, d)) for e in es for d in ((.0025, .0085) if e.startswith('arm') else (.0025,))]
    l = lambda q: g.uv[sew.idx[q]['bot']][:, 0].max(); a = .085
    shirr(g, 'bandL', l('bandL') - a, l('bandL') - .004, .006, bh - .006); shirr(g, 'bandR', .004, a, .006, bh - .006); shirr(g, 'bandB', .004, a, .006, bh - .006); shirr(g, 'bandB', l('bandB') - a, l('bandB') - .004, .006, bh - .006)
    welt(g, 'frontL', [.078, 1.318], [.200, 1.318])
    for q, m in (('frontL', 1), ('frontR', -1)): welt(g, q, [m*.196, hem + .175], [m*.236, hem + .035], h=.016)
    zipper(g, (('frontL', 'zip'), ('bandL', 'e0'), ('frontR', 'zip'), ('bandR', 'e1'))); pull(g, 'bandL', [.001, bh*.62]); return g
def finish_ribbed(gid, sew, uv, V, p, B):
    """A light shell with knitted collar, cuffs and hem band, a zip and slanted side pockets."""
    g = F.Garment(sew, uv, V); g.cloth(['main', 'rib']); hem, bh = p['top'] - p['len'], p['bandh']; sdf = G.arm_sdf(B, 0, G.N)
    L.neckband(g, L.neckline(sew, ('frontL', 'neck'), ('back', 'neck'), ('frontR', 'neck')), .046, th=.0042, body=sdf, columns=64)
    for q in ('cuffL', 'cuffR'): g.hem(q, 'bot', 'rib', depth=p['cuffh']*.8, thick=.0036)
    for q in ('bandL', 'bandR', 'bandB'): g.hem(q, 'bot', 'rib', depth=bh*.8, thick=.0040)
    for q, e in (('frontL', 'zip'), ('frontR', 'zip'), ('bandL', 'e0'), ('bandR', 'e1')): g.hem(q, e, 'main' if q[0] == 'f' else 'rib', depth=.040, thick=.0028); g.parts[-1].lined[:] = 0
    for q in ('frontL', 'frontR'): g.ribbon(q, g.edge_offset(q, 'zip', .0105))
    for q, es in (('frontL', ('arm', 'sh')), ('frontR', ('arm', 'sh')), ('back', ('armL', 'armR', 'shL', 'shR'))): [g.ribbon(q, g.edge_offset(q, e, .0030)) for e in es]
    for q, m in (('frontL', 1), ('frontR', -1)): welt(g, q, [m*.178, hem + .205], [m*.222, hem + .060], h=.018, lift=.0026)
    zipper(g, (('frontL', 'zip'), ('bandL', 'e0'), ('frontR', 'zip'), ('bandR', 'e1'))); pull(g, 'bandL', [.001, bh*.62]); return g
if __name__ == '__main__':
    gid = sys.argv[1]; B = C.Body(); p = G.params(B, gid); sew = Sewn(G.spec, p, h=G.KIND[gid]['h']); V = {}; names = [v for v in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'open', 'hang') if os.path.exists(os.path.join(C.CACHE, f'{gid}.{v}.npz'))]
    for k in names: d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); V[k] = d['X']; uv = d['uv'] if k == 'regular' else uv
    for k in V: V[k] = F.tidy(V[k], sew.T, [np.r_[sew.w_ids('frontL', 'zip'), sew.w_ids('bandL', 'e0')[1:]], np.r_[sew.w_ids('bandR', 'e1'), sew.w_ids('frontR', 'zip')[1:]]] if 'zip' in sew.idx['frontL'] else [])
    rib = gid == 'blouson-black'; g = (finish_ribbed if rib else finish)(gid, sew, uv, V, p, B); print('tris', sum(len(q.T) for q in g.parts)); F.export(gid, g, B, looks={'main': dict(inside='#2a2b2d' if rib else '#241d1a')}); K.publish(gid, ['open', 'hang'], [f for f in K.FITS5 if f in names], gsm=G.KIND[gid].get('gsm', 750))
