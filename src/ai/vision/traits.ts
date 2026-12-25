/** What the photo tagger may answer, and the words it compares a photo with. The text side is computed once by tests/vision/build-labels.mjs. */
import type { FabricId } from "@/contracts";

export interface Kind { id: string; /** in the app's vocabulary, see src/ai/vocab.ts */ type: string; category: string; say: string[] }
const k = (id: string, type: string, category: string, ...say: string[]): Kind => ({ id, type, category, say: say.length ? say : [type] });
/** Kinds of clothing. `none` catches pictures without clothes. */
export const KINDS: Kind[] = [
  k("tee", "T-shirt", "T-shirts", "t-shirt", "short sleeve tee"), k("longsleeve", "long-sleeved T-shirt", "Long sleeves", "long sleeve t-shirt"), k("polo", "polo shirt", "Polo shirts", "polo shirt with a collar"),
  k("shirt", "shirt", "Shirts", "button-up shirt", "dress shirt"), k("tank", "tank top", "Tank tops", "sleeveless tank top"), k("hoodie", "hoodie", "Hoodies", "hoodie", "hooded sweatshirt with a kangaroo pocket"),
  k("sweatshirt", "sweatshirt", "Sweatshirts", "crewneck sweatshirt"), k("sweater", "sweater", "Knitwear", "knitted sweater", "wool jumper"), k("cardigan", "cardigan", "Knitwear", "knitted cardigan"),
  k("denim-jacket", "denim jacket", "Jackets", "denim jacket"), k("leather-jacket", "leather jacket", "Jackets", "leather jacket"), k("bomber", "bomber jacket", "Jackets", "bomber jacket", "varsity jacket"),
  k("puffer", "puffer jacket", "Jackets", "puffer jacket"), k("windbreaker", "windbreaker", "Jackets", "windbreaker jacket"), k("blazer", "blazer", "Jackets", "blazer", "suit jacket"), k("coat", "coat", "Coats", "long coat"),
  k("dress", "dress", "Dresses", "dress"), k("skirt", "skirt", "Skirts", "skirt"),
  k("jeans", "jeans", "Jeans", "denim jeans"), k("trousers", "trousers", "Trousers", "trousers", "chino pants"), k("cargo", "cargo trousers", "Trousers", "cargo pants with side pockets"), k("joggers", "joggers", "Trousers", "sweatpants"), k("shorts", "shorts", "Shorts", "shorts"),
  k("sneakers", "sneakers", "Sneakers", "sneakers", "running shoe"), k("loafers", "loafers", "Shoes", "loafers", "slip-on leather shoes"), k("dress-shoes", "dress shoes", "Shoes", "lace-up leather dress shoes"), k("boots", "boots", "Shoes", "ankle boots"), k("sandals", "sandals", "Slippers", "sandals", "slippers", "flip-flops"),
  k("watch", "watch", "Watches", "wristwatch"), k("glasses", "glasses", "Glasses", "eyeglasses", "sunglasses"), k("bag", "bag", "Bags", "handbag", "tote bag", "backpack", "messenger bag"),
  k("hat", "hat", "Hats", "baseball cap", "beanie", "hat"), k("belt", "belt", "Belts", "leather belt"), k("tie", "tie", "Accessories", "necktie"), k("scarf", "scarf", "Accessories", "scarf"),
  k("necklace", "necklace", "Jewelry", "necklace"), k("ring", "ring", "Jewelry", "ring", "bracelet"),
  k("none", "", "", "an empty room", "a landscape", "a plate of food", "a screenshot of text", "a face"),
];
export interface Trait { id: string; name: string; say: string[]; fabric?: FabricId }
const t = (id: string, name: string, say: string[], fabric?: FabricId): Trait => ({ id, name, say, ...(fabric ? { fabric } : {}) });
export const SLEEVES: Trait[] = [t("none", "Sleeveless", ["a sleeveless top"]), t("short", "Short", ["a top with short sleeves"]), t("long", "Long", ["a top with long sleeves"])];
export const NECKLINES: Trait[] = [
  t("crew", "Crew neck", ["a round crew neck top"]), t("v", "V-neck", ["a v-neck top"]), t("collar", "Collar", ["a top with a shirt collar", "a polo collar"]), t("hood", "Hood", ["a top with a hood"]), t("turtle", "Turtleneck", ["a turtleneck top"]),
];
export const PATTERNS: Trait[] = [
  t("plain", "Plain", ["plain solid colour clothing without print"]), t("print", "Print", ["clothing with a graphic print", "clothing with printed text", "clothing with a logo on the chest"]), t("stripes", "Stripes", ["striped clothing"]),
  t("check", "Check", ["checked plaid clothing"]), t("floral", "Floral", ["floral pattern clothing"]), t("camo", "Camouflage", ["camouflage clothing"]), t("tie-dye", "Tie-dye", ["tie-dye clothing"]), t("dots", "Dots", ["polka dot clothing"]), t("allover", "All-over pattern", ["clothing with a repeating all-over pattern"]),
];
export const MATERIALS: Trait[] = [
  t("denim", "Denim", ["denim fabric"], "denim"), t("leather", "Leather", ["leather material"], "leather"), t("suede", "Suede", ["suede material"], "suede"), t("jersey", "Jersey", ["cotton jersey fabric"], "jersey"),
  t("knit", "Knit", ["knitted wool fabric"], "knit"), t("fleece", "Fleece", ["cotton fleece fabric"], "fleece"), t("nylon", "Nylon", ["shiny nylon fabric"], "nylon"), t("linen", "Linen", ["linen fabric"], "linen"), t("wool", "Wool", ["woven wool suiting fabric"], "wool"), t("canvas", "Canvas", ["canvas fabric"], "canvas"), t("metal", "Metal", ["metal"], "metal"),
];
