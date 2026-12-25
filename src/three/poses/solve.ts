import { Euler, Quaternion, Vector3 } from "three";
import type { PocketArm } from "./drape";
import { reach, type Limb } from "./ik";

export type Side = "l" | "r";
export type V3 = [number, number, number];
/** Everything about a body that a pose needs. Rest pose metres. */
export interface PoseBody {
  names: readonly string[]; parents: readonly number[]; joints: Float32Array;
  /** Skin points, so hands meet the body whatever its size. x is given for the wearer's left; mirror for the right. */
  anchors: { hipSide: V3; pocket: V3; seat: V3; chest: V3; belly: V3; ribs: V3 };
}

export interface ArmSpec {
  /** Wrist position: an anchor, plus an offset in metres. x points away from the body on either side. */
  at: keyof PoseBody["anchors"]; offset: V3;
  /** Where the elbow points: outwards, up, forward. */ elbow: V3;
  /** Hand relative to the forearm, degrees: flex towards the palm, turn (thumb inwards), tilt towards the thumb. */ hand: V3;
  /** 0 straight, 1 fist. */ curl: number;
  /** In world space instead of turning with the chest. */ world?: boolean;
}
export interface LegSpec {
  /** Foot against its rest place, metres: outwards, up, forward. */ foot: V3;
  /** Degrees: turned out, heel raised. */ turn: number; heel?: number;
  /** Where the knee points. */ knee?: V3;
}
export interface PoseSpec {
  /** Pelvis against its rest place, metres: to the wearer's left, up, forward. */ pelvis: V3;
  /** Degrees, x bends forward, y turns to the wearer's left, z leans to the wearer's right. */
  hips: V3; spine: V3; neck: V3; head: V3;
  shoulders?: { l?: V3; r?: V3 };
  arms: { l: ArmSpec; r: ArmSpec }; legs: { l: LegSpec; r: LegSpec };
  /** Hands that go into trouser pockets. */ pockets?: Side[];
  /** Turn of the whole figure, degrees. */ yaw?: number;
  seated?: boolean;
}

/** Bone rotations relative to the parent bone, and the position of the pelvis. */
export interface PoseState { rotations: Quaternion[]; pelvis: Vector3; yaw: number; hiddenHands: Side[]; pocketArms: PocketArm[]; seatHeight: number | null }

const D = Math.PI / 180;
const euler = (v: V3, s = 1) => new Quaternion().setFromEuler(new Euler(v[0] * D * s, v[1] * D * s, v[2] * D * s, "YXZ"));
/** Rest fingers are spread. Each is laid parallel to the middle finger, leaning towards it by these degrees, then curled. */
const LEAN: Record<string, number> = { index: 3.5, middle: 0, ring: -2.5, pinky: -6 };
const CURL: Record<string, V3> = { index: [13, 24, 14], middle: [18, 28, 16], ring: [22, 31, 17], pinky: [25, 33, 18] };

export function solvePose(body: PoseBody, spec: PoseSpec): PoseState {
  const id = (n: string) => body.names.indexOf(n);
  const rest = (n: string) => new Vector3().fromArray(body.joints, id(n) * 3);
  const world = body.names.map(() => new Quaternion());
  const pos = body.names.map((_, i) => new Vector3().fromArray(body.joints, i * 3));
  const scale = rest("thigh_l").y / 0.914;
  const place = (n: string) => {
    const i = id(n), p = body.parents[i];
    if (p < 0) return pos[i];
    return pos[i].fromArray(body.joints, i * 3).sub(new Vector3().fromArray(body.joints, p * 3)).applyQuaternion(world[p]).add(pos[p]);
  };
  const turn = (n: string, q: Quaternion) => { const i = id(n), p = body.parents[i]; place(n); world[i].copy(world[p]).multiply(q); };

  const pelvis = rest("pelvis");
  world[id("pelvis")].copy(euler(spec.hips));
  const pel = pos[id("pelvis")].copy(pelvis).add(new Vector3(...spec.pelvis).multiplyScalar(scale));

  // Legs first: feet are planted, and the pelvis comes down until both can reach.
  const legs = (["l", "r"] as const).map((s) => {
    const m = s === "l" ? 1 : -1, l = spec.legs[s], ankle = rest(`foot_${s}`), ball = rest(`ball_${s}`);
    const foot = new Quaternion().setFromEuler(new Euler((l.heel ?? 0) * D, m * l.turn * D, 0, "YXZ"));
    const target = ankle.clone().add(new Vector3(m * l.foot[0], l.foot[1], l.foot[2]).multiplyScalar(scale));
    // A raised heel turns about the ball of the foot, which stays down.
    const flat = new Quaternion().setFromEuler(new Euler(0, m * l.turn * D, 0));
    const arm = ball.clone().sub(ankle);
    target.add(arm.clone().applyQuaternion(flat)).sub(arm.applyQuaternion(foot));
    const upper = rest(`calf_${s}`).sub(rest(`thigh_${s}`)), lower = ankle.clone().sub(rest(`calf_${s}`));
    const knee = new Vector3(...(l.knee ?? [0, 0, 1])); knee.x = m * (knee.x + Math.sin(l.turn * D) * 0.7);
    return { s, foot, flat, target, limb: { upper, lower, hinge: new Vector3(1, 0, 0) } satisfies Limb, knee };
  });
  if (!spec.seated) for (let i = 0; i < 12; i++) for (const l of legs) {
    const hip = rest(`thigh_${l.s}`).sub(pelvis).applyQuaternion(world[id("pelvis")]).add(pel);
    const long = (l.limb.upper.length() + l.limb.lower.length()) * 0.9992;
    const flat = Math.hypot(hip.x - l.target.x, hip.z - l.target.z);
    pel.y -= Math.max(0, hip.y - l.target.y - Math.sqrt(Math.max(0, long * long - flat * flat)));
  }
  for (const l of legs) {
    const p = reach(l.limb, place(`thigh_${l.s}`), l.target, l.knee);
    world[id(`thigh_${l.s}`)].copy(p.upper); world[id(`calf_${l.s}`)].copy(p.lower);
    place(`calf_${l.s}`); place(`foot_${l.s}`); world[id(`foot_${l.s}`)].copy(l.foot);
    place(`ball_${l.s}`); world[id(`ball_${l.s}`)].copy(l.flat);
  }

  // The bend is shared by three vertebrae, most of it high up.
  turn("spine_01", euler(spec.spine, 0.25)); turn("spine_02", euler(spec.spine, 0.35)); turn("spine_03", euler(spec.spine, 0.4));
  turn("neck_01", euler(spec.neck)); turn("head", euler(spec.head));

  const chestJoint = id("spine_03"), hipJoint = id("pelvis"), pocketArms: PocketArm[] = [];
  /** Back to where it would be if the pelvis stood in its rest place. */
  const home = (p: Vector3): V3 => p.clone().sub(pos[hipJoint]).applyQuaternion(world[hipJoint].clone().invert()).add(pelvis).toArray();
  for (const s of ["l", "r"] as const) {
    const m = s === "l" ? 1 : -1, a = spec.arms[s], sh = spec.shoulders?.[s] ?? [0, 0, 0];
    turn(`clavicle_${s}`, euler([sh[0], m * sh[1], m * sh[2]]));
    const shoulder = place(`upperarm_${s}`);
    // Anchors move with the part of the body they lie on.
    const j = a.at === "chest" || a.at === "ribs" || a.at === "belly" ? chestJoint : hipJoint;
    const spot = body.anchors[a.at];
    const target = new Vector3(m * spot[0], spot[1], spot[2]).sub(new Vector3().fromArray(body.joints, j * 3)).applyQuaternion(world[j]).add(pos[j]);
    const off = new Vector3(m * a.offset[0], a.offset[1], a.offset[2]).multiplyScalar(scale);
    target.add(a.world ? off : off.applyQuaternion(world[j]));
    const upper = rest(`lowerarm_${s}`).sub(rest(`upperarm_${s}`)), lower = rest(`hand_${s}`).sub(rest(`lowerarm_${s}`));
    const hinge = new Vector3().crossVectors(upper, lower).normalize();
    const pole = new Vector3(m * a.elbow[0], a.elbow[1], a.elbow[2]).applyQuaternion(world[chestJoint]);
    const p = reach({ upper, lower, hinge }, shoulder, target, pole);
    world[id(`upperarm_${s}`)].copy(p.upper); place(`lowerarm_${s}`); world[id(`lowerarm_${s}`)].copy(p.lower);
    turn(`hand_${s}`, euler([a.hand[2], -m * a.hand[1], -m * a.hand[0]]));
    const along = (f: string, k: number) => rest(`${f}_0${k + 1}_${s}`).sub(rest(`${f}_0${k}_${s}`)).normalize();
    // Across the knuckles, and out of the back of the hand.
    const main = along("middle", 1), back = rest(`index_01_${s}`).sub(rest(`pinky_01_${s}`)).cross(main).multiplyScalar(m).normalize();
    const across = new Vector3().crossVectors(main, back).normalize();
    for (const f of ["index", "middle", "ring", "pinky"]) {
      const axis = across.clone(), lean = new Quaternion().setFromAxisAngle(back, m * LEAN[f] * D);
      const straight = [1, 2].map((k) => {
        const d = along(f, k), flat = d.clone().addScaledVector(axis, -d.dot(axis)).normalize();
        return lean.clone().multiply(new Quaternion().setFromUnitVectors(d, flat));
      });
      straight.push(straight[1]);
      for (let k = 0; k < 3; k++) {
        const bend = new Quaternion().setFromAxisAngle(axis, -CURL[f][k] * a.curl * 2 * D);
        turn(`${f}_0${k + 1}_${s}`, (k ? straight[k - 1].clone().invert() : new Quaternion()).multiply(bend).multiply(straight[k]));
      }
    }
    // The thumb lies along the index finger.
    const t1 = rest(`thumb_01_${s}`), t2 = rest(`thumb_02_${s}`), t3 = rest(`thumb_03_${s}`);
    const lay = (from: Vector3, x: number, y: number, z: number, k: number) =>
      new Quaternion().slerp(new Quaternion().setFromUnitVectors(from.normalize(), new Vector3(m * x, y, z).normalize()), k);
    turn(`thumb_01_${s}`, lay(t2.clone().sub(t1), -0.35, -0.8, 0.5, 0.9));
    turn(`thumb_02_${s}`, lay(t3.clone().sub(t2), -0.62, -0.42, 0.66, 0.5));
    turn(`thumb_03_${s}`, euler([8, 0, -m * 14 * a.curl]));
    if (!spec.pockets?.includes(s)) continue;
    place(`hand_${s}`); for (const k of [1, 2, 3]) place(`middle_0${k}_${s}`);
    const at = (n: string) => home(pos[id(`${n}_${s}`)]);
    pocketArms.push({ side: s, wrist: home(target), elbow: at("lowerarm"), hand: { leg: at("thigh"), knuckle: at("middle_01"), tip: at("middle_03") } });
  }

  const rotations = world.map((q, i) => {
    const p = body.parents[i];
    return p < 0 ? q.clone() : world[p].clone().invert().multiply(q);
  });
  return {
    rotations, pelvis: pel.clone(), yaw: (spec.yaw ?? 0) * D, hiddenHands: spec.pockets ?? [], pocketArms,
    seatHeight: spec.seated ? pel.y - (pelvis.y - body.anchors.seat[1]) : null,
  };
}

/** Moves `from` towards `to` in place. t is 0..1 of the way that is left. */
export function blendPose(from: PoseState, to: PoseState, t: number): void {
  from.rotations.forEach((q, i) => q.slerp(to.rotations[i], t));
  from.pelvis.lerp(to.pelvis, t);
  from.yaw += (to.yaw - from.yaw) * t;
}
