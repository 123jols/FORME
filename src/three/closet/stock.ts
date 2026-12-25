import { Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, type BufferGeometry, type MeshPhysicalMaterial } from "three";
import type { FabricId } from "@/contracts";
import { createMaterial, dressMaterial } from "../garments/materials";
import { lightInside, type StripLight } from "./materials";
import { foldGeometry, heapGeometry, type FoldShape } from "./soft";

export type SoftShape = FoldShape | "heap";
export interface SoftCopy { shape: SoftShape; fabric: FabricId; hex: string; matrix: Matrix4; /** Opening whose strip lights it, -1 for none. */ cell: number; /** How much of the room it sees. */ open: number }
interface Batch { mesh: InstancedMesh<BufferGeometry, MeshPhysicalMaterial>; cell: InstancedBufferAttribute; room: number }

/** All folded cloth: one draw call per shape and fabric, however many pieces there are. */
export class Stock {
  readonly group = new Group();
  private readonly shapes = new Map<SoftShape, BufferGeometry>();
  private readonly cloth = new Map<FabricId, MeshPhysicalMaterial>();
  private readonly batches = new Map<string, Batch>();
  private readonly tint = new Color();

  constructor(private readonly strip: StripLight, private readonly anisotropy: number, private readonly changed: () => void) {}

  private fabric(id: FabricId): MeshPhysicalMaterial {
    let m = this.cloth.get(id);
    if (!m) {
      m = lightInside(createMaterial("folded"), this.strip, "-cloth"); this.cloth.set(id, m);
      const made = m;
      void dressMaterial(m, { fabric: id, hex: "#ffffff" }, this.anisotropy).then(() => { made.sheen *= 0.15; this.changed(); });
    }
    return m;
  }
  private batch(key: string, shape: SoftShape, fabric: FabricId, count: number): Batch {
    const old = this.batches.get(key);
    if (old && old.room >= count) return old;
    if (old) { old.mesh.removeFromParent(); old.mesh.geometry.dispose(); old.mesh.dispose(); }
    let g = this.shapes.get(shape);
    if (!g) this.shapes.set(shape, g = shape === "heap" ? heapGeometry() : foldGeometry(shape));
    const room = Math.max(8, Math.ceil(count * 1.5)), own = g.clone(), cell = new InstancedBufferAttribute(new Float32Array(room * 2), 2).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    own.setAttribute("aCell", cell);
    const mesh = new InstancedMesh(own, this.fabric(fabric), room);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
    const b = { mesh, cell, room }; this.batches.set(key, b); this.group.add(mesh);
    return b;
  }
  /** Draws exactly these copies. */
  show(copies: SoftCopy[]): void {
    const sorted = new Map<string, SoftCopy[]>();
    for (const c of copies) { const key = `${c.shape}|${c.fabric}`, l = sorted.get(key); if (l) l.push(c); else sorted.set(key, [c]); }
    for (const [key, b] of this.batches) if (!sorted.has(key)) b.mesh.visible = false;
    for (const [key, list] of sorted) {
      const b = this.batch(key, list[0].shape, list[0].fabric, list.length);
      list.forEach((c, i) => { b.mesh.setMatrixAt(i, c.matrix); b.mesh.setColorAt(i, this.tint.set(c.hex)); b.cell.setXY(i, c.cell, c.open); });
      b.mesh.count = list.length; b.mesh.visible = true; b.mesh.instanceMatrix.needsUpdate = b.cell.needsUpdate = true;
      if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
    }
  }
  dispose(): void {
    for (const b of this.batches.values()) { b.mesh.geometry.dispose(); b.mesh.dispose(); }
    for (const g of this.shapes.values()) g.dispose();
    for (const m of this.cloth.values()) m.dispose();
    this.group.removeFromParent();
  }
}
