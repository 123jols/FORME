import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { box, floor, paint, put, surface, wall } from "./kit";

/** Painted sky, lowest colour first. Not lit. */
function sky(to: Group, stops: [number, string][], z: number, w = 40, h = 16, y = -1): void {
  const c = document.createElement("canvas"); c.width = 4; c.height = 512;
  const g = c.getContext("2d")!, f = g.createLinearGradient(0, 512, 0, 0);
  for (const [at, color] of stops) f.addColorStop(at, color);
  g.fillStyle = f; g.fillRect(0, 0, 4, 512);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, toneMapped: false }));
  m.position.set(0, y + h / 2, z); to.add(m);
}

/** Roof terrace in the last hour of sun. A parapet and the sky. */
export function rooftop(): Group {
  const g = new Group(), slab = surface("concrete", 17), plaster = surface("plaster", 4);
  sky(g, [[0, "#f3cfa6"], [0.1, "#f5d6b0"], [0.2, "#f1dcc4"], [0.32, "#dfd9d3"], [0.6, "#bccad8"]], -17, 60, 18, -1);
  floor(g, paint("#cfc6ba", { map: slab, repeat: [6, 6], roughness: 0.85 }), 24).scale.y = 0.32;
  put(g, box(24, 0.82, 0.2), paint("#e3dbd0", { map: plaster, repeat: [10, 0.6] }), 0, 0.41, -3.6);
  put(g, box(24, 0.05, 0.3), paint("#ebe4da"), 0, 0.845, -3.6);
  put(g, box(1.3, 2.7, 1.2), paint("#ddd3c6", { map: plaster }), 2.6, 1.35, -3);
  return g;
}

/** Overcast pavement along a shuttered shop front. */
export function street(): Group {
  const g = new Group(), tar = surface("asphalt", 2), cast = surface("concrete", 31), plaster = surface("plaster", 14);
  wall(g, paint("#c9c6c0", { map: plaster, repeat: [5, 2] }), -2.3);
  put(g, box(24, 0.6, 0.06), paint("#8f8d89", { map: cast, repeat: [10, 0.4] }), 0, 0.3, -2.28);
  // Roller shutter
  const slat = paint("#9aa0a2", { roughness: 0.5, metalness: 0.35 }), frame = paint("#55595b", { roughness: 0.6 });
  for (let i = 0; i < 30; i++) put(g, box(2.3, 0.074, 0.03), slat, -0.55, 0.08 + i * 0.08, -2.235).rotation.x = 0.16;
  for (const x of [-1.73, 0.63]) put(g, box(0.07, 2.6, 0.1), frame, x, 1.3, -2.22);
  put(g, box(2.5, 0.28, 0.24), frame, -0.55, 2.62, -2.17);
  put(g, box(0.92, 2.1, 0.05), paint("#4d5a55", { roughness: 0.55 }), 1.75, 1.05, -2.25);
  put(g, box(0.02, 0.16, 0.04), slat, 1.42, 1.02, -2.2);
  // Pavement, kerb and road
  const flags = paint("#b4b2ad", { map: cast, repeat: [1, 1] });
  for (let i = -7; i <= 7; i++) for (let j = 0; j < 4; j++) put(g, box(0.895, 0.1, 0.895), flags, i * 0.9 + (j % 2) * 0.45, -0.05, 0.75 - j * 0.9).castShadow = false;
  put(g, box(24, 0.12, 0.14), paint("#a09e99", { map: cast, repeat: [12, 0.2] }), 0, -0.058, 1.28);
  floor(g, paint("#6c6c6d", { map: tar, repeat: [8, 8] })).position.y = -0.13;
  return g;
}

/** Dark hall, pale runway, seats on both sides and a lit portal at the end. */
export function runway(): Group {
  const g = new Group(), black = paint("#101011", { roughness: 0.7 }), seat = paint("#0d0d0e", { roughness: 0.55 });
  wall(g, black, -9, 40, 12);
  floor(g, paint("#0f0f10", { roughness: 0.5 }), 40).position.y = -0.06;
  put(g, box(2.5, 0.06, 24), paint("#b9babb", { roughness: 0.3 }), 0, -0.03, 0).castShadow = false;
  const lamp = paint("#ffffff", { glow: 1.6 });
  put(g, box(2.1, 3.3, 0.04), paint("#aeb4bb", { glow: 0.3 }), 0, 1.65, -8.6);
  for (const s of [-1, 1]) {
    put(g, box(0.02, 0.012, 24), lamp, s * 1.27, -0.01, 0).castShadow = false;
    for (let row = 0; row < 2; row++) put(g, box(0.4, 0.05, 22), seat, s * (1.9 + row * 0.62), 0.38 + row * 0.2, -1).castShadow = false;
  }
  return g;
}
