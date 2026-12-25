import { deltaE, labToRgb, rgbToHex, rgbToLab, type Lab } from "./lab";
import { nameLab } from "./names";

export interface Swatch { hex: string; name: string; /** 0..1 of the measured pixels */ share: number; lab: Lab }

const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Deterministic k-means: farthest-first seeds, so the same photo always gives the same colours. */
export function kmeans(points: Lab[], k: number, rounds = 12): { center: Lab; count: number }[] {
  if (!points.length) return [];
  const mean = points.reduce<Lab>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / points.length) as Lab;
  const nearest = (p: Lab, cs: Lab[]) => {
    let bi = 0, bd = Infinity;
    cs.forEach((c, i) => { const d = d2(p, c); if (d < bd) { bd = d; bi = i; } });
    return { i: bi, d: bd };
  };
  const seeds: Lab[] = [points.reduce((b, p) => (d2(p, mean) < d2(b, mean) ? p : b))];
  while (seeds.length < Math.min(k, points.length)) {
    let far = points[0], fd = -1;
    for (const p of points) { const { d } = nearest(p, seeds); if (d > fd) { fd = d; far = p; } }
    if (fd <= 1) break;
    seeds.push(far);
  }
  let centers = seeds, counts: number[] = [];
  for (let r = 0; r < rounds; r++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const p of points) {
      const s = sums[nearest(p, centers).i];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    const next = centers.map((c, i): Lab => (sums[i][3] ? [sums[i][0] / sums[i][3], sums[i][1] / sums[i][3], sums[i][2] / sums[i][3]] : c));
    const moved = next.reduce((m, c, i) => Math.max(m, d2(c, centers[i])), 0);
    centers = next; counts = sums.map((s) => s[3]);
    if (moved < 0.05) break;
  }
  return centers.map((center, i) => ({ center, count: counts[i] })).filter((c) => c.count > 0);
}

/** Joins clusters that only differ by light and shade, then sorts by area. */
export function mergeClusters(clusters: { center: Lab; count: number }[], limit = 13): { center: Lab; count: number }[] {
  const out = clusters.map((c) => ({ ...c }));
  for (;;) {
    let bi = -1, bj = -1, bd = limit;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const d = deltaE(out[i].center, out[j].center);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    if (bi < 0) return out.sort((a, b) => b.count - a.count);
    const a = out[bi], b = out[bj], n = a.count + b.count;
    out[bi] = { center: a.center.map((v, i) => (v * a.count + b.center[i] * b.count) / n) as Lab, count: n };
    out.splice(bj, 1);
  }
}

export function swatches(points: Lab[], k = 5): Swatch[] {
  return mergeClusters(kmeans(points, k)).map(({ center, count }) => ({
    hex: rgbToHex(labToRgb(center)), name: nameLab(center), share: count / points.length, lab: center,
  }));
}

/** Samples up to `max` pixels of RGBA data where `keep(index)` holds. */
export function samplePixels(rgba: ArrayLike<number>, keep: (i: number) => boolean, max = 4000): Lab[] {
  const idx: number[] = [];
  for (let i = 0; i < rgba.length / 4; i++) if (rgba[i * 4 + 3] > 200 && keep(i)) idx.push(i);
  const step = Math.max(1, idx.length / max), out: Lab[] = [];
  for (let s = 0; s < idx.length; s += step) {
    const i = idx[Math.floor(s)] * 4;
    out.push(rgbToLab(rgba[i], rgba[i + 1], rgba[i + 2]));
  }
  return out;
}

/**
 * The colours of cloth. Folds make one dye look like several, so groups that differ in light but not in hue are one colour,
 * and its value is read from the lit half: shadows darken cloth more than highlights lift it.
 */
export function clothColors(points: Lab[]): Swatch[] {
  const groups: { ab: [number, number]; L: number; count: number }[] = [];
  const clusters = mergeClusters(kmeans(points, 6));
  const owner = clusters.map(({ center: [L, a, b], count }) => {
    // Chroma shrinks with light, so dark tones may differ less and still be another colour.
    let i = groups.findIndex((g) => Math.hypot(g.ab[0] - a, g.ab[1] - b) < 9 && Math.abs(g.L - L) < 36);
    if (i < 0) i = groups.push({ ab: [a, b], L, count: 0 }) - 1;
    groups[i].count += count;
    return i;
  });
  const members: Lab[][] = groups.map(() => []);
  for (const p of points) {
    let best = 0, bd = Infinity;
    clusters.forEach((c, i) => { const d = d2(p, c.center); if (d < bd) { bd = d; best = i; } });
    members[owner[best]].push(p);
  }
  return members.filter((m) => m.length).map((m) => {
    const lit = m.sort((a, b) => a[0] - b[0]).slice(Math.floor(m.length * 0.45), Math.max(1, Math.ceil(m.length * 0.8)));
    const lab = lit.reduce<Lab>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / lit.length) as Lab;
    return { hex: rgbToHex(labToRgb(lab)), name: nameLab(lab), share: m.length / points.length, lab };
  }).sort((a, b) => b.share - a.share);
}
