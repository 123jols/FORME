/** The styles a person can choose, several at once (docs/BODY_PLAN.md and docs/ONBOARDING_PLAN.md, merged). Chosen by hand only: nothing here is ever guessed from the body or the mannequin. */
import type { FitId, StyleTagId } from "@/contracts";
import type { Family } from "@/ai/vocab";

export interface StyleTag {
  id: StyleTagId; name: string; /** Offered in signup step 5, in this order. The others are found in the profile. */ signup: boolean;
  /** What it means in clothes. `words` are looked for in the name, kind, details and tags of a piece. */
  families: Family[]; fits: FitId[]; words: string[]; /** 0..4 */ formality: [number, number]; /** Quiet colours belong to it. */ neutral?: true;
}
const s = (id: StyleTagId, name: string, signup: boolean, families: Family[], fits: FitId[], words: string[], formality: [number, number], neutral?: true): StyleTag => ({ id, name, signup, families, fits, words, formality, ...(neutral ? { neutral } : {}) });
export const STYLE_TAGS: StyleTag[] = [
  s("streetwear", "Streetwear", true, ["hoodie", "sweatshirt", "tee", "cargo", "jeans", "bomber", "puffer", "joggers", "sneakers", "hat"], ["oversized", "extra", "relaxed"], ["streetwear", "graphic", "boxy"], [0, 1]),
  s("japanese-minimalism", "Japanese Minimalism", true, ["overshirt", "shirt", "tee", "trousers", "coat", "loafers"], ["relaxed", "oversized"], ["japanese", "minimal", "boxy", "linen"], [1, 3], true),
  s("korean-casual", "Korean Casual", true, ["cardigan", "sweater", "shirt", "tee", "blazer", "trousers", "jeans", "skirt", "sneakers", "loafers"], ["relaxed", "regular"], ["korean", "knit", "pleated", "cropped", "wide"], [0, 2], true),
  s("quiet-luxury", "Quiet Luxury", true, ["sweater", "shirt", "polo", "blazer", "coat", "trousers", "loafers", "bag"], ["regular", "relaxed"], ["quiet luxury", "wool", "cashmere", "silk", "tailoring", "neutral"], [2, 4], true),
  s("old-money", "Old Money", true, ["polo", "sweater", "cardigan", "blazer", "shirt", "trousers", "loafers", "watch", "belt"], ["regular"], ["preppy", "cable", "knit", "tailoring", "pleated"], [2, 4], true),
  s("clean-girl", "Clean Girl", true, ["tank", "tee", "shirt", "blazer", "trousers", "jeans", "sneakers", "necklace"], ["fitted", "regular"], ["basic", "ribbed", "white", "neutral"], [0, 2], true),
  s("y2k", "Y2K", true, ["tank", "tee", "jeans", "cargo", "skirt", "hoodie", "bag", "glasses"], ["fitted", "relaxed"], ["y2k", "baby", "low-rise", "low rise", "cropped", "flared", "metallic"], [0, 1]),
  s("vintage", "Vintage", true, ["leather jacket", "denim jacket", "bomber", "sweatshirt", "jeans", "boots"], ["relaxed", "regular"], ["vintage", "retro", "washed", "faded"], [0, 2]),
  s("soft-feminine", "Soft Feminine", true, ["cardigan", "dress", "skirt", "shirt", "sweater"], ["regular", "relaxed"], ["blouse", "ballet", "floral", "satin", "midi", "soft"], [1, 3]),
  s("sporty", "Sporty", true, ["hoodie", "tee", "joggers", "shorts", "sneakers", "tank", "hat"], ["regular", "relaxed"], ["sport", "jersey", "track", "running", "technical"], [0, 1]),
  s("formal", "Formal", true, ["blazer", "coat", "shirt", "trousers", "dress shoes", "loafers", "tie", "dress"], ["regular", "fitted"], ["formal", "suit", "tailoring"], [3, 4]),
  s("smart-casual", "Smart Casual", true, ["blazer", "shirt", "polo", "sweater", "trousers", "loafers", "belt"], ["regular"], ["tailoring", "chino", "pleated"], [1, 3]),
  s("university", "University", true, ["hoodie", "sweatshirt", "tee", "jeans", "sneakers", "bag", "overshirt"], ["relaxed", "regular"], ["university", "college", "campus", "backpack"], [0, 1]),
  s("tropical", "Tropical", true, ["shirt", "tee", "tank", "shorts", "dress", "sandals"], ["relaxed", "regular"], ["linen", "summer", "tropical", "resort"], [0, 2]),
  s("minimalist", "Minimalist", true, ["tee", "shirt", "sweater", "trousers", "jeans", "coat", "sneakers", "loafers"], ["regular", "relaxed"], ["minimal", "basic", "plain", "neutral"], [0, 3], true),
  s("oversized", "Oversized", true, ["hoodie", "sweatshirt", "tee", "shirt", "jeans", "coat"], ["oversized", "extra"], ["oversized", "baggy", "wide", "boxy"], [0, 2]),
  s("japanese-streetwear", "Japanese Streetwear", false, ["overshirt", "denim jacket", "sweatshirt", "tee", "cargo", "jeans", "sneakers"], ["oversized", "relaxed"], ["japanese", "streetwear", "boxy", "wide"], [0, 1]),
  s("coquette", "Coquette", false, ["dress", "skirt", "cardigan", "shirt"], ["fitted", "regular"], ["bow", "lace", "ribbon", "ballet", "mary jane", "blouse"], [1, 3]),
  s("elegant", "Elegant", false, ["dress", "blazer", "coat", "skirt", "trousers", "dress shoes", "necklace"], ["regular", "fitted"], ["satin", "silk", "slip", "heels", "tailoring"], [2, 4]),
  s("business-casual", "Business Casual", false, ["blazer", "shirt", "polo", "trousers", "skirt", "loafers", "dress shoes", "belt"], ["regular", "fitted"], ["office", "blouse", "tailoring"], [2, 4]),
];
export const SIGNUP_STYLES = STYLE_TAGS.filter((t) => t.signup);
export const isStyleTag = (v: unknown): v is StyleTagId => STYLE_TAGS.some((t) => t.id === v);
