import { Group, Raycaster, Vector2, Vector3, type Mesh, type PerspectiveCamera } from "three";
import type { GarmentDef, OutfitItem, Slot } from "@/contracts";
import { beat, createCarry, createGlide, createRack, rackShape, swayFor, type Carry, type Rack } from "@/motion/wardrobe";
import { recall } from "@/lib/wardrobe";
import { currentRack, useStudio, useWardrobe } from "@/state";
import { useGarmentStore } from "@/state/garments";
import type { ModeFrame, ModeHost, ModePointer, ModeRoom, StageMode } from "../stage/mode";
import type { StageRect } from "../types";
import { Hangers, REST, SHOULDER_HOOK } from "./hanger";
import { standPose, turnOf } from "./layout";
import { exposure, Piece } from "./piece";
import { createStance, type Stance } from "./stance";
import { onCloth } from "../photo";

/** Rail above the floor and behind the figure, metres. */
const RAIL_Y = 1.45, RAIL_Z = -0.45, SPACING = 0.24, FOCUS_YAW = 0.14;
/** Pieces kept on each side of the middle one. */
const NEAR = { rack: 5, float: 2, stand: 1.4 }, TAP = 7;
/** Plain white shoes that show how a hem falls, and what goes without them. */
const NEUTRAL = "court-sneakers", BARE = /short|skirt/i;
/** "stand": trousers on the floor, worn by nobody. */
type Mode = "rack" | "float" | "stand";
const still = { roll: 0, twist: 0, hem: 0, sleeve: 0 };
interface Press { x: number; y: number; hit: number; kind: "tap" | "rail" | "lift" | "turn"; grab: Vector3; yaw: number }

/** The clothes side of the wardrobe. It reads the wardrobe store and writes back only the position on the rail and what the pointer does. */
export class WardrobeScene implements StageMode {
  readonly group = new Group();
  readonly reach = { x: 0, half: 2.9 };
  private readonly hangers = new Hangers();
  /** From edge to edge, behind the figure. */ private readonly tube: Mesh;
  private rack: Rack | null = null;
  private rail: GarmentDef[] = [];
  private mode: Mode = "rack";
  private key = "";
  private readonly pieces = new Map<string, Piece>();
  private written = 0;
  private asked: string | null = null;
  private press: Press | null = null;
  private carried: { index: number; carry: Carry } | null = null;
  /** On its way to the body after a drop. */ private flight: { index: number; t: number; from: Vector3 } | null = null;
  private readonly inspect = createGlide(0, 420);
  private spin = 0;
  private readonly mid = new Vector3();
  private ppm = 400;
  private readonly ray = new Raycaster();
  private readonly forget: () => void;

  constructor(private readonly o: ModeHost) {
    this.tube = this.hangers.rail(24); this.tube.castShadow = true;
    this.tube.position.set(0, RAIL_Y, RAIL_Z);
    this.group.add(this.tube); this.group.visible = false;
    this.forget = onCloth(() => { for (const p of this.pieces.values()) if (p.item) p.wear(p.item); });
  }
  /** A little above the waistband, so that it shows its inside. */
  get eye(): number | undefined { return this.mode === "stand" ? 1.75 : undefined; }
  private readonly stances = new Map<"step" | "hover", Stance>();
  private stance(id: "step" | "hover"): Stance {
    let s = this.stances.get(id);
    if (!s) this.stances.set(id, s = createStance(this.o.data, id));
    return s;
  }
  /** The neutral shoes under each pair of trousers, by garment id. */ private readonly soles = new Map<string, Piece>();
  private make(def: GarmentDef & { glb: string }): Piece {
    const stance = this.mode === "stand" ? { bones: this.stance("step"), ground: true } : this.mode === "float" && def.slot !== "shoes" && def.slot !== "accessory" ? { bones: this.stance("hover"), ground: false } : undefined;
    const p = new Piece(def, this.mode === "rack", this.hangers, this.o.anisotropy, this.o.invalidate, stance);
    this.group.add(p.root);
    p.load(this.o.data.vertexCount, this.o.warm).catch((e: unknown) => { console.error(`Could not load ${def.id}`, e); this.o.fail(`${def.name} could not be loaded.`); });
    return p;
  }
  private drop(id: string): void {
    this.pieces.get(id)?.dispose(); this.pieces.delete(id);
    this.soles.get(id)?.dispose(); this.soles.delete(id);
  }

  /** Pieces drawn on either side of the front one, as many as the device can carry. */
  private get near(): number { return Math.min(NEAR[this.mode], Math.max(1, (this.o.quality().garments - 1) / 2)); }
  /** Only the piece is on show. */ get alone(): boolean { return useWardrobe.getState().inspecting; }

  private build(): void {
    const s = useWardrobe.getState(), rail = currentRack(), floats = rail.some((g) => g.slot === "shoes" || g.slot === "accessory");
    const mode: Mode = floats ? "float" : s.display !== "float" ? "rack" : rail.length && rail.every((g) => g.slot === "bottom") ? "stand" : "float", key = `${mode}:${rail.map((g) => g.id).join()}`;
    if (key === this.key) return;
    // A piece that stays on the rail stays loaded, so one can be added or taken away while the rail is open.
    for (const id of [...this.pieces.keys()]) if (mode !== this.mode || !rail.some((g) => g.id === id)) this.drop(id);
    this.key = key; this.mode = mode; this.rail = rail; this.carried = this.flight = null; this.press = null;
    this.written = s.index; this.asked = s.focusId;
    this.rack = rail.length ? createRack({ items: rail.map((g) => ({ fabric: g.fabric, sway: swayFor(g.fabric, g.sway) })), index: s.index, layout: mode === "rack" ? "rack" : "float", spacing: SPACING, reduced: this.o.reduced }) : null;
  }
  private itemOf(g: GarmentDef): OutfitItem {
    const s = useWardrobe.getState();
    return s.tried[g.id] ?? useStudio.getState().outfit.items.find((i) => i.garmentId === g.id) ?? recall(g, s.memory, useGarmentStore.getState().byId);
  }
  /** Loads what is near, one garment per frame, and lets go of what is far. */
  private stock(at: number): void {
    const reach = this.near, want = this.rack?.settled ? reach + 1 : 2;
    this.rail.forEach((g, i) => { if (Math.abs(i - at) > reach + 3) this.drop(g.id); });
    const next = this.rail.map((g, i) => ({ g, d: Math.abs(i - at) })).filter(({ g, d }) => d <= want && !this.pieces.has(g.id)).sort((a, b) => a.d - b.d)[0]?.g;
    if (next?.glb) {
      const p = this.make({ ...next, glb: next.glb }), shoes = this.mode === "stand" && !BARE.test(next.type) ? useGarmentStore.getState().byId[NEUTRAL] : undefined;
      p.item = this.itemOf(next); this.pieces.set(next.id, p);
      if (shoes?.glb) { const s = this.make({ ...shoes, glb: shoes.glb }); s.item = recall(shoes, {}, useGarmentStore.getState().byId); this.soles.set(next.id, s); }
      this.o.invalidate();
    }
    const front = this.rail[this.rack?.rail.target ?? 0]?.id, shiny = this.o.quality().reflections;
    for (const [id, p] of this.pieces) { p.look(id === front && this.alone); if (this.rack?.settled) p.gloss(shiny); const item = this.itemOf(p.def); if (item !== p.item) p.wear(item); }
  }

  camera(): null { return null; }
  hits(): boolean { return true; }
  update({ dt, room, sample, dark }: ModeFrame): boolean {
    this.group.visible = room !== null;
    if (!room) { this.press = null; return false; }
    this.build(); exposure.value = sample; this.hangers.dark = dark;
    this.mid.set(room.x, room.y, 0); this.ppm = room.ppm;
    const rack = this.rack, s = useWardrobe.getState();
    this.tube.visible = this.mode === "rack" && this.inspect.value < 0.6;
    if (!rack) return false;
    this.follow(rack);
    if (this.o.reduced()) this.inspect.set(s.inspecting ? 1 : 0); else this.inspect.to(s.inspecting ? 1 : 0);
    this.inspect.step(dt); if (!s.inspecting && this.inspect.settled) this.spin = 0;
    rack.step(dt); this.report(rack);
    this.stock(rack.rail.value);
    let busy = !rack.settled || !this.inspect.settled;
    const ins = this.inspect.value, front = rack.rail.target;
    this.rail.forEach((g, i) => {
      const p = this.pieces.get(g.id);
      if (!p) return;
      const q = rack.poses[i], d = Math.abs(i - rack.rail.value), root = p.root, st = this.mode === "stand" ? standPose(i - rack.rail.value) : null, scale = this.fit(p, room) * (st ?? q).scale;
      if (p.ready && p.shown < 1) { p.shown = this.o.reduced() ? 1 : Math.min(1, p.shown + dt / 0.28); busy = true; }
      const x = st ? room.x + st.x * scale : room.x + (this.mode === "float" ? q.x * Math.min(1, room.width / 2.4) : q.x), edge = room.x + room.width / 2;
      let fade = p.shown * (1 - beat(d, this.near + 0.15, this.near + 0.9)) * (this.mode === "rack" ? 1 - beat(x, edge - 0.2, edge - 0.06) : 1);
      root.position.set(x, st ? 0 : this.mode === "rack" ? RAIL_Y - REST : room.y, st ? st.z : this.mode === "rack" ? RAIL_Z : q.z);
      if (st) fade = p.shown * st.fade;
      root.rotation.x = g.slot === "shoes" ? 0.21 : 0;
      let yaw = st ? st.yaw : this.mode === "rack" ? rackShape.restYaw * turnOf(i) * (1 - q.focus) + FOCUS_YAW * q.focus : q.yaw - (g.slot === "shoes" ? 0.7 : 0), k = scale, sway: Pick<typeof q, "roll" | "twist" | "hem" | "sleeve"> = q;
      if (this.carried?.index === i) {
        const c = this.carried.carry;
        c.step(dt, root.position); busy = true;
        root.position.set(c.pose.x, c.pose.y, c.pose.z); yaw *= 1 - c.pose.lift; sway = c.pose; fade = p.shown;
        if (c.state === "home") { this.carried = null; rack.detach(i, false); }
      } else if (this.flight?.index === i) {
        const f = this.flight; f.t = Math.min(1, f.t + dt / 0.62); busy = true;
        // It lands on the figure, which already wears it, and melts into that copy.
        const lift = this.mode === "rack" ? SHOULDER_HOOK : this.mode === "stand" ? 0 : 0.95, go = beat(f.t, 0, 0.75);
        root.position.set(f.from.x * (1 - go), f.from.y + (lift - f.from.y) * go, f.from.z * (1 - go) + 0.3 * Math.sin(Math.PI * go)); yaw = 0; sway = still;
        k = scale + (1 - scale) * go; fade = 1 - beat(f.t, 0.55, 0.95);
        if (f.t === 1) { this.flight = null; p.shown = 0; rack.detach(i, false); }
      } else if (ins > 0) {
        if (i === front) {
          const close = Math.min((room.width * 0.7) / Math.max(0.2, p.size.x), (room.height * 0.82) / Math.max(0.2, p.size.y));
          const drop = this.mode !== "float" ? (p.box.max.y + p.box.min.y) / 2 : 0;
          k = scale + (Math.min(close, scale * 1.9) - scale) * ins;
          root.position.lerp(new Vector3(room.x, room.y - drop * k, 0.35), ins); yaw = yaw * (1 - ins) + this.spin * ins; fade = p.shown;
        } else fade *= 1 - ins;
      }
      root.scale.setScalar(k);
      p.pose(sway, yaw, Math.max(q.light, ins), fade);
      const shoes = this.soles.get(g.id);
      if (shoes) {
        // The body stands on the soles, and so does what it wears.
        if (this.carried?.index !== i && this.flight?.index !== i) root.position.y += ((shoes.def.lift ?? 0) / 100) * k * (1 - ins);
        shoes.trim(p); shoes.root.position.copy(root.position); shoes.root.position.y -= ((shoes.def.lift ?? 0) / 100) * k; shoes.root.scale.copy(root.scale); shoes.pose(still, yaw, Math.max(q.light, ins), shoes.ready && p.ready ? fade : 0);
      }
    });
    return busy;
  }
  /** Hanging clothes are life size. Small things are brought closer. */
  private fit(p: Piece, room: ModeRoom): number {
    if (this.mode === "rack" || !p.ready) return 1;
    if (this.mode === "stand") return Math.min(1.12, (room.height * 0.9 + Math.min(0, room.y - room.height / 2)) / p.size.y, (room.width * 0.46) / p.size.x);
    const share = p.def.slot === "shoes" || p.def.slot === "accessory" ? 0.4 : 0.98;
    return Math.min((620 / 370) * share / Math.max(0.05, p.size.y), (p.def.slot === "shoes" ? 0.85 : 1.35) / Math.max(0.05, p.size.x), p.def.slot === "shoes" || p.def.slot === "accessory" ? 4 : 1.25);
  }

  /** Changes made outside: arrows, search, category. */
  private follow(rack: Rack): void {
    const s = useWardrobe.getState();
    if (s.index !== this.written && !this.press) { this.written = s.index; if (Number.isInteger(s.index)) { rack.rail.goTo(s.index); this.asked = this.rail[s.index]?.id ?? null; } }
    rack.present(null);
  }
  private report(rack: Rack): void {
    const s = useWardrobe.getState(), r = rack.rail, at = r.settled ? r.target : r.value;
    if (at !== s.index && (r.dragging || !Number.isInteger(s.index) || s.index === this.written)) {
      // While it travels to a place chosen outside, that choice stands.
      if (r.dragging || !Number.isInteger(s.index) || r.settled) { this.written = at; s.setIndex(at); }
    }
    const id = this.rail[r.target]?.id ?? null;
    if (r.settled && id !== this.asked) { this.asked = id; if (id !== s.focusId) s.focus(id); }
  }

  // ---- pointer, CSS pixels in the canvas ----
  private at(p: ModePointer, z: number): Vector3 {
    this.ray.setFromCamera(new Vector2((p.x / p.width) * 2 - 1, 1 - (p.y / p.height) * 2), p.camera);
    const { origin: a, direction: b } = this.ray.ray;
    return b.clone().multiplyScalar((z - a.z) / b.z).add(a);
  }
  private hit(): number {
    let best = -1, near = Infinity;
    const p = new Vector3();
    this.rail.forEach((g, i) => {
      const x = this.pieces.get(g.id);
      if (!x?.root.visible) return;
      const inv = x.root.matrixWorld.clone().invert(), local = this.ray.ray.clone().applyMatrix4(inv);
      if (!local.intersectBox(x.box, p)) return;
      const d = p.applyMatrix4(x.root.matrixWorld).distanceTo(this.ray.ray.origin);
      if (d < near) { near = d; best = i; }
    });
    return best;
  }
  boxes(camera: PerspectiveCamera): Record<string, StageRect> {
    const out: Record<string, StageRect> = {}, v = new Vector3();
    for (const [id, p] of this.pieces) {
      if (!p.root.visible) continue;
      p.root.updateWorldMatrix(true, false);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? p.box.max.x : p.box.min.x, i & 2 ? p.box.max.y : p.box.min.y, i & 4 ? p.box.max.z : p.box.min.z).applyMatrix4(p.root.matrixWorld).project(camera);
        x0 = Math.min(x0, (v.x + 1) / 2); x1 = Math.max(x1, (v.x + 1) / 2); y0 = Math.min(y0, (1 - v.y) / 2); y1 = Math.max(y1, (1 - v.y) / 2);
      }
      out[id] = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
    return out;
  }
  pick(p: ModePointer): string | null { this.at(p, 0); return this.rail[this.hit()]?.id ?? null; }
  hover(p: ModePointer): void {
    if (this.press || !this.rack) return;
    this.at(p, 0);
    const i = this.hit(); this.rack.hover(i < 0 ? null : i); this.o.invalidate();
  }
  down(at: ModePointer): void {
    const { x, y, t } = at, grab = this.at(at, 0);
    this.press = { x, y, hit: this.hit(), kind: "tap", grab, yaw: this.spin };
    if (!useWardrobe.getState().inspecting) this.rack?.rail.grab(t);
  }
  move(at: ModePointer): void {
    const { x, y, t } = at, p = this.press, rack = this.rack;
    if (!p || !rack) return;
    const dx = x - p.x, dy = y - p.y;
    if (p.kind === "tap") {
      if (Math.hypot(dx, dy) < TAP) return;
      if (useWardrobe.getState().inspecting) p.kind = "turn";
      else if (p.hit >= 0 && Math.abs(dy) > Math.abs(dx)) this.lift(p, x, y);
      else p.kind = "rail";
    }
    if (p.kind === "turn") this.spin = p.yaw + dx * 0.009;
    if (p.kind === "rail") rack.rail.drag(-dx / (this.ppm * (this.mode === "rack" ? SPACING : this.mode === "stand" ? 0.5 : 0.62)), t);
    if (p.kind === "lift" && this.carried) {
      const to = this.at(at, 0.35);
      this.carried.carry.move(to.sub(p.grab));
      const body = this.at(at, 0), slot: Slot | null = Math.abs(body.x) < 0.5 && body.y > -0.1 && body.y < 2 ? this.rail[this.carried.index].slot : null;
      const box = this.box; useWardrobe.getState().moveDrag(x + box.x, y + box.y, slot);
    }
    this.o.invalidate();
  }
  /** The canvas in the viewport, for the store, which speaks viewport pixels. */ box: StageRect = { x: 0, y: 0, width: 0, height: 0 };
  private lift(p: Press, x: number, y: number): void {
    const g = this.rail[p.hit], piece = this.pieces.get(g.id), rack = this.rack;
    if (!piece || !rack) return;
    rack.rail.release(0); p.kind = "lift";
    const carry = createCarry(swayFor(g.fabric, g.sway), this.o.reduced), home = piece.root.position;
    this.carried = { index: p.hit, carry }; carry.pick(home); rack.detach(p.hit, true);
    // Where the pointer holds it, so it does not jump.
    p.grab.set(p.grab.x - home.x, p.grab.y - home.y, 0);
    this.asked = g.id; useWardrobe.getState().startDrag(g.id, x + this.box.x, y + this.box.y);
  }
  up({ t }: ModePointer, cancelled: boolean): void {
    const p = this.press, rack = this.rack, s = useWardrobe.getState();
    this.press = null;
    if (!p || !rack) return;
    if (p.kind === "lift" && this.carried) {
      const { index, carry } = this.carried;
      if (cancelled) s.cancelDrag();
      if (!cancelled && s.drop()) { const f = carry.drop(); this.carried = null; this.flight = { index, t: 0, from: new Vector3(f.x, f.y, f.z) }; } else carry.giveBack();
    } else if (p.kind !== "turn" && !s.inspecting) {
      rack.rail.release(t);
      if (p.kind === "tap" && !cancelled && p.hit >= 0) {
        const id = this.rail[p.hit].id;
        if (p.hit === rack.rail.target && s.focusId === id) s.setInspecting(true);
        else { this.asked = id; rack.rail.goTo(p.hit); s.focus(id); }
      }
    } else if (p.kind === "tap" && p.hit < 0) s.setInspecting(false);
    this.o.invalidate();
  }
  wheel(by: number): void { if (!useWardrobe.getState().inspecting) { this.rack?.rail.wheel(by); this.o.invalidate(); } }

  dispose(): void { this.forget(); for (const id of [...this.pieces.keys()]) this.drop(id); this.hangers.dispose(); this.group.removeFromParent(); }
}

export const mount = (host: ModeHost): StageMode => new WardrobeScene(host);
