/** Helpers around canvas, for the page and for the worker. */
import type { Pixels } from "./measure";

/** Phones have little canvas memory and free it late, so call release() as soon as the pixels are read. */
function surface(width: number, height: number) {
  const canvas = typeof document === "undefined" ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error("No canvas");
  return { canvas, ctx, release: () => { canvas.width = 0; canvas.height = 0; } };
}
/** Lays transparent pixels on white, and returns their transparency if at least a fiftieth of the picture is clear. */
function onWhite(data: Uint8ClampedArray): Uint8ClampedArray | null {
  const alpha = new Uint8ClampedArray(data.length / 4);
  let clear = 0;
  for (let i = 0; i < alpha.length; i++) { const a = (alpha[i] = data[i * 4 + 3]); if (a < 8) clear++; if (a < 255) { for (let c = 0; c < 3; c++) data[i * 4 + c] = (data[i * 4 + c] * a) / 255 + 255 - a; data[i * 4 + 3] = 255; } }
  return clear > alpha.length * 0.02 ? alpha : null;
}
export class NotAPicture extends Error {}
/** A part of a photo, turned by quarter turns first, decoded from the file each time so that no large copy stays in memory. box counts in the turned picture. */
export async function readRegion(photo: Blob, turns: number, [x, y, w, h]: [number, number, number, number], maxSide: number): Promise<Pixels & { data: Uint8ClampedArray; full: { width: number; height: number }; /** the picture's own transparency, when it has a cut out subject */ cutout: Uint8ClampedArray | null }> {
  const bitmap = await createImageBitmap(photo).catch(() => { throw new NotAPicture("Not readable here"); });
  try {
    const odd = turns % 2 === 1, fw = odd ? bitmap.height : bitmap.width, fh = odd ? bitmap.width : bitmap.height, rw = Math.max(1, w * fw), rh = Math.max(1, h * fh), k = Math.min(1, maxSide / Math.max(rw, rh));
    const width = Math.max(1, Math.round(rw * k)), height = Math.max(1, Math.round(rh * k)), { ctx, release } = surface(width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.scale(width / rw, height / rh); ctx.translate(-x * fw, -y * fh);
    ctx.translate(fw / 2, fh / 2); ctx.rotate((turns * Math.PI) / 2); ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const { data } = ctx.getImageData(0, 0, width, height);
    release();
    return { data, width, height, full: { width: rw, height: rh }, cutout: onWhite(data) };
  } finally { bitmap.close(); }
}

export async function readPixels(photo: Blob, size: (w: number, h: number) => { width: number; height: number }): Promise<Pixels & { data: Uint8ClampedArray }> {
  const bitmap = await createImageBitmap(photo);
  const { width, height } = size(bitmap.width, bitmap.height);
  const { ctx, release } = surface(width, height);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, width, height);
  release();
  return { data, width, height };
}
export const fitWithin = (max: number) => (w: number, h: number) => { const k = Math.min(1, max / Math.max(w, h)); return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }; };

/** The photo without its background, or null when the background is not plain enough. */
export async function removeBackground(photo: Blob): Promise<Blob | null> {
  const { cutoutAlpha } = await import("./cutout");
  const px = await readPixels(photo, fitWithin(1200)), alpha = cutoutAlpha(px);
  if (!alpha) return null;
  const data = Uint8ClampedArray.from(px.data);
  alpha.forEach((a, i) => { data[i * 4 + 3] = a; });
  return blobOf({ ...px, data });
}
/** Lossy WebP with alpha; browsers that cannot write it fall back to PNG by themselves. */
export async function blobOf({ data, width, height }: Pixels, type = "image/webp", quality = 0.9): Promise<Blob> {
  const { canvas, ctx, release } = surface(width, height), image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  const blob = "toBlob" in canvas ? await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality)) : await canvas.convertToBlob({ type, quality });
  release();
  if (!blob) throw new Error("This browser could not process the picture.");
  return blob;
}
