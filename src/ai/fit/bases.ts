import type { ClosetItem } from "@/contracts";
import type { LegSizes } from "./legs";
import type { SleeveHint } from "./pose";
import type { Marks, Point } from "./template";

/** A plain simulated garment that carries the person's photo. Made by pipeline/bases/photo_bases.py; not in the catalogue and never shown without a photo. */
interface LegTable { length: number; knee: Cuts; hem: Cuts }
/** slim, as it is, wide, and baggy where the file has it: in widths of the plain hip */
type Cuts = [number, number, number, number?];
export interface PhotoBase {
  id: string; /** For the sentence "Shown on our <name> shape with your photo." */ name: string; kind: "top" | "bottom";
  /** The cut in metres, regular fit: half the chest, neck to hem, shoulder to sleeve end. */ half: number; length: number; sleeve?: number;
  /** Trousers: what legSizes() reads of this shape with leg_slim, as it is and with leg_wide, worn on the mannequin and laid flat. Measured; tests/vision/legs.test.ts keeps it true. */ legs?: { worn: LegTable; flat: LegTable; /** baggy: its hip, in the same measure */ hip?: number; /** how far its legs lean outwards on the rail: LegSizes.spread */ rail?: number };
  /** How far each morph of the file changes that length, metres. */ len?: { short: number; long: number }; arm?: { short: number; long?: number };
  /** Tops: width of the trunk on the rail when it is as round as on a body, metres; laid flat it is twice `half`. */ round?: number; /** How far the hem rises to the sides, metres: len_even takes that away. */ tail?: number;
}
export const BASES = {
  "base-shirt-long": { id: "base-shirt-long", name: "long-sleeve shirt", kind: "top", round: 0.472, tail: 0.056, half: 0.292, length: 0.735, sleeve: 0.524, len: { short: -0.13, long: 0.14 }, arm: { short: -0.1, long: 0.1 } },
  "base-shirt-short": { id: "base-shirt-short", name: "short-sleeve shirt", kind: "top", round: 0.488, half: 0.3, length: 0.7, sleeve: 0.235, len: { short: -0.13, long: 0.12 }, arm: { short: -0.05, long: 0.1 } },
  "base-tee": { id: "base-tee", name: "T-shirt", kind: "top", round: 0.462, half: 0.268, length: 0.677, sleeve: 0.24, len: { short: -0.13, long: 0.15 }, arm: { short: -0.07, long: 0.13 } },
  "base-crew-long": { id: "base-crew-long", name: "long-sleeve top", kind: "top", round: 0.456, half: 0.272, length: 0.712, sleeve: 0.56, len: { short: -0.13, long: 0.14 }, arm: { short: -0.12, long: 0.1 } },
  "base-jacket": { id: "base-jacket", name: "jacket", kind: "top", round: 0.488, half: 0.312, length: 0.69, sleeve: 0.502, len: { short: -0.15, long: 0.3 }, arm: { short: -0.1, long: 0.1 } },
  "base-trousers": { id: "base-trousers", name: "straight trousers", kind: "bottom", half: 0.246, length: 1.002, len: { short: -0.16, long: 0 }, legs: { rail: -0.01, hip: 1.136, worn: { length: 2.585, knee: [0.299, 0.368, 0.537, 0.568], hem: [0.254, 0.395, 0.598, 0.607] }, flat: { length: 2.04, knee: [0.387, 0.52, 0.626, 0.63], hem: [0.34, 0.47, 0.64, 0.64] } } },
  "base-shorts": { id: "base-shorts", name: "shorts", kind: "bottom", half: 0.246, length: 0.557, len: { short: -0.12, long: 0 }, legs: { worn: { length: 1.453, knee: [0.414, 0.431, 0.565], hem: [0.377, 0.463, 0.627] }, flat: { length: 1.13, knee: [0.5, 0.57, 0.7], hem: [0.5, 0.57, 0.7] } } },
} satisfies Record<string, PhotoBase>;
export const baseUrl = (id: string) => `/assets/bases/${id}.glb`;

type Thing = Pick<ClosetItem, "slot" | "type"> & Partial<Pick<ClosetItem, "category" | "name" | "sleeve">>;
const words = (c: Thing) => `${c.type} ${c.category ?? ""} ${c.name ?? ""}`.toLowerCase();
const TEE = /\bt-?shirts?\b|\btees?\b|\bjersey\b|\bundershirt\b/, PULL = /sweat|hoodie|sweater|jumper|pullover|knit|\blong[- ]sleeve (t-?shirt|tee|top)\b/, BUTTONS = /\b(polo|button|blouse|flannel|overshirt|hawaiian|camp|oxford|dress shirt|collar)/, BARE = /\b(tank|vest|gilet|sleeveless|strap|cami|tube|singlet)/;
/** What its name says about the sleeves. The photo decides the rest. */
export function sleevesOf(c: Thing): SleeveHint {
  const w = words(c), s = (c.sleeve ?? "").toLowerCase();
  if (BARE.test(w) || /sleeveless|none/.test(s)) return "none";
  if (/long/.test(s) || /\blong[- ]sleeve/.test(w)) return "long";
  if (/short/.test(s) || /\bshort[- ]sleeve/.test(w)) return "short";
  return c.slot === "outerwear" || PULL.test(w) ? "long" : "any";
}
/** Trousers or shorts. `length`: outer length in widths of the hip, as measured in the photo, which knows better than a name. */
export const legBaseFor = (c: Thing, length: number | null): PhotoBase | null => (/\bskirts?\b|\bskorts?\b/.test(words(c)) ? null : BASES[(length === null ? /\bshorts\b|\btrunks\b/.test(words(c)) : length < 1.75) ? "base-shorts" : "base-trousers"]);
export const hasHood = (c: Thing) => /\bhood(ie|ies|ed|y)?\b/.test(words(c));
/** The closest shape we have simulated. `reach`: length of the sleeve in halves of the chest, as measured in the photo; `collar`: how far one stands up, which tells a shirt from a T-shirt when the name does not. null: nothing alike yet. */
export function baseFor(c: Thing, reach: number | null, collar = 1): PhotoBase | null {
  const w = words(c), s = sleevesOf(c);
  if (c.slot === "bottom") return legBaseFor(c, null);
  if ((/\b(dress|gown|jumpsuit)\b/.test(w) && !/\bdress shirt\b/.test(w)) || s === "none") return null;
  if (c.slot === "outerwear") return BASES["base-jacket"];
  if (c.slot !== "top") return null;
  const long = reach === null ? s !== "short" : reach > (s === "long" ? 1.1 : 1.85);
  const buttoned = !PULL.test(w) && !TEE.test(w) && (BUTTONS.test(w) || collar > 0.06);
  return long ? BASES[buttoned ? "base-shirt-long" : "base-crew-long"] : BASES[buttoned ? "base-shirt-short" : "base-tee"];
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), gap = (a: Point, b: Point, k: number) => Math.hypot((a[0] - b[0]) * k, a[1] - b[1]);
/** Outer length of a sleeve in halves of the chest. aspect: width / height of the photo. */
export function reachOf(m: Marks, aspect: number): number | null {
  if (!m.armpitL || !m.armpitR) return null;
  const half = gap(m.armpitL, m.armpitR, aspect) / 2, all = (["L", "R"] as const).flatMap((s) => { const a = m[`shoulder${s}`], b = m[`cuffTop${s}`], e = m[`elbowOut${s}`]; return a && b ? [(e ? gap(a, e, aspect) + gap(e, b, aspect) : gap(a, b, aspect)) / half] : []; });
  return all.length ? Math.max(...all) : null;
}
/** Length of a top in widths of its chest, as it is cut. A filled or worn one looks a third narrower, and so longer, than it is: past the usual proportions that explains most of the difference, unless its name says that it is long. */
const cutLength = (seen: number, long: boolean): number => (long || seen < 1.3 ? seen : seen < 1.85 ? 1.3 + (seen - 1.3) * 0.35 : 1.49 + (seen - 1.85) * 0.75);
export interface TopShape { weights: Record<string, number>; /** width over the sleeves against the height, for railWeights(); null when the photo does not show both */ wide: number | null; /** The height it is measured by: neck to hem as made, metres. null: all of it, with the collar. */ length: number | null }
/** The morphs that give the base the proportions of the thing in the photo, on the mannequin and on the rail. Edges cut off by the picture say nothing, so there the base keeps its own. */
export function shapeTo(base: PhotoBase, m: Marks, aspect: number, o: { long?: boolean; /** our shapes have none, so it is not counted */ hood?: boolean; outline?: Point[] } = {}): TopShape {
  const out: Record<string, number> = {}, put = (name: string, change: number, by?: number) => { if (!by) return 0; const w = clamp(change / by, 0, 1.2); if (w > 0.04) out[name] = w; return out[name] ? w * by : 0; }, inside = (p?: Point) => !!p && p[0] > 0.015 && p[0] < 0.985 && p[1] > 0.015 && p[1] < 0.985;
  if (base.kind !== "top" || !m.armpitL || !m.armpitR || !m.neckL || !m.neckR) return { weights: out, wide: null, length: null };
  const chest = chestOf(m, aspect), neck: Point = [(m.neckL[0] + m.neckR[0]) / 2, (m.neckL[1] + m.neckR[1]) / 2];
  let length = base.length, wide: number | null = null;
  if (inside(m.hemC) && base.len) {
    const high = gap(neck, m.hemC, aspect), seen = high / chest, d = cutLength(seen, !!o.long) * 2 * base.half - base.length;
    length += d < 0 ? put("len_short", d, base.len.short) : put("len_long", o.long ? d : Math.min(d, base.len.long * 0.8), base.len.long);
    // On the rail it is as wide against its length as in the photo.
    if (base.round) { const flat = (length / seen - base.round) / (base.half * 1.97 - base.round); if (flat > 0.04) out.hang_flat = Math.min(1, flat); }
    if (base.tail && inside(m.hemL) && inside(m.hemR)) { const rise = ((m.hemC[1] - (m.hemL[1] + m.hemR[1]) / 2) / chest) * 2 * base.half; if (rise < base.tail * 0.9) out.len_even = Math.min(1, 1 - rise / base.tail); }
    const xs = o.outline?.map((p) => p[0]) ?? [], ys = o.outline?.map((p) => p[1]) ?? [];
    if (xs.length) wide = ((Math.max(...xs) - Math.min(...xs)) * aspect) / (o.hood ? high : Math.max(...ys) - Math.min(...ys));
  } else if (base.round) out.hang_flat = 0.5;
  const reach = reachOf(m, aspect);
  if (reach !== null && base.sleeve && base.arm && (inside(m.cuffTopL) || inside(m.cuffTopR))) {
    const d = reach * base.half - base.sleeve;
    // A sleeve that hangs or bends looks a little shorter than it is.
    if (d < 0) put("arm_short", Math.min(0, d + (base.sleeve > 0.4 ? 0.06 : 0)), base.arm.short); else put("arm_long", base.sleeve > 0.4 ? Math.min(0.04, d * 0.25) : d, base.arm.long);
  }
  return { weights: out, wide, length: o.hood ? length : null };
}
/** Nothing is cut like this: the points sit somewhere else than on chest and hem, or a sleeve was lost with the backdrop. */
export function oddTop(m: Marks, aspect: number, long: boolean): boolean {
  if (!m.armpitL || !m.armpitR || !m.neckL || !m.neckR || !m.hemC) return true;
  const seen = gap([(m.neckL[0] + m.neckR[0]) / 2, (m.neckL[1] + m.neckR[1]) / 2], m.hemC, aspect) / chestOf(m, aspect);
  return seen < 0.7 || seen > (long ? 3.4 : 2.6);
}
/** Width of the chest as seen. Under sleeves that lie over the trunk the armpits are a guess, mostly too far in; the hem says how wide it is at least. */
export const chestOf = (m: Marks, aspect: number): number => { const pit = gap(m.armpitL, m.armpitR, aspect); return m.hemL && m.hemR ? clamp(gap(m.hemL, m.hemR, aspect) * 0.98, pit, pit * 1.12) : pit; };
interface Shape { base: Float32Array; morphs: Record<string, Float32Array> }
/** Sleeves at the angle of the photo: turned until everything is as wide against its length as there. The parts of the base decide, so it holds for every cut. */
export function railWeights(parts: Shape[], { weights, wide, length }: TopShape): Record<string, number> {
  if (wide === null || !parts.some((p) => p.morphs.hang_arms)) return weights;
  const now = parts.map((p) => bakeMorphs(p.base, p.morphs, weights)), reach = (k: number) => { let far = 0, near = 0; parts.forEach((p, n) => { const a = p.morphs.hang_arms, { places, morphs } = now[n]; for (let i = 0; i < places.length; i += 3) { const x = places[i] + (morphs.hang?.[i] ?? 0) + (a ? a[i] * k : 0); far = Math.max(far, x); near = Math.min(near, x); } }); return far - near; };
  let a = -0.8, b = 1.8, top = -Infinity, low = Infinity;
  for (const { places, morphs } of now) for (let i = 1; i < places.length; i += 3) { const y = places[i] + (morphs.hang?.[i] ?? 0); top = Math.max(top, y); low = Math.min(low, y); }
  const goal = wide * (length ?? top - low);
  for (let n = 0; n < 12; n++) { const k = (a + b) / 2; if (reach(k) < goal) a = k; else b = k; }
  return { ...weights, hang_arms: (a + b) / 2 };
}
/** 0: laid flat; 1: filled, as on a body. Cloth goes round then, so hip and waist look narrower against the length. Wide hips hide the first sign but not the second. */
export function filled(base: PhotoBase, seen: LegSizes): number {
  if (!base.legs) return 0;
  const { worn, flat } = base.legs;
  return clamp(Math.max((seen.length - flat.length) / (worn.length - flat.length), base.id === "base-trousers" ? (0.4 - seen.waist / seen.length) / 0.09 : 0), 0, 1);
}
/** The same for trousers. On a body cloth goes round: hip and legs look narrower than laid flat, the legs more so. How long the legs look against the hip says which of the two the photo shows, and so what its widths mean. */
export function shapeLegs(base: PhotoBase, seen: LegSizes | null, /** the crotch was not seen */ closed = false): Record<string, number> {
  const out: Record<string, number> = {};
  if (!seen || !base.legs || !base.len) return out;
  const { worn, flat, hip = 1, rail = 0 } = base.legs, on = filled(base, seen);
  // A pair with wide hips looks short against them, though it is not: then it is measured by its length.
  const by = clamp(flatTo(flat.length, worn.length, on) / seen.length, 1, 1.25), size = (k: "knee" | "hem", w: number) => { const pick = (c: Cuts) => (w < 0 ? c[1] + (c[1] - c[0]) * w : w > 1 && c[3] ? c[2] + (c[3] - c[2]) * (w - 1) : c[1] + (c[2] - c[1]) * w); return flatTo(pick(flat[k]), pick(worn[k]), on); };
  let best = 0, least = Infinity;
  for (let w = -1; w <= (worn.knee[3] ? 2.001 : 1.001); w += 0.02) { const miss = (size("knee", w) - seen.knee * by) ** 2 + 1.5 * (size("hem", w) - seen.hem * by) ** 2 + (1 + (hip - 1) * Math.max(0, w - 1) - by) ** 2; if (miss < least) { least = miss; best = w; } }
  if (best < -0.05) out.leg_slim = -best;
  if (best > 0.05) { if (best < 1.95) out.leg_wide = best > 1 ? 2 - best : best; if (best > 1.05) out.leg_baggy = best - 1; }
  const lean = (seen.spread - rail) * on;
  if (base.legs.rail !== undefined && lean > 0.015) out.hang_splay = clamp(lean / 0.1, 0, 1.3);
  // Cropped: the part above the crotch takes a larger share of the whole than usual, though it is not high itself. Laid flat at the usual length it is not cropped, whatever the crotch looks like.
  if (base.id === "base-trousers") { const share = seen.rise / seen.length, cut = 1 - RISE / share, full = Math.abs(seen.length / flat.length - 0.98) < 0.06; if (!closed && !full && seen.rise < 0.66 && cut > 0.065) out.len_short = clamp((cut * base.length) / -base.len.short, 0, 1.1); }
  else { const short = seen.length - flat.length; if (short < -0.05) out.len_short = clamp((short * base.half * 2) / base.len.short, 0, 1.1); }
  return out;
}
/** The base with its proportions built in, and the morphs that are left for the mannequin and the rail. A cut that has a shape of its own on the rail, `<cut>_hang`, takes the place of the plain one there by its weight. `hang_*` change it further: legs apart, a top laid flat, its sleeves further out. */
export function bakeMorphs(base: Float32Array, all: Record<string, Float32Array>, weights: Record<string, number>): { places: Float32Array; morphs: Record<string, Float32Array> } {
  const places = base.slice(), morphs: Record<string, Float32Array> = {}, add = (to: Float32Array, m: Float32Array, k: number) => { for (let i = 0; i < to.length; i++) to[i] += m[i] * k; };
  for (const [name, m] of Object.entries(all)) { if (/^(len|arm|leg)_|^hang_/.test(name)) { if (weights[name] && !name.includes("hang")) add(places, m, weights[name]); } else morphs[name] = m; }
  const plain = morphs.hang, own = Object.entries(all).filter(([n]) => n.endsWith("_hang") && weights[n.slice(0, -5)]), rail = Object.entries(all).filter(([n]) => n.startsWith("hang_") && weights[n]), sizes = Object.entries(all).filter(([n]) => weights[n] && !all[`${n}_hang`] && /^(len|arm)_/.test(n));
  if (plain && (own.length || rail.length || (all.hang_flat && sizes.length))) {
    const hang = morphs.hang = plain.slice();
    for (const [name, m] of own) { const cut = name.slice(0, -5), k = weights[cut]; add(hang, m, k); add(hang, plain, -k); add(hang, all[cut], -k); }
    for (const [name, m] of rail) add(hang, m, weights[name]);
    // How a longer top falls on a body says nothing about the rail, where front and back lie close together: of its change only the length counts there.
    if (all.hang_flat) for (const [name, m] of sizes) for (let i = 0; i < m.length; i += 3) { if (name.startsWith("len_")) hang[i] -= m[i] * weights[name]; hang[i + 2] -= m[i + 2] * weights[name]; }
  }
  return { places, morphs };
}
const RISE = 0.25, flatTo = (a: number, b: number, t: number) => a + (b - a) * t;
