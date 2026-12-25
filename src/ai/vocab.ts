import type { AccessoryZone, FabricId, FitId, Slot } from "@/contracts";
import { COLOR_NAMES } from "./color/names";

/**
 * One vocabulary for photo labels, typed descriptions, stylist requests and garment types.
 * A family is the level at which two garments count as the same kind of thing.
 */
export type Family =
  | "leather jacket" | "bomber" | "denim jacket" | "blazer" | "coat" | "puffer" | "cardigan" | "overshirt" | "jacket"
  | "hoodie" | "sweatshirt" | "sweater" | "tee" | "polo" | "shirt" | "tank" | "dress" | "top"
  | "jeans" | "cargo" | "trousers" | "shorts" | "skirt" | "joggers" | "bottom"
  | "sneakers" | "loafers" | "boots" | "dress shoes" | "sandals" | "shoes"
  | "watch" | "belt" | "glasses" | "earphones" | "bag" | "hat" | "scarf" | "necklace" | "ring" | "gloves" | "tie";

interface Row { family: Family; slot: Slot; zone?: AccessoryZone; re: RegExp; label: string }
const r = (family: Family, slot: Slot, re: RegExp, zone?: AccessoryZone, label?: string): Row => ({ family, slot, zone, re, label: label ?? family });

/** Order matters: specific before general. */
const ROWS: Row[] = [
  r("leather jacket", "outerwear", /\b(leather|suede|moto|biker)( \w+)?( \w+)? jackets?\b|\bbikers?\b/),
  r("denim jacket", "outerwear", /\b(denim|jean|trucker) jackets?\b/),
  r("bomber", "outerwear", /\bbombers?( jackets?)?\b|\bblousons?\b/, undefined, "bomber jacket"),
  r("puffer", "outerwear", /\b(puffer|down)( jackets?| coats?)?\b/, undefined, "puffer jacket"),
  r("blazer", "outerwear", /\bblazers?\b|\bsuit jackets?\b|\bsport ?coats?\b/),
  r("overshirt", "outerwear", /\bover ?shirts?\b|\bshackets?\b/),
  r("cardigan", "outerwear", /\bcardigans?\b/),
  r("coat", "outerwear", /\b(over|trench|top)?coats?\b|\bparkas?\b/),
  r("jacket", "outerwear", /\bjackets?\b|\bwindbreakers?\b|\bouter ?wear\b|\bouter layers?\b/),
  r("dress shoes", "shoes", /\bdress shoes?\b|\boxfords?\b(?! shirts?)|\bderb(y|ies)\b|\bbrogues?\b/),
  r("sneakers", "shoes", /\bsneakers?\b|\btrainers?\b|\brunners?\b|\btennis shoes?\b|\brubber shoes\b/),
  r("loafers", "shoes", /\bloafers?\b|\bmoccasins?\b/),
  r("boots", "shoes", /\bboots?\b/),
  r("sandals", "shoes", /\bsandals?\b|\bslides?\b|\bslippers?\b|\btsinelas\b/),
  r("shoes", "shoes", /\bshoes?\b|\bfootwear\b/),
  r("dress", "top", /\bdress(es)?\b|\bjumpsuits?\b/),
  r("hoodie", "top", /\bhoodies?\b|\bhooded\b/),
  r("sweatshirt", "top", /\bsweat ?shirts?\b|\bcrewneck sweats?\b/),
  r("sweater", "top", /\bsweaters?\b|\bjumpers?\b|\bpullovers?\b|\bturtlenecks?\b|\bknitwear\b|\bknit tops?\b|\bknits?\b/),
  r("tee", "top", /\bt-? ?shirts?\b|\btees?\b|\bcrewnecks?\b/, undefined, "T-shirt"),
  r("polo", "top", /\bpolos?( shirts?)?\b/, undefined, "polo shirt"),
  r("tank", "top", /\btanks?( tops?)?\b|\bsandos?\b|\bsleeveless tops?\b/, undefined, "tank top"),
  r("shirt", "top", /\bshirts?\b|\bbutton[- ]?(up|down)s?\b|\bblouses?\b|\bcamp collars?\b/),
  r("shorts", "bottom", /\bshorts\b/),
  r("skirt", "bottom", /\bskirts?\b/),
  r("cargo", "bottom", /\bcargos?( pants| trousers)?\b/, undefined, "cargo trousers"),
  r("joggers", "bottom", /\bjoggers?\b|\bsweat ?pants\b|\btrack ?pants\b/),
  r("jeans", "bottom", /\bjeans?\b|\bdenims?\b(?! (jackets?|shirts?))/),
  r("trousers", "bottom", /\btrousers?\b|\bslacks\b|\bchinos?\b|\bpants?\b/),
  r("bottom", "bottom", /\bbottoms?\b/),
  r("watch", "accessory", /\bwatch(es)?\b|\bwrist ?watch(es)?\b/, "wrist"),
  r("belt", "accessory", /\bbelts?\b/, "waist"),
  r("glasses", "accessory", /\b(sun|eye)?glasses\b|\bshades\b|\bspectacles\b/, "face"),
  r("earphones", "accessory", /\bear(phone|bud|pod)s?\b|\bheadphones?\b/, "ears"),
  r("bag", "accessory", /\bbags?\b|\btotes?\b|\bbackpacks?\b|\bpurses?\b|\bwallets?\b/, "hand"),
  r("hat", "accessory", /\bhats?\b|\bcaps?\b|\bbeanies?\b/, "head"),
  r("scarf", "accessory", /\bscar(f|ves)\b/, "neck"),
  r("necklace", "accessory", /\bnecklaces?\b|\bchains?\b|\bpendants?\b/, "neck"),
  r("ring", "accessory", /\brings?\b|\bbracelets?\b/, "hand"),
  r("gloves", "accessory", /\bgloves?\b/, "hand"),
  r("tie", "accessory", /\b(neck)?ties?\b/, "neck"),
  r("top", "top", /\btops?\b/),
];

export interface GarmentTerm { family: Family; slot: Slot; zone?: AccessoryZone; label: string; index: number; text: string }

/** Every garment word in a text, in reading order, without overlaps. */
export function findGarments(input: string): GarmentTerm[] {
  let text = input.toLowerCase();
  const found: GarmentTerm[] = [];
  for (const row of ROWS) {
    const re = new RegExp(row.re.source, "g");
    for (let m = re.exec(text); m; m = re.exec(text)) {
      found.push({ family: row.family, slot: row.slot, zone: row.zone, label: row.label, index: m.index, text: m[0] });
      text = text.slice(0, m.index) + "\u0001".repeat(m[0].length) + text.slice(m.index + m[0].length);
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** Families a free-text type could mean: "jacket or coat" gives both. */
export const familiesOf = (type: string): Family[] => [...new Set(findGarments(type).map((g) => g.family))];

/** Kinds that can stand in for each other, 0..1. Anything not listed is 0. */
const KIN: [Family, Family, number][] = [
  ["leather jacket", "bomber", 0.7], ["leather jacket", "denim jacket", 0.5], ["bomber", "denim jacket", 0.6],
  ["bomber", "puffer", 0.5], ["blazer", "coat", 0.5], ["overshirt", "denim jacket", 0.65], ["overshirt", "shirt", 0.5],
  ["cardigan", "sweater", 0.5], ["cardigan", "overshirt", 0.45], ["coat", "puffer", 0.4], ["overshirt", "bomber", 0.45],
  ["hoodie", "sweatshirt", 0.8], ["sweatshirt", "sweater", 0.7], ["hoodie", "sweater", 0.5], ["tee", "tank", 0.55],
  ["tee", "polo", 0.6], ["polo", "shirt", 0.65], ["tee", "sweatshirt", 0.45], ["tee", "shirt", 0.35],
  ["jeans", "trousers", 0.5], ["jeans", "cargo", 0.55], ["cargo", "trousers", 0.6], ["joggers", "trousers", 0.5],
  ["joggers", "cargo", 0.55], ["jeans", "joggers", 0.35],
  ["loafers", "dress shoes", 0.8], ["boots", "dress shoes", 0.5], ["boots", "loafers", 0.4], ["sneakers", "boots", 0.25],
  ["sneakers", "loafers", 0.2],
];
const GENERIC: Partial<Record<Family, Slot>> = { jacket: "outerwear", top: "top", bottom: "bottom", shoes: "shoes" };
const slotOfFamily = (f: Family) => ROWS.find((row) => row.family === f)?.slot;

export function familyKinship(a: Family, b: Family): number {
  if (a === b) return 1;
  if (GENERIC[a] && GENERIC[a] === slotOfFamily(b)) return 0.85;
  if (GENERIC[b] && GENERIC[b] === slotOfFamily(a)) return 0.85;
  return KIN.find(([x, y]) => (x === a && y === b) || (x === b && y === a))?.[2] ?? 0;
}

const FABRICS: [RegExp, FabricId][] = [
  [/\bsuede\b/, "suede"], [/\bleather\b/, "leather"], [/\bdenim\b|\bjeans?\b/, "denim"], [/\blinen\b/, "linen"],
  [/\bwool(len)?\b/, "wool"], [/\bfleece\b/, "fleece"], [/\bknit(ted)?\b/, "knit"], [/\bpin ?stripe(s|d)?\b/, "pinstripe"],
  [/\bnylon\b/, "nylon"], [/\bcanvas\b/, "canvas"], [/\btwill\b|\bchinos?\b/, "twill"], [/\bjersey\b/, "jersey"], [/\bcotton\b/, "cotton"],
];
export const findFabric = (text: string): FabricId | undefined => FABRICS.find(([re]) => re.test(text.toLowerCase()))?.[1];

const FITS: [RegExp, FitId][] = [
  [/\bextra[- ]?oversized\b|\bsuper baggy\b/, "extra"], [/\boversized?\b|\bbaggy\b|\bboxy\b|\bwide[- ]?leg\b|\bwide\b/, "oversized"],
  [/\brelaxed\b|\bloose\b|\broomy\b/, "relaxed"], [/\bslim\b|\bfitted\b|\bskinny\b|\btailored\b|\btight\b/, "fitted"],
  [/\bregular\b|\bstraight([- ]?leg)?\b/, "regular"],
];
export const findFit = (text: string): FitId | undefined => FITS.find(([re]) => re.test(text.toLowerCase()))?.[1];

const COLOR_WORDS: [RegExp, string][] = [
  [/\blight[- ]wash(ed)?\b|\bbleached\b/, "light blue"], [/\b(dark|deep)[- ]wash(ed)?\b|\bindigo\b/, "dark blue"], [/\bmid[- ]wash(ed)?\b/, "blue"],
  [/\bwashed gr[ae]y\b/, "grey"], [/\bdark gr[ae]y\b/, "charcoal"], [/\boff[- ]?white\b|\becru\b|\bivory\b|\bbone\b/, "cream"],
  [/\b(chocolate|espresso|dark brown)\b/, "dark brown"], [/\bmaroon\b|\bwine\b/, "burgundy"], [/\bkhaki\b|\bsand\b|\bstone\b/, "beige"],
  [/\bsilver\b/, "light grey"], [/\bforest\b/, "dark green"], [/\bsky\b/, "light blue"],
];
/** Named colours in a text, in reading order, as entries of COLOR_NAMES. */
export function findColors(input: string): { name: string; index: number }[] {
  let text = input.toLowerCase().replace(/\bgray\b/g, "grey");
  const out: { name: string; index: number }[] = [];
  const rows: [RegExp, string][] = [
    ...COLOR_WORDS,
    ...[...COLOR_NAMES].sort((a, b) => b.length - a.length).map((n): [RegExp, string] => [new RegExp(`\\b${n}\\b`), n]),
  ];
  for (const [re, name] of rows) {
    const g = new RegExp(re.source, "g");
    for (let m = g.exec(text); m; m = g.exec(text)) {
      out.push({ name, index: m.index });
      text = text.slice(0, m.index) + "\u0001".repeat(m[0].length) + text.slice(m.index + m[0].length);
    }
  }
  return out.sort((a, b) => a.index - b.index);
}
