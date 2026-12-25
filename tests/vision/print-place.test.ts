/** A chest print stays where it is in the photo, whatever the armholes are like. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withNeck } from "@/ai/fit/points";
import { parseTemplate, type Marks, type Point } from "@/ai/fit/template";
import { mapTop } from "@/ai/fit/warp";

const template = parseTemplate(JSON.parse(readFileSync("public/assets/bases/base-shirt-short.photo.json", "utf8")))!;
/** A boxy shirt laid flat. pit: height of the armpits in the photo. */
function shirt(pit: number) {
  const m: Marks = {
    neckL: [0.4, 0.2], neckR: [0.6, 0.2], shoulderL: [0.24, 0.27], shoulderR: [0.76, 0.27], armpitL: [0.21, pit], armpitR: [0.79, pit], hemL: [0.21, 0.85], hemR: [0.79, 0.85], hemC: [0.5, 0.85],
    cuffTopL: [0.03, 0.45], cuffTopR: [0.97, 0.45], cuffUnderL: [0.18, pit + 0.02], cuffUnderR: [0.82, pit + 0.02],
  };
  const outline: Point[] = [m.neckL, m.neckR, m.shoulderR, m.cuffTopR, m.cuffUnderR, m.armpitR, m.hemR, m.hemC, m.hemL, m.armpitL, m.cuffUnderL, m.cuffTopL, m.shoulderL];
  const dense = outline.flatMap((a, i) => { const b = outline[(i + 1) % outline.length]; return Array.from({ length: 30 }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / 30, a[1] + ((b[1] - a[1]) * k) / 30]); });
  const panel = mapTop(template, "front", withNeck(m, template.islands.front, 1), dense, 1)!.find((p) => p.island === "front")!, b = template.islands.front.marks;
  /** Photo height read at a share of the way down the chest, and out from the button line to the armpit. */
  return (down: number, out = 0.45) => panel.map(b.neckC[0] + (b.armpitR[0] - b.neckC[0]) * out, b.neckL[1] + (b.hemC[1] - b.neckL[1]) * down)[1];
}
describe("a print on the chest", () => {
  it("keeps its height with shallow and with deep armholes", () => {
    for (const pit of [0.42, 0.5, 0.6]) for (const down of [0.3, 0.5, 0.7]) expect(shirt(pit)(down), `armpit ${pit}, ${down} down`).toBeCloseTo(0.2 + 0.65 * down, 1.5);
  });
  it("is not read a second time for the cloth under the collar", () => {
    // Under the leaf of the collar, where its point lies.
    const at = (down: number) => shirt(0.6)(down, 0.28);
    // Collars end about half a neck's width down, prints begin at 0.7. The neck here is 0.2 wide.
    expect(at(0)).toBeGreaterThan(0.2 + 0.2 * 0.54);
    expect(at(0)).toBeLessThan(0.2 + 0.2 * 0.68);
  });
});
