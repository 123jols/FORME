/** Simple colour judgements for clothes. Detailed colour naming lives in src/ai/color. */
export function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l };
}
/** Black, white, grey, beige, cream, brown and denim blue go with everything. */
export function isNeutral(hex: string): boolean {
  const { h, s, l } = hsl(hex);
  const chroma = s * (1 - Math.abs(2 * l - 1));
  return chroma < 0.12 || (h >= 15 && h <= 50 && chroma < 0.32) || (h >= 200 && h <= 235 && chroma < 0.3);
}
/** 0..1, how safely two garment colours combine. */
export function harmony(a: string, b: string): number {
  const na = isNeutral(a), nb = isNeutral(b), contrast = Math.abs(hsl(a).l - hsl(b).l);
  if (na && nb) return 0.8 + Math.min(0.2, contrast * 0.4);
  if (na || nb) return 0.85;
  const gap = Math.abs(((hsl(a).h - hsl(b).h + 540) % 360) - 180);
  return gap < 30 ? 0.75 : gap > 150 ? 0.6 : 0.35;
}

export type ColorFamily = "light" | "dark" | "neutral" | "warm" | "green" | "blue" | "pink";
export function colorFamily(hex: string): ColorFamily {
  const { h, s, l } = hsl(hex);
  if (l > 0.86) return "light";
  if (l < 0.2) return "dark";
  if (s < 0.12 || (isNeutral(hex) && l > 0.6 && h < 170)) return "neutral";
  if (h >= 260 && (h < 345 || l > 0.6)) return "pink";
  return h < 70 || h >= 345 ? "warm" : h < 170 ? "green" : "blue";
}
const TIDY: ColorFamily[] = ["light", "neutral", "warm", "green", "blue", "pink", "dark"];
/** Sort key: light things first, then around the wheel, dark last. No colour goes to the end. */
export const colorOrder = (hex: string | undefined): [number, number] => (hex ? [TIDY.indexOf(colorFamily(hex)), -hsl(hex).l] : [TIDY.length, 0]);
