import type { GarmentPrint } from "@/contracts";

/** u0, v0, u1, v1 in the photo atlas, v down. */
export type Rect = readonly [number, number, number, number];
/** The whole front and back of the body in the atlas: body width by shoulder top to hem, sleeves left out. */
export interface PhotoPanels { front: Rect; back: Rect }

/** Where a print lies in the atlas: its middle, its size, and the turn as cosine and sine. */
export interface PrintPlace { x: number; y: number; w: number; h: number; cos: number; sin: number; /** Nothing is printed outside this. */ clip: Rect }

/** A print may reach a little past the seam, never as far as the next island. */
const PAST = 0.012;
/** aspect: width / height of the picture. The atlas keeps true proportions, so the picture does too. */
export function placePrint(p: Omit<GarmentPrint, "image">, panels: PhotoPanels, aspect: number): PrintPlace {
  const [u0, v0, u1, v1] = panels[p.side], w = (u1 - u0) * p.scale, a = (p.rotate * Math.PI) / 180;
  return {
    x: u0 + (u1 - u0) * p.x, y: v0 + (v1 - v0) * p.y, w, h: w / aspect, cos: Math.cos(a), sin: Math.sin(a),
    // A pattern runs over the whole piece, sleeves too.
    clip: p.repeat ? [0, 0, 1, 1] : [u0 - PAST, v0 - PAST, u1 + PAST, v1 + PAST],
  };
}
/** A point of the atlas in the picture, 0..1 each way inside it. The same sum as in the shader. */
export function inPrint(q: PrintPlace, u: number, v: number): [number, number] {
  const dx = u - q.x, dy = v - q.y;
  return [(dx * q.cos + dy * q.sin) / q.w + 0.5, (-dx * q.sin + dy * q.cos) / q.h + 0.5];
}
