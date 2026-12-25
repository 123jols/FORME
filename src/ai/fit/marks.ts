/** Finds collar, shoulders, armpits, sleeve ends and hem of a top laid flat, from its outline alone. Suggestions: the person can drag every one. Pure. */
import { components, resample } from "../vision/saliency";
import { area, distance, spread, trace } from "./outline";
import type { Island, Marks, Point } from "./template";

const SIDE = 420, N = 220;
export interface Found { /** 0..1 of the picture. Names as seen by the viewer. */ marks: Marks; /** outline of the garment, 0..1, clockwise from its top */ outline: Point[]; /** what the reading is unsure about */ doubt: Doubt[] }

export interface Outline { /** clockwise as seen, from the middle of the collar */ loop: Point[]; topI: number; hemI: number; cx: number; /** width of the body without sleeves */ bw: number; box: { x0: number; y0: number; x1: number; y1: number }; solid: (x: number, y: number) => boolean }
/** Walks round the largest piece of a mask and finds its middle. */
export function findOutline(on: (i: number) => boolean, W: number, H: number): Outline | null {
  const { parts, label } = components(on, W, H), main = parts[0];
  if (!main || main.size < W * H * 0.04) return null;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && label[y * W + x] === main.id;
  let sx = main.x0;
  while (sx < main.x1 && !solid(sx, main.y0)) sx++;
  let loop = trace(solid, W, H, [sx, main.y0]);
  if (area(loop) < 0) loop = loop.reverse();
  // The body's middle, read where a flat top is only as wide as its body.
  const bh = main.y1 - main.y0, rows: Point[] = [];
  for (let y = Math.round(main.y0 + bh * 0.6); y < main.y0 + bh * 0.88; y++) {
    let best = 0, b0 = 0, run = 0;
    for (let x = 0; x <= W; x++) if (solid(x, y)) run++; else { if (run > best) { best = run; b0 = x - run; } run = 0; }
    if (best) rows.push([b0, best]);
  }
  if (rows.length < 4) return null;
  const mid = (c: 0 | 1) => rows.map((r) => r[c]).sort((a, b) => a - b)[rows.length >> 1], bw = mid(1), cx = mid(0) + bw / 2;
  const middle = (top: boolean) => loop.reduce((b, p, i) => (Math.abs(p[0] - cx) < 1.5 && (b < 0 || (top ? p[1] < loop[b][1] : p[1] > loop[b][1])) ? i : b), -1), topI = middle(true), hemI = middle(false);
  return topI < 0 || hemI < 0 ? null : { loop, topI, hemI, cx, bw, box: main, solid };
}

export interface Half { hem: Point; armpit: Point; /** lower end of the sleeve's edge */ under: Point; /** upper end */ top: Point; neck: Point; shoulder: Point; /** no sleeve at all */ bare: boolean; /** the sleeve lies against the body up to here, so the armpit does not show */ meets: Point | null }
/** hiddenL, hiddenR: that side could not be read and mirrors the other. attached: sleeves lie against the body. uneven: the two sides do not agree. bare: no sleeves found. */
export type Doubt = "hiddenL" | "hiddenR" | "attached" | "uneven" | "bare";
export interface TopPoints { L: Half; R: Half; doubt: Doubt[] }

/** Hollows of an open line against its own convex hull. `a` and `b` are where the hollow begins and ends, `at` its deepest point. */
function hollows(line: Point[], left: boolean): { a: number; b: number; at: number; depth: number }[] {
  const turn = (o: Point, p: Point, q: Point) => ((p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])) * (left ? 1 : -1), hull: number[] = [];
  // Walking the outline from hem to collar, the outside is always on the same hand, so one pass is enough.
  line.forEach((p, i) => { while (hull.length > 1 && turn(line[hull[hull.length - 2]], line[hull[hull.length - 1]], p) <= 0) hull.pop(); hull.push(i); });
  return hull.slice(1).flatMap((b, k) => {
    const a = hull[k], [ax, ay] = line[a], dx = line[b][0] - ax, dy = line[b][1] - ay, l = Math.hypot(dx, dy) || 1;
    let at = a, depth = 0;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((line[i][0] - ax) * dy - (line[i][1] - ay) * dx) / l; if (d > depth) { depth = d; at = i; } }
    return depth > 0 ? [{ a, b, at, depth }] : [];
  });
}
const deepest = (h: ReturnType<typeof hollows>) => h.reduce<(typeof h)[number] | null>((m, x) => (!m || x.depth > m.depth ? x : m), null);

/** `ratio`: how far out the shoulder seam lies between collar and armpit, from the garment's pattern when there is one. */
export function topPoints({ loop, topI, hemI, cx, bw: wide, box }: Outline, ratio: number | null): TopPoints | null {
  const n = loop.length, bh = box.y1 - box.y0, walk = (from: number, to: number) => { const out: Point[] = []; for (let i = from; ; i = (i + 1) % n) { out.push(loop[i]); if (i === to) return out; } };
  // Clockwise as seen, the way from the hem to the collar runs up the left side.
  const lines = { L: spread(walk(hemI, topI), N), R: spread(walk(topI, hemI).reverse(), N) }, out = (p: Point) => Math.abs(p[0] - cx), step = (l: Point[]) => distance(l[1], l[0]) || 1;
  /** The hollow between body and sleeve: beside the body, and not up at the collar. */
  const joint = (line: Point[], left: boolean) => deepest(hollows(line, left).filter((h) => h.depth > wide * 0.018 && out(line[h.at]) > wide * 0.24 && line[h.at][1] > box.y0 + bh * 0.1 && line[h.b][1] > box.y0 + bh * 0.1 && out(line[h.b]) > out(line[h.at])));
  const j = { L: joint(lines.L, true), R: joint(lines.R, false) }, reach = [j.L && out(lines.L[j.L.at]), j.R && out(lines.R[j.R.at])].filter((x): x is number => !!x), body = reach.length ? Math.min(wide, reach.length > 1 ? reach[0] + reach[1] : reach[0] * 2) : wide;

  const solve = (side: "L" | "R"): Half => {
    const line = lines[side], left = side === "L", sign = left ? -1 : 1, h = j[side], per = step(line), upTo = line.length - 1;
    const wedge = (i: number, arm: number) => { const p = line[Math.max(0, i - arm)], q = line[Math.min(upTo, i + arm)], o = line[i]; return Math.PI - Math.acos(Math.max(-1, Math.min(1, ((p[0] - o[0]) * (q[0] - o[0]) + (p[1] - o[1]) * (q[1] - o[1])) / ((distance(p, o) || 1) * (distance(q, o) || 1))))); };
    // Collar: the inner corner where it rises from the shoulder, or else the highest point beside the middle.
    const upper = line.map((p, i) => ({ p, i })).filter(({ p, i }) => i > upTo * 0.5 && out(p) > body * 0.09 && out(p) < body * 0.4 && p[1] < box.y0 + bh * 0.3), peak = upper.reduce<(typeof upper)[number] | null>((m, x) => (!m || x.p[1] < m.p[1] ? x : m), null);
    const from = upper[0]?.i ?? upTo, rise = deepest(hollows(line.slice(Math.max(0, from - 12)), left).filter((x) => { const p = line[Math.max(0, from - 12) + x.at]; return x.depth > body * 0.012 && line[Math.max(0, from - 12) + x.b][1] < p[1] - body * 0.025 && out(p) > body * 0.09 && out(p) < body * 0.4; })), neckAt = rise ? Math.max(0, from - 12) + rise.at : (peak?.i ?? Math.round(upTo * 0.9)), neck = line[neckAt];
    const corner = (to: number) => line.slice(0, to + 1).reduce((m, p) => (out(p) + (p[1] - box.y0) > out(m) + (m[1] - box.y0) ? p : m), line[0]);
    const seam = (armpit: Point, top: number) => { const x = neck[0] + (armpit[0] - neck[0]) * (ratio ?? 0.88); return line.slice(top, neckAt + 1).reduce((m, p) => (Math.abs(p[0] - x) < Math.abs(m[0] - x) ? p : m), line[Math.min(top, neckAt)]); };
    if (!h) { const armpit: Point = [cx + sign * (body / 2), box.y0 + Math.min(bh * 0.45, body * 0.5)], shoulder = seam(armpit, Math.round(upTo * 0.5)); return { hem: corner(Math.round(upTo * 0.5)), armpit, under: armpit, top: shoulder, neck, shoulder, bare: true, meets: null }; }
    // The end of the sleeve: two corners with a straight edge between, far from the shoulder.
    const tip = line[h.b], root: Point = [neck[0] + sign * body * 0.25, neck[1] + body * 0.12], far = Math.max(...line.slice(h.at, neckAt).map((p) => distance(p, root))), arm = Math.max(3, Math.round((body * 0.09) / per));
    /** The hollow ends far below the shoulder: then its deepest point is where the sleeve leaves the body, not the armpit. */
    const low = line[h.at][1] > neck[1] + body * 0.8;
    let best = { score: -Infinity, u: h.b, t: Math.min(neckAt, h.b + Math.round((body * 0.25) / per)) };
    for (let u = h.at + 1; u <= h.b + arm && u < neckAt; u++) if (distance(line[u], root) > far * 0.6 && (low || distance(line[u], line[h.at]) > distance(tip, line[h.at]) * 0.5)) for (let t = Math.max(u + 2, h.b - arm); t < neckAt; t++) {
      const c = distance(line[u], line[t]);
      if (c > body * 0.6 || distance(line[t], root) < far * 0.6) continue;
      if (c < body * 0.09) continue;
      const [ax, ay] = line[u], dx = line[t][0] - ax, dy = line[t][1] - ay;
      let bow = 0;
      for (let k = u + 1; k < t; k++) bow = Math.max(bow, Math.abs((line[k][0] - ax) * dy - (line[k][1] - ay) * dx) / c);
      const score = wedge(u, arm) + wedge(t, arm) - (bow / c) * 6 - (2 * Math.min(distance(line[u], tip), distance(line[t], tip))) / body;
      if (score > best.score) best = { score, u, t };
    }
    const under = line[best.u], top = line[best.t], inner = distance(line[h.at], under), outer = distance(root, top);
    const attached = low && inner < outer * 0.42;
    const armpit: Point = attached ? [line[h.at][0], Math.min(line[h.at][1], neck[1] + body * 0.5)] : line[h.at];
    return { hem: corner(h.at), armpit, under, top, neck, shoulder: seam(armpit, best.t), bare: false, meets: attached ? line[h.at] : null };
  };
  let L = solve("L"), R = solve("R");
  const doubt: Doubt[] = [], apart = (a: number, b: number) => Math.abs(a - b) > 0.3 * Math.max(a, b);
  // Something lies over one side, or its sleeve is folded away: the clear side is mirrored, and the person is asked to look.
  const mirror = (s: Half): Half => { const m = ([x, y]: Point): Point => [2 * cx - x, y]; return { ...s, hem: m(s.hem), armpit: m(s.armpit), under: m(s.under), top: m(s.top), neck: m(s.neck), shoulder: m(s.shoulder), meets: s.meets && m(s.meets) }; };
  if (L.bare !== R.bare) { doubt.push(L.bare ? "hiddenL" : "hiddenR"); if (L.bare) L = mirror(R); else R = mirror(L); }
  else if (!!L.meets !== !!R.meets) { /* one sleeve spread, one against the body: both readings stand */ }
  else if (!L.bare && Math.abs(L.armpit[1] - R.armpit[1]) > body * 0.16) {
    // The higher armpit is the real one: whatever covers a side fills its hollow from above.
    if (L.armpit[1] < R.armpit[1]) { R = { ...mirror(L), neck: R.neck, hem: R.hem }; doubt.push("hiddenR"); } else { L = { ...mirror(R), neck: L.neck, hem: L.hem }; doubt.push("hiddenL"); }
  }
  if (L.meets || R.meets) doubt.push("attached");
  if (L.bare && R.bare) doubt.push("bare");
  if (!doubt.length && !L.bare && (apart(distance(L.shoulder, L.top), distance(R.shoulder, R.top)) || apart(distance(L.under, L.top), distance(R.under, R.top)) || Math.abs(out(L.neck) - out(R.neck)) > body * 0.12)) doubt.push("uneven");
  return { L, R, doubt };
}

/** The same points in the names of the garment templates. */
export function findTopMarks(alpha: Uint8ClampedArray, w: number, h: number, island: Island): Found | null {
  const k = Math.min(1, SIDE / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), rgba = new Uint8ClampedArray(alpha.length * 4);
  alpha.forEach((a, i) => { rgba[i * 4] = a; });
  const small = resample({ data: rgba, width: w, height: h }, W, H).data, o = findOutline((i) => small[i * 4] > 128, W, H), t = island.marks;
  const p = o && topPoints(o, t.neckL && t.shoulderL && t.armpitL ? (t.neckL[0] - t.shoulderL[0]) / (t.neckL[0] - t.armpitL[0] || 1) : null);
  if (!o || !p) return null;
  const { L, R, doubt } = p, drop = t.neckL && t.neckR && t.neckC ? (t.neckC[1] - (t.neckL[1] + t.neckR[1]) / 2) / (distance(t.neckL, t.neckR) || 1) : 0.4;
  const px: Marks = {
    neckL: L.neck, neckR: R.neck, neckC: [(L.neck[0] + R.neck[0]) / 2, (L.neck[1] + R.neck[1]) / 2 + drop * distance(L.neck, R.neck)], shoulderL: L.shoulder, shoulderR: R.shoulder, armpitL: L.armpit, armpitR: R.armpit,
    hemL: L.hem, hemR: R.hem, hemC: o.loop[o.hemI], cuffUnderL: L.under, cuffTopL: L.top, cuffUnderR: R.under, cuffTopR: R.top,
  };
  const unit = ([x, y]: Point): Point => [(x + 0.5) / W, (y + 0.5) / H];
  return { marks: Object.fromEntries(Object.entries(px).map(([name, q]) => [name, unit(q)])), outline: spread([...o.loop.slice(o.topI), ...o.loop.slice(0, o.topI + 1)], 400).slice(0, -1).map(unit), doubt };
}
