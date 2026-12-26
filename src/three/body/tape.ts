import { Vector3 } from "three";
import type { BodyKey, BodyModel } from "@/contracts";
import type { BodyData, FineTapeId, TapeId } from "./data";
import { hull } from "./hull";

/** Where the tape for a measure lies, on the body as it stands. `ring` closes on itself, a path runs from end to end. */
export interface TapeOnBody { ring: boolean; points: Vector3[] }
export interface Standing {
  /** Rest pose, as the solver measures it. */ rest: Float32Array;
  /** A vertex and a joint as they are drawn, world metres. */ vertex(v: number, out: Vector3): Vector3; joint(name: string, out: Vector3): Vector3;
}

const RINGS: Partial<Record<BodyKey, TapeId | FineTapeId>> = {
  bust: "bust", chest: "chest", waist: "waist", waistHeight: "waist", hip: "hip", thigh: "thigh", calf: "calf", neck: "neck", underbust: "underbust",
  upperChest: "upperChest", abdomen: "abdomen", highHip: "highHip", upperArm: "upperArm", forearm: "forearm", wrist: "wrist", knee: "knee", ankle: "ankle",
};
const LEVEL = [[1, 0, 0], [0, 0, 1]];

interface Marks { heel: number; toe: number; crown: number; sole: number }
const marks = new WeakMap<BodyData, Marks>();
/** The ends of the solver's lengths, on the left foot and the top of the head. */
function marksOf(d: BodyData): Marks {
  const known = marks.get(d), p = d.position;
  if (known) return known;
  const m: Marks = { heel: -1, toe: -1, sole: -1, crown: d.points.crown.reduce((a, b) => (p[a * 3 + 1] > p[b * 3 + 1] ? a : b)) };
  for (let v = 0; v < d.vertexCount; v++) {
    if (p[v * 3 + 1] > 0.05 || p[v * 3] < 0) continue;
    if (m.heel < 0 || p[v * 3 + 2] < p[m.heel * 3 + 2]) m.heel = v;
    if (m.toe < 0 || p[v * 3 + 2] > p[m.toe * 3 + 2]) m.toe = v;
    if (m.sole < 0 || p[v * 3 + 1] < p[m.sole * 3 + 1]) m.sole = v;
  }
  marks.set(d, m);
  return m;
}

/** null: the measure has no place on the body, like weight or muscle. */
export function tapeOn(d: BodyData, key: BodyKey, model: BodyModel | undefined, s: Standing): TapeOnBody | null {
  const at = (v: number) => s.vertex(v, new Vector3()), bone = (n: string) => s.joint(n, new Vector3()), id = key === "chest" && model === "female" ? "bust" : RINGS[key];
  if (id) {
    const tape = d.tapes[id as TapeId] ?? d.fine?.tapes[id as FineTapeId];
    if (!tape) return null;
    // The same points a real tape would touch: it spans the hollows.
    const dirs = d.fine?.planes[id as FineTapeId] ?? LEVEL, flat = new Float64Array(tape.length * 2), b = new Vector3();
    tape.forEach(([v, w, t], i) => dirs.forEach((u, k) => { for (let c = 0; c < 3; c++) flat[i * 2 + k] += u[c] * (s.rest[v * 3 + c] * (1 - t) + s.rest[w * 3 + c] * t); }));
    return { ring: true, points: hull(flat, tape.map((_, i) => i)).map((i) => { const [v, w, t] = tape[i]; return at(v).lerp(s.vertex(w, b), t); }) };
  }
  const { heel, toe, crown, sole } = marksOf(d), foot = () => at(sole);
  /** Straight down from a point to the floor the foot stands on. */
  const down = (p: Vector3) => [p, p.clone().setY(foot().y)];
  const path = (points: Vector3[]): TapeOnBody => ({ ring: false, points });
  switch (key) {
    case "height": return path(down(at(crown)));
    case "shoulder": return path(d.points.shoulder.map(at));
    case "arm": return path([at(d.points.acromion), bone("lowerarm_l"), bone("hand_l")]);
    case "leg": return path([bone("thigh_l"), bone("calf_l"), foot()]);
    case "inseam": return path(down(at(d.points.crotch)));
    case "torso": return path([bone("neck_01"), bone("thigh_l").lerp(bone("thigh_r"), 0.5)]);
    case "shoe": case "footLength": return path([at(heel), at(toe)]);
    default: return null;
  }
}

/** One point of a tape in the picture. depth: smaller is nearer. */
export interface Seen { x: number; y: number; depth: number }
/** Left to right. Of a ring only the half on the side of the camera: the other lies behind the body. */
export function facing(points: Seen[], ring: boolean): Seen[] {
  if (points.length < 2) return [];
  if (!ring) return points[0].x <= points[points.length - 1].x ? points : [...points].reverse();
  const n = points.length, l = points.reduce((a, p, i) => (p.x < points[a].x ? i : a), 0), r = points.reduce((a, p, i) => (p.x > points[a].x ? i : a), 0);
  const walk = (by: number) => { const out = [points[l]]; for (let i = l; i !== r;) { i = (i + by + n) % n; out.push(points[i]); } return out; };
  // Compared where both ways cross the middle, because one of them may hold more points than the other.
  const mid = (points[l].x + points[r].x) / 2, depth = (way: Seen[]) => {
    for (let i = 1; i < way.length; i++) if (way[i].x >= mid) { const a = way[i - 1], b = way[i], t = b.x === a.x ? 0 : (mid - a.x) / (b.x - a.x); return a.depth + (b.depth - a.depth) * t; }
    return way[0].depth;
  };
  const a = walk(1), b = walk(-1);
  return depth(a) <= depth(b) ? a : b;
}
