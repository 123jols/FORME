import { bezier } from "./bezier";
import { durationMs, ease } from "./tokens";

/** The first seconds of a visit: the empty studio, light on the mannequin, the camera coming to rest, then the controls. */
export const openingMs = { ground: 420, lightAt: 260, light: 760, camera: 1300, controlsAt: 1120, controls: 380 } as const;
export const openingLength = openingMs.controlsAt + openingMs.controls;
const out = bezier(ease.out), across = bezier(ease.inOut);
const part = (t: number, start: number, length: number) => Math.min(1, Math.max(0, (t - start) / length));

/** All 0..1. */
export interface OpeningPose { /** Cyclorama and floor out of plain paper. */ ground: number; /** Key and fill on the figure. */ light: number; /** 0 a step away, 1 in its place. */ camera: number; controls: number }
export function openingPose(t: number, reduced = false): OpeningPose {
  if (reduced) { const p = part(t, 0, durationMs.control); return { ground: p, light: p, camera: 1, controls: p }; }
  return { ground: out(part(t, 0, openingMs.ground)), light: across(part(t, openingMs.lightAt, openingMs.light)), camera: out(part(t, 0, openingMs.camera)), controls: out(part(t, openingMs.controlsAt, openingMs.controls)) };
}
