import type { AppearanceId, CameraSettings, FabricId, FitId, LightingSettings, MannequinFinish, Occasion, PoseId, SceneId, Slot, StudioId, ViewId, WardrobeCategory, WardrobeDisplay, WardrobeLight } from "@/contracts";

export const DEFAULT_LIGHTING: LightingSettings = { azimuth: -38, elevation: 46, intensity: 1, softness: 0.6 };
export const DEFAULT_CAMERA: CameraSettings = { focal: 85, framing: "full", orthographic: false };

interface Named<T> { id: T; name: string }
export const SLOTS: Named<Slot>[] = [
  { id: "outerwear", name: "Outerwear" }, { id: "top", name: "Tops" }, { id: "bottom", name: "Bottoms" },
  { id: "shoes", name: "Shoes" }, { id: "accessory", name: "Accessories" },
];
export const FITS: Named<FitId>[] = [
  { id: "fitted", name: "Fitted" }, { id: "regular", name: "Regular" }, { id: "relaxed", name: "Relaxed" },
  { id: "oversized", name: "Oversized" }, { id: "extra", name: "Extra oversized" },
];
export const FABRICS: Record<FabricId, string> = {
  leather: "Leather", suede: "Suede", denim: "Denim", cotton: "Cotton", jersey: "Jersey", fleece: "Fleece", knit: "Knit", linen: "Linen",
  wool: "Wool", twill: "Twill", nylon: "Nylon", pinstripe: "Pinstripe wool", canvas: "Canvas", rubber: "Rubber", metal: "Metal", acetate: "Acetate", mesh: "Mesh",
};
export const POSES: Named<PoseId>[] = [
  { id: "relaxed", name: "Relaxed" }, { id: "pocket", name: "One hand in pocket" }, { id: "pockets", name: "Hands in pockets" },
  { id: "walk", name: "Walking" }, { id: "turn", name: "Shoulder turn" }, { id: "crossed", name: "Arms crossed" },
  { id: "rear", name: "Rear facing" }, { id: "lean", name: "Editorial lean" }, { id: "seated", name: "Seated" },
];
export const APPEARANCES: Named<AppearanceId>[] = [{ id: "porcelain", name: "White" }, { id: "carbon", name: "Carbon" }, { id: "gallery", name: "Gallery" }];
export const FINISHES: Named<MannequinFinish>[] = [
  { id: "porcelain", name: "Matte porcelain" }, { id: "ivory", name: "Warm ivory" }, { id: "graphite", name: "Matte graphite" },
  { id: "silver", name: "Brushed silver" }, { id: "charcoal", name: "Soft charcoal" }, { id: "black", name: "Satin black" },
];
export const VIEWS: Named<ViewId>[] = [
  { id: "front", name: "Front" }, { id: "threequarter", name: "Three-quarter" }, { id: "side", name: "Side" }, { id: "back", name: "Back" },
];
export const SCENES: Named<SceneId>[] = [
  { id: "cyclorama", name: "Warm white cyclorama" }, { id: "concrete", name: "Concrete gallery" }, { id: "apartment", name: "Japanese apartment" },
  { id: "loft", name: "Industrial loft" }, { id: "daylight", name: "Soft daylight studio" }, { id: "brutalist", name: "Brutalist architecture" },
  { id: "runway", name: "Dark runway" }, { id: "catalog", name: "Neutral catalog" }, { id: "street", name: "Rainy street" }, { id: "rooftop", name: "Golden-hour rooftop" },
  { id: "graphite", name: "Graphite studio" },
];
export interface Studio extends Named<StudioId> { /** also the interface theme: carbon is dark */ appearance: AppearanceId; /** null = the appearance's own surroundings */ scene: SceneId | null }
/** The first is the default. */
export const STUDIOS: Studio[] = [
  { id: "cyclorama", name: "White Cyclorama", appearance: "porcelain", scene: null }, { id: "graphite", name: "Graphite", appearance: "carbon", scene: "graphite" },
  { id: "carbon", name: "Carbon", appearance: "carbon", scene: null }, { id: "gallery", name: "Architectural Gallery", appearance: "gallery", scene: null },
  { id: "concrete", name: "Concrete", appearance: "porcelain", scene: "concrete" }, { id: "golden", name: "Golden Hour", appearance: "gallery", scene: "rooftop" },
  { id: "japanese", name: "Japanese Interior", appearance: "gallery", scene: "apartment" }, { id: "runway", name: "Fashion Runway", appearance: "carbon", scene: "runway" },
];
/** Null for a photoshoot set that is not one of the eight. */
export const studioOf = (appearance: AppearanceId, scene: SceneId | null): StudioId | null =>
  STUDIOS.find((s) => (scene ? s.scene === scene : s.scene === null && s.appearance === appearance))?.id ?? null;
export const OCCASIONS: Named<Occasion>[] = [
  { id: "daily", name: "Daily" }, { id: "university", name: "University" }, { id: "work", name: "Work" }, { id: "dinner", name: "Dinner" },
  { id: "formal", name: "Formal" }, { id: "travel", name: "Travel" }, { id: "beach", name: "Beach" }, { id: "night", name: "Night out" },
];
/** 0 and 1 of each garment control, for slider ends and screen readers. */
export const CONTROLS: Record<string, { name: string; low: string; high: string }> = {
  open: { name: "Front", low: "Closed", high: "Open" }, tuck: { name: "Tuck", low: "Out", high: "Tucked" },
  sleeveRoll: { name: "Sleeve roll", low: "Down", high: "Rolled" }, length: { name: "Length", low: "Shorter", high: "Longer" },
  sleeveLength: { name: "Sleeve length", low: "Shorter", high: "Longer" }, break: { name: "Trouser break", low: "Clean", high: "Stacked" },
  waist: { name: "Waist position", low: "Low", high: "High" }, waistSize: { name: "Waist size", low: "Closer", high: "Roomier" },
  inseam: { name: "Inseam", low: "Shorter", high: "Longer" }, legWidth: { name: "Leg width", low: "Narrower", high: "Wider" },
  cuff: { name: "Cuff", low: "Plain hem", high: "Turned up" },
};
/** Garment controls a person can change. Leaves out `hang`, which only the wardrobe scene drives. */
export const editableControls = (names: string[]) => names.filter((n) => n in CONTROLS);
export const WARDROBE_CATEGORIES: Named<WardrobeCategory>[] = [
  { id: "top", name: "Tops" }, { id: "outerwear", name: "Outerwear" }, { id: "hoodie", name: "Hoodies" },
  { id: "bottom", name: "Bottoms" }, { id: "shoes", name: "Shoes" }, { id: "accessory", name: "Accessories" },
];
export const WARDROBE_DISPLAYS: Named<WardrobeDisplay>[] = [
  { id: "rack", name: "Rack" }, { id: "float", name: "Float" }, { id: "gallery", name: "Gallery" }, { id: "compact", name: "Compact" },
];
export const WARDROBE_LIGHTS: Named<WardrobeLight>[] = [{ id: "porcelain", name: "Porcelain" }, { id: "graphite", name: "Graphite" }, { id: "carbon", name: "Carbon" }];
export const DEFAULT_DISPLAY: Record<WardrobeCategory, WardrobeDisplay> = {
  top: "rack", outerwear: "rack", hoodie: "float", bottom: "float", shoes: "gallery", accessory: "gallery",
};
export const BUDGETS = [1000, 2500, 5000, 10000];
