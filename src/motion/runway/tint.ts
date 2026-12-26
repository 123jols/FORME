import { wrap } from "./turn";

export type Rgb = [number, number, number];
/** Between which two looks the colour is, and how far. Tied to the angle: exactly one look's colour when it is in front. */
export interface TintMix { from: number; to: number; amount: number }

export function mixInto(out: TintMix, turn: number, count: number): TintMix {
  const low = Math.floor(turn), f = turn - low;
  out.from = wrap(low, count); out.to = wrap(low + 1, count); out.amount = f * f * (3 - 2 * f);
  return out;
}

const parts = ["wall", "floor", "word"] as const;
/** Sets --runway-wall, -floor and -word on the screen root from the --look-N-* tokens. */
export function applyTint(el: HTMLElement, m: TintMix) {
  for (const p of parts) {
    const a = `var(--look-${m.from + 1}-${p})`, b = `var(--look-${m.to + 1}-${p})`;
    el.style.setProperty(`--runway-${p}`, m.amount === 0 ? a : `color-mix(in oklab, ${a}, ${b} ${(m.amount * 100).toFixed(2)}%)`);
  }
}

export function parseTint(hex: string): Rgb {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
/** The same mix as numbers for the scene, sRGB 0..1. These tints are so close that mixing in sRGB or OKLab looks the same. */
export function tintInto(out: Rgb, tints: readonly Rgb[], m: TintMix): Rgb {
  const a = tints[m.from], b = tints[m.to];
  if (a && b) for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * m.amount;
  return out;
}
