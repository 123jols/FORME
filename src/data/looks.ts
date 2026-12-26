import type { AppearanceId, FabricId, FitId, Occasion, Outfit, OutfitItem, PoseId } from "@/contracts";
import { runwayLook } from "./runway";

const AT = "2026-01-01T00:00:00.000Z";
const piece = (garmentId: string, colorId: string, fabric: FabricId, fit: FitId, controls: Record<string, number> = {}): OutfitItem =>
  ({ garmentId, colorId, fabric, fit, controls });
const look = (
  number: number, name: string, note: string, appearance: AppearanceId, pose: PoseId, tags: string[], occasions: Occasion[], items: OutfitItem[],
): Outfit => ({ id: `starter-${String(number).padStart(3, "0")}`, number, name, note, items, pose, appearance, tags, occasions, createdAt: AT, updatedAt: AT });

/**
 * The starter collection. Items run from the skin outwards. Anything the manifest does not support
 * (a colour, fit or control) falls back to that garment's default through normalizeItem in lib/outfit.ts.
 */
export const STARTER_LOOKS: Outfit[] = [
  look(1, "Brown Study", "Chocolate leather over a white tee. The volume sits in the denim.", "porcelain", "pocket", ["leather", "vintage", "wide leg"], ["daily", "dinner"], [
    piece("tee-heavyweight", "white", "jersey", "relaxed"), piece("wide-denim", "light-wash", "denim", "relaxed", { break: 0.8 }),
    piece("leather-jacket-brown", "chocolate", "leather", "oversized", { open: 0.8 }), piece("retro-sneakers", "white", "leather", "regular"),
    piece("watch-silver", "silver", "metal", "regular"),
  ]),
  look(2, "Tokyo Uniform", "A boxy black jacket, a plain white tee and loose denim.", "porcelain", "relaxed", ["japanese", "streetwear", "minimal"], ["daily", "university"], [
    piece("tee-heavyweight", "white", "jersey", "regular"), piece("loose-denim", "mid-wash", "denim", "relaxed", { break: 0.5 }),
    piece("denim-zip-jacket", "black", "denim", "relaxed", { open: 0.6 }), piece("court-sneakers", "white", "leather", "regular"),
    piece("watch-silver", "silver", "metal", "regular"),
  ]),
  look(3, "Midnight Archive", "Black on black. Leather, jersey and denim catch the light differently.", "porcelain", "pockets", ["leather", "monochrome", "black"], ["night", "dinner"], [
    piece("tee-heavyweight", "black", "jersey", "regular"), piece("charcoal-denim", "charcoal", "denim", "regular", { break: 0.4 }),
    piece("moto-jacket-black", "black", "leather", "regular", { open: 0.5 }), piece("chelsea-boots", "black", "leather", "regular"),
  ]),
  look(4, "Off-Duty", "A washed sweatshirt with pinstripe trousers and polished loafers.", "porcelain", "pocket", ["washed", "pinstripe", "streetwear"], ["daily", "university"], [
    piece("sweatshirt-washed", "washed-grey", "fleece", "oversized"), piece("pinstripe-trousers", "charcoal", "pinstripe", "oversized", { break: 0.7 }),
    piece("loafers", "black", "leather", "regular"), piece("belt-black", "black", "leather", "regular"),
    piece("glasses-black", "black", "acetate", "regular"), piece("earphones-wired", "white", "rubber", "regular"),
  ]),
  look(5, "Quiet Sunday", "A cream knit polo and beige pleats, finished with brown loafers.", "porcelain", "relaxed", ["quiet luxury", "neutral", "knit"], ["daily", "dinner", "work"], [
    piece("knit-polo", "cream", "knit", "regular", { tuck: 1 }), piece("pleated-trousers", "beige", "wool", "relaxed", { break: 0.3 }),
    piece("loafers", "brown", "leather", "regular"),
  ]),
  look(6, "Concrete", "An oversized grey tee over charcoal cargos and technical runners.", "porcelain", "turn", ["utility", "streetwear", "grey"], ["daily", "travel"], [
    piece("tee-oversized", "grey", "jersey", "oversized"), piece("cargo-pants", "charcoal", "twill", "relaxed", { break: 0.5 }),
    piece("tech-sneakers", "graphite", "nylon", "regular"),
  ]),
  look(7, "Cebu Afternoon", "Open-weave linen, relaxed shorts and light shoes for a humid day.", "porcelain", "walk", ["linen", "summer", "tropical"], ["daily", "beach", "travel"], [
    piece("linen-shirt", "white", "linen", "relaxed", { sleeveRoll: 0.8, open: 0.2 }), piece("relaxed-shorts", "stone", "cotton", "relaxed"),
    piece("court-sneakers", "white", "leather", "regular"),
  ]),
  look(8, "Gallery Opening", "A structured blazer over a neutral tee, wide trousers and black loafers.", "porcelain", "pocket", ["tailoring", "formal", "neutral"], ["work", "formal", "dinner"], [
    piece("tee-heavyweight", "bone", "jersey", "regular", { tuck: 1 }), piece("pleated-trousers", "charcoal", "wool", "relaxed", { break: 0.4 }),
    piece("blazer", "charcoal", "wool", "relaxed", { open: 0.6 }), piece("loafers", "black", "leather", "regular"),
  ]),
];
export const DEFAULT_LOOK = STARTER_LOOKS[0];
/** A look the user asked for, after a private photograph: seen from behind, shoes not visible, so there are none. */
export const GREEN_33: Outfit = {
  id: "green-33", number: 33, name: "Green 33", note: "A boxy football jersey over wide washed charcoal denim, with a crossbody bag. Choose your own shoes.", view: "back",
  items: [
    piece("wide-denim", "washed-charcoal", "denim", "oversized", { break: 0.8 }), piece("football-jersey", "forest", "jersey", "oversized"), piece("crossbody-black", "black", "nylon", "regular"),
  ],
  pose: "rear", appearance: "porcelain", tags: ["streetwear", "football", "wide leg"], occasions: ["daily"], createdAt: AT, updatedAt: AT,
};
/** Everything that ships with the app, listed or not. */
export const builtInLook = (id: string): Outfit | undefined => STARTER_LOOKS.find((l) => l.id === id) ?? (id === GREEN_33.id ? GREEN_33 : undefined) ?? runwayLook(id)?.outfit;
