import type { BodyData } from "./data";

/** Writes base-to-target displacement in metres puts the soles on the floor and returns that vertical shift. */
export function applyMorphs(data: BodyData, weights: ArrayLike<number>, delta: Float32Array): number {
  const n = data.vertexCount, m = data.morphs;
  delta.fill(0);
  for (let k = 0; k < weights.length; k++) {
    const s = weights[k] * data.morphStep;
    if (!s) continue;
    const x = k * 3 * n, y = x + n, z = y + n;
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      delta[o] += m[x + i] * s;
      delta[o + 1] += m[y + i] * s;
      delta[o + 2] += m[z + i] * s;
    }
  }
  let lift = Infinity;
  for (const v of data.points.sole) lift = Math.min(lift, data.position[v * 3 + 1] + delta[v * 3 + 1]);
  for (let o = 1; o < delta.length; o += 3) delta[o] -= lift;
  return -lift;
}

/** Rest pose joints for the same weights. `floor` is the vertical shift applied to the skin. */
export function morphJoints(data: BodyData, weights: ArrayLike<number>, floor: number, out: Float32Array): void {
  data.joints.forEach((j, i) => {
    for (let c = 0; c < 3; c++) {
      let v = j[c] + (c === 1 ? floor : 0);
      for (let k = 0; k < weights.length; k++) if (weights[k]) v += weights[k] * data.jointMorphs[k][i][c];
      out[i * 3 + c] = v;
    }
  });
}
