import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { describe, expect, it } from "vitest";
import { parseManifest } from "@/state/garments";
import { readScene } from "./load";

const root = join(__dirname, "../../../public");
const file = join(root, "assets/garments/manifest.json");
const raw: unknown = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { garments: [] };
const listed = (raw as { garments: unknown[] }).garments.length;
const garments = parseManifest(raw);

it("lists only valid garments", () => expect(garments.length).toBe(listed));

describe.each(garments.map((g) => [g.id, g] as const))("%s", (_, g) => {
  it("ships a mesh that follows the asset contract", async () => {
    const bytes = readFileSync(join(root, g.glb ?? ""));
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, "");
    const { parts, hidesName } = readScene(gltf.scene, g.id);
    expect(parts.length).toBeGreaterThan(0);
    if (hidesName !== null) expect(existsSync(join(root, "assets/garments", hidesName))).toBe(true);
    let verts = 0;
    for (const { shape: s, source, low } of parts) {
      const n = s.base.length / 3;
      verts += n;
      expect(source.hasAttribute("uv")).toBe(true);
      const skin = source.getAttribute("skinWeight").array;
      for (let i = 0; i < n; i += 7) {
        for (const wt of [s.bindWt, skin]) expect(wt[i * 4] + wt[i * 4 + 1] + wt[i * 4 + 2] + wt[i * 4 + 3]).toBeCloseTo(1, 2);
        expect(Math.max(...Array.from({ length: 4 }, (_, k) => s.bindIdx[i * 4 + k]))).toBeLessThan(13380);
        expect(Math.hypot(s.base[i * 3], s.base[i * 3 + 1], s.base[i * 3 + 2])).toBeLessThan(2.5); // metres
      }
      if (low) { if (s.index.length >= 1200) expect(low.length).toBeLessThan(s.index.length * 0.5); expect(low.every((v) => v < n)).toBe(true); }
      const names = Object.keys(s.morphs);
      for (const f of g.fits) if (f !== "regular") expect(names).toContain(`fit_${f}`);
      for (const c of g.controls) expect(names).toContain(c);
    }
    expect(verts).toBeLessThan(40000);
  });
});
