import type { BodyData } from "./data";

/** One finer level of head, neck and hands, for drawing only. Edges there get a point in their middle, lifted onto the curve of the skin. */
export interface Fine {
  /** Vertices of the coarse mesh, which come first and keep their order. */ coarse: number;
  count: number;
  /** The two ends of the edge each added point sits on. */ ends: Uint16Array;
  /** Added point on each side of each triangle: ab, bc, ca. 0 where the side stays whole. */ sides: Uint32Array;
  skinIndex: Uint8Array; skinWeight: Uint8Array;
}

const made = new WeakMap<BodyData, Fine>();
/** Worked out once and shared by all figures. */
export function refine(d: BodyData): Fine {
  const known = made.get(d);
  if (known) return known;
  const n = d.vertexCount, t = d.index, ids = new Map<number, number>(), ends: number[] = [], sides = new Uint32Array(t.length);
  const bare = d.jointNames.map((name) => /head|neck|hand|index|middle|ring|pinky|thumb/.test(name)), fineAt = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (bare[d.skinIndex[v * 4 + k]]) w += d.skinWeight[v * 4 + k];
    if (w > 60) fineAt[v] = 1;
  }
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = t[i + k], b = t[i + ((k + 1) % 3)], key = Math.min(a, b) * n + Math.max(a, b);
    if (!fineAt[a] || !fineAt[b]) continue;
    let id = ids.get(key);
    if (id === undefined) { id = n + ends.length / 2; ids.set(key, id); ends.push(a, b); }
    sides[i + k] = id;
  }
  const count = n + ends.length / 2, skinIndex = new Uint8Array(count * 4), skinWeight = new Uint8Array(count * 4);
  skinIndex.set(d.skinIndex); skinWeight.set(d.skinWeight);
  for (let e = 0; e < ends.length / 2; e++) {
    const w = new Map<number, number>();
    for (const v of [ends[e * 2], ends[e * 2 + 1]]) for (let k = 0; k < 4; k++) {
      const s = d.skinWeight[v * 4 + k];
      if (s) w.set(d.skinIndex[v * 4 + k], (w.get(d.skinIndex[v * 4 + k]) ?? 0) + s);
    }
    const top = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, p) => s + p[1], 0);
    let left = 255;
    top.forEach(([bone, s], k) => {
      const share = Math.min(left, Math.round((s / sum) * 255)); left -= share;
      skinIndex[(n + e) * 4 + k] = bone; skinWeight[(n + e) * 4 + k] = share;
    });
    skinWeight[(n + e) * 4] += left;
  }
  const f: Fine = { coarse: n, count, ends: Uint16Array.from(ends), sides, skinIndex, skinWeight };
  made.set(d, f);
  return f;
}

/** Writes the pieces of triangle i (its first index) and returns the new end. Both sides of an edge agree, so there are no gaps. */
export function split(f: Fine, t: Uint16Array, i: number, out: Uint32Array, n: number): number {
  // Turned so that whole sides come last.
  let r = 0;
  const cut = (k: number) => f.sides[i + (k % 3)] !== 0, cuts = +cut(0) + +cut(1) + +cut(2);
  if (cuts === 1) while (!cut(r)) r++;
  if (cuts === 2) while (cut(r + 2)) r++;
  const a = t[i + r], b = t[i + ((r + 1) % 3)], c = t[i + ((r + 2) % 3)];
  const ab = f.sides[i + r], bc = f.sides[i + ((r + 1) % 3)], ca = f.sides[i + ((r + 2) % 3)];
  const put = (x: number, y: number, z: number) => { out[n++] = x; out[n++] = y; out[n++] = z; };
  if (cuts === 0) put(a, b, c);
  else if (cuts === 1) { put(a, ab, c); put(ab, b, c); }
  else if (cuts === 2) { put(ab, b, bc); put(a, ab, bc); put(a, bc, c); }
  else { put(a, ab, ca); put(ab, b, bc); put(ca, bc, c); put(ab, bc, ca); }
  return n;
}

/** Fills in the added points. The first `coarse` entries of p and nor must be set. */
export function lift(f: Fine, p: Float32Array, nor: Float32Array): void {
  const { ends, coarse } = f;
  for (let e = 0, o = coarse * 3; e < ends.length; e += 2, o += 3) {
    const a = ends[e] * 3, b = ends[e + 1] * 3;
    const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
    // Middle of the cubic curve that leaves both ends along the skin.
    const ka = (dx * nor[a] + dy * nor[a + 1] + dz * nor[a + 2]) / 8, kb = (dx * nor[b] + dy * nor[b + 1] + dz * nor[b + 2]) / 8;
    let l = 0;
    for (let k = 0; k < 3; k++) {
      p[o + k] = (p[a + k] + p[b + k]) / 2 - nor[a + k] * ka + nor[b + k] * kb;
      const m = nor[a + k] + nor[b + k];
      nor[o + k] = m; l += m * m;
    }
    l = Math.sqrt(l) || 1;
    nor[o] /= l; nor[o + 1] /= l; nor[o + 2] /= l;
  }
}
