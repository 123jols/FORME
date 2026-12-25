"use client";
import { useState } from "react";
import { Pick } from "@/components/ui/Pick";
import { STARTER_LOOKS } from "@/data/looks";
import { itemColor } from "@/lib/outfit";
import { useGarments, useLibrary, useStudio, type NewClosetItem } from "@/state";

/** Tick what you really own in a look. Each piece keeps the shape, color and fit it has there. */
export function FromOutfit({ onPick }: { onPick(drafts: NewClosetItem[]): void }) {
  const { byId } = useGarments(), live = useStudio((s) => s.outfit), saved = useLibrary((s) => s.looks);
  const looks = [live, ...[...saved, ...STARTER_LOOKS].filter((l) => l.id !== live.id)];
  const [lookId, setLookId] = useState(live.id), [on, setOn] = useState<string[]>([]);
  const look = looks.find((l) => l.id === lookId) ?? live;
  const rows = look.items.flatMap((i) => { const g = byId[i.garmentId]; return g && !i.closetItemId ? [{ i, g, color: itemColor(i, g) }] : []; });
  const add = () => onPick(rows.filter((r) => on.includes(r.g.id)).map(({ i, g, color }) => ({ name: `${color.name && color.name !== "Custom" ? `${color.name} ` : ""}${g.name.toLowerCase()}`, slot: g.slot, type: g.type, colors: [color.hex], fabric: i.fabric, fit: i.fit, garmentId: g.id, season: [], occasions: [], ...(i.size ? { size: i.size } : {}) })));
  return (
    <div className="grid gap-5">
      <Pick label="Look" options={looks.map((l) => ({ id: l.id, name: l.id === live.id ? `${l.name}, on the mannequin` : l.name }))} value={look.id} onChange={(id) => { setLookId(id); setOn([]); }} />
      {rows.length ? <ul>{rows.map(({ g, color }) => (
        <li key={g.id} className="rule-b"><label className="flex min-h-14 cursor-pointer items-center gap-4"><input type="checkbox" className="size-4 accent-[var(--ink)]" checked={on.includes(g.id)} onChange={(e) => setOn(e.target.checked ? [...on, g.id] : on.filter((x) => x !== g.id))} />
          <span className="flex-1">{g.name}<span className="block text-small text-muted">{color.name}</span></span><span aria-hidden style={{ background: color.hex }} className="size-5 border border-line-strong/50" /></label></li>
      ))}</ul> : <p className="text-ink-soft">Every finished piece of this look is already yours.</p>}
      <button type="button" className="btn btn-solid justify-self-start" disabled={!on.length} onClick={add}>Next, where {on.length > 1 ? "they go" : "it goes"}</button>
    </div>
  );
}
