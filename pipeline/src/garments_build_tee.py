"""python garments_build_tee.py [tee-heavyweight | football-jersey]  -> finished GLB from the drapes of garments_tops.py"""
import os, sys, numpy as np
import garments_core as C, garments_tops as G, garments_finish as F, garments_catalog as K, garments_atlas as A
from garments_pattern import Sewn
def finish_tee(sew, uv, V):
    g = F.Garment(sew, uv, V); g.cloth(['main', 'rib'])
    for p, e in (('front', 'hem'), ('back', 'hem'), ('sleeveL', 'cuff'), ('sleeveR', 'cuff')):
        g.hem(p, e, 'main')
        for d in (.019, .024): g.ribbon(p, g.edge_offset(p, e, d))
    for p in ('ribF', 'ribB'): g.hem(p, 'top', 'rib', depth=.012)
    for p in ('front', 'back'): g.ribbon(p, g.edge_offset(p, 'neck', .004))
    for p, e in (('front', 'armL'), ('front', 'armR'), ('back', 'armL'), ('back', 'armR')): g.ribbon(p, g.edge_offset(p, e, .004))
    return g
def three(x, y, w=.146, h=.264, t=.051, c=.029, foot=.088):
    """A plain block numeral 3 with cut corners, drawn for this project. (x, y) is its lower left corner."""
    m, n = h/2, .020; q = [(0, 0), (w - c, 0), (w, c), (w, m - n), (w - n, m), (w, m + n), (w, h - c), (w - c, h), (0, h), (0, h - foot), (t, h - foot), (t, h - t), (w - t, h - t), (w - t, m + t/2), (w*.34, m + t/2), (w*.34, m - t/2), (w - t, m - t/2), (w - t, t), (t, t), (t, foot), (0, foot)]
    return np.array(q) + [x, y]
def finish_jersey(sew, uv, V):
    """Mesh body, smooth yoke and sleeves, a sewn number on the back."""
    g = F.Garment(sew, uv, V); g.cloth(['main', 'rib', 'yoke'])
    for p, e, m in (('front', 'hem', 'main'), ('back', 'hem', 'main'), ('sleeveL', 'cuff', 'yoke'), ('sleeveR', 'cuff', 'yoke')):
        g.hem(p, e, m, depth=.024)
        for d in (.021, .026): g.ribbon(p, g.edge_offset(p, e, d))
    for p in ('ribF', 'ribB'): g.hem(p, 'top', 'rib', depth=.012)
    for p in ('frontY', 'backY'): [g.ribbon(p, g.edge_offset(p, e, d)) for e, ds in (('neck', (.004,)), ('yoke', (.003, .009)), ('armLhi', (.004,)), ('armRhi', (.004,))) for d in ds]
    top = 1.478 - .078 - .022; gap = .020; [g.applique('back', three(x, top - .284), 'number', lift=.0030, h=.0085) for x in (-gap/2 - .146, gap/2)]; g.elbow = sew.panel_w('sleeveL', 'sleeveR'); return g
def layout(sew, uv):
    I, M = {}, {}; yoke = any(q.name == 'frontY' for q in sew.panels)
    for side, rib in (('front', 'ribF'), ('back', 'ribB')):
        n = side + 'Y' if yoke else side; l = np.ptp(uv[sew.idx[rib]['bot']][:, 0]); I[side] = {side: A.same, **({n: A.same} if yoke else {}), rib: A.along(uv[sew.idx[n]['neck']], l, -l/2)}; M[side] = A.body_marks(sew, uv, I[side], neck=[(rib, 'top')])
    for n, q in (('sleeveL', 'sleeveR'), ('sleeveR', 'sleeveL')): I[n] = {q: A.same}; M[n] = A.sleeve_marks(sew, uv, q)
    return A.Layout(sew, uv, I, [['front', 'back'], ['sleeveL', 'sleeveR']], M)
if __name__ == '__main__':
    B = C.Body(); gid = (sys.argv[1:] or ['tee-heavyweight'])[0]; spec, par, _, h = G.KIND[gid]; sew = Sewn(spec, par(B), h=h); V = {}
    for k in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'tuck', 'hang'): d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); V[k] = d['X']; uv = d['uv'] if k == 'regular' else uv
    jersey = gid == 'football-jersey'; looks = {'yoke': dict(fabric='twill', rough=.58, tint=1.05), 'number': dict(fabric='twill', hex='#e6dcc3', rough=.8)} if jersey else None
    F.export(gid, (finish_jersey if jersey else finish_tee)(sew, uv, V), B, looks=looks, layout=layout(sew, uv)); K.publish(gid, ['tuck', 'hang'], gsm=200 if jersey else 240)
