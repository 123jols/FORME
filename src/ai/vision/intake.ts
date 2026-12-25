"use client";
/** Takes a chosen file in: checks that this browser can open it, and removes where and with what it was taken. The picture itself stays exactly as it was. */
import { ProviderError } from "../providers/types";
import { bareJpeg, isHeic } from "./metadata";

const MAX_BYTES = 40 * 1024 * 1024;
export const HEIC_HELP = "This browser cannot open HEIC photos. On your iPhone, choose Settings, Camera, Formats, Most Compatible for new photos, or share this one as JPEG. Then add it again.";
/** For browsers without a decoder of their own. None is connected. One that sends the photo away needs consent first, so it is not used here. */
export interface PictureConverter { id: string; /** names who receives the photo; null when it stays on the device */ sendsTo: string | null; toJpeg(file: Blob): Promise<Blob> }
let converter: PictureConverter | null = null;
export const connectConverter = (c: PictureConverter | null) => { converter = c; };

async function opens(file: Blob): Promise<boolean> {
  try { (await createImageBitmap(file)).close(); return true; } catch { return false; }
}
/** Some browsers show a format in a page that they do not decode for scripts. */
async function throughPage(file: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(file), img = new Image(), canvas = document.createElement("canvas");
  try {
    img.src = url; await img.decode();
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    canvas.getContext("2d")?.drawImage(img, 0, 0);
    return await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.95));
  } catch { return null; } finally { URL.revokeObjectURL(url); canvas.width = 0; canvas.height = 0; }
}
export async function takePhoto(file: File): Promise<File> {
  if (file.size > MAX_BYTES) throw new ProviderError("That picture is over 40 MB. Use a smaller one.");
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer()), named = (b: Blob) => new File([b], file.name, { type: "image/jpeg", lastModified: file.lastModified });
  if (isHeic(head)) {
    // Written anew, because a HEIC file can carry the location where only a decoder finds it.
    const jpeg = (await throughPage(file)) ?? (converter && !converter.sendsTo ? await converter.toJpeg(file).catch(() => null) : null);
    if (!jpeg) throw new ProviderError(HEIC_HELP);
    return named(jpeg);
  }
  if (!(await opens(file))) throw new ProviderError("That file could not be opened as a picture.");
  return head[0] === 0xff && head[1] === 0xd8 ? named(new Blob([bareJpeg(new Uint8Array(await file.arrayBuffer()))])) : file;
}
