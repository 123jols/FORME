import { Box3, Group, Matrix4, Quaternion, Euler, Raycaster, Vector2, Vector3, type PerspectiveCamera } from "three";
import type { ClosetTarget } from "@/contracts";
import { layoutOf } from "@/lib/closet-space";
import { createMomentum, type Momentum } from "@/motion/momentum";
import { beat, createGlide, createPiece, stackDrop, type Glide, type Piece as Handling } from "@/motion/wardrobe";
import { currentArrangement, useClosetSpace } from "@/state/closet-space";
import { useGarmentStore } from "@/state/garments";
import { useLibrary } from "@/state/library";
import type { ModeCamera, ModeFrame, ModeHost, ModePointer, ModeRoom, StageMode } from "../stage/mode";
import type { StageRect } from "../types";
import { Hangers } from "../wardrobe/hanger";
import { exposure, Piece } from "../wardrobe/piece";
import { Card } from "./card";
import { layUnit, type Laid, type Place, type Placed } from "./contents";
import { FRONT, Furniture, type Moving } from "./furniture";
import { planCloset, UNIT, type Cell, type ClosetPlan } from "./layout";
import { ClosetMaterials } from "./materials";
import { slim } from "./slim";
import { Stock, type SoftCopy } from "./stock";

const TAP = 7, STILL = { roll: 0, twist: 0, hem: 0, sleeve: 0 };
/** Triangles for all hanging garments together. */
const HANGING = 130_000;
/** Where a lifted piece is shown, in front of any open drawer. */
const SHOW = { y: 1.2, z: 0.68 };
interface Flight { id: string; key: string; /** Where it is looked at. Stays when the piece gets another place meanwhile. */ x: number; motion: Handling; hand: Place; /** On its way onto the mannequin. */ gone: Glide | null; open: Piece | null }
const soft = (p: Placed) => p.how === "fold" || p.how === "heap";
interface Press { x: number; y: number; t: number; kind: "tap" | "slide" | "pan" | "turn" | "carry" | "none"; item: Placed | null; unit: Cell | null; from: number }

/** The user's own closet. Reads what is where from the stores, and tells them what the hand does. */
export class ClosetScene implements StageMode {
  readonly group = new Group();
  readonly alone = false;
  box: StageRect = { x: 0, y: 0, width: 0, height: 0 };
  private readonly m: ClosetMaterials;
  private readonly stock: Stock;
  private readonly hangers = new Hangers();
  private readonly spare: Group[] = [];
  private plan: ClosetPlan = planCloset([]);
  private furniture: Furniture | null = null;
  private laid = new Map<string, Laid>();
  private built = "";
  private dirty = true;
  private room: ModeRoom | null = null;
  private readonly solid = new Map<string, Piece>();
  private readonly cards = new Map<string, Card>();
  private readonly near = new Map<string, Glide>();
  private readonly flights = new Map<string, Flight>();
  private readonly seen = new Map<string, { p: Placed; box: Box3 }>();
  private pan: Momentum = createMomentum();
  private press: Press | null = null;
  private pointer: ModePointer | null = null;
  private dwell: { unit: string; t: number } | null = null;
  private spin = 0;
  private readonly ray = new Raycaster();
  private readonly stop: (() => void)[];
  /** Something changed since the last draw. While this is false and nothing moves, the matrices stay as they are. */
  private fresh = true;
  private moved = false;
  private readonly touch = () => { this.fresh = true; this.host.invalidate(); };

  constructor(private readonly host: ModeHost) {
    const again = this.touch;
    this.m = new ClosetMaterials(host.anisotropy, again);
    this.stock = new Stock(this.m.strip, host.anisotropy, again);
    this.group.add(this.stock.group); this.group.visible = false;
    const stale = () => { this.dirty = true; if (this.room) again(); };
    this.stop = [useLibrary.subscribe(stale), useGarmentStore.subscribe(stale), useClosetSpace.subscribe(() => { if (this.room) again(); })];
    void useGarmentStore.getState().load();
  }

  /** The stage asks before the first frame, so what is not laid out yet is laid out now. Otherwise the shadows end in the middle of the furniture. */
  get reach(): { x: number; half: number } { if (this.dirty) this.sync(); const l = this.plan.columns.length ? this.plan.left : -1; return { x: (l + 0.5) / 2, half: (0.5 - l) / 2 + 0.3 }; }
  private get narrow(): boolean { const r = this.room; return !!r && r.width / r.height < 1.05; }

  // ---- building ----
  private sync(): void {
    this.dirty = false; this.fresh = true;
    const layout = layoutOf(useLibrary.getState()), a = currentArrangement(), key = a.units.map((u) => `${u.id}:${u.kind}`).join();
    this.m.set(layout.finish);
    if (key !== this.built) {
      const open = new Set([...(this.furniture?.moving ?? [])].filter(([, v]) => v.slide.isOpen).map(([id]) => id));
      this.furniture?.dispose(); this.built = key;
      this.plan = planCloset(a.units); this.furniture = new Furniture(this.plan, this.m, this.host.reduced);
      for (const [id, v] of this.furniture.moving) if (open.has(id)) { v.slide.set(v.travel); v.set(); }
      this.group.add(this.furniture.group);
      const stops = this.plan.columns.map((c) => c.x + c.w / 2), at = this.pan.value;
      this.pan = createMomentum({ value: at || (stops[1] ?? stops[0] ?? 0), snaps: [...stops, 0], min: stops[0] ?? 0, max: 0, stiffness: 11 });
      for (const p of this.solid.values()) p.dispose(); this.solid.clear();
      for (const c of this.cards.values()) c.dispose(); this.cards.clear();
    }
    this.furniture?.relight();
    const byId = useGarmentStore.getState().byId;
    this.laid = new Map(a.units.flatMap((u) => { const cell = this.plan.cells.get(u.id); return cell ? [[u.id, layUnit(cell, a.in[u.id] ?? [], u.capacity, byId)] as const] : []; }));
    const keys = new Set([...this.laid.values()].flatMap((l) => l.items.map((p) => p.key)));
    for (const [k, p] of this.solid) if (!keys.has(k)) { p.dispose(); this.solid.delete(k); }
    for (const [k, c] of this.cards) if (!keys.has(k)) { c.dispose(); this.cards.delete(k); }
    for (const k of this.near.keys()) if (!keys.has(k)) this.near.delete(k);
    // Moved to another drawer while in the air: it now belongs there.
    for (const f of this.flights.values()) if (!keys.has(f.key)) { const p = this.find(f.id); if (p) { f.key = p.key; this.unfold(f, p); } else { f.open?.dispose(); this.flights.delete(f.id); } }
  }
  /** Where a thing lies: in the open unit if it is there, else in its own place, else among the favourites. */
  private find(id: string): Placed | null {
    const all = [...this.laid.values()].flatMap((l) => l.items.filter((p) => p.item.id === id)), open = useClosetSpace.getState().openUnitId;
    return all.find((p) => p.unitId === open) ?? all.find((p) => p.cell.kind !== "favorites") ?? all[0] ?? null;
  }
  private placed(f: Flight): Placed | null { for (const l of this.laid.values()) { const p = l.items.find((q) => q.key === f.key); if (p) return p; } return null; }
  /** How far its drawer is out, and whether anything of it can be seen. */
  private out(cell: Cell): { v: Moving | null; z: number; shown: boolean } {
    const v = this.furniture?.moving.get(cell.id) ?? null;
    return { v, z: v && cell.kind !== "cabinet" ? v.slide.value + v.slide.slip : 0, shown: !v || v.slide.value > 1e-4 };
  }

  private solidOf(p: Placed): Piece | null {
    let s = this.solid.get(p.key);
    if (!s && p.garment) {
      const made = s = new Piece(p.garment.def, p.how === "hang", this.hangers, this.host.anisotropy, this.touch);
      this.solid.set(p.key, s); this.group.add(s.root);
      const many = p.how === "hang" || p.item.slot === "shoes" ? (this.laid.get(p.unitId)?.items.length ?? 1) : 1, share = [1, 0.5, 0.25, 0.12].find((x) => x * many * 25_000 <= HANGING) ?? 0.08;
      s.load(this.host.data.vertexCount).then(() => slim(made.root.children[0].children[0], p.garment!.def.id, share)).then(this.touch, (e: unknown) => console.error(`Could not load ${p.garment!.def.id}`, e));
    }
    if (s && p.garment) {
      s.wear(p.how === "object" && p.item.slot === "accessory" ? { ...p.garment.worn, controls: { ...p.garment.worn.controls, rest: 1 } } : p.garment.worn);
    }
    return s ?? null;
  }
  private cardOf(p: Placed): Card {
    let c = this.cards.get(p.key);
    if (!c) {
      c = new Card(p.item.image, p.hex, p.size, this.m.strip, this.furniture?.index.get(p.unitId) ?? -1, 0.85, this.touch);
      if (p.cell.kind === "rail") { const h = this.hangers.make("clips"); h.position.set(0, 0.075 + p.size[1], 0); c.root.add(h); }
      this.cards.set(p.key, c); this.group.add(c.root);
    }
    return c;
  }

  // ---- one frame ----
  update(f: ModeFrame): boolean {
    this.group.visible = f.room !== null; this.room = f.room;
    if (!f.room) { this.press = null; this.pointer = null; return false; }
    if (this.dirty) this.sync();
    const F = this.furniture, s = useClosetSpace.getState(), dt = f.dt;
    if (!F) return false;
    exposure.value = f.sample;
    this.follow();
    let busy = false;
    for (const [id, v] of F.moving) {
      if (this.press?.kind === "slide" && this.press.unit?.id === id) continue;
      // What was taken out is looked at in front of a closed drawer, not in front of its neighbours.
      const clear = s.focusItemId !== null && this.press?.kind !== "carry" && (v.cell.kind === "drawer" || v.cell.kind === "tray") && (s.view === "mannequin" || (this.flights.get(s.focusItemId)?.motion.lift ?? 0) > 0.85);
      const calls = (s.openUnitId === id && !clear) || (this.dwell?.unit === id && this.dwell.t > 0.18) || [...this.flights.values()].some((x) => x.motion.state === "placed" && this.placed(x)?.unitId === id);
      if (calls !== v.slide.isOpen || (!v.slide.settled && calls !== v.slide.target > v.travel / 2)) v.slide.animateTo(calls ? v.travel : 0);
    }
    busy = F.step(dt) || busy;
    if (!this.pan.settled) { this.pan.step(dt); busy = true; }
    if (this.dwell && this.dwell.t <= 0.18) { this.dwell.t += dt; busy = true; }
    for (const [key, g] of this.near) { g.to(s.hoverItemId && key.endsWith(`:${s.hoverItemId}`) ? 1 : 0); if (!g.settled) { g.step(dt); busy = true; } }
    if (s.hoverItemId) for (const l of this.laid.values()) for (const p of l.items) if (p.item.id === s.hoverItemId && !this.near.has(p.key)) { this.near.set(p.key, createGlide(0, 200)); busy = true; }
    busy = this.fly(dt) || busy;
    if (busy || this.moved || this.fresh) { this.fresh = false; this.draw(); }
    this.moved = busy;
    return busy;
  }

  /** What the overlay or the keyboard asked for. */
  private follow(): void {
    const s = useClosetSpace.getState(), carried = this.press?.kind === "carry" ? this.press.item?.item.id : null;
    // On the figure it is no longer in the air: the piece itself goes back to its place.
    const up = s.view === "mannequin" ? null : s.focusItemId;
    if (up && !this.flights.has(up)) { const p = this.find(up); if (p) this.lift(p, true); }
    for (const x of this.flights.values()) {
      const wanted = x.id === up || x.id === carried;
      if (x.id === up && x.id !== carried && x.motion.state !== "unfolded") { const p = this.placed(x); x.motion.to(p?.garment && soft(p) ? "unfolded" : "held"); }
      if (!wanted && x.motion.state !== "placed" && !x.gone) x.motion.to("placed");
    }
    if (!up) this.spin = 0;
  }
  private lift(p: Placed, show: boolean): Flight {
    const old = this.flights.get(p.item.id);
    if (old) return old;
    const c = p.cell, motion = createPiece({ way: c.kind === "drawer" || c.kind === "tray" || c.kind === "basket" ? "up" : "out", reduced: this.host.reduced });
    const f: Flight = { id: p.item.id, key: p.key, x: c.x + c.w / 2, motion, hand: { ...this.home(p), y: this.home(p).y + 0.1 }, gone: null, open: null };
    this.unfold(f, p);
    if (show) f.hand = this.showAt(p, f.x);
    this.flights.set(p.item.id, f);
    return f;
  }
  /** The open garment that takes over from the folded one. */
  private unfold(f: Flight, p: Placed): void {
    if (!soft(p)) { f.open?.dispose(); f.open = null; return; }
    if (p.garment && !f.open) {
      f.open = new Piece(p.garment.def, false, this.hangers, this.host.anisotropy, this.touch);
      f.open.wear(p.garment.worn); this.group.add(f.open.root);
      f.open.load(this.host.data.vertexCount).catch((e: unknown) => console.error(`Could not load ${p.garment?.def.id}`, e));
    }
  }
  private home(p: Placed): Place { const o = this.out(p.cell); return { ...p.at, z: p.at.z + o.z }; }
  private tall(p: Placed): number { return p.how === "hang" ? this.solid.get(p.key)?.size.y || 0.75 : soft(p) ? (p.garment ? this.flights.get(p.item.id)?.open?.size.y || 0.75 : 0.36) : p.how === "card" ? this.cards.get(p.key)?.size[1] ?? p.size[1] : Math.max(0.1, this.solid.get(p.key)?.size.y ?? p.size[1]); }
  /** The place in front of the furniture where a piece is looked at. Its middle is SHOW.y. */
  private showAt(p: Placed, x: number): Place {
    const t = this.tall(p), s = this.solid.get(p.key);
    const y = p.how === "hang" ? SHOW.y - (s?.ready ? (s.box.max.y + s.box.min.y) / 2 : -0.5) : soft(p) ? SHOW.y : SHOW.y - t / 2;
    return { x, y, z: SHOW.z, yaw: p.how === "object" && p.item.slot === "shoes" ? -0.5 : 0 };
  }
  private fly(dt: number): boolean {
    let busy = false;
    const carried = this.press?.kind === "carry" ? this.press.item?.item.id : null, back = useClosetSpace.getState().side === "back" ? Math.PI : 0;
    for (const f of [...this.flights.values()]) {
      const p = this.placed(f);
      if (!p) { f.open?.dispose(); this.flights.delete(f.id); continue; }
      if (f.gone) { f.gone.step(dt); busy = true; f.hand = { x: 0, y: p.how === "hang" ? 1.55 : 1.05, z: 0.1 + 0.4 * (1 - f.gone.value), yaw: 0 }; }
      else if (f.id === carried && this.pointer) { const w = this.world(this.pointer, 0.5), t = this.tall(p); const hung = this.solid.get(p.key); f.hand = { x: w.x, y: p.how === "hang" ? Math.max(w.y + 0.15, 0.03 - (hung?.ready ? hung.box.min.y : -0.8)) : f.motion.state === "unfolded" ? w.y : w.y - Math.min(0.1, t / 2), z: 0.5, yaw: 0 }; }
      else if (f.motion.state !== "placed") { const at = this.showAt(p, f.x); f.hand = { ...at, yaw: at.yaw + this.spin + back }; }
      f.motion.step(dt, this.home(p), f.hand);
      if (!f.motion.settled) busy = true;
      if ((f.gone && f.gone.settled) || (f.motion.state === "placed" && f.motion.settled)) { f.open?.dispose(); this.flights.delete(f.id); busy = true; }
    }
    return busy;
  }

  private draw(): void {
    const F = this.furniture!, folded: SoftCopy[] = [], used = new Set<string>(), q = new Quaternion(), e = new Euler();
    this.seen.clear();
    const box = (p: Placed, x: number, y0: number, z: number, w: number, h: number, d: number) => { this.seen.set(p.key, { p, box: new Box3(new Vector3(x - w / 2, y0, z - d / 2), new Vector3(x + w / 2, y0 + h, z + d / 2)) }); };
    const airborne = [...this.flights.values()];
    for (const l of this.laid.values()) for (const p of l.items) {
      const { z, shown } = this.out(p.cell), f = this.flights.get(p.item.id), mine = f?.key === p.key ? f : null;
      if (!shown && !mine) continue;
      const near = mine ? 0 : this.near.get(p.key)?.value ?? 0, cell = F.index.get(p.unitId) ?? -1, slides = p.cell.kind === "drawer" || p.cell.kind === "tray";
      const at: Place = mine ? { ...mine.motion.pose } : { ...p.at, z: p.at.z + z }, lift = mine?.motion.lift ?? 0, fade = (mine?.motion.fade ?? 1) * (mine?.gone ? 1 - beat(mine.gone.value, 0.5, 0.95) : 1);
      if (!mine) {
        if (p.how === "fold" || p.how === "heap") {
          at.z += near * (slides ? 0.012 : 0.03);
          // The pile opens a little above the piece under the pointer and settles into the gap of one that is taken.
          for (const o of l.items) if (o.stack === p.stack && o.level < p.level && p.how === "fold") {
            at.y += 0.012 * (this.near.get(o.key)?.value ?? 0);
            const t = airborne.find((a) => a.key === o.key); if (t) at.y += stackDrop(t.motion.lift, o.size[1]);
          }
        } else if (p.how === "hang" || p.cell.kind === "rail") {
          at.z += near * 0.09; at.yaw *= 1 - 0.3 * near;
          for (const o of l.items) { const d = p.level - o.level, k = this.near.get(o.key)?.value ?? 0; if (k && d) at.x += (Math.sign(d) * 0.03 * k) / Math.abs(d); }
        } else at.z += near * 0.025;
      }
      if (p.how === "fold" || p.how === "heap") {
        const shape = mine?.motion.shape, [w, h, d] = p.size, press = p.press + (1 - p.press) * lift, scale = shape?.foldedScale ?? 1, pitch = shape ? (p.garment ? shape.pitch : beat(lift, 0.5, 1) * 1.15) : 0;
        if ((shape?.folded ?? 1) > 0.5 && fade > 0.4) {
          // Turns about its middle, so it does not swing away while it tips towards the viewer.
          const m = new Matrix4().compose(new Vector3(at.x, at.y + (h / 2) * beat(lift, 0, 1), at.z), q.setFromEuler(e.set(pitch, at.yaw, 0, "YXZ")), new Vector3(scale, press * scale, scale));
          if (lift > 0) m.multiply(new Matrix4().makeTranslation(0, (-h / 2) * beat(lift, 0, 1), 0));
          folded.push({ shape: p.how === "heap" ? "heap" : p.shape, fabric: p.fabric, hex: p.hex, matrix: m, cell: lift > 0.3 || slides ? -1 : cell, open: Math.min(1, (slides || p.how === "heap" ? 0.84 : 0.78) + lift) });
        }
        if (mine?.open?.ready && shape && shape.open > 0) {
          const o = mine.open; o.root.position.set(at.x, at.y + ((1 - shape.drop) * o.size.y) / 2, at.z + 0.012); o.root.scale.set(shape.spread, shape.drop, 1);
          o.pose({ ...STILL, hem: 0.02 * shape.slack }, at.yaw, 0.75, shape.open * fade);
          box(p, at.x, at.y - o.size.y / 2, at.z, o.size.x, o.size.y, 0.2);
        } else { if (mine?.open) mine.open.root.visible = false; box(p, at.x, at.y, at.z, w, Math.max(0.012, h), d); }
      } else if (p.garment) {
        const s = this.solidOf(p); used.add(p.key);
        if (!s) continue;
        const hang = p.how === "hang", y = hang ? at.y : at.y - s.box.min.y;
        s.root.position.set(at.x, y, at.z); s.root.rotation.x = slides && p.how === "object" ? 0.85 * lift : 0; s.pose(STILL, at.yaw, 0.55 + 0.45 * Math.max(near, lift), fade);
        const c = Math.abs(Math.cos(at.yaw)), n = Math.abs(Math.sin(at.yaw)), sx = s.size.x || p.size[0], sy = s.size.y || p.size[1], sz = s.size.z || p.size[2];
        box(p, at.x, hang ? y + (s.ready ? s.box.min.y : -0.8) : at.y, at.z, hang && !lift ? 0.085 : c * sx + n * sz, sy, n * sx + c * sz);
      } else {
        const c = this.cardOf(p), flat = (slides || p.cell.kind === "basket") && lift < 1; used.add(p.key);
        const tip = flat ? -Math.PI / 2 * (1 - lift) : p.cell.kind === "rail" ? 0 : -0.09 * (1 - lift), hang = p.cell.kind === "rail" ? c.size[1] + 0.075 : 0;
        c.root.visible = fade > 0.5; c.root.rotation.set(tip, at.yaw, 0, "YXZ"); c.root.position.set(at.x, at.y - hang + (flat ? 0.002 : 0), at.z + (flat ? (c.size[1] / 2) * (1 - lift) : 0));
        if (flat) box(p, at.x, at.y, at.z, c.size[0], 0.02, c.size[1]); else box(p, at.x, at.y - hang, at.z, c.size[0], c.size[1], 0.03);
      }
    }
    for (const [k, s] of this.solid) if (!used.has(k)) { s.dispose(); this.solid.delete(k); }
    for (const [k, c] of this.cards) if (!used.has(k)) c.root.visible = false;
    this.stock.show(folded);
    // Two empty hangers wait on every rail.
    let n = 0;
    for (const [id, l] of this.laid) if (this.plan.cells.get(id)?.kind === "rail") for (const step of [0, 1]) {
      const h = (this.spare[n] ??= this.hangers.make("shoulders")); if (!h.parent) this.group.add(h);
      h.visible = true; h.position.set(Math.min(l.next.at.x + step * 0.088, this.plan.cells.get(id)!.x + this.plan.cells.get(id)!.w - 0.05), l.next.at.y, l.next.at.z); h.rotation.y = l.next.at.yaw + step * 0.06; n++;
    }
    this.spare.slice(n).forEach((h) => { h.visible = false; });
  }

  // ---- camera ----
  camera(): ModeCamera | null {
    const c = this.view(), r = this.room, { width: w, height: h } = this.box;
    if (!c || !r || !h || c.eye < c.y + 0.5) return c;
    // Looking down into something: a tall screen must not move the eye back, or the front would hide what lies inside.
    const lens = c.focal ?? 60, away = (lens / 24) * c.height * 1.19, scale = Math.min((r.width * r.ppm) / c.width, (r.height * r.ppm) / c.height);
    return { ...c, focal: Math.min(lens, (away * scale * (h >= w ? 36 : 24)) / h) };
  }
  private view(): ModeCamera | null {
    const s = useClosetSpace.getState(), carry = this.press?.kind === "carry";
    if (!this.plan.columns.length) return null;
    if (s.view === "mannequin" && !carry) return { x: 0, y: 0.9, z: 0, width: 1, height: 2.05, eye: 1.2, focal: 70 };
    const up = s.focusItemId && !carry ? this.flights.get(s.focusItemId) : null, p = up && this.placed(up);
    if (p) { const t = this.tall(p), wide = soft(p) || p.how === "hang" ? 0.86 : 0.3; return { x: up.x, y: SHOW.y, z: SHOW.z, width: Math.max(wide, t * 0.8), height: Math.max(0.3, t * 1.4), eye: SHOW.y + 0.1, focal: 70 }; }
    const c = s.openUnitId && !carry ? this.plan.cells.get(s.openUnitId) : null, x = c ? c.x + c.w / 2 : 0;
    if (c) switch (c.kind) {
      case "drawer": return { x, y: c.y + c.h * 0.5, z: 0.2, width: 1.0, height: 0.84, eye: c.y + 1.92, focal: 56 };
      case "tray": return { x, y: c.y + 0.03, z: 0.2, width: 0.96, height: 0.72, eye: c.y + 1.75, focal: 60 };
      case "cabinet": return { x, y: c.y + c.h / 2, z: 0, width: 1.5, height: c.h + 0.24, eye: c.y + c.h * 0.95, focal: 55 };
      case "rail": return { x, y: c.y + c.h - 0.55, z: -0.1, width: 1.24, height: 1.3, eye: c.y + c.h - 0.5, focal: 55 };
      case "basket": return { x, y: c.y + c.h * 0.6, z: -0.2, width: 0.8, height: 0.72, eye: c.y + 1.35, focal: 50 };
      default: return { x, y: c.y + c.h / 2, z: -0.1, width: 0.98, height: Math.max(0.6, c.h + 0.2), eye: c.y + c.h * 0.78, focal: 55 };
    }
    const tall = UNIT.height + 0.24, y = UNIT.height / 2 - 0.02;
    if (this.narrow && !carry) return { x: this.pan.value, y, z: 0, width: 1.14, height: tall, eye: 1.3, focal: 60 };
    const l = this.plan.left - 0.05, r = 0.42;
    return { x: (l + r) / 2, y, z: 0, width: r - l, height: tall, eye: 1.3, focal: 44 };
  }

  // ---- pointer ----
  private aim(p: ModePointer): void { this.ray.setFromCamera(new Vector2((p.x / p.width) * 2 - 1, 1 - (p.y / p.height) * 2), p.camera); }
  private world(p: ModePointer, z: number): Vector3 { this.aim(p); const { origin: a, direction: b } = this.ray.ray; return b.clone().multiplyScalar((z - a.z) / b.z).add(a); }
  /** What can be taken hold of on a unit: its front if it has one, else its opening. */
  private face(c: Cell): Box3 {
    const v = this.furniture?.moving.get(c.id), x0 = c.x, x1 = c.x + c.w;
    if (v && c.kind !== "cabinet") return new Box3(new Vector3(x0, c.y, v.slide.value - FRONT), new Vector3(x1, c.y + c.h, v.slide.value + 0.03));
    if (c.kind === "basket") return new Box3(new Vector3(x0, c.y, -0.45), new Vector3(x1, c.y + c.h + 0.04, -0.09));
    return new Box3(new Vector3(x0, c.y, -UNIT.depth), new Vector3(x1, c.y + c.h, 0));
  }
  private under(p: ModePointer, skip?: string): { item: Placed | null; unit: Cell | null } {
    this.aim(p);
    const at = new Vector3(), from = this.ray.ray.origin;
    let item: Placed | null = null, unit: Cell | null = null, a = Infinity, b = Infinity;
    for (const { p: q, box } of this.seen.values()) if (q.item.id !== skip && this.ray.ray.intersectBox(box, at)) { const d = at.distanceTo(from) - (this.flights.has(q.item.id) ? 1 : 0); if (d < a) { a = d; item = q; } }
    for (const c of this.plan.cells.values()) if (this.ray.ray.intersectBox(this.face(c), at)) { const d = at.distanceTo(from) - (c.kind === "basket" ? 0.4 : 0); if (d < b) { b = d; unit = c; } }
    // A front that is closed or in the way hides what lies behind it.
    const slides = unit && (unit.kind === "drawer" || unit.kind === "tray");
    return { item: item && slides && b < a - 0.001 ? null : item, unit };
  }
  private onFigure(p: ModePointer): boolean { const w = this.world(p, 0); return Math.abs(w.x) < 0.42 && w.y > -0.05 && w.y < 1.95; }
  hits(p: ModePointer): boolean { const s = useClosetSpace.getState(), u = this.under(p); return !!u.item || !!u.unit || ((!!s.openUnitId || !!s.focusItemId || this.narrow) && !this.onFigure(p)); }
  pick(p: ModePointer): string | null { const u = this.under(p); return u.item?.item.id ?? u.unit?.id ?? null; }
  hover(p: ModePointer): void { if (!this.press) useClosetSpace.getState().setHover(this.under(p).item?.item.id ?? null); }
  down(p: ModePointer): void { this.press = { x: p.x, y: p.y, t: p.t, kind: "tap", ...this.under(p), from: 0 }; this.pointer = p; }
  move(p: ModePointer): void {
    const g = this.press, s = useClosetSpace.getState(), ppm = this.room?.ppm ?? 400;
    if (!g) return;
    this.pointer = p;
    const dx = p.x - g.x, dy = p.y - g.y, flat = Math.abs(dx) > Math.abs(dy), v = g.unit ? this.furniture?.moving.get(g.unit.id) : undefined;
    if (g.kind === "tap") {
      if (Math.hypot(dx, dy) < TAP) return;
      const overview = this.narrow && !s.openUnitId && !s.focusItemId;
      if (s.focusItemId && g.item?.item.id === s.focusItemId && flat) { g.kind = "turn"; g.from = this.spin; }
      else if (overview && flat) { g.kind = "pan"; g.from = this.pan.value; this.pan.grab(p.t); }
      else if (g.item) { g.kind = "carry"; s.setHover(null); s.startDrag(g.item.item.id, p.x + this.box.x, p.y + this.box.y); this.lift(g.item, false).motion.to(s.focusItemId === g.item.item.id && g.item.how === "fold" && g.item.garment ? "unfolded" : "held"); }
      else if (v && (g.unit!.kind === "cabinet" ? flat : !flat)) { g.kind = "slide"; g.from = v.slide.value; v.slide.grab(p.t); }
      else g.kind = "none";
    }
    if (g.kind === "turn") this.spin = g.from + dx * 0.009;
    if (g.kind === "pan") this.pan.drag(g.from - dx / ppm, p.t);
    if (g.kind === "slide" && v) {
      // A door follows the hand away from the middle; a drawer comes with a pull downwards, towards the viewer.
      const right = g.unit!.x + g.unit!.w / 2 < this.world({ ...p, x: g.x, y: g.y }, 0).x;
      v.slide.drag(g.from + (g.unit!.kind === "cabinet" ? ((right ? dx : -dx) / ppm) * 2.2 : dy / ppm), p.t); v.set();
    }
    if (g.kind === "carry" && g.item) {
      const over = this.target(p, g.item.item.id);
      s.moveDrag(p.x + this.box.x, p.y + this.box.y, over);
      const unit = over?.kind === "unit" ? over.unitId : null;
      if (unit !== this.dwell?.unit) this.dwell = unit ? { unit, t: 0 } : null;
    }
    this.touch();
  }
  private target(p: ModePointer, id: string): ClosetTarget | null {
    if (this.onFigure(p)) return { kind: "mannequin" };
    const u = this.under(p, id), unit = u.item?.unitId ?? u.unit?.id;
    if (!unit) return null;
    const at = u.item ? indexIn(this.laid.get(unit), u.item.item.id) : undefined;
    return { kind: "unit", unitId: unit, ...(at === undefined ? {} : { at }) };
  }
  up(p: ModePointer, cancelled: boolean): void {
    const g = this.press, s = useClosetSpace.getState();
    this.press = null; this.dwell = null;
    if (!g) return;
    const v = g.unit ? this.furniture?.moving.get(g.unit.id) : undefined;
    if (g.kind === "carry" && g.item) {
      const f = this.flights.get(g.item.item.id);
      if (cancelled) s.cancelDrag();
      const done = cancelled ? null : s.drop();
      if (done === "worn" && f) { f.gone = createGlide(0, 620); f.gone.to(1); }
      if (done) s.focus(null);
    } else if (g.kind === "pan") this.pan.release(p.t);
    else if (g.kind === "slide" && v && g.unit) {
      v.slide.release(p.t);
      if (v.slide.isOpen) s.setOpen(g.unit.id); else if (s.openUnitId === g.unit.id) s.setOpen(null);
    } else if (g.kind === "tap" && !cancelled) {
      if (s.focusItemId) { if (g.item?.item.id !== s.focusItemId) s.focus(null); }
      else if (g.item && (g.item.unitId === s.openUnitId || !this.narrow)) { if (g.item.unitId !== s.openUnitId) s.setOpen(g.item.unitId); s.focus(g.item.item.id); }
      else if (g.unit) s.setOpen(s.openUnitId === g.unit.id ? null : g.unit.id);
      else s.setOpen(null);
    }
    this.touch();
  }
  wheel(by: number): void { if (this.narrow && !useClosetSpace.getState().openUnitId) { this.pan.fling(by * 6); this.touch(); } }

  /** Every unit by its id (a drawer by its front), things that are drawn by theirs, and the free place of an open unit as add:<unit id>. */
  boxes(camera: PerspectiveCamera): Record<string, StageRect> {
    const out: Record<string, StageRect> = {}, v = new Vector3(), open = useClosetSpace.getState().openUnitId;
    const put = (id: string, b: Box3) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
        x0 = Math.min(x0, (v.x + 1) / 2); x1 = Math.max(x1, (v.x + 1) / 2); y0 = Math.min(y0, (1 - v.y) / 2); y1 = Math.max(y1, (1 - v.y) / 2);
      }
      out[id] = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    };
    if (!this.room) return out;
    for (const c of this.plan.cells.values()) {
      const f = this.face(c); if (c.kind !== "drawer" && c.kind !== "tray" && c.kind !== "basket") f.min.z = f.max.z - 0.001;
      put(c.id, f);
      const l = this.laid.get(c.id);
      if (l && (c.id === open || c.kind === "rail")) { const { at, size: [w, h, d] } = l.next, z = at.z + this.out(c).z, y = c.kind === "rail" ? at.y - h : at.y; put(`add:${c.id}`, new Box3(new Vector3(at.x - w / 2, y, z - d / 2), new Vector3(at.x + w / 2, y + h, z + d / 2))); }
    }
    for (const { p, box } of this.seen.values()) if (!out[p.item.id] || p.unitId === open) put(p.item.id, box);
    return out;
  }

  dispose(): void {
    for (const f of this.stop) f();
    for (const f of this.flights.values()) f.open?.dispose();
    for (const p of this.solid.values()) p.dispose();
    for (const c of this.cards.values()) c.dispose();
    this.furniture?.dispose(); this.stock.dispose(); this.m.dispose(); this.hangers.dispose(); this.group.removeFromParent();
  }
}
const indexIn = (l: Laid | undefined, id: string): number | undefined => { const i = l?.items.findIndex((p) => p.item.id === id) ?? -1; return i < 0 ? undefined : i; };
