"use client";
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** `data-motion="reduced"` on <html> is the in-app setting; anything else follows the OS. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return document.documentElement.dataset.motion === "reduced" || window.matchMedia(QUERY).matches;
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  return () => { mq.removeEventListener("change", cb); mo.disconnect(); };
}

export const useReducedMotion = () => useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
