"use client";
import { useState } from "react";
import { SAVE_LIVE } from "@/components/my-wardrobe/SaveRoute";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { itemColor } from "@/lib/outfit";
import { findLook, useClosetSpace, useGarments, useLibrary, useStudio } from "@/state";

const HAVE = [{ id: "want", name: "I want these" }, { id: "owned", name: "I own these" }] as const;

/** The clothes of a look, for the rack. Nothing changes before the press; one Undo takes all of it back. */
export function KeepLook({ lookId, onDone }: { lookId: string; onDone(): void }) {
  const live = useStudio((s) => s.outfit), looks = useLibrary((s) => s.looks), closet = useLibrary((s) => s.closet), { byId, status } = useGarments();
  const [off, setOff] = useState<string[]>([]), [has, setHas] = useState<"want" | "owned">("want");
  const look = lookId === SAVE_LIVE ? live : findLook(looks, lookId);
  if (!look) return <p className="text-ink-soft">This look is not in this browser any more.</p>;
  if (status !== "ready") return <p role="status" className="text-ink-soft">{status === "error" ? "The clothes could not be loaded. Reload the page to try again." : "Opening the look"}</p>;
  const rows = look.items.map((i) => {
    const g = byId[i.garmentId], color = g ? itemColor(i, g) : null;
    return { id: i.garmentId, name: g?.name ?? "A piece that is gone", known: !!g, color, have: closet.some((c) => c.id === i.closetItemId || (c.garmentId === i.garmentId && !!color && c.colors[0]?.toLowerCase() === color.hex.toLowerCase())) };
  });
  const ids = rows.filter((r) => r.known && !r.have && !off.includes(r.id)).map((r) => r.id);
  const save = () => {
    const done = useClosetSpace.getState().saveFit(look, { status: has, garmentIds: ids }), n = done.items.length;
    toast(n ? `${n === 1 ? done.items[0].name : `${n} pieces`} on your rack` : "Nothing was added.", n ? { action: { label: "Undo", run: done.undo } } : {});
    onDone();
  };
  return (
    <form data-testid="save-fit" className="grid gap-6" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <ul>{rows.map((r) => <li key={r.id} className="rule-b"><label className="flex min-h-12 items-center gap-4">
        <input type="checkbox" data-testid={`fit-piece-${r.id}`} className="size-4 accent-[var(--ink)]" disabled={!r.known || r.have} checked={ids.includes(r.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== r.id) : [...off, r.id])} />
        <span className="flex-1">{r.name}<span className="block text-small text-muted">{r.have ? "Already on your rack" : r.color?.name}</span></span>
      </label></li>)}</ul>
      {ids.length > 0 && <Choice label="Do you have them?" options={HAVE} value={has} onChange={(v) => setHas(v)} />}
      <button type="submit" data-testid="fit-save" className="btn btn-solid justify-self-start" disabled={!ids.length}>Save to Rack</button>
    </form>
  );
}
