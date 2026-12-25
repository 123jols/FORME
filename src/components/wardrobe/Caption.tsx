"use client";
import { useState } from "react";
import type { GarmentDef, OutfitItem } from "@/contracts";
import { CONTROLS, editableControls, FABRICS, FITS } from "@/data/studio";
import { itemColor } from "@/lib/outfit";

interface Props {
  garment: GarmentDef; item: OutfitItem; /** Place on the rail. */ position?: number; total?: number;
  /** Phone, browsing: name and colors only. */ brief?: boolean;
  /** In the wardrobe a try-on, in the studio a change to the outfit. */ onChange(patch: Partial<Omit<OutfitItem, "garmentId">>): void;
}
/** What is in focus, in words, with its colors and fits. */
export function Caption({ garment: g, item, position, total, brief = false, onChange }: Props) {
  const [details, setDetails] = useState(false);
  const controls = editableControls(g.controls);
  const color = itemColor(item, g);
  const word = "btn text-muted aria-pressed:text-ink";
  return (
    <section data-testid="edit-panel" aria-label={g.name} className={brief ? "grid" : "grid max-w-md gap-1"}>
      <div className={brief ? "flex flex-row-reverse items-baseline justify-between gap-4" : "grid gap-1"}>
        {position !== undefined && total !== undefined && <p className="measure text-label text-muted">{String(position).padStart(2, "0")} / {String(total).padStart(2, "0")}</p>}
        <h2 aria-live="polite" className="font-display text-title">{g.name}</h2>
      </div>
      {!brief && <p className="text-small text-muted">{color.name} {FABRICS[item.fabric].toLowerCase()}{g.gsm ? `, ${g.gsm} GSM` : ""}</p>}
      <div className="grid">
        <div role="group" aria-label="Color" className="-ml-3 flex flex-wrap items-center">
          {g.colors.map((c) => (
            <button key={c.id} type="button" data-testid={`color-${c.id}`} aria-label={c.name} title={c.name} aria-pressed={!item.hex && c.id === item.colorId} onClick={() => onChange({ colorId: c.id, hex: undefined })} className="group grid size-11 place-items-center">
              <span className="grid gap-1.5"><span style={{ background: c.hex }} className="size-5 border border-line-strong/50" /><span className="h-px bg-ink opacity-0 group-aria-pressed:opacity-100" /></span>
            </button>
          ))}
          <label className="btn relative ml-1 cursor-pointer focus-within:outline-1">Other<input type="color" aria-label="Another color" value={color.hex} onChange={(e) => onChange({ hex: e.target.value })} className="absolute inset-0 size-full cursor-pointer opacity-0" /></label>
        </div>
        {!brief && g.fits.length > 1 && (
          <div role="group" aria-label="Fit" className="flex flex-wrap gap-x-5">
            {FITS.filter((f) => g.fits.includes(f.id)).map((f) => <button key={f.id} type="button" data-testid={`fit-${f.id}`} aria-pressed={item.fit === f.id} onClick={() => onChange({ fit: f.id })} className={word}>{f.name}</button>)}
          </div>
        )}
      </div>
      {!brief && (controls.length > 0 || g.fabrics.length > 1) && <button type="button" className="btn justify-self-start" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Fewer details" : "Details"}</button>}
      {!brief && details && (
        <div className="grid max-w-md gap-1">
          {g.fabrics.length > 1 && <div role="group" aria-label="Fabric" className="flex flex-wrap gap-x-5">{g.fabrics.map((f) => <button key={f} type="button" aria-pressed={item.fabric === f} onClick={() => onChange({ fabric: f })} className={word}>{FABRICS[f]}</button>)}</div>}
          {controls.map((c) => {
            const v = item.controls[c] ?? 0;
            return (
              <label key={c} className="grid grid-cols-2 text-small text-ink-soft"><span className="col-span-2">{CONTROLS[c].name}</span>
                <input type="range" min={0} max={1} step={0.01} value={v} aria-valuetext={`${Math.round(v * 100)}% towards ${CONTROLS[c].high.toLowerCase()}`} onChange={(e) => onChange({ controls: { [c]: Number(e.target.value) } })} className="col-span-2 h-9 w-full accent-[var(--ink)]" />
                <span aria-hidden className="text-label text-muted">{CONTROLS[c].low}</span><span aria-hidden className="text-right text-label text-muted">{CONTROLS[c].high}</span>
              </label>
            );
          })}
        </div>
      )}
    </section>
  );
}
