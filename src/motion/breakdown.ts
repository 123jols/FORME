import type { Box } from "@/contracts";
import { bezier } from "./bezier";
import { ease } from "./tokens";

/** Outfit Breakdown on one clock, in ms. Every value is a pure function of time, so it can stop, turn round or be scrubbed. */
export const breakdownMs = { backdrop: 220, figure: 800, garment: 760, stagger: 70, garmentsAt: 560, connector: 620, label: 260 } as const;

const travel = bezier(ease.inOut), arrive = bezier(ease.out);
const part = (t: number, start: number, length: number) => Math.min(1, Math.max(0, (t - start) / length));

const linesAt = (n: number) => breakdownMs.garmentsAt + breakdownMs.garment + Math.max(0, n - 1) * breakdownMs.stagger - 120;
const labelsAt = (n: number) => linesAt(n) + breakdownMs.connector - 160;
export const breakdownLength = (n: number) => labelsAt(n) + breakdownMs.label + Math.max(0, n - 1) * 40;

export interface BreakdownPose {
  /** The live studio disappears behind the paper before anything moves, so nothing is seen twice. */ backdrop: number;
  /** The poster's own ground and titles. It is fixed to the figure, so the camera draws back from both together. */ ground: number; figure: number;
}
export function breakdownPose(t: number, reduced = false): BreakdownPose {
  if (reduced) return { backdrop: t > 0 ? 1 : 0, ground: 1, figure: 1 };
  return { backdrop: part(t, 0, breakdownMs.backdrop), ground: arrive(part(t, 60, 480)), figure: travel(part(t, breakdownMs.backdrop, breakdownMs.figure)) };
}

export interface PiecePose {
  /** 0 where it is worn, 1 at its place. */ travel: number; opacity: number; line: number; label: number;
  /** 0 on the surface, 1 furthest off it, 0 again at rest. Nearer means a little larger, with a softer shadow further away. */ lift: number;
  /** 0..1, how fast it travels now. The hem trails behind by it, so the piece hangs still the moment it arrives. */ swing: number;
}
const STILL = { travel: 1, opacity: 1, line: 1, label: 1, lift: 0, swing: 0 } as const;
/** i: order of departure, n: number of pieces. */
export function piecePose(t: number, i: number, n: number, reduced = false): PiecePose {
  if (reduced) return STILL;
  const start = breakdownMs.garmentsAt + i * breakdownMs.stagger, u = part(t, start, breakdownMs.garment), off = part(t, start - 60, breakdownMs.garment + 60);
  const e = Math.min(0.04, u, 1 - u);
  return {
    travel: travel(u), opacity: arrive(part(t, start - 60, 140)), lift: off < 1 ? Math.sin(Math.PI * off) ** 2 : 0, swing: (travel(u + e) - travel(u - e)) / PEAK,
    line: travel(part(t, linesAt(n) + i * 25, breakdownMs.connector - n * 25)), label: arrive(part(t, labelsAt(n) + i * 40, breakdownMs.label)),
  };
}
/** Fastest part of the journey, so that swing reaches 1. */
const PEAK = Math.max(...Array.from({ length: 101 }, (_, i) => travel(i / 100 + 0.04) - travel(i / 100 - 0.04)));

/** The box with the picture's own proportions, on the same centre and about as large. */
export function shaped(b: Box, aspect: number): Box {
  const width = Math.sqrt(Math.max(1, b.width * b.height) * aspect), height = width / aspect;
  return { x: b.x + (b.width - width) / 2, y: b.y + (b.height - height) / 2, width, height };
}

export const mixBox = (a: Box, b: Box, t: number): Box => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, width: a.width + (b.width - a.width) * t, height: a.height + (b.height - a.height) * t,
});
/** CSS transform that shows an element laid out at `rest` as if it were at `now`. Origin 0 0. turn: degrees, about the middle of its top edge, as if hung there. */
export const boxTransform = (rest: Box, now: Box, turn = 0) =>
  `translate(${now.x}px, ${now.y}px)${turn ? ` translate(${now.width / 2}px) rotate(${turn}deg) translate(${-now.width / 2}px)` : ""} scale(${rest.width ? now.width / rest.width : 1}, ${rest.height ? now.height / rest.height : 1})`;
