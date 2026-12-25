// node scripts/pack-garment.mjs in.glb out.glb
// Makes the shipped file from the plain one: small number types, meshopt compression, and a second index buffer with a quarter of
// the triangles on the same vertices (mesh "lod"). Refuses a garment that is over budget (docs/PERFORMANCE.md).
// Positions and morphs become whole numbers of extras.unit metres on the root node, weights 10 bits; src/three/garments/load.ts turns them back.
import { gzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const MAX_KB = 500, MAX_TRIANGLES = 25_000, UNIT = 1 / 16384, SHARE = 0.25, /** Indices. A part this small keeps all its triangles far away. */ SMALL = 1200;
const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot(), mesh = root.listMeshes()[0], prims = mesh.listPrimitives();

const low = doc.createMesh("lod");
let triangles = 0;
for (const p of prims) {
  const index = Uint32Array.from(p.getIndices().getArray()), pos = Float32Array.from(p.getAttribute("POSITION").getArray());
  triangles += index.length / 3;
  if (p.getMaterial()?.getName() === "stitch") continue; // thread cannot be seen from where the low level is used
  let few = index.length < SMALL ? index : MeshoptSimplifier.simplify(index, pos, 3, Math.floor((index.length * SHARE) / 3) * 3, 0.05, [])[0];
  if (index.length >= SMALL && few.length > index.length * SHARE * 1.4) few = MeshoptSimplifier.simplifySloppy(index, pos, 3, null, Math.floor((index.length * SHARE) / 3) * 3, 0.05)[0];
  if (!few.length) continue;
  const q = doc.createPrimitive().setMaterial(p.getMaterial()).setIndices(doc.createAccessor().setType("SCALAR").setArray(few).setBuffer(root.listBuffers()[0]));
  for (const s of p.listSemantics()) if (s !== "NORMAL") q.setAttribute(s, p.getAttribute(s));
  low.addPrimitive(q);
}

const whole = (acc) => acc.setArray(Int16Array.from(acc.getArray(), (x) => {
  const v = Math.round(x / UNIT);
  if (Math.abs(v) > 32767) throw new Error(`${src}: a position of ${x} m does not fit`);
  return v;
}));
const normal = (acc, Type, max) => acc.setNormalized(true).setArray(Type.from(acc.getArray(), (x) => Math.round(x * max)));
const plain = (acc) => { const a = acc.getArray(); if (a.every((x) => x >= 0 && x < 65536 && Number.isInteger(x))) acc.setArray(Uint16Array.from(a)); };
// Hems, threads and hardware ride on a cloth vertex (_ANCHOR). What they share with it is left out here and put back by load.ts:
// skinning and binding become 0, morphs become the difference to the cloth vertex.
const rep = new Map();
const each = (f) => prims.forEach((p) => { const w = p.getAttribute("_WELD").getArray(), a = p.getAttribute("_ANCHOR").getArray(); for (let v = 0; v < a.length; v++) f(p, v, a[v], w[v]); });
each((p, v, a, w) => { if (a === w && !rep.has(a)) rep.set(a, [p, v]); });
const own = (p, v, a) => { const r = rep.get(a); return !r || (r[0] === p && r[1] === v); };
const round = (acc, step) => acc.setArray(Float32Array.from(acc.getArray(), (x) => Math.round(x / step) * step));
for (const p of prims) { for (const t of p.listTargets()) round(t.getAttribute("POSITION"), UNIT * 2); }
const targets = new Map(prims.map((p) => [p, p.listTargets().map((t) => Float32Array.from(t.getAttribute("POSITION").getArray()))]));
each((p, v, a) => {
  if (own(p, v, a)) return;
  const [q, u] = rep.get(a);
  p.listTargets().forEach((t, i) => { const d = t.getAttribute("POSITION").getArray(), c = targets.get(q)[i]; for (let k = 0; k < 3; k++) d[v * 3 + k] -= c[u * 3 + k]; });
  for (const s of ["JOINTS_0", "WEIGHTS_0", "_BINDIDX", "_BINDWT"]) p.getAttribute(s).getArray().fill(0, v * 4, v * 4 + 4);
});
/** Steps of 64 / 65535 keep the low bits quiet. The largest of four takes what is left, so that every row has the same sum; load.ts divides by it. */
const share4 = (acc) => {
  const a = acc.getArray(), o = new Uint16Array(a.length);
  for (let v = 0; v < a.length; v += 4) {
    const r = [0, 1, 2, 3].map((k) => Math.round(a[v + k] * 1023)), sum = r[0] + r[1] + r[2] + r[3];
    if (!sum) continue;
    r[r.indexOf(Math.max(...r))] += 1023 - sum;
    for (let k = 0; k < 4; k++) o[v + k] = r[k] * 64;
  }
  acc.setNormalized(true).setArray(o);
};
for (const p of prims) {
  p.getAttribute("NORMAL")?.dispose(); // the runtime makes its own after shaping
  whole(p.getAttribute("POSITION"));
  for (const t of p.listTargets()) whole(t.getAttribute("POSITION"));
  for (const s of ["WEIGHTS_0", "_BINDWT"]) share4(p.getAttribute(s));
  for (const s of ["_WELD", "_ANCHOR"]) plain(p.getAttribute(s));
  if (p.getAttribute("TEXCOORD_1")) normal(p.getAttribute("TEXCOORD_1"), Int16Array, 32767);
  const uv = p.getAttribute("TEXCOORD_0");
  uv.setArray(Float32Array.from(uv.getArray(), (x) => Math.round(x * 4096) / 4096));
}
const top = root.listNodes().find((n) => n.getExtras().hides) ?? root.listNodes().find((n) => n.getMesh() === mesh);
top.setExtras({ ...top.getExtras(), unit: UNIT, riders: true });
if (low.listPrimitives().length) top.addChild(doc.createNode("lod").setExtras({ lod: true }).setMesh(low));

doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const bytes = await io.writeBinary(doc), sent = gzipSync(bytes, { level: 9 }).length / 1000, lowTriangles = low.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
const line = `${out.split(/[\\/]/).pop()}: ${(bytes.length / 1000).toFixed(0)} kB, ${sent.toFixed(0)} kB sent, ${triangles} triangles, ${lowTriangles} far away`;
const over = [sent > MAX_KB && `over ${MAX_KB} kB sent`, triangles > MAX_TRIANGLES && `over ${MAX_TRIANGLES} triangles`].filter(Boolean);
if (over.length && !process.env.FORME_OVER_BUDGET) {
  console.error(`REFUSED ${line}. It is ${over.join(" and ")}, so nothing was written. Make the mesh coarser.`);
  process.exit(1);
}
writeFileSync(out, bytes);
console.log(line);
