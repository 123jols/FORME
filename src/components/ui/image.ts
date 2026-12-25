"use client";
import { rgbToLab } from "@/ai/color/lab";
import { samplePixels, swatches } from "@/ai/color/kmeans";

const MAX_BYTES = 15 * 1024 * 1024, MAX_SIDE = 1600;
export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

/** Draws the photo again, which limits its size and leaves out camera metadata such as the location. */
export async function cleanImage(file: File): Promise<{ blob: Blob; colors: string[] }> {
  if (!IMAGE_TYPES.split(",").includes(file.type)) throw new Error("Use a JPEG, PNG or WebP picture.");
  if (file.size > MAX_BYTES) throw new Error("That picture is over 15 MB. Use a smaller one.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That file could not be read as a picture."); });
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bitmap.width * k)); c.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("This browser could not process the picture.");
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  const colors = dominant(ctx, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.88));
  if (!blob) throw new Error("This browser could not process the picture.");
  return { blob, colors };
}

/** Main colors, ignoring whatever matches the corners, which is usually the background. */
function dominant(ctx: CanvasRenderingContext2D, w: number, h: number): string[] {
  const { data } = ctx.getImageData(0, 0, w, h);
  const lab = (i: number) => rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map(lab);
  const middle = (i: number) => { const x = (i % w) / w, y = Math.floor(i / w) / h; return x > 0.15 && x < 0.85 && y > 0.1 && y < 0.9; };
  const background = (i: number) => { const p = lab(i); return corners.some((c) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < 14); };
  let points = samplePixels(data, (i) => middle(i) && !background(i));
  if (points.length < 200) points = samplePixels(data, middle);
  return swatches(points).filter((s) => s.share > 0.08).slice(0, 4).map((s) => s.hex);
}
