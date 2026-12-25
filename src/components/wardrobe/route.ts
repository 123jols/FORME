"use client";
import type { WardrobeCategory } from "@/contracts";
import { enterOverlay, leaveOverlay } from "@/components/shell/overlay-url";
import { useWardrobe } from "@/state";

export function openWardrobe(c: WardrobeCategory, garmentId?: string) {
  const { open, openAt } = useWardrobe.getState();
  openAt(c, garmentId);
  enterOverlay(`/?wardrobe=${c}`, open);
}
export function closeWardrobe() { useWardrobe.getState().close(); leaveOverlay(); }
