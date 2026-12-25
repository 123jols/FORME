/**
 * Paints a knurled measuring drum in brushed silver: a cylinder seen side-on, so ticks close up
 * and darken towards the edges as they turn away. The metal is the same object in every appearance.
 */
export interface DrumSpec {
  /** Length along the direction of travel, and across it. CSS px. */ length: number; breadth: number;
  vertical: boolean; dpr: number;
  step: number; major: number; medium: number; min: number; max: number;
  tick(v: number): string; fontFamily: string;
}

/** Pixels between neighbouring ticks at the centre of the drum. */
export const TICK_GAP = 9;
const INK = "26,25,23";

export const drumRadius = (length: number) => length * 0.53;

/** Offset from the centre, in CSS px, for a point `turned` px around the drum's surface. Null when it faces away. */
export function project(turned: number, radius: number): { offset: number; facing: number } | null {
  const angle = turned / radius;
  if (Math.abs(angle) >= Math.PI / 2) return null;
  return { offset: Math.sin(angle) * radius, facing: Math.cos(angle) };
}

/** Circumferential brushing. It runs along the direction of travel, so it stays still while the drum turns. */
function paintMetal(s: DrumSpec): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.round(s.length * s.dpr); c.height = Math.round(s.breadth * s.dpr);
  const g = c.getContext("2d");
  if (!g) return c;
  const w = c.width, h = c.height;
  const base = g.createLinearGradient(0, 0, w, 0);
  const stops: [number, string][] = [
    [0, "#4e4e4c"], [0.07, "#81827f"], [0.2, "#aeafac"], [0.37, "#d3d4d1"], [0.46, "#e9e9e6"], [0.54, "#dcddda"],
    [0.68, "#b8b9b7"], [0.85, "#8e8f8c"], [0.94, "#6d6e6b"], [1, "#454543"],
  ];
  for (const [o, col] of stops) base.addColorStop(o, col);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < h; y++) {
    const n = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const x = rand() * w * 0.8 - w * 0.1, len = w * (0.25 + rand() * 0.7);
      g.fillStyle = `rgba(${rand() > 0.5 ? "255,255,255" : "40,40,38"},${(rand() * 0.075).toFixed(3)})`;
      g.fillRect(x, y, len, 1);
    }
  }
  // Rolled edges of the drum.
  const edge = Math.max(1, Math.round(s.dpr));
  g.fillStyle = "rgba(255,255,255,0.55)"; g.fillRect(0, edge * 2, w, edge);
  g.fillStyle = "rgba(20,20,18,0.35)"; g.fillRect(0, edge * 3, w, edge); g.fillRect(0, h - edge * 3, w, edge);
  g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(0, h - edge * 2, w, edge);
  return c;
}

export function createDrum(ctx: CanvasRenderingContext2D, s: DrumSpec) {
  const metal = paintMetal(s);
  const radius = drumRadius(s.length);
  const reach = Math.ceil((radius * Math.PI) / 2 / TICK_GAP);
  const lo = Math.ceil(s.min / s.step - 1e-6), hi = Math.floor(s.max / s.step + 1e-6);
  const line = Math.max(1, Math.round(s.dpr)) / s.dpr;

  return function draw(value: number) {
    const pos = value / s.step;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    // Work in travel/cross space; a vertical drum is the same drawing turned a quarter, with upright numerals.
    if (s.vertical) ctx.transform(0, 1, 1, 0, 0, 0);
    ctx.drawImage(metal, 0, 0, s.length, s.breadth);

    const at = Math.round(pos);
    for (let i = Math.max(lo, at - reach); i <= Math.min(hi, at + reach); i++) {
      // Higher values sit further up a vertical scale, and to the right on a horizontal one.
      const p = project((i - pos) * TICK_GAP * (s.vertical ? -1 : 1), radius);
      if (!p || p.facing < 0.12) continue;
      const major = i % s.major === 0, medium = i % s.medium === 0;
      const x = Math.round((s.length / 2 + p.offset) * s.dpr) / s.dpr;
      const size = s.breadth * (major ? 0.42 : medium ? 0.31 : 0.21);
      const width = major ? line * 1.5 : line;
      const top = 5;
      ctx.fillStyle = `rgba(${INK},${(0.9 * p.facing).toFixed(3)})`;
      ctx.fillRect(x - width / 2, top, width, size);
      // The far wall of the cut catches the light.
      ctx.fillStyle = `rgba(255,255,255,${(0.6 * p.facing).toFixed(3)})`;
      ctx.fillRect(x + width / 2, top, line, size);

      if (!major || p.facing < 0.3) continue;
      ctx.save();
      const font = Math.min(12, s.breadth * 0.22);
      ctx.font = `500 ${font}px ${s.fontFamily}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (s.vertical) {
        ctx.transform(0, 1, 1, 0, 0, 0);
        ctx.translate(s.breadth * 0.7, x); ctx.scale(1, p.facing);
      } else {
        ctx.translate(x, s.breadth * 0.72); ctx.scale(p.facing, 1);
      }
      const text = s.tick(Number((i * s.step).toFixed(6)));
      ctx.fillStyle = `rgba(255,255,255,${(0.55 * p.facing).toFixed(3)})`; ctx.fillText(text, line, line);
      ctx.fillStyle = `rgba(${INK},${(0.88 * p.facing).toFixed(3)})`; ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  };
}
