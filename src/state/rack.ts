"use client";
/**
 * THE RACK (docs/RACK_PLAN.md): choose, browse, wear. Works by ClosetItem id, because two things may share one 3D shape.
 * A press on a piece wears it at once: select() changes the outfit, one undo step each, and it is kept like every other change of the outfit.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { z } from "zod";
import type { BlobRef, ClosetItem, ClothesCategory, OutfitItem, RackCategory, RackPiece, SavedLook } from "@/contracts";
import { RACK_CATEGORIES } from "@/data/rack";
import { newId, nowIso } from "@/lib/id";
import { applyKeepingLocked } from "@/lib/outfit";
import { correctCategory, isDress, putOn, rackCategoryOf, rackPieces as piecesFor, sameClothes, samplePieceId, viewFor } from "@/lib/rack";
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
  /** New things that are not saved. They live until leave() or a reload. */ tries: ClosetItem[];
  /** The rack shows FORME's sample clothes instead of the user's own. */ samples: boolean;
  /** Pieces that Style Me keeps, by closet id. */ kept: string[];

  /** Swaps the rack only. Brings the piece worn in that category forward. */ setCategory(c: RackCategory): void;
  setIndex(n: number): void; setInspecting(v: boolean): void;
  /** Bring forward and wear at once; false when it has no 3D shape yet. null: nothing is selected, the outfit stays. */ select(id: string | null): boolean;
  /** Pressed before its shape was made from the photo: it goes on when that is done, unless another piece is pressed first. */ waiting: string | null;
  /** Its category, with this piece in front, and nothing is put on. */ lead(id: string): void;
  /** Take a worn piece off, by closet id or garment id. */ takeOff(id: string): boolean;
  startDrag(id: string, x: number, y: number): void; moveDrag(x: number, y: number, overFigure: boolean): void; /** True when it was worn. False: animate back. */ drop(): boolean; cancelDrag(): void;

  /** A tap on clothes on the mannequin: its category, with that piece forward when it is the user's own. null: unknown garment. */ showWorn(garmentId: string): RackCategory | null;
  /** The user puts a wrong category right. */ setPieceCategory(id: string, c: ClothesCategory): void;
  /** Changes a saved or an unsaved thing. */ patch(id: string, p: Partial<Omit<ClosetItem, "id">>): void;
  setSamples(on: boolean): void; toggleKept(id: string): void;

  /** Hangs it on the rack without saving it. Wearing it saves it. */ tryItem(input: NewClosetItem): ClosetItem;
  /** Save to Rack. Without an id: the newest try. null: it is saved already. */ saveTry(id?: string): ClosetItem | null;
  discardTry(id: string): void;
  /** Leaves the rack: unsaved things are gone. */ leave(): void;

  styleMe(o?: Pick<TodayOptions, "conditions" | "occasion">): StyleMeAnswer;
  /** Wears a complete outfit. Locked and kept pieces stay. */ wearAll(items: OutfitItem[]): void;
  /** Save Look: what the mannequin wears. */ saveLook(o?: { name?: string; asNew?: boolean; thumb?: BlobRef }): SavedLook;
}

const catalogue = () => useGarmentStore.getState(), lib = () => useLibrary.getState(), outfit = () => useStudio.getState().outfit.items;
const REST = { selectedId: null, inspecting: false, drag: null } as const;
const isCategory = (v: unknown): v is RackCategory => RACK_CATEGORIES.some((c) => c.id === v);

export const useRackStore = create<RackState>((set, get) => {
  const list = () => rackPieces();
  /** The mannequin wears exactly this. One undo step. */
  const dress = (items: OutfitItem[]) => {
    if (sameClothes(items, outfit())) return;
    saveUsed(items);
    const s = useStudio.getState();
    s.commit(); // an unfinished drag elsewhere stays its own undo step
    s.applyItems(items, { ignoreLocks: true });
  };
  /** A dress pushed trousers and shirt aside: they return from the last outfit without one. */
  const before = () => { const { byId } = catalogue(); return outfit().some((i) => isDress(byId[i.garmentId])) ? useStudio.getState().past.findLast((d) => !d.outfit.items.some((i) => isDress(byId[i.garmentId])))?.outfit.items : undefined; };
  /** The piece to bring forward: what is seen on the mannequin, otherwise nothing. */
  const forward = (id: string | null) => { const at = id ? list().findIndex((p) => p.id === id) : -1; set(at < 0 ? { selectedId: null, index: 0 } : { selectedId: id, index: at }); };
  const wornIn = () => { const on = new Set(outfit().map(idOf)); return list().find((p) => on.has(p.id))?.id ?? null; };
  /** An outfit must not hold a thing that is gone after a reload, so whatever is kept is saved first. */
  const saveUsed = (items: OutfitItem[]) => { for (const t of get().tries) if (items.some((i) => i.closetItemId === t.id)) get().saveTry(t.id); };

  return {
    hydrated: false, category: "shirts", index: 0, ...REST, waiting: null, tries: [], samples: false, kept: [],

    setCategory(category) { if (category === get().category && !get().samples) return; set({ ...REST, category, index: 0, samples: false }); forward(wornIn()); },
    setIndex: (index) => { if (Number.isFinite(index)) set({ index: Math.min(Math.max(0, list().length - 1), Math.max(0, index)) }); },
    setInspecting: (inspecting) => set({ inspecting }),
    select(id) {
      if (id === null) { set({ selectedId: null, inspecting: false }); return true; }
      const pieces = list(), at = pieces.findIndex((p) => p.id === id);
      if (at < 0) return false;
      set({ selectedId: id, index: at, waiting: null });
      const { item, garment, thing } = pieces[at];
      // Until the points are found nobody knows whether this photo gives a shape. The clothes that are on stay on.
      if (garment?.photo && !thing?.photoMarks?.front) { set({ waiting: id }); return false; }
      // Pressing what is on already changes nothing, so a colour or fit chosen for it in the studio stays.
      if (item && !isWorn(id)) dress(putOn(outfit(), item, catalogue().byId, before()));
      return !!item;
    },
    lead(id) { const x = find(id); if (x) { set({ ...REST, category: viewFor(rackCategoryOf(x), get().category), samples: false }); forward(id); set({ selectedId: null }); } },
    takeOff(id) {
      set({ waiting: null });
      const on = outfit().find((i) => i.closetItemId === id || i.garmentId === id);
      if (on) dress(outfit().filter((i) => i !== on));
      return !!on;
    },
    startDrag(id, x, y) { if (list().some((p) => p.id === id && p.item)) set({ drag: { id, x, y, overFigure: false } }); },
    moveDrag: (x, y, overFigure) => set((s) => (s.drag ? { drag: { ...s.drag, x, y, overFigure } } : s)),
    drop() { const { drag } = get(); set({ drag: null }); return !!drag?.overFigure && get().select(drag.id); },
    cancelDrag: () => set({ drag: null }),

    showWorn(garmentId) {
      const on = outfit().find((i) => i.garmentId === garmentId), g = catalogue().byId[garmentId], thing = on?.closetItemId ? find(on.closetItemId) : undefined;
      if (!thing && !g) return null;
      const category = viewFor(rackCategoryOf(thing ?? g), get().category);
      set({ ...REST, category, samples: false }); forward(thing?.id ?? null);
      return category;
    },
    setPieceCategory(id, c) { const x = find(id); if (x) get().patch(id, correctCategory(x, c, catalogue().byId)); },
    patch(id, p) {
      if (get().tries.some((t) => t.id === id)) set((s) => ({ tries: s.tries.map((t) => (t.id === id ? { ...t, ...p, updatedAt: nowIso() } : t)) }));
      else lib().patchClosetItem(id, p);
      if (p.photoMarks?.front && get().waiting === id) get().select(id);
    },
    setSamples: (samples) => { set({ ...REST, samples, index: 0 }); },
    toggleKept: (id) => set((s) => ({ kept: s.kept.includes(id) ? s.kept.filter((x) => x !== id) : [...s.kept, id] })),

    tryItem(input) {
      const item: ClosetItem = { worn: [], laundry: "clean", favorite: false, ...input, id: newId("own"), createdAt: nowIso() };
      set((s) => ({ tries: [item, ...s.tries] }));
      get().lead(item.id);
      return item;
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
      set((s) => ({ tries: s.tries.filter((x) => x.id !== id), selectedId: s.selectedId === id ? null : s.selectedId }));
    },
    leave: () => set({ ...REST, tries: [], samples: false }),

    styleMe(o = {}) {
      const { wears, preferences, closet } = lib(), current = outfit(), { kept } = get();
      // Something being tried is not the user's yet, so it joins only when it is kept.
      const tried = get().tries.filter((t) => kept.includes(t.id) || current.some((i) => i.locked && i.closetItemId === t.id));
      return styleMe([...tried, ...closet], catalogue().byId, { ...o, wears, preferences, current, keep: kept });
    },
    wearAll(items) {
      const { byId } = catalogue(), kept = new Set(get().kept);
      dress(applyKeepingLocked(outfit().map((i) => (i.closetItemId && kept.has(i.closetItemId) && !i.locked ? { ...i, locked: true } : i)), items, byId).map((i) => {
        // "Keep" on the rack is no lock on the outfit.
        const own = outfit().find((x) => x.closetItemId === i.closetItemId && x.garmentId === i.garmentId);
        return own ?? i;
      }));
    },
    saveLook: (o) => useStudio.getState().save(o),
  };
});
/** Own things by their id, clothes from the catalogue by the id they have on the sample rack. */
const idOf = (i: OutfitItem) => i.closetItemId ?? samplePieceId(i.garmentId);
const find = (id: string) => useRackStore.getState().tries.find((c) => c.id === id) ?? lib().closet.find((c) => c.id === id);
/** Saved things and the ones being tried. */
export const allThings = (): ClosetItem[] => [...useRackStore.getState().tries, ...lib().closet];

/** By closet id, or the id on the sample rack. */
export const isWorn = (id: string): boolean => outfit().some((i) => idOf(i) === id);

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
/** Closet ids (or sample ids) of everything on the mannequin now. */
export function useRackWorn(): ReadonlySet<string> {
  const items = useStudio((s) => s.outfit.items);
  return useMemo(() => new Set(items.map(idOf)), [items]);
}
export const useCanUndo = (): boolean => useStudio((s) => s.past.length > 0);

const saved = z.object({ category: z.custom<RackCategory>(isCategory).catch("shirts") });
export const rackPersistence = persistStore<RackState, { category: RackCategory }>(useRackStore, {
  key: "rack", version: 1, delay: 150, pick: (s) => ({ category: s.category }), restore: (d) => d,
  parse: (raw) => { const r = saved.safeParse(raw); return r.success ? { data: r.data, dropped: 0 } : null; },
});
