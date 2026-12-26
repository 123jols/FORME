import type { Cloth } from "./bind";
import { weldedNormals } from "./bind";

/** Which bones carry a point and by how much, four each. Weights need not add up to one. */
export interface Skinning { index: ArrayLike<number>; weight: ArrayLike<number> }
/** Bone matrices from rest to pose, column by column, 16 each. */
type Bones = ArrayLike<number>;

/** The blended matrix of one point as three rows of four. */
function blend(s: Skinning, v: number, bones: Bones, out: Float64Array): void {
  out.fill(0);
  let sum = 0;
  for (let k = v * 4; k < v * 4 + 4; k++) {
    const w = s.weight[k];
    if (!w) continue;
    const b = s.index[k] * 16;
    sum += w;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[r * 4 + c] += w * bones[b + c * 4 + r];
  }
  if (sum > 0) for (let i = 0; i < 12; i++) out[i] /= sum;
}
const put = (m: Float64Array, p: ArrayLike<number>, i: number, out: Float32Array) => {
  for (let r = 0; r < 3; r++) out[i + r] = m[r * 4] * p[i] + m[r * 4 + 1] * p[i + 1] + m[r * 4 + 2] * p[i + 2] + m[r * 4 + 3];
};

export interface PosedSkin { at: Float32Array; normal: Float32Array }
/** The skin as it stands in the pose. */
export function poseSkin(rest: Float32Array, triangles: ArrayLike<number>, s: Skinning, bones: Bones): PosedSkin {
  const n = rest.length / 3, at = new Float32Array(rest.length), normal = new Float32Array(rest.length), m = new Float64Array(12);
  for (let v = 0; v < n; v++) { blend(s, v, bones, m); put(m, rest, v * 3, at); }
  weldedNormals(at, triangles, Uint32Array.from({ length: n }, (_, i) => i), new Float32Array(rest.length), normal);
  return { at, normal };
}

/** Kept between cloth and visible skin, metres; only what is meant to lie inside, such as the hidden side of a band, stays there. MOST: a deeper crossing is no longer one of cloth and the skin below it. */
const CLEAR = 0.004, MOST = 0.03, STEPS = 8;
/**
 * Skin and cloth bend with slightly different weights, so in a pose skin can come through cloth that lies clear of it at rest: a neck through a collar.
 * Returns how far each cloth vertex has to move, in rest space, or null when nothing crosses. `places` are its rest places, 9 where nothing is.
 * Only cloth over skin that is drawn counts.
 */
export function clearOfPose(c: Cloth, places: Float32Array, s: Skinning, bones: Bones, body: { rest: Float32Array; normals: Float32Array; hidden: Uint8Array }, posed: PosedSkin): Float32Array | null {
  const n = c.loose.length, need = new Float32Array(n), dir = new Float32Array(n * 3), m = new Float64Array(12), p = new Float32Array(n * 3);
  let any = false;
  for (let v = 0; v < n; v++) {
    const q = v * 3;
    if (places[q] > 5) continue;
    let shown = false, nx = 0, ny = 0, nz = 0, sx = 0, sy = 0, sz = 0, before = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) if (c.bindWt[k] > 0.05 && !body.hidden[c.bindIdx[k]]) shown = true;
    if (!shown) continue;
    for (let k = v * 4; k < v * 4 + 4; k++) {
      const w = c.bindWt[k], b = c.bindIdx[k] * 3;
      nx += w * posed.normal[b]; ny += w * posed.normal[b + 1]; nz += w * posed.normal[b + 2];
      sx += w * posed.at[b]; sy += w * posed.at[b + 1]; sz += w * posed.at[b + 2];
      before += w * ((places[q] - body.rest[b]) * body.normals[b] + (places[q + 1] - body.rest[b + 1]) * body.normals[b + 1] + (places[q + 2] - body.rest[b + 2]) * body.normals[b + 2]);
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 0.5) continue; // the skin turns too sharply here to say which way is out
    nx /= l; ny /= l; nz /= l;
    blend(s, v, bones, m); put(m, places, q, p);
    const short = (before > -0.006 ? CLEAR : before) - ((p[q] - sx) * nx + (p[q + 1] - sy) * ny + (p[q + 2] - sz) * nz);
    // Back to rest: the bones only turn, so the turned matrix undoes them.
    for (let r = 0; r < 3; r++) dir[q + r] = m[r] * nx + m[4 + r] * ny + m[8 + r] * nz;
    if (short > 0.0002 && short < MOST) { need[v] = short; any = true; }
  }
  if (!any) return null;
  const must = need.slice(), out = new Float32Array(n * 3);
  let from = out, to = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) from[v * 3 + k] = dir[v * 3 + k] * must[v];
  for (let i = 0; i < STEPS; i++) { // the cloth around comes along, so that no bump shows
    for (let v = 0; v < n; v++) {
      const a = c.start[v], e = c.start[v + 1], q = v * 3;
      let x = from[q], y = from[q + 1], z = from[q + 2];
      if (e > a) { x = y = z = 0; for (let k = a; k < e; k++) { const r = c.ring[k] * 3; x += from[r]; y += from[r + 1]; z += from[r + 2]; } const f = 0.92 / (e - a); x *= f; y *= f; z *= f; }
      if (must[v] > 0) { const lack = must[v] - (x * dir[q] + y * dir[q + 1] + z * dir[q + 2]); if (lack > 0) { x += lack * dir[q]; y += lack * dir[q + 1]; z += lack * dir[q + 2]; } }
      to[q] = x; to[q + 1] = y; to[q + 2] = z;
    }
    [from, to] = [to, from];
  }
  return from;
}
