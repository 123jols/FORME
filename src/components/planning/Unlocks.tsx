"use client";
import { useMemo } from "react";
import { toast } from "@/components/shell/toast";
import { unlocks } from "@/lib/smart";
import { formatPHP } from "@/lib/units";
import { useGarments, useLibrary, useWardrobe } from "@/state";
import { useWishlist } from "@/state/shop";

/** What would make the most new outfits with the clothes the person owns. Counted, not guessed. */
export function Unlocks() {
  const { garments, byId } = useGarments();
  const { closet, addWish } = useLibrary(), wishlist = useWishlist(), memory = useWardrobe((s) => s.memory);
  const list = useMemo(() => unlocks(garments, closet, { memory }).filter((u) => u.combinations > 0), [garments, closet, memory]);
  if (!list.length) return null;
  return (
    <section className="max-w-3xl pt-20"><h2 className="font-display text-title">What would add the most</h2>
      <p className="pb-4 pt-1 text-small text-muted">Counted with the pieces in your closet that the mannequin can wear.</p>
      <ul>{list.map((u) => {
        const g = u.garment, color = byId[g.id]?.colors.find((c) => c.id === u.item.colorId)?.name, wished = wishlist.some((w) => w.garmentId === g.id && !w.bought);
        return <li key={g.id} className="flex flex-wrap items-center justify-between gap-x-6 border-t border-line py-3"><span>{g.name}{color ? ` in ${color.toLowerCase()}` : ""}<span className="block text-small text-ink-soft">{u.combinations} new {u.combinations === 1 ? "outfit" : "outfits"}, about {formatPHP(g.estimatePHP[0])} to {formatPHP(g.estimatePHP[1])}</span></span>
          <button type="button" className="btn" disabled={wished} onClick={() => { addWish({ name: g.name, slot: g.slot, type: g.type, garmentId: g.id, ...(color ? { color } : {}) }); toast(`${g.name} added to your wishlist`); }}>{wished ? "On your wishlist" : "Add to wishlist"}</button></li>;
      })}</ul>
    </section>
  );
}
