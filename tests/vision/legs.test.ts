/** Trousers from a photo keep their cut: what the mannequin wears has the widths of the picture. */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { paintAtlas } from "@/ai/fit/atlas";
import { BASES, legBaseFor, shapeLegs } from "@/ai/fit/bases";
import { findLegs, LEGS_SURE, legSizes, mapLegs, type LegSizes } from "@/ai/fit/legs";
import { clothOnly } from "@/ai/fit/source";
import { parseTemplate, type Point } from "@/ai/fit/template";
import { silhouette } from "./silhouette";

type Cut = { alpha: Uint8ClampedArray; width: number; height: number };
const read = (c: Cut) => { const f = findLegs(c.alpha, c.width, c.height, null); if (!f) throw new Error("no legs found"); return { ...f, sizes: legSizes(f.marks, f.outline, c.width / c.height)! }; };
/** Photo to shape and back to a picture of that shape. */
async function wear(photo: Cut) { const seen = read(photo), base = legBaseFor({ slot: "bottom", type: "trousers" }, seen.sizes.length)!, weights = shapeLegs(base, seen.sizes, seen.closed); return { seen, base, weights, worn: read(await silhouette(base.id, weights)) }; }
const alike = (a: LegSizes, b: LegSizes, by: number) => { for (const k of ["length", "knee", "hem"] as const) expect(Math.abs(a[k] / b[k] - 1), `${k}: ${a[k].toFixed(3)} against ${b[k].toFixed(3)}`).toBeLessThan(by); };
/** Outer x, inner x and y in metres, right leg. */
function drawn(line: Point[]): Cut {
  const S = 700, k = 560, all = [...line, ...line.slice().reverse().map(([x, y]): Point => [-x, y])], alpha = new Uint8ClampedArray(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = (x + 0.5 - S / 2) / k, Y = (y + 0.5 - 50) / k; let on = false; all.forEach((a, i) => { const b = all[(i + 1) % all.length]; if (a[1] > Y !== b[1] > Y && X < a[0] + ((Y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) on = !on; }); if (on) alpha[y * S + x] = 255; }
  return { alpha, width: S, height: S };
}
const flat = (knee: number, hem: number): Cut => drawn([[0, 0], [0.205, 0], [0.24, 0.22], [0.16 + knee / 2, 0.52], [0.17 + hem / 2, 1], [0.17 - hem / 2, 1], [0.16 - knee / 2, 0.52], [0, 0.26]]);

/** The photographed pair, a wide straight cut. */
async function jeans(): Promise<Cut> {
  const { data, info } = await sharp("tests/fixtures/clothing/jeans-flat.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true }), alpha = new Uint8ClampedArray(info.width * info.height);
  // A plain backdrop: what is not like its corner is cloth.
  for (let i = 0; i < alpha.length; i++) alpha[i] = Math.abs(data[i * 4] - data[0]) + Math.abs(data[i * 4 + 1] - data[1]) + Math.abs(data[i * 4 + 2] - data[2]) > 40 ? 255 : 0;
  return { alpha, width: info.width, height: info.height };
}

describe("trousers in the cut of the photo", () => {
  it("wide jeans stay wide down to the hem", async () => {
    const { seen, base, weights, worn } = await wear(await jeans());
    expect(seen.agree).toBeGreaterThan(LEGS_SURE); expect(base.id).toBe("base-trousers"); expect(weights.len_short).toBeUndefined();
    alike(worn.sizes, seen.sizes, 0.08); alike(worn.sizes.L, seen.sizes.L, 0.1); alike(worn.sizes.R, seen.sizes.R, 0.1);
    // About as wide at the hem as at the knee, and both legs alike.
    expect(worn.sizes.hem / worn.sizes.knee).toBeGreaterThan(0.95); alike(worn.sizes.L, worn.sizes.R, 0.05);
  });
  it("the same jeans on the rail have the photo's proportions too", async () => {
    const seen = read(await jeans()), weights = shapeLegs(BASES["base-trousers"], seen.sizes), hung = read(await silhouette("base-trousers", { ...weights, hang: 1 }));
    // Height against the waistband, and each leg from thigh to hem.
    const tall = (f: ReturnType<typeof read>) => { const { waistL, waistR, hemOutL, hemOutR } = f.marks; return ((hemOutL[1] + hemOutR[1]) / 2 - (waistL[1] + waistR[1]) / 2) / ((waistR[0] - waistL[0]) * f.aspect); };
    expect(Math.abs(tall(hung) / tall(seen) - 1), `${tall(hung).toFixed(2)} against ${tall(seen).toFixed(2)}`).toBeLessThan(0.1);
    alike(hung.sizes, seen.sizes, 0.12); alike(hung.sizes.L, hung.sizes.R, 0.06); expect(hung.sizes.hem / hung.sizes.knee).toBeGreaterThan(0.93);
  });
  it("a slim pair comes out slim, a wide one wide", async () => {
    const slim = await wear(flat(0.185, 0.15)), straight = await wear(flat(0.255, 0.22)), wide = await wear(flat(0.3, 0.33));
    for (const w of [slim, straight, wide]) { expect(w.base.id).toBe("base-trousers"); alike(w.worn.sizes.L, w.worn.sizes.R, 0.06); expect(w.weights.len_short).toBeUndefined(); }
    expect(slim.weights.leg_slim).toBeGreaterThan(0.7); expect(slim.worn.sizes.hem / slim.worn.sizes.knee).toBeLessThan(0.92); expect(wide.weights.leg_wide).toBeGreaterThan(0.7);
    // From one pair to the next the leg changes on the mannequin as it does in the photos.
    for (const k of ["knee", "hem"] as const) expect(slim.worn.sizes[k] / wide.worn.sizes[k], k).toBeCloseTo(slim.seen.sizes[k] / wide.seen.sizes[k], 0.7);
    expect(straight.worn.sizes.hem).toBeGreaterThan(slim.worn.sizes.hem * 1.2); expect(straight.worn.sizes.hem).toBeLessThan(wide.worn.sizes.hem / 1.2);
  });
  it("a baggy pair gets the baggy cut, wide hips and all, and hangs with its legs apart", async () => {
    const baggy = drawn([[0, 0], [0.165, 0], [0.2, 0.15], [0.225, 0.3], [0.262, 0.6], [0.285, 0.92], [0.27, 1], [0.045, 1], [0.03, 0.6], [0, 0.31]]), seen = read(baggy), w = shapeLegs(BASES["base-trousers"], seen.sizes, seen.closed), hung = read(await silhouette("base-trousers", { ...w, hang: 1 }));
    expect(w.leg_baggy).toBeGreaterThan(0.3); expect(w.leg_slim).toBeUndefined(); expect(hung.closed).toBe(false); expect(hung.sizes.knee / seen.sizes.knee).toBeGreaterThan(0.85); expect(hung.sizes.knee / seen.sizes.knee).toBeLessThan(1.15);
  });
  it("shorts are shorts, and cropped legs are cropped", async () => {
    expect((await wear(await silhouette("base-shorts", {}))).base.id).toBe("base-shorts");
    const c = await wear(await silhouette("base-trousers", { len_short: 1 })); expect(c.base.id).toBe("base-trousers"); expect(c.weights.len_short).toBeGreaterThan(0.4);
  });
  it("the numbers in the table are those of the shapes", async () => {
    for (const id of ["base-trousers", "base-shorts"] as const) for (const [i, w] of [{ leg_slim: 1 }, {}, { leg_wide: 1 }].entries()) { const s = read(await silhouette(id, w as Record<string, number>)).sizes, t = BASES[id].legs.worn; expect(s.knee, `${id} ${i}`).toBeCloseTo(t.knee[i], 1.5); expect(s.hem, `${id} ${i}`).toBeCloseTo(t.hem[i], 1.5); }
  });
});

describe("trousers that cannot be read", () => {
  it("a pair cut off by the picture is not sure", () => { const c = flat(0.25, 0.22), H = 380, f = findLegs(c.alpha.slice(0, c.width * H), c.width, H, null); expect(f?.agree ?? 0).toBeLessThan(LEGS_SURE); });
  it("a heap is not sure", () => { const f = findLegs(drawn([[0, 0.3], [0.3, 0.34], [0.36, 0.55], [0.2, 0.8], [0.02, 0.9]]).alpha, 700, 700, null); expect(f?.agree ?? 0).toBeLessThan(LEGS_SURE); });
});

describe("the cloth on the legs", () => {
  it("keeps every part at its place, and washes the back like the front", () => {
    const t = parseTemplate(JSON.parse(readFileSync("public/assets/bases/base-trousers.photo.json", "utf8")))!, c = flat(0.25, 0.22), f = read(c), data = new Uint8ClampedArray(c.alpha.length * 4);
    // Left leg red, right leg blue, everything below the knee green on top of it.
    for (let i = 0; i < c.alpha.length; i++) { const x = i % c.width, y = Math.floor(i / c.width); data.set(c.alpha[i] ? [x < 350 ? 200 : 20, y > 50 + 0.7 * 560 ? 180 : 20, x < 350 ? 20 : 200, 255] : [255, 255, 255, 255], i * 4); }
    const panels = mapLegs(t, "front", f.marks, f.outline, 1)!, a = paintAtlas(t, { front: { ...clothOnly({ data, width: c.width, height: c.height }, c.alpha, null), panels } }, 512, "plain");
    const at = (n: string, k: number) => { const { crotch, hemIn, hemOut } = t.islands[n].marks, x = (hemIn[0] + hemOut[0]) / 2, y = crotch[1] + (hemOut[1] - crotch[1]) * k, i = (Math.floor(y * 512) * 512 + Math.floor(x * 512)) * 4; return [...a.data.slice(i, i + 3)]; };
    for (const [n, red] of [["frontL", true], ["frontR", false], ["backR", true], ["backL", false]] as const) {
      expect(at(n, 0.3)[red ? 0 : 2], n).toBeGreaterThan(150); expect(at(n, 0.3)[red ? 2 : 0], n).toBeLessThan(70);
      expect(at(n, 0.3)[1], n).toBeLessThan(60); expect(at(n, 0.85)[1], n).toBeGreaterThan(140);
    }
    // No backdrop anywhere on the cloth.
    for (const { outline, box } of Object.values(t.islands)) { void outline; const y = Math.floor((box[1] + box[3]) * 256); for (let x = Math.ceil(box[0] * 512); x < box[2] * 512; x++) { const i = (y * 512 + x) * 4; expect(Math.min(a.data[i], a.data[i + 1], a.data[i + 2])).toBeLessThan(150); } }
  });
});
