import { PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { DEFAULT_CAMERA } from "../types";
import { applyShot, frameShot } from "./framing";

const insets = { top: 64, right: 300, bottom: 90, left: 0 };
it.each([[1440, 900, false], [1440, 900, true], [390, 844, false], [2560, 1200, false]])("stands clear of the interface at %i x %i, orthographic %s", (width, height, orthographic) => {
  const own = width > 500 ? insets : { ...insets, right: 0 };
  const s = frameShot({ width, height, insets: own, camera: { ...DEFAULT_CAMERA, orthographic }, tall: 1.74, wide: 0.86, zoom: 1, pan: 0 }), cam = new PerspectiveCamera();
  applyShot(cam, s, width, height);
  const px = (x: number, y: number) => { const v = new Vector3(x, y, 0).project(cam); return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height]; };
  const [mid, crown] = px(0, 1.74), [, floor] = px(0, 0);
  expect(crown).toBeGreaterThan(own.top); expect(floor).toBeLessThan(height - own.bottom);
  expect(Math.abs(mid - (width - own.right) / 2)).toBeLessThan(1.5);
  expect((floor - crown) / (height - own.top - own.bottom)).toBeGreaterThan(width > 500 ? 0.88 : 0.7);
});
