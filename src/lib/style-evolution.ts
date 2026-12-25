/** Style Evolution: how the clothes someone saves, wears and likes change by month. Built only from dated actions. */
import type { FitId, LibraryData, Outfit } from "@/contracts";
import { builtInLook } from "@/data/looks";
import { FITS } from "@/data/studio";
import { itemColor, type GarmentIndex } from "./outfit";
import { Counter, type Tally } from "./style-dna";

export interface EvolutionPeriod {
  /** YYYY-MM */ month: string; /** distinct looks with a signal that month */ looks: number;
  colors: (Tally<string> & { hex: string })[]; fits: Tally<FitId>[]; types: Tally<string>[];
  /** Mean cut of the clothes, 0 fitted to 4 extra oversized. */ volume: number;
  /** The look with the strongest signal, to show on the timeline. */ lead: Outfit;
}
export interface Evolution {
  /** Oldest first. Months without actions are left out, never filled in. */ periods: EvolutionPeriod[];
  /** Two months with at least two looks each. Until then, show the timeline without conclusions. */ ready: boolean;
  /** First against latest full month, in plain sentences. */ changes: string[];
}
const VOLUME = Object.fromEntries(FITS.map((f, i) => [f.id, i])) as Record<FitId, number>;
const monthOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

export function styleEvolution(d: LibraryData, byId: GarmentIndex): Evolution {
  const since = d.preferences.resetAt ?? "", months = new Map<string, Map<string, { outfit: Outfit; weight: number }>>();
  const add = (o: Outfit | undefined, month: string, weight: number) => {
    if (!o) return;
    const m = months.get(month) ?? new Map<string, { outfit: Outfit; weight: number }>(), had = m.get(o.id);
    m.set(o.id, { outfit: o, weight: (had?.weight ?? 0) + weight });
    months.set(month, m);
  };
  const find = (id: string) => d.looks.find((l) => l.id === id) ?? builtInLook(id);
  for (const l of d.looks) if (l.createdAt > since) add(l, monthOf(l.createdAt), 2);
  for (const e of d.liked) if (e.at > since) add(find(e.lookId) ?? e.outfit, monthOf(e.at), 1);
  // The day it was worn counts, not the day it was written down.
  for (const w of d.wears) if (w.lookId && w.createdAt > since) add(find(w.lookId), w.date.slice(0, 7), 3);

  const periods = [...months].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([month, looks]): EvolutionPeriod[] => {
    const colors = new Counter<string>(), fits = new Counter<FitId>(), types = new Counter<string>(), hexes = new Map<string, string>();
    let sum = 0, n = 0;
    for (const { outfit, weight } of looks.values()) for (const i of outfit.items) {
      const g = byId[i.garmentId];
      if (!g || g.slot === "accessory") continue;
      const c = itemColor(i, g), name = c.name === "Custom" ? c.hex.toUpperCase() : c.name;
      hexes.set(name, hexes.get(name) ?? c.hex);
      colors.add(name, weight, outfit.id); types.add(g.type, weight, outfit.id);
      if (g.slot !== "shoes") { fits.add(i.fit, weight, outfit.id); sum += VOLUME[i.fit] * weight; n += weight; }
    }
    if (!hexes.size) return []; // only garments the catalogue no longer has
    const lead = [...looks.values()].reduce((a, b) => (b.weight > a.weight ? b : a)).outfit;
    return [{
      month, looks: looks.size, lead, volume: n ? sum / n : 1, fits: fits.list((id) => FITS.find((f) => f.id === id)?.name ?? id), types: types.list((x) => x),
      colors: colors.list((x) => x).map((t) => ({ ...t, hex: hexes.get(t.id) ?? "#C5C5C5" })),
    }];
  });
  const full = periods.filter((p) => p.looks >= 2), ready = full.length >= 2;
  return { periods, ready, changes: ready ? compare(full[0], full[full.length - 1]) : [] };
}

const name = (month: string) => new Date(`${month}-15T00:00:00`).toLocaleDateString("en", { month: "long", year: "numeric" });
function compare(a: EvolutionPeriod, b: EvolutionPeriod): string[] {
  const out: string[] = [], from = name(a.month), d = b.volume - a.volume;
  const rise = <T extends string>(x: Tally<T>[], y: Tally<T>[]) => y.map((t) => ({ ...t, by: t.share - (x.find((q) => q.id === t.id)?.share ?? 0) })).sort((p, q) => q.by - p.by)[0];
  if (Math.abs(d) >= 0.5) out.push(`Your clothes sit ${d > 0 ? "looser" : "closer"} than in ${from}.`);
  const color = rise(a.colors, b.colors), type = rise(a.types, b.types), gone = rise(b.colors, a.colors);
  if (color && color.by >= 0.12) out.push(`${color.name} has grown the most in your palette since ${from}.`);
  if (gone && gone.by >= 0.12 && gone.id !== color?.id) out.push(`You reach for ${gone.name.toLowerCase()} less than you did.`);
  if (type && type.by >= 0.1) out.push(`${type.name.charAt(0).toUpperCase()}${type.name.slice(1)} is what you add most now.`);
  return out.length ? out : [`Your style has stayed steady since ${from}.`];
}
