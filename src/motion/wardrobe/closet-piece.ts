import type { Vec3 } from "./carry";
import { closetMs } from "./closet-timing";
import { beat, clamp01, createGlide, mix, omegaFor, stepSpring, type Spring } from "./spring";
import type { Placement } from "./wear";

/** up (drawer, tray): rises first, then comes forward. out (shelf, cabinet): forward first, then up, so it never cuts through a board. */
export type Way = "up" | "out";

const smooth = (p: number, a: number, b: number) => { const t = clamp01((p - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };

/** Folded piece between its place (p 0) and the hand (p 1). The same path back. */
export function liftPose(p: number, place: Placement, hand: Placement, way: Way): Placement {
  const [y, z] = way === "up" ? [smooth(p, 0, 0.8), smooth(p, 0.25, 1)] : [smooth(p, 0.3, 1), smooth(p, 0, 0.75)];
  return { x: mix(place.x, hand.x, smooth(p, 0.25, 1)), y: mix(place.y, hand.y, y), z: mix(place.z, hand.z, z), yaw: mix(place.yaw, hand.yaw, smooth(p, 0.2, 1)) };
}

export interface UnfoldPose {
  /** Folded mesh: tips from lying flat (0) to facing the viewer (PI / 2). */ pitch: number;
  folded: number; foldedScale: number;
  /** Open garment. It is complete before the folded one starts to go, so the piece is never see-through. */ open: number;
  /** Its visible length, 0.36 (folded in three) to 1. Scale y about the shoulder line. */ drop: number;
  /** Its width, 0.62 to 1: sleeves and sides fall out after the length. */ spread: number;
  /** 0..1 pulse while the cloth falls. Multiply your fold amplitude by 1 + it. */ slack: number;
}
export function unfoldPose(p: number, reduced = false): UnfoldPose {
  if (reduced) return { pitch: 0, folded: 1 - clamp01(p), foldedScale: 1, open: clamp01(p), drop: 1, spread: 1, slack: 0 };
  return {
    pitch: (Math.PI / 2) * smooth(p, 0, 0.45),
    folded: 1 - beat(p, 0.42, 0.56), foldedScale: 1 + 0.06 * beat(p, 0.1, 0.45), open: beat(p, 0.28, 0.42),
    drop: mix(0.36, 1, smooth(p, 0.3, 0.92)), spread: mix(0.62, 1, smooth(p, 0.4, 1)), slack: beat(p, 0.3, 0.6) * (1 - beat(p, 0.7, 1)),
  };
}

/** Height offset for a piece above the one being taken: nudged up, then the pile settles into the gap. thickness: metres of the taken piece. */
export const stackDrop = (lift: number, thickness: number) => 0.008 * beat(lift, 0, 0.25) * (1 - beat(lift, 0.4, 0.8)) - thickness * beat(lift, 0.4, 1);

export type PieceState = "placed" | "held" | "unfolded";
export interface Piece {
  /** Where it is, or is heading. */ readonly state: PieceState;
  /** 0 in its place, 1 in the hand. Also drives the contact shadow and stackDrop. */ readonly lift: number;
  /** 0 folded, 1 open. */ readonly unfold: number;
  readonly pose: Readonly<Placement>; readonly shape: Readonly<UnfoldPose>;
  /** Multiply both opacities by it. 1 except under reduced motion. */ readonly fade: number;
  readonly settled: boolean;
  /** Any state from any state, at any moment: it unfolds after lifting and folds before going back. */ to(state: PieceState): void;
  /** place: where it lies now, every frame (the drawer may move). hand: the pointer or the show position. */
  step(dtSeconds: number, place: Placement, hand: Placement): void;
}
/** For a piece that comes from outside (scanner, mannequin), start "unfolded" and call to("placed"). */
export function createPiece(o: { way: Way; start?: PieceState; reduced?: () => boolean }): Piece {
  const reduced = () => o.reduced?.() ?? false;
  let state: PieceState = o.start ?? "placed";
  const lift = createGlide(state === "placed" ? 0 : 1, closetMs.lift), unfold = createGlide(state === "unfolded" ? 1 : 0, closetMs.unfold), fade = createGlide(1, closetMs.fade);
  const follow: Record<keyof Vec3, Spring> = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, z: { x: 0, v: 0 } }, omega = omegaFor(190, 1);
  let tracking = false, still = false, pose: Placement = { x: 0, y: 0, z: 0, yaw: 0 };
  // The second movement starts just before the first ends, so there is no stop between them.
  const plan = () => {
    const up = state !== "placed", wide = state === "unfolded";
    if (reduced()) {
      if (lift.value !== +up) { lift.set(+up); fade.set(0); fade.to(1); }
      unfold.to(+wide, closetMs.fade); return;
    }
    if (up) lift.to(1); else if (unfold.value < 0.12) lift.to(0);
    if (!wide) unfold.to(0); else if (lift.value > 0.8) unfold.to(1);
  };
  return {
    get state() { return state; },
    get lift() { return lift.value; }, get unfold() { return unfold.value; }, get fade() { return fade.value; },
    get pose() { return pose; }, get shape() { return unfoldPose(unfold.value, reduced()); },
    get settled() { return still && fade.settled && lift.settled && unfold.settled && lift.value === +(state !== "placed") && unfold.value === +(state === "unfolded"); },
    to(next) { state = next; still = false; plan(); },
    step(dt, place, hand) {
      if (dt <= 0) return;
      plan(); lift.step(dt); unfold.step(dt); fade.step(dt);
      still = true;
      for (const k of ["x", "y", "z"] as const) {
        const s = follow[k];
        if (!tracking || reduced()) { s.x = hand[k]; s.v = 0; } else stepSpring(s, hand[k], omega, 1, dt);
        if (Math.abs(s.x - hand[k]) > 5e-4) still = false;
      }
      tracking = lift.value > 0;
      if (!tracking) still = true;
      pose = liftPose(lift.value, place, { x: follow.x.x, y: follow.y.x, z: follow.z.x, yaw: hand.yaw }, o.way);
    },
  };
}

export interface BasketPose extends Placement {
  /** 0 as it was held, 1 a soft heap: blend towards the crumpled mesh, or scale y by 1 - 0.55 * crumple. */ crumple: number;
  /** Radians, forward tumble. */ tip: number; opacity: number;
}
/** p runs linearly (createRun(closetMs.basket)). Over the rim, a real fall, then the cloth gives. mouth: centre of the opening; rest: where it lies inside. */
export function basketPose(p: number, from: Placement, mouth: Vec3, rest: Placement, reduced = false): BasketPose {
  if (reduced) return { ...(p < 0.5 ? from : rest), crumple: p < 0.5 ? 0 : 1, tip: 0, opacity: Math.abs(2 * clamp01(p) - 1) };
  const over = smooth(p, 0, 0.52), side = smooth(p, 0.5, 0.8), top = Math.max(mouth.y + 0.12, from.y), fall = clamp01((p - 0.5) / 0.3);
  return {
    x: mix(mix(from.x, mouth.x, over), rest.x, side), z: mix(mix(from.z, mouth.z, over), rest.z, side),
    y: p < 0.5 ? mix(from.y, top, smooth(p, 0, 0.42)) : mix(top, rest.y, fall * fall),
    yaw: mix(from.yaw, rest.yaw, smooth(p, 0.2, 0.8)), tip: 0.5 * beat(p, 0.4, 0.78) * (1 - beat(p, 0.78, 1)),
    crumple: 0.35 * beat(p, 0.1, 0.6) + 0.65 * beat(p, 0.74, 1), opacity: 1,
  };
}

/** Constant-speed progress that can turn round at any moment, for paths that carry their own easing. */
export interface Run { readonly value: number; readonly settled: boolean; to(end: 0 | 1): void; step(dtSeconds: number): void }
export function createRun(ms: number, value: 0 | 1 = 0): Run {
  let now: number = value, end: number = value;
  return {
    get value() { return now; }, get settled() { return now === end; },
    to(next) { end = next; },
    step(dt) { const d = (Math.max(0, dt) * 1000) / ms; now = now < end ? Math.min(end, now + d) : Math.max(end, now - d); },
  };
}
