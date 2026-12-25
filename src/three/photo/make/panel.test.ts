import { expect, it } from "vitest";
import { drawnShirt } from "./fixture";
import { cutTop } from "./panel";
import { triangulate, type P2 } from "./triangulate";

it("covers a square without gaps or overlaps", () => {
  const pts: P2[] = [];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) pts.push([i + (j % 2) * 0.5 * (i > 0 && i < 11 ? 1 : 0), j * 0.9]);
  const t = triangulate(pts);
  let sum = 0;
  for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]], s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); expect(s).toBeGreaterThan(0); sum += s / 2; }
  expect(sum).toBeCloseTo(11 * 9.9, 1);
});
it("sews two layers at the sides and leaves neck, hem and cuffs open", () => {
  const { mask, points, scale } = drawnShirt(), f = cutTop(mask, points, scale, 0.02, false), n = f.side.length, edges = new Map<string, number>();
  for (let i = 0; i < f.index.length; i += 3) for (let k = 0; k < 3; k++) { const a = f.index[i + k], b = f.index[i + (k + 1) % 3], key = a < b ? `${a}|${b}` : `${b}|${a}`; edges.set(key, (edges.get(key) ?? 0) + 1); }
  expect(Math.max(...edges.values())).toBe(2);
  // Front and back edge of each opening, and nothing else is open.
  const open = [...edges].filter(([, c]) => c === 1).length, meant = f.edges.reduce((s, e) => s + e.line.length - 1, 0);
  expect(open).toBe(meant); expect(f.edges).toHaveLength(8);
  expect(f.index.length / 3).toBeLessThan(12_000); expect(n).toBeGreaterThan(2000);
  expect(f.marks.neckR[0] - f.marks.neckL[0]).toBeCloseTo(0.17, 2);
});
