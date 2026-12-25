"use client";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { Dialog } from "@/components/ui/Dialog";
import type { Outfit, SavedLook } from "@/contracts";
import { STARTER_LOOKS } from "@/data/looks";
import { useLibrary } from "@/state";

/** Pick one look from everything saved, then FORME's own. */
export function LookChooser({ open, title, onClose, onPick }: { open: boolean; title: string; onClose(): void; onPick(l: Outfit | SavedLook): void }) {
  const looks = useLibrary((s) => s.looks);
  const list = (name: string, all: (Outfit | SavedLook)[]) => all.length > 0 && (
    <section className="pb-8"><h3 className="pb-2 text-small text-muted">{name}</h3>
      <ul>{all.map((l) => <li key={l.id} className="rule-b"><button type="button" className="flex min-h-20 w-full items-center gap-5 text-left" onClick={() => { onPick(l); onClose(); }}><LookPicture look={l} sizes="48px" className="h-16 w-12 shrink-0" /><span>{l.name}</span></button></li>)}</ul>
    </section>
  );
  return <Dialog open={open} onClose={onClose} title={title}>{list("Your looks", looks)}{list("From FORME", STARTER_LOOKS)}</Dialog>;
}
