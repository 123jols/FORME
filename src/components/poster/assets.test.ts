import { expect, it } from "vitest";
import { featherShadow, outline, toShape } from "./assets";
import { createPosterConfig, parsePosterConfig } from "./config";

it("finds the figure, ignores its soft shadow, and maps stage coordinates onto it", () => {
  const w = 100, h = 200, d = new Uint8ClampedArray(w * h * 4);
  const fill = (x0: number, x1: number, y0: number, y1: number, a: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d[(y * w + x) * 4 + 3] = a; };
  fill(10, 90, 190, 200, 60);
  fill(30, 70, 20, 100, 255);
  fill(40, 60, 100, 180, 255);
  const o = outline(d, w, h)!;
  expect(o.box).toEqual({ x: 0.3, y: 0.1, width: 0.4, height: 0.8 });
  expect(o.profile[0]).toEqual([0, 1]);
  expect(o.profile[199]).toEqual([0.25, 0.75]);
  const s = toShape(o, w / h, { mannequin: { x: 0, y: 0, visible: true }, tee: { x: 0.5, y: 0.5, visible: true } }, { tee: { x: 0.3, y: 0.1, width: 0.4, height: 0.4 } });
  expect(s.aspect).toBeCloseTo(0.25);
  expect(Object.keys(s.garments)).toEqual(["tee"]);
  expect(s.garments.tee.box).toEqual({ x: 0, y: 0, width: 1, height: 0.5 });
});
it("returns null for an empty picture", () => expect(outline(new Uint8ClampedArray(64), 4, 4)).toBeNull());
it("survives storage and refuses anything else", () => {
  const c = createPosterConfig({ id: "a", number: 1, name: "Brown Study", items: [], pose: "relaxed", appearance: "porcelain", tags: [], occasions: [], createdAt: "", updatedAt: "" }, []);
  expect(c.number).toBe("Look 001");
  expect(parsePosterConfig(JSON.parse(JSON.stringify(c)))).toEqual(c);
  expect(parsePosterConfig({ ...c, background: { color: "url(x)", transparent: false } })).toBeNull();
});
it("fades the shadow at the frame and never touches the figure", () => {
  const d = new Uint8ClampedArray(100 * 100 * 4).fill(100);
  d[(50 * 100 + 0) * 4 + 3] = 255;
  featherShadow(d, 100, 100);
  expect(d[(50 * 100 + 0) * 4 + 3]).toBe(255);
  expect(d[(40 * 100 + 0) * 4 + 3]).toBe(0);
  expect(d[(40 * 100 + 50) * 4 + 3]).toBe(100);
  expect(d[(99 * 100 + 50) * 4 + 3]).toBe(0);
});
