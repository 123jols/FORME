import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
type RGB = [number, number, number];

function block(appearance: string): Record<string, string> {
  const body = css.match(new RegExp(`\\[data-appearance="${appearance}"\\]\\s*\\{([^}]+)\\}`))?.[1];
  if (!body) throw new Error(`missing appearance ${appearance}`);
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
function rgb(hex: string): RGB {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`not a hex colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
}
const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB;
function luminance(c: RGB) {
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: RGB, b: RGB) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/* The most extreme garments an outfit can tint with. */
const tints = ["#000000", "#ffffff", "#ff0000", "#0000ff", "#ffff00"];

describe.each(["porcelain", "carbon", "gallery"])("%s", (appearance) => {
  const t = block(appearance);
  const amount = parseFloat(t["tint-amount"]) / 100;
  const grounds: [string, RGB][] = [
    ["raised", rgb(t.raised)],
    ["sunk", rgb(t.sunk)],
    ...["ground-base", "surface-base"].flatMap((g) => tints.map((c): [string, RGB] => [`${g} tinted ${c}`, mix(rgb(t[g]), rgb(c), amount)])),
  ];
  it.each(["ink", "ink-soft", "muted", "accent", "danger"])("%s reads at 4.5:1 on every ground", (name) => {
    for (const [ground, colour] of grounds) expect(contrast(rgb(t[name]), colour), ground).toBeGreaterThanOrEqual(4.5);
  });
  it("action labels read at 4.5:1", () => {
    expect(contrast(rgb(t["on-action"]), rgb(t.action))).toBeGreaterThanOrEqual(4.5);
  });
  it("control outlines and focus reach 3:1", () => {
    for (const name of ["line-strong", "focus"]) for (const [ground, colour] of grounds) expect(contrast(rgb(t[name]), colour), `${name} on ${ground}`).toBeGreaterThanOrEqual(3);
  });
});

it("chrome over the white studio's floor stays readable", () => {
  const t = block("porcelain");
  for (const name of ["ink", "ink-soft", "muted", "accent"]) expect(contrast(rgb(t[name]), rgb("#d8d8d8")), name).toBeGreaterThanOrEqual(4.5);
});

describe("runway looks", () => {
  const t = block("porcelain");
  const look = (n: number, part: string) => {
    const hex = css.match(new RegExp(`--look-${n}-${part}:\\s*(#[0-9a-f]{6});`))?.[1];
    if (!hex) throw new Error(`missing look ${n} ${part}`);
    return rgb(hex);
  };
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])("controls keep their contrast on look %i, and half way to the next", (n) => {
    const next = (n % 9) + 1;
    for (const part of ["wall", "floor"]) for (const ground of [look(n, part), mix(look(n, part), look(next, part), 0.5)]) {
      for (const name of ["ink", "ink-soft", "muted", "danger"]) expect(contrast(rgb(t[name]), ground), `${name} on ${part}`).toBeGreaterThanOrEqual(4.5);
      for (const name of ["line-strong", "focus"]) expect(contrast(rgb(t[name]), ground), `${name} on ${part}`).toBeGreaterThanOrEqual(3);
    }
  });
});
