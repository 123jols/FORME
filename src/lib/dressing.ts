/** Weather and occasion rules, tuned for the humid tropics. They judge clothes, never bodies. */
import type { Occasion } from "@/contracts";
import type { Piece } from "./pieces";

export interface Conditions {
  /** Feels-like temperature, Celsius */ feels: number; humidity: number; /** 0..100 */ rain: number;
  indoor?: boolean; aircon?: boolean; night?: boolean; walkingKm?: number; occasion?: Occasion;
}
export const FORMALITY: Record<Occasion, [number, number]> = {
  daily: [0, 2], university: [0, 2], work: [2, 4], dinner: [1, 4], formal: [3, 4], travel: [0, 2], beach: [0, 1], night: [1, 4],
};
/** Total warmth of clothes that suits a temperature. */
export function idealWarmth(c: Conditions): number {
  // Long exposure to air conditioning feels like 23 degrees, whatever the street does.
  const felt = c.aircon ? (c.indoor ? 23 : (c.feels + 25) / 2) : c.feels + (c.humidity > 75 ? 1 : 0);
  return felt >= 32 ? 1.5 : felt >= 28 ? 2.5 : felt >= 24 ? 4 : felt >= 19 ? 6 : felt >= 13 ? 8 : 10;
}
const clothes = (ps: Piece[]) => ps.filter((p) => p.slot !== "accessory" && p.slot !== "shoes");
export const occasionFit = (p: Piece, o: Occasion | undefined): number => {
  if (!o || p.slot === "accessory") return 1;
  if (p.occasions.includes(o)) return 1;
  const [lo, hi] = FORMALITY[o];
  return p.formality < lo ? Math.max(0, 1 - (lo - p.formality) * 0.4) : p.formality > hi ? Math.max(0.3, 1 - (p.formality - hi) * 0.25) : 1;
};
/** 0..1 for a whole outfit. */
export function outfitScore(ps: Piece[], c: Conditions): number {
  const worn = clothes(ps), shoes = ps.find((p) => p.slot === "shoes");
  if (!worn.length) return 0;
  const gap = worn.reduce((n, p) => n + p.warmth, 0) - idealWarmth(c);
  let s = 1 - Math.min(0.6, Math.abs(gap) * (gap > 0 ? 0.14 : 0.1));
  if (c.feels >= 29 && !(c.indoor && c.aircon)) s -= (worn.filter((p) => !p.breathable).length / worn.length) * 0.2;
  if (c.rain >= 50 && !c.indoor && shoes && !shoes.water) s -= 0.08;
  if ((c.walkingKm ?? 0) > 2 && shoes && !/sneaker|trainer|sandal/i.test(shoes.type)) s -= 0.12;
  s *= 0.4 + 0.6 * (ps.reduce((n, p) => n + occasionFit(p, c.occasion), 0) / ps.length);
  return Math.max(0, Math.min(1, s));
}
export interface Advice { pieceId?: string; text: string }
/** Specific, factual notes about this outfit in these conditions. Empty means it works as it is. */
export function advise(ps: Piece[], c: Conditions): Advice[] {
  const out: Advice[] = [], worn = clothes(ps), outer = ps.find((p) => p.slot === "outerwear"), shoes = ps.find((p) => p.slot === "shoes");
  const inHeat = c.feels >= 30 && !(c.indoor && c.aircon), temp = `${Math.round(c.feels)}°`;
  if (inHeat && outer && outer.warmth >= 2) out.push({ pieceId: outer.id, text: c.aircon ? `${outer.name} is for the air conditioning. Carry it outside, it feels like ${temp}.` : `It feels like ${temp}. Leave ${outer.name} at home, or swap it for linen.` });
  for (const p of worn) if (inHeat && p !== outer && !p.breathable) out.push({ pieceId: p.id, text: `${p.name} holds heat. Linen or light cotton breathes better at ${temp}.` });
  if (c.aircon && !outer && c.feels >= 26) out.push({ text: "Take a light layer for air-conditioned rooms." });
  if (c.rain >= 50 && !c.indoor) out.push(shoes && !shoes.water ? { pieceId: shoes.id, text: `${Math.round(c.rain)}% chance of rain. ${shoes.name} will soak through, so take an umbrella or change shoes.` } : { text: `${Math.round(c.rain)}% chance of rain. Take an umbrella.` });
  if ((c.walkingKm ?? 0) > 2 && shoes && !/sneaker|trainer|sandal/i.test(shoes.type)) out.push({ pieceId: shoes.id, text: `${c.walkingKm} km on foot is easier in sneakers.` });
  if (c.occasion) for (const p of [...worn, ...(shoes ? [shoes] : [])]) if (p.formality < FORMALITY[c.occasion][0] && !p.occasions.includes(c.occasion)) out.push({ pieceId: p.id, text: `${p.name} is casual for this occasion.` });
  if (!inHeat && !c.aircon && c.feels < 20 && !outer) out.push({ text: `It feels like ${temp}. Add a layer.` });
  return out;
}
