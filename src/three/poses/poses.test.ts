import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { parseBody } from "../body/data";
import { refine, split } from "../body/refine";
import { carriage, POSES, poseFor } from "./library";
import { solvePose, type PoseBody, type PoseState } from "./solve";

const dir = "public/assets/body", zip = gunzipSync(readFileSync(`${dir}/body.bin.gz`));
const data = parseBody(JSON.parse(readFileSync(`${dir}/body.json`, "utf8")), zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer);
const body: PoseBody = {
  names: data.jointNames, parents: data.parents, joints: new Float32Array(data.joints.flat()),
  anchors: { hipSide: [0.18, 0.86, 0], pocket: [0.13, 0.9, 0.09], seat: [0.08, 0.8, -0.12], chest: [0, 1.27, 0.13], belly: [0, 1.05, 0.11], ribs: [0.15, 1.2, 0] },
};
function positions(s: PoseState): Record<string, Vector3> {
  const world = s.rotations.map((q) => q.clone()), at: Vector3[] = [], rest = (i: number) => new Vector3().fromArray(body.joints, i * 3);
  body.names.forEach((n, i) => {
    const p = body.parents[i];
    if (p >= 0) world[i] = world[p].clone().multiply(s.rotations[i]);
    at[i] = n === "pelvis" ? s.pelvis.clone() : p < 0 ? rest(i) : rest(i).sub(rest(p)).applyQuaternion(world[p]).add(at[p]);
  });
  return Object.fromEntries(body.names.map((n, i) => [n, at[i]]));
}
const angle = (a: Vector3, b: Vector3, c: Vector3) => (a.clone().sub(b).angleTo(c.clone().sub(b)) * 180) / Math.PI;

describe.each(Object.keys(POSES) as (keyof typeof POSES)[])("%s", (id) => {
  it("keeps feet on the floor and joints within human range", () => {
    const p = positions(solvePose(body, poseFor(id, true)));
    for (const s of ["l", "r"]) {
      expect(Math.abs(p[`ball_${s}`].y - body.joints[body.names.indexOf(`ball_${s}`) * 3 + 1])).toBeLessThan(0.01);
      expect(angle(p[`thigh_${s}`], p[`calf_${s}`], p[`foot_${s}`])).toBeGreaterThan(70);
      expect(angle(p[`upperarm_${s}`], p[`lowerarm_${s}`], p[`hand_${s}`])).toBeGreaterThan(35);
    }
  });
  it("keeps the fingers side by side", () => {
    const p = positions(solvePose(body, poseFor(id, true))), dir = (f: string, s: string) => p[`${f}_02_${s}`].clone().sub(p[`${f}_01_${s}`]);
    for (const s of ["l", "r"]) for (const f of ["index", "ring", "pinky"]) expect((dir("middle", s).angleTo(dir(f, s)) * 180) / Math.PI).toBeLessThan(16);
  });
});

it("draws head and hands finer without leaving gaps", () => {
  const f = refine(data), out = new Uint32Array(data.index.length * 4), edges = new Map<string, number>();
  let n = 0;
  for (let i = 0; i < data.index.length; i += 3) n = split(f, data.index, i, out, n);
  expect(n).toBeGreaterThan(data.index.length * 1.2);
  const count = (list: ArrayLike<number>, end: number, into: Map<string, number>) => {
    for (let i = 0; i < end; i += 3) for (let k = 0; k < 3; k++) { const a = list[i + k], b = list[i + ((k + 1) % 3)], key = `${Math.min(a, b)}-${Math.max(a, b)}`; into.set(key, (into.get(key) ?? 0) + 1); }
    return [...into.values()].filter((c) => c === 1).length;
  };
  // Every open edge of the coarse mesh may be cut in two, and nothing else may open.
  const open = count(data.index, data.index.length, new Map());
  expect(count(out, n, edges)).toBeLessThanOrEqual(open * 2);
});

it("stands more upright or more relaxed with the posture, with the feet and the height nearly where they were", () => {
  for (const model of ["female", "male", "neutral"] as const) for (const id of ["relaxed", "pocket", "walk"] as const) {
    const [loose, own, up] = [0, 0.5, 1].map((posture) => positions(solvePose(body, carriage(poseFor(id, true), model, posture)))), ahead = (p: typeof own) => p.neck_01.z - p.pelvis.z;
    expect(ahead(loose) - ahead(own), `${model} ${id}`).toBeGreaterThan(0.02); expect(ahead(own) - ahead(up), `${model} ${id}`).toBeGreaterThan(0.01);
    for (const p of [loose, up]) for (const s of ["l", "r"]) expect(p[`foot_${s}`].distanceTo(own[`foot_${s}`]), `${model} ${id}`).toBeLessThan(0.005);
    expect(Math.abs(up.head.y - loose.head.y)).toBeLessThan(0.04);
  }
  expect(carriage(poseFor("relaxed", true), "male", 0.5)).toBe(poseFor("relaxed", true));
});
