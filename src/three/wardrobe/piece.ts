import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, Vector3, type MeshPhysicalMaterial } from "three";
import type { GarmentDef, OutfitItem } from "@/contracts";
import type { GarmentPose } from "@/motion/wardrobe";
import { morphWeights } from "../garments";
import { deform, weldedNormals } from "../garments/bind";
import { acquireGarment, releaseGarment, type GarmentAsset } from "../garments/load";
import { createMaterial, dressMaterial, partLook } from "../garments/materials";
import { clothOf, dressMade, PhotoWear, type PictureSize } from "../photo";
import { CLIP_DROP, Hangers, SHOULDER_HOOK } from "./hanger";
import { strike, type Stance } from "./stance";

/** Changes with every exposure, so that a fade made of dots averages to a smooth one. */
export const exposure = { value: 0 };

/** The front piece stands in more light than the ones behind it. */
export const lightOn = (lit: number): number => 0.78 + 0.3 * lit;
/** From this much volume on, the piece has left its hanger. */
export const OFF_HANGER = 0.25;
/** One garment by itself: no skeleton, shaped once, moved by its hook. */
interface Shape { p: Float32Array; n: Float32Array }
export class Piece {
  /** Placed by the scene. */ readonly root = new Group();
  /** Swings about the hook. */ private readonly swing = new Group();
  /** The garment without its hanger. */ readonly cloth = new Group();
  private readonly hanger: Group;
  /** In the space of `root`. */ readonly box = new Box3();
  readonly size = new Vector3();
  shown = 0;
  item: OutfitItem | null = null;
  private asset: GarmentAsset | null = null;
  private parts: { mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>; index: number }[] = [];
  private shape = "";
  private worn = "";
  private readonly photo: PhotoWear;
  /** Pictures for close range, or the smaller ones. */ private near: PictureSize = "far";
  private gone = false;
  private warm = false;
  private shiny = true;
  private dressed: Promise<unknown> = Promise.resolve();
  private trimmed = false;
  /** 0: flat on its hanger. 1: as full as when it is worn. */ private volume = 0;
  /** Both shapes and their boxes, kept only while the piece is not flat. */
  private both: { parts: { flat: Shape; full: Shape }[]; flat: Box3; full: Box3 } | null = null;
  private readonly u = { hem: { value: 0 }, sleeve: { value: 0 }, light: { value: 1 }, fade: { value: 0 }, along: { value: new Vector3(1, 0, 0) }, top: { value: 1.38 } };

  constructor(readonly def: GarmentDef & { glb: string }, readonly hanging: boolean, hangers: Hangers, private readonly anisotropy: number, private readonly changed: () => void,
    /** Bent into this stance. "ground" keeps the floor of the body as its origin. */ private readonly stance?: { bones: Stance; ground: boolean }) {
    this.photo = new PhotoWear(def.id, anisotropy);
    this.hanger = hangers.make(def.slot === "bottom" ? "clips" : "shoulders");
    this.hanger.visible = false; this.root.visible = false;
    this.root.add(this.swing); this.swing.add(this.cloth, this.hanger);
  }

  private inject(m: MeshPhysicalMaterial): void {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uHem: this.u.hem, uSleeve: this.u.sleeve, uLit: this.u.light, uFade: this.u.fade, uAlong: this.u.along, uTop: this.u.top, uShot: exposure });
      s.vertexShader = `uniform float uHem, uSleeve, uTop; uniform vec3 uAlong;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        float low = max(0.0, uTop - position.y); transformed += uAlong * (abs(position.x) > 0.27 ? uSleeve : uHem) * low * low;`);
      s.fragmentShader = `uniform float uLit, uFade, uShot;\n${s.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
        if (uFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uShot * 0.618034) >= uFade) discard;
        diffuseColor.rgb *= uLit;`);
    };
    m.customProgramCacheKey = () => "wardrobe-piece";
  }

  /** warm: prepares it for the graphics chip before it is shown. */
  async load(bodyVerts: number, warm?: (o: Group) => Promise<void>): Promise<void> {
    const asset = await acquireGarment(this.def.glb, bodyVerts);
    if (this.gone) { releaseGarment(this.def.glb); return; }
    this.asset = asset;
    asset.parts.forEach((part, index) => {
      const g = new BufferGeometry(), n = part.shape.base.length;
      for (const a of ["uv", "uv1", "color"]) if (part.source.hasAttribute(a)) g.setAttribute(a, part.source.getAttribute(a));
      g.setAttribute("position", new BufferAttribute(new Float32Array(n), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(n), 3));
      g.setIndex(new BufferAttribute(Uint32Array.from(part.shape.index), 1));
      const m = createMaterial(part.slot), mesh = new Mesh(g, m);
      this.inject(m); dressMade(m, part);
      mesh.castShadow = part.slot !== "stitch"; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.cloth.add(mesh); this.parts.push({ mesh, index });
    });
    if (this.item) this.wear(this.item);
    await this.dressed;
    if (this.gone) return;
    // It appears a little later if this takes long, never not at all.
    await Promise.race([warm?.(this.root), new Promise((r) => setTimeout(r, 600))]);
    this.warm = true; this.changed();
  }
  get ready(): boolean { return this.warm; }

  /** Shoes under trousers: leaves out what is up inside the leg, whatever the shoe, so that nothing comes through the cloth. */
  trim(over: Piece): void {
    if (this.trimmed || !this.asset || !over.asset) return;
    this.trimmed = true;
    const top = over.box.min.y + 0.075;
    for (const { mesh, index } of this.parts) {
      const all = this.asset.parts[index].shape.index, p = mesh.geometry.attributes.position, keep: number[] = [];
      for (let i = 0; i < all.length; i += 3) if (Math.min(p.getY(all[i]), p.getY(all[i + 1]), p.getY(all[i + 2])) < top) keep.push(all[i], all[i + 1], all[i + 2]);
      mesh.geometry.setIndex(keep);
    }
  }
  /** Colour, fit and controls as they would be worn. */
  wear(item: OutfitItem): void {
    this.item = item;
    if (!this.asset) return;
    const cloth = this.def.photo ? undefined : clothOf(item), worn = JSON.stringify([item, cloth?.photoCloth?.base]);
    void this.photo.set(this.parts.map((p) => p.mesh.material), cloth, this.near).then((fresh) => { if (fresh) this.changed(); }, (e: unknown) => console.warn("A photo of a garment could not be shown.", e));
    if (worn === this.worn) return;
    this.worn = worn;
    const { tuck: _, ...controls } = item.controls; void _;
    const weights = { ...morphWeights(item.fit, controls), hang: this.hanging ? 1 : 0 }, shape = JSON.stringify(weights);
    if (shape !== this.shape) { this.shape = shape; this.form(this.asset, weights); }
    const color = cloth?.photoCloth?.base ?? item.hex ?? (this.def.colors.find((c) => c.id === item.colorId) ?? this.def.colors[0]).hex;
    const { parts } = this.asset;
    this.dressed = Promise.all(this.parts.map(({ mesh, index }) => dressMaterial(mesh.material, partLook(parts[index].slot, { fabric: item.fabric, hex: color }, parts[index].look), this.anisotropy)))
      .then(() => { this.finish(true); this.changed(); });
  }
  /** Without gloss a piece is cheaper to light. Compiles shaders, so call it with another value only while nothing moves. */
  gloss(on: boolean): void { if (on !== this.shiny) { this.shiny = on; this.finish(false); this.changed(); } }
  /** fresh: the materials have just got their full finish. */
  private finish(fresh: boolean): void {
    for (const { mesh: { material: m } } of this.parts) {
      if (fresh) m.userData.full = [m.clearcoat, m.sheen];
      const [coat, sheen] = this.shiny ? (m.userData.full as [number, number] | undefined) ?? [m.clearcoat, m.sheen] : [0, 0];
      m.clearcoat = coat; m.sheen = sheen;
    }
  }
  /** Sharper pictures while the piece is looked at closely. */
  look(near: boolean): void {
    const size = near ? "near" : "far";
    if (size === this.near) return;
    this.near = size;
    if (this.item) this.wear(this.item);
  }
  /** The points of every part for these weights, and the box around them all. */
  private shapes(asset: GarmentAsset, weights: Record<string, number>, into: Shape[]): Box3 {
    let cloth = 0;
    for (const { shape } of asset.parts) for (let i = 0; i < shape.anchor.length; i++) cloth = Math.max(cloth, shape.anchor[i] + 1);
    const still = new Float32Array(cloth * 3), all = new Box3();
    this.parts.forEach(({ index }, k) => {
      const { shape } = asset.parts[index], { p, n } = into[k];
      let weld = 0;
      for (let i = 0; i < shape.weld.length; i++) weld = Math.max(weld, shape.weld[i] + 1);
      deform(shape, weights, still, p);
      if (this.stance) strike(p, asset.parts[index].source, this.stance.bones);
      if (this.def.slot === "shoes" && !this.stance) {
        // Feet stand apart, a pair on show stands together.
        let inner = Infinity;
        for (let i = 0; i < p.length; i += 3) inner = Math.min(inner, Math.abs(p[i]));
        for (let i = 0; i < p.length; i += 3) p[i] -= Math.sign(p[i]) * (inner - 0.012);
      }
      weldedNormals(p, shape.index, shape.weld, new Float32Array(weld * 3), n);
      all.union(new Box3().setFromBufferAttribute(new BufferAttribute(p, 3)));
    });
    return all;
  }
  private live(k: number): Shape { const { position: p, normal: n } = this.parts[k].mesh.geometry.attributes; return { p: p.array as Float32Array, n: n.array as Float32Array }; }
  private upload(): void { for (const { mesh } of this.parts) mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.normal.needsUpdate = true; }
  private form(asset: GarmentAsset, weights: Record<string, number>): void {
    const full = this.volume; this.volume = 0; this.both = null;
    const all = this.shapes(asset, weights, this.parts.map((_, k) => this.live(k)));
    this.upload();
    const mid = all.getCenter(new Vector3());
    // Hanging: the hook is the origin. Floating: the middle of the garment is.
    const hook = this.def.slot === "bottom" ? all.max.y + CLIP_DROP - 0.02 : SHOULDER_HOOK;
    if (this.stance?.ground) this.cloth.position.set(0, (this.def.lift ?? 0) / 100, 0);
    else this.cloth.position.set(this.hanging ? 0 : -mid.x, this.hanging ? -hook : -mid.y, this.hanging ? (this.def.slot === "bottom" ? -mid.z : 0) : -mid.z);
    this.u.top.value = this.def.slot === "bottom" ? all.max.y : 1.38;
    this.hanger.visible = this.hanging;
    this.box.copy(all).translate(this.cloth.position); all.getSize(this.size);
    if (full > 0) this.fill(full);
  }
  /** Between flat on the hanger (0) and its full volume (1). Costs nothing while the value stays the same. */
  fill(v: number): void {
    if (!this.hanging || v === this.volume || !this.asset || !this.item || !this.shape) return;
    if (!this.both) {
      const parts = this.parts.map((_, k) => { const { p, n } = this.live(k); return { flat: { p: p.slice(), n: n.slice() }, full: { p: new Float32Array(p.length), n: new Float32Array(n.length) } }; });
      const full = this.shapes(this.asset, { ...(JSON.parse(this.shape) as Record<string, number>), hang: 0 }, parts.map((x) => x.full)).translate(this.cloth.position);
      this.both = { parts, flat: this.box.clone(), full };
    }
    const { parts, flat, full } = this.both;
    parts.forEach((x, k) => {
      const now = this.live(k);
      for (const a of ["p", "n"] as const) { const o = now[a], f = x.flat[a], g = x.full[a]; for (let i = 0; i < o.length; i++) o[i] = f[i] + (g[i] - f[i]) * v; }
    });
    this.upload();
    this.box.min.lerpVectors(flat.min, full.min, v); this.box.max.lerpVectors(flat.max, full.max, v); this.box.getSize(this.size);
    this.volume = v;
    if (v === 0) this.both = null;
  }

  /** lit: 0 resting, 1 selected. more: exposure against the rest of the studio. */
  pose(p: Pick<GarmentPose, "roll" | "twist" | "hem" | "sleeve">, yaw: number, lit: number, fade: number, more = 1): void {
    this.root.rotation.y = yaw; Hangers.swivel(this.hanger, yaw + p.twist); this.swing.rotation.set(0, p.twist, p.roll);
    this.u.hem.value = p.hem; this.u.sleeve.value = p.sleeve; this.u.along.value.set(Math.cos(yaw), 0, Math.sin(yaw));
    this.u.light.value = lightOn(lit) * more; this.u.fade.value = fade;
    this.root.visible = this.ready && fade > 0.004;
    this.hanger.visible = this.hanging && fade > 0.5 && this.volume < OFF_HANGER;
    for (const { mesh } of this.parts) mesh.castShadow = fade > 0.5 && mesh.material.name !== "stitch";
  }
  dispose(): void {
    this.gone = true; this.photo.dispose(); this.root.removeFromParent();
    for (const { mesh } of this.parts) { mesh.geometry.dispose(); mesh.material.dispose(); }
    if (this.asset) releaseGarment(this.def.glb);
  }
}
