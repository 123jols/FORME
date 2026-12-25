"use client";
/** Finished pictures of Realistic Fit Check. They stay on this device, newest first, and are never part of an account or an export. */
import { useMemo } from "react";
import { create } from "zustand";
import { z } from "zod";
import type { FitPicture, ViewId } from "@/contracts";
import { fitKey } from "@/lib/fit-key";
import { newId, nowIso } from "@/lib/id";
import { deleteBlob, putBlob } from "./blobs";
import { useLibrary } from "./library";
import { persistStore } from "./persist";
import { fitPictureSchema } from "./schema";
import { useStudio } from "./studio";

/** Each is a few megabytes, so only the latest are kept. */
const KEEP = 24;
export interface FitPicturesState {
  hydrated: boolean; pictures: FitPicture[];
  /** Saves a finished picture under the key taken when its job began, not when it ended. A newer one of the same maker, view and key replaces the old one. */
  add(picture: Blob, o: Pick<FitPicture, "key" | "view" | "maker" | "service" | "width" | "height">): Promise<FitPicture>;
  remove(id: string): void;
}
export const useFitPictures = create<FitPicturesState>((set, get) => ({
  hydrated: false, pictures: [],
  async add(picture, o) {
    const p: FitPicture = { ...o, id: newId("fit"), image: await putBlob(picture), createdAt: nowIso() };
    const old = get().pictures, rest = old.filter((x) => !(x.key === p.key && x.view === p.view && x.maker === p.maker)), pictures = [p, ...rest].slice(0, KEEP);
    set({ pictures });
    for (const x of old) if (!pictures.includes(x)) void deleteBlob(x.image);
    return p;
  },
  remove(id) {
    const p = get().pictures.find((x) => x.id === id);
    set((s) => ({ pictures: s.pictures.filter((x) => x.id !== id) }));
    void deleteBlob(p?.image);
  },
}));
export const fitPictureKeys = (): string[] => useFitPictures.getState().pictures.flatMap((p) => (p.image.kind === "idb" ? [p.image.key] : []));

/** The key of what is on the mannequin now, and the newest picture of it from this side, if there is one. */
export function useFitPicture(view: ViewId, maker?: FitPicture["maker"]): { key: string; picture: FitPicture | undefined } {
  const outfit = useStudio((s) => s.outfit), body = useStudio((s) => s.body), closet = useLibrary((s) => s.closet), pictures = useFitPictures((s) => s.pictures);
  const key = useMemo(() => fitKey(outfit, body, closet), [outfit, body, closet]);
  return { key, picture: pictures.find((p) => p.key === key && p.view === view && (!maker || p.maker === maker)) };
}

const saved = z.object({ pictures: z.array(z.unknown()).catch([]) });
export const fitPicturesPersistence = persistStore<FitPicturesState, { pictures: FitPicture[] }>(useFitPictures, {
  key: "fit-pictures", version: 1, share: true, pick: (s) => ({ pictures: s.pictures }),
  parse(raw) {
    const r = saved.safeParse(raw);
    if (!r.success) return null;
    const pictures = r.data.pictures.flatMap((x) => { const p = fitPictureSchema.safeParse(x); return p.success ? [p.data] : []; });
    return { data: { pictures }, dropped: r.data.pictures.length - pictures.length };
  },
  restore: (d) => d,
});
