"use client";
/**
 * MY WARDROBE. The things and the furniture are saved in the library (`closet`, `layout`); this store only holds what is open,
 * lifted or dragged, plus every action on them. Only wearItem() and undress() change the outfit, one undo step each.
 * Actions that move or remove return a function that puts everything back, for an Undo in the toast.
 */
import { useMemo } from "react";
import { create } from "zustand";
import type { ClosetDrag, ClosetFinish, ClosetItem, ClosetSort, ClosetTarget, ItemStatus, ItemView, LaundryState, Outfit, StorageKind, StorageUnit, WardrobeLayout } from "@/contracts";
import { capacityOf, STORAGE_KINDS } from "@/data/closet-space";
import { arrange, canRemoveUnit, emptyUnit, freeze, homePatch, isStorage, laundryDue, laundryPatch, layoutOf, ownedItem, placeAt, storageKey, suggestUnit, unitsOf, type Arrangement, type ItemPatches } from "@/lib/closet-space";
import { newId, nowIso } from "@/lib/id";
import { itemColor } from "@/lib/outfit";
import { isHidden, isSample } from "@/lib/owned";
import { missingSamples, sampleUnit } from "@/lib/test-closet";
import { useGarmentStore } from "./garments";
import { useLibrary } from "./library";
import { useStudio } from "./studio";
import { useWardrobe } from "./wardrobe";

export type Undo = () => void;
export type NewClosetItem = Parameters<ReturnType<typeof useLibrary.getState>["addClosetItem"]>[0];
export type DropResult = "moved" | "laundry" | "favorite" | "worn" | null;

export interface ClosetSpaceState {
  /** The furniture stands in the studio. */ open: boolean;
  openUnitId: string | null; /** the lifted piece */ focusItemId: string | null; hoverItemId: string | null;
  view: ItemView; side: "front" | "back"; drag: ClosetDrag | null;

  enter(unitId?: string): void; leave(): void;
  /** Open a drawer, door or shelf; null closes it. One at a time. */ setOpen(unitId: string | null): void;
  /** Lift a piece out, null puts it back. */ focus(itemId: string | null): void;
  setHover(itemId: string | null): void;
  /** "mannequin" previews the piece on the user's figure without wearing it. False when it has no 3D shape. */ setView(v: ItemView): boolean;
  setSide(s: "front" | "back"): void;

  startDrag(itemId: string, x: number, y: number): void; moveDrag(x: number, y: number, over: ClosetTarget | null): void;
  /** Does what the target means. null: nothing happened, animate back. */ drop(): DropResult; cancelDrag(): void;

  /** Saves a confirmed thing and puts it away. Without a unit it goes to the suggested one; a chosen unit is remembered for this kind. */ storeItem(item: NewClosetItem, unitId?: string): ClosetItem;
  duplicateItem(itemId: string): ClosetItem | null;
  /** Adds the pieces of data/test-closet.ts that can be worn and are not there yet. `missing`: names of pieces without a 3D shape so far. One undo for all. */
  addTestCloset(): { items: ClosetItem[]; missing: string[]; undo: Undo };
  /** Takes out every test piece and nothing else. */ removeTestCloset(): { count: number; undo: Undo };
  /** Puts the pieces of a look into the wardrobe. `skipped`: already there in that colour. `missing`: garment ids that are not in the catalogue yet. One undo takes back everything, a new drawer included. */
  saveFit(look: Outfit, o: { status: ItemStatus; garmentIds?: string[]; unitId?: string; newDrawer?: string; url?: string }): { items: ClosetItem[]; skipped: ClosetItem[]; missing: string[]; undo: Undo };
  /** In the basket this means laundry, in the favourites it marks the item. */ move(itemId: string, unitId: string, at?: number): Undo;
  toLaundry(itemIds: string | string[]): Undo;
  /** Only ever from a press by the user. Clean things wait in the basket until returnHome. */ setLaundry(itemIds: string | string[], to: LaundryState): Undo;
  /** Back to its own drawer, shelf or hanger, and clean. */ returnHome(itemIds: string | string[]): Undo;
  toggleFavorite(itemId: string): void;

  addUnit(kind: StorageKind, name?: string): StorageUnit;
  renameUnit(unitId: string, name: string): void;
  /** Position among all units. */ reorderUnit(unitId: string, to: number): void;
  /** Things inside move to a fitting place. null: it is the last basket or the last storage. */ removeUnit(unitId: string): Undo | null;
  setSort(unitId: string, sort: ClosetSort): void; setFinish(f: ClosetFinish): void; /** null = off */ setReminder(days: number | null): void;

  /** False when it has no similar 3D shape yet. */ wearItem(itemId: string): boolean;
  /** Take it off. The thing itself never left its place. */ undress(itemId: string): boolean;
}

const lib = () => useLibrary.getState();
const layout = () => layoutOf(lib());
const item = (id: string) => lib().closet.find((c) => c.id === id);
const listOf = (ids: string | string[]) => [...new Set(typeof ids === "string" ? [ids] : ids)];

/** One update for things and furniture together, so no one ever sees half a move. */
export function apply(patches: ItemPatches, next?: Partial<Pick<WardrobeLayout, "finish" | "units" | "remindAfterDays" | "preferred">>): Undo {
  const now = nowIso(), before = new Map<string, ClosetItem>(), old = lib().layout;
  const rows = lib().closet.map((c) => {
    const p = patches[c.id];
    if (!p || !(Object.keys(p) as (keyof typeof p)[]).some((k) => p[k] !== c[k])) return c;
    before.set(c.id, c);
    return { ...c, ...p, updatedAt: now };
  });
  if (!before.size && !next) return () => {};
  useLibrary.setState({ ...(before.size ? { closet: rows } : {}), ...(next ? { layout: { ...layout(), ...next, updatedAt: now } } : {}) });
  return () => {
    const at = nowIso();
    useLibrary.setState((s) => ({
      // Only what this step changed goes back; a name edited in the meantime stays.
      closet: s.closet.map((c) => {
        const was = before.get(c.id);
        return was ? { ...c, ...Object.fromEntries(Object.keys(patches[c.id]).map((k) => [k, was[k as keyof ClosetItem]])), updatedAt: at } : c;
      }),
      ...(next ? { layout: { ...layoutOf(old ? { layout: old } : {}), updatedAt: at } } : {}),
    }));
  };
}
const arrangement = () => arrange(lib().closet, layout());
/** The furniture is about to change, so unplaced things first get the place where they are seen now. */
const relayout = (units: StorageUnit[], extra: ItemPatches = {}) => {
  const patches = freeze(lib().closet, layout());
  for (const [id, p] of Object.entries(extra)) patches[id] = { ...patches[id], ...p };
  return apply(patches, { units: units.map((u, order) => ({ ...u, order })) });
};
const clearPreview = () => { if (useWardrobe.getState().preview) useWardrobe.getState().setPreview(null); };
const REST = { openUnitId: null, focusItemId: null, hoverItemId: null, view: "flat", side: "front", drag: null } as const;

export const useClosetSpace = create<ClosetSpaceState>((set, get) => {
  const each = (ids: string | string[], f: (c: ClosetItem, a: Arrangement, now: string) => ItemPatches[string]): Undo => {
    const patches: ItemPatches = {}, now = nowIso(), draft = [...lib().closet];
    // One after another, so that each takes the next free spot.
    for (const id of listOf(ids)) {
      const n = draft.findIndex((c) => c.id === id);
      if (n < 0) continue;
      patches[id] = f(draft[n], arrange(draft, layout()), now);
      draft[n] = { ...draft[n], ...patches[id] };
    }
    return apply(patches);
  };
  return {
    open: false, ...REST,
    enter: (unitId) => set({ ...REST, open: true, openUnitId: unitId ?? null }),
    leave() { clearPreview(); set({ ...REST, open: false }); },
    setOpen(openUnitId) { if (openUnitId === get().openUnitId) return; clearPreview(); set({ openUnitId, focusItemId: null, hoverItemId: null, view: "flat", side: "front" }); },
    focus(focusItemId) { if (focusItemId === get().focusItemId) return; clearPreview(); set({ focusItemId, view: "flat", side: "front" }); },
    setHover: (hoverItemId) => { if (hoverItemId !== get().hoverItemId) set({ hoverItemId }); },
    setView(view) {
      const c = item(get().focusItemId ?? "");
      if (view === "mannequin") {
        const worn = c && ownedItem(c, useGarmentStore.getState().byId, useStudio.getState().body);
        if (!worn) return false;
        useWardrobe.getState().setPreview(worn);
      } else clearPreview();
      set({ view });
      return true;
    },
    setSide: (side) => set({ side }),

    startDrag(itemId, x, y) { if (item(itemId)) set({ drag: { itemId, x, y, over: null } }); },
    moveDrag: (x, y, over) => set((s) => (s.drag ? { drag: { ...s.drag, x, y, over } } : s)),
    drop() {
      const { drag } = get();
      set({ drag: null });
      if (!drag?.over) return null;
      const { over, itemId } = drag;
      if (over.kind === "mannequin") return get().wearItem(itemId) ? "worn" : null;
      const unit = layout().units.find((u) => u.id === over.unitId);
      if (!unit || !item(itemId)) return null;
      if (unit.kind === "favorites" && item(itemId)?.favorite) return null;
      get().move(itemId, unit.id, over.at);
      return unit.kind === "basket" ? "laundry" : unit.kind === "favorites" ? "favorite" : "moved";
    },
    cancelDrag: () => set({ drag: null }),

    storeItem(input, unitId) {
      const chosen = layout().units.find((u) => u.id === unitId), to = chosen ?? suggestUnit(input, layout()), c = lib().addClosetItem(input);
      if (to) get().move(c.id, to.id);
      // Things without a place follow the suggestion, so they get theirs before the suggestion changes.
      if (chosen && isStorage(chosen) && layout().preferred?.[storageKey(c)] !== chosen.id) apply(freeze(lib().closet, layout()), { preferred: { ...layout().preferred, [storageKey(c)]: chosen.id } });
      return item(c.id) ?? c;
    },
    duplicateItem(id) {
      const c = item(id);
      if (!c) return null;
      const a = arrangement(), unitId = a.homeOf[id];
      const copy = lib().addClosetItem({ ...c, name: `${c.name} copy`, worn: [], laundry: "clean", favorite: false, place: undefined, home: undefined, laundryAt: undefined });
      const at = a.in[unitId]?.findIndex((x) => x.id === id) ?? -1;
      if (unitId) get().move(copy.id, unitId, at < 0 ? undefined : at + 1);
      return item(copy.id) ?? copy;
    },
    addTestCloset() {
      const { items: todo, missing } = missingSamples(lib().closet, useGarmentStore.getState().byId), ids: string[] = [];
      for (const x of todo) {
        const c = lib().addClosetItem(x), to = sampleUnit(c, layout());
        ids.push(c.id);
        if (to) get().move(c.id, to.id);
      }
      return { items: ids.flatMap((id) => item(id) ?? []), missing, undo: () => { lib().removeClosetItems(ids); } };
    },
    removeTestCloset() {
      const ids = lib().closet.filter(isSample).map((c) => c.id);
      if (ids.includes(get().focusItemId ?? "")) get().focus(null);
      return { count: ids.length, undo: lib().removeClosetItems(ids) };
    },
    saveFit(look, { status, garmentIds, unitId, newDrawer, url }) {
      const { byId } = useGarmentStore.getState(), items: ClosetItem[] = [], skipped: ClosetItem[] = [], missing: string[] = [], now = nowIso();
      const todo: NewClosetItem[] = [];
      for (const i of look.items.filter((x) => !garmentIds || garmentIds.includes(x.garmentId))) {
        const g = byId[i.garmentId], color = itemColor(i, g).hex;
        if (!g) { missing.push(i.garmentId); continue; }
        const there = lib().closet.find((c) => !isHidden(c) && !isSample(c) && c.garmentId === g.id && c.colors[0]?.toLowerCase() === color.toLowerCase());
        if (there) { skipped.push(there); continue; }
        todo.push({
          name: g.name, slot: g.slot, type: g.type, colors: [color], season: [], occasions: look.occasions, garmentId: g.id, fabric: i.fabric, fit: i.fit, status, ...(i.size ? { size: i.size } : {}),
          ...(url || status !== "owned" ? { product: { ...(url ? { url } : {}), currency: "PHP", prices: [], variants: [], sizes: [], images: [], sources: {}, importedAt: now, history: [{ status, at: now }] } } : {}),
        });
      }
      const drawer = todo.length && newDrawer?.trim() ? get().addUnit("drawer", newDrawer) : null, to = drawer?.id ?? unitId, remembered = layout().preferred;
      for (const x of todo) items.push(get().storeItem(x, to));
      // Where a whole outfit was put says nothing about where shirts usually go.
      if (layout().preferred !== remembered) apply({}, { preferred: remembered });
      return { items, skipped, missing, undo: () => {
        lib().removeClosetItems(items.map((x) => x.id));
        if (drawer && !arrangement().in[drawer.id]?.length) get().removeUnit(drawer.id);
      } };
    },
    move(id, unitId, at) {
      const c = item(id), unit = layout().units.find((u) => u.id === unitId);
      if (!c || !unit) return () => {};
      if (unit.kind === "basket") return get().toLaundry(id);
      if (unit.kind === "favorites") return apply({ [id]: { favorite: true } });
      const a = arrangement(), patches = placeAt(a, id, unitId, at);
      // Taken out of the basket and put away by hand: the user says that it is clean.
      if (a.units.find((u) => u.id === a.unitOf[id])?.kind === "basket" && c.laundry !== "clean") patches[id] = { ...patches[id], laundry: "clean", laundryAt: nowIso() };
      const custom = !!unit.sort && unit.sort !== "manual" && at !== undefined;
      return apply(patches, custom ? { units: layout().units.map((u) => (u.id === unitId ? { ...u, sort: "manual" } : u)) } : undefined);
    },
    toLaundry: (ids) => get().setLaundry(ids, "laundry"),
    setLaundry: (ids, to) => each(ids, (c, a, now) => laundryPatch(c, to, a, now)),
    returnHome: (ids) => each(ids, (c, a, now) => homePatch(c, a, now)),
    toggleFavorite(id) { const c = item(id); if (c) apply({ [id]: { favorite: !c.favorite } }); },

    addUnit(kind, name) {
      const units = unitsOf(layout()), same = units.filter((u) => u.kind === kind).length;
      const u: StorageUnit = { id: newId("unit"), kind, name: name?.trim().slice(0, 300) || `${STORAGE_KINDS.find((k) => k.id === kind)?.name ?? "Unit"} ${String(same + 1).padStart(2, "0")}`, order: units.length, capacity: capacityOf(kind) };
      // Next to its own kind, so drawers stay one chest.
      const last = units.reduce((n, x, i) => (x.kind === kind ? i : n), units.length - 1);
      relayout([...units.slice(0, last + 1), u, ...units.slice(last + 1)]);
      return u;
    },
    renameUnit(id, name) { const n = name.trim().slice(0, 300); if (n) relayout(unitsOf(layout()).map((u) => (u.id === id ? { ...u, name: n } : u))); },
    reorderUnit(id, to) {
      const units = unitsOf(layout()), from = units.findIndex((u) => u.id === id);
      if (from < 0 || from === to) return;
      const [u] = units.splice(from, 1);
      units.splice(Math.max(0, Math.min(units.length, to)), 0, u);
      relayout(units);
    },
    removeUnit(id) {
      const l = layout();
      if (!canRemoveUnit(l, id)) return null;
      const placed = freeze(lib().closet, l), closet = lib().closet.map((c) => ({ ...c, ...placed[c.id] }));
      if (get().openUnitId === id) get().setOpen(null);
      return relayout(unitsOf(l).filter((u) => u.id !== id), emptyUnit(closet, l, id));
    },
    setSort: (id, sort) => { apply({}, { units: layout().units.map((u) => (u.id === id ? { ...u, sort } : u)) }); },
    setFinish: (finish) => { apply({}, { finish }); },
    setReminder: (days) => { apply({}, { remindAfterDays: days === null ? null : Math.max(1, Math.min(60, Math.round(days))) }); },

    wearItem(id) {
      const c = item(id), { byId } = useGarmentStore.getState(), worn = c && ownedItem(c, byId, useStudio.getState().body);
      if (!worn) return false;
      const s = useStudio.getState();
      s.commit(); // an unfinished drag elsewhere stays its own undo step
      s.wear(byId[worn.garmentId], worn);
      clearPreview();
      return true;
    },
    undress(id) {
      const s = useStudio.getState(), on = s.outfit.items.find((i) => i.closetItemId === id);
      if (!on) return false;
      s.commit();
      s.remove(on.garmentId);
      return true;
    },
  };
});

export function useLayout(): WardrobeLayout { return layoutOf({ layout: useLibrary((s) => s.layout) }); }
/** What is where, in drawing order. Updates with every move, sort and laundry change. */
export function useArrangement(): Arrangement {
  const closet = useLibrary((s) => s.closet), l = useLayout();
  return useMemo(() => arrange(closet, l), [closet, l]);
}
/** The same, outside React. */
export const currentArrangement = arrangement;
/** Ids of the owned things on the mannequin. */
export function useWearing(): ReadonlySet<string> {
  const items = useStudio((s) => s.outfit.items);
  return useMemo(() => new Set(items.flatMap((i) => i.closetItemId ?? [])), [items]);
}
/** Things to be reminded of. Empty unless the user turned reminders on. */
export function useLaundryDue(): ClosetItem[] {
  const closet = useLibrary((s) => s.closet), l = useLayout();
  return useMemo(() => laundryDue(closet, l), [closet, l]);
}
