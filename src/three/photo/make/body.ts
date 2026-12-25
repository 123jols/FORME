/** The mannequin with its arms held out, as something cloth can be laid on. Pure. */
export interface BodyShape { position: Float32Array; index: ArrayLike<number>; skinIndex: ArrayLike<number>; /** 0..255 */ skinWeight: ArrayLike<number>; jointNames: string[]; parents: number[]; joints: number[][] }

/** Turn about the z axis, then a move: x' = c x - s y + tx, y' = s x + c y + ty. One row of four per bone. */
export type Turns = Float32Array;
export interface Posed { position: Float32Array; normal: Float32Array; turns: Turns; /** Share of arm and hand in each vertex, 0..1. */ arm: Float32Array; joint(name: string): [number, number, number] }

/** Holds both arms `angle` degrees out from straight down, elbows straight, and both legs `legs` degrees further apart. */
export function holdOut(b: BodyShape, angle: number, legs = 0): Posed {
  const n = b.position.length / 3, turns = new Float32Array(b.jointNames.length * 4), place = b.joints.map((j) => [...j]);
  const id = (name: string) => b.jointNames.indexOf(name), below = (i: number, root: number): boolean => i === root || (b.parents[i] >= 0 && below(b.parents[i], root));
  for (let i = 0; i < b.jointNames.length; i++) turns.set([1, 0, 0, 0], i * 4);
  for (const s of ["l", "r"] as const) for (const [first, second, end, a] of [["upperarm", "lowerarm", "hand", angle], ["thigh", "calf", "foot", legs]] as const) {
    if (first === "thigh" && !legs) continue;
    const m = s === "l" ? 1 : -1, bones = [id(`${first}_${s}`), id(`${second}_${s}`)], ends = [bones[1], id(`${end}_${s}`)];
    let hx = b.joints[bones[0]][0], hy = b.joints[bones[0]][1];
    bones.forEach((bone, k) => {
      const from = b.joints[bone], to = b.joints[ends[k]], now = Math.atan2(to[1] - from[1], to[0] - from[0]), want = first === "thigh" ? now + m * a * Math.PI / 180 : -Math.PI / 2 + m * a * Math.PI / 180;
      const c = Math.cos(want - now), z = Math.sin(want - now), tx = hx - c * from[0] + z * from[1], ty = hy - z * from[0] - c * from[1];
      for (let i = 0; i < b.jointNames.length; i++) if (below(i, bone)) { turns.set([c, z, tx, ty], i * 4); place[i] = [c * b.joints[i][0] - z * b.joints[i][1] + tx, z * b.joints[i][0] + c * b.joints[i][1] + ty, b.joints[i][2]]; }
      [hx, hy] = [c * to[0] - z * to[1] + tx, z * to[0] + c * to[1] + ty];
    });
  }
  const arms = new Set(b.jointNames.flatMap((_, i) => (["l", "r"].some((s) => below(i, id(`upperarm_${s}`))) ? [i] : [])));
  const position = new Float32Array(n * 3), arm = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const t = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) { const w = b.skinWeight[v * 4 + k] / 255, j = b.skinIndex[v * 4 + k]; if (!w) continue; if (arms.has(j)) arm[v] += w; for (let q = 0; q < 4; q++) t[q] += w * turns[j * 4 + q]; }
    const x = b.position[v * 3], y = b.position[v * 3 + 1];
    position[v * 3] = t[0] * x - t[1] * y + t[2]; position[v * 3 + 1] = t[1] * x + t[0] * y + t[3]; position[v * 3 + 2] = b.position[v * 3 + 2];
  }
  return { position, normal: normalsOf(position, b.index), turns, arm, joint: (name) => place[id(name)] as [number, number, number] };
}
export function normalsOf(p: Float32Array, index: ArrayLike<number>, out = new Float32Array(p.length)): Float32Array {
  out.fill(0);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { out[q] += x; out[q + 1] += y; out[q + 2] += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}
/** Neighbours in a mesh: those of i are ring[start[i] .. start[i + 1]]. */
export function neighbours(n: number, index: ArrayLike<number>): { start: Uint32Array; ring: Uint32Array } {
  const sets = Array.from({ length: n }, () => new Set<number>());
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const a = index[i + k], b = index[i + (k + 1) % 3]; sets[a].add(b); sets[b].add(a); }
  const start = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) start[i + 1] = start[i] + sets[i].size;
  const ring = new Uint32Array(start[n]);
  sets.forEach((s, i) => ring.set([...s], start[i]));
  return { start, ring };
}
