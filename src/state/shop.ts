"use client";
/**
 * SHOP TO CLOSET. An import is a job until the user confirms it; then it is a ClosetItem with a status and a product, and stays the
 * same item for ever. Bag and wishlist are views of the closet. Nothing here buys anything or changes a status by itself.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { z } from "zod";
import type { BlobRef, ClosetItem, GarmentPrint, ImportDraft, ImportJob, ImportState, ImportTarget, ItemDraft, ItemStatus, LinkOutcome, PricePoint, ProductInfo, WishlistItem, GarmentPhoto, OutfitItem } from "@/contracts";
import type { ShopLinkAnswer, ShopPicture } from "@/server/shop/types";
import { findGarments } from "@/ai/vocab";
import { printOf } from "@/lib/closet-space";
import { localDay, newId, nowIso } from "@/lib/id";
import { isHidden, isOwned, statusOf } from "@/lib/owned";
import { priceDue } from "@/lib/shop/bag";
import { correct, emptyDraft, emptyProduct, mergeReading, readingOf } from "@/lib/shop/draft";
import { priceOf } from "@/lib/shop/price";
import { convertWishes, itemToWish, wishItems } from "@/lib/shop/wishes";
import { api, ApiError } from "@/lib/sync/api";
import { deleteBlob, putBlob } from "./blobs";
import { apply, useClosetSpace, type Undo } from "./closet-space";
import { picturesOfItem, usedBlobKeys, useLibrary } from "./library";
import { persistStore } from "./persist";
import { importJobSchema } from "./schema";
import { useStudio } from "./studio";
import { useRackStore } from "./rack";
import { useStageItems } from "./stage-items";

export type LinkResult = { ok: true; jobId: string } | { ok: false; reason: "not-a-link" | "rate_limited" | "offline"; message: string };
type Reading = Parameters<typeof mergeReading>[1];
export interface ShopState {
  hydrated: boolean; jobs: ImportJob[];
  /** The Import Product sheet. unitId: opened from that drawer, shelf or rail. */ sheet: { open: boolean; unitId?: string; url?: string };
  openImport(o?: { unitId?: string; url?: string }): void; closeImport(): void;

  /** A link, or the text a shopping app put around it. The outcome is on the job: see ImportJob.link. */ submitLink(text: string): Promise<LinkResult>;
  /** One product per file, or with a jobId more pictures of that product. */ addFiles(files: Blob[], o?: { jobId?: string }): Promise<string[]>;
  /** No link and no picture: an empty draft, ready to be filled in. */ startManual(): string;
  /** Stops it where it is. */ cancel(jobId: string): void; retry(jobId: string): void; /** Forgets it, screenshots included. */ removeJob(jobId: string): void;
  /** Corrections by the user. Every field touched gets the source "you" and no later reading replaces it. */
  patchDraft(jobId: string, change: { item?: ItemDraft; product?: Partial<ProductInfo>; chosen?: string }): void;

  /** For the runner in src/ai/shop: the oldest waiting job, or null while one is running. */ nextJob(): ImportJob | null;
  /** For the runner. False when the job was cancelled or removed meanwhile: stop working on it. `reading` is merged into the draft by trust. */
  progress(jobId: string, p: { state: ImportState; reading?: Reading; error?: string }): boolean;

  /** Saves the draft under one id for good and forgets the screenshots. "want" unless the draft says otherwise. Null when kind or name is still unknown. */
  confirm(jobId: string, target: ImportTarget): ClosetItem | null;

  setStatus(itemId: string, status: ItemStatus): Undo; setBag(itemId: string, on: boolean): Undo;
  setVariant(itemId: string, variantId: string): void; setSize(itemId: string, size: string | null): void;
  /** Typed in by the user, dated now. Earlier prices stay. */ addPrice(itemId: string, amount: number): void; setShipping(itemId: string, amount: number | null): void;
  /** Local day, YYYY-MM-DD. null = no reminder. */ setReminder(itemId: string, day: string | null): void;
}

const RUNNING: ImportState[] = ["reading", "identifying", "cutout", "matching", "preview"], PICTURES = 6;
const find = (id: string) => useLibrary.getState().closet.find((c) => c.id === id);
const keyOf = (r: BlobRef | undefined) => (r?.kind === "idb" ? r.key : null);
const point = (amount: number): PricePoint => ({ amount: Math.max(0, amount), at: nowIso(), source: "you" });
const draftPictures = (d: ImportDraft | undefined) => (d ? picturesOfItem({ ...d.item, product: d.product }) : []);

export const useShop = create<ShopState>((set, get) => {
  const job = (id: string) => get().jobs.find((j) => j.id === id);
  const patch = (id: string, p: Partial<ImportJob>) => set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...p, updatedAt: nowIso() } : j)) }));
  function add(p: Partial<ImportJob> & Pick<ImportJob, "state">): string {
    const id = newId("imp"), now = nowIso();
    set((s) => ({ jobs: [...s.jobs, { files: [], ...p, id, createdAt: now, updatedAt: now }] }));
    return id;
  }
  /** Deletes pictures that neither the library nor another import still shows. */
  function forget(refs: (BlobRef | undefined)[]): void {
    const used = new Set([...usedBlobKeys(useLibrary.getState()), ...jobBlobKeys()]);
    for (const r of refs) { const k = keyOf(r); if (k && !used.has(k)) void deleteBlob(r).catch(() => {}); }
  }
  /** Pictures of the shop's page come through our own server and stay in this browser. One that fails is simply not there. */
  async function fetchPictures(list: ShopPicture[]): Promise<BlobRef[]> {
    const got = await Promise.all(list.slice(0, PICTURES).map(async (p) => {
      try {
        if (!p.src.startsWith("/")) return null;
        const r = await fetch(p.src), b = r.ok ? await r.blob() : null;
        return b?.type.startsWith("image/") ? await putBlob(b) : null;
      } catch { return null; }
    }));
    return got.flatMap((r) => r ?? []);
  }
  const product = (c: ClosetItem): ProductInfo => c.product ?? emptyProduct(nowIso());

  return {
    hydrated: false, jobs: [], sheet: { open: false },
    openImport: (o = {}) => set({ sheet: { open: true, ...o } }),
    closeImport: () => set({ sheet: { open: false } }),

    async submitLink(text) {
      let a: ShopLinkAnswer;
      try { a = await api<ShopLinkAnswer>("/api/shop/link", { method: "POST", json: { text } }); } catch (e) {
        return { ok: false, reason: e instanceof ApiError && e.code === "rate_limited" ? "rate_limited" : "offline", message: e instanceof Error ? e.message : "The link could not be checked." };
      }
      const now = nowIso(), reading = readingOf(a);
      if (a.result === "not-a-link" || !reading) return { ok: false, reason: "not-a-link", message: "That does not look like a web address." };
      const link: LinkOutcome = a.result === "no-data" ? a.why : a.result, draft = mergeReading(emptyDraft(now), reading);
      const shown = a.result === "read" ? await fetchPictures(a.product.pictures) : [];
      // With a picture the runner can look for the garment. Without one the draft waits for a screenshot or for typing.
      return { ok: true, jobId: add({ state: shown.length ? "queued" : "ready", files: shown, url: a.link.url, link, draft }) };
    },
    async addFiles(files, { jobId } = {}) {
      const refs = await Promise.all(files.map((f) => putBlob(f)));
      const old = jobId ? job(jobId) : undefined;
      if (old && jobId) { patch(jobId, { files: [...old.files, ...refs].slice(0, 20), state: "queued", error: undefined }); return [jobId]; }
      return refs.map((r) => add({ state: "queued", files: [r] }));
    },
    startManual: () => add({ state: "ready", draft: emptyDraft(nowIso()) }),
    cancel(id) { const j = job(id); if (j && (j.state === "queued" || RUNNING.includes(j.state))) patch(id, { state: "cancelled" }); },
    retry(id) { const j = job(id); if (j && (j.state === "failed" || j.state === "cancelled")) patch(id, { state: j.files.length ? "queued" : "ready", error: undefined }); },
    removeJob(id) {
      const j = job(id);
      set((s) => ({ jobs: s.jobs.filter((x) => x.id !== id) }));
      if (j) forget([...j.files, ...draftPictures(j.draft)]);
    },
    patchDraft(id, change) { const j = job(id); if (j) patch(id, { draft: correct(j.draft ?? emptyDraft(nowIso()), change) }); },

    nextJob() { const { jobs } = get(); return jobs.some((j) => RUNNING.includes(j.state)) ? null : jobs.find((j) => j.state === "queued") ?? null; },
    progress(id, { state, reading, error }) {
      const j = job(id);
      // "queued" here means that the user added pictures or retried while the runner was busy with the old set.
      if (!j || j.state === "cancelled" || (!RUNNING.includes(j.state) && j.state !== "queued")) return false;
      patch(id, { state, error, ...(reading ? { draft: mergeReading(j.draft ?? emptyDraft(nowIso()), reading) } : {}) });
      return true;
    },

    confirm(id, target) {
      const j = job(id), d = j?.draft;
      if (!j || !d) return null;
      const kind = findGarments(`${d.item.type ?? ""} | ${d.item.name ?? ""}`)[0], slot = d.item.slot ?? kind?.slot, type = d.item.type?.trim() || kind?.label || "", name = d.item.name?.trim() || type;
      if (!slot || !name) return null;
      const status = d.item.status ?? "want", now = nowIso();
      const input = {
        colors: [], season: [], occasions: [], ...d.item, place: undefined, home: undefined, name, slot, type: type || name, status, ...(target.kind === "bag" && status !== "owned" ? { inBag: true } : {}),
        product: { ...d.product, ...(d.product.url || !j.url ? {} : { url: j.url }), history: [...d.product.history, { status, at: now }] },
      };
      const item = target.kind === "unit" ? useClosetSpace.getState().storeItem(input, target.unitId) : useLibrary.getState().addClosetItem(input);
      get().removeJob(id);
      if (target.kind === "wear") useClosetSpace.getState().wearItem(item.id);
      return find(item.id) ?? item;
    },

    setStatus(id, status) {
      const c = find(id);
      if (!c || statusOf(c) === status) return () => {};
      const paid = status === "owned" && c.pricePHP === undefined ? priceOf(c)?.amount : undefined;
      return apply({ [id]: {
        status, ...(c.product ? { product: { ...c.product, history: [...c.product.history, { status, at: nowIso() }] } } : {}),
        ...(status === "owned" && !c.purchasedAt ? { purchasedAt: localDay() } : {}), ...(paid !== undefined ? { pricePHP: paid } : {}), ...(c.inBag && (status === "owned" || isHidden({ status })) ? { inBag: false } : {}),
      } });
    },
    setBag: (id, on) => { const c = find(id); return c && !(on && isOwned(c)) ? apply({ [id]: { inBag: on } }) : () => {}; },
    setVariant(id, variantId) {
      const c = find(id), v = c?.product?.variants.find((x) => x.id === variantId);
      if (!c?.product || !v) return;
      apply({ [id]: { product: { ...c.product, variantId }, ...(v.hex ? { colors: [v.hex, ...c.colors.slice(1)] } : {}), ...(v.image ? { image: v.image } : {}), ...(v.print ? { print: v.print } : {}) } });
      const s = useStudio.getState(), on = s.outfit.items.find((i) => i.closetItemId === id);
      if (on && v.hex) s.patchItem(on.garmentId, { hex: v.hex });
    },
    setSize: (id, size) => { apply({ [id]: { size: size?.trim() || undefined } }); },
    addPrice(id, amount) {
      const c = find(id), p = c && product(c);
      if (p && Number.isFinite(amount)) apply({ [id]: { product: { ...p, prices: [...p.prices, point(amount)].slice(-500), sources: { ...p.sources, price: "you" } } } });
    },
    setShipping(id, amount) {
      const c = find(id), p = c && product(c);
      if (p) apply({ [id]: { product: { ...p, shipping: amount === null || !Number.isFinite(amount) ? undefined : point(amount) } } });
    },
    setReminder(id, day) { const c = find(id), p = c && product(c); if (p) apply({ [id]: { product: { ...p, remindOn: day ?? undefined } } }); },
  };
});

/** Pictures that imports still need, so that the cleaning at startup leaves them alone. */
export const jobBlobKeys = (): string[] => useShop.getState().jobs.flatMap((j) => [...j.files, ...draftPictures(j.draft)]).flatMap((r) => keyOf(r) ?? []);

/** The print of a thing, or of a draft when given a job id, so that it can be tried on before it is saved. */
export function usePrint(id: string | undefined): GarmentPrint | undefined {
  const saved = useLibrary((s) => printOf(s.closet, id)), draft = useShop((s) => (id ? s.jobs.find((j) => j.id === id)?.draft?.item.print : undefined));
  return saved ?? draft;
}
export interface StageCloth { photoCloth?: GarmentPhoto; print?: GarmentPrint }
/** Photo and print of each piece, by garment id: from the saved thing, or from a draft whose job id stands in closetItemId. Pieces with neither are left out. */
export function stageCloth(items: Pick<OutfitItem, "garmentId" | "closetItemId">[], closet: ClosetItem[], jobs: ImportJob[]): Record<string, StageCloth> {
  return Object.fromEntries(items.flatMap((i): [string, StageCloth][] => {
    const id = i.closetItemId, c = id ? closet.find((x) => x.id === id) ?? jobs.find((j) => j.id === id)?.draft?.item : undefined;
    // The picture was laid out for one template and would sit wrong on another.
    const photoCloth = c?.photoCloth?.garmentId === i.garmentId ? c.photoCloth : undefined, print = c?.print;
    return photoCloth || print ? [[i.garmentId, { ...(photoCloth ? { photoCloth } : {}), ...(print ? { print } : {}) }]] : [];
  }));
}
/** The same for useStageItems(), previews included. The objects inside keep their identity while nothing about them changes. */
export function useStageCloth(): Record<string, StageCloth> {
  const items = useStageItems(), closet = useLibrary((s) => s.closet), tries = useRackStore((s) => s.tries), jobs = useShop((s) => s.jobs);
  return useMemo(() => stageCloth(items, [...tries, ...closet], jobs), [items, tries, closet, jobs]);
}
/** Wishes in the shape the wishlist screens use: things not owned yet, and rows from before the change. */
export function useWishlist(): WishlistItem[] {
  const closet = useLibrary((s) => s.closet), old = useLibrary((s) => s.wishlist);
  return useMemo(() => [...wishItems(closet).map(itemToWish), ...old], [closet, old]);
}
/** Things whose price the user wanted to check again. Empty without reminders. */
export function usePriceDue(): ClosetItem[] {
  const closet = useLibrary((s) => s.closet);
  return useMemo(() => priceDue(closet, localDay()), [closet]);
}

/** Old wishes become things. Off until every wishlist screen reads useWishlist(), or they would look empty. */
export const WISHES_ARE_ITEMS = false as boolean;
export function linkWishes(): void {
  if (!WISHES_ARE_ITEMS) return;
  const fix = () => { const next = convertWishes(useLibrary.getState(), nowIso()); if (next) useLibrary.setState(next); };
  fix();
  // Rows can also arrive later, from an account or another tab with the old version.
  useLibrary.subscribe((now, before) => { if (now.wishlist !== before.wishlist && now.wishlist.length) fix(); });
}

const saved = z.object({ jobs: z.array(z.unknown()).catch([]) });
export const shopPersistence = persistStore<ShopState, { jobs: ImportJob[] }>(useShop, {
  key: "shop", version: 1, share: true, pick: (s) => ({ jobs: s.jobs }),
  parse(raw) {
    const r = saved.safeParse(raw);
    if (!r.success) return null;
    const jobs = r.data.jobs.flatMap((x) => { const p = importJobSchema.safeParse(x); return p.success ? [p.data] : []; });
    return { data: { jobs }, dropped: r.data.jobs.length - jobs.length };
  },
  // The page that was working on it is gone, so it starts again. Changes from another tab arrive the same way but after hydration.
  restore: (d, now) => ({ jobs: now.hydrated ? d.jobs : d.jobs.map((j) => (RUNNING.includes(j.state) ? { ...j, state: "queued" as const } : j)) }),
});
