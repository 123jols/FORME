/** Runtime validation for everything read back from storage, a file or the network. Types live in contracts. */
import { z } from "zod";
import type {
  BlobRef, BodyProfile, BodyShape, CalendarEntry, CameraSettings, ClosetItem, Collection, FitPicture, GarmentDef, GarmentMeasures, GarmentPhoto, GarmentPrint, ImportJob, ItemStatus, LaundryState, LibraryData,
  LightingSettings, LookSource, OnboardingProgress, Outfit, OutfitItem, OutfitVersion, PricePoint, ProductInfo, SavedLook, SizeChart, StoragePlace, StorageUnit, StylePreferences, TasteEvent, WardrobeLayout, WearEvent, WishlistItem,
} from "@/contracts";
import { DEFAULT_PROFILE, MODEL_RANGES, RANGES, STORED_MEASURES } from "@/data/body";
import { isStyleTag } from "@/data/styles";

const id = z.string().min(1).max(120);
const text = z.string().max(4000);
const short = z.string().max(300);
const iso = z.string().min(4).max(40);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const unit = z.number().min(0).max(1);
const peso = z.number().min(0).max(100_000_000);
const httpUrl = z.url({ protocol: /^https?$/ }).max(2000);

export const slotSchema = z.enum(["outerwear", "top", "bottom", "shoes", "accessory"]);
export const zoneSchema = z.enum(["wrist", "face", "ears", "waist", "neck", "head", "hand", "body"]);
export const fitSchema = z.enum(["fitted", "regular", "relaxed", "oversized", "extra"]);
export const fabricSchema = z.enum([
  "leather", "suede", "denim", "cotton", "jersey", "fleece", "knit", "linen", "wool", "twill", "nylon", "pinstripe", "canvas", "rubber", "metal", "acetate", "mesh",
]);
export const poseSchema = z.enum(["relaxed", "pocket", "pockets", "walk", "turn", "crossed", "rear", "lean", "seated"]);
export const appearanceSchema = z.enum(["porcelain", "carbon", "gallery"]);
export const finishSchema = z.enum(["porcelain", "ivory", "graphite", "silver", "charcoal", "black"]);
export const sceneSchema = z.enum(["cyclorama", "concrete", "apartment", "loft", "daylight", "brutalist", "runway", "catalog", "street", "rooftop", "graphite"]);
export const occasionSchema = z.enum(["daily", "university", "work", "dinner", "formal", "travel", "beach", "night"]);
const silhouetteSchema = z.enum([
  "slim", "regular", "athletic", "broad", "curvy", "plus", "custom", "petite", "hourglass", "pear", "apple", "rectangle", "inverted", "muscular", "stocky", "straight", "relaxed", "soft",
]);

const widest = (k: keyof BodyShape) => [RANGES[k], ...Object.values(MODEL_RANGES).flatMap((r) => r[k] ?? [])];
const m = (k: keyof BodyShape) => z.number().min(Math.min(...widest(k).map((r) => r.min))).max(Math.max(...widest(k).map((r) => r.max)));
const extra = (k: keyof BodyShape) => m(k).optional().catch(undefined);
export const measurementsSchema: z.ZodType<BodyShape> = z.object({
  height: m("height"), weight: m("weight"), shoulder: m("shoulder"), chest: m("chest"), waist: m("waist"), hip: m("hip"),
  arm: m("arm"), leg: m("leg"), inseam: m("inseam"), torso: m("torso"), thigh: m("thigh"), calf: m("calf"), neck: m("neck"),
  shoe: m("shoe"), proportion: m("proportion"),
  underbust: extra("underbust"), upperChest: extra("upperChest"), upperArm: extra("upperArm"), forearm: extra("forearm"), wrist: extra("wrist"), waistHeight: extra("waistHeight"),
  abdomen: extra("abdomen"), highHip: extra("highHip"), knee: extra("knee"), ankle: extra("ankle"), footLength: extra("footLength"),
  shoulderSlope: extra("shoulderSlope"), volumeBalance: extra("volumeBalance"), muscularity: extra("muscularity"), posture: extra("posture"),
});
const measurementKey = z.enum(STORED_MEASURES);
export const bodyProfileSchema: z.ZodType<BodyProfile> = z.object({
  id, name: short, silhouette: silhouetteSchema, measurements: measurementsSchema, overrides: z.array(measurementKey).max(STORED_MEASURES.length),
  finish: finishSchema, updatedAt: iso,
  model: z.enum(["female", "male", "neutral"]).optional().catch(undefined), preferredFit: fitSchema.optional().catch(undefined), pose: poseSchema.optional().catch(undefined),
  camera: z.lazy(() => cameraSchema).optional().catch(undefined), view: z.enum(["front", "threequarter", "side", "back"]).optional().catch(undefined), lookIds: z.array(id).max(1000).optional().catch(undefined),
});

export const blobRefSchema: z.ZodType<BlobRef> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("idb"), key: id }), z.object({ kind: z.literal("remote"), path: z.string().min(1).max(500) }),
]);

export const garmentSchema: z.ZodType<GarmentDef> = z.object({
  id, name: short, label: short, slot: slotSchema, zone: zoneSchema.optional(), type: short, glb: z.string().nullable(), thumb: z.string().nullable(),
  fabric: fabricSchema, fabrics: z.array(fabricSchema), colors: z.array(z.object({ id, name: short, hex })).min(1), defaultColor: id,
  defaultFit: fitSchema, fits: z.array(fitSchema).min(1), controls: z.array(z.string()), layer: z.number(), lift: z.number().optional(),
  tags: z.array(z.string()), warmth: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]), breathable: z.boolean(),
  formality: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]), estimatePHP: z.tuple([peso, peso]),
  gsm: z.number().positive().max(2000).optional(),
  measured: z.record(z.string(), z.object({ measure: z.enum(["chest", "shoulder", "length", "sleeve", "waist", "hip", "thigh", "inseam", "rise", "legOpening"]), cm: z.tuple([z.number(), z.number()]) })).optional(),
  sway: z.object({ stiffness: z.number().positive().optional(), damping: z.number().min(0).optional(), lag: unit.optional() }).optional(),
});

export const outfitItemSchema: z.ZodType<OutfitItem> = z.object({
  garmentId: id, colorId: id, hex: hex.optional(), fabric: fabricSchema, fit: fitSchema, controls: z.record(z.string(), unit),
  size: short.optional(), locked: z.boolean().optional(), closetItemId: id.optional(), layer: z.number().min(0).max(50).optional(),
});
const outfitShape = {
  id, number: z.number().int().min(0), name: short, note: text.optional(), items: z.array(outfitItemSchema).max(20), pose: poseSchema,
  appearance: appearanceSchema, tags: z.array(short).max(40), occasions: z.array(occasionSchema), createdAt: iso, updatedAt: iso,
  view: z.enum(["front", "threequarter", "side", "back"]).optional().catch(undefined),
};
export const outfitSchema: z.ZodType<Outfit> = z.object(outfitShape);
export const lightingSchema: z.ZodType<LightingSettings> = z.object({
  azimuth: z.number().min(-180).max(180), elevation: z.number().min(0).max(90), intensity: z.number().min(0).max(3), softness: unit,
});
export const cameraSchema: z.ZodType<CameraSettings> = z.object({
  focal: z.number().min(18).max(200), framing: z.enum(["full", "waist", "close", "low"]), orthographic: z.boolean(),
});
export const sourceSchema: z.ZodType<LookSource> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("starter"), id }), z.object({ kind: z.literal("remix"), id }), z.object({ kind: z.literal("stylist"), prompt: text }),
  z.object({ kind: z.literal("import"), url: httpUrl.optional(), creator: short.optional() }), z.object({ kind: z.literal("shared"), id }),
]);
export const savedLookSchema: z.ZodType<SavedLook> = z.object({
  ...outfitShape, scene: sceneSchema.nullable(), lighting: lightingSchema, camera: cameraSchema.optional(), bodyProfileId: id.optional(),
  thumb: blobRefSchema.optional(), favorite: z.boolean(), source: sourceSchema.optional(),
});
export const versionSchema: z.ZodType<OutfitVersion> = z.object({ id, outfitId: id, label: short, outfit: outfitSchema, createdAt: iso });
export const collectionSchema: z.ZodType<Collection> = z.object({
  id, name: short, note: text.optional(), lookIds: z.array(id).max(1000), coverLookId: id.optional(), cover: blobRefSchema.optional(), createdAt: iso, updatedAt: iso,
});
export const laundrySchema: z.ZodType<LaundryState> = z.enum(["clean", "worn", "laundry", "washing", "drying", "ready"]);
export const printSchema: z.ZodType<GarmentPrint> = z.object({
  image: blobRefSchema, side: z.enum(["front", "back"]), x: z.number().min(-1).max(2), y: z.number().min(-1).max(2), scale: z.number().min(0.01).max(4), rotate: z.number().min(-360).max(360), repeat: z.boolean(),
});
export const placeSchema: z.ZodType<StoragePlace> = z.object({ unitId: id, index: z.number().min(-1e9).max(1e9) });
export const unitSchema: z.ZodType<StorageUnit> = z.object({
  id, kind: z.enum(["rail", "drawer", "shelf", "cabinet", "tray", "bag", "basket", "favorites"]), name: short, order: z.number().min(-1e6).max(1e6), capacity: z.number().int().min(1).max(500),
  sort: z.enum(["manual", "color", "category", "added", "most-worn", "least-worn", "favorite", "brand", "occasion"]).optional(),
});
export const layoutSchema: z.ZodType<WardrobeLayout> = z.object({
  finish: z.enum(["white", "oak", "walnut", "aluminium", "graphite"]), units: z.array(unitSchema).min(1).max(60), updatedAt: iso,
  remindAfterDays: z.number().int().min(1).max(60).nullable(), preferred: z.record(z.string().max(60), id).optional().catch(undefined),
});
/** Extras that only decorate an item: a damaged one is dropped, never the item itself. */
const loose = <T>(schema: z.ZodType<T>) => schema.optional().catch(undefined);
const photos = z.object({ front: loose(blobRefSchema), back: loose(blobRefSchema), left: loose(blobRefSchema), right: loose(blobRefSchema), detail: loose(blobRefSchema), label: loose(blobRefSchema) });
export const statusSchema: z.ZodType<ItemStatus> = z.enum(["owned", "want", "considering", "ordered", "delivered", "returned", "unavailable", "archived"]);
const fieldSource = z.enum(["shop", "link", "screenshot", "estimate", "you"]);
const money = z.number().min(0).max(100_000_000);
export const pricePointSchema: z.ZodType<PricePoint> = z.object({ amount: money, at: iso, source: fieldSource });
const cm = z.number().min(0).max(400);
export const sizeChartSchema: z.ZodType<SizeChart> = z.object({
  unit: z.enum(["cm", "in"]), measure: z.enum(["flat", "around"]).nullable(), source: fieldSource,
  rows: z.array(z.object({ size: z.string().min(1).max(40), values: z.object({
    chest: cm.optional(), shoulder: cm.optional(), length: cm.optional(), sleeve: cm.optional(), waist: cm.optional(), hip: cm.optional(), thigh: cm.optional(), inseam: cm.optional(), rise: cm.optional(), legOpening: cm.optional(),
  }) })).max(40),
});
const sizeMeasure = z.enum(["chest", "shoulder", "length", "sleeve", "waist", "hip", "thigh", "inseam", "rise", "legOpening"]);
const measuresSchema: z.ZodType<GarmentMeasures> = z.object({ unit: z.enum(["cm", "in"]), measure: z.enum(["flat", "around"]).nullable(), values: z.partialRecord(sizeMeasure, cm), sources: z.partialRecord(sizeMeasure, fieldSource).catch({}) });
const marks = z.record(z.string().max(40), z.tuple([unit, unit]));
const garmentPhotoSchema: z.ZodType<GarmentPhoto> = z.object({
  garmentId: id, atlas: blobRefSchema, base: hex, seen: z.object({ front: z.boolean(), back: z.boolean(), sleeves: z.boolean() }), marks: z.object({ front: loose(marks), back: loose(marks) }).catch({}),
});
export const fitPictureSchema: z.ZodType<FitPicture> = z.object({
  id, key: z.string().min(1).max(64), view: z.enum(["front", "threequarter", "side", "back"]), maker: z.enum(["studio", "ai"]), service: loose(short), image: blobRefSchema, width: z.number().int().positive(), height: z.number().int().positive(), createdAt: iso,
});
/** Only web addresses, so that "Open original shop" can never run a script. */
export const productSchema: z.ZodType<ProductInfo> = z.object({
  url: loose(httpUrl), shopId: loose(short), shopName: loose(short), productId: loose(short), title: loose(z.string().max(500)), seller: loose(short), currency: z.string().regex(/^[A-Z]{3}$/).catch("PHP"),
  prices: z.array(pricePointSchema).max(500).catch([]), shipping: loose(pricePointSchema),
  variants: z.array(z.object({ id, name: short, hex: loose(hex), image: loose(blobRefSchema), print: loose(printSchema), price: loose(money), available: loose(z.boolean()) })).max(80).catch([]),
  variantId: loose(id), sizes: z.array(z.string().min(1).max(40)).max(60).catch([]), sizeChart: loose(sizeChartSchema), images: z.array(blobRefSchema).max(20).catch([]),
  sources: z.partialRecord(z.enum(["name", "brand", "seller", "price", "shipping", "sizes", "sizeChart", "variants", "productId", "image", "category", "type", "colors", "fabric", "fit", "size", "pattern", "neckline", "sleeve", "length", "details"]), fieldSource).catch({}),
  checkedAt: loose(iso), remindOn: loose(day), importedAt: iso, history: z.array(z.object({ status: statusSchema, at: iso })).max(200).catch([]),
});
const closetItemShape = z.object({
  id, name: short, slot: slotSchema, type: short, colors: z.array(hex).max(8), fabric: fabricSchema.optional(), fit: fitSchema.optional(),
  season: z.array(z.enum(["hot", "mild", "cool"])), occasions: z.array(occasionSchema), brand: short.optional(), size: short.optional(),
  garmentId: id.optional(), image: blobRefSchema.optional(), pricePHP: peso.optional(), purchasedAt: iso.optional(), worn: z.array(iso).max(5000),
  laundry: laundrySchema, favorite: z.boolean(), notes: text.optional(), createdAt: iso, updatedAt: iso.optional(),
  category: loose(short), place: loose(placeSchema), home: loose(placeSchema), original: loose(blobRefSchema), photos: loose(photos), print: loose(printSchema),
  pattern: loose(short), neckline: loose(short), sleeve: loose(short), length: loose(short), details: loose(z.array(short).max(40)),
  imageHash: loose(z.string().regex(/^[0-9a-f]{16}$/)), laundryAt: loose(iso),
  // A status this version does not know must not turn a wish into something owned.
  status: statusSchema.optional().catch("archived"), product: loose(productSchema), inBag: loose(z.boolean()), sample: loose(z.string().min(1).max(60)),
  rackCategory: loose(z.enum(["shirts", "pants", "hoodies", "jackets", "shorts", "dresses", "shoes", "accessories", "blouses", "jeans", "skirts", "bags"])),
  photoCloth: loose(garmentPhotoSchema), photoMarks: loose(z.object({ front: loose(marks), back: loose(marks) })), measures: loose(measuresSchema),
});
export const closetItemSchema: z.ZodType<ClosetItem> = closetItemShape;
export const importJobSchema: z.ZodType<ImportJob> = z.object({
  id, state: z.enum(["queued", "reading", "identifying", "cutout", "matching", "preview", "ready", "failed", "cancelled"]), files: z.array(blobRefSchema).max(20), url: loose(httpUrl),
  draft: loose(z.object({
    item: closetItemShape.omit({ id: true, createdAt: true, updatedAt: true, product: true }).partial(), product: productSchema, chosen: loose(id), notes: z.array(z.string().max(400)).max(20),
    found: z.array(z.object({ id, file: z.number().int().min(0).max(20), box: z.tuple([unit, unit, unit, unit]), type: short, slot: slotSchema, confidence: unit })).max(40),
  })),
  error: loose(z.string().max(400)), link: loose(z.enum(["read", "not-connected", "none", "refused", "robots", "unreachable", "gone", "offline"])), createdAt: iso, updatedAt: iso,
});
export const wishlistSchema: z.ZodType<WishlistItem> = z.object({
  id, name: short, slot: slotSchema, type: short, color: short.optional(), garmentId: id.optional(), url: httpUrl.optional(), pricePHP: peso.optional(),
  note: text.optional(), bought: z.boolean(), createdAt: iso, updatedAt: iso.optional(),
});
export const calendarSchema: z.ZodType<CalendarEntry> = z.object({
  id, date: day, lookId: id, occasion: occasionSchema.optional(), note: text.optional(), worn: z.boolean(), updatedAt: iso,
});
export const wearSchema: z.ZodType<WearEvent> = z.object({
  id, date: day, lookId: id.optional(), closetItemIds: z.array(id), garmentIds: z.array(id), createdAt: iso,
});
export const preferencesSchema: z.ZodType<StylePreferences> = z.object({
  likedColors: z.array(hex).max(40), avoidedColors: z.array(hex).max(40), fits: z.array(fitSchema), fabrics: z.array(fabricSchema),
  occasions: z.array(occasionSchema), notes: text, resetAt: iso.optional(),
  // One unknown style must not cost the others.
  styles: z.array(z.string()).transform((l) => l.filter(isStyleTag)).optional().catch(undefined), customStyles: z.array(z.string().min(1).max(60)).max(20).optional().catch(undefined),
});
export const onboardingSchema: z.ZodType<OnboardingProgress> = z.object({
  step: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]), skipped: z.array(z.number().int().min(1).max(6)).max(6).optional().catch(undefined),
  lookId: id.optional().catch(undefined), doneAt: iso.optional(), updatedAt: iso,
});
export const tasteSchema: z.ZodType<TasteEvent> = z.object({ lookId: id, at: iso, outfit: outfitSchema });

export const EMPTY_PREFERENCES: StylePreferences = { likedColors: [], avoidedColors: [], fits: [], fabrics: [], occasions: [], notes: "" };
export const emptyLibrary = (): LibraryData => ({
  looks: [], collections: [], closet: [], wishlist: [], calendar: [], wears: [], profiles: [DEFAULT_PROFILE], activeProfileId: DEFAULT_PROFILE.id,
  preferences: EMPTY_PREFERENCES, liked: [], dismissed: [], deleted: {},
});

export interface Parsed<T> { data: T; /** records that failed validation and were left out */ dropped: number }
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One damaged record must not cost the user the rest, so lists are validated item by item. Null when the root is unusable. */
export function parseLibrary(raw: unknown): Parsed<LibraryData> | null {
  if (!isObject(raw)) return null;
  const base = emptyLibrary();
  let dropped = 0;
  function list<T>(key: keyof LibraryData, schema: z.ZodType<T>): T[] {
    const v = raw && isObject(raw) ? raw[key] : undefined;
    if (v === undefined) return [];
    if (!Array.isArray(v)) { dropped++; return []; }
    return v.flatMap((x) => { const r = schema.safeParse(x); if (r.success) return [r.data]; dropped++; return []; });
  }
  const profiles = list("profiles", bodyProfileSchema);
  if (!profiles.length) profiles.push(...base.profiles);
  const prefs = preferencesSchema.safeParse(raw.preferences);
  if (!prefs.success && raw.preferences !== undefined) dropped++;
  const deleted = z.record(z.string(), iso).safeParse(raw.deleted);
  const layout = layoutSchema.safeParse(raw.layout);
  if (!layout.success && raw.layout !== undefined) dropped++;
  const onboarding = onboardingSchema.safeParse(raw.onboarding);
  return {
    data: {
      looks: list("looks", savedLookSchema), collections: list("collections", collectionSchema), closet: list("closet", closetItemSchema),
      wishlist: list("wishlist", wishlistSchema), calendar: list("calendar", calendarSchema), wears: list("wears", wearSchema),
      liked: list("liked", tasteSchema), dismissed: list("dismissed", tasteSchema), profiles,
      activeProfileId: profiles.find((p) => p.id === raw.activeProfileId)?.id ?? profiles[0].id,
      preferences: prefs.success ? prefs.data : base.preferences, deleted: deleted.success ? deleted.data : {},
      ...(layout.success ? { layout: layout.data } : {}), ...(onboarding.success ? { onboarding: onboarding.data } : {}),
    },
    dropped,
  };
}
