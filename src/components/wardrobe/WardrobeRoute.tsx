"use client";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { isWardrobeCategory, useGarments, useWardrobe } from "@/state";

/** Keeps the store in step with the address: refresh, Back and Forward, and links from other pages. */
export function WardrobeRoute() {
  const params = useSearchParams(), wanted = params.get("wardrobe"), favorites = params.get("rack") === "favorites";
  const { status } = useGarments();
  useEffect(() => {
    if (status !== "ready") return;
    const w = useWardrobe.getState();
    if (isWardrobeCategory(wanted)) {
      if (!w.open || w.category !== wanted) w.openAt(wanted);
      if (favorites && useWardrobe.getState().rack !== "favorites") w.setRack("favorites");
    } else if (w.open) w.close();
  }, [wanted, favorites, status]);
  return null;
}
