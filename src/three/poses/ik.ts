import { Matrix4, Quaternion, Vector3 } from "three";

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4();

/** Rotation whose first axis is `dir` and whose third axis is as close to `hinge` as it can be. */
function frame(dir: Vector3, hinge: Vector3, out: Quaternion): Quaternion {
  X.copy(dir).normalize();
  Z.copy(hinge).addScaledVector(X, -hinge.dot(X)).normalize();
  Y.crossVectors(Z, X);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

export interface Limb {
  /** Bind pose directions, their lengths are the bone lengths. */ upper: Vector3; lower: Vector3;
  /** Bind pose bending axis. */ hinge: Vector3;
}

export interface LimbPose { upper: Quaternion; lower: Quaternion; /** The middle joint. */ middle: Vector3; /** Where the end really is. */ end: Vector3 }

/** Two-bone reach. The middle joint swings towards `pole`. Out of reach means nearly straight, never locked. */
export function reach(limb: Limb, root: Vector3, target: Vector3, pole: Vector3): LimbPose {
  const a = limb.upper.length(), b = limb.lower.length();
  const dir = target.clone().sub(root);
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, dir.length()));
  dir.normalize();
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
  const middle = root.clone().addScaledVector(dir, along).addScaledVector(side, out);
  const end = root.clone().addScaledVector(dir, d);
  const u = middle.clone().sub(root), l = end.clone().sub(middle);
  // The limb bends in the plane of dir and side, so the hinge is their normal, on the same side as in the bind pose.
  const hinge = new Vector3().crossVectors(side, dir).multiplyScalar(-1);
  const bindSense = new Vector3().crossVectors(limb.upper, limb.lower).dot(limb.hinge) >= 0 ? 1 : -1;
  const sense = new Vector3().crossVectors(u, l).dot(hinge) >= 0 ? 1 : -1;
  hinge.multiplyScalar(bindSense * sense);
  const solve = (bind: Vector3, now: Vector3) =>
    frame(now, hinge, new Quaternion()).multiply(frame(bind, limb.hinge, new Quaternion()).invert());
  return { upper: solve(limb.upper, u), lower: solve(limb.lower, l), middle, end };
}
