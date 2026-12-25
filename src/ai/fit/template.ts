/** The flat texture of a 3D garment: whole pattern panels ("islands") with named points. Written by the garment pipeline as <id>.photo.json. */
import { z } from "zod";

const point = z.tuple([z.number(), z.number()]), box = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const schema = z.object({
  size: z.number(), pxPerMetre: z.number(),
  /** Body width by shoulder top to hem, [left, top, right, bottom]. GarmentPrint's x, y and scale count in it. */
  panels: z.object({ front: box, back: box }).partial().optional(),
  islands: z.record(z.string(), z.object({ box, marks: z.record(z.string(), point), outline: z.array(point).min(3) })),
});
export type PhotoTemplate = z.infer<typeof schema>;
export type Island = PhotoTemplate["islands"][string];
export type Point = [number, number];
export type Marks = Record<string, Point>;
export const parseTemplate = (raw: unknown): PhotoTemplate | null => { const r = schema.safeParse(raw); return r.success ? r.data : null; };
/** null: this garment has no photo layout yet, so a photo cannot be put on it. */
export async function loadTemplate(garmentId: string): Promise<PhotoTemplate | null> {
  if (!/^[a-z0-9-]+$/.test(garmentId)) return null;
  const r = await fetch(`/assets/garments/${garmentId}.photo.json`).catch(() => null);
  return r?.ok ? parseTemplate(await r.json().catch(() => null)) : null;
}
