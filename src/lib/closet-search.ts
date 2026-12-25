/** Searching the user's own closet in plain words, and finding things that were added twice. Rules only, nothing leaves the browser. */
import type { ClosetItem, FabricId, FitId, LaundryState, LibraryData, Occasion, Outfit, Slot } from "@/contracts";
import { FABRICS, FITS, OCCASIONS, SLOTS } from "@/data/studio";
import { nameHex } from "@/ai/color/names";
import { familiesOf, findColors, findFabric, findFit, findGarments, type Family } from "@/ai/vocab";
import { isAvailable, isHidden, isOwned, isWish, statusOf, isSample } from "./owned";
import { daysBetween, localDay } from "./id";

const familyOf = (c: Pick<ClosetItem, "type" | "category" | "name">): Family[] => {
  const own = familiesOf(`${c.type} | ${c.category ?? ""}`);
  return own.length ? own : familiesOf(c.name);
};
/** What a word means when people look through their own clothes: "shirts" includes T-shirts, "pants" includes jeans. */
const WIDER: Partial<Record<Family, Family[]>> = {
  shirt: ["shirt", "tee", "polo", "overshirt"], trousers: ["trousers", "jeans", "cargo", "joggers"], sweater: ["sweater", "cardigan"], sweatshirt: ["sweatshirt", "hoodie"], ring: ["ring"],
};
const WHOLE_SLOT: Partial<Record<Family, Slot>> = { jacket: "outerwear", top: "top", bottom: "bottom", shoes: "shoes" };
function isKind(c: ClosetItem, f: Family): boolean {
  if (WHOLE_SLOT[f]) return c.slot === WHOLE_SLOT[f];
  if (familyOf(c).some((x) => (WIDER[f] ?? [f]).includes(x))) return true;
  // "leather jacket" also finds a plain "jacket" made of leather.
  return c.slot === "outerwear" && ((f === "leather jacket" && (c.fabric === "leather" || c.fabric === "suede")) || (f === "denim jacket" && c.fabric === "denim"));
}
/** Washed black is charcoal to a colour meter and black to its owner. */
const SHADES: Record<string, string[]> = {
  black: ["black", "charcoal"], white: ["white", "cream"], grey: ["grey", "light grey", "charcoal"], blue: ["blue", "light blue", "dark blue", "navy"], brown: ["brown", "dark brown", "camel", "tan"],
  green: ["green", "dark green", "olive", "sage"], red: ["red", "burgundy"], beige: ["beige", "cream", "tan", "camel"], cream: ["cream", "white"], purple: ["purple", "lilac"], orange: ["orange", "rust"],
};
const hasColor = (c: ClosetItem, name: string) => !!c.colors[0] && (SHADES[name] ?? [name]).includes(nameHex(c.colors[0]));

type Rule = { label: string; item(c: ClosetItem): boolean };
type Order = (a: ClosetItem, b: ClosetItem) => number;
const lastWorn = (c: ClosetItem) => c.worn.reduce((m, d) => (d > m ? d : m), "");
const OCCASION_WORDS: [RegExp, Occasion][] = [
  [/\b(school|university|campus|class)\b/, "university"], [/\b(work|office)\b/, "work"], [/\b(date|dinner)\b/, "dinner"], [/\b(formal|wedding)\b/, "formal"],
  [/\b(travel|trip)\b/, "travel"], [/\bbeach\b/, "beach"], [/\b(party|night out)\b/, "night"], [/\b(daily|everyday)\b/, "daily"],
];
const LAUNDRY_WORDS: [RegExp, string, LaundryState[]][] = [
  [/\bwashing\b/, "Washing", ["washing"]], [/\bdrying\b/, "Drying", ["drying"]], [/\bready to (store|put away)\b/, "Ready to store", ["ready"]],
  [/\b(in|to) (the )?(laundry|wash|basket)\b|\blaundry\b/, "In laundry", ["laundry", "washing", "drying", "ready"]], [/\b(dirty|unavailable|not clean)\b/, "Not clean", ["worn", "laundry", "washing", "drying", "ready"]], [/\b(clean|available)\b/, "Clean", ["clean"]],
];
const STOP = new Set("a an and any all are clothes clothing garment garments have haven't havent i in is item items me my mine never not of one ones or outfit outfits look looks piece pieces show some stuff that the things thing which with find where what wear worn own owned colored coloured color colour from for to on do did it yet ever been but".split(" "));

export interface ClosetSearch {
  items: ClosetItem[]; /** Saved looks, only when outfits were asked for. */ looks: Outfit[];
  /** What the search was understood to mean, for a quiet line above the results. */ understood: string[];
  about: "items" | "looks";
}
/** Every part of the query has to fit. Words that mean nothing special must occur in the item's own text. */
export function searchCloset(query: string, data: Pick<LibraryData, "closet" | "looks" | "wears">, today = localDay()): ClosetSearch {
  const d = { ...data, closet: data.closet.filter((c) => !isHidden(c)) };
  const raw = query.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").replace(/\bfavourite/g, "favorite");
  if (!raw) return { items: d.closet, looks: [], understood: [], about: "items" };
  const about = /\b(outfits?|looks?)\b/.test(raw) ? "looks" : "items";
  let rest = ` ${raw} `;
  const rules: Rule[] = [], cut = (re: RegExp) => { const hit = re.test(rest); if (hit) rest = rest.replace(new RegExp(re.source, "g"), " "); return hit; };
  let order: Order | null = null, never = false, stale = false;

  if (cut(/\b(not|never|haven't|havent)( i)?( been| have)? (worn|wear) (recently|lately|in a while|for a while|this month)\b/)) { stale = true; rules.push({ label: "Not worn for 30 days", item: (c) => isOwned(c) && (!c.worn.length || daysBetween(lastWorn(c), today) > 30) }); }
  else if (cut(/\b(have )?never( been)?( worn| wear)?\b|\bunworn\b|\b(not|haven't|havent)( been)? (worn|wear)( yet)?\b/)) { never = true; rules.push({ label: "Never worn", item: (c) => isOwned(c) && !c.worn.length }); }
  if (cut(/\bmost(ly)? worn\b/)) { order = (a, b) => b.worn.length - a.worn.length; rules.push({ label: "Most worn first", item: (c) => c.worn.length > 0 }); }
  if (cut(/\bleast worn\b/)) { order = (a, b) => a.worn.length - b.worn.length; rules.push({ label: "Least worn first", item: () => true }); }
  if (cut(/\b(newest|recently added|latest)\b/)) { order = (a, b) => (a.createdAt < b.createdAt ? 1 : -1); rules.push({ label: "Newest first", item: () => true }); }
  const favorite = cut(/\b(favorites?|loved?)\b/);
  if (favorite) rules.push({ label: "Favorites", item: (c) => c.favorite });
  if (cut(/\b(wish ?list|wishes|to buy|want(ed)?( to buy)?|not (bought|owned|mine)( yet)?)\b/)) rules.push({ label: "Want to buy", item: isWish });
  else if (cut(/\b(ordered|on (its|the) way)\b/)) rules.push({ label: "Ordered", item: (c) => statusOf(c) === "ordered" });
  else if (cut(/\bdelivered\b/)) rules.push({ label: "Delivered", item: (c) => statusOf(c) === "delivered" });
  else if (cut(/\b(owned|(that )?i (already )?own|already mine)\b/)) rules.push({ label: "Owned", item: isOwned });
  for (const [re, label, states] of LAUNDRY_WORDS) if (cut(re)) { rules.push({ label, item: (c) => states.includes(c.laundry) }); break; }

  // A brand can contain any word, so it goes before colours and kinds.
  for (const brand of [...new Set(d.closet.flatMap((c) => (c.brand ? [c.brand.trim()] : [])))].filter(Boolean).sort((a, b) => b.length - a.length))
    if (cut(new RegExp(`(?<![\\w])${brand.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`))) rules.push({ label: brand, item: (c) => c.brand?.trim().toLowerCase() === brand.toLowerCase() });
  const size = /\bsize (\S+)/.exec(rest)?.[1];
  if (size) { cut(/\bsize \S+/); rules.push({ label: `Size ${size.toUpperCase()}`, item: (c) => c.size?.toLowerCase() === size }); }

  const kinds = findGarments(rest);
  if (kinds.length) {
    rules.push({ label: [...new Set(kinds.map((k) => (WHOLE_SLOT[k.family] ? SLOTS.find((s) => s.id === k.slot)?.name ?? k.label : k.label)))].map((s) => s[0].toUpperCase() + s.slice(1)).join(", "), item: (c) => kinds.some((k) => isKind(c, k.family)) });
    for (const k of kinds) rest = rest.replace(k.text, " ");
  }
  const colors = [...new Set(findColors(rest).map((c) => c.name))];
  if (colors.length) {
    rules.push({ label: colors.map((s) => s[0].toUpperCase() + s.slice(1)).join(", "), item: (c) => colors.some((n) => hasColor(c, n)) });
    rest = rest.replace(/\b(washed|dark|light|deep|off)[- ]?/g, " ").replace(/\b(gr[ae]y|bleached|ecru|ivory|bone|chocolate|espresso|maroon|wine|khaki|sand|stone|silver|forest|sky|indigo|wash)\b/g, " ");
    for (const n of colors) for (const w of n.split(" ")) rest = rest.replace(new RegExp(`\\b${w}\\b`, "g"), " ");
  }
  const fit: FitId | undefined = findFit(rest);
  if (fit) {
    rules.push({ label: FITS.find((f) => f.id === fit)?.name ?? fit, item: (c) => c.fit === fit || (fit === "oversized" && c.fit === "extra") });
    rest = rest.replace(/\b(extra[- ]?)?(oversized?|baggy|boxy|wide([- ]?leg)?|relaxed|loose|roomy|slim|fitted|skinny|tailored|tight|regular|straight([- ]?leg)?)\b/g, " ");
  }
  const fabric: FabricId | undefined = findFabric(rest);
  if (fabric) { rules.push({ label: FABRICS[fabric], item: (c) => c.fabric === fabric }); rest = rest.replace(/\b(suede|leather|denim|linen|wool(len)?|fleece|knit(ted)?|pin ?stripe[sd]?|nylon|canvas|twill|jersey|cotton)\b/g, " "); }
  const occasions = OCCASION_WORDS.filter(([re]) => cut(re)).map(([, o]) => o);
  if (occasions.length) rules.push({ label: occasions.map((o) => OCCASIONS.find((x) => x.id === o)?.name ?? o).join(", "), item: (c) => occasions.some((o) => c.occasions.includes(o)) });
  for (const [re, season, label] of [[/\b(summer|hot|warm) ?(weather|days?)?\b/, "hot", "Hot weather"], [/\b(winter|cold|cool) ?(weather|days?)?\b/, "cool", "Cool weather"]] as const)
    if (cut(re)) rules.push({ label, item: (c) => c.season.includes(season) });

  const words = rest.split(/[^\p{L}\p{N}'-]+/u).filter((w) => w && !STOP.has(w));
  const blob = (c: ClosetItem) => [c.name, c.type, c.category, c.brand, c.notes, c.pattern, c.neckline, c.sleeve, c.length, c.size, ...(c.details ?? [])].join(" ").toLowerCase();
  if (words.length) rules.push({ label: `“${words.join(" ")}”`, item: (c) => { const t = blob(c); return words.every((w) => t.includes(w) || (w.length > 3 && w.endsWith("s") && t.includes(w.slice(0, -1)))); } });

  const understood = rules.map((r) => r.label);
  if (about === "looks") {
    const worn = (id: string) => d.wears.filter((w) => w.lookId === id).map((w) => w.date), named = `${words.join(" ")}`;
    const looks = d.looks.filter((l) => (!favorite || l.favorite) && (!never || !worn(l.id).length) && (!stale || worn(l.id).every((x) => daysBetween(x, today) > 30)) &&
      (!occasions.length || l.occasions.some((o) => occasions.includes(o))) &&
      (!named || `${l.name} ${l.note ?? ""} ${l.tags.join(" ")}`.toLowerCase().includes(named)) &&
      // "outfits with my black jeans": some owned piece in it fits all that was said about clothes.
      (!(kinds.length || colors.length || fit || fabric) || l.items.some((i) => { const c = d.closet.find((x) => x.id === i.closetItemId); return !!c && (!kinds.length || kinds.some((k) => isKind(c, k.family))) && (!colors.length || colors.some((n) => hasColor(c, n))) && (!fit || c.fit === fit) && (!fabric || c.fabric === fabric); })));
    return { items: [], looks, understood, about };
  }
  // Typing the exact name always finds the thing, whatever its words mean.
  const exact = d.closet.filter((c) => c.name.toLowerCase().includes(raw)), found = d.closet.filter((c) => !exact.includes(c) && rules.length > 0 && rules.every((r) => r.item(c)));
  if (order) return { items: [...exact, ...found].sort(order), looks: [], understood, about };
  return { items: [...exact, ...found], looks: [], understood, about };
}

/** Differing bits of two 16-digit hashes. */
export function hashDistance(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < 16; i++) for (let x = parseInt(a[i] ?? "0", 16) ^ parseInt(b[i] ?? "0", 16); x; x &= x - 1) n++;
  return n;
}
export interface Duplicate { item: ClosetItem; /** picture: the photos look alike. details: same kind, colour, brand and size. */ reason: "picture" | "details" }
const same = (a: string | undefined, b: string | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
/** Things that may be this one, already in the closet. A question for the user, never a decision: owning two black tees is normal. */
export function duplicates(c: Omit<ClosetItem, "id"> & { id?: string } | ClosetItem, closet: ClosetItem[], alike: (a: string, b: string) => boolean = (a, b) => hashDistance(a, b) <= 8): Duplicate[] {
  const color = (x: { colors: string[] }) => (x.colors[0] ? nameHex(x.colors[0]) : null), mine = familyOf(c);
  return closet.flatMap((x): Duplicate[] => {
    if (x.id === c.id || isHidden(x) || isSample(x) || x.slot !== c.slot || (color(x) && color(c) && color(x) !== color(c))) return [];
    // Outlines of folded or plain tees are alike, so the picture only counts together with the colour above.
    if (c.imageHash && x.imageHash && alike(c.imageHash, x.imageHash)) return [{ item: x, reason: "picture" }];
    const kind = same(x.type, c.type) || familyOf(x).some((f) => mine.includes(f));
    const told = same(x.name, c.name) || (!!c.brand && same(x.brand, c.brand) && !!c.size);
    return kind && told && same(x.size, c.size) && same(x.brand, c.brand) && same(x.pattern, c.pattern) ? [{ item: x, reason: "details" }] : [];
  }).sort((a, b) => (a.reason === b.reason ? 0 : a.reason === "picture" ? -1 : 1));
}

export interface ClosetStatistics {
  total: number; /** Test pieces among them. They count as things, never as money or wears. */ samples: number; bySlot: { slot: Slot; count: number }[]; wears: number; neverWorn: ClosetItem[];
  mostWorn: ClosetItem[]; /** Worn at least once, fewest first. */ leastWorn: ClosetItem[];
  /** Best value first, only things with a price and a wear. */ costPerWear: { item: ClosetItem; php: number }[];
  /** Prices the user typed; `priced` says how many things have one. */ spent: number; priced: number;
  colors: { name: string; hex: string; count: number }[];
  /** Top, bottom and shoes that are clean, multiplied; a dress needs no bottom. Shoes count as one when there are none. */ combinations: number;
  inLaundry: ClosetItem[]; available: number;
}
export function statistics(all: ClosetItem[], limit = 5): ClosetStatistics {
  const closet = all.filter(isOwned), real = closet.filter((c) => !isSample(c));
  const byWear = [...real].filter((c) => c.worn.length).sort((a, b) => b.worn.length - a.worn.length), clean = closet.filter(isAvailable);
  const colors = new Map<string, { hex: string; count: number }>();
  for (const c of closet) if (c.colors[0]) { const n = nameHex(c.colors[0]), had = colors.get(n); colors.set(n, { hex: had?.hex ?? c.colors[0], count: (had?.count ?? 0) + 1 }); }
  const of = (s: Slot) => clean.filter((c) => c.slot === s), dress = of("top").filter((c) => familyOf(c).includes("dress")).length;
  return {
    total: closet.length, bySlot: SLOTS.map((s) => ({ slot: s.id, count: closet.filter((c) => c.slot === s.id).length })), samples: closet.length - real.length, wears: real.reduce((n, c) => n + c.worn.length, 0),
    neverWorn: real.filter((c) => !c.worn.length), mostWorn: byWear.slice(0, limit), leastWorn: [...byWear].reverse().slice(0, limit),
    costPerWear: real.flatMap((c) => (c.pricePHP !== undefined && c.worn.length ? [{ item: c, php: c.pricePHP / c.worn.length }] : [])).sort((a, b) => a.php - b.php).slice(0, limit),
    spent: real.reduce((n, c) => n + (c.pricePHP ?? 0), 0), priced: real.filter((c) => c.pricePHP !== undefined).length,
    colors: [...colors].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.count - a.count), available: clean.length,
    combinations: ((of("top").length - dress) * of("bottom").length + dress) * Math.max(1, of("shoes").length), inLaundry: closet.filter((c) => c.laundry !== "clean" && c.laundry !== "worn"),
  };
}
