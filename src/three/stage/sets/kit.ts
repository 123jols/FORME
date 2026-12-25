import {
  BoxGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, RepeatWrapping, Shape,
  ShapeGeometry, SRGBColorSpace, Vector2, type BufferGeometry, type Material,
} from "three";

/** Repeatable random numbers, so a set looks the same every time. */
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Surface = "plaster" | "concrete" | "wood" | "asphalt" | "brick";
/** Quiet, tileable surface drawn on a canvas: a light grey map that the material colour multiplies. */
export function surface(kind: Surface, seed = 1): CanvasTexture {
  const n = 512, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d", { willReadFrequently: true })!, r = random(seed);
  g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, n, n);
  const blot = (count: number, size: number, alpha: number) => {
    for (let i = 0; i < count; i++) {
      const x = r() * n, y = r() * n, q = size * (0.4 + r()), v = r() > 0.5 ? 255 : 120;
      for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
        const f = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q);
        f.addColorStop(0, `rgba(${v},${v},${v},${alpha})`); f.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = f; g.fillRect(x + ox - q, y + oy - q, q * 2, q * 2);
      }
    }
  };
  if (kind === "wood") {
    for (let y = 0; y < n; y++) { const v = 226 + Math.sin(y * 0.19 + Math.sin(y * 0.041) * 5) * 6 + r() * 12; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, n, 1); }
  } else if (kind === "brick") {
    g.fillStyle = "#b9b9b9"; g.fillRect(0, 0, n, n);
    for (let row = 0; row < 16; row++) for (let k = -1; k < 8; k++) {
      const v = 200 + r() * 50; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(k * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
    }
    blot(60, 60, 0.12);
  } else { blot(kind === "plaster" ? 70 : 130, 110, 0.07); blot(kind === "plaster" ? 200 : 600, 16, 0.05); }
  const px = g.getImageData(0, 0, n, n), grit = kind === "asphalt" ? 60 : kind === "concrete" ? 16 : 8;
  for (let i = 0; i < px.data.length; i += 4) { const d = (r() - 0.5) * grit; for (let k = 0; k < 3; k++) px.data[i + k] += d; }
  g.putImageData(px, 0, 0);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}

interface Paint { roughness?: number; metalness?: number; map?: CanvasTexture; repeat?: [number, number]; glow?: number; /** Radians, turns the map. */ turn?: number }
export function paint(color: string, o: Paint = {}): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color, roughness: o.roughness ?? 0.9, metalness: o.metalness ?? 0 });
  if (o.map) { m.map = o.map.clone(); m.map.repeat.set(...(o.repeat ?? [1, 1])); m.map.rotation = o.turn ?? 0; }
  if (o.glow) { m.emissive = new Color(color); m.emissiveIntensity = o.glow; }
  return m;
}
export function put(to: Group, geo: BufferGeometry, mat: Material, x: number, y: number, z: number, turn = 0): Mesh {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; to.add(m);
  return m;
}
export const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

export function floor(to: Group, mat: Material, size = 24): Mesh {
  const m = put(to, new PlaneGeometry(size, size), mat, 0, 0, 0); m.rotation.x = -Math.PI / 2; m.castShadow = false;
  return m;
}
export function wall(to: Group, mat: Material, z: number, w = 24, h = 8, x = 0, turn = 0): Mesh {
  const m = put(to, new PlaneGeometry(w, h), mat, x, h / 2, z, turn); m.castShadow = false;
  return m;
}

/**
 * A wall with window openings that nobody sees, only its shadow. It hangs in the light's path, facing it.
 * panes: x, y, width, height in metres on that wall.
 */
export function shade(to: Group, azimuth: number, elevation: number, distance: number, panes: [number, number, number, number][]): Mesh {
  const v = (x: number, y: number) => new Vector2(x, y), s = new Shape([v(-5, -5), v(5, -5), v(5, 5), v(-5, 5)]);
  for (const [x, y, w, h] of panes) s.holes.push(new Path([v(x, y), v(x, y + h), v(x + w, y + h), v(x + w, y)]));
  const m = new Mesh(new ShapeGeometry(s), new MeshStandardMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide, shadowSide: DoubleSide }));
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180;
  m.position.set(Math.sin(a) * Math.cos(e) * distance, 0.95 + Math.sin(e) * distance, Math.cos(a) * Math.cos(e) * distance);
  m.lookAt(0, 0.95, 0);
  m.castShadow = true; m.userData.shade = true; to.add(m);
  return m;
}

export function disposeSet(g: Group): void {
  g.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    const m = o.material as Material;
    if (m instanceof MeshStandardMaterial || m instanceof MeshBasicMaterial) m.map?.dispose();
    m.dispose();
  });
  g.removeFromParent();
}
