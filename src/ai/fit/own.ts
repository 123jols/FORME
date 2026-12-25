/** The flat texture of a piece whose 3D shape is cut from its own picture: the picture in the left half, its mirrored back in the right half. Pure. */
import type { Rect } from "./artwork";
import { paintAtlas, type Atlas, type ClothKind, type Source } from "./atlas";
import type { Shape } from "./shape";
import { spline } from "./spline";
import type { Marks, PhotoTemplate, Point } from "./template";

const PAD = 28 / 2048;
type Photo = Pick<Source, "px" | "keep">;
/** Where the picture's frame lies, so that the garment itself fills each half. The frame's empty margins may reach beyond the texture. */
export function framesFor(aspect: number, outline: Point[]): { front: Rect; back: Rect } {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys), h = Math.min((1 - 2 * PAD) / (b - t), (0.5 - 2 * PAD) / ((r - l) * aspect)), w = h * aspect;
  const left = (from: number, a: number, z: number) => from + 0.25 - ((a + z) / 2) * w, top = 0.5 - ((t + b) / 2) * h, one = (x: number): Rect => [x, top, x + w, top + h];
  return { front: one(left(0, l, r)), back: one(left(0.5, 1 - r, 1 - l)) };
}
const flip = ([x, y]: Point): Point => [1 - x, y];
const NAMES = (m: Marks) => Object.keys(m);
export function paintOwn(front: Photo, aspect: number, shape: Shape, back: (Photo & { shape: Shape }) | null, kind: ClothKind, size: number): Atlas & { panels: { front: Rect; back: Rect } } {
  const panels = framesFor(aspect, shape.outline), put = ([x, y]: Point, [l, t, r, b]: Rect): Point => [l + x * (r - l), t + y * (b - t)], take = (u: number, v: number, [l, t, r, b]: Rect): Point => [(u - l) / (r - l), (v - t) / (b - t)];
  const island = (line: Point[], rect: Rect) => { const outline = line.map((p) => put(p, rect)), xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]); return { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Rect, marks: {}, outline }; };
  const t: PhotoTemplate = { size, pxPerMetre: 1, islands: { front: island(shape.outline, panels.front), back: island(shape.outline.map(flip), panels.back) } }, sources: Partial<Record<"front" | "back", Source>> = {
    front: { ...front, panels: [{ island: "front", map: (u, v) => take(u, v, panels.front), shows: () => 1 }] },
  };
  if (back) {
    // From behind, what was left is right: the same place of the garment has the other name.
    const swap = (n: string) => n.replace(/(L|R)(?=Outer|Inner|$)/, (s) => (s === "L" ? "R" : "L")), names = NAMES(shape.points).filter((n) => n !== "neckFront" && back.shape.points[swap(n)]);
    if (names.length > 4) { const f = spline(names.map((n) => flip(shape.points[n])), names.map((n) => back.shape.points[swap(n)]), 1e-4); sources.back = { px: back.px, keep: back.keep, panels: [{ island: "back", map: (u, v) => f(...take(u, v, panels.back)), shows: () => 1 }] }; }
  }
  const a = paintAtlas(t, sources, size, kind);
  return { ...a, seen: { ...a.seen, sleeves: true }, panels };
}
