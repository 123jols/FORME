"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Box4 } from "@/ai/vision/detect";
import { DETECTOR } from "@/ai/vision/model";
import { takePhoto } from "@/ai/vision/intake";
import { openVision, type VisionSession } from "@/ai/vision/session";
import { Camera } from "@/components/import/VideoSource";
import { IMAGE_TYPES } from "@/components/ui/image";
import type { NewClosetItem } from "@/state";
import { PieceEditor } from "./PieceEditor";
import { useUrl } from "./use-url";

export type ScanStart = "photo" | "camera" | "paste" | "several" | "product";
interface Props {
  start?: ScanStart; /** Already chosen pictures. */ files?: File[];
  /** Complete arguments for addClosetItem, blobs stored in this browser. Where they go is asked by the caller. */ onDone(drafts: NewClosetItem[]): void; onCancel?(): void;
}
interface Piece { id: string; photo: File; box?: Box4; thumb: Blob; on: boolean }

/** From a photo of real clothes to finished closet items, one by one. Everything runs on this device. */
export function Scanner({ start = "photo", files, onDone, onCancel }: Props) {
  const [vision, setVision] = useState<VisionSession | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]), [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null), done = useRef<NewClosetItem[]>([]), given = useRef<File[] | null>(null);
  // Closing the scanner ends the worker, which gives the memory of the models back.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the worker lives as long as this screen
  useEffect(() => { const v = openVision(); setVision(v); return () => { stop.current?.abort(); v.close(); }; }, []);

  const bring = useCallback(async (list: File[]) => {
    if (!vision || !list.length) return;
    // A newer choice replaces an older one that is still being worked on.
    stop.current?.abort();
    const mine = (stop.current = new AbortController()), signal = mine.signal;
    setError(null); setBusy(list.length > 1 ? "Opening the photos" : "Opening the photo");
    const found: Piece[] = [], failed: string[] = [];
    for (const [n, f] of list.slice(0, 20).entries()) {
      try {
        const photo = await takePhoto(f);
        if (signal.aborted) return;
        if (start !== "several") { found.push({ id: `${n}`, photo, thumb: photo, on: true }); continue; }
        setBusy(`Looking for clothes${list.length > 1 ? ` in photo ${n + 1} of ${list.length}` : ""}`);
        const parts = await vision.call("pieces", [`p${n}`, { file: photo, turns: 0, box: [0, 0, 1, 1] }, canDetect()], { signal });
        if (parts.length < 2) found.push({ id: `${n}`, photo, thumb: photo, on: true });
        else for (const [i, p] of parts.entries()) found.push({ id: `${n}-${i}`, photo, ...p, on: true });
      } catch (e) { if (signal.aborted) return; failed.push(`${f.name}: ${e instanceof Error ? e.message : "could not be read."}`); }
    }
    setBusy(null);
    if (failed.length) setError(failed.join(" "));
    setPieces(found);
    if (found.length === 1) setAt(0);
  }, [vision, start]);
  useEffect(() => { if (vision && files?.length && given.current !== files) { given.current = files; void bring(files); } }, [vision, files, bring]);
  useEffect(() => {
    if (pieces.length) return;
    const paste = (e: ClipboardEvent) => { const list = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith("image/")); if (list.length) { e.preventDefault(); void bring(list); } };
    addEventListener("paste", paste);
    return () => removeEventListener("paste", paste);
  }, [bring, pieces.length]);

  const chosen = pieces.filter((p) => p.on);
  const next = (d?: NewClosetItem) => { if (d) done.current.push(d); if (at !== null && at + 1 < chosen.length) setAt(at + 1); else if (done.current.length) onDone(done.current); else onCancel?.(); };

  if (at !== null && vision && chosen[at]) return (
    <div className="grid gap-4">
      {chosen.length > 1 && <p className="measure text-small text-muted" role="status">{at + 1} of {chosen.length}</p>}
      <PieceEditor key={chosen[at].id} photo={chosen[at].photo} box={chosen[at].box} vision={vision} confirm={at + 1 < chosen.length ? "Right, next piece" : "This is right"} onDone={next} onSkip={chosen.length > 1 ? () => next() : undefined} />
    </div>
  );
  if (pieces.length) return (
    <section aria-label="Clothes found" className="grid gap-6">
      <p>{pieces.length} {pieces.length === 1 ? "piece" : "pieces"} found. Leave out what you do not want to add.</p>
      <ul className="grid grid-cols-3 gap-4">{pieces.map((p, i) => <li key={p.id}><button type="button" data-testid={`scan-piece-${i + 1}`} aria-pressed={p.on} className="group grid w-full gap-1 text-left" onClick={() => setPieces((all) => all.map((x) => (x === p ? { ...x, on: !x.on } : x)))}><Thumb blob={p.thumb} on={p.on} n={i + 1} /></button></li>)}</ul>
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      <div className="flex gap-6"><button type="button" data-testid="scan-pieces-confirm" className="btn btn-solid" disabled={!chosen.length} onClick={() => setAt(0)}>Go through them</button>{onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}</div>
    </section>
  );
  return (
    <div className="grid gap-5">
      {busy ? <p role="status">{busy}</p> : start === "camera" ? <Camera onFrame={(f) => void bring([f])} onError={setError} /> : (
        <label className="relative grid min-h-60 cursor-pointer place-items-center bg-surface text-center focus-within:outline-1" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void bring([...e.dataTransfer.files]); }}>
          <span className="grid gap-1"><span className="underline underline-offset-6">{start === "paste" ? "Press Ctrl or Cmd and V" : start === "several" ? "Choose photos" : "Choose a photo"}</span><span className="text-small text-muted">{start === "several" ? "One photo with several clothes, or one per piece" : start === "paste" ? "or choose a picture" : "or drop or paste one"}</span></span>
          <input type="file" accept={IMAGE_TYPES} multiple={start === "several"} aria-label="Photo of your clothes" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void bring(l); }} />
        </label>
      )}
      <p className="text-small text-muted">Lay it flat on a plain surface in daylight. The photo stays on this device. Location and camera details are removed.</p>
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
      {onCancel && !busy && <button type="button" className="btn justify-self-start text-muted" onClick={onCancel}>Cancel</button>}
    </div>
  );
}
function Thumb({ blob, on, n }: { blob: Blob; on: boolean; n: number }) {
  const url = useUrl(blob);
  // eslint-disable-next-line @next/next/no-img-element -- blob URL
  return <><span className="grid aspect-square place-items-center bg-surface">{url && <img src={url} alt={`Piece ${n}`} className={`size-full object-contain p-1 ${on ? "" : "opacity-30"}`} />}</span><span className="text-small text-muted group-aria-pressed:text-ink">{on ? "Add" : "Left out"}</span></>;
}
/** The detector separates touching clothes, but it is a download of its own: only used when Import fit has already brought it. */
const canDetect = () => { try { return localStorage.getItem("forme-detector") === DETECTOR.revision; } catch { return false; } };
