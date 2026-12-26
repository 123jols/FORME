/** The front view of a base shape as a cutout, for comparing it with a photo. No browser. */
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { bakeMorphs, railWeights, type TopShape } from "@/ai/fit/bases";
import { readScene } from "@/three/garments/load";

export async function silhouette(base: string, given: Record<string, number>, side = 700, top?: TopShape): Promise<{ alpha: Uint8ClampedArray; width: number; height: number }> {
  const b = readFileSync(`public/assets/bases/${base}.glb`), gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, "");
  const { parts } = readScene(gltf.scene, base), alpha = new Uint8ClampedArray(side * side), metre = side / 1.2, /** the lower edge of the picture, metres */ floor = /trousers|shorts/.test(base) ? 0 : 0.5;
  const weights = top ? { ...railWeights(parts.map((p) => p.shape), top), hang: given.hang ?? 0 } : given;
  for (const { shape: s } of parts) {
    const { places: p, morphs } = bakeMorphs(s.base, s.morphs, weights);
    for (const [n, w] of Object.entries(weights)) { if (!s.morphs[n]) throw new Error(`${base} has no ${n}`); const m = morphs[n]; if (m) for (let i = 0; i < p.length; i++) p[i] += m[i] * w; }
    const X = (v: number) => side / 2 + p[v * 3] * metre, Y = (v: number) => side - 40 - (p[v * 3 + 1] - floor) * metre;
    for (let i = 0; i < s.index.length; i += 3) {
      const [a, c, d] = [s.index[i], s.index[i + 1], s.index[i + 2]], x = [X(a), X(c), X(d)], y = [Y(a), Y(c), Y(d)], area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
      if (!area) continue;
      for (let v = Math.max(0, Math.floor(Math.min(...y))); v <= Math.min(side - 1, Math.ceil(Math.max(...y))); v++) for (let u = Math.max(0, Math.floor(Math.min(...x))); u <= Math.min(side - 1, Math.ceil(Math.max(...x))); u++) {
        const w0 = ((x[1] - u) * (y[2] - v) - (x[2] - u) * (y[1] - v)) / area, w1 = ((x[2] - u) * (y[0] - v) - (x[0] - u) * (y[2] - v)) / area;
        if (w0 >= -0.02 && w1 >= -0.02 && w0 + w1 <= 1.02) alpha[v * side + u] = 255;
      }
    }
  }
  return { alpha, width: side, height: side };
}
