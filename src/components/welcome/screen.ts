"use client";
import { useMemo, useSyncExternalStore } from "react";
import type { StageCamera, StageInsets } from "@/three/types";

export interface Screen { width: number; height: number; safeTop: number; safeBottom: number; kind: "phone" | "tablet" | "desktop"; gutter: number }
/** Where a figure stands on the screen, CSS px. crown is the crown of a body 1.80 m tall; shorter ones stand lower with their feet on the line. */
export interface Stand { crown: number; feet: number; x: number }

const kindOf = (w: number, h: number): Screen["kind"] => (w < 700 ? "phone" : w >= 1024 && w > h ? "desktop" : "tablet");
const subscribe = (f: () => void) => { addEventListener("resize", f); return () => removeEventListener("resize", f); };
const safe = (name: string) => { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return Number.isFinite(v) ? v : 0; };
/** A phone keyboard must not shrink the studio: only the width decides whether this is another screen. */
let last = { width: 0, height: 0 };
const size = () => {
  const typing = document.activeElement instanceof HTMLInputElement && innerWidth === last.width && innerHeight < last.height;
  if (!typing && (innerWidth !== last.width || innerHeight !== last.height)) last = { width: innerWidth, height: innerHeight };
  return `${last.width}x${last.height}`;
};
export function useScreen(): Screen {
  const s = useSyncExternalStore(subscribe, size, () => "390x844");
  return useMemo(() => {
    const [width, height] = s.split("x").map(Number), kind = kindOf(width, height);
    const known = typeof document !== "undefined";
    return { width, height, kind, safeTop: known ? safe("--safe-top") : 0, safeBottom: known ? safe("--safe-bottom") : 0, gutter: kind === "phone" ? 16 : kind === "tablet" ? 24 : Math.max(24, Math.min(64, width * 0.034)) };
  }, [s]);
}

/** What is free above the keyboard, or null while it is closed. */
const watchKeyboard = (f: () => void) => { const v = window.visualViewport; v?.addEventListener("resize", f); v?.addEventListener("scroll", f); return () => { v?.removeEventListener("resize", f); v?.removeEventListener("scroll", f); }; };
const keyboard = () => { const v = window.visualViewport; return v && v.scale < 1.05 && v.height < last.height - 120 ? `${Math.round(v.height)},${Math.max(0, Math.round(innerHeight - v.height - v.offsetTop))}` : ""; };
export function useKeyboard(): { free: number; below: number } | null {
  const s = useSyncExternalStore(watchKeyboard, keyboard, () => "");
  return useMemo(() => { if (!s) return null; const [free, below] = s.split(",").map(Number); return { free, below }; }, [s]);
}

/** The stage frames a figure into the room its insets leave: 5.5% below the feet and 4.5% above the crown (three/stage/framing.ts). */
export function standOn(s: Screen, at: Stand, cm: number, focal?: number): { insets: StageInsets; camera: StageCamera } {
  const ppm = (at.feet - at.crown) / 1.8, tall = (cm / 100) * ppm, aside = 2 * (at.x - s.width / 2);
  return {
    insets: { top: at.feet - tall * 1.045, bottom: s.height - at.feet - tall * 0.055, left: Math.max(0, aside), right: Math.max(0, -aside) },
    camera: { focal: focal ?? ((s.width < s.height ? 18 : 12) / (s.height / (ppm * 10))) * 1, framing: "full", orthographic: false },
  };
}
export type Scene = "sign-in" | "mannequin" | "silhouette" | "measures" | "style" | "reveal";
/** Places from docs/RUNWAY_DESIGN.md. */
export function standFor(scene: Scene, s: Screen): Stand {
  const { width: w, height: h, safeTop: t, safeBottom: b } = s, middle = w / 2;
  if (s.kind === "desktop") return scene === "sign-in" ? { crown: 0.071 * h, feet: 0.867 * h, x: 0.62 * w } : { crown: 0.107 * h, feet: 0.86 * h, x: 0.62 * w };
  if (scene === "sign-in") return s.kind === "phone" ? { crown: 72 + t, feet: 756 + t, x: middle } : { crown: 88 + t, feet: 88 + t + 938, x: middle };
  const [crown, foot, x] = { mannequin: [150, 254, middle], silhouette: [140, 244, middle], measures: [196, 324, 0.42 * w], style: [72, 488, middle], reveal: [96, 204, middle] }[scene];
  return { crown: crown + t, feet: h - foot - b, x };
}
