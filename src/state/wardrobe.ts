"use client";
/**
 * THE WARDROBE. `preview` lives here and the outfit lives in the studio store. Nothing in this file changes the outfit
 * except wear(), drop() on a matching region, and rewear(), each of which is exactly one undo step.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { z } from "zod";
import type {
  FitMemory, GarmentDef, OutfitItem, Slot, WardrobeCategory, WardrobeDisplay, WardrobeDrag, WardrobeLight, WardrobePeek, WardrobeRack, WornCombination,
} from "@/contracts";
import { DEFAULT_DISPLAY } from "@/data/studio";
import { nowIso } from "@/lib/id";
import { displaced, itemsKey, normalizeItem, sameItem } from "@/lib/outfit";
import { rackFor, recall, toMemory } from "@/lib/wardrobe";
import { useGarmentStore } from "./garments";
import { useLibrary } from "./library";
import { persistStore } from "./persist";
import { fabricSchema, fitSchema, hex, outfitItemSchema } from "./schema";
import { useStudio } from "./studio";

export const SPLIT = { min: 0.35, max: 0.75, default: 0.58 };
const RECENT = 12;

/** Kept between visits. */
export interface WardrobeSaved {
  displays: Record<WardrobeCategory, WardrobeDisplay>; light: WardrobeLight; /** Share of the width given to the clothes. */ split: number;
  /** Garment ids, newest first. */ favorites: string[]; recent: WornCombination[]; /** By garment id, written only by Wear. */ memory: Record<string, FitMemory>;
}
export interface WardrobeState extends WardrobeSaved {
  hydrated: boolean; open: boolean; category: WardrobeCategory; /** displays[category] */ display: WardrobeDisplay;
  /** Position on the rail. Fractional while dragging; whole when settled. */ index: number;
  rack: WardrobeRack; focusId: string | null; preview: OutfitItem | null;
  /** Tops and outerwear go over the current piece instead of replacing it. */ layering: boolean;
  /** The original outfit is shown while true. */ comparing: boolean;
  peek: WardrobePeek; inspecting: boolean; drag: WardrobeDrag | null;
  /** Colours and fits tried on during this visit, by garment id. */ tried: Record<string, OutfitItem>;

  /** Opens on the given garment, or on the one being worn. Also switches category while open. */ openAt(c: WardrobeCategory, garmentId?: string): void;
  close(): void;
  /** Every garment, the favourite rack, or only what the user owns. */ setRack(r: WardrobeRack): void;
  setLayering(on: boolean): void;
  setIndex(index: number): void;
  /** Bring a garment forward and preview it. `preview: false` for hover. */ focus(garmentId: string | null, o?: { preview?: boolean }): void;
  /** Try colours, fits and controls. Merges into the preview, or starts one. */ tryOn(garmentId: string, patch: Partial<Omit<OutfitItem, "garmentId">>): void;
  setPreview(item: OutfitItem | null): void;
  /** Commit the preview, or a given garment. Returns false when there is nothing to wear. */ wear(garmentId?: string): boolean;
  keepOriginal(): void;
  setCompare(on: boolean): void; setPeek(p: WardrobePeek): void; setInspecting(on: boolean): void;
  startDrag(garmentId: string, x: number, y: number): void; moveDrag(x: number, y: number, over: Slot | null): void;
  /** True when it was worn. False means: animate back to the hanger. */ drop(): boolean; cancelDrag(): void;
  setDisplay(d: WardrobeDisplay): void; setLight(l: WardrobeLight): void; setSplit(v: number): void;
  toggleFavorite(garmentId: string): void;
  /** Put on an earlier combination from `recent`. Locked pieces stay. */ rewear(c: WornCombination): void;
}

const catalogue = () => useGarmentStore.getState();
const outfitItems = () => useStudio.getState().outfit.items;
const REST = { focusId: null, preview: null, comparing: false, peek: null, inspecting: false, drag: null } as const;

export const useWardrobe = create<WardrobeState>((set, get) => {
  /** The item to show for a garment: as tried just now, as worn, as remembered, or its default. */
  const itemFor = (id: string): OutfitItem | null => {
    const { byId } = catalogue(), g = byId[id];
    if (!g || g.glb === null) return null;
    return get().tried[id] ?? outfitItems().find((i) => i.garmentId === id) ?? recall(g, get().memory, byId);
  };
  /** Previewing exactly what is worn is no preview. */
  const asPreview = (i: OutfitItem | null) => (i && !sameItem(i, outfitItems().find((x) => x.garmentId === i.garmentId)) ? i : null);
  /** The single way from the wardrobe into the outfit. */
  function commit(change: () => void): void {
    const studio = useStudio.getState(), before = studio.outfit.items;
    studio.commit(); // an unfinished drag elsewhere stays its own undo step
    change();
    if (outfitItems() === before) return;
    const combos = [{ at: nowIso(), items: before }, ...get().recent.filter((c) => itemsKey(c.items) !== itemsKey(before))];
    set({ recent: before.length ? combos.slice(0, RECENT) : get().recent });
  }

  return {
    displays: DEFAULT_DISPLAY, light: "porcelain", split: SPLIT.default, favorites: [], recent: [], memory: {},
    hydrated: false, open: false, rack: "all", layering: false, category: "top", display: DEFAULT_DISPLAY.top, index: 0, tried: {}, ...REST,

    openAt(category, garmentId) {
      const { garments, byId } = catalogue(), { rack: was, favorites } = get(), rack = was === "favorites" ? "all" : was;
      const rail = rackFor(garments, { rack, category, favorites }, useLibrary.getState().closet);
      const start = garmentId ?? outfitItems().find((i) => rail.some((g) => g.id === i.garmentId && byId[g.id]))?.garmentId;
      const at = Math.max(0, rail.findIndex((g) => g.id === start));
      set((s) => ({ ...REST, open: true, category, rack, layering: false, display: s.displays[category], index: at, focusId: rail[at]?.id ?? null, tried: s.open ? s.tried : {} }));
    },
    close: () => set({ ...REST, open: false, rack: "all", layering: false, tried: {} }),
    setRack(rack) {
      const first = rackFor(catalogue().garments, { ...get(), rack }, useLibrary.getState().closet)[0];
      set({ ...REST, rack, index: 0, focusId: first?.id ?? null });
    },
    setLayering: (layering) => set({ layering }),
    setIndex: (index) => { if (Number.isFinite(index)) set({ index }); },
    focus(id, { preview = true } = {}) {
      if (id === null) return set({ focusId: null, preview: null, comparing: false });
      set({ focusId: id, ...(preview ? { preview: asPreview(itemFor(id)), comparing: false } : {}) });
    },
    tryOn(id, patch) {
      const base = itemFor(id), g = catalogue().byId[id];
      if (base && g) get().setPreview({ ...base, ...patch, garmentId: id, controls: { ...base.controls, ...patch.controls } });
    },
    setPreview(item) {
      if (!item) return set({ preview: null, comparing: false });
      const g = catalogue().byId[item.garmentId];
      if (!g || g.glb === null) return;
      const next = normalizeItem(item, g);
      set((s) => ({ focusId: g.id, preview: asPreview(next), comparing: false, tried: { ...s.tried, [g.id]: next } }));
    },
    wear(id) {
      const s = get(), item = id === undefined || id === s.preview?.garmentId ? s.preview : itemFor(id), g = item && catalogue().byId[item.garmentId];
      if (!item || !g) return false;
      commit(() => { const s = useStudio.getState(); if (get().layering) s.wearOver(g, item); else s.wear(g, item); });
      set((x) => ({ preview: null, comparing: false, memory: { ...x.memory, [g.id]: toMemory(item) } }));
      return true;
    },
    keepOriginal: () => set({ preview: null, comparing: false }),
    setCompare: (comparing) => set({ comparing }),
    setPeek: (peek) => set({ peek }),
    setInspecting: (inspecting) => set({ inspecting }),
    startDrag(garmentId, x, y) { if (itemFor(garmentId)) set({ drag: { garmentId, x, y, over: null }, focusId: garmentId, comparing: false }); },
    moveDrag: (x, y, over) => set((s) => (s.drag ? { drag: { ...s.drag, x, y, over } } : s)),
    drop() {
      const { drag } = get();
      if (!drag) return false;
      set({ drag: null });
      return drag.over !== null && catalogue().byId[drag.garmentId]?.slot === drag.over && get().wear(drag.garmentId);
    },
    cancelDrag: () => set({ drag: null }),
    setDisplay: (display) => set((s) => ({ display, displays: { ...s.displays, [s.category]: display } })),
    setLight: (light) => set({ light }),
    setSplit: (v) => { if (Number.isFinite(v)) set({ split: Math.min(SPLIT.max, Math.max(SPLIT.min, v)) }); },
    toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [id, ...s.favorites] })),
    rewear(c) {
      commit(() => useStudio.getState().applyItems(c.items));
      set({ preview: null, comparing: false });
    },
  };
});

// Undo, redo, opening a look or a remix changes what lies under the preview, so the old question no longer stands.
useStudio.subscribe((now, before) => {
  const s = useWardrobe.getState();
  if (now.outfit.items !== before.outfit.items && (s.preview || s.comparing)) useWardrobe.setState({ preview: null, comparing: false });
});

/** The garments on the rail, in order. `index` counts through this list. */
export function useRack(): GarmentDef[] {
  const garments = useGarmentStore((s) => s.garments), closet = useLibrary((s) => s.closet);
  const rack = useWardrobe((s) => s.rack), category = useWardrobe((s) => s.category), favorites = useWardrobe((s) => s.favorites);
  return useMemo(() => rackFor(garments, { rack, category, favorites }, closet), [garments, rack, category, favorites, closet]);
}
/** The same, outside React. */
export const currentRack = () => rackFor(catalogue().garments, useWardrobe.getState(), useLibrary.getState().closet);
/** The piece the focused garment would replace, for "return the previous garment to the rail". */
export function replacedItem(): OutfitItem | undefined {
  const { focusId, layering } = useWardrobe.getState(), { byId } = catalogue();
  return focusId && byId[focusId] ? displaced(outfitItems(), byId[focusId], byId, layering) : undefined;
}
export { categoryOf, isWardrobeCategory, rackFor, railFor } from "@/lib/wardrobe";

const display = z.enum(["rack", "float", "gallery", "compact"]);
const saved = z.object({
  displays: z.object({
    top: display.catch(DEFAULT_DISPLAY.top), outerwear: display.catch(DEFAULT_DISPLAY.outerwear), hoodie: display.catch(DEFAULT_DISPLAY.hoodie),
    bottom: display.catch(DEFAULT_DISPLAY.bottom), shoes: display.catch(DEFAULT_DISPLAY.shoes), accessory: display.catch(DEFAULT_DISPLAY.accessory),
  }).catch(DEFAULT_DISPLAY),
  light: z.enum(["porcelain", "graphite", "carbon"]).catch("porcelain"), split: z.number().min(SPLIT.min).max(SPLIT.max).catch(SPLIT.default),
  favorites: z.array(z.string().max(120)).max(2000).catch([]),
  recent: z.array(z.object({ at: z.string().max(40), items: z.array(outfitItemSchema).max(20) })).max(RECENT).catch([]),
  memory: z.record(z.string(), z.object({
    colorId: z.string().max(120), hex: hex.optional(), fabric: fabricSchema, fit: fitSchema, controls: z.record(z.string(), z.number().min(0).max(1)), size: z.string().max(300).optional(),
  })).catch({}),
});
export const wardrobePersistence = persistStore<WardrobeState, WardrobeSaved>(useWardrobe, {
  key: "wardrobe", version: 1, delay: 150, share: true,
  pick: ({ displays, light, split, favorites, recent, memory }) => ({ displays, light, split, favorites, recent, memory }),
  parse: (raw) => { const r = saved.safeParse(raw); return r.success ? { data: r.data, dropped: 0 } : null; },
  restore: (d, now) => ({ ...d, display: d.displays[now.category] }),
});
