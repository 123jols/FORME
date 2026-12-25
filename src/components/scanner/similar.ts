import { matchCatalogue, typeScore } from "@/ai/match/match";
import { nameHex } from "@/ai/color/names";
import type { ClosetItem, GarmentDef } from "@/contracts";

/** The 3D shape that may stand in for a garment, or undefined. Only one of a related kind: a tee never stands in for a coat. */
export function similarShape(v: Partial<Pick<ClosetItem, "slot" | "type" | "colors" | "fabric" | "fit">>, garments: GarmentDef[]): string | undefined {
  if (!v.slot || !v.type) return undefined;
  const hex = v.colors?.[0] ?? "#8f8f8d";
  const near = garments.filter((g) => typeScore(v.type ?? "", g.type) >= 0.5);
  return matchCatalogue({ id: "scan", slot: v.slot, type: v.type, color: nameHex(hex), hex, details: [], confidence: 1, ...(v.fabric ? { material: v.fabric } : {}), ...(v.fit ? { fit: v.fit } : {}) }, near).garmentId ?? undefined;
}
