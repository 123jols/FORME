"use client";
import { useEffect, useState } from "react";
import { RUNWAY } from "@/data/runway";

/**
 * Pictures of the nine looks, drawn by FORME's own engine. public/assets/runway/pictures.json lists what exists: { "runway-01": { "tall": 1.74, "top": 2.02, "bottom": -0.12 }, ... }.
 * Each listed look has five files, <id>-<kind>.webp: transparent ground, no shadow, never mirrored, 3:4, the body's axis in the middle of the width. `top` and `bottom`
 * are the edges of the picture in metres above the floor line at the body's own depth; shoes come forward and reach below that line. `tall` is the body without shoes.
 */
export type Kind = "front" | "left" | "right" | "far-left" | "far-right";
export type Pictures = Record<string, { tall: number; top: number; bottom: number }>;
export const pictureUrl = (id: string, kind: Kind) => `/assets/runway/${id}-${kind}.webp`;
/** The runway turns only when all nine can be shown. */
export function completePictures(x: unknown): Pictures | null {
  if (typeof x !== "object" || x === null) return null;
  const list = x as Record<string, { top?: unknown; bottom?: unknown } | undefined>;
  return RUNWAY.every((l) => { const { top, bottom } = list[l.id] ?? {}; return typeof top === "number" && typeof bottom === "number" && top > 1.5 && top < 3 && bottom <= 0 && bottom > -0.5; }) ? (list as Pictures) : null;
}
/** undefined: not known yet. null: not drawn yet, so the live mannequin stands there alone. */
export function usePictures(): Pictures | null | undefined {
  const [pictures, set] = useState<Pictures | null>();
  useEffect(() => {
    let open = true;
    fetch("/assets/runway/pictures.json").then((r) => (r.ok ? r.json() : null)).then((x: unknown) => { if (open) set(completePictures(x)); }, () => { if (open) set(null); });
    return () => { open = false; };
  }, []);
  return pictures;
}
