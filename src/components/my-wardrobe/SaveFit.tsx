"use client";
import { useState } from "react";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import type { Outfit } from "@/contracts";
import { isStorage, unitsOf } from "@/lib/closet-space";
import { itemColor } from "@/lib/outfit";
import { statusOf } from "@/lib/owned";
import { findLook, useClosetSpace, useGarments, useLayout, useLibrary, useStudio } from "@/state";
import { SAVE_LIVE } from "./SaveRoute";

const HAVE = [{ id: "want", name: "I want these" }, { id: "owned", name: "I own these" }] as const;
const NEW = "new", EACH = "each";
const plain = (id: string) => id.replace(/-/g, " ");

/** Asks what of a look to keep, whether it is owned, and where. Nothing changes before the last press; one Undo takes all of it back. */
export function SaveFit({ lookId, onDone }: { lookId: string; onDone(unitId: string | null): void }) {
  const live = useStudio((s) => s.outfit), looks = useLibrary((s) => s.looks), status = useGarments().status;
  const look = lookId === SAVE_LIVE ? live : findLook(looks, lookId);
  if (!look) return <p className="text-ink-soft">This look is not in this browser any more.</p>;
  if (status !== "ready") return <p role="status" className="text-ink-soft">{status === "error" ? "The clothes could not be loaded. Reload the page to try again." : "Opening the look"}</p>;
  return <Sheet look={look} onDone={onDone} />;
}

function Sheet({ look, onDone }: { look: Outfit; onDone(unitId: string | null): void }) {
  const { byId } = useGarments(), closet = useLibrary((s) => s.closet), drawers = unitsOf(useLayout()).filter((u) => isStorage(u) && u.kind === "drawer");
  const rows = look.items.map((i) => {
    const g = byId[i.garmentId], color = g ? itemColor(i, g) : null;
    const have = closet.find((c) => c.id === i.closetItemId) ?? closet.find((c) => c.garmentId === i.garmentId && color !== null && c.colors[0]?.toLowerCase() === color.hex.toLowerCase());
    return { id: i.garmentId, g, color, have };
  });
  const open = rows.filter((r) => r.g && !r.have);
  const [off, setOff] = useState<string[]>([]), [has, setHas] = useState<"want" | "owned">("want");
  const [where, setWhere] = useState(NEW), [name, setName] = useState(look.name);
  const ids = open.filter((r) => !off.includes(r.id)).map((r) => r.id), n = ids.length;

  const save = () => {
    const done = useClosetSpace.getState().saveFit(look, { status: has, garmentIds: ids, ...(where === NEW ? { newDrawer: name.trim() || look.name } : where === EACH ? {} : { unitId: where }) });
    const count = done.items.length;
    if (!count) { toast("Nothing was added. These pieces are already in your wardrobe."); return; }
    toast(`${count === 1 ? done.items[0].name : `${count} pieces`} saved as ${has === "want" ? "wanted" : "owned"}`, { action: { label: "Undo", run: done.undo } });
    const home = useLibrary.getState().closet.find((c) => c.id === done.items[0].id)?.place?.unitId;
    onDone(where === EACH ? null : home ?? null);
  };
  const place = (id: string, label: string, note?: string) => (
    <label key={id} className="flex min-h-12 cursor-pointer items-center gap-4 rule-b"><input type="radio" name="fit-place" data-testid={`fit-place-${id}`} className="size-4 accent-[var(--ink)]" checked={where === id} onChange={() => setWhere(id)} /><span className="flex-1">{label}</span>{note && <span className="text-small text-muted">{note}</span>}</label>
  );
  return (
    <form data-testid="save-fit" className="grid gap-7" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset><legend className="pb-1 text-small text-muted">{look.name}</legend>
        <ul>{rows.map((r) => (
          <li key={r.id} className="rule-b"><label className={`flex min-h-14 items-center gap-4 ${r.g && !r.have ? "cursor-pointer" : "text-muted"}`}>
            <input type="checkbox" data-testid={`fit-piece-${r.id}`} className="size-4 accent-[var(--ink)]" disabled={!r.g || !!r.have} checked={!!r.g && !r.have && !off.includes(r.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== r.id) : [...off, r.id])} />
            <span className="flex-1">{r.g?.name ?? <span className="first-letter:uppercase inline-block">{plain(r.id)}</span>}
              <span className="block text-small text-muted">{!r.g ? "Not finished in FORME yet, so it cannot be saved" : r.have ? `${r.color?.name}, already in your wardrobe${statusOf(r.have) === "owned" ? "" : " as wanted"}` : r.color?.name}</span></span>
            {r.color && <span aria-hidden style={{ background: r.color.hex }} className="size-5 border border-line-strong/50" />}</label></li>
        ))}</ul>
      </fieldset>
      {open.length > 0 ? <>
        <Choice label="Do you have them?" options={HAVE} value={has} onChange={(v) => setHas(v)} />
        <fieldset><legend className="pb-1 text-small text-muted">Keep them in</legend>
          {place(NEW, "A new drawer")}
          {where === NEW && <label className="block pb-3 pl-8 pt-2 text-small text-ink-soft">Its name<input data-testid="fit-drawer-name" className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>}
          {drawers.map((u) => place(u.id, u.name))}
          {place(EACH, "Each where it belongs", "Rail, shelf, shoes")}
        </fieldset>
        <button type="submit" data-testid="fit-save" className="btn btn-solid justify-self-start" disabled={!n}>{n === 1 ? "Save one piece" : n ? `Save ${n} pieces` : "Choose a piece"}</button>
      </> : <p className="text-ink-soft">There is nothing left to add from this look.</p>}
    </form>
  );
}
