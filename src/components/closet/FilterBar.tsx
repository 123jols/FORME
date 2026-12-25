"use client";
import { useState } from "react";
import type { ClosetItem } from "@/contracts";
import { FABRICS, FITS, OCCASIONS, SLOTS } from "@/data/studio";
import { SEASONS } from "./ClosetForm";
import { COLOR_FAMILIES, type Filters } from "./filter";

/** Categories are always visible; the rest opens on request and only offers what the closet contains. */
export function FilterBar({ items, value, onChange }: { items: ClosetItem[]; value: Filters; onChange(f: Filters): void }) {
  const [open, setOpen] = useState(false);
  const active = Object.entries(value).filter(([k, v]) => k !== "slot" && v).length;
  const brands = [...new Set(items.flatMap((c) => c.brand ?? []))].sort();
  const fabrics = Object.entries(FABRICS).filter(([id]) => items.some((c) => c.fabric === id)).map(([id, name]) => ({ id, name }));
  const select = (label: string, key: "color" | "fit" | "fabric" | "season" | "occasion" | "brand", options: readonly { id: string; name: string }[]) => (
    <label className="grid min-w-36 flex-1 text-small text-ink-soft">{label}
      <select className="field" value={value[key] ?? ""} onChange={(e) => onChange({ ...value, [key]: e.target.value || undefined })}>
        <option value="">Any</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );
  return (
    <div>
      <div className="flex gap-x-6 overflow-x-auto [scrollbar-width:none]">
        <button type="button" className="btn text-muted aria-pressed:text-ink" aria-pressed={!value.slot} onClick={() => onChange({ ...value, slot: undefined })}>Everything</button>
        {SLOTS.map((s) => <button key={s.id} type="button" className="btn text-muted aria-pressed:text-ink" aria-pressed={value.slot === s.id} onClick={() => onChange({ ...value, slot: s.id })}>{s.name}</button>)}
        <button type="button" className="btn md:ml-auto" aria-expanded={open} onClick={() => setOpen(!open)}>Filter{active ? `, ${active} on` : ""}</button>
      </div>
      {open && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 pb-4 pt-2">
          {select("Color", "color", COLOR_FAMILIES)}{select("Fit", "fit", FITS)}{fabrics.length > 0 && select("Fabric", "fabric", fabrics)}
          {select("Weather", "season", SEASONS)}{select("Occasion", "occasion", OCCASIONS)}{brands.length > 0 && select("Brand", "brand", brands.map((b) => ({ id: b, name: b })))}
          <button type="button" className="btn" aria-pressed={!!value.favorite} onClick={() => onChange({ ...value, favorite: !value.favorite })}>Favorites</button>
          {active > 0 && <button type="button" className="btn" onClick={() => onChange({ slot: value.slot })}>Clear</button>}
        </div>
      )}
    </div>
  );
}
