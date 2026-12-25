import { z } from "zod";
import type { GarmentDef, Outfit } from "@/contracts";
import { FORMATS, STYLES } from "./styles";
import type { PosterConfig, PosterFormatId, PosterStyleId } from "./types";

export function createPosterConfig(outfit: Outfit, garments: GarmentDef[], style: PosterStyleId = "beige", format: PosterFormatId = "story"): PosterConfig {
  const defs = new Map(garments.map((g) => [g.id, g]));
  return {
    version: 1, style, format,
    number: `Look ${String(outfit.number).padStart(3, "0")}`, title: outfit.name, note: outfit.note ?? "",
    type: { family: null, scale: 1 }, background: { color: null, transparent: false },
    show: { labels: true, colors: true, materials: true, brands: true, prices: false, lines: true, title: true, wordmark: true },
    items: outfit.items.flatMap((item) => {
      const def = defs.get(item.garmentId);
      if (!def) return [];
      const color = item.hex ? "" : def.colors.find((c) => c.id === item.colorId)?.name ?? "";
      const [lo, hi] = def.estimatePHP;
      return [{ id: def.id, name: def.name, color, material: item.fabric, slot: def.slot, price: { php: Math.round((lo + hi) / 2), estimate: true }, visible: true, dx: 0, dy: 0, scale: 1 }];
    }),
  };
}

const keys = <T extends string>(o: Record<T, unknown>) => z.enum(Object.keys(o) as [T, ...T[]]);
const near = z.number().min(-2000).max(2000);
const schema: z.ZodType<PosterConfig> = z.object({
  version: z.literal(1), style: keys(STYLES), format: keys(FORMATS),
  number: z.string().max(60), title: z.string().max(80), note: z.string().max(140),
  type: z.object({ family: z.enum(["sans", "display", "mono"]).nullable(), scale: z.number().min(0.7).max(1.5) }),
  background: z.object({ color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(), transparent: z.boolean() }),
  show: z.object({ labels: z.boolean(), colors: z.boolean(), materials: z.boolean(), brands: z.boolean(), prices: z.boolean(), lines: z.boolean(), title: z.boolean(), wordmark: z.boolean() }),
  items: z.array(z.object({
    id: z.string().max(80), name: z.string().max(80), color: z.string().max(60), material: z.string().max(40).optional(), brand: z.string().max(60).optional(),
    price: z.object({ php: z.number().min(0).max(1e8), estimate: z.boolean() }).optional(),
    slot: z.enum(["outerwear", "top", "bottom", "shoes", "accessory"]), visible: z.boolean(), dx: near, dy: near, scale: z.number().min(0.4).max(2.5),
  })).max(12),
});
/** For configs read back from storage or a shared look. Null when it is not one of ours. */
export const parsePosterConfig = (value: unknown): PosterConfig | null => schema.safeParse(value).data ?? null;
