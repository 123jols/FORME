"use client";
import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { Icon } from "@/components/brand";
import { saveFitUrl } from "@/components/my-wardrobe/SaveRoute";
import { toast } from "@/components/shell/toast";
import { Dialog } from "@/components/ui/Dialog";
import type { Collection, Outfit, SavedLook } from "@/contracts";
import { localDay } from "@/lib/id";
import { useLibrary } from "@/state";
import { ShareLook } from "./ShareLook";

export const isSaved = (l: Outfit | SavedLook): l is SavedLook => "lighting" in l;

/** Everything one can do with a look besides opening it. `inside`: the person's own collection it is shown in. */
export function LookMenu({ look, inside, at }: { look: Outfit | SavedLook; inside?: Collection; at: number }) {
  const lib = useLibrary();
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [name, setName] = useState(look.name);
  useLayoutEffect(() => () => { setOpen(false); setSharing(false); }, []);
  const run = (f: () => void) => () => { f(); setOpen(false); };
  const word = "btn justify-self-start";
  const rename = () => { const n = name.trim(); if (n && n !== look.name) lib.patchLook(look.id, { name: n }); };
  return (<>
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setName(look.name); }}>
      <Popover.Trigger aria-label={`More for ${look.name}`} className="grid size-11 shrink-0 place-items-center"><Icon name="more" /></Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" collisionPadding={16} aria-label={look.name} className="z-dialog grid max-h-[var(--radix-popover-content-available-height)] w-64 overflow-y-auto rounded-panel bg-raised px-5 py-3 outline-none">
          {isSaved(look) && (
            <form className="pb-2" onSubmit={(e) => { e.preventDefault(); rename(); setOpen(false); }}>
              <label className="text-small text-ink-soft">Name<input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onBlur={rename} /></label>
            </form>
          )}
          {inside && <div className="flex gap-5">
            <button type="button" className="btn" disabled={at === 0} onClick={() => lib.moveInCollection(inside.id, at, at - 1)}>Move earlier</button>
            <button type="button" className="btn" disabled={at === inside.lookIds.length - 1} onClick={() => lib.moveInCollection(inside.id, at, at + 1)}>Move later</button>
          </div>}
          {inside && <button type="button" className={word} onClick={run(() => lib.patchCollection(inside.id, { coverLookId: look.id }))}>Use as cover</button>}
          <button type="button" className={word} onClick={run(() => { lib.logWear({ outfit: look, date: localDay() }); toast("Marked as worn today"); })}>Wore it today</button>
          <Link href={saveFitUrl(look.id)} className={word}>Save fit to my wardrobe</Link>
          {isSaved(look) && <button type="button" className={word} aria-pressed={look.favorite} onClick={run(() => lib.patchLook(look.id, { favorite: !look.favorite }))}>{look.favorite ? "Remove from favorites" : "Add to favorites"}</button>}
          {isSaved(look) && <button type="button" className={word} onClick={run(() => { const c = lib.duplicateLook(look.id); if (c) toast(`${c.name} added`); })}>Duplicate</button>}
          {isSaved(look) && <button type="button" className={word} onClick={run(() => setSharing(true))}>Share</button>}
          {lib.collections.length > 0 && (
            <fieldset className="py-2"><legend className="text-small text-muted">Collections</legend>
              {lib.collections.map((c) => (
                <label key={c.id} className="flex min-h-hit items-center gap-3 text-small"><input type="checkbox" className="size-4 accent-[var(--ink)]" checked={c.lookIds.includes(look.id)} onChange={() => lib.toggleInCollection(c.id, look.id)} />{c.name}</label>
              ))}
            </fieldset>
          )}
          {isSaved(look) && <button type="button" className={`${word} text-danger`} onClick={run(() => { const undo = lib.removeLook(look.id); toast(`${look.name} deleted`, { action: { label: "Undo", run: undo } }); })}>Delete</button>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    {isSaved(look) && <Dialog open={sharing} onClose={() => setSharing(false)} title={`Share ${look.name}`}>{sharing && <ShareLook look={look} onDone={() => setSharing(false)} />}</Dialog>}
  </>);
}
