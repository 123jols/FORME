"use client";
import { useState } from "react";
import type { ImportTarget, ItemDraft } from "@/contracts";
import { StoragePicker } from "@/components/my-wardrobe/StoragePicker";
import { PieceImage } from "@/components/ui/PieceImage";
import { suggestUnit } from "@/lib/closet-space";
import { similarOwned } from "@/lib/shop/compat";
import { useLayout, useLibrary, type NewClosetItem } from "@/state";

/** Where it goes, and whether it is already the person's own. */
export function Place({ item, first, canWear, onDone }: { item: NewClosetItem; /** the drawer the sheet was opened from */ first?: string; canWear: boolean; onDone(target: ImportTarget, owned: boolean, where: string): void }) {
  const layout = useLayout(), closet = useLibrary((s) => s.closet);
  const suggested = layout.units.find((u) => u.id === first) ?? suggestUnit(item, layout);
  const [unit, setUnit] = useState(suggested ? { id: suggested.id, name: suggested.name } : null), [owned, setOwned] = useState(item.status === "owned");
  const same = similarOwned(item, closet);
  return (
    <div data-testid="shop-place" className="grid gap-9">
      <h2 className="font-display text-title">Where does it go?</h2>
      {same.length > 0 && (
        <section data-testid="shop-similar" aria-label="Similar things you own" className="grid gap-3">
          <p>{same.length === 1 ? "You already own something similar." : `You already own ${same.length} similar pieces.`}</p>
          <ul className="flex gap-5 overflow-x-auto">{same.map((c) => <li key={c.id} className="w-20 shrink-0"><PieceImage item={c} className="h-24 w-20" /><span className="block truncate pt-1 text-small text-muted">{c.name}</span></li>)}</ul>
        </section>
      )}
      <div role="group" aria-label="Do you own it?" className="flex gap-7">
        <button type="button" data-testid="shop-want" aria-pressed={!owned} className="btn text-muted aria-pressed:text-ink" onClick={() => setOwned(false)}>I want to buy it</button>
        <button type="button" data-testid="shop-owned" aria-pressed={owned} className="btn text-muted aria-pressed:text-ink" onClick={() => setOwned(true)}>I own it already</button>
      </div>
      <StoragePicker item={item} value={unit?.id} first={first} onChange={(id, name) => setUnit({ id, name })} />
      <div className="sticky bottom-0 flex flex-wrap items-center gap-x-7 bg-raised pb-[calc(16px+var(--safe-bottom))] pt-3 rule-t">
        <button type="button" data-testid="shop-confirm" disabled={!unit} className="btn btn-solid" onClick={() => { if (unit) onDone({ kind: "unit", unitId: unit.id }, owned, unit.name); }}>Put it there</button>
        {canWear && <button type="button" data-testid="shop-wear" className="btn" onClick={() => onDone({ kind: "wear" }, owned, "")}>Wear it now</button>}
        {!owned && <button type="button" data-testid="shop-bag" className="btn" onClick={() => onDone({ kind: "bag" }, false, "")}>Add to shopping bag</button>}
      </div>
    </div>
  );
}
