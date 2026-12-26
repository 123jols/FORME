import { Box3, Group, Raycaster, Vector2, Vector3, type PerspectiveCamera } from "three";
import type { GarmentDef, RackPiece } from "@/contracts";
import { beat, createCarry, createGlide, createRack, mix, swayFor, type Carry, type Rack } from "@/motion/wardrobe";
import { useGarmentStore } from "@/state/garments";
import { useLibrary } from "@/state/library";
import { isWorn, rackPieces, useRackStore } from "@/state/rack";
import { onCloth } from "../photo";
import type { ModeFrame, ModeHost, ModePointer, ModeRoom, MountMode, StageMode } from "../stage/mode";
import type { StageRect } from "../types";
import { Hangers, REST, SHOULDER_HOOK } from "./hanger";
import { crossfade, Hung, isPiece, SWAP_S, type Body } from "./hung";
import { exposure, lightOn, Piece } from "./piece";
import { Picture } from "./picture";
import { EDGE_YAW, FRONT_YAW, halfSeen, hangOut, RACK, sizeOn, standIn, windowAt, yawOf, type Stand } from "./rack-layout";
import { RackStand } from "./stand";
import { Thin } from "./thin";

const TAP = 7, STILL = { roll: 0, twist: 0, hem: 0, sleeve: 0 };
/** A dark studio has about half the light of the white one. The clothes on show get it back, evenly, so dark cloth keeps its folds and stays visible. */ const DARK = 1.7;
/** Share of the triangles kept by a garment behind the front one. */ const LESS = 0.32;
/** From the rack to the figure, seconds. */ const FLIGHT_S = 0.6;
const hangs = (p: RackPiece) => p.slot !== "shoes" && p.slot !== "accessory";
const long = (p: RackPiece) => p.category === "pants" || p.category === "dresses" || /coat|jumpsuit/i.test(p.garment?.type ?? "");
/** Largest size of a cut-out photo that stands in for a shape, metres. */
const limit = (p: RackPiece): [number, number] => (p.slot === "bottom" ? [0.5, 1] : p.slot === "shoes" ? [0.32, 0.2] : p.slot === "accessory" ? [0.24, 0.24] : [0.62, 0.72]);
/** What a piece on the rail is made from. A change means: build it again. */
const keyOf = (p: RackPiece): string => (p.garment?.glb && p.item ? p.garment.glb : `picture:${p.picture ? (p.picture.kind === "idb" ? p.picture.key : p.picture.path) : p.thing?.colors[0]}`);

interface Flight { t: number; back: boolean; from: { at: Vector3; size: number } | null }
interface Press { x: number; y: number; hit: number; kind: "tap" | "rail" | "lift" | "turn" | "none"; grab: Vector3; yaw: number }

/** THE RACK: the person's own clothes on one chrome rail beside the mannequin, in the same light and on the same floor. It reads the rack store and tells it what the hand does. */
export class RackScene implements StageMode {
  readonly group = new Group();
  readonly alone = false;
  box: StageRect = { x: 0, y: 0, width: 0, height: 0 };
  private readonly hangers = new Hangers();
  private readonly stand = new RackStand();
  private readonly hung = new Map<string, Hung>();
  private list: RackPiece[] = [];
  private rack: Rack | null = null;
  private floats = false;
  private place: Stand | null = null;
  private written = 0;
  private asked: string | null = null;
  private press: Press | null = null;
  private carried: { id: string; carry: Carry } | null = null;
  /** On their way to the body. from: where the hand let go, null: from its hook. back: another piece was chosen, so it returns. */ private readonly flights = new Map<string, Flight>();
  /** What was worn at the last look. null: a new row of clothes. */ private worn: Set<string> | null = null;
  private readonly inspect = createGlide(0, 420);
  private readonly rail = createGlide(1, 320);
  private spin = 0;
  private ppm = 400;
  private room: ModeRoom | null = null;
  private busy = true;
  /** Something changed since the last draw. While this is false and nothing moves, everything stays as it is. */ private fresh = true;
  private loading = false;
  /** Shapes from photos are made one after the other, because each takes seconds. */ private making: Promise<unknown> = Promise.resolve();
  private dark = false;
  private readonly ray = new Raycaster();
  private readonly stop: (() => void)[];

  constructor(private readonly o: ModeHost) {
    this.group.add(this.stand.root); this.group.visible = false;
    const changed = () => { if (this.room) this.touch(); };
    this.stop = [useRackStore.subscribe(changed), useLibrary.subscribe(changed), useGarmentStore.subscribe(changed), onCloth(() => { for (const { body } of this.hung.values()) if (isPiece(body) && body.item) body.wear(body.item); this.touch(); })];
  }
  private readonly touch = (): void => { this.fresh = true; this.o.invalidate(); };

  /** What light and shadow must cover: rack and mannequin together, or the mannequin alone. */
  get reach(): { x: number; half: number } {
    const s = this.place;
    if (!s) return { x: -1, half: 1.9 };
    if (s.free) return { x: 0, half: 1.35 };
    const l = s.x - (s.length / 2) * s.scale - 0.15;
    return { x: (l + 0.6) / 2, half: (0.6 - l) / 2 };
  }

  // ---- what hangs ----
  private take(): void {
    const next = rackPieces(), s = useRackStore.getState();
    if (next === this.list && this.rack) return;
    const at = this.list[this.rack?.rail.target ?? 0]?.id, same = next.length === this.list.length && next.every((p, i) => p.id === this.list[i].id);
    this.list = next; this.fresh = true;
    const keep = new Map(next.map((p) => [p.id, p]));
    for (const [id, h] of this.hung) {
      const p = keep.get(id);
      if (!p) this.drop(id);
      // Made of something else now, for example a shape instead of a photo: what is seen stays until the new one is there.
      else if (keyOf(p) !== h.key) { const { size, big, wide } = h, at = h.at.clone(), cover = h.hand(); this.hung.delete(id); const n = this.hang(p, cover, big.value); n.at.copy(at); n.size = size; n.wide = wide; }
    }
    if (same && this.rack) return;
    this.floats = next.length > 0 && !next.some(hangs); this.press = null; this.carried = null; this.flights.clear(); this.worn = null;
    // The chosen piece leads; else the one that was in front, as long as it is still there.
    const lead = Math.max(0, [s.selectedId, at].map((id) => next.findIndex((p) => p.id === id)).find((i) => i >= 0) ?? 0);
    this.written = lead; this.asked = s.selectedId; if (s.index !== lead) s.setIndex(lead);
    this.rack = createRack({ items: next.map((p) => ({ fabric: p.garment?.fabric ?? "cotton", ...(p.garment ? { sway: swayFor(p.garment.fabric, p.garment.sway) } : {}) })), index: lead, layout: this.floats ? "float" : "rack", spacing: RACK.step, reduced: this.o.reduced });
  }
  private drop(id: string): void { this.hung.get(id)?.dispose(); this.hung.delete(id); }
  /** Pieces drawn on each side of the front one: five in all, more would only hide each other. */
  private get near(): number { return Math.min(2, Math.max(1, (this.o.quality().garments - 1) / 2)); }
  /** Loads what is near, one after the other, the front piece first, and lets go of what is far. */
  private stock(at: number): void {
    const near = this.near, still = this.rack?.settled, mid = windowAt(at, this.list.length, near);
    this.list.forEach((p, i) => { if (Math.abs(i - mid) > near + 3) this.drop(p.id); });
    const next = this.loading ? undefined : this.list.map((p, i) => ({ p, d: Math.abs(i - at), out: Math.abs(i - mid) })).filter(({ p, out }) => out <= (still ? near + 1 : 2.5) && !this.hung.has(p.id)).sort((a, b) => a.d - b.d)[0]?.p;
    if (next) this.hang(next);
    const gloss = this.o.quality().reflections;
    this.list.forEach((p, i) => {
      const piece = this.hung.get(p.id)?.piece;
      if (!piece) return;
      if (p.item && piece.item !== p.item) piece.wear(p.item);
      piece.look(this.inspect.target > 0.5 && i === this.rack?.rail.target); if (still) piece.gloss(gloss);
    });
  }
  /** cover: what is seen until this is ready. */
  private hang(p: RackPiece, cover: Body | null = null, big = 0): Hung {
    const g = p.garment, picture = () => { const x = new Picture(p.picture, p.thing?.colors[0] ?? "#b9b5ac", limit(p), hangs(p), this.hangers, p.slot === "bottom" ? "clips" : "shoulders", this.touch); this.group.add(x.root); return x; };
    const keep = (h: Hung) => { this.hung.set(p.id, h); this.fresh = true; this.o.invalidate(); return h; };
    if (!g?.glb || !p.item) return keep(new Hung(keyOf(p), picture(), cover, big));
    const glb = g.glb, piece = new Piece({ ...g, glb } as GarmentDef & { glb: string }, hangs(p), this.hangers, this.o.anisotropy, this.touch), made = !!g.photo;
    piece.item = p.item; this.group.add(piece.root);
    // Its own photo is there at once and holds the place until the shape is made.
    const h = keep(new Hung(keyOf(p), piece, cover ?? (made && p.picture ? picture() : null), big)), mine = () => this.hung.get(p.id) === h;
    const load = () => piece.load(this.o.data.vertexCount, this.o.warm).then(async () => {
      if (!hangs(p) || !mine()) return;
      const t = await Thin.of(piece.cloth, glb, LESS);
      if (mine() && h.piece === piece) h.thin = t; else t.dispose();
    }).catch((e: unknown) => {
      if (!mine()) return;
      console.error(`Could not load ${g.id}`, e);
      // The screen says why a photo has no shape yet. Anything else is a fault the person should know about.
      if (!made || !h.settleForCover()) this.o.fail(`${p.name} could not be loaded.`);
    }).finally(() => { if (!made) this.loading = false; this.touch(); });
    if (made) this.making = this.making.then(() => (mine() ? load() : undefined)); else { this.loading = true; void load(); }
    return h;
  }

  // ---- one frame ----
  camera(): null { return null; }
  hits(): boolean { return true; }
  update({ dt, room, sample, dark }: ModeFrame): boolean {
    this.group.visible = room !== null; this.room = room;
    if (!room) { this.press = null; this.place = null; return false; }
    this.dark = dark; this.hangers.dark = dark; exposure.value = sample; this.take(); this.ppm = room.ppm; if (this.fresh) this.watch();
    const moved = this.settle(room, dt), rack = this.rack!, s = useRackStore.getState();
    this.follow(rack);
    const aim = (g: typeof this.inspect, v: number) => { if (this.o.reduced()) g.set(v); else g.to(v); };
    aim(this.inspect, s.inspecting ? 1 : 0); aim(this.rail, this.floats || s.inspecting || s.category === "outfits" ? 0 : 1);
    this.inspect.step(dt); this.rail.step(dt); if (!s.inspecting && this.inspect.settled) this.spin = 0;
    rack.step(dt); this.report(rack); this.stock(rack.rail.value);
    // One piece is in front. While clothes fly past there is none.
    const calmNow = Math.abs(rack.rail.velocity) < 4 && s.category !== "outfits";
    let growing = false;
    this.list.forEach((p, i) => {
      const h = this.hung.get(p.id);
      if (!h) return;
      const v = (i === rack.rail.target && calmNow) || this.carried?.id === p.id ? 1 : 0;
      aim(h.big, v); h.big.step(dt); growing ||= !h.big.settled;
      if (h.body.ready && h.swap < 1) { h.swap = !h.cover || this.o.reduced() ? 1 : Math.min(1, h.swap + dt / SWAP_S); growing = true; if (h.swap === 1) h.uncover(); }
    });
    let busy = moved || growing || !rack.settled || !this.inspect.settled || !this.rail.settled || this.flights.size > 0 || !!this.carried;
    if (busy || this.busy || this.fresh) { this.fresh = false; busy = this.draw(rack, room, dt) || busy; }
    this.busy = busy;
    return busy;
  }
  /** The rack glides to its place when the room changes. True while it does. */
  private settle(room: ModeRoom, dt: number): boolean {
    const to = standIn(room, this.list.some(long)), at = this.place;
    let moving = false;
    if (!at || at.free !== to.free || this.o.reduced()) { this.place = to; this.fresh ||= !at || at.x !== to.x || at.y !== to.y || at.scale !== to.scale; }
    else {
      const k = 1 - Math.exp(-dt / 0.11);
      for (const p of ["x", "y", "scale", "length", "room", "floor"] as const) { const d = to[p] - at[p]; if (Math.abs(d) < 5e-4) at[p] = to[p]; else { at[p] += d * k; moving = true; } }
    }
    const s = this.place!;
    this.stand.shape(to.length, s.free);
    this.stand.root.position.set(s.x, s.free ? s.y : 0, RACK.z); this.stand.root.scale.setScalar(s.scale);
    return moving;
  }
  /** A piece that has just been put on goes from its hook to the figure. Pressing another one sends it back. */
  private watch(): void {
    const { selectedId, inspecting } = useRackStore.getState(), was = this.worn, now = new Set(this.list.filter((p) => isWorn(p.id)).map((p) => p.id));
    this.worn = now;
    for (const [id, f] of this.flights) if (!now.has(id) || (selectedId && id !== selectedId)) f.back = true;
    if (!was || !selectedId || inspecting || was.has(selectedId) || !now.has(selectedId) || this.o.reduced() || this.carried) return;
    const f = this.flights.get(selectedId);
    if (f) f.back = false; else if (this.hung.get(selectedId)?.piece?.ready) this.flights.set(selectedId, { t: 0, back: false, from: null });
  }
  /** Size of a piece on the rail, against the rack. */
  private sizeOf(p: RackPiece, b: Body, front: boolean): number {
    if (hangs(p)) return sizeOn(this.place!, -b.box.min.y, b.size.x, front);
    // Among hanging clothes small things float at chest height, a little larger than life.
    return Math.min(1.7, 0.36 / Math.max(0.05, b.size.y), 0.36 / Math.max(0.05, b.size.x)) * (front ? 1.25 : 1);
  }
  /** Places on the rail, and how much the row is pressed together. */
  private row(at: number, dt: number): { x: number[]; tight: number; share: number[]; busy: boolean } {
    const near = this.near, mid = windowAt(at, this.list.length, near), k = this.o.reduced() ? 1 : 1 - Math.exp(-dt / 0.1);
    let busy = false;
    const share = this.list.map((_, i) => 1 - beat(Math.abs(i - mid), near + 0.1, near + 0.9));
    const out = hangOut(this.list.map((p, i) => {
      const h = this.hung.get(p.id), b = h?.seen;
      if (!h || !b?.ready) return { rest: 0.12, edge: 0.1, front: 0.3, ...h?.wide, big: h?.big.value ?? 0, share: share[i] };
      const rest = this.sizeOf(p, b, false), front = this.sizeOf(p, b, true), small = !hangs(p);
      const to = { rest: rest * halfSeen(b.size, small ? 0.5 : yawOf(i, 0, 0)), edge: rest * halfSeen(b.size, small ? 0.5 : EDGE_YAW), front: front * halfSeen(b.size, small ? 0.5 : FRONT_YAW) }, now = (h.wide ??= to);
      for (const a of ["rest", "edge", "front"] as const) { const d = to[a] - now[a]; if (Math.abs(d) < 1e-3) now[a] = to[a]; else { now[a] += d * k; busy = true; } }
      return { ...now, big: beat(h.big.value, 0, 1), share: share[i] };
    }), this.place!.room);
    return { ...out, share, busy };
  }
  /** Where a soft light falls on the paper behind the clothes. */
  get backlight(): { x: number; y: number } | null { return this.room && !this.place?.free ? { x: this.room.x, y: this.room.y } : null; }
  private draw(rack: Rack, room: ModeRoom, dt: number): boolean {
    const s = this.place!, ins = this.inspect.value, front = rack.rail.target, more = this.dark ? DARK : 1, ease = 1 - Math.exp(-dt / 0.09), row = this.row(rack.rail.value, dt);
    let { busy } = row;
    this.stand.show(this.rail.value);
    this.list.forEach((p, i) => {
      const h = this.hung.get(p.id);
      if (!h) return;
      const body = h.seen, q = rack.poses[i], rail = hangs(p), flight = this.flights.get(p.id), held = this.carried?.id === p.id;
      if (body.ready && body.shown < 1) { body.shown = this.o.reduced() ? 1 : Math.min(1, body.shown + dt / 0.26); busy = true; }
      // Its shape first: size and middle follow from it. On a hanger cloth is flat; looked at closely or on its way to the figure it is full.
      const big = this.floats ? 0 : beat(h.big.value, 0, 1);
      if (h.piece?.ready && rail) h.piece.fill(Math.max(big * beat(ins, 0.1, 1), flight ? beat(flight.t, 0.1, 0.8) : 0));
      const mid = (body.box.max.y + body.box.min.y) / 2, sized = (b: Body) => s.scale * mix(this.sizeOf(p, b, false), this.sizeOf(p, b, true), big);
      let k = sized(body), cover = 1;
      if (h.cover && h.body.ready) {
        // It begins at the height of the photo and grows or shrinks into its own while the photo goes.
        const a = h.cover, asPhoto = this.floats ? 1 : (sized(a) * a.size.y) / Math.max(0.05, h.body.size.y);
        k = this.floats ? k : mix(asPhoto, k, beat(h.swap, 0, 1)); cover = h.body.size.y / Math.max(0.05, a.size.y);
      }
      // Under the pointer a piece turns a little, but the row stays where it is.
      let yaw = yawOf(i, Math.max(h.big.value, 0.22 * q.focus), row.tight), x = s.x + row.x[i] * s.scale, y = s.y - REST * k, z = RACK.z + 0.08 * big, sway: typeof STILL = q;
      let fade = body.shown * beat(row.share[i], 0.05, 0.9);
      if (this.floats) {
        // Shoes and small things: the same place, closer than life, without a rail.
        k = Math.min((room.height * 0.36) / Math.max(0.05, body.size.y), (Math.min(room.width, 1.7) * 0.42) / Math.max(0.05, body.size.x, body.size.z), 4);
        x = room.x + q.x * Math.min(1, room.width / 2.4); y = room.y; z = q.z; yaw = q.yaw - (p.slot === "shoes" ? 0.7 : 0); k *= q.scale;
      } else if (!rail) { y = s.y - 0.55 * s.scale; yaw = mix(-0.55, p.slot === "shoes" ? -0.65 : FRONT_YAW, big); }
      if (held) {
        const c = this.carried!.carry; h.at.set(x, y, z); c.step(dt, h.at); busy = true;
        x = c.pose.x; y = c.pose.y; z = c.pose.z; yaw *= 1 - c.pose.lift; sway = c.pose; fade = body.shown;
        // In the hand it shrinks to life size, the size it will have on the body.
        k = h.size + ((c.state === "held" ? 1 : k) - h.size) * ease;
        if (c.state === "home") { this.carried = null; rack.detach(i, false); }
      } else if (flight) {
        // It lands on the figure, which already wears it, and melts into that copy.
        const f = flight, home = { x, y, z, k };
        f.t = Math.min(1, Math.max(0, f.t + (f.back ? -1.5 : 1) * (dt / FLIGHT_S))); busy = true;
        if (f.from) { if (f.back) { f.from.at.lerp(new Vector3(x, y, z), ease); f.from.size = mix(f.from.size, k, ease); } home.x = f.from.at.x; home.y = f.from.at.y; home.z = f.from.at.z; home.k = f.from.size; }
        const lift = rail ? (p.slot === "bottom" ? 1.13 : SHOULDER_HOOK) : p.slot === "shoes" ? 0.06 : 1.2, go = beat(f.t, 0, 0.78);
        x = mix(home.x, 0, go); y = mix(home.y, lift, go); z = mix(home.z, 0, go) + 0.35 * Math.sin(Math.PI * go); k = mix(home.k, 1, go); yaw *= 1 - go; sway = go > 0 ? STILL : q; fade = body.shown * (1 - beat(f.t, 0.5, 0.92));
        if (f.t === 1) { this.flights.delete(p.id); body.shown = 0; rack.detach(i, false); } else if (f.back && f.t === 0) { this.flights.delete(p.id); rack.detach(i, false); }
      } else if (ins > 0) {
        if (i === front) {
          const close = Math.min((room.width * 0.8) / Math.max(0.1, body.size.x), (room.height * 0.86) / Math.max(0.1, body.size.y)), more = mix(k, Math.min(close, k * 2.4), ins);
          x = mix(x, room.x, ins); y = mix(y, room.y - mid * more, ins); z = mix(z, 0.35, ins); k = more; yaw = yaw * (1 - ins) + this.spin * ins; fade = body.shown;
        } else fade *= 1 - ins;
      }
      h.size = k; h.at.set(x, y, z);
      h.thin?.use(big === 0 && ins === 0 && !held && !flight);
      const lit = Math.max(q.light, ins, big), show = (b: Body, f: number) => {
        // Photo and shape hang from the same hook and have the same height, however large each is by itself.
        const size = b === h.cover && h.body.ready ? k * cover : k;
        b.root.position.set(x, y, z); b.root.scale.setScalar(size); b.root.rotation.x = p.slot === "shoes" ? 0.21 : 0;
        if (isPiece(b)) b.pose(sway, yaw, lit, f, more); else b.pose(yaw, f, ins > 0.25, lightOn(lit) * more);
      };
      if (h.cover && h.body.ready) { const c = crossfade(h.swap); h.body.shown = Math.max(h.body.shown, h.cover.shown); show(h.body, fade * c.body); show(h.cover, fade * c.cover); }
      else { show(body, fade); if (h.cover && h.cover !== body) h.cover.root.visible = false; else if (h.body !== body) h.body.root.visible = false; }
    });
    return busy;
  }

  /** Changes made outside: arrows, a tap on the mannequin's clothes, a new piece. */
  private follow(rack: Rack): void {
    const s = useRackStore.getState();
    if (this.press) return;
    if (s.selectedId !== this.asked) { this.asked = s.selectedId; const i = this.list.findIndex((p) => p.id === s.selectedId); if (i >= 0) { rack.rail.goTo(i); this.written = s.index; return; } }
    if (s.index !== this.written) { this.written = s.index; if (Number.isInteger(s.index)) rack.rail.goTo(s.index); }
  }
  private report(rack: Rack): void {
    const s = useRackStore.getState(), r = rack.rail, at = this.list.length ? Math.min(this.list.length - 1, Math.max(0, r.settled ? r.target : r.value)) : 0;
    if (at !== s.index) { this.written = at; s.setIndex(at); }
  }

  // ---- pointer, CSS pixels in the canvas ----
  private at(p: ModePointer, z: number): Vector3 {
    this.ray.setFromCamera(new Vector2((p.x / p.width) * 2 - 1, 1 - (p.y / p.height) * 2), p.camera);
    const { origin: a, direction: b } = this.ray.ray;
    return b.clone().multiplyScalar((z - a.z) / b.z).add(a);
  }
  private hit(): number {
    let best = -1, near = Infinity;
    const p = new Vector3(), local = new Box3();
    this.list.forEach((x, i) => {
      const b = this.hung.get(x.id)?.seen;
      if (!b?.root.visible || this.flights.has(x.id)) return;
      b.root.updateWorldMatrix(true, false);
      const ray = this.ray.ray.clone().applyMatrix4(b.root.matrixWorld.clone().invert());
      // A thin thing needs a finger's width.
      if (!ray.intersectBox(local.copy(b.box).expandByScalar(0.015 / b.root.scale.x), p)) return;
      const d = p.applyMatrix4(b.root.matrixWorld).distanceTo(this.ray.ray.origin);
      if (d < near) { near = d; best = i; }
    });
    return best;
  }
  boxes(camera: PerspectiveCamera): Record<string, StageRect> {
    const out: Record<string, StageRect> = {}, v = new Vector3();
    for (const [id, h] of this.hung) {
      const b = h.seen;
      if (!b.root.visible) continue;
      b.root.updateWorldMatrix(true, false);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? b.box.max.x : b.box.min.x, i & 2 ? b.box.max.y : b.box.min.y, i & 4 ? b.box.max.z : b.box.min.z).applyMatrix4(b.root.matrixWorld).project(camera);
        x0 = Math.min(x0, (v.x + 1) / 2); x1 = Math.max(x1, (v.x + 1) / 2); y0 = Math.min(y0, (1 - v.y) / 2); y1 = Math.max(y1, (1 - v.y) / 2);
      }
      out[id] = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
    return out;
  }
  pick(p: ModePointer): string | null { this.at(p, 0); return this.list[this.hit()]?.id ?? null; }
  hover(p: ModePointer): void {
    if (this.press || !this.rack) return;
    this.at(p, 0); const i = this.hit(); this.rack.hover(i < 0 ? null : i); this.touch();
  }
  down(p: ModePointer): void {
    const grab = this.at(p, 0);
    this.press = { x: p.x, y: p.y, hit: this.hit(), kind: "tap", grab, yaw: this.spin };
    if (!useRackStore.getState().inspecting) this.rack?.rail.grab(p.t);
  }
  move(at: ModePointer): void {
    const { x, y, t } = at, p = this.press, rack = this.rack;
    if (!p || !rack) return;
    const dx = x - p.x, dy = y - p.y;
    if (p.kind === "tap") {
      if (Math.hypot(dx, dy) < TAP) return;
      if (useRackStore.getState().inspecting) p.kind = "turn";
      else if (p.hit >= 0 && this.list[p.hit].item && Math.abs(dy) > Math.abs(dx)) this.lift(p, x, y);
      else p.kind = "rail";
    }
    if (p.kind === "turn") this.spin = p.yaw + dx * 0.009;
    if (p.kind === "rail") rack.rail.drag(-dx / (this.ppm * (this.floats ? 0.62 : RACK.step * this.place!.scale)), t);
    if (p.kind === "lift" && this.carried) {
      this.carried.carry.move(this.at(at, 0.35).sub(p.grab));
      const body = this.at(at, 0); useRackStore.getState().moveDrag(x + this.box.x, y + this.box.y, Math.abs(body.x) < 0.5 && body.y > -0.1 && body.y < 2);
    }
    this.touch();
  }
  private lift(p: Press, x: number, y: number): void {
    const it = this.list[p.hit], h = this.hung.get(it.id), rack = this.rack;
    if (!h || !rack) { p.kind = "none"; return; }
    rack.rail.release(0); p.kind = "lift";
    const g = it.garment, carry = createCarry(swayFor(g?.fabric ?? "cotton", g?.sway), this.o.reduced);
    this.carried = { id: it.id, carry }; carry.pick(h.at); rack.detach(p.hit, true);
    // Where the pointer holds it, so it does not jump.
    p.grab.set(p.grab.x - h.at.x, p.grab.y - h.at.y, 0);
    useRackStore.getState().startDrag(it.id, x + this.box.x, y + this.box.y);
  }
  up({ t }: ModePointer, cancelled: boolean): void {
    const p = this.press, rack = this.rack, s = useRackStore.getState();
    this.press = null;
    if (!p || !rack) return;
    if (p.kind === "lift" && this.carried) {
      const { id, carry } = this.carried;
      if (cancelled) s.cancelDrag();
      if (!cancelled && s.drop()) { const f = carry.drop(); this.carried = null; this.flights.set(id, { t: 0, back: false, from: { at: new Vector3(f.x, f.y, f.z), size: this.hung.get(id)?.size ?? 1 } }); } else carry.giveBack();
    } else if (p.kind !== "turn" && !s.inspecting) {
      rack.rail.release(t);
      if (p.kind === "tap" && !cancelled && p.hit >= 0) {
        const { id } = this.list[p.hit];
        // The front piece is worn like any other; only one that is on already is looked at closer.
        if (p.hit === rack.rail.target && isWorn(id)) s.setInspecting(true);
        else { this.asked = id; rack.rail.goTo(p.hit); s.select(id); this.written = useRackStore.getState().index; }
      }
    } else if (p.kind === "tap" && !cancelled) s.setInspecting(false);
    this.touch();
  }
  wheel(by: number): void { if (!useRackStore.getState().inspecting) { this.rack?.rail.wheel(by); this.touch(); } }

  dispose(): void { for (const f of this.stop) f(); for (const id of [...this.hung.keys()]) this.drop(id); this.stand.dispose(); this.hangers.dispose(); this.group.removeFromParent(); }
}

export const mount: MountMode = (host) => new RackScene(host);
