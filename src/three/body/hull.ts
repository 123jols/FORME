/** Convex hull of 2D points (x0, y0, x1, y1, ...), as point indices in order. A tape measure spans hollows, so girths use this. */
export function hull(p: Float64Array, order: number[]): number[] {
  order.sort((a, b) => p[a * 2] - p[b * 2] || p[a * 2 + 1] - p[b * 2 + 1]);
  const turn = (o: number, a: number, b: number) =>
    (p[a * 2] - p[o * 2]) * (p[b * 2 + 1] - p[o * 2 + 1]) - (p[a * 2 + 1] - p[o * 2 + 1]) * (p[b * 2] - p[o * 2]);
  const half = (list: Iterable<number>) => {
    const h: number[] = [];
    for (const i of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], i) <= 0) h.pop();
      h.push(i);
    }
    h.pop();
    return h;
  };
  const lower = half(order);
  return lower.concat(half([...order].reverse()));
}
