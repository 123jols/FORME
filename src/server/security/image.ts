import sharp from "sharp";
import { readBytes } from "./body";
import { badRequest, HttpError } from "./errors";

export const IMAGE_LIMITS = {
  /** Vercel functions accept request bodies up to 4.5 MB, so the app shrinks photos before sending them. */
  bytes: 4 * 1024 * 1024,
  /** Decoded size. A small file can claim to be huge; sharp refuses before allocating. */
  pixels: 40_000_000,
  side: 12_000,
  minSide: 16,
  /** Longest side of what is stored. */
  output: 2048,
  decodeSeconds: 10,
} as const;

type Format = "jpeg" | "png" | "webp" | "avif";
export interface SanitizeOptions { maxBytes?: number; /** longest side of the result */ maxSide?: number; /** Content-Type the sender claims */ declaredType?: string }
export interface CleanImage { bytes: Uint8Array; mime: "image/webp"; width: number; height: number }

const unusable = (message: string) => new HttpError(422, "bad_image", message);

/** The format by its first bytes. The name and the declared type of a file prove nothing. */
export function sniffImage(bytes: Uint8Array): Format | null {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (text(0, 3) === "\xff\xd8\xff") return "jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  if (text(4, 8) === "ftyp" && /^avi[fs]$/.test(text(8, 12))) return "avif";
  return null;
}

/**
 * Checks an uploaded picture and draws it again as a new WebP file, which drops EXIF, GPS, comments, colour profiles
 * and anything appended to the file. Only the result may be stored or sent on.
 */
export async function sanitizeImage(input: Uint8Array, options: SanitizeOptions = {}): Promise<CleanImage> {
  const { maxBytes = IMAGE_LIMITS.bytes, maxSide = IMAGE_LIMITS.output, declaredType } = options;
  if (input.byteLength > maxBytes) throw new HttpError(413, "too_large", `Images can be up to ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
  const format = sniffImage(input);
  if (!format) throw new HttpError(415, "unsupported_type", "Use a JPEG, PNG, WebP or AVIF image.");
  const declared = declaredType?.split(";")[0]?.trim().toLowerCase().replace(/^image\/jpg$/, "image/jpeg");
  if (declared && declared !== "application/octet-stream" && declared !== `image/${format}`) {
    throw new HttpError(415, "unsupported_type", "The file is not the type it says it is.");
  }
  try {
    const image = sharp(input, { limitInputPixels: IMAGE_LIMITS.pixels, failOn: "error", sequentialRead: true, pages: 1 });
    const { width = 0, height = 0 } = await image.metadata();
    if (Math.max(width, height) > IMAGE_LIMITS.side || width * height > IMAGE_LIMITS.pixels) throw unusable("That image has too many pixels.");
    if (Math.min(width, height) < IMAGE_LIMITS.minSide) throw unusable("That image is too small.");
    const { data, info } = await image
      .autoOrient()
      .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84, effort: 3 })
      .timeout({ seconds: IMAGE_LIMITS.decodeSeconds })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data, mime: "image/webp", width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw unusable(/pixel limit/i.test(String(error)) ? "That image has too many pixels." : "That image is damaged and cannot be read.");
  }
}

/** Reads one picture from a multipart form field or a raw image body, then cleans it. */
export async function readImage(request: Request, field = "file"): Promise<CleanImage> {
  const type = request.headers.get("content-type") ?? "";
  // A little room for the multipart wrapping.
  const bytes = await readBytes(request, IMAGE_LIMITS.bytes + 16 * 1024);
  if (!/^multipart\/form-data\b/i.test(type)) return sanitizeImage(bytes, { declaredType: type });
  const form = await new Response(bytes, { headers: { "Content-Type": type } }).formData().catch(() => null);
  const file = form?.get(field);
  if (!(file instanceof Blob)) throw badRequest("No image was sent.");
  return sanitizeImage(new Uint8Array(await file.arrayBuffer()), { declaredType: file.type });
}
