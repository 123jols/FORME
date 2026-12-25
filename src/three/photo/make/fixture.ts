import type { Mask, Points } from "./panel";
import { inside, type P2 } from "./triangulate";

/** A shirt laid flat, drawn as a polygon. Only for tests and the developer page. angle: how far the sleeves point outwards, degrees from straight down. sleeve: metres. */
export function drawnShirt(angle = 38, sleeve = 0.62): { mask: Mask; points: Points; scale: number } {
  const S = 512, scale = 1.55 / S, a = (angle * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a), m = (x: number, y: number): P2 => [S / 2 + x / scale, 40 + y / scale];
  // Metres, right half: neck, shoulder, cuff outside, cuff inside, armpit, hem.
  const neck = [0.085, 0.02], shoulder = [0.235, 0.075], top = [shoulder[0] + dx * sleeve, shoulder[1] + dy * sleeve], under = [top[0] - dy * 0.12, top[1] + dx * 0.12], pit = [0.275, 0.3], hem = [0.28, 0.76];
  const right = [neck, shoulder, top, under, pit, hem], line = [...right.map(([x, y]) => m(x, y)), m(0, 0.78), ...right.map(([x, y]) => m(-x, y)).reverse(), m(-0.05, 0), m(0.05, 0)];
  const data = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (inside(line, x + 0.5, y + 0.5)) data[y * S + x] = 1;
  const at = ([x, y]: number[], f: number): [number, number] => { const p = m(x * f, y); return [p[0] / S, p[1] / S]; };
  const points: Points = { neckFront: at([0, 0.07], 1) };
  for (const [s, f] of [["R", 1], ["L", -1]] as const) Object.assign(points, { [`neck${s}`]: at(neck, f), [`shoulder${s}`]: at(shoulder, f), [`cuff${s}Outer`]: at(top, f), [`cuff${s}Inner`]: at(under, f), [`armpit${s}`]: at(pit, f), [`hem${s}`]: at(hem, f) });
  return { mask: { width: S, height: S, data }, points, scale };
}
