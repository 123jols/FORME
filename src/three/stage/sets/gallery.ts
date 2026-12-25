import { CatmullRomCurve3, ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { box, floor, paint, put, random, shade, surface, wall } from "./kit";

/** Warm plaster room with low sun through a tall window. */
export function gallery(): Group {
  const g = new Group();
  const plaster = surface("plaster", 3), concrete = surface("concrete", 5), grain = surface("wood", 2);
  wall(g, paint("#f1e9de", { map: plaster, repeat: [6, 2], roughness: 0.95 }), -1.7);
  floor(g, paint("#ddd3c6", { map: concrete, repeat: [9, 9], roughness: 0.5 }));
  put(g, box(24, 0.07, 0.02), paint("#eee6db"), 0, 0.035, -1.69);
  // Plinth, books, vase and branch
  put(g, box(0.52, 0.92, 0.46), paint("#f3ece2", { map: plaster }), -0.98, 0.46, -0.95, 0.06);
  put(g, box(0.36, 0.035, 0.26), paint("#cdbba6"), -0.94, 0.9375, -0.93, 0.12);
  put(g, box(0.33, 0.03, 0.24), paint("#eee6da"), -0.95, 0.97, -0.94, -0.05);
  put(g, vase(), paint("#e9e0d2", { roughness: 0.6 }), -0.97, 0.985, -0.95);
  branch(g, new Vector3(-0.97, 1.2, -0.95));
  // Tall arched board leaning on the right
  const arch = new Shape(); arch.moveTo(-0.42, 0); arch.lineTo(-0.42, 1.45); arch.absarc(0, 1.45, 0.42, Math.PI, 0, true); arch.lineTo(0.42, 0);
  const slab = new ExtrudeGeometry(arch, { depth: 0.045, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 40 });
  put(g, slab, paint("#d9bfa2", { map: grain, roughness: 0.75, turn: Math.PI / 2 }), 1.2, 0, -1.55, -0.12).rotation.x = -0.05;
  // The crossbar falls below the knee, so no shadow lies on the clothes.
  shade(g, -52, 38, 4.6, [[-1.65, -1.9, 1, 1.36], [-0.53, -1.9, 1.06, 1.36], [-1.65, -0.46, 1, 2.4], [-0.53, -0.46, 1.06, 2.4], [0.65, -1.9, 1.15, 1.36], [0.65, -0.46, 1.15, 2.4]]);
  return g;
}

export function vase(): LatheGeometry {
  const p = [[0, 0], [0.055, 0], [0.085, 0.045], [0.092, 0.09], [0.07, 0.15], [0.032, 0.185], [0.03, 0.225], [0.036, 0.235], [0.028, 0.232]];
  return new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), 48);
}

export function branch(g: Group, from: Vector3): void {
  const r = random(11), bark = paint("#6d5c48"), leaf = paint("#7d8267", { roughness: 0.8 }), blade = new SphereGeometry(1, 8, 6);
  for (const [dx, h, dz] of [[0.17, 0.5, 0.02], [-0.13, 0.4, 0.06], [0.03, 0.56, -0.05]]) {
    const curve = new CatmullRomCurve3([new Vector3(0, -0.16, 0), new Vector3(dx * 0.15, h * 0.3, dz * 0.2), new Vector3(dx * 0.6, h * 0.7, dz * 0.7), new Vector3(dx, h, dz)]);
    put(g, new TubeGeometry(curve, 24, 0.0024, 6), bark, from.x, from.y, from.z);
    for (let i = 0; i < 17; i++) {
      const p = curve.getPoint(0.32 + (i / 17) * 0.68).add(from), side = i % 2 ? 1 : -1, len = 0.026 + r() * 0.014;
      const m = new Mesh(blade, leaf), tilt = 0.35 + r() * 0.6;
      m.scale.set(len, 0.0016, 0.0075); m.rotation.set(r() * 0.9 - 0.4, r() * 1.6 - 0.8, side > 0 ? tilt : Math.PI - tilt);
      m.position.copy(p).add(new Vector3(side * len * 0.85, len * 0.45, 0)); m.castShadow = true; g.add(m);
    }
  }
}
