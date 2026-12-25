/** Short, factual reasons about the clothes. Never about the person wearing them. */
import type { FitId, OutfitItem } from "@/contracts";
import { hsl, isNeutral } from "@/lib/color";
import { advise, FORMALITY, outfitScore, type Conditions } from "@/lib/dressing";
import { itemColor, type GarmentIndex } from "@/lib/outfit";
import { fromGarment } from "@/lib/pieces";
import { nameHex } from "../color/names";
import type { StyleRequest } from "./parse";

const WIDTH: Record<FitId, number> = { fitted: 0, regular: 1, relaxed: 2, oversized: 3, extra: 4 };
const join = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function explain(items: OutfitItem[], byId: GarmentIndex, o: { request: StyleRequest; conditions: Conditions | null; climateLabel: string | null; cost: [number, number]; isMine(i: OutfitItem): boolean }): string[] {
  const rows = items.map((i) => ({ i, g: byId[i.garmentId], hex: itemColor(i, byId[i.garmentId]).hex })), of = (s: string) => rows.find((r) => r.g.slot === s);
  const main = rows.filter((r) => r.g.slot !== "accessory"), out: string[] = [];
  const names = [...new Set(main.map((r) => nameHex(r.hex)))], loud = main.filter((r) => !isNeutral(r.hex)), light = main.map((r) => hsl(r.hex).l);
  if (main.length > 1) out.push(
    names.length === 1 ? `Colour: ${names[0]} throughout, so texture does the work.`
      : !loud.length ? `Colour: ${join(names)}, all quiet, with ${Math.max(...light) - Math.min(...light) > 0.5 ? "clear" : "soft"} contrast.`
        : loud.length === 1 ? `Colour: ${nameHex(loud[0].hex)} is the one strong note, the rest stays quiet.` : `Colour: ${join(names)} share the attention.`);
  const outer = of("outerwear"), top = of("top"), bottom = of("bottom"), shoes = of("shoes");
  if (outer && top) out.push(`Layers: ${outer.g.type} over ${top.g.type}.${WIDTH[outer.i.fit] < WIDTH[top.i.fit] ? " The top is cut wider than the layer over it, so leave the front open." : ""}`);
  if (top && bottom) {
    const up = Math.max(WIDTH[top.i.fit], outer ? WIDTH[outer.i.fit] : 0), down = WIDTH[bottom.i.fit];
    out.push(`Shape: ${up >= 2 && down >= 2 ? "volume above and below" : up - down >= 2 ? "wide above, closer below" : down - up >= 2 ? "close above, wide below" : "even from top to hem"}.`);
  }
  if (o.conditions) out.push(...fitness(rows.map((r) => ({ ...fromGarment(r.g), hex: r.hex })), o.conditions, o.climateLabel, main.filter((r) => r.g.breathable && r.g.slot !== "shoes").map((r) => r.g.type)));
  else if (shoes && main.length > 2 && /sneaker/i.test(shoes.g.type)) out.push("Comfort: sneakers, so it is easy to walk in.");
  const owned = rows.filter((r) => o.isMine(r.i)).length;
  if (owned) out.push(owned === rows.length ? "Every piece is already yours." : `${owned} of ${rows.length} pieces ${owned === 1 ? "is" : "are"} already yours.`);
  if ((o.request.budget !== undefined || o.request.thrifty) && o.cost[1] > 0) out.push(`Cost: about ₱${o.cost[0].toLocaleString("en-PH")} to ₱${o.cost[1].toLocaleString("en-PH")}, an estimate.`);
  return out;
}
/** Weather and occasion. */
function fitness(pieces: ReturnType<typeof fromGarment>[], c: Conditions, label: string | null, breathes: string[]): string[] {
  const out: string[] = [], tips = advise(pieces, c), dress = c.occasion ? FORMALITY[c.occasion] : null;
  if (tips.length) out.push(tips[0].text);
  else if (label && outfitScore(pieces, c) > 0.75) out.push(`Weather: suits ${label}${c.feels >= 28 && breathes.length ? `. ${cap(join(breathes))} let air through` : ""}.`);
  if (dress && pieces.every((p) => p.slot === "accessory" || (p.formality >= dress[0] && p.formality <= dress[1]))) out.push("Occasion: every piece is at the right level of dress.");
  return out;
}
