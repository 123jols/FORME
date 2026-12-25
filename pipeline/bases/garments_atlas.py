"""The photo layout of a garment: whole pattern panels side by side in one square, with named points. Written as <id>.photo.json, read by src/ai/fit/template.ts.

An island is one or more panels brought to common pattern metres, so a split front, its placket, its pockets, a cuff or a neck rib lie where they lie in a flat photo.
L and R are as the viewer sees them; names of my panels are the wearer's.
"""
import json
import numpy as np
SIZE, PAD = 2048, .012
def same(q): return np.asarray(q, 'f8')
def strip(x0, x1, l, y):
    """A band or cuff of length l under the edge from x0 to x1 whose lower side lies at height y."""
    return lambda q: np.c_[x0 + (x1 - x0)*np.asarray(q)[:, 0]/l, y + np.asarray(q)[:, 1]]
def along(neck, l, u0=0.):
    """A neck rib of length l from u0, laid along the neckline into its opening."""
    n = np.asarray(neck, 'f8')[::-1]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(n, axis=0), axis=1))]; g = np.gradient(n, axis=0); g = np.c_[-g[:, 1], g[:, 0]]; g /= np.linalg.norm(g, axis=1, keepdims=True); g *= np.sign((g*[0, 1]).sum(1)[len(g)//2])
    def f(q):
        q = np.asarray(q, 'f8'); t = np.clip((q[:, 0] - u0)/l, 0, 1)*s[-1]; at = lambda a: np.stack([np.interp(t, s, a[:, k]) for k in (0, 1)], 1); return at(n) + at(g)*q[:, 1:2]
    return f
def outline(sew, P):
    """The rim of panels lying side by side. P: panel -> its points in island metres. Edges of only one triangle, once touching panels are joined."""
    from scipy.spatial import cKDTree
    I = np.concatenate([np.arange(*sew.off[q][:2]) for q in P]); X = np.concatenate([P[q] for q in P]); root = np.arange(len(X))
    for i, j in sorted(cKDTree(X).query_pairs(.0015)): root[j] = min(root[i], root[j])      # touching panels, whether they are sewn or only meet, like two fronts
    while (root[root] != root).any(): root = root[root]
    ids = dict(zip(I, root))
    T = [t for q in P for t in sew.Tc[(sew.Tc[:, 0] >= sew.off[q][0]) & (sew.Tc[:, 0] < sew.off[q][1])]]; E = {}
    for t in T:
        for k in range(3): E[ids[t[k]], ids[t[(k+1) % 3]]] = 1
    go = {a: b for a, b in E if (b, a) not in E}; best = []; left = 0
    while go:
        a, b = go.popitem(); ring = [a]
        while b != a and b in go: ring.append(b); b = go.pop(b)
        best = max(best, ring, key=len); left += len(ring)
    assert len(best) > .97*left, f'the panels {list(P)} do not form one island'
    return X[best]
class Layout:
    def __init__(s, sew, uv, islands, rows, marks):
        """islands: name -> {panel: map to island metres}; rows: names on each shelf; marks: name -> {mark: island metres}. A panel that is no part of sew gives its outline as (map, polygon)."""
        s.of, s.shape = {}, {}
        for name, parts in islands.items():
            P, line = {}, None
            for q, f in parts.items():
                if isinstance(f, tuple): f, line = f
                else: a, b, _ = sew.off[q]; P[q] = f(uv[a:b])
                s.of[q] = (name, f)
            s.shape[name] = outline(sew, P) if P else np.asarray(line, 'f8')
        s.box = {n: (*q.min(0), *q.max(0)) for n, q in s.shape.items()}
        y = PAD; W = 0; s.at = {}
        for r in rows:
            x = PAD; h = 0
            for n in r: a, b, c, d = s.box[n]; s.at[n] = (x - a, y + d); x += c - a + 2*PAD; h = max(h, d - b)
            W = max(W, x); y += h + 2*PAD
        s.side = max(W, y); s.marks = marks
    def uv(s, name, q): ox, oy = s.at[name]; q = np.asarray(q, 'f8'); return np.c_[q[:, 0] + ox, oy - q[:, 1]]/s.side
    def part(s, p):
        """Photo coordinates of one part of the garment; -1 where no photo goes."""
        out = np.full((len(p.uv), 2), -1.); pan = getattr(p, 'pan', None)
        if pan is None: return out
        for q in np.unique(pan):
            if q in s.of: i = pan == q; name, f = s.of[q]; out[i] = np.clip(s.uv(name, f(getattr(p, 'flat', p.uv)[i])), 0, 1)
        return out
    def write(s, path):
        r = lambda a: np.round(np.asarray(a), 5).tolist(); I = {}
        for n, ring in s.shape.items():
            a, b, c, d = s.box[n]; k = s.marks[n]; ring = ring[::-1] if np.cross(ring, np.roll(ring, -1, 0)).sum() > 0 else ring      # clockwise as seen
            c0 = np.array(next(iter(k.values()))); ring = np.roll(ring, -np.linalg.norm(ring - c0, axis=1).argmin(), 0); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[ring, ring[:1]], axis=0), axis=1))]
            keep = [0]; e = ring - np.roll(ring, 1, 0); f = np.roll(ring, -1, 0) - ring; turn = np.abs(np.arctan2(np.cross(e, f), (e*f).sum(1)))
            for i in range(1, len(ring)):
                if turn[i] > .35 or L[i] - L[keep[-1]] > L[-1]/64: keep.append(i)
            I[n] = dict(box=r(s.uv(n, [[a, d], [c, b]]).ravel()), marks={m: r(s.uv(n, [q])[0]) for m, q in k.items()}, outline=r(s.uv(n, ring[keep])))
        J = dict(size=SIZE, pxPerMetre=round(SIZE/s.side, 1), panels={n: I[n]['box'] for n in ('front', 'back') if n in I}, islands=I)
        with open(path, 'w') as f: json.dump(J, f, separators=(',', ':'))
def body_marks(sew, uv, parts, neck=None, hem=None):
    """Marks of a front or back made of the panels in parts ({panel: map}). neck, hem: (panel, edge) pairs that lie further out than the body, such as a rib or a band."""
    E = lambda start, own=None: np.concatenate([parts[q](uv[sew.idx[q][e]]) for q, e in own] if own else [f(uv[sew.idx[q][e]]) for q, f in parts.items() for e in sew.idx[q] if e.startswith(start)]); l = lambda a: a[a[:, 0].argmin()]; r = lambda a: a[a[:, 0].argmax()]
    n, sh, side, h = E('neck', neck), E('sh'), E('side'), E('hem', hem); up = lambda a: a[a[:, 1].argmax()]; dn = lambda a: a[a[:, 1].argmin()]; L, R = side[side[:, 0] < 0], side[side[:, 0] > 0]; low = h[h[:, 1] < h[:, 1].min() + .002]
    top = n[n[:, 1] > n[:, 1].max() - .012]; return dict(neckL=l(top), neckC=n[np.abs(n[:, 0]) < np.abs(n[:, 0]).min() + .004].min(0)*[0, 1], neckR=r(top), shoulderR=r(sh), armpitR=up(R), hemR=r(h) if hem else dn(R), hemC=low[np.abs(low[:, 0]).argmin()]*[0, 1], hemL=l(h) if hem else dn(L), armpitL=up(L), shoulderL=l(sh))
def sleeve_marks(sew, uv, panel, cuff=None):
    """The front of the arm lies at u < 0 on the wearer's left sleeve and at u > 0 on the right one. cuff: (panel, map) joined below."""
    a, b, n = sew.off[panel]; q = uv[a:a+n]; w = q[q[:, 0].argmax()]; e = cuff[1](uv[sew.idx[cuff[0]]['bot']]) if cuff else uv[sew.idx[panel]['cuff']]; lo = e[e[:, 0].argmin()]; hi = e[e[:, 0].argmax()]; f = -1 if panel.endswith('L') else 1; pick = lambda f_: (hi if f_ > 0 else lo)
    return dict(crown=q[q[:, 1].argmax()], armpitFront=w*[f, 1], armpitBack=w*[-f, 1], cuffTop=(lo + hi)/2, cuffFront=pick(f), cuffBack=pick(-f))
