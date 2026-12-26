import {
  Bone, Box3, BufferAttribute, BufferGeometry, Group, Matrix4, Skeleton, SkinnedMesh, Sphere, Vector2, Vector3, Vector4,
  type Material, type MeshPhysicalMaterial, type Object3D,
} from "three";
import type { BodyKey, BodyModel, BodyShape, GarmentDef, MannequinFinish, OutfitItem, PoseId, Slot } from "@/contracts";
import { getGarments } from "@/state/garments";
import { drapeOverPocket, exposedByPocket, swellOverHand, type PocketArm } from "../poses/drape";
import { carriage, DISPLAY, poseFor } from "../poses/library";
import { blendPose, solvePose, type PoseBody, type PoseState } from "../poses/solve";
import type { FigureBody, StageMeasure, Wardrobe, WardrobeOptions } from "../types";
import type { BodyData } from "./data";
import { applyFinish, createFinish, layerAt, NO_CUT, type Cuts } from "./finish";
import { lift as liftSkin, refine, split, type Fine } from "./refine";
import { applyMorphs, morphJoints } from "./shape";
import { createSolver, type BodySolver } from "./solver";
import { tapeOn, type TapeOnBody } from "./tape";

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);
/** Share of the remaining way covered in dt, for a time constant in seconds. */
const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

const sides = (arms: readonly PocketArm[]) => arms.map((a) => a.side).join();

const hasPocket = (g: GarmentDef | undefined) => g?.slot === "bottom" && !/skirt/i.test(g.type);
/** Nothing of it is see-through because it is still coming or already going. */
const solid = (o: Object3D) => o.children.some((m) => m instanceof SkinnedMesh && !(m.material as Material).transparent);

type Anchors = Record<keyof PoseBody["anchors"], number>;
/** Skin vertices that hands and seats are placed against, found once on the base mesh. */
export function findAnchors(d: BodyData): Anchors {
  const p = d.position;
  const arm = new Set(d.jointNames.flatMap((n, i) => (/arm|hand|index|middle|ring|pinky|thumb|clavicle/.test(n) ? [i] : [])));
  const nearest = (x: number, y: number, z: number) => {
    let best = 0, dist = Infinity;
    for (let v = 0; v < d.vertexCount; v++) {
      if (arm.has(d.skinIndex[v * 4])) continue;
      const q = (p[v * 3] - x) ** 2 + (p[v * 3 + 1] - y) ** 2 + (p[v * 3 + 2] - z) ** 2;
      if (q < dist) { dist = q; best = v; }
    }
    return best;
  };
  return {
    hipSide: nearest(0.3, 0.86, 0.0), pocket: nearest(0.2, 0.9, 0.13), seat: nearest(0.08, 0.8, -0.14),
    chest: nearest(0, 1.27, 0.4), belly: nearest(0, 1.05, 0.4), ribs: nearest(0.3, 1.2, 0),
  };
}

export function anchorPoints(a: Anchors, p: Float32Array): PoseBody["anchors"] {
  const at = (v: number): [number, number, number] => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]];
  return { hipSide: at(a.hipSide), pocket: at(a.pocket), seat: at(a.seat), chest: at(a.chest), belly: at(a.belly), ribs: at(a.ribs) };
}

/** One mannequin: body, skeleton, pose and clothes. Call `tick` before each frame. */
export class Figure implements FigureBody {
  readonly group = new Group();
  readonly mesh: SkinnedMesh<BufferGeometry, MeshPhysicalMaterial>;
  readonly skeleton: Skeleton;
  readonly rest: Float32Array;
  readonly delta: Float32Array;
  readonly joints: Float32Array;
  readonly triangles: Uint16Array;
  readonly skinIndex: Uint8Array; readonly skinWeight: Uint8Array;
  /** Crown to floor without shoes, metres. */ height = 1.72;
  items: readonly OutfitItem[] = [];
  measurements: BodyShape | null = null;
  private model: BodyModel | undefined;
  /** Vest and shorts of the base layer. Only bodies that chose their mannequin have one. */ private readonly layer = { value: new Vector2() };
  wardrobe: Wardrobe | null = null;

  private readonly solver: BodySolver;
  private readonly fine: Fine;
  private readonly weights: Float64Array;
  private goal: Float64Array;
  private readonly anchors: Anchors;
  private pose: PoseState | null = null;
  private poseGoal: PoseState | null = null;
  private poseId: PoseId = "pocket";
  private poseDone = false;
  private finish: MannequinFinish | null = null;
  private finishLeft = 0;
  private reshaped = true;
  private lift = 0;
  private hands = "";
  private readonly cuts: Cuts = { l: new Vector4(0, 0, 0, NO_CUT), r: new Vector4(0, 0, 0, NO_CUT) };
  private gathered: readonly PocketArm[] = [];
  /** How far the hem over a pocket is lifted, 0..1. */ private lifted = 0;
  readonly exposed: Uint8Array;
  private hasPockets = false;
  private defs: Readonly<Record<string, GarmentDef>> = {};
  /** No clothes were shown yet. */ private bare = true;
  /** The arms are where the pose wants them, or nearly. */ private near = false;

  constructor(private readonly data: BodyData, private readonly o: WardrobeOptions) {
    const n = data.vertexCount;
    this.solver = createSolver(data);
    this.weights = new Float64Array(data.morphNames.length);
    this.goal = this.weights.slice();
    this.rest = data.position.slice(); this.delta = new Float32Array(n * 3);
    this.joints = new Float32Array(data.joints.flat());
    this.triangles = data.index; this.skinIndex = data.skinIndex; this.skinWeight = data.skinWeight; this.exposed = new Uint8Array(n);
    this.anchors = findAnchors(data);

    const bones = data.jointNames.map((name) => { const b = new Bone(); b.name = name; return b; });
    data.parents.forEach((p, i) => { if (p >= 0) bones[p].add(bones[i]); });
    this.skeleton = new Skeleton(bones, bones.map(() => new Matrix4()));

    const g = new BufferGeometry(), f = (this.fine = refine(data));
    g.setAttribute("position", new BufferAttribute(new Float32Array(f.count * 3), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(f.count * 3), 3));
    g.setAttribute("skinIndex", new BufferAttribute(f.skinIndex, 4));
    g.setAttribute("skinWeight", new BufferAttribute(f.skinWeight, 4, true));
    g.setAttribute("aLayer", new BufferAttribute(baseLayer(data, f), 2));
    g.setIndex(new BufferAttribute(new Uint32Array(data.index.length * 4), 1));
    g.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.6);
    this.mesh = new SkinnedMesh(g, createFinish(this.cuts, this.layer));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.name = "mannequin";
    this.group.add(bones[0], this.mesh);
    this.mesh.bind(this.skeleton, new Matrix4());
    this.refreshFaces();
  }

  setWardrobe(w: Wardrobe): void { this.wardrobe = w; this.group.add(w.group); }

  setFinish(f: MannequinFinish): void {
    if (f === this.finish) return;
    const first = this.finish === null;
    this.finish = f;
    if (first || this.o.reducedMotion) applyFinish(this.mesh.material, f); else this.finishLeft = 0.45;
  }

  setMeasurements(m: BodyShape, model?: BodyModel): void {
    if (this.measurements && this.model === model && same(this.measurements, m)) return;
    const first = this.measurements === null, stands = this.model !== model || this.measurements?.posture !== m.posture;
    this.measurements = { ...m }; this.model = model;
    this.goal = this.solver.solve(m, model); this.dressDown();
    if (stands && this.poseGoal) this.aim();
    if (first || this.o.reducedMotion) { this.weights.set(this.goal); this.reshaped = true; }
  }

  setPose(id: PoseId): void {
    if (id === this.poseId && this.poseGoal) return;
    this.poseId = id;
    this.aim();
    if (!this.pose || this.o.reducedMotion) this.jump();
  }

  async setItems(items: readonly OutfitItem[]): Promise<void> {
    this.items = items; this.dressDown();
    const { byId } = await getGarments();
    if (this.items !== items) return;
    this.defs = byId; this.dressDown();
    await this.wardrobe?.update(items);
  }

  /** The base layer covers what no clothes cover. */
  private dressDown(): void {
    const on = this.model !== undefined, worn = this.items.map((i) => this.defs[i.garmentId]).filter((g) => g !== undefined), whole = worn.some((g) => /dress|jumpsuit/i.test(g.type));
    this.layer.value.set(on && !whole && !worn.some((g) => g.slot === "top") ? 1 : 0, on && !whole && !worn.some((g) => g.slot === "bottom") ? 1 : 0);
  }

  /**
   * The arms follow the clothes that are there, not the ones that were asked for: those may still load. Returns whether trousers are solid,
   * for only then may the part of the hand and leg behind the pocket be left out.
   */
  private look(): boolean {
    const there = this.wardrobe?.group.children ?? [], id = (o: Object3D) => String(o.userData.garmentId), has = new Set(there.map(id));
    const trousers = there.filter((o) => hasPocket(this.defs[id(o)]));
    // A long coat that is closed cannot be gathered up by a hand. There the arm hangs.
    const covered = this.items.some((i) => {
      const g = this.defs[i.garmentId];
      return g?.slot === "outerwear" && has.has(g.id) && (i.controls.open ?? 0) < 0.5 && /coat|trench|parka/i.test(g.type);
    });
    const pockets = !covered && trousers.length > 0 && this.items.some((i) => hasPocket(this.defs[i.garmentId]));
    if (pockets !== this.hasPockets) {
      this.hasPockets = pockets;
      if (this.poseGoal) { this.aim(); if (this.bare) this.jump(); }
    }
    if (there.length) this.bare = false;
    return trousers.some(solid);
  }

  private aim(): void {
    const body: PoseBody = { names: this.data.jointNames, parents: this.data.parents, joints: this.joints, anchors: anchorPoints(this.anchors, this.rest) };
    this.poseGoal = solvePose(body, this.onShow ? DISPLAY : carriage(poseFor(this.poseId, this.hasPockets), this.model, this.measurements?.posture));
    this.poseDone = false;
  }
  private jump(): void {
    const g = this.poseGoal;
    if (g) this.pose = { ...g, rotations: g.rotations.map((q) => q.clone()), pelvis: g.pelvis.clone() };
  }

  drape(slot: Slot, parts: readonly Float32Array[]): void {
    if (slot === "top" || slot === "outerwear") drapeOverPocket(parts, this.gathered, this.lifted);
    else if (slot === "bottom") swellOverHand(parts, this.gathered, this.lifted);
  }
  /** Which hems a hand holds up now. Returns whether that changed. */
  private hold(arms: readonly PocketArm[], amount: number): boolean {
    if (arms === this.gathered && amount === this.lifted) return false;
    this.gathered = arms; this.lifted = amount;
    if (amount > 0) exposedByPocket(this.rest, arms, this.exposed); else this.exposed.fill(0);
    return true;
  }
  /** The hem goes up while the hand goes in, and falls when it comes out. k: share of the way in this step. True while it moves. */
  private gather(k: number): boolean {
    const want = this.poseGoal?.pocketArms ?? [], same = sides(want) === sides(this.gathered);
    const goal = same && want.length ? 1 : 0, next = k === 1 || Math.abs(goal - this.lifted) < 0.02 ? goal : this.lifted + (goal - this.lifted) * k;
    const swap = same || next === 0;
    if (this.hold(swap ? want : this.gathered, k === 1 && !same && want.length ? 1 : next)) this.wardrobe?.poseChanged?.();
    return this.lifted !== (want.length ? 1 : 0);
  }

  /** Where a seat has to be for the seated pose, metres above the floor. */
  get seatHeight(): number | null { return this.poseDone && this.poseGoal?.seatHeight ? this.poseGoal.seatHeight + this.lift : null; }
  get seatZ(): number { return (this.poseGoal?.pelvis.z ?? 0) - 0.015; }
  get poseYaw(): number { return this.pose?.yaw ?? 0; }

  /** Advances every running change. True while something still moves. */
  tick(dt: number): boolean {
    let moving = false, arrived = false;
    const dressed = this.look();
    if (this.finish && this.finishLeft > 0) {
      this.finishLeft -= dt;
      applyFinish(this.mesh.material, this.finish, this.finishLeft <= 0 ? 1 : ease(dt, 0.1));
      moving = true;
    }
    let far = 0;
    for (let i = 0; i < this.goal.length; i++) far = Math.max(far, Math.abs(this.goal[i] - this.weights[i]));
    if (far > 0) {
      const k = far < 0.002 ? 1 : ease(dt, 0.07);
      for (let i = 0; i < this.goal.length; i++) this.weights[i] = k === 1 ? this.goal[i] : this.weights[i] + (this.goal[i] - this.weights[i]) * k;
      this.reshaped = moving = true;
    }
    if (this.reshaped) this.reshape();
    if (this.pose && this.poseGoal && !this.poseDone) {
      let gap = this.pose.pelvis.distanceTo(this.poseGoal.pelvis) * 4 + Math.abs(this.pose.yaw - this.poseGoal.yaw);
      this.pose.rotations.forEach((q, i) => { gap = Math.max(gap, q.angleTo(this.poseGoal!.rotations[i])); });
      if (gap < 0.003) { this.jump(); this.poseDone = arrived = true; } else { blendPose(this.pose, this.poseGoal, ease(dt, 0.13)); moving = true; }
      this.near = gap < 0.12;
      this.applyPose();
    }
    this.hideHands(dressed && this.near ? this.poseGoal?.hiddenHands.join("") ?? "" : "");
    if (this.gather(dt < 2e-3 || this.o.reducedMotion ? 1 : ease(dt, 0.09))) moving = true;
    const lift = this.wardrobe?.lift ?? 0;
    this.lift += (lift - this.lift) * ease(dt, 0.09);
    if (Math.abs(lift - this.lift) > 1e-4) moving = true; else this.lift = lift;
    this.group.position.y = this.lift;
    if (arrived) { this.group.updateMatrixWorld(true); this.skeleton.update(); this.wardrobe?.poseChanged?.(); }
    return moving;
  }

  private onShow = false;
  /** Stands evenly, for the picture of a single piece. Applies with the next `settle`. */
  display(on: boolean): void { if (on !== this.onShow) { this.onShow = on; if (this.pose) this.aim(); } }

  /** Skips every running change, for captures. */
  settle(): void {
    this.weights.set(this.goal); this.reshaped = true; this.finishLeft = this.finish ? 1e-6 : 0;
    this.lift = this.wardrobe?.lift ?? 0;
    this.look(); this.jump(); this.poseDone = false;
    this.tick(1e-3);
    this.group.updateMatrixWorld(true); this.skeleton.update();
  }

  private reshape(): void {
    this.reshaped = false;
    const floor = applyMorphs(this.data, this.weights, this.delta);
    morphJoints(this.data, this.weights, floor, this.joints);
    const { rest, delta } = this, base = this.data.position;
    for (let i = 0; i < rest.length; i++) rest[i] = base[i] + delta[i];
    const g = this.mesh.geometry;
    const p = g.attributes.position.array as Float32Array, normal = g.attributes.normal.array as Float32Array;
    p.set(rest); smoothNormals(rest, this.triangles, normal.subarray(0, rest.length)); liftSkin(this.fine, p, normal);
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    this.height = 0;
    for (const v of this.data.points.crown) this.height = Math.max(this.height, rest[v * 3 + 1]);
    const j = this.joints;
    this.skeleton.bones.forEach((b, i) => {
      const p = this.data.parents[i];
      b.position.fromArray(j, i * 3);
      if (p >= 0) b.position.sub(new Vector3().fromArray(j, p * 3));
      this.skeleton.boneInverses[i].makeTranslation(-j[i * 3], -j[i * 3 + 1], -j[i * 3 + 2]);
    });
    if (this.poseGoal) {
      // A body change keeps the stance; only a stance change is animated as one.
      const still = this.poseDone;
      this.aim();
      if (sides(this.poseGoal.pocketArms) === sides(this.gathered)) this.hold(this.poseGoal.pocketArms, this.lifted);
      if (still) this.jump();
      this.applyPose();
    }
    this.wardrobe?.bodyChanged();
  }

  private applyPose(): void {
    const s = this.pose;
    if (!s) return;
    this.skeleton.bones.forEach((b, i) => b.quaternion.copy(s.rotations[i]));
    const hip = this.data.jointNames.indexOf("pelvis"), root = this.data.parents[hip];
    this.skeleton.bones[hip].position.copy(s.pelvis);
    if (root >= 0) this.skeleton.bones[hip].position.sub(this.skeleton.bones[root].position);
  }

  private hideHands(sides: string): void {
    if (sides === this.hands) return;
    this.hands = sides;
    this.refreshFaces();
    this.o.invalidate();
  }

  /** The edge of the pocket across the back of the hand. */
  private placeCuts(): void {
    const at = (n: string) => new Vector3().fromArray(this.joints, this.data.jointNames.indexOf(n) * 3);
    for (const s of ["l", "r"] as const) {
      const wrist = at(`hand_${s}`), knuckle = at(`middle_01_${s}`), thumb = at(`index_01_${s}`).sub(at(`pinky_01_${s}`)).normalize();
      const along = knuckle.clone().sub(wrist), n = along.clone().normalize().addScaledVector(thumb, 0.35).normalize();
      this.cuts[s].set(n.x, n.y, n.z, this.hands.includes(s) ? n.dot(wrist.addScaledVector(along, 0.45)) : NO_CUT);
    }
  }

  /** Leaves out skin that clothes cover, and the part of a hand that is down in a pocket. */
  refreshFaces(): void {
    const { triangles: t, data } = this, cover = this.wardrobe?.hidden, index = this.mesh.geometry.index;
    if (!index) return;
    const gone = new Uint8Array(data.vertexCount);
    if (cover) gone.set(cover);
    this.placeCuts();
    const finger = data.jointNames.map((n) => /index|middle|ring|pinky|thumb/.test(n) && this.hands.includes(n.slice(-1)));
    if (this.hands) for (let v = 0; v < data.vertexCount; v++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (finger[data.skinIndex[v * 4 + k]]) w += data.skinWeight[v * 4 + k];
      if (w > 200) gone[v] = 1;
    }
    const out = index.array as Uint32Array;
    let n = 0;
    for (let i = 0; i < t.length; i += 3) {
      if (gone[t[i]] && gone[t[i + 1]] && gone[t[i + 2]]) continue;
      n = split(this.fine, t, i, out, n);
    }
    this.mesh.geometry.setDrawRange(0, n); index.needsUpdate = true;
  }

  /** Where a tape for this measure lies now, world metres. */
  tape(key: BodyKey): TapeOnBody | null {
    const { mesh, skeleton, data } = this;
    return tapeOn(data, key, this.model, {
      rest: this.rest, vertex: (v, out) => mesh.getVertexPosition(v, out).applyMatrix4(mesh.matrixWorld),
      joint: (n, out) => out.setFromMatrixPosition(skeleton.bones[data.jointNames.indexOf(n)].matrixWorld),
    });
  }

  measure(): StageMeasure {
    const m = this.solver.measure(this.weights, this.model), garments: StageMeasure["garments"] = {};
    // The shaped cloth itself, before the pose bends it, so that numbers of two bodies can be compared.
    for (const g of this.wardrobe?.group.children ?? []) {
      const all = new Box3();
      g.traverse((o) => { if (o instanceof SkinnedMesh) all.union(new Box3().setFromBufferAttribute(o.geometry.attributes.position as BufferAttribute)); });
      const s = all.getSize(new Vector3()).multiplyScalar(100), id: unknown = g.userData.garmentId;
      if (typeof id === "string" && !all.isEmpty()) garments[id] = { width: s.x, height: s.y, depth: s.z };
    }
    return { heightCm: m.height, chestCm: m.chest, waistCm: m.waist, hipCm: m.hip, body: { ...m }, garments };
  }

  dispose(): void {
    this.wardrobe?.dispose();
    this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.skeleton.dispose();
    this.group.removeFromParent();
  }
}

function baseLayer(d: BodyData, f: Fine): Float32Array {
  const arm = d.jointNames.map((n) => /upperarm|lowerarm|hand|index|middle|ring|pinky|thumb/.test(n)), out = new Float32Array(f.count * 2), n = d.vertexCount, t = d.index;
  let share = Float32Array.from({ length: n }, (_, v) => [0, 1, 2, 3].reduce((a, k) => a + (arm[d.skinIndex[v * 4 + k]] ? d.skinWeight[v * 4 + k] / 255 : 0), 0));
  // Evened out along the skin, or the armhole would follow the triangles.
  for (let s = 0; s < 14; s++) {
    const sum = new Float32Array(n), count = new Float32Array(n);
    for (let i = 0; i < t.length; i++) { const a = t[i], b = t[i % 3 === 2 ? i - 2 : i + 1]; sum[a] += share[b]; sum[b] += share[a]; count[a]++; count[b]++; }
    share = share.map((v, i) => (count[i] ? (v + sum[i] / count[i]) / 2 : v));
  }
  for (let v = 0; v < f.count; v++) {
    const e = (v - f.coarse) * 2, at = (c: number) => (v < f.coarse ? d.position[v * 3 + c] : (d.position[f.ends[e] * 3 + c] + d.position[f.ends[e + 1] * 3 + c]) / 2);
    out.set(layerAt(at(0), at(1), at(2), v < f.coarse ? share[v] : (share[f.ends[e]] + share[f.ends[e + 1]]) / 2), v * 2);
  }
  return out;
}

function smoothNormals(p: Float32Array, t: Uint16Array, out: Float32Array): void {
  out.fill(0);
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a] += x; out[a + 1] += y; out[a + 2] += z;
    out[b] += x; out[b + 1] += y; out[b + 2] += z;
    out[c] += x; out[c + 1] += y; out[c + 2] += z;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
  }
}
