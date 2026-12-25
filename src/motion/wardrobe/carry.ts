import { createHanger, type HangerPose } from "./hanger";
import { createGlide, stepSpring, type Spring } from "./spring";
import { wardrobeMs, type Sway } from "./timing";

export interface Vec3 { x: number; y: number; z: number }
export interface CarryPose extends HangerPose, Vec3 {
  /** 0 on the rail, 1 fully lifted. Drives the shadow. */ lift: number;
}
/** One garment held by the pointer. World metres. */
export interface Carry {
  readonly pose: Readonly<CarryPose>;
  readonly state: "home" | "held" | "returning";
  /** home: where its hook sits now. */ pick(home: Vec3): void;
  /** Pointer unprojected onto the drag plane, minus the grab offset. */ move(to: Vec3): void;
  /** Let go outside the body: it goes back over the rail and drops onto its hook. */ giveBack(): void;
  /** Let go over the body: hand pose to createWear. */ drop(): Readonly<CarryPose>;
  /** Pass home every frame; the rail may still be moving. */ step(dtSeconds: number, home: Vec3): void;
}

/** Height the hook must clear, metres. */
const CLEAR = 0.07;

export function createCarry(sway: Sway, reduced: () => boolean = () => false): Carry {
  const hanger = createHanger(sway);
  // Offsets from home, so a moving rail and a returning garment cannot disagree.
  const x: Spring = { x: 0, v: 0 }, y: Spring = { x: 0, v: 0 }, z: Spring = { x: 0, v: 0 };
  const lift = createGlide(0, wardrobeMs.focus);
  const goal: Vec3 = { x: 0, y: 0, z: 0 };
  let state: Carry["state"] = "home", lastX: number | null = null;
  const pose: CarryPose = { ...goal, lift: 0, ...hanger.pose };
  const zero = () => { for (const s of [x, y, z]) { s.x = 0; s.v = 0; } };
  return {
    pose,
    get state() { return state; },
    pick(home) {
      if (state === "home") { zero(); hanger.reset(); lastX = null; }
      state = "held"; Object.assign(goal, { x: home.x + x.x, y: home.y + y.x, z: home.z + z.x });
      if (reduced()) lift.set(1); else lift.to(1);
    },
    move(to) { goal.x = to.x; goal.y = to.y; goal.z = to.z; },
    giveBack() {
      if (state !== "held") return;
      if (reduced()) { zero(); lift.set(0); state = "home"; hanger.reset(); } else state = "returning";
    },
    drop() { state = "home"; const p = { ...pose }; zero(); lift.set(0); hanger.reset(); return p; },
    step(dt, home) {
      if (dt <= 0) return;
      if (state !== "home") {
        const held = state === "held";
        const w = held ? 2 / sway.carryLag : 13;
        stepSpring(x, held ? goal.x - home.x : 0, w, 1, dt);
        stepSpring(z, held ? goal.z - home.z : 0, w, 1, dt);
        // Coming home it stays above the rail until it is over its hook.
        const far = Math.min(1, Math.hypot(x.x, z.x) / 0.12);
        stepSpring(y, held ? goal.y - home.y : far * CLEAR, w, 1, dt);
        if (!held && far < 0.15) lift.to(0);
        if (!held && far < 0.02 && Math.abs(y.x) < 0.001 && lift.settled) { zero(); state = "home"; }
      }
      lift.step(dt);
      pose.x = home.x + x.x; pose.z = home.z + z.x;
      pose.y = home.y + y.x + (state === "held" ? CLEAR * 0.4 * lift.value : 0);
      if (!reduced()) hanger.step(lastX === null ? 0 : (pose.x - lastX) / dt, dt);
      lastX = pose.x;
      Object.assign(pose, hanger.pose); pose.lift = lift.value;
    },
  };
}
