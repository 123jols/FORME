import { Matrix4, Vector3, type BufferGeometry, type Quaternion } from "three";
import type { BodyData } from "../body/data";
import { anchorPoints, findAnchors } from "../body/figure";
import { DISPLAY, POSES } from "../poses/library";
import { solvePose, type PoseSpec } from "../poses/solve";

/** Bone matrices, 16 numbers each, that carry the rest shape into a stance. */
export type Stance = Float32Array;

const SPECS = {
  /** One foot well forward, as if caught in a slow step. */
  step: {
    ...POSES.relaxed, pelvis: [0, 0, 0.02], hips: [0, -5, 0.8], spine: [0, 0, 0],
    legs: { l: { foot: [0, 0, 0.17], turn: 14, knee: [0.05, 0, 1] }, r: { foot: [0.015, 0, -0.1], turn: 20, knee: [0.1, 0, 1] } },
  } as PoseSpec,
  hover: DISPLAY,
};

export function createStance(data: BodyData, id: keyof typeof SPECS): Stance {
  const joints = new Float32Array(data.joints.flat());
  const s = solvePose({ names: data.jointNames, parents: data.parents, joints, anchors: anchorPoints(findAnchors(data), data.position) }, SPECS[id]);
  const turn: Quaternion[] = [], at: Vector3[] = [], out = new Float32Array(data.parents.length * 16), m = new Matrix4(), one = new Vector3(1, 1, 1), hip = data.jointNames.indexOf("pelvis");
  data.parents.forEach((p, i) => {
    const rest = new Vector3().fromArray(joints, i * 3);
    turn[i] = p < 0 ? s.rotations[i].clone() : turn[p].clone().multiply(s.rotations[i]);
    at[i] = i === hip ? s.pelvis.clone() : p < 0 ? rest.clone() : rest.clone().sub(new Vector3().fromArray(joints, p * 3)).applyQuaternion(turn[p]).add(at[p]);
    m.compose(at[i], turn[i], one).multiply(new Matrix4().makeTranslation(-rest.x, -rest.y, -rest.z)).toArray(out, i * 16);
  });
  return out;
}

/** Bends rest positions into the stance in place, once, so that nothing has to be skinned while it is on show. */
export function strike(p: Float32Array, source: BufferGeometry, stance: Stance): void {
  const joint = source.getAttribute("skinIndex"), weight = source.getAttribute("skinWeight");
  if (!joint || !weight) return;
  for (let v = 0, n = p.length / 3; v < n; v++) {
    const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
    let a = 0, b = 0, c = 0, sum = 0;
    for (let k = 0; k < 4; k++) {
      const w = weight.getComponent(v, k), o = joint.getComponent(v, k) * 16;
      if (w === 0) continue;
      a += w * (stance[o] * x + stance[o + 4] * y + stance[o + 8] * z + stance[o + 12]);
      b += w * (stance[o + 1] * x + stance[o + 5] * y + stance[o + 9] * z + stance[o + 13]);
      c += w * (stance[o + 2] * x + stance[o + 6] * y + stance[o + 10] * z + stance[o + 14]);
      sum += w;
    }
    if (sum > 0) { p[v * 3] = a / sum; p[v * 3 + 1] = b / sum; p[v * 3 + 2] = c / sum; }
  }
}
