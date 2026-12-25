import type { ClosetItem, FitId } from "@/contracts";
import type { SleeveHint } from "./pose";
import type { Marks, Point } from "./template";

/** A plain simulated garment that carries the person's photo. Made by pipeline/bases/photo_bases.py; not in the catalogue and never shown without a photo. */
export interface PhotoBase {
  id: string; /** For the sentence "Shown on our <name> shape with your photo." */ name: string; kind: "top" | "bottom";
  /** The cut in metres, regular fit: half the chest, neck to hem, shoulder to sleeve end. */ half: number; length: number; sleeve?: number;
  /** How far each morph of the file changes that length, metres. */ len?: { short: number; long: number }; arm?: { short: number; long?: number };
}
export const BASES = {
  "base-shirt-long": { id: "base-shirt-long", name: "long-sleeve shirt", kind: "top", half: 0.292, length: 0.735, sleeve: 0.524, len: { short: -0.13, long: 0.14 }, arm: { short: -0.1 } },
  "base-shirt-short": { id: "base-shirt-short", name: "short-sleeve shirt", kind: "top", half: 0.3, length: 0.7, sleeve: 0.235, len: { short: -0.13, long: 0.12 }, arm: { short: -0.05, long: 0.1 } },
  "base-tee": { id: "base-tee", name: "T-shirt", kind: "top", half: 0.268, length: 0.677, sleeve: 0.24, len: { short: -0.13, long: 0.15 }, arm: { short: -0.07, long: 0.13 } },
  "base-crew-long": { id: "base-crew-long", name: "long-sleeve top", kind: "top", half: 0.272, length: 0.712, sleeve: 0.56, len: { short: -0.13, long: 0.14 }, arm: { short: -0.12 } },
  "base-jacket": { id: "base-jacket", name: "jacket", kind: "top", half: 0.312, length: 0.69, sleeve: 0.502, len: { short: -0.15, long: 0.3 }, arm: { short: -0.1 } },
  "base-trousers": { id: "base-trousers", name: "straight trousers", kind: "bottom", half: 0.24, length: 0.998 },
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
/** The closest shape we have simulated. `reach`: length of the sleeve in halves of the chest, as measured in the photo; `collar`: how far one stands up, which tells a shirt from a T-shirt when the name does not. null: nothing alike yet. */
export function baseFor(c: Thing, reach: number | null, collar = 1): PhotoBase | null {
  const w = words(c), s = sleevesOf(c);
  if (c.slot === "bottom") return /\bskirts?\b|\bshorts\b/.test(w) ? null : BASES["base-trousers"];
  if ((/\b(dress|gown|jumpsuit)\b/.test(w) && !/\bdress shirt\b/.test(w)) || s === "none") return null;
  if (c.slot === "outerwear") return BASES["base-jacket"];
  if (c.slot !== "top") return null;
  const long = reach === null ? s !== "short" : reach > 1.25;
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
/** Morphs that give the base the proportions of the thing in the photo. A shop photo often shows a filled garment, whose chest looks narrower than half its width, so length is taken with caution unless its name says that it is long. Edges cut off by the picture say nothing, so there the base keeps its own length. */
export function shapeTo(base: PhotoBase, m: Marks, aspect: number, long = false): Record<string, number> {
  const out: Record<string, number> = {}, put = (name: string, change: number, by?: number) => { if (by) { const w = clamp(change / by, 0, 1.2); if (w > 0.04) out[name] = w; } }, inside = (p?: Point) => !!p && p[0] > 0.015 && p[0] < 0.985 && p[1] > 0.015 && p[1] < 0.985;
  if (base.kind !== "top" || !m.armpitL || !m.armpitR || !m.neckL || !m.neckR) return out;
  const metre = base.half / (gap(m.armpitL, m.armpitR, aspect) / 2), neck: Point = [(m.neckL[0] + m.neckR[0]) / 2, (m.neckL[1] + m.neckR[1]) / 2];
  if (inside(m.hemC) && base.len) { const d = gap(neck, m.hemC, aspect) * metre - base.length; if (d < 0) put("len_short", d * 0.7, base.len.short); else put("len_long", d * (long ? 0.8 : 0.2), base.len.long); }
  const reach = reachOf(m, aspect);
  if (reach !== null && base.sleeve && base.arm && (inside(m.cuffTopL) || inside(m.cuffTopR))) {
    const d = reach * base.half - base.sleeve;
    // A sleeve that hangs or bends looks a little shorter than it is.
    if (d < 0) put("arm_short", Math.min(0, d + (base.sleeve > 0.4 ? 0.06 : 0)), base.arm.short); else put("arm_long", d, base.arm.long);
  }
  return out;
}
