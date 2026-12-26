/** Where the rack stands and how clothes share its rail. Pure maths, metres. */
import { beat, mix } from "@/motion/wardrobe";

/** Life size. `step`: how far the hand moves for one piece. */
export const RACK = { height: 1.6, corner: 0.07, foot: 0.44, bar: 0.075, step: 0.3, min: 0.95, max: 1.95, z: -0.12 };
/** Room for clothes under a rail that has no stand. */
const DROP = { short: 0.98, long: 1.24 };

/** x: middle. y: the rail. scale: 1 is life size. length: of the rail. room: for clothes on it, in life-size metres. floor: clothes end above it. free: the rail runs out of the picture on both sides. */
export interface Stand { x: number; y: number; scale: number; length: number; room: number; floor: number; free: boolean }
export interface RoomBox { x: number; y: number; width: number; height: number }

/** A rack on the floor where the room reaches the floor and is tall enough, else a rail that crosses the room from edge to edge. */
export function standIn(r: RoomBox, long: boolean): Stand {
  const bottom = r.y - r.height / 2, top = r.y + r.height / 2;
  if (bottom < 0.3 && top > 1.25 && r.height > 1.2) {
    const scale = Math.min(1, (top - 0.05) / RACK.height, (r.width * 0.96) / RACK.min), length = Math.min(RACK.max, Math.max(RACK.min, (r.width * 0.94) / scale));
    return { x: r.x, y: RACK.height * scale, scale, length, room: length - 0.1, floor: (RACK.bar + 0.09) * scale, free: false };
  }
  // In a high room the mannequin is small, and the clothes grow beyond its size to use the space.
  const fits = r.height / (long ? DROP.long : DROP.short), scale = Math.min(fits * 0.97, Math.max(1.2, fits * 0.55));
  return { x: r.x, y: top - 0.07 * scale, scale, length: r.width / scale + 1.2, room: (r.width / scale) * 0.97, floor: bottom + 0.015 * scale, free: true };
}

/** Half the width of a piece as it is seen when turned by yaw. */
export const halfSeen = (size: { x: number; z: number }, yaw: number): number => (size.x * Math.abs(Math.cos(yaw)) + size.z * Math.abs(Math.sin(yaw))) / 2;

/** What one piece needs on the rail: half its width at rest, turned edge on, and facing the camera. big: 0 at rest, 1 in front. share: 0 not on show, 1 on show. */
export interface Wide { rest: number; edge: number; front: number; big: number; share: number }
/** Air between two pieces, metres. */
const AIR = { least: 0.025, most: 0.12 };
/** Side by side around the middle of the rail, the front piece with all the width it needs. Where that is too much for the rail the others turn edge on,
 *  and only then overlap each other. x: hook from the middle of the rail. tight: 0 at rest, 1 edge on. */
export function hangOut(pieces: readonly Wide[], room: number): { x: number[]; tight: number } {
  let front = 0, rest = 0, edge = 0, n = 0;
  for (const p of pieces) { const s = p.share, side = s * (1 - p.big); front += 2 * p.front * p.big * s; rest += 2 * p.rest * side; edge += 2 * p.edge * side; n += s; }
  const left = room - front - AIR.least * n, tight = rest <= left ? 0 : Math.min(1, (rest - left) / Math.max(1e-6, rest - edge));
  const over = tight < 1 ? 1 : Math.max(0.2, Math.min(1, left / Math.max(1e-6, edge))), air = AIR.least + Math.min(AIR.most - AIR.least, Math.max(0, left - rest) / Math.max(1, n));
  const x: number[] = [];
  let at = 0;
  for (const p of pieces) { const half = p.share * (mix(mix(p.rest, p.edge, tight) * over, p.front, p.big) + air / 2); x.push(at + half); at += 2 * half; }
  return { x: x.map((v) => v - at / 2), tight };
}
/** The middle of the pieces on show: it stays inside the row, so that the rail is as full at its ends as in the middle. */
export const windowAt = (at: number, count: number, near: number): number => Math.min(Math.max(at, near), Math.max(near, count - 1 - near));

/** People never hang two pieces alike: share of the resting turn, by place on the rail. */
const turnOf = (i: number): number => 0.55 + 0.45 * ((i * 0.618034 + 0.35) % 1);
/** The front piece looks at the camera. */ export const FRONT_YAW = 0.12;
export const EDGE_YAW = 1.38;
/** Turn of a hanging piece. big: 0 at rest, 1 in front. */
export const yawOf = (i: number, big: number, tight: number): number => mix(mix(0.98 * turnOf(i), EDGE_YAW, tight), FRONT_YAW, beat(big, 0, 1));

/** The front piece against the others. */
const FRONT = 1.14;
/** Size of a hanging piece, life size is 1. drop: from the hook to its lowest point. It ends above the lower bar, whatever its length. */
export const sizeOn = (s: Stand, drop: number, width: number, front: boolean): number =>
  Math.min(front ? FRONT : 1, (s.y - s.floor) / s.scale / Math.max(0.05, drop), front ? (s.room * 0.62) / Math.max(0.05, width) : Infinity);
