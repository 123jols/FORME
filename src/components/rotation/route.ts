"use client";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { enterOverlay, leaveOverlay } from "@/components/shell/overlay-url";
import { useRotation } from "@/state";

/** /wardrobe?looks=all, or a collection id. `at` is the look to start with. */
export const rotationUrl = (collection = "all", at?: string) => `/wardrobe?looks=${encodeURIComponent(collection)}${at ? `&at=${encodeURIComponent(at)}` : ""}`;
export function openRotation() { useRotation.getState().openAt(); enterOverlay(rotationUrl(), false); }
export function closeRotation() { useRotation.getState().close(); leaveOverlay(); }

export function RotationRoute() {
  const params = useSearchParams(), wanted = params.get("looks"), at = params.get("at") ?? undefined;
  useEffect(() => {
    const r = useRotation.getState();
    if (!wanted) { if (r.open) r.close(); return; }
    const same = r.open && (r.source.kind === "collection" ? r.source.id : "all") === wanted;
    if (!same) r.openAt({ source: wanted === "all" ? { kind: "all" } : { kind: "collection", id: wanted }, lookId: at });
  }, [wanted, at]);
  return null;
}
