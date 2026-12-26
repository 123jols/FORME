"""python garments_build_hoodie.py [id]  -> finished hoodie from the drapes of garments_jackets.py"""
import os, sys, numpy as np
import garments_core as C, garments_collar as L, garments_hood as H, garments_jackets as G, garments_finish as F, garments_catalog as K, garments_build_knits as KN
from garments_pattern import Sewn
def across(g):
    """Lets a patch cross the middle of the front: 'front' is frontL for x > 0 and frontR for x < 0."""
    one = g.locate
    def locate(panel, q):
        if panel != 'front': return one(panel, q)
        q = np.asarray(q, 'f8'); l, r = one('frontL', q), one('frontR', q); m = q[:, 0] >= 0; return np.where(m[:, None], l[0], r[0]), np.where(m[:, None], l[1], r[1])
    g.locate = locate
def finish(gid, sew, uv, V, p, B):
    g = F.Garment(sew, uv, V); g.cloth(['main', 'rib']); across(g); bh, hem = p['bandh'], p['top'] - p['len']
    for q in ('bandL', 'bandR', 'bandB'): g.hem(q, 'bot', 'rib', depth=bh*.7, thick=.0038)
    for q in ('cuffL', 'cuffR'): g.hem(q, 'bot', 'rib', depth=p['cuffh']*.7, thick=.0036)
    for q, es in (('frontL', ('arm',)), ('frontR', ('arm',)), ('back', ('armL', 'armR'))): [g.ribbon(q, g.edge_offset(q, e, d)) for e in es for d in (.0025, .0085)]
    y = np.linspace(hem + .004, hem + .190, 12); half = np.interp(y, [hem, hem + .055, hem + .165, hem + .19], [.150, .150, .098, .098]); u = np.linspace(-1, 1, 21); n = len(g.parts)      # the kangaroo pocket
    g.patch('front', np.stack([u[None]*half[:, None], np.repeat(y[:, None], 21, 1)], -1), lift=.0034, stitch=(.0026, .0100))
    for q in g.parts[n:]:
        if getattr(q, 'pan', None) is not None: q.pan = np.where(q.uv[:, 0] >= 0, 'frontL', 'frontR')
    chain = L.neckline(sew, ('frontL', 'neck'), ('back', 'neck'), ('frontR', 'neck')); H.add(g, chain, sew.panel_w('frontL', 'frontR', 'back', 'sleeveL', 'sleeveR'), {}, body=G.arm_sdf(B, 0, G.N))
    H.cord(g, sew, (('frontL', .030), ('frontR', -.030)), (.170, .158)); return g
if __name__ == '__main__':
    gid = (sys.argv[1:] or ['hoodie'])[0]; B = C.Body(); p = G.params(B, gid); sew = Sewn(G.spec, p, h=G.KIND[gid]['h']); V = {}; names = [v for v in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'hang') if os.path.exists(os.path.join(C.CACHE, f'{gid}.{v}.npz'))]
    for k in names: d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); uv = d['uv'] if k == 'regular' else uv; V[k] = d['X']
    F.export(gid, finish(gid, sew, uv, V, p, B), B, looks={'lace': dict(fabric='canvas', tint=1.2)}, layout=KN.layout(sew, uv, p)); K.publish(gid, [n for n in ('hang',) if n in names], [f for f in K.FITS5 if f in names], gsm=G.KIND[gid]['gsm'])
