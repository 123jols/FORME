import { Box3, DoubleSide, Group, Mesh, MeshPhysicalMaterial, PlaneGeometry, SRGBColorSpace, Texture, Vector3 } from "three";
import type { BlobRef } from "@/contracts";
import { loadBlob } from "@/state/blobs";
import { fadeWith } from "./fade";
import { CLIP_DROP, Hangers, type HangerKind } from "./hanger";

/** The person's own cut-out photo on a hanger, or floating, until the piece has a 3D shape. Origin like Piece: the hook, or the middle. */
export class Picture {
  readonly root = new Group();
  readonly box = new Box3();
  readonly size = new Vector3();
  shown = 0;
  ready = false;
  private readonly hanger: Group;
  private readonly fade = { value: 0 };
  private readonly mesh: Mesh<PlaneGeometry, MeshPhysicalMaterial>;
  private readonly stop = new AbortController();

  /** limit: the largest width and height, metres. */
  constructor(ref: BlobRef | undefined, hex: string, limit: [number, number], readonly hanging: boolean, hangers: Hangers, kind: HangerKind, private readonly changed: () => void) {
    this.mesh = new Mesh(new PlaneGeometry(1, 1), fadeWith(new MeshPhysicalMaterial({ color: hex, roughness: 0.92, side: DoubleSide }), this.fade));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.hanger = hangers.make(kind); this.hanger.visible = hanging;
    this.root.add(this.mesh, this.hanger); this.root.visible = false;
    if (ref) void this.load(ref, limit); else this.swatch();
  }
  /** Without a photo it is a small swatch of its colour, never an invented garment. */
  private swatch(): void { this.fit(0.12, 0.16); this.ready = true; }
  private fit(w: number, h: number): void {
    const y = this.hanging ? -CLIP_DROP - h / 2 + 0.02 : 0;
    this.mesh.scale.set(w, h, 1); this.mesh.position.y = y; this.size.set(w, h, 0.02);
    this.box.set(new Vector3(-w / 2, y - h / 2, -0.01), new Vector3(w / 2, y + h / 2, 0.01));
  }
  private async load(ref: BlobRef, [w, h]: [number, number]): Promise<void> {
    try {
      const blob = await loadBlob(ref, this.stop.signal);
      if (!blob) { this.swatch(); this.changed(); return; }
      const whole = await createImageBitmap(blob, { resizeWidth: 1024, resizeQuality: "high" }), cut = seenPart(whole);
      // Only the garment itself counts for the size, so that its 3D shape can take over at the same place and size.
      const picture = await createImageBitmap(whole, cut.x, cut.y, cut.width, cut.height, { imageOrientation: "flipY" });
      whole.close();
      if (this.stop.signal.aborted) { picture.close(); return; }
      const t = new Texture(picture), m = this.mesh.material, k = Math.min(w / picture.width, h / picture.height);
      t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
      m.map = t; m.color.set("#ffffff"); m.alphaTest = 0.5; m.needsUpdate = true;
      this.fit(picture.width * k, picture.height * k); this.ready = true; this.changed();
    } catch (e) { if (!this.stop.signal.aborted) { console.error("A photo could not be shown", e); this.swatch(); this.changed(); } }
  }
  /** off: it has left its hanger. light: as for a shape, so that nothing changes when that takes over. */
  pose(yaw: number, fade: number, off = false, light = 1): void {
    // A flat picture seen from its edge is a line, so it turns less than cloth does.
    this.root.rotation.y = Math.min(1.05, yaw * 0.72); this.fade.value = fade; if (this.mesh.material.map) this.mesh.material.color.setScalar(light); this.root.visible = this.ready && fade > 0.004;
    this.hanger.visible = this.hanging && fade > 0.5 && !off; this.mesh.castShadow = fade > 0.5; Hangers.swivel(this.hanger, this.root.rotation.y);
  }
  dispose(): void {
    this.stop.abort(); const m = this.mesh.material, picture: unknown = m.map?.image;
    if (picture instanceof ImageBitmap) picture.close();
    m.map?.dispose(); m.dispose(); this.mesh.geometry.dispose(); this.root.removeFromParent();
  }
}

/** The part of a cut-out that is not see-through, in its own pixels. */
function seenPart(b: ImageBitmap): { x: number; y: number; width: number; height: number } {
  const k = Math.min(1, 256 / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k)), all = { x: 0, y: 0, width: b.width, height: b.height };
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return all;
  g.drawImage(b, 0, 0, w, h);
  const r = solid(g.getImageData(0, 0, w, h).data, w, h); c.width = c.height = 0;
  if (!r) return all;
  const x = Math.max(0, Math.floor((r.x - 1) / k)), y = Math.max(0, Math.floor((r.y - 1) / k));
  return { x, y, width: Math.min(b.width - x, Math.ceil((r.width + 2) / k)), height: Math.min(b.height - y, Math.ceil((r.height + 2) / k)) };
}
/** Box around the pixels that are at least half covered. null: nothing is. */
export function solid(rgba: ArrayLike<number>, w: number, h: number): { x: number; y: number; width: number; height: number } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] >= 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
