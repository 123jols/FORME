/** Style DNA: only what follows from looks this person saved, wore, liked or dismissed. No seeds, no guesses. */
import type { FabricId, FitId, LibraryData, Outfit, Slot } from "@/contracts";
import { builtInLook } from "@/data/looks";
import { FABRICS, FITS } from "@/data/studio";
import { isNeutral } from "./color";
import { itemColor, type GarmentIndex } from "./outfit";

export interface Tally<T> { id: T; name: string; /** 0..1 of the positive evidence */ share: number; /** looks it appears in */ looks: number }
export interface StyleDna {
  /** Distinct looks with a positive signal, and dismissed ones. */ looks: number; dismissed: number;
  /** Enough to say something. Below this the page asks for more instead of guessing. */ ready: boolean; needed: number;
  colors: (Tally<string> & { hex: string })[]; fits: Tally<FitId>[]; fabrics: Tally<FabricId>[]; types: (Tally<string> & { slot: Slot })[];
  pairs: { a: string; b: string; looks: number }[]; avoided: Tally<string>[];
  /** Plain sentences, each backed by the counts above. */ observations: string[];
}
export const MIN_LOOKS = 3;
const WEIGHT = { saved: 2, worn: 3, liked: 1 };

export function styleDna(d: LibraryData, byId: GarmentIndex): StyleDna {
  const since = d.preferences.resetAt ?? "";
  const signals = new Map<string, { outfit: Outfit; weight: number }>();
  const add = (o: Outfit | undefined, weight: number, at: string) => {
    if (!o || at <= since) return;
    const s = signals.get(o.id);
    if (s) s.weight += weight; else signals.set(o.id, { outfit: o, weight });
  };
  for (const l of d.looks) add(l, WEIGHT.saved + (l.favorite ? 1 : 0), l.updatedAt);
  for (const e of d.liked) add(d.looks.find((l) => l.id === e.lookId) ?? e.outfit, WEIGHT.liked, e.at);
  for (const w of d.wears) if (w.lookId) add(d.looks.find((l) => l.id === w.lookId) ?? builtInLook(w.lookId), WEIGHT.worn, w.createdAt);
  const no = d.dismissed.filter((e) => e.at > since && !signals.has(e.lookId)).map((e) => e.outfit);

  const colors = new Counter<string>(), fits = new Counter<FitId>(), fabrics = new Counter<FabricId>(), types = new Counter<string>(), pairs = new Counter<string>();
  const hexes = new Map<string, string>(), slots = new Map<string, Slot>();
  for (const { outfit, weight } of signals.values()) {
    const seen: string[] = [];
    for (const i of outfit.items) {
      const g = byId[i.garmentId];
      if (!g) continue;
      const c = itemColor(i, g), name = c.name === "Custom" ? c.hex.toUpperCase() : c.name;
      types.add(g.type, weight, outfit.id); slots.set(g.type, g.slot);
      if (g.slot === "accessory") continue; // a watch says little about colour or cut
      hexes.set(name, hexes.get(name) ?? c.hex);
      colors.add(name, weight, outfit.id); fabrics.add(i.fabric, weight, outfit.id); seen.push(g.type);
      if (g.slot !== "shoes") fits.add(i.fit, weight, outfit.id);
    }
    const uniq = [...new Set(seen)].sort();
    uniq.forEach((a, n) => uniq.slice(n + 1).forEach((b) => pairs.add(`${a}|${b}`, weight, outfit.id)));
  }
  const avoid = new Counter<string>();
  for (const o of no) for (const i of o.items) { const g = byId[i.garmentId]; if (g && !types.has(g.type)) avoid.add(g.type, 1, o.id); }

  const n = signals.size, ready = n >= MIN_LOOKS;
  const out: StyleDna = {
    looks: n, dismissed: no.length, ready, needed: Math.max(0, MIN_LOOKS - n),
    colors: colors.list((x) => x).map((t) => ({ ...t, hex: hexes.get(t.id) ?? "#C7C3BA" })), fits: fits.list((id) => FITS.find((f) => f.id === id)?.name ?? id),
    fabrics: fabrics.list((id) => FABRICS[id]), types: types.list((x) => x).map((t) => ({ ...t, slot: slots.get(t.id) ?? "top" })),
    pairs: pairs.list((x) => x).filter((p) => p.looks >= 2).slice(0, 5).map((p) => { const [a, b] = p.id.split("|"); return { a, b, looks: p.looks }; }),
    avoided: avoid.list((x) => x).filter((t) => t.looks >= 2), observations: [],
  };
  if (ready) out.observations = observe(out);
  return out;
}

export class Counter<T extends string> {
  private m = new Map<T, { w: number; ids: Set<string> }>();
  has = (k: T) => this.m.has(k);
  add(k: T, w: number, look: string) { const e = this.m.get(k) ?? { w: 0, ids: new Set<string>() }; e.w += w; e.ids.add(look); this.m.set(k, e); }
  list(name: (k: T) => string): Tally<T>[] {
    const total = [...this.m.values()].reduce((n, e) => n + e.w, 0) || 1;
    return [...this.m].map(([id, e]) => ({ id, name: name(id), share: e.w / total, looks: e.ids.size })).sort((a, b) => b.share - a.share);
  }
}
function observe(d: StyleDna): string[] {
  const out: string[] = [], [c1, c2] = d.colors, fit = d.fits[0], fabric = d.fabrics[0], lower = (s: string) => s.toLowerCase();
  const neutral = d.colors.filter((c) => isNeutral(c.hex)).reduce((n, c) => n + c.share, 0);
  if (c1 && c2) out.push(`${c1.name} and ${lower(c2.name)} lead your palette, in ${c1.looks} and ${c2.looks} of ${d.looks} looks.`);
  if (neutral >= 0.85) out.push("Almost everything you keep is neutral, so any piece you add will work with the rest.");
  if (fit && fit.share >= 0.45) out.push(`You choose a ${lower(fit.name)} cut more than any other.`);
  if (fabric && fabric.looks >= 2) out.push(`${fabric.name} appears in ${fabric.looks} of ${d.looks} looks.`);
  if (d.pairs[0]) out.push(`${sentence(d.pairs[0].a)} with ${d.pairs[0].b} is your most repeated combination.`);
  if (d.avoided[0]) out.push(`You have passed on ${d.avoided[0].name} ${d.avoided[0].looks} times.`);
  return out;
}
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
