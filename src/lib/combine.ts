/** Building outfits out of loose pieces: Wear Again and Pack My Bag. */
import type { ClosetItem, Occasion } from "@/contracts";
import { harmony } from "./color";
import { FORMALITY, idealWarmth, occasionFit, outfitScore, type Conditions } from "./dressing";
import { daysBetween, localDay } from "./id";
import { isAvailable } from "./owned";
import { fromCloset, type Piece } from "./pieces";
import type { GarmentIndex } from "./outfit";

/** 0..1: colours that go together and one level of formality. */
export function cohesion(ps: Piece[]): number {
  const main = ps.filter((p) => p.slot !== "accessory");
  let sum = 0, n = 0;
  for (let i = 0; i < main.length; i++) for (let j = i + 1; j < main.length; j++) { sum += harmony(main[i].hex, main[j].hex); n++; }
  const f = main.map((p) => p.formality), spread = f.length ? Math.max(...f) - Math.min(...f) : 0;
  return Math.max(0, (n ? sum / n : 1) - Math.max(0, spread - 1) * 0.15);
}

export interface WearAgain { pieces: Piece[]; score: number; why: string }
/** Outfits from clean owned clothes, favouring what has not been worn lately. Null conditions leave the weather out. */
export function wearAgain(closet: ClosetItem[], byId: GarmentIndex, o: { conditions?: Conditions | null; today?: string; count?: number } = {}): WearAgain[] {
  const today = o.today ?? localDay(), count = o.count ?? 3, info = new Map(closet.map((c) => [c.id, c]));
  const rest = (id: string) => { const last = info.get(id)?.worn.at(-1); return last ? Math.max(0, daysBetween(last, today)) : 120; };
  const fresh = (p: Piece) => Math.min(1, rest(p.id) / 45);
  const of = (slot: Piece["slot"]) => closet.filter((c) => c.slot === slot && isAvailable(c)).map((c) => fromCloset(c, byId)).sort((a, b) => fresh(b) - fresh(a)).slice(0, 14);
  const tops = of("top"), bottoms = of("bottom"), shoes: (Piece | null)[] = of("shoes"), outer = of("outerwear");
  if (!shoes.length) shoes.push(null);
  const need = o.conditions ? idealWarmth(o.conditions) : 0, all: WearAgain[] = [];
  for (const t of tops) for (const b of bottoms) for (const s of shoes) for (const x of [null, ...outer]) {
    if (x && o.conditions && t.warmth + b.warmth + x.warmth > need + 1.5) continue;
    const pieces = [t, b, s, x].flatMap((p) => (p ? [p] : []));
    const age = pieces.reduce((n, p) => n + fresh(p), 0) / pieces.length;
    all.push({ pieces, why: "", score: age * 0.45 + cohesion(pieces) * 0.3 + (o.conditions ? outfitScore(pieces, o.conditions) : 0.7) * 0.25 + (pieces.some((p) => info.get(p.id)?.favorite) ? 0.03 : 0) });
  }
  all.sort((a, b) => b.score - a.score);
  const picked: WearAgain[] = [];
  // Three suggestions around the same shirt are one suggestion.
  for (const c of all) {
    if (picked.length >= count) break;
    if (picked.every((p) => c.pieces.filter((x) => x.slot !== "shoes" && p.pieces.some((y) => y.id === x.id)).length < 1)) picked.push(c);
  }
  for (const c of all) if (picked.length < count && !picked.includes(c) && picked.every((p) => c.pieces.some((x) => x.slot !== "shoes" && !p.pieces.some((y) => y.id === x.id)))) picked.push(c);
  return picked.map((c) => {
    const lead = [...c.pieces].sort((a, b) => rest(b.id) - rest(a.id))[0], last = info.get(lead.id)?.worn.at(-1);
    return { ...c, why: last ? `${lead.name} was last worn ${rest(lead.id)} days ago.` : `${lead.name} has no recorded wear yet.` };
  });
}

export interface Trip { days: number; /** feels-like day temperature */ feels: number; humidity?: number; rain: number; activities: Occasion[]; aircon?: boolean; laundry?: boolean }
export interface PackedDay { day: number; activity: Occasion; pieces: Piece[] }
export interface PackedBag { pieces: Piece[]; days: PackedDay[]; /** Distinct outfits the bag can make. */ combinations: number; /** What the available clothes cannot cover. */ missing: string[] }

/** The smallest bag that covers the trip, chosen so that every top goes with every bottom. */
export function packBag(pool: Piece[], trip: Trip): PackedBag {
  const days = Math.max(1, Math.min(30, Math.round(trip.days))), activities: Occasion[] = trip.activities.length ? trip.activities : ["travel"];
  const cond = (occasion?: Occasion): Conditions => ({ feels: trip.feels, humidity: trip.humidity ?? 70, rain: trip.rain, aircon: trip.aircon, occasion });
  const hot = trip.feels >= 27, cap = trip.laundry ? 4 : 7;
  // Humid days need a fresh top each. Bottoms last about three days.
  const want = { top: Math.min(cap, hot ? days : Math.ceil(days * 0.7)), bottom: Math.min(4, Math.ceil(days / 3)), shoes: days > 2 && new Set(activities.map((a) => FORMALITY[a][0] >= 2)).size > 1 ? 2 : 1 };
  const comfort = (p: Piece) => {
    const heavy = hot ? Math.max(0, p.warmth - (p.slot === "outerwear" ? 3 : 1)) * 0.25 : trip.feels < 18 ? Math.max(0, 2 - p.warmth) * 0.2 : 0;
    return 1 - heavy + (hot && p.breathable ? 0.15 : 0) + (p.slot === "shoes" && trip.rain >= 50 && p.water ? 0.2 : 0) + (p.owned ? 0.1 : 0);
  };
  const bag: Piece[] = [];
  function pick(slot: Piece["slot"], n: number): void {
    const left = pool.filter((p) => p.slot === slot);
    const covered = new Set<Occasion>();
    for (let i = 0; i < n && left.length; i++) {
      const others = bag.filter((p) => p.slot !== slot);
      const score = (p: Piece) => {
        const news = activities.filter((a) => !covered.has(a) && occasionFit(p, a) >= 0.95).length;
        const match = others.length ? others.reduce((s, q) => s + harmony(p.hex, q.hex), 0) / others.length : harmony(p.hex, "#292929");
        const twin = bag.some((q) => q.slot === slot && q.type === p.type && q.hex === p.hex) ? 0.4 : 0;
        return comfort(p) + match + news * 0.5 - twin;
      };
      const best = left.reduce((a, b) => (score(b) > score(a) ? b : a));
      left.splice(left.indexOf(best), 1);
      activities.forEach((a) => { if (occasionFit(best, a) >= 0.95) covered.add(a); });
      bag.push(best);
    }
  }
  pick("bottom", want.bottom); pick("top", want.top); pick("shoes", want.shoes);
  if (trip.feels < 24 || trip.aircon || trip.rain >= 60 || activities.includes("formal")) pick("outerwear", 1);

  const of = (s: Piece["slot"]) => bag.filter((p) => p.slot === s), uses = new Map<string, number>();
  const plan: PackedDay[] = [];
  if (of("top").length && of("bottom").length) for (let d = 0; d < days; d++) {
    const activity = activities[d % activities.length], yesterday = plan.at(-1)?.pieces ?? [];
    const choose = (s: Piece["slot"], repeat: number): Piece[] => {
      const list = of(s), value = (p: Piece) => occasionFit(p, activity) - (uses.get(p.id) ?? 0) * 0.3 - (yesterday.includes(p) ? repeat : 0);
      return list.length ? [list.reduce((a, b) => (value(b) > value(a) ? b : a))] : [];
    };
    const outer = trip.feels < 24 || trip.aircon || activity === "formal" ? of("outerwear") : [];
    const pieces = [...choose("top", 0.5), ...choose("bottom", 0.2), ...choose("shoes", 0), ...outer];
    pieces.forEach((p) => uses.set(p.id, (uses.get(p.id) ?? 0) + 1));
    plan.push({ day: d + 1, activity, pieces });
  }
  const names = { top: "tops", bottom: "bottoms", shoes: "shoes" } as const, missing: string[] = [];
  for (const s of ["top", "bottom", "shoes"] as const) if (of(s).length < want[s]) missing.push(of(s).length ? `${want[s] - of(s).length} more ${names[s]} for ${days} days` : `No ${names[s]} to choose from`);
  for (const a of activities) if (plan.length && !of("top").some((p) => occasionFit(p, a) >= 0.8)) missing.push(`Nothing dressy enough for ${a}`);
  if (trip.rain >= 60 && !bag.some((p) => p.water)) missing.push("Nothing that handles rain, so take an umbrella");
  if (plan.length && hot && bag.filter((p) => p.slot === "top").every((p) => outfitScore([p], cond()) < 0.6)) missing.push("The tops are warm for this weather");
  return { pieces: bag, days: plan, combinations: of("top").length * of("bottom").length * Math.max(1, of("shoes").length), missing: [...new Set(missing)] };
}
