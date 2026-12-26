import {
  Box3, Color, DoubleSide, Group, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Raycaster, Vector2, Vector3, WebGLRenderTarget,
  type Mesh, type Object3D, type Scene, type SkinnedMesh, type Texture, type WebGLRenderer,
} from "three";
import type { BodyKey, StageCapture } from "@/contracts";
import { createMomentum, type Momentum } from "@/motion/momentum";
import { createLean } from "@/motion/wardrobe";
import type { BodyData } from "../body/data";
import { Figure } from "../body/figure";
import { facing } from "../body/tape";
import { createWardrobe } from "../garments";
import { clothOf, onCloth } from "../photo";
import { createGovernor, type Governor } from "../quality";
import { VIEW_YAW, type Opening, type StageFigure, type StageOptions, type StageRect, type CutoutOptions, type WardrobeOptions } from "../types";
import { Film, type Backdrop } from "./film";
import { applyShot, easeShot, frameShot, type Shot } from "./framing";
import type { ModeHost, ModePointer, StageMode, StageModeId } from "./mode";
import { CARD, LineUp } from "./lineup";
import { LightRig, studioReflections } from "./rig";
import { Seamless, WALL_Z } from "./seamless";
import { mount as mountRack } from "../wardrobe/rack";
import { mount as mountRail } from "../wardrobe/scene";
import { APPEARANCE_SET, surroundings, type Surroundings } from "./sets";
import { box, disposeSet, paint, put } from "./sets/kit";

const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
const TAU = Math.PI * 2;
/** Shoulder room of one figure, and the distance between figures side by side, metres. */
const WIDE = 0.86, APART = 0.98;
/** Renders averaged for a still picture on screen, and for a saved one. */
const STILL = 128, CAPTURE = 192;
/** Paper and sets fill the whole picture, so nothing is added behind them. */
const BLANK: Backdrop = { color: new Color(0, 0, 0), opacity: 1 };
/** The live figure keeps this name while looks go by, so editing one starts from exactly what is seen. */
const LIVE = "main";
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

interface Entry { spec: StageFigure; figure: Figure; pivot: Group; /** What the seated pose sits on. */ seat: Mesh; /** Photos and prints it wears, to notice a change. */ cloth?: string }

/** Everything that happens on the stage. React only hands it options and frames. */
export class StageEngine {
  readonly yaw: Momentum = createMomentum({
    friction: 3.6, snaps: [0, Math.PI / 2, Math.PI, -Math.PI / 2], snapRadius: 0.2, period: TAU, maxSpeed: 14, stiffness: 11,
  });
  onYaw: ((yaw: number) => void) | null = null;
  private readonly camera = new PerspectiveCamera();
  private readonly film: Film;
  private readonly rig: LightRig;
  private readonly floor = new Seamless();
  private readonly entries = new Map<string, Entry>();
  private reflections: ReturnType<typeof studioReflections> | null = null;
  private envTint = "";
  private options: StageOptions | null = null;
  private place: Surroundings | null = null;
  private built: Group | null = null;
  private shot: Shot | null = null;
  private readonly drift: Partial<Shot> = {};
  private zoom = 1;
  private pan = 0;
  private busy = false;
  /** Decides from real frame times what the picture may cost. */ readonly quality: Governor = createGovernor();
  /** A finished still picture is on the canvas. The page keeps a copy for when the graphics context is lost. */ onStill: (() => void) | null = null;
  private kept = false;
  private copied = false;
  private lost = false;
  private readonly forget: () => void;
  /** Exposures per frame while the still picture settles. */ private share = 1;
  private work: Promise<unknown> = Promise.resolve();
  private readonly garmentOptions: WardrobeOptions;
  /** Room for the clothes or the furniture in canvas pixels. null: closed. */ private room: StageRect | null = null;
  private readonly modes = new Map<StageModeId, StageMode>();
  private modeId: StageModeId = "rail";
  private readonly host: ModeHost;
  /** The canvas in the viewport. */ private box: StageRect = { x: 0, y: 0, width: 0, height: 0 };
  private gone = false;
  /** A finger is down: do not spend time on the still picture. */ held = false;
  /** Live figures of the current layout. */ private acting: StageFigure[] = [];
  private readonly line: LineUp;
  /** Turned from outside since the last frame. */ private nudged = false;
  private lineMoved = false;
  private lineWas = 0;
  /** The camera gives a little while looks go by. */ private readonly lean = createLean();
  /** Dresses the figures whose pictures stand in the line. */ private backstage: Entry | null = null;
  private sitting: { look: StageFigure; ready: boolean } | null = null;

  constructor(
    private readonly gl: WebGLRenderer, private readonly scene: Scene, private readonly data: BodyData,
    private readonly invalidate: () => void, private readonly fail: (message: string) => void,
  ) {
    gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
    gl.setClearColor(0, 0);
    this.film = new Film(gl, 4, 4);
    this.rig = new LightRig(gl.capabilities.maxTextureSize >= 8192 ? 2048 : 1024);
    this.garmentOptions = {
      invalidate: () => this.refresh(),
      onHidden: () => { for (const e of this.entries.values()) e.figure.refreshFaces(); this.backstage?.figure.refreshFaces(); this.refresh(); },
      anisotropy: Math.min(8, gl.capabilities.getMaxAnisotropy()), reducedMotion: false, warm: (g) => this.warm(g),
    };
    this.line = new LineUp(gl);
    this.host = {
      gl, data, anisotropy: this.garmentOptions.anisotropy, reduced: () => this.options?.reducedMotion ?? false,
      invalidate: () => this.refresh(), fail: (m) => this.fail(m), quality: () => this.quality.settings, warm: (g) => this.warm(g),
    };
    this.forget = onCloth(() => { for (const e of this.entries.values()) this.redress(e); });
    scene.add(this.rig.group, this.floor.mesh, this.line.group);
    this.enlist("rail", mountRail(this.host));
    this.enlist("rack", mountRack(this.host));
  }

  /** The picture has changed: start averaging again. */
  refresh(): void { this.film.count = 0; this.invalidate(); }

  set(o: StageOptions): void {
    const prev = this.options, jump = !prev || o.reducedMotion;
    const lined = o.layout === "lineup";
    this.options = o; this.garmentOptions.reducedMotion = o.reducedMotion || lined;
    const place = o.silhouette ? APPEARANCE_SET.porcelain : surroundings(o.appearance, o.scene);
    if (place !== this.place) this.enter(place);
    this.rig.aim(place.rig, o.lighting, jump, o.day, o.silhouette);
    this.floor.aim(place.paper, place.pool, place.shadow, jump, o.silhouette ? null : o.day);
    if (lined) {
      if (prev?.layout !== "lineup") this.turnTo(0, false);
      this.line.set(o.figures, JSON.stringify([o.appearance, o.scene, o.lighting, o.day, o.silhouette]));
      this.dressFront();
    } else {
      if (prev?.layout === "lineup") this.breakUp();
      this.acting = o.figures;
    }
    const seen = new Set<string>();
    for (const f of this.acting) { seen.add(f.id); this.cast(f); }
    for (const [id, e] of this.entries) if (!seen.has(id)) { this.strike(e); this.entries.delete(id); }
    const reach = o.layout === "side" ? ((o.figures.length - 1) / 2) * APART : 0;
    const area = this.mode?.reach; this.floor.reach.value = area ? Math.abs(area.x) + area.half : reach;
    this.rig.extent(area ? area.half : Math.max(place.reach ?? 1.35, reach + 1.1), area?.x);
    if (prev && prev.camera.framing !== o.camera.framing) { this.zoom = 1; this.pan = 0; }
    this.refresh();
  }

  /** Look Rotation: which look is in front, fractional while it moves. */
  setLine(index: number): void {
    if (index === this.line.index) return;
    this.line.index = index; this.lineMoved = true;
    if (this.options?.layout === "lineup" && this.line.still) { this.dressFront(); for (const f of this.acting) this.cast(f); }
    this.refresh();
  }
  /** Opens a mode in this part of the canvas, or closes it. */
  setRoom(r: StageRect | null, id: StageModeId = "rail"): void {
    const changed = (r === null) !== (this.room === null) || (r !== null && id !== this.modeId);
    if (r) this.modeId = id;
    this.room = r;
    if (r && id === "closet" && !this.modes.has(id)) this.furnish();
    if (changed && this.options) this.set(this.options);
    this.refresh();
  }
  /** The furniture is only downloaded when it is first opened. */
  private furnish(): void {
    this.load(import("../closet").then(({ mount }) => {
      if (this.gone || this.modes.has("closet")) return;
      this.enlist("closet", mount(this.host));
      if (this.options) this.set(this.options);
    }));
  }
  private enlist(id: StageModeId, m: StageMode): void { m.box = this.box; this.modes.set(id, m); this.scene.add(m.group); }
  setBox(b: StageRect): void { this.box = b; for (const m of this.modes.values()) m.box = b; }
  private get mode(): StageMode | null { return this.room ? this.modes.get(this.modeId) ?? null : null; }
  private spot(x: number, y: number, t: number): ModePointer { return { x, y, t, camera: this.camera, width: this.box.width, height: this.box.height }; }
  /** Whether a finger down here belongs to the mode. CSS pixels in the canvas, like the following. */
  roomHits(x: number, y: number, t: number): boolean { return this.inRoom(x, y) && !!this.mode?.hits(this.spot(x, y, t)); }
  roomDown(x: number, y: number, t: number): void { this.mode?.down(this.spot(x, y, t)); }
  roomMove(x: number, y: number, t: number): void { this.mode?.move(this.spot(x, y, t)); }
  roomUp(x: number, y: number, t: number, cancelled: boolean): void { this.mode?.up(this.spot(x, y, t), cancelled); }
  roomHover(x: number, y: number, t: number): void { this.mode?.hover(this.spot(x, y, t)); }
  roomWheel(by: number): void { this.mode?.wheel(by); }
  /** Whether a point on the canvas belongs to the clothes. */
  inRoom(x: number, y: number): boolean { const r = this.room; return !!r && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height; }
  /** Boxes of the clothes on the rail, 0..1 of the canvas. */
  railBoxes(): Record<string, StageRect> { return this.mode?.boxes(this.camera) ?? {}; }
  private dressFront(): void {
    const look = this.line.front;
    this.acting = look ? [{ ...look, id: LIVE }] : [];
    if (!look || this.line.live === look.id) return;
    const now = this.entries.get(LIVE)?.spec;
    if (now && this.line.live === null && JSON.stringify([now.items, now.pose]) === JSON.stringify([look.items, look.pose])) { this.line.live = look.id; return; }
    this.line.live = null;
    // After cast() has asked for the clothes.
    void Promise.resolve().then(() => this.ready()).then(() => { if (this.line.front?.id === look.id && this.line.still) { this.line.live = look.id; this.refresh(); } });
  }
  private breakUp(): void { this.line.clear(); this.sitting = null; if (this.backstage) this.strike(this.backstage); this.backstage = null; }

  /** Takes the missing pictures of the line-up, a few exposures per frame. Returns whether there is more to do now. */
  private picture(shot: Shot, width: number, height: number, n: number): boolean {
    // Never while the lights are still coming up.
    if (this.opening) return false;
    const look = this.sitting ? null : this.line.next();
    if (look) {
      const sitting = { look, ready: false }, e = (this.backstage ??= this.hire({ ...look, id: "backstage" }));
      this.sitting = sitting; e.pivot.visible = false;
      e.figure.setFinish(look.finish); e.figure.setMeasurements(look.measurements, look.model); e.figure.setPose(look.pose);
      e.figure.setItems(look.items).catch(() => undefined).then(() => { sitting.ready = true; this.invalidate(); });
    }
    const s = this.sitting, e = this.backstage;
    if (!s?.ready || !e) return false;
    const film = this.line.roll(), stage = [...this.entries.values()].map((x) => x.pivot), y = CARD.height / 2 - CARD.below;
    if (film.count === 0) { e.figure.settle(); e.pivot.rotation.y = e.figure.poseYaw; }
    // Taken from as far away as the live camera, so that both have the same perspective.
    const away = this.distance(shot, width, height);
    const near: Shot = { x: 0, y, z: 0, eye: y, scale: Math.log(CARD.py / CARD.height), focal: Math.log((36 * away) / CARD.height), shiftX: 0, shiftY: 0 };
    const seen = stage.map((p) => p.visible), paper = this.floor.mesh.visible, set = this.built?.visible ?? false;
    for (const p of stage) p.visible = false;
    if (this.built) this.built.visible = false;
    this.line.group.visible = false; this.floor.mesh.visible = true; this.floor.bare = true; e.pivot.visible = true;
    this.expose(film, near, null, CARD.px, CARD.py, n);
    e.pivot.visible = false; this.floor.bare = false; this.floor.mesh.visible = paper; this.line.group.visible = true;
    if (this.built) this.built.visible = set;
    stage.forEach((p, i) => { p.visible = seen[i]; });
    if (film.count >= CARD.samples) { this.line.keep(s.look); this.sitting = null; this.refresh(); }
    return true;
  }

  private distance(s: Shot, width: number, height: number): number { return height / (Math.exp(s.scale) * ((height >= width ? 36 : 24) / Math.exp(s.focal))); }
  private hire(f: StageFigure): Entry {
    const figure = new Figure(this.data, this.garmentOptions), pivot = new Group();
    figure.setWardrobe(createWardrobe(figure, this.garmentOptions));
    const seat = put(pivot, box(0.44, 1, 0.42), paint("#e6e2da", { roughness: 0.85 }), 0, 0, 0);
    seat.visible = false;
    pivot.add(figure.group); this.scene.add(pivot);
    return { spec: f, figure, pivot, seat };
  }
  private cast(f: StageFigure): void {
    let e = this.entries.get(f.id);
    const fresh = !e;
    if (!e) {
      e = this.hire(f);
      this.entries.set(f.id, e);
    }
    const worn = e.spec.items; e.spec = f;
    e.figure.setFinish(f.finish); e.figure.setMeasurements(f.measurements, f.model); e.figure.setPose(f.pose);
    if (fresh || worn !== f.items) this.load(e.figure.setItems(f.items));
  }

  private strike(e: Entry): void { e.figure.dispose(); disposeSet(e.pivot); }

  private load(p: Promise<void>): void {
    const safe = p.catch((e: unknown) => this.fail(e instanceof Error ? e.message : "A garment could not be loaded."));
    this.work = Promise.all([this.work, safe]).then(() => this.refresh());
  }
  /** The opening sequence, each part 0..1. null: it is over. */ private opening: Opening | null = null;
  setOpening(p: Opening | null): void {
    this.opening = p && { ...p }; this.rig.dim = p?.light ?? 1; this.floor.ground.value = p?.ground ?? 1; this.refresh();
  }
  /** Resolves when everything asked for so far has arrived. */
  async ready(): Promise<void> { let w; do { w = this.work; await w; } while (w !== this.work); }

  private enter(place: Surroundings): void {
    this.place = place;
    if (this.envTint !== place.rig.env.color) this.reflect(place.rig.env.color);
    const swap = (g: Group | null) => {
      if (this.place !== place) { if (g) disposeSet(g); return; }
      if (this.built) disposeSet(this.built);
      this.built = g; this.floor.mesh.visible = !g;
      this.rig.extent(Math.max(place.reach ?? 1.35, this.floor.reach.value + 1.1));
      if (g) this.scene.add(g);
      this.refresh();
    };
    if (place.build) this.load(place.build().then((make) => swap(make()))); else swap(null);
  }
  private reflect(tint: string): void {
    this.reflections?.dispose();
    this.envTint = tint; this.reflections = studioReflections(this.gl, tint); this.scene.environment = this.reflections.texture;
  }
  /** The browser took the graphics context away. Everything stays in memory; only the picture stops. */
  lose(): void { this.lost = true; this.quality.lost(); }
  /** And gave it back. */
  restore(): void { this.lost = this.kept = this.copied = false; if (this.envTint) this.reflect(this.envTint); this.line.retake(); this.refresh(); }
  /** Compiles for the target we really draw into, without stopping the picture. */
  private async warm(o: Object3D): Promise<void> {
    if (this.lost || this.gone) return;
    this.quality.excuse();
    const { gl } = this, was = gl.getRenderTarget();
    gl.setRenderTarget(this.film.frame);
    const done = gl.compileAsync(o, this.camera, this.scene);
    gl.setRenderTarget(was);
    o.traverse((m) => {
      const own = (m as Mesh).material;
      for (const x of Array.isArray(own) ? own : own ? [own] : []) for (const t of Object.values(x)) if ((t as Texture | null)?.isTexture && (t as Texture).image) gl.initTexture(t as Texture);
    });
    await done;
  }
  /** Puts a changed photo or print on what is worn. */
  private redress(e: Entry): void {
    const now = JSON.stringify(e.spec.items.map((i) => clothOf(i) ?? null));
    if (now !== e.cloth) { e.cloth = now; this.load(e.figure.setItems([...e.spec.items])); }
  }

  /** Places and turns the figures. */
  private lineUp(yaw: number): void {
    const o = this.options;
    if (!o) return;
    this.acting.forEach((f, i) => {
      const e = this.entries.get(f.id);
      if (!e) return;
      e.pivot.position.set(o.layout === "side" ? (i - (this.acting.length - 1) / 2) * APART : 0, 0, 0);
      if (o.layout === "lineup") {
        // The live figure stands in only for the look it wears, and only while there is no picture to move.
        const at = this.line.looks.findIndex((l) => l.id === this.line.live), p = this.line.stand(at - this.line.index);
        e.pivot.visible = at >= 0 && p.visible && (this.line.still || !this.line.has(this.line.live ?? ""));
        e.pivot.position.set(p.x, 0, p.z);
      }
      const h = e.figure.seatHeight;
      e.seat.visible = h !== null;
      if (h !== null) { e.seat.scale.y = h; e.seat.position.set(0, h / 2, e.figure.seatZ); }
      e.pivot.rotation.y = yaw + (f.yaw ?? 0) + e.figure.poseYaw;
    });
    if (o.layout !== "lineup") for (const e of this.entries.values()) e.pivot.visible = !this.mode?.alone;
    this.scene.updateMatrixWorld();
  }
  private goal(o: StageOptions, width: number, height: number, zoom = this.zoom, pan = this.pan): Shot {
    let tall = 0;
    for (const e of this.entries.values()) tall = Math.max(tall, e.figure.height + (e.figure.wardrobe?.lift ?? 0));
    const n = o.layout === "side" ? o.figures.length : 1;
    return frameShot({ width, height, camera: o.camera, insets: o.insets, tall: tall || 1.72, wide: WIDE + (n - 1) * APART, zoom, pan });
  }

  /** Where the open mode wants the camera, centred on its room. */
  private modeGoal(o: StageOptions, width: number, height: number): Shot | null {
    const c = this.mode?.camera(), r = this.room;
    if (!c || !r) return null;
    return {
      x: c.x, y: c.y, z: c.z, eye: c.eye, focal: Math.log(c.focal ?? o.camera.focal), scale: Math.log(Math.min(r.width / c.width, r.height / c.height)),
      shiftX: (r.x + r.width / 2) / width - 0.5, shiftY: (r.y + r.height / 2) / height - 0.5,
    };
  }

  /** One browser frame. Returns whether another one is needed. */
  frame(dt: number, width: number, height: number, ratio: number): boolean {
    const o = this.options;
    if (!o || this.busy || this.lost || width < 2 || height < 2) return false;
    if (this.opening) this.film.count = 0;
    const step = Math.min(dt, 0.05), k = (tau: number) => (o.reducedMotion ? 1 : ease(step, tau));
    let moving = this.opening !== null || this.nudged;
    this.nudged = false;
    if (!this.yaw.settled) { this.yaw.step(step); moving = true; this.onYaw?.(this.yaw.value); }
    for (const e of this.entries.values()) moving = e.figure.tick(step) || moving;
    moving = this.rig.tick(k(0.14)) || moving;
    moving = this.floor.tick(k(0.14)) || moving;
    const lined = o.layout === "lineup";
    if (lined) {
      const s = this.shot ?? this.goal(o, width, height), m = Math.exp(s.scale), right = o.insets.right ? (width * (0.5 - s.shiftX) - o.insets.right) / m : 1e3;
      moving = this.line.place(step, this.distance(s, width, height), right, (width * (0.5 - Math.abs(s.shiftX))) / m, this.film.count, o.reducedMotion) || this.lineMoved || moving;
    }
    this.lineMoved = false;
    const stop = this.modeGoal(o, width, height), goal = stop ?? this.goal(o, width, height);
    if (!stop) goal.eye = this.mode?.eye ?? goal.eye;
    this.shot ??= { ...goal, scale: goal.scale - (o.reducedMotion || this.opening ? 0 : 0.045) };
    if (this.opening) goal.scale -= 0.07 * (1 - this.opening.camera);
    moving = easeShot(this.shot, this.drift, goal, o.reducedMotion || this.opening ? 0 : step, 0.62) || moving;

    let view = this.shot;
    if (lined && !o.reducedMotion) {
      this.lean.step((this.line.index - this.lineWas) / Math.max(1e-3, step), step);
      if (!this.lean.settled) {
        const away = this.distance(view, width, height);
        view = { ...view, x: view.x + this.lean.x, scale: view.scale - Math.log(1 + this.lean.z / away) }; moving = true;
      }
    }
    this.lineWas = this.line.index;
    const fine = moving ? Math.min(ratio, Math.sqrt(this.quality.settings.movingPixels / (width * height))) : ratio;
    const w = Math.round(width * fine), h = Math.round(height * fine);
    if (this.film.width !== w || this.film.height !== h) this.film.resize(w, h);
    this.quality.frame(dt * 1000, moving, performance.now());
    this.rig.detail(this.quality.settings.shadow);
    if (moving) { this.film.count = 0; this.share = 1; this.kept = false; }
    else this.share = dt > 0.018 ? Math.max(1, this.share >> 1) : dt < 0.014 ? Math.min(4, this.share + 1) : this.share;
    applyShot(this.camera, view, width, height);
    const r = this.room, m = Math.exp(this.shot.scale);
    for (const [id, mode] of this.modes) {
      const here = r && id === this.modeId ? r : null;
      if (!here && !mode.group.visible) continue;
      const x = this.shot.x + (r ? r.x + r.width / 2 - width * (0.5 + this.shot.shiftX) : 0) / m, y = this.shot.y - (r ? r.y + r.height / 2 - height * (0.5 + this.shot.shiftY) : 0) / m;
      if (mode.update({ dt: step, room: here && { x, y, width: here.width / m, height: here.height / m, ppm: m }, sample: this.film.count, dark: o.appearance === "carbon" || o.scene === "graphite" })) { moving = true; this.film.count = 0; }
    }
    // Seen from the camera the wall lies farther out than the clothes before it.
    const lit = this.mode?.backlight, spot = this.floor.second.value, far = 1 - WALL_Z / this.distance(this.shot, width, height), power = lit ? 1.5 : 0;
    if (lit) { spot.x = this.shot.x + (lit.x - this.shot.x) * far; spot.y = this.shot.eye + (lit.y - this.shot.eye) * far; }
    if (spot.w !== power) { spot.w = Math.abs(power - spot.w) < 0.01 ? power : spot.w + (power - spot.w) * k(0.14); moving = true; this.film.count = 0; }
    const more = lined && this.picture(this.shot, width, height, moving ? 1 : this.share);
    if (this.film.count < STILL && (!this.held || moving || this.film.count === 0)) {
      this.lineUp(this.yaw.value);
      this.expose(this.film, view, o, width, height, moving ? (lined ? 1 : this.quality.settings.samples) : more ? 1 : this.share, moving);
    }
    this.film.print(null, BLANK);
    if (!this.kept && !moving && this.film.count >= (this.copied ? STILL : 12)) { this.kept = this.copied; this.copied = true; this.onStill?.(); }
    return moving || more || (this.film.count < STILL && !this.held);
  }

  /** Adds n renders to the film. */
  private expose(film: Film, shot: Shot, o: StageOptions | null, width: number, height: number, n: number, moving = false): void {
    const wide = 0.14 / (2 * this.rig.half);
    const { gl, scene, camera } = this, px = width / film.width;
    scene.environmentIntensity = this.rig.envIntensity;
    const split = o?.layout === "split" && o.figures.length === 2;
    for (let i = 0; i < n; i++) {
      const [jx, jy] = Film.jitter(film.count);
      // The first exposures blur their own shadows, so the picture is soft from the start and only gets cleaner.
      this.floor.blur.value = moving ? wide : wide * Math.max(0, 1 - film.count / 40);
      this.floor.rough.value = moving ? 1 : Math.max(0, 1 - film.count / 40);
      this.rig.sample(film.count, moving);
      applyShot(camera, shot, width, height, jx * px, jy * px);
      const f = film.frame;
      if (split) o.figures.forEach((fig, side) => {
        const cut = Math.round(film.width * o.split);
        this.show(fig.id);
        f.scissorTest = true; f.scissor.set(side ? cut : 0, 0, side ? film.width - cut : cut, film.height);
        gl.setRenderTarget(f); gl.render(scene, camera);
      });
      else { gl.setRenderTarget(f); gl.render(scene, camera); }
      if (split) { f.scissorTest = false; f.scissor.set(0, 0, film.width, film.height); this.show(); }
      film.expose();
    }
  }
  private show(only?: string): void { for (const [id, e] of this.entries) e.pivot.visible = !only || id === only; }

  // ---- input ----
  zoomBy(f: number): void { this.zoom = Math.min(5, Math.max(1, this.zoom * f)); this.panBy(0); }
  /** Up and down while zoomed in, CSS pixels. */
  panBy(px: number): void {
    const room = 0.85 * (1 - 1 / this.zoom);
    this.pan = Math.min(room, Math.max(-room, this.pan + (this.shot ? px / Math.exp(this.shot.scale) : 0)));
    this.refresh();
  }
  get zoomed(): boolean { return this.zoom > 1.02; }
  resetFraming(): void { this.zoom = 1; this.pan = 0; this.refresh(); }
  turnTo(yaw: number, animate = true): void {
    const near = yaw + Math.round((this.yaw.value - yaw) / TAU) * TAU;
    if (animate && !this.options?.reducedMotion) this.yaw.animateTo(near); else { this.yaw.set(near); this.nudged = true; this.onYaw?.(near); }
    this.refresh();
  }

  /** The figure and garment under a point, x and y in 0..1 of the canvas. */
  pick(x: number, y: number): { figure: string; garment: string | null } | null {
    if (!this.shot) return null;
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    let best: { d: number; figure: string; garment: string | null } | null = null;
    for (const [id, e] of this.entries) {
      e.figure.group.traverse((m) => { if (isSkinned(m)) m.computeBoundingSphere(); });
      const hit = ray.intersectObject(e.figure.group, true)[0];
      if (hit && (!best || hit.distance < best.d)) best = { d: hit.distance, figure: id, garment: garmentOf(hit.object) };
    }
    return best && { figure: best.figure, garment: best.garment };
  }

  // ---- reading the picture ----
  /** Boxes in the picture, 0..1. */
  boxes(width: number, height: number, shot = this.shot, figureId?: string, only?: string): Record<string, StageRect> {
    const e = this.entry(figureId), all: Record<string, [number, number, number, number]> = {}, v = new Vector3();
    if (!e || !shot) return {};
    const cam = new PerspectiveCamera();
    applyShot(cam, shot, width, height);
    e.pivot.updateWorldMatrix(true, true); e.figure.skeleton.update();
    e.figure.group.traverse((mesh) => {
      if (!isSkinned(mesh)) return;
      const id = garmentOf(mesh), n = mesh.geometry.attributes.position.count, stride = only ? 1 : Math.max(1, Math.floor(n / 3000));
      if (only && id !== only) return;
      for (let i = 0; i < n; i += stride) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).project(cam);
        const x = (v.x + 1) / 2, y = (1 - v.y) / 2;
        for (const key of id ? [id, "mannequin"] : ["mannequin"]) {
          const b = (all[key] ??= [Infinity, Infinity, -Infinity, -Infinity]);
          b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
        }
      }
    });
    return Object.fromEntries(Object.entries(all).map(([k, b]) => [k, { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1] }]));
  }

  /** The part of a tape that faces the camera, left to right, 0..1 of the picture. */
  tapeLine(key: BodyKey, width: number, height: number, figureId?: string): { x: number; y: number }[] {
    const e = this.entry(figureId), t = e?.figure.tape(key);
    if (!e || !t || !this.shot || width < 2 || height < 2) return [];
    const cam = new PerspectiveCamera(), eye = new Vector3();
    applyShot(cam, this.shot, width, height); eye.setFromMatrixPosition(cam.matrixWorld);
    return facing(t.points.map((p) => { const depth = p.distanceTo(eye); p.project(cam); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, depth }; }), t.ring).map(({ x, y }) => ({ x, y }));
  }

  /** The middle of a worn piece as it stands now, world metres. The camera must aim there: a wrist can be 30 cm before the body. */
  private middle(id: string): Vector3 | null {
    const e = this.entry(), all = new Box3(), v = new Vector3();
    if (!e) return null;
    e.pivot.updateWorldMatrix(true, true); e.figure.skeleton.update();
    e.figure.group.traverse((m) => {
      if (!isSkinned(m) || garmentOf(m) !== id) return;
      for (let i = 0, n = m.geometry.attributes.position.count; i < n; i += 3) all.expandByPoint(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld));
    });
    return all.isEmpty() ? null : all.getCenter(new Vector3());
  }

  private captureYaw(o: StageCapture): number { return o.yaw ?? (o.view ? VIEW_YAW[o.view] : o.isolate ? 0 : this.yaw.value); }
  /** The framing a capture will use. The figures must already be turned. */
  private captureShot(o: StageCapture, live: StageOptions): Shot {
    const c = { ...live.camera, ...(o.framing ? { framing: o.framing } : {}) };
    const shot = this.goal({ ...live, camera: c, insets: NO_INSETS }, o.width, o.height, 1, 0);
    if (!o.isolate) return shot;
    const at = this.middle(o.isolate);
    if (!at) return shot;
    let near: Shot = { ...shot, x: at.x, y: at.y, z: at.z, eye: at.y };
    // Again from the new distance, because perspective changes the outline.
    for (let i = 0; i < 4; i++) {
      const b = this.boxes(o.width, o.height, near, undefined, o.isolate)[o.isolate];
      if (!b) return near;
      const ppm = Math.exp(near.scale), y = near.y + (0.5 - (b.y + b.height / 2)) * (o.height / ppm);
      const x = near.x + (b.x + b.width / 2 - 0.5) * (o.width / ppm);
      near = { ...near, x, y, eye: y, z: at.z, scale: near.scale + Math.log(Math.min(0.9 / b.width, 0.9 / b.height)) };
    }
    return near;
  }
  /** Boxes of a capture without rendering it. */
  captureBoxes(o: StageCapture): Record<string, StageRect> {
    if (!this.options) return {};
    const pose = (on: boolean) => { if (o.isolate) for (const e of this.entries.values()) { e.figure.display(on); e.figure.settle(); } };
    pose(true); this.lineUp(this.captureYaw(o));
    const r = this.boxes(o.width, o.height, this.captureShot(o, this.options));
    pose(false); this.lineUp(this.yaw.value);
    return r;
  }

  /** Which of the figure's parts can really be seen in a capture: each is drawn small in its own flat colour and its pixels are counted. */
  seen(o: StageCapture): Set<string> {
    const live = this.options, e = this.entry(), out = new Set<string>();
    if (!live || !e) return out;
    const { gl, scene } = this, h = 420, w = Math.max(1, Math.round((h * o.width) / o.height)), names: string[] = [], back: (() => void)[] = [];
    this.lineUp(this.captureYaw(o));
    applyShot(this.camera, this.captureShot(o, live), o.width, o.height);
    const rt = new WebGLRenderTarget(w, h), flat = (name: string) => {
      let i = names.indexOf(name);
      if (i < 0) i = names.push(name) - 1;
      return new MeshBasicMaterial({ color: new Color((i + 1) / 255, 0, 0), side: DoubleSide, toneMapped: false });
    };
    for (const c of scene.children) if (c !== e.pivot && c.visible) { c.visible = false; back.push(() => { c.visible = true; }); }
    e.pivot.traverse((x) => {
      const m = x as Mesh;
      if (!m.isMesh) return;
      const was = m.material, now = flat(garmentOf(m) ?? "mannequin");
      m.material = now; back.push(() => { m.material = was; now.dispose(); });
    });
    const shadows = gl.shadowMap.autoUpdate, px = new Uint8Array(w * h * 4), count: number[] = [];
    gl.shadowMap.autoUpdate = false; gl.setRenderTarget(rt); gl.clear(); gl.render(scene, this.camera);
    gl.readRenderTargetPixels(rt, 0, 0, w, h, px); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = shadows; rt.dispose();
    for (const f of back) f();
    for (let i = 0; i < px.length; i += 4) if (px[i]) count[px[i]] = (count[px[i]] ?? 0) + 1;
    names.forEach((name, i) => { if ((count[i + 1] ?? 0) > 14) out.add(name); });
    this.lineUp(this.yaw.value); this.refresh();
    return out;
  }

  /** Renders off screen at any size. The live view waits and is untouched. */
  cutout(o: CutoutOptions): Promise<ImageData> {
    const ppm = o.height / (o.top - o.bottom), y = (o.top + o.bottom) / 2, focal = (18 * 2 * ppm * o.away) / o.height;
    const shot: Shot = { x: 0, y, z: 0, eye: y, scale: Math.log(ppm), focal: Math.log(focal), shiftX: 0, shiftY: 0 };
    return this.capture({ width: Math.round(o.height * 0.75), height: o.height, transparent: true, yaw: o.yaw }, CAPTURE, shot);
  }
  /** cut: this shot, and no floor. */
  async capture(o: StageCapture, samples = CAPTURE, cut?: Shot): Promise<ImageData> {
    while (this.busy) await new Promise((r) => setTimeout(r, 30));
    const live = this.options;
    if (!live) throw new Error("The studio is not ready yet.");
    // The live picture stands still meanwhile, so let it become presentable first.
    for (let i = 0; i < 20 && this.film.count < 40; i++) await new Promise((r) => setTimeout(r, 20));
    this.busy = true;
    const max = this.gl.capabilities.maxTextureSize, w = Math.min(max, Math.round(o.width)), h = Math.min(max, Math.round(o.height));
    const film = new Film(this.gl, w, h, 0), hidden: Object3D[] = [];
    const hide = (x: Object3D) => { if (x.visible) { x.visible = false; hidden.push(x); } };
    const clear = !!o.transparent || !!o.isolate;
    try {
      for (const e of this.entries.values()) { e.figure.display(!!o.isolate); e.figure.settle(); if (o.isolate) e.figure.wardrobe?.isolate?.(o.isolate); }
      this.lineUp(this.captureYaw(o));
      const shot = cut ?? this.captureShot({ ...o, width: w, height: h }, live);
      if (cut) hide(this.floor.mesh);
      if ((clear || o.background) && this.built) { hide(this.built); this.floor.mesh.visible = !o.isolate; }
      if (o.isolate) {
        hide(this.floor.mesh);
        for (const e of this.entries.values()) {
          hide(e.figure.mesh); hide(e.seat);
          e.figure.wardrobe?.group.traverse((m) => { if ((m as Mesh).isMesh && garmentOf(m) !== o.isolate) hide(m); });
        }
      }
      for (const m of this.modes.values()) hide(m.group);
      this.floor.bare = clear || !!o.background;
      const back: Backdrop = o.background ? { color: new Color(o.background), opacity: 1 } : { color: BLANK.color, opacity: clear ? 0 : 1 };
      while (film.count < samples) {
        this.expose(film, shot, live, w, h, 8);
        await new Promise((r) => setTimeout(r));
      }
      return film.read(back);
    } finally {
      for (const x of hidden) x.visible = true;
      this.floor.mesh.visible = !this.built; this.floor.bare = false;
      if (o.isolate) for (const e of this.entries.values()) { e.figure.wardrobe?.isolate?.(null); e.figure.display(false); e.figure.settle(); }
      film.dispose(); this.busy = false; this.lineUp(this.yaw.value); this.refresh();
    }
  }

  private entry(id?: string): Entry | undefined { return this.entries.get(id ?? this.options?.figures[0]?.id ?? ""); }
  figure(id?: string): Figure | undefined { return this.entry(id)?.figure; }
  get currentShot(): Shot | null { return this.shot; }

  dispose(): void {
    this.gone = true; this.forget(); this.breakUp();
    for (const m of this.modes.values()) { m.group.removeFromParent(); m.dispose(); }
    for (const e of this.entries.values()) this.strike(e);
    this.entries.clear();
    if (this.built) disposeSet(this.built);
    this.floor.dispose();
    this.rig.group.removeFromParent(); this.rig.dispose(); this.reflections?.dispose(); this.film.dispose();
    this.scene.environment = null;
  }
}

const isSkinned = (o: Object3D): o is SkinnedMesh => (o as SkinnedMesh).isSkinnedMesh === true;
function garmentOf(o: Object3D | null): string | null {
  for (let p = o; p; p = p.parent) if (typeof p.userData.garmentId === "string") return p.userData.garmentId;
  return null;
}
