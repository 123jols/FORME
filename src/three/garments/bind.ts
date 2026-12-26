/** Pure vertex work for worn garments: no three.js here, so it can be tested on plain arrays. */

/** The parts of a garment mesh that decide its shape. Positions are rest pose metres. */
export interface GarmentShape {
  /** Regular fit, all controls at 0. n * 3 */ base: Float32Array;
  /** Displacements by morph name, n * 3. */ morphs: Record<string, Float32Array>;
  /** Four canonical body vertices per garment vertex. n * 4 */ bindIdx: ArrayLike<number>;
  /** n * 4, each row sums to 1 */ bindWt: ArrayLike<number>;
  /** Vertices split at UV seams share an id. n */ weld: ArrayLike<number>;
  /** The cloth vertex each vertex rides on. n */ anchor: ArrayLike<number>;
  index: ArrayLike<number>;
}

/** How the cloth of one garment follows the body. Seams, stitching and hardware ride on the cloth vertex they are anchored to. */
export interface Cloth {
  /** Per cloth vertex. n * 4 */ bindIdx: Uint16Array; bindWt: Float32Array;
  /** 0 on the skin, 1 where the cloth hangs free. n */ loose: Float32Array;
  /** Neighbours of vertex i are ring[start[i] .. start[i + 1]]. */ start: Uint32Array; ring: Uint32Array;
  /** Vertices with loose > 0. */ free: Uint32Array;
}
const SMOOTH_STEPS = 14;

/** Loose cloth spans hollows instead of copying the skin, so the body displacement is evened out where it hangs free. */
export function clothDisplacement(c: Cloth, bodyDelta: Float32Array, out: Float32Array, scratch: Float32Array): void {
  const n = c.loose.length;
  let any = false;
  for (let v = 0; v < n; v++) {
    let x = 0, y = 0, z = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) {
      const w = c.bindWt[k];
      if (w === 0) continue;
      const b = c.bindIdx[k] * 3;
      x += w * bodyDelta[b]; y += w * bodyDelta[b + 1]; z += w * bodyDelta[b + 2];
    }
    out[v * 3] = x; out[v * 3 + 1] = y; out[v * 3 + 2] = z;
    any ||= x !== 0 || y !== 0 || z !== 0;
  }
  if (!any) return;
  if (!c.free.length) return;
  scratch.set(out); // tight vertices never change, so both buffers stay valid for them
  let from = out, to = scratch;
  for (let s = 0; s < SMOOTH_STEPS; s++) {
    for (let i = 0; i < c.free.length; i++) {
      const v = c.free[i], a = c.start[v], e = c.start[v + 1], w = c.loose[v], f = w / (e - a), q = v * 3;
      let x = 0, y = 0, z = 0;
      for (let k = a; k < e; k++) { const r = c.ring[k] * 3; x += from[r]; y += from[r + 1]; z += from[r + 2]; }
      to[q] = from[q] * (1 - w) + f * x; to[q + 1] = from[q + 1] * (1 - w) + f * y; to[q + 2] = from[q + 2] * (1 - w) + f * z;
    }
    [from, to] = [to, from];
  }
  if (from !== out) out.set(from);
}

/** Least distance kept between cloth and skin on a body of another shape, metres. Cloth that lies closer on the base mannequin stays as close as it was. */
const CLEAR = 0.004, SPREAD_STEPS = 6;

/**
 * Evening out can leave cloth behind where the body grows locally, such as at the bust. Moves it out of the skin again, with its surroundings.
 * `at` holds the cloth vertices as evened out, `was` the same before the body changed shape. `at` and `moved` change in place.
 */
export function clearOfBody(c: Cloth, was: Float32Array, at: Float32Array, moved: Float32Array, body: { rest: Float32Array; delta: Float32Array; normals: Float32Array }): boolean {
  const { rest, delta, normals } = body, n = c.loose.length;
  let need = new Float32Array(n), next = new Float32Array(n), any = false;
  for (let v = 0; v < n; v++) {
    let nx = 0, ny = 0, nz = 0, now = 0, before = 0;
    need[v] = 0;
    if (c.loose[v] === 0) continue; // follows the skin exactly
    for (let k = v * 4; k < v * 4 + 4; k++) { const w = c.bindWt[k], b = c.bindIdx[k] * 3; nx += w * normals[b]; ny += w * normals[b + 1]; nz += w * normals[b + 2]; }
    const l = Math.hypot(nx, ny, nz);
    if (l < 0.5) continue; // the skin turns too sharply here to say which way is out
    nx /= l; ny /= l; nz /= l;
    for (let k = v * 4; k < v * 4 + 4; k++) {
      const w = c.bindWt[k], b = c.bindIdx[k] * 3, q = v * 3;
      if (w === 0) continue;
      now += w * ((at[q] - rest[b]) * nx + (at[q + 1] - rest[b + 1]) * ny + (at[q + 2] - rest[b + 2]) * nz);
      before += w * ((was[q] - rest[b] + delta[b]) * nx + (was[q + 1] - rest[b + 1] + delta[b + 1]) * ny + (was[q + 2] - rest[b + 2] + delta[b + 2]) * nz);
    }
    const short = Math.min(CLEAR, before) - now;
    if (short > 0) { need[v] = short; any = true; }
  }
  if (!any) return false;
  const own = need.slice(0, n);
  for (let s = 0; s < SPREAD_STEPS; s++) { // the cloth around rises too, so that no bump shows
    for (let v = 0; v < n; v++) {
      let sum = 0;
      const a = c.start[v], e = c.start[v + 1];
      for (let k = a; k < e; k++) sum += need[c.ring[k]];
      next[v] = c.loose[v] === 0 || a === e ? own[v] : Math.max(own[v], sum / (e - a));
    }
    [need, next] = [next, need];
  }
  for (let v = 0; v < n; v++) {
    const h = need[v];
    if (h === 0) continue;
    let nx = 0, ny = 0, nz = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) { const w = c.bindWt[k], b = c.bindIdx[k] * 3; nx += w * normals[b]; ny += w * normals[b + 1]; nz += w * normals[b + 2]; }
    const f = h / (Math.hypot(nx, ny, nz) || 1), q = v * 3;
    at[q] += nx * f; at[q + 1] += ny * f; at[q + 2] += nz * f;
    moved[q] += nx * f; moved[q + 1] += ny * f; moved[q + 2] += nz * f;
  }
  return true;
}

/** Collects the cloth graph from all parts. Two cloth vertices are neighbours when a triangle edge joins them. */
export function buildCloth(parts: readonly { shape: GarmentShape }[], bodyRest: Float32Array, rigid = false): Cloth {
  let n = 0;
  for (const { shape } of parts) for (let i = 0; i < shape.anchor.length; i++) n = Math.max(n, shape.anchor[i] + 1);
  const bindIdx = new Uint16Array(n * 4), bindWt = new Float32Array(n * 4), loose = new Float32Array(n), sets = Array.from({ length: n }, () => new Set<number>());
  for (const { shape: s } of parts) {
    for (let i = 0; i < s.anchor.length; i++) {
      const c = s.anchor[i];
      if (bindWt[c * 4] + bindWt[c * 4 + 1] + bindWt[c * 4 + 2] > 0) continue;
      let x = -s.base[i * 3], y = -s.base[i * 3 + 1], z = -s.base[i * 3 + 2];
      for (let k = 0; k < 4; k++) {
        const b = s.bindIdx[i * 4 + k], w = s.bindWt[i * 4 + k];
        bindIdx[c * 4 + k] = b; bindWt[c * 4 + k] = w;
        x += w * bodyRest[b * 3]; y += w * bodyRest[b * 3 + 1]; z += w * bodyRest[b * 3 + 2];
      }
      if (!rigid) loose[c] = Math.min(1, Math.max(0, (Math.hypot(x, y, z) - 0.008) / 0.03));
    }
    for (let t = 0; t < s.index.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = s.anchor[s.index[t + k]], b = s.anchor[s.index[t + (k + 1) % 3]];
      if (a !== b) { sets[a].add(b); sets[b].add(a); }
    }
  }
  const start = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) start[i + 1] = start[i] + sets[i].size;
  const ring = new Uint32Array(start[n]);
  sets.forEach((set, i) => ring.set([...set], start[i]));
  const free = Uint32Array.from([...loose.keys()].filter((i) => loose[i] > 0 && sets[i].size > 0));
  return { bindIdx, bindWt, loose, start, ring, free };
}

/** out = base + weighted morphs + the displacement of the cloth vertex each vertex is anchored to. */
export function deform(s: GarmentShape, weights: Readonly<Record<string, number>>, displacement: Float32Array, out: Float32Array): void {
  out.set(s.base);
  for (const [name, m] of Object.entries(s.morphs)) {
    const w = weights[name] ?? 0;
    if (w !== 0) for (let i = 0; i < out.length; i++) out[i] += w * m[i];
  }
  for (let v = 0; v < out.length / 3; v++) {
    const a = s.anchor[v] * 3;
    out[v * 3] += displacement[a]; out[v * 3 + 1] += displacement[a + 1]; out[v * 3 + 2] += displacement[a + 2];
  }
}

/** Points this far apart still move alike. Metres. */
const EVEN = 0.05;
/**
 * Hard goods have a shape of their own: a sole, a strap or a buckle must not repeat every dent of the skin it is bound to.
 * Replaces each displacement by the mean of those around it. `places` are the vertices before they move, 9 where nothing is.
 */
export function evenly(places: Float32Array, moved: Float32Array): void {
  const cell = EVEN / 2, cells = new Map<number, number[]>(), at = (x: number) => Math.floor(x / cell) + 512, key = (x: number, y: number, z: number) => (x * 1024 + y) * 1024 + z;
  for (let q = 0; q < places.length; q += 3) {
    if (places[q] > 5) continue;
    const k = key(at(places[q]), at(places[q + 1]), at(places[q + 2]));
    let c = cells.get(k);
    if (!c) cells.set(k, c = [0, 0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 3; i++) { c[i] += places[q + i]; c[i + 3] += moved[q + i]; }
    c[6]++;
  }
  for (const c of cells.values()) for (let i = 0; i < 6; i++) c[i] /= c[6];
  for (let q = 0; q < places.length; q += 3) {
    if (places[q] > 5) continue;
    const x = places[q], y = places[q + 1], z = places[q + 2], cx = at(x), cy = at(y), cz = at(z);
    let sum = 0, mx = 0, my = 0, mz = 0;
    for (let a = cx - 2; a <= cx + 2; a++) for (let b = cy - 2; b <= cy + 2; b++) for (let d = cz - 2; d <= cz + 2; d++) {
      const c = cells.get(key(a, b, d));
      if (!c) continue;
      const near = 1 - ((c[0] - x) ** 2 + (c[1] - y) ** 2 + (c[2] - z) ** 2) / (EVEN * EVEN);
      if (near <= 0) continue;
      const w = near * near * c[6];
      sum += w; mx += w * c[3]; my += w * c[4]; mz += w * c[5];
    }
    if (sum > 0) { moved[q] = mx / sum; moved[q + 1] = my / sum; moved[q + 2] = mz / sum; }
  }
}

/** Area weighted normals, summed over welded vertices so UV seams stay invisible. */
export function weldedNormals(pos: Float32Array, index: ArrayLike<number>, weld: ArrayLike<number>, scratch: Float32Array, out: Float32Array): void {
  scratch.fill(0);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) {
      const w = weld[index[t + k]] * 3;
      scratch[w] += nx; scratch[w + 1] += ny; scratch[w + 2] += nz;
    }
  }
  for (let v = 0; v < out.length / 3; v++) {
    const w = weld[v] * 3, x = scratch[w], y = scratch[w + 1], z = scratch[w + 2], l = Math.hypot(x, y, z) || 1;
    out[v * 3] = x / l; out[v * 3 + 1] = y / l; out[v * 3 + 2] = z / l;
  }
}

/** Where parts of different material are sewn together. Entries first[i] .. first[i + 1] of `part` and `vertex` are the same cloth vertex `id[i]`. */
export interface Seams { id: Uint32Array; first: Uint32Array; part: Uint16Array; vertex: Uint32Array }
export function seamsOf(shapes: readonly Pick<GarmentShape, "weld" | "anchor">[]): Seams {
  const at = new Map<number, [number, number][]>();
  shapes.forEach(({ weld, anchor }, p) => { for (let v = 0; v < weld.length; v++) if (weld[v] === anchor[v]) { const l = at.get(weld[v]); if (l) l.push([p, v]); else at.set(weld[v], [[p, v]]); } });
  const shared = [...at].filter(([, l]) => l.some(([p]) => p !== l[0][0])), all = shared.flatMap(([, l]) => l), first = new Uint32Array(shared.length + 1);
  shared.forEach(([, l], i) => { first[i + 1] = first[i] + l.length; });
  return { id: Uint32Array.from(shared, ([i]) => i), first, part: Uint16Array.from(all, ([p]) => p), vertex: Uint32Array.from(all, ([, v]) => v) };
}
/** Gives sewn parts one normal along their seam, so that pushing them outwards does not tear it open. `sums` are the scratch arrays weldedNormals has just filled. */
export function joinNormals(s: Seams, sums: readonly Float32Array[], normals: readonly Float32Array[]): void {
  for (let i = 0; i < s.id.length; i++) {
    const w = s.id[i] * 3, a = s.first[i], e = s.first[i + 1];
    let x = 0, y = 0, z = 0;
    for (let k = a, last = -1; k < e; k++) { const p = s.part[k]; if (p === last) continue; last = p; x += sums[p][w]; y += sums[p][w + 1]; z += sums[p][w + 2]; } // entries of one part lie together
    const l = Math.hypot(x, y, z) || 1;
    for (let k = a; k < e; k++) { const n = normals[s.part[k]], v = s.vertex[k] * 3; n[v] = x / l; n[v + 1] = y / l; n[v + 2] = z / l; }
  }
}

/** Moves vertices outwards along their normals, used to keep an outer layer clear of the one below. */
export function push(pos: Float32Array, normals: Float32Array, metres: number): void {
  if (metres !== 0) for (let i = 0; i < pos.length; i++) pos[i] += normals[i] * metres;
}

/** Bit i of the file is body vertex i. */
export function unpackBits(bytes: Uint8Array, count: number): Uint8Array {
  const out = new Uint8Array(count);
  for (let i = 0; i < count; i++) out[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  return out;
}

export interface Cover { layer: number; hides: Uint8Array | null }
/** Body vertices covered by any garment above `layer`. Pass -1 for the skin itself. */
export function coveredAbove(covers: readonly Cover[], layer: number, count: number): Uint8Array {
  const out = new Uint8Array(count);
  for (const c of covers) if (c.hides && c.layer > layer) for (let i = 0; i < count; i++) out[i] |= c.hides[i];
  return out;
}

/** Triangles that can still be seen: one is dropped only if every body vertex it follows is covered. */
export function visibleIndex(s: Pick<GarmentShape, "index" | "bindIdx" | "bindWt">, covered: Uint8Array): Uint32Array {
  const n = s.bindIdx.length / 4, under = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    let all = 1;
    for (let k = v * 4; k < v * 4 + 4; k++) if (s.bindWt[k] > 0.05 && !covered[s.bindIdx[k]]) { all = 0; break; }
    under[v] = all;
  }
  const out = new Uint32Array(s.index.length);
  let c = 0;
  for (let t = 0; t < s.index.length; t += 3) {
    const a = s.index[t], b = s.index[t + 1], d = s.index[t + 2];
    if (under[a] && under[b] && under[d]) continue;
    out[c++] = a; out[c++] = b; out[c++] = d;
  }
  return out.slice(0, c);
}
