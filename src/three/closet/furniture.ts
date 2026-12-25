import { CylinderGeometry, Group, Matrix4, Mesh, TubeGeometry, CatmullRomCurve3, Vector3, type BufferGeometry } from "three";
import { createDrawer, doorAngles, type Drawer } from "@/motion/wardrobe";
import { Joiner } from "./joinery";
import { UNIT, type Cell, type ClosetPlan } from "./layout";
import { STRIPS, type ClosetMaterials, type Part } from "./materials";
import { loft, type Ring } from "./soft";

const D = UNIT.depth, G = UNIT.gap, S = UNIT.shelf;
export const FRONT = 0.02, TRAVEL = 0.465, DOOR_MAX = 1.72;
/** Inside of a drawer box against its opening. */
export const BOX = { side: 0.026, wall: 0.012, base: 0.018, back: 0.055, tall: 0.74 };
export const TRAY = { cols: 5, rows: 3 };
export const RAIL = { drop: 0.085, z: -0.285, r: 0.0125 };
const shut = (k: Cell["kind"]) => k === "drawer" || k === "tray" || k === "cabinet";

/** What opens: a drawer or tray that slides, or a pair of doors. */
export interface Moving { cell: Cell; slide: Drawer; travel: number; /** Things inside belong here and travel with it. */ inside: Group; set(): void }

/** Room for contents: middle of its floor, width, depth and height. World metres, closed position. */
export interface Hollow { x: number; y: number; z: number; w: number; d: number; h: number }
export function hollow(c: Cell): Hollow {
  if (c.kind === "drawer" || c.kind === "tray") {
    const deep = D - BOX.back - FRONT - BOX.wall * 2;
    return { x: c.x + c.w / 2, y: c.y + BOX.base + (c.kind === "tray" ? 0.004 : 0), z: -FRONT - BOX.wall - deep / 2, w: c.w - 2 * (BOX.side + BOX.wall), d: deep, h: c.h - BOX.base - 0.012 };
  }
  if (c.kind === "basket") return { x: c.x + c.w / 2, y: c.y + 0.02, z: -0.27, w: c.w - 0.06, d: 0.3, h: c.h - 0.04 };
  return { x: c.x + c.w / 2, y: c.y + 0.0016, z: -(D - 0.012) / 2, w: c.w - 0.02, d: D - 0.05, h: c.h - 0.03 };
}
export const shoeShelves = (c: Cell): number[] => { const n = Math.max(1, Math.floor(c.h / 0.2)); return Array.from({ length: n }, (_, i) => c.y + (i * c.h) / n); };

/** The cabinet: everything that stands still in a few merged meshes, and one group per drawer or pair of doors. */
export class Furniture {
  readonly group = new Group();
  readonly moving = new Map<string, Moving>();
  /** Number of each opening for the strip light. */ readonly index = new Map<string, number>();
  private readonly made: BufferGeometry[] = [];

  constructor(readonly plan: ClosetPlan, private readonly m: ClosetMaterials, reduced: () => boolean) {
    const j = joiners(), { left, right, width: W, columns } = plan, H = UNIT.height, P = UNIT.plinth;
    [...plan.cells.values()].forEach((c, i) => this.index.set(c.id, i < STRIPS ? i : -1));
    m.strip.power.value.fill(0);
    if (columns.length) {
      j.outer.board({ at: [left, P, -D], size: [W, S, D], grain: 0, seed: 1 }).board({ at: [left, H - S, -D], size: [W, S, D], grain: 0, seed: 2 });
      j.outer.board({ at: [left + 0.03, 0, -D + 0.02], size: [W - 0.06, P, D - 0.07], grain: 0, open: [0.4, 0.42] });
      for (let i = 0; i <= columns.length; i++) {
        const x = i === columns.length ? right - UNIT.side : columns[i].x - UNIT.side;
        j.outer.board({ at: [x, P + S, -D], size: [UNIT.side, H - P - 2 * S, D], grain: 1, seed: 3 + i });
      }
    }
    for (const col of columns) col.cells.forEach((c, i) => {
      const above = col.cells[i + 1];
      this.lining(j, c, !above);
      // A board between two openings. Between two fronts there is only a gap.
      if (above) { const hid = shut(c.kind) && shut(above.kind); j.inner.board({ at: [c.x, c.y + c.h, -D + 0.01], size: [c.w, S, D - 0.01 - (hid ? FRONT + 0.004 : 0.004)], grain: 0, open: hid ? [0.1, 0.25] : [0.45, 0.98], cell: this.index.get(above.id) }); }
      if (c.kind === "drawer" || c.kind === "tray") this.drawer(c, col.cells[i - 1], above, reduced);
      if (c.kind === "cabinet") this.doors(c, col.cells[i - 1], above, reduced);
    });
    for (const c of plan.cells.values()) if (c.kind === "basket") basket(j, c, this.index.get(c.id) ?? -1);
    this.build(j, this.group);
  }

  private build(j: Record<Part, Joiner>, to: Group): void {
    for (const part of Object.keys(j) as Part[]) {
      if (j[part].empty) continue;
      const g = j[part].build(), mesh = new Mesh(g, this.m.parts[part]);
      mesh.castShadow = mesh.receiveShadow = true; this.made.push(g); to.add(mesh);
    }
  }

  /** Veneer on the inside of an opening, its light strip, and what is fixed in it. */
  private lining(j: Record<Part, Joiner>, c: Cell, last: boolean): void {
    const n = this.index.get(c.id) ?? -1, hid = shut(c.kind), slides = c.kind === "drawer" || c.kind === "tray", open: [number, number] = hid ? [0.12, 0.3] : [0.52, 0.98], T = 0.0025, z = -D + 0.01, deep = D - 0.0135 - (hid ? FRONT : 0);
    j.inner.board({ at: [c.x, c.y, -D], size: [c.w, c.h, 0.01], grain: 1, cell: n, open: [open[0], open[0]] });
    for (const x of [c.x, c.x + c.w - T]) j.inner.board({ at: [x, c.y, z], size: [T, c.h, deep], grain: 1, cell: n, open, round: 0.0004 });
    j.inner.board({ at: [c.x, c.y - 0.0004, z], size: [c.w, 0.0018, deep], grain: 0, cell: n, open, round: 0.0004 });
    if (last) j.inner.board({ at: [c.x, c.y + c.h - T, z], size: [c.w, T, deep], grain: 0, cell: n, open, round: 0.0004 });
    if (slides) return;
    // Let into the board above, a hand behind the front edge: a thin bright line from below, its light from everywhere else.
    const y = c.y + c.h - (last ? T : 0), sz = hid ? -0.07 : -0.055, x0 = c.x + 0.03, x1 = c.x + c.w - 0.03, tall = c.kind === "rail";
    j.metal.board({ at: [x0 - 0.003, y - 0.006, sz - 0.009], size: [x1 - x0 + 0.006, 0.0062, 0.0025], grain: 0, cell: -1, open: [0.7, 0.7] });
    const glow = new Mesh(new Joiner().board({ at: [x0, y - 0.0055, sz - 0.0065], size: [x1 - x0, 0.005, 0.013], round: 0.0005 }).build(), this.m.glow);
    this.made.push(glow.geometry); this.group.add(glow);
    if (n >= 0) { this.m.strip.lines.value[n].set(x0, x1, y - 0.012, sz); this.m.strip.power.value[n] = this.m.power * (tall ? 2.1 : c.kind === "favorites" ? 1.25 : 1); }
    if (c.kind === "rail") {
      const ry = c.y + c.h - RAIL.drop, turn = new Matrix4().makeRotationZ(Math.PI / 2);
      j.metal.add(new CylinderGeometry(RAIL.r, RAIL.r, c.w - 0.006, 28, 1, true), turn.clone().setPosition(c.x + c.w / 2, ry, RAIL.z), n, 0.8);
      for (const s of [0, 1]) j.metal.add(new CylinderGeometry(0.027, 0.027, 0.006, 32), turn.clone().setPosition(c.x + 0.0055 + s * (c.w - 0.011), ry, RAIL.z), n, 0.8);
    }
    if (c.kind === "cabinet") shoeShelves(c).slice(1).forEach((sy) => j.inner.board({ at: [c.x, sy - 0.014, -D + 0.01], size: [c.w, 0.014, D - 0.06], grain: 0, cell: n, open: [0.35, 0.8] }));
  }

  /** Top and bottom of a front: neighbouring fronts leave only a shadow gap between them. */
  private span(c: Cell, below?: Cell, above?: Cell): [number, number] {
    return [below && shut(below.kind) ? c.y - S / 2 + G / 2 : c.y + G / 2, above && shut(above.kind) ? c.y + c.h + S / 2 - G / 2 : c.y + c.h - G / 2];
  }
  private drawer(c: Cell, below: Cell | undefined, above: Cell | undefined, reduced: () => boolean): void {
    const j = joiners(), node = new Group(), inside = new Group(), [y0, y1] = this.span(c, below, above), x0 = c.x + G / 2 + 0.001, w = c.w - G - 0.002;
    j.outer.board({ at: [x0, y0, -FRONT], size: [w, y1 - y0, FRONT], grain: 1, seed: null, round: 0.0016 });
    pull(j.metal, c.x + c.w / 2, Math.min(y1 - 0.034, (y0 + y1) / 2 + 0.03), c.kind === "tray" ? 0.13 : 0.2, false);
    this.build(j, node);
    const b = joiners(), tray = c.kind === "tray", tall = Math.max(0.05, c.h * BOX.tall - BOX.base), bx = c.x + BOX.side, bw = c.w - 2 * BOX.side, back = -D + BOX.back, deep = -FRONT - back, base = c.y + BOX.base, q: [number, number] = [0.6, 0.86], rim = base + (tray ? 0.052 : tall);
    for (const x of [bx, bx + bw - BOX.wall]) b.inner.board({ at: [x, base - 0.01, back], size: [BOX.wall, rim - base + 0.01, deep], grain: 2, open: q });
    b.inner.board({ at: [bx + BOX.wall, base - 0.01, back], size: [bw - 2 * BOX.wall, rim - base + 0.004, BOX.wall], grain: 0, open: [0.62, 0.62] })
      .board({ at: [bx + BOX.wall, base - 0.01, -FRONT - BOX.wall], size: [bw - 2 * BOX.wall, rim - base + 0.004, BOX.wall], grain: 0, open: [0.8, 0.8] });
    b[tray ? "felt" : "inner"].board({ at: [bx + 0.004, base - 0.008, back + 0.004], size: [bw - 0.008, 0.008, deep - 0.008], grain: 0, open: q });
    for (const x of [bx - 0.0105, bx + bw + 0.0005]) b.metal.board({ at: [x, base + 0.004, back + 0.01], size: [0.01, 0.03, deep - 0.012], grain: 2, open: [0.4, 0.8] });
    if (tray) this.dividers(b.felt, hollow(c));
    this.build(b, inside); node.add(inside); this.group.add(node);
    const slide = createDrawer({ travel: TRAVEL, reduced }), set = () => { node.position.z = slide.value; inside.visible = slide.value > 1e-4; };
    this.moving.set(c.id, { cell: c, slide, travel: TRAVEL, inside, set }); set();
  }
  /** Felt walls between the places of the tray, and a cushion with grooves for rings in the last one. */
  private dividers(j: Joiner, h: Hollow): void {
    const x0 = h.x - h.w / 2, z0 = h.z - h.d / 2, cw = h.w / TRAY.cols, cd = h.d / TRAY.rows, open: [number, number] = [0.75, 0.85];
    for (let i = 1; i < TRAY.cols; i++) j.board({ at: [x0 + i * cw - 0.003, h.y - 0.004, z0], size: [0.006, 0.04, h.d], round: 0.0028, open });
    for (let i = 1; i < TRAY.rows; i++) j.board({ at: [x0, h.y - 0.004, z0 + i * cd - 0.003], size: [h.w, 0.038, 0.006], round: 0.0028, open });
    const roll = new CylinderGeometry(0.0105, 0.0105, cw - 0.01, 14, 1).rotateZ(Math.PI / 2);
    for (let i = 0; i < Math.floor((cd - 0.01) / 0.022); i++) j.add(roll.clone(), new Matrix4().makeTranslation(x0 + (TRAY.cols - 0.5) * cw, h.y + 0.008, z0 + h.d - 0.016 - i * 0.022), -1, 0.8);
    roll.dispose();
  }
  private doors(c: Cell, below: Cell | undefined, above: Cell | undefined, reduced: () => boolean): void {
    const [y0, y1] = this.span(c, below, above), mid = c.x + c.w / 2, slide = createDrawer({ travel: 1, reduced }), inside = new Group(), leaves: Group[] = [];
    for (const s of [0, 1]) {
      const j = joiners(), leaf = new Group(), body = new Group(), hinge = s ? c.x + c.w - 0.001 : c.x + 0.001, x = s ? mid + G / 2 : c.x + G / 2 + 0.001;
      j.outer.board({ at: [x, y0, -FRONT], size: [c.w / 2 - G - 0.001, y1 - y0, FRONT], grain: 1, seed: null, round: 0.0016 });
      pull(j.metal, mid + (s ? 0.032 : -0.032), y1 - 0.2, 0.2, true);
      this.build(j, body); body.position.x = -hinge; leaf.position.x = hinge; leaf.add(body); leaves.push(leaf); this.group.add(leaf);
    }
    this.group.add(inside);
    const set = () => { const a = doorAngles(slide.value, DOOR_MAX); leaves[0].rotation.y = -a.first; leaves[1].rotation.y = a.second; inside.visible = slide.value > 1e-4; };
    this.moving.set(c.id, { cell: c, slide, travel: 1, inside, set }); set();
  }
  /** Moves everything that opens. True while something still moves. */
  step(dt: number): boolean {
    let busy = false;
    for (const m of this.moving.values()) if (!m.slide.settled) { m.slide.step(dt); m.set(); busy = true; }
    return busy;
  }
  /** Strips are dimmer in some finishes. */
  relight(): void {
    for (const c of this.plan.cells.values()) { const n = this.index.get(c.id) ?? -1; if (n >= 0 && c.kind !== "drawer" && c.kind !== "tray" && c.kind !== "basket") this.m.strip.power.value[n] = this.m.power * (c.kind === "rail" ? 2.1 : c.kind === "favorites" ? 1.25 : 1); }
  }
  dispose(): void { for (const g of this.made) g.dispose(); this.group.removeFromParent(); }
}

const joiners = (): Record<Part, Joiner> => ({ outer: new Joiner(), inner: new Joiner(), metal: new Joiner(), felt: new Joiner(), canvas: new Joiner(), dark: new Joiner(), leather: new Joiner() });
/** A slim square bar on two posts. */
function pull(j: Joiner, x: number, y: number, long: number, upright: boolean): void {
  const b = 0.0075, out = 0.026, bar = (a: number): [number, number, number] => (upright ? [x - b / 2, y + a, out - b] : [x + a, y - b / 2, out - b]);
  j.board({ at: bar(-long / 2), size: upright ? [b, long, b] : [long, b, b], grain: upright ? 1 : 0, round: 0.0012 });
  for (const s of [-1, 1]) j.board({ at: upright ? [x - b / 2, y + s * (long / 2 - 0.022) - b / 2, 0] : [x + s * (long / 2 - 0.022) - b / 2, y - b / 2, 0], size: [b, b, out - b + 0.001], grain: 2, round: 0.0008 });
}
/** Tapered canvas basket with a turned-down lining and two leather handles. */
function basket(j: Record<Part, Joiner>, c: Cell, cell: number): void {
  const w = c.w - 0.02, d = 0.35, h = c.h - 0.06, y = c.y + 0.002, m = new Matrix4().makeTranslation(c.x + c.w / 2, y, -0.27);
  const ring = (inset: number, up: number, k = 1): Ring => ({ k, inset, y: up });
  const lean = (p: Vector3, nx: number, nz: number) => { const s = 0.0034 * Math.sin(p.x * 17 + p.y * 9) * Math.sin(p.z * 21 - p.y * 13); p.x += nx * s; p.z += nz * s; };
  j.canvas.add(loft({ w, d, r: 0.075, side: 8, corner: 6, bend: lean, rings: [ring(0, 0.004, 0), ring(0.034, 0), ring(0.027, 0.006), ring(0.02, h * 0.3), ring(0.011, h * 0.68), ring(0.006, h * 0.8)] }), m, cell, 0.72);
  // The lining is folded over the rim.
  j.canvas.add(loft({ w, d, r: 0.075, side: 8, corner: 6, bend: lean, rings: [ring(0.004, h * 0.74), ring(0, h * 0.745), ring(-0.002, h * 0.86), ring(-0.001, h * 0.985), ring(0.003, h), ring(0.008, h * 0.985), ring(0.012, h * 0.7), ring(0.02, h * 0.35), ring(0.03, 0.03), ring(0, 0.028, 0)] }), m, cell, 0.68);
  for (const s of [-1, 1]) {
    const z = -0.27 + s * (d / 2 + 0.002), x = c.x + c.w / 2, top = y + h * 0.9;
    const curve = new CatmullRomCurve3([[-0.07, -0.05], [-0.068, 0.03], [-0.045, 0.085], [0, 0.1], [0.045, 0.085], [0.068, 0.03], [0.07, -0.05]].map(([a, b]) => new Vector3(x + a, top + b, z + s * (b > 0 ? 0.006 - b * 0.12 : 0.003))));
    j.leather.add(new TubeGeometry(curve, 32, 0.0052, 8), undefined, cell, 0.85);
  }
}
