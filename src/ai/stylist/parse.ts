/** Reads a styling request. Plain rules over words, so it works offline and never pretends to know more than was written. */
import type { FitId, Occasion, Slot } from "@/contracts";
import type { Conditions } from "@/lib/dressing";
import { findColors, findFit, findGarments, type Family, type GarmentTerm } from "../vocab";
import { STYLES, type StyleId } from "./styles";

export interface StyleRequest {
  text: string; styles: StyleId[]; occasion?: Occasion;
  /** Set when the text speaks about weather or a place. A typical climate, not a forecast. */ climate?: { conditions: Conditions; label: string };
  /** PHP for what still has to be bought */ budget?: number; /** "cheap" without an amount */ thrifty: boolean;
  /** Slots that must stay as worn, and slots that must change. */ keep: Slot[]; change: Slot[];
  /** worn garments named after "keep" */ keepFamilies: Family[];
  /** a piece to build around: "style my brown leather jacket" */ anchor?: { family: Family; slot: Slot; label: string; color?: string; mine: boolean };
  /** pieces to include and to leave out */ want: { family: Family; slot: Slot; color?: string }[]; avoid: Family[]; avoidSlots: Slot[];
  colors: string[]; avoidColors: string[]; /** a fit to aim for */ fit?: FitId; /** -1 closer, 1 wider than now */ fitShift: number;
  /** -1 more casual, 1 dressier than now */ formalityShift: number;
  /** Change what is worn rather than start again. */ refine: boolean; ownedOnly: boolean; /** What was understood, for the person to check */ understood: string[];
}
const OCCASION: [RegExp, Occasion][] = [
  [/\bweddings?\b|\bformal\b|\bgala\b|\bblack tie\b|\bgraduation\b|\bchurch\b/, "formal"], [/\buniversity\b|\bcollege\b|\bcampus\b|\bschool\b|\bclass(es)?\b/, "university"],
  [/\boffice\b|\bwork\b(?! ?wear)|\binterviews?\b|\bmeetings?\b|\bbusiness\b/, "work"], [/\bdinner\b|\bdates?\b|\brestaurant\b/, "dinner"],
  [/\bbeach\b|\bisland\b|\bpool\b|\bswim\w*\b/, "beach"], [/\btravel(l?ing)?\b|\bairport\b|\bflights?\b|\btrip\b/, "travel"], [/\bnight out\b|\bparty\b|\bclub(bing)?\b|\bconcert\b|\bbar\b/, "night"],
  [/\bevery ?day\b|\bdaily\b|\bcasual\b|\berrands?\b|\bmall\b/, "daily"],
];
const WARM: Conditions = { feels: 33, humidity: 78, rain: 30 };
const CLIMATE: [RegExp, Conditions, string][] = [
  [/\brain(y|ing)?\b|\btyphoon\b|\bwet season\b/, { feels: 29, humidity: 88, rain: 80 }, "rain"],
  [/\bbaguio\b|\btagaytay\b/, { feels: 18, humidity: 85, rain: 40 }, "the usual highland weather"],
  [/\bair[- ]?con(ditioned|ditioning)?\b|\bcold (office|classroom|room)\b/, { ...WARM, indoor: true, aircon: true }, "air conditioning"],
  [/\bcold\b|\bwinter\b|\bfreezing\b|\bsnow(y)?\b/, { feels: 6, humidity: 60, rain: 20 }, "cold weather"], [/\bchilly\b|\bcool weather\b|\bautumn\b|\bfall\b/, { feels: 16, humidity: 60, rain: 20 }, "cool weather"],
  [/\bhot\b|\bheat\b|\bhumid(ity)?\b|\bwarm weather\b|\bsummer\b|\bmainit\b|\btropical\b/, WARM, "hot weather"],
  [/\bcebu\b|\bmanila\b|\bmakati\b|\bdavao\b|\bquezon\b|\bphilippines\b|\bpinas\b|\biloilo\b|\bboracay\b|\bsiargao\b|\bpalawan\b/, WARM, "the usual lowland weather there"],
];
const ALL: Slot[] = ["top", "bottom", "shoes", "outerwear", "accessory"];

function money(t: string): number | undefined {
  const signed = /(?:₱|\bphp\b|\bp(?=\d))\s?(\d[\d,]*(?:\.\d+)?)\s?(k\b)?/.exec(t) ?? /(\d[\d,]*(?:\.\d+)?)\s?(k)?\s?(?:pesos?\b|php\b)/.exec(t);
  const limit = signed ?? /\b(?:under|below|within|max(?:imum)?|less than|up to|budget(?: of| is)?)\s+(\d[\d,]*(?:\.\d+)?)\s?(k\b)?(?!\s?(?:°|degrees|c\b|km|cm|kg|pieces|items))/.exec(t);
  const v = limit ? Math.round(Number(limit[1].replace(/,/g, "")) * (limit[2] ? 1000 : 1)) : NaN;
  return v >= 50 ? v : undefined;
}
const uniq = <T>(a: T[]) => [...new Set(a)];
/** The colour written directly before a garment, back to the last break. */
function colorOf(t: string, g: GarmentTerm): string | undefined {
  const before = t.slice(0, g.index).split(/[,;.]|\b(?:and|with|but|my|a|the)\b/).at(-1) ?? "";
  return findColors(before).at(-1)?.name;
}

export function parseRequest(input: string): StyleRequest {
  const text = input.trim().slice(0, 500), t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  const r: StyleRequest = { text, styles: [], thrifty: false, keep: [], change: [], keepFamilies: [], want: [], avoid: [], avoidSlots: [], colors: [], avoidColors: [], fitShift: 0, formalityShift: 0, refine: false, ownedOnly: false, understood: [] };

  // Clause by clause, so "keep my shoes and change everything else" does not keep everything.
  const taken: string[] = [];
  const clause = (re: RegExp, apply: (garments: GarmentTerm[], body: string) => void) => { for (const m of t.matchAll(re)) { apply(findGarments(m[1]), m[1]); taken.push(m[0]); } };
  const STOP = "(?=[.;!?]|,|\\b(?:and|but|then)\\s+(?:change|swap|replace|keep|make|give|style|without|no|add|find|switch)\\b|$)";
  clause(new RegExp(`\\b(?:keep(?:ing)?|lock|leave|don't change|do not change)\\s+(.+?)${STOP}`, "g"), (gs, body) => {
    if (/\beverything\b|\bthe rest\b/.test(body)) r.keep.push(...ALL);
    r.keep.push(...gs.map((g) => g.slot)); r.keepFamilies.push(...gs.map((g) => g.family));
  });
  clause(new RegExp(`\\b(?:change|swap|replace|switch)\\s+(?!nothing)(.+?)${STOP}`, "g"), (gs, body) => {
    if (/\beverything\b|\bthe rest\b|\ball\b/.test(body)) r.change.push(...ALL.filter((s) => !r.keep.includes(s))); else r.change.push(...gs.map((g) => g.slot));
  });
  clause(new RegExp(`\\b(?:without|no|avoid|not|except)\\s+(?:any\\s+|a\\s+)?(?!more\\b|spending\\b)(.+?)(?=\\band\\s+no\\b|${STOP.slice(3)}`, "g"), (gs, body) => {
    for (const g of gs) if (g.family === "jacket" || g.family === "shoes" || g.family === "top" || g.family === "bottom") r.avoidSlots.push(g.slot); else r.avoid.push(g.family);
    if (/\baccessor(y|ies)\b/.test(body)) r.avoidSlots.push("accessory");
    if (!gs.length) r.avoidColors.push(...findColors(body).map((c) => c.name));
  });
  const rest = taken.reduce((s, c) => s.replace(c, " ; "), t);

  r.styles = STYLES.filter((s) => s.re.test(rest)).map((s) => s.id);
  if (r.styles.includes("japanese")) r.styles = r.styles.filter((s) => s !== "streetwear");
  r.occasion = OCCASION.find(([re]) => re.test(rest))?.[1];
  const climate = CLIMATE.find(([re]) => re.test(rest));
  if (climate) r.climate = { conditions: climate[1], label: climate[2] };
  r.budget = money(t);
  r.thrifty = r.budget === undefined && /\bcheap(er)?\b|\baffordable\b|\bbudget\b|\bwithout spending\b|\btipid\b|\blow cost\b/.test(rest);
  r.ownedOnly = /\b(my|own) (closet|wardrobe|clothes)\b|\bwhat i (own|have)\b|\balready own\b/.test(rest);

  const styling = /\b(?:style|wear|build (?:a look |an outfit )?around|outfit (?:for|with|around)|goes with|go with|match(?:es)?)\b/.exec(rest);
  // "dress" and "shoes" without a verb such as "style" are too vague to be a wish.
  const named = findGarments(rest).filter((g) => !["jacket", "top", "bottom", "shoes", "dress"].includes(g.family) || (styling !== null && styling.index < g.index));
  for (const g of named) {
    const color = colorOf(rest, g), mine = /\bmy\s+[\w\s-]*$/.test(rest.slice(0, g.index));
    if (!r.anchor && ((styling && g.index > styling.index) || mine)) r.anchor = { family: g.family, slot: g.slot, label: g.label, mine, ...(color ? { color } : {}) };
    else r.want.push({ family: g.family, slot: g.slot, ...(color ? { color } : {}) });
  }
  const used = [r.anchor?.color, ...r.want.map((w) => w.color)];
  r.colors = uniq(findColors(rest).map((c) => c.name)).filter((c) => !used.includes(c));

  if (/\b(more|even|extra) (oversized|baggy|loose|relaxed|roomy)\b|\b(looser|baggier|wider|bigger|roomier)\b/.test(rest)) r.fitShift = 1;
  else if (/\b(more|extra) (fitted|slim|tailored)\b|\b(slimmer|tighter|closer|smaller)\b|\bless (baggy|oversized|loose)\b/.test(rest)) r.fitShift = -1;
  else r.fit = findFit(rest);
  if (/\b(more|bit|little) (formal|dressy|elegant|polished|smart)\b|\bdress (it|this) up\b|\bdressier\b|\bsmarter\b/.test(rest)) r.formalityShift = 1;
  else if (/\b(more|bit|little) (casual|laid[- ]back)\b|\bless formal\b|\bdress (it|this) down\b/.test(rest)) r.formalityShift = -1;
  r.refine = r.keep.length > 0 || r.fitShift !== 0 || r.formalityShift !== 0 || /\b(this|current|the same) (outfit|look|fit)\b|\bmake (it|this)\b/.test(rest) || r.change.length > 0;
  r.keep = uniq(r.keep); r.change = uniq(r.change).filter((s) => !r.keep.includes(s)); r.avoid = uniq(r.avoid); r.avoidSlots = uniq(r.avoidSlots); r.avoidColors = uniq(r.avoidColors); r.keepFamilies = uniq(r.keepFamilies);
  r.understood = summary(r);
  return r;
}

const SLOT_WORD: Record<Slot, string> = { top: "top", bottom: "trousers", shoes: "shoes", outerwear: "outer layer", accessory: "accessories" };
const PLACE: Record<Occasion, string> = { daily: "every day", university: "university", work: "work", dinner: "dinner", formal: "a formal occasion", travel: "travel", beach: "the beach", night: "a night out" };
function summary(r: StyleRequest): string[] {
  const list = (a: string[]) => a.join(", ");
  return [
    ...r.styles.map((id) => STYLES.find((s) => s.id === id)?.name ?? id), ...(r.occasion ? [`for ${PLACE[r.occasion]}`] : []), ...(r.climate ? [r.climate.label] : []),
    ...(r.budget !== undefined ? [`up to ₱${r.budget.toLocaleString("en-PH")}`] : r.thrifty ? ["low cost"] : []),
    ...(r.anchor ? [`around ${r.anchor.mine ? "your" : "a"} ${[r.anchor.color, r.anchor.label].filter(Boolean).join(" ")}`] : []),
    ...(r.want.length ? [`with ${list(r.want.map((w) => [w.color, w.family].filter(Boolean).join(" ")))}`] : []), ...(r.colors.length ? [`in ${list(r.colors)}`] : []),
    ...(r.keep.length ? [`keep the ${list(r.keep.map((s) => SLOT_WORD[s]))}`] : []), ...(r.change.length ? [`change the ${list(r.change.map((s) => SLOT_WORD[s]))}`] : []),
    ...(r.avoid.length || r.avoidSlots.length || r.avoidColors.length ? [`without ${list([...r.avoid, ...r.avoidSlots.map((s) => SLOT_WORD[s]), ...r.avoidColors])}`] : []),
    ...(r.fitShift ? [r.fitShift > 0 ? "a wider fit" : "a closer fit"] : r.fit ? [`${r.fit} fit`] : []), ...(r.formalityShift ? [r.formalityShift > 0 ? "dressier" : "more casual"] : []),
    ...(r.ownedOnly ? ["only from your closet"] : []),
  ];
}
