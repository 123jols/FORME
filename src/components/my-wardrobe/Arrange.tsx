"use client";
import { Icon } from "@/components/brand";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { Pick } from "@/components/ui/Pick";
import { FINISHES_CLOSET, STORAGE_KINDS } from "@/data/closet-space";
import { canRemoveUnit, unitsOf } from "@/lib/closet-space";
import { useClosetSpace, useLayout } from "@/state";

const DAYS = [{ id: "off", name: "Off" }, { id: "3", name: "After 3 days" }, { id: "7", name: "After a week" }, { id: "14", name: "After two weeks" }];

/** Finish, names and order of the furniture, and the laundry reminder. */
export function Arrange({ onTest }: { onTest(): void }) {
  const layout = useLayout(), units = unitsOf(layout);
  const { setFinish, renameUnit, reorderUnit, removeUnit, setReminder } = useClosetSpace();
  return (
    <div className="grid gap-9">
      <Choice label="Finish" options={FINISHES_CLOSET} value={layout.finish} onChange={setFinish} />
      <section><h3 className="text-small text-ink-soft">Furniture, from left to right</h3>
        <ol>{units.map((u, i) => (
          <li key={u.id} className="flex items-center rule-b">
            <label className="min-w-0 flex-1 py-2"><span className="block text-label text-muted">{STORAGE_KINDS.find((k) => k.id === u.kind)?.name}</span>
              <input key={u.name} defaultValue={u.name} maxLength={80} aria-label={`Name of ${u.name}`} className="w-full bg-transparent" onBlur={(e) => { const n = e.target.value.trim(); if (!n) e.target.value = u.name; else if (n !== u.name) renameUnit(u.id, n); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
            <button type="button" aria-label={`Move ${u.name} earlier`} disabled={i === 0} onClick={() => reorderUnit(u.id, i - 1)} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="up" /></button>
            <button type="button" aria-label={`Move ${u.name} later`} disabled={i === units.length - 1} onClick={() => reorderUnit(u.id, i + 1)} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="down" /></button>
            <button type="button" aria-label={`Remove ${u.name}`} disabled={!canRemoveUnit(layout, u.id)} onClick={() => { const undo = removeUnit(u.id); if (undo) toast(`${u.name} removed. What lay in it was moved.`, { action: { label: "Undo", run: undo } }); }} className="-mr-3 grid size-11 place-items-center disabled:opacity-35"><Icon name="close" /></button>
          </li>
        ))}</ol>
      </section>
      <div><Pick label="Laundry reminder" options={DAYS} value={layout.remindAfterDays === null ? "off" : String(layout.remindAfterDays)} onChange={(d) => setReminder(d === "off" ? null : Number(d))} />
        <p className="text-small text-muted">Shown here in the wardrobe when something has waited in the basket that long.</p></div>
      <button type="button" data-testid="open-test-closet" className="btn justify-self-start" onClick={onTest}>Test pieces</button>
    </div>
  );
}
