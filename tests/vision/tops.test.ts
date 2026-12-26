/** Tops from a photo keep their cut and their cloth. Drawn shapes only: nothing here knows a real photo. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { paintAtlas } from "@/ai/fit/atlas";
import { BASES, baseFor, oddTop, reachOf, shapeTo } from "@/ai/fit/bases";
import { findPoints, withNeck } from "@/ai/fit/points";
import { clothOnly } from "@/ai/fit/source";
import { parseTemplate, type Point } from "@/ai/fit/template";
import { mapTop } from "@/ai/fit/warp";
import { silhouette } from "./silhouette";

const S = 800;
/** A shirt laid flat. Numbers in chest widths: length, and how far the sleeve ends lie out and down. */
interface Shirt { long: number; out: number; down: number }
function shirt({ long, out, down }: Shirt) {
  const k = Math.min(300, 640 / (long + 0.1), 760 / (1 + 2 * out)), cx = S / 2, top = 70, P = (x: number, y: number): Point => [cx + x * k, top + y * k], half: Point[] = [[0.17, 0], [0.5, 0.1], [0.5 + out, down], [0.5 + out - 0.24, down + 0.1], [0.5, 0.46], [0.5, long]];
  const line = [...half.map(([x, y]) => P(x, y)), ...half.slice().reverse().map(([x, y]) => P(-x, y))], alpha = new Uint8ClampedArray(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let on = false; line.forEach((a, i) => { const b = line[(i + 1) % line.length]; if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) on = !on; }); if (on) alpha[y * S + x] = 255; }
  return { alpha, k, cx, top };
}
const tall = (alpha: Uint8ClampedArray, w: number) => { let x0 = w, x1 = 0, y0 = Infinity, y1 = 0; alpha.forEach((v, i) => { if (v > 128) { const x = i % w, y = Math.floor(i / w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }); return (y1 - y0) / (x1 - x0); };
type Paint = (x: number, y: number) => [number, number, number];
/** The drawn shirt in some cloth, painted onto our shape. x and y in chest widths from the middle of the neck. */
function painted(cut: Shirt, cloth: Paint, id: "base-shirt-long" | "base-jacket" = "base-shirt-long") {
  const c = shirt(cut), data = new Uint8ClampedArray(S * S * 4).fill(255);
  for (let i = 0; i < S * S; i++) if (c.alpha[i]) data.set(cloth(((i % S) - c.cx) / c.k, (Math.floor(i / S) - c.top) / c.k), i * 4);
  const t = parseTemplate(JSON.parse(readFileSync(`public/assets/bases/${id}.photo.json`, "utf8")))!, f = findPoints(c.alpha, S, S, "long", null)!, size = 1024;
  const a = paintAtlas(t, { front: { ...clothOnly({ data, width: S, height: S }, c.alpha, null), panels: mapTop(t, "front", withNeck(f.marks, t.islands.front, 1), f.outline, 1)! } }, size, "plain");
  return { t, a, at: (u: number, v: number) => { const i = (Math.round(v * size) * size + Math.round(u * size)) * 4; return [a.data[i], a.data[i + 1], a.data[i + 2]]; } };
}
const CUTS: Record<string, Shirt> = { "short and wide": { long: 1.05, out: 0.45, down: 1 }, usual: { long: 1.35, out: 0.4, down: 1.15 }, long: { long: 1.6, out: 0.3, down: 1.25 } };

describe("tops in the cut of the photo", () => {
  it.each(Object.entries(CUTS))("a %s one is as wide against its height on the rail", async (_, cut) => {
    const { alpha } = shirt(cut), f = findPoints(alpha, S, S, "long", null)!, base = baseFor({ slot: "top", type: "shirt" }, reachOf(f.marks, 1), 1)!, top = shapeTo(base, f.marks, 1, { outline: f.outline });
    expect(base.id).toBe("base-shirt-long"); expect(oddTop(f.marks, 1, false)).toBe(false);
    const hung = await silhouette(base.id, { hang: 1 }, 700, top), seen = tall(alpha, S), now = tall(hung.alpha, 700);
    expect(Math.abs(now / seen - 1), `${now.toFixed(2)} against ${seen.toFixed(2)}`).toBeLessThan(0.06);
  });
  it("the length worn follows the photo, and straight hems stay straight", () => {
    const lengths = Object.values(CUTS).map((cut) => { const f = findPoints(shirt(cut).alpha, S, S, "long", null)!; return shapeTo(BASES["base-shirt-long"], f.marks, 1, { outline: f.outline }).weights; }), cm = (w: Record<string, number>) => 73.5 - 13 * (w.len_short ?? 0) + 14 * (w.len_long ?? 0);
    expect(cm(lengths[0])).toBeLessThan(cm(lengths[1]) - 5); expect(cm(lengths[1])).toBeLessThan(cm(lengths[2])); for (const w of lengths) expect(w.len_even).toBeGreaterThan(0.6);
  });
  it("a short sleeve that reaches far out is still short", () => { expect(baseFor({ slot: "top", type: "T-shirt" }, 1.5, 0)?.id).toBe("base-tee"); expect(baseFor({ slot: "top", type: "T-shirt" }, 2.3, 0)?.id).toBe("base-crew-long"); expect(baseFor({ slot: "top", type: "hoodie" }, 1.5, 0)?.id).toBe("base-crew-long"); });
  it("impossible proportions are not taken for sure", () => { const { alpha } = shirt(CUTS.usual), m = { ...findPoints(alpha, S, S, "long", null)!.marks }; m.armpitL = m.hemL = [0.44, 0.4]; m.armpitR = m.hemR = [0.56, 0.4]; expect(oddTop(m, 1, false)).toBe(true); });
});

describe("the cloth on a top", () => {
  const RED: [number, number, number] = [110, 34, 38], WHITE: [number, number, number] = [235, 232, 228], stripes: Paint = (x) => (Math.abs((((x + 5) * 18) % 1) - 0.5) < 0.09 ? WHITE : RED);
  it("stripes run straight down the sleeves, and letters stay white", () => {
    const bar = (x: number, y: number) => x > 0.24 && x < 0.28 && y > 0.5 && y < 0.9, { t, at } = painted(CUTS["short and wide"], (x, y) => (bar(x, y) ? WHITE : stripes(x, y)));
    // The same places are light at every height.
    const s = t.islands.sleeveL, [l, , r] = s.box, mid = (l + r) / 2, y0 = s.marks.armpitFront[1], y1 = s.marks.cuffTop[1], row = (f: number) => Array.from({ length: 160 }, (_, i) => at(mid + ((i - 80) / 160) * (r - l) * 0.6, y0 + (y1 - y0) * f)[1]), rows = [0.1, 0.4, 0.7].map(row);
    const same = (a: number[], b: number[]) => { const A = a.reduce((p, q) => p + q, 0) / a.length, B = b.reduce((p, q) => p + q, 0) / b.length; let s1 = 0, s2 = 0, s3 = 0; a.forEach((v, i) => { s1 += (v - A) * (b[i] - B); s2 += (v - A) ** 2; s3 += (b[i] - B) ** 2; }); return s1 / Math.sqrt(s2 * s3); };
    expect(same(rows[0], rows[1])).toBeGreaterThan(0.9); expect(same(rows[0], rows[2])).toBeGreaterThan(0.9); expect(Math.max(...rows[1]) - Math.min(...rows[1])).toBeGreaterThan(60);
    // The brightest place of the letter, somewhere on the right half of the chest.
    const [bl, bt, br, bb] = t.islands.front.box; let wide = 0;
    for (let v = 0.35; v < 0.85; v += 0.02) { let run = 0; for (let u = 0.5; u < 1; u += 0.002) { const c = at(bl + (br - bl) * u, bt + (bb - bt) * v); run = Math.min(...c) > 215 ? run + 1 : 0; wide = Math.max(wide, run); } }
    expect(wide).toBeGreaterThan(12);
  });
  it("neither lightens nor greys plain cloth", () => {
    const { t, at } = painted(CUTS.usual, () => RED), [l, tp, r, b] = t.islands.front.box;
    for (const [u, v] of [[0.3, 0.4], [0.7, 0.6], [0.5, 0.85]]) at(l + (r - l) * u, tp + (b - tp) * v).forEach((c, i) => expect(Math.abs(c - RED[i])).toBeLessThan(4));
  });
  it("backdrop beside the neck does not get onto the collar", () => {
    const { t, a, at } = painted(CUTS.usual, (x, y) => (x > 0.2 && x < 0.42 && y < 0.22 ? WHITE : [30, 30, 32]), "base-jacket"), [l, tp, r, b] = t.islands.collar.box; let light = 0, n = 0;
    for (let u = 0.02; u < 0.98; u += 0.01) for (let v = 0.1; v < 0.9; v += 0.05) { n++; if (at(l + (r - l) * u, tp + (b - tp) * v)[0] > 130) light++; }
    expect(a.seen.front).toBe(true); expect(light / n).toBeLessThan(0.02);
  });
});
