/** What browser and server say to each other on POST /api/sync. Used by both sides. */
import { z } from "zod";
import type { FitMemory, LibraryData, OnboardingProgress, Outfit, OutfitVersion, StylePreferences, WardrobeLayout, WornCombination } from "@/contracts";
import { fabricSchema, fitSchema, hex, layoutSchema, onboardingSchema, outfitItemSchema, outfitSchema, preferencesSchema } from "@/state/schema";

export interface SyncRecords {
  looks: LibraryData["looks"]; collections: LibraryData["collections"]; closet: LibraryData["closet"]; wishlist: LibraryData["wishlist"];
  calendar: LibraryData["calendar"]; wears: LibraryData["wears"]; profiles: LibraryData["profiles"]; versions: OutfitVersion[];
}
export type SyncKind = keyof SyncRecords;
export const SYNC_KINDS = ["looks", "collections", "closet", "wishlist", "calendar", "wears", "profiles", "versions"] as const satisfies readonly SyncKind[];

/** Things that exist once per person. */
export interface SyncSettings {
  preferences: StylePreferences; activeProfileId: string | null; collectionOrder: string[];
  /** from THE WARDROBE */ favorites: string[]; recent: WornCombination[]; memory: Record<string, FitMemory>;
  /** The furniture of My Wardrobe. Missing until the person changes it; a missing one never removes a stored one. */ layout?: WardrobeLayout;
  /** What the mannequin wears, saved as a look or not. Same rule. */ wearing?: Outfit;
  /** Where signup stopped. Same rule, and finished stays finished. */ onboarding?: OnboardingProgress;
}
export interface SyncTaste { lookId: string; verdict: "liked" | "dismissed" | "cleared"; at: string; outfit?: Outfit }
export interface SyncRequest {
  /** Last number this device has seen. 0 = nothing yet. */ cursor: number;
  records: Partial<Record<SyncKind, unknown[]>>;
  /** id -> time of deletion */ deleted: Record<string, string>;
  /** Ids whose deletion was undone here. */ restored: string[];
  taste: SyncTaste[]; settings?: SyncSettings;
  /** false while more parts of the same upload follow. */ pull: boolean;
}
export interface SyncResponse {
  cursor: number; /** ask again, there is more */ more: boolean;
  records: Partial<SyncRecords>; deleted: Record<string, string>; taste: SyncTaste[];
  settings?: SyncSettings; /** false: they changed elsewhere, so combine and send again */ settingsAccepted: boolean;
  /** Ids that cannot be stored. They stay in this browser. */ rejected: string[];
  /** Copies kept as versions because the same record was edited in two places. */ conflicts: number;
}

/** One spelling for every moment, so comparing them as text is comparing them in time. Null when it is not a date. */
export function isoTime(v: unknown): string | null {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) && t > -6e13 && t < 2.5e14 ? new Date(t).toISOString() : null;
}

const id = z.string().min(1).max(160), at = z.string().min(4).max(40);
export const settingsSchema: z.ZodType<SyncSettings> = z.object({
  preferences: preferencesSchema, activeProfileId: id.nullable(), collectionOrder: z.array(id).max(1000), favorites: z.array(id).max(2000),
  recent: z.array(z.object({ at, items: z.array(outfitItemSchema).max(20) })).max(50),
  memory: z.record(id, z.object({
    colorId: id, hex: hex.optional(), fabric: fabricSchema, fit: fitSchema, controls: z.record(z.string().max(60), z.number().min(0).max(1)), size: z.string().max(300).optional(),
  })).refine((m) => Object.keys(m).length <= 2000),
  layout: layoutSchema.optional(), wearing: outfitSchema.optional(), onboarding: onboardingSchema.optional().catch(undefined),
});
export const syncRequestSchema: z.ZodType<SyncRequest> = z.object({
  cursor: z.number().int().min(0),
  // Records are checked one by one on the server, so that a damaged one does not stop the others.
  records: z.partialRecord(z.enum(SYNC_KINDS), z.array(z.unknown()).max(1000)),
  deleted: z.record(id, at), restored: z.array(id).max(1000),
  taste: z.array(z.object({ lookId: id, verdict: z.enum(["liked", "dismissed", "cleared"]), at, outfit: outfitSchema.optional() })).max(1000),
  settings: settingsSchema.optional(), pull: z.boolean(),
});
