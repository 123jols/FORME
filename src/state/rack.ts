"use client";
/**
 * THE RACK (docs/RACK_PLAN.md): choose, browse, wear. Works by ClosetItem id, because two things may share one 3D shape.
 * A tap changes only `seen`, what the mannequin shows. The outfit changes in wear(), drop() and keep(), one undo step each.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { z } from "zod";
import type { BlobRef, ClosetItem, ClothesCategory, OutfitItem, RackCategory, RackPiece, SavedLook } from "@/contracts";
import { RACK_CATEGORIES } from "@/data/rack";
import { newId, nowIso } from "@/lib/id";
import { applyKeepingLocked } from "@/lib/outfit";
import { correctCategory, putOn, rackCategoryOf, rackPieces as piecesFor, sameClothes, samplePieceId } from "@/lib/rack";
import { styleMe, type StyleMeAnswer } from "@/lib/style-me";
import type { TodayOptions } from "@/lib/today";
import type { NewClosetItem } from "./closet-space";
import { useGarmentStore } from "./garments";
import { useLibrary } from "./library";
import { persistStore } from "./persist";
import { useStudio } from "./studio";

export interface RackDrag { id: string; x: number; y: number; overFigure: boolean }
export interface RackState {
  hydrated: boolean; /** Kept between visits. */ category: RackCategory;
  /** Position on the rail, fractional while dragging. */ index: number; selectedId: string | null; inspecting: boolean; drag: RackDrag | null;
  /** The whole outfit as previewed. null: nothing is being tried. */ seen: OutfitItem[] | null; /** Earlier previews, for Undo. */ past: (OutfitItem[] | null)[];
  /** New things that are not saved. They live until leave() or a reload. */ tries: ClosetItem[];
  /** The rack shows FORME's sample clothes instead of the user's own. */ samples: boolean;
  /** Pieces that Style Me keeps, by closet id. */ kept: string[];

  /** Swaps the rack only. Brings the piece worn in that category forward. */ setCategory(c: RackCategory): void;
  setIndex(n: number): void; setInspecting(v: boolean): void;
  /** Bring forward and preview at once; false when it has no 3D shape yet. null: nothing is selected, the preview stays. */ select(id: string | null): boolean;
  /** Its category, with this piece in front, and nothing is put on. */ lead(id: string): void;
  /** Wear This: keeps everything that is previewed, plus `id` when given. One undo step. False when there was nothing to keep. */ wear(id?: string): boolean;
  /** The mannequin gets its old clothes back. */ cancel(): void;
  /** Undo button: the last preview first, then the outfit. */ undo(): void;
  /** Take a worn or previewed piece off, by closet id or garment id. */ takeOff(id: string): boolean;
  startDrag(id: string, x: number, y: number): void; moveDrag(x: number, y: number, overFigure: boolean): void; /** True when it was worn. False: animate back. */ drop(): boolean; cancelDrag(): void;

  /** A tap on clothes on the mannequin: its category, with that piece forward when it is the user's own. null: unknown garment. */ showWorn(garmentId: string): RackCategory | null;
  /** The user puts a wrong category right. */ setPieceCategory(id: string, c: ClothesCategory): void;
  /** Changes a saved or an unsaved thing. */ patch(id: string, p: Partial<Omit<ClosetItem, "id">>): void;
  setSamples(on: boolean): void; toggleKept(id: string): void;

  /** Try It On: hangs it on the rack without saving and previews it. `worn` is false when it has no shape yet; call select(item.id) when it has. */ tryItem(input: NewClosetItem): { item: ClosetItem; worn: boolean };
  /** Save to Rack. Without an id: the newest try. null: it is saved already. */ saveTry(id?: string): ClosetItem | null;
  discardTry(id: string): void;
  /** Leaves the rack: previews and unsaved things are gone. */ leave(): void;

  styleMe(o?: Pick<TodayOptions, "conditions" | "occasion">): StyleMeAnswer;
  /** Previews a complete outfit. Locked pieces stay. */ preview(items: OutfitItem[]): void;
  /** Save Look: what is seen, preview included. */ saveLook(o?: { name?: string; asNew?: boolean; thumb?: BlobRef }): SavedLook;
}

const catalogue = () => useGarmentStore.getState(), lib = () => useLibrary.getState(), outfit = () => useStudio.getState().outfit.items;
const HISTORY = 30, REST = { selectedId: null, inspecting: false, drag: null } as const;
const isCategory = (v: unknown): v is RackCategory => RACK_CATEGORIES.some((c) => c.id === v);

export const useRackStore = create<RackState>((set, get) => {
  const now = () => get().seen ?? outfit();
  const list = () => rackPieces();
  const show = (items: OutfitItem[]) => {
    const seen = sameClothes(items, outfit()) ? null : items, before = get().seen;
    if (seen === before || (seen && before && sameClothes(seen, before))) return;
    set((s) => ({ seen, past: [...s.past, before].slice(-HISTORY) }));
  };
  /** The piece to bring forward: what is seen on the mannequin, otherwise nothing. */
  const forward = (id: string | null) => { const at = id ? list().findIndex((p) => p.id === id) : -1; set(at < 0 ? { selectedId: null, index: 0 } : { selectedId: id, index: at }); };
  const wornIn = () => { const on = new Set(now().map(idOf)); return list().find((p) => on.has(p.id))?.id ?? null; };
  /** An outfit must not hold a thing that is gone after a reload, so whatever is kept is saved first. */
  const saveUsed = (items: OutfitItem[]) => { for (const t of get().tries) if (items.some((i) => i.closetItemId === t.id)) get().saveTry(t.id); };

  return {
    hydrated: false, category: "shirts", index: 0, ...REST, seen: null, past: [], tries: [], samples: false, kept: [],

    setCategory(category) { if (category === get().category && !get().samples) return; set({ ...REST, category, index: 0, samples: false }); forward(wornIn()); },
    setIndex: (index) => { if (Number.isFinite(index)) set({ index: Math.min(Math.max(0, list().length - 1), Math.max(0, index)) }); },
    setInspecting: (inspecting) => set({ inspecting }),
    select(id) {
      if (id === null) { set({ selectedId: null, inspecting: false }); return true; }
      const pieces = list(), at = pieces.findIndex((p) => p.id === id);
      if (at < 0) return false;
      set({ selectedId: id, index: at });
      const { item } = pieces[at];
      // Pressing what is on already changes nothing, so a colour or fit chosen for it in the studio stays.
      if (item && !now().some((i) => idOf(i) === id)) show(putOn(now(), outfit().find((i) => idOf(i) === id) ?? item, catalogue().byId, outfit()));
      return !!item;
    },
    lead(id) { const x = find(id); if (x) { set({ ...REST, category: rackCategoryOf(x), samples: false }); forward(id); } },
    wear(id) {
      if (id !== undefined && !get().select(id)) return false;
      const { seen } = get();
      if (!seen) return id !== undefined;
      saveUsed(seen);
      const s = useStudio.getState();
      s.commit(); // an unfinished drag elsewhere stays its own undo step
      s.applyItems(seen, { ignoreLocks: true });
      set({ seen: null, past: [] });
      return true;
    },
    cancel: () => set({ seen: null, past: [] }),
    undo() {
      const { past } = get();
      if (past.length) set({ seen: past[past.length - 1], past: past.slice(0, -1) }); else useStudio.getState().undo();
    },
    takeOff(id) {
      const on = now().find((i) => i.closetItemId === id || i.garmentId === id);
      if (on) show(now().filter((i) => i !== on));
      return !!on;
    },
    startDrag(id, x, y) { if (list().some((p) => p.id === id && p.item)) set({ drag: { id, x, y, overFigure: false } }); },
    moveDrag: (x, y, overFigure) => set((s) => (s.drag ? { drag: { ...s.drag, x, y, overFigure } } : s)),
    drop() { const { drag } = get(); set({ drag: null }); return !!drag?.overFigure && get().wear(drag.id); },
    cancelDrag: () => set({ drag: null }),

    showWorn(garmentId) {
      const on = now().find((i) => i.garmentId === garmentId), g = catalogue().byId[garmentId], thing = on?.closetItemId ? find(on.closetItemId) : undefined;
      if (!thing && !g) return null;
      const category = rackCategoryOf(thing ?? g);
      set({ ...REST, category, samples: false }); forward(thing?.id ?? null);
      return category;
    },
    setPieceCategory(id, c) { const x = find(id); if (x) get().patch(id, correctCategory(x, c, catalogue().byId)); },
    patch(id, p) {
      if (get().tries.some((t) => t.id === id)) set((s) => ({ tries: s.tries.map((t) => (t.id === id ? { ...t, ...p, updatedAt: nowIso() } : t)) }));
      else lib().patchClosetItem(id, p);
    },
    setSamples: (samples) => { set({ ...REST, samples, index: 0 }); },
    toggleKept: (id) => set((s) => ({ kept: s.kept.includes(id) ? s.kept.filter((x) => x !== id) : [...s.kept, id] })),

    tryItem(input) {
      const item: ClosetItem = { worn: [], laundry: "clean", favorite: false, ...input, id: newId("own"), createdAt: nowIso() };
      set((s) => ({ ...REST, tries: [item, ...s.tries], category: rackCategoryOf(item), samples: false }));
      return { item, worn: get().select(item.id) };
    },
    saveTry(id) {
      const t = id === undefined ? get().tries[0] : get().tries.find((x) => x.id === id);
      if (!t) return null;
      // The same id, so that a preview or a look with it stays right. Library first: the shape must never be without its thing.
      useLibrary.setState((s) => ({ closet: [t, ...s.closet] }));
      set((s) => ({ tries: s.tries.filter((x) => x.id !== t.id) }));
      return t;
    },
    discardTry(id) {
      set((s) => ({ tries: s.tries.filter((x) => x.id !== id), past: [], selectedId: s.selectedId === id ? null : s.selectedId, ...(s.seen?.some((i) => i.closetItemId === id) ? { seen: null } : {}) }));
    },
    leave: () => set({ ...REST, seen: null, past: [], tries: [], samples: false }),

    styleMe(o = {}) {
      const { wears, preferences, closet } = lib(), current = now(), { kept } = get();
      // Something being tried is not the user's yet, so it joins only when it is kept.
      const tried = get().tries.filter((t) => kept.includes(t.id) || current.some((i) => i.locked && i.closetItemId === t.id));
      return styleMe([...tried, ...closet], catalogue().byId, { ...o, wears, preferences, current, keep: kept });
    },
    preview(items) {
      const { byId } = catalogue(), kept = new Set(get().kept);
      show(applyKeepingLocked(now().map((i) => (i.closetItemId && kept.has(i.closetItemId) && !i.locked ? { ...i, locked: true } : i)), items, byId).map((i) => {
        // "Keep" on the rack is no lock on the outfit.
        const own = now().find((x) => x.closetItemId === i.closetItemId && x.garmentId === i.garmentId);
        return own ?? i;
      }));
    },
    saveLook(o) { get().wear(); return useStudio.getState().save(o); },
  };
});
/** Own things by their id, clothes from the catalogue by the id they have on the sample rack. */
const idOf = (i: OutfitItem) => i.closetItemId ?? samplePieceId(i.garmentId);
const find = (id: string) => useRackStore.getState().tries.find((c) => c.id === id) ?? lib().closet.find((c) => c.id === id);
/** Saved things and the ones being tried. */
export const allThings = (): ClosetItem[] => [...useRackStore.getState().tries, ...lib().closet];

// Undo, a loaded look or a change made elsewhere is a new starting point, so the preview over the old one ends.
useStudio.subscribe((now, before) => { if (now.outfit.items !== before.outfit.items && (useRackStore.getState().seen || useRackStore.getState().past.length)) useRackStore.setState({ seen: null, past: [] }); });

let last: { key: unknown[]; list: RackPiece[] } = { key: [], list: [] };
/** What hangs on the rack, in order. `index` counts through it. The same array while nothing changed. */
export function rackPieces(): RackPiece[] {
  const { category, tries, samples } = useRackStore.getState(), { closet } = lib(), { byId, garments } = catalogue(), key = [category, tries, samples, closet, byId, garments];
  if (key.some((k, i) => k !== last.key[i])) last = { key, list: piecesFor(category, closet, tries, byId, samples ? garments : null) };
  return last.list;
}
export function useRackPieces(): RackPiece[] {
  const category = useRackStore((s) => s.category), tries = useRackStore((s) => s.tries), samples = useRackStore((s) => s.samples), closet = useLibrary((s) => s.closet);
  const byId = useGarmentStore((s) => s.byId), garments = useGarmentStore((s) => s.garments);
  return useMemo(() => piecesFor(category, closet, tries, byId, samples ? garments : null), [category, closet, tries, byId, samples, garments]);
}
/** Closet ids (or sample ids) of everything on the mannequin now, previews included. */
export function useRackWorn(): ReadonlySet<string> {
  const seen = useRackStore((s) => s.seen), items = useStudio((s) => s.outfit.items);
  return useMemo(() => new Set((seen ?? items).map(idOf)), [seen, items]);
}
export const useCanUndo = (): boolean => { const a = useRackStore((s) => s.past.length > 0), b = useStudio((s) => s.past.length > 0); return a || b; };

const saved = z.object({ category: z.custom<RackCategory>(isCategory).catch("shirts") });
export const rackPersistence = persistStore<RackState, { category: RackCategory }>(useRackStore, {
  key: "rack", version: 1, delay: 150, pick: (s) => ({ category: s.category }), restore: (d) => d,
  parse: (raw) => { const r = saved.safeParse(raw); return r.success ? { data: r.data, dropped: 0 } : null; },
});
