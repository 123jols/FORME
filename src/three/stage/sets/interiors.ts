import { CylinderGeometry, Group, TorusGeometry, Vector3 } from "three";
import { branch, vase } from "./gallery";
import { box, floor, paint, put, shade, surface, wall } from "./kit";

/** Cast wall of large panels with form-tie holes, polished floor. */
export function concrete(): Group {
  const g = new Group(), cast = surface("concrete", 7), slab = surface("concrete", 12);
  const tones = ["#c3c3c1", "#c9c9c6", "#bebebc"], hole = paint("#8f8f8d"), dot = new CylinderGeometry(0.016, 0.016, 0.012, 20);
  for (let i = -3; i <= 3; i++) for (let j = 0; j < 3; j++) {
    const m = paint(tones[(i * 2 + j + 9) % 3], { map: cast, roughness: 0.92 });
    m.map?.offset.set(i * 0.37, j * 0.23);
    put(g, box(1.794, 1.194, 0.1), m, i * 1.8 + 0.5, 0.6 + j * 1.2, -2.25);
    for (const [x, y] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) put(g, dot, hole, i * 1.8 + 0.5 + x, 0.6 + j * 1.2 + y, -2.199).rotation.x = Math.PI / 2;
  }
  wall(g, paint("#a9a9a7"), -2.29);
  floor(g, paint("#bdbdba", { map: slab, repeat: [6, 6], roughness: 0.42 }));
  put(g, box(1.5, 0.42, 0.45), paint("#b7b7b4", { map: cast }), 1.75, 0.21, -1.7);
  return g;
}

/** Paper screens, a low bench and one branch. */
export function japanese(): Group {
  const g = new Group(), plaster = surface("plaster", 9), grain = surface("wood", 4);
  const oak = paint("#a98560", { map: grain, roughness: 0.65 }), paper = paint("#fbf5e8", { glow: 0.42, roughness: 1 });
  wall(g, paint("#e9e0d0", { map: plaster, repeat: [5, 2], roughness: 1 }), -1.95);
  floor(g, paint("#d8bf9c", { map: grain, repeat: [2, 16], roughness: 0.55 }));
  for (let i = -12; i <= 12; i++) { const s = put(g, box(0.004, 0.002, 24), paint("#a78c68"), i * 0.9 + 0.45, 0.0005, 0); s.castShadow = false; }
  // Two sliding screens to the left
  for (const x of [-1.52, -0.6]) {
    const z = x < -1 ? -1.8 : -1.85;
    put(g, box(0.88, 2.06, 0.006), paper, x, 1.06, z);
    for (const e of [-0.45, 0.45]) put(g, box(0.035, 2.12, 0.035), oak, x + e, 1.06, z);
    for (const y of [0.02, 0.62, 2.1]) put(g, box(0.92, 0.04, 0.035), oak, x, y, z);
    for (const v of [-0.15, 0.15]) put(g, box(0.011, 1.46, 0.016), oak, x + v, 1.36, z + 0.01);
    for (let k = 1; k < 5; k++) put(g, box(0.88, 0.011, 0.016), oak, x, 0.62 + k * 0.296, z + 0.01);
  }
  put(g, box(3.2, 0.09, 0.07), oak, -1.1, 2.17, -1.84);
  put(g, box(1.2, 0.05, 0.36), oak, 1.35, 0.32, -1.45); for (const x of [0.86, 1.84]) put(g, box(0.05, 0.3, 0.32), oak, x, 0.15, -1.45);
  put(g, vase(), paint("#5d5a54", { roughness: 0.7 }), 1.55, 0.345, -1.45); branch(g, new Vector3(1.55, 0.56, -1.45));
  return g;
}

/** Brick, tall steel windows, old boards. */
export function loft(): Group {
  const g = new Group(), brick = surface("brick", 3), grain = surface("wood", 8), steel = paint("#2b2c2d", { roughness: 0.5, metalness: 0.4 });
  wall(g, paint("#c8b9ab", { map: brick, repeat: [12, 4] }), -2.6);
  floor(g, paint("#9c7f63", { map: grain, repeat: [3, 14], roughness: 0.5 }));
  for (const x of [-1.75, 1.75]) {
    put(g, box(1.5, 2.5, 0.02), paint("#f4f7fa", { glow: 0.85 }), x, 1.95, -2.58).castShadow = false;
    for (let i = 0; i <= 3; i++) put(g, box(i % 3 ? 0.022 : 0.05, 2.54, 0.05), steel, x - 0.75 + i * 0.5, 1.95, -2.56);
    for (let j = 0; j <= 5; j++) put(g, box(1.54, j % 5 ? 0.022 : 0.05, 0.05), steel, x, 0.7 + j * 0.5, -2.56);
    put(g, box(1.7, 0.07, 0.16), paint("#b8aa9c"), x, 0.65, -2.54);
  }
  put(g, new CylinderGeometry(0.06, 0.06, 7, 28), steel, 0.62, 3.5, -2.2);
  const stool = paint("#80664c", { map: grain });
  put(g, new CylinderGeometry(0.17, 0.17, 0.035, 32), stool, -1.15, 0.62, -1.4);
  put(g, new TorusGeometry(0.15, 0.007, 8, 32), steel, -1.15, 0.2, -1.4).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) put(g, new CylinderGeometry(0.009, 0.009, 0.61, 10), steel, -1.15 + Math.cos(i * 1.571 + 0.7) * 0.15, 0.305, -1.4 + Math.sin(i * 1.571 + 0.7) * 0.15);
  return g;
}

/** White room, clear sun, one tall window. */
export function daylight(): Group {
  const g = new Group(), plaster = surface("plaster", 5);
  wall(g, paint("#f4f3f0", { map: plaster, repeat: [5, 2] }), -1.9);
  floor(g, paint("#e3e1dc", { map: plaster, repeat: [8, 8], roughness: 0.6 }));
  put(g, box(24, 0.09, 0.02), paint("#efeeeb"), 0, 0.045, -1.89);
  shade(g, -48, 36, 4.6, [[-1.7, -2, 2.4, 1.4], [-1.7, -0.5, 2.4, 2.6], [0.8, -2, 1.1, 1.4], [0.8, -0.5, 1.1, 2.6]]);
  return g;
}

/** Heavy piers and steps in raw concrete. */
export function brutalist(): Group {
  const g = new Group(), cast = surface("concrete", 21), raw = paint("#a7a49f", { map: cast, repeat: [1, 2] }), dark = paint("#8c8984", { map: cast, repeat: [4, 2] });
  wall(g, dark, -4.4);
  floor(g, paint("#a19e98", { map: cast, repeat: [7, 7], roughness: 0.8 }));
  put(g, box(1.1, 7, 0.9), raw, -1.9, 3.5, -2.3); put(g, box(0.7, 7, 1.6), raw, 1.95, 3.5, -3.1);
  for (let i = 0; i < 6; i++) put(g, box(2.6, 0.17 * (i + 1), 0.34), raw, 0.35, 0.085 * (i + 1), -2.2 - i * 0.34);
  put(g, box(9, 0.8, 1.2), raw, 0, 3.35, -3);
  return g;
}
