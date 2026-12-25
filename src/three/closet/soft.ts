import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { Joiner } from "./joinery";

/** Folded shapes. Agent 5's own meshes replace these one by one: same axes (x width, y up from 0, z front), real size. */
export type FoldShape = "tee" | "shirt" | "knit" | "hoodie" | "trousers" | "shorts" | "small";
export interface FoldSize { w: number; d: number; t: number }
export const FOLD: Record<FoldShape, FoldSize> = {
  tee: { w: 0.228, d: 0.335, t: 0.021 }, shirt: { w: 0.228, d: 0.34, t: 0.024 }, knit: { w: 0.232, d: 0.34, t: 0.04 }, hoodie: { w: 0.234, d: 0.345, t: 0.052 },
  trousers: { w: 0.226, d: 0.345, t: 0.034 }, shorts: { w: 0.225, d: 0.3, t: 0.027 }, small: { w: 0.105, d: 0.15, t: 0.022 },
};

/** Outline of a rectangle with round corners: points and outward normals, the first point repeated at the end. */
function outline(w: number, d: number, r: number, side: number, corner: number): { x: number; z: number; nx: number; nz: number }[] {
  const out: { x: number; z: number; nx: number; nz: number }[] = [], cx = w / 2 - r, cz = d / 2 - r;
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
    for (let i = 0; i <= corner; i++) { const a = (q + i / corner) * (Math.PI / 2), nx = Math.cos(a), nz = Math.sin(a); out.push({ x: sx * cx + nx * r, z: sz * cz + nz * r, nx, nz }); }
    const last = out[out.length - 1], next = q % 2 ? { x: last.x, z: -last.z } : { x: -last.x, z: last.z };
    for (let i = 1; i < side; i++) out.push({ ...last, x: last.x + ((next.x - last.x) * i) / side, z: last.z + ((next.z - last.z) * i) / side });
  });
  out.push({ ...out[0] });
  return out;
}
export interface Ring { /** Size of this ring against the outline. */ k: number; /** Inwards from the outline, metres. */ inset: number; y: number }
export interface LoftIn { w: number; d: number; r: number; side?: number; corner?: number; rings: Ring[]; bend?: (p: Vector3, nx: number, nz: number, ring: Ring) => void }
/** Skin over a stack of outlines, from the bottom to the top. uv is the cloth laid flat, in metres. */
export function loft(o: LoftIn): BufferGeometry {
  const line = outline(o.w, o.d, o.r, o.side ?? 7, o.corner ?? 3), n = line.length, p: number[] = [], uv: number[] = [], ix: number[] = [], v = new Vector3();
  let run = 0;
  o.rings.forEach((ring, k) => {
    if (k) run += Math.hypot(ring.y - o.rings[k - 1].y, ring.inset - o.rings[k - 1].inset);
    for (const q of line) {
      v.set(q.x * ring.k - q.nx * ring.inset, ring.y, q.z * ring.k - q.nz * ring.inset); o.bend?.(v, q.nx, q.nz, ring);
      p.push(v.x, v.y, v.z); uv.push(q.x * ring.k - q.nx * run, q.z * ring.k - q.nz * run);
    }
    if (k) for (let i = 0; i < n - 1; i++) { const a = (k - 1) * n + i, b = a + n; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = g.attributes.normal, a = new Vector3(), b = new Vector3();
  for (let k = 0; k < o.rings.length; k++) { const i = k * n, j = i + n - 1; a.fromBufferAttribute(m, i).add(b.fromBufferAttribute(m, j)).normalize(); m.setXYZ(i, a.x, a.y, a.z); m.setXYZ(j, a.x, a.y, a.z); }
  // The outline closed to a point has no direction of its own.
  o.rings.forEach((ring, k) => { if (ring.k < 0.03) for (let i = 0; i < n; i++) m.setXYZ(k * n + i, 0, k ? 1 : -1, 0); });
  return g;
}

const wave = (x: number, z: number, s: number) => Math.sin(x * 31 + s) * Math.sin(z * 23 + s * 1.7) + 0.5 * Math.sin(x * 57 - z * 41 + s * 2.3);
/** One soft slab. lines: the plies show as grooves at the sides and the back, the front is a round fold. */
function slab(j: Joiner, o: { w: number; d: number; t: number; y: number; lines: number; seed: number; top: boolean; x?: number; z?: number; /** The back edge falls from the neck to the shoulders, metres. */ slope?: number }): void {
  const half = o.t / 2, round = Math.max(0.012, o.t * 0.72), rings: Ring[] = [], phi = [-82, -52, -26, -9, 0, 9, 26, 52, 82].map((a) => (a * Math.PI) / 180);
  if (!o.top) rings.push({ k: 0, inset: 0, y: o.y });
  for (const a of phi) rings.push({ k: 1, inset: (1 - Math.cos(a)) * half * 1.15, y: o.y + half + Math.sin(a) * half });
  if (o.top) for (const [k, lift] of [[0.9, 0.0006], [0.68, 0.0016], [0.36, 0.002], [0, 0.002]]) rings.push({ k, inset: k > 0.5 ? Math.min(half * 0.9, round * k * 0.8) : 0, y: o.y + o.t + lift });
  j.add(loft({
    w: o.w, d: o.d, r: round, side: 9, rings,
    bend: (p, nx, nz, ring) => {
      if (o.slope && p.z < 0) { const s = Math.max(0, Math.abs(p.x) / (o.w / 2) - 0.3) / 0.7; p.z += o.slope * s * Math.min(1, -p.z / (o.d / 2)) ** 3; }
      const rim = ring.k === 1, at = (p.y - o.y - half) / half;
      if (rim) {
        const side = 1 - Math.min(1, Math.max(0, (nz - 0.25) / 0.5)), groove = o.lines * 0.0042 * side * Math.exp(-(at * at) / 0.035), soft = 0.0011 * wave(p.x * 0.7, p.z * 0.7, o.seed);
        p.x -= nx * (groove + soft); p.z -= nz * (groove + soft);
        // Cloth sinks a little towards its free edges.
        p.y -= at > 0 ? o.t * 0.05 * at * (1 + 0.6 * wave(p.x, p.z, o.seed + 2)) : 0;
      } else if (ring.k > 0.02 && ring.k < 0.95) p.y += 0.0011 * wave(p.x, p.z, o.seed) + 0.0006 * Math.sin(p.x * 34 + 9 * p.z + o.seed);
    },
  }), new Matrix4().makeTranslation(o.x ?? 0, 0, o.z ?? 0));
}
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));
const cord = (pts: [number, number, number][], r: number) => new TubeGeometry(new CatmullRomCurve3(pts.map((q) => new Vector3(...q))), 12, r, 6);

/** Round neck seen from above: inside of the back, the back collar in shade behind it, and the flat rib round the front. */
function neck(j: Joiner, y: number, z: number, rx: number, rz: number, rib: number): void {
  const flat = -Math.PI / 2, ring = (arc: number, from: number, k: number, lift: number, wide: number) => j.add(new TorusGeometry(1, wide / rx, 6, 30, arc).rotateZ(from), at(0, y + lift, z, flat, 0, 0, rx * k, rz * k, rx * 0.17));
  j.tint = 0.66; j.add(new CircleGeometry(1, 28), at(0, y + 0.0027, z, flat, 0, 0, rx, rz, 1));
  j.tint = 0.8; ring(Math.PI, 0, 0.8, 0.0029, rib * 0.8);
  j.tint = 1.25; j.board({ at: [-0.011, y + 0.0032, z - rz * 0.42], size: [0.022, 0.0008, 0.01], round: 0.0003 });
  j.tint = 0.96; ring(Math.PI * 2, 0, 1, 0.0032, rib); j.tint = 1;
}

export function foldGeometry(shape: FoldShape): BufferGeometry {
  const { w, d, t } = FOLD[shape], j = new Joiner(), top = t, back = -d / 2;
  const halves = shape === "hoodie" || shape === "small" ? 1 : 2, h = shape === "hoodie" ? t * 0.62 : t / halves;
  for (let i = 0; i < halves; i++) slab(j, { w: w - i * 0.004, d: d - i * 0.003, t: h, y: i * h, lines: shape === "small" ? 0.7 : 1, seed: 1 + i * 3, top: i === halves - 1, z: i * 0.001, slope: shape === "tee" || shape === "shirt" || shape === "knit" ? 0.026 : 0 });
  if (shape === "tee") neck(j, top, back + 0.03, 0.055, 0.031, 0.0085);
  if (shape === "knit") neck(j, top, back + 0.034, 0.057, 0.032, 0.0115);
  if (shape === "small") { j.tint = 0.9; j.board({ at: [-w / 2 + 0.004, top - 0.001, -d / 2 + 0.006], size: [w - 0.008, 0.003, 0.022], round: 0.0014 }); j.tint = 1; }
  if (shape === "shirt") {
    neck(j, top, back + 0.036, 0.052, 0.028, 0.006);
    for (const s of [-1, 1]) {
      // Collar wings fall forward and outward from the button at the neck.
      const wing = loft({ w: 0.036, d: 0.082, r: 0.004, side: 3, corner: 2, rings: [{ k: 1, inset: 0, y: 0 }, { k: 1, inset: 0, y: 0.002 }, { k: 1, inset: 0.0018, y: 0.0034 }, { k: 0.02, inset: 0, y: 0.0038 }], bend: (p) => { p.x += (p.z > 0 ? p.z * 0.35 : 0) * s; } });
      j.add(wing, at(s * 0.037, top + 0.0046, back + 0.062, 0.03, s * 0.62, s * -0.05));
    }
    j.tint = 0.97; j.board({ at: [-0.015, top + 0.001, back + 0.078], size: [0.03, 0.0026, d - 0.105], round: 0.0011 });
    for (let i = 0; i < 3; i++) { j.tint = 1.12; j.add(new CylinderGeometry(0.0052, 0.0052, 0.0018, 14), at(0, top + 0.0042, back + 0.105 + i * 0.075)); }
    j.tint = 1;
  }
  if (shape === "hoodie") {
    // The hood lies on the folded body, its opening towards the viewer, with both cords.
    slab(j, { w: w * 0.82, d: d * 0.5, t: t * 0.36, y: h * 0.97, lines: 0.4, seed: 9, top: true, z: back + d * 0.27 });
    neck(j, h * 0.97 + t * 0.36, back + d * 0.33, 0.058, 0.042, 0.009);
    for (const s of [-1, 1]) { j.tint = 1.08; j.add(cord([[s * 0.036, t * 0.96, back + d * 0.45], [s * 0.04, t * 0.9, back + d * 0.53], [s * 0.034, h + 0.004, back + d * 0.6], [s * 0.042, h + 0.004, back + d * 0.78]], 0.0024)); }
    j.tint = 0.94; j.board({ at: [-0.075, h - 0.0002, d * 0.2], size: [0.15, 0.003, d * 0.24], round: 0.0014 }); j.tint = 1;
  }
  if (shape === "trousers" || shape === "shorts") {
    j.tint = 0.95; j.board({ at: [-w / 2 + 0.004, top - 0.0004, back + 0.004], size: [w - 0.008, 0.0052, 0.04], round: 0.002 });
    if (shape === "trousers") {
      for (const x of [-0.085, 0, 0.085]) { j.tint = 0.9; j.board({ at: [x - 0.0055, top + 0.0034, back + 0.003], size: [0.011, 0.0034, 0.047], round: 0.0014 }); }
      j.tint = 0.96; j.board({ at: [-0.02, top + 0.0008, back + 0.085], size: [0.108, 0.0026, 0.125], round: 0.0012 });
      j.tint = 0.86; j.board({ at: [-0.02, top + 0.003, back + 0.098], size: [0.108, 0.0008, 0.0016], round: 0.0003 });
    } else for (const s of [-1, 1]) { j.tint = 1.1; j.add(cord([[s * 0.008, top + 0.004, back + 0.045], [s * 0.016, top + 0.003, back + 0.07], [s * 0.01, top + 0.003, back + 0.1], [s * 0.02, top + 0.003, back + 0.135]], 0.0022)); }
    j.tint = 1;
  }
  return j.build(true);
}

/** A garment dropped into the basket: a loose lump with ridges. About 0.24 m wide. */
export function heapGeometry(): BufferGeometry {
  const rings: Ring[] = [], N = 11, j = new Joiner();
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; rings.push({ k: Math.max(0.02, Math.sin(a)), inset: 0, y: 0.05 - Math.cos(a) * 0.05 }); }
  j.add(loft({ w: 0.25, d: 0.21, r: 0.09, side: 5, corner: 5, rings, bend: (p) => {
    const ridge = (s: number, f: number) => 1 - Math.abs(Math.sin(p.x * f + p.z * f * 0.8 * s + p.y * 30 + s * 4)), q = 0.55 * ridge(1, 19) + 0.45 * ridge(-1.3, 27), l = 0.86 + 0.26 * q;
    p.x *= l; p.z *= l; p.y = p.y * (0.72 + 0.5 * q);
  } }));
  return j.build(true);
}
