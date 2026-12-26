import type { BufferGeometry } from "three";

/** Bones that carry a sleeve. */
const ARM = /^(upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)_/;
export const armBonesOf = (names: readonly string[]): boolean[] => names.map((n) => ARM.test(n));

/** Share of the arm bones in each vertex, 0..1. */
export function armShare(g: Pick<BufferGeometry, "getAttribute">, arm: readonly boolean[]): Float32Array | null {
  const bones = g.getAttribute("skinIndex"), weights = g.getAttribute("skinWeight");
  if (!bones || !weights) return null;
  const out = new Float32Array(bones.count);
  for (let v = 0; v < out.length; v++) for (let k = 0; k < 4; k++) if (arm[bones.getComponent(v, k)]) out[v] += weights.getComponent(v, k);
  return out;
}
/** How far each vertex belongs to a sleeve, 0..1: cloth that the arm carries. Null where nothing of the part does. */
export function sleeveShare(g: Pick<BufferGeometry, "getAttribute">, arm: readonly boolean[]): Float32Array | null {
  const out = armShare(g, arm);
  let any = false;
  if (!out) return null;
  for (let v = 0; v < out.length; v++) {
    const t = Math.min(1, Math.max(0, (out[v] - 0.5) / 0.4));
    out[v] = t * t * (3 - 2 * t);
    any ||= out[v] > 0;
  }
  return any ? out : null;
}

/** A hand in the pocket gathers the hem of a top. The sleeves are not part of that hem, so they get back the place they had. */
export function keepSleeves(pos: Float32Array, before: Float32Array, share: Float32Array | null): void {
  if (!share) return;
  for (let v = 0; v < share.length; v++) for (let k = v * 3; share[v] && k < v * 3 + 3; k++) pos[k] += (before[k] - pos[k]) * share[v];
}
