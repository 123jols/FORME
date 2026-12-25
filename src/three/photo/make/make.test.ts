import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { parseBody } from "../../body/data";
import { drawnShirt } from "./fixture";
import { makeGarment } from ".";

const bin = gunzipSync(readFileSync("public/assets/body/body.bin.gz")), body = parseBody(JSON.parse(readFileSync("public/assets/body/body.json", "utf8")), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
it("makes a long-sleeved shirt that keeps its size, covers the trunk and follows the arms", () => {
  const { mask, points } = drawnShirt(), t0 = performance.now(), g = makeGarment({ kind: "top", mask, points, ease: 0.16, collar: true, stiff: 0.2 }, body), ms = performance.now() - t0;
  console.log(`${ms.toFixed(0)} ms, ${g.index.length / 3} triangles, hides ${g.hides.reduce((a, b) => a + b, 0)}`);
  // MADE_OUT=file writes it for screens/3d/soft.mjs, a look without a browser.
  if (process.env.MADE_OUT) writeFileSync(process.env.MADE_OUT, JSON.stringify({ base: [...g.base], hang: [...g.hang], tris: [...g.index], uv: [...g.uv], hides: [...g.hides], body: [...body.position], index: [...body.index] }));
  expect(g.index.length / 3).toBeLessThan(12_000);
  for (const a of [g.base, g.hang, g.bindWt, g.skinWeight]) expect(a.every(Number.isFinite)).toBe(true);
  // Threads keep their length: compared with the flat piece.
  const long: number[] = [];
  for (let i = 0; i < g.index.length; i += 3) { const [a, b] = [g.index[i], g.index[i + 1]], flat = Math.hypot(g.uv[a * 2] - g.uv[b * 2], g.uv[a * 2 + 1] - g.uv[b * 2 + 1]); if (flat > 0.01) long.push(Math.hypot(...[0, 1, 2].map((k) => g.base[a * 3 + k] - g.base[b * 3 + k])) / flat); }
  long.sort((a, b) => a - b);
  console.log("stretch p5 p50 p95 p99.5", [0.05, 0.5, 0.95, 0.995].map((q) => long[Math.floor(long.length * q)].toFixed(2)).join(" "));
  expect(long[Math.floor(long.length * 0.95)]).toBeLessThan(1.15); expect(g.hides.reduce((a, b) => a + b, 0)).toBeGreaterThan(1500);
});
