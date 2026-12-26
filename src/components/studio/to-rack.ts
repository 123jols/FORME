import type { RackCategory, Slot } from "@/contracts";
import { useRackStore } from "@/state";

const FIRST: Record<Slot, RackCategory> = { top: "shirts", bottom: "pants", outerwear: "jackets", shoes: "shoes", accessory: "accessories" };
/** The rack stands ready at the place of a worn piece, or of a kind of clothes. The caller then goes to /wardrobe. */
export function aimRack(at: { garmentId: string } | { slot: Slot }): void {
  const rack = useRackStore.getState();
  if ("garmentId" in at) rack.showWorn(at.garmentId); else rack.setCategory(FIRST[at.slot]);
}
