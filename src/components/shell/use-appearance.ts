"use client";
import type { AppearanceId } from "@/contracts";
import { useStudio } from "@/state";

/** The look decides. Text colors and the stage use the same answer. */
export function useAppearance(): AppearanceId {
  return useStudio((s) => s.outfit.appearance);
}
