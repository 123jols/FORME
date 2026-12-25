/** What each named style means in terms the catalogue knows. */
import type { FitId } from "@/contracts";
import type { Family } from "../vocab";

export type StyleId = "japanese" | "streetwear" | "minimal" | "luxury" | "tailored" | "vintage" | "utility" | "sporty" | "monochrome" | "summer" | "grunge" | "preppy";
export interface Style {
  id: StyleId; name: string; re: RegExp; families: Family[]; fits: FitId[]; tags: string[];
  /** 0..4 */ formality?: [number, number]; /** neutral: only quiet colours. dark: black and charcoal. mono: one colour family */ palette?: "neutral" | "dark" | "mono";
}
export const STYLES: Style[] = [
  { id: "japanese", name: "Japanese streetwear", re: /\bjapan(ese)?\b|\btokyo\b|\bharajuku\b|\bcity ?boy\b/, families: ["overshirt", "denim jacket", "tee", "shirt", "sweatshirt", "trousers", "jeans", "sneakers", "loafers"], fits: ["relaxed", "oversized"], tags: ["japanese", "streetwear", "boxy", "wide leg", "oversized"], palette: "neutral" },
  { id: "streetwear", name: "Streetwear", re: /\bstreet ?wear\b|\bstreet style\b|\bhype\w*\b|\bhip ?hop\b|\bskater?\b/, families: ["hoodie", "sweatshirt", "tee", "cargo", "jeans", "bomber", "puffer", "joggers", "sneakers", "hat"], fits: ["oversized", "relaxed"], tags: ["streetwear", "oversized", "boxy"] },
  { id: "luxury", name: "Quiet luxury", re: /\bquiet luxury\b|\bold money\b|\b(look|looks|looking|feel) (more )?(expensive|rich|luxurious|premium)\b|\bexpensive[- ]looking\b|\bluxur(y|ious)\b/, families: ["polo", "sweater", "shirt", "blazer", "coat", "trousers", "loafers", "dress shoes", "watch", "belt"], fits: ["regular", "relaxed"], tags: ["quiet luxury", "tailoring", "neutral", "knit", "pleated"], formality: [2, 4], palette: "neutral" },
  { id: "tailored", name: "Tailored", re: /\btailor(ed|ing)\b|\bsuits?\b|\bbusiness\b|\bformal\b|\bdressy\b|\bdress(ed)? up\b/, families: ["blazer", "shirt", "trousers", "loafers", "dress shoes", "coat"], fits: ["regular", "fitted"], tags: ["tailoring", "formal"], formality: [2, 4], palette: "neutral" },
  { id: "minimal", name: "Clean and minimal", re: /\bminimal(ist|ism)?\b|\bclean\b|\bsimple\b|\bplain\b|\bbasic\b/, families: ["tee", "shirt", "polo", "trousers", "jeans", "sneakers", "loafers"], fits: ["regular", "relaxed"], tags: ["minimal", "neutral", "basic", "crewneck"], palette: "neutral" },
  { id: "vintage", name: "Vintage", re: /\bvintage\b|\bretro\b|\b(19)?[789]0'?s\b|\bthrift(ed)?\b/, families: ["leather jacket", "denim jacket", "bomber", "sweatshirt", "jeans", "sneakers", "boots"], fits: ["relaxed", "regular"], tags: ["vintage", "retro", "washed"] },
  { id: "utility", name: "Utility", re: /\butility\b|\bworkwear\b|\btech ?wear\b|\bgorp ?core\b|\boutdoors?\b|\bmilitary\b/, families: ["cargo", "overshirt", "puffer", "jacket", "boots", "sneakers", "tee"], fits: ["relaxed", "regular"], tags: ["utility", "technical"] },
  { id: "sporty", name: "Sporty", re: /\bsport(y|s)?\b|\bathleisure\b|\bgym\b|\bathletic\b/, families: ["hoodie", "tee", "joggers", "shorts", "sneakers", "tank"], fits: ["regular", "relaxed"], tags: ["sport", "technical"], formality: [0, 1] },
  { id: "monochrome", name: "One colour", re: /\bmonochrom(e|atic)\b|\btonal\b|\bone colou?r\b/, families: [], fits: [], tags: ["monochrome"], palette: "mono" },
  { id: "summer", name: "Light and summery", re: /\bsummer(y)?\b|\btropical\b|\bresort\b|\blinen look\b/, families: ["shirt", "tee", "shorts", "tank", "sandals", "sneakers", "trousers"], fits: ["relaxed", "regular"], tags: ["linen", "summer", "tropical"] },
  { id: "grunge", name: "Dark", re: /\bgrunge\b|\bgoth(ic)?\b|\bpunk\b|\brocker\b|\ball black\b|\bedgy\b/, families: ["leather jacket", "tee", "jeans", "boots"], fits: ["regular", "relaxed"], tags: ["leather", "black"], palette: "dark" },
  { id: "preppy", name: "Preppy", re: /\bprepp?y\b|\bivy\b|\bcollegiate\b/, families: ["shirt", "polo", "sweater", "blazer", "trousers", "loafers"], fits: ["regular"], tags: ["neutral", "knit"], formality: [1, 3] },
];
