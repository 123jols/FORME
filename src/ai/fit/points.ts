/** Finds the points of a top in its cutout: the paper garment says where each part is, the outline says exactly where its corner lies. Pure. */
import { findOutline, topPoints, type Outline } from "./marks";
import { distance, nearest, spread } from "./outline";
import { poseTop, type SleeveHint } from "./pose";
import { cleanMask } from "./shape";
import type { Marks, Point } from "./template";
import { resample } from "../vision/saliency";

export interface FoundPoints { /** 0..1 of the picture, left and right as seen */ marks: Marks; outline: Point[]; /** 0..1, how well body and sleeves explain the whole silhouette */ agree: number; /** how far a collar stands above the shoulders, in halves of the chest */ collar: number; /** width / height of the picture */ aspect: number }
const SIDE = 110;
/** Below this the silhouette is no single top laid flat: folded, covered, or two things at once. */
export const SURE = 0.88;

export function findPoints(alpha: Uint8ClampedArray, w: number, h: number, sleeves: SleeveHint, given: Marks | null, hood = false): FoundPoints | null {
  const mask = cleanMask(alpha, w, h), { width: W, height: H } = mask, o = findOutline((i) => mask.data[i] === 1, W, H);
  if (!o) return null;
  const outline = spread([...o.loop, o.loop[0]], 401).slice(0, -1).map(([x, y]): Point => [(x + 0.5) / W, (y + 0.5) / H]);
  if (given) return { marks: given, outline, agree: 1, collar: rise(given, outline, w / h), aspect: w / h };
  const k = SIDE / Math.max(W, H), sw = Math.max(1, Math.round(W * k)), sh = Math.max(1, Math.round(H * k)), rgba = new Uint8ClampedArray(W * H * 4);
  mask.data.forEach((v, i) => { rgba[i * 4] = v * 255; });
  const small = resample({ data: rgba, width: W, height: H }, sw, sh).data, p = poseTop(Uint8Array.from({ length: sw * sh }, (_, i) => (small[i * 4] > 127 ? 1 : 0)), sw, sh, sleeves);
  if (!p) return null;
  const at = Object.fromEntries(Object.entries(p.points).map(([n, [x, y]]) => [n, [(x / sw) * W, (y / sh) * H] as Point])), marks = snap(at, o, W, H, p.pose.L.length + p.pose.R.length < p.pose.half * 0.5);
  trunkOf(marks, mask.data, W, H);
  if (hood) belowHood(marks, o);
  const unit: Marks = Object.fromEntries(Object.entries(marks).map(([n, [x, y]]) => [n, [Math.min(1, Math.max(0, x / W)), Math.min(1, Math.max(0, y / H))] as Point]));
  return { marks: unit, outline, agree: p.agree, collar: rise(unit, outline, w / h), aspect: w / h };
}

/** Under a sleeve that lies over it, the side of the trunk is only a guess of the paper garment, mostly too far in. Further down it often shows: beside a gap with the sleeve behind it, or below the end of a sleeve. There the points are moved out onto it. */
function trunkOf(m: Marks, on: ArrayLike<number>, w: number, h: number): void {
  const y0 = (m.armpitL[1] + m.armpitR[1]) / 2, y1 = (m.hemL[1] + m.hemR[1]) / 2, pit = m.armpitR[0] - m.armpitL[0], cx = Math.round((m.armpitL[0] + m.armpitR[0] + m.hemL[0] + m.hemR[0]) / 4), seen = { L: [] as number[], R: [] as number[] };
  for (let y = Math.max(0, Math.round(y0 + (y1 - y0) * 0.08)); y < Math.min(h, y0 + (y1 - y0) * 0.92); y++) {
    if (!on[y * w + cx]) continue;
    for (const [s, step] of [["L", -1], ["R", 1]] as const) {
      const end = Math.max(m[`cuffTop${s}`]?.[1] ?? -1, m[`cuffUnder${s}`]?.[1] ?? -1);
      let x = cx;
      while (x > 0 && x < w - 1 && on[y * w + x + step]) x += step;
      if (x < 2 || x > w - 3) continue;
      let sleeve = end >= 0 && y > end + pit * 0.03;
      for (let q = x + step * 3, n = 0; !sleeve && q >= 0 && q < w; q += step) { n = on[y * w + q] ? n + 1 : 0; sleeve = n > pit * 0.07; }
      if (sleeve) seen[s].push(x);
    }
  }
  for (const [s, out] of [["L", -1], ["R", 1]] as const) {
    if (seen[s].length < Math.max(4, (y1 - y0) * 0.08)) continue;
    const v = seen[s].sort((a, b) => a - b), x = v[v.length >> 1], more = (x - m[`armpit${s}`][0]) * out;
    if (more < pit * 0.02 || more > pit * 0.25) continue;
    m[`armpit${s}`] = [x, m[`armpit${s}`][1]];
    if ((x - m[`hem${s}`][0]) * out > pit * 0.04) m[`hem${s}`] = [x - out * pit * 0.02, m[`hem${s}`][1]];
  }
  m.hemC = [(m.hemL[0] + m.hemR[0]) / 2, m.hemC[1]];
}
/** A hood stands or lies above the shoulders and looks like a very wide collar. The garment begins where it joins them: at the hollow between hood and shoulder. */
function belowHood(m: Marks, o: Outline): void {
  const half = distance(m.armpitL, m.armpitR) / 2, cx = (m.armpitL[0] + m.armpitR[0]) / 2, loop = spread([...o.loop, o.loop[0]], 601).slice(0, -1), n = loop.length, arm = Math.max(3, Math.round((half * 0.2) / (distance(loop[1], loop[0]) || 1)));
  const join = (left: boolean): Point | null => {
    let best = 0.22, at: Point | null = null;
    loop.forEach((p, i) => {
      const out = (left ? cx - p[0] : p[0] - cx) / half;
      if (out < 0.2 || out > 1.1 || p[1] > m[left ? "armpitL" : "armpitR"][1] - half * 0.3) return;
      const a = loop[(i - arm + n) % n], b = loop[(i + arm) % n], turn = -Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]));
      if (turn > best) { best = turn; at = p; }
    });
    return at;
  }, L = join(true), R = join(false);
  if (!L && !R) return;
  // One side alone shows the height for both, as long as the garment hangs straight.
  const y = { L: (L ?? R)![1], R: (R ?? L)![1] };
  for (const s of ["L", "R"] as const) {
    const m1 = s === "L" ? -1 : 1, x = cx + m1 * half * 0.92, line = loop.filter((p) => p[1] > y[s] - half * 0.05 && p[1] < m[`armpit${s}`][1] && (p[0] - cx) * m1 > 0), edge = line.sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0];
    m[`neck${s}`] = [cx + m1 * half * 0.36, y[s] - half * 0.06];
    if (m[`shoulder${s}`][1] < y[s] + half * 0.02) m[`shoulder${s}`] = edge && Math.abs(edge[0] - x) < half * 0.2 ? edge : [x, y[s] + half * 0.1];
  }
}
const rise = (m: Marks, outline: Point[], aspect: number): number => ((m.neckL[1] + m.neckR[1]) / 2 - Math.min(...outline.filter(([x]) => x > m.neckL[0] && x < m.neckR[0]).map((p) => p[1]), 1)) / (((m.armpitR[0] - m.armpitL[0]) * aspect) / 2 || 1);

/** Moves the points of the paper garment onto the real corners beside them. A point with nothing beside it, such as an armpit under a sleeve, stays. */
function snap(at: Record<string, Point>, o: Outline, w: number, h: number, bare: boolean): Marks {
  const half = distance(at.armpitL, at.armpitR) / 2, loop = spread([...o.loop, o.loop[0]], 601).slice(0, -1), n = loop.length, arm = Math.max(3, Math.round((half * 0.16) / (distance(loop[1], loop[0]) || 1))), out: Marks = {};
  const inside = ([x, y]: Point) => x > 1.5 && y > 1.5 && x < w - 2.5 && y < h - 2.5;
  /** Turn of the outline there: positive at an outer corner, negative in a hollow. */
  const bend = loop.map((p, i) => { const a = loop[(i - arm + n) % n], b = loop[(i + arm) % n], c = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), d = (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]); return Math.atan2(c, d); });
  const corner = (p: Point, reach: number, sign: 1 | -1, near = 0.9, not?: Point, least = 0.35): Point | null => { let best = -1, score = least; loop.forEach((q, i) => { const d = distance(p, q); if (d > reach || !inside(q) || (not && distance(q, not) < half * 0.3)) return; const s = bend[i] * sign - (d / reach) * near; if (s > score) { score = s; best = i; } }); return best < 0 ? null : loop[best]; };
  const beside = (p: Point, reach: number): Point => { const q = loop[nearest(loop, p)]; return distance(p, q) < reach ? q : p; };
  const read = topPoints(o, null), shown = { L: false, R: false };
  for (const s of ["L", "R"] as const) {
    const seen = read?.[s], near = (p: Point | undefined, q: Point, reach: number) => (p && distance(p, q) < reach ? p : null), get = (k: string) => at[`${k}${s}`];
    out[`neck${s}`] = near(seen?.neck, get("neck"), half * 0.22) ?? corner(get("neck"), half * 0.2, -1) ?? beside(get("neck"), half * 0.2);
    // Where the top line turns down into the sleeve. A sleeve laid straight out has no such turn.
    out[`shoulder${s}`] = corner(get("shoulder"), half * 0.36, 1, 0.45, undefined, 0.12) ?? beside(get("shoulder"), half * 0.2);
    const hollow = (seen && !seen.meets && !seen.bare ? near(seen.armpit, get("armpit"), half * 0.3) : null) ?? corner(get("armpit"), half * 0.22, -1);
    shown[s] = !!hollow || bare;
    out[`armpit${s}`] = hollow ?? (bare ? beside(get("armpit"), half * 0.2) : get("armpit"));
    const tip = bare ? undefined : (corner(get("cuffTop"), half * 0.3, 1) ?? beside(get("cuffTop"), half * 0.2));
    out[`hem${s}`] = corner(get("hem"), half * 0.42, 1, 0.9, tip) ?? beside(get("hem"), half * 0.12);
    if (!tip) continue;
    out[`cuffTop${s}`] = tip;
    const under = corner(get("cuffUnder"), half * 0.3, 1, 0.9, out[`hem${s}`]);
    out[`cuffUnder${s}`] = under && distance(under, out[`cuffTop${s}`]) > half * 0.18 ? under : beside(get("cuffUnder"), half * 0.12);
    out[`elbowOut${s}`] = beside(get("elbowOut"), half * 0.2); out[`elbowIn${s}`] = beside(get("elbowIn"), half * 0.12);
  }
  // Both sides of one garment are alike. A side that reaches further out took a cuff for the corner of the hem, and one far lower or higher some fold.
  const cx = (at.hemL[0] + at.hemR[0] + out.neckL[0] + out.neckR[0]) / 4, wide = { L: cx - out.hemL[0], R: out.hemR[0] - cx }, lean = (at.hemL[0] + at.hemR[0] - at.neckL[0] - at.neckR[0]) / 2;
  if (Math.abs(lean) < half * 0.25) {
    if (Math.abs(wide.L - wide.R) > half * 0.09) { const [good, bad] = wide.L < wide.R ? (["L", "R"] as const) : (["R", "L"] as const), y = at[`hem${bad}`][1] + out[`hem${good}`][1] - at[`hem${good}`][1]; out[`hem${bad}`] = [2 * cx - out[`hem${good}`][0], y]; }
    else if (Math.abs(out.hemL[1] - out.hemR[1]) > half * 0.22) { const l = distance(out.hemL, at.hemL) < distance(out.hemR, at.hemR); if (l) out.hemR = beside([2 * cx - out.hemL[0], out.hemL[1]], half * 0.2); else out.hemL = beside([2 * cx - out.hemR[0], out.hemR[1]], half * 0.2); }
  }
  // An armpit under the sleeve cannot be seen. The trunk goes up from the hem, leaning in a little, and never out.
  for (const s of ["L", "R"] as const) if (!shown[s]) { const [hx, hy] = out[`hem${s}`], [px, py] = out[`armpit${s}`], m = s === "L" ? 1 : -1, x = hx + m * 0.06 * Math.abs(cx - hx); if ((px - x) * m < 0 && hy < h - 2.5) out[`armpit${s}`] = [x, py]; }
  const mid = (out.hemL[0] + out.hemR[0]) / 2, low = loop.filter(([x, y]) => Math.abs(x - mid) < half * 0.06 && y > at.hemC[1] - half * 0.4).sort((a, b) => b[1] - a[1])[0];
  out.hemC = low ? [mid, low[1]] : [mid, Math.max(out.hemL[1], out.hemR[1])];
  return out;
}
/** The middle of the front collar seam lies under the collar, so it follows from the pattern. */
export function withNeck(m: Marks, t: { marks: Record<string, Point> }, aspect: number): Marks {
  if (m.neckC || !m.neckL || !m.neckR) return m;
  const { neckL, neckR, neckC } = t.marks, drop = neckL && neckR && neckC ? (neckC[1] - (neckL[1] + neckR[1]) / 2) / (distance(neckL, neckR) || 1) : 0.4;
  return { ...m, neckC: [(m.neckL[0] + m.neckR[0]) / 2, (m.neckL[1] + m.neckR[1]) / 2 + drop * Math.hypot((m.neckR[0] - m.neckL[0]) * aspect, m.neckR[1] - m.neckL[1])] };
}
