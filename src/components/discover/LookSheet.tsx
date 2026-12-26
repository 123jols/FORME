"use client";
import { useRouter } from "next/navigation";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import { PieceLine, readPieces } from "@/components/studio/OutfitPanel";
import type { LookSource, Outfit } from "@/contracts";
import { STARTER_LOOKS } from "@/data/looks";
import { useGarments, useLibrary, useStudio } from "@/state";
import { keepLook, similar } from "./posts";

/** One look up close, with everything that works without an account. */
export function LookSheet({ look, source, onOpen, children }: { look: Outfit; source: LookSource; onOpen(l: Outfit): void; children?: React.ReactNode }) {
  const router = useRouter();
  const { byId } = useGarments();
  const { liked, dismissed, looks, like, dismiss, clearTaste } = useLibrary();
  const pieces = readPieces(look.items, byId), missing = look.items.length - pieces.length;
  const isLiked = liked.some((e) => e.lookId === look.id), isPassed = dismissed.some((e) => e.lookId === look.id);
  const kept = looks.some((l) => l.source && "id" in l.source && l.source.id === (source && "id" in source ? source.id : ""));
  const go = (to: string) => { useStudio.getState().load(look, source); router.push(to); };
  const near = similar(look, STARTER_LOOKS);
  return (
    <div className="grid gap-6">
      {look.note && <p className="text-ink-soft">{look.note}</p>}
      <div className="flex flex-wrap gap-x-6">
        <button type="button" className="btn btn-solid mr-1" onClick={() => go("/studio")}>Try it on</button>
        <button type="button" className="btn" onClick={() => go("/breakdown")}>Breakdown</button>
        <button type="button" className="btn" disabled={kept} onClick={() => { keepLook(look, source); toast(`${look.name} is in your lookbook`); }}>{kept ? "In your lookbook" : "Save"}</button>
        {/* A post has its own like. */}
        {source?.kind !== "shared" && <button type="button" className="btn" aria-pressed={isLiked} onClick={() => (isLiked ? clearTaste(look.id) : like(look))}>{isLiked ? "Liked" : "Like"}</button>}
        <button type="button" className="btn" aria-pressed={isPassed} title="Style DNA learns from this" onClick={() => (isPassed ? clearTaste(look.id) : dismiss(look))}>Not for me</button>
      </div>
      {children}
      <ul className="grid gap-5">{pieces.map((p) => <li key={p.garment.id} className="flex items-start justify-between gap-4"><PieceLine {...p} /></li>)}</ul>
      {missing > 0 && <p className="text-small text-muted">{missing} {missing === 1 ? "piece is" : "pieces are"} still being made and will be left off.</p>}
      {near.length > 0 && <section><h3 className="pb-3 text-small text-muted">Similar</h3><ul className="flex gap-5">{near.map((l) => <li key={l.id}><button type="button" className="w-24 text-left" onClick={() => onOpen(l)}><LookPicture look={l} sizes="96px" className="h-32 w-24" /><span className="text-small">{l.name}</span></button></li>)}</ul></section>}
    </div>
  );
}
