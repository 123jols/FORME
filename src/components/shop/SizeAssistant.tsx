"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { FitId, SizeChart, SizeMeasure, Slot } from "@/contracts";
import { Choice } from "@/components/ui/Choice";
import { IMAGE_TYPES } from "@/components/ui/image";
import { FITS } from "@/data/studio";
import { sizeAdvice } from "@/lib/sizing";
import { useStudio } from "@/state";
import { SizeTable } from "./SizeTable";
import { SOURCE_WORDS } from "./words";

const UPPER: SizeMeasure[] = ["chest", "shoulder", "length", "sleeve"], LOWER: SizeMeasure[] = ["waist", "hip", "inseam", "legOpening"];
const blank = (): SizeChart => ({ unit: "cm", measure: null, source: "you", rows: ["S", "M", "L", "XL"].map((size) => ({ size, values: {} })) });

interface Props {
  slot: Slot; chart?: SizeChart; size?: string; wanted?: FitId; onChart(c: SizeChart): void; onSize(size: string): void;
  /** Reads a picture of the chart. Left out where that is not possible. */ onPicture?(files: File[]): void; busy?: boolean;
}
/** The seller's numbers against the person's own, in words. It never promises a fit. */
export function SizeAssistant({ slot, chart, size, wanted, onChart, onSize, onPicture, busy = false }: Props) {
  const body = useStudio((s) => s.body), [fit, setFit] = useState<FitId>(wanted ?? "regular"), file = useRef<HTMLInputElement>(null);
  const advice = sizeAdvice(chart, body, fit, slot), upper = slot !== "bottom";
  const add = onPicture && <>
    <button type="button" data-testid="size-picture" disabled={busy} className="btn" onClick={() => file.current?.click()}>{busy ? "Reading the chart" : chart ? "Use another picture" : "Add a picture of the size chart"}</button>
    <input ref={file} type="file" accept={IMAGE_TYPES} data-testid="size-file" aria-label="Picture of the size chart" tabIndex={-1} className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onPicture(f); }} />
  </>;
  if (!advice.ok && advice.reason === "not-for-this") return <p className="text-ink-soft">{advice.words}</p>;
  if (!chart) return (
    <div data-testid="size-empty" className="grid justify-items-start gap-4">
      <p className="max-w-sm text-ink-soft">Most sellers show the garment&apos;s measurements in a table. With it, FORME can compare every size with your body.</p>
      <div className="flex flex-wrap gap-x-7">{add}<button type="button" data-testid="size-type" className="btn" onClick={() => onChart(blank())}>Type the measurements</button></div>
    </div>
  );
  const longest = advice.ok ? Math.max(body.measurements[upper ? "torso" : "inseam"], ...advice.rows.flatMap((r) => r.hem ?? [])) * 1.05 : 1, mark = (body.measurements[upper ? "torso" : "inseam"] / longest) * 100;
  return (
    <div className="grid gap-9">
      <section aria-label="Your size" aria-live="polite" className="grid gap-5">
        <Choice<FitId> label="How you want it to sit" options={FITS} value={fit} onChange={setFit} />
        {!advice.ok ? <p data-testid="size-unknown" className="text-lead">{advice.words}</p> : <>
          <ul>{advice.rows.map((r) => (
            <li key={r.size} data-testid={`size-row-${r.size}`} className="rule-t">
              <button type="button" aria-pressed={size === r.size} onClick={() => onSize(r.size)} className="group grid w-full grid-cols-[56px_1fr] gap-x-4 py-4 text-left">
                <span className="text-lead decoration-1 underline-offset-4 group-hover:underline group-aria-pressed:underline">{r.size}</span>
                <span className="grid gap-1"><span>{r.words.join(" ")}</span>{r.size === advice.best && <span className="text-small text-muted">Closest to the fit you want</span>}
                  {r.hem !== undefined && <span aria-hidden className="relative mt-2 block h-2"><span className="absolute left-0 top-1 h-px bg-ink" style={{ width: `${(r.hem / longest) * 100}%` }} /><span className="absolute top-0 h-2 w-px bg-line-strong" style={{ left: `${mark}%` }} /></span>}
                </span>
              </button>
            </li>
          ))}</ul>
          {advice.rows.some((r) => r.hem !== undefined) && <p className="text-small text-muted">{upper ? "The line shows the length from the shoulder. The mark is where your torso ends." : "The line shows the inside leg. The mark is yours."}</p>}
          {!advice.best && <p>Every size in this chart is smaller than your measurements.</p>}
          <p className="text-small text-muted">{advice.note}{advice.estimated.length > 0 && <> Some of your measurements are estimated from height and weight. <Link href="/body" className="underline underline-offset-4">Enter your own</Link></>}</p>
        </>}
      </section>
      <section aria-label="The seller's chart"><p className="pb-2 text-small text-muted">Size chart, {SOURCE_WORDS[chart.source].toLowerCase()}. Press a number to correct it.</p><SizeTable chart={chart} onChange={onChart} measures={upper ? UPPER : LOWER} />{add}</section>
    </div>
  );
}
