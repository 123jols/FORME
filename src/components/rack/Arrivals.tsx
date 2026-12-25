"use client";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { RackCategory } from "@/contracts";
import { useRackStore, useRotation } from "@/state";

/** Addresses of the earlier wardrobe. Links that people saved go on working. */
const OLD: Record<string, RackCategory> = { top: "shirts", outerwear: "jackets", hoodie: "hoodies", bottom: "pants", shoes: "shoes", accessory: "accessories" };

/** What an address asks for, once. Afterwards the address is plain again, so a reload does not ask twice. */
export function Arrivals({ onTest, onSave }: { onTest(): void; onSave(lookId: string): void }) {
  const text = useSearchParams().toString();
  useEffect(() => {
    if (!text) return;
    const q = new URLSearchParams(text), rack = useRackStore.getState(), looks = q.get("looks"), save = q.get("save"), old = OLD[q.get("wardrobe") ?? ""];
    if (looks) {
      useRotation.getState().openAt({ source: looks === "all" ? { kind: "all" } : { kind: "collection", id: looks }, lookId: q.get("at") ?? undefined });
      rack.setCategory("outfits");
    } else if (q.get("rack") === "favorites") rack.setCategory("favorites");
    else if (old) rack.setCategory(old);
    if (save) onSave(save); else if (q.get("test") === "1") onTest();
    window.history.replaceState(null, "", location.pathname);
  }, [text, onTest, onSave]);
  return null;
}
