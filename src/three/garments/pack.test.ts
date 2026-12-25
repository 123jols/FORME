import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { expect, it } from "vitest";
import { readScene } from "./load";

const root = join(__dirname, "../../.."), raw = join(root, "pipeline/out/garments/tee-heavyweight.raw.glb");
const open = async (file: string) => {
  const b = readFileSync(file);
  return readScene((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, "")).scene, file);
};

/** The index codec may start a triangle at another corner. */
const triangles = (x: ArrayLike<number>) => Array.from({ length: x.length / 3 }, (_, i) => {
  const t = [x[i * 3], x[i * 3 + 1], x[i * 3 + 2]], k = t.indexOf(Math.min(...t));
  return `${t[k]} ${t[(k + 1) % 3]} ${t[(k + 2) % 3]}`;
});

// the plain files are build products and are not in the repository
it.skipIf(!existsSync(raw))("gives back the garment that was packed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pack-")), out = join(dir, "x.glb");
  try {
    execFileSync(process.execPath, [join(root, "scripts/pack-garment.mjs"), raw, out], { env: { ...process.env, FORME_OVER_BUDGET: "1" }, stdio: "pipe" });
    const a = await open(raw), b = await open(out);
    expect(b.parts.map((p) => p.slot)).toEqual(a.parts.map((p) => p.slot));
    expect(b.hidesName).toBe(a.hidesName);
    expect(b.parts.some((p) => p.low)).toBe(true);
    a.parts.forEach((p, i) => {
      const q = b.parts[i], apart = (x: ArrayLike<number>, y: ArrayLike<number>) => { let m = 0; for (let k = 0; k < x.length; k++) m = Math.max(m, Math.abs(x[k] - y[k])); return m; };
      expect(triangles(q.shape.index)).toEqual(triangles(p.shape.index));
      expect(q.shape.anchor).toEqual(p.shape.anchor);
      expect(apart(p.shape.base, q.shape.base)).toBeLessThan(1e-4);
      for (const [name, m] of Object.entries(p.shape.morphs)) expect(apart(m, q.shape.morphs[name]), name).toBeLessThan(2e-4);
      expect(apart(p.shape.bindWt, q.shape.bindWt), "binding").toBeLessThan(4e-3);
      expect(apart(p.source.getAttribute("skinWeight").array, q.source.getAttribute("skinWeight").array), "skin").toBeLessThan(4e-3);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 60_000);
