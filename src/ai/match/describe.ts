/** "Brown leather jacket, white tee, wide light-wash jeans" as garments. The words are the person's own, so nothing is guessed. */
import type { DetectedGarment } from "@/contracts";
import { hexForName } from "../color/names";
import { findColors, findFabric, findFit, findGarments } from "../vocab";

const LAYER = { outerwear: 3, top: 1, bottom: 1, shoes: 1, accessory: 0 } as const;
const PATTERN = /\b(striped?|pinstriped?|checked|plaid|flannel|floral|graphic|camo(?:uflage)?|polka[- ]dots?|washed)\b/;
/** Used when no colour was named; the form marks it for checking. */
export const UNNAMED = { color: "", hex: "#8f8f8d" };

export function describe(text: string): DetectedGarment[] {
  const terms = findGarments(text), lower = text.toLowerCase();
  return terms.map((t, i) => {
    // Words before a garment belong to it, back to the previous one or the last comma, "and", "with" or "over".
    const from = i ? terms[i - 1].index + terms[i - 1].text.length : 0, to = i + 1 < terms.length ? terms[i + 1].index : lower.length;
    const before = lower.slice(from, t.index).split(/[,;.]|\b(?:and|with|over|under|plus)\b/).at(-1) ?? "";
    const after = /^\s*(?:in|,? colou?red)\s+([^,;.]*)/.exec(lower.slice(t.index + t.text.length, to))?.[1] ?? "";
    const own = `${before} ${t.text} ${after}`, colors = findColors(`${before} ${after}`), hex = colors[0] && hexForName(colors[0].name);
    const fabric = findFabric(own), fit = findFit(own), pattern = PATTERN.exec(own)?.[1];
    return {
      id: `t${i + 1}`, slot: t.slot, type: t.label, ...(hex ? { color: colors[0].name, hex } : UNNAMED), layer: LAYER[t.slot], details: [], confidence: 1,
      ...(colors[1] ? { secondaryHex: hexForName(colors[1].name) } : {}), ...(fabric ? { material: fabric } : {}), ...(fit ? { fit } : {}), ...(pattern ? { pattern } : {}),
    };
  });
}
