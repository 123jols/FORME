"use client";
import { useMemo } from "react";
import type { OutfitItem } from "@/contracts";
import { stageItems } from "@/lib/wardrobe";
import { useGarmentStore } from "./garments";
import { useStudio } from "./studio";
import { useWardrobe } from "./wardrobe";

/** What the mannequin shows right now: the outfit, plus the older wardrobe's preview, comparison and peek. For the stage. */
export function useStageItems(): OutfitItem[] {
  const outfit = useStudio((s) => s.outfit.items), byId = useGarmentStore((s) => s.byId);
  const preview = useWardrobe((s) => s.preview), comparing = useWardrobe((s) => s.comparing), peek = useWardrobe((s) => s.peek), layering = useWardrobe((s) => s.layering);
  return useMemo(() => stageItems(outfit, { preview, comparing, peek, layering }, byId), [outfit, preview, comparing, peek, layering, byId]);
}
