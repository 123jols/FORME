"""python garments_build_knits.py <id>  -> finished pullover (long sleeve, henley, polo) from the drapes of garments_jackets.py"""
import os, sys, numpy as np
import garments_core as C, garments_collar as L, garments_jackets as G, garments_finish as F, garments_catalog as K, garments_atlas as A
from garments_build_shirts import placket, buttons
from garments_pattern import Sewn
TIP = dict(fabric='acetate', rough=.95, coat=0)      # a knitted stripe: plain, dull
def finish(gid, sew, uv, V, p, B):
    k = G.KIND[gid]; g = F.Garment(sew, uv, V); g.cloth(['main', 'rib']); top, tip = p['top'] - p['neck'][1], k.get('tip'); bh = p.get('bandh', 0); sdf = G.arm_sdf(B, 0, G.N)
    for q in ('frontL', 'frontR', 'back'):
        if bh: b = 'band' + dict(frontL='L', frontR='R', back='B')[q]; g.hem(b, 'bot', 'rib', depth=bh*.8, thick=.0032)
        else: g.hem(q, 'hem', 'main', depth=.020, thick=.0024); [g.ribbon(q, g.edge_offset(q, 'hem', d)) for d in (.018, .023)]
    for q, es in (('frontL', ('arm',)), ('frontR', ('arm',)), ('back', ('armL', 'armR'))): [g.ribbon(q, g.edge_offset(q, e, .0035)) for e in es]
    for q in ('cuffL', 'cuffR'):
        g.hem(q, 'bot', 'rib', depth=p['cuffh']*.8, thick=.0030)
        if tip: [g.ribbon(q, g.edge_offset(q, 'bot', d), width=w, slot='tip', lift=.0007, step=.008) for d, w in tip]
    if p.get('slit'):
        v = placket(g, top, top - p['slit'], over=.013, back=.013, lift=.0022); n = k.get('buttons', 3); buttons(g, v, top - .012 - (p['slit'] - .032)/(n - 1)*np.arange(n), r=.0050)
        y = top - p['slit']; [g.ribbon(q, np.array([[0, y + d], [s*.013, y + d]]), lift=.0030) for q, s in (('frontL', 1), ('frontR', -1)) for d in (.002, .011)]
    chain = L.neckline(sew, ('frontL', 'neck'), ('back', 'neck'), ('frontR', 'neck')); shell = sew.panel_w('frontL', 'frontR', 'back', 'sleeveL', 'sleeveR')
    if k.get('neckband'): L.neckband(g, chain, k['neckband'], body=sdf)
    if k.get('collar'): L.add(g, chain, shell, k['collar'], slot='rib', stitch=tuple((d, w/2, 'tip') for d, w in tip) if tip else (), body=sdf)
    return g
def layout(sew, uv, p):
    I = dict(front=dict(frontL=A.same, frontR=A.same), back=dict(back=A.same)); M = {}; bh = p.get('bandh', 0); hem = None
    if bh:
        for n, q, b in (('front', 'frontL', 'bandL'), ('front', 'frontR', 'bandR'), ('back', 'back', 'bandB')): e = uv[sew.idx[q]['hem']]; I[n][b] = A.strip(e[:, 0].min(), e[:, 0].max(), np.ptp(uv[sew.idx[b]['bot']][:, 0]), e[:, 1].mean() - bh)
    for n in I: M[n] = A.body_marks(sew, uv, I[n], hem=[(q, 'bot') for q in I[n] if q.startswith('band')] or None)
    for n, q in (('sleeveL', 'sleeveR'), ('sleeveR', 'sleeveL')): c = 'cuff' + q[-1]; l = np.ptp(uv[sew.idx[c]['bot']][:, 0]); e = uv[sew.idx[q]['cuff']]; f = A.strip(e[:, 0].min(), e[:, 0].max(), l, e[0, 1] - p['cuffh']); I[n] = {q: A.same, c: f}; M[n] = A.sleeve_marks(sew, uv, q, (c, f))
    return A.Layout(sew, uv, I, [['front', 'back'], ['sleeveL', 'sleeveR']], M)
if __name__ == '__main__':
    gid = sys.argv[1]; B = C.Body(); p = G.params(B, gid); sew = Sewn(G.spec, p, h=G.KIND[gid]['h']); V = {}; names = [v for v in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'tuck', 'hang') if os.path.exists(os.path.join(C.CACHE, f'{gid}.{v}.npz'))]
    for k in names: d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); uv = d['uv'] if k == 'regular' else uv; V[k] = F.tidy(d['X'], sew.T, [sew.w_ids(q, 'slit') for q in ('frontL', 'frontR')], sigma=2., reach=5) if p.get('slit') else d['X']
    k = G.KIND[gid]; looks = {'button': dict(hex=k.get('button', '#e9e4d6'), fabric='acetate', rough=.38), 'tip': dict(TIP, hex='#1d1d1f'), **k.get('looks', {})}
    F.export(gid, finish(gid, sew, uv, V, p, B), B, looks=looks, layout=layout(sew, uv, p)); K.publish(gid, [n for n in ('tuck', 'hang') if n in names], [f for f in K.FITS5 if f in names], gsm=k.get('gsm', 200))
