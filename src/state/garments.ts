"use client";
import { useEffect } from "react";
import { create } from "zustand";
import type { GarmentDef } from "@/contracts";
import { garmentSchema } from "./schema";

export const MANIFEST_URL = "/assets/garments/manifest.json";
interface GarmentsState {
  /** The catalogue. */ garments: GarmentDef[];
  /** Catalogue and the shapes made from the user's photos. */ byId: Record<string, GarmentDef>;
  photo: Record<string, GarmentDef>; setPhoto(photo: Record<string, GarmentDef>): void;
  status: "idle" | "loading" | "ready" | "error"; error: string | null;
  load(force?: boolean): Promise<void>;
}
let inflight: Promise<void> | null = null;

export const useGarmentStore = create<GarmentsState>((set, get) => ({
  garments: [], byId: {}, photo: {}, status: "idle", error: null,
  setPhoto(photo) { if (photo !== get().photo) set((s) => ({ photo, byId: { ...Object.fromEntries(s.garments.map((g) => [g.id, g])), ...photo } })); },
  load(force = false) {
    if (inflight) return inflight;
    if (get().status === "ready" && !force) return Promise.resolve();
    set({ status: "loading", error: null });
    inflight = (async () => {
      try {
        const res = await fetch(MANIFEST_URL, { cache: "no-cache" });
        if (!res.ok) throw new Error(`The garment catalogue answered ${res.status}`);
        const garments = parseManifest(await res.json());
        if (!garments.length) throw new Error("The garment catalogue is empty");
        set((s) => ({ garments, byId: { ...Object.fromEntries(garments.map((g) => [g.id, g])), ...s.photo }, status: "ready" }));
      } catch (e) {
        set({ status: "error", error: e instanceof Error ? e.message : "The garment catalogue could not be read" });
      } finally { inflight = null; }
    })();
    return inflight;
  },
}));

export function parseManifest(raw: unknown): GarmentDef[] {
  const list = typeof raw === "object" && raw !== null && "garments" in raw && Array.isArray(raw.garments) ? raw.garments : [];
  return list.flatMap((g: unknown) => {
    const r = garmentSchema.safeParse(g);
    if (r.success) return [r.data];
    console.warn("Skipped an invalid garment", g, r.error.issues);
    return [];
  });
}

/** `garments` is the catalogue; `byId` also knows the shapes made from photos. `wearable` leaves out entries that have no mesh yet. */
export function useGarments() {
  const { garments, byId, status, error, load } = useGarmentStore();
  useEffect(() => { if (status === "idle") void load(); }, [status, load]);
  return { garments, byId, status, error, reload: () => load(true) };
}
export const wearable = (g: GarmentDef | undefined): g is GarmentDef & { glb: string } => !!g && g.glb !== null;
/** For code outside React. Resolves once loaded; throws nothing, check `status`. */
export async function getGarments(): Promise<GarmentsState> {
  await useGarmentStore.getState().load();
  return useGarmentStore.getState();
}
