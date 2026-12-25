import { bezier } from "./bezier";
import { durationMs, ease } from "./tokens";

/**
 * The Fit Reveal on one clock (ms): pieces alone, dressing, one turn, then the Outfit Breakdown takes over.
 * Pure, so it can be paused, reversed, scrubbed or recorded frame by frame.
 */
export const revealMs = { arrive: 700, hold: 350, dress: 700, stagger: 160, settle: 500, turn: 3200 } as const;
const travel = bezier(ease.inOut), out = bezier(ease.out);
const part = (t: number, start: number, length: number) => Math.min(1, Math.max(0, (t - start) / length));
const dressAt = revealMs.arrive + revealMs.hold;
const turnAt = (n: number) => dressAt + revealMs.dress + Math.max(0, n - 1) * revealMs.stagger + revealMs.settle;
export const revealLength = (n: number) => turnAt(n) + revealMs.turn;

export interface RevealPose {
  /** The figure appears while the pieces close onto it. */ body: number;
  /** 1 pieces on paper, 0 the live studio. */ paper: number;
  /** Radians, one full turn that ends facing front. */ yaw: number;
  /** Start Breakdown now: the figure is dressed, front on and still. */ done: boolean;
}
export function revealPose(t: number, n: number, reduced = false): RevealPose {
  if (reduced) return { body: 1, paper: 1, yaw: 0, done: t >= durationMs.scene };
  return { body: out(part(t, dressAt + 0.4 * revealMs.dress, 0.6 * revealMs.dress)), paper: 1 - travel(part(t, turnAt(n) - revealMs.settle, revealMs.settle - 60)), yaw: 2 * Math.PI * travel(part(t, turnAt(n), revealMs.turn)), done: t >= revealLength(n) };
}
/** When the paper starts to clear; jump here to cut the reveal short. */
export const revealClears = (n: number) => turnAt(n) - revealMs.settle;
/** i: dressing order, skin outwards. on: 0 at its place, 1 worn. */
export function revealPiece(t: number, i: number, reduced = false): { opacity: number; on: number } {
  if (reduced) return { opacity: part(t, 0, 180), on: 1 };
  return { opacity: out(part(t, i * 70, revealMs.arrive - 200)), on: travel(part(t, dressAt + i * revealMs.stagger, revealMs.dress)) };
}
