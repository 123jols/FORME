import { BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture, type MeshPhysicalMaterial } from "three";
import { baseUrl, bakeMorphs, railWeights } from "@/ai/fit/bases";
import { readOnBase, type OnBase } from "@/ai/fit/on-base";
import { readWearable, type Wearable } from "@/ai/fit/wearable";
import type { ClosetItem, FabricId, FitId } from "@/contracts";
import { useGarmentStore } from "@/state/garments";
import { allThings } from "@/state/rack";
import { loadBody, type BodyData } from "../body/data";
import { acquireGarment, releaseGarment, type GarmentAsset, type GarmentPart } from "../garments/load";
import { dressPhoto } from "./cloth";
import type { MadeGarment, MakeInput } from "./make";
import type { MakeReply, MakeRequest } from "./make/worker";

type Marks = Record<string, [number, number]>;
/** Reading a photo takes seconds, so the last few answers are kept: first the button asks, then the mannequin, then the rack. */
export type Reading = OnBase | (Wearable & { base: string });
export const onBase = (r: Reading): r is OnBase => typeof r.base === "object";
const read = new Map<string, Promise<Reading>>(), KEEP = 6;
const keyOf = (item: ClosetItem, marks: Marks | undefined) => JSON.stringify([item.id, item.image, item.photos?.back, item.slot, item.type, item.sleeve, item.pattern, marks ?? null]);
export function wearableOf(item: ClosetItem, marks: Marks | undefined, signal?: AbortSignal): Promise<Reading> {
  const key = keyOf(item, marks), had = read.get(key);
  if (had) return had;
  // A simulated shape with the photo on it looks like clothes. The shape cut from the outline is for what we have no base for.
  const p = readOnBase(item, { points: marks, signal }).then((r): Reading | Promise<Reading> => r ?? readWearable(item, { points: marks, signal }));
  read.set(key, p); p.catch(() => read.delete(key));
  // The points it found are saved on the item afterwards, and asked for by them.
  void p.then((w) => { if (!marks) read.set(keyOf(item, w.points), p); while (read.size > KEEP) read.delete(read.keys().next().value ?? ""); }, () => undefined);
  return p;
}

/** Room around the chest beyond the body's own measure. */
const EASE: Record<FitId, number> = { fitted: 0.07, regular: 0.15, relaxed: 0.22, oversized: 0.3, extra: 0.38 };
const STIFF: Partial<Record<FabricId, number>> = { leather: 0.9, denim: 0.7, canvas: 0.8, twill: 0.5, wool: 0.5, suede: 0.6, nylon: 0.4, cotton: 0.35, linen: 0.35, jersey: 0.12, mesh: 0.1 };
const COLLAR = /\b(shirt|polo|blouse|jacket|coat|overshirt|flannel)\b/i, ROUND = /\b(t-?shirt|tee|sweat ?shirt|undershirt|tank)\b/i;

const making = new WeakMap<Wearable, Promise<MadeGarment>>();
export function shapeFrom(w: Wearable, item: ClosetItem): Promise<MadeGarment> {
  let p = making.get(w);
  if (!p) making.set(w, p = loadBody().then((body) => inWorker({ kind: w.kind, mask: w.mask, points: w.points, ease: EASE[item.fit ?? "regular"], collar: COLLAR.test(item.type) && !ROUND.test(item.type), stiff: STIFF[item.fabric ?? "cotton"] ?? 0.3 }, body)));
  return p;
}
function inWorker(input: MakeInput, { position, index, skinIndex, skinWeight, jointNames, parents, joints }: BodyData): Promise<MadeGarment> {
  return new Promise((ok, no) => {
    const w = new Worker(new URL("./make/worker.ts", import.meta.url), { type: "module" }), end = () => { clearTimeout(late); w.terminate(); }, late = setTimeout(() => { end(); no(new Error("Making the shape took too long on this device.")); }, 30_000);
    w.onmessage = ({ data }: MessageEvent<MakeReply>) => { end(); if ("made" in data) ok(data.made); else no(new Error(data.error)); };
    w.onerror = (e) => { end(); no(new Error(e.message || "The shape could not be made in this browser.")); };
    w.postMessage({ input, body: { position, index, skinIndex, skinWeight, jointNames, parents, joints } } satisfies MakeRequest);
  });
}

/** Where the garment's own picture is kept on a part. */
export interface MadeLook { atlas: Texture }
const lookOf = (part: GarmentPart) => part.source.userData.photo as MadeLook | undefined;
/** Puts the picture on a material that createMaterial() has just made. Does nothing for other garments. */
export function dressMade(m: MeshPhysicalMaterial, part: GarmentPart): void { const l = lookOf(part); if (l) dressPhoto(m, null, { photo: l.atlas }); }

async function atlasOf(blob: Blob): Promise<Texture> {
  const t = new Texture(await createImageBitmap(blob, { premultiplyAlpha: "none" }));
  t.flipY = false; t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** The wardrobe's loader for addresses that begin with "photo:". */
export async function readPhoto(url: string, bodyVerts: number): Promise<GarmentAsset> {
  const def = Object.values(useGarmentStore.getState().byId).find((g) => g.glb === url), item = allThings().find((c) => c.id === def?.photo?.itemId);
  if (!def || !item) throw new Error("This piece is no longer in the wardrobe.");
  const w = await wearableOf(item, def.photo?.marks?.front);
  if (onBase(w)) return dressBase(w, bodyVerts);
  const [made, atlas] = await Promise.all([shapeFrom(w, item), atlasOf(w.atlas)]);
  return assetFrom(made, w, atlas, bodyVerts);
}
/** The base shape with the photo's proportions and its cloth. Vertex data are shared with the base, which is kept for as long as this is in use. */
async function dressBase(r: OnBase, bodyVerts: number): Promise<GarmentAsset> {
  const url = baseUrl(r.base.id), base = await acquireGarment(url, bodyVerts).catch((e: unknown) => { releaseGarment(url); throw e; }), atlas = await atlasOf(r.atlas).catch((e: unknown) => { releaseGarment(url); throw e; });
  const weights = r.top ? railWeights(base.parts.map((p) => p.shape), r.top) : r.weights;
  const parts = base.parts.map((p, i): GarmentPart => {
    const source = new BufferGeometry(), { places, morphs } = bakeMorphs(p.shape.base, p.shape.morphs, weights);
    for (const n of ["uv", "uv1", "color", "skinIndex", "skinWeight"]) if (p.source.hasAttribute(n)) source.setAttribute(n, p.source.getAttribute(n));
    source.setAttribute("position", new BufferAttribute(places, 3));
    source.userData.photo = { atlas } satisfies MadeLook;
    if (i === 0) source.addEventListener("dispose", () => { atlas.dispose(); (atlas.image as ImageBitmap).close(); releaseGarment(url); });
    return { ...p, source, look: { hex: p.slot === "rib" ? r.neck : r.hex }, shape: { ...p.shape, base: places, morphs } };
  });
  return { ...base, parts };
}
export function assetFrom(g: MadeGarment, w: Pick<Wearable, "panels" | "base">, atlas: Texture, bodyVerts: number): GarmentAsset {
  if (g.hides.length !== bodyVerts) throw new Error("This shape belongs to another mannequin.");
  const source = new BufferGeometry(), n = g.weld.length, uv1 = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let x = g.uv1[i * 2]; const y = g.uv1[i * 2 + 1];
    if (x < 0) { uv1[i * 2] = uv1[i * 2 + 1] = -1; continue; }
    const back = x >= 1, [l, t, r, b] = back ? w.panels.back : w.panels.front;
    x = back ? 2 - x : x; // seen from behind, the picture frame is mirrored
    uv1[i * 2] = l + (r - l) * x; uv1[i * 2 + 1] = t + (b - t) * y;
  }
  source.setAttribute("position", new BufferAttribute(g.base, 3)); source.setAttribute("uv", new BufferAttribute(g.uv, 2)); source.setAttribute("uv1", new BufferAttribute(uv1, 2)); source.setAttribute("color", new BufferAttribute(g.color, 4, true));
  source.setAttribute("skinIndex", new BufferAttribute(g.skinIndex, 4)); source.setAttribute("skinWeight", new BufferAttribute(g.skinWeight, 4));
  source.userData.photo = { atlas } satisfies MadeLook;
  source.addEventListener("dispose", () => { atlas.dispose(); (atlas.image as ImageBitmap).close(); });
  const part: GarmentPart = { slot: "body", source, look: { hex: w.base }, low: null, shape: { base: g.base, morphs: { hang: g.hang }, bindIdx: g.bindIdx, bindWt: g.bindWt, weld: g.weld, anchor: g.anchor, index: g.index } };
  return { parts: [part], hides: g.hides, covers: g.hides, vertexCount: n, rigid: false };
}
