import { BufferAttribute, BufferGeometry, Group, Matrix4, type MeshPhysicalMaterial, SkinnedMesh } from "three";
import type { FitId, GarmentDef, OutfitItem } from "@/contracts";
import { getGarments } from "@/state/garments";
import type { FigureBody, Wardrobe, WardrobeOptions } from "../types";
import { layerOf, placeOf } from "@/lib/outfit";
import { buildCloth, clearOfBody, clothDisplacement, coveredAbove, deform, evenly, joinNormals, push, seamsOf, visibleIndex, weldedNormals, type Cloth, type Seams } from "./bind";
import { acquireGarment, releaseGarment, type GarmentAsset } from "./load";
import { GAP, GAP_THICK, markUnder, settle } from "./settle";
import { clothOf as pictureOf, dressMade, PhotoWear } from "../photo";
import { clearOfPose, poseSkin, type PosedSkin, type Skinning } from "./posed";
import { fromEdge, sleeveCovers, wellInside, withoutMarked } from "./under";
import { armBonesOf, armShare, keepSleeves, sleeveShare } from "./sleeves";
import { createMaterial, dressMaterial, partLook } from "./materials";

const FADE_MS = 280;
const LAYER_GAP = 0.0012;
/** Layers are fitted to each other again this long after the last change of the body. Until then they keep the distance they had. */
const SETTLE_MS = 150;

interface Piece { mesh: SkinnedMesh; material: MeshPhysicalMaterial; part: GarmentAsset["parts"][number]; scratch: Float32Array; /** Faces that are drawn unless cloth above lies close over them. */ open?: Uint32Array; /** Per vertex, see sleeves.ts. */ sleeve: Float32Array | null; undraped?: Float32Array }
interface Worn {
  def: GarmentDef & { glb: string }; item: OutfitItem; asset: GarmentAsset; group: Group; pieces: Piece[]; cloth: Cloth; seams: Seams; photo: PhotoWear; /** Piece and vertex where each cloth vertex is found. */ rep: Int32Array; /** How far the arm carries it, 0..1. */ arm: Float32Array; /** The bones that carry it. */ skin: Skinning; /** How far in from the edges of the garment it lies, known once something is worn under it. */ far?: Float32Array; moved: Float32Array; spare: Float32Array; /** How far each cloth vertex gave way to the layers above, last time that was worked out. */ give: Float32Array | null;
  layer: number; weights: Record<string, number>; opacity: number; leaving: boolean;
}

/** Every morph a garment item asks for, by target name. */
export function morphWeights(fit: FitId, controls: Readonly<Record<string, number>>): Record<string, number> {
  return { ...controls, ...(fit === "regular" ? {} : { [`fit_${fit}`]: 1 }) };
}
/** A tucked top goes under the trousers, so it drops below every bottom (layer 3 and up). */
export function effectiveLayer(def: GarmentDef, item: OutfitItem): number {
  const layer = layerOf(item, def);
  return def.slot === "top" && (item.controls.tuck ?? 0) > 0.5 ? Math.min(layer, 2) : layer;
}

export function createWardrobe(body: FigureBody, o: WardrobeOptions): Wardrobe {
  const group = new Group(), worn = new Map<string, Worn>(), /** Built, but something of it still loads. */ made = new Map<string, Worn>(), leaving = new Set<Worn>(), count = body.rest.length / 3;
  const hidden = new Uint8Array(count), identity = new Matrix4(), armBones = armBonesOf(body.skeleton.bones.map((b) => b.name));
  let alone: string | null = null, run = 0, lift = 0, frame = 0, last = 0, disposed = false, later: ReturnType<typeof setTimeout> | undefined;

  /** Shapes everything that is worn, then lets each layer give way to the ones above it. */
  function shapeAll(): void {
    clearTimeout(later); feelSkin();
    for (const w of worn.values()) { w.give = null; draw(w, null); }
    for (const w of worn.values()) shape(w);
    for (const w of leaving) shape(w);
    const joint = (name: string) => { const i = body.skeleton.bones.findIndex((b) => b.name === name); return body.joints.subarray(i * 3, i * 3 + 3); };
    const soft = [...worn.values()].filter((w) => !w.asset.rigid && w.opacity === 1 && w.weights.hang !== 1).sort((a, b) => b.layer - a.layer);
    // A long cuff hides a watch. Hard things cannot give way like cloth, so it is not drawn then.
    for (const w of worn.values()) if (w.def.zone === "wrist" && w.def.id !== alone) {
      const at = gather(w, "position"), side = at.reduce((s, x, i) => (i % 3 === 0 && x < 5 ? s + x : s), 0) > 0 ? "l" : "r";
      if (soft.some((over) => over.layer > w.layer && sleeveCovers(at, gather(over, "position"), over.arm, joint(`lowerarm_${side}`), joint(`hand_${side}`)))) draw(w, new Uint8Array(w.arm.length).fill(1));
    }
    for (let i = 1; i < soft.length; i++) {
      const w = soft[i], places = gather(w, "position"), rest = places.slice(), spare = new Float32Array(places.length);
      let moved = false;
      for (const over of soft.slice(0, i)) if (over.layer > w.layer) moved = settle(places, gather(over, "position", true), gather(over, "normal"), spare, w.cloth, over.def.slot === "outerwear" ? GAP_THICK : GAP, { inner: w.arm, outer: over.arm }) || moved;
      const under = new Uint8Array(w.arm.length);
      if (w.def.id !== alone) for (const over of soft.slice(0, i)) if (over.layer > w.layer) {
        const far = (over.far ??= fromEdge(gather(over, "position"), over.pieces.map((p) => p.part.shape), over.cloth));
        markUnder(places, gather(over, "position", true), (v) => wellInside(far, v), { inner: w.arm, outer: over.arm }, under);
      }
      draw(w, under);
      if (!moved) continue;
      w.give = places.map((x, k) => x - rest[k]);
      shift(w, w.give);
    }
    outOfSkin(soft);
  }
  /** Moves the cloth of a garment, with all that rides on it. */
  function shift(w: Worn, by: Float32Array): void {
    for (const { mesh, part, scratch } of w.pieces) {
      const pos = mesh.geometry.getAttribute("position").array as Float32Array, nor = mesh.geometry.getAttribute("normal").array as Float32Array, anchor = part.shape.anchor;
      for (let v = 0; v < anchor.length; v++) for (let k = 0; k < 3; k++) pos[v * 3 + k] += by[anchor[v] * 3 + k];
      weldedNormals(pos, mesh.geometry.index?.array ?? part.shape.index, part.shape.weld, scratch, nor);
      mesh.geometry.getAttribute("position").needsUpdate = mesh.geometry.getAttribute("normal").needsUpdate = true;
    }
    join(w);
  }
  /** In the pose no skin that is drawn comes through the cloth over it. */
  function outOfSkin(soft: readonly Worn[]): void {
    const { skinIndex, skinWeight, skeleton } = body;
    if (!skinIndex || !skinWeight || !soft.length) return;
    skeleton.bones[0]?.updateWorldMatrix(true, true); skeleton.update();
    // From the rest pose to the world and back into the space of the figure, where the clothes are.
    const home = new Matrix4().copy(group.matrixWorld).invert(), m = new Matrix4(), bones = new Float32Array(skeleton.bones.length * 16);
    skeleton.bones.forEach((_, i) => m.fromArray(skeleton.boneMatrices!, i * 16).premultiply(home).toArray(bones, i * 16));
    const normals = new Float32Array(count * 3); weldedNormals(body.rest, body.triangles, skinWeld, new Float32Array(count * 3), normals);
    const posed: PosedSkin = poseSkin(body.rest, body.triangles, { index: skinIndex, weight: skinWeight }, bones);
    for (const w of soft) {
      const by = clearOfPose(w.cloth, gather(w, "position"), w.skin, bones, { rest: body.rest, normals, hidden }, posed);
      if (!by) continue;
      w.give = w.give ? w.give.map((x, k) => x + by[k]) : by;
      shift(w, by);
    }
  }
  /** Which faces of a garment are drawn: those the layers above leave open, less the marked cloth. */
  function draw(w: Worn, marked: Uint8Array | null): void {
    for (const { mesh, part, open } of w.pieces) {
      const index = marked ? withoutMarked(open ?? part.shape.index, part.shape.anchor, marked) : open ?? Uint32Array.from(part.shape.index), had = mesh.geometry.index?.array;
      if (had?.length !== index.length || index.some((x, i) => x !== had[i])) mesh.geometry.setIndex(new BufferAttribute(index, 1));
    }
  }
  const join = (w: Worn) => { if (w.seams.id.length) joinNormals(w.seams, w.pieces.map((p) => p.scratch), w.pieces.map((p) => p.mesh.geometry.getAttribute("normal").array as Float32Array)); };
  /** Runs on every frame while a measurement is dragged, so the costly fitting of the layers waits for the end. */
  function follow(): void {
    feelSkin();
    for (const w of worn.values()) shape(w);
    for (const w of leaving) shape(w);
    clearTimeout(later);
    if (worn.size > 1) later = setTimeout(() => { shapeAll(); o.invalidate(); }, SETTLE_MS);
  }
  /** Normals of the skin for the current measurements, or null while the body is the base mannequin. */
  let skin: Float32Array | null = null;
  const skinWeld = Uint32Array.from({ length: count }, (_, i) => i);
  function feelSkin(): void {
    if (!body.delta.some((x) => x !== 0)) { skin = null; return; }
    skin ??= new Float32Array(count * 3);
    weldedNormals(body.rest, body.triangles, skinWeld, new Float32Array(count * 3), skin);
  }
  /** Where the cloth lies on the base mannequin with the morphs that are on, 9 where nothing is. */
  function restPlaces(w: Worn): Float32Array {
    const n = w.rep.length / 2, was = new Float32Array(n * 3).fill(9);
    for (let i = 0; i < n; i++) {
      const p = w.rep[i * 2], q = w.rep[i * 2 + 1] * 3;
      if (p < 0) continue;
      const { base, morphs } = w.asset.parts[p].shape;
      for (let k = 0; k < 3; k++) {
        let x = base[q + k];
        for (const name in w.weights) if (w.weights[name] && morphs[name]) x += w.weights[name] * morphs[name][q + k];
        was[i * 3 + k] = x;
      }
    }
    return was;
  }
  function shape(w: Worn): void {
    clothDisplacement(w.cloth, body.delta, w.moved, w.spare);
    if (w.asset.rigid && skin) evenly(restPlaces(w), w.moved);
    if (skin && !w.asset.rigid && w.weights.hang !== 1) {
      const was = restPlaces(w), at = was.map((x, k) => x + w.moved[k]);
      clearOfBody(w.cloth, was, at, w.moved, { rest: body.rest, delta: body.delta, normals: skin });
    }
    const places = w.pieces.map(({ mesh, part }) => {
      const pos = mesh.geometry.getAttribute("position").array as Float32Array;
      deform(part.shape, w.weights, w.moved, pos);
      return pos;
    });
    if (body.drape) {
      const sleeved = w.def.slot === "top" || w.def.slot === "outerwear";
      if (sleeved) w.pieces.forEach((p, i) => p.sleeve && (p.undraped ??= new Float32Array(places[i].length)).set(places[i]));
      body.drape(w.def.slot, places); // needs all parts together, to find the hem
      if (sleeved) w.pieces.forEach((p, i) => p.undraped && keepSleeves(places[i], p.undraped, p.sleeve));
    }
    const { give } = w;
    for (const { mesh, part, scratch } of w.pieces) {
      const p = mesh.geometry.getAttribute("position") as BufferAttribute, n = mesh.geometry.getAttribute("normal") as BufferAttribute;
      const pos = p.array as Float32Array, nor = n.array as Float32Array, { anchor } = part.shape;
      if (give) for (let v = 0; v < anchor.length; v++) for (let k = 0; k < 3; k++) pos[v * 3 + k] += give[anchor[v] * 3 + k];
      weldedNormals(pos, mesh.geometry.index?.array ?? part.shape.index, part.shape.weld, scratch, nor);
      p.needsUpdate = true; n.needsUpdate = true;
    }
    join(w);
    if (!w.asset.rigid) for (const { mesh } of w.pieces) push(mesh.geometry.getAttribute("position").array as Float32Array, mesh.geometry.getAttribute("normal").array as Float32Array, w.layer * LAYER_GAP);
  }

  function build(def: Worn["def"], item: OutfitItem, asset: GarmentAsset): Worn {
    const g = new Group();
    g.name = def.id; g.userData.garmentId = def.id;
    const pieces = asset.parts.map((part): Piece => {
      const geo = new BufferGeometry(), n = part.shape.base.length;
      for (const a of ["uv", "uv1", "color", "skinIndex", "skinWeight"]) if (part.source.hasAttribute(a)) geo.setAttribute(a, part.source.getAttribute(a));
      geo.setAttribute("position", new BufferAttribute(new Float32Array(n), 3));
      geo.setAttribute("normal", new BufferAttribute(new Float32Array(n), 3));
      geo.setIndex(new BufferAttribute(Uint32Array.from(part.shape.index), 1));
      const material = createMaterial(part.slot), mesh = new SkinnedMesh(geo, material);
      dressMade(material, part);
      mesh.bind(body.skeleton, identity); mesh.bindMode = "attached";
      mesh.frustumCulled = false; mesh.castShadow = part.slot !== "stitch"; mesh.receiveShadow = true; mesh.userData.garmentId = def.id;
      g.add(mesh);
      return { mesh, material, part, sleeve: sleeveShare(part.source, armBones), scratch: new Float32Array(weldCount(part.shape.weld) * 3) };
    });
    const cloth = clothOf(asset, body), size = cloth.loose.length * 3, rep = representatives(asset, cloth.loose.length), shares = asset.parts.map((p) => armShare(p.source, armBones));
    return { def, item, asset, group: g, pieces, cloth, seams: seamsOf(asset.parts.map((p) => p.shape)), photo: new PhotoWear(def.id, o.anisotropy), rep, skin: skinningOf(asset, rep), arm: Float32Array.from({ length: cloth.loose.length }, (_, i) => (rep[i * 2] < 0 ? 0 : shares[rep[i * 2]]?.[rep[i * 2 + 1]] ?? 0)), moved: new Float32Array(size), spare: new Float32Array(size), give: null, layer: def.layer, weights: {}, opacity: 1, leaving: false };
  }

  function drop(w: Worn): void {
    group.remove(w.group); w.photo.dispose();
    for (const p of w.pieces) { p.mesh.geometry.dispose(); p.material.dispose(); }
    releaseGarment(w.def.glb);
  }

  /** What a garment covers now. A hem lifted by a hand in the pocket lays bare what is under it. */
  function mask(w: Worn, kind: "hides" | "covers"): Uint8Array | null {
    const h = w.opacity === 1 ? w.asset[kind] : null, bare = body.exposed;
    return h && bare && (w.def.slot === "top" || w.def.slot === "outerwear") ? h.map((x, v) => (bare[v] ? 0 : x)) : h;
  }
  /** Which solid garments lie over each other now. */
  const signature = () => [...worn.values()].filter((w) => w.opacity === 1).map((w) => `${w.def.id}:${w.layer}`).join();
  let layered = "";
  function occlude(): void {
    const now = [...worn.values()], skins = now.map((w) => ({ layer: w.layer, hides: mask(w, "hides") })), covers = now.map((w) => ({ layer: w.layer, hides: mask(w, "covers") }));
    let reshape = false;
    const skin = coveredAbove(skins, -1, count), skinChanged = skin.some((x, v) => x !== hidden[v]), stood = lift;
    hidden.set(skin);
    for (const w of now) {
      let changed = false;
      const covered = w.def.id === alone ? new Uint8Array(count) : coveredAbove(covers, w.layer, count);
      for (const p of w.pieces) {
        const index = visibleIndex(p.part.shape, covered), had = p.open;
        if (had?.length === index.length && index.every((x, i) => x === had[i])) continue;
        p.open = index; p.mesh.geometry.setIndex(new BufferAttribute(index, 1));
        changed = true;
      }
      reshape ||= changed; // normals come from the visible faces
    }
    const order = signature();
    if (reshape || layered !== order) shapeAll();
    layered = order;
    lift = Math.max(0, ...now.map((w) => (w.def.lift ?? 0) / 100));
    if (skinChanged || lift !== stood) o.onHidden();
  }

  function setOpacity(w: Worn, x: number): void {
    w.opacity = x;
    for (const { material } of w.pieces) {
      const glass = typeof material.userData.glass === "number" ? material.userData.glass : 1, t = x * glass < 1;
      if (material.transparent !== t) { material.transparent = t; material.needsUpdate = true; }
      material.opacity = x * glass;
    }
  }
  function tick(now: number): void {
    frame = 0;
    // A frame is stamped with its start, which can lie before the moment the fade was asked for.
    const step = Math.max(0, Math.min(50, now - last)) / FADE_MS;
    last = now;
    let busy = false, settled = false;
    for (const w of worn.values()) if (w.opacity < 1) {
      setOpacity(w, Math.min(1, w.opacity + step));
      if (w.opacity < 1) busy = true; else settled = true;
    }
    for (const w of leaving) {
      setOpacity(w, w.opacity - step);
      if (w.opacity <= 0) { leaving.delete(w); drop(w); } else busy = true;
    }
    if (settled) occlude(); // skin is removed only once the new garment is solid
    o.invalidate();
    if (busy && !frame && !disposed) frame = requestAnimationFrame(tick); // keeps `last`, so the time this frame took counts too
    arrive();
  }
  const waiting: (() => void)[] = [];
  /** Lets go of everyone who waits for `solid`, once it is true. */
  function arrive(): void { if (disposed || [...worn.values()].every((w) => w.opacity === 1)) for (const f of waiting.splice(0)) f(); }
  const solid = () => new Promise<void>((ok) => { waiting.push(ok); arrive(); });
  function animate(): void { if (!frame && !disposed) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  /** Styles a garment. Says whether its shape changed, and when its colours and pictures are there. */
  function dress(w: Worn, item: OutfitItem, thick: boolean): { moved: boolean; looks: Promise<unknown> } {
    const { def, asset } = w, looks: Promise<unknown>[] = [];
    const weights = { ...morphWeights(item.fit, item.controls), ...(thick && asset.parts.some((p) => "over" in p.shape.morphs) ? { over: 1 } : {}) }, layer = effectiveLayer(def, item);
    const moved = JSON.stringify(weights) !== JSON.stringify(w.weights) || layer !== w.layer;
    w.item = item; w.weights = weights; w.layer = layer;
    // A piece made from its own photo has everything in that picture already.
    const cloth = def.photo ? undefined : pictureOf(item), thread = !cloth?.photoCloth;
    for (const p of w.pieces) if (p.part.slot === "stitch" || p.part.slot === "button") p.mesh.visible = thread; // the photo shows them too
    looks.push(w.photo.set(w.pieces.map((p) => p.material), cloth, "near").catch((e: unknown) => console.warn(`A photo of ${def.id} could not be shown.`, e)));
    const color = cloth?.photoCloth?.base ?? item.hex ?? (def.colors.find((c) => c.id === item.colorId) ?? def.colors.find((c) => c.id === def.defaultColor) ?? def.colors[0]).hex;
    for (const p of w.pieces) looks.push(dressMaterial(p.material, partLook(p.part.slot, { fabric: item.fabric, hex: color }, p.part.look), o.anisotropy)
      .catch((e: unknown) => console.warn(`The fabric of ${def.id} could not be shown.`, e))); // plain cloth is better than none
    return { moved, looks: Promise.all(looks) };
  }

  /** Every garment comes as soon as it is ready itself. What it replaces stays until then; what is only taken off goes at once. */
  async function update(items: readonly OutfitItem[]): Promise<void> {
    const mine = ++run, { byId } = await getGarments(), current = () => mine === run && !disposed;
    if (!current()) return;
    const asked = items.flatMap((item) => { const def = byId[item.garmentId]; return def?.glb ? [{ item, def: { ...def, glb: def.glb } }] : []; });
    const files = new Map(asked.map(({ def }) => [def.id, def.glb])), listed = (w: Worn) => files.get(w.def.id) === w.def.glb;
    // a strap lies wider when it is worn over thick clothes
    const thick = asked.some(({ def }) => def.slot === "outerwear" || /hood|sweat/.test(def.type));
    const coming = new Map<string, string>(), ready: Worn[] = [], failed: string[] = [];
    let due: ReturnType<typeof setTimeout> | undefined;

    const show = (): void => {
      clearTimeout(due); due = undefined;
      if (!current()) return;
      const first = worn.size + leaving.size === 0;
      const retire = (w: Worn) => { worn.delete(w.def.id); if (o.reducedMotion) drop(w); else leaving.add(w); };
      for (const w of ready.splice(0)) {
        const id = w.def.id, old = worn.get(id);
        if (old) retire(old);
        made.delete(id); coming.delete(id); worn.set(id, w); group.add(w.group);
        setOpacity(w, first || o.reducedMotion ? 1 : 0);
        layered = "";
      }
      const places = new Set(coming.values());
      for (const w of [...worn.values()]) if (!listed(w) && !places.has(placeOf(w.def))) retire(w);
      for (const w of [...made.values()]) if (!listed(w)) { made.delete(w.def.id); drop(w); }
      occlude();
      if (leaving.size || [...worn.values()].some((w) => w.opacity < 1)) animate();
      o.invalidate();
    };
    /** Those that are ready together come together. */
    const soon = () => { due ??= setTimeout(show, 0); };

    const looks: Promise<unknown>[] = [], fresh: typeof asked = [];
    for (const { item, def } of asked) {
      const held = worn.get(def.id);
      if (!held || !listed(held)) { fresh.push({ item, def }); coming.set(def.id, placeOf(def)); continue; }
      const now = dress(held, item, thick);
      if (now.moved) layered = "";
      looks.push(now.looks);
    }
    show();
    await Promise.all([...looks, ...fresh.map(async ({ item, def }) => {
      let w = made.get(def.id);
      if (!w) {
        try {
          const asset = await acquireGarment(def.glb, count);
          if (!current()) { releaseGarment(def.glb); return; }
          made.set(def.id, w = build(def, item, asset));
        } catch (e) {
          failed.push(def.name); console.error(`Could not load ${def.id}`, e);
          coming.delete(def.id); soon();
          return;
        }
      }
      await dress(w, item, thick).looks;
      if (current()) { ready.push(w); soon(); }
    })]);
    if (!current()) return;
    if (due !== undefined) show();
    o.invalidate();
    await solid();
    if (failed.length) throw new Error(`Could not load ${failed.join(", ")}`);
  }

  return {
    group, hidden, update,
    get lift() { return lift; },
    isolate(id) { if (id !== alone) { alone = id; layered = ""; occlude(); o.invalidate(); } },
    bodyChanged: follow,
    poseChanged() {
      layered = ""; // shape again even if nothing is newly covered
      occlude();
    },
    dispose() {
      disposed = true; run++;
      cancelAnimationFrame(frame); clearTimeout(later);
      for (const w of [...worn.values(), ...made.values(), ...leaving]) drop(w);
      worn.clear(); made.clear(); leaving.clear(); arrive();
    },
  };
}

const cloths = new WeakMap<GarmentAsset, Cloth>();
/** The mannequin mesh is the same for every figure, so each garment needs its cloth graph once. */
function clothOf(asset: GarmentAsset, body: FigureBody): Cloth {
  let c = cloths.get(asset);
  if (!c) cloths.set(asset, c = buildCloth(asset.parts, body.rest.map((x, i) => x - body.delta[i]), asset.rigid));
  return c;
}

function skinningOf(asset: GarmentAsset, rep: Int32Array): Skinning {
  const index = new Uint16Array(rep.length * 2), weight = new Float32Array(rep.length * 2), from = asset.parts.map((p) => [p.source.getAttribute("skinIndex"), p.source.getAttribute("skinWeight")] as const);
  for (let i = 0; i < rep.length / 2; i++) {
    const [a, b] = from[rep[i * 2]] ?? [];
    if (a && b) for (let k = 0; k < 4; k++) { index[i * 4 + k] = a.getComponent(rep[i * 2 + 1], k); weight[i * 4 + k] = b.getComponent(rep[i * 2 + 1], k); }
  }
  return { index, weight };
}

function representatives(asset: GarmentAsset, n: number): Int32Array {
  const rep = new Int32Array(n * 2).fill(-1);
  asset.parts.forEach(({ shape: s }, p) => {
    for (let v = 0; v < s.anchor.length; v++) {
      const a = s.anchor[v] * 2;
      if (rep[a] < 0 && s.weld[v] === s.anchor[v]) { rep[a] = p; rep[a + 1] = v; }
    }
  });
  return rep;
}
/**
 * Positions or normals of the cloth itself, without the seams, stitches and hardware that ride on it. Cloth that is not there lies far away.
 * shell leaves out cloth that folds over, such as a collar: its normals point at the layer below.
 */
function gather(w: Worn, name: "position" | "normal", shell = false): Float32Array {
  const n = w.rep.length / 2, out = new Float32Array(n * 3).fill(name === "position" ? 9 : 0), from = w.pieces.map((p) => p.mesh.geometry.getAttribute(name).array);
  const color = w.pieces.map((p) => { const c = p.part.source.getAttribute("color"); return shell && c?.itemSize === 4 ? c : null; });
  for (let i = 0; i < n; i++) {
    const p = w.rep[i * 2], v = w.rep[i * 2 + 1];
    if (p < 0 || (color[p]?.getW(v) ?? 1) < 0.5) continue;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = from[p][v * 3 + k];
  }
  return out;
}

function weldCount(weld: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < weld.length; i++) if (weld[i] > m) m = weld[i];
  return m + 1;
}
