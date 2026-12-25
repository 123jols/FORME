"use client";
import { useState } from "react";
import type { ClosetItem } from "@/contracts";
import { STORAGE_KINDS } from "@/data/closet-space";
import { isStorage, suggestUnit, unitsOf } from "@/lib/closet-space";
import { useClosetSpace, useLayout } from "@/state";

interface Props {
  item: Pick<ClosetItem, "slot" | "type" | "category" | "name">;
  /** Marked as chosen. Leave out where a press already puts it away. */ value?: string;
  onChange(unitId: string, name: string): void; /** Offer this unit first: the drawer the person was in. */ first?: string;
}
/** Every place a piece can go, the fitting kind of furniture first, and a new drawer. */
export function StoragePicker({ item, value, onChange, first }: Props) {
  const layout = useLayout(), units = unitsOf(layout).filter(isStorage), [naming, setNaming] = useState(false);
  const best = units.find((u) => u.id === first) ?? suggestUnit(item, layout);
  const groups = STORAGE_KINDS.map((k) => ({ ...k, units: units.filter((u) => u.kind === k.id).sort((a, b) => Number(b.id === best?.id) - Number(a.id === best?.id)) }))
    .filter((g) => g.units.length).sort((a, b) => Number(b.id === best?.kind) - Number(a.id === best?.kind));
  const make = (name: string) => { const u = useClosetSpace.getState().addUnit("drawer", name); setNaming(false); onChange(u.id, u.name); };
  return (
    <div className="grid gap-6">
      {groups.map((g) => (
        <section key={g.id}><h3 className="text-small text-muted">{g.action}</h3>
          <ul>{g.units.map((u) => (
            <li key={u.id} className="rule-b"><button type="button" data-testid={`store-${u.id}`} data-kind={u.kind} aria-pressed={value === undefined ? undefined : value === u.id} onClick={() => onChange(u.id, u.name)}
              className="flex min-h-12 w-full items-center justify-between gap-4 text-left underline-offset-4 hover:underline aria-pressed:underline"><span>{u.name}</span>{u.id === best?.id && <span className="text-small text-muted">Suggested</span>}</button></li>
          ))}</ul>
        </section>
      ))}
      {naming ? (
        <div className="flex items-end gap-4"><label className="grid flex-1 text-small text-ink-soft">Name of the drawer<input autoFocus className="field" maxLength={80} data-testid="store-new-name" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); make(e.currentTarget.value); } }} /></label>
          <button type="button" className="btn" onClick={(e) => make(e.currentTarget.parentElement?.querySelector("input")?.value ?? "")}>Make it</button></div>
      ) : <button type="button" data-testid="store-new" className="btn justify-self-start" onClick={() => setNaming(true)}>New drawer</button>}
    </div>
  );
}
