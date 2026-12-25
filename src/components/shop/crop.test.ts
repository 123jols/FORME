import { describe, expect, it } from "vitest";
import { moveCrop, resizeCrop, type CropRect } from "./crop";

const box: CropRect = [0.2, 0.2, 0.4, 0.4];
const near = (a: CropRect, b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
describe("crop", () => {
  it("moves without changing size and stops at the edge", () => {
    near(moveCrop(box, 0.1, -0.1), [0.3, 0.1, 0.4, 0.4]);
    near(moveCrop(box, 5, 5), [0.6, 0.6, 0.4, 0.4]);
  });
  it("keeps the opposite corner while resizing", () => {
    near(resizeCrop(box, "nw", 0.1, 0.1), [0.3, 0.3, 0.3, 0.3]);
    near(resizeCrop(box, "se", 0.9, 0.9), [0.2, 0.2, 0.8, 0.8]);
    near(resizeCrop(box, "ne", 0.1, -0.1), [0.2, 0.1, 0.5, 0.5]);
  });
  it("never turns inside out", () => {
    const [x, y, w, h] = resizeCrop(box, "nw", 3, 3);
    expect(w).toBeGreaterThan(0); expect(h).toBeGreaterThan(0);
    expect(x + w).toBeCloseTo(0.6, 6); expect(y + h).toBeCloseTo(0.6, 6);
  });
});
