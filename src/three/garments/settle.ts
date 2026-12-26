/** Keeps an inner layer inside the one worn over it. Pure vertex work on plain arrays. */

/** Outer cloth farther away than this is another part of the garment, not the layer above. Metres. */
const REACH = 0.03;
/** Distance left between two layers. The folded front edge and band of a jacket are thicker than that. */
export const GAP = 0.0045, GAP_THICK = 0.0085;
/** Past the edge of the outer layer the inner one is free: it may show under a hem or in an open front. */
const EDGE = 0.0195, FADE = 0.008;
/** Outer vertices are sorted into a dense grid of small cells. Most inner vertices find their neighbour in the 27 cells around them; only the others look farther. Metres. */
const CELL = 0.015, WIDE = Math.ceil(REACH / CELL);

/** Working memory, kept because layers are fitted often. */
let first = new Int32Array(0), sorted = new Float32Array(0), cellOf = new Int32Array(0), order = new Int32Array(0), must = new Float32Array(0), from = new Float32Array(0), near = new Int32Array(0), reached = new Uint8Array(0);
/** The grid of the outer layer that was fitted last: lowest corner, cells per axis. */
let lx = 0, ly = 0, lz = 0, nx = 0, ny = 0, nz = 0;

function sortOuter(outer: Float32Array): void {
  const n = outer.length / 3, far = 5; // cloth that is not there lies at 9
  let hx = lx = Infinity, hy = ly = Infinity, hz = lz = Infinity;
  hx = hy = hz = -Infinity;
  for (let i = 0; i < outer.length; i += 3) {
    const x = outer[i], y = outer[i + 1], z = outer[i + 2];
    if (x > far) continue;
    if (x < lx) lx = x; if (x > hx) hx = x; if (y < ly) ly = y; if (y > hy) hy = y; if (z < lz) lz = z; if (z > hz) hz = z;
  }
  if (hx < lx) { nx = ny = nz = 0; return; }
  nx = Math.floor((hx - lx) / CELL) + 1; ny = Math.floor((hy - ly) / CELL) + 1; nz = Math.floor((hz - lz) / CELL) + 1;
  const cells = nx * ny * nz;
  if (first.length < cells + 2) first = new Int32Array(cells + 2);
  first.fill(0, 0, cells + 2);
  if (cellOf.length < n) { cellOf = new Int32Array(n); order = new Int32Array(n); sorted = new Float32Array(n * 3); }
  for (let i = 0; i < n; i++) {
    const q = i * 3;
    if (outer[q] > far) { cellOf[i] = -1; continue; }
    const k = (Math.floor((outer[q] - lx) / CELL) * ny + Math.floor((outer[q + 1] - ly) / CELL)) * nz + Math.floor((outer[q + 2] - lz) / CELL);
    cellOf[i] = k; first[k + 2]++;
  }
  for (let k = 2; k < cells + 2; k++) first[k] += first[k - 1];
  for (let i = 0; i < n; i++) { // while cell k is filled first[k + 1] runs from its start to its end
    const k = cellOf[i];
    if (k < 0) continue;
    const at = first[k + 1]++;
    order[at] = i; sorted[at * 3] = outer[i * 3]; sorted[at * 3 + 1] = outer[i * 3 + 1]; sorted[at * 3 + 2] = outer[i * 3 + 2];
  }
}
/** How far the arm carries each cloth vertex, 0..1. At rest a sleeve lies against the trunk, but it goes its own way with the arm: cloth of the trunk must not give way to it, nor to the trunk a sleeve. */
export interface Carried { inner: ArrayLike<number>; outer: ArrayLike<number> }
/** Index of the nearest outer vertex within REACH, or -1. arm: only cloth that the arm carries about as much. */
function nearest(x: number, y: number, z: number, arm = 0, arms?: ArrayLike<number>): number {
  const cx = Math.floor((x - lx) / CELL), cy = Math.floor((y - ly) / CELL), cz = Math.floor((z - lz) / CELL);
  if (cx < -WIDE || cy < -WIDE || cz < -WIDE || cx >= nx + WIDE || cy >= ny + WIDE || cz >= nz + WIDE) return -1;
  let best = REACH * REACH, at = -1;
  for (let r = 1; r <= WIDE; r++) {
    const a1 = Math.min(nx - 1, cx + r), b1 = Math.min(ny - 1, cy + r), c0 = Math.max(0, cz - r), c1 = Math.min(nz - 1, cz + r);
    if (c0 <= c1) for (let a = Math.max(0, cx - r); a <= a1; a++) for (let b = Math.max(0, cy - r); b <= b1; b++) {
      const row = (a * ny + b) * nz, end = first[row + c1 + 1];
      for (let j = first[row + c0]; j < end; j++) {
        const dx = x - sorted[j * 3], dy = y - sorted[j * 3 + 1], dz = z - sorted[j * 3 + 2], d = dx * dx + dy * dy + dz * dz;
        if (d < best && (!arms || Math.abs(arms[order[j]] - arm) < 0.5)) { best = d; at = j; }
      }
    }
    if (best <= r * CELL * r * CELL) break; // nothing in the cells farther out can be nearer
  }
  return at < 0 ? -1 : order[at];
}

/** Rows of cloth over which a correction runs out, so that it leaves no crease. */
const SPREAD = 8;
interface Graph { start: ArrayLike<number>; ring: ArrayLike<number> }

/**
 * Moves every inner vertex that lies outside the outer cloth back to just under it, along the outer normal.
 * The cloth around it follows. Both layers are lists of cloth vertices (n * 3). Changes `inner` and returns whether anything moved.
 */
export function settle(inner: Float32Array, outer: Float32Array, outerNormals: Float32Array, move: Float32Array, graph?: Graph, gap = GAP, carried?: Carried): boolean {
  sortOuter(outer);
  if (must.length < move.length) { must = new Float32Array(move.length); from = new Float32Array(move.length); }
  let any = false;
  move.fill(0);
  for (let v = 0; v < inner.length; v += 3) {
    const x = inner[v], y = inner[v + 1], z = inner[v + 2], at = nearest(x, y, z, carried?.inner[v / 3], carried?.outer) * 3;
    if (at < 0) continue;
    const ux = outerNormals[at], uy = outerNormals[at + 1], uz = outerNormals[at + 2], rx = x - outer[at], ry = y - outer[at + 1], rz = z - outer[at + 2];
    const h = rx * ux + ry * uy + rz * uz;
    if (h <= -gap) continue;
    const side = Math.sqrt(Math.max(0, rx * rx + ry * ry + rz * rz - h * h)), k = Math.min(1, Math.max(0, (EDGE - side) / FADE)) * (h + gap);
    if (k === 0) continue;
    move[v] = -k * ux; move[v + 1] = -k * uy; move[v + 2] = -k * uz;
    any = true;
  }
  if (any && graph) {
    const n = inner.length / 3, { start, ring } = graph;
    must.set(move);
    if (near.length < n) { near = new Int32Array(n); reached = new Uint8Array(n); }
    // Only cloth within SPREAD rows of a correction can move.
    let count = 0;
    reached.fill(0, 0, n);
    for (let v = 0; v < n; v++) if (move[v * 3] !== 0 || move[v * 3 + 1] !== 0 || move[v * 3 + 2] !== 0) { reached[v] = 1; near[count++] = v; }
    for (let s = 0, done = 0; s < SPREAD; s++) {
      for (const end = count; done < end; done++) for (let k = start[near[done]], e = start[near[done] + 1]; k < e; k++) { const r = ring[k]; if (!reached[r]) { reached[r] = 1; near[count++] = r; } }
      from.set(move);
      for (let i = 0; i < count; i++) {
        const v = near[i], a = start[v], e = start[v + 1];
        if (a === e) continue;
        let x = 0, y = 0, z = 0;
        for (let k = a; k < e; k++) { const r = ring[k] * 3; x += from[r]; y += from[r + 1]; z += from[r + 2]; }
        const f = 0.92 / (e - a), q = v * 3, mx = must[q], my = must[q + 1], mz = must[q + 2], l2 = mx * mx + my * my + mz * mz;
        x *= f; y *= f; z *= f;
        if (l2 > 0) { // never less than what clears the outer layer
          const along = (x * mx + y * my + z * mz) / l2;
          if (along < 1) { x += (1 - along) * mx; y += (1 - along) * my; z += (1 - along) * mz; }
        }
        move[q] = x; move[q + 1] = y; move[q + 2] = z;
      }
    }
  }
  if (any) for (let i = 0; i < inner.length; i++) inner[i] += move[i];
  return any;
}

/**
 * Marks inner cloth that has outer cloth close by. `deep` says which outer cloth lies so far in from its edges that what is under it is never seen.
 * It does not ask on which side: in a crease such as the armpit the two may still cross, and there the inner layer has to go too.
 */
export function markUnder(inner: Float32Array, outer: Float32Array, deep: (v: number) => boolean, carried: Carried, marked: Uint8Array): void {
  sortOuter(outer);
  for (let v = 0; v < marked.length; v++) {
    if (marked[v]) continue;
    const u = nearest(inner[v * 3], inner[v * 3 + 1], inner[v * 3 + 2], carried.inner[v], carried.outer);
    if (u >= 0 && deep(u)) marked[v] = 1;
  }
}
