"use client";
import { create } from "zustand";
import { toast } from "@/components/shell/toast";
import type { ClosetItem } from "@/contracts";
import type { Prepared, PhotoPoints } from "@/three/photo/prepare";
import { PHOTO_SHAPES } from "@/lib/photo-garment";
import { allThings, shapeOf, useClosetSpace, useRackStore } from "@/state";
import { useGarmentStore } from "@/state/garments";

export type { PhotoPoints };
type Why = Extract<Prepared, { ok: false }>["why"];
/** Finds the shape of a garment in its photo (docs/TRY_ON_PLAN.md, A2). Fetched when the first photo needs it. */
const maker = () => import("@/three/photo/prepare").then((m) => m.prepareWear);

export type Preparing = { step: "working" } | { step: "stuck"; why: Why | "broken" };
/** Kept outside the sheet, so that the person can go on looking around meanwhile. */
export const usePreparing = create<{ items: Record<string, Preparing>; points: Record<string, PhotoPoints> }>(() => ({ items: {}, points: {} }));
const mark = (id: string, p: Preparing | null, points?: PhotoPoints) => usePreparing.setState((s) => {
  const items = { ...s.items };
  if (p) items[id] = p; else delete items[id];
  return { items, ...(points ? { points: { ...s.points, [id]: points } } : {}) };
});

const jobs = new Map<string, AbortController>();
const itemOf = (id: string) => allThings().find((c) => c.id === id);
export const canPrepare = (c: ClosetItem) => PHOTO_SHAPES.ready && !!c.image && c.slot !== "accessory" && c.slot !== "shoes";
/** Points from an earlier time, also after a reload. */
export const savedPoints = (c: ClosetItem): PhotoPoints | undefined => c.photoMarks?.front && { kind: c.slot === "bottom" ? "bottom" : "top", at: c.photoMarks.front };
/** The word for the thing in a sentence. */
export const nounOf = (c: Pick<ClosetItem, "type" | "category">) => (c.type || c.category || "piece").toLowerCase();

/** Puts a piece on. One without a 3D shape gets one from its photo first; that never blocks the page. False when neither is possible. */
export function wearPiece(id: string, o: { again?: boolean; points?: PhotoPoints; /** How it goes on. Default: straight into the outfit. */ put?(id: string): boolean; onWorn?(): void } = {}): boolean {
  const c = itemOf(id);
  if (!c) return false;
  const put = o.put ?? useClosetSpace.getState().wearItem;
  // Its points come first; without them the shape would be a guess.
  const first = !c.photoMarks && !!shapeOf(c, useGarmentStore.getState().byId)?.photo;
  if (!o.again && !first && put(id)) { o.onWorn?.(); return true; }
  if (!canPrepare(c)) return false;
  jobs.get(id)?.abort();
  const job = new AbortController();
  jobs.set(id, job); mark(id, { step: "working" });
  void maker().then((prepare) => prepare(c, { points: o.points ?? savedPoints(c), signal: job.signal })).then((r) => {
    if (job.signal.aborted) return;
    if (!r.ok) { mark(id, { step: "stuck", why: r.why }, r.points); return; }
    mark(id, null, r.points);
    // A similar shape that was chosen earlier would win over the photo.
    useRackStore.getState().patch(id, { photoMarks: { ...itemOf(id)?.photoMarks, front: r.points.at }, garmentId: undefined });
    if (!put(id)) { mark(id, { step: "stuck", why: "broken" }); return; }
    if (o.onWorn) o.onWorn(); else toast(`${c.name} is on the mannequin`);
  }).catch((e) => { if (!job.signal.aborted) { console.error(e); mark(id, { step: "stuck", why: "broken" }); } }).finally(() => { if (jobs.get(id) === job) jobs.delete(id); });
  return true;
}
export const stopPreparing = (id: string) => { jobs.get(id)?.abort(); jobs.delete(id); mark(id, null); };
