"""python garments_preview.py out.png id[:variant][:hex] ... [+morph=w ...]  Reads the shipped GLBs, applies body binding, hides and layers like the runtime."""
import json, os, struct, sys
import numpy as np
import garments_core as C
A = os.path.join(C.R, '..', 'public', 'assets', 'garments')
CT = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
def read(gid):
    raw = os.path.join(C.CACHE, gid + '.raw.glb'); b = open(raw if os.path.exists(raw) else os.path.join(A, gid + '.glb'), 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20+n]); D = b[28+n:]
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; k = NC[a['type']]; return np.frombuffer(D, CT[a['componentType']], a['count']*k, v['byteOffset']).reshape(a['count'], k)
    M = J['meshes'][0]; names = M.get('extras', {}).get('targetNames', []); P = []
    for p in M['primitives']:
        at = p['attributes']; P.append(dict(slot=J['materials'][p['material']]['name'], X=acc(at['POSITION']).astype('f8'), T=acc(p['indices']).reshape(-1, 3).astype(int), idx=acc(at['_BINDIDX']).astype(int), wt=acc(at['_BINDWT']), col=acc(at['COLOR_0'])[:, 0]/255,
                 uv=acc(at['TEXCOORD_0']), uv1=acc(at['TEXCOORD_1']) if 'TEXCOORD_1' in at else None, ji=acc(at['JOINTS_0']), jw=acc(at['WEIGHTS_0']), m={n: acc(t['POSITION']) for n, t in zip(names, p.get('targets', []))}))
    hp = os.path.join(A, gid + '.hides.bin'); return P, masks(hp)[0]
def masks(hp):
    """(skin left out, inner cloth left out) as in load.ts"""
    if not os.path.exists(hp): return (np.zeros(13380, bool),)*2
    b = np.fromfile(hp, 'u1'); k = 1673; a = np.unpackbits(b[:k], bitorder='little')[:13380].astype(bool); return a, np.unpackbits(b[k:2*k], bitorder='little')[:13380].astype(bool) if len(b) >= 2*k else a
SLOT = dict(hardware=(.75, .75, .74), sole=(.90, .89, .86), stitch=(.8, .8, .78), dial=(.8, .8, .75))
def scene(B, specs, morphs={}):
    d = sum((w*B.morphs[k] for k, w in morphs.items()), np.zeros_like(B.v)); L = []
    for q, s in enumerate(specs):
        gid, var, hx = (s.split(':') + ['', ''])[:3]; P, h = read(gid); L.append((q, P, h, var, hx or 'e8e8e6'))
    import garments_catalog as K
    L = [((2 if 'tuck' in v and K.CAT[s.split(':')[0]]['slot'] == 'top' else K.CAT[s.split(':')[0]]['layer']), P, h, v, x) for (_, P, h, v, x), s in zip(L, specs)]
    out = []; cov = np.zeros(len(B.v), bool)
    for _, _, h, _, _ in L: cov |= h
    f = B.f[~cov[B.f].all(1)]; out.append((B.v + d, f, np.array([.72, .70, .67])))
    for q, P, _, var, hx in L:
        c = np.zeros(len(B.v), bool)
        for q2, _, h2, _, _ in L: c |= h2 if q2 > q else False
        rgb = np.array([int(hx[i:i+2], 16)/255 for i in (0, 2, 4)])
        for p in P:
            X = p['X'] + sum((p['m'][v] for v in var.split(',') if v), 0) + (d[p['idx']]*p['wt'][..., None]).sum(1); u = c[p['idx']] | (p['wt'] <= .05); T = p['T'][~u.all(1)[p['T']].all(1)]
            if len(T): out.append((X, T, np.array(SLOT.get(p['slot'], rgb)) * p['col'][T].mean(1)[:, None] if p['slot'] not in ('lining',) else np.tile(rgb*.55, (len(T), 1))))
    return out
if __name__ == '__main__':
    import garments_view as W
    a = sys.argv[2:]; m = {k: float(v) for k, v in (x[1:].split('=') for x in a if x[0] == '+')}; o = [x for x in a if x[0] == '@']; B = C.Body()
    kw = dict(y=(-.06, 1.78), h=900, views=(0, 40, 90, 180)); kw.update(eval('dict(' + o[0][1:] + ')') if o else {})
    W.shot(sys.argv[1], scene(B, [x for x in a if x[0] not in '+@'], m), **kw)
