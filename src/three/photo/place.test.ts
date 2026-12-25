import { expect, it } from "vitest";
import { inPrint, placePrint, type PhotoPanels } from "./place";

const panels: PhotoPanels = { front: [0.1, 0.2, 0.5, 0.8], back: [0.55, 0.2, 0.95, 0.8] };
const print = { side: "front" as const, x: 0.5, y: 0.25, scale: 0.5, rotate: 0, repeat: false };
it("puts the middle of the picture where the user put it", () => {
  const p = placePrint(print, panels, 2);
  expect([p.x, p.y, p.w, p.h]).toEqual([0.3, 0.35, 0.2, 0.1].map((n) => expect.closeTo(n, 9)));
  expect(inPrint(p, 0.3, 0.35)).toEqual([expect.closeTo(0.5, 9), expect.closeTo(0.5, 9)]);
  expect(inPrint(p, 0.2, 0.3)).toEqual([expect.closeTo(0, 9), expect.closeTo(0, 9)]);
});
it("turns clockwise as seen by the viewer", () => {
  // After a quarter turn to the right, the left edge of the picture is at the top.
  const p = placePrint({ ...print, rotate: 90 }, panels, 2), [x, y] = inPrint(p, 0.3, 0.35 - 0.1);
  expect(x).toBeCloseTo(0); expect(y).toBeCloseTo(0.5);
});
it("keeps a print on its own side, and lets a pattern run everywhere", () => {
  expect(placePrint({ ...print, side: "back" }, panels, 1).clip[0]).toBeGreaterThan(panels.front[2]);
  expect(placePrint({ ...print, repeat: true }, panels, 1).clip).toEqual([0, 0, 1, 1]);
});
