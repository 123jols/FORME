import { closetMs } from "./closet-timing";
import { liftPose, unfoldPose, type UnfoldPose } from "./closet-piece";
import { createHanger, type HangerPose } from "./hanger";
import { beat, clamp01, mix } from "./spring";
import { wardrobeMs, type Sway } from "./timing";
import { wearPose, type Placement } from "./wear";

/** An imported product on its way into the closet (Shop to Closet, section 07). One clock in ms, everything else follows from it. */
export type Destination = "rail" | "drawer" | "shelf" | "shoes" | "tray" | "body";

/** What happens before the furniture comes into it: the same for every destination. */
const intro = { clear: 340, solidAt: 900, solid: 320, turnAt: 1180, turn: 1050, cameraAt: 1980 } as const;
const camera = 740, openAt = intro.cameraAt + 420;
/** Folds in the hand first, then goes down onto the pile. */
const folds = (to: Destination) => to === "drawer" || to === "shelf";
/** Has to be opened before and closed after. */
const opens = (to: Destination) => to === "drawer" || to === "shoes" || to === "tray";
const travelMs = (to: Destination) => (to === "rail" ? 820 : to === "body" ? wardrobeMs.wear : 560);
const foldAt = openAt + 60;
export const travelAt = (to: Destination) => (folds(to) ? foldAt + closetMs.unfold - 60 : opens(to) ? openAt + closetMs.open - 160 : openAt + 60);
const closeAt = (to: Destination) => travelAt(to) + travelMs(to) + 200;
export const arrivalLength = (to: Destination) => (opens(to) ? closeAt(to) + closetMs.close : travelAt(to) + travelMs(to) + 1000);

export interface ArrivalCue {
  /** Opacity of the shopping screenshot around the garment. */ screenshot: number;
  /** Opacities of the cut-out photo and of the 3D shape. The photo leaves only once the shape is complete. */ photo: number; model: number;
  /** Radians, there and back. Only for a 3D shape. */ turn: number;
  /** 0 product view, 1 the destination. For createCameraMove: call to(stop) when it leaves 0. */ camera: number;
  /** Drive createDrawer (drawer, tray) or the doors with it. */ open: boolean;
  /** Neighbours on the rail make room: rack.detach(index, !gap). */ gap: boolean;
  /** 1 open garment, 0 folded. */ unfold: number;
  /** 0 presented, 1 in its place. */ travel: number;
  /** 1 except under reduced motion, where the garment is placed at the dimmest point. Multiply over the garment. */ fade: number;
  done: boolean;
}
/** model: false when no 3D shape fits. The photo is then stored as a flat picture and is never turned. */
export function arrivalCue(t: number, to: Destination, model = true, reduced = false): ArrivalCue {
  if (reduced) {
    const at = intro.solidAt, placed = t >= at + closetMs.fade;
    return { screenshot: 1 - clamp01(t / closetMs.fade), photo: model && placed ? 0 : 1, model: model && placed ? 1 : 0, turn: 0, camera: placed ? 1 : 0, open: false, gap: placed, unfold: folds(to) && placed ? 0 : 1, travel: placed ? 1 : 0, fade: clamp01(Math.abs(t - at - closetMs.fade) / closetMs.fade), done: t >= at + 2 * closetMs.fade };
  }
  const solid = (t - intro.solidAt) / intro.solid, u = (t - intro.turnAt) / intro.turn;
  return {
    screenshot: 1 - beat(t, 0, intro.clear),
    photo: model ? 1 - beat(solid, 0.5, 1) : 1, model: model ? beat(solid, 0, 0.5) : 0,
    turn: model ? 0.4 * beat(u, 0, 0.5) * (1 - beat(u, 0.5, 1)) : 0,
    camera: beat(t, intro.cameraAt, intro.cameraAt + camera),
    open: opens(to) && t >= openAt && t < closeAt(to), gap: t >= openAt - 200,
    unfold: folds(to) ? 1 - clamp01((t - foldAt) / closetMs.unfold) : 1,
    travel: clamp01((t - travelAt(to)) / travelMs(to)), fade: 1, done: t >= arrivalLength(to),
  };
}

/** show: where it is presented. place: its hook, pile, shelf or the body. The way in never crosses furniture. */
export function arrivalPose(p: number, to: Destination, show: Placement, place: Placement): Placement {
  if (to === "body") { const w = wearPose(p, show, place); return { x: w.x, y: w.y, z: w.z, yaw: w.yaw }; }
  if (to !== "rail") return liftPose(1 - beat(p, 0, 1), place, show, to === "drawer" || to === "tray" ? "up" : "out");
  // Over the rail, along to the free hook, then down onto it.
  const across = beat(p, 0.02, 0.8), over = 0.07 * beat(p, 0, 0.45) * (1 - beat(p, 0.74, 1));
  return { x: mix(show.x, place.x, across), y: mix(show.y, place.y, beat(p, 0, 0.5)) + over, z: mix(show.z, place.z, beat(p, 0.15, 0.8)), yaw: mix(show.yaw, place.yaw, beat(p, 0.25, 0.95)) };
}

export interface Arrival {
  readonly time: number; readonly cue: Readonly<ArrivalCue>; readonly pose: Readonly<Placement>; readonly shape: Readonly<UnfoldPose>;
  /** Swing of the hanger and cloth, from the real speed of the movement. Zero unless it goes to the rail. */ readonly hang: Readonly<HangerPose>;
  readonly done: boolean;
  /** First press: straight to putting it away. Second: it is there. */ skip(): void;
  step(dtSeconds: number, show: Placement, place: Placement): void;
}
export function createArrival(o: { to: Destination; sway: Sway; model?: boolean; reduced?: () => boolean }): Arrival {
  const reduced = o.reduced?.() ?? false, hanger = createHanger(o.sway), cueAt = (t: number) => arrivalCue(t, o.to, o.model, reduced);
  let t = 0, cue = cueAt(0), pose: Placement = { x: 0, y: 0, z: 0, yaw: 0 }, last: number | null = null;
  return {
    get time() { return t; }, get cue() { return cue; }, get pose() { return pose; }, get hang() { return hanger.pose; },
    get shape() { return unfoldPose(cue.unfold, reduced); },
    get done() { return cue.done && hanger.settled; },
    skip() { t = t < intro.cameraAt && !reduced ? intro.cameraAt : arrivalLength(o.to); cue = cueAt(t); last = null; hanger.reset(); },
    step(dt, show, place) {
      if (dt <= 0) return;
      t += dt * 1000; cue = cueAt(t);
      const at = reduced ? { ...(cue.travel ? place : show) } : arrivalPose(cue.travel, o.to, show, place);
      pose = { ...at, yaw: at.yaw + cue.turn };
      if (o.to === "rail" && !reduced) hanger.step(last === null ? 0 : (pose.x - last) / dt, dt);
      last = pose.x;
    },
  };
}
