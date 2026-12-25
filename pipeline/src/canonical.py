"""Canonical FORME body. Every other asset binds to the vertex order written here.

Units: metres, Y up, facing +Z, wearer's left = +X. Verts 0..N_BODY-1 are MakeHuman
hm08 'body' verts (CC0). Writes out/canonical.npz. Run with plain numpy, no Blender.
Rest pose is arms-down (relaxed), so garments are simulated close to how they are seen.
"""
import json, os, numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MH = os.path.join(R, 'vendor', 'makehuman')
T = os.path.join(MH, 'targets')
S = 0.1  # decimetres to metres

def load_obj():
    V, F, UV, FT, G, g = [], [], [], [], {}, None
    for l in open(os.path.join(MH, '3dobjs', 'base.obj')):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': UV.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]; G.setdefault(g, set())
        elif p[0] == 'f':
            idx = [int(q.split('/')[0]) - 1 for q in p[1:]]
            G[g].update(idx)
            if g == 'body':
                F.append(idx if len(idx) == 4 else idx + [idx[-1]])
                t = [int(q.split('/')[1]) - 1 for q in p[1:]]
                FT.append(t if len(t) == 4 else t + [t[-1]])
    return np.array(V), np.array(F), np.array(UV), np.array(FT), {k: np.array(sorted(v)) for k, v in G.items()}

V0, F, UV, FT, G = load_obj()
def tgt(p):
    d = np.zeros_like(V0)
    for l in open(os.path.join(T, p + '.target')):
        if l[0] == '#' or not l.strip(): continue
        a = l.split(); d[int(a[0])] = [float(x) for x in a[1:4]]
    return d

M = 'macrodetails/'
def macro(sex, mus='average', wt='average'):
    return tgt(f'{M}caucasian-{sex}-young') + tgt(f'{M}universal-{sex}-young-{mus}muscle-{wt}weight')
male = macro('male'); fem = macro('female')
BASE = 0.8 * male + 0.2 * fem
H = M + 'height/'
hx = lambda s, k: tgt(f'{H}{s}-young-averagemuscle-averageweight-{k}height')
morphs = {
    'feminine': fem - male,
    'heavy': macro('male', wt='max') - male, 'light': macro('male', wt='min') - male,
    'muscle': macro('male', mus='max') - male, 'soft': macro('male', mus='min') - male,
    'tall': hx('male', 'max'), 'short': hx('male', 'min'),
}
for m in ['shoulder-dist', 'bust-circ', 'underbust-circ', 'waist-circ', 'hips-circ', 'thigh-circ', 'calf-circ',
          'neck-circ', 'upperarm-circ', 'upperarm-length', 'lowerarm-length', 'upperleg-height', 'lowerleg-height',
          'napetowaist-dist', 'waisttohip-dist']:
    for s in ['incr', 'decr']:
        morphs[f'{m}-{s}'] = tgt(f'measure/measure-{m}-{s}')

rig = json.load(open(os.path.join(MH, 'rig.game_engine.json'))); rig = rig.get('bones', rig)
W = json.load(open(os.path.join(MH, 'weights.game_engine.json')))['weights']
names = []
def add(n):
    if n in names: return
    p = rig[n].get('parent')
    if p: add(p)
    names.append(n)
for n in rig: add(n)
par = np.array([names.index(rig[n]['parent']) if rig[n].get('parent') else -1 for n in names])
w = np.zeros((len(V0), len(names)))
for j, n in enumerate(names):
    for i, x in W[n]: w[i, j] = x
w[w.sum(1) == 0, 0] = 1; w /= w.sum(1, keepdims=True)

def joints(V):
    def at(e):
        c = e.get('cube_name')
        if c in G: return V[G[c]].mean(0)
        x, y, z = e['default_position']  # Blender metres, Z up
        return np.array([x, z, -y]) / S
    J = np.array([at(rig[n]['head']) for n in names])
    E = np.array([at(rig[n]['tail']) for n in names])
    return J, E
def axis_rot(a, t):
    a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); c = np.cross(a, b)
    return axis_rot(c, np.arctan2(np.linalg.norm(c), a @ b))

# Rest rotations come from the base shape only, so every morph is posed identically.
def rest_rot(V):
    J, E = joints(V); W_ = {}
    for s, sx in (('l', 1), ('r', -1)):
        i = names.index
        u = J[i('lowerarm_' + s)] - J[i('upperarm_' + s)]; f = J[i('hand_' + s)] - J[i('lowerarm_' + s)]
        W_['clavicle_' + s] = axis_rot(np.array([0, 0, 1.]), -sx * np.radians(5))
        W_['upperarm_' + s] = between(u, np.array([sx * np.sin(np.radians(13)), -1, -0.03]))
        W_['lowerarm_' + s] = between(f, np.array([sx * np.sin(np.radians(9)), -1, 0.17]))
        t = J[i('calf_' + s)] - J[i('thigh_' + s)]; c = J[i('foot_' + s)] - J[i('calf_' + s)]
        W_['thigh_' + s] = between(t, np.array([sx * 0.055, -1, t[2] / -t[1] * 0.6]))
        W_['calf_' + s] = between(c, np.array([sx * 0.035, -1, c[2] / -c[1] * 0.8]))
        W_['foot_' + s] = axis_rot(np.array([0, 1., 0]), -sx * np.radians(2))
    return W_
RW = rest_rot(V0 + BASE)
def pose(V):
    J, E = joints(V); n = len(names); Rw = np.zeros((n, 3, 3)); P = np.zeros((n, 3))
    for j, nm in enumerate(names):
        p = par[j]
        Rw[j] = RW.get(nm, Rw[p] if p >= 0 else np.eye(3))
        P[j] = J[j] if p < 0 else P[p] + Rw[p] @ (J[j] - J[p])
    X = np.einsum('vj,jab,vjb->va', w, Rw, V[:, None] - J[None], optimize=True) + w @ P
    tail = P + np.einsum('jab,jb->ja', Rw, E - J)
    return X, P, tail

NB = int(G['body'].max()) + 1
Vb, Jb, Eb = pose(V0 + BASE)
floor = Vb[:NB, 1].min()
off = np.array([0, floor, 0])
D, DJ = [], []
for k, d in morphs.items():
    X, P, _ = pose(V0 + BASE + d); D.append((X - Vb)[:NB] * S); DJ.append((P - Jb) * S)
np.savez_compressed(os.path.join(R, 'out', 'canonical.npz'),
    verts=((Vb - off) * S)[:NB].astype('f4'), quads=F.astype('i4'), uv=UV.astype('f4'), quads_uv=FT.astype('i4'),
    joints=((Jb - off) * S).astype('f4'), tails=((Eb - off) * S).astype('f4'), joint_names=np.array(names), parents=par,
    weights=w[:NB].astype('f4'), morph_names=np.array(list(morphs)), morphs=np.array(D, 'f4'), joint_morphs=np.array(DJ, 'f4'))
v = ((Vb - off) * S)[:NB]
print('body verts', NB, 'quads', len(F), 'height m', np.ptp(v[:, 1]).round(3), 'morphs', len(morphs), 'x-extent', np.ptp(v[:, 0]).round(3))
