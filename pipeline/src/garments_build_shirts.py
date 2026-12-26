"""python garments_build_shirts.py <id>  -> finished button shirt GLB from the drapes of garments_jackets.py"""
import os, sys, numpy as np
import garments_core as C, garments_collar as L, garments_jackets as G, garments_finish as F, garments_catalog as K, garments_atlas as A, garments_wash as WA
from garments_build_trousers import disc
from garments_pattern import Sewn
unit = lambda a: a/(np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def placket(g, top, hem, over=.016, back=.017, lift=.0024):
    """The left front's button strip. It lies over the right front where the shirt is closed and stands free where it is open."""
    n = int((top - hem)/.012); v = np.linspace(top, hem, n + 1); at = lambda q, u: g.locate(q, np.c_[np.full(n + 1, u), v]); l0, l1, l2, r0, r1 = at('frontL', 0), at('frontL', .008), at('frontL', back), at('frontR', 0), at('frontR', -over)
    u = np.array([-over + .001, -over, 0, back, back + .001]); X, S = {}, {-over + .0045: {}, back - .0045: {}}; from scipy.ndimage import gaussian_filter1d as gf
    for k in g.names:
        (P0, N0), (P1, _), (P2, N2), (R0, _), (R1, M1) = (g.at(k, l) for l in (l0, l1, l2, r0, r1)); N = unit(gf(N0, 2, axis=0, mode='nearest')); o = unit(P0 - P1); d = np.linalg.norm(P0 - R0, axis=1); w = np.clip((.030 - d)/.016, 0, 1); w = gf(w*w*(3 - 2*w), 1.5, mode='nearest')[:, None]
        E = w*(R1 + M1*lift*1.3) + (1 - w)*(P0 + o*over + N*lift*.6); Mi = w*((P0 + R0)/2 + N*lift) + (1 - w)*(P0 + N*lift); I = P2 + N2*lift; sm = lambda a: gf(a, 1.2, axis=0, mode='nearest'); E, Mi, I = sm(E), sm(Mi), sm(I); X[k] = np.stack([E - N*lift*.9, E, Mi, I, P2 + o*-.001 - N2*.0004], 1).reshape(-1, 3)
        for x in S: c = E + (Mi - E)*((x + over)/over) if x < 0 else Mi + (I - Mi)*(x/back); t = unit(np.gradient(c, axis=0)); s = np.cross(N, t)*.0006; S[x][k] = np.concatenate([c - s + N*.0007, c + s + N*.0007])
        g.button = getattr(g, 'button', {}); g.button[k] = (Mi + N*.0002, N)
    i = np.arange(5*(n + 1)).reshape(n + 1, 5); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); uv = np.stack(np.meshgrid(v, u, indexing='ij')[::-1], -1).reshape(-1, 2); p = F.Part('main', X, uv, np.r_[q[:, :3], q[:, [0, 2, 3]]], g.fresh(5*(n + 1)), np.tile([.8, 1, 1, 1, .8], n + 1)); p.pan = np.full(len(uv), 'frontL'); p.lined[:] = 0; g.parts.append(p)
    for x, Y in S.items(): m = n + 1; j = np.arange(n); s = np.linspace(0, top - hem, m); g.parts.append(F.Part('stitch', Y, np.r_[np.c_[s, 0*s], np.c_[s, 0*s + 1]], np.r_[np.c_[j, j+1, j+m+1], np.c_[j, j+m+1, j+m]], g.fresh(2*m)))
    return v
def buttons(g, v, ys, r=.0054):
    """Small turned buttons with a sunk middle, on the middle of the placket."""
    seg = 14; th = np.linspace(0, 2*np.pi, seg, endpoint=False); pr = [(0, .0011), (r*.62, .0011), (r*.74, .0021), (r*.93, .0021), (r, .0012), (r*.97, 0)]
    for y in ys:
        X = {}
        for k in g.names:
            P, N = (np.array([np.interp(-y, -v, a[:, i]) for i in range(3)]) for a in g.button[k]); N = unit(N); a = unit(np.cross([0, 1, 0], N)); b = np.cross(N, a); X[k] = np.concatenate([[P + N*pr[0][1]]] + [P + N*h + R*(np.cos(th)[:, None]*a + np.sin(th)[:, None]*b) for R, h in pr[1:]])
        j = np.arange(seg); jn = (j + 1) % seg; T = [np.c_[0*j, 1 + j, 1 + jn]] + [np.r_[np.c_[1 + seg*i + j, 1 + seg*(i+1) + j, 1 + seg*(i+1) + jn], np.c_[1 + seg*i + j, 1 + seg*(i+1) + jn, 1 + seg*i + jn]] for i in range(len(pr) - 2)]
        g.parts.append(F.Part('button', X, np.zeros((1 + seg*(len(pr) - 1), 2)), np.concatenate(T), g.fresh(1 + seg*(len(pr) - 1))))
def flap_pocket(g, q, s):
    """A chest pocket under a pointed flap with one button."""
    (x0, x1), (y0, y1) = G.POCKET['x'], G.POCKET['y']; x1 = x1 + .006; M = np.array([s, 1]); n = 9; x = np.linspace(x0, x1, n); X_, Y = np.meshgrid(x, np.linspace(y1 - .004, y0 - .008, 8)); g.patch(q, np.stack([X_, Y], -1)*M, lift=.0022, stitch=(.0024,))
    t = np.linspace(0, 1, 5)[:, None]; low = y1 - .036 - .016*(1 - np.abs(np.linspace(-1, 1, n))); Y = (y1 + .006)*(1 - t) + low[None]*t; X_ = np.linspace(x0 - .003, x1 + .003, n)[None] + 0*t; g.patch(q, np.stack([X_, Y], -1)*M, lift=(np.interp(t, [0, .25, 1], [.0032, .0050, .0058])*np.ones((1, n))).reshape(-1, 1), stitch=(.0024,))
    disc(g, q, [s*(x0 + x1)/2, y1 - .037], [0, .0035, .0042, .0056, .0058], [.0072, .0072, .0080, .0076, .0056], slot='button')
def finish(gid, sew, uv, V, p, B):
    k = G.KIND[gid]; g = F.Garment(sew, uv, V); g.cloth(['main']*2); top, hem = p['top'] - p['neck'][1], p['top'] - p['len']; dbl = (.0022, .0080)
    for q in ('frontL', 'frontR', 'back'): g.hem(q, 'hem', 'main', depth=.010, thick=.0022); g.ribbon(q, g.edge_offset(q, 'hem', .0075))
    g.hem('frontR', 'zip', 'main', depth=.026, thick=.0020); g.ribbon('frontR', g.edge_offset('frontR', 'zip', .028))
    for q, es in (('frontL', ('arm', 'sh', 'side')), ('frontR', ('arm', 'sh', 'side')), ('back', ('armL', 'armR'))): [g.ribbon(q, g.edge_offset(q, e, d)) for e in es for d in (dbl if e != 'side' or not (k.get('flaps') or k.get('welts')) else dbl[:1])]
    y = p['top'] - .094; x = p['sh'] - .012; [g.ribbon('back', np.array([[-x, y - d], [x, y - d]])) for d in (0, .0058)]
    for q in ('cuffL', 'cuffR'):
        l, h = np.ptp(g.uv[sew.idx[q]['bot']][:, 0]), p['cuffh']; g.hem(q, 'bot', 'main', depth=h - .004, thick=.0040)
        if k.get('rolled'):       # turned up twice: a second layer whose upper edge stands off the sleeve
            Y, X_ = np.meshgrid(np.linspace(.0005, h + .004, 7), np.linspace(.0002, l - .0002, 40), indexing='ij'); g.patch(q, np.stack([X_, Y], -1), lift=np.repeat([.0018, .0034, .0040, .0042, .0044, .0046, .0046], 40)[:, None], stitch=()); [g.ribbon(q, np.array([[.001, h - o], [l - .001, h - o]]), lift=.0052) for o in (.0035, .0095)]
        else: [g.ribbon(q, g.edge_offset(q, e, .0030)) for e in ('bot', 'top')]
    if k.get('flaps'): [flap_pocket(g, q, s) for q, s in (('frontL', 1), ('frontR', -1))]
    elif k.get('welts'):          # a wool jacket: slanted welts at the sides and a deep stitched hem
        from garments_build_jackets import welt
        for q, s in (('frontL', 1), ('frontR', -1)): welt(g, q, [s*.150, hem + .215], [s*.200, hem + .070], h=.022, lift=.0030); g.ribbon(q, g.edge_offset(q, 'hem', .032))
        g.ribbon('back', g.edge_offset('back', 'hem', .032))
    else:
        (x0, x1), (y0, y1) = G.POCKET['x'], G.POCKET['y']; X_, Y = np.meshgrid(np.linspace(x0, x1, 11), np.linspace(y1, y0, 11)); g.patch('frontL', np.stack([X_, Y], -1), lift=.0019, stitch=(.0020, .0078)); g.ribbon('frontL', np.array([[x0 + .003, y1 - .024], [x1 - .003, y1 - .024]]), lift=.0026)
    v = placket(g, top, hem); st = k.get('step', .0835); buttons(g, v, top - k.get('first', .012) - st*np.arange(int((top - hem - (.17 if k.get('flaps') else .10))/st) + 1), r=k.get('buttonr', .0054))
    L.add(g, L.neckline(sew, ('frontL', 'neck'), ('back', 'neck'), ('frontR', 'neck')), sew.panel_w('frontL', 'frontR', 'back', 'sleeveL', 'sleeveR'), k['collar'], stitch=(.0045,), body=G.arm_sdf(B, 0, G.N)); return g
def layout(sew, uv, p, g):
    I = dict(front=dict(frontL=A.same, frontR=A.same), back=dict(back=A.same)); M = {n: A.body_marks(sew, uv, I[n]) for n in I}; top, hem = p['top'] - p['neck'][1], p['top'] - p['len']; (x0, x1), (y0, y1) = G.POCKET['x'], G.POCKET['y']
    M['front'].update(placketTop=[0, top], placketHem=[0, hem], pocketTL=[x0, y1], pocketTR=[x1, y1], pocketBR=[x1, y0], pocketBL=[x0, y0])
    for n, q in (('sleeveL', 'sleeveR'), ('sleeveR', 'sleeveL')): c = 'cuff' + q[-1]; l = np.ptp(uv[sew.idx[c]['bot']][:, 0]); e = uv[sew.idx[q]['cuff']]; f = A.strip(e[:, 0].min(), e[:, 0].max(), l, e[0, 1] - p['cuffh']); I[n] = {q: A.same, c: f}; M[n] = A.sleeve_marks(sew, uv, q, (c, f))
    I['collar'] = {}; I['collar']['collar'], M['collar'] = L.island(g); return A.Layout(sew, uv, I, [['front', 'back'], ['sleeveL', 'sleeveR'], ['collar']], M)
if __name__ == '__main__':
    gid = sys.argv[1]; B = C.Body(); p = G.params(B, gid); sew = Sewn(G.spec, p, h=G.KIND[gid]['h']); V = {}; names = [v for v in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'open', 'tuck', 'hang') if os.path.exists(os.path.join(C.CACHE, f'{gid}.{v}.npz'))]
    for k in names: d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); uv = d['uv'] if k == 'regular' else uv; V[k] = F.tidy(d['X'], sew.T, [sew.w_ids('frontL', 'zip'), sew.w_ids('frontR', 'zip')], sigma=2.5, reach=6)
    g = finish(gid, sew, uv, V, p, B); lay = layout(sew, uv, p, g); (x0, x1), (y0, y1) = G.POCKET['x'], G.POCKET['y']; top, hem = p['top'] - p['neck'][1], p['top'] - p['len']; yo = p['top'] - .094
    lines = [('front', [[-.016, top], [-.016, hem]]), ('front', [[.017, top], [.017, hem]]), ('front', [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]), ('back', [[-p['sh'] + .012, yo], [p['sh'] - .012, yo]])]; looks = {'main': dict(wash=WA.seams(lay, gid, lines))} if K.CAT[gid]['fabric'] == 'denim' else {}
    F.export(gid, g, B, looks={**looks, 'button': dict(hex=G.KIND[gid].get('button', '#1d1d1f'), fabric='acetate', rough=.38), 'stitch': dict(tint=G.KIND[gid].get('thread', 1.25))}, layout=lay); K.publish(gid, [k for k in ('open', 'tuck', 'hang') if k in names], [f for f in K.FITS5 if f in names], gsm=G.KIND[gid].get('gsm', 230))
