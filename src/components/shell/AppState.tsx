"use client";
import { useEffect } from "react";
import { itemColor } from "@/lib/outfit";
import { startAccount } from "@/lib/sync";
import { hydrateAll, useGarments, usePersistStatus, usePrefs, useStudio } from "@/state";
import { useAppearance } from "./use-appearance";
import { toast } from "./toast";

/** Loads saved data once and mirrors the look into <html>, where the tokens read it. */
export function AppState() {
  const items = useStudio((s) => s.outfit.items);
  const appearance = useAppearance();
  const motion = usePrefs((s) => s.motion);
  const { byId } = useGarments();
  const writeError = usePersistStatus((s) => s.writeError);
  const blocked = usePersistStatus((s) => Object.values(s.stores).find((x) => x === "unavailable" || x === "newer-version"));

  useEffect(() => { void hydrateAll().then(startAccount); }, []);
  useEffect(() => {
    const outer = items.findLast((i) => { const g = byId[i.garmentId]; return g && (g.slot === "outerwear" || g.slot === "top"); });
    const root = document.documentElement;
    root.dataset.appearance = appearance;
    if (outer) root.style.setProperty("--outfit-tint", itemColor(outer, byId[outer.garmentId]).hex);
    else root.style.removeProperty("--outfit-tint");
  }, [items, appearance, byId]);
  useEffect(() => { document.documentElement.dataset.motion = motion === "minimal" ? "reduced" : motion; }, [motion]);
  useEffect(() => { if (writeError) toast("Your last change could not be saved in this browser.", { tone: "error" }); }, [writeError]);
  useEffect(() => {
    if (blocked === "unavailable") toast("This browser blocks storage, so nothing will be kept after you close the page.", { tone: "error" });
    if (blocked === "newer-version") toast("Your saved data comes from a newer version of FORME. Reload to update; changes are not saved until then.", { tone: "error" });
  }, [blocked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target instanceof HTMLElement && e.target.closest("input:not([type=range]):not([type=color]), textarea, [contenteditable]"))) return;
      const k = e.key.toLowerCase();
      if (k === "z") { e.preventDefault(); if (e.shiftKey) useStudio.getState().redo(); else useStudio.getState().undo(); }
      if (k === "y") { e.preventDefault(); useStudio.getState().redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
