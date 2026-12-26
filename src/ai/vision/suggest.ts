/** From the tagger's scores to suggestions. What it is not sure of is left out or marked, never stated. */
import type { FabricId } from "@/contracts";
import type { Group, Guess } from "./tag";
import { KINDS, MATERIALS, NECKLINES, PATTERNS, SLEEVES, type Kind } from "./traits";

export interface Tags {
  kind: Kind | null; /** clear lead over every other kind */ sure: boolean; others: Kind[];
  fabric?: FabricId; pattern?: string; neckline?: string; sleeve?: string;
}
const WORN_ABOVE = new Set(["tee", "longsleeve", "polo", "shirt", "tank", "hoodie", "sweatshirt", "sweater", "cardigan"]);
/** What the kind already says. The picture is not asked again. */
const KNOWN: Record<string, Partial<Tags>> = {
  tee: { sleeve: "Short" }, longsleeve: { sleeve: "Long" }, polo: { neckline: "Collar" }, shirt: { neckline: "Collar" }, tank: { sleeve: "Sleeveless" }, hoodie: { neckline: "Hood", sleeve: "Long" }, sweatshirt: { sleeve: "Long" }, sweater: { sleeve: "Long", fabric: "knit" }, cardigan: { sleeve: "Long", fabric: "knit" },
  jeans: { fabric: "denim" }, "denim-jacket": { fabric: "denim" }, "leather-jacket": { fabric: "leather" },
};
/** rank reads the cutout, which shows details best. rankWhole reads the untouched photo, which names the kind better, because a cutout can lose a sleeve. */
export function describeTags(rank: (g: Group) => Guess[], rankWhole = rank): Tags {
  const necks = rank("NECKLINES"), kinds = shirtFirst(collarFirst(rankWhole("KINDS"), necks), rank("KINDS"), necks), [first, second] = kinds, kind = first.id === "none" ? null : (KINDS.find((k) => k.id === first.id) ?? null);
  const others = kinds.slice(1, 5).flatMap((g) => (g.score > 0.02 && g.id !== "none" ? (KINDS.find((k) => k.id === g.id) ?? []) : []));
  if (!kind) return { kind: null, sure: false, others };
  const best = (g: Group, floor: number) => { const [a] = rank(g); return a.score >= floor ? a.id : undefined; };
  const name = (rows: { id: string; name: string }[], id?: string) => rows.find((r) => r.id === id)?.name;
  // Washes, soles and dials look like tie-dye to the model, so patterns are only read on tops.
  const top = WORN_ABOVE.has(kind.id), pattern = top ? name(PATTERNS, best("PATTERNS", 0.7)) : undefined, sleeve = top ? name(SLEEVES, best("SLEEVES", 0.75)) : undefined, neckline = top ? name(NECKLINES, best("NECKLINES", 0.75)) : undefined;
  const fabric = MATERIALS.find((m) => m.id === best("MATERIALS", 0.85))?.fabric;
  return { kind, sure: first.score >= 0.7 && first.score > second.score * 3, others, ...(fabric ? { fabric } : {}), ...(pattern ? { pattern } : {}), ...(neckline ? { neckline } : {}), ...(sleeve ? { sleeve } : {}), ...KNOWN[kind.id] };
}
/** A polo shirt is a T-shirt with a collar: when the two are close, the collar decides. */
function collarFirst(kinds: Guess[], necks: Guess[]): Guess[] {
  const polo = kinds.find((k) => k.id === "polo");
  return kinds[0].id === "tee" && polo && polo.score > 0.2 && necks[0].id === "collar" && necks[0].score > 0.9 ? [polo, ...kinds.filter((k) => k !== polo)] : kinds;
}
const LIGHT_JACKETS = new Set(["bomber", "windbreaker", "denim-jacket", "blazer"]);
/** A wide, short shirt has the outline of a light jacket. Where the whole photo leaves it open, the details decide: a shirt collar, and a cutout that looks like a shirt more than anything else. */
function shirtFirst(kinds: Guess[], details: Guess[], necks: Guess[]): Guess[] {
  const shirt = kinds.find((k) => k.id === "shirt"), [first] = kinds;
  return shirt && LIGHT_JACKETS.has(first.id) && first.score < 0.7 && details[0].id === "shirt" && necks[0].id === "collar" && necks[0].score > 0.9 ? [shirt, ...kinds.filter((k) => k !== shirt)] : kinds;
}
