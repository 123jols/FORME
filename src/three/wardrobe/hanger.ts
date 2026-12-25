import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, SphereGeometry, TubeGeometry, Vector3, type BufferGeometry } from "three";

export type HangerKind = "shoulders" | "clips";
/** Rest height of the hook's middle above the body's floor, for a garment that sits on the shoulders. */
export const SHOULDER_HOOK = 1.55;
/** Hook above a waistband, metres. */
export const CLIP_DROP = 0.12;
const HOOK: [number, number][] = [[0, -0.1], [0, -0.052], [0.004, -0.034], [0.017, -0.016], [0.0205, 0.002], [0.013, 0.0175], [-0.002, 0.0215], [-0.016, 0.0145], [-0.021, 0.001], [-0.0195, -0.008]];

const tube = (p: [number, number][], r: number, n = 40) => new TubeGeometry(new CatmullRomCurve3(p.map(([x, y]) => new Vector3(x, y, 0))), n, r, 12);

/** The hook lies across the rail, whichever way the garment is turned. Seen a little from the side, radians. */
const HOOK_YAW = 1.3;
/** Radius of the rail, and how far the origin of a hanger sits below its middle, so that the wire rests on it. */
export const TUBE = 0.0115;
export const REST = 0.0194 - TUBE;

/** One design in two forms. Origin at the middle of the hook. Geometry and materials are shared by all hangers of a rail. */
export class Hangers {
  private readonly wire = new MeshPhysicalMaterial({ color: "#1a1a1a", roughness: 0.55 });
  readonly metal = new MeshPhysicalMaterial({ color: "#c9cbcc", roughness: 0.28, metalness: 1 });
  private readonly hook = tube(HOOK, 0.0021);
  private readonly shoulder: BufferGeometry;
  private readonly tip = new SphereGeometry(1, 16, 12);
  private readonly bar = tube([[-0.16, -0.075], [-0.08, -0.075], [0.08, -0.075], [0.16, -0.075]], 0.0035);
  private readonly clip = new BoxGeometry(0.018, 0.052, 0.016);
  private readonly tubeRail = new CylinderGeometry(TUBE, TUBE, 1, 32, 1);

  constructor() {
    // Follows the shoulder line that the garments' `hang` shape rests on.
    const half: [number, number][] = [[0.05, -0.115], [0.12, -0.146], [0.188, -0.183]];
    this.shoulder = tube([...half.map(([x, y]): [number, number] => [-x, y]).reverse(), [0, -0.1], ...half], 0.0045, 90);
  }
  set dark(on: boolean) { this.wire.color.set(on ? "#3a3a3b" : "#1a1a1a"); }

  make(kind: HangerKind): Group {
    const g = new Group(), add = (geo: BufferGeometry, m: MeshPhysicalMaterial, x = 0, y = 0) => {
      const mesh = new Mesh(geo, m); mesh.position.set(x, y, -0.005); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    add(this.hook, this.metal).name = "hook";
    if (kind === "shoulders") {
      add(this.shoulder, this.wire);
      for (const s of [-1, 1]) add(this.tip, this.wire, s * 0.185, -0.182).scale.set(0.015, 0.006, 0.0085);
    } else {
      add(this.bar, this.wire);
      for (const s of [-1, 1]) add(this.clip, this.wire, s * 0.13, -0.1);
    }
    return g;
  }
  rail(length: number): Mesh {
    const m = new Mesh(this.tubeRail, this.metal);
    m.rotation.z = Math.PI / 2; m.scale.y = length; m.receiveShadow = true;
    return m;
  }
  /** Call when the garment is turned by `yaw`: the hook swivels back onto the rail. */
  static swivel(hanger: Group, yaw: number): void { hanger.children[0].rotation.y = HOOK_YAW - yaw; }
  dispose(): void {
    for (const g of [this.hook, this.shoulder, this.tip, this.bar, this.clip, this.tubeRail]) g.dispose();
    this.wire.dispose(); this.metal.dispose();
  }
}
