import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { BodyKey } from "@/contracts";
import { parseBody, withModels } from "./data";
import { createSolver } from "./solver";
import { facing, tapeOn } from "./tape";

const dir = "public/assets/body", json = (n: string) => JSON.parse(readFileSync(`${dir}/${n}.json`, "utf8")), bytes = (n: string) => new Uint8Array(gunzipSync(readFileSync(`${dir}/${n}.bin.gz`)));
const data = withModels(parseBody(json("body"), bytes("body").buffer), json("models"), bytes("models")), base = data.position;
const still = { rest: base, vertex: (v: number, o: Vector3) => o.fromArray(base, v * 3), joint: (n: string, o: Vector3) => o.fromArray(data.joints[data.jointNames.indexOf(n)]) };
const long = (p: Vector3[], ring: boolean) => p.reduce((s, a, i) => (i || ring ? s + a.distanceTo(p[(i || p.length) - 1]) : s), 0) * 100;

describe("the tape on the body", () => {
  const got = createSolver(data).measure(new Float64Array(data.morphNames.length)) as Partial<Record<BodyKey, number>>;
  it("lies where the solver measures", () => {
    for (const k of ["chest", "waist", "hip", "thigh", "calf", "neck", "underbust", "upperChest", "abdomen", "highHip", "upperArm", "forearm", "wrist", "knee", "ankle", "height", "arm", "inseam"] as const) {
      const t = tapeOn(data, k, "male", still)!;
      expect(Math.abs(long(t.points, t.ring) - got[k]!), k).toBeLessThan(1);
    }
  });
  it("has no place for what is not a length", () => { for (const k of ["weight", "muscularity", "posture", "proportion"] as const) expect(tapeOn(data, k, "female", still)).toBeNull(); });
  it("shows the near half from left to right, from every side", () => {
    const { points } = tapeOn(data, "waist", "male", still)!;
    for (let a = 0; a < 6.28; a += 0.37) {
      const seen = points.map((p) => ({ x: p.x * Math.cos(a) + p.z * Math.sin(a), y: -p.y, depth: p.x * Math.sin(a) - p.z * Math.cos(a) })), line = facing(seen, true);
      const mean = (l: typeof seen) => l.reduce((s, p) => s + p.depth, 0) / l.length;
      expect(line[0].x).toBe(Math.min(...seen.map((p) => p.x))); expect(line.at(-1)!.x).toBe(Math.max(...seen.map((p) => p.x)));
      expect(mean(line)).toBeLessThan(mean(seen));
    }
  });
});
