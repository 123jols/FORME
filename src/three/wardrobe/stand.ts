import { CapsuleGeometry, CatmullRomCurve3, CurvePath, CylinderGeometry, Group, LineCurve3, Matrix4, Mesh, MeshPhysicalMaterial, QuadraticBezierCurve3, TubeGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TUBE } from "./hanger";
import { fadeWith } from "./fade";
import { RACK } from "./rack-layout";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** One bent tube of brushed chrome on two feet with small castors, or only its rail. Origin on the floor under the middle, or in the rail's middle when it has no feet. */
export class RackStand {
  readonly root = new Group();
  private readonly fade = { value: 1 };
  private readonly chrome = fadeWith(new MeshPhysicalMaterial({ color: "#d3d5d6", metalness: 1, roughness: 0.24 }), this.fade);
  private readonly rubber = fadeWith(new MeshPhysicalMaterial({ color: "#1b1b1c", roughness: 0.6 }), this.fade);
  private meshes: Mesh[] = [];
  private built = "";

  /** length: of the rail, metres. free: no uprights. Builds only when something changed by more than a centimetre. */
  shape(length: number, free: boolean): void {
    const key = `${free}:${Math.round(length * 50)}`;
    if (key === this.built) return;
    this.built = key; this.clear();
    if (free) { this.add([new CylinderGeometry(TUBE, TUBE, length, 32, 1).rotateZ(Math.PI / 2)], this.chrome); return; }
    const w = length / 2, H = RACK.height, c = RACK.corner, y0 = RACK.bar, path = new CurvePath<Vector3>();
    path.add(new LineCurve3(v(-w, y0, 0), v(-w, H - c, 0))); path.add(new QuadraticBezierCurve3(v(-w, H - c, 0), v(-w, H, 0), v(-w + c, H, 0)));
    path.add(new LineCurve3(v(-w + c, H, 0), v(w - c, H, 0))); path.add(new QuadraticBezierCurve3(v(w - c, H, 0), v(w, H, 0), v(w, H - c, 0)));
    path.add(new LineCurve3(v(w, H - c, 0), v(w, y0, 0)));
    // More points where the tube bends, or the corners would be cut.
    const pts: Vector3[] = [];
    path.curves.forEach((k, i) => { const n = i % 2 ? 10 : 6; for (let j = i ? 1 : 0; j <= n; j++) pts.push(k.getPoint(j / n)); });
    const metal: BufferGeometry[] = [new TubeGeometry(new CatmullRomCurve3(pts, false, "centripetal"), 220, TUBE, 20)], black: BufferGeometry[] = [], half = RACK.foot / 2;
    const put = (g: BufferGeometry, x: number, y: number, z: number, to = metal) => to.push(g.applyMatrix4(new Matrix4().makeTranslation(x, y, z)));
    for (const s of [-1, 1]) {
      put(new CapsuleGeometry(TUBE, RACK.foot, 6, 20).rotateX(Math.PI / 2), s * w, y0, 0);
      put(new CylinderGeometry(TUBE * 1.35, TUBE * 1.35, 0.03, 28), s * w, y0 + 0.022, 0);
      for (const z of [-half, half]) {
        put(new CylinderGeometry(0.005, 0.005, 0.03, 12), s * w, y0 - 0.02, z);
        put(new CylinderGeometry(0.024, 0.024, 0.017, 28).rotateZ(Math.PI / 2), s * w, 0.024, z, black);
      }
    }
    put(new CylinderGeometry(TUBE * 0.8, TUBE * 0.8, 2 * w, 24).rotateZ(Math.PI / 2), 0, y0, -half + 0.05);
    this.add(metal, this.chrome); this.add(black, this.rubber);
  }
  private add(parts: BufferGeometry[], m: MeshPhysicalMaterial): void {
    const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p)), g = parts.length > 1 ? mergeGeometries(flat) : parts[0], mesh = new Mesh(g, m);
    if (parts.length > 1) for (const p of parts) p.dispose();
    mesh.castShadow = mesh.receiveShadow = true; this.meshes.push(mesh); this.root.add(mesh);
  }
  show(fade: number): void { this.fade.value = fade; this.root.visible = fade > 0.004; for (const m of this.meshes) m.castShadow = fade > 0.5; }
  private clear(): void { for (const m of this.meshes) { m.geometry.dispose(); m.removeFromParent(); } this.meshes = []; }
  dispose(): void { this.clear(); this.chrome.dispose(); this.rubber.dispose(); this.root.removeFromParent(); }
}
