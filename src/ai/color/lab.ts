/** sRGB <-> CIE Lab (D65) and the CIEDE2000 difference. Pure functions. */
export type Lab = [number, number, number];
export type Rgb = [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116);
const fInv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : ((116 * t - 16) * 27) / 24389);

export function rgbToLab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
  const x = f((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047);
  const y = f(0.2126729 * R + 0.7151522 * G + 0.072175 * B);
  const z = f((0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function labToRgb([L, a, b]: Lab): Rgb {
  const fy = (L + 16) / 116;
  const X = fInv(fy + a / 500) * 0.95047, Y = fInv(fy), Z = fInv(fy - b / 200) * 1.08883;
  const lin = [
    3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
    -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
    0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
  ];
  return lin.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255)) as Rgb;
}

export const rgbToHex = (rgb: Rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

export function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a hex colour: ${hex}`);
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

export const hexToLab = (hex: string): Lab => rgbToLab(...hexToRgb(hex));

const rad = Math.PI / 180;

/** CIEDE2000, after Sharma, Wu and Dalal (2005). */
export function deltaE(p: Lab, q: Lab): number {
  const cBar = (Math.hypot(p[1], p[2]) + Math.hypot(q[1], q[2])) / 2;
  const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)));
  const polar = ([, a, b]: Lab) => {
    const a2 = a * (1 + g);
    const h = a2 === 0 && b === 0 ? 0 : (Math.atan2(b, a2) / rad + 360) % 360;
    return { c: Math.hypot(a2, b), h };
  };
  const A = polar(p), B = polar(q);
  const dL = q[0] - p[0], dC = B.c - A.c, grey = A.c * B.c === 0;
  let dh = grey ? 0 : B.h - A.h;
  if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(A.c * B.c) * Math.sin((dh / 2) * rad);
  const L = (p[0] + q[0]) / 2, C = (A.c + B.c) / 2;
  let H = A.h + B.h;
  if (!grey) H = Math.abs(A.h - B.h) <= 180 ? H / 2 : H < 360 ? (H + 360) / 2 : (H - 360) / 2;
  const T = 1 - 0.17 * Math.cos((H - 30) * rad) + 0.24 * Math.cos(2 * H * rad)
    + 0.32 * Math.cos((3 * H + 6) * rad) - 0.2 * Math.cos((4 * H - 63) * rad);
  const sL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2);
  const sC = 1 + 0.045 * C, sH = 1 + 0.015 * C * T;
  const rT = -Math.sin(60 * Math.exp(-(((H - 275) / 25) ** 2)) * rad) * 2 * Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7));
  return Math.sqrt((dL / sL) ** 2 + (dC / sC) ** 2 + (dH / sH) ** 2 + rT * (dC / sC) * (dH / sH));
}
