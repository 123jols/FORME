"use client";
import { useEffect, useState } from "react";
import type { Found } from "@/ai/fit/marks";
import { loadTemplate, type PhotoTemplate } from "@/ai/fit/template";
import type { View } from "@/ai/vision/desk";
import type { VisionSession } from "@/ai/vision/session";
import { MarksEditor } from "./MarksEditor";

const WHOLE: View["box"] = [0, 0, 1, 1];
export interface FitSide { id: string; view: View; photo: Blob; found: Found }
/** How a photo is laid onto the chosen 3D shape: its flat texture, and the landmarks per side. state "none": this shape takes no photo yet. */
export function usePhotoFit(garmentId: string | undefined, front: { id: string; view: View; photo: Blob } | null, back: File | undefined, vision: VisionSession) {
  const [template, setTemplate] = useState<{ id: string; value: PhotoTemplate | null } | null>(null);
  const [sides, setSides] = useState<{ front?: FitSide; back?: FitSide }>({}), [unread, setUnread] = useState<{ front?: string; back?: string }>({});
  useEffect(() => { let live = true; if (garmentId) void loadTemplate(garmentId).then((value) => { if (live) setTemplate({ id: garmentId, value }); }); return () => { live = false; }; }, [garmentId]);
  const ready = template && template.id === garmentId ? template.value : null;
  useEffect(() => {
    if (!ready || !front) return;
    const stop = new AbortController(), o = { signal: stop.signal };
    void vision.call("marks", [front.id, front.view, ready], o).then((found) => { if (!stop.signal.aborted) { setSides((s) => ({ ...s, front: found ? { ...front, found } : undefined })); setUnread((u) => ({ ...u, front: found ? undefined : front.id })); } }, () => undefined);
    return () => stop.abort();
  }, [ready, front, vision]);
  useEffect(() => {
    if (!ready || !back) return;
    const stop = new AbortController(), o = { signal: stop.signal }, view: View = { file: back, turns: 0, box: WHOLE }, id = `back-${back.lastModified}-${back.size}`;
    void (async () => { const { photo } = await vision.call("open", [id, view], o), found = await vision.call("marks", [id, view, ready], o); if (!stop.signal.aborted) { setSides((s) => ({ ...s, back: found ? { id, view, photo, found } : undefined })); setUnread((u) => ({ ...u, back: found ? undefined : id })); } })().catch(() => undefined);
    return () => stop.abort();
  }, [ready, back, vision]);
  const move = (side: "front" | "back", marks: Found["marks"]) => setSides((s) => { const one = s[side]; return one ? { ...s, [side]: { ...one, found: { ...one.found, marks, doubt: [] } } } : s; });
  const now = { front: front && sides.front?.id === front.id ? sides.front : undefined, back: back ? sides.back : undefined };
  return { template: ready, known: !!garmentId && template?.id === garmentId, sides: now, unread: { front: !!front && unread.front === front.id, back: !!back && !!unread.back }, move };
}
type Fit = ReturnType<typeof usePhotoFit>;

/** Says what the mannequin will show of the photo, and lets the person correct where it is fixed. */
export function PhotoCloth({ fit, shape }: { fit: Fit; shape: string | null }) {
  const [open, setOpen] = useState<"front" | "back" | null>(null), side = open && fit.sides[open], { front, back } = fit.sides;
  if (!shape) return <p className="text-small text-ink-soft">FORME has no 3D shape for this kind of garment yet. It is kept with your photo, and cannot be worn on the mannequin for now.</p>;
  if (!fit.known) return null;
  if (!fit.template) return <p className="text-small text-ink-soft">On the mannequin it is worn as {shape} in your colour. That shape does not take your photo yet.</p>;
  return (
    <section aria-label="On the mannequin" className="grid gap-3" data-testid="scan-fit">
      <h3 className="text-small text-ink-soft">On the mannequin</h3>
      {front || back ? <p className="text-small">Your photo is laid onto {shape}. {back ? "" : "Back not photographed: it is filled with plain cloth from your photo."}{!front && fit.unread.front ? "The outline of the front could not be read, so only the back is used." : ""}</p>
        : fit.unread.front ? <p className="text-small">The outline could not be read. Lay the garment flat with the sleeves beside the body, or crop the photo to this one piece. Without that it is worn in its colour only.</p> : <p role="status" className="text-small text-ink-soft">Finding collar, sleeves and hem</p>}
      {(front?.found.doubt.length || back?.found.doubt.length) ?  <p className="text-small text-ink-soft">Some points are a guess, because a sleeve or a side does not show clearly. Please check them.</p> : null}
      <div className="flex flex-wrap gap-x-6">{(["front", "back"] as const).map((s) => fit.sides[s] && <button key={s} type="button" className="btn text-muted aria-expanded:text-ink" data-testid={`scan-marks-${s}`} aria-expanded={open === s} onClick={() => setOpen(open === s ? null : s)}>{open === s ? "Close the points" : `Check the points, ${s}`}</button>)}</div>
      {open && side && <MarksEditor photo={side.photo} marks={side.found.marks} onChange={(m) => fit.move(open, m)} />}
    </section>
  );
}
