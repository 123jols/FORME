import { wrap } from "./turn";

/** [degrees away from the front, value] in rising order; straight lines in between, so everything follows the angle and never the clock. */
export type FallOff = readonly (readonly [number, number])[];

/** Values: docs/RUNWAY_DESIGN.md. Metres; the front place is the origin, +z is towards the camera, +x is right. */
export interface RunwayLayout {
  count: number;
  /** Half width of the curve. */ a: number;
  /** Half depth of the curve. */ b: number;
  /** Level camera, moved into place by lens shift, never tilted. */ camera: { distance: number; height: number };
  /** Turn towards the middle, degrees. */ yaw: FallOff;
  /** Blur radius in px on a picture for a screen 900 high. */ softness: FallOff;
  /** How far it is recoloured to the wall. */ wall: FallOff;
  opacity: FallOff;
  /** Contact shadow, share of ink. */ shadow: FallOff;
  /** CSS pixels of the whole view. */ view: { width: number; height: number; crown: number; feet: number; frontX: number; /** Pixels per metre at the front. */ ppm: number };
  /** Text zone, px: a figure centred left of the first is gone, right of the second fully there. */ clear?: readonly [number, number];
}

export interface Place {
  index: number;
  /** Signed places from the front, -count/2..count/2. */ offset: number;
  /** Where it stands on the curve, degrees, right is positive. */ angle: number;
  x: number; z: number;
  /** Radians about y; 0 faces the camera side. */ yaw: number;
  /** 1 at the front. Follows from the perspective: for flat pictures only, never scale the 3D body. */ size: number;
  /** Centre and floor line in the view, px. */ screenX: number; screenFeet: number;
  /** 0 the front picture, 1 the side picture. */ side: number;
  softness: number; wall: number; shadow: number;
  /** Opacity; 0 needs no drawing. */ visibility: number;
}

/** What the timelines do to the runway. */
export interface RunwayStage {
  /** 1: the neighbours have gone on along the curve by 60 degrees. */ leave: number;
  /** Opacity of the pair next to the front. */ near: number;
  /** Opacity of everyone further back. */ far: number;
}
const LEAVE_BY = 60, SIDE_FROM = 14, SIDE_TO = 26, BODY = 1.8, RAD = Math.PI / 180;

const nineCurves = {
  yaw: [[0, 0], [40, 12], [80, 20]], softness: [[0, 0], [40, 1.5], [80, 4], [120, 7]],
  wall: [[40, 0], [80, 0.25], [120, 0.65], [160, 1]], opacity: [[140, 1], [160, 0]], shadow: [[0, 0.22], [40, 0.12], [80, 0.06]],
} as const satisfies Partial<RunwayLayout>;
const camera = { distance: 5, height: 1.05 } as const;

export interface Screen { width: number; height: number; safeTop?: number; safeBottom?: number; /** Desktop: right edge of the text column, px. */ columnRight?: number }
const kind = (s: Screen) => (s.width < 700 ? "phone" : s.width >= 1024 && s.width > s.height ? "desktop" : "tablet");
const view = (s: Screen, crown: number, feet: number, frontX = s.width / 2) => ({ width: s.width, height: s.height, crown, feet, frontX, ppm: (feet - crown) / BODY });

/** The nine looks of Get Started on this screen. */
export function runwayLayout(s: Screen): RunwayLayout {
  const k = kind(s), { width: W, height: H } = s, base = { count: 9, b: 2.2, camera, ...nineCurves };
  if (k === "desktop") return { ...base, a: 1.9, view: view(s, 0.107 * H, 0.831 * H, 0.62 * W), clear: s.columnRight === undefined ? undefined : [s.columnRight + 8, s.columnRight + 84] };
  if (k === "tablet") return { ...base, a: 1.31, view: view(s, 112 + (s.safeTop ?? 0), H - 294 - (s.safeBottom ?? 0)) };
  const v = view(s, 76 + (s.safeTop ?? 0), H - (H < 700 ? 232 : 296) - (s.safeBottom ?? 0));
  return { ...base, a: Math.min(1.35, (0.47 * W) / (0.583 * v.ppm)), view: v, opacity: [[40, 1], [80, 0]] };
}
/** The three mannequins of signup step 2: all in view, all sharp. */
export function chooserLayout(s: Screen): RunwayLayout {
  const wide = kind(s) === "desktop";
  return {
    count: 3, camera, a: wide ? 1.3 : 0.84, b: wide ? 1.2 : 0.9, yaw: nineCurves.yaw, shadow: nineCurves.shadow, softness: [[0, 0]], wall: [[0, 0]], opacity: [[0, 1]],
    view: wide ? view(s, 0.107 * s.height, 0.86 * s.height, 0.62 * s.width) : view(s, 150 + (s.safeTop ?? 0), s.height - 254 - (s.safeBottom ?? 0)),
  };
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
function fall(curve: FallOff, degrees: number): number {
  let before = curve[0];
  for (const point of curve) {
    if (degrees <= point[0]) return point[0] === before[0] ? point[1] : before[1] + ((point[1] - before[1]) * (degrees - before[0])) / (point[0] - before[0]);
    before = point;
  }
  return before[1];
}

export const blankPlace = (index: number): Place => ({ index, offset: 0, angle: 0, x: 0, z: 0, yaw: 0, size: 1, screenX: 0, screenFeet: 0, side: 0, softness: 0, wall: 0, shadow: 0, visibility: 1 });
const ALL_THERE: RunwayStage = { leave: 0, near: 1, far: 1 };

/** Writes into `out` so that a frame makes no garbage. */
export function placeInto(out: Place, turn: number, l: RunwayLayout, stage: RunwayStage = ALL_THERE): Place {
  const n = l.count, { view: v } = l;
  let offset = wrap(out.index - turn, n);
  if (offset > n / 2) offset -= n;
  const away = Math.abs(offset), side = Math.sign(offset), aside = Math.min(1, away);
  // Half a turn is the end for both sides, so the seam at the back stays closed.
  const degrees = Math.min(180, (away * 360) / n + stage.leave * LEAVE_BY * aside), t = side * degrees * RAD;
  out.offset = offset;
  out.angle = side * degrees;
  out.x = l.a * Math.sin(t);
  out.z = -l.b * (1 - Math.cos(t));
  // Fades with sin t near the back, so that a figure passing there does not snap round.
  out.yaw = -side * fall(l.yaw, degrees) * RAD * clamp((180 - degrees) / 20);
  out.size = l.camera.distance / (l.camera.distance - out.z);
  out.screenX = v.frontX + out.x * out.size * v.ppm;
  out.screenFeet = v.feet - l.camera.height * v.ppm * (1 - out.size);
  out.side = clamp((degrees - SIDE_FROM) / (SIDE_TO - SIDE_FROM));
  out.softness = fall(l.softness, degrees);
  out.wall = fall(l.wall, degrees);
  out.shadow = fall(l.shadow, degrees);
  const others = stage.near + (stage.far - stage.near) * clamp(away - 1);
  out.visibility = fall(l.opacity, degrees) * (1 + (others - 1) * aside) * (l.clear ? clamp((out.screenX - l.clear[0]) / (l.clear[1] - l.clear[0])) : 1);
  return out;
}

/** Finger travel for one place: the distance from the front figure to its neighbour. */
export function pixelsPerPlace(l: RunwayLayout): number {
  const next = placeInto(blankPlace(1), 0, l);
  return next.screenX - l.view.frontX;
}

/** Which look is at a point of the view, px; the closest one wins. Null: none. */
export function placeAt(places: readonly Place[], l: RunwayLayout, x: number, y: number, halfWidth = 0.3): number | null {
  let best: Place | null = null;
  for (const p of places) {
    if (p.visibility < 0.2 || (best && best.z >= p.z)) continue;
    const metre = l.view.ppm * p.size;
    if (Math.abs(x - p.screenX) <= halfWidth * metre && y <= p.screenFeet + 8 && y >= p.screenFeet - (BODY + 0.05) * metre) best = p;
  }
  return best ? best.index : null;
}
