/** Colours of a garment, measured from the pixels that most likely belong to it. */
import type { DetectedGarment } from "@/contracts";
import { clothColors, samplePixels, type Swatch } from "../color/kmeans";
import { rgbToLab, type Lab } from "../color/lab";
import type { Box4, Region } from "./detect";

export interface Pixels { data: ArrayLike<number>; width: number; height: number }

const dist = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const contains = ([x, y, w, h]: Box4, px: number, py: number, shrink = 0) =>
  px >= x + w * shrink && px <= x + w * (1 - shrink) && py >= y + h * shrink && py <= y + h * (1 - shrink);

/**
 * 1 where a pixel is background: connected to the picture's edge and never far from its neighbour or the edge colour.
 * Reliable on plain walls and studio shots. On a busy street little is marked, and the box alone has to do.
 */
export function backgroundMask({ data, width: w, height: h }: Pixels, step = 5, drift = 16): Uint8Array {
  const n = w * h, mask = new Uint8Array(n), lab = new Array<Lab>(n);
  for (let i = 0; i < n; i++) lab[i] = rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const queue = new Int32Array(n), seed = new Int32Array(n);
  let head = 0, tail = 0;
  const push = (i: number, from: number) => { if (!mask[i]) { mask[i] = 1; seed[i] = from; queue[tail++] = i; } };
  // The lower edge often cuts through legs, so it does not count as background.
  for (let x = 0; x < w; x++) push(x, x);
  for (let y = 0; y < h * 0.9; y++) { push(y * w, y * w); push(y * w + w - 1, y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % w, s = seed[i];
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || mask[j]) continue;
      if (dist(lab[i], lab[j]) < step && dist(lab[s], lab[j]) < drift) push(j, s);
    }
  }
  return mask;
}

/** Colours of one region. Pieces that lie on top, such as an open jacket over a tee, are left out. */
export function regionColors(px: Pixels, r: Region, all: Region[], background: Uint8Array): Swatch[] {
  const { width: w, height: h } = px;
  const above = all.filter((o) => o !== r && o.person === r.person && o.layer > r.layer && o.slot !== "accessory");
  const under = all.filter((o) => o !== r && o.person === r.person && o.layer < r.layer && o.slot !== "accessory" && o.slot !== "shoes");
  const body = r.slot !== "accessory";
  const own = (i: number, useBackground: boolean) => {
    const x = ((i % w) + 0.5) / w, y = (Math.floor(i / w) + 0.5) / h;
    // White cloth on a white wall gets flooded too. The middle of a top or a shoe is cloth whatever the flood says.
    const certain = (r.slot === "top" || r.slot === "shoes") && r.boxes.some((b) => contains(b, x, y, 0.3));
    if (useBackground && background[i] && !certain) return false;
    if (!r.boxes.some((b) => contains(b, x, y, body ? 0.08 : 0.15))) return false;
    if (under.some((o) => contains(o.box, x, y))) return false;
    // A jacket's box spans the tee inside it, so for the inner piece only the middle of its own box is certain.
    return !above.length || contains(r.box, x, y, 0.3);
  };
  let points = samplePixels(px.data, (i) => own(i, true));
  if (points.length < 60) points = samplePixels(px.data, (i) => own(i, false));
  if (points.length < 20) points = samplePixels(px.data, (i) => { const x = ((i % w) + 0.5) / w, y = (Math.floor(i / w) + 0.5) / h; return r.boxes.some((b) => contains(b, x, y, 0.25)); });
  return clothColors(points);
}

/** Fabric, fit and pattern stay unset: this model does not see them, so the person chooses. */
export function toGarments(rs: Region[], px: Pixels): DetectedGarment[] {
  const background = backgroundMask(px);
  return rs.flatMap((r) => {
    const [main, second] = regionColors(px, r, rs, background);
    if (!main) return [];
    return [{
      id: r.id, slot: r.slot, type: r.type, color: main.name, hex: main.hex, ...(second && second.share > 0.2 ? { secondaryHex: second.hex } : {}),
      layer: r.layer, details: [], confidence: r.score, box: r.box, person: r.person,
    }];
  });
}
