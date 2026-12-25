/** Delaunay triangles for the points of a flat cloth panel. Pure. */
export type P2 = readonly [number, number];

/** Three point numbers per triangle, counter-clockwise with y up. Points must not coincide. */
export function triangulate(points: readonly P2[]): Uint32Array {
  const n = points.length, x = new Float64Array(n + 3), y = new Float64Array(n + 3);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  points.forEach(([a, b], i) => { x[i] = a; y[i] = b; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); });
  const big = Math.max(x1 - x0, y1 - y0, 1e-6) * 30, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  x.set([cx - big, cx + big, cx], n); y.set([cy - big, cy - big, cy + big], n);
  // Triangle t has corners v[3t..] and across[3t + k], the triangle behind the edge from corner k to k + 1.
  const v: number[] = [n, n + 1, n + 2], across: number[] = [-1, -1, -1], dead: boolean[] = [false];
  const side = (a: number, b: number, p: number) => (x[b] - x[a]) * (y[p] - y[a]) - (y[b] - y[a]) * (x[p] - x[a]);
  const inCircle = (t: number, p: number) => {
    const [a, b, c] = [v[t * 3], v[t * 3 + 1], v[t * 3 + 2]], ax = x[a] - x[p], ay = y[a] - y[p], bx = x[b] - x[p], by = y[b] - y[p], qx = x[c] - x[p], qy = y[c] - y[p];
    return (ax * ax + ay * ay) * (bx * qy - qx * by) - (bx * bx + by * by) * (ax * qy - qx * ay) + (qx * qx + qy * qy) * (ax * by - bx * ay) > 0;
  };
  let last = 0;
  for (let p = 0; p < n; p++) {
    let t = last;
    for (let hops = 0, go = true; go && hops < v.length; hops++) {
      go = false;
      for (let k = 0; k < 3; k++) if (side(v[t * 3 + k], v[t * 3 + (k + 1) % 3], p) < 0 && across[t * 3 + k] >= 0) { t = across[t * 3 + k]; go = true; break; }
    }
    // Everything whose circle holds the point goes; the hole's rim is joined to the point.
    const gone = [t], rim: [a: number, b: number, behind: number][] = [];
    dead[t] = true;
    for (let i = 0; i < gone.length; i++) for (let k = 0; k < 3; k++) {
      const q = across[gone[i] * 3 + k];
      if (q >= 0 && dead[q]) continue;
      if (q >= 0 && inCircle(q, p)) { dead[q] = true; gone.push(q); } else rim.push([v[gone[i] * 3 + k], v[gone[i] * 3 + (k + 1) % 3], q]);
    }
    const from = new Map<number, number>(), made: number[] = [];
    for (const [a, b, behind] of rim) {
      const id = dead.length;
      v.push(a, b, p); across.push(behind, -1, -1); dead.push(false); from.set(a, id); made.push(id);
      if (behind >= 0) for (let k = 0; k < 3; k++) if (v[behind * 3 + k] === b && v[behind * 3 + (k + 1) % 3] === a) across[behind * 3 + k] = id;
    }
    for (const id of made) { const next = from.get(v[id * 3 + 1]); if (next !== undefined) { across[id * 3 + 1] = next; across[next * 3 + 2] = id; } }
    last = made[0] ?? last;
  }
  const out: number[] = [];
  for (let t = 0; t < dead.length; t++) if (!dead[t] && v[t * 3] < n && v[t * 3 + 1] < n && v[t * 3 + 2] < n) out.push(v[t * 3], v[t * 3 + 1], v[t * 3 + 2]);
  return Uint32Array.from(out);
}

export function inside(line: readonly P2[], px: number, py: number): boolean {
  let on = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, ay] = line[i], [bx, by] = line[j];
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}
export function toSegment(px: number, py: number, a: P2, b: P2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0;
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
