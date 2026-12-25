import type { ClosetItem, FabricId, GarmentDef, OutfitItem } from "@/contracts";
import { ownedItem } from "@/lib/closet-space";
import { hollow, RAIL, shoeShelves, TRAY } from "./furniture";
import { along, PILE_GAP, pile, wobble, type Cell } from "./layout";
import { FOLD, type FoldShape } from "./soft";

/** fold: a folded garment. hang: the 3D garment on a hanger. object: shoes, watches, bags as they stand. card: the user's cut-out photo, when there is no 3D shape. heap: in the laundry. */
export type How = "fold" | "hang" | "object" | "card" | "heap";
export interface Place { x: number; y: number; z: number; yaw: number }
export interface Placed {
  /** unit:item, because a favourite is also seen in its own place. */ key: string; item: ClosetItem; unitId: string; cell: Cell; how: How;
  /** Closed position, world metres: underside of a thing that lies or stands, hook of one that hangs. */ at: Place;
  /** Width, height, depth. */ size: [number, number, number];
  shape: FoldShape; fabric: FabricId; hex: string;
  /** Height against the real one, for a full drawer. */ press: number;
  /** Pile and place in it, counted from below. */ stack: number; level: number;
  garment: { def: GarmentDef & { glb: string }; worn: OutfitItem } | null;
}
export interface Laid { items: Placed[]; /** Where the next piece would go. */ next: { at: Place; size: [number, number, number] } }

const words = (c: Pick<ClosetItem, "type" | "category" | "name">) => `${c.type} ${c.category ?? ""} ${c.name}`.toLowerCase();
/** The folded shape that comes closest. */
export function foldShape(c: Pick<ClosetItem, "slot" | "type" | "category" | "name">): FoldShape {
  const w = words(c);
  if (/\b(socks?|underwear|boxers?|briefs?|bras?|towels?|handkerchief|gloves?|beanie)\b/.test(w)) return "small";
  if (/short(s|\b)(?!.*sleeve)/.test(w) && !/shirt/.test(w)) return "shorts";
  if (/hood/.test(w)) return "hoodie";
  if (/knit|sweat(er|shirt)|jumper|cardigan|pullover|fleece/.test(w)) return "knit";
  if (c.slot === "bottom" || /jean|trouser|pants|jogger|cargo|chino|legging|skirt/.test(w)) return "trousers";
  if (/t-?shirt|\btee|tank|singlet|jersey/.test(w)) return "tee";
  if (/shirt|polo|blouse|uniform/.test(w)) return "shirt";
  return c.slot === "outerwear" ? "knit" : "tee";
}
const CLOTH: Record<FoldShape, FabricId> = { tee: "jersey", shirt: "cotton", knit: "knit", hoodie: "fleece", trousers: "twill", shorts: "cotton", small: "jersey" };
const HAT = /\b(cap|hat|beanie|bucket)\b/;
const hexOf = (c: ClosetItem) => (/^#[0-9a-f]{6}$/i.test(c.colors[0] ?? "") ? c.colors[0] : "#b9b5ac");
/** Size of a cut-out photo that stands in for a thing, metres. Height comes from the picture, within this box. */
function cardSize(c: ClosetItem): [number, number, number] {
  if (c.slot === "shoes") return [0.24, 0.15, 0.01];
  if (c.slot === "accessory") return /bag|tote|backpack/.test(words(c)) ? [0.3, 0.3, 0.01] : [0.11, 0.11, 0.004];
  return [0.5, 0.68, 0.01];
}

/** Lays the things of one unit where they belong. Pure: same things, same picture. */
export function layUnit(cell: Cell, all: ClosetItem[], capacity: number, byId: Record<string, GarmentDef>): Laid {
  const h = hollow(cell), list = all.slice(0, Math.max(1, capacity)), items: Placed[] = [];
  const base = (item: ClosetItem): Omit<Placed, "how" | "at" | "size"> => {
    const worn = ownedItem(item, byId), def = worn && byId[worn.garmentId], shape = foldShape(item);
    return { key: `${cell.id}:${item.id}`, item, unitId: cell.id, cell, shape, fabric: item.fabric ?? (def ? def.fabric : CLOTH[shape]), hex: hexOf(item), press: 1, stack: 0, level: 0, garment: worn && def?.glb ? { def: { ...def, glb: def.glb }, worn } : null };
  };
  const hard = (c: ClosetItem) => c.slot === "shoes" || c.slot === "accessory";

  if (cell.kind === "basket") {
    const spot = (i: number): Place => { const a = i * 2.4 + 0.6, r = i % 5 === 4 ? 0 : 0.062; return { x: h.x + Math.cos(a) * r * 1.2, z: h.z + Math.sin(a) * r * 0.3, y: h.y + 0.1 + Math.floor(i / 4) * 0.055 + (i % 4) * 0.012, yaw: (i % 2) * Math.PI + wobble(i, 3) * 0.25 }; };
    list.forEach((c, i) => items.push({ ...base(c), how: "heap", at: spot(i), size: [0.25, 0.1, 0.21] }));
    return { items, next: { at: { x: h.x, y: cell.y + cell.h - 0.12, z: h.z, yaw: 0 }, size: [0.3, 0.12, 0.24] } };
  }
  if (cell.kind === "rail") {
    const y = cell.y + cell.h - RAIL.drop, xs = along(list.length + 2, h.w - 0.34, 0.085);
    list.forEach((c, i) => {
      const b = base(c), how = b.garment && !hard(c) ? "hang" : "card";
      items.push({ ...b, how, level: i, at: { x: h.x + xs[i], y, z: RAIL.z, yaw: ((c.slot === "bottom" ? 78 : 70) + wobble(i, 4) * 3.5) * (Math.PI / 180) }, size: how === "hang" ? [0.56, 0.8, 0.2] : cardSize(c) });
    });
    return { items, next: { at: { x: h.x + xs[list.length], y, z: RAIL.z, yaw: 1.1 }, size: [0.4, 0.22, 0.05] } };
  }
  if (cell.kind === "cabinet") {
    const shelves = shoeShelves(cell).reverse(), row = Math.max(1, Math.floor((h.w + 0.02) / 0.24));
    const spot = (i: number): Place => ({ x: h.x + ((i % row) - (row - 1) / 2) * (h.w / row), y: shelves[Math.min(shelves.length - 1, Math.floor(i / row))] + 0.0016, z: -0.2 + wobble(i, 2) * 0.004, yaw: 0.02 * wobble(i, 5) });
    list.slice(0, row * shelves.length).forEach((c, i) => { const b = base(c); items.push({ ...b, how: b.garment ? "object" : "card", at: spot(i), size: b.garment ? [0.2, 0.13, 0.3] : cardSize(c) }); });
    return { items, next: { at: spot(Math.min(list.length, row * shelves.length - 1)), size: [0.2, 0.12, 0.28] } };
  }
  if (cell.kind === "tray") {
    const cw = h.w / TRAY.cols, cd = h.d / TRAY.rows, cells = TRAY.cols * TRAY.rows, rings = list.filter((c) => /\bring\b/.test(words(c))), hats = list.filter((c) => HAT.test(words(c))).slice(0, 2);
    // Front row first, where the hand goes; the last place has the ring cushion.
    const spot = (i: number): Place => ({ x: h.x + ((i % TRAY.cols) - (TRAY.cols - 1) / 2) * cw, y: h.y, z: h.z + ((TRAY.rows - 1) / 2 - Math.floor(i / TRAY.cols)) * cd, yaw: wobble(i, 6) * 0.05 });
    // A cap is longer than one place and higher than the tray: it rests on the felt walls over four places at the back, clear of the front.
    const taken = (i: number) => i >= TRAY.cols && i % TRAY.cols < hats.length * 2;
    const order = Array.from({ length: cells }, (_, i) => i).filter((i) => i !== TRAY.cols - 1 && !taken(i)), rest = list.filter((c) => !rings.includes(c) && !hats.includes(c)).slice(0, order.length);
    hats.forEach((c, i) => { const b = base(c), a = spot(TRAY.cols + i * 2), z = spot(TRAY.cols * 2 + i * 2 + 1); items.push({ ...b, how: b.garment ? "object" : "card", at: { x: (a.x + z.x) / 2, y: h.y + 0.037, z: (a.z + z.z) / 2 - 0.004, yaw: 0 }, size: b.garment ? [0.18, 0.11, 0.28] : cardSize(c) }); });
    rest.forEach((c, i) => { const b = base(c); items.push({ ...b, how: b.garment ? "object" : "card", at: spot(order[i]), size: b.garment ? [cw * 0.8, 0.05, cd * 0.8] : cardSize(c) }); });
    rings.slice(0, 6).forEach((c, i) => { const b = base(c), p = spot(TRAY.cols - 1); items.push({ ...b, how: b.garment ? "object" : "card", at: { ...p, y: p.y + 0.012, x: p.x + ((i % 3) - 1) * 0.036, z: p.z + (i > 2 ? -0.022 : 0.022) }, size: [0.024, 0.03, 0.024] }); });
    return { items, next: { at: spot(order[Math.min(rest.length, order.length - 1)]), size: [cw * 0.8, 0.03, cd * 0.8] } };
  }
  // Drawer, shelf, bag shelf, favourites: piles from the left, other things beside them.
  const cloth = list.filter((c) => !hard(c)), things = list.filter(hard), slides = cell.kind === "drawer";
  const wide = Math.min(cloth.length ? h.w * 0.62 : h.w, things.length * (cell.kind === "bag" ? 0.34 : 0.25)), room = h.w - wide, left = h.x - h.w / 2;
  const small = cloth.length > 0 && cloth.every((c) => foldShape(c) === "small"), size = small ? FOLD.small : { w: 0.234, d: 0.345 };
  const p = pile({ w: room, h: h.h - (slides ? 0.006 : 0.05), d: h.d - (slides ? 0.01 : 0.06), size, thick: cloth.map((c) => FOLD[foldShape(c)].t), cascade: slides ? 0.024 : 0 });
  cloth.forEach((c, i) => {
    const s = p.spots[i], b = base(c), f = FOLD[b.shape];
    items.push({ ...b, how: "fold", press: p.press, stack: s.stack, level: s.level, at: { x: left + room / 2 + s.x, y: h.y + s.y, z: h.z + s.z + (slides ? 0 : 0.05), yaw: s.yaw }, size: [f.w, f.t * p.press, f.d] });
  });
  const xs = along(things.length, Math.max(0, wide - 0.16), 0.3);
  things.forEach((c, i) => { const b = base(c); items.push({ ...b, how: b.garment ? "object" : "card", at: { x: left + room + wide / 2 + (xs[i] ?? 0), y: h.y, z: h.z + 0.06, yaw: -0.12 }, size: b.garment ? [0.2, 0.13, 0.28] : cardSize(c) }); });
  const slots = Math.max(1, Math.floor((room + PILE_GAP) / (size.w + PILE_GAP))), free = Math.min(cloth.length, slots - 1), over = cloth.length < slots ? 0 : Math.max(0, ...p.spots.map((s, i) => s.y + FOLD[foldShape(cloth[i])].t * p.press));
  return { items, next: { at: { x: left + room / 2 + (free - (slots - 1) / 2) * (room / slots), y: h.y + (cloth.length < slots ? 0 : Math.min(over, h.h - 0.03)), z: h.z, yaw: 0 }, size: [size.w, 0.03, size.d] } };
}
