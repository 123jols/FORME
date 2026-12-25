"use client";
import { useSyncExternalStore } from "react";
const QUERY = "(max-width: 767px)";
const subscribe = (f: () => void) => { const m = matchMedia(QUERY); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
/** False on the server, so only use it below a hydration gate or for details that may correct themselves. */
export const usePhone = () => useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches, () => false);
