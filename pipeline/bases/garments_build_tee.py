"""python garments_build_tee.py  -> finished tee GLB from the cached drapes"""
import os, numpy as np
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
def layout(sew, uv):
    P = {q.name: q for q in sew.panels}; I, M = {}, {}
    for side, rib in (('front', 'ribF'), ('back', 'ribB')):
        l = np.ptp(uv[sew.idx[rib]['bot']][:, 0]); I[side] = {side: A.same, rib: A.along(uv[sew.idx[side]['neck']], l, -l/2)}; M[side] = A.body_marks(sew, uv, I[side], neck=[(rib, 'top')])
    for n, q in (('sleeveL', 'sleeveR'), ('sleeveR', 'sleeveL')): I[n] = {q: A.same}; M[n] = A.sleeve_marks(sew, uv, q)
    return A.Layout(sew, uv, I, [['front', 'back'], ['sleeveL', 'sleeveR']], M)
if __name__ == '__main__':
    B = C.Body(); gid = 'tee-heavyweight'; sew = Sewn(G.tee_spec, G.tee_params(B), h=G.TEE_H); V = {}
    for k in ('regular', 'fitted', 'relaxed', 'oversized', 'extra', 'tuck', 'hang'): d = np.load(os.path.join(C.CACHE, f'{gid}.{k}.npz')); V[k] = d['X']; uv = d['uv'] if k == 'regular' else uv
    F.export(gid, finish_tee(sew, uv, V), B, layout=layout(sew, uv)); K.publish(gid, ['tuck', 'hang'], gsm=240)
