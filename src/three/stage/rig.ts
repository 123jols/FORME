import {
  Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, Vector3,
  type Texture, type WebGLRenderer,
} from "three";
import type { DayLight } from "@/contracts";
import { DEFAULT_LIGHTING, type StageLighting } from "../types";

/** The light of one set. Values are for a neutral exposure; the user's lighting moves the key from here. */
export interface RigSpec {
  key: { color: string; intensity: number; azimuth: number; elevation: number; /** Added to the user's softness. */ soften?: number };
  /** Light from everywhere above and in front, with its own soft shadows, which darkens folds and contact points. */
  sky: { color: string; intensity: number };
  /** Reflections and a little fill. */ env: { color: string; intensity: number };
  rim: { color: string; intensity: number };
}

const RAD = Math.PI / 180;
/** Low-discrepancy pair for sample i, so any number of samples covers the light evenly. */
const r2 = (i: number): [number, number] => [(0.5 + i * 0.7548776662466927) % 1, (0.5 + i * 0.5698402909980532) % 1];
export const KEY_REACH = 8;

export class LightRig {
  readonly group = new Group();
  /** Opening of the lights, 0..1. */ dim = 1;
  /** Metres from the middle to the edge of what the lights' shadows cover. */ half = 1;
  readonly key = new DirectionalLight();
  readonly sky = new DirectionalLight();
  private readonly rims = [new DirectionalLight(), new DirectionalLight()];
  private now: number[] = [];
  private goal: number[] = [];
  private readonly toKey = new Vector3();

  constructor(private readonly most: number) {
    for (const l of [this.key, this.sky]) {
      l.castShadow = true;
      l.shadow.mapSize.setScalar(most);
      l.shadow.normalBias = 0.003; l.shadow.bias = -0.0002; l.shadow.radius = 4;
      this.group.add(l, l.target);
    }
    for (const l of this.rims) this.group.add(l, l.target);
    this.extent(1.35);
  }

  /** Side of the shadow maps, never more than the graphics chip was found fit for. */
  detail(size: number): void {
    const side = Math.min(size, this.most);
    for (const { shadow } of [this.key, this.sky]) if (shadow.mapSize.x !== side) { shadow.mapSize.setScalar(side); shadow.map?.dispose(); shadow.map = null; }
  }
  /** Half size in metres of what throws and receives shadows, and its middle. */
  extent(r: number, x = 0): void {
    this.half = r;
    for (const l of [this.key, this.sky]) {
      const c = l.shadow.camera;
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = KEY_REACH * 2;
      c.updateProjectionMatrix();
      l.target.position.set(x, 0.95, 0);
    }
  }

  /** dark: no light on the figure, only its shadows stay. */
  aim(spec: RigSpec, user: StageLighting, jump: boolean, day?: DayLight | null, dark = false): void {
    const lit = dark ? 0 : 1, c = (x: string, k: number, tint = "#ffffff") => { const v = new Color(x).multiply(new Color(tint)); return [v.r * k, v.g * k, v.b * k]; };
    this.goal = [
      spec.key.azimuth + user.azimuth - DEFAULT_LIGHTING.azimuth,
      Math.min(88, Math.max(3, spec.key.elevation + user.elevation - DEFAULT_LIGHTING.elevation)),
      Math.min(1, Math.max(0, user.softness + (spec.key.soften ?? 0))),
      ...c(spec.key.color, spec.key.intensity * user.intensity * lit, day?.keyColor),
      ...c(spec.sky.color, spec.sky.intensity * (day ? day.sky : 0.55 + 0.45 * user.intensity) * lit, day?.skyColor),
      ...c(spec.rim.color, spec.rim.intensity * lit),
      spec.env.intensity * (day ? Math.min(1, 0.25 + 0.75 * day.sky) : 1) * (dark ? 0.04 : 1),
    ];
    if (jump || !this.now.length) this.now = this.goal.slice();
  }

  /** Eases towards the goal. True while it still moves. */
  tick(k: number): boolean {
    let far = 0;
    this.goal.forEach((g, i) => { const d = g - this.now[i]; far = Math.max(far, Math.abs(d)); this.now[i] += Math.abs(d) < 1e-3 ? d : d * k; });
    return far > 1e-3;
  }
  get envIntensity(): number { return (this.now[12] ?? 0.4) * this.dim; }

  /** Points both lights for sample i. Averaged over many samples they behave like a softbox and an overcast dome. */
  sample(i: number, moving = false): void {
    this.key.shadow.radius = this.sky.shadow.radius = moving ? 12 : 4;
    const n = this.now, on = this.dim, [u, v] = i === 0 ? [0, 0] : r2(i), [s, t] = r2(i);
    const angle = Math.sqrt(u) * (0.4 + n[2] * 15), turn = v * Math.PI * 2;
    const el = (n[1] + Math.sin(turn) * angle) * RAD;
    const az = (n[0] + (Math.cos(turn) * angle) / Math.max(0.35, Math.cos(n[1] * RAD))) * RAD;
    this.toKey.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.key.position.copy(this.key.target.position).addScaledVector(this.toKey, KEY_REACH);
    this.key.color.setRGB(n[3] * on, n[4] * on, n[5] * on);

    // A dome tipped 25 degrees towards the camera.
    const y = 1 - (i === 0 ? 0.06 : s * 0.8), r = Math.sqrt(1 - y * y), a = t * Math.PI * 2, tip = 25 * RAD;
    const x = r * Math.cos(a), z = r * Math.sin(a), p = this.sky.position;
    p.set(x, Math.max(0.3, y * Math.cos(tip) - z * Math.sin(tip)), y * Math.sin(tip) + z * Math.cos(tip));
    p.normalize().multiplyScalar(KEY_REACH).add(this.sky.target.position);
    this.sky.color.setRGB(n[6] * on, n[7] * on, n[8] * on);

    this.rims.forEach((l, k) => {
      l.color.setRGB(n[9] * on, n[10] * on, n[11] * on); l.intensity = k ? 0.6 : 1;
      l.position.set((k ? -1 : 1) * 3 * Math.sign(-n[0] || 1), 2.6, -3.4); l.target.position.set(0, 1, 0);
    });
  }
  dispose(): void { this.key.shadow.dispose(); this.sky.shadow.dispose(); }
}

/** A small photo studio, seen only in reflections: softboxes in a grey room. Leather and metal need shapes to reflect. */
export function studioReflections(gl: WebGLRenderer, tint: string): { texture: Texture; dispose(): void } {
  const room = new Scene(), c = new Color(tint), made: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  room.background = c.clone().multiplyScalar(0.34);
  const card = (w: number, h: number, x: number, y: number, z: number, power: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: c.clone().multiplyScalar(power) }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); made.push(m);
  };
  card(3.2, 4.4, -4.2, 2.6, 3.2, 5.5);   // key softbox
  card(1.2, 4.6, 5, 1, 1.2, 2.6);        // strip on the other side
  card(4.5, 4.5, 0, 5.4, 0.4, 1.9);      // overhead
  card(0.9, 4.2, -4.4, 0.8, -2.8, 3);    // rim strips
  card(0.9, 4.2, 4.4, 0.8, -2.8, 3);
  card(0.55, 6.5, -1.7, 4.4, 2.6, 9);    // long soft strip above, for leather, zips and lenses
  card(12, 12, 0, -4, 0, 0.42);          // floor
  const pm = new PMREMGenerator(gl), rt = pm.fromScene(room, 0.025);
  pm.dispose();
  for (const m of made) { m.geometry.dispose(); m.material.dispose(); }
  return { texture: rt.texture, dispose: () => rt.dispose() };
}
