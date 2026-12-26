"use client";
import { create } from "zustand";
import type {
  BlobRef, BodyProfile, CalendarEntry, ClosetItem, Collection, LibraryData, OnboardingProgress, OnboardingStep, Outfit, SavedLook, StylePreferences, TasteEvent, WearEvent, WishlistItem,
} from "@/contracts";
import { builtInLook, STARTER_LOOKS } from "@/data/looks";
import { localDay, newId, nowIso } from "@/lib/id";
import { mergeLibrary } from "@/lib/merge";
import { deleteBlob, pruneBlobs } from "./blobs";
import { persistStore } from "./persist";
import { emptyLibrary, parseLibrary } from "./schema";

type New<T extends { id: string }, Auto extends keyof T = never> = Omit<T, "id" | "createdAt" | "updatedAt" | Auto> & Partial<Pick<T, Auto>>;
type ListKey = "looks" | "collections" | "closet" | "wishlist" | "calendar" | "wears" | "profiles";

export interface LibraryState extends LibraryData {
  hydrated: boolean;
  /** Insert, or replace the look with the same id. */ putLook(look: SavedLook): void;
  patchLook(id: string, patch: Partial<Omit<SavedLook, "id">>): void;
  duplicateLook(id: string): SavedLook | null;
  /** Each remove returns a function that puts everything back, for an Undo in the toast. */
  removeLook(id: string): () => void;
  addCollection(name: string, lookIds?: string[], note?: string): Collection;
  patchCollection(id: string, patch: Partial<Pick<Collection, "name" | "note" | "coverLookId" | "cover">>): void;
  removeCollection(id: string): () => void;
  /** Adds when absent, removes when present. */ toggleInCollection(id: string, lookId: string): void;
  moveInCollection(id: string, from: number, to: number): void;
  moveCollection(from: number, to: number): void;
  addClosetItem(item: New<ClosetItem, "worn" | "laundry" | "favorite">): ClosetItem;
  patchClosetItem(id: string, patch: Partial<Omit<ClosetItem, "id">>): void;
  removeClosetItem(id: string): () => void;
  /** Several at once, with one undo for all. */ removeClosetItems(ids: string[]): () => void;
  addWish(item: New<WishlistItem, "bought">): WishlistItem;
  patchWish(id: string, patch: Partial<Omit<WishlistItem, "id">>): void;
  removeWish(id: string): () => void;
  /** date: YYYY-MM-DD */ plan(date: string, lookId: string, extra?: Pick<CalendarEntry, "occasion" | "note">): CalendarEntry;
  patchPlan(id: string, patch: Partial<Omit<CalendarEntry, "id">>): void;
  removePlan(id: string): () => void;
  /** Records that an outfit was really worn: wear history and closet counters. Worn today also turns clean things into "worn". */
  logWear(o: { outfit?: Outfit; closetItemIds?: string[]; date?: string }): WearEvent;
  removeWear(id: string): void;
  putProfile(p: BodyProfile): void;
  addProfile(name: string, from: BodyProfile): BodyProfile;
  /** The last profile cannot be removed. */ removeProfile(id: string): void;
  setActiveProfile(id: string): void;
  setPreferences(p: Partial<StylePreferences>): void;
  /** Signup. The runway look is only a hint. Starting again keeps the step. */ beginOnboarding(lookId?: string): void;
  /** Answered or skipped: the next step is opened. The answers themselves go to the body and the preferences. */ passStep(step: OnboardingStep, skipped?: boolean): void;
  /** Back, or straight to a step. */ openStep(step: OnboardingStep): void; finishOnboarding(): void;
  /** Forgets everything learned so far; saved looks stay. */ resetStyle(): void;
  like(o: Outfit): void; dismiss(o: Outfit): void; clearTaste(lookId: string): void;
  /** Combine with an account or an export file. */ merge(data: LibraryData): void;
  replaceAll(data: LibraryData): void;
}
/** True where the library starts empty and has nothing worth migrating. */
export const libraryIsEmpty = (d: LibraryData) =>
  !d.looks.length && !d.closet.length && !d.collections.length && !d.wishlist.length && !d.calendar.length && d.profiles.every((p) => p.updatedAt.startsWith("1970"));

const move = <T>(list: T[], from: number, to: number): T[] => {
  if (from === to || !(from in list)) return list;
  const out = [...list], [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, x);
  return out;
};

export const useLibrary = create<LibraryState>((set, get) => {
  const touch = <K extends ListKey>(k: K, id: string, patch: object) =>
    set((s) => ({ [k]: (s[k] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch, updatedAt: nowIso() } : r)) }) as Partial<LibraryState>);
  function remove(k: ListKey, id: string): () => void {
    const list = get()[k] as { id: string }[], at = list.findIndex((r) => r.id === id);
    if (at < 0) return () => {};
    const row = list[at];
    set((s) => ({ [k]: (s[k] as { id: string }[]).filter((r) => r.id !== id), deleted: { ...s.deleted, [id]: nowIso() } }) as Partial<LibraryState>);
    return () => set((s) => {
      const now = s[k] as { id: string }[];
      if (now.some((r) => r.id === id)) return s;
      const deleted = { ...s.deleted }, back = [...now];
      delete deleted[id];
      // Wear events have no updatedAt; everything else gets a fresh one so the deletion does not win elsewhere.
      back.splice(at, 0, k === "wears" ? row : { ...row, updatedAt: nowIso() } as { id: string });
      return { [k]: back, deleted } as Partial<LibraryState>;
    });
  }
  const taste = (key: "liked" | "dismissed", other: "liked" | "dismissed", o: Outfit) => set((s) => {
    const e: TasteEvent = { lookId: o.id, at: nowIso(), outfit: o };
    return { [key]: [...s[key].filter((x) => x.lookId !== o.id), e].slice(-500), [other]: s[other].filter((x) => x.lookId !== o.id) } as Partial<LibraryState>;
  });

  const onboard = (f: (o: OnboardingProgress) => OnboardingProgress) => set((s) => ({ onboarding: { ...f(s.onboarding ?? { step: 1, updatedAt: "" }), updatedAt: nowIso() } }));

  return {
    ...emptyLibrary(), hydrated: false,
    putLook: (look) => set((s) => ({ looks: s.looks.some((l) => l.id === look.id) ? s.looks.map((l) => (l.id === look.id ? look : l)) : [look, ...s.looks] })),
    patchLook: (id, p) => touch("looks", id, p),
    duplicateLook(id) {
      const src = get().looks.find((l) => l.id === id);
      if (!src) return null;
      const now = nowIso();
      const copy: SavedLook = { ...src, id: newId("look"), number: nextLookNumber(get().looks), name: `${src.name} copy`, favorite: false, createdAt: now, updatedAt: now };
      get().putLook(copy);
      return copy;
    },
    removeLook: (id) => remove("looks", id),
    addCollection(name, lookIds = [], note) {
      const now = nowIso();
      const c: Collection = { id: newId("col"), name: name.trim() || "Untitled", lookIds, createdAt: now, updatedAt: now, ...(note ? { note } : {}) };
      set((s) => ({ collections: [...s.collections, c] }));
      return c;
    },
    patchCollection: (id, p) => touch("collections", id, p),
    removeCollection: (id) => remove("collections", id),
    toggleInCollection(id, lookId) {
      const c = get().collections.find((x) => x.id === id);
      if (!c) return;
      const has = c.lookIds.includes(lookId);
      touch("collections", id, { lookIds: has ? c.lookIds.filter((x) => x !== lookId) : [...c.lookIds, lookId], ...(has && c.coverLookId === lookId ? { coverLookId: undefined } : {}) });
    },
    moveInCollection(id, from, to) {
      const c = get().collections.find((x) => x.id === id);
      if (c) touch("collections", id, { lookIds: move(c.lookIds, from, to) });
    },
    moveCollection: (from, to) => set((s) => ({ collections: move(s.collections, from, to) })),
    addClosetItem(item) {
      const c: ClosetItem = { worn: [], laundry: "clean", favorite: false, ...item, id: newId("own"), createdAt: nowIso() };
      set((s) => ({ closet: [c, ...s.closet] }));
      return c;
    },
    patchClosetItem: (id, p) => touch("closet", id, p),
    removeClosetItem: (id) => remove("closet", id),
    removeClosetItems(ids) {
      const gone = new Set(ids), back = get().closet.map((row, at) => ({ row, at })).filter((x) => gone.has(x.row.id)), now = nowIso();
      if (!back.length) return () => {};
      set((s) => ({ closet: s.closet.filter((c) => !gone.has(c.id)), deleted: { ...s.deleted, ...Object.fromEntries(back.map((x) => [x.row.id, now])) } }));
      return () => set((s) => {
        const closet = [...s.closet], updatedAt = nowIso(), deleted = { ...s.deleted };
        // From the front, so that each index is right again when its turn comes.
        for (const { row, at } of back) { delete deleted[row.id]; if (!closet.some((c) => c.id === row.id)) closet.splice(at, 0, { ...row, updatedAt }); }
        return { closet, deleted };
      });
    },
    addWish(item) {
      const w: WishlistItem = { bought: false, ...item, id: newId("wish"), createdAt: nowIso() };
      set((s) => ({ wishlist: [w, ...s.wishlist] }));
      return w;
    },
    patchWish: (id, p) => touch("wishlist", id, p),
    removeWish: (id) => remove("wishlist", id),
    plan(date, lookId, extra) {
      const e: CalendarEntry = { ...extra, id: newId("cal"), date, lookId, worn: false, updatedAt: nowIso() };
      set((s) => ({ calendar: [...s.calendar, e] }));
      return e;
    },
    patchPlan: (id, p) => touch("calendar", id, p),
    removePlan: (id) => remove("calendar", id),
    logWear({ outfit, closetItemIds = [], date = localDay() }) {
      const owned = [...new Set([...closetItemIds, ...(outfit?.items.flatMap((i) => (i.closetItemId ? [i.closetItemId] : [])) ?? [])])];
      const e: WearEvent = {
        id: newId("wear"), date, closetItemIds: owned, garmentIds: outfit?.items.map((i) => i.garmentId) ?? [], createdAt: nowIso(), ...(outfit ? { lookId: outfit.id } : {}),
      };
      set((s) => ({
        wears: [...s.wears, e],
        // Filling in an earlier day says nothing about today: it may have been washed since. And what is in the basket stays there.
        closet: s.closet.map((c) => (owned.includes(c.id) ? { ...c, worn: [...c.worn, date].sort(), ...(c.laundry === "clean" && date >= localDay() ? { laundry: "worn" as const, laundryAt: nowIso() } : {}), updatedAt: nowIso() } : c)),
        calendar: s.calendar.map((c) => (outfit && c.lookId === outfit.id && c.date === date ? { ...c, worn: true, updatedAt: nowIso() } : c)),
      }));
      return e;
    },
    removeWear(id) {
      const e = get().wears.find((w) => w.id === id);
      if (!e) return;
      remove("wears", id);
      set((s) => ({
        closet: s.closet.map((c) => {
          const at = e.closetItemIds.includes(c.id) ? c.worn.indexOf(e.date) : -1;
          return at < 0 ? c : { ...c, worn: c.worn.filter((_, n) => n !== at), updatedAt: nowIso() };
        }),
      }));
    },
    putProfile: (p) => set((s) => ({ profiles: s.profiles.some((x) => x.id === p.id) ? s.profiles.map((x) => (x.id === p.id ? p : x)) : [...s.profiles, p] })),
    addProfile(name, from) {
      // Looks belong to the body they were linked to.
      const p: BodyProfile = { ...from, lookIds: undefined, id: newId("body"), name: name.trim() || "Untitled", updatedAt: nowIso() };
      set((s) => ({ profiles: [...s.profiles, p], activeProfileId: p.id }));
      return p;
    },
    removeProfile(id) {
      if (get().profiles.length < 2) return;
      remove("profiles", id);
      set((s) => ({ activeProfileId: s.activeProfileId === id ? s.profiles[0].id : s.activeProfileId }));
    },
    setActiveProfile: (id) => { if (get().profiles.some((p) => p.id === id)) set({ activeProfileId: id }); },
    setPreferences: (p) => set((s) => ({ preferences: { ...s.preferences, ...p } })),
    beginOnboarding: (lookId) => onboard((o) => ({ ...o, ...(lookId ? { lookId } : {}) })),
    passStep: (step, skipped = false) => onboard((o) => ({ ...o, step: Math.min(6, step + 1) as OnboardingStep, skipped: [...(o.skipped ?? []).filter((n) => n !== step), ...(skipped ? [step] : [])].sort() })),
    openStep: (step) => onboard((o) => ({ ...o, step })),
    finishOnboarding: () => onboard((o) => ({ ...o, doneAt: o.doneAt ?? nowIso() })),
    resetStyle: () => set({ preferences: { ...emptyLibrary().preferences, resetAt: nowIso() }, liked: [], dismissed: [] }),
    like: (o) => taste("liked", "dismissed", o),
    dismiss: (o) => taste("dismissed", "liked", o),
    clearTaste: (id) => set((s) => ({ liked: s.liked.filter((e) => e.lookId !== id), dismissed: s.dismissed.filter((e) => e.lookId !== id) })),
    merge: (data) => set((s) => mergeLibrary(pickLibrary(s), data)),
    replaceAll: (data) => set({ ...data, layout: data.layout, onboarding: data.onboarding }),
  };
});

export const pickLibrary = (s: LibraryState): LibraryData => ({
  looks: s.looks, collections: s.collections, closet: s.closet, wishlist: s.wishlist, calendar: s.calendar, wears: s.wears, profiles: s.profiles,
  activeProfileId: s.activeProfileId, preferences: s.preferences, liked: s.liked, dismissed: s.dismissed, deleted: s.deleted, layout: s.layout, onboarding: s.onboarding,
});
export const nextLookNumber = (looks: { number: number }[]) => Math.max(STARTER_LOOKS.length, ...looks.map((l) => l.number)) + 1;
/** A saved look or a starter look. */
export const findLook = (looks: SavedLook[], id: string): Outfit | SavedLook | undefined => looks.find((l) => l.id === id) ?? builtInLook(id);

export const libraryPersistence = persistStore<LibraryState, LibraryData>(useLibrary, {
  // 2: six laundry states and the furniture. Nothing to convert, but a tab with the old version would drop what it does not know, so it must stop writing.
  // 3: the model, more measures and shapes of a body, chosen styles, more rack categories. Again nothing to convert: lib/body.ts reads older bodies as they are.
  key: "library", version: 3, pick: pickLibrary, parse: parseLibrary, restore: (d) => d, merge: mergeLibrary, share: true,
});

/** Every picture one thing points at. */
export const picturesOfItem = (c: Partial<ClosetItem>): (BlobRef | undefined)[] => [
  c.image, c.original, c.print?.image, ...Object.values(c.photos ?? {}), c.photoCloth?.atlas, ...(c.product?.images ?? []), ...(c.product?.variants.flatMap((v) => [v.image, v.print?.image]) ?? []),
];
/** Every image the library still points at. */
export function usedBlobKeys(d: LibraryData): Set<string> {
  const refs: (BlobRef | undefined)[] = [...d.looks.map((l) => l.thumb), ...d.closet.flatMap(picturesOfItem), ...d.collections.map((c) => c.cover)];
  return new Set(refs.flatMap((r) => (r?.kind === "idb" ? [r.key] : [])));
}
/** Remove deleted photos for good. Run once at startup, when no Undo can bring them back. */
export async function sweepBlobs(alsoUsed: Iterable<string> = []): Promise<number> {
  await libraryPersistence.ready();
  return pruneBlobs([...usedBlobKeys(useLibrary.getState()), ...alsoUsed], DAY);
}
const DAY = 86_400_000;
/** Delete one image now unless something still uses it. */
export async function releaseBlob(ref: BlobRef | undefined): Promise<void> {
  if (ref?.kind === "idb" && !usedBlobKeys(useLibrary.getState()).has(ref.key)) await deleteBlob(ref);
}
