/** Makes a wearable garment out of one photo: cut from its outline, laid round the mannequin, settled and bound to it. Pure, runs in a worker. */
import { holdOut, neighbours, normalsOf, type BodyShape, type Posed } from "./body";
import { drape, SkinFinder } from "./drape";
import { cutTop, type Flat, type Mask, type Point, type Points } from "./panel";
import { toSegment } from "./triangulate";

export interface MakeInput {
  kind: "top" | "bottom" | "dress" | "skirt"; mask: Mask; points: Points;
  /** Real flat width from armpit to armpit, metres. Without it the fit decides. */ width?: number; /** Room around the chest for each fit, share of the body's own measure. */ ease: number;
  /** A collar stands up, so the front is not cut lower than the back. */ collar: boolean; /** 0 flowing .. 1 firm */ stiff: number;
}
/** Plain arrays in the form the wardrobe keeps for every garment. */
export interface MadeGarment {
  base: Float32Array; hang: Float32Array; index: Uint32Array; uv: Float32Array; uv1: Float32Array; color: Uint8Array;
  weld: Uint32Array; anchor: Uint32Array; bindIdx: Uint16Array; bindWt: Float32Array; skinIndex: Uint16Array; skinWeight: Float32Array;
  /** 1 for body vertices that lie under it. */ hides: Uint8Array;
}
const D = 180 / Math.PI, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), soft = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const STEP = 0.0185, GAP = 0.005;

/** Girth of the body without arms at one height: length of the tape around it. */
function girth(p: Float32Array, arm: Float32Array, y: number): number {
  const pts: [number, number][] = [];
  for (let v = 0; v < arm.length; v++) if (arm[v] < 0.3 && Math.abs(p[v * 3 + 1] - y) < 0.012) pts.push([p[v * 3], p[v * 3 + 2]]);
  return tape(pts);
}
function tape(pts: [number, number][]): number {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (l: [number, number][]) => { const h: [number, number][] = []; for (const q of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(q); } return h; };
  const hull = [...half(pts).slice(0, -1), ...half(pts.reverse()).slice(0, -1)];
  return hull.reduce((s, q, i) => { const r = hull[(i + 1) % hull.length]; return s + Math.hypot(q[0] - r[0], q[1] - r[1]); }, 0);
}

/** Flat width a sleeve needs `t` metres down the arm: half the tape around it, its distance from the skin and room to move. 0 past the wrist, where it lies over the hand. */
function armRoom(posed: Posed): (t: number) => number {
  const [jx, jy] = posed.joint("upperarm_l"), [hx, hy] = posed.joint("hand_l"), al = Math.hypot(hx - jx, hy - jy), ux = (hx - jx) / al, uy = (hy - jy) / al, m = Math.sign(jx), p = posed.position, N = 24, step = al / N, rings = Array.from({ length: N }, (): [number, number][] => []);
  for (let v = 0; v < posed.arm.length; v++) if (posed.arm[v] > 0.5 && p[v * 3] * m > 0) { const x = p[v * 3] - jx, y = p[v * 3 + 1] - jy, k = Math.floor((x * ux + y * uy) / step); if (k >= 0 && k < N) rings[k].push([y * ux - x * uy, p[v * 3 + 2]]); }
  // Around the shoulder joint a slice cuts through the shoulder itself, so the first full slice of arm counts there.
  const first = Math.ceil(0.1 / step), wide = rings.map((r) => (r.length > 2 ? (tape(r) / 2 + Math.PI * GAP) * 1.05 : 0));
  return (t) => (t >= al ? 0 : wide[clamp(Math.floor(t / step), first, N - 1)]);
}
/** A sleeve that is narrower in the picture than the arm gets the width it needs, as a tailor would cut it. The seam below stays; the upper one bows out from the shoulder, and comes back where there is room enough. The picture is stretched there. Returns how far the sleeve's middle moved, per vertex. */
function widenSleeves(f: Flat, room: (t: number) => number): Float32Array {
  const M = f.marks, moved = new Float32Array(f.side.length), STEPS = 40;
  for (const s of ["L", "R"] as const) {
    const m = s === "R" ? 1 : -1, a = M[`shoulder${s}`], b = M[`armpit${s}`], o = M[`cuff${s}Outer`], u = M[`cuff${s}Inner`], ax = (a[0] + b[0]) / 2, ay = (a[1] + b[1]) / 2, cx = (o[0] + u[0]) / 2 - ax, cy = (o[1] + u[1]) / 2 - ay, len = Math.hypot(cx, cy), dx = cx / len, dy = cy / len;
    const at = (q: ArrayLike<number>, i = 0): Point => [(q[i] - ax) * dx + (q[i + 1] - ay) * dy, m * ((q[i + 1] - ay) * dx - (q[i] - ax) * dy)], [A, B, O, U] = [at(a), at(b), at(o), at(u)];
    if (Math.min(O[0], U[0]) - B[0] < 0.05) continue; // No sleeve.
    const on = (p: Point, q: Point, t: number) => p[1] + (q[1] - p[1]) * clamp((t - p[0]) / (q[0] - p[0] || 1e-6), 0, 1), low = (t: number) => (t < B[0] ? on(A, B, t) : on(B, U, t)), high = (t: number) => on(A, O, t);
    const end = Math.max(O[0], U[0]), place = (k: number) => A[0] + ((end - A[0]) * k) / STEPS;
    let more = Array.from({ length: STEPS + 1 }, (_, k) => { const t = Math.max(place(k), B[0]); return Math.max(0, room(t + 0.075) - (high(t) - low(t))); });
    for (let r = 0; r < 6; r++) more = more.map((v, k) => (more[Math.max(0, k - 1)] + 2 * v + more[Math.min(STEPS, k + 1)]) / 4);
    const extra = (t: number) => { const k = clamp(((t - A[0]) / (end - A[0])) * STEPS, 0, STEPS - 0.001), i = Math.floor(k); return (more[i] + (more[i + 1] - more[i]) * (k - i)) * soft((t - A[0]) / (B[0] - A[0] || 1e-6)); };
    const shift = (t: number, c: number) => { const l = low(t), h = high(t); return t <= A[0] || h - l < 0.004 ? 0 : extra(t) * clamp((c - l) / (h - l), 0, 1.15); };
    for (let i = 0; i < f.side.length; i++) {
      if (f.at[i * 2] * m <= 0) continue;
      const [t, c] = at(f.at, i * 2), d = shift(t, c);
      if (!d) continue;
      f.at[i * 2] -= m * dy * d; f.at[i * 2 + 1] += m * dx * d; f.seam[i] *= 1 + extra(t) / (high(t) - low(t)); moved[i] = extra(t) / 2;
    }
    for (const q of [o, u]) { const [t, c] = at(q), d = shift(t, c); q[0] -= m * dy * d; q[1] += m * dx * d; }
  }
  return moved;
}

export function makeGarment(input: MakeInput, body: BodyShape): MadeGarment {
  if (input.kind !== "top") throw new Error("Only tops can be made so far.");
  const { points: P, mask } = input, W = mask.width, H = mask.height;
  const chest = Math.hypot((P.armpitR[0] - P.armpitL[0]) * W, (P.armpitR[1] - P.armpitL[1]) * H);
  // Sleeves in the picture, degrees out from straight down; the arms are held the same way while the cloth is put on.
  const lean = (["L", "R"] as const).map((s) => { const c = P[`cuff${s}Outer`], u = P[`cuff${s}Inner`], a = P[`shoulder${s}`], b = P[`armpit${s}`]; return Math.atan2((s === "R" ? 1 : -1) * ((c[0] + u[0]) / 2 - (a[0] + b[0]) / 2) * W, ((c[1] + u[1]) / 2 - (a[1] + b[1]) / 2) * H) * D; });
  const angle = clamp((lean[0] + lean[1]) / 2, 38, 72), posed = holdOut(body, angle);
  const pitY = posed.joint("upperarm_l")[1] - 0.12, width = input.width ?? (girth(posed.position, posed.arm, pitY) * (1 + input.ease)) / 2, scale = width / chest;
  const flat = cutTop(mask, P, scale, STEP, !input.collar), moved = widenSleeves(flat, armRoom(posed)), n = flat.side.length, M = flat.marks;

  // ---- put on: flat layers go in front of and behind the body, sleeves along the arms ----
  const p = new Float32Array(n * 3), sleeve = new Float32Array(n), rest = posed.position, jointY = posed.joint("upperarm_l")[1];
  // Where the collar meets the shoulder must come out on top of the shoulder at that place.
  let top = 0;
  for (let v = 0; v < posed.arm.length; v++) if (posed.arm[v] < 0.5 && Math.abs(Math.abs(rest[v * 3]) - M.neckR[0]) < 0.012 && rest[v * 3 + 1] < jointY + 0.16) top = Math.max(top, rest[v * 3 + 1]);
  const up = top + 0.012 - (M.neckL[1] + M.neckR[1]) / 2;
  const depth = profile(rest, posed.arm, jointY + 0.1);
  for (let i = 0; i < n; i++) {
    let x = flat.at[i * 2], y = flat.at[i * 2 + 1];
    const s = x > 0 ? "R" : "L", m = x > 0 ? 1 : -1, a = M[`shoulder${s}`], b = M[`armpit${s}`], cuff = [(M[`cuff${s}Outer`][0] + M[`cuff${s}Inner`][0]) / 2, (M[`cuff${s}Outer`][1] + M[`cuff${s}Inner`][1]) / 2];
    // Distance outside the armhole line, positive on the sleeve.
    const lx = b[0] - a[0], ly = b[1] - a[1], ll = Math.hypot(lx, ly), out = (m * ((x - a[0]) * -ly + (y - a[1]) * lx)) / ll, beside = m * (x - b[0]);
    // Below the armpit the change from body to sleeve is gradual too, or the cloth there is torn apart.
    const w = soft((out + 0.03) / 0.07) * (y < b[1] ? soft(beside / 0.04) : 1);
    sleeve[i] = w;
    const ax = (a[0] + b[0]) / 2, ay = (a[1] + b[1]) / 2, dx = cuff[0] - ax, dy = cuff[1] - ay, dl = Math.hypot(dx, dy) || 1, along = ((x - ax) * dx + (y - ay) * dy) / dl, across = (m * ((x - ax) * -dy + (y - ay) * dx)) / dl - moved[i];
    // The arm's own line: from the shoulder joint outwards.
    const [jx, jy, jz] = posed.joint("upperarm_l"), [hx, hy, hz] = posed.joint("hand_l"), al = Math.hypot(hx - jx, hy - jy), ux = (hx - jx) / al, uy = (hy - jy) / al, t = along + 0.06, share = clamp(t / al, 0, 1.1);
    const sx = m * (jx + ux * t - uy * across), sy = jy + uy * t + ux * across, bx = x, by = y + up;
    x = bx + (sx - bx) * w; y = by + (sy - by) * w;
    const front = flat.side[i] === 1 ? -1 : 1, room = soft(flat.seam[i] / 0.09) ** 0.5, [zf, zb] = depth(by, x);
    const mid = (zf + zb) / 2, torso = flat.side[i] === 2 ? mid : mid + front * room * ((zf - zb) / 2 + 0.03), arm = jz + (hz - jz) * share + (flat.side[i] === 2 ? 0 : front * soft(flat.seam[i] / 0.06) ** 0.5 * 0.075);
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = torso + (arm - torso) * w;
  }
  // The shoulder line carries everything, so it keeps its place there.
  const hold = new Float32Array(n);
  for (let i = 0; i < n; i++) { const m = flat.at[i * 2] > 0 ? "R" : "L", d = toSegment(flat.at[i * 2], flat.at[i * 2 + 1], M[`neck${m}`], M[`shoulder${m}`]); hold[i] = 0.7 * soft(1 - d / 0.05); }
  const sewn = Uint8Array.from(flat.side, (s) => (s === 2 ? 1 : 0)), kind = Uint8Array.from(sleeve, (w) => (w > 0.03 ? 1 : 0));
  const skin = { position: rest, normal: posed.normal, index: body.index }, trunk = Uint8Array.from(posed.arm, (a) => (a < 0.55 ? 1 : 0)), all = new Uint8Array(posed.arm.length).fill(1);
  drape({ position: p, flat: flat.at, index: flat.index, sewn, kind, finders: [new SkinFinder(skin, trunk), new SkinFinder(skin, all)], skin, gap: GAP, steps: 70, stiff: 0.02 + 0.3 * input.stiff, hold });

  // ---- bind: every vertex follows the skin nearest to it, evened out over the cloth ----
  const { start, ring } = neighbours(n, flat.index), bones = body.jointNames.length, weights = new Float32Array(n * bones), find = [new SkinFinder(skin, trunk), new SkinFinder(skin, all)], near = new Uint32Array(n);
  let q: Float32Array = p.slice();
  const even = (v: Float32Array, k: number, times: number): Float32Array => {
    let from = v, to: Float32Array = new Float32Array(v.length);
    for (let s = 0; s < times; s++) { for (let i = 0; i < n; i++) { const a = start[i], e = start[i + 1], f = 0.6 / (e - a || 1); for (let c = 0; c < k; c++) { let sum = 0; for (let r = a; r < e; r++) sum += from[ring[r] * k + c]; to[i * k + c] = from[i * k + c] * 0.4 + f * sum; } } [from, to] = [to, from]; }
    return from;
  };
  for (let i = 0; i < n; i++) near[i] = find[kind[i]].from(q, i * 3);
  for (let r = 0; r < 2; r++) { for (let i = 0; i < n; i++) q.set(rest.subarray(near[i] * 3, near[i] * 3 + 3), i * 3); q = even(q, 3, 16); for (let i = 0; i < n; i++) near[i] = find[kind[i]].walk(q, i * 3, near[i]); }
  const body4 = neighbours(rest.length / 3, body.index), bindIdx = new Uint16Array(n * 4), bindWt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = near[i], take = [v, ...body4.ring.subarray(body4.start[v], body4.start[v + 1])].map((u) => ({ u, d: 1 / (Math.hypot(rest[u * 3] - q[i * 3], rest[u * 3 + 1] - q[i * 3 + 1], rest[u * 3 + 2] - q[i * 3 + 2]) + 0.003) })).sort((a, b) => b.d - a.d).slice(0, 4), sum = take.reduce((s, t) => s + t.d, 0);
    take.forEach(({ u, d }, k) => { bindIdx[i * 4 + k] = u; bindWt[i * 4 + k] = d / sum; for (let j = 0; j < 4; j++) weights[i * bones + body.skinIndex[u * 4 + j]] += (d / sum) * body.skinWeight[u * 4 + j] / 255; });
  }
  const even16 = even(weights, bones, 14), skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const row = [...even16.subarray(i * bones, (i + 1) * bones)].map((w, j) => ({ w, j })).sort((a, b) => b.w - a.w).slice(0, 4), sum = row.reduce((s, r) => s + r.w, 0) || 1;
    // Back to the pose garments are kept in, with the very weights that will move it later.
    const t = [0, 0, 0, 0];
    row.forEach(({ w, j }, k) => { skinIndex[i * 4 + k] = j; skinWeight[i * 4 + k] = w / sum; for (let c = 0; c < 4; c++) t[c] += (w / sum) * posed.turns[j * 4 + c]; });
    const x = p[i * 3] - t[2], y = p[i * 3 + 1] - t[3], det = t[0] * t[0] + t[1] * t[1];
    p[i * 3] = (t[0] * x + t[1] * y) / det; p[i * 3 + 1] = (t[0] * y - t[1] * x) / det;
  }
  // ---- arms down: a second, short settling in that pose ----
  const home = { position: body.position, normal: normalsOf(body.position, body.index), index: body.index };
  drape({ position: p, flat: flat.at, index: flat.index, sewn, kind, finders: [new SkinFinder(home, trunk), new SkinFinder(home, all)], skin: home, gap: GAP, steps: 26, stiff: 0.02 + 0.3 * input.stiff, hold });
  return finish(flat, p, hangFlat(flat, up), { bindIdx, bindWt, skinIndex, skinWeight }, home);
}

/** Front and back of the trunk at a place, widened to where the cloth hangs. By height and by side, because a shoulder is thin where the neck is thick: cloth that starts inside the body is pushed out anywhere, and stays pulled long. */
function profile(p: Float32Array, arm: Float32Array, top: number): (y: number, x: number) => [number, number] {
  const N = 90, H = 1.8, C = 13, WIDE = 0.026, last = clamp(Math.floor((top / H) * N) - 1, 0, N - 1), none = 9, front = new Float32Array(N * C).fill(-none), back = new Float32Array(N * C).fill(none);
  for (let v = 0; v < arm.length; v++) if (arm[v] < 0.6 && p[v * 3 + 1] < top) { const k = clamp(Math.floor((p[v * 3 + 1] / H) * N), 0, N - 1) * C + clamp(Math.round(Math.abs(p[v * 3]) / WIDE), 0, C - 1); front[k] = Math.max(front[k], p[v * 3 + 2]); back[k] = Math.min(back[k], p[v * 3 + 2]); }
  // Cloth falls straight down from what sticks out above it.
  for (let k = (last + 1) * C - 1; k >= 0; k--) if (k < last * C && front[k + C] > -none) { front[k] = Math.max(front[k], front[k + C] - 0.006); back[k] = Math.min(back[k], back[k + C] + 0.006); }
  const at = (g: Float32Array, k: number, c: number) => { const v = g[k * C + c]; return Math.abs(v) < none ? v : 0; };
  return (y, x) => { const k = clamp(Math.floor((y / H) * N), 0, last), u = Math.min(C - 1.001, Math.abs(x) / WIDE), c = Math.floor(u), f = u - c, mix = (g: Float32Array) => at(g, k, c) * (1 - f) + at(g, k, c + 1) * f; return [mix(front), mix(back)]; };
}

/** On a hanger: nearly flat, sleeves straight down. Collar height as on every other garment. */
function hangFlat(f: Flat, up: number): Float32Array {
  const out = new Float32Array(f.side.length * 3), M = f.marks;
  for (let i = 0; i < f.side.length; i++) {
    let x = f.at[i * 2], y = f.at[i * 2 + 1];
    const s = x > 0 ? "R" : "L", m = x > 0 ? 1 : -1, a = M[`shoulder${s}`], b = M[`armpit${s}`], c = [(M[`cuff${s}Outer`][0] + M[`cuff${s}Inner`][0]) / 2, (M[`cuff${s}Outer`][1] + M[`cuff${s}Inner`][1]) / 2], ax = (a[0] + b[0]) / 2, ay = (a[1] + b[1]) / 2;
    const lx = b[0] - a[0], ly = b[1] - a[1], out1 = (m * ((x - a[0]) * -ly + (y - a[1]) * lx)) / Math.hypot(lx, ly), w = y < b[1] && m * (x - b[0]) < 0 ? 0 : soft((out1 + 0.02) / 0.09);
    const turn = -w * Math.max(0, Math.atan2(m * (c[0] - ax), ay - c[1]) - 0.14) * m, dx = x - a[0], dy = y - a[1];
    if (w > 0) { x = a[0] + dx * Math.cos(turn) - dy * Math.sin(turn); y = a[1] + dx * Math.sin(turn) + dy * Math.cos(turn); }
    const thick = soft(f.seam[i] / 0.07) ** 0.6 * (0.02 + 0.014 * Math.sin(x * 38 + y * 3) * soft((M.armpitL[1] - y) / 0.35));
    out[i * 3] = x; out[i * 3 + 1] = y + up; out[i * 3 + 2] = f.side[i] === 2 ? 0 : (f.side[i] === 1 ? -1 : 1) * thick;
  }
  return out;
}

type Bound = Pick<MadeGarment, "bindIdx" | "bindWt" | "skinIndex" | "skinWeight">;
/** Splits layers for the picture, folds the edges in and works out what skin is covered. */
function finish(f: Flat, p: Float32Array, hang: Float32Array, b: Bound, skin: { position: Float32Array; normal: Float32Array }): MadeGarment {
  const n = f.side.length, normal = normalsOf(p, f.index), from: number[] = [], uv1: number[] = [], shift: [number, number, number][] = [], shiftHang: [number, number, number][] = [], weld: number[] = [], flat: number[] = [], index: number[] = [], second = new Map<number, number>();
  const add = (i: number, u: number, v: number, d: [number, number, number] = [0, 0, 0], h: [number, number, number] = [0, 0, 0], w = i, on: Point = [0, 0]) => { from.push(i); flat.push(f.at[i * 2] + on[0], f.at[i * 2 + 1] + on[1]); uv1.push(u, v); shift.push(d); shiftHang.push(h); weld.push(w); return from.length - 1; };
  // Pictures: x below 1 is the front, 1 to 2 the back. `prepare` turns that into places in the atlas.
  for (let i = 0; i < n; i++) add(i, f.photo[i * 2] + (f.side[i] === 1 ? 1 : 0), f.photo[i * 2 + 1]);
  for (let i = 0; i < f.index.length; i += 3) {
    const t = [f.index[i], f.index[i + 1], f.index[i + 2]], back = t.some((v) => f.side[v] === 1);
    for (const v of t) { if (!back || f.side[v] === 1) { index.push(v); continue; } let c = second.get(v); if (c === undefined) second.set(v, c = add(v, f.photo[v * 2] + 1, f.photo[v * 2 + 1])); index.push(c); }
  }
  // A hem: cloth turned in by a finger's width, so that openings show an edge and an inside instead of paper.
  let welds = n;
  const pit = (f.marks.armpitL[1] + f.marks.armpitR[1]) / 2;
  /** The turned-in cloth goes on past the edge of the pattern, so the weave does too. */
  const beyond = (a: number, c: number, v: number, by: number): Point => { const dx = f.at[c * 2] - f.at[a * 2], dy = f.at[c * 2 + 1] - f.at[a * 2 + 1], l = Math.hypot(dx, dy) || 1, k = (f.at[v * 2] * -dy + (f.at[v * 2 + 1] - pit) * dx < 0 ? -by : by) / l; return [-dy * k, dx * k]; };
  for (const { line, name } of f.edges) {
    const back = line.some((v) => f.side[v] === 1), rows = [0.0022, 0.0028, 0.003].map((inwards, r) => line.map((v, k) => {
      const a = line[Math.max(0, k - 1)], c = line[Math.min(line.length - 1, k + 1)], dir = (q: Float32Array, N: [number, number, number]): [number, number, number] => {
        const ex = q[c * 3] - q[a * 3], ey = q[c * 3 + 1] - q[a * 3 + 1], ez = q[c * 3 + 2] - q[a * 3 + 2], l = Math.hypot(ex, ey, ez) || 1, up = [0, 0.004, 0.018][r];
        const ix = (N[1] * ez - N[2] * ey) / l, iy = (N[2] * ex - N[0] * ez) / l, iz = (N[0] * ey - N[1] * ex) / l, sign = name === "neck" ? (iy > 0 ? -1 : 1) : iy < 0 ? -1 : 1, g = sign * up;
        return [ix * g - N[0] * inwards, iy * g - N[1] * inwards, iz * g - N[2] * inwards];
      };
      return add(v, -1, -1, dir(p, [normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]]), dir(hang, [0, 0, back ? -1 : 1]), welds++, beyond(a, c, v, [0.0022, 0.0062, 0.0202][r]));
    })), lip = line.map((v) => (back ? second.get(v) ?? v : v)), all = [lip, ...rows];
    for (let r = 0; r + 1 < all.length; r++) for (let k = 0; k + 1 < line.length; k++) index.push(all[r][k + 1], all[r][k], all[r + 1][k], all[r][k + 1], all[r + 1][k], all[r + 1][k + 1]);
  }
  const N = from.length, pick = <T extends Float32Array | Uint16Array>(src: T, k: number, out: T): T => { from.forEach((i, j) => { for (let c = 0; c < k; c++) out[j * k + c] = src[i * k + c]; }); return out; };
  const base = pick(p, 3, new Float32Array(N * 3)), hung = pick(hang, 3, new Float32Array(N * 3));
  shift.forEach((d, j) => { for (let c = 0; c < 3; c++) { base[j * 3 + c] += d[c]; hung[j * 3 + c] += shiftHang[j][c] - base[j * 3 + c]; } });
  return {
    base, hang: hung, index: Uint32Array.from(index), uv: Float32Array.from(flat), uv1: Float32Array.from(uv1), color: new Uint8Array(N * 4).fill(255).map((c, i) => (i % 4 === 3 ? 0 : c)),
    weld: Uint32Array.from(weld), anchor: Uint32Array.from(from), bindIdx: pick(b.bindIdx, 4, new Uint16Array(N * 4)), bindWt: pick(b.bindWt, 4, new Float32Array(N * 4)), skinIndex: pick(b.skinIndex, 4, new Uint16Array(N * 4)), skinWeight: pick(b.skinWeight, 4, new Float32Array(N * 4)),
    hides: covered(f, p, normal, skin),
  };
}
/** Skin with cloth in front of it, a hand's width away from every opening. */
function covered(f: Flat, p: Float32Array, normal: Float32Array, skin: { position: Float32Array; normal: Float32Array }): Uint8Array {
  const n = f.side.length, rim: number[] = [...new Set(f.edges.flatMap((e) => e.line))], out = new Uint8Array(skin.position.length / 3), cell = 0.04, grid = new Map<string, number[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  const free = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (rim.some((r) => (p[r * 3] - p[i * 3]) ** 2 + (p[r * 3 + 1] - p[i * 3 + 1]) ** 2 + (p[r * 3 + 2] - p[i * 3 + 2]) ** 2 < 0.045 ** 2)) free[i] = 1;
  for (let i = 0; i < n; i++) { const k = key(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }
  for (let v = 0; v < out.length; v++) {
    const [x, y, z] = [skin.position[v * 3], skin.position[v * 3 + 1], skin.position[v * 3 + 2]], [nx, ny, nz] = [skin.normal[v * 3], skin.normal[v * 3 + 1], skin.normal[v * 3 + 2]];
    // Along the way out of the skin, in small steps, until cloth is met.
    for (let t = 0; t < 0.17 && !out[v]; t += 0.02) for (let c = 0; c < 27 && !out[v]; c++) {
      const X = x + nx * t, Y = y + ny * t, Z = z + nz * t, l = grid.get(`${Math.floor(X / cell) + (c % 3) - 1},${Math.floor(Y / cell) + (Math.floor(c / 3) % 3) - 1},${Math.floor(Z / cell) + Math.floor(c / 9) - 1}`);
      if (l?.some((i) => !free[i] && (p[i * 3] - X) ** 2 + (p[i * 3 + 1] - Y) ** 2 + (p[i * 3 + 2] - Z) ** 2 < 0.015 ** 2 && normal[i * 3] * nx + normal[i * 3 + 1] * ny + normal[i * 3 + 2] * nz > 0.3)) out[v] = 1;
    }
  }
  return out;
}
