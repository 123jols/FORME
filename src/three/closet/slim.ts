import { BufferAttribute, type BufferGeometry, type Mesh, type Object3D } from "three";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

const cache = new Map<string, Uint32Array>();
/** Whether the points have been shaped yet. A shape of zeros would lose the wrong triangles, for good. */
const formed = (p: ArrayLike<number>) => { for (let i = 3; i < p.length; i += 3) if (Math.abs(p[i] - p[0]) > 0.01) return true; return false; };
/** Fewer triangles for garments that hang close together. The vertices stay, so shape and shading do too. cloth: without the hanger, whose geometry all hangers share. share: 0..1 of the triangles. */
export async function slim(cloth: Object3D, name: string, share: number): Promise<void> {
  if (share > 0.9) return;
  await MeshoptSimplifier.ready;
  let n = 0;
  cloth.traverse((o) => {
    const m = o as Mesh<BufferGeometry>;
    if (!m.isMesh || !m.geometry.index || m.geometry.index.count < 3000) return;
    const key = `${name}|${n++}|${share}`, g = m.geometry, index = g.index!;
    let small = cache.get(key);
    if (!small) {
      if (!formed(g.attributes.position.array)) return;
      const target = Math.floor((index.count * share) / 3) * 3;
      [small] = MeshoptSimplifier.simplify(Uint32Array.from(index.array), g.attributes.position.array as Float32Array, 3, target, 0.02);
      cache.set(key, small);
    }
    g.setIndex(new BufferAttribute(small, 1));
  });
}
