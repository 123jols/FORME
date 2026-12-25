import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { bareJpeg, isHeic } from "./metadata";

describe("picture files", () => {
  it("knows HEIC by its content", () => { const b = (s: string) => Uint8Array.from(`\0\0\0\x18${s}`, (c) => c.charCodeAt(0)); expect(isHeic(b("ftypheic"))).toBe(true); expect(isHeic(b("ftypisom"))).toBe(false); });
  it("removes camera and place, keeps the turn and every pixel", async () => {
    const source = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#a43" } }).jpeg().withExif({ IFD0: { Make: "Testcam" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "14/1 35/1 0/1" } }).withMetadata({ orientation: 6 }).toBuffer(), bare = Buffer.from(bareJpeg(new Uint8Array(source)));
    expect((await sharp(source).metadata()).orientation).toBe(6);
    expect(source.includes("Testcam")).toBe(true); expect(bare.includes("Testcam")).toBe(false);
    expect((await sharp(bare).metadata()).orientation).toBe(6);
    expect((await sharp(bare).raw().toBuffer()).equals(await sharp(source).raw().toBuffer())).toBe(true);
  });
});
