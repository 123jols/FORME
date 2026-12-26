/** How well one piece goes with the styles a person chose, 0..1. A mild preference, never a filter. Pure. */
import type { FitId, StylePreferences } from "@/contracts";
import { familiesOf } from "@/ai/vocab";
import { STYLE_TAGS } from "@/data/styles";
import { isNeutral } from "./color";

export interface StyledThing { /** Name, kind, category, details and tags, in any order. */ text: string; fit?: FitId; hex?: string; formality?: number }
export const hasStyles = (p: StylePreferences | undefined): boolean => !!p?.styles?.length || !!p?.customStyles?.some((w) => w.trim());
/** The best of the chosen styles counts, so choosing several never makes one weaker. */
export function styleFit(x: StyledThing, p: StylePreferences | undefined): number {
  if (!p || !hasStyles(p)) return 0;
  const text = ` ${x.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `, has = (w: string) => { const word = w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return !!word && text.includes(` ${word} `); };
  const families = familiesOf(x.text), quiet = x.hex !== undefined && isNeutral(x.hex);
  const tags = (p.styles ?? []).flatMap((id) => STYLE_TAGS.find((t) => t.id === id) ?? []).map((t) =>
    (families.some((f) => t.families.includes(f)) ? 0.4 : 0) + (t.words.some(has) ? 0.25 : 0) + (x.fit && t.fits.includes(x.fit) ? 0.15 : 0) +
    (x.formality !== undefined && x.formality >= t.formality[0] && x.formality <= t.formality[1] ? 0.1 : 0) + (!t.neutral || quiet ? 0.1 : 0));
  return Math.min(1, Math.max(0, ...tags, ...(p.customStyles ?? []).map((w) => (has(w) ? 0.8 : 0))));
}
