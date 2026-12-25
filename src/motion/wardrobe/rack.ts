import type { FabricId } from "@/contracts";
import { createHanger, type Hanger, type HangerPose } from "./hanger";
import { createRail, type Rail } from "./rail";
import { beat, clamp01, createGlide, mix, type Glide } from "./spring";
import { fabricSway, wardrobeMs, type Sway } from "./timing";

/** Metres and radians, relative to the point on the rail in front of the camera. +x right, +z to the camera, yaw 0 = front to camera. */
export interface GarmentPose extends HangerPose {
  x: number; y: number; z: number; yaw: number; scale: number;
  /** 0..1 emphasis for the selection light. */ light: number;
  /** 0..1 */ focus: number; /** 0..1, lifted out and front-facing. */ present: number;
}
export type RackLayout = "rack" | "float";
export interface RackItem { fabric: FabricId; sway?: Sway }
export interface RackOptions {
  items: readonly RackItem[]; index?: number; layout?: RackLayout;
  /** Metres between hooks. */ spacing?: number;
  reduced?: () => boolean;
}
export interface Rack {
  readonly rail: Rail;
  /** One per item, mutated in place by step. Hang `roll` and `twist` on the hook, the rest on the group. */
  readonly poses: readonly GarmentPose[];
  /** Nothing moves: stop requesting frames. */ readonly settled: boolean;
  /** Pointer over a garment. null = the centred one has the focus. */ hover(index: number | null): void;
  /** Bring to the centre, forward, front to camera. null puts it back. */ present(index: number | null): void;
  /** Taken off the rail by a drag or being worn: neighbours close in. */ detach(index: number, off: boolean): void;
  setLayout(layout: RackLayout): void;
  /** carrierVelocity: m/s of the whole rack, e.g. while it rolls in, so hangers react to that too. */
  step(dtSeconds: number, carrierVelocity?: number): void;
}

export const rackShape = {
  /** Garments on a rail are seen nearly edge on. */ restYaw: 1.02, focusYaw: 0.34,
  forward: 0.12, presentForward: 0.42, spread: 0.1, presentSpread: 0.2, close: 0.45,
} as const;
export const floatShape = {
  spacing: 0.72, bend: 0.38, radius: 1.9, sideScale: 0.88, leftYaw: 0.7, rightYaw: Math.PI - 0.7, presentForward: 0.3,
} as const;

/** Hoodie carousel: centre faces the camera, left is three-quarter, right is rear three-quarter. d = garments from centre. */
export function floatPose(d: number): { x: number; z: number; yaw: number; scale: number } {
  const a = Math.max(-1.45, Math.min(1.45, d * floatShape.bend)), near = beat(Math.abs(d), 0, 1);
  return {
    x: Math.sin(a) * floatShape.radius, z: (Math.cos(a) - 1) * floatShape.radius,
    yaw: -Math.sign(d) * near * (d < 0 ? floatShape.leftYaw : floatShape.rightYaw),
    scale: mix(1, floatShape.sideScale, near),
  };
}

/** Beyond this many garments from the centre, hangers are not simulated. */
const REACH = 9;

export function createRack(o: RackOptions): Rack {
  const n = o.items.length, spacing = o.spacing ?? 0.17;
  const reduced = () => o.reduced?.() ?? false;
  const rail = createRail({ count: n, index: o.index, reduced });
  const hangers: Hanger[] = o.items.map((it, i) => createHanger(it.sway ?? fabricSway[it.fabric], i));
  const glides = (ms: number): Glide[] => o.items.map(() => createGlide(0, ms));
  const focus = glides(wardrobeMs.focus), shown = glides(wardrobeMs.select), off = glides(wardrobeMs.focus);
  const float = createGlide(o.layout === "float" ? 1 : 0, wardrobeMs.studio);
  const poses: GarmentPose[] = o.items.map(() => ({
    x: 0, y: 0, z: 0, yaw: 0, scale: 1, light: 0, focus: 0, present: 0, roll: 0, twist: 0, hem: 0, sleeve: 0, cord: 0,
  }));
  let hovered: number | null = null, presented: number | null = null, settled = false;
  const aim = (g: Glide, v: number) => { if (reduced()) g.set(v); else g.to(v); };

  function place() {
    const at = rail.value, f = float.value;
    for (let i = 0; i < n; i++) {
      const p = poses[i], d = i - at, fo = focus[i].value, pr = shown[i].value;
      let push = 0;
      for (let j = 0; j < n; j++) {
        const fj = focus[j].value, pj = shown[j].value, oj = off[j].value;
        if (j === i || (fj === 0 && pj === 0 && oj === 0)) continue;
        const open = Math.max(rackShape.spread * fj, rackShape.presentSpread * pj) * (1 - oj);
        push += Math.sign(i - j) * (open - (rackShape.close * spacing * oj) / 2);
      }
      const c = floatPose(d);
      p.x = mix(d * spacing + push, c.x, f);
      p.y = 0;
      p.z = mix(rackShape.forward * fo * (1 - pr) + rackShape.presentForward * pr, c.z + floatShape.presentForward * pr, f);
      p.yaw = mix(mix(mix(rackShape.restYaw, rackShape.focusYaw, fo), 0, pr), c.yaw * (1 - pr), f);
      p.scale = mix(1, c.scale, f);
      p.focus = fo; p.present = pr; p.light = clamp01(Math.max(fo * 0.7, pr));
      const h = hangers[i].pose, still = 1 - 0.6 * f;
      p.roll = h.roll * still; p.twist = h.twist * still; p.hem = h.hem; p.sleeve = h.sleeve; p.cord = h.cord;
    }
  }

  place();
  return {
    rail, poses,
    get settled() { return settled && rail.settled; },
    hover(i) { if (i !== hovered) { hovered = i; settled = false; } },
    present(i) { presented = i; hovered = null; settled = false; if (i !== null) rail.goTo(i); },
    detach(i, away) { if (off[i]) { aim(off[i], away ? 1 : 0); settled = false; } },
    setLayout(l) { aim(float, l === "float" ? 1 : 0); settled = false; },
    step(dt, carrier = 0) {
      if (dt <= 0) return;
      rail.step(dt);
      // While garments fly past, none is singled out.
      const calm = Math.abs(rail.velocity) < 5;
      const lit = hovered ?? (calm ? rail.target : -1);
      if (rail.dragging && Math.abs(rail.velocity) > 0.6) presented = null;
      const v = carrier - rail.velocity * mix(spacing, floatShape.spacing * 0.5, float.value);
      float.step(dt);
      let busy = !rail.settled || !float.settled || carrier !== 0;
      for (let i = 0; i < n; i++) {
        aim(focus[i], i === lit ? 1 : 0); aim(shown[i], i === presented ? 1 : 0);
        focus[i].step(dt); shown[i].step(dt); off[i].step(dt);
        if (reduced() || Math.abs(i - rail.value) > REACH) hangers[i].reset(); else hangers[i].step(v, dt);
        busy ||= !hangers[i].settled || !focus[i].settled || !shown[i].settled || !off[i].settled;
      }
      settled = !busy;
      place();
    },
  };
}
