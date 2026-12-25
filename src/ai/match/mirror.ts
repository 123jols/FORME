/** THE FIT MIRROR: the colours of the inspiration next to the colours on the mannequin. */
import type { DetectedGarment, OutfitItem } from "@/contracts";
import { itemColor, type GarmentIndex } from "@/lib/outfit";
import { deltaE, hexToLab } from "../color/lab";
import { typeScore } from "./match";

export type Closeness = "same" | "close" | "different" | "missing";
export interface MirrorRow {
  detected: DetectedGarment; garmentId: string | null; name: string | null; photoHex: string; wornHex: string | null;
  closeness: Closeness; /** e.g. "The photo is darker and warmer." */ note: string; /** a nearer swatch of the same garment */ better?: { colorId: string; name: string; hex: string };
}
const closeness = (d: number): Closeness => (d < 6 ? "same" : d < 14 ? "close" : "different");

export function describeShift(photo: string, worn: string): string {
  const p = hexToLab(photo), w = hexToLab(worn), words: string[] = [];
  if (Math.abs(p[0] - w[0]) > 5) words.push(p[0] > w[0] ? "lighter" : "darker");
  const warm = p[1] * 0.4 + p[2] - (w[1] * 0.4 + w[2]);
  if (Math.abs(warm) > 5) words.push(warm > 0 ? "warmer" : "cooler");
  const chroma = Math.hypot(p[1], p[2]) - Math.hypot(w[1], w[2]);
  if (words.length < 2 && Math.abs(chroma) > 7) words.push(chroma > 0 ? "stronger in colour" : "more muted");
  return words.length ? `The photo is ${words.join(" and ")}.` : "Hard to tell apart.";
}

export function mirror(detected: DetectedGarment[], items: OutfitItem[], byId: GarmentIndex): MirrorRow[] {
  const free = new Set(items);
  return detected.map((d) => {
    const same = [...free].filter((i) => byId[i.garmentId]?.slot === d.slot)
      .map((i) => ({ i, g: byId[i.garmentId], t: typeScore(d.type, byId[i.garmentId].type) })).filter((x) => d.slot !== "accessory" || x.t > 0).sort((a, b) => b.t - a.t)[0];
    if (!same) return { detected: d, garmentId: null, name: null, photoHex: d.hex, wornHex: null, closeness: "missing", note: "Not on the mannequin." };
    free.delete(same.i);
    const worn = itemColor(same.i, same.g).hex, now = deltaE(hexToLab(d.hex), hexToLab(worn));
    const swatch = same.g.colors.map((c) => ({ c, d: deltaE(hexToLab(d.hex), hexToLab(c.hex)) })).sort((a, b) => a.d - b.d)[0];
    return {
      detected: d, garmentId: same.g.id, name: same.g.name, photoHex: d.hex, wornHex: worn, closeness: closeness(now), note: describeShift(d.hex, worn),
      ...(swatch && swatch.d < now - 3 ? { better: { colorId: swatch.c.id, name: swatch.c.name, hex: swatch.c.hex } } : {}),
    };
  });
}
