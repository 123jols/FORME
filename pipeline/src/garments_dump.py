"""Shipped GLBs -> dressed geometry as the runtime builds it (body binding, morphs, layers, `hides`, push), saved for garments_render.py.
python garments_dump.py out.npz [@alone] id[:variant,variant=.5][:hex][:fabric] ... [+bodymorph=w ...]     Runs without Blender: embree and bpy do not load together."""
import json, struct, sys, os
import numpy as np
import garments_core as C, garments_catalog as K
from garments_preview import read, masks, A
GAP = .0012
def averager(T, n):
    from scipy.sparse import coo_matrix, diags
    e = T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); A = coo_matrix((np.ones(len(e)*2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1; return diags(1/np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
def looks(gid):
    b = open(os.path.join(C.CACHE, gid + '.raw.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20+n]); out = []
    for p in J['meshes'][0]['primitives']:
        a = J['accessors'][p['attributes']['COLOR_0']]; v = J['bufferViews'][a['bufferView']]; w = J['accessors'][p['attributes']['_WELD']]; wv = J['bufferViews'][w['bufferView']]
        out.append((J['materials'][p['material']].get('extras', {}).get('look', {}), np.frombuffer(b, 'u1', a['count']*4, 28 + n + v['byteOffset']).reshape(-1, 4)/255, np.frombuffer(b, '<f4', w['count'], 28 + n + wv['byteOffset']).astype(int)))
    rigid = any(nd.get('extras', {}).get('rigid') for nd in J['nodes']); return out, rigid
def normals(X, T, weld):
    n = np.zeros((weld.max()+1, 3)); f = np.cross(X[T[:, 1]]-X[T[:, 0]], X[T[:, 2]]-X[T[:, 0]])
    for a in range(3): np.add.at(n, weld[T[:, a]], f)
    return (n/(np.linalg.norm(n, axis=1, keepdims=True) + 1e-12))[weld]
def settle(low, up, Tl, wu, Tu, lined, gap=.0045, reach=.03):
    """low: positions of an inner layer, changed so that it stays inside the outer one. As settle.ts."""
    from scipy.spatial import cKDTree
    n = normals(up, Tu, wu); t = cKDTree(np.where(lined[:, None] < .5, 9, up))
    d, i = t.query(low, distance_upper_bound=reach); m = np.isfinite(d); i = np.where(m, i, 0); r = low - up[i]; h = (r*n[i]).sum(1); side = np.linalg.norm(r - h[:, None]*n[i], axis=1); k = np.clip((.014 - side)/.004, 0, 1)*m*np.clip(h + gap, 0, reach)
    must = -k[:, None]*n[i]; mv = must.copy(); l2 = (must**2).sum(1); A = averager(Tl, len(low))
    for _ in range(8): mv = .92*(A @ mv); al = np.where(l2 > 0, (mv*must).sum(1)/np.maximum(l2, 1e-12), 1); mv += np.clip(1 - al, 0, None)[:, None]*must
    return low + mv
def main(out, specs, morphs, alone):
    B = C.Body(); d = sum((w*B.morphs[k] for k, w in morphs.items()), np.zeros_like(B.v)); L = []
    for s in specs:
        gid, var, hx, fab = (s.split(':') + ['', '', ''])[:4]; c = K.CAT[gid]; P, h = read(gid); lk, rigid = looks(gid); w = {}
        for v in filter(None, var.split(',')): k, x = (v.split('=') + ['1'])[:2]; w['fit_' + k if k in ('fitted', 'relaxed', 'oversized', 'extra') else k] = float(x)
        L.append(dict(gid=gid, layer=2 if w.get('tuck', 0) > .5 and c['slot'] == 'top' else c['layer'], P=P, h=h, u=masks(os.path.join(A, gid + '.hides.bin'))[1], lk=lk, rigid=rigid, w=w, hex='#' + hx if hx else next(q['hex'] for q in c['colors'] if q['id'] == c['defaultColor']), fabric=fab or c['fabric']))
    for i, g in enumerate(L):      # an open shirt over a tee: the later one lies outside, as wearLayered does it
        if any(q['layer'] == g['layer'] and K.CAT[q['gid']]['slot'] == K.CAT[g['gid']]['slot'] in ('top', 'outerwear') for q in L[:i]): g['layer'] += .5
    arr, meta = {}, []; cov = np.zeros(len(B.v), bool)
    def put(X, T, N, uv, col, info, uv1=None):
        i = len(meta); arr[f'w{i}'] = (np.full((len(X), 2), -1.) if uv1 is None else uv1).astype('f4'); arr.update({f'X{i}': X.astype('f4'), f'T{i}': T.astype('i4'), f'N{i}': N.astype('f4'), f'uv{i}': uv.astype('f4'), f'c{i}': col.astype('f4')}); meta.append(info)
    if not alone:
        for g in L: cov |= g['h']
        f = B.f[~cov[B.f].all(1)]; V = B.v + d; put(V, f, normals(V, B.f, np.arange(len(V))), np.zeros((len(V), 2)), np.ones((len(V), 4)), dict(slot='body', look={}, hex='#e9e8e5', fabric='rubber'))
    for g in L:      # rest places of every layer, then inner layers give way
        g['X'] = [p['X'] + sum((p['m'][k]*x for k, x in g['w'].items()), 0) + (0 if 'hang' in g['w'] else (d[p['idx']]*p['wt'][..., None]).sum(1)) for p in g['P']]
        g['X'] = [X + (0 if g['rigid'] or alone else normals(X, p['T'], we)*GAP*g['layer']) for X, p, (_, _, we) in zip(g['X'], g['P'], g['lk'])]
    if not alone:
        for g in sorted(L, key=lambda g: -g['layer']):
            for q in L:
                if q['layer'] > g['layer'] and not q['rigid'] and not g['rigid']:
                    from scipy.spatial import cKDTree
                    W0 = g['lk'][0][2]; n = W0.max() + 1; Y = np.zeros((n, 3)); Y[W0] = g['X'][0]; T0 = W0[g['P'][0]['T']]; mv = settle(Y, q['X'][0], T0, q['lk'][0][2], q['P'][0]['T'], q['lk'][0][1][:, 3]) - Y; t = cKDTree(g['X'][0]); g['X'] = [X + mv[W0[t.query(X)[1]]] for X in g['X']]
    for g in L:
        c = np.zeros(len(B.v), bool)
        if not alone:
            for q in L: c |= q['u'] if q['layer'] > g['layer'] else False
        for X, p, (lk, col, we) in zip(g['X'], g['P'], g['lk']):
            N = normals(X, p['T'], we)
            u = c[p['idx']] | (p['wt'] <= .05); T = p['T'][~u.all(1)[p['T']].all(1)]
            if len(T): put(X, T, N, p['uv']*[1, -1], col, dict(slot=p['slot'], look=lk, hex=g['hex'], fabric=g['fabric'], gid=g['gid']), p['uv1'])
    np.savez(out, meta=json.dumps(meta), **arr)
if __name__ == '__main__':
    a = sys.argv[2:]; main(sys.argv[1], [x for x in a if x[0] not in '+@'], {k: float(v) for k, v in (x[1:].split('=') for x in a if x[0] == '+')}, '@alone' in a)
