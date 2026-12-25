import type { MeshPhysicalMaterial } from "three";
import type { BlobRef } from "@/contracts";
import { loadTemplate } from "@/ai/fit/template";
import { useLibrary } from "@/state/library";
import { stageCloth, useShop, type StageCloth } from "@/state/shop";
import { createBudget, PRIORITY, type Lease, type Pool } from "../quality";
import { dressPhoto, type ClothPicture } from "./cloth";
import type { PhotoPanels } from "./place";
import { createPictures, pictureKey, type Picture, type PictureSize } from "./textures";

type Item = Parameters<typeof stageCloth>[0][number];
/** The person's own pictures of this piece, whoever draws it: mannequin, rail, furniture or a saved picture. */
export const clothOf = (item: Item): StageCloth | undefined => stageCloth([item], useLibrary.getState().closet, useShop.getState().jobs)[item.garmentId];
/** Tells when a photo or print may have changed. Returns how to stop. */
export function onCloth(changed: () => void): () => void {
  const a = useLibrary.subscribe((s, was) => { if (s.closet !== was.closet) changed(); }), b = useShop.subscribe((s, was) => { if (s.jobs !== was.jobs) changed(); });
  return () => { a(); b(); };
}

/** Pictures of all pieces share this much memory, besides what is in use. */
export const pictureBudget = createBudget(64e6);
let pool: Pool<Picture> | undefined;

const layouts = new Map<string, Promise<PhotoPanels | null>>();
/** Where front and back lie in the atlas of this garment. null: it has no photo layout yet. */
function panelsOf(garmentId: string): Promise<PhotoPanels | null> {
  let p = layouts.get(garmentId);
  if (!p) {
    p = loadTemplate(garmentId).then((t) => {
      const { front, back } = t?.panels ?? {};
      return front ? { front, back: back ?? front } : null;
    });
    layouts.set(garmentId, p);
  }
  return p;
}

/** Keeps one piece dressed in its pictures. The old ones stay until the new ones have arrived, so nothing flashes. */
export class PhotoWear {
  private held: Lease<Picture>[] = [];
  private coming: Lease<Picture>[] = [];
  private now = "";
  private run = 0;
  constructor(private readonly garmentId: string, private readonly anisotropy: number) {}

  /** Settles when the pictures are on the cloth: true if that changed anything. A picture that is gone leaves the plain colour and rejects. */
  async set(materials: readonly MeshPhysicalMaterial[], cloth: StageCloth | undefined, size: PictureSize): Promise<boolean> {
    const want = cloth ? JSON.stringify([size, cloth.photoCloth?.atlas, cloth.print]) : "";
    if (want === this.now) return false;
    this.now = want;
    const run = ++this.run;
    for (const l of this.coming) l.release();
    this.coming = [];
    if (!cloth) { this.apply(materials, null, null, []); return true; }
    const panels = await panelsOf(this.garmentId);
    if (run !== this.run) return false;
    if (!panels) { this.apply(materials, null, null, []); return true; }
    const pictures = (pool ??= createPictures(pictureBudget, this.anisotropy)), first = size === "near" ? PRIORITY.worn : PRIORITY.near;
    const take = (kind: "atlas" | "print", ref: BlobRef | undefined) => (ref ? pictures.acquire(pictureKey(kind, size, ref), first) : null);
    const atlas = take("atlas", cloth.photoCloth?.atlas), print = take("print", cloth.print?.image), leases = [atlas, print].filter((l) => l !== null);
    this.coming = leases;
    try {
      const [a, p] = await Promise.all([atlas?.value, print?.value]);
      if (run !== this.run) return false;
      this.coming = [];
      this.apply(materials, panels, { photo: a?.texture, print: p && cloth.print ? { texture: p.texture, aspect: p.aspect, at: cloth.print } : null }, leases);
      return true;
    } catch (e) {
      if (run !== this.run) return false; // given up for something newer
      for (const l of leases) l.release();
      this.coming = []; this.now = "";
      throw e;
    }
  }
  private apply(materials: readonly MeshPhysicalMaterial[], panels: PhotoPanels | null, picture: ClothPicture | null, leases: Lease<Picture>[]): void {
    for (const m of materials) dressPhoto(m, panels, picture);
    const old = this.held; this.held = leases;
    for (const l of old) l.release();
  }
  dispose(): void {
    this.run++;
    for (const l of [...this.held, ...this.coming]) l.release();
    this.held = this.coming = [];
  }
}
