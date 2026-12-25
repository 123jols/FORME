import { BufferAttribute, BufferGeometry, type Mesh, type Object3D } from "three";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

const cache = new Map<string, Uint32Array>(), KEEP = 60;
/** A shape whose points are still zero would lose the wrong triangles, for good. */
const formed = (p: ArrayLike<number>) => { for (let i = 3; i < p.length; i += 3) if (Math.abs(p[i] - p[0]) > 0.01) return true; return false; };

/** A second set of triangles for clothes that hang behind the front one. The points are shared, so shape, folds and shading stay. */
export class Thin {
  private readonly parts: { mesh: Mesh<BufferGeometry>; full: BufferGeometry; less: BufferGeometry }[] = [];
  private on = false;
  /** cloth: without the hanger, whose geometry all hangers share. key: changes with the shape's triangles. */
  static async of(cloth: Object3D, key: string, share: number): Promise<Thin> {
    await MeshoptSimplifier.ready;
    const t = new Thin();
    let n = 0;
    cloth.traverse((o) => {
      const mesh = o as Mesh<BufferGeometry>, id = `${key}|${n++}|${share}`;
      if (!mesh.isMesh || !mesh.geometry.index || mesh.geometry.index.count < 3000 || !formed(mesh.geometry.attributes.position.array)) return;
      const full = mesh.geometry, index = full.index!;
      let small = cache.get(id);
      if (!small) {
        [small] = MeshoptSimplifier.simplify(Uint32Array.from(index.array), full.attributes.position.array as Float32Array, 3, Math.floor((index.count * share) / 3) * 3, 0.01);
        cache.set(id, small); if (cache.size > KEEP) cache.delete(cache.keys().next().value!);
      }
      const less = new BufferGeometry();
      for (const [name, a] of Object.entries(full.attributes)) less.setAttribute(name, a);
      less.setIndex(new BufferAttribute(small, 1));
      t.parts.push({ mesh, full, less });
    });
    return t;
  }
  use(on: boolean): void { if (on !== this.on) { this.on = on; for (const p of this.parts) p.mesh.geometry = on ? p.less : p.full; } }
  /** Before the piece is disposed, which then lets go of the full shape. */
  dispose(): void { this.use(false); for (const p of this.parts) p.less.dispose(); }
}
