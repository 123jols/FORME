"use client";
import { ownedItem } from "@/lib/closet-space";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { toast } from "@/components/shell/toast";
import { PieceImage } from "@/components/ui/PieceImage";
import { wearAgain } from "@/lib/combine";
import { useGarments, useLibrary, useStudio } from "@/state";

/** Outfits from what is already owned and clean. */
export function WearAgain() {
  const router = useRouter();
  const { closet, looks, logWear } = useLibrary();
  const { byId } = useGarments();
  const ideas = useMemo(() => wearAgain(closet, byId), [closet, byId]);
  const owned = (id: string) => closet.find((c) => c.id === id);
  const mine = looks.filter((l) => l.items.some((i) => i.closetItemId));

  return (
    <div className="grid gap-14">
      {ideas.length === 0 && <p className="max-w-md text-ink-soft">Add at least one clean top and one clean pair of trousers, and FORME puts outfits together from them.</p>}
      {ideas.map((idea) => {
        const items = idea.pieces.flatMap((p) => { const c = owned(p.id); const i = c && ownedItem(c, byId); return i ? [i] : []; });
        return (
          <article key={idea.pieces.map((p) => p.id).join()} className="grid gap-4 md:grid-cols-[1fr_260px] md:items-end">
            <ul className="flex items-end gap-4 overflow-x-auto md:gap-8">
              {idea.pieces.map((p) => { const c = owned(p.id); return c && <li key={p.id} className="shrink-0"><PieceImage item={c} className={c.slot === "shoes" ? "h-24 w-28" : "h-48 w-36 md:h-72 md:w-52"} /><span className="garment-label block pt-2">{c.name}</span></li>; })}
            </ul>
            <div className="grid gap-1">
              <p className="text-small text-ink-soft">{idea.why}</p>
              <div className="flex flex-wrap gap-x-6">
                {items.length > 1 && <button type="button" className="btn underline" onClick={() => {
                  useStudio.getState().applyItems(items, { ignoreLocks: true, name: "Wear again" });
                  if (items.length < idea.pieces.length) toast("Pieces without a stand-in were left off the mannequin");
                  router.push("/studio");
                }}>Try on</button>}
                <button type="button" className="btn" onClick={() => { logWear({ closetItemIds: idea.pieces.map((p) => p.id) }); toast("Marked as worn today"); }}>Wear today</button>
              </div>
            </div>
          </article>
        );
      })}
      {mine.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lead">Saved looks with your own pieces</h2>
          <ul>{mine.map((l) => <li key={l.id} className="rule-b"><button type="button" className="btn w-full justify-between" onClick={() => { useStudio.getState().load(l); router.push("/studio"); }}><span>{l.name}</span><span className="text-muted">{l.items.filter((i) => i.closetItemId).length} owned</span></button></li>)}</ul>
        </section>
      )}
    </div>
  );
}
