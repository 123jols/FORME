"use client";
import { useState } from "react";
import type { ImportDraft, ImportJob } from "@/contracts";
import { useBlobUrl } from "@/state";
import { WHOLE, type CropRect } from "./crop";
import { CropBox } from "./CropBox";

type Found = ImportDraft["found"][number];
/** Which garment, and exactly which part of the picture. Several screenshots of one product can be stepped through. */
export function Choose({ job, onDone, busy }: { job: ImportJob; busy: boolean; onDone(pick: { file: number; box: CropRect; found?: Found }): void }) {
  const found = job.draft?.found ?? [], start = found.find((f) => f.id === job.draft?.chosen) ?? found[0];
  const [file, setFile] = useState(start?.file ?? 0), [box, setBox] = useState<CropRect>(start?.box ?? WHOLE);
  const url = useBlobUrl(job.files[file]), here = found.filter((f) => f.file === file), on = here.find((f) => f.box.every((v, i) => Math.abs(v - box[i]) < 0.004));
  const show = (n: number) => { setFile(n); setBox(found.find((f) => f.file === n)?.box ?? WHOLE); };
  return (
    <div data-testid="shop-choose" className="grid gap-6">
      <div><h2 className="font-display text-title">{here.length > 1 ? "Which one is it?" : "Is this the garment?"}</h2>
        <p className="pt-2 text-ink-soft">{here.length > 1 ? "Press the piece you want, then adjust the frame." : "Move the frame so that it holds only the garment."}</p></div>
      {url ? <CropBox url={url} box={box} onChange={setBox} suggestions={here.map((f) => f.box)} className="mx-auto max-h-[52dvh]" /> : <div className="h-[40dvh]" />}
      {here.length > 1 && <div role="group" aria-label="Garments found" className="flex flex-wrap gap-x-6">{here.map((f, i) => <button key={f.id} type="button" data-testid={`shop-found-${i + 1}`} aria-pressed={f === on} className="btn text-muted aria-pressed:text-ink" onClick={() => setBox(f.box)}>{f.type}</button>)}</div>}
      {job.files.length > 1 && <div role="group" aria-label="Screenshots" className="flex flex-wrap gap-x-6">{job.files.map((_, n) => <button key={n} type="button" aria-pressed={n === file} className="btn text-muted aria-pressed:text-ink" onClick={() => show(n)}>Picture {n + 1}</button>)}</div>}
      <button type="button" data-testid="shop-use-crop" disabled={busy || !url} className="btn btn-solid justify-self-start" onClick={() => onDone({ file, box, found: on })}>{busy ? "Cutting it out" : "Use this part"}</button>
    </div>
  );
}
