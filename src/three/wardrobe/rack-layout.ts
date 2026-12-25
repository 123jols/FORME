/** Where the rack stands and how clothes share its rail. Pure maths, metres. */
import { beat, mix } from "@/motion/wardrobe";

/** Life size. `end`: from an upright to the last hook. `spacing`: between hooks, before the front piece makes room. */
export const RACK = { height: 1.6, corner: 0.07, foot: 0.44, end: 0.09, spacing: 0.27, min: 0.95, max: 1.95, z: -0.12 };
/** Room for clothes under a rail that has no stand. */
const DROP = { short: 0.98, long: 1.24 };

/** x: middle. y: the rail. scale: 1 is life size. length: of the rail. half: farthest hook from the middle, in life-size metres. free: the rail runs out of the picture on both sides. */
export interface Stand { x: number; y: number; scale: number; length: number; half: number; free: boolean }
export interface RoomBox { x: number; y: number; width: number; height: number }

/** A rack on the floor where the room reaches the floor and is tall enough, else a rail that crosses the room from edge to edge. */
export function standIn(r: RoomBox, long: boolean): Stand {
  const bottom = r.y - r.height / 2, top = r.y + r.height / 2;
  if (bottom < 0.3 && top > 1.25 && r.height > 1.2) {
    const scale = Math.min(1, (top - 0.05) / RACK.height, (r.width * 0.96) / RACK.min), length = Math.min(RACK.max, Math.max(RACK.min, (r.width * 0.94) / scale));
    return { x: r.x, y: RACK.height * scale, scale, length, half: length / 2 - RACK.end, free: false };
  }
  // In a high room the mannequin is small, and the clothes grow beyond its size to use the space.
  const fits = r.height / (long ? DROP.long : DROP.short), scale = Math.min(fits * 0.97, Math.max(1.2, fits * 0.55));
  return { x: r.x, y: top - 0.07 * scale, scale, length: r.width / scale + 1.2, half: r.width / scale / 2 + 0.3, free: true };
}

/** Hooks near the end of a real rail push together. `x` as if the rail were endless, `half` from Stand. tight: 0 free, 1 pressed against the end. */
export function gather(x: number, half: number, free: boolean): { x: number; tight: number } {
  const a = Math.abs(x), from = Math.max(0.12, half - 0.3), left = half - from;
  if (free || a <= from) return { x, tight: 0 };
  const k = 1 - Math.exp(-(a - from) / left);
  return { x: Math.sign(x) * (from + left * k), tight: k };
}
/** Half the width of a piece as it is seen when turned by yaw. */
export const halfSeen = (size: { x: number; z: number }, yaw: number): number => (size.x * Math.abs(Math.cos(yaw)) + size.z * Math.abs(Math.sin(yaw))) / 2;
/** Farthest place of a hook whose piece must not touch the upright. */
export const inside = (half: number, seen: number, free: boolean): number => (free ? half : Math.max(0.1, half + RACK.end - 0.03 - seen));
/** A few pieces hang around the middle and mostly stay where they are while the choice moves along them; a full rail runs through the middle. 1: stays, 0: runs. */
export const calm = (count: number): number => (count <= 3 ? 0.85 : count <= 5 ? 0.6 : 0);
/** Added to every hook, in places. */
export const centre = (count: number, at: number): number => (at - (count - 1) / 2) * calm(count);

/** People never hang two pieces alike: share of the resting turn, by place on the rail. */
const turnOf = (i: number): number => 0.55 + 0.45 * ((i * 0.618034 + 0.35) % 1);
/** Turn of a hanging piece. focus: 0 at rest, 1 in front. */
export const yawOf = (i: number, focus: number, tight: number): number => mix(mix(0.98 * turnOf(i), 1.38, tight), 0.12, beat(focus, 0, 1));

/** The piece in front leaves its hanger and stands large before the rack. size: against life size. z: how far before the rail. yaw: shows its side a little. */
export const LARGE = { size: 1.45, z: 0.3, yaw: 0.3, arrive: 0.95 };
/** Scale of the large piece: as large as it may be and still fit into the room with air around it. */
export const largeScale = (room: RoomBox, size: { x: number; y: number }, free = false): number => Math.min(free ? Infinity : LARGE.size, (room.height * (free ? 0.84 : 0.9)) / Math.max(0.05, size.y), (room.width * 0.56) / Math.max(0.05, size.x));
/** How far a neighbour moves aside, life-size metres. d: places from the large piece. half: half its width. big: 0..1. */
export const aside = (d: number, half: number, big: number): number => (d === 0 ? 0 : Math.sign(d) * big * Math.max(0, half * 0.78 - RACK.spacing * 0.5));
