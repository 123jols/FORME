"use client";
import { useMemo } from "react";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { toast } from "@/components/shell/toast";
import type { GarmentDef, OutfitItem } from "@/contracts";
import { choices, fiveLooks, harmonize } from "@/lib/smart";
import { useGarments, useLibrary, useStudio, useWardrobe } from "@/state";

/** Colors that suit the rest, and outfits built around one piece. Worked out on this device by fixed rules. */
export function Ideas({ garment, item, onDone }: { garment: GarmentDef; item: OutfitItem; onDone(): void }) {
  const { garments, byId } = useGarments();
  const closet = useLibrary((s) => s.closet), memory = useWardrobe((s) => s.memory);
  const { outfit, patchItem, applyItems } = useStudio();
  const looks = useMemo(() => fiveLooks(item, choices(garments, closet, { memory }), byId), [item, garments, closet, memory, byId]);
  const colors = useMemo(() => harmonize(outfit.items, garment.id, byId).slice(0, 4), [outfit.items, garment.id, byId]);
  return (
    <div className="grid gap-10">
      {colors.length > 1 && <section><h3 className="pb-1 text-small text-muted">Colors beside the rest of the outfit, best first</h3>
        <ul>{colors.map((c) => <li key={c.colorId}><button type="button" aria-pressed={c.current} className="flex min-h-hit w-full items-center gap-4 text-left aria-pressed:underline aria-pressed:underline-offset-4" onClick={() => patchItem(garment.id, { colorId: c.colorId, hex: undefined })}><span aria-hidden style={{ background: c.hex }} className="size-5 border border-line-strong/50" />{c.name}</button></li>)}</ul></section>}
      <section><h3 className="pb-3 text-small text-muted">Outfits around it</h3>
        {looks.length ? <ul className="grid gap-6">{looks.map((v) => (
          <li key={v.items.map((i) => i.garmentId + (i.hex ?? i.colorId)).join()}><button type="button" className="grid w-full grid-cols-[72px_1fr] items-center gap-5 text-left underline-offset-4 hover:underline" onClick={() => { applyItems(v.items); onDone(); toast("New outfit on the mannequin. Undo brings the last one back."); }}>
            <LookPicture look={{ ...outfit, id: "idea", items: v.items }} className="h-28 w-[72px]" /><span className="text-small">{v.why || v.items.flatMap((i) => byId[i.garmentId]?.name ?? []).join(", ")}</span></button></li>))}</ul>
          : <p className="text-ink-soft">There are not enough finished clothes yet to build an outfit around it.</p>}
      </section>
    </div>
  );
}
