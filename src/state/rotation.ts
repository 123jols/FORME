"use client";
/** LOOK ROTATION: complete outfits in a line-up. Browsing never changes the studio; edit() opens the front look there. */
import { useMemo } from "react";
import { create } from "zustand";
import type { Outfit, RotationProgress, RotationSource, SavedLook } from "@/contracts";
import { STARTER_COLLECTIONS } from "@/data/collections";
import { STARTER_LOOKS } from "@/data/looks";
import { lookNumber } from "@/lib/outfit";
import { findLook, useLibrary } from "./library";
import { useStudio } from "./studio";

type Look = Outfit | SavedLook;
const ALL: RotationSource = { kind: "all" };
export interface RotationState {
  open: boolean; source: RotationSource;
  /** In order. Resolve with useRotationLooks(). */ ids: string[];
  /** Fractional while dragging, whole when settled. */ index: number;
  /** Starts at the given look, or at the one open in the studio. */ openAt(o?: { source?: RotationSource; lookId?: string }): void;
  close(): void;
  setIndex(index: number): void; goTo(lookId: string): void;
  /** One whole step from the look nearest the front. The ends do not wrap. */ next(): void; previous(): void;
  /** Open the front look in the studio (undoable) and close. False when there is none. */ edit(): boolean;
}
/** The look being edited stands in the line-up as it is now, with its unsaved changes. */
const resolve = (id: string, looks: SavedLook[], live: Outfit): Look | undefined => (live.id === id ? live : findLook(looks, id));

function order(source: RotationSource): string[] {
  const { looks, collections } = useLibrary.getState(), live = useStudio.getState().outfit;
  const known = (id: string) => resolve(id, looks, live) !== undefined;
  if (source.kind === "looks") return [...new Set(source.ids)].filter(known);
  if (source.kind === "collection") return ([...collections, ...STARTER_COLLECTIONS].find((c) => c.id === source.id)?.lookIds ?? []).filter(known);
  const all: Look[] = [...STARTER_LOOKS, ...looks];
  if (!all.some((l) => l.id === live.id)) all.push(live);
  return all.sort((a, b) => a.number - b.number || (a.createdAt < b.createdAt ? -1 : 1)).map((l) => l.id);
}

export const useRotation = create<RotationState>((set, get) => {
  const clamp = (n: number) => Math.min(Math.max(0, get().ids.length - 1), Math.max(0, n));
  return {
    open: false, source: ALL, ids: [], index: 0,
    openAt({ source = ALL, lookId } = {}) {
      const ids = order(source);
      set({ open: true, source, ids, index: Math.max(0, ids.indexOf(lookId ?? useStudio.getState().outfit.id)) });
    },
    close: () => set({ open: false }),
    setIndex: (index) => { if (Number.isFinite(index)) set({ index: clamp(index) }); },
    goTo: (id) => { const at = get().ids.indexOf(id); if (at >= 0) set({ index: at }); },
    next: () => set((s) => ({ index: clamp(Math.round(s.index) + 1) })),
    previous: () => set((s) => ({ index: clamp(Math.round(s.index) - 1) })),
    edit() {
      const { ids, index } = get(), live = useStudio.getState().outfit, look = resolve(ids[Math.round(index)] ?? "", useLibrary.getState().looks, live);
      if (!look) return false;
      if (look !== live) useStudio.getState().load(look); // reloading the open look would drop its unsaved changes
      set({ open: false });
      return true;
    },
  };
});

export function rotationLooks(): Look[] {
  const { looks } = useLibrary.getState(), live = useStudio.getState().outfit;
  return useRotation.getState().ids.flatMap((id) => resolve(id, looks, live) ?? []);
}
/** The line-up, following edits and deletions. */
export function useRotationLooks(): Look[] {
  const ids = useRotation((s) => s.ids), looks = useLibrary((s) => s.looks), live = useStudio((s) => s.outfit);
  return useMemo(() => ids.flatMap((id) => resolve(id, looks, live) ?? []), [ids, looks, live]);
}
export function rotationProgress(looks: Look[], index: number): RotationProgress {
  const at = Math.min(looks.length - 1, Math.max(0, Math.round(index)));
  return {
    position: looks.length ? at + 1 : 0, total: looks.length, label: looks[at] ? lookNumber(looks[at].number) : "",
    fraction: looks.length > 1 ? Math.min(1, Math.max(0, index / (looks.length - 1))) : 0,
  };
}
// A deleted look leaves the line-up.
useLibrary.subscribe((now, before) => {
  const s = useRotation.getState();
  if (!s.open || now.looks === before.looks) return;
  const live = useStudio.getState().outfit, ids = s.ids.filter((id) => resolve(id, now.looks, live));
  if (ids.length !== s.ids.length) useRotation.setState({ ids, index: Math.min(s.index, Math.max(0, ids.length - 1)) });
});
