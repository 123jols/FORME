import type { StorageKind } from "@/contracts";

/** Metres. The unit stands left of the mannequin with its front at z = 0. */
export const UNIT = { right: -0.68, height: 2.26, depth: 0.58, plinth: 0.07, side: 0.028, shelf: 0.022, gap: 0.003 };
export interface UnitIn { id: string; kind: StorageKind; order: number }
/** The opening of one storage unit: x and y are its lower left corner, inside the panels. */
export interface Cell { id: string; kind: StorageKind; x: number; y: number; w: number; h: number; column: number }
export interface Column { x: number; w: number; /** Bottom to top. */ cells: Cell[] }
export interface ClosetPlan { left: number; right: number; width: number; columns: Column[]; cells: Map<string, Cell> }

interface Rule { min: number; ideal: number; max: number; /** Share of the room that is left over. */ stretch: number }
const RULES: Record<StorageKind, Rule> = {
  drawer: { min: 0.125, ideal: 0.172, max: 0.215, stretch: 0.3 }, tray: { min: 0.085, ideal: 0.095, max: 0.105, stretch: 0.05 },
  favorites: { min: 0.3, ideal: 0.38, max: 0.62, stretch: 2 }, shelf: { min: 0.22, ideal: 0.31, max: 0.42, stretch: 1 },
  bag: { min: 0.5, ideal: 0.6, max: 0.68, stretch: 1.4 }, cabinet: { min: 0.6, ideal: 0.8, max: 1.1, stretch: 0.8 },
  rail: { min: 0.96, ideal: 1.3, max: 2.4, stretch: 4 }, basket: { min: 0.5, ideal: 0.6, max: 2.2, stretch: 1 },
};
const WIDTH = { rail: 1.08, drawer: 0.8, shelf: 0.76 };
/** Height between the bottom panel and the top panel. */
export const INNER = UNIT.height - UNIT.plinth - 2 * UNIT.shelf;

/** Heights that share `room`: from the ideal towards the smallest or the largest allowed. */
export function shareHeights(kinds: StorageKind[], room: number): number[] {
  const r = kinds.map((k) => RULES[k]), out = r.map((x) => x.ideal), free = room - UNIT.shelf * Math.max(0, kinds.length - 1);
  let left = free - out.reduce((a, b) => a + b, 0);
  if (left < 0) {
    const give = r.reduce((a, x) => a + x.ideal - x.min, 0), k = give > 0 ? Math.min(1, -left / give) : 0;
    return r.map((x) => x.ideal - (x.ideal - x.min) * k);
  }
  for (let pass = 0; pass < 6 && left > 1e-6; pass++) {
    const open = r.map((x, i) => (out[i] < x.max - 1e-9 ? x.stretch : 0)), sum = open.reduce((a, b) => a + b, 0);
    if (!sum) break;
    let used = 0;
    open.forEach((s, i) => { const add = Math.min(r[i].max - out[i], (left * s) / sum); out[i] += add; used += add; });
    left -= used;
  }
  return out;
}
const fits = (kinds: StorageKind[]) => kinds.reduce((a, k) => a + RULES[k].min, UNIT.shelf * Math.max(0, kinds.length - 1)) <= INNER + 1e-9;

/** Fills columns from the bottom; what no longer fits starts the next one. */
function pack(units: UnitIn[]): UnitIn[][] {
  const out: UnitIn[][] = [];
  for (const u of units) {
    const last = out[out.length - 1];
    if (last && fits([...last, u].map((x) => x.kind))) last.push(u); else out.push([u]);
  }
  return out;
}

/** Turns the user's list of storage units into furniture. Any number of any kind; it grows by whole columns. */
export function planCloset(units: UnitIn[]): ClosetPlan {
  const sorted = [...units].sort((a, b) => a.order - b.order), of = (...k: StorageKind[]) => sorted.filter((u) => k.includes(u.kind));
  const rails = of("rail"), baskets = of("basket"), loose = rails.length ? [] : baskets;
  // Drawers read from top to bottom, so they are stacked in reverse, with the tray and the favourites above them.
  const drawers = of("drawer"), crown = [...of("tray").reverse(), ...of("favorites").reverse()], stacks: UnitIn[][] = [];
  while (drawers.length) {
    const over: UnitIn[] = [], part: UnitIn[] = [];
    while (crown.length && fits([drawers[0], ...over, crown[0]].map((u) => u.kind))) over.push(crown.shift()!);
    while (drawers.length && fits([...part, drawers[0], ...over].map((u) => u.kind))) part.push(drawers.shift()!);
    stacks.push([...part.reverse(), ...over]);
  }
  const rest = pack([...loose, ...of("cabinet"), ...of("shelf").reverse(), ...of("bag").reverse(), ...crown]);
  const groups = [
    ...pack(rails).map((g) => ({ w: WIDTH.rail, g: g.reverse() })), ...stacks.map((g) => ({ w: WIDTH.drawer, g })), ...rest.map((g) => ({ w: WIDTH.shelf, g })),
  ];
  const width = groups.reduce((a, c) => a + c.w, 0) + UNIT.side * (groups.length + 1), left = UNIT.right - width;
  const cells = new Map<string, Cell>(), columns: Column[] = [];
  let x = left + UNIT.side;
  groups.forEach(({ w, g }, column) => {
    const heights = shareHeights(g.map((u) => u.kind), INNER), list: Cell[] = [];
    let y = UNIT.plinth + UNIT.shelf;
    g.forEach((u, i) => { const c = { id: u.id, kind: u.kind, x, y, w, h: heights[i], column }; list.push(c); cells.set(u.id, c); y += heights[i] + UNIT.shelf; });
    columns.push({ x, w, cells: list }); x += w + UNIT.side;
  });
  // A basket stands on the floor of a hanging bay, under the clothes; two baskets stand side by side.
  if (rails.length) {
    const bays = columns.filter((c) => c.cells[0].kind === "rail");
    baskets.forEach((b, i) => {
      const n = i % bays.length, bay = bays[n], row = Math.floor(i / bays.length), many = Math.ceil((baskets.length - n) / bays.length), w = Math.min(0.46, (bay.w - 0.06) / many - 0.02);
      cells.set(b.id, { id: b.id, kind: "basket", x: bay.x + bay.w - 0.04 - (w + 0.02) * (row + 1) + 0.02, y: bay.cells[0].y, w, h: 0.46, column: columns.indexOf(bay) });
    });
  }
  return { left, right: UNIT.right, width, columns, cells };
}

// ---- where things lie ----
export interface Spot { x: number; y: number; z: number; yaw: number; stack: number; level: number }
/** Repeatable noise in -1..1, so a pile keeps its small irregularities. */
export function wobble(seed: number, k: number): number { const s = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }

/** Least room between two piles, metres. */
export const PILE_GAP = 0.005;
export interface PileIn {
  /** Opening, metres. */ w: number; h: number; d: number;
  /** One folded piece. */ size: { w: number; d: number }; /** Thickness of each piece, in order. */ thick: number[];
  /** Step between neighbours in a pile, lower ones towards the viewer. */ cascade?: number;
}
/**
 * Neat piles, filled in turn across the width so they stay level. The first piece of a pile lies at the bottom.
 * x is measured from the middle of the opening, y from its floor, z from its middle, positive towards the viewer.
 */
export function pile(o: PileIn): { spots: Spot[]; /** Under 1 when the pile must be pressed to fit. */ press: number; stacks: number } {
  const count = o.thick.length, slots = Math.max(1, Math.floor((o.w + PILE_GAP) / (o.size.w + PILE_GAP))), stacks = Math.min(slots, Math.max(1, count)), pitch = o.w / slots;
  const tall = new Array<number>(stacks).fill(0), high = new Array<number>(stacks).fill(0);
  o.thick.forEach((t, i) => { tall[i % stacks] += t; high[i % stacks]++; });
  const press = Math.min(1, o.h / Math.max(1e-6, ...tall)), y = new Array<number>(stacks).fill(0), room = Math.max(0, o.d - o.size.d);
  const spots = o.thick.map((t, i): Spot => {
    const stack = i % stacks, level = Math.floor(i / stacks), step = Math.min(o.cascade ?? 0, high[stack] > 1 ? room / (high[stack] - 1) : 0), at = y[stack];
    y[stack] += t * press;
    return { x: (stack - (slots - 1) / 2) * pitch + wobble(i, 1) * 0.0035, y: at, z: ((high[stack] - 1) / 2 - level) * step + wobble(i, 2) * 0.003, yaw: wobble(i, 3) * 0.022, stack, level };
  });
  return { spots, press, stacks };
}
/** Even places along a line, `gap` apart; closer when there are too many for the width. */
export function along(count: number, width: number, gap: number): number[] {
  const step = Math.min(gap, count > 1 ? width / (count - 1) : 0);
  return Array.from({ length: Math.max(0, count) }, (_, i) => (i - (count - 1) / 2) * step);
}
