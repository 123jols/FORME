// App icon sources. node src/components/brand/app-icons.mts <out dir>
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { markBox, markPath } from "./wordmark-paths.ts";

/** `cover` is the share of the tile height the mark takes; maskable icons keep it inside the 80% safe circle. */
function tile(cover: number, ground = "#0e0e0f", ink = "#f7f6f2") {
  const s = (512 * cover) / markBox.height;
  const x = (512 - markBox.width * s) / 2, y = (512 - markBox.height * s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" fill="${ground}"/><path fill="${ink}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(4)})" d="${markPath}"/></svg>`;
}
const out = process.argv[2];
if (!out) throw new Error("usage: app-icons.mts <out dir>");
await mkdir(out, { recursive: true });
await writeFile(join(out, "icon.svg"), tile(0.56));
const jobs: [string, number, number][] = [["icon-192.png", 192, 0.56], ["icon-512.png", 512, 0.56], ["maskable-512.png", 512, 0.42], ["apple-touch-icon.png", 180, 0.5]];
for (const [name, size, cover] of jobs) await sharp(Buffer.from(tile(cover))).resize(size).png().toFile(join(out, name));
