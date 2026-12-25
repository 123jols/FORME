import { BufferAttribute, type InterleavedBufferAttribute, type BufferGeometry, FileLoader, type Mesh, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { unpackBits, type GarmentShape } from "./bind";
import { readLook, type PartLook } from "./materials";

export interface GarmentPart { slot: string; shape: GarmentShape; /** Fixed finish of a hard part, from the file. */ look?: PartLook; /** Shared by every figure wearing it. */ source: BufferGeometry; /** About a quarter of the triangles on the same vertices, for figures and racks far away. Null when the file has none, or when the part is too small to be seen there. */ low: Uint32Array | null }
export interface GarmentAsset { parts: GarmentPart[]; hides: Uint8Array | null; /** Body vertices whose inner layers of cloth can be left out. Wider than hides, which removes skin. */ covers: Uint8Array | null; vertexCount: number; /** Hard goods: never inflated or smoothed. */ rigid: boolean }

type Attr = BufferAttribute | InterleavedBufferAttribute;
/** Reads through three's getters, so quantized and interleaved data arrive as plain metres. */
function floats(a: Attr, size: number): Float32Array {
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  return out;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const KEEP = 24;
interface Entry { promise: Promise<GarmentAsset>; users: number; used: number }
const cache = new Map<string, Entry>();
let clock = 0;

/** Turns a parsed file into plain arrays. Understands the packed form of scripts/pack-garment.mjs and the older plain one. */
export function readScene(scene: Object3D, url: string): { parts: GarmentPart[]; hidesName: string | null; rigid: boolean } {
  const parts: GarmentPart[] = [], low = new Map<Attr, Uint32Array>();
  let hidesName: string | null = null, rigid = false, unit = 1, packed = false, far: Object3D | null = null;
  scene.traverse((o) => {
    const u = o.userData;
    if (typeof u.hides === "string") hidesName = u.hides;
    if (u.rigid === true) rigid = true;
    if (typeof u.unit === "number") unit = u.unit;
    if (u.riders === true) packed = true;
    if (u.lod === true) far = o;
  });
  const metres = (a: Attr) => { const x = floats(a, 3); if (unit !== 1) for (let i = 0; i < x.length; i++) x[i] *= unit; return x; };
  /** Rows of four that add up to one. A row of zeros is left for mount(). */
  const shares = (a: Attr) => {
    const x = floats(a, 4);
    for (let i = 0; i < x.length; i += 4) { const sum = x[i] + x[i + 1] + x[i + 2] + x[i + 3]; if (sum > 0) for (let k = i; k < i + 4; k++) x[k] /= sum; }
    return x;
  };
  const visit = (o: Object3D): void => {
    if (o === far) return;
    if ((o as Mesh).isMesh) part(o as Mesh);
    o.children.forEach(visit);
  };
  (far as Object3D | null)?.traverse((o) => {
    const { isMesh, geometry: g } = o as Mesh;
    if (isMesh && g.index) low.set(g.getAttribute("position"), Uint32Array.from(g.index.array)); // both levels share one position accessor
  });
  function part(mesh: Mesh): void {
    const g = mesh.geometry, get = (n: string): Attr => {
      const a = g.getAttribute(n);
      if (!a) throw new Error(`${url} has no ${n}`);
      return a;
    };
    const morphs: Record<string, Float32Array> = {};
    for (const [name, i] of Object.entries(mesh.morphTargetDictionary ?? {})) {
      const target = g.morphAttributes.position?.[i];
      if (target) morphs[name] = metres(target);
    }
    if (!g.index) throw new Error(`${url} is not indexed`);
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const skinIndex = Uint16Array.from(floats(get("skinIndex"), 4)), skinWeight = shares(get("skinWeight"));
    g.setAttribute("skinIndex", new BufferAttribute(skinIndex, 4)); g.setAttribute("skinWeight", new BufferAttribute(skinWeight, 4));
    parts.push({
      slot: material.name, source: g, look: readLook(material.userData.look), low: low.get(get("position")) ?? null,
      shape: {
        base: metres(get("position")), morphs, bindIdx: Uint16Array.from(floats(get("_bindidx"), 4)), bindWt: shares(get("_bindwt")),
        weld: Uint32Array.from(floats(get("_weld"), 1)),
        // meshes built before anchors existed follow the body vertex by vertex
        anchor: Uint32Array.from(floats(g.getAttribute("_anchor") ?? get("_weld"), 1)), index: Uint32Array.from(g.index.array),
      },
    });
    material.dispose();
  }
  visit(scene);
  if (packed) mount(parts);
  return { parts, hidesName, rigid };
}

/** Gives hems, threads and hardware back what the packed file leaves out because the cloth they ride on has it too. */
function mount(parts: readonly GarmentPart[]): void {
  const cloth = new Map<number, [GarmentPart, number]>();
  for (const p of parts) for (let v = 0, { anchor, weld } = p.shape; v < anchor.length; v++) if (anchor[v] === weld[v] && !cloth.has(anchor[v])) cloth.set(anchor[v], [p, v]);
  for (const p of parts) {
    const { shape: s } = p, rows = (x: GarmentPart): ArrayLike<number>[] => [x.shape.bindIdx, x.shape.bindWt, x.source.getAttribute("skinIndex").array, x.source.getAttribute("skinWeight").array];
    const mine = rows(p) as (Uint16Array | Float32Array)[];
    for (let v = 0; v < s.anchor.length; v++) {
      const on = cloth.get(s.anchor[v]);
      if (!on || (on[0] === p && on[1] === v)) continue;
      const [q, u] = on, theirs = rows(q);
      mine.forEach((m, i) => { for (let k = 0; k < 4; k++) m[v * 4 + k] = theirs[i][u * 4 + k]; });
      for (const [name, m] of Object.entries(s.morphs)) {
        const c = q.shape.morphs[name];
        if (c) for (let k = 0; k < 3; k++) m[v * 3 + k] += c[u * 3 + k];
      }
    }
  }
}

async function read(url: string, bodyVerts: number): Promise<GarmentAsset> {
  if (url.startsWith("photo:")) return (await import("../photo/asset")).readPhoto(url, bodyVerts); // made from the person's own photo
  const { parts, hidesName, rigid } = readScene((await loader.loadAsync(url)).scene, url);
  if (!parts.length) throw new Error(`${url} holds no garment mesh`);
  const bits = hidesName ? new Uint8Array(await new FileLoader().setResponseType("arraybuffer")
    .loadAsync(url.slice(0, url.lastIndexOf("/") + 1) + hidesName) as ArrayBuffer) : null;
  // the file holds two bitsets one after the other; older files only the first
  const size = Math.ceil(bodyVerts / 8), hides = bits && unpackBits(bits, bodyVerts), covers = bits && bits.length >= size * 2 ? unpackBits(bits.subarray(size), bodyVerts) : hides;
  return { parts, hides, covers, rigid, vertexCount: parts.reduce((n, p) => n + p.shape.base.length / 3, 0) };
}

/** Pair every call with releaseGarment. Unused garments stay in memory until more than KEEP are held. */
export function acquireGarment(url: string, bodyVerts: number): Promise<GarmentAsset> {
  let e = cache.get(url);
  if (!e) {
    e = { promise: read(url, bodyVerts), users: 0, used: 0 };
    cache.set(url, e);
    e.promise.catch(() => cache.delete(url));
  }
  e.users++; e.used = ++clock;
  return e.promise;
}
export function releaseGarment(url: string): void {
  const e = cache.get(url);
  if (e) e.users = Math.max(0, e.users - 1);
  const idle = [...cache].filter(([, x]) => x.users === 0).sort((a, b) => a[1].used - b[1].used);
  for (const [key, x] of idle.slice(0, Math.max(0, cache.size - KEEP))) {
    cache.delete(key);
    void x.promise.then((a) => a.parts.forEach((p) => p.source.dispose()), () => undefined);
  }
}
