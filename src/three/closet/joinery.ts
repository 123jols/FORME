import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from "three";

type Axis = 0 | 1 | 2;
export interface Board {
  /** Lower, left, back corner, and size, metres. */ at: [number, number, number]; size: [number, number, number];
  /** Edge radius. */ round?: number; /** Direction of the wood grain. */ grain?: Axis;
  /** Number of the opening whose strip lights it, -1 for none. */ cell?: number;
  /** How much of the room its back and its front see. */ open?: [back: number, front: number];
  /** Moves the veneer, so that neighbours are not the same piece of wood. null: grain runs on from board to board. */ seed?: number | null;
}

/** Gathers boards into one mesh, so a whole carcass is one draw call. */
export class Joiner {
  private readonly p: number[] = []; private readonly n: number[] = []; private readonly uv: number[] = []; private readonly c: number[] = []; private readonly ix: number[] = []; private readonly k: number[] = [];
  /** Multiplies the colour of what is added next. */ tint = 1;
  get empty(): boolean { return !this.ix.length; }

  /** A board with softened edges: 24 corners whose normals bend round the edge, 44 triangles. */
  board(b: Board): this {
    const r = Math.min(b.round ?? 0.0014, ...b.size.map((s) => s * 0.45)), first = this.p.length / 3, grain = b.grain ?? 1, at: number[][] = [];
    const [ox, oy] = b.seed === null ? [0, 0] : [frac(Math.sin((b.seed ?? first) * 12.9898) * 4375.5), frac(Math.sin((b.seed ?? first) * 78.233) * 4375.5)];
    const [deep, front] = b.open ?? [1, 1];
    for (let axis = 0; axis < 3; axis++) for (const side of [0, 1]) for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, q = [0, 0, 0], n = [0, 0, 0];
      q[axis] = b.at[axis] + side * b.size[axis]; q[u] = b.at[u] + (i ? b.size[u] - r : r); q[v] = b.at[v] + (j ? b.size[v] - r : r);
      n[axis] = side ? 1 : -1; at.push(q); this.p.push(...q); this.n.push(...n); this.k.push(this.tint, this.tint, this.tint);
      // Along the grain, then across it. End grain takes the two axes that are left.
      const long = axis === grain ? u : grain, wide = [0, 1, 2].find((k) => k !== axis && k !== long)!;
      this.uv.push(q[long] + ox, q[wide] + oy);
      this.c.push(b.cell ?? -1, deep + (front - deep) * ((q[2] - b.at[2]) / Math.max(1e-6, b.size[2])));
    }
    const id = (axis: number, side: number, i: number, j: number) => first + axis * 8 + side * 4 + (j ? (i ? 2 : 3) : i);
    const mid = [0, 1, 2].map((k) => b.at[k] + b.size[k] / 2);
    const tri = (x: number, y: number, z: number) => {
      const a = at[x - first], e = at[y - first], f = at[z - first];
      let out = 0;
      for (let m = 0; m < 3; m++) {
        const s = (m + 1) % 3, t = (m + 2) % 3;
        out += ((e[s] - a[s]) * (f[t] - a[t]) - (e[t] - a[t]) * (f[s] - a[s])) * ((a[m] + e[m] + f[m]) / 3 - mid[m]);
      }
      if (out >= 0) this.ix.push(x, y, z); else this.ix.push(x, z, y);
    };
    const quad = (a: number, e: number, f: number, g: number) => { tri(a, e, f); tri(a, f, g); };
    for (let axis = 0; axis < 3; axis++) for (const s of [0, 1]) quad(id(axis, s, 0, 0), id(axis, s, 1, 0), id(axis, s, 1, 1), id(axis, s, 0, 1));
    // Edges run along `axis`, between the faces of the two other axes.
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      for (const su of [0, 1]) for (const sv of [0, 1]) quad(id(u, su, sv, 0), id(u, su, sv, 1), id(v, sv, 1, su), id(v, sv, 0, su));
    }
    for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) tri(id(0, x, y, z), id(1, y, z, x), id(2, z, x, y));
    return this;
  }

  /** Any other geometry with normals. */
  add(g: BufferGeometry, m = new Matrix4(), cell = -1, open = 1, uvScale = 1): this {
    const first = this.p.length / 3, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).transformDirection(m); this.n.push(v.x, v.y, v.z);
      this.uv.push(t ? t.getX(i) * uvScale : 0, t ? t.getY(i) * uvScale : 0); this.c.push(cell, open); this.k.push(this.tint, this.tint, this.tint);
    }
    const ix = g.index;
    if (ix) for (let i = 0; i < ix.count; i++) this.ix.push(first + ix.getX(i)); else for (let i = 0; i < p.count; i++) this.ix.push(first + i);
    g.dispose();
    return this;
  }
  /** cloth: with colours, and without a place in the furniture, which then comes per copy. */
  build(cloth = false): BufferGeometry {
    const g = new BufferGeometry(), set = (name: string, a: number[], size: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(a), size));
    set("position", this.p, 3); set("normal", this.n, 3); set("uv", this.uv, 2); if (cloth) set("color", this.k, 3); else set("aCell", this.c, 2); g.setIndex(this.ix);
    return g;
  }
}
const frac = (x: number) => x - Math.floor(x);
