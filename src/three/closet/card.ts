import { BufferAttribute, DoubleSide, Group, Mesh, MeshPhysicalMaterial, PlaneGeometry, SRGBColorSpace, Texture } from "three";
import type { BlobRef } from "@/contracts";
import { readBlob } from "@/state/blobs";
import { lightInside, type StripLight } from "./materials";

/** The user's cut-out photo, standing, lying or hanging where a 3D shape is missing. Origin at the middle of its lower edge. */
export class Card {
  readonly root = new Group();
  readonly size: [number, number];
  private readonly mesh: Mesh<PlaneGeometry, MeshPhysicalMaterial>;
  private gone = false;

  constructor(readonly image: BlobRef | undefined, hex: string, box: [number, number, number], strip: StripLight, cell: number, open: number, private readonly changed: () => void) {
    // Without a photo it is a small swatch of its colour, never an invented garment.
    this.size = image ? [box[0], box[1]] : [Math.min(box[0], 0.09), Math.min(box[1], 0.13)];
    const g = new PlaneGeometry(1, 1).translate(0, 0.5, 0), at = new Float32Array(8);
    for (let i = 0; i < 4; i++) at.set([cell, open], i * 2);
    g.setAttribute("aCell", new BufferAttribute(at, 2));
    this.mesh = new Mesh(g, lightInside(new MeshPhysicalMaterial({ color: hex, roughness: 0.9, side: DoubleSide }), strip, "-card"));
    this.mesh.scale.set(this.size[0], this.size[1], 1); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.visible = !image;
    this.root.add(this.mesh);
    if (image) void this.load(image);
  }
  private async load(ref: BlobRef): Promise<void> {
    try {
      const blob = ref.kind === "idb" ? await readBlob(ref.key) : null;
      if (!blob || this.gone) return;
      const picture = await createImageBitmap(blob, { imageOrientation: "flipY", resizeWidth: 512, resizeQuality: "high" });
      if (this.gone) { picture.close(); return; }
      const t = new Texture(picture), m = this.mesh.material, k = Math.min(this.size[0] / picture.width, this.size[1] / picture.height);
      t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
      this.size[0] = picture.width * k; this.size[1] = picture.height * k; this.mesh.scale.set(this.size[0], this.size[1], 1);
      m.map = t; m.color.set("#ffffff"); m.alphaTest = 0.5; m.needsUpdate = true; this.mesh.visible = true;
      this.changed();
    } catch (e) { console.error("A photo could not be shown", e); }
  }
  dispose(): void {
    this.gone = true; const m = this.mesh.material, picture: unknown = m.map?.image;
    if (picture instanceof ImageBitmap) picture.close();
    m.map?.dispose(); m.dispose(); this.mesh.geometry.dispose(); this.root.removeFromParent();
  }
}
