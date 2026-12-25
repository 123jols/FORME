/** Lets sewn cloth settle on the body: it keeps its size, falls, and stays outside the skin. Pure. */
import { neighbours } from "./body";

export interface Skin { position: Float32Array; normal: Float32Array; index: ArrayLike<number> }
/** Finds near skin quickly: starts at a coarse guess and walks to nearer neighbours. */
export class SkinFinder {
  private readonly ring: { start: Uint32Array; ring: Uint32Array };
  private readonly coarse: number[] = [];
  /** allowed: vertices that count at all for a kind of cloth. */
  constructor(private readonly skin: Skin, private readonly allowed: Uint8Array) {
    this.ring = neighbours(skin.position.length / 3, skin.index);
    for (let v = 0; v < allowed.length; v += 1) if (allowed[v] && (v * 2654435761 >>> 0) % 9 === 0) this.coarse.push(v);
  }
  from(p: Float32Array, i: number): number {
    const q = this.skin.position; let best = -1, near = Infinity;
    for (const v of this.coarse) { const d = (q[v * 3] - p[i]) ** 2 + (q[v * 3 + 1] - p[i + 1]) ** 2 + (q[v * 3 + 2] - p[i + 2]) ** 2; if (d < near) { near = d; best = v; } }
    return this.walk(p, i, best);
  }
  walk(p: Float32Array, i: number, v: number): number {
    const q = this.skin.position, { start, ring } = this.ring, far = (u: number) => (q[u * 3] - p[i]) ** 2 + (q[u * 3 + 1] - p[i + 1]) ** 2 + (q[u * 3 + 2] - p[i + 2]) ** 2;
    let near = far(v);
    for (let hop = 0; hop < 40; hop++) {
      let next = v;
      for (let k = start[v]; k < start[v + 1]; k++) { const u = ring[k]; if (!this.allowed[u]) continue; const d = far(u); if (d < near) { near = d; next = u; } }
      if (next === v) break;
      v = next;
    }
    return v;
  }
}

export interface Fabric { /** Resistance to folding, 0..1. */ stiff: number }
export interface DrapeInput {
  /** Changed in place, n * 3. */ position: Float32Array;
  /** Flat positions, n * 2, which say how long every thread is. */ flat: Float32Array;
  index: Uint32Array;
  /** Sewn vertices, which fold sharply. n */ sewn: Uint8Array;
  /** Which finder a vertex uses. n */ kind: Uint8Array; finders: readonly SkinFinder[]; skin: Skin;
  gap: number; steps: number; stiff: number; /** How firmly it is held where it lies at the start, 0..1. */ hold?: Float32Array;
}
export function drape(o: DrapeInput): void {
  const { position: p, flat, index, finders, kind, skin } = o, n = p.length / 3, was = p.slice(), home = p.slice(), before = p.slice(), touch = new Int32Array(n).fill(-1);
  const edges = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = index[i + k], b = index[i + (k + 1) % 3], key = Math.min(a, b) * n + Math.max(a, b), l = edges.get(key);
    if (l) l.push(index[i + (k + 2) % 3]); else edges.set(key, [index[i + (k + 2) % 3]]);
  }
  const A: number[] = [], B: number[] = [], L: number[] = [], K: number[] = [], size = (a: number, b: number) => Math.hypot(flat[a * 2] - flat[b * 2], flat[a * 2 + 1] - flat[b * 2 + 1]);
  for (const [key, tips] of edges) {
    const a = Math.floor(key / n), b = key % n;
    A.push(a); B.push(b); L.push(size(a, b)); K.push(1);
    if (tips.length === 2 && !(o.sewn[a] && o.sewn[b])) { A.push(tips[0]); B.push(tips[1]); L.push(size(tips[0], tips[1])); K.push(o.stiff); }
  }
  const a = Uint32Array.from(A), b = Uint32Array.from(B), rest = Float32Array.from(L), give = Float32Array.from(K), m = a.length, G = 0.0007; // lighter than real, so that a few rounds are enough to carry the weight
  for (let s = 0; s < o.steps; s++) {
    // Air and weave take most of the speed, so it comes to rest instead of swinging.
    before.set(p);
    for (let i = 0; i < n * 3; i++) { const v = (p[i] - was[i]) * 0.85; was[i] = p[i]; p[i] += Math.max(-0.012, Math.min(0.012, v)) - (i % 3 === 1 ? G : 0); }
    if (o.hold) for (let i = 0; i < n; i++) { const h = o.hold[i]; if (h) for (let k = i * 3; k < i * 3 + 3; k++) p[k] += (home[k] - p[k]) * h; }
    for (let r = 0; r < 4; r++) for (let q = 0; q < m; q++) {
      const e = r % 2 ? m - 1 - q : q, i = a[e] * 3, j = b[e] * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-9;
      // Across a fold cloth only resists being folded, never being flat.
      const k = give[e] < 1 && l > rest[e] ? 0 : (give[e] * 0.5 * (l - rest[e])) / l;
      p[i] += x * k; p[i + 1] += y * k; p[i + 2] += z * k; p[j] -= x * k; p[j + 1] -= y * k; p[j + 2] -= z * k;
    }
    for (let i = 0; i < n; i++) {
      const f = finders[kind[i]], t = touch[i] < 0 || s % 24 === 0 ? f.from(p, i * 3) : f.walk(p, i * 3, touch[i]), c = t * 3, q = i * 3, N = skin.normal, S = skin.position;
      touch[i] = t;
      const dx = p[q] - S[c], dy = p[q + 1] - S[c + 1], dz = p[q + 2] - S[c + 2], d = dx * N[c] + dy * N[c + 1] + dz * N[c + 2];
      if (d >= o.gap || dx * dx + dy * dy + dz * dz > 0.03) continue;
      const push = Math.min(0.03, o.gap - d);
      p[q] += N[c] * push; p[q + 1] += N[c + 1] * push; p[q + 2] += N[c + 2] * push;
      // Cloth clings where it lies on: most of the way it slid along the skin is taken back.
      const mx = p[q] - before[q], my = p[q + 1] - before[q + 1], mz = p[q + 2] - before[q + 2], away = mx * N[c] + my * N[c + 1] + mz * N[c + 2];
      p[q] -= (mx - away * N[c]) * 0.5; p[q + 1] -= (my - away * N[c + 1]) * 0.5; p[q + 2] -= (mz - away * N[c + 2]) * 0.5;
      for (let k = q; k < q + 3; k++) was[k] += (p[k] - was[k]) * 0.85;
    }
  }
}
