/** Finds inner cloth that nobody can see, so that it need not be drawn and cannot show through. Pure work on plain arrays. */

/** Inner cloth stays drawn this far in from the edges of what lies over it: hems ride up and fronts swing open in a pose. Metres. */
const EDGE = 0.06;

/** Distance along the cloth from its nearest free edge, per cloth vertex. Only the faces that are given count. */
export function fromEdge(at: Float32Array, faces: readonly { index: ArrayLike<number>; anchor: ArrayLike<number>; weld: ArrayLike<number> }[], graph: { start: ArrayLike<number>; ring: ArrayLike<number> }): Float32Array {
  const n = at.length / 3, sides = new Map<number, number>(), far = new Float32Array(n).fill(Infinity), on = new Uint8Array(n);
  for (const { index, anchor, weld } of faces) for (let t = 0; t < index.length; t += 3) {
    // hems, threads and hardware ride on the cloth and are not part of it
    if (anchor[index[t]] !== weld[index[t]] || anchor[index[t + 1]] !== weld[index[t + 1]] || anchor[index[t + 2]] !== weld[index[t + 2]]) continue;
    for (let k = 0; k < 3; k++) {
      const a = anchor[index[t + k]], b = anchor[index[t + ((k + 1) % 3)]], key = Math.min(a, b) * n + Math.max(a, b);
      if (a === b) continue;
      on[a] = 1; sides.set(key, (sides.get(key) ?? 0) + 1);
    }
  }
  let queue: number[] = [];
  const reach = (v: number, d: number) => { if (d < far[v]) { far[v] = d; queue.push(v); } };
  for (const [key, c] of sides) if (c === 1) { reach(Math.floor(key / n), 0); reach(key % n, 0); }
  while (queue.length) {
    const now = queue; queue = [];
    for (const v of now) for (let k = graph.start[v], d = far[v]; k < graph.start[v + 1]; k++) {
      const u = graph.ring[k], e = d + Math.hypot(at[u * 3] - at[v * 3], at[u * 3 + 1] - at[v * 3 + 1], at[u * 3 + 2] - at[v * 3 + 2]);
      if (on[u] && e <= EDGE) reach(u, e);
    }
  }
  for (let v = 0; v < n; v++) if (!on[v]) far[v] = 0; // no cloth there at all
  return far;
}
export const wellInside = (far: Float32Array, v: number): boolean => far[v] > EDGE;

/** The faces that are left when those are taken out whose three corners are all marked. */
export function withoutMarked(index: ArrayLike<number>, anchor: ArrayLike<number>, marked: Uint8Array): Uint32Array {
  const out = new Uint32Array(index.length);
  let c = 0;
  for (let t = 0; t < index.length; t += 3) {
    if (marked[anchor[index[t]]] && marked[anchor[index[t + 1]]] && marked[anchor[index[t + 2]]]) continue;
    out[c++] = index[t]; out[c++] = index[t + 1]; out[c++] = index[t + 2];
  }
  return out.slice(0, c);
}

/** Whether a sleeve reaches past what is worn on the wrist. Lists of points; elbow and wrist in the same place. Points where nothing is lie far away. */
export function sleeveCovers(worn: Float32Array, sleeve: Float32Array, arm: ArrayLike<number>, elbow: ArrayLike<number>, wrist: ArrayLike<number>): boolean {
  const d = [0, 1, 2].map((k) => wrist[k] - elbow[k]), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  /** Farthest along the forearm, of what lies around it: 0 at the elbow, 1 at the wrist. */
  const reach = (p: Float32Array, counts: (v: number) => boolean) => {
    let far = -Infinity;
    for (let v = 0; v < p.length / 3; v++) {
      const x = p[v * 3] - elbow[0], y = p[v * 3 + 1] - elbow[1], z = p[v * 3 + 2] - elbow[2], t = (x * d[0] + y * d[1] + z * d[2]) / l2;
      if (t > far && counts(v) && (x - t * d[0]) ** 2 + (y - t * d[1]) ** 2 + (z - t * d[2]) ** 2 < 0.12 ** 2) far = t;
    }
    return far;
  };
  const most = reach(worn, () => true);
  return most > -Infinity && reach(sleeve, (v) => arm[v] > 0.5) >= most;
}
