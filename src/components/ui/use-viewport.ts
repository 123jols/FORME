"use client";
import { useSyncExternalStore } from "react";
const subscribe = (f: () => void) => { addEventListener("resize", f); return () => removeEventListener("resize", f); };
/** Width and height in CSS px. Zero on the server. */
export const useViewport = (): [number, number] => {
  const [w, h] = useSyncExternalStore(subscribe, () => `${innerWidth}x${innerHeight}`, () => "0x0").split("x").map(Number);
  return [w, h];
};
