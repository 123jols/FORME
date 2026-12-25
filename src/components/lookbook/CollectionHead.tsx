"use client";
import Link from "next/link";
import { useState } from "react";
import { rotationUrl } from "@/components/rotation/route";
import { toast } from "@/components/shell/toast";
import type { Collection } from "@/contracts";
import { useLibrary } from "@/state";
import { ShareCollection } from "./ShareCollection";

/** Title of what is open. The person's own collections can be renamed, described and removed here. */
export function CollectionHead({ name, note, own, lineUp, onGone }: { name: string; note?: string; own?: Collection; lineUp: string | null; onGone(): void }) {
  const { patchCollection, removeCollection } = useLibrary();
  const [draft, setDraft] = useState<{ name: string; note: string } | null>(null);
  if (own && draft) return (
    <form className="grid max-w-lg gap-3" onSubmit={(e) => { e.preventDefault(); patchCollection(own.id, { name: draft.name.trim() || own.name, note: draft.note.trim() || undefined }); setDraft(null); }}>
      <label className="text-small text-ink-soft">Name<input autoFocus className="field" maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
      <label className="text-small text-ink-soft">Note<input className="field" maxLength={200} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>
      <div className="flex gap-6"><button type="submit" className="btn">Done</button><button type="button" className="btn text-muted" onClick={() => setDraft(null)}>Cancel</button></div>
    </form>
  );
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
      <div className="grid gap-2"><h2 className="font-display text-display">{name}</h2>{note && <p className="max-w-md text-ink-soft">{note}</p>}</div>
      <div className="flex gap-6">
        {lineUp && <Link href={rotationUrl(lineUp)} className="btn">Line them up</Link>}
        {own && <ShareCollection collection={own} />}
        {own && <button type="button" className="btn" onClick={() => setDraft({ name: own.name, note: own.note ?? "" })}>Rename</button>}
        {own && <button type="button" className="btn" onClick={() => { const undo = removeCollection(own.id); onGone(); toast(`${own.name} removed. Its looks are kept.`, { action: { label: "Undo", run: undo } }); }}>Remove</button>}
      </div>
    </div>
  );
}
