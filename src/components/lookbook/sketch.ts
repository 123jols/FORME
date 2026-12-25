import type { GarmentDef, Outfit, OutfitItem } from "@/contracts";
import { itemColor } from "@/lib/outfit";

export type SketchShape = "jacket" | "long" | "short" | /** A top whose sleeves are inside a jacket. */ "under" | "trousers" | "shorts" | "skirt" | "shoes";
export interface SketchPiece { id: string; shape: SketchShape; hex: string }

/** Colours of FORME's own looks whose clothes are not modelled yet, so the catalogue cannot say them. */
const PLANNED: Record<string, string> = {
  white: "#f1efe9", bone: "#e3dccd", cream: "#eae0cb", beige: "#cbb898", stone: "#c3b9a5", grey: "#96958f", "washed-grey": "#85847f", charcoal: "#3f4042",
  "washed-charcoal": "#55565a", graphite: "#4a4b4e", black: "#1d1d1f", brown: "#5a3b28", chocolate: "#3b2a22", forest: "#1f4a36", "mid-wash": "#6d8ba6", "light-wash": "#9db0bb",
};
/** null: too small to draw, such as a watch or a belt. */
function shapeOf(id: string, def: GarmentDef | undefined): SketchShape | null {
  const words = `${id} ${def?.type ?? ""}`.toLowerCase(), slot = def?.slot;
  if (slot === "accessory") return null;
  if (slot === "outerwear" || /jacket|blazer|coat|blouson/.test(words)) return "jacket";
  if (/skirt/.test(words)) return "skirt";
  if (/shorts/.test(words)) return "shorts";
  if (slot === "bottom" || /denim$|jeans|trousers|pants/.test(id)) return "trousers";
  if (slot === "shoes" || /sneakers|loafers|boots|slides|sandals/.test(id)) return "shoes";
  if (/sweatshirt|hoodie|long-?sleeve|sweater/.test(words)) return "long";
  return slot === "top" || /tee|polo|shirt|jersey/.test(id) ? "short" : null;
}
const ORDER: SketchShape[] = ["shoes", "trousers", "shorts", "skirt", "short", "long", "under", "jacket"];
/** The pieces of a look that can be drawn, from the back to the front. A piece without a known colour is left out. */
export function sketchOf(look: Pick<Outfit, "items">, byId: Readonly<Record<string, GarmentDef>>): SketchPiece[] {
  const drawn = look.items.flatMap((i: OutfitItem) => {
    const def = byId[i.garmentId], shape = shapeOf(i.garmentId, def), hex = def ? itemColor(i, def).hex : i.hex ?? PLANNED[i.colorId];
    return shape && hex ? [{ id: i.garmentId, shape, hex }] : [];
  });
  const covered = drawn.some((p) => p.shape === "jacket");
  return drawn.map((p): SketchPiece => (covered && (p.shape === "short" || p.shape === "long") ? { ...p, shape: "under" } : p)).sort((a, b) => ORDER.indexOf(a.shape) - ORDER.indexOf(b.shape));
}
