/** Reads and cleans picture files byte by byte. Pure. */
const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
/** By content, because Windows and some shops give HEIC files no type or a wrong one. */
export const isHeic = (b: Uint8Array): boolean => text(b, 4, 4) === "ftyp" && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(text(b, 8, 4));

/** A JPEG without its camera data, place and thumbnails. Only the way it has to be turned is kept. The picture's own bytes are copied as they are. */
export function bareJpeg(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const keep: Uint8Array[] = [];
  let i = 2, turn = 1;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const mark = b[i + 1], n = 2 + b[i + 2] * 256 + b[i + 3];
    if (mark === 0xe1 && text(b, i + 4, 4) === "Exif") turn = orientation(b.subarray(i + 10, i + n));
    // Of the notes, only the colour profile and Adobe's colour note belong to the picture. The rest describes the photo.
    const note = (mark >= 0xe1 && mark <= 0xef) || mark === 0xfe, colour = (mark === 0xe2 && text(b, i + 4, 3) === "ICC") || mark === 0xee;
    if (!note || colour) keep.push(b.subarray(i, i + n));
    i += n;
  }
  const tag = turn > 1 && turn < 9 ? [Uint8Array.from([0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0])] : [];
  const parts = [b.subarray(0, 2), ...tag, ...keep, b.subarray(i)], out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
/** The orientation entry, 1 to 8, from a TIFF header. */
function orientation(t: Uint8Array): number {
  if (t.length < 14) return 1;
  const v = new DataView(t.buffer, t.byteOffset, t.byteLength), little = text(t, 0, 2) === "II", dir = v.getUint32(4, little);
  if (dir + 2 > t.length) return 1;
  for (let k = 0, n = v.getUint16(dir, little); k < n && dir + 14 + k * 12 <= t.length; k++) if (v.getUint16(dir + 2 + k * 12, little) === 0x112) return v.getUint16(dir + 10 + k * 12, little);
  return 1;
}
