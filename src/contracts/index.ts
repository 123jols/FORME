/**
 * Shared contracts. Owner: Architect. Other agents: import from here, never redefine.
 * Additive changes are fine; tell the Architect before renaming or removing anything.
 */
export type Slot = "outerwear" | "top" | "bottom" | "shoes" | "accessory";
export type AccessoryZone = "wrist" | "face" | "ears" | "waist" | "neck" | "head" | "hand" | /** a bag or strap across the torso */ "body";
export type FitId = "fitted" | "regular" | "relaxed" | "oversized" | "extra";
export type FabricId =
  | "leather" | "suede" | "denim" | "cotton" | "jersey" | "fleece" | "knit" | "linen" | "wool" | "twill"
  | "nylon" | "pinstripe" | "canvas" | "rubber" | "metal" | "acetate" | /** sports mesh */ "mesh";
export type PoseId =
  | "relaxed" | "pocket" | "pockets" | "walk" | "turn" | "crossed" | "rear" | "lean" | "seated";
export type AppearanceId = "porcelain" | "carbon" | "gallery";
export type MannequinFinish = "porcelain" | "ivory" | "graphite" | "silver" | "charcoal" | "black";
export type ViewId = "front" | "threequarter" | "side" | "back";
export type SceneId =
  | "cyclorama" | "concrete" | "apartment" | "loft" | "daylight" | "brutalist" | "runway" | "catalog" | "street" | "rooftop" | "graphite";
/** The eight studios of the master spec. Each is an appearance plus, for some, a set: see STUDIOS in src/data/studio.ts. */
export type StudioId = "cyclorama" | "graphite" | "carbon" | "gallery" | "concrete" | "golden" | "japanese" | "runway";
export type Occasion = "daily" | "university" | "work" | "dinner" | "formal" | "travel" | "beach" | "night";

/** Centimetres and kilograms. Units are converted only for display. */
export interface BodyMeasurements {
  height: number; weight: number; shoulder: number; chest: number; waist: number; hip: number;
  arm: number; leg: number; inseam: number; torso: number; thigh: number; calf: number; neck: number;
  /** EU size */ shoe: number;
  /** 0 masculine, 0.5 neutral, 1 feminine */ proportion: number;
}
export type MeasurementKey = keyof BodyMeasurements;
/**
 * Measures a person may add. In centimetres unless said otherwise. A missing one was never set: the body decides. They are only ever stored when set,
 * so an older body keeps exactly the shape it had.
 */
export type ExtraMeasure =
  | /** Below the bust, all around. */ "underbust" | /** Under the arms, above the bust. */ "upperChest" | "upperArm" | "forearm" | "wrist"
  | /** Floor to the narrowest part of the waist. */ "waistHeight" | /** Around the belly, halfway between waist and hips. */ "abdomen" | /** Around the hip bones. */ "highHip"
  | "knee" | "ankle" | /** Heel to toe. When set it goes before `shoe`. */ "footLength"
  /** The next four are 0..1, and 0.5 is the model's own: slope level to steep, volume upper to lower body, muscle soft to defined, posture relaxed to upright. */
  | "shoulderSlope" | "volumeBalance" | "muscularity" | "posture";
/** Other names for something that is stored elsewhere: bust is `chest` (the same tape), legToTorso is `leg` divided by `torso`. Never stored under these names. */
export type MeasureAlias = "bust" | "legToTorso";
export type StoredMeasure = MeasurementKey | ExtraMeasure;
/** Everything that can be shown and set. Read a value with bodyValue in lib/body.ts. */
export type BodyKey = StoredMeasure | MeasureAlias;
export type BodyShape = BodyMeasurements & Partial<Record<ExtraMeasure, number>>;
/** The mannequin someone starts from. A geometry, not a statement about the person: never ask for it as gender, never limit clothes or styles by it. */
export type BodyModel = "female" | "male" | "neutral";
export type BodyRegion = "overview" | "upper" | "waist" | "hips" | "legs" | "posture";
export type SilhouetteId =
  | "slim" | "regular" | "athletic" | "broad" | "curvy" | "plus" | "custom"
  | "petite" | "hourglass" | "pear" | "apple" | "rectangle" | "inverted" | "muscular" | "stocky" | "straight" | "relaxed" | "soft";
/** Private: kept on the device and in the person's own account, never part of a shared look. */
export interface BodyProfile {
  id: string; name: string; silhouette: SilhouetteId; measurements: BodyShape;
  /** Keys the user set directly; the rest are estimated from height and weight. With a `model`, height and weight are listed too once they were set. */
  overrides: StoredMeasure[]; finish: MannequinFinish; updatedAt: string;
  /** Missing on bodies from before the choice. Read it with modelOf in lib/body.ts. */ model?: BodyModel;
  preferredFit?: FitId;
  /** How this body likes to be shown. Never applied to the outfit by switching to it. */ pose?: PoseId; camera?: CameraSettings; view?: ViewId;
  /** Looks that belong to this body. An id may point to a look that was removed since. */ lookIds?: string[];
}

export interface GarmentColor { id: string; name: string; hex: string }
/** One wearable. Written to public/assets/garments/manifest.json by the garment pipeline. */
export interface GarmentDef {
  id: string; name: string; label: string; slot: Slot; zone?: AccessoryZone;
  /** e.g. "leather jacket", "wide-leg denim" */ type: string;
  /** null = catalogued but no wearable mesh yet. UI must never show these as wearable. */ glb: string | null;
  /** Only on a shape made from the user's photo (lib/photo-garment.ts): build it from these pictures. `glb` is then a key, not an address. */
  photo?: { itemId: string; front: BlobRef; back?: BlobRef; marks?: PhotoMarks };
  thumb: string | null;
  fabric: FabricId; fabrics: FabricId[]; colors: GarmentColor[]; defaultColor: string;
  defaultFit: FitId; fits: FitId[];
  /** Morph target names present in the GLB, beyond fit_* ones: "open", "tuck", "sleeveRoll", "length", "sleeveLength", "break", "waist",
   *  "waistSize", "inseam", "legWidth", "cuff". "hang" (0 worn, 1 on a hanger) belongs to the wardrobe scene and is never stored on an outfit. */
  controls: string[];
  /** Draw order from skin outwards. */ layer: number;
  /** Sole height in cm, shoes only. */ lift?: number;
  tags: string[]; warmth: 0 | 1 | 2 | 3 | 4; breathable: boolean; formality: 0 | 1 | 2 | 3 | 4;
  /** Fabric weight. Shown only when it is known. */ gsm?: number;
  /** What a control really changes: the measure in cm at 0 and at 1, on the default body (widths all around). Without it a control is not set from measures. */
  measured?: Partial<Record<string, { measure: SizeMeasure; cm: [number, number] }>>;
  /** Replaces parts of the fabric's hanger motion. */ sway?: Partial<Sway>;
  /** Rough PHP range for budgeting, always shown as an estimate. */ estimatePHP: [number, number];
}
/** How a garment moves on its hanger. All in 1/s units of a damped spring; lag 0..1 is how far hems trail behind the shoulders. */
export interface Sway { stiffness: number; damping: number; lag: number }
export interface GarmentManifest { version: number; garments: GarmentDef[] }

export interface OutfitItem {
  garmentId: string; colorId: string; /** overrides the swatch */ hex?: string;
  fabric: FabricId; fit: FitId; /** 0..1 per control */ controls: Record<string, number>;
  size?: string; locked?: boolean; closetItemId?: string;
  /** Set when the user layers two garments of one slot. Replaces GarmentDef.layer; read it with layerOf in lib/outfit.ts. */ layer?: number;
}
export interface Outfit {
  id: string; number: number; name: string; note?: string;
  items: OutfitItem[]; pose: PoseId; appearance: AppearanceId;
  tags: string[]; occasions: Occasion[]; createdAt: string; updatedAt: string;
  /** Where the camera stands when the look is opened. */ view?: ViewId;
}

export interface ClosetItem {
  id: string; name: string; slot: Slot; type: string; colors: string[]; fabric?: FabricId; fit?: FitId;
  season: ("hot" | "mild" | "cool")[]; occasions: Occasion[]; brand?: string; size?: string;
  /** wearable stand-in; the UI labels it as approximate */ garmentId?: string;
  image?: BlobRef; pricePHP?: number; purchasedAt?: string; worn: string[];
  laundry: LaundryState; favorite: boolean; notes?: string; createdAt: string; updatedAt?: string;
  // MY WARDROBE (docs/MY_WARDROBE_PLAN.md). Everything below is optional, so older items stay valid.
  /** The user's own word for the kind of thing, free text: "School uniform", "Towel". slot stays the technical one. */ category?: string;
  /** Where it lies now and where it belongs. Do not read these directly: arrange() in lib/closet-space.ts also covers items without a place. */
  place?: StoragePlace; home?: StoragePlace;
  /** Cleaned photo with its background; `image` is the cutout. */ original?: BlobRef;
  /** Additional photographs, untouched. */ photos?: Partial<Record<PhotoView, BlobRef>>;
  print?: GarmentPrint;
  /** Filled in by the user or really measured from the photo. The second colour is colors[1]. */
  pattern?: string; neckline?: string; sleeve?: string; length?: string; details?: string[];
  /** 16 hex digits, perceptual hash of the cutout, for finding repeated uploads. */ imageHash?: string;
  /** When `laundry` last changed, for reminders. */ laundryAt?: string;
  // SHOP TO CLOSET (docs/SHOP_TO_CLOSET_PLAN.md). One thing keeps one id from the first screenshot to the last wear.
  /** Missing means owned. Read it with statusOf and isOwned in lib/owned.ts. */ status?: ItemStatus;
  product?: ProductInfo; inBag?: boolean;
  /** A test piece (docs/FIT_CHECK.md): its key in data/test-closet.ts. Acts as owned, but stays out of money and wear statistics. The UI says "Test piece". */ sample?: string;
  // FAITHFUL CLOTHES (docs/TRY_ON_PLAN.md)
  /** The user's own photo laid onto the 3D garment. */ photoCloth?: GarmentPhoto;
  /** Points on the cutout (`image`, and `photos.back`) for the shape made from it, 0..1. Suggested by the model or put right by the user. */ photoMarks?: PhotoMarks;
  measures?: GarmentMeasures;
  /** Set only when the user put the category right. Read it with rackCategoryOf in lib/rack.ts. */ rackCategory?: ClothesCategory;
}
/** THE RACK (docs/RACK_PLAN.md). */
export type ClothesCategory = "shirts" | "pants" | "hoodies" | "jackets" | "shorts" | "dresses" | "shoes" | "accessories" | "blouses" | /** also shown under pants */ "jeans" | "skirts" | "bags";
export type RackCategory = "all" | ClothesCategory | "outfits" | "favorites";
export interface RackPiece {
  /** ClosetItem id; "sample:<garmentId>" for sample clothes. */ id: string; /** null for sample clothes */ thing: ClosetItem | null; name: string; slot: Slot; category: ClothesCategory;
  /** Both null while it has no 3D shape: show `picture`. item is how it is worn. */ garment: GarmentDef | null; item: OutfitItem | null; picture?: BlobRef;
  /** Not owned yet. */ wanted: boolean; /** From the test closet. */ test: boolean; /** From FORME's catalogue. */ sample: boolean; inWash: boolean; /** Being tried, not saved. */ unsaved: boolean;
}
export interface PhotoMarks { front?: Record<string, [number, number]>; back?: Record<string, [number, number]> }
/** Shape agreed by AI, garments and 3D. Belongs to one template: with another garmentId it has to be made again. */
export interface GarmentPhoto {
  garmentId: string;
  /** 2048 square WebP, opaque. Sides the photo does not show are filled with its cloth. Without the print, which stays in ClosetItem.print. A changed picture is a new blob. */ atlas: BlobRef;
  /** Cloth colour for ribs and lining. */ base: string;
  /** Really photographed. The rest is labelled as such. */ seen: { front: boolean; back: boolean; sleeves: boolean };
  /** Where the user or the model put each point, 0..1 of the photo, so it can be corrected later. */ marks: PhotoMarks;
}
/** Measures of the thing itself, in the user's own unit. `measure` as in SizeChart. Read them with garmentCm in lib/sizing.ts. */
export interface GarmentMeasures {
  unit: "cm" | "in"; measure: "flat" | "around" | null; values: Partial<Record<SizeMeasure, number>>;
  /** Per value. "estimate": read off the photo, so only shown as approximate. */ sources: Partial<Record<SizeMeasure, FieldSource>>;
}
/** A finished picture of a dressed mannequin. studio: our own slow render, no AI. ai: made by an image model, `service` says which. */
export interface FitPicture {
  id: string; /** fitKey() in lib/fit-key.ts: outfit, body and clothes as they were. */ key: string; view: ViewId; maker: "studio" | "ai"; service?: string;
  image: BlobRef; width: number; height: number; createdAt: string;
}
/** Only a press by the user changes it. delivered is not owned yet: it asks "Move to owned?". */
export type ItemStatus = "owned" | "want" | "considering" | "ordered" | "delivered" | "returned" | "unavailable" | "archived";
/** shop: an official feed or the shop's own page data. link: read from the address. screenshot: read by OCR. estimate: seen in the picture. you: typed or corrected. */
export type FieldSource = "shop" | "link" | "screenshot" | "estimate" | "you";
/** Everything the review screen can show with a source, on the product and on the item itself. */
export type ProductField =
  | "name" | "brand" | "seller" | "price" | "shipping" | "sizes" | "sizeChart" | "variants" | "productId" | "image"
  | "category" | "type" | "colors" | "fabric" | "fit" | "size" | "pattern" | "neckline" | "sleeve" | "length" | "details";
/** amount in ProductInfo.currency. Appended, never rewritten. */
export interface PricePoint { amount: number; /** ISO time it was seen */ at: string; source: FieldSource }
/** A colour the seller really offers. A recolour made by the user is not a variant. price only when it differs from the product's. */
export interface ProductVariant { id: string; name: string; hex?: string; image?: BlobRef; print?: GarmentPrint; price?: number; available?: boolean }
export type SizeMeasure = "chest" | "shoulder" | "length" | "sleeve" | "waist" | "hip" | "thigh" | "inseam" | "rise" | "legOpening";
/** measure tells whether chest, waist, hip, thigh and legOpening are flat widths or full circumferences. null = the user has not said yet, so nothing is compared. */
export interface SizeChart { unit: "cm" | "in"; measure: "flat" | "around" | null; rows: { size: string; values: Partial<Record<SizeMeasure, number>> }[]; source: FieldSource }
export interface ProductInfo {
  /** The address as the user gave it, without tracking. Kept for ever. */ url?: string;
  /** Id from src/server/shop, "shopee" for example. */ shopId?: string; /** As shown: "Shopee". */ shopName?: string; productId?: string;
  /** The seller's own title. The item's `name` is the user's. */ title?: string; seller?: string;
  /** ISO 4217. Only PHP goes into totals. */ currency: string; prices: PricePoint[]; shipping?: PricePoint;
  variants: ProductVariant[]; variantId?: string; /** offered sizes; the chosen one is the item's `size` */ sizes: string[]; sizeChart?: SizeChart;
  /** Pictures of the seller, besides the item's own `image`, `original` and `photos`. */ images: BlobRef[];
  sources: Partial<Record<ProductField, FieldSource>>;
  /** When the shop's data was last read. */ checkedAt?: string; /** Local day to look at the price again, chosen by the user. */ remindOn?: string;
  importedAt: string; /** Every status the user set, oldest first. */ history: { status: ItemStatus; at: string }[];
}
/** What the reader found so far. All of it can be corrected before it becomes an item. */
export type ItemDraft = Partial<Omit<ClosetItem, "id" | "createdAt" | "updatedAt" | "product">>;
export interface ImportDraft {
  item: ItemDraft; product: ProductInfo;
  /** Garments found in the pictures, for the user to choose from. box: x, y, width, height, 0..1 of files[file]. */
  found: { id: string; file: number; box: [number, number, number, number]; type: string; slot: Slot; confidence: number }[]; chosen?: string;
  /** Plain sentences about what could not be read. */ notes: string[];
}
export type ImportState = "queued" | "reading" | "identifying" | "cutout" | "matching" | "preview" | "ready" | "failed" | "cancelled";
/** One product on its way in. files are the screenshots, kept on this device only until the import is confirmed or removed. */
export interface ImportJob { id: string; state: ImportState; files: BlobRef[]; url?: string; draft?: ImportDraft; error?: string; createdAt: string; updatedAt: string;
  /** What asking the shop about the link led to. Missing while unasked. */ link?: LinkOutcome }
/** not-connected: a marketplace without credentials. no-data has a reason: the page held none, refused, is off limits by robots.txt, or could not be reached. offline: our own server did not answer. */
export type LinkOutcome = "read" | "not-connected" | "none" | "refused" | "robots" | "unreachable" | "gone" | "offline";
export type ImportTarget = { kind: "unit"; unitId: string } | { kind: "wishlist" } | { kind: "bag" } | { kind: "wear" };
/** worn: worn, not in the basket. laundry: in the basket. ready: clean and dry, waiting to be put away. Only "clean" is offered in outfits. */
export type LaundryState = "clean" | "worn" | "laundry" | "washing" | "drying" | "ready";
export type PhotoView = "front" | "back" | "left" | "right" | "detail" | "label";
/** index is a sort key, not a position: it may be fractional and have gaps. Positions come from arrange(). */
export interface StoragePlace { unitId: string; index: number }
/** The user's own print on the similar 3D shape.
 *  x: 0..1 across the body width of the garment, sleeves left out, from the viewer's left. y: 0..1 from the shoulder top to the hem. Both are the centre.
 *  scale: print width / body width. rotate: degrees clockwise. repeat: tile it as a pattern; scale is then the width of one tile / body width. */
export interface GarmentPrint { image: BlobRef; side: "front" | "back"; x: number; y: number; scale: number; rotate: number; repeat: boolean }

export type StorageKind = "rail" | "drawer" | "shelf" | "cabinet" | "tray" | "bag" | "basket" | "favorites";
export type ClosetSort = "manual" | "color" | "category" | "added" | "most-worn" | "least-worn" | "favorite" | "brand" | "occasion";
/** capacity: how many pieces the furniture draws at once, not a limit on what it holds.
 *  favorites holds nothing itself: it shows the items marked favorite. basket shows whatever is being washed. */
export interface StorageUnit { id: string; kind: StorageKind; name: string; order: number; capacity: number; sort?: ClosetSort }
export type ClosetFinish = "white" | "oak" | "walnut" | "aluminium" | "graphite";
export interface WardrobeLayout {
  finish: ClosetFinish; units: StorageUnit[]; updatedAt: string;
  /** Remind in the app when something has been in the basket this many days. null = off, the default. */ remindAfterDays: number | null;
  /** Kind of thing -> unit the user last chose for it. */ preferred?: Record<string, string>;
}
/** How one item is looked at. ghost: worn by an invisible figure. mannequin: worn by the user's own. */
export type ItemView = "flat" | "hanging" | "ghost" | "mannequin";
export type ClosetTarget = { kind: "unit"; unitId: string; /** position in the unit; left out = at the end */ at?: number } | { kind: "mannequin" };
/** x and y in CSS pixels of the viewport. */
export interface ClosetDrag { itemId: string; x: number; y: number; over: ClosetTarget | null }
/** idb: in this browser. remote: private storage, read through a signed URL. */
export type BlobRef = { kind: "idb"; key: string } | { kind: "remote"; path: string };

export interface DetectedGarment {
  id: string; slot: Slot; type: string; color: string; hex: string; secondaryHex?: string;
  material?: FabricId; pattern?: string; fit?: FitId; length?: string; layer?: number; details: string[];
  /** 0..1, as reported by the model */ confidence: number;
  /** normalised x, y, w, h */ box?: [number, number, number, number]; person?: number;
}
export interface GarmentMatch { detected: DetectedGarment; garmentId: string | null; score: number; approximate: boolean; why: string }
export type RemixMode = "recreate" | "remix" | "closet";
export type JobState =
  | "queued" | "analyzing" | "identifying" | "matching" | "preparing" | "rendering" | "completed" | "failed" | "cancelled";
/** progress is null unless it is really measured. */
export interface Job<T = unknown> { id: string; kind: string; state: JobState; progress: number | null; result?: T; error?: string; provider: string; createdAt: string; updatedAt: string }

/** What the 3D stage exposes to the rest of the app (src/three/stage-api.ts implements and registers it). */
export interface StageCapture {
  width: number; height: number; transparent?: boolean; view?: ViewId; yaw?: number; background?: string;
  framing?: "full" | "waist" | "close" | "low"; /** render only this garment, as an isolated product shot */ isolate?: string;
  /** Renders averaged. Fewer is faster and grainier; leave out for a finished picture. */ samples?: number;
}
export interface StageApi {
  capture(o: StageCapture): Promise<Blob>;
  /** Screen-independent anchors in 0..1 of the captured frame, for connector lines. */
  anchors(o: StageCapture): Record<string, { x: number; y: number; visible: boolean }>;
  setView(v: ViewId, animate?: boolean): void; resetFraming(animate?: boolean): void;
  /** CSS px in the viewport. Keys: "mannequin" and each worn garment id. */
  screenBounds(): Record<string, Box>;
  /** Same keys, 0..1 of the captured frame. */
  bounds(o: StageCapture): Record<string, Box>;
  /** Keep head and shoes clear of overlapping UI (CSS px). */
  setInsets(i: { top: number; bottom: number }, animate?: boolean): void;
}
export interface Box { x: number; y: number; width: number; height: number }

/** Key light. azimuth: degrees, 0 at the camera, positive to the viewer's right. intensity: 1 is the default. softness: 0 hard sun, 1 large softbox. */
export interface LightingSettings { azimuth: number; elevation: number; intensity: number; softness: number }
/** focal: full-frame equivalent millimetres. */
export interface CameraSettings { focal: number; framing: "full" | "waist" | "close" | "low"; orthographic: boolean }

export type LookSource =
  | { kind: "starter"; id: string } | { kind: "remix"; id: string } | { kind: "stylist"; prompt: string }
  | { kind: "import"; url?: string; creator?: string } | { kind: "shared"; id: string };
/** A look saved by the user: the outfit plus everything needed to reopen the studio as it was. */
export interface SavedLook extends Outfit {
  /** null = the appearance decides the surroundings. */ scene: SceneId | null; lighting: LightingSettings; camera?: CameraSettings; bodyProfileId?: string;
  thumb?: BlobRef; favorite: boolean; source?: LookSource;
}
export interface OutfitVersion { id: string; outfitId: string; label: string; outfit: Outfit; createdAt: string }
/** lookIds may hold saved look ids and starter look ids, in the user's order. */
export interface Collection {
  id: string; name: string; note?: string; lookIds: string[]; coverLookId?: string; cover?: BlobRef;
  createdAt: string; updatedAt: string;
}
/** date is a local calendar day, YYYY-MM-DD. */
export interface CalendarEntry { id: string; date: string; lookId: string; occasion?: Occasion; note?: string; worn: boolean; updatedAt: string }
export interface WearEvent { id: string; date: string; lookId?: string; closetItemIds: string[]; garmentIds: string[]; createdAt: string }
/** Older shape of a wish. Wishes are ClosetItems with a status now; useWishlist() still shows them in this shape. */
export interface WishlistItem {
  id: string; name: string; slot: Slot; type: string; color?: string; garmentId?: string; url?: string;
  /** Typed in by the user, never fetched or guessed. */ pricePHP?: number;
  note?: string; bought: boolean; createdAt: string; updatedAt?: string;
}
/** Names and meaning: src/data/styles.ts. */
export type StyleTagId =
  | "streetwear" | "japanese-minimalism" | "korean-casual" | "quiet-luxury" | "old-money" | "clean-girl" | "y2k" | "vintage" | "soft-feminine" | "sporty" | "formal" | "smart-casual"
  | "university" | "tropical" | "minimalist" | "oversized" | "japanese-streetwear" | "coquette" | "elegant" | "business-casual";
/** What the user told us directly. Observations are derived in lib/style-dna.ts and never stored here. */
export interface StylePreferences {
  likedColors: string[]; avoidedColors: string[]; fits: FitId[]; fabrics: FabricId[]; occasions: Occasion[]; notes: string;
  /** Chosen by the person, several at once. Never derived from the body. */ styles?: StyleTagId[]; /** Their own words for a style. */ customStyles?: string[];
  /** Actions before this moment are ignored by Style DNA. */ resetAt?: string;
}
export interface TasteEvent { lookId: string; at: string; outfit: Outfit }
/** The six steps of docs/ONBOARDING_PLAN.md: account, mannequin, silhouette, measurements, style, first look. */
export type OnboardingStep = 1 | 2 | 3 | 4 | 5 | 6;
/** How far signup is. Never a name, address, password, measure or style: the body is the BodyProfile, the styles are in StylePreferences. Read it with onboardingAt in lib/onboarding.ts. */
export interface OnboardingProgress {
  /** To open next. */ step: OnboardingStep; skipped?: number[]; /** The look behind "Get Started". A style hint only: never used to guess a mannequin or a body. */ lookId?: string;
  /** Set when it was finished or left for good. */ doneAt?: string; updatedAt: string;
}
/** Everything that belongs to one person. Guest migration, sync and data export carry this. */
export interface LibraryData {
  looks: SavedLook[]; collections: Collection[]; closet: ClosetItem[]; wishlist: WishlistItem[];
  calendar: CalendarEntry[]; wears: WearEvent[]; profiles: BodyProfile[]; activeProfileId: string;
  preferences: StylePreferences; liked: TasteEvent[]; dismissed: TasteEvent[];
  /** id -> ISO time of deletion, so sync does not resurrect what was removed. */ deleted: Record<string, string>;
  /** The furniture of My Wardrobe. Missing until the user changes it; read it with layoutOf in lib/closet-space.ts. */ layout?: WardrobeLayout;
  /** Missing until signup or guest setup begins. */ onboarding?: OnboardingProgress;
}

/** THE WARDROBE (docs/WARDROBE_PLAN.md). "hoodie" is every garment tagged `hoodie`; hoodies stay in their slot's rail too. */
export type WardrobeCategory = "top" | "outerwear" | "hoodie" | "bottom" | "shoes" | "accessory";
/** float also draws trousers on the invisible mannequin. */
export type WardrobeDisplay = "rack" | "float" | "gallery" | "compact";
export type WardrobeLight = "porcelain" | "graphite" | "carbon";
/** Temporary view of the outer layer, so the piece underneath can be judged. */
export type WardrobePeek = "open" | "hide" | null;
/** x and y in CSS pixels of the viewport. over: the body region under the pointer, null when it is none. */
export interface WardrobeDrag { garmentId: string; x: number; y: number; over: Slot | null }
/** An outfit worn before, newest first. */
export interface WornCombination { at: string; items: OutfitItem[] }
/** What the user last chose for one garment. */
export type FitMemory = Pick<OutfitItem, "colorId" | "hex" | "fabric" | "fit" | "controls" | "size">;
/** What hangs on the rail. favorites spans every category; owned keeps to the current one. */
export type WardrobeRack = "all" | "favorites" | "owned";

/** Look Rotation: which looks stand in the line-up. */
export type RotationSource = { kind: "all" } | { kind: "collection"; id: string } | { kind: "looks"; ids: string[] };
/** For the thin progress line. position counts from 1; fraction is 0..1 and follows the drag. */
export interface RotationProgress { position: number; total: number; fraction: number; /** e.g. "003" */ label: string }

/** Time of Day. Colours multiply the studio's own light, so garment colours shift as they would in life. */
export interface DayLight {
  label: string; lighting: LightingSettings; keyColor: string; skyColor: string;
  /** Fill relative to the studio default, 1 = unchanged. */ sky: number;
}
