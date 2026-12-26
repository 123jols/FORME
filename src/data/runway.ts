/**
 * The nine looks of the opening runway (docs/ONBOARDING_PLAN.md). Sample clothes: never recorded as owned. `model` is the mannequin that shows the look,
 * never a hint about the person. An id that the manifest does not have yet is a piece still to be made: see runwayPieces.
 */
import type { BodyModel, FabricId, FitId, GarmentDef, Outfit, OutfitItem, PoseId, StyleTagId } from "@/contracts";

export interface RunwayLook {
  id: string; number: number; name: string; model: BodyModel; outfit: Outfit; /** The style hint kept behind "Get Started". */ styles: StyleTagId[];
  /** Name of the background tint. Its colour belongs to docs/RUNWAY_DESIGN.md. */ tint: string;
}
const AT = "2026-01-01T00:00:00.000Z";
const piece = (garmentId: string, colorId: string, fabric: FabricId, fit: FitId = "regular", controls: Record<string, number> = {}): OutfitItem => ({ garmentId, colorId, fabric, fit, controls });
const look = (number: number, name: string, note: string, model: BodyModel, tint: string, styles: StyleTagId[], pose: PoseId, items: OutfitItem[]): RunwayLook => {
  const id = `runway-${String(number).padStart(2, "0")}`;
  return { id, number, name, model, tint, styles, outfit: { id, number, name, note, items, pose, appearance: "porcelain", tags: [], occasions: ["daily"], createdAt: AT, updatedAt: AT } };
};
const watch = piece("watch-silver", "silver", "metal"), chain = piece("chain", "silver", "metal");
export const RUNWAY: RunwayLook[] = [
  look(1, "Brown Study", "Chocolate leather over a white tee and light denim.", "male", "Warm porcelain", ["vintage", "streetwear"], "pocket", [
    piece("tee-heavyweight", "white", "jersey", "relaxed"), piece("wide-denim", "light-wash", "denim", "relaxed", { break: 0.8 }), piece("leather-jacket-brown", "chocolate", "leather", "oversized", { open: 0.8 }), piece("retro-sneakers", "white", "leather"), watch]),
  look(2, "Sunday Coffee", "A fitted white tee, light denim and a brown shoulder bag.", "female", "Ivory", ["clean-girl", "korean-casual"], "relaxed", [
    piece("tee-fitted", "white", "jersey", "fitted"), piece("wide-denim", "light-wash", "denim", "regular", { break: 0.4 }), piece("court-sneakers", "white", "leather"), piece("shoulder-bag", "brown", "leather"), chain]),
  look(3, "Green 33", "A green jersey over washed charcoal denim.", "male", "Pale sage-grey", ["streetwear", "sporty"], "relaxed", [
    piece("football-jersey", "forest", "mesh", "oversized"), piece("wide-denim", "washed-charcoal", "denim", "relaxed", { break: 0.6 }), piece("retro-sneakers", "white", "leather")]),
  look(4, "Tokyo Uniform", "A washed grey sweatshirt, pinstripes and black loafers.", "neutral", "Silver-grey", ["japanese-streetwear", "japanese-minimalism", "oversized"], "pocket", [
    piece("sweatshirt-washed", "washed-grey", "fleece", "oversized"), piece("pinstripe-trousers", "black", "pinstripe", "relaxed", { break: 0.6 }), piece("loafers", "black", "leather"), piece("glasses-black", "black", "acetate"), chain]),
  look(5, "Quiet Luxury", "A cream blazer, a sand shirt and wide tailored trousers.", "female", "Muted champagne", ["quiet-luxury", "old-money", "formal"], "relaxed", [
    piece("shirt-blue", "sand", "cotton", "regular", { tuck: 1 }), piece("trousers-taupe", "taupe", "wool", "relaxed", { break: 0.4 }), piece("blazer", "cream", "wool", "relaxed", { open: 0.6 }), piece("loafers", "brown", "leather"), piece("handbag", "brown", "leather")]),
  look(6, "Midnight Archive", "Black leather, charcoal denim and black boots.", "male", "Soft graphite-grey", ["vintage", "streetwear"], "pockets", [
    piece("crewneck", "black", "knit"), piece("wide-denim", "washed-charcoal", "denim", "regular", { break: 0.4 }), piece("leather-jacket-brown", "black", "leather", "regular", { open: 0.5 }), piece("chelsea-boots", "black", "leather")]),
  look(7, "Soft Minimal", "A cream cardigan, a white top and ballet flats.", "female", "Warm cream", ["soft-feminine", "minimalist", "korean-casual"], "relaxed", [
    piece("tee-fitted", "white", "jersey", "fitted", { tuck: 1 }), piece("trousers-taupe", "sand", "twill", "relaxed", { break: 0.3 }), piece("cardigan", "cream", "knit", "relaxed", { open: 0.7 }), piece("ballet-flats", "black", "leather"), piece("shoulder-bag", "cream", "leather")]),
  look(8, "Cobalt", "A textured blue knit with cream trousers.", "male", "Powder blue-grey", ["korean-casual", "smart-casual"], "pocket", [
    piece("knit-textured", "muted-blue", "knit", "relaxed"), piece("trousers-taupe", "cream", "twill", "relaxed", { break: 0.4 }), piece("retro-sneakers", "white", "leather"), watch]),
  look(9, "Cebu Summer", "Light linen, relaxed shorts and slides.", "female", "Coastal sand", ["tropical", "minimalist"], "walk", [
    piece("linen-shirt", "white", "linen", "relaxed", { open: 0.2 }), piece("relaxed-shorts", "stone", "linen", "relaxed"), piece("slides", "bone", "rubber"), piece("bracelet", "silver", "metal")]),
];
export const runwayLook = (id: string | undefined): RunwayLook | undefined => RUNWAY.find((l) => l.id === id);

/** Which pieces of a look can be worn now. A colour or fabric that a finished garment lacks is listed too: until it exists, that garment's own default is worn. */
export function runwayPieces(l: RunwayLook, byId: Record<string, GarmentDef>): { ready: OutfitItem[]; missing: string[]; missingColors: { garmentId: string; colorId: string }[] } {
  const wearable = (i: OutfitItem) => !!byId[i.garmentId]?.glb, ready = l.outfit.items.filter(wearable);
  return {
    ready, missing: l.outfit.items.filter((i) => !wearable(i)).map((i) => i.garmentId),
    missingColors: ready.filter((i) => !byId[i.garmentId].colors.some((c) => c.id === i.colorId)).map(({ garmentId, colorId }) => ({ garmentId, colorId })),
  };
}
